import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as V from '../src/views.js';
import * as M from '../src/model.js';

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

const order = (html, parts) => { let at = -1; for (const b of parts) { const i = html.indexOf(b, at + 1); assert.ok(i > at, `порядок: ${b}`); at = i; } };
const pageClasses = html => [...html.matchAll(/<section class="page (\w+)"/g)].map(m => m[1]);

test('final-doc R1: страницы — обложка, об документе, кратко, по зоне, встреча', () => {
  const plan = snap.ready;
  const html = V.docBody(plan);
  const n = plan.selected.length;
  assert.deepEqual(pageClasses(html), ['cover', 'about', 'brief', ...Array(n).fill('zone'), 'meeting']);
  order(html, ['План развития', 'Об этом документе', 'Кратко о плане', 'Зона 01', 'Зона 02', 'К встрече с руководителем']);
  assert.ok(html.includes(`2 из ${4 + n}`) && html.includes(`${4 + n} из ${4 + n}`), 'номера страниц');
  assert.ok(html.includes('ИПР·AI / Марина'), 'колонтитул');
});

test('final-doc R7, R8: постоянный текст дословно и таблица источников', () => {
  const html = V.docBody(snap.ready);
  for (const [h, t] of V.ABOUT) { assert.ok(html.includes(`<h3>${h}</h3><p>${t}</p>`), h); }
  assert.ok(V.ABOUT[0][1].startsWith('Это индивидуальный план развития на квартал. Его собрал помощник ИПР·AI'));
  assert.ok(V.ABOUT[2][1].endsWith('номер версии указан на обложке.'));
  assert.ok(html.includes('Из чего собран план'));
  const plan = structuredClone(snap.ready); plan.materials = []; plan.clarifications = {};
  assert.ok(V.docBody(plan).includes('<th scope=row>Материалы</th><td>—</td>'));
});

test('final-doc R6: период квартала на обложке, через год и без quarter', () => {
  const plan = structuredClone(snap.ready);
  plan.created_at = '2026-12-10T12:00:00Z';
  assert.equal(M.quarterPeriod(plan), 'Декабрь 2026 — февраль 2027');
  plan.quarter = { months: ['Январь', 'Февраль', 'Март'] }; plan.created_at = '2027-01-10T12:00:00Z';
  assert.equal(M.quarterPeriod(plan), 'Январь — март 2027');
  delete plan.quarter;
  assert.equal(M.quarterPeriod(plan), '');
  assert.ok(!V.docBody(plan).includes('class=period'));
});

test('final-doc R15, E5: шаги по месяцам, регулярные полосой, чужой месяц — «Срок не указан»', () => {
  const plan = structuredClone(snap.ready);
  plan.quarter = { months: ['Декабрь', 'Январь', 'Февраль'] };
  const d = plan.directions.find(x => x.hypothesis_id === plan.selected[0]);
  d.steps = [
    { text: 'шаг декабря', when: 'декабрь', estimated_minutes: 30 },
    { text: 'шаг февраля', when: 'Февраль' },
    { text: 'еженедельно', when: 'Каждую неделю', estimated_minutes: 15 },
    { text: 'шаг апреля', when: 'Апрель' },
    { text: 'удалённый', when: 'Январь', removed: true },
  ];
  const t = M.timeline(plan, d);
  assert.deepEqual(t.cols.map(c => c.map(s => s.text)), [['шаг декабря'], [], ['шаг февраля']]);
  assert.deepEqual(t.band.map(s => s.text), ['еженедельно']);
  assert.deepEqual(t.other.map(s => s.text), ['шаг апреля']);
  const html = V.docBody(plan);
  assert.ok(html.includes('Срок не указан') && html.includes('class=tlBand') && !html.includes('удалённый'));
  assert.ok(html.includes('<p>шаг декабря</p><small>~30 мин</small>'));
  assert.ok(html.includes('<p>шаг февраля</p></div>'), 'без минут нет «~N мин»');
  delete plan.quarter;
  assert.equal(M.timeline(plan, d), null);
  assert.ok(!V.docBody(plan).includes('class=timeline'), 'без quarter — список');
});

