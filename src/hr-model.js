// Расчёты дашборда HR без DOM (specs/hr-dashboard.md R14–R19). Строки приходят из GET /hr/plans.

export const STAGES = ['Мои данные', 'Уточнения', 'Работа с планом'];
export const TIMES = ['До 10 мин', '10–19 мин', '20–29 мин', '30–44 мин', '45 мин и более'];
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const isReady = r => r.status === 'ready';
export const who = r => r.name || r.email;
export const timeBin = min => [10, 20, 30, 45, Infinity].findIndex(x => min < x);
export const monthsOf = quarter => { const q = +quarter.split('-Q')[1]; return MONTHS.slice((q - 1) * 3, q * 3); };

export function median(values) {
  const m = values.filter(v => v != null).sort((a, b) => a - b);
  if (!m.length) return null;
  return (m[Math.floor((m.length - 1) / 2)] + m[Math.floor(m.length / 2)]) / 2;
}

/** Плитки (R14) */
export function tiles(rows) {
  const done = rows.filter(isReady);
  return {
    started: rows.length,
    draft: rows.length - done.length,
    ready: done.length,
    pct: rows.length ? done.length / rows.length * 100 : 0,
    median: median(done.map(r => r.active_min)),
  };
}

/** «Динамика по месяцам» (R15, E4): начали и завершили в каждом месяце квартала */
export function trend(rows, quarter) {
  const [y, q] = quarter.split('-Q').map(Number);
  const month = iso => { const d = new Date(iso); return d.getUTCFullYear() === y ? d.getUTCMonth() - (q - 1) * 3 : -1; };
  return [0, 1, 2].map(i => [rows.filter(r => month(r.started_at) === i).length, rows.filter(r => isReady(r) && r.ready_at && month(r.ready_at) === i).length]);
}

/** «Где остановились» и «Время на ИПР» (R15) */
export const stageCounts = rows => STAGES.map((_, i) => rows.filter(r => !isReady(r) && r.stage === i).length);
export const timeCounts = rows => TIMES.map((_, i) => rows.filter(r => isReady(r) && r.active_min != null && timeBin(r.active_min) === i).length);

/** Зоны (R16): число готовых планов с зоной в группе, по убыванию; суммы зон и действий */
export function zoneStats(rows, groups) {
  const done = rows.filter(isReady);
  const freq = groups.map(g => [g, done.filter(r => r.zones.some(z => z.group === g)).length]).sort((a, b) => b[1] - a[1]);
  return { freq, zones: done.reduce((n, r) => n + r.zones.length, 0), actions: done.reduce((n, r) => n + r.actions, 0), done: done.length };
}

const norm = s => String(s || '').toLowerCase().replaceAll('ё', 'е');

/**
 * Фильтр реестра (R17). f: {status: 'ready'|'draft'|'all', pick: {key: 'stage'|'bin', i}|null, role, group, term}
 * Возвращает строки без учёта вкладки (для счётчиков) и с учётом вкладки
 */
export function filterRows(rows, f) {
  const term = norm(f.term).trim();
  const set = rows.filter(r => (!f.pick || (f.pick.key === 'stage' ? !isReady(r) && r.stage === f.pick.i : isReady(r) && r.active_min != null && timeBin(r.active_min) === f.pick.i))
    && (!f.role || r.role === f.role)
    && (!f.group || r.zones.some(z => z.group === f.group))
    && norm([r.name, r.email, r.role, ...r.zones.flatMap(z => [z.label, z.group])].join(' ')).includes(term));
  const tab = set.filter(r => f.status === 'all' || isReady(r) === (f.status === 'ready'));
  return { set, tab };
}

export function sortRows(rows, key, dir) {
  const val = r => (key === 'name' ? who(r) : key === 'mins' ? r.active_min ?? -1 : r.actions);
  return [...rows].sort((a, b) => dir * (key === 'name' ? val(a).localeCompare(val(b), 'ru') : val(a) - val(b)));
}

/** CSV (R19): `;`, BOM, защита от формул Excel */
export function csv(rows, quarterTitle) {
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; };
  const head = ['Квартал', 'ID плана', 'Версия', 'Сотрудник', 'Почта', 'Роль', 'Статус ИПР', 'Зоны развития', 'Группы зон', 'Число действий', 'Активное время, мин', 'Этап'];
  const body = rows.map(r => [quarterTitle, r.plan_id || '', r.version ?? '', r.name || '', r.email, r.role, isReady(r) ? 'Готов' : 'В процессе',
    r.zones.map(z => z.label).join(', '), [...new Set(r.zones.map(z => z.group))].join(', '), r.actions, r.active_min ?? '', isReady(r) ? 'Готовый ИПР' : STAGES[r.stage] || '']);
  return '﻿' + [head, ...body].map(row => row.map(cell).join(';')).join('\r\n');
}
