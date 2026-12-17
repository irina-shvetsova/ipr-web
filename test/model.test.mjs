import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../src/model.js';

const snap = JSON.parse(fs.readFileSync(new URL('../demo/plan_demo.json', import.meta.url), 'utf8'));

test('R13: ответы на пять вопросов уходят в POST /plans в формате шлюза', () => {
  const own = ['', '', 'Быстро разбираться в новом', '', ''];
  assert.deepEqual(M.answersBody([0, 2, M.OWN, 1, 1], own), {
    goal: { type: 'role' }, priority: 'Передать часть задач команде',
    strengths: { selected: [], own: ['Быстро разбираться в новом'] }, prev_summary: 'Часть действий осталась на потом', time: '3',
  });
  assert.deepEqual(M.answersBody([2, -1, -1, -1, 0], Array(5).fill('')), { goal: { type: 'search' }, time: '1' });
  assert.deepEqual(M.answersBody([M.OWN, -1, -1, -1, -1], ['Стать наставником', '', '', '', '']).goal, { type: 'own', text: 'Стать наставником' });
  // пустой свой вариант не уходит
  assert.deepEqual(M.answersBody([M.OWN, -1, -1, -1, -1], ['  ', '', '', '', '']), {});
});

test('ответы плана восстанавливаются в выбор вариантов для «Мои данные»', () => {
  const choice = [0, 2, M.OWN, 1, 2], own = ['', '', 'Своё', '', ''];
  const back = M.choicesFromAnswers(M.answersBody(choice, own));
  assert.deepEqual(back.choice, choice);
  assert.equal(back.own[2], 'Своё');
});

test('createBody обрезает пробелы и выкидывает пустые задачи', () => {
  const b = M.createBody({ name: ' Марина ', role: ' Эксперт ', tasks: ['А', ' ', 'Б '], story: ' x ', choice: [-1, -1, -1, -1, -1], own: [] });
  assert.deepEqual(b, { profile: { name: 'Марина', role: 'Эксперт' }, tasks: ['А', 'Б'], story: 'x', answers: {} });
});

test('R3: stepFor ведёт открытый план на нужный шаг', () => {
  assert.equal(M.stepFor({ build_status: 'needs_clarification' }), 'clarify');
  assert.equal(M.stepFor({ build_status: 'needs_more_evidence' }), 'clarify');
  for (const s of ['ready', 'partial', 'materials_changed']) assert.equal(M.stepFor({ build_status: s }), 'work');
  assert.equal(M.stepFor({ build_status: 'ready' }, { status: 'running' }), 'build');
  assert.equal(M.stepFor({}), 'build');
});

