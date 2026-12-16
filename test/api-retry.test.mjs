import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HttpApi } from '../src/api.js';

const res = (status, body = {}) => ({ status, ok: status < 400, json: async () => body });

test('429 (облако не запустило функцию) повторяется, в том числе для POST', async () => {
  const seq = [res(429), res(429), res(200, { ok: 1 })];
  let n = 0;
  const api = new HttpApi('/api', async () => seq[n++], { sleep: async () => {} });
  assert.deepEqual(await api.req('POST', '/plans/p/tutor', { message: 'x' }), { ok: 1 });
  assert.equal(n, 3);
});

test('429 подряд шесть раз — ошибка со статусом 429', async () => {
  let n = 0;
  const api = new HttpApi('/api', async () => { n++; return res(429); }, { sleep: async () => {} });
  await assert.rejects(api.req('GET', '/jobs/j'), e => e.status === 429);
  assert.equal(n, 6);
});

test('другие ошибки не повторяются', async () => {
  let n = 0;
  const api = new HttpApi('/api', async () => { n++; return res(409, { error: 'занято' }); }, { sleep: async () => {} });
  await assert.rejects(api.req('POST', '/plans/p/ops', {}), /занято/);
  assert.equal(n, 1);
});
