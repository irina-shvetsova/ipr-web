// Чтение материалов в браузере и состояние отправки в цепочке (specs/materials-upload.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as F from '../src/files.js';

const fx = name => new URL(`fixtures/${name}`, import.meta.url);
const vendor = p => new URL(`../vendor/${p}`, import.meta.url).href;

/** File из браузера: имя, размер, содержимое */
const fileOf = (name, bytes, size = bytes.length) => ({
  name, size,
  arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
  text: async () => new TextDecoder().decode(bytes),
});
const fixture = name => fileOf(name, new Uint8Array(fs.readFileSync(fx(name))));
const textFile = (name, s) => fileOf(name, new TextEncoder().encode(s));

// Библиотеки из web/vendor, как их грузит src/libs.js в браузере
const loaded = {};
async function libs(kind) {
  if (loaded[kind]) return loaded[kind];
  if (kind === 'pdf') {
    const pdfjs = await import(vendor('pdfjs/pdf.min.mjs'));
    pdfjs.GlobalWorkerOptions.workerSrc = vendor('pdfjs/pdf.worker.min.mjs');
    loaded.pdf = pdfjs;
  } else if (kind === 'docx') {
    globalThis.window ??= globalThis;
    vm.runInThisContext(fs.readFileSync(new URL('../vendor/mammoth/mammoth.browser.min.js', import.meta.url), 'utf8'));
    loaded.docx = globalThis.window.mammoth;
  } else loaded.sheet = await import(vendor('sheetjs/xlsx.mjs'));
  return loaded[kind];
}

test('R2: PDF читается по страницам, R6: у файла число страниц', async () => {
  const r = await F.readFile(fixture('report.pdf'), libs);
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.pages, 1);
  assert.match(r.text, /Коллеги отмечают/);
  assert.match(r.text, /не передаю задачи команде/);
  assert.equal(F.readMark({ ...r }), 'прочитан, 1 стр.');
});

test('R2: DOCX читается текстом', async () => {
  const r = await F.readFile(fixture('report.docx'), libs);
  assert.equal(r.ok, true, r.reason);
  assert.match(r.text, /Отчёт 360\. Коллеги отмечают/);
  assert.equal(F.readMark(r), 'прочитан');
});

test('R2: XLSX и XLS — «Лист: имя», ячейки через табуляцию, пустые строки пропущены', async () => {
  const want = 'Лист: Оценки\nКомпетенция\tОценка\nКоммуникация\t3\nДелегирование\t2\n\nЛист: Комментарии\nКомментарий\nПередавать задачи команде';
  for (const name of ['scores.xlsx', 'scores.xls']) {
    const r = await F.readFile(fixture(name), libs);
    assert.equal(r.ok, true, `${name}: ${r.reason}`);
    assert.equal(r.text, want, name);
  }
});

test('R2: текстовые форматы читаются как UTF-8', async () => {
  for (const ext of ['txt', 'md', 'csv', 'tsv', 'json']) {
    const r = await F.readFile(textFile(`заметки.${ext}`, 'Заметки со встречи с руководителем'), libs);
    assert.equal(r.ok, true, ext);
    assert.equal(r.text, 'Заметки со встречи с руководителем');
  }
});

test('R9: отказы до чтения — размер, .doc, изображения, другой формат', async () => {
  const never = async () => { throw new Error('библиотека не должна грузиться'); };
  const big = await F.readFile(fileOf('отчёт.pdf', new Uint8Array(1), F.MAX_BYTES + 1), never);
  assert.deepEqual(big, { ok: false, reason: 'Файл больше 20 МБ. Сократи его или скопируй нужное в поле уточнений' });
  assert.equal((await F.readFile(textFile('ИПР.doc', 'x'), never)).reason, 'Формат .doc не читается. Сохрани файл как DOCX или PDF');
  for (const n of ['скан.jpg', 'скан.JPEG', 'фото.png']) assert.equal((await F.readFile(textFile(n, 'x'), never)).reason, 'Это изображение, в нём нет текста. Скопируй нужное в поле уточнений');
  assert.equal((await F.readFile(textFile('слайды.pptx', 'x'), never)).reason, 'Формат .pptx не поддерживается');
  assert.equal(F.ACCEPT, '.pdf,.docx,.xlsx,.xls,.txt,.md,.csv,.tsv,.json'); // R8
});

