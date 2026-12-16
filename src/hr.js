// Страница «Аналитика для HR» (specs/hr-dashboard.md R13–R21). Разметка и поведение — по макету update/IPR-HR-v2.html.
import { HttpApi } from './api.js?v=v11.5';
import * as H from './hr-model.js?v=hr2';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const PATHS = { help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.1', date: 'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4', download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6', right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', close: 'M5 5l14 14M19 5 5 19' };
const icon = (k, size = 18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${PATHS[k]}"/></svg>`;
const esc = H.esc;
const SIZE = 8;

const cfg = window.IPR_CONFIG || {};
const base = cfg.apiBase ?? (location.port === '8787' ? '/api' : null);
const api = base && base !== 'demo' ? new HttpApi(base) : null;

let data = null; // {quarter, title, quarters, rows, groups}
const f = { status: 'ready', pick: null, role: '', group: '', term: '', page: 0, sort: 'name', dir: 1 };
let view = 'trend', shown = [];

// ---------------------------------------------------------------- загрузка и ошибки

function fatal(title, text, back = true) {
  $('#help').hidden = true;
  $('#app').innerHTML = `<div class=title><h1>${esc(title)}</h1></div><p>${esc(text)}</p>${back ? '<p style="margin-top:18px"><a href="./" class=reset>К моим планам</a></p>' : ''}`;
}

// Пока на сайте нет входа по почте (гостевой режим), HR входит по коду из HR_CODES. Сессия HR хранится только во вкладке:
// гостевая сессия сотрудника в localStorage (с его планами) не затирается
const HR_KEY = 'ipr_hr_session';
let guestMode = null;
try { const t = sessionStorage.getItem(HR_KEY); if (t && api) api.setSession(t, false); } catch { /* хранилище недоступно */ }

async function isGuestMode() {
  if (guestMode === null) guestMode = await api.authConfig().then(c => c.mode === 'guest').catch(() => false);
  return guestMode;
}
function codeForm(title, text) {
  $('#help').hidden = true;
  $('#app').innerHTML = `<div class=title><h1>${esc(title)}</h1></div><p>${esc(text)}</p>
    <form id=codeForm class=codeForm><label for=hrCode>Код доступа HR</label><input id=hrCode autocomplete=off required minlength=12><button class=reset>Войти</button><p class=err role=alert></p></form>`;
  $('#hrCode').focus();
  $('#codeForm').onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api.req('POST', '/auth/guest', { code: $('#hrCode').value.trim() });
      if (!r.hr) { $('#codeForm .err').textContent = 'Код не подходит. Проверь его или попроси новый у администратора.'; return; }
      api.setSession(r.session, false);
      try { sessionStorage.setItem(HR_KEY, r.session); } catch { /* */ }
      $('#app').innerHTML = '<p role=status>Загружаю данные…</p>';
      load();
    } catch (err) { $('#codeForm .err').textContent = err.message; }
  };
}
async function noAccess(title, text) {
  if (await isGuestMode()) return codeForm('Вход для HR', 'Введи код доступа, который выдал администратор.');
  return fatal(title, text);
}

async function load(quarter) {
  if (!api) return fatal('Аналитика недоступна', 'Страница работает только с сервером приложения.');
  if (!api.session) return noAccess('Нужно войти', 'Войди по рабочей почте на главной странице и вернись сюда.');
  try { data = await api.hrPlans(quarter); }
  catch (e) {
    if (e.status === 401) { try { sessionStorage.removeItem(HR_KEY); } catch { /* */ } return noAccess('Нужно войти', 'Сессия закончилась. Войди по рабочей почте на главной странице.'); }
    if (e.status === 403) return noAccess('Нет доступа к аналитике', 'Эта страница доступна только сотрудникам HR из списка.'); // E7
    return fatal('Не удалось загрузить данные', e.message);
  }
  if (!$('#kpis')) frame();
  $('#period').innerHTML = data.quarters.map(q => `<option value="${esc(q.id)}" ${q.id === data.quarter ? 'selected' : ''}>${esc(q.title)}</option>`).join('');
  options();
  summary(); draw();
}

