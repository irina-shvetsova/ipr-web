// Материалы плана (specs/materials-upload.md): текст извлекается в браузере, на шлюз уходит только он.
// Без DOM: библиотеки передаются снаружи (в браузере их грузит loadLib, в тестах — Node), поэтому проверяется в Node.

export const MAX_BYTES = 20 * 1024 * 1024; // R9
export const TEXT_MAX = 200000; // R5, как обрезка на шлюзе
export const SCAN_MIN = 50; // R9: меньше 50 непробельных символов на страницу в среднем — скан
export const ACCEPT = '.pdf,.docx,.xlsx,.xls,.txt,.md,.csv,.tsv,.json'; // R8

const TEXT_EXT = ['txt', 'md', 'csv', 'tsv', 'json'];
const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'tif', 'tiff', 'heic', 'heif', 'webp'];
export const extOf = name => { const m = /\.([^.]+)$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };

/** Каким способом читать файл: pdf | docx | sheet | text, либо null — формат не читается */
export function kindOf(name) {
  const ext = extOf(name);
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (ext === 'xlsx' || ext === 'xls') return 'sheet';
  if (TEXT_EXT.includes(ext)) return 'text';
  return null;
}

export const REASONS = {
  big: 'Файл больше 20 МБ. Сократи его или скопируй нужное в поле уточнений',
  doc: 'Формат .doc не читается. Сохрани файл как DOCX или PDF',
  image: 'Это изображение, в нём нет текста. Скопируй нужное в поле уточнений',
  scan: 'Похоже на скан: в PDF нет текста. Скопируй нужное в поле уточнений',
  password: 'PDF защищён паролем. Сними пароль или скопируй текст в поле уточнений',
  empty: 'Файл пустой',
  broken: 'Не получилось прочитать файл. Сохрани его заново или скопируй нужное в поле уточнений',
  other: ext => `Формат .${ext} не поддерживается`,
};

/** R9: причина отказа до чтения (размер и формат) или null */
export function refusalBefore(name, size) {
  const ext = extOf(name);
  if (size > MAX_BYTES) return REASONS.big;
  if (ext === 'doc') return REASONS.doc;
  if (IMAGE_EXT.includes(ext)) return REASONS.image;
  if (!kindOf(name)) return REASONS.other(ext || '?');
  return null;
}

/** R5: не больше TEXT_MAX символов */
export function cap(text) {
  const s = String(text ?? '');
  return s.length > TEXT_MAX ? { text: s.slice(0, TEXT_MAX), truncated: true } : { text: s, truncated: false };
}

const nonSpace = s => String(s).replace(/\s+/g, '').length;

/** PDF: страницы по порядку через пустую строку; чтение прекращается на лимите (R5). Бросает Error('scan'|'password') */
export async function pdfText(pdfjs, data) {
  let doc;
  try { doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise; }
  catch (e) { if (e?.name === 'PasswordException') throw Object.assign(new Error('password'), { code: 'password' }); throw e; }
  const pages = [];
  let total = 0;
  try {
    for (let i = 1; i <= doc.numPages && total < TEXT_MAX; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      const t = tc.items.map(it => (it.str || '') + (it.hasEOL ? '\n' : '')).join('').trim();
      pages.push(t);
      total += t.length + 2;
    }
  } finally { doc.destroy?.(); }
  const chars = pages.reduce((n, t) => n + nonSpace(t), 0);
  if (!chars) throw Object.assign(new Error('empty-or-scan'), { code: pages.length ? 'scan' : 'empty' });
  if (chars / pages.length < SCAN_MIN) throw Object.assign(new Error('scan'), { code: 'scan' });
  return { ...cap(pages.join('\n\n')), pages: doc.numPages };
}

/** XLSX и XLS: «Лист: <имя>», строки через перевод строки, ячейки через табуляцию, пустые строки пропускаются (R2) */
export function sheetText(XLSX, data) {
  const wb = XLSX.read(data, { type: 'array' });
  return wb.SheetNames.map(name => {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false, defval: '', raw: false })
      .map(r => r.map(c => String(c ?? '').replace(/[\t\r\n]+/g, ' ').trim()))
      .filter(r => r.some(Boolean))
      .map(r => r.join('\t').replace(/\t+$/, ''));
    return [`Лист: ${name}`, ...rows].join('\n');
  }).join('\n\n');
}

