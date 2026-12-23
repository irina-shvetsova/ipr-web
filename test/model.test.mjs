import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../src/model.js';

const snap = JSON.parse(fs.readFileSync(new URL('../demo/plan_demo.json', import.meta.url), 'utf8'));

const none = [-1, -1, -1, -1, -1];
test('R13: ответы на пять вопросов уходят в POST /plans в формате шлюза', () => {
  const own = ['Расти в своей роли', 'Отчёты приходится доделывать за команду', 'Быстро разбираться в новом', 'Часть действий осталась на потом', ''];
  assert.deepEqual(M.answersBody([-1, -1, -1, -1, 1], own), {
    goal: { type: 'role' }, priority: 'Отчёты приходится доделывать за команду',
    strengths: { selected: [], own: ['Быстро разбираться в новом'] }, prev_summary: 'Часть действий осталась на потом', time: '3',
  });
  assert.deepEqual(M.answersBody([-1, -1, -1, -1, 0], ['Понять, в каком направлении развиваться', '', '', '', '']), { goal: { type: 'search' }, time: '1' });
  assert.deepEqual(M.answersBody(none, ['Стать наставником', '', '', '', '']).goal, { type: 'own', text: 'Стать наставником' });
  // пустое поле не уходит
  assert.deepEqual(M.answersBody(none, ['  ', '', '', '', '']), {});
});

test('questions-and-workload R5: ответ на вопрос 1 → goal', () => {
  assert.deepEqual(M.goalOf('Расти в своей роли'), { type: 'role' });
  assert.deepEqual(M.goalOf(' Понять, в каком направлении развиваться '), { type: 'search' });
  assert.deepEqual(M.goalOf('Подготовиться к новой роли: тимлид'), { type: 'new_role', text: 'тимлид' });
  assert.deepEqual(M.goalOf('Расти в своей роли и взять найм'), { type: 'own', text: 'Расти в своей роли и взять найм' });
  // E5: новая роль без описания не принимается
  for (const t of ['Подготовиться к новой роли: ', 'Подготовиться к новой роли:']) {
    assert.equal(M.answered(0, none, [t, '', '', '', '']), false);
    assert.equal(M.answerError(0, none, [t, '', '', '', '']), 'Опиши роль хотя бы одной фразой');
  }
  // без двоеточия — свой ответ целиком
  assert.deepEqual(M.goalOf('Подготовиться к новой роли руководителя группы'), { type: 'own', text: 'Подготовиться к новой роли руководителя группы' });
  assert.deepEqual(M.goalOf('Подготовиться к новой роли'), { type: 'own', text: 'Подготовиться к новой роли' });
  assert.equal(M.answered(0, none, ['Подготовиться к новой роли', '', '', '', '']), true);
  assert.equal(M.answerMax(0, 'Подготовиться к новой роли руководителя'), 300);
  assert.equal(M.answerError(2, none, ['', '', '', '', '']), 'Напиши ответ или выбери подсказку');
});

test('questions-and-workload R2, R6: подсказки, подтверждение замены, лимиты и счётчик', () => {
  assert.equal(M.hintText(0, M.NEW_ROLE), 'Подготовиться к новой роли: ');
  assert.equal(M.hintText(1, 0), 'Мы несколько раз возвращаемся к уже согласованным требованиям');
  assert.equal(M.hintText(2, 1), 'Находить общий язык с людьми');
  assert.equal(M.replaceNeedsConfirm(2, ''), false);
  assert.equal(M.replaceNeedsConfirm(2, 'Находить общий язык с людьми'), false);
  assert.equal(M.replaceNeedsConfirm(2, 'Своё'), true);
  assert.deepEqual([0, 1, 2, 3].map(i => M.answerMax(i, '')), [300, 2000, 80, 500]);
  assert.equal(M.answerMax(0, 'Подготовиться к новой роли: x'), 'Подготовиться к новой роли: '.length + 500);
  assert.equal(M.answerCounter(2, 'x'.repeat(63)), '');
  assert.equal(M.answerCounter(2, 'x'.repeat(64)), '64 / 80');
});

test('questions-and-workload R11: ответ на вопрос 2 — story целиком и первые 500 знаков в priority', () => {
  const long = 'а'.repeat(1200);
  const b = M.createBody({ name: '', role: 'Эксперт', tasks: ['А'], story: 'старое', choice: none, own: ['', long, '', '', ''] });
  assert.equal(b.story, long);
  assert.equal(b.answers.priority, long.slice(0, 500));
});

test('ответы плана восстанавливаются в поля для «Мои данные» (R8, E2)', () => {
  const own = ['Подготовиться к новой роли: тимлид', 'Ситуация', 'Своё', 'Часть действий осталась на потом', ''];
  const back = M.choicesFromAnswers(M.answersBody([-1, -1, -1, -1, 2], own), 'Рабочая ситуация из плана');
  assert.deepEqual(back.own, ['Подготовиться к новой роли: тимлид', 'Рабочая ситуация из плана', 'Своё', 'Часть действий осталась на потом', '']);
  assert.equal(back.choice[4], 2);
  assert.equal(M.choicesFromAnswers({ goal: { type: 'role' } }).own[0], 'Расти в своей роли');
  assert.equal(M.choicesFromAnswers({ priority: 'Другое' }, '').own[1], ''); // E3: без development_request поле пустое
});

test('questions-and-workload R7, E1: старый черновик переносится в тексты полей', () => {
  const d = M.migrateDraft({ story: 'Отчёты доделываю сама', choice: [1, 0, 3, 2, 1], own: ['Тимлид', '', 'Своё', '', ''] });
  assert.deepEqual(d.own, ['Подготовиться к новой роли: Тимлид', 'Отчёты доделываю сама', 'Своё', 'У меня ещё не было ИПР', '']);
  assert.equal(d.choice[4], 1);
  assert.equal(d.v, M.DRAFT_V);
  assert.equal(M.migrateDraft({ story: '', choice: [0, 0, -1, -1, -1], own: [] }).own[1], 'Доводить задачи до результата в срок');
  const fresh = { v: M.DRAFT_V, own: ['a'], choice: [] };
  assert.equal(M.migrateDraft(fresh), fresh);
});

test('createBody обрезает пробелы и выкидывает пустые задачи', () => {
  const b = M.createBody({ name: ' Марина ', role: ' Эксперт ', tasks: ['А', ' ', 'Б '], choice: none, own: ['', ' x ', '', '', ''] });
  assert.deepEqual(b, { profile: { name: 'Марина', role: 'Эксперт' }, tasks: ['А', 'Б'], story: 'x', answers: { priority: 'x' } });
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
  assert.deepEqual(M.chipsFor({ base: { op: 'set_list', field: 'reflection' } }), ['Сделать конкретнее', 'Короче']);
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
  const choice = [-1, -1, -1, -1, 0];
  assert.equal(M.answered(0, choice, [M.NEW_ROLE_PREFIX, '', '', '', '']), false);
  const own = [M.NEW_ROLE_PREFIX + 'Руководитель группы аналитики', '', '', '', ''];
  assert.equal(M.answered(0, choice, own), true);
  assert.deepEqual(M.answersBody(choice, own).goal, { type: 'new_role', text: 'Руководитель группы аналитики' });
});
