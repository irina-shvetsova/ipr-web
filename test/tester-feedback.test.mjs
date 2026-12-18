// tester-feedback-2026-12-18: зоны через чат в демо, рекомендация по времени, подписи, кнопки быстрых правок
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DemoApi } from '../src/api.js';
import * as M from '../src/model.js';
import * as V from '../src/views.js';

const raw = fs.readFileSync(new URL('../demo/plan_demo.json', import.meta.url), 'utf8');
const snap = JSON.parse(raw);
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const withTime = (time, n = null) => {
  const plan = structuredClone(snap.ready);
  if (time == null) delete plan.answers.time; else plan.answers.time = time;
  if (n != null) plan.selected = plan.selected.slice(0, n);
  return plan;
};
const work = plan => V.workHTML({ plan, zoneBusy: new Set(), hint: '' }, 0, '');

test('R7, R3: в демо «добавь зону …» даёт кнопку в окно зон с текстом, план не меняется', async () => {
  const api = new DemoApi('demo.json', async () => ({ json: async () => JSON.parse(raw) }));
  await api.load();
  api.state = structuredClone(snap.ready);
  const v0 = api.state.version;
  const r = await api.tutor('demo', 'Добавь другую зону развития — про обучение сотрудников проактивности');
  assert.equal(r.reply, 'Добавить зону можно в окне выбора зон. Я подставил твой текст, проверь его');
  assert.deepEqual(r.ui_action, { kind: 'zone_add', text: 'обучение сотрудников проактивности' });
  assert.equal(r.plan.version, v0);
  // E1: без описания
  assert.deepEqual((await api.tutor('demo', 'добавь ещё зону')).ui_action, { kind: 'zone_add', text: '' });
  // префикс блока из чата не мешает
  const hid = api.state.selected[0];
  const z = await api.tutor('demo', 'Зона «X», блок «Зоны развития», пункт «Цель»: замени зону на наставничество', { hid, base: { op: 'edit_field', hypothesis_id: hid, field: 'goal' } });
  assert.deepEqual(z.ui_action, { kind: 'zone_replace', text: 'наставничество', hid });
  // общий чат с зоной из списка (без base) — вопрос с названиями
  const g = await api.tutor('demo', 'Зона «X», блок «Зоны развития»: замени зону на наставничество', { hid });
  assert.equal(g.ui_action, undefined);
  assert.match(g.reply, /^Какую зону заменить: /);
  // обычная правка в окне шага не принимается за зону
  assert.equal((await api.tutor('demo', 'Зона «X», блок «Практика», пункт «Январь: действие»: добавь шаг в этой зоне')).ui_action, undefined);
});

test('E2, R4, R5: в демо при 3 зонах — «Заменить» из окна зоны, вопрос с названиями из общего чата', () => {
  const plan = structuredClone(snap.ready);
  const third = { ...structuredClone(plan.directions[0]), hypothesis_id: 'h9', title: 'Третья зона' };
  plan.directions.push(third); plan.hypotheses.push({ ...plan.hypotheses[0], id: 'h9', topic: 'Третья' }); plan.selected = [...plan.selected, 'h9'];
  const ask = M.zoneAsk('добавь зону про переговоры');
  const fromZone = M.zoneReply(plan, ask, 'h9');
  assert.equal(fromZone.reply, 'В плане уже три зоны. Замени одну из них');
  assert.deepEqual(fromZone.ui_action, { kind: 'zone_replace', text: 'переговоры', hid: 'h9' });
  const general = M.zoneReply(plan, ask);
  assert.equal(general.ui_action, undefined);
  assert.match(general.reply, /Какую зону заменить: «.+», «.+» или «Третья зона»\?$/);
  assert.match(M.zoneReply(plan, M.zoneAsk('убери зону')).reply, /^Какую зону убрать: /);
  assert.deepEqual(M.zoneReply(plan, M.zoneAsk('убери зону'), 'h9').ui_action, { kind: 'zone_remove', hid: 'h9' });
});