function frame() {
  $('#help').hidden = false;
  $('#app').innerHTML = `<div class=title><h1>Планы развития</h1><div class=period>${icon('date')}<select id=period aria-label="Квартал"></select></div></div>
<section class=kpis id=kpis aria-label="Сводка за квартал"></section>
<div class=charts><section><div class=row><h2>Создание ИПР</h2><select id=view aria-label="График"><option value=trend>Динамика по месяцам</option><option value=stage>Где остановились</option><option value=time>Время на ИПР</option></select></div><div id=plot></div><small id=foot></small></section>
<section><div class=row><h2>Зоны развития</h2><small>Готовые ИПР</small></div><div id=chart></div><small id=zonesTotal></small></section></div>
<section class=registry aria-label="Список планов"><div class=row><div class=tabs id=tabs></div><button class=export id=export>${icon('download')}Скачать CSV</button></div>
<div class=tools><label class=search>${icon('search')}<input type=search id=search placeholder="Поиск по имени, почте, роли или зоне" aria-label="Поиск по имени, почте, роли или зоне"></label><select id=role aria-label="Роль"></select><select id=zone aria-label="Зона развития"></select><button class=reset id=reset>Сбросить</button></div>
<div id=sel></div><div id=result></div><footer><span id=count aria-live=polite></span><div id=pages class=line></div></footer><div class=disclaimer>Время указано без ожидания генерации и перерывов.</div></section>`;
  $('#period').onchange = () => { clear(); load($('#period').value); };
  $('#view').onchange = () => { view = $('#view').value; clear(); if (view === 'stage') f.status = 'draft'; plot(); draw(); };
  $('#reset').onclick = () => { clear(); draw(); };
  $('#search').oninput = () => { f.term = $('#search').value; f.page = 0; draw(); };
  $('#role').oninput = () => { f.role = $('#role').value; f.page = 0; draw(); };
  $('#zone').oninput = () => { f.group = $('#zone').value; f.page = 0; draw(); };
  $('#export').onclick = exportCsv;
}

