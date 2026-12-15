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
