import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as V from '../src/views.js';
import { BLOCKS } from '../src/model.js';

const snap = JSON.parse(fs.readFileSync(new URL('../demo/plan_demo.json', import.meta.url), 'utf8'));
const EVIL = '<img src=x onerror=alert(1)>';

test('R4: текст из плана не попадает в разметку как HTML', () => {
  const plan = structuredClone(snap.ready);
  plan.profile.name = EVIL;
  plan.directions[0].goal = EVIL;
  const html = V.docBody(plan) + V.finalHTML({ plan, hint: '' });
  assert.ok(!html.includes(EVIL));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('R33: документ содержит все пять блоков по порядку', () => {
  const html = V.docBody(snap.ready);
  let at = -1;
  for (const b of BLOCKS) { const i = html.indexOf(b, at + 1); assert.ok(i > at, `блок ${b}`); at = i; }
});

test('вид руководителя без кнопок правки и отправки', () => {
  const html = V.finalHTML({ mvPlan: snap.manager.state, hint: '' }, { manager: true });
  assert.ok(!html.includes('data-act="edit"'));
  assert.ok(!html.includes('send-open'));
  assert.ok(html.includes('download-doc'));
});

test('R34: Word без интерактивных элементов', () => {
  const html = V.wordHTML(snap.ready);
  assert.ok(!/<details|<button|data-act/.test(html));
  assert.ok(html.includes('План развития на квартал'));
});

test('шаг 3: правка пунктов есть, у шагов практики своя кнопка', () => {
  const U = { plan: snap.ready, zoneBusy: new Set(), hint: '' };
  const html = V.workHTML(U, 1, 'подсказка');
  assert.ok(html.includes('data-step="0"'));
  assert.ok(html.includes('Подводные камни'));
});

test('R37: шаги до самого дальнего пройденного кликабельны, даже если вернулись назад', () => {
  const html = V.navHTML(0, { reached: 3 });
  for (const s of [1, 2, 3]) assert.ok(html.includes(`data-stage="${s}"`), `шаг ${s}`);
  assert.ok(!V.navHTML(1).includes('data-stage="2"'));
});

test('R20/R3: экран уточнений без вопросов не падает и предлагает пересборку', () => {
  const html = V.clarifyHTML({ plan: { build_status: 'materials_changed', clarifications: null }, ci: 0, clar: {}, hint: '' });
  assert.ok(html.includes('data-act="rebuild"'));
});

test('«Мои планы»: строка показывает роль, статус и дату, новые сверху', () => {
  const U = { plans: [
    { plan_id: 'p1', role: 'owner', name: 'Марина', version: 2, job_role: 'Руководитель группы', build_status: 'ready', updated_at: '2026-12-01T10:00:00Z' },
    { plan_id: 'p2', role: 'owner', name: 'Марина', version: 1, job_role: 'Менеджер проектов', build_status: null, updated_at: '2026-12-16T10:00:00Z' },
  ] };
  const html = V.plansHTML(U);
  assert.ok(html.indexOf('p2') < html.indexOf('p1'), 'новый план выше');
  assert.match(html, /Руководитель группы · Готов · 1 декабря/);
  assert.match(html, /Менеджер проектов · Черновик · 16 декабря/);
});

test('«Мои данные»: обязательные поля со звёздочкой, «по желанию» больше нет', () => {
  const html = V.dataHTML({ d: { role: '', tasks: [], taskDraft: '', story: '', name: '', files: [], notes: [], choice: [], own: [] }, bad: null, hint: '' });
  assert.equal((html.match(/class=req aria-hidden=true>\*/g) || []).length, 3);
  assert.doesNotMatch(html, /по желанию/);
});