test('R9: скан, PDF под паролем, пустой и повреждённый файл', async () => {
  assert.equal((await F.readFile(fixture('scan.pdf'), libs)).reason, 'Похоже на скан: в PDF нет текста. Скопируй нужное в поле уточнений');
  const locked = { getDocument: () => ({ promise: Promise.reject(Object.assign(new Error('No password given'), { name: 'PasswordException' })) }) };
  assert.equal((await F.readFile(fixture('report.pdf'), async () => locked)).reason, 'PDF защищён паролем. Сними пароль или скопируй текст в поле уточнений');
  assert.equal((await F.readFile(textFile('пусто.txt', ' \n\t '), libs)).reason, 'Файл пустой');
  assert.equal((await F.readFile(textFile('сломан.pdf', 'это не PDF'), libs)).reason, 'Не получилось прочитать файл. Сохрани его заново или скопируй нужное в поле уточнений');
  assert.equal((await F.readFile(textFile('сломан.docx', 'это не DOCX'), libs)).reason, 'Не получилось прочитать файл. Сохрани его заново или скопируй нужное в поле уточнений');
});

test('E3: PDF частично из сканов, но в среднем от 50 символов на страницу — прочитан', async () => {
  const page = t => ({ getTextContent: async () => ({ items: [{ str: t }] }) });
  const pdf = texts => ({ getDocument: () => ({ promise: Promise.resolve({ numPages: texts.length, getPage: async i => page(texts[i - 1]), destroy() {} }) }) });
  const ok = await F.readFile(textFile('смешанный.pdf', 'x'), async () => pdf(['а'.repeat(120), '', 'б'.repeat(40)]));
  assert.equal(ok.ok, true);
  assert.equal(ok.text, `${'а'.repeat(120)}\n\n\n\n${'б'.repeat(40)}`);
  const scan = await F.readFile(textFile('почти-скан.pdf', 'x'), async () => pdf(['а'.repeat(60), '', '']));
  assert.equal(scan.reason, 'Похоже на скан: в PDF нет текста. Скопируй нужное в поле уточнений');
});

test('R5: текст обрезается до 200 000 символов, чтение PDF останавливается на лимите', async () => {
  const r = await F.readFile(textFile('длинный.txt', 'а'.repeat(250000)), libs);
  assert.equal(r.text.length, 200000);
  assert.equal(r.truncated, true);
  assert.equal(F.readMark(r), 'прочитано начало файла: 200 000 символов');
  let asked = 0;
  const pdf = { getDocument: () => ({ promise: Promise.resolve({ numPages: 50, getPage: async () => { asked++; return { getTextContent: async () => ({ items: [{ str: 'б'.repeat(90000) }] }) }; }, destroy() {} }) }) };
  const long = await F.readFile(textFile('толстый.pdf', 'x'), async () => pdf);
  assert.equal(long.text.length, 200000);
  assert.equal(long.truncated, true);
  assert.equal(asked, 3);
});

test('E8: библиотека не загрузилась — отказ «Не получилось прочитать файл», без запоминания', async () => {
  let n = 0;
  const flaky = async () => { n++; throw new Error('сеть'); };
  assert.equal((await F.readFile(fixture('report.docx'), flaky)).reason, 'Не получилось прочитать файл. Сохрани его заново или скопируй нужное в поле уточнений');
  await F.readFile(fixture('report.docx'), flaky);
  assert.equal(n, 2);
});

test('R1, R6: пометки у файла в списке', () => {
  assert.equal(F.readMark({ reading: true }), 'читаю…');
  assert.equal(F.readMark({ lost: true }), 'добавь файл заново');
  assert.equal(F.readMark({ text: 'x', pages: 12 }), 'прочитан, 12 стр.');
  assert.equal(F.readMark({ text: 'x' }), 'прочитан');
});

test('R16: у каждого файла и уточнения своё состояние; удаление ждущего не пропускает другой', () => {
  const d = { files: [{ name: 'a.pdf', kind: '360', text: 'A' }, { name: 'b.docx', kind: 'other', text: 'B' }], notes: ['уточнение'] };
  const items = F.chainItems(d);
  assert.deepEqual(items.map(i => [i.kind, i.name, i.state, i.type]), [['file', 'a.pdf', 'wait', undefined], ['file', 'b.docx', 'wait', undefined], ['note', 'Уточнение 1.txt', 'wait', 'other']]);
  items[0].state = 'sent'; // первый ушёл, дальше сбой
  items.splice(1, 1); // R17: «Убрать» у ждущего
  const sent = [];
  for (const it of items) if (it.state === 'wait') { sent.push(it.name); it.state = 'sent'; }
  assert.deepEqual(sent, ['Уточнение 1.txt']);
  assert.equal(F.unsent(items).length, 0);
  assert.equal(F.chainItems({ files: [{ name: 'один.pdf', kind: '360', text: 'x' }], notes: [] })[0].type, '360');
});

