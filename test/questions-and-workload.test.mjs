// questions-and-workload: подсказки и открытое поле, рабочая ситуация во втором вопросе, уровни нагрузки, прогноз и пересчёт
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../src/model.js';
import * as V from '../src/views.js';

const snap = JSON.parse(fs.readFileSync(new URL('../demo/plan_demo.json', import.meta.url), 'utf8'));
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const api = fs.readFileSync(new URL('../src/api.js', import.meta.url), 'utf8');
const draft = extra => ({ files: [], choice: [-1, -1, -1, -1, -1], own: ['', '', '', '', ''], ...extra });
const q = (i, d = draft()) => V.questionHTML({ hint: '', d }, i);
/** План с нагрузкой: P, U, B, время, зоны */
const planWith = (peak, time = '3', zones = 2) => {
  const p = structuredClone(snap.ready);
  const B = M.TIME_BUDGET[time];
  p.answers = { ...p.answers, time };
  p.workload = { ...p.workload, complete: true, weekly_peak_minutes: peak, budget_minutes: B, usable_budget_minutes: Math.floor(B * 0.8) };
  p.selected = p.selected.slice(0, zones);
  return p;
};

test('R1, R2: вопросы 1–4 — подсказки-чипы и всегда видимое поле, без «Свой вариант» и номеров', () => {
  for (const i of [0, 1, 2, 3]) {
    const html = q(i);
    assert.ok(html.includes('<small class=hintsCap>Можно начать с подсказки и дописать своими словами</small>'), i);
    assert.equal((html.match(/class=chip data-act="hint"/g) || []).length, 3, i);
    assert.match(html, /<label for=own>Твой ответ<\/label><textarea id=own /);
    assert.ok(!html.includes('Свой вариант') && !html.includes('class=num') && !html.includes('✓'), i);
  }
  assert.ok(q(2, draft({ own: ['', '', 'Своё <b>', '', ''] })).includes('>Своё &lt;b&gt;</textarea>'));
});

