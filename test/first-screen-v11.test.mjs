import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../src/views.js';

const draft = over => ({ name: '', role: '', tasks: [], taskDraft: '', story: '', files: [], notes: [], choice: Array(5).fill(-1), own: Array(5).fill(''), ...over });
const screen = over => V.dataHTML({ d: draft(over), hint: '', err: '', bad: null });

test('v11 R1: тексты первого экрана', () => {
  const html = screen();
  for (const t of ['<div class=cap>Индивидуальный план развития</div>', 'Дальше — пять вопросов о твоих целях и возможностях. Затем ты сможешь настроить план под себя.',
    '<h1>Мои данные</h1>', 'Ответь на два вопроса, даже если прикладываешь отчёт 360°.', '<span>01</span> Твоя роль', 'placeholder="Выбери или впиши свою роль"']) assert.ok(html.includes(t), t);
  // questions-and-workload R10: поля «рабочая ситуация» на первом экране нет
  assert.ok(!html.includes('Какую рабочую ситуацию') && !html.includes('id=story'));
  assert.ok(!html.includes('Заполни свои данные'));
});

test('v11 R2: роль — поле со скрытым списком', () => {
  const html = screen({ role: 'Аналитик' });
  assert.match(html, /<div class=roleInput><input id=role [^>]*aria-controls=roles aria-expanded=false/);
  assert.match(html, /<button class=roleArrow aria-label="Показать роли" data-act="role-toggle">/);
  assert.match(html, /<div id=roles class=pick hidden>/);
});

test('v11 R3, R4: задачи без префикса «✓», пункт «Добавить свою задачу», поле скрыто без черновика', () => {
  const html = screen({ role: 'Аналитик', tasks: ['Своя задача А'] });
  assert.ok(!html.includes('>✓ '));
  assert.match(html, /<button class=moreTask data-act="task-open">Добавить свою задачу<\/button><\/div>/);
  assert.match(html, /<div class=custom hidden>/);
  assert.match(html, /aria-label="Отменить ввод задачи" data-act="task-close">×/);
  assert.match(screen({ taskDraft: 'черновик' }), /<div class=custom ><input/);
});

test('v11 R6: полоса прогресса отражает число заполненных пунктов', () => {
  assert.match(screen(), /style="--pct:0%">Заполнено 0 из 2/);
  assert.match(screen({ role: 'Аналитик', story: 'текст' }), /style="--pct:50%">Заполнено 1 из 2/); // R10: рабочая ситуация не считается
  assert.match(screen({ role: 'Аналитик', tasks: ['x'] }), /style="--pct:100%">Заполнено 2 из 2/);
});

test('v11 R7: «Сообщить о проблеме» в левой колонке шага 1 отправляет через окно отзыва', () => {
  const html = screen();
  const aside = html.slice(html.indexOf('<aside>'), html.indexOf('</aside>'));
  assert.match(aside, /<button class=reportIssue data-act="feedback">.*Сообщить о проблеме<\/button>/s);
});
