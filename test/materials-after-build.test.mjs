// specs/materials-after-build.md
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as V from '../src/views.js';
import * as M from '../src/model.js';

const snap = JSON.parse(fs.readFileSync(new URL('../demo/plan_demo.json', import.meta.url), 'utf8'));
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const changed = () => ({ ...structuredClone(snap.ready), build_status: 'materials_changed' });

test('R1, R2, E1, E5: окно пересборки — только после изменения данных, в materials_changed и не в демо', () => {
  for (const k of ['file', 'note', 'profile', 'deleted']) assert.equal(M.askRebuild({ [k]: true }, 'materials_changed'), true, k);
  assert.equal(M.askRebuild({}, 'materials_changed'), false, 'только ответы или задачи');
  assert.equal(M.askRebuild({ file: true }, 'ready'), false, 'план не ушёл в materials_changed');
  assert.equal(M.askRebuild({ file: true }, 'materials_changed', true), false, 'демо');
  assert.equal(M.askRebuild(null, 'materials_changed'), false);
});

test('R3, R7: первая строка окна', () => {
  assert.equal(M.rebuildLead({ file: true, note: true }), 'Файл сохранён.');
  assert.equal(M.rebuildLead({ profile: true }), 'Данные сохранены.');
  assert.equal(M.rebuildLead({ deleted: true }), 'Данные сохранены.');
  assert.equal(M.rebuildLead(null), 'Данные изменились.');
  assert.match(M.REBUILD_TEXT, /уточняющих вопросов, ручные правки в новый план не перенесутся.*«Истории версий»/);
});

