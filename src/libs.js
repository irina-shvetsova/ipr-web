// Загрузка библиотек чтения файлов из web/vendor/ по первому файлу своего формата (specs/materials-upload.md, R3, R4, E8).
// Неудачная загрузка не запоминается: следующий выбор файла пробует снова.

const url = p => new URL(`../vendor/${p}`, import.meta.url).href;
const cache = {};

function script(src, global) {
  return new Promise((res, rej) => {
    if (window[global]) return res(window[global]);
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => (window[global] ? res(window[global]) : rej(new Error(`${global} не загрузилась`)));
    s.onerror = () => { s.remove(); rej(new Error(`${global} не загрузилась`)); };
    document.head.append(s);
  });
}

const loaders = {
  pdf: async () => {
    const pdfjs = await import(url('pdfjs/pdf.min.mjs'));
    pdfjs.GlobalWorkerOptions.workerSrc = url('pdfjs/pdf.worker.min.mjs');
    return pdfjs;
  },
  docx: () => script(url('mammoth/mammoth.browser.min.js'), 'mammoth'),
  sheet: () => import(url('sheetjs/xlsx.mjs')),
};

/** Библиотека для способа чтения из files.kindOf: pdf | docx | sheet */
export function loadLib(kind) {
  if (!cache[kind]) cache[kind] = loaders[kind]().catch(e => { delete cache[kind]; throw e; });
  return cache[kind];
}