/**
 * Прочитать файл. file: { name, size, arrayBuffer(), text() } (File в браузере).
 * libs(kind) → Promise библиотеки: pdf → pdfjs, docx → mammoth, sheet → XLSX.
 * Ответ: { ok: true, text, truncated, pages? } или { ok: false, reason }.
 */
export async function readFile(file, libs) {
  const before = refusalBefore(file.name, file.size);
  if (before) return { ok: false, reason: before };
  const kind = kindOf(file.name);
  try {
    let out;
    if (kind === 'text') out = cap(await file.text());
    else {
      const lib = await libs(kind);
      const data = new Uint8Array(await file.arrayBuffer());
      if (kind === 'pdf') out = await pdfText(lib, data);
      else if (kind === 'docx') out = cap((await lib.extractRawText({ arrayBuffer: data.buffer })).value);
      else out = cap(sheetText(lib, data));
    }
    if (!nonSpace(out.text)) return { ok: false, reason: REASONS.empty };
    return { ok: true, ...out };
  } catch (e) {
    return { ok: false, reason: REASONS[e?.code] || REASONS.broken };
  }
}

/** R1, R5, R6: подпись о чтении у файла в списке */
export function readMark(f) {
  if (f.reading) return 'читаю…';
  if (f.lost) return 'добавь файл заново';
  if (f.truncated) return 'прочитано начало файла: 200 000 символов';
  if (f.text != null) return f.pages ? `прочитан, ${f.pages} стр.` : 'прочитан';
  return '';
}

/** R22: файлы демо-примера — в снимке нет их текста, поэтому они «прочитаны» с текстом-заглушкой и уходят в DemoApi.upload */
export const DEMO_FILE_TEXT = 'Материал демо-примера.';
export const demoFile = (name, kind) => ({ name, kind, text: DEMO_FILE_TEXT });

// ---------------------------------------------------------------- состояние отправки в цепочке (R16–R21, E5)

/** Элементы цепочки из черновика: файлы и уточнения, каждый со своим состоянием wait | sent | lost */
export function chainItems(d) {
  const single = d.files.length === 1;
  return [
    ...d.files.map(f => ({ kind: 'file', name: f.name, text: f.text ?? null, type: single ? f.kind : undefined, state: f.lost || f.text == null ? 'lost' : 'wait' })),
    ...d.notes.map((t, i) => ({ kind: 'note', name: `Уточнение ${i + 1}.txt`, text: t, type: 'other', state: 'wait' })),
  ];
}
/** Ещё не отправленные элементы (ждут или потеряны) */
export const unsent = items => (items || []).filter(it => it.state !== 'sent');
/** Что мешает запуску сборки: первый потерянный файл или null (R20) */
export const blocker = items => (items || []).find(it => it.state === 'lost') || null;
/** Подпись элемента цепочки, как его называет экран ошибки */
export const itemLabel = it => it.kind === 'note' ? `уточнение «${it.name.replace(/\.txt$/, '')}»` : `файл «${it.name}»`;
/** Текст ошибки на экране цепочки (R20) */
export const sendError = (it, reason) => `${it.kind === 'note' ? 'Не отправлено' : 'Не отправлен'} ${itemLabel(it)}: ${reason}`;

/** E5: что хранить между перезагрузками: имена файлов (содержимое теряется) и текст уточнений целиком */
export const pendingSnapshot = items => unsent(items).map(it => it.kind === 'note' ? { kind: 'note', name: it.name, text: it.text, type: it.type } : { kind: 'file', name: it.name, type: it.type });
export const pendingRestore = snap => (Array.isArray(snap) ? snap : []).map(it => it.kind === 'note' ? { ...it, state: 'wait' } : { kind: 'file', name: String(it.name || ''), text: null, type: it.type, state: 'lost' });

/** E6: файл с тем же именем, что потерянный элемент, занимает его место и ждёт отправки. Возвращает true, если место нашлось */
export function refill(items, f) {
  const it = (items || []).find(x => x.kind === 'file' && x.state === 'lost' && x.name === f.name);
  if (!it) return false;
  Object.assign(it, { text: f.text, state: 'wait' });
  return true;
}