test('R24: каждое содержательное поле направления попадает в один из пяти блоков', () => {
  const plan = snap.ready;
  const service = new Set(['hypothesis_id', 'kb_card_id', 'weekly_minutes', 'reading_status', 'competency_ids']);
  for (const z of M.zones(plan)) {
    const shown = new Set([0, 1, 2, 3, 4].flatMap(k => M.blockItems(plan, z, k).flatMap(it => [it.field, ...(it.also || [])])));
    for (const [f, v] of Object.entries(z.direction)) {
      if (service.has(f) || v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
      assert.ok(shown.has(f), `поле ${f} зоны ${z.hid} не показано`);
    }
  }
});

test('R24: пустые поля не показываются, подводные камни сгруппированы в «Практике»', () => {
  const plan = structuredClone(snap.ready);
  const z = M.zones(plan)[0];
  z.direction.comfort = '';
  z.direction.criteria = [];
  const p = M.blockItems(plan, z, 1);
  assert.ok(!p.some(it => it.field === 'comfort'));
  assert.ok(p.filter(it => it.group === 'Подводные камни').length >= 1);
  assert.ok(!M.blockItems(plan, z, 0).some(it => it.field === 'criteria'));
});

test('недостроенная зона помечается missing', () => {
  const plan = structuredClone(snap.ready);
  plan.missing_directions = [plan.selected[0]];
  assert.equal(M.zones(plan)[0].missing, true);
});

test('zoneOptions предлагает только невыбранные гипотезы', () => {
  // в снимке h2 — симптом h1 и в ранжирование не входит, поэтому вариантов нет
  assert.deepEqual(M.zoneOptions(snap.ready), []);
  const plan = { ...snap.ready, selected: ['h1'] };
  const opts = M.zoneOptions(plan);
  assert.deepEqual(opts.map(o => o.hid), ['h3']);
  assert.ok(opts[0].topic && opts[0].reason);
});

test('esc экранирует разметку', () => {
  assert.equal(M.esc('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
});

test('editOp: список по строкам, текст без краевых пробелов', () => {
  assert.deepEqual(M.editOp({ op: 'set_list', hypothesis_id: 'h1', field: 'criteria' }, 'а\n\n б '), { op: 'set_list', hypothesis_id: 'h1', field: 'criteria', items: ['а', 'б'] });
  assert.deepEqual(M.editOp({ op: 'edit_field', hypothesis_id: 'h1', field: 'goal' }, ' x '), { op: 'edit_field', hypothesis_id: 'h1', field: 'goal', text: 'x' });
});

test('changedTexts находит изменённый пункт блока', () => {
  const after = structuredClone(snap.ready);
  const hid = after.selected[0];
  after.directions.find(d => d.hypothesis_id === hid).first_step_trigger = 'Новый первый шаг';
  const ch = M.changedTexts(snap.ready, after, hid, 1);
  assert.equal(ch.length, 1);
  assert.equal(ch[0].text, 'Новый первый шаг');
  assert.deepEqual(ch[0].op, { op: 'edit_field', hypothesis_id: hid, field: 'first_step_trigger' });
});

test('tester-feedback F2: понятный текст отказа и кнопка «Сменить зону» только для другого навыка', () => {
  const unclear = { message: 'Правка пока не сохранена.', assessments: [
    { status: 'aligned', reason: 'Подходит к зоне.' },
    { status: 'unclear', reason: 'Не виден результат.', suggestion: 'Добавь, сколько времени уходит на проверку.' },
  ] };
  assert.equal(M.reviewText(unclear), 'Не понятно, какой навык тренирует это действие: Не виден результат. Совет: Добавь, сколько времени уходит на проверку.');
  assert.ok(!M.reviewHTML(unclear, 'h1').includes('Сменить зону'));
  const other = { assessments: [{ status: 'different_zone', hypothesis_id: 'h2', reason: 'действие учит развивать людей, а не отдавать задачи.' }] };
  assert.equal(M.reviewText(other), 'Это действие развивает другой навык: действие учит развивать людей, а не отдавать задачи. Если хочешь развивать его, смени зону.');
  assert.ok(M.reviewHTML(other, 'h1').includes('data-act="zone-replace" data-hid="h2"'));
  assert.ok(M.reviewHTML({ assessments: [{ status: 'different_zone', reason: 'x<y' }] }, 'h1').includes('data-hid="h1"'));
  assert.ok(M.reviewHTML({ assessments: [{ status: 'different_zone', reason: 'x<y' }] }, 'h1').includes('x&lt;y'));
  assert.equal(M.reviewText({ assessments: [{ status: 'unavailable', reason: 'сырой текст' }] }), 'Не удалось проверить связь действия с зоной. Правка не внесена, попробуй ещё раз.');
  assert.equal(M.reviewText(null), '');
});

test('tester-feedback F3: кнопки быстрых правок по полю', () => {
  assert.deepEqual(M.chipsFor({ base: { op: 'set_list', field: 'reflection' } }), ['Короче', 'Добавить вопрос о прогрессе']);
  assert.deepEqual(M.chipsFor({ base: { op: 'edit_field', field: 'basis' } }), ['Объяснить подробнее']);
  assert.deepEqual(M.chipsFor({ base: { op: 'edit_step', index: 0 } }), ['Упростить действие', 'Уложить в 15 минут']);
  assert.deepEqual(M.chipsFor({ base: { op: 'edit_field', field: 'feedback_plan' }, text: 'Спроси коллегу' }), ['Предложить другой формат']);
  assert.deepEqual(M.chipsFor({ base: { op: 'edit_field', field: 'feedback_plan' }, text: 'Спроси наставника' }), ['Предложить другой формат', 'Без наставника']);
  assert.deepEqual(M.chipsFor({ base: { op: 'edit_field', field: 'unknown' } }), []);
});

test('tester-feedback F4–F6: подписи полей и навык под названием зоны', () => {
  const plan = snap.ready, z = M.zones(plan)[0];
  const items = M.blockItems(plan, z, 0);
  assert.ok(!items.some(it => it.label === 'Навык'));
  assert.equal(items.filter(it => it.label === 'Почему эта зона').length <= 1, true);
  if (z.direction.basis) assert.ok(items.some(it => it.field === 'basis' && it.label === 'Что видно в материалах'));
  if (z.direction.first_month?.length) assert.ok(M.blockItems(plan, z, 1).some(it => it.field === 'first_month' && it.label === 'Как начать: первые недели'));
});

test('tester-feedback F10: «новая роль» требует описания и уходит как new_role', () => {
  const choice = [M.NEW_ROLE, 0, 0, 0, 0];
  assert.equal(M.answered(0, choice, ['', '', '', '', '']), false);
  assert.ok(M.needsText(0, M.NEW_ROLE) && !M.needsText(1, M.NEW_ROLE));
  const own = ['Руководитель группы аналитики', '', '', '', ''];
  assert.equal(M.answered(0, choice, own), true);
  assert.deepEqual(M.answersBody(choice, own).goal, { type: 'new_role', text: 'Руководитель группы аналитики' });
});
