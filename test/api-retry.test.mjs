import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HttpApi, RETRY_429, retryDelay, pollDelay } from '../src/api.js';

const res = (status, body = {}) => ({ status, ok: status < 400, json: async () => body });

test('429 (облако не запустило функцию) повторяется, в том числе для POST', async () => {
  const seq = [res(429), res(429), res(200, { ok: 1 })];
  let n = 0;
  const api = new HttpApi('/api', async () => seq[n++], { sleep: async () => {} });
  assert.deepEqual(await api.req('POST', '/plans/p/tutor', { message: 'x' }), { ok: 1 });
  assert.equal(n, 3);
});

test('429 подряд десять раз — ошибка со статусом 429; паузы между попытками около 55 с', async () => {
  let n = 0, waited = 0;
  const api = new HttpApi('/api', async () => { n++; return res(429); }, { sleep: async ms => { waited += ms; } });
  await assert.rejects(api.req('GET', '/jobs/j'), e => e.status === 429);
  assert.equal(n, RETRY_429);
  assert.ok(waited > 40000 && waited < 70000, `ждали ${waited} мс`);
  for (let a = 1; a < RETRY_429; a++) assert.ok(retryDelay(a) <= 8000 * 1.2);
});

test('опрос статуса: 3 с в начале, не чаще раза в 8 с потом, 15 с во фоновой вкладке', () => {
  assert.ok(pollDelay(0) >= 2500 && pollDelay(0) <= 3500);
  for (let n = 5; n < 60; n++) { const d = pollDelay(n); assert.ok(d >= 6800 && d <= 9200, `${n}: ${d}`); }
  assert.equal(pollDelay(0, true), 15000);
  // за 4 минуты сборки — не больше 35 опросов (раньше при 1,5 с — около 160)
  let t = 0, k = 0; while (t < 240000) t += pollDelay(k++);
  assert.ok(k <= 35, `опросов ${k}`);
});

test('другие ошибки не повторяются', async () => {
  let n = 0;
  const api = new HttpApi('/api', async () => { n++; return res(409, { error: 'занято' }); }, { sleep: async () => {} });
  await assert.rejects(api.req('POST', '/plans/p/ops', {}), /занято/);
  assert.equal(n, 1);
});
