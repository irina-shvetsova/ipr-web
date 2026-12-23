// Клиент шлюза ipr-core и демо-режим без шлюза (снимки demo/plan_demo.json).
import { zoneAsk, zoneReply } from './model.js?v=v12.6';

const clone = x => JSON.parse(JSON.stringify(x));

// При 30 людях одновременно облако может отказывать (429) почти минуту подряд: терпим около 55 с
export const RETRY_429 = 10;
export const retryDelay = attempt => Math.min(1500 * attempt, 8000) * (0.8 + Math.random() * 0.4);
/** Пауза перед n-м опросом статуса сборки (n с 0): 3 с, дальше реже, до 8 с; во фоновой вкладке 15 с.
 *  Сборка идёт 1–4 минуты, частый опрос только занимает слоты облака у других пользователей. */
export const pollDelay = (n, hidden = false) => hidden ? 15000 : Math.min(3000 * 1.25 ** n, 8000) * (0.85 + Math.random() * 0.3);

export class HttpApi {
  constructor(base, fetchImpl = (...a) => fetch(...a), { sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    this.base = base.replace(/\/$/, '');
    this.fetch = fetchImpl;
    this.sleep = sleep;
    this.session = null;
    try { this.session = localStorage.getItem('ipr_session'); } catch { /* хранилище недоступно */ }
  }
  setSession(t, persist = true) {
    this.session = t;
    this.temp = !persist;
    if (!persist) return; // временная сессия руководителя не затирает свою сессию браузера (R5)
    try { t ? localStorage.setItem('ipr_session', t) : localStorage.removeItem('ipr_session'); } catch { /* */ }
  }
  // 429: облако не запустило функцию (все копии заняты), запрос до шлюза не дошёл. Повтор безопасен для любого метода
  async req(method, path, body) {
    for (let attempt = 1; ; attempt++) {
      try { return await this.once(method, path, body); }
      catch (e) {
        if (e.status !== 429 || attempt >= RETRY_429) throw e;
        await this.sleep(retryDelay(attempt));
      }
    }
  }
  async once(method, path, body) {
    let res;
    try {
      res = await this.fetch(this.base + path, {
        method,
        signal: AbortSignal.timeout(method === 'GET' || path.startsWith('/auth/') ? 30000 : 240000),
        headers: { 'Content-Type': 'application/json', ...(this.session ? { Authorization: `Bearer ${this.session}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (cause) {
      const e = new Error(cause?.name === 'TimeoutError' || cause?.name === 'AbortError'
        ? 'Сервер не ответил вовремя. Проверь статус и попробуй ещё раз.'
        : 'Нет соединения с сервером приложения. Проверь подключение и попробуй ещё раз.');
      e.cause = cause; e.timeout = cause?.name === 'TimeoutError' || cause?.name === 'AbortError'; throw e;
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) this.setSession(null, !this.temp);
    if (!res.ok) { const e = new Error(data.error || `Ошибка ${res.status}`); e.status = res.status; throw e; }
    return data;
  }
  authConfig() { return this.req('GET', '/auth/config'); }
  async emailLogin(email) { const r = await this.req('POST', '/auth/email', { email }); this.setSession(r.session); return r; }
  /** Чья сессия: строка email из подписанного токена (сервер всё равно проверяет подпись) */
  sessionUser() { try { return JSON.parse(atob(String(this.session).split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch { return ''; } }
  async guest(code) { const r = await this.req('POST', '/auth/guest', { code }); this.setSession(r.session); return r; }
  login(email) { return this.req('POST', '/auth/login', { email }); }
  async verify(token, persist = true) { const r = await this.req('POST', '/auth/verify', { token }); this.setSession(r.session, persist); return r; }
  listPlans() { return this.req('GET', '/plans'); }
  createPlan(body) { return this.req('POST', '/plans', body); }
  /** materials-upload R7: на шлюз уходит только текст, извлечённый в браузере; file_name исходный */
  upload(planId, name, text, typeHint) { return this.req('POST', `/plans/${planId}/materials`, { file_name: name, text: String(text ?? ''), ...(typeHint ? { type_hint: typeHint } : {}) }); }
  deleteMaterial(planId, mid) { return this.req('DELETE', `/plans/${planId}/materials/${encodeURIComponent(mid)}`); }
  saveProfile(planId, patch) { return this.req('PUT', `/plans/${planId}/profile`, patch); }
  /** questions-and-workload R26: extra = { rebalance: true } — пересчёт действий всех зон */
  setAnswer(planId, key, value, extra = {}) { return this.req('PUT', `/plans/${planId}/answers/${key}`, { value, ...extra }); }
  replaceTasks(planId, version, tasks) { return this.req('PUT', `/plans/${planId}/tasks`, { version, tasks }); }
  build(planId) { return this.req('POST', `/plans/${planId}/build`); }
  job(jobId) { return this.req('GET', `/jobs/${jobId}`); }
  saveClarifications(planId, version, answers) { return this.req('PUT', `/plans/${planId}/clarifications`, { version, answers }); }
  submitClarifications(planId, version, answers) { return this.req('POST', `/plans/${planId}/clarifications`, { version, answers }); }
  retryDirections(planId) { return this.req('POST', `/plans/${planId}/retry-directions`); }
  getPlan(planId, view) { return this.req('GET', `/plans/${planId}${view ? `?view=${view}` : ''}`); }
  /** extra: { review_confirmed, review_note } — человек применяет черновик после замечания проверки (tester-feedback R15) */
  ops(planId, ops, label, extra = {}) { return this.req('POST', `/plans/${planId}/ops`, { ops, label, ...extra }); }
  /** target: { hid, base } — зона и пункт, из которых открыт чат; правка без явной зоны уходит в неё */
  tutor(planId, message, target = null) { return this.req('POST', `/plans/${planId}/tutor`, target ? { message, target } : { message }); }
  versions(planId) { return this.req('GET', `/plans/${planId}/versions`); }
  /** R25: подобрать литературу для старой зоны */
  pickLiterature(planId, hid) { return this.req('POST', `/plans/${planId}/directions/${encodeURIComponent(hid)}/literature`); }
  restore(planId, v) { return this.req('POST', `/plans/${planId}/versions/${v}/restore`); }
  send(planId, email) { return this.req('POST', `/plans/${planId}/send`, { manager_email: email }); }
  /** Отметка активности для аналитики HR (hr-dashboard R5, R7): не ждёт ответа и не бросает ошибку */
  activity(body) {
    if (!this.session || this.temp) return;
    try {
      this.fetch(this.base + '/activity', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.session}` }, body: JSON.stringify(body) }).catch(() => {});
    } catch { /* отметки не должны мешать работе */ }
  }
  hrPlans(quarter) { return this.req('GET', `/hr/plans${quarter ? `?quarter=${encodeURIComponent(quarter)}` : ''}`); }
  hrCard(id) { return this.req('GET', `/hr/plans/${encodeURIComponent(id)}`); }
  hrDocx(id) { return this.req('GET', `/hr/plans/${encodeURIComponent(id)}/docx`); }
  /** Событие в журнал: не ждёт ответа и никогда не бросает ошибку (R6) */
  clientLog(kind, data = {}) {
    try {
      this.fetch(this.base + '/client-log', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', ...(this.session ? { Authorization: `Bearer ${this.session}` } : {}) }, body: JSON.stringify({ kind, ...data }) })?.catch?.(() => {});
    } catch { /* журнал не должен мешать работе */ }
  }
}

const SHORT = t => { const s = String(t || '').split(/(?<=[.!?])\s+/)[0]; return s.length < String(t || '').length ? s : String(t || '').slice(0, Math.max(40, Math.round(String(t || '').length * 0.6))).replace(/\s+\S*$/, '') + '.'; };

/**
 * Демо без шлюза (R36–R39): ни одного запроса к API. План всегда из снимка,
 * правки текста применяются к копии в памяти, чат отвечает тремя заготовками.
 */
export class DemoApi {
  constructor(url = 'demo/plan_demo.json', fetchImpl = (...a) => fetch(...a)) { this.url = url; this.fetch = fetchImpl; this.demo = true; this.session = 'demo'; this.list = []; }
  async load() { if (!this.snap) this.snap = await (await this.fetch(this.url)).json(); return this.snap; }
  setSession() {}
  async authConfig() { return { mode: 'demo' }; }
  clientLog() {}
  activity() {}
  async listPlans() { return { plans: this.state ? [{ plan_id: 'demo', role: 'owner', version: this.state.version, name: this.state.profile?.name }] : [] }; }
  async createPlan(body) {
    await this.load();
    this.state = { ...clone(this.snap.created), profile: { ...this.snap.created.profile, ...body.profile } };
    this.files = [];
    return { plan: this.state };
  }
  /** R22: текст прочитан в браузере, как у HttpApi; пустой текст — «Файл пустой» */
  async upload(planId, name, text) {
    const id = `m${this.files.length + 1}`;
    const readable = Boolean(String(text ?? '').trim());
    this.files.push({ id, file_name: name, readable, reason: readable ? null : 'Файл пустой' });
    return { material: this.files.at(-1) };
  }
  async deleteMaterial(planId, mid) { this.files = (this.files || []).filter(f => f.id !== mid); return { ok: true, plan: this.state }; }
  async saveProfile() { return { plan: this.state }; }
  async setAnswer() { return { plan: this.state, changes: [] }; }
  async replaceTasks() { return { plan: this.state, changes: [] }; }
  async build() { await this.load(); return this.startJob('clarify'); }
  async submitClarifications() { return this.startJob('finalize'); }
  async saveClarifications() { return { ok: true }; }
  async retryDirections() { return this.startJob('finalize'); }
  startJob(phase) { this.job0 = { phase, t: Date.now() }; return { job_id: `demo-${phase}` }; }
  async job() {
    const { phase, t } = this.job0;
    const steps = this.snap.steps[phase];
    const i = Math.floor((Date.now() - t) / 700);
    if (i < steps.length) return { job: { status: 'running', steps, current: i } };
    if (this.state?.build_status !== (phase === 'clarify' ? 'needs_clarification' : 'ready')) this.commit(clone(phase === 'clarify' ? this.snap.clarify : this.snap.ready), phase === 'clarify' ? 'уточняющие вопросы' : 'первый черновик');
    return { job: { status: phase === 'clarify' ? 'needs_clarification' : 'done', steps, current: steps.length } };
  }
  commit(state, label) {
    state.version = this.list.length + 1;
    this.list.push({ version: state.version, label, created_at: new Date().toISOString(), state: clone(state) });
    this.state = state;
    return { plan: this.state, changes: [] };
  }
  async getPlan(planId, view) {
    await this.load();
    if (view === 'manager') return { plan: clone(this.snap.manager.state), view: 'manager', hidden: this.snap.manager.hidden };
    return { plan: this.state, view: 'owner', uploaded_materials: this.files || [] };
  }
  async ops(planId, ops, label) {
    const s = clone(this.state);
    const dir = hid => s.directions.find(d => d.hypothesis_id === hid);
    let applied = 0;
    for (const op of ops) {
      const d = op.hypothesis_id ? dir(op.hypothesis_id) : null;
      if (op.op === 'edit_field' && d) { d[op.field] = op.text; applied++; }
      else if (op.op === 'set_list' && d) { d[op.field] = op.items; applied++; }
      else if (op.op === 'edit_step' && d?.steps[op.index]) { d.steps[op.index].text = op.text; applied++; }
      else if (op.op === 'estimate_step' && d?.steps[op.index]) { d.steps[op.index].estimated_minutes = op.minutes; applied++; }
      else if (op.op === 'add_step' && d) { d.steps.push({ when: op.when || 'Срок обсудить', text: op.text, estimated_minutes: 15 }); applied++; }
      else if (op.op === 'remove_step' && d?.steps[op.index]) { d.steps[op.index].removed = true; applied++; }
      else if (['read_book', 'reject_book', 'restore_books'].includes(op.op) && this.bookOp(s, op)) applied++;
      else if (op.op === 'set_support_role' && d && ['manager', 'project_lead', 'account', 'mentor'].includes(op.role)) { // support-role R13
        const was = d.support_role || 'manager';
        d.support_role = op.role; applied++;
        const need = d.manager_need, qs = s.meeting_questions || (s.meeting_questions = []);
        if (!need || (was === 'manager') === (op.role === 'manager')) continue;
        if (op.role === 'manager') qs.push({ text: need, why: `Нужно для направления «${d.title.charAt(0).toLowerCase()}${d.title.slice(1)}».` });
        else s.meeting_questions = qs.filter(q => q.text !== need);
      }
    }
    if (!applied) { const e = new Error('В демо зоны и состав плана не меняются. На рабочем сервисе эта правка пересоберёт план.'); e.status = 400; throw e; }
    return this.commit(s, label || 'правка');
  }
  /** Заготовки чата (R39). target: { hid, base } — пункт, из которого открыт чат */
  async tutor(planId, message, target = null) {
    // tester-feedback R7, E2: просьба про зону — подсказка и кнопка в окно зон, план не меняется
    const ask = zoneAsk(message);
    if (ask) return { plan: this.state, changes: [], ...zoneReply(this.state, ask, target?.base ? target.hid : null) }; // из зоны — только окно правки пункта
    const m = String(message).toLowerCase();
    if (/меньше времени|30 минут|сократи практик|уложить в 15/.test(m)) {
      const v = clone(this.snap.variants['time:1']);
      for (const d of v.directions) { const cur = this.state.directions.find(x => x.hypothesis_id === d.hypothesis_id); if (cur) { d.books = cur.books; d.reading_status = cur.reading_status; } } v.reading = clone(this.state.reading || null) || undefined; // книги не зависят от времени
      return { ...this.commit(v, 'правка через тьютора'), reply: 'Сократил практику под твоё время «до 1 часа в неделю»: действия стали короче, лишнее убрано.' };
    }
    if (/книг|литератур|почитать/.test(m)) { // R27: список книг открытой зоны, план не меняется
      const hid = target?.hid || this.state.selected[0];
      const d = this.state.directions.find(x => x.hypothesis_id === hid);
      const books = d?.books || [];
      const reply = books.length
        ? `Книги для зоны «${d.title}» (добавить можно только книги из подборки):\n${books.map(b => `• ${b.t}${b.chapters?.[0] ? ` — начни с главы «${b.chapters[0].title}»` : ''}`).join('\n')}\n\nЕсли книга уже прочитана или не подходит, отметь это кнопкой под ней в блоке «Обучение» — я подставлю следующую.`
        : 'Книги из подборки по этой теме ты уже прочитал(а) или отложил(а). Дальше растёт не чтение, а опыт: пробуй действия из блока «Практика» и обсуждай это с руководителем.';
      return { plan: this.state, changes: [], reply };
    }
    if (/короч|сократ|упрост/.test(m)) {
      const s = clone(this.state);
      const hid = target?.hid || s.selected[0];
      const d = s.directions.find(x => x.hypothesis_id === hid);
      const base = target?.base || { op: 'edit_field', field: 'first_step_trigger' };
      if (d && base.op === 'edit_step' && d.steps[base.index]) d.steps[base.index].text = SHORT(d.steps[base.index].text);
      else if (d && base.op === 'set_list' && Array.isArray(d[base.field])) d[base.field] = d[base.field].slice(0, 2);
      else if (d && typeof d[base.field] === 'string') d[base.field] = SHORT(d[base.field]);
      return { ...this.commit(s, 'правка через тьютора'), reply: 'Сделал формулировку короче, смысл сохранил.' };
    }
    return { plan: this.state, changes: [], reply: 'В демо доступны примеры ниже.', demo_examples: true };
  }
  /** R29: книги демо по подборке зоны из снимка (порядок R13, до трёх, без повторов между зонами) */
  bookOp(s, op) {
    const r = s.reading ||= { read: [], rejected: {} };
    r.read ||= []; r.rejected ||= {};
    if (op.op === 'read_book') { if (r.read.includes(op.book_id)) return false; r.read.push(op.book_id); }
    else if (op.op === 'reject_book') { const l = r.rejected[op.hypothesis_id] ||= []; if (l.includes(op.book_id)) return false; l.push(op.book_id); }
    else { if (!r.rejected[op.hypothesis_id]?.length) return false; delete r.rejected[op.hypothesis_id]; }
    const taken = new Set();
    for (const hid of s.selected || []) {
      const d = s.directions.find(x => x.hypothesis_id === hid);
      const pool = this.snap.books?.[hid] || [];
      if (!d || !pool.length) continue;
      const rej = r.rejected[hid] || [];
      d.books = pool.filter(b => !r.read.includes(b.id) && !rej.includes(b.id) && !taken.has(b.id)).slice(0, 3);
      d.books.forEach(b => taken.add(b.id));
      d.reading_status = { state: d.books.length ? 'books' : 'exhausted', rejected: rej.length };
    }
    return true;
  }
  async pickLiterature() { const e = new Error('В демо литература уже подобрана.'); e.status = 400; throw e; }
  async versions() { return { versions: this.list.map(({ state, ...v }) => v) }; }
  async restore(planId, v) { const ver = this.list.find(x => x.version === Number(v)); return this.commit(clone(ver.state), `возврат к версии ${v}`); }
  async send() { return { ok: true, demo: true }; }
}
export const DEMO_CHAT = ['Сделай короче', 'Меньше времени на практику', 'Какие книги почитать?'];
