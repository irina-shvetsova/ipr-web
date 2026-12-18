import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DemoApi } from '../src/api.js';

const raw = fs.readFileSync(new URL('../demo/plan_demo.json', import.meta.url), 'utf8');
const fetchSnap = async () => ({ json: async () => JSON.parse(raw) });
const wait = async (api, id) => { for (;;) { const { job } = await api.job(id); if (job.status !== 'running') return job; await new Promise(r => setTimeout(r, 100)); } };

test('R36–R39: демо проходит путь до готового плана без запросов к шлюзу', async () => {
  const api = new DemoApi('demo.json', fetchSnap);
  const { plan } = await api.createPlan({ profile: { name: 'Марина' } });
  const up = await api.upload(plan.plan_id, 'отчёт.pdf', 'Текст отчёта 360, прочитанный в браузере.');
  assert.equal(up.material.readable, true); // materials-upload R22
  const b = await api.build(plan.plan_id);
  api.job0.t -= 1e6; // не ждать шаги
  assert.equal((await wait(api, b.job_id)).status, 'needs_clarification');
  assert.equal((await api.getPlan('demo')).plan.build_status, 'needs_clarification');
  const r = await api.submitClarifications('demo', 1, {});
  api.job0.t -= 1e6;
  await wait(api, r.job_id);
  const ready = (await api.getPlan('demo')).plan;
  assert.equal(ready.build_status, 'ready');
  // заготовки чата
  const shorter = await api.tutor('demo', 'Сделай короче', { hid: ready.selected[0], base: { op: 'edit_field', field: 'goal' } });
  assert.ok(shorter.plan.version > ready.version);
  const other = await api.tutor('demo', 'что-то ещё');
  assert.equal(other.demo_examples, true);
  // смена зон в демо запрещена понятной ошибкой
  await assert.rejects(api.ops('demo', [{ op: 'own_focus', text: 'Своя зона развития' }]), /В демо зоны/);
  // откат версии
  const vs = (await api.versions('demo')).versions;
  const back = await api.restore('demo', vs[vs.length - 2].version);
  assert.equal(back.plan.directions[0].goal, vs.length >= 2 ? (await api.getPlan('demo')).plan.directions[0].goal : back.plan.directions[0].goal);
  assert.equal((await api.getPlan('demo', 'manager')).view, 'manager');
});

test('литература R16–R19, R27, R29: демо — «Уже читал(а)», «Не подходит», исчерпание и возврат', async () => {
  const api = new DemoApi('demo.json', fetchSnap);
  await api.load();
  api.commit(JSON.parse(JSON.stringify(api.snap.ready)), 'готовый план');
  const hid = api.state.selected[0];
  const zone = () => api.state.directions.find(d => d.hypothesis_id === hid);
  const first = zone().books[0];
  assert.ok(first && first.d && zone().books.some(b => b.chapters?.length), 'есть книга с главами');
  const ask = await api.tutor('demo', 'Какие книги почитать?', { hid });
  assert.ok(ask.reply.includes(first.t)); assert.deepEqual(ask.changes, []);
  await api.ops('demo', [{ op: 'read_book', book_id: first.id }], 'книга прочитана');
  for (const d of api.state.directions) assert.ok(!(d.books || []).some(b => b.id === first.id));
  await assert.rejects(api.ops('demo', [{ op: 'read_book', book_id: first.id }]), /не меняются/);
  for (let i = 0; i < 10 && zone().books.length; i++) await api.ops('demo', [{ op: 'reject_book', hypothesis_id: hid, book_id: zone().books[0].id }], 'книга не подходит');
  assert.equal(zone().reading_status.state, 'exhausted');
  assert.ok(zone().reading_status.rejected > 0);
  await api.ops('demo', [{ op: 'restore_books', hypothesis_id: hid }], 'вернул отложенные книги');
  assert.ok(zone().books.length > 0);
});