test('R6: подписи кнопок и подстановка текста в окно зон', () => {
  assert.deepEqual(M.UI_ACTION_LABELS, { zone_add: 'Добавить зону →', zone_replace: 'Заменить зону →', zone_remove: 'Убрать зону →' });
  assert.match(app, /function zoneDialog\(replaceHid = null, text = ''\)/);
  assert.match(app, /<textarea id=ownText[^>]*>\$\{esc\(text\)\}<\/textarea>/);
  assert.match(app, /if \(uiKind === 'zone_remove'\) removeZoneDialog\(uiHid\);\s*else zoneDialog\(uiKind === 'zone_replace' \? uiHid : null, uiText \|\| ''\);/);
  // кнопка есть и в общем чате, и в окне правки пункта
  assert.match(app, /say\(false, r\.reply \|\| 'План не изменился\.', uiActionHTML\(r\.reply, r\.ui_action\)\)/);
  assert.match(app, /turns\.push\(\[q\.trim\(\), r\.reply \|\| '', uiActionHTML\(r\.reply, r\.ui_action\)\]\)/);
});

test('R12: в окне правки нет приписки «Этот пункт ИИ не изменил»', () => {
  assert.ok(!app.includes('Этот пункт ИИ не изменил'));
});

test('R14, R15, E5: черновик в «Предложение ИИ», «Применить» отправляет review_confirmed', () => {
  assert.match(app, /if \(r\.draft\) \{ result = r\.draft;/);
  assert.match(app, /draftNote \? \{ review_confirmed: true, review_note: draftNote \} : \{\}/);
  assert.match(app, /else \{ draftNote = ''; showResult = false; \}/);
  assert.match(app, /\$\{showResult \? `<div class=result><label for=suggestion>Предложение ИИ/);
});

test('R16, R17, E7: «Удалить действие» с подтверждением и «Вернуть» на 8 секунд', () => {
  assert.ok(app.includes('<button class=danger id=erase>Удалить действие</button>'));
  assert.ok(!app.includes('Удалить запись'));
  assert.equal(M.removeStepQuestion('Январь'), 'Действие на январь исчезнет из плана. Удалить?');
  assert.equal(M.removeStepQuestion('Каждую неделю'), 'Действие на каждую неделю исчезнет из плана. Удалить?');
  assert.match(app, /toast\('Действие удалено', \{ label: 'Вернуть', version: U\.plan\.version/);
  assert.match(app, /api\.restore\(U\.planId, before\)/);
  assert.match(app, /setTimeout\(hideToast, action \? 8000 : 4200\)/);
  assert.match(app, /if \(toastUndo && plan\.version !== toastUndo\.version\) hideToast\(\);/);
});

test('R18: поле first_step_trigger подписано «Ситуация для практики» в блоке и в документе', () => {
  const z = M.zones(snap.ready)[0];
  const items = [0, 1, 2, 3, 4].flatMap(k => M.blockItems(snap.ready, z, k));
  assert.equal(items.find(it => it.field === 'first_step_trigger')?.label, 'Ситуация для практики');
  const doc = V.finalHTML({ plan: snap.ready, hint: '' });
  assert.ok(doc.includes('Ситуация для практики') && !doc.includes('Первый шаг'));
});

test('R19: строка нагрузки словами, при превышении — совет', () => {
  assert.equal(M.workloadText({ peak: 13, budget: 48, over: false }), 'Практика займёт до 13 мин в самую загруженную неделю. На действия у тебя около 48 мин в неделю, остальное — запас');
  assert.equal(M.workloadText({ peak: 70, budget: 48, over: true }), 'Практика займёт до 70 мин в самую загруженную неделю — больше, чем 48 мин на действия. Сократи действия или согласуй больше времени');
  const html = V.workHTML({ plan: snap.ready, zoneBusy: new Set(), hint: '' }, 1, '');
  assert.ok(html.includes('<small>Нагрузка</small><p>Практика займёт до 20 мин'));
  assert.ok(!html.includes('Пик в неделю'));
});

test('R20: кнопок «Как применить в работе», «Добавить вопрос о прогрессе», «Реже или чаще» нет', () => {
  for (const field of ['learning_goal', 'reflection', 'review_plan']) {
    assert.deepEqual(M.chipsFor({ base: { op: field === 'reflection' ? 'set_list' : 'edit_field', field } }), ['Сделать конкретнее', 'Короче'], field);
  }
  const src = fs.readFileSync(new URL('../src/model.js', import.meta.url), 'utf8');
  for (const t of ['Как применить в работе', 'Добавить вопрос о прогрессе', 'Реже или чаще']) assert.ok(!src.includes(`'${t}'`), t);
});

test('R21: рекомендованное число зон по времени, как TIME_OPTIONS в core', () => {
  assert.deepEqual(['1', '3', '5', '0'].map(t => M.recommendedZones(withTime(t))), [1, 2, 3, 1]);
  assert.equal(M.recommendedZones(withTime(null)), null);
});

test('R22, R23, DoD: «до 1 часа» и 2 зоны — подзаголовок, «2 зоны · рекомендуем 1» и предупреждение', () => {
  const html = work(withTime('1'));
  assert.ok(html.includes('<p>С твоим временем (до 1 часа в неделю) лучше 1 зона. Проверь, подходят ли тебе навыки и ожидаемые результаты.</p>'));
  assert.ok(html.includes('<span>2 зоны · рекомендуем 1</span>'));
  assert.ok(html.includes('Зон больше, чем помещается в твоё время: действия придётся сокращать'));
  assert.ok(html.includes('data-act="zone-add"'), '«+ Добавить зону» остаётся, пока зон меньше трёх');
});

test('R22, R23: «2–3 часа» — 2 зоны без предупреждения; «сейчас не до этого»; «от 4 часов» — прежний подзаголовок', () => {
  const two = work(withTime('3'));
  assert.ok(two.includes('С твоим временем (2–3 часа в неделю) лучше 2 зоны.'));
  assert.ok(two.includes('<span>2 зоны · рекомендуем 2</span>'));
  assert.ok(!two.includes('Зон больше'));
  const one = work(withTime('3', 1));
  assert.ok(one.includes('<span>1 зона · рекомендуем 2</span>'));
  assert.ok(work(withTime('0')).includes('Сейчас у тебя мало времени на развитие: лучше 1 зона. Проверь, подходят ли тебе навыки и ожидаемые результаты.'));
  const four = work(withTime('5'));
  assert.ok(four.includes(`<p>${M.BLOCK_LEADS[0]}</p>`));
  assert.ok(four.includes('<span>2 зоны · рекомендуем 3</span>'));
  assert.equal(M.zonesWord(5), 'зон'); assert.equal(M.zonesWord(21), 'зона'); assert.equal(M.zonesWord(12), 'зон');
});

test('E9: ответа о времени нет — «N из 3 зон», прежний подзаголовок, без предупреждения', () => {
  const html = work(withTime(null));
  assert.ok(html.includes('<span>2 из 3 зон</span>'));
  assert.ok(html.includes(`<p>${M.BLOCK_LEADS[0]}</p>`));
  assert.ok(!html.includes('Зон больше'));
  assert.equal(M.zonesFullNote(withTime(null), 3), '');
});

test('E10: смена времени пересчитывает подзаголовок и счётчик при отрисовке, зоны не удаляются', () => {
  const plan = withTime('5');
  assert.ok(work(plan).includes('рекомендуем 3'));
  plan.answers.time = '1';
  const html = work(plan);
  assert.ok(html.includes('<span>2 зоны · рекомендуем 1</span>'));
  assert.equal(plan.selected.length, 2);
});

test('R24: окно «Добавить зону» при N >= n предупреждает о нагрузке', () => {
  assert.equal(M.zonesFullNote(withTime('3'), 2), 'Сейчас зон уже столько, сколько помещается в твоё время. Новая зона добавит нагрузку');
  assert.equal(M.zonesFullNote(withTime('5'), 2), '');
  assert.match(app, /const full = replaceHid \? '' : M\.zonesFullNote\(U\.plan, M\.zones\(U\.plan\)\.length\);/);
});