test('final-doc R12: подпись полосы нагрузки и превышение бюджета', () => {
  const plan = structuredClone(snap.ready);
  let html = V.docBody(plan);
  const w = plan.workload;
  assert.ok(html.includes(`План: до ${w.weekly_peak_minutes} мин в неделю · твоё время ${w.budget_minutes} мин в неделю`) && !html.includes('План не помещается'));
  plan.workload.weekly_peak_minutes = w.budget_minutes + 30;
  html = V.docBody(plan);
  assert.ok(html.includes('class="loadBar over"'));
  assert.ok(html.includes('План не помещается в твоё время: сократи действия, убери зону или выбери больше времени'));
  delete plan.workload;
  assert.ok(!V.docBody(plan).includes('loadBar'));
});

test('final-doc R16, E3: недостроенная зона — серая плитка и страница', () => {
  const plan = structuredClone(snap.ready);
  plan.missing_directions = [plan.selected[0]];
  const own = V.docBody(plan, { editLinks: true });
  assert.ok(own.includes('class="tile off"') && own.includes('Зона не достроена. Её можно достроить на шаге «Работа с планом».'));
  const mgr = V.docBody(plan);
  assert.ok(mgr.includes('<p class=empty>Зона не достроена.</p>'));
});

test('final-doc R18: «Изменить» ведёт к блоку и зоне, только на страницах зон и не у руководителя', () => {
  const plan = snap.ready;
  const html = V.finalHTML({ plan, hint: '' });
  assert.ok(html.includes(`data-act="block" data-k="1" data-hid="${plan.selected[1]}"`));
  const pages = html.split('<section');
  assert.ok(!/data-hid/.test(pages[1] + pages[2] + pages[3]), 'нет на обложке, об документе, кратко');
  assert.ok(!V.finalHTML({ mvPlan: snap.manager.state, hint: '' }, { manager: true }).includes('data-hid'));
});

test('final-doc R21: текст плана экранируется на новых страницах', () => {
  const plan = structuredClone(snap.ready);
  plan.profile.role = EVIL; plan.quarter = { months: [EVIL, 'Январь', 'Февраль'] };
  const d = plan.directions.find(x => x.hypothesis_id === plan.selected[0]);
  d.title = EVIL; d.skill_label = EVIL; d.selection_reason = EVIL; d.steps = [{ text: EVIL, when: 'Апрель' }];
  plan.tasks = [{ title: EVIL }];
  const html = V.finalHTML({ plan, hint: '' }) + V.wordHTML(plan);
  assert.ok(!html.includes(EVIL));
});

test('final-doc R20: Word в порядке документа с разрывами страниц', () => {
  const plan = snap.ready;
  const html = V.wordHTML(plan);
  order(html, ['<h1>План развития</h1>', 'Об этом документе', 'Как пользоваться', 'Кратко о плане', 'Почему эта зона', 'Зона 01', 'Зона 02', 'К встрече с руководителем']);
  assert.equal(html.split('<br style="page-break-before:always">').length, 4 + plan.selected.length);
  assert.ok(!/tile|loadBar|timeline|Из чего собран/.test(html));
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
  assert.ok(html.includes('<h1>План развития</h1>'));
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
  assert.equal((html.match(/class=req aria-hidden=true>\*/g) || []).length, 2); // questions-and-workload R10
  assert.doesNotMatch(html, /по желанию/);
});

const baseU = extra => ({ hint: '', d: { files: [] }, uploaded: [], ...extra });

test('tester-feedback F7: оценка времени и счётчик на экране сборки', () => {
  const html = V.buildHTML(baseU({ job: { steps: ['a', 'b'], current: 0 }, phase: 'finalize', buildStart: Date.now() - 65000 }));
  assert.ok(html.includes('Обычно это занимает около 2 минут'));
  assert.ok(html.includes('Прошло: 1:05'));
  assert.ok(/id=slowBuild hidden/.test(html));
  assert.ok(!/id=slowBuild hidden/.test(V.buildHTML(baseU({ job: {}, phase: 'finalize', buildStart: Date.now() - 6 * 60000 }))));
  assert.equal(M.elapsedText(125000), '2:05');
});

