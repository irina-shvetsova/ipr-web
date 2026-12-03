// Browser-owned retry budget. Stored before POST; ambiguous POSTs are never replayed.
export const MAX_ATTEMPTS = 3;
const RETRY_CODES = new Set(['ANALYSIS_TIMEOUT','ANALYSIS_CALL_FAILED','ANALYSIS_FORMAT_INVALID','ANALYSIS_EVIDENCE_INVALID','INGEST_INCOMPLETE','ANALYSIS_DEFERRED','STORAGE_TEMPORARY','BUILD_EXPIRED']);
export function canRetry(job) {
  if (job.status !== 'failed' || !RETRY_CODES.has(job.error_code)) return false;
  const detail = [job.detail, ...(job.model_steps || []).map(x=>x.error)].join(' ');
  if (/401|403|404|unauthori|forbidden|не заданы|отказал в доступе|флоу .*не найден|Истёк срок ожидания задачи/i.test(detail)) return false;
  return true;
}
export class AutoRetry {
  constructor({ storage, locks, sleep = ms => new Promise(r=>setTimeout(r,ms)), scope = '' }) {
    this.storage=storage;this.locks=locks;this.sleep=sleep;this.scope=scope;
  }
  key(planId) { return `ipr_retry_v1:${this.scope}:${planId}`; }
  read(planId) { try {return JSON.parse(this.storage.getItem(this.key(planId)) || 'null');} catch {return null;} }
  write(planId,value) { this.storage.setItem(this.key(planId),JSON.stringify(value)); }
  register(planId,jobId) {
    const old=this.read(planId);
    if(old?.jobs?.includes(jobId))return old;
    const next={attempt:1,jobs:[jobId],current:jobId,pending:null};
    try {this.write(planId,next);}catch{return null;}
    return next;
  }
  async retry({planId,job,getPlan,launch,isCurrent=()=>true,onWaiting=()=>{}}) {
    if(!canRetry(job) || !this.locks?.request)return null;
    return this.locks.request(this.key(planId),async()=>{
      if(!isCurrent())return null;
      let record=this.read(planId);
      if(!record?.jobs?.includes(job.job_id))record=this.register(planId,job.job_id);
      if(!record)return null; // no durable counter => no automatic POST
      if(record.current!==job.job_id)return record.current;
      // Reconcile an interrupted POST before considering another request.
      const current=await getPlan();
      if(!isCurrent())return null;
      const active=current.plan.active_job;
      if(active && active!==job.job_id){
        record.current=active;record.jobs.push(active);record.pending=null;this.write(planId,record);return active;
      }
      if(record.pending || record.attempt>=MAX_ATTEMPTS)return null;
      const delayMs=record.attempt===1?5000:15000;
      onWaiting(record.attempt+1,delayMs);
      await this.sleep(delayMs);
      if(!isCurrent())return null;
      // Another tab may have started a manual build during the pause.
      const fresh=await getPlan();
      if(!isCurrent())return null;
      if(fresh.plan.active_job && fresh.plan.active_job!==job.job_id){
        record.current=fresh.plan.active_job;record.jobs.push(record.current);this.write(planId,record);return record.current;
      }
      record.attempt++;record.pending=job.job_id;this.write(planId,record);
      const result=await launch(fresh.plan,job.phase || 'clarify');
      if(!result?.job_id)throw Error('Не удалось определить статус повторной сборки. Проверь статус.');
      record.current=result.job_id;record.jobs.push(result.job_id);record.pending=null;this.write(planId,record);
      return result.job_id;
    });
  }
}
