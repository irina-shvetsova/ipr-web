# Библиотеки чтения файлов

Копии сторонних библиотек для чтения материалов плана в браузере ([specs/materials-upload.md](../../specs/materials-upload.md), R3). CDN не используем: в корпоративных сетях его часто закрывают. Каждую библиотеку `src/libs.js` загружает только при первом выборе файла её формата.

| Папка | Библиотека | Версия | Источник | Лицензия | Файлы |
|---|---|---|---|---|---|
| `pdfjs/` | pdf.js (`pdfjs-dist`) | 6.5.438 | npm `pdfjs-dist@6.5.438`, папка `legacy/build` | Apache-2.0, `pdfjs/LICENSE` | `pdf.min.mjs`, `pdf.worker.min.mjs` |
| `mammoth/` | mammoth | 1.13.1 | npm `mammoth@1.13.1` | BSD-2-Clause, `mammoth/LICENSE` | `mammoth.browser.min.js` |
| `sheetjs/` | SheetJS Community Edition (`xlsx`) | 0.20.3 | https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz | Apache-2.0, `sheetjs/LICENSE` | `xlsx.mjs` |

pdf.js взят из сборки `legacy`: она работает в старых браузерах и в Node, где её проверяют тесты `test/materials.test.mjs`.

Как обновить: скачать новую версию из того же источника, заменить файлы, поправить таблицу и прогнать `node --test test/*.test.mjs`.
