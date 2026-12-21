// specs/support-role.md
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as V from '../src/views.js';
import * as M from '../src/model.js';
import { DemoApi } from '../src/api.js';

const raw = fs.readFileSync(new URL('../demo/plan_demo.json', import.meta.url), 'utf8');
const snap = JSON.parse(raw);
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const NEED = 'Договориться, кто ведёт переписку с клиентом';
/** Готовый план демо, у первой зоны — своя просьба и роль */
const planWith = role => {
  const p = structuredClone(snap.ready);
  const d = p.directions.find(x => x.hypothesis_id === p.selected[0]);
  d.manager_need = NEED;
  if (role === undefined) delete d.support_role; else d.support_role = role;
  return { p, d };
};

test('R1, E1, E2: роль по умолчанию — руководитель', () => {
  assert.deepEqual(M.SUPPORT_ROLES.map(r => r[0]), ['manager', 'project_lead', 'account', 'mentor']);
  assert.equal(M.supportRole({}), 'manager');
  assert.equal(M.supportRole({ support_role: 'client' }), 'manager');
  assert.equal(M.supportRole({ support_role: 'mentor' }), 'mentor');
});

test('R8: заголовок раздела зоны и подпись поля по роли, без поля — как раньше', () => {
  assert.equal(M.supportTitle({ support_role: 'account' }), 'Что нужно от аккаунт-менеджера проекта');
  assert.equal(M.supportTitle({ support_role: 'project_lead' }), 'Что нужно от руководителя проекта');
  assert.equal(M.supportTitle({ support_role: 'mentor' }), 'Что нужно от наставника');
  assert.equal(M.supportTitle({}), 'Что нужно от руководителя');
  const { p } = planWith('account');
  const z = M.zones(p)[0];
  assert.equal(M.blockItems(p, z, 4)[0].label, 'Что нужно от аккаунт-менеджера проекта');
  assert.ok(V.docBody(p).includes('<h3>Что нужно от аккаунт-менеджера проекта</h3>'), 'документ шага 4');
  assert.ok(V.wordHTML(p).includes('<h3>Что нужно от аккаунт-менеджера проекта</h3>'), 'Word');
  const old = planWith(undefined).p;
  assert.ok(V.docBody(old).includes('<h3>Что нужно от руководителя</h3>'));
  assert.ok(!V.docBody(old).includes('Обсудить с другими'), 'E1: без поля раздела нет');
});

test('R6: «Обсудить с другими» с ролью, после «Общих вопросов» и до «Стоит проверить» — в документе, Word и у руководителя', () => {
  const { p } = planWith('account');
  p.guesses = [{ text: 'Проверить догадку', missing: 'отзыв коллеги' }];
  const others = M.otherSupport(p);
  assert.equal(others.length, 1);
  assert.equal(others[0].role, 'Аккаунт-менеджер проекта');
  assert.equal(others[0].why, `Нужно для направления «${M.zoneTitle(M.zones(p)[0])}».`);
  for (const html of [V.docBody(p), V.wordHTML(p), V.finalHTML({ mvPlan: p, hint: '' }, { manager: true })]) {
    const at = html.indexOf('Обсудить с другими');
    assert.ok(at > 0, 'раздел есть');
    assert.ok(html.includes(`<b>Аккаунт-менеджер проекта:</b> ${NEED}`));
    if (html.includes('Общие вопросы')) assert.ok(html.indexOf('Общие вопросы') < at);
    assert.ok(at < html.indexOf('Стоит проверить'));
  }
});

test('R7: только «Обсудить с другими» — без «Общих вопросов к встрече нет»', () => {
  const { p } = planWith('mentor');
  p.meeting_questions = []; p.guesses = [];
  for (const html of [V.docBody(p), V.wordHTML(p)]) {
    assert.ok(html.includes('Обсудить с другими'));
    assert.ok(!html.includes('Общих вопросов к встрече нет'));
  }
});

test('E3, E5: пустая просьба и снятая зона не попадают в «Обсудить с другими»', () => {
  const { p, d } = planWith('account');
  d.manager_need = null;
  assert.deepEqual(M.otherSupport(p), []);
  const q = planWith('account').p;
  q.selected = q.selected.slice(1);
  assert.deepEqual(M.otherSupport(q), []);
});

test('R9, R10: «У кого» в ручной правке manager_need и операция set_support_role', () => {
  const ed = app.slice(app.indexOf('function editDialog'), app.indexOf('function addStepDialog'));
  assert.match(ed, /let role = M\.supportRole\(item\.d\);/);
  assert.match(ed, /field === 'manager_need' && stepIndex == null \? `<label for=supportRole>У кого<\/label><select id=supportRole>/);
  assert.match(ed, /\$\{rolePick\(\)\}/);
  assert.match(ed, /if \(role !== M\.supportRole\(item\.d\)\) ops\.push\(\{ op: 'set_support_role', hypothesis_id: hid, role \}\); \/\/ support-role R10\n\s+if \(!ops\.length\) return closeModal\(\);/);
});

test('R12: в чат-режиме и тьюторе смены роли нет', () => {
  const tutorCalls = app.match(/api\.tutor\([^)]*\)/g) || [];
  assert.ok(tutorCalls.length > 0);
  assert.equal((app.match(/set_support_role/g) || []).length, 1, 'операция отправляется только из ручной правки');
});

test('R13: демо меняет роль и переносит вопрос встречи туда и обратно', async () => {
  const api = new DemoApi('demo.json', async () => ({ json: async () => JSON.parse(raw) }));
  await api.load();
  api.commit(JSON.parse(JSON.stringify(api.snap.ready)), 'готовый план');
  const hid = api.state.selected[0];
  const need = api.state.directions.find(d => d.hypothesis_id === hid).manager_need;
  assert.ok(need && api.state.meeting_questions.some(q => q.text === need), 'в снимке просьба во встрече');
  await api.ops('demo', [{ op: 'set_support_role', hypothesis_id: hid, role: 'account' }], 'правка вручную');
  assert.equal(api.state.directions.find(d => d.hypothesis_id === hid).support_role, 'account');
  assert.ok(!api.state.meeting_questions.some(q => q.text === need));
  assert.ok(M.otherSupport(api.state).some(o => o.text === need));
  await api.ops('demo', [{ op: 'set_support_role', hypothesis_id: hid, role: 'manager' }], 'правка вручную');
  assert.equal(api.state.meeting_questions.filter(q => q.text === need).length, 1);
  await assert.rejects(api.ops('demo', [{ op: 'set_support_role', hypothesis_id: hid, role: 'boss' }]));
});