test('R3–R5: окно «Пересобрать план?» с кнопками «Позже» и «Пересобрать сейчас»', () => {
  const fn = app.slice(app.indexOf('function rebuildDialog'), app.indexOf('// ----', app.indexOf('function rebuildDialog')));
  assert.match(fn, /modal\('Пересобрать план\?'/);
  assert.match(fn, /data-close>Позже</);
  assert.match(fn, /id=rebuildNow>Пересобрать сейчас</);
  assert.match(fn, /rebuildNow'\)\.onclick = \(\) => \{ closeModal\(\); rebuild\(\); \}/);
});

test('R6, R7: плашка на шагах 3 и 4, кнопка открывает окно; у руководителя плашки нет', () => {
  const plan = changed();
  const banner = 'Данные изменились, план их ещё не учёл.';
  assert.ok(V.bannersHTML(plan).includes(banner));
  assert.match(V.bannersHTML(plan), /data-act="rebuild-ask">Пересобрать план/);
  const fin = V.finalHTML({ plan, hint: '' });
  assert.ok(fin.includes(banner), 'шаг 4');
  assert.ok(fin.indexOf(banner) < fin.indexOf('class=tools'), 'над панелью кнопок');
  assert.ok(!V.finalHTML({ mvPlan: plan, hint: '' }, { manager: true }).includes(banner), 'вид руководителя');
  assert.ok(!V.finalHTML({ plan: snap.ready, hint: '' }).includes(banner), 'ready');
  assert.ok(!V.finalHTML({ plan: { ...structuredClone(snap.ready), build_status: 'partial' }, hint: '' }).includes('Собран частично'), 'на шаге 4 только плашка materials_changed');
  assert.match(app, /'rebuild-ask': \(\) => rebuildDialog\(M\.rebuildLead\(null\)\)/);
});

test('R8: чат в materials_changed не зовёт тьютора, отвечает текстом и кнопкой', () => {
  const send = app.slice(app.indexOf('const send = async v =>'), app.indexOf('api.tutor(', app.indexOf('const send = async v =>')));
  const guard = send.slice(send.indexOf("build_status === 'materials_changed'"));
  assert.ok(guard.length < send.length, 'проверка статуса до вызова тьютора');
  assert.ok(guard.includes('say(false, M.CHAT_CHANGED, M.rebuildAskHTML(M.CHAT_CHANGED)); return;'));
  assert.equal(M.CHAT_CHANGED, 'Данные изменились, и план их ещё не учёл. Сначала пересобери план, потом правь его.');
  assert.equal(M.rebuildAskHTML('a<b'), 'a&lt;b<br><button type=button class=plus data-act="rebuild-ask">Пересобрать план</button>');
});

test('R19: уточнение из чата после сборки — ответ с кнопкой пересборки, окно чата остаётся', () => {
  const at = app.indexOf("if (x === 'note') {");
  const note = app.slice(at, app.indexOf('pending = null; proposal(); return;', at));
  assert.match(note, /await reloadPlan\(\); render\(\);\s+if \(U\.plan\?\.build_status === 'materials_changed' && !api\.demo\) say\(false, M\.NOTE_CHANGED, M\.rebuildAskHTML\(M\.NOTE_CHANGED\)\);/);
  assert.match(note, /else say\(false, 'Уточнение сохранено в «Мои данные»\.'\);/);
  assert.ok(!note.includes('rebuildDialog'), 'окно R3 само не открывается');
  assert.equal(M.NOTE_CHANGED, 'Уточнение сохранено в «Мои данные». Чтобы план его учёл, его нужно пересобрать.');
});

test('R20: окно правки пункта в materials_changed не шлёт правку и показывает текст R8 с кнопкой', () => {
  const ed = app.slice(app.indexOf('function editDialog'), app.indexOf('function addStepDialog'));
  assert.match(ed, /const stale = \(\) => \{ if \(U\.plan\?\.build_status !== 'materials_changed'\) return false; \$\('\.fieldChat \.err'\)\.innerHTML = M\.rebuildAskHTML\(M\.CHAT_CHANGED\); return true; \};/);
  assert.ok(ed.indexOf('if (stale()) return;') < ed.indexOf("applyOps(ops, 'правка вручную')"), 'ручная правка');
  const send = ed.slice(ed.indexOf('const send = async q =>'));
  assert.ok(send.indexOf('if (stale()) return;') < send.indexOf('api.tutor('), 'вопрос ИИ');
});

test('R1, R2, R9, R11: окно «Мои данные» — подсказка, type_hint, окно после сохранения и после удаления', () => {
  const dd = app.slice(app.indexOf('function dataDialog'), app.indexOf('// ----', app.indexOf('function dataDialog')));
  assert.ok(dd.includes('Новые файлы и данные учтутся после пересборки плана. Для правки отдельного пункта нажми «Изменить» рядом с ним.'));
  assert.ok(!dd.includes('Готовые блоки останутся без изменений'));
  assert.match(dd, /api\.upload\(U\.planId, f\.name, f\.text, M\.typeHint\(f\.kind\)\)/);
  assert.match(dd, /syncStep\(\);\n\s+askAfter\(sent\);/);
  assert.match(dd, /deleteMaterial\(U\.planId, b\.dataset\.del\); deleted = true;/);
  assert.match(dd, /\(\) => \{ if \(deleted\) askAfter\(\{ deleted \}\); \}\);/);
  assert.equal(M.typeHint('360'), '360');
  assert.equal(M.typeHint('other'), 'other');
  assert.equal(M.typeHint(undefined), 'other');
});

test('R10, R12: у прочитанного нового файла список «Тип документа», выбор пишется в kind', () => {
  const dd = app.slice(app.indexOf('function dataDialog'), app.indexOf('// ----', app.indexOf('function dataDialog')));
  assert.match(dd, /f\.text != null && !f\.reading \? `<div class=filetype><label for="lk\$\{i\}">Тип документа<\/label>/);
  assert.match(dd, /Отчёт 360°<\/option><option value=other[^>]*>Другой документ/);
  assert.match(dd, /\(p \? extra : localFiles\)\[\+s\.dataset\.lkind\]\.kind = s\.value/);
  assert.equal(M.guessKind('Отчёт 360.pdf'), '360');
});

test('R13, R17, E6: напоминание о файле — только без файлов и один раз на черновик', () => {
  assert.equal(M.askFile({ files: [] }), true);
  assert.equal(M.askFile({ files: [], fileAsked: true }), false);
  assert.equal(M.askFile({ files: [{ name: 'a.pdf', lost: true }] }), false, 'потерянный файл тоже считается');
  assert.equal(M.askFile({ files: [{ name: 'a.pdf', reading: true }] }), false);
});

test('R13–R18, E7: окно на шаге 1 и переход к вопросам', () => {
  const begin = app.slice(app.indexOf('function begin()'), app.indexOf('function addTask()'));
  assert.ok(begin.indexOf('missing.some(Boolean)') < begin.indexOf('M.askFile(d)'), 'R18: сначала проверка полей');
  assert.match(begin, /modal\('Есть отчёт 360° или прошлый ИПР\?'/);
  assert.ok(begin.includes('С ними план будет точнее: ИИ опирается на факты из материалов. Подойдут также описание роли или заметки со встречи.'));
  assert.match(begin, /id=noFile>Продолжить без файла<.*id=addFile>Приложить файл</);
  assert.match(begin, /\(\) => \{ U\.d\.fileAsked = true; saveDraft\(\); \}\);/, 'R17, E7: любой ответ запоминается');
  assert.match(begin, /noFile'\)\.onclick = \(\) => \{ closeModal\(false\); toQuestions\(\); \}/, 'R16');
  assert.match(begin, /addFile'\)\.onclick = \(\) => \{ closeModal\(false\); \$\('#file'\)\?\.click\(\); \}/, 'R15');
  assert.match(app, /own: Array\(5\)\.fill\(''\), fileAsked: false, v: M\.DRAFT_V \}\)/, 'R17: сброс с новым черновиком');
});
