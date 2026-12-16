// specs/hr-dashboard.md R23
import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../src/hr-model.js';

const row = (o = {}) => ({ id: 'p', plan_id: 'p', email: 'a@x.ru', name: '', role: 'Аналитик', version: 1, status: 'ready', stage: null, started_at: '2026-10-05T10:00:00Z', ready_at: '2026-11-02T10:00:00Z', active_min: 20, zones: [], actions: 0, ...o });
const rows = [
  row({ id: '1', active_min: 8, zones: [{ group: 'Делегирование', label: 'Передача отчётов' }], actions: 3 }),
  row({ id: '2', active_min: 25, zones: [{ group: 'Делегирование', label: 'Делегирование' }, { group: 'Своя тема', label: 'Ёмкие письма' }], actions: 5 }),
  row({ id: '3', active_min: null }),
  row({ id: '4', status: 'draft', stage: 0, ready_at: null, active_min: 3, started_at: '2026-12-01T10:00:00Z' }),
  row({ id: '5', status: 'draft', stage: 2, ready_at: null, active_min: 12, name: 'Анна', email: 'anna@x.ru' }),
];

test('R14: плитки и медиана без пустого времени', () => {
  const t = H.tiles(rows);
  assert.deepEqual([t.started, t.draft, t.ready, Math.round(t.pct)], [5, 2, 3, 60]);
  assert.equal(t.median, 16.5);
  assert.equal(H.tiles([]).pct, 0); // E1
  assert.equal(H.tiles([row({ active_min: null })]).median, null); // E2
});

test('R15: динамика, этапы и интервалы времени', () => {
  assert.deepEqual(H.trend(rows, '2026-Q4'), [[4, 0], [0, 3], [1, 0]]);
  assert.deepEqual(H.stageCounts(rows), [1, 0, 1]);
  assert.deepEqual(H.timeCounts(rows), [1, 0, 1, 0, 0]);
  assert.deepEqual(H.monthsOf('2026-Q4'), ['Октябрь', 'Ноябрь', 'Декабрь']);
});

test('R16: группы зон считаются по готовым планам, один план — один раз на группу', () => {
  const z = H.zoneStats(rows, ['Делегирование', 'Обратная связь', 'Своя тема']);
  assert.deepEqual(z.freq, [['Делегирование', 2], ['Своя тема', 1], ['Обратная связь', 0]]);
  assert.deepEqual([z.zones, z.actions], [3, 8]);
});

test('R17: поиск по почте и названию зоны с ё, вкладки, фильтры', () => {
  const f = o => H.filterRows(rows, { status: 'all', pick: null, role: '', group: '', term: '', ...o });
  assert.deepEqual(f({ term: 'ANNA@' }).tab.map(r => r.id), ['5']);
  assert.deepEqual(f({ term: 'емкие' }).tab.map(r => r.id), ['2']);
  assert.deepEqual(f({ group: 'Делегирование' }).tab.map(r => r.id), ['1', '2']);
  assert.deepEqual(f({ status: 'draft' }).tab.map(r => r.id), ['4', '5']);
  assert.deepEqual(f({ pick: { key: 'stage', i: 2 } }).tab.map(r => r.id), ['5']);
  assert.deepEqual(f({ pick: { key: 'bin', i: 0 } }).tab.map(r => r.id), ['1']);
  assert.deepEqual(H.sortRows(rows, 'mins', -1).map(r => r.id), ['2', '5', '1', '4', '3']);
});

test('R19: CSV с BOM, разделителем ; и защитой от формул', () => {
  const out = H.csv([row({ name: '=HYPERLINK("x")', role: '+7', zones: [{ group: 'Своя тема', label: '@тема' }], actions: 2 })], 'IV квартал 2026');
  assert.ok(out.startsWith('﻿"Квартал";"ID плана"'));
  assert.ok(out.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(out.includes(`"'+7"`));
  assert.ok(out.includes(`"'@тема"`));
  assert.ok(!/;"=/.test(out));
});

test('R21: экранирование', () => {
  assert.equal(H.esc('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;');
});