test('R20: сборку держит потерянный файл; экран называет файл', () => {
  const items = [{ kind: 'file', name: 'отчёт.pdf', state: 'lost' }, { kind: 'note', name: 'Уточнение 1.txt', state: 'sent' }];
  assert.equal(F.blocker(items).name, 'отчёт.pdf');
  assert.equal(F.sendError(items[0], 'добавь файл заново'), 'Не отправлен файл «отчёт.pdf»: добавь файл заново');
  assert.equal(F.sendError({ kind: 'note', name: 'Уточнение 2.txt' }, 'Нет соединения'), 'Не отправлено уточнение «Уточнение 2»: Нет соединения');
  assert.equal(F.blocker([{ kind: 'file', name: 'x', state: 'sent' }]), null);
});

test('E5: после перезагрузки файлы — «добавь файл заново», уточнения целиком; E6: файл с тем же именем занимает место', () => {
  const items = [
    { kind: 'file', name: 'отчёт.pdf', text: 'много текста', type: '360', state: 'wait' },
    { kind: 'file', name: 'ушёл.pdf', text: 'x', state: 'sent' },
    { kind: 'note', name: 'Уточнение 1.txt', text: 'Важно учесть отпуск', type: 'other', state: 'wait' },
  ];
  const snap = JSON.parse(JSON.stringify(F.pendingSnapshot(items)));
  assert.ok(!JSON.stringify(snap).includes('много текста'));
  const back = F.pendingRestore(snap);
  assert.deepEqual(back, [
    { kind: 'file', name: 'отчёт.pdf', text: null, type: '360', state: 'lost' },
    { kind: 'note', name: 'Уточнение 1.txt', text: 'Важно учесть отпуск', type: 'other', state: 'wait' },
  ]);
  assert.equal(F.refill(back, { name: 'другой.pdf', text: 'y' }), false);
  assert.equal(F.refill(back, { name: 'отчёт.pdf', text: 'снова текст' }), true);
  assert.equal(back[0].state, 'wait');
  assert.equal(back[0].text, 'снова текст');
  assert.equal(F.blocker(back), null);
  assert.deepEqual(F.pendingRestore(null), []);
});

test('R22 (ревью 18.12): файлы демо-примера прочитаны и не держат цепочку; демо принимает их текст', async () => {
  const { DemoApi } = await import('../src/api.js');
  const snap = JSON.parse(fs.readFileSync(new URL('../demo/plan_demo.json', import.meta.url), 'utf8'));
  const d = { files: snap.context.files.map(n => F.demoFile(n, 'other')), notes: [] };
  const items = F.chainItems(d);
  assert.equal(F.blocker(items), null);
  assert.ok(items.every(it => it.state === 'wait'));
  const api = new DemoApi();
  api.files = [];
  for (const it of items) assert.equal((await api.upload('demo', it.name, it.text, it.type)).material.readable, true);
  assert.equal(F.readMark(d.files[0]), 'прочитан');
});

test('R20 (ревью 18.12): файл потерян до создания плана — экран называет его, показывает список и подсказку', async () => {
  const V = await import('../src/views.js');
  const items = F.chainItems({ files: [{ name: 'отчёт.pdf', kind: '360', lost: true }], notes: ['учесть отпуск'] });
  const lost = F.blocker(items);
  const html = V.buildHTML({ hint: '', chainError: F.sendError(lost, 'добавь файл заново'), chain: { planId: null, items }, d: { files: [] } });
  assert.match(html, /Не отправлен файл «отчёт\.pdf»: добавь файл заново/);
  assert.match(html, /отчёт\.pdf <small class=lost>добавь файл заново<\/small>/);
  assert.match(html, /Уточнение 1 <small class=lost>ещё не отправлен<\/small>/);
  assert.match(html, /Повтори или убери файл в «Моих данных»/);
});
