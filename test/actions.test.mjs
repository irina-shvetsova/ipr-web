import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const views = fs.readFileSync(new URL('../src/views.js', import.meta.url), 'utf8');
const block = src.slice(src.indexOf('const ACT = {'), src.indexOf('\n};', src.indexOf('const ACT = {')));
// Ключи верхнего уровня таблицы действий: два пробела отступа, затем имя или 'имя', затем двоеточие
const keys = [...block.matchAll(/^ {2}(?:'([^']+)'|([A-Za-z_$][\w$]*)):/gm)].map(m => m[1] || m[2]);

test('в таблице действий ACT нет повторяющихся ключей (второй молча заменяет первый)', () => {
  assert.ok(keys.length > 20, 'таблица действий найдена');
  const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
  assert.deepEqual(dup, []);
});

test('строка «Мои планы» и кнопка «План готов» вызывают разные действия', () => {
  assert.match(views, /row\(p, 'open-plan'\)/);
  assert.match(views, /data-act="open-built">Открыть план/);
  assert.ok(keys.includes('open-plan') && keys.includes('open-built'));
});