test('R4: вопрос о времени — три закрытых варианта без поля', () => {
  const html = q(4, draft({ choice: [-1, -1, -1, -1, 1] }));
  assert.equal((html.match(/class="opt /g) || []).length, 3);
  assert.ok(!html.includes('<textarea') && !html.includes('data-act="hint"'));
  assert.ok(html.includes('aria-pressed="true"'));
});

test('R6: maxlength по вопросу и счётчик у лимита', () => {
  assert.match(q(0), /maxlength="300"/);
  assert.match(q(1), /maxlength="2000"/);
  assert.match(q(2), /maxlength="80"/);
  assert.match(q(3), /maxlength="500"/);
  assert.match(q(0, draft({ own: [M.NEW_ROLE_PREFIX + 'x', '', '', '', ''] })), new RegExp(`maxlength="${M.NEW_ROLE_PREFIX.length + 500}"`));
  assert.ok(q(2, draft({ own: ['', '', 'x'.repeat(70), '', ''] })).includes('<small class=count id=ownCount aria-live=polite>70 / 80</small>'));
  assert.match(app, /t\.maxLength = M\.answerMax\(i, t\.value\)/, 'лимит меняется при вводе');
});

test('R2: нажатие на подсказку подставляет текст, свой текст — после подтверждения', () => {
  assert.match(app, /if \(M\.replaceNeedsConfirm\(i, U\.d\.own\[i\]\) && await ask\('Заменить твой ответ подсказкой\?', '', \[\['', 'Отмена'\], \['yes', 'Заменить', true\]\]\) !== 'yes'\) return;/);
  assert.match(app, /U\.d\.own\[i\] = M\.hintText\(i, j\);/);
  assert.match(app, /t\.setSelectionRange\(t\.value\.length, t\.value\.length\)/);
});

test('R3: пустое поле не пускает дальше', () => {
  assert.match(app, /if \(!M\.answered\(i, U\.d\.choice, U\.d\.own\)\) \{ \$\('\.err'\)\.textContent = M\.answerError\(i, U\.d\.choice, U\.d\.own\);/);
});

test('R9: вопрос 2 — рабочая ситуация', () => {
  const html = q(1);
  assert.ok(html.includes('<h1 tabindex=-1>Какую рабочую ситуацию сейчас важнее всего изменить?</h1>'));
  assert.ok(html.includes('Опиши, что происходит и почему тебе важно это изменить. Подсказки помогут начать'));
  for (const t of ['Мы несколько раз возвращаемся к уже согласованным требованиям…', 'Задачи не доходят до результата в срок…', 'Трудно договориться о приоритетах с коллегами…']) assert.ok(html.includes(t), t);
});

test('R10: «К пяти вопросам» проверяет только роль и задачи', () => {
  assert.match(app, /const missing = \[!d\.role\.trim\(\), !d\.tasks\.length\]; \/\/ R10/);
});

test('R12, R13, E3: «Мои данные · изменить» — одно поле рабочей ситуации, ответы открытыми полями', () => {
  const d = draft({ own: ['Расти в своей роли', 'Ситуация', 'Сильная сторона', '', ''], choice: [-1, -1, -1, -1, 2] });
  const story = V.storyFieldHTML(d);
  assert.ok(story.includes('<label for=a1>Какую рабочую ситуацию сейчас важнее всего изменить?<b class=req aria-hidden=true>*</b></label>'));
  assert.ok(story.includes('maxlength="2000"') && story.includes('>Ситуация</textarea>'));
  const fields = V.answerFieldsHTML(d);
  assert.ok(fields.includes('<textarea id=a0 ') && fields.includes('maxlength="300"'));
  assert.ok(fields.includes('<textarea id=a2 ') && fields.includes('maxlength="80"'));
  assert.ok(!fields.includes('id=a1') && !fields.includes('id=a3'));
  assert.ok(fields.includes('<select id=a4>'));
  assert.ok(!app.includes('<textarea id=tasks'), 'отдельного поля рабочей ситуации нет');
  assert.match(app, /if \(!story\) return err\('Опиши рабочую ситуацию'\); \/\/ E3/);
  assert.match(app, /if \(story !== M\.storyOf\(d\)\) patch\.story = story;/);
});

test('R14, R15: три уровня нагрузки и тексты с цифрами', () => {
  const t = peak => M.workloadText(M.workloadLine(planWith(peak)));
  assert.equal(M.workloadLine(planWith(96)).level, 'ok');
  assert.equal(M.workloadLine(planWith(110)).level, 'reserve');
  assert.equal(M.workloadLine(planWith(121)).level, 'over');
  assert.equal(t(80), 'Практика — до 80 мин в самую загруженную неделю из 120. Остальное — запас на срывы');
  assert.equal(t(110), 'Практика — до 110 мин в неделю из 120. Запаса на срывы почти не осталось, лучше сократить действия');
  assert.equal(t(150), 'Практика — до 150 мин в неделю, а у тебя 120. Сократи действия, убери зону или выбери больше времени');
  const block = peak => V.workHTML({ plan: planWith(peak), zoneBusy: new Set(), hint: '' }, 1, '');
  assert.ok(block(110).includes('class="box load reserve"'));
  assert.ok(block(150).includes('class="box load over"'));
});

test('R14: время шагов неизвестно — уровень не показывается', () => {
  const p = planWith(150); p.workload.complete = false;
  p.methodology_warnings = ['Укажи время каждого шага: без него нельзя проверить нагрузку.'];
  const html = V.workHTML({ plan: p, zoneBusy: new Set(), hint: '' }, 1, '');
  assert.ok(!html.includes('<small>Нагрузка</small>') && html.includes('Укажи время каждого шага'));
  assert.equal(M.overZonesText(M.workloadLine(p)), '');
});

test('R16: полоса в документе — отметка на B, тексты уровней', () => {
  let html = V.docBody(planWith(110));
  assert.ok(html.includes('class="loadBar reserve"'));
  assert.ok(html.includes('План: до 110 мин в неделю · твоё время 120 мин в неделю'));
  assert.ok(html.includes('<p class=loadCap>Запаса на срывы почти не осталось</p>'));
  html = V.docBody(planWith(80));
  assert.ok(!html.includes('Запаса на срывы') && !html.includes('План не помещается'));
});

test('R19: при переборе — красная строка у счётчика зон', () => {
  const html = V.workHTML({ plan: planWith(150), zoneBusy: new Set(), hint: '' }, 0, '');
  assert.ok(html.includes('<p class="warn over" role=status>План не помещается в твоё время: 150 мин из 120</p>'));
  assert.ok(!V.workHTML({ plan: planWith(110), zoneBusy: new Set(), hint: '' }, 0, '').includes('warn over'));
});

test('R20, DoD: «2–3 часа», две зоны по 48 — прогноз 128 из 120', () => {
  const fc = M.zoneForecast(planWith(96), 2);
  assert.deepEqual([fc.f, fc.full, fc.over], [128, 120, true]);
  assert.equal(fc.text, 'Сейчас практика — до 96 мин в неделю. С новой зоной станет около 128 мин, у тебя 120');
  assert.equal(M.zoneForecast(planWith(40), 1).over, false); // 40 + 48 = 88
  assert.match(app, /\$\{fc \? `<p class="forecast\$\{fc\.over \? ' over' : ''\}" role=status>\$\{esc\(fc\.text\)\}<\/p>` : ''\}/);
});

test('E6: нагрузка неизвестна — прогноза и окна нет', () => {
  const p = planWith(96); p.workload.complete = false;
  assert.equal(M.zoneForecast(p, 2), null);
  delete p.workload;
  assert.equal(M.zoneForecast(p, 2), null);
  assert.equal(M.timeRebalance(p, 2, 0), null);
});

test('R21, R23, R24: окно пересчёта при добавлении зоны', () => {
  const fc = M.zoneForecast(planWith(96), 2);
  assert.equal(M.REBALANCE_TITLE, 'План не поместится в твоё время');
  assert.equal(M.rebalanceZoneText(fc), 'С новой зоной практика займёт около 128 мин в неделю, а у тебя 120. Чтобы уложиться, ИИ заново соберёт действия всех зон. Ручные правки в действиях пропадут, текущая версия останется в „Истории версий“');
  assert.match(app, /if \(fc\?\.over\) \{\s*const v = rebalanceChoice\(await ask\(M\.REBALANCE_TITLE, M\.rebalanceZoneText\(fc\), REBALANCE_BTN\('Добавить без пересчёта'\)\)\);\s*if \(!v\) return;/);
  assert.match(app, /const REBALANCE_BTN = \(plain\) => \[\['', 'Отмена'\], \['plain', plain\], \['rebalance', 'Пересчитать все зоны', true\]\];/);
  assert.ok(app.includes("$$('[data-zone]').forEach(b => { b.onclick = () => apply(next(b.dataset.zone)); });"));
  assert.ok(app.includes("apply(null, [{ op: 'own_focus', text }"));
});

test('R22, E8: окно пересчёта при уменьшении времени', () => {
  const p = planWith(150, '5', 3);
  const tr = M.timeRebalance(p, 2, 0);
  assert.equal(tr.text, 'С новым временем у тебя 60 мин в неделю, а практика занимает 150. Чтобы уложиться, ИИ заново соберёт действия всех зон. Ручные правки в действиях пропадут, текущая версия останется в „Истории версий“');
  assert.equal(M.timeRebalance(p, 2, 1).full, 120); // 150 > 120
  assert.equal(M.timeRebalance(planWith(100, '5'), 2, 1), null, 'E8: 100 ≤ 120');
  assert.equal(M.timeRebalance(p, 0, 2), null, 'больше времени — без окна');
  assert.match(app, /const tr = p && canAnswers \? M\.timeRebalance\(p, d\.choice\[4\], choice\[4\]\) : null;/);
  assert.match(app, /REBALANCE_BTN\('Сохранить без пересчёта'\)/);
});

test('R25, R26, E9: флаг rebalance уходит с ответом о времени или с правкой зон', () => {
  assert.match(api, /setAnswer\(planId, key, value, extra = \{\}\) \{ return this\.req\('PUT', `\/plans\/\$\{planId\}\/answers\/\$\{key\}`, \{ value, \.\.\.extra \}\); \}/);
  assert.match(app, /api\.ops\(U\.planId, ops, 'своя зона', extra\) : await api\.setAnswer\(U\.planId, 'prio', \{ selected \}, extra\)/);
  assert.match(app, /api\.setAnswer\(U\.planId, M\.ANSWER_KEYS\[i\], a, i === 4 \? timeExtra : \{\}\)/);
});

test('E11: в демо пересчёт недоступен', () => {
  assert.equal(M.DEMO_NO_REBALANCE, 'В демо пересчёт недоступен');
  assert.match(app, /const rebalanceChoice = v => \{ if \(v === 'rebalance' && api\.demo\) \{ toast\(M\.DEMO_NO_REBALANCE\); return 'plain'; \} return v; \};/);
});

test('E12: старое время «Сейчас не до этого» — бюджет 15', () => {
  const w = M.workloadLine(planWith(14, '0'));
  assert.deepEqual([w.full, w.budget, w.level], [15, 12, 'reserve']);
});

test('R28: «Твоя рабочая задача» скрыта, если повторяет начало рабочей ситуации', () => {
  const p = structuredClone(snap.ready);
  p.development_request = '  Отчёты доделываю за команду. Хочу передавать их.';
  p.answers = { ...p.answers, priority: 'Отчёты доделываю за команду.' };
  assert.equal(M.showPriority(p), false);
  let html = V.workHTML({ plan: p, zoneBusy: new Set(), hint: '' }, 0, '');
  assert.ok(!html.includes('Твоя рабочая задача') && html.includes('<small>Рабочая ситуация</small>'));
  p.answers.priority = 'Передать часть задач команде'; // старый план
  html = V.workHTML({ plan: p, zoneBusy: new Set(), hint: '' }, 0, '');
  assert.ok(html.includes('<small>Твоя рабочая задача</small><p>Передать часть задач команде</p>'));
  assert.equal(M.showPriority({ answers: {}, development_request: 'x' }), false);
});
