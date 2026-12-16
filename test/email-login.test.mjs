// specs/ecopsy-email-login.md: экран входа, «Выйти», вход по почте в клиенте API
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as V from '../src/views.js';
import { HttpApi } from '../src/api.js';

const res = (status, body = {}) => ({ status, ok: status < 400, json: async () => body });

test('R9: в гостевом режиме экран входа — почта, «Продолжить без почты», пример', () => {
  const html = V.loginHTML({ auth: { mode: 'guest', code_required: false } });
  assert.ok(html.includes('<h1>Вход в ИПР</h1>'));
  assert.ok(html.includes('Войди по рабочей почте ЭКОПСИ — планы будут доступны с любого компьютера.'));
  assert.ok(html.includes('<label for=email>Рабочая почта</label>') && html.includes('placeholder="name@ecopsy.ru"'));
  assert.ok(html.includes('data-act="email-login">Войти →'));
  assert.ok(html.includes('data-act="guest-continue">Продолжить без почты') && html.includes('Планы сохранятся только в этом браузере.'));
  assert.ok(html.includes('data-act="demo"'));
});

test('R11: при коде доступа после «Продолжить без почты» — поле кода', () => {
  const html = V.loginHTML({ auth: { mode: 'guest', code_required: true }, guestCode: true });
  assert.ok(html.includes('<label for=code>Код доступа</label>') && !html.includes('id=email'));
});

test('R4: в режиме email экран входа по ссылке прежний', () => {
  assert.ok(V.loginHTML({ auth: { mode: 'email' } }).includes('data-act="login">Получить ссылку'));
});

test('R13: в шапке есть скрытая по умолчанию кнопка «Выйти» рядом с «Мои планы»', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /data-act="my-plans" hidden>Мои планы<\/button>\s*<button class=logout data-act="logout" hidden>Выйти<\/button>/);
});

test('R10, R13: вход по почте сохраняет сессию; sessionUser отличает гостя от почты', async () => {
  const tok = email => `${Buffer.from(JSON.stringify({ kind: 'session', email })).toString('base64url')}.mac`;
  const sent = [];
  const api = new HttpApi('/api', async (url, o) => { sent.push([url, JSON.parse(o.body)]); return res(200, { session: tok('anna@ecopsy.ru'), email: 'anna@ecopsy.ru' }); }, { sleep: async () => {} });
  await api.emailLogin('Anna@ecopsy.ru');
  assert.deepEqual(sent[0], ['/api/auth/email', { email: 'Anna@ecopsy.ru' }]);
  assert.equal(api.sessionUser(), 'anna@ecopsy.ru');
  api.session = tok('guest:гость:123');
  assert.ok(api.sessionUser().startsWith('guest:'));
  api.session = 'мусор';
  assert.equal(api.sessionUser(), '');
});