function options() {
  const roles = [...new Set(data.rows.map(r => r.role).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
  $('#role').innerHTML = '<option value="">Все роли</option>' + roles.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
  $('#zone').innerHTML = '<option value="">Все зоны</option>' + data.groups.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
}

function clear() {
  Object.assign(f, { status: 'ready', pick: null, role: '', group: '', term: '', page: 0 });
  if ($('#search')) { $('#search').value = ''; $('#role').value = ''; $('#zone').value = ''; }
}

function showGroup(status, pick = null) {
  clear(); f.status = status; f.pick = pick; draw();
  if (innerWidth < 901) $('.registry').scrollIntoView();
}

// ---------------------------------------------------------------- сводка и графики (R14–R16)

function summary() {
  const t = H.tiles(data.rows);
  const tile = (a, b, c, act) => `<button data-tile="${act}"><span>${a}</span><b>${b}</b><small>${c}</small></button>`;
  $('#kpis').innerHTML = `<button data-tile=ready><span>Доля готовых ИПР</span><b>${Math.round(t.pct)}%</b><div class=segments><div style="width:${t.pct}%"></div></div></button>`
    + tile('Начали', t.started, 'Всего за квартал', 'all') + tile('В процессе', t.draft, 'ИПР ещё не готов', 'draft') + tile('Завершили', t.ready, 'ИПР готов', 'ready')
    + tile('Время на ИПР', t.median == null ? '—' : `${t.median.toLocaleString('ru-RU')} мин`, 'Медиана у завершивших', 'time');
  $$('[data-tile]').forEach(b => { b.onclick = () => {
    if (b.dataset.tile === 'time') { view = 'time'; $('#view').value = 'time'; plot(); showGroup('ready'); $('.charts').scrollIntoView(); }
    else showGroup(b.dataset.tile);
  }; });
  plot();
  const z = H.zoneStats(data.rows, data.groups);
  $('#zonesTotal').textContent = `Всего в готовых ИПР · ${z.zones} выбранных зон · ${z.actions} действий`;
  $('#chart').innerHTML = z.freq.map(([g, n]) => `<button class=bar data-g="${esc(g)}" aria-pressed="false"><span>${esc(g)}</span><i><em style="width:${100 * n / Math.max(z.done, 1)}%"></em></i><b>${n}</b></button>`).join('');
  $$('#chart button').forEach(b => { b.onclick = () => {
    const toggle = f.group === b.dataset.g && f.status === 'ready';
    clear(); f.group = toggle ? '' : b.dataset.g; $('#zone').value = f.group; draw();
    if (innerWidth < 801) $('.registry').scrollIntoView();
  }; });
}

const bar = (t, n, max, i) => `<button class=bar data-group="${i}"><span>${t}</span><i><em style="width:${100 * n / Math.max(max, 1)}%"></em></i><b>${n}</b></button>`;
function plot() {
  let out, note;
  if (view === 'trend') {
    const values = H.trend(data.rows, data.quarter), max = Math.max(1, ...values.flat());
    out = `<div class=legend><span>Начали</span><span>Завершили</span></div><div class=months>${values.map(pair => `<div class=month>${pair.map(x => `<i style="height:${x * 80 / max}%"><b>${x}</b></i>`).join('')}</div>`).join('')}</div><div class=ticks>${H.monthsOf(data.quarter).map(m => `<span>${m}</span>`).join('')}</div>`;
    note = 'Начало — первая отметка на шаге «Мои данные». Завершение — первый переход к готовому ИПР.';
  } else if (view === 'time') {
    const counts = H.timeCounts(data.rows), total = counts.reduce((a, b) => a + b, 0);
    out = total ? H.TIMES.map((t, i) => bar(t, counts[i], total, i)).join('') : '<p>Нет данных о времени.</p>'; // E2
    note = 'Активное время в готовых ИПР. Выбери интервал для просмотра списка.';
  } else {
    const counts = H.stageCounts(data.rows), total = counts.reduce((a, b) => a + b, 0);
    out = H.STAGES.map((t, i) => bar(t, counts[i], total, i)).join('');
    note = 'Последний этап у тех, кто ещё работает над ИПР. Выбери этап, чтобы увидеть сотрудников.';
  }
  $('#plot').innerHTML = out; $('#foot').textContent = note;
  $$('[data-group]').forEach(b => { b.onclick = () => showGroup(view === 'time' ? 'ready' : 'draft', { key: view === 'time' ? 'bin' : 'stage', i: +b.dataset.group }); });
}

// ---------------------------------------------------------------- реестр (R17, R18)

const badge = r => `<span class="status ${H.isReady(r) ? '' : 'draft'}">${H.isReady(r) ? 'Готов' : 'В процессе'}</span>`;
const dl = r => `<button class=download title="Скачать ИПР · ${esc(H.who(r))}" aria-label="Скачать ИПР · ${esc(H.who(r))}" data-dl="${esc(r.id)}">${icon('download', 16)}DOCX</button>`;

function draw() {
  $('#sel').innerHTML = f.pick ? `<button id=unpick>${(f.pick.key === 'stage' ? H.STAGES : H.TIMES)[f.pick.i]}　×</button>` : '';
  if (f.pick) $('#unpick').onclick = () => { f.pick = null; f.page = 0; draw(); };
  const { set, tab } = H.filterRows(data.rows, f);
  $('#tabs').innerHTML = [['ready', 'Готовые'], ['draft', 'В процессе'], ['all', 'Все планы']].map(([v, t]) => `<button aria-pressed="${v === f.status}" data-status="${v}">${t}<b>${set.filter(r => v === 'all' || H.isReady(r) === (v === 'ready')).length}</b></button>`).join('');
  $$('#tabs button').forEach(b => { b.onclick = () => { f.status = b.dataset.status; f.page = 0; draw(); }; });
  shown = H.sortRows(tab, f.sort, f.dir);
  $$('#plot .bar').forEach(b => b.setAttribute('aria-pressed', String(f.pick?.i === +b.dataset.group)));
  $$('#chart .bar').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === f.group && f.status === 'ready')));
  $('#reset').disabled = !f.pick && !f.term && !f.role && !f.group && f.status === 'ready';
  const first = f.page * SIZE, rows = shown.slice(first, first + SIZE), total = shown.length;
  const th = (k, t) => `<th aria-sort="${f.sort !== k ? 'none' : f.dir === 1 ? 'ascending' : 'descending'}"><button data-sort="${k}">${t} ${f.sort === k ? (f.dir === 1 ? '↑' : '↓') : '↕'}</button></th>`;
  $('#result').innerHTML = total
    ? `<div class=table><table aria-label="ИПР за квартал"><thead><tr>${th('name', 'Сотрудник')}<th>Статус ИПР</th><th>Зоны развития</th>${th('actions', 'Действия')}${th('mins', 'Время')}<th>ИПР</th></tr></thead><tbody>${rows.map(r => `<tr data-id="${esc(r.id)}"><td><button>${esc(H.who(r))}</button>${r.name ? `<small>${esc(r.email)}</small>` : ''}<small>${esc(r.role)}</small></td><td>${badge(r)}${H.isReady(r) ? '' : `<small>${H.STAGES[r.stage] || ''}</small>`}</td><td>${r.zones.map(z => esc(z.label)).join(' · ') || 'Зоны не выбраны'}</td><td>${r.actions}</td><td>${r.active_min == null ? '—' : `${r.active_min} мин`}</td><td>${H.isReady(r) && r.plan_id ? dl(r) : icon('right')}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="table empty"><h3>Планов по этим условиям нет</h3><button id=showAll>Показать все планы квартала</button></div>';
  if (!total) $('#showAll').onclick = () => { clear(); f.status = 'all'; draw(); };
  $$('[data-id]').forEach(row => { row.onclick = () => details(data.rows.find(r => r.id === row.dataset.id)); });
  $$('[data-dl]').forEach(b => { b.onclick = e => { e.stopPropagation(); word(b.dataset.dl); }; });
  $$('[data-sort]').forEach(b => { b.onclick = () => { const k = b.dataset.sort; f.dir = k === f.sort ? -f.dir : 1; f.sort = k; f.page = 0; draw(); }; });
  $('#count').textContent = total ? `Показано ${first + 1}–${first + rows.length} из ${total}` : 'Нет результатов';
  $('#pages').innerHTML = total > SIZE ? `<button aria-label="Предыдущая страница" ${!f.page ? 'disabled' : ''} data-flip=-1>${icon('left')}</button>${f.page + 1} / ${Math.ceil(total / SIZE)}<button aria-label="Следующая страница" ${first + SIZE >= total ? 'disabled' : ''} data-flip=1>${icon('right')}</button>` : '';
  $$('[data-flip]').forEach(b => { b.onclick = () => { f.page += +b.dataset.flip; draw(); $('.registry').scrollIntoView(); }; });
  $('#export').disabled = !total;
}

