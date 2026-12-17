// HttpApi против настоящего шлюза ipr-core в памяти. Пропускается, если рядом нет ../core.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HttpApi } from '../src/api.js';

const core = new URL('../../core/gateway/src/', import.meta.url);
const has = fs.existsSync(new URL('app.js', core));

test('R40–R46: маршруты клиента совпадают с маршрутами шлюза', { skip: !has && 'нет ../core' }, async () => {
  const { createApp } = await import(new URL('app.js', core));
  const { MemoryStore } = await import(new URL('store/memory.js', core));
  const { MockLangflow } = await import(new URL('langflow.js', core));
  const jobs = [];
  const app = createApp({
    store: new MemoryStore(), client: new MockLangflow(new URL('../../core/cases/case_b_kovaleva/reference', import.meta.url).pathname),
    mailer: async () => {}, queue: { enqueue: async id => { jobs.push(app.runBuildJob(id)); } }, secret: 't', webUrl: 'https://t/', dev: true,
  });
  const seen = [];
  const fetchImpl = async (url, o) => {
    const u = new URL(url, 'http://x');
    seen.push(`${o.method} ${u.pathname}`);
    const r = await app.handle({ method: o.method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers: { 'x-dev-user': 'web@test' }, body: o.body ? JSON.parse(o.body) : {} });
    return { status: r.status, ok: r.status < 400, json: async () => r.body };
  };
  const api = new HttpApi('/api', fetchImpl);
  const b64 = s => Buffer.from(s).toString('base64');

  const { plan } = await api.createPlan({ profile: { name: 'Тест', role: 'Эксперт' }, tasks: ['Квартальная отчётность'], story: 'Отчёты приходится переписывать за коллег перед сдачей.', answers: { goal: { type: 'role' }, priority: 'Передать часть задач команде', time: '3' } });
  assert.equal(plan.answers.priority, 'Передать часть задач команде');
  const id = plan.plan_id;
  const up = await api.upload(id, 'заметки.txt', b64('Коллеги говорят, что я долго согласую отчёты и переделываю чужую работу.'), 'other');
  const extra = await api.upload(id, 'лишнее.txt', b64('Этот файл будет удалён до сборки плана.'));
  const mid = (extra.material || extra).id || (await api.getPlan(id)).uploaded_materials.at(-1).id;
  await api.deleteMaterial(id, mid);
  assert.ok(!(await api.getPlan(id)).uploaded_materials.some(m => m.id === mid));
  await api.saveProfile(id, { name: 'Тест Тестов' });
  const bj = await api.build(id);
  await Promise.all(jobs);
  const { job } = await api.job(bj.job_id);
  assert.ok(job.status);
  let p = (await api.getPlan(id)).plan;
  if (p.build_status === 'needs_clarification') {
    const answers = Object.fromEntries(p.clarifications.questions.map(q => [q.id, 'Не знаю']));
    await api.saveClarifications(id, p.version, answers);
    await api.submitClarifications(id, p.version, answers);
    await Promise.all(jobs);
    p = (await api.getPlan(id)).plan;
  }
  assert.ok(['ready', 'partial'].includes(p.build_status), p.build_status);
  const hid = p.selected[0];
  const r = await api.ops(id, [{ op: 'edit_field', hypothesis_id: hid, field: 'review_plan', text: 'Сверяться с планом в последнюю пятницу месяца' }], 'правка вручную');
  assert.equal(r.plan.directions.find(d => d.hypothesis_id === hid).review_plan, 'Сверяться с планом в последнюю пятницу месяца');
  // правка цели проходит проверку связи с зоной: без модели шлюз возвращает action_review, фронт показывает его текст
  const g = await api.ops(id, [{ op: 'edit_field', hypothesis_id: hid, field: 'goal', text: 'Отдавать отчёты команде и проверять по критериям' }], 'правка вручную');
  assert.ok(g.plan || g.action_review?.message);
  await api.setAnswer(id, 'time', '5');
  const vs = (await api.versions(id)).versions;
  await api.restore(id, vs[vs.length - 2].version);
  await api.getPlan(id, 'manager').catch(() => {});
  api.clientLog('feedback', { text: 'тест' });
  // остальные методы: маршрут должен существовать (любой ответ, кроме 404)
  const routeExists = async f => { try { await f(); } catch (e) { assert.notEqual(e.message, 'Нет такого адреса'); } };
  const cur = (await api.getPlan(id)).plan;
  await routeExists(() => api.replaceTasks(id, cur.version, ['Квартальная отчётность', 'Найм в команду']));
  await routeExists(() => api.retryDirections(id));
  await routeExists(() => api.send(id, 'boss@example.com'));
  await routeExists(() => api.authConfig());
  await routeExists(() => api.login('someone@example.com'));
  await routeExists(() => api.verify('bad-token'));
  await routeExists(() => api.listPlans());
  await routeExists(() => api.guest(''));
  const methods = Object.getOwnPropertyNames(HttpApi.prototype).filter(m => !['constructor', 'setSession', 'req', 'once'].includes(m));
  const called = new Set(seen.map(x => x.replace(/plan_[\w-]+|job_[\w-]+|m\d+$|\/\d+\//g, '*')));
  assert.ok(methods.length >= 20 && called.size >= 20, `методов ${methods.length}, маршрутов ${called.size}`);
});

test('backlog-2026-12-17 Z1–Z3: смена зоны возвращает job_id, зону достраивает очередь', { skip: !has && 'нет ../core' }, async () => {
  const { createApp } = await import(new URL('app.js', core));
  const { MemoryStore } = await import(new URL('store/memory.js', core));
  const { MockLangflow } = await import(new URL('langflow.js', core));
  const jobs = [];
  const app = createApp({
    store: new MemoryStore(), client: new MockLangflow(new URL('../../core/cases/case_b_kovaleva/reference', import.meta.url).pathname),
    mailer: async () => {}, queue: { enqueue: async id => { jobs.push(app.runBuildJob(id)); } }, secret: 't', webUrl: 'https://t/', dev: true,
  });
  const fetchImpl = async (url, o) => {
    const u = new URL(url, 'http://x');
    const r = await app.handle({ method: o.method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers: { 'x-dev-user': 'zones@test' }, body: o.body ? JSON.parse(o.body) : {} });
    return { status: r.status, ok: r.status < 400, json: async () => r.body };
  };
  const api = new HttpApi('/api', fetchImpl);
  const { plan } = await api.createPlan({ profile: { name: 'Тест', role: 'Эксперт' }, tasks: ['Квартальная отчётность'], story: 'Отчёты приходится переделывать за командой.', answers: {} });
  const id = plan.plan_id;
  await api.upload(id, 'заметки.txt', Buffer.from('Коллеги говорят, что я долго согласую отчёты и переделываю чужую работу. Я не передаю задачи команде.').toString('base64'), 'other');
  await api.build(id); await Promise.all(jobs);
  let p = (await api.getPlan(id)).plan;
  if (p.build_status === 'needs_clarification') {
    const answers = Object.fromEntries(p.clarifications.questions.map(q => [q.id, 'Не знаю']));
    await api.submitClarifications(id, p.version, answers); await Promise.all(jobs);
    p = (await api.getPlan(id)).plan;
  }
  // своя зона, как в окне «Добавить зону»: новая гипотеза без текста направления
  const spare = { id: `h${Math.max(0, ...(p.hypotheses || []).map(h => Number(String(h.id).slice(1)) || 0)) + 1}` };
  const r = await api.ops(id, [{ op: 'own_focus', text: 'Хочу научиться заранее договариваться о сроках с соседними отделами' }, { op: 'set_answer', key: 'prio', value: { selected: [...p.selected, spare.id] } }], 'своя зона');
  assert.ok(r.job_id, JSON.stringify(Object.keys(r)));
  assert.ok(r.plan.missing_directions.includes(spare.id));
  await Promise.all(jobs);
  const { job } = await api.job(r.job_id);
  assert.equal(job.phase, 'directions');
  const after = (await api.getPlan(id)).plan;
  assert.ok(after.directions.some(d => d.hypothesis_id === spare.id));
});