test('tester-feedback F8: итог сборки и баннер частичной сборки', () => {
  assert.ok(V.buildHTML(baseU({ built: { ready: 2, total: 2 } })).includes('План готов'));
  assert.ok(V.buildHTML(baseU({ built: { ready: 1, total: 2 } })).includes('Собрано зон: 1 из 2'));
  const none = V.buildHTML(baseU({ built: { ready: 0, total: 2 } }));
  assert.ok(none.includes('Не получилось собрать план') && none.includes('data-act="rebuild"'));
  const why = V.buildHTML(baseU({ built: { ready: 0, total: 2 }, plan: { build_problems: { 'direction h1': ['модель не ответила за 60 с'] } } }));
  assert.ok(why.includes('модель не ответила за 60 с'));
  const plan = structuredClone(snap.ready); plan.build_status = 'partial';
  assert.match(V.bannersHTML(plan), /Собрано зон: \d+ из \d+/);
  plan.selected = []; assert.equal(V.bannersHTML(plan), '');
});

test('tester-feedback F11, F13: карандаш вместо «Изменить», колонок плиток по числу зон', () => {
  const plan = structuredClone(snap.ready);
  const html = V.finalHTML({ plan, hint: '' });
  assert.ok(html.includes('aria-label="Изменить"') && !/>Изменить<\/button>/.test(html));
  assert.ok(html.includes(`--cols:${Math.min(3, M.zones(plan).length)}`));
  plan.selected = plan.selected.slice(0, 1);
  assert.ok(V.finalHTML({ plan, hint: '' }).includes('--cols:1'));
});

test('литература R15, R19–R22: книги с главами и кнопками, тексты без книг, документ без кнопок', () => {
  const plan = structuredClone(snap.ready);
  const z = M.zones(plan)[0];
  const r = M.readingOf(z.direction);
  const edit = V.booksHTML(z, r, true);
  assert.ok(edit.includes('Уже читал(а)') && edit.includes('Не подходит'));
  if (r.books.some(b => b.chapters?.length)) assert.ok(edit.includes('Полезные главы'));
  const doc = V.booksHTML(z, r, false);
  assert.ok(!doc.includes("data-act") && doc.includes(M.esc(r.books[0].t)));
  assert.ok(V.booksHTML(z, { books: [], state: 'exhausted', rejected: 2 }, true).includes('Вернуть отложенные книги'));
  assert.ok(!V.booksHTML(z, { books: [], state: 'exhausted', rejected: 2 }, false).includes('Вернуть'));
  assert.ok(V.booksHTML(z, { books: [], state: 'exhausted', rejected: 0 }, true).includes('Дальше растёт не чтение, а опыт'));
  assert.ok(V.booksHTML(z, { books: [], state: 'none', rejected: 0 }, false).includes('По этой теме в каталоге пока нет книг'));
  assert.ok(V.booksHTML(z, { books: [], state: 'unpicked', rejected: 0 }, true).includes('data-act="books-pick"'));
  assert.equal(V.booksHTML(z, { books: [], state: 'unpicked', rejected: 0 }, false), '');
  // E8: во время сборки кнопка недоступна заранее, с подсказкой
  const busy = V.booksHTML(z, { books: [], state: 'unpicked', rejected: 0 }, true, true);
  assert.ok(/data-act="books-pick"[^>]* disabled/.test(busy) && busy.includes('Подожди, пока план соберётся.'));
  assert.ok(!V.booksHTML(z, { books: [], state: 'unpicked', rejected: 0 }, true).includes('disabled'));
  const b = { id: 'x', t: EVIL, d: EVIL, chapters: [{ title: EVIL, why: EVIL }] };
  assert.ok(!V.booksHTML(z, { books: [b], state: 'books', rejected: 0 }, true).includes('<img'));
});

test('backlog-2026-12-17 Z3: зона, которую достраивает очередь, показывает «Готовлю зону…», а не «Не достроена»', () => {
  const plan = structuredClone(snap.ready);
  const hid = plan.selected[1];
  plan.directions = plan.directions.filter(d => d.hypothesis_id !== hid);
  plan.missing_directions = [hid];
  plan.build_status = 'partial';
  const busy = V.workHTML({ plan, zoneBusy: new Set([hid]), hint: '' }, 0, '');
  assert.ok(busy.includes('Готовлю зону'));
  assert.ok(!busy.includes('Не достроена'));
  assert.ok(!busy.includes('data-act="zone-add"') && !busy.includes('data-act="zone-replace"')); // правки зон недоступны, пока идёт задача
  const idle = V.workHTML({ plan, zoneBusy: new Set(), hint: '' }, 0, '');
  assert.ok(idle.includes('Не достроена'));
});