function panel(title, html) { $('#caption').textContent = title; $('#body').innerHTML = html; const d = $('dialog'); if (!d.open) d.showModal(); d.scrollTop = 0; }

async function details(row) {
  panel(row.plan_id ? `ИПР № ${row.plan_id} · Версия ${row.version ?? '—'}` : 'ИПР ещё не создан', '<p role=status>Загружаю…</p>');
  let c;
  try { c = await api.hrCard(row.id); }
  catch (e) { if (e.status === 403) { $('dialog').close(); return fatal('Нет доступа к аналитике', 'Эта страница доступна только сотрудникам HR из списка.'); } $('#body').innerHTML = `<p>${esc(e.message)}</p>`; return; }
  const months = H.monthsOf(c.quarter);
  $('#body').innerHTML = `<h2>${esc(c.name || c.email)}</h2><p>${c.name ? `${esc(c.email)} · ` : ''}${esc(c.role)}</p><div class="row info">${esc(c.quarter_title)}${badge(c)}</div>`
    + `<div class="row times"><span>Активное время</span><b>${c.active_min == null ? '—' : `${c.active_min} мин`}</b></div>`
    + (H.isReady(c) && c.plan_id ? dl(c).replace('DOCX', 'Скачать ИПР · DOCX') : `<p>Текущий этап — ${esc(c.stage_title || '')}. Скачать ИПР можно после завершения.</p>`)
    + (c.zones.length ? c.zones.map((z, i) => `<details ${i === 0 ? 'open' : ''}><summary><span>0${i + 1}</span>${esc(z.label)}</summary><small>Цель на квартал</small><p>${esc(z.goal)}</p><small>Действия и сроки</small>${z.steps.map((s, j) => `<div class=step><small>${esc(s.when || months[j] || '')}</small><div>${esc(s.text)}</div></div>`).join('')}</details>`).join('') : '<p>Зоны и действия пока не выбраны.</p>')
    + '<p class=sub>Показана последняя сохранённая версия. Данных о выполнении действий нет.</p>';
  $$('#body [data-dl]').forEach(b => { b.onclick = () => word(b.dataset.dl); });
}

function save(blob, name) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 3000);
}

async function word(id) {
  try {
    const r = await api.hrDocx(id);
    const bytes = Uint8Array.from(atob(r.content_base64), ch => ch.charCodeAt(0));
    save(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), r.name);
  } catch (e) { alert(e.message); }
}

function exportCsv() {
  const [y, q] = data.quarter.split('-Q');
  save(new Blob([H.csv(shown, data.title)], { type: 'text/csv;charset=utf-8' }), `IPR-HR-${y}-Q${q}.csv`);
}

// ---------------------------------------------------------------- справка (R20)

const HELP = `<h2>Как считаются показатели</h2>
<h3>Кто начал и кто завершил</h3><p>«Начали» — все, у кого есть первая отметка на шаге «Мои данные» в этом квартале. Из них одни ещё в процессе, другие уже получили готовый ИПР. Доля готовых — число завершивших, делённое на число начавших.</p>
<p>«Готов» означает, что сотрудник впервые перешёл к готовому ИПР (шаг 4). Если потом он правит план, план остаётся готовым, а в карточке видна последняя версия. Выполнение действий не отслеживается.</p>
<p>Каждый план — отдельная строка. Кто остановился на «Моих данных», показан по почте: план ещё не создан.</p>
<h3>Активное время</h3><p>Сумма времени работы в форме, вопросах и редакторе за все сеансы: вкладка открыта на экране и человек что-то делает. Перерывы, фоновая вкладка и ожидание генерации исключаются. Для готовых ИПР — время до первого завершения, медиана по завершившим. У остальных — время с начала работы.</p>
<h3>Планы до запуска аналитики</h3><p>У планов, начатых до запуска аналитики, активное время неизвестно («—»). Такой план считается готовым, если его отправили руководителю или скачали.</p>
<h3>Динамика</h3><p>Планы относятся к кварталу начала. Сотрудник может начать в одном месяце и завершить в следующем. На графике «Где остановились» виден последний этап работы, причина остановки неизвестна.</p>
<h3>Зоны и действия</h3><p>Зоны группируются по 8 темам методики; зоны вне этих тем попадают в «Свою тему». В одном плане может быть до трёх зон, поэтому сумма по диаграмме может превышать число планов. Точное название зоны видно в списке и карточке.</p>
<h3>Фильтры и выгрузка</h3><p>Выбор квартала меняет весь экран. Остальные фильтры меняют список и выгрузку CSV. Выбор строки диаграммы открывает готовые планы с этой темой и сбрасывает другие фильтры.</p>
<h3>Какие данные доступны HR</h3><p>В карточке видны зоны, цели, действия и сроки. Ответы на вопросы, загруженные документы, обучение, саморефлексия и вопросы для встречи скрыты.</p>`;

for (const [sel, k] of [['#help', 'help'], ['#close', 'close']]) $(sel).insertAdjacentHTML('afterbegin', icon(k));
$('#close').onclick = () => $('dialog').close();
$('#help').onclick = () => panel('Справка', HELP);
load();
