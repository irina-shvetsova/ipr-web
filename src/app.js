// ИПР·AI, новый облик по макету v10: вход, мои планы, четыре шага, окна правки, чат, демо-онбординг.
import { HttpApi, DemoApi, DEMO_CHAT, pollDelay } from './api.js?v=v12.6';
import * as M from './model.js?v=v12.6';
import * as V from './views.js?v=v12.6';
import * as F from './files.js?v=v12.6';
import { loadLib } from './libs.js?v=v12.6';

const { esc } = M;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const dlg = $('dialog');
const cfg = window.IPR_CONFIG || {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const store = {
  get: (k, d = null) => { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* приватный режим: без резерва (E3) */ } },
};
const localGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const localSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* хранилище недоступно */ } };
const emptyDraft = () => ({ name: '', role: '', tasks: [], taskDraft: '', story: '', files: [], notes: [], choice: Array(5).fill(-1), own: Array(5).fill(''), fileAsked: false, v: M.DRAFT_V });

let api = null;
const U = {
  mode: 'boot', step: 'data', k: 0, qi: 0, ci: 0, d: emptyDraft(), plan: null, planId: null, uploaded: [], job: null, jobId: null,
  phase: 'clarify', clar: {}, clarSaved: '', zoneBusy: new Set(), msgs: [], plans: [], auth: null, loginSent: null,
  hintsOff: false, hintsSeen: {}, hintsText: {}, err: '', refused: [], reading: false, reached: 0, bad: null, chain: null, chainError: null, pollError: null, mvPlan: null, hint: '',
};
let pollToken = 0, lastKey = '';

// ---------------------------------------------------------------- общее

let toastT, toastUndo = null;
/** action: { label, run, version } — кнопка в тосте (tester-feedback R17); тост с кнопкой виден 8 секунд */
function toast(t, action = null) {
  const el = $('#toast'); el.textContent = t; toastUndo = action;
  if (action) { const b = document.createElement('button'); b.type = 'button'; b.textContent = action.label; b.onclick = () => { hideToast(); action.run(); }; el.append(' ', b); }
  el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(hideToast, action ? 8000 : 4200);
}
function hideToast() { $('#toast').classList.remove('show'); toastUndo = null; }
function toLogin() { U.mode = 'login'; U.loginSent = null; dlg.open && dlg.close(); render(); }
/** Ошибка действия: 401 — вход (E2), 409 при правке — план изменился в другой вкладке (E12) */
async function fail(e, { editing = false } = {}) {
  if (e?.status === 401) return toLogin();
  if (editing && e?.status === 409 && U.planId) {
    await reloadPlan().catch(() => {});
    // 409 бывает и во время сборки: тогда это не другая вкладка, показываем ответ шлюза
    toast(U.plan?.active_job ? 'Подожди, пока план соберётся.' : 'План изменился в другой вкладке. Загружаю актуальную версию.');
    render(); return;
  }
  toast(e?.message || 'Что-то пошло не так');
}
const saveDraft = () => { if (!U.planId && !api?.demo) store.set('ipr_draft', { ...U.d, files: U.d.files.map(f => ({ name: f.name, kind: f.kind })) }); };
const loadDraft = () => { const d = store.get('ipr_draft'); return d ? M.migrateDraft({ ...emptyDraft(), v: undefined, ...d, files: (d.files || []).map(f => ({ ...f, lost: true })) }) : null; }; // R7, E1
/** materials-upload E5: неотправленные файлы и уточнения цепочки переживают перезагрузку (по plan_id) */
const pendKey = id => `ipr_pending_${id}`;
function savePending(c) {
  if (!c?.planId || api?.demo) return;
  const snap = F.pendingSnapshot(c.items);
  localSet(pendKey(c.planId), snap.length ? JSON.stringify(snap) : null);
}
const loadPending = id => { try { return F.pendingRestore(JSON.parse(localGet(pendKey(id)) || 'null')); } catch { return []; } };

function setPlan(plan, uploaded) {
  // tester-feedback E7: «Вернуть» после удаления исчезает при следующей правке плана
  if (toastUndo && plan.version !== toastUndo.version) hideToast();
  U.plan = plan; U.planId = plan.plan_id;
  if (uploaded) U.uploaded = uploaded;
  store.set('ipr_last_plan', plan.plan_id);
}
async function reloadPlan() { const r = await api.getPlan(U.planId); setPlan(r.plan, r.uploaded_materials); return r.plan; }
/** Данные шага 1 и ответы из открытого плана — для окна «Мои данные» */
function draftFromPlan(p) {
  const { choice, own } = M.choicesFromAnswers(p.answers, p.development_request); // R8, E2
  U.d = { ...emptyDraft(), name: p.profile?.name || '', role: p.profile?.role || '', tasks: (p.tasks || []).map(t => t.title), story: p.development_request || '', choice, own };
}
function clarDraft() {
  const c = U.plan?.clarifications;
  U.clar = { ...(c?.answers || {}), ...(store.get(`ipr_clar_${U.planId}_${U.plan?.version}`) || {}) };
  if (api.demo && !Object.values(U.clar).some(Boolean)) U.clar = { ...api.snap.clarify_answers };
}

// ---------------------------------------------------------------- подсказки демо (R38)

function hintFor(key) {
  if (!api?.demo || U.hintsOff || U.hintsSeen[key]) return '';
  return V.hintHTML(U.hintsText[key]);
}
const screenKey = () => U.mode !== 'flow' ? U.mode : U.step === 'work' ? `work${U.k}` : U.step === 'chain' ? 'build' : U.step;

// ---------------------------------------------------------------- отрисовка

function render() {
  const key = screenKey();
  U.hint = hintFor(key);
  $('.demoTag').hidden = !api?.demo;
  if (U.mode === 'flow') U.reached = Math.max(U.reached, V.stageOf(U.step));
  // R37: вперёд по пройденным шагам — только в демо; в рабочем режиме будущие шаги недоступны (R1)
  $('nav').innerHTML = U.mode === 'flow' ? V.navHTML(V.stageOf(U.step), { reached: api?.demo ? U.reached : V.stageOf(U.step) }) : '';
  $('.method').hidden = U.mode !== 'flow';
  // Из открытого плана можно вернуться к списку: открыть другой план или начать новый (в демо списка нет)
  $('.myPlans').hidden = !['flow', 'manager'].includes(U.mode) || !api || api.demo || !api.session;
  $('.logout').hidden = !['flow', 'plans'].includes(U.mode) || !api || (!api.demo && (!api.session || api.temp)); // ecopsy-email-login R13, R15: в примере тоже
  // v11 R7: на шаге 1 «Сообщить о проблеме» стоит в левой колонке, в шапке её нет
  $('.headActs .fb').hidden = U.mode === 'flow' && U.step === 'data';
  const main = $('main');
  if (U.mode === 'boot') main.innerHTML = '<div class=question role=status><span class=cap>ИПР·AI</span><h1>Подключаюсь…</h1><div class=building></div></div>';
  else if (U.mode === 'login') main.innerHTML = V.loginHTML(U);
  else if (U.mode === 'plans') main.innerHTML = V.plansHTML(U);
  else if (U.mode === 'manager') main.innerHTML = V.finalHTML(U, { manager: true }) + (api.demo ? '<div class=doc><button class=link data-act="manager-back">← Вернуться к своему плану</button></div>' : '');
  else if (U.step === 'data') main.innerHTML = V.dataHTML(U);
  else if (U.step === 'q') main.innerHTML = V.questionHTML(U, U.qi);
  else if (U.step === 'build' || U.step === 'chain') main.innerHTML = V.buildHTML(U);
  else if (U.step === 'clarify') main.innerHTML = V.clarifyHTML(U);
  else if (U.step === 'work') main.innerHTML = V.workHTML(U, U.k, dockHint());
  else if (U.step === 'final') main.innerHTML = V.finalHTML(U, { hint: dockHint() });
  if (U.step === 'data' && U.mode === 'flow') bindSetup();
  trackStage(); // hr-dashboard R7
  if (key !== lastKey) { lastKey = key; scrollTo(0, 0); const h = $('main article h1') || $('main h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
}

function dockHint() {
  if (U.step === 'work' && M.zones(U.plan).length > 1) return `Зона ${visibleZone() + 1} из ${M.zones(U.plan).length}. Расскажи, что хочешь изменить, или добавь обратную связь.`;
  return { data: 'Есть что добавить?', work: 'Что не подходит? Расскажи, как изменить этот блок.', final: 'Появились новые вводные? Добавь их в свои данные.' }[U.step] || 'Есть что добавить?';
}
function visibleZone() {
  const heads = $$('.work .zoneHead').map(h => h.getBoundingClientRect().top);
  if (!heads.length) return 0;
  const top = $('header').getBoundingClientRect().bottom;
  const limit = Math.min(innerHeight, $('.dock')?.getBoundingClientRect().top ?? innerHeight);
  const sizes = heads.map((y, i) => Math.max(0, Math.min(limit, heads[i + 1] ?? limit) - Math.max(top, y)));
  return Math.max(0, sizes.indexOf(Math.max(...sizes)));
}
function updateHint() { const t = $('#purpose'); if (t && U.step === 'work') { const text = dockHint(); if (t.textContent !== text) t.textContent = text; } }
addEventListener('scroll', updateHint, { passive: true });
addEventListener('resize', updateHint);

function bindSetup() {
  const drop = $('.drop');
  if (drop) { drop.ondragover = e => e.preventDefault(); drop.ondrop = e => { e.preventDefault(); addFiles(e.dataTransfer.files); }; }
  const f = $('#file');
  if (f) f.onchange = () => { addFiles(f.files); f.value = ''; };
}
/** Обновить части шага 1 без потери фокуса в поле ввода */
function refreshSetup() {
  const t = document.createElement('template');
  t.innerHTML = V.dataHTML(U);
  for (const id of ['roles', 'choices', 'tip', 'count']) { const a = $('#' + id), b = t.content.querySelector('#' + id); if (a && b) a.innerHTML = b.innerHTML; }
  const c = $('#count'), pct = t.content.querySelector('#count')?.style.getPropertyValue('--pct');
  if (c && pct) c.style.setProperty('--pct', pct);
}

// v11 R2: выпадающий список ролей
function showRoles(open) {
  const list = $('#roles'), input = $('#role');
  if (!list || !input) return;
  list.hidden = !open;
  input.setAttribute('aria-expanded', String(open));
}
// v11 R4: поле своей задачи
function openTask() { const c = $('.setup .custom'); if (!c) return; c.hidden = false; $('#taskDraft').focus(); }
function closeTask() {
  U.d.taskDraft = ''; saveDraft();
  const c = $('.setup .custom'); if (!c) return;
  $('#taskDraft').value = ''; c.hidden = true; refreshSetup();
}

/** Чтения файлов, которые ещё идут: отправка их дожидается (E1) */
const reading = new Set();
const waitReading = async () => { while (reading.size) await Promise.all([...reading]); };
/**
 * R1, R9, E2, E6: текст извлекается сразу при выборе. Пока читается — пометка «читаю…»; отказ — строка с причиной в refused.
 * chain: элементы цепочки; прочитанный файл с именем потерянного элемента занимает его место.
 */
function addFiles(list, target = U.d.files, refused = U.refused, redraw = () => { saveDraft(); render(); }, chain = null) {
  const jobs = Array.from(list || []).map(file => {
    const item = { name: file.name, kind: M.guessKind(file.name), reading: true };
    const i = target.findIndex(x => x.name === file.name);
    if (i >= 0) target[i] = item; else target.push(item);
    const ri = refused.findIndex(x => x.name === file.name);
    if (ri >= 0) refused.splice(ri, 1);
    return F.readFile(file, loadLib).then(r => {
      const k = target.indexOf(item);
      if (!r.ok) { if (k >= 0) target.splice(k, 1); refused.push({ name: file.name, reason: r.reason }); return; }
      Object.assign(item, { reading: false, text: r.text, truncated: r.truncated, pages: r.pages });
      if (chain && F.refill(chain, item)) { if (k >= 0) target.splice(k, 1); savePending(U.chain); }
    });
  });
  const all = Promise.all(jobs);
  reading.add(all);
  all.finally(() => { reading.delete(all); redraw(); });
  redraw();
  return all;
}

// ---------------------------------------------------------------- модальные окна

function modal(title, html, onClose = null) {
  // Перерисовка того же окна передаёт тот же onClose: его нельзя вызывать, иначе правка тьютора откатится сразу после ответа
  if (dlg._onClose !== onClose) dlg._onClose?.();
  dlg._onClose = onClose;
  dlg.querySelector('h2').textContent = title;
  $('#body').innerHTML = html;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
dlg.addEventListener('close', () => { const f = dlg._onClose; dlg._onClose = null; f?.(); });
const closeModal = (keep = true) => { if (keep) dlg._onClose = null; dlg.close(); };
/** Окно подтверждения поверх текущего окна: оно остаётся открытым (questions-and-workload R2, R21–R23).
 *  buttons: [[значение, подпись, главная?]]. Возвращает значение нажатой кнопки или null (Отмена, Esc) */
function ask(title, text, buttons) {
  let box = document.getElementById('ask');
  if (!box) { box = document.createElement('dialog'); box.id = 'ask'; document.body.append(box); }
  box.innerHTML = `<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<div class=actions>${buttons.map(([v, l, main]) => `<button type=button${main ? ' class=btn' : ''} data-ask="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
  return new Promise(res => {
    let val = null;
    box.querySelectorAll('[data-ask]').forEach(b => { b.onclick = () => { val = b.dataset.ask || null; box.close(); }; });
    box.addEventListener('close', () => res(val), { once: true });
    box.showModal();
    box.querySelector('.btn')?.focus();
  });
}
const REBALANCE_BTN = (plain) => [['', 'Отмена'], ['plain', plain], ['rebalance', 'Пересчитать все зоны', true]];
/** E11: в демо пересчёта нет — изменение применяется без него */
const rebalanceChoice = v => { if (v === 'rebalance' && api.demo) { toast(M.DEMO_NO_REBALANCE); return 'plain'; } return v; };

// ---------------------------------------------------------------- вход, планы, демо

async function boot() {
  U.mode = 'boot'; U.bootError = null; render();
  const base = cfg.apiBase ?? (location.port === '8787' ? '/api' : 'demo');
  if (base === 'demo') return startDemo();
  api = new HttpApi(base);
  try { U.auth = await api.authConfig(); }
  catch (e) {
    if (cfg.apiBase == null) return startDemo(); // локальный шлюз недоступен (R36)
    U.bootError = e.message; U.mode = 'login'; render(); return;
  }
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('login')) {
    const plan = hash.get('plan');
    const own = api.session;
    try { await api.verify(hash.get('login'), !plan); } catch (e) { toast(e.message); }
    history.replaceState(null, '', location.pathname);
    if (plan && api.session && api.session !== own) return openManager(plan);
  }
  if (!api.session) { U.mode = 'login'; render(); return; }
  await afterLogin();
}
addEventListener('hashchange', () => { if (location.hash.includes('login=')) boot(); });

async function afterLogin() {
  try { const r = await api.listPlans(); U.plans = r.plans || []; U.hr = r.hr === true; } catch (e) { if (e.status === 401) return toLogin(); toast(e.message); }
  const last = store.get('ipr_last_plan');
  if (last) { const ok = await openPlan(last, { quiet: true }); if (ok) return; }
  U.mode = 'plans'; render();
}

async function startDemo() {
  api = new DemoApi();
  try {
    const snap = await api.load();
    U.hintsText = await (await fetch('demo/hints.json')).json().catch(() => ({}));
    const c = snap.context;
    U.d = M.migrateDraft({ ...emptyDraft(), v: c.v, name: c.name, role: c.role, tasks: [...c.tasks], story: c.story, choice: [...c.choice], own: [...c.own], files: c.files.map(name => F.demoFile(name, M.guessKind(name))) });
    Object.assign(U, { mode: 'flow', step: 'data', planId: null, plan: null, chain: null, msgs: [], hintsOff: false, hintsSeen: {}, refused: [], reached: 0 });
  } catch (e) { U.bootError = `Демо не загрузилось: ${e.message}`; U.mode = 'login'; }
  render();
}

async function openPlan(id, { quiet = false } = {}) {
  ++pollToken; ++bgToken;
  let r;
  try { r = await api.getPlan(id); }
  catch (e) {
    if (e.status === 401) { toLogin(); return false; }
    store.set('ipr_last_plan', null); // удалённый или чужой план (E4)
    if (!quiet) toast(e.message);
    return false;
  }
  Object.assign(U, { mode: 'flow', msgs: [], chain: null, chainError: null, pollError: null, job: null, zoneBusy: new Set(), refused: [], reached: 0 });
  setPlan(r.plan, r.uploaded_materials);
  draftFromPlan(r.plan);
  if (r.plan.active_job) {
    try {
      const { job } = await api.job(r.plan.active_job);
      if (['queued', 'running'].includes(job.status) && job.phase === 'directions' && M.stepFor(r.plan) === 'work') { goForPlan(); bgPoll(job.job_id); return true; } // Z4
      if (['queued', 'running'].includes(job.status)) { U.phase = job.phase || 'clarify'; poll(job.job_id); return true; }
      if (job.status === 'failed' && !r.plan.build_status) { U.job = job; U.step = 'build'; render(); return true; }
    } catch { /* статус задачи не важен для открытия плана */ }
  }
  goForPlan();
  return true;
}
/** Шаг устарел после правки данных (план ушёл в materials_changed и т. п.): перейти на шаг по состоянию плана */
function syncStep() {
  const want = M.stepFor(U.plan);
  const cur = U.step === 'final' ? 'work' : U.step;
  if (U.plan?.build_status && ['clarify', 'work', 'final'].includes(U.step) && want !== cur) return goForPlan();
  render();
}
function goForPlan() {
  const p = U.plan;
  U.job = null;
  if (!p.build_status) { // план создан, сборка не запускалась: продолжаем цепочку (R14)
    U.chain = { planId: p.plan_id, items: loadPending(p.plan_id), built: false };
    const lost = F.blocker(U.chain.items);
    U.step = 'build'; U.chainError = lost ? F.sendError(lost, 'добавь файл заново') : 'Сборка ещё не запускалась.'; render(); return;
  }
  U.step = M.stepFor(p);
  if (U.step === 'clarify') { clarDraft(); const qs = p.clarifications?.questions || []; U.ci = Math.max(0, qs.findIndex(q => !U.clar[q.id]?.trim())); if (U.ci < 0) U.ci = 0; }
  if (U.step === 'work') U.k = 0;
  render();
}

async function openManager(id) {
  try { const r = await api.getPlan(id, api.demo ? 'manager' : undefined); U.mvPlan = r.plan; U.mode = 'manager'; render(); }
  catch (e) { toast(e.message); U.mode = api.session ? 'plans' : 'login'; render(); }
}

// ---------------------------------------------------------------- шаги 1–2 и цепочка создания плана

function begin() {
  const d = U.d;
  if (d.taskDraft.trim()) addTask();
  const missing = [!d.role.trim(), !d.tasks.length]; // R10
  if (missing.some(Boolean)) {
    U.bad = missing; U.err = 'Заполни отмеченные поля, чтобы перейти к вопросам.'; render();
    if (missing.indexOf(true) === 1) openTask(); // v11 R5
    else $('#' + ['role', 'taskDraft'][missing.indexOf(true)])?.focus();
    return;
  }
  U.bad = null; U.err = '';
  if (M.askFile(d)) return fileAskDialog(); // materials-after-build R13
  toQuestions();
}
const toQuestions = () => { U.bad = null; U.err = ''; U.step = 'q'; U.qi = 0; render(); };
/** materials-after-build R14–R17: напоминание о материалах; любой ответ (кнопки, крестик, Esc) запоминается в черновике */
function fileAskDialog() {
  modal('Есть отчёт 360° или прошлый ИПР?', '<p>С ними план будет точнее: ИИ опирается на факты из материалов. Подойдут также описание роли или заметки со встречи.</p><div class=actions><button type=button id=noFile>Продолжить без файла</button><button type=button class=btn id=addFile>Приложить файл</button></div>', () => { U.d.fileAsked = true; saveDraft(); });
  $('#noFile').onclick = () => { closeModal(false); toQuestions(); };
  $('#addFile').onclick = () => { closeModal(false); $('#file')?.click(); };
}
function addTask() { const t = U.d.taskDraft.trim(); if (t && !U.d.tasks.includes(t)) U.d.tasks.push(t); U.d.taskDraft = ''; saveDraft(); }

function nextQuestion() {
  const i = U.qi;
  if (!M.answered(i, U.d.choice, U.d.own)) { $('.err').textContent = M.answerError(i, U.d.choice, U.d.own); $('#own')?.focus(); return; } // R3, R5
  saveDraft();
  if (i < 4) { U.qi++; render(); return; }
  if (api.demo && U.planId) { U.step = 'work'; U.k = 0; render(); return; } // R37: в демо план всегда из снимка, повторной сборки нет
  if (!U.chain) U.chain = { planId: null, items: null, built: false };
  runChain();
}

/** R14: создать план → загрузить файлы и сведения → запустить сборку. Повтор продолжает с упавшего шага.
 *  materials-upload R16–R21: у каждого файла и уточнения своё состояние; сборка не идёт, пока что-то не отправлено */
async function runChain() {
  const c = U.chain;
  U.chainError = null; U.step = 'chain'; U.phase = 'clarify'; U.job = null;
  if (reading.size) { U.reading = true; render(); await waitReading(); U.reading = false; } // E1
  render();
  try {
    if (!c.planId) {
      c.items = F.chainItems(U.d); // R20: экран ошибки показывает список и подсказку и до создания плана
      const lost = F.blocker(c.items);
      if (lost) throw new Error(F.sendError(lost, 'добавь файл заново'));
      const r = await api.createPlan(M.createBody(U.d)); c.planId = r.plan.plan_id; linkJourney(c.planId); setPlan(r.plan);
    }
    if (!c.items) c.items = [];
    savePending(c);
    for (const it of c.items) {
      if (it.state !== 'wait') continue;
      try { await api.upload(c.planId, it.name, it.text, it.type); }
      catch (e) { if (e.status === 401) throw e; throw new Error(F.sendError(it, e.message)); } // E4, E7: элемент остаётся ждущим
      it.state = 'sent'; savePending(c);
    }
    const lost = F.blocker(c.items);
    if (lost) throw new Error(F.sendError(lost, 'добавь файл заново')); // R20, E5
    if (!c.built) {
      let b;
      try { b = await api.build(c.planId); }
      catch (e) { if (await resumeJob(e)) { c.built = true; store.set('ipr_draft', null); return; } throw e; }
      c.built = true; store.set('ipr_draft', null);
      await reloadPlan().catch(() => {});
      return poll(b.job_id);
    }
  } catch (e) {
    if (e.status === 401) return toLogin();
    U.chainError = e.message; U.step = 'build'; render();
  }
}

/** E1: запрос оборвался (таймаут или обрыв связи) или сборка уже идёт (409) — продолжить опрос задачи на сервере */
async function resumeJob(e) {
  if (!U.planId || !(e?.timeout || e?.cause || e?.status === 409)) return false;
  try { await reloadPlan(); } catch { return false; }
  if (!U.plan.active_job) return false;
  poll(U.plan.active_job);
  return true;
}

async function poll(jobId) {
  const token = ++pollToken;
  U.built = null;
  Object.assign(U, { jobId, pollError: null, step: 'build', mode: 'flow' });
  let fails = 0, n = 0;
  render();
  while (token === pollToken) {
    let job;
    try { ({ job } = await api.job(jobId)); fails = 0; }
    catch (e) {
      if (e.status === 401) return toLogin();
      if ((!e.status || e.status >= 500 || e.status === 429) && ++fails <= 3) { await sleep(5000 * fails); continue; }
      U.pollError = e.message; render(); return;
    }
    if (token !== pollToken) return;
    U.job = job;
    if (job.phase) U.phase = job.phase;
    const started = Date.parse(job.created_at); // F7, E5: от старта задачи, иначе от открытия страницы
    if (Number.isFinite(started)) U.buildStart = started; else if (!U.buildStart) U.buildStart = Date.now();
    if (job.status === 'failed') { await reloadPlan().catch(() => {}); render(); return; }
    if (['done', 'ready', 'partial', 'needs_clarification', 'needs_more_evidence'].includes(job.status)) {
      await reloadPlan();
      draftFromPlan(U.plan);
      U.buildStart = null;
      if (U.phase === 'finalize' && M.stepFor(U.plan) === 'work') { U.built = M.builtCount(U.plan); U.step = 'build'; render(); return; } // F8
      goForPlan(); return;
    }
    render();
    await sleep(api instanceof DemoApi ? 1500 : pollDelay(n++, document.hidden)); // в демо шаги сменяются каждые 0,7 с
  }
}

let bgToken = 0;
/** backlog-2026-12-17 Z3, Z4: зоны достраиваются в очереди, экран плана остаётся; недостающие зоны — «Готовлю зону…» */
async function bgPoll(jobId) {
  if (!jobId) return;
  const token = ++bgToken;
  U.bgJob = jobId;
  U.zoneBusy = new Set(U.plan?.missing_directions || []);
  render();
  let n = 0, fails = 0;
  while (token === bgToken) {
    await sleep(pollDelay(n++, document.hidden));
    if (token !== bgToken) return;
    let job;
    try { ({ job } = await api.job(jobId)); fails = 0; }
    catch (e) { if (e.status === 401) return toLogin(); if (++fails <= 3) continue; break; }
    if (['queued', 'running'].includes(job.status)) continue;
    if (['failed', 'partial'].includes(job.status)) toast(job.error || 'Не все зоны удалось собрать. Нажми «Дополнить» в зоне.');
    break;
  }
  if (token !== bgToken) return;
  U.bgJob = null; U.zoneBusy = new Set();
  await reloadPlan().catch(() => {});
  render();
}
/** Ответ правки: если шлюз поставил досборку зон, ждать её в фоне (Z3) */
const afterEdit = r => { if (r?.job_id) bgPoll(r.job_id); };

async function rebuild() {
  try {
    const p = U.plan;
    if (p?.clarifications?.questions?.length && p.build_status === 'needs_clarification' && U.job?.phase === 'finalize') return submitClar();
    U.phase = 'clarify';
    const b = await api.build(U.planId);
    poll(b.job_id);
  } catch (e) { if (!(await resumeJob(e))) fail(e, { editing: true }); }
}

/** materials-after-build R3–R5, R7: предложить пересборку; lead — первая строка (M.rebuildLead) */
function rebuildDialog(lead) {
  modal('Пересобрать план?', `<p><b>${esc(lead)}</b></p><p>${esc(M.REBUILD_TEXT)}</p><div class=actions><button type=button data-close>Позже</button><button type=button class=btn id=rebuildNow>Пересобрать сейчас</button></div>`);
  $('#body [data-close]').onclick = () => dlg.close();
  $('#rebuildNow').onclick = () => { closeModal(); rebuild(); };
}

// ---------------------------------------------------------------- открытые вопросы (R16, R17)

let clarT, clarSaving = null, clarSent = null; // clarSent: план, для которого уже нажато «Дальше» на последнем вопросе
function saveClar() {
  if (!U.plan?.clarifications?.questions?.length) return;
  store.set(`ipr_clar_${U.planId}_${U.plan.version}`, U.clar);
  clearTimeout(clarT);
  clarT = setTimeout(() => {
    if (clarSent === `${U.planId}_${U.plan.version}`) return; // backlog-2026-12-17 A1: после «Дальше» PUT не уходит
    const key = `${U.planId}_${U.plan.version}`;
    const el = () => $('.saved');
    clarSaving = (async () => {
      try { await api.saveClarifications(U.planId, U.plan.version, U.clar); if (clarSent !== key) U.clarSaved = 'Ответы сохранены'; }
      catch (e) { if (clarSent === key) return; if (e.status === 401) return toLogin(); U.clarSaved = 'Не удалось сохранить на сервере. Ответы остались в этой вкладке.'; } // A2
      if (clarSent !== key && el()) el().textContent = U.clarSaved;
    })();
  }, 2000); // автосохранение реже: копия в браузере сохраняется сразу, серверу хватает паузы в наборе
}
async function clarAdvance(skip) {
  const qs = U.plan.clarifications?.questions || [], q = qs[U.ci];
  if (!q) return syncStep();
  if (!skip && !U.clar[q.id]?.trim()) { $('.err').textContent = 'Напиши ответ или нажми «Пропустить».'; return; }
  if (U.ci < qs.length - 1) { U.ci++; render(); return; }
  submitClar();
}
async function submitClar() {
  // «Пропустить» = «Не знаю»: шлюз принимает такой ответ и не делает из него факт
  if (!U.plan.clarifications?.questions?.length) return syncStep();
  clearTimeout(clarT); // ответы уходят целиком: отложенное автосохранение уже не нужно
  clarSent = `${U.planId}_${U.plan.version}`;
  await clarSaving?.catch(() => {}); // A1: уже ушедший PUT должен закончиться до POST, иначе он затрёт поставленную сборку
  clarSaving = null;
  const answers = Object.fromEntries(U.plan.clarifications.questions.map(q => [q.id, U.clar[q.id]?.trim() || 'Не знаю']));
  try {
    const r = await api.submitClarifications(U.planId, U.plan.version, answers);
    U.phase = 'finalize';
    poll(r.job_id);
  } catch (e) { if (await resumeJob(e)) { U.phase = 'finalize'; return; } clarSent = null; fail(e, { editing: true }); } // отправка не прошла: автосохранение снова нужно
}

// ---------------------------------------------------------------- правки плана

/** POST /ops. Возвращает null при ошибке, { review } если шлюз попросил уточнить действие */
async function applyOps(ops, label, extra = {}) {
  try {
    const r = await api.ops(U.planId, ops, label, extra);
    if (r.action_review) return { review: M.reviewHTML(r.action_review, ops.find(o => o.hypothesis_id)?.hypothesis_id) };
    setPlan(r.plan); render();
    if (r.rejected?.length) toast(`Не применено: ${r.rejected[0].why}`);
    afterEdit(r);
    return r;
  } catch (e) { await fail(e, { editing: true }); return null; }
}

function itemOf(hid, field, stepIndex) {
  const d = M.directionOf(U.plan, hid);
  const zi = M.zones(U.plan).findIndex(z => z.hid === hid);
  if (stepIndex != null) {
    const st = d.steps[stepIndex];
    return { k: 1, zi, d, label: `${st.when}: действие`, text: st.text, base: { op: 'edit_step', hypothesis_id: hid, index: stepIndex }, minutes: st.estimated_minutes ?? '' };
  }
  const k = [0, 1, 2, 3, 4].find(b => M.blockItems(U.plan, M.zones(U.plan)[zi], b).some(it => it.field === field)) ?? U.k;
  const it = M.blockItems(U.plan, M.zones(U.plan)[zi], k).find(x => x.field === field);
  const list = it?.kind === 'list';
  return { k, zi, d, label: it?.label || field, text: list ? d[field].join('\n') : d[field], base: list ? { op: 'set_list', hypothesis_id: hid, field } : { op: 'edit_field', hypothesis_id: hid, field } };
}
const textOf = (plan, base) => {
  const d = M.directionOf(plan, base.hypothesis_id);
  if (!d) return '';
  if (base.op === 'edit_step') return d.steps[base.index]?.text || '';
  return Array.isArray(d[base.field]) ? d[base.field].join('\n') : d[base.field] || '';
};

/** tester-feedback R6: ответ чата с кнопкой в окно зон */
function uiActionHTML(reply, ui) {
  const label = ui && M.UI_ACTION_LABELS[ui.kind];
  if (!label) return null;
  return `${esc(reply || '')}<br><button type=button class=plus data-ui-kind="${esc(ui.kind)}" data-ui-hid="${esc(ui.hid || '')}" data-ui-text="${esc(ui.text || '')}">${esc(label)}</button>`;
}
/** Кнопка из ответа: окно зон поверх чата; подтверждает сам человек */
function runUiAction({ uiKind, uiHid, uiText }) {
  if (uiHid && !(U.plan.selected || []).includes(uiHid)) { toast('Этой зоны уже нет в плане.'); return; }
  if (uiKind === 'zone_remove') removeZoneDialog(uiHid);
  else zoneDialog(uiKind === 'zone_replace' ? uiHid : null, uiText || '');
}

/** Окно правки пункта (R25, R26): чат с ИИ или вручную. Чат применяет правку сразу, «Отмена» возвращает версию (вариант A) */
function editDialog(hid, field, stepIndex) {
  const item = itemOf(hid, field, stepIndex);
  const z = M.zones(U.plan)[item.zi];
  const chips = M.chipsFor(item);
  // draftNote: замечание проверки к черновику ИИ — «Применить» тогда подтверждает правку (tester-feedback R14, R15); showResult: E5
  let manual = false, edited = item.text, minutes = item.minutes, request = '', result = '', tutorText = '', turns = [], v0 = null, busy = false, draftNote = '', showResult = false;
  const restore = async () => { if (v0 == null) return; const v = v0; v0 = null; try { const r = await api.restore(U.planId, v); setPlan(r.plan); render(); } catch (e) { fail(e); } };
  let role = M.supportRole(item.d); // support-role R9: «У кого» в ручной правке manager_need
  const rolePick = () => field === 'manager_need' && stepIndex == null ? `<label for=supportRole>У кого</label><select id=supportRole>${M.SUPPORT_ROLES.map(([key, label]) => `<option value="${key}" ${key === role ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>` : '';
  /** materials-after-build R20: план не учёл новые данные — правка не уходит на шлюз (он ответил бы 409) */
  const stale = () => { if (U.plan?.build_status !== 'materials_changed') return false; $('.fieldChat .err').innerHTML = M.rebuildAskHTML(M.CHAT_CHANGED); return true; };
  const draw = () => {
    modal(item.label, `<div class=fieldChat>
<div class=path>${esc(M.BLOCKS[item.k])} · Зона ${item.zi + 1} · ${esc(M.zoneTitle(z))}</div>
<div class=modes><button id=askMode aria-pressed="${!manual}">${V.ICON.edit}Чат с ИИ</button><button id=handMode aria-pressed="${manual}">Изменить вручную</button></div>
<div class=original><small>Сейчас в плане</small><p>${esc(item.text)}</p></div>
${manual ? `<form id=handForm><label for=hand>Твоя формулировка${item.base.op === 'set_list' ? ' · по одной на строку' : ''}</label><textarea id=hand rows=6 required>${esc(edited)}</textarea>${rolePick()}${stepIndex != null ? `<label for=mins>Время, минут</label><input id=mins type=number min=1 max=240 value="${esc(minutes)}">` : ''}<div class=row><button type=button data-close>Отмена</button><button class=btn>Сохранить</button></div></form>`
    : `<div aria-live=polite>${turns.map(([q, a, html], j) => `<div class=talk><small>Ты</small><p>${esc(q)}</p>${a ? `<small>ИИ</small><p>${html || esc(a)}</p>` : ''}</div>`).join('')}</div>
${showResult ? `<div class=result><label for=suggestion>Предложение ИИ</label><textarea id=suggestion rows=5>${esc(result)}</textarea><div class=row><button id=change>Доработать</button><button class=btn id=applyField>Применить</button></div></div>` : ''}
<form id=fieldForm><label for=prompt>${turns.length ? 'Что ещё изменить?' : 'Что хочешь изменить?'}</label>
<textarea id=prompt rows=3 placeholder="Опиши, что тебе не подходит или что важно учесть" required>${esc(request)}</textarea>
${chips.length ? `<div class=chips>${chips.map((p, j) => `<button type=button data-prompt="${j}">${esc(p)}</button>`).join('')}</div>` : ''}
<div class=row><button type=button data-close>Отмена</button><button class=btn${busy ? ' disabled' : ''}>${busy ? 'ИИ думает…' : 'Отправить →'}</button></div></form>`}
<div class=err role=alert></div>${stepIndex != null && M.liveSteps(item.d) > 1 ? '<button class=danger id=erase>Удалить действие</button>' : ''}</div>`, restore);
    $('#askMode').onclick = () => { manual = false; draw(); };
    $('#handMode').onclick = () => { manual = true; draw(); };
    $$('#body [data-close]').forEach(b => { b.onclick = () => dlg.close(); });
    $$('#body [data-ui-kind]').forEach(b => { b.onclick = () => runUiAction(b.dataset); });
    // tester-feedback R16, R17: подтверждение с месяцем, после удаления — «Вернуть» на 8 секунд
    if ($('#erase')) $('#erase').onclick = async () => {
      if (!confirm(M.removeStepQuestion(item.d.steps[stepIndex]?.when))) return;
      const before = U.plan.version;
      const r = await applyOps([{ op: 'remove_step', hypothesis_id: hid, index: stepIndex }], 'удалено действие');
      if (r?.review) { $('.fieldChat .err').innerHTML = r.review; return; }
      if (!r) return;
      closeModal();
      toast('Действие удалено', { label: 'Вернуть', version: U.plan.version, run: async () => { try { const x = await api.restore(U.planId, before); setPlan(x.plan); render(); } catch (e) { fail(e, { editing: true }); } } });
    };
    if (manual) {
      $('#hand').oninput = e => { edited = e.target.value; };
      if ($('#mins')) $('#mins').oninput = e => { minutes = e.target.value; };
      if ($('#supportRole')) $('#supportRole').onchange = e => { role = e.target.value; };
      $('#handForm').onsubmit = async e => {
        e.preventDefault();
        if (!edited.trim()) { $('.fieldChat .err').textContent = 'Введи текст для сохранения.'; return; }
        const ops = [];
        if (edited.trim() !== String(item.text).trim()) ops.push(M.editOp(item.base, edited));
        const m = Number(minutes);
        if (stepIndex != null && minutes !== '' && (ops.length || m !== item.minutes)) {
          if (!Number.isInteger(m) || m < 1 || m > 240) { $('.fieldChat .err').textContent = 'Время шага: от 1 до 240 минут.'; return; }
          ops.push({ op: 'estimate_step', hypothesis_id: hid, index: stepIndex, minutes: m });
        }
        if (role !== M.supportRole(item.d)) ops.push({ op: 'set_support_role', hypothesis_id: hid, role }); // support-role R10
        if (!ops.length) return closeModal();
        if (stale()) return; // materials-after-build R20
        await restore();
        const r = await applyOps(ops, 'правка вручную');
        if (r?.review) { $('.fieldChat .err').innerHTML = r.review; return; }
        if (r) closeModal();
      };
      return;
    }
    if ($('#suggestion')) {
      $('#suggestion').oninput = e => { result = e.target.value; };
      $('#applyField').onclick = async () => {
        if (!result.trim()) { $('.fieldChat .err').textContent = 'Введи текст для сохранения.'; return; }
        if (result.trim() !== tutorText.trim()) { const r = await applyOps([M.editOp(item.base, result)], 'правка через тьютора', draftNote ? { review_confirmed: true, review_note: draftNote } : {}); if (!r || r.review) { if (r?.review) $('.fieldChat .err').innerHTML = r.review; return; } }
        v0 = null; closeModal();
      };
      $('#change').onclick = () => $('#prompt').focus();
    }
    $('#prompt').oninput = e => { request = e.target.value; };
    const send = async q => {
      if (!q.trim() || busy) return;
      if (stale()) return; // materials-after-build R20
      busy = true; draw();
      const before = U.plan.version;
      try {
        const msg = `Зона «${M.zoneTitle(z)}», блок «${M.BLOCKS[item.k]}», пункт «${item.label}»: ${q.trim()}`;
        const r = await api.tutor(U.planId, msg, { hid, base: item.base });
        if (r.action_review) {
          turns.push([q.trim(), M.reviewText(r.action_review), M.reviewHTML(r.action_review, hid)]);
          // R14: черновик второй попытки — в поле «Предложение ИИ»; E5: без черновика поля нет
          if (r.draft) { result = r.draft; tutorText = ''; draftNote = r.action_review.assessments.map(a => a.reason).filter(Boolean).join(' ').slice(0, 800); showResult = true; }
          else { draftNote = ''; showResult = false; }
        }
        else {
          if (r.plan && r.plan.version !== before) { if (v0 == null) v0 = before; setPlan(r.plan); render(); afterEdit(r); }
          tutorText = textOf(U.plan, item.base);
          result = tutorText; draftNote = ''; showResult = true;
          turns.push([q.trim(), r.reply || '', uiActionHTML(r.reply, r.ui_action)]); // R12: без приписки «не изменил»
        }
        request = '';
      } catch (e) { await fail(e, { editing: true }); }
      busy = false; draw();
      $('#suggestion')?.scrollIntoView({ block: 'nearest' });
    };
    $('#fieldForm').onsubmit = e => { e.preventDefault(); send(request); };
    $$('[data-prompt]').forEach(b => { b.onclick = () => send(chips[+b.dataset.prompt]); });
  };
  draw();
}

function addStepDialog(hid) {
  const d = M.directionOf(U.plan, hid);
  const months = [...(U.plan.quarter?.months || []), 'Каждую неделю', 'Каждый месяц'];
  modal('Добавить действие', `<form id=stepForm class=fieldChat><label for=stepText>Что сделать</label><textarea id=stepText rows=4 required placeholder="Например, перед встречей выписать два конкурирующих запроса"></textarea><label for=stepWhen>Когда</label><select id=stepWhen>${months.map(m => `<option>${esc(m)}</option>`).join('')}</select><label for=stepMin>Время, минут</label><input id=stepMin type=number min=1 max=240 value=15><div class=err role=alert></div><div class=row><button type=button data-close>Отмена</button><button class=btn>Добавить</button></div></form>`);
  $('#body [data-close]').onclick = () => dlg.close();
  $('#stepForm').onsubmit = async e => {
    e.preventDefault();
    const text = $('#stepText').value.trim(), m = Number($('#stepMin').value);
    if (text.length < 5) { $('#stepForm .err').textContent = 'Опиши действие подробнее.'; return; }
    if (!Number.isInteger(m) || m < 1 || m > 240) { $('#stepForm .err').textContent = 'Время: от 1 до 240 минут.'; return; }
    const r = await applyOps([{ op: 'add_step', hypothesis_id: hid, text, when: $('#stepWhen').value }, { op: 'estimate_step', hypothesis_id: hid, index: d.steps.length, minutes: m }], 'добавлено действие');
    if (r?.review) { $('#stepForm .err').innerHTML = r.review; return; }
    if (r) closeModal();
  };
}

// ---------------------------------------------------------------- зоны (R27–R29)

/** extra = { rebalance: true } — пересчёт действий всех зон (questions-and-workload R25, R26) */
async function changeZones(selected, busyKey, ops = null, extra = {}) {
  U.zoneBusy = new Set(extra.rebalance ? [busyKey, ...(U.plan.selected || [])] : [busyKey]); closeModal(); render();
  let queued = false; // зону достраивает очередь: отметку «Готовлю зону…» снимает bgPoll, а не finally (Z3)
  try {
    const r = ops ? await api.ops(U.planId, ops, 'своя зона', extra) : await api.setAnswer(U.planId, 'prio', { selected }, extra);
    if (r.action_review) toast(M.reviewText(r.action_review)); else { setPlan(r.plan); if (r.job_id) { queued = true; bgPoll(r.job_id); } }
  } catch (e) {
    if (e.status === 401) return toLogin();
    toast(e.timeout ? 'Зона строится дольше обычного. Проверь план через минуту.' : e.message);
    await reloadPlan().catch(() => {});
  } finally { if (!queued) { U.zoneBusy = new Set(); render(); } }
}
/** text: суть зоны из просьбы в чате, подставляется в «Своя зона» (tester-feedback R6) */
function zoneDialog(replaceHid = null, text = '') {
  const opts = M.zoneOptions(U.plan);
  const sel = U.plan.selected || [];
  const fc = replaceHid ? null : M.zoneForecast(U.plan, M.zones(U.plan).length); // R20, E6
  const next = hid => replaceHid ? sel.map(x => x === replaceHid ? hid : x) : [...sel, hid];
  /** R21, R23, R24: при переборе — окно пересчёта; «Отмена» оставляет «Добавить зону» открытым */
  const apply = async (selected, ops = null) => {
    let extra = {};
    if (fc?.over) {
      const v = rebalanceChoice(await ask(M.REBALANCE_TITLE, M.rebalanceZoneText(fc), REBALANCE_BTN('Добавить без пересчёта')));
      if (!v) return;
      if (v === 'rebalance') extra = { rebalance: true };
    }
    changeZones(selected, replaceHid || 'new', ops, extra);
  };
  modal(replaceHid ? 'Заменить зону' : 'Добавить зону', `<p>${replaceHid ? 'Практика и другие записи этой зоны будут заменены. Остальные зоны сохранятся.' : 'Выбери ещё одно направление. Текущие зоны и правки сохранятся.'}</p>${fc ? `<p class="forecast${fc.over ? ' over' : ''}" role=status>${esc(fc.text)}</p>` : ''}
${opts.map(o => `<button class=opt data-zone="${esc(o.hid)}"><span><b>${esc(o.topic)}</b>${o.reason ? `<small class=reason>${esc(o.reason)}</small>` : ''}</span><span>→</span></button>`).join('') || '<p class=empty>Других направлений в разборе нет. Можно описать свою зону.</p>'}
<form id=ownZone><label for=ownText>Своя зона</label><textarea id=ownText rows=3 placeholder="Опиши рабочую ситуацию, которую хочешь изменить">${esc(text)}</textarea><div class=err role=alert></div><button class=btn>${replaceHid ? 'Заменить на свою зону' : 'Добавить свою зону'}</button></form>`);
  $$('[data-zone]').forEach(b => { b.onclick = () => apply(next(b.dataset.zone)); });
  $('#ownZone').onsubmit = e => {
    e.preventDefault();
    const text = $('#ownText').value.trim();
    if (text.length < 10) { $('#ownZone .err').textContent = 'Опиши рабочую ситуацию подробнее.'; return; }
    const hid = `h${Math.max(0, ...(U.plan.hypotheses || []).map(h => Number(String(h.id).slice(1)) || 0)) + 1}`;
    apply(null, [{ op: 'own_focus', text }, { op: 'set_answer', key: 'prio', value: { selected: next(hid) } }]);
  };
}
function removeZoneDialog(hid) {
  const z = M.zones(U.plan).find(x => x.hid === hid);
  modal('Убрать зону?', `<p>Из плана исчезнут «${esc(M.zoneTitle(z))}» и все связанные с этой зоной записи.</p><button class=btn id=remove>Убрать зону</button><button class=link data-close>Отмена</button>`);
  $('#body [data-close]').onclick = () => dlg.close();
  $('#remove').onclick = () => changeZones(U.plan.selected.filter(x => x !== hid), hid);
}

// ---------------------------------------------------------------- чат с ИИ (R30–R32, R39)

function chatDialog() {
  const k = U.step === 'work' ? U.k : -1;
  const zs = k >= 0 ? M.zones(U.plan) : [];
  const hasPlan = Boolean(U.planId && U.plan?.build_status && ['ready', 'partial', 'materials_changed'].includes(U.plan.build_status));
  let pending = null, busy = false, draft = '', demoChips = false;
  const restore = async () => { if (!pending?.v0) return; const v = pending.v0; pending = null; try { const r = await api.restore(U.planId, v); setPlan(r.plan); render(); } catch (e) { fail(e); } };
  const history = () => { const h = $('#history'); if (!h) return; h.innerHTML = U.msgs.map(([mine, v, html]) => `<p class="${mine ? 'mine' : ''}">${html || esc(v)}</p>`).join(''); h.scrollTop = 1e6; };
  const say = (mine, v, html = null) => { U.msgs.push([mine, v, html]); history(); };
  const examples = k >= 0 ? M.CHAT_EXAMPLES[k] : 'теперь я веду два проекта и хочу научиться согласовывать сроки.';
  modal('Чат с ИИ', `<p>${k >= 0 ? `Блок «${M.BLOCKS[k]}». Опиши, что не подходит, или вставь обратную связь. Ты сможешь проверить правку перед сохранением.` : 'Сюда можно вставить заметки со встречи, отзыв коллеги или рассказать о новых задачах и ограничениях. Уточнения можно сохранить в «Мои данные».'}</p>
<div id=history aria-live=polite></div><button class=link id=explain>Как заполнить этот раздел?</button>
${hasPlan ? '<div class=row><button class=link id=undo>Отменить последнюю правку</button><button class=link id=hist>История версий</button></div><div id=versions></div>' : ''}
<form id=send>${k >= 0 && zs.length ? `<label for=zonePick>Зона развития</label><select id=zonePick>${zs.map((z, j) => `<option value="${j}">${j + 1}. ${esc(M.zoneTitle(z))}</option>`).join('')}</select>` : ''}<textarea id=msg rows=4 aria-label="Сообщение" placeholder="Например, ${esc(examples)}"></textarea><div class=chips id=demoChips></div><button class=btn>Отправить</button></form><div id=apply></div>`, restore);
  history();
  $('#history').onclick = e => { const b = e.target.closest('[data-ui-kind]'); if (b) runUiAction(b.dataset); }; // tester-feedback R6
  if ($('#zonePick')) $('#zonePick').value = String(Math.min(visibleZone(), zs.length - 1));
  $('#msg').oninput = e => { draft = e.target.value; };
  $('#explain').onclick = () => say(false, k >= 0 ? M.METHOD[k] : U.step === 'final' ? 'Чтобы изменить часть плана, нажми «Изменить» рядом с названием блока.' : 'Укажи одну рабочую задачу и опиши, что мешает её выполнить.');
  const showDemoChips = () => { $('#demoChips').innerHTML = DEMO_CHAT.map((t, j) => `<button type=button data-demo-chat="${j}">${esc(t)}</button>`).join(''); $$('[data-demo-chat]').forEach(b => { b.onclick = () => send(DEMO_CHAT[+b.dataset.demoChat]); }); };
  if ($('#undo')) {
    $('#undo').onclick = async () => {
      try {
        const vs = (await api.versions(U.planId)).versions || [];
        if (vs.length < 2) return say(false, 'Пока нечего отменять.');
        const r = await api.restore(U.planId, vs[vs.length - 2].version);
        setPlan(r.plan); render(); say(false, 'Правка отменена');
      } catch (e) { fail(e, { editing: true }); }
    };
    $('#hist').onclick = async () => {
      try {
        const vs = ((await api.versions(U.planId)).versions || []).slice().reverse();
        $('#versions').innerHTML = `<ul class=versions>${vs.map(v => `<li><span><b>Версия ${esc(v.version)}</b> · ${esc(v.label || '')}<small>${esc(new Date(v.created_at).toLocaleString('ru-RU'))}</small></span>${v.version === U.plan.version ? '<small>текущая</small>' : `<button class=link data-ver="${esc(v.version)}">Вернуть эту версию</button>`}</li>`).join('')}</ul>`;
        $$('[data-ver]').forEach(b => { b.onclick = async () => { try { const r = await api.restore(U.planId, +b.dataset.ver); setPlan(r.plan); render(); say(false, `Возвращена версия ${b.dataset.ver}`); $('#versions').innerHTML = ''; } catch (e) { fail(e, { editing: true }); } }; });
      } catch (e) { fail(e); }
    };
  }

  const proposal = () => {
    const box = $('#apply');
    if (!pending) { box.innerHTML = ''; $('#send').hidden = false; return; }
    $('#send').hidden = true;
    const { changed, message, zoneLabel } = pending;
    const opts = [...changed.map((c, j) => `<option value="${j}">Изменить · ${esc(c.label)}</option>`), ...(pending.v0 && !changed.length ? ['<option value="plan">План · как предложил ИИ</option>'] : []), '<option value="note">Мои данные · новое уточнение</option>'];
    box.innerHTML = `${zoneLabel ? `<div class=zlabel>${esc(zoneLabel)}</div>` : ''}<label for=dest style="margin-top:0">Куда внести правку?</label><select id=dest>${opts.join('')}</select><p id=before></p><label for=after>Текст для сохранения</label><textarea id=after rows=4></textarea><div class=err role=alert></div><div class=row><button class=link id=cancel>Отмена</button><button class=btn id=commit>Сохранить</button></div>`;
    const dest = $('#dest');
    const preview = () => {
      const x = dest.value;
      if (x === 'note') { $('#before').textContent = ''; $('#after').value = message; $('#after').readOnly = false; }
      else if (x === 'plan') { $('#before').textContent = pending.changes.length ? `Что изменится: ${pending.changes.map(c => c.text).join(', ')}` : ''; $('#after').value = pending.reply || ''; $('#after').readOnly = true; }
      else { const c = changed[+x]; $('#before').textContent = c.before ? `Сейчас — ${c.before}` : ''; $('#after').value = c.text; $('#after').readOnly = Boolean(c.readonly); }
    };
    dest.onchange = preview; preview();
    $('#cancel').onclick = async () => { await restore(); $('#msg').value = draft = message; proposal(); };
    $('#commit').onclick = async () => {
      const x = dest.value, t = $('#after').value.trim();
      if (!t) return $('#after').focus();
      if (x === 'note') {
        await restore();
        if (!U.planId) { U.d.notes.push(t); saveDraft(); render(); pending = null; say(false, 'Уточнение сохранено в «Мои данные».'); proposal(); return; }
        try { await api.upload(U.planId, `Уточнение ${new Date().toLocaleDateString('ru-RU')}.txt`, t, 'other'); await reloadPlan(); render();
          if (U.plan?.build_status === 'materials_changed' && !api.demo) say(false, M.NOTE_CHANGED, M.rebuildAskHTML(M.NOTE_CHANGED)); // materials-after-build R19
          else say(false, 'Уточнение сохранено в «Мои данные».'); }
        catch (e) { fail(e, { editing: true }); }
        pending = null; proposal(); return;
      }
      if (x !== 'plan') {
        const c = changed[+x];
        if (!c.readonly && t !== String(c.text).trim()) { const r = await applyOps([M.editOp(c.op, t)], 'правка через тьютора'); if (!r || r.review) { if (r?.review) $('#apply .err').innerHTML = r.review; return; } }
      }
      const where = x === 'plan' ? 'в плане' : `в блоке «${M.BLOCKS[pending.k]}»`;
      pending = null; say(false, `Правка сохранена ${where}.`); proposal();
    };
  };

  const send = async v => {
    v = String(v || '').trim();
    if (!v || busy) return;
    say(true, v); $('#msg').value = draft = '';
    if (U.plan?.build_status === 'materials_changed') { // materials-after-build R8: шлюз ответил бы 409
      say(false, M.CHAT_CHANGED, M.rebuildAskHTML(M.CHAT_CHANGED)); return;
    }
    if (!hasPlan) { // до сборки ИИ не меняет план: текст можно сохранить как уточнение
      pending = { v0: null, changed: [], message: v, k, changes: [] };
      say(false, 'Проверь текст перед добавлением в «Мои данные».'); proposal(); return;
    }
    busy = true; $('#send .btn').textContent = 'ИИ думает…';
    const z = k >= 0 ? zs[+($('#zonePick')?.value || 0)] : null;
    const before = U.plan, v0 = U.plan.version;
    try {
      const msg = z ? `Зона «${M.zoneTitle(z)}», блок «${M.BLOCKS[k]}»: ${v}` : v;
      const r = await api.tutor(U.planId, msg, z ? { hid: z.hid } : null);
      if (r.action_review) { say(false, M.reviewText(r.action_review), M.reviewHTML(r.action_review, z?.hid)); }
      else if (!r.plan || r.plan.version === v0) { // ИИ ничего не изменил (E11)
        say(false, r.reply || 'План не изменился.', uiActionHTML(r.reply, r.ui_action)); // tester-feedback R6
        if (r.demo_examples) showDemoChips();
      } else {
        setPlan(r.plan); render(); afterEdit(r);
        const changed = z ? M.changedTexts(before, r.plan, z.hid, k) : [];
        pending = { v0, changed, message: v, k, reply: r.reply, changes: r.changes || [], zoneLabel: z ? `${M.BLOCKS[k]} · ${M.zoneTitle(z)}` : '' };
        say(false, `${r.reply || 'ИИ подготовил правку.'} Выбери, куда внести уточнение, и проверь формулировку.`);
        proposal();
      }
    } catch (e) { await fail(e, { editing: true }); }
    busy = false; const b = $('#send .btn'); if (b) b.textContent = 'Отправить';
  };
  $('#send').onsubmit = e => { e.preventDefault(); send($('#msg').value); };
}

// ---------------------------------------------------------------- «Мои данные» (R19–R21)

function dataDialog() {
  const p = U.planId ? U.plan : null;
  const d = U.d;
  const canAnswers = !p || ['ready', 'partial'].includes(p.build_status);
  const qs = p?.clarifications?.questions || [];
  const canClar = p && ['needs_clarification', 'needs_more_evidence'].includes(p.build_status);
  const extra = [], localFiles = d.files.slice();
  const refused = p ? [] : U.refused; // R9: отказы при выборе; до создания плана — общие с шагом 1
  const chain = p && U.chain?.planId === U.planId ? U.chain : null; // R17: неотправленное из цепочки
  let deleted = false; // materials-after-build R2: «Убрать» уходит на шлюз сразу
  const askAfter = sent => { if (M.askRebuild(sent, U.plan?.build_status, api.demo)) rebuildDialog(M.rebuildLead(sent)); };
  modal('Мои данные', `<p>Исправь данные или добавь новые. После сохранения ты вернёшься к этому же шагу.</p>
<form id=editData><p class=hint>Обязательные поля отмечены <b class=req>*</b></p><label for=who>Имя</label><input id=who value="${esc(d.name)}"><label for=job>Роль<b class=req aria-hidden=true>*</b></label><input id=job value="${esc(d.role)}">
<label for=quarter>Задачи квартала<b class=req aria-hidden=true>*</b> · по одной на строку</label>${canAnswers ? '' : '<p class=hint>Задачи можно изменить после сборки плана.</p>'}<textarea id=quarter rows=3 ${canAnswers ? '' : 'disabled'}>${esc(d.tasks.join('\n'))}</textarea>${V.storyFieldHTML(d)}
<h3>Материалы</h3><div id=listFiles></div><input type=file id=extras accept="${F.ACCEPT}" multiple style="display:none"><button type=button class=link id=attach>+ Добавить файлы</button>
<h3>Дополнительные сведения</h3><div id=pendNotes></div><div id=noteList></div><button type=button class=link id=more>+ Добавить уточнение</button>
${d.choice[4] >= 0 || [0, 2, 3].some(i => String(d.own[i] || '').trim()) ? `<h3>Ответы на вопросы</h3>${canAnswers ? '' : '<p class=hint>Ответы на пять вопросов можно изменить после сборки плана.</p>'}<fieldset ${canAnswers ? '' : 'disabled'}>${V.answerFieldsHTML(d)}</fieldset>` : ''}
${qs.length ? `<h3>Ответы на уточняющие вопросы</h3>${canClar ? '' : '<p class=hint>Ответы уже учтены в плане.</p>'}<fieldset ${canClar ? '' : 'disabled'}>${qs.map(q => `<label for="x_${esc(q.id)}">${esc(q.text)}</label><textarea rows=3 id="x_${esc(q.id)}">${esc(U.clar[q.id] || p.clarifications.answers?.[q.id] || '')}</textarea>`).join('')}</fieldset>` : ''}
${p ? '<p class=hint>Новые файлы и данные учтутся после пересборки плана. Для правки отдельного пункта нажми «Изменить» рядом с ним.</p>' : ''}
<div class=err role=alert></div><div class=actions><button type=button data-close>Отмена</button><button class=btn>Сохранить изменения</button></div></form>`, () => { if (deleted) askAfter({ deleted }); });
  $('#body [data-close]').onclick = () => dlg.close();
  const list = () => {
    const up = (p ? U.uploaded.filter(m => m.id !== 'm0') : []).map(m => `<div class=row><span>${esc(m.file_name)}${m.readable === false ? `<small class=reason>${esc(m.reason || 'Файл не читается')}</small>` : ''}</span><button type=button class=link data-del="${esc(m.id)}">Убрать</button></div>`);
    const mark = f => { const t = F.readMark(f); return t ? ` <small${f.lost ? ' class=lost' : ''}>${esc(t)}</small>` : ''; };
    // materials-after-build R10: тип у каждого прочитанного нового файла
    const kindPick = (f, i) => f.text != null && !f.reading ? `<div class=filetype><label for="lk${i}">Тип документа</label><select id="lk${i}" data-lkind="${i}"><option value=360 ${f.kind === '360' ? 'selected' : ''}>Отчёт 360°</option><option value=other ${f.kind !== '360' ? 'selected' : ''}>Другой документ</option></select></div>` : '';
    const loc = (p ? extra : localFiles).map((f, i) => `<div class=row><span>${esc(f.name)}${p && !f.reading ? ' <small>будет загружен</small>' : ''}${mark(f)}${kindPick(f, i)}</span><button type=button class=link data-loc="${i}">Убрать</button></div>`);
    const pend = (chain ? chain.items : []).map((it, i) => ({ it, i })).filter(x => x.it.state !== 'sent');
    const pendRow = ({ it, i }) => `<div class=row><span>${esc(it.kind === 'note' ? it.text : it.name)} <small class=lost>${it.state === 'lost' ? 'добавь файл заново' : 'ещё не отправлен'}</small></span><button type=button class=link data-pend="${i}">Убрать</button></div>`;
    const bad = refused.map((f, i) => `<div class=row><span>${esc(f.name)}<small class=reason>${esc(f.reason)}</small></span><button type=button class=link data-bad="${i}">Убрать</button></div>`);
    $('#listFiles').innerHTML = [...up, ...pend.filter(x => x.it.kind === 'file').map(pendRow), ...loc, ...bad].join('') || '<p class=hint>Материалов нет.</p>';
    $('#pendNotes').innerHTML = pend.filter(x => x.it.kind === 'note').map(pendRow).join('');
    $$('[data-bad]').forEach(b => { b.onclick = () => { refused.splice(+b.dataset.bad, 1); list(); }; });
    $$('[data-pend]').forEach(b => { b.onclick = () => { chain.items.splice(+b.dataset.pend, 1); savePending(chain); list(); }; });
    $$('[data-loc]').forEach(b => { b.onclick = () => { (p ? extra : localFiles).splice(+b.dataset.loc, 1); list(); }; });
    $$('[data-lkind]').forEach(s => { s.onchange = () => { (p ? extra : localFiles)[+s.dataset.lkind].kind = s.value; }; }); // R10, R12
    $$('[data-del]').forEach(b => {
      b.onclick = async () => {
        if (!confirm('Убрать файл? План нужно будет пересобрать.')) return;
        try { await api.deleteMaterial(U.planId, b.dataset.del); deleted = true; await reloadPlan(); list(); syncStep(); }
        catch (e) { $('#editData .err').textContent = e.message; }
      };
    });
  };
  list();
  $('#attach').onclick = () => $('#extras').click();
  $('#extras').onchange = e => { addFiles(e.target.files, p ? extra : localFiles, refused, () => { if (dlg.open && $('#listFiles')) list(); }, chain?.items); e.target.value = ''; };
  const addNote = t => { const el = document.createElement('div'); el.className = 'row'; el.innerHTML = `<textarea aria-label="Уточнение" rows=2 placeholder="Что ещё учесть?">${esc(t)}</textarea><button type=button class=link>Убрать</button>`; el.querySelector('button').onclick = () => el.remove(); $('#noteList').append(el); if (!t) el.querySelector('textarea').focus(); };
  if (!p) d.notes.forEach(addNote);
  $('#more').onclick = () => addNote('');

  $('#editData').onsubmit = async e => {
    e.preventDefault();
    const err = t => { $('#editData .err').textContent = t; };
    const name = $('#who').value.trim(), role = $('#job').value.trim(), story = $('#a1').value.trim(); // R12: рабочая ситуация — ответ на вопрос 2
    const tasks = $('#quarter').value.split('\n').map(v => v.trim()).filter(Boolean);
    const notes = $$('#noteList textarea').map(x => x.value.trim()).filter(Boolean);
    if (!story) return err('Опиши рабочую ситуацию'); // E3
    if (!role || !tasks.length) return err('Укажи роль и задачи.');
    const choice = d.choice.slice(), own = d.own.slice();
    own[1] = story;
    for (const i of [0, 2, 3]) { // R13
      const el = $('#a' + i); if (!el) continue;
      own[i] = el.value.trim();
      if (!M.answered(i, choice, own)) return err(i === 0 ? M.answerError(0, choice, own) : 'Заполни ответы на вопросы.');
    }
    if ($('#a4') && +$('#a4').value >= 0) choice[4] = +$('#a4').value;
    // R22, R23, E8, E9: меньше времени и план не помещается — спросить до любых запросов
    let timeExtra = {};
    const tr = p && canAnswers ? M.timeRebalance(p, d.choice[4], choice[4]) : null;
    if (tr) {
      const v = rebalanceChoice(await ask(M.REBALANCE_TITLE, tr.text, REBALANCE_BTN('Сохранить без пересчёта')));
      if (!v) return;
      if (v === 'rebalance') timeExtra = { rebalance: true };
    }
    if (reading.size) { // E1: отправка ждёт окончания чтения файлов
      const b = $('#editData .btn'); b.disabled = true; b.textContent = 'Читаю файлы…';
      await waitReading(); b.disabled = false; b.textContent = 'Сохранить изменения';
    }
    if (!p) { // до создания плана меняются только данные в браузере
      Object.assign(d, { name, role, story, tasks, notes, choice, own, files: localFiles });
      saveDraft(); closeModal(); render(); return;
    }
    const btn = $('#editData .btn'); btn.disabled = true; btn.textContent = 'Сохраняю…';
    try {
      const patch = {};
      if (name !== d.name) patch.name = name;
      if (role !== d.role) patch.role = role;
      if (story !== M.storyOf(d)) patch.story = story; // R12
      const tasksChanged = canAnswers && tasks.join('\n') !== d.tasks.join('\n');
      // Новые задачи пересобирают направления, а данные и материалы переводят план в «Данные изменились»: вместе их не сохранить
      if (tasksChanged && (Object.keys(patch).length || extra.length || notes.length)) {
        btn.disabled = false; btn.textContent = 'Сохранить изменения';
        return err('Задачи квартала пересобирают план. Сохрани их отдельно от других изменений.');
      }
      // Ответы и задачи шлюз принимает только у собранного плана, поэтому они идут первыми
      let jobId = null, dirJob = null; // dirJob: досборка зон после ответа (Z3)
      if (canAnswers) {
        for (let i = 0; i < 5; i++) {
          const a = M.answerValue(i, choice, own), b = M.answerValue(i, d.choice, d.own);
          if (a !== undefined && JSON.stringify(a) !== JSON.stringify(b)) { const r = await api.setAnswer(U.planId, M.ANSWER_KEYS[i], a, i === 4 ? timeExtra : {}); setPlan(r.plan); if (r.job_id) dirJob = r.job_id; } // E9: rebalance только с ответом о времени
        }
        if (tasksChanged) { const r = await api.replaceTasks(U.planId, U.plan.version, tasks); jobId = r.job_id || null; }
      }
      if (Object.keys(patch).length) await api.saveProfile(U.planId, patch);
      const sent = { file: false, note: notes.length > 0, profile: Object.keys(patch).length > 0, deleted }; // materials-after-build R1
      for (const f of extra) if (f.text != null) { await api.upload(U.planId, f.name, f.text, M.typeHint(f.kind)); sent.file = true; } // R11
      for (const t of notes) await api.upload(U.planId, `Уточнение ${new Date().toLocaleDateString('ru-RU')}.txt`, t, 'other');
      if (canClar && qs.length) {
        const ans = { ...U.clar }; qs.forEach(q => { const el = $('#x_' + q.id); if (el) ans[q.id] = el.value; });
        await reloadPlan();
        if (['needs_clarification', 'needs_more_evidence'].includes(U.plan.build_status)) { U.clar = ans; await api.saveClarifications(U.planId, U.plan.version, ans); }
      }
      await reloadPlan();
      draftFromPlan(U.plan);
      closeModal();
      if (jobId) { U.phase = 'finalize'; poll(jobId); return; }
      if (dirJob) bgPoll(dirJob);
      if (['work', 'final', 'clarify'].includes(U.step)) syncStep();
      askAfter(sent); // R1, E4: окно поверх шага, на который перевёл syncStep
    } catch (x) {
      btn.disabled = false; btn.textContent = 'Сохранить изменения';
      if (x.status === 401) return toLogin();
      err(x.message);
    }
  };
}

// ---------------------------------------------------------------- шаг 4: Word, PDF, отправка (R33–R35)

// PDF: «На чём основано» раскрыто при печати и снова свёрнуто после (final-doc R14)
addEventListener('beforeprint', () => $$('.doc details.basis:not([open])').forEach(d => { d.open = true; d.dataset.printOpen = '1'; }));
addEventListener('afterprint', () => $$('.doc details[data-print-open]').forEach(d => { d.open = false; delete d.dataset.printOpen; }));

function downloadWord() {
  const p = U.mode === 'manager' ? U.mvPlan : U.plan;
  const blob = new Blob(['﻿' + V.wordHTML(p)], { type: 'application/msword' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ИПР ${p.profile?.name || ''} v${p.version}.doc`.replace(/\s+/g, ' ');
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  api.clientLog('download', { format: 'word', plan_id: p.plan_id, version: p.version });
}
function sendDialog() {
  const guest = U.auth?.mode === 'guest';
  modal('Отправить руководителю', `<form id=sendForm><p>${guest ? 'Получишь ссылку на эту версию плана. Её можно переслать руководителю.' : 'Руководитель получит письмо со ссылкой на эту версию плана. Твои личные заметки он не увидит.'}</p>${guest || api.demo ? '' : '<label for=mgr>Почта руководителя</label><input id=mgr type=email autocomplete=email placeholder="name@company.ru">'}<div class=err role=alert></div><div id=sent></div><div class=row><button type=button data-close>Закрыть</button><button class=btn>${guest ? 'Получить ссылку' : 'Отправить'}</button></div></form>`);
  $('#body [data-close]').onclick = () => dlg.close();
  $('#sendForm').onsubmit = async e => {
    e.preventDefault();
    const email = $('#mgr')?.value.trim() || '';
    if (!guest && !api.demo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $('#sendForm .err').textContent = 'Укажи почту руководителя.'; return; }
    try {
      const r = await api.send(U.planId, email);
      $('#sendForm .err').textContent = '';
      $('#sent').innerHTML = `<p class=okMsg>План отправлен.</p>${r.dev_link ? `<label for=link>Ссылка для руководителя</label><input id=link readonly value="${esc(r.dev_link)}">` : ''}${api.demo ? '<button type=button class=plus id=asMgr>Посмотреть глазами руководителя</button>' : ''}`;
      if ($('#asMgr')) $('#asMgr').onclick = () => { closeModal(); openManager('demo'); };
    } catch (x) { if (x.status === 401) return toLogin(); $('#sendForm .err').textContent = x.message; }
  };
}

// ---------------------------------------------------------------- журнал (R6)

const logCtx = () => ({ plan_id: U.planId || '', version: U.plan?.version || null, screen: screenKey() });
function feedbackDialog() {
  modal('Сообщить о проблеме', '<form id=fb><p>Что ты делал, что увидел и что ожидал. Номер плана, версия и экран приложатся сами.</p><textarea id=fbText rows=6></textarea><div class=row><button type=button data-close>Отмена</button><button class=btn>Отправить</button></div></form>');
  $('#body [data-close]').onclick = () => dlg.close();
  $('#fb').onsubmit = e => { e.preventDefault(); const t = $('#fbText').value.trim(); if (!t) return; api?.clientLog('feedback', { ...logCtx(), text: t.slice(0, 3000) }); closeModal(); toast('Спасибо, сообщение отправлено.'); };
}
let errCount = 0;
function reportError(message, where) { if (errCount++ >= 10) return; api?.clientLog('client_error', { ...logCtx(), text: String(message || '').slice(0, 500), where: String(where || '').slice(0, 300) }); }
addEventListener('error', e => reportError(e.message, `${e.filename || ''}:${e.lineno || ''}:${e.colno || ''}`));
addEventListener('unhandledrejection', e => reportError(e.reason?.message || e.reason, String(e.reason?.stack || '').split('\n').slice(0, 2).join(' ')));

// ---------------------------------------------------------------- отметки активности для HR (hr-dashboard R4, R7)

const local = {
  get: k => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* без хранилища отметки идут по новому пути */ } },
};
const newJid = () => (crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 32).padEnd(16, '0');
const journeys = () => local.get('ipr_journeys') || { draft: null, plans: {} };
function newJourney() { const j = journeys(); j.draft = newJid(); local.set('ipr_journeys', j); }
function linkJourney(planId) { const j = journeys(); j.plans[planId] = j.draft || newJid(); j.draft = null; local.set('ipr_journeys', j); }
function currentJourney() {
  const j = journeys();
  if (U.planId) { if (!j.plans[U.planId]) { j.plans[U.planId] = newJid(); local.set('ipr_journeys', j); } return j.plans[U.planId]; }
  if (!j.draft) { j.draft = newJid(); local.set('ipr_journeys', j); }
  return j.draft;
}
const track = { acc: 0, lastInput: 0, stage: null, jid: null, sentAt: Date.now() };
const tracking = () => api && !api.demo && !api.temp && U.mode === 'flow';
/** Ожидание генерации: экран сборки, индикатор «Готовлю…» или кнопка «ИИ думает…» */
const waiting = () => Boolean(document.querySelector('.building')) || [...document.querySelectorAll('button')].some(b => b.textContent.includes('ИИ думает'));
function flushActivity(final = false) {
  if (!track.jid || track.stage == null) return;
  const active_s = Math.min(90, Math.round(track.acc));
  track.acc -= active_s; track.sentAt = Date.now();
  api.activity({ journey_id: track.jid, plan_id: U.planId || undefined, stage: track.stage, active_s, ...(final ? { final: true } : {}) });
}
/** Вызывается при каждой отрисовке: смена этапа отправляет отметку сразу */
function trackStage() {
  if (!tracking()) return;
  const stage = V.stageOf(U.step), jid = currentJourney();
  if (stage === track.stage && jid === track.jid) return;
  if (track.jid) flushActivity();
  Object.assign(track, { stage, jid, acc: track.jid === jid ? track.acc : 0 });
  flushActivity(stage === 3);
}
for (const ev of ['keydown', 'pointerdown', 'scroll', 'input']) addEventListener(ev, () => { track.lastInput = Date.now(); }, { passive: true, capture: true });
setInterval(() => {
  if (!tracking() || track.stage == null) return;
  if (document.visibilityState === 'visible' && Date.now() - track.lastInput < 60000 && !waiting()) track.acc += 1;
  if (Date.now() - track.sentAt >= 60000 && track.acc >= 1) flushActivity();
}, 1000);
addEventListener('pagehide', () => { if (tracking() && track.acc >= 1) flushActivity(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && tracking() && track.acc >= 1) flushActivity(); });

// ---------------------------------------------------------------- действия

const ACT = {
  boot: () => boot(),
  demo: () => startDemo(),
  info: () => modal('Методология ИПР', V.infoHTML(U.step === 'work' ? U.k : 0)),
  feedback: () => feedbackDialog(),
  login: async () => {
    const email = $('#email').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $('main .err').textContent = 'Укажи рабочую почту.'; return; }
    try { const r = await api.login(email); U.loginSent = { email, ...r }; render(); } catch (e) { $('main .err').textContent = e.message; }
  },
  guest: async () => { try { await api.guest($('#code').value.trim()); await afterLogin(); } catch (e) { $('main .err').textContent = e.message; } },
  relogin: () => { U.loginSent = null; render(); },
  // ecopsy-email-login R10, E2, E7: вход по рабочей почте без письма
  'email-login': async () => {
    const input = $('#email'), err = $('main .err'), email = input.value.trim();
    if (!email) { err.textContent = 'Введи рабочую почту'; input.focus(); return; }
    try { await api.emailLogin(email); }
    catch (e) { err.textContent = e.status ? e.message : 'Не удалось войти. Проверь соединение и попробуй ещё раз.'; input.focus(); return; }
    await afterLogin();
  },
  // R11, R14: гость; прежняя гостевая сессия этого браузера, если она ещё действует
  'guest-continue': async () => {
    const saved = localGet('ipr_guest_session');
    if (saved) {
      api.setSession(saved);
      try { await api.listPlans(); return afterLogin(); }
      catch (e) { if (e.status !== 401) { api.setSession(null); toast(e.message); return; } localSet('ipr_guest_session', null); }
    }
    if (U.auth?.code_required) { U.guestCode = true; render(); return; }
    try { await api.guest(''); await afterLogin(); } catch (e) { $('main .err').textContent = e.status ? e.message : 'Не удалось войти. Проверь соединение и попробуй ещё раз.'; }
  },
  // R13: выход; гостевая сессия запоминается для «Продолжить без почты»
  logout: () => {
    ++pollToken;
    // R15: выход из примера — на главный экран; своя сессия браузера (если была) не тронута
    if (api.demo) { Object.assign(U, { planId: null, plan: null, plans: [], msgs: [], chain: null, d: emptyDraft() }); dlg.open && dlg.close(); return boot(); }
    if (api.sessionUser().startsWith('guest:')) localSet('ipr_guest_session', api.session);
    api.setSession(null);
    store.set('ipr_last_plan', null); store.set('ipr_draft', null);
    Object.assign(U, { mode: 'login', loginSent: null, guestCode: false, planId: null, plan: null, plans: [], hr: false, msgs: [], chain: null, d: emptyDraft() });
    dlg.open && dlg.close();
    render();
  },
  'my-plans': async () => {
    ++pollToken; // сборка продолжается на сервере, экран её просто не ждёт
    store.set('ipr_last_plan', null);
    try { const r = await api.listPlans(); U.plans = r.plans || []; U.hr = r.hr === true; }
    catch (e) { if (e.status === 401) return toLogin(); toast(e.message); return; }
    U.mode = 'plans'; render();
  },
  'new-plan': () => { newJourney(); ++pollToken; Object.assign(U, { mode: 'flow', step: 'data', planId: null, plan: null, uploaded: [], chain: null, chainError: null, msgs: [], refused: [], reached: 0, d: loadDraft() || emptyDraft() }); store.set('ipr_last_plan', null); render(); },
  'open-plan': b => openPlan(b.dataset.id),
  'open-manager': b => openManager(b.dataset.id),
  'manager-back': () => { U.mode = 'flow'; render(); },
  nav: b => {
    const s = +b.dataset.stage;
    if (U.planId && s < 2 && !api.demo) return dataDialog();
    U.step = ['data', 'q', 'work', 'final'][s]; if (s === 1) U.qi = 0; if (s === 2) U.k = 0; render();
  },
  data: () => dataDialog(),
  'pick-files': () => $('#file').click(),
  'file-remove': b => { U.d.files.splice(+b.dataset.i, 1); saveDraft(); render(); },
  'refused-remove': b => { U.refused.splice(+b.dataset.i, 1); render(); },
  'note-remove': b => { U.d.notes.splice(+b.dataset.i, 1); saveDraft(); render(); },
  role: b => { U.d.role = b.dataset.v; saveDraft(); render(); $('#role')?.focus(); },
  'role-open': () => showRoles(true),
  'role-toggle': () => { showRoles($('#roles').hidden); },
  task: b => { const t = b.dataset.v; U.d.tasks = U.d.tasks.includes(t) ? U.d.tasks.filter(x => x !== t) : [...U.d.tasks, t]; saveDraft(); refreshSetup(); },
  'task-add': () => { const had = U.d.taskDraft.trim(); addTask(); $('#taskDraft').value = ''; refreshSetup(); if (!had) $('#taskDraft').focus(); else closeTask(); },
  'task-open': () => openTask(),
  'task-close': () => closeTask(),
  begin: () => begin(),
  choose: b => { const i = +b.dataset.i, j = +b.dataset.j; U.d.choice[i] = j; saveDraft(); render(); },
  hint: async b => { // R2: подсказка подставляет текст в поле
    const i = +b.dataset.i, j = +b.dataset.j;
    if (M.replaceNeedsConfirm(i, U.d.own[i]) && await ask('Заменить твой ответ подсказкой?', '', [['', 'Отмена'], ['yes', 'Заменить', true]]) !== 'yes') return;
    U.d.own[i] = M.hintText(i, j); saveDraft(); render();
    const t = $('#own'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
  },
  next: () => nextQuestion(),
  back: () => {
    if (U.step === 'q') { if (U.qi > 0) U.qi--; else U.step = 'data'; return render(); }
    if (U.step === 'build' || U.step === 'chain') { U.step = 'q'; U.qi = 4; return render(); }
    if (U.step === 'work') { if (U.k > 0) { U.k--; return render(); } return dataDialog(); }
  },
  'chain-retry': () => runChain(),
  'poll-again': () => poll(U.jobId),
  'open-built': () => { U.built = null; goForPlan(); },
  'check-answers': () => { if (U.plan?.clarifications?.questions?.length) { U.step = 'clarify'; clarDraft(); U.ci = 0; render(); } else dataDialog(); },
  rebuild: () => rebuild(),
  'rebuild-ask': () => rebuildDialog(M.rebuildLead(null)), // materials-after-build R7, R8
  'clar-back': () => { if (U.ci > 0) { U.ci--; render(); } },
  'clar-skip': () => clarAdvance(true),
  'clar-next': () => clarAdvance(false),
  block: b => {
    U.step = 'work'; U.k = +b.dataset.k; render();
    const zi = b.dataset.hid ? M.zones(U.plan).findIndex(z => z.hid === b.dataset.hid) : -1;
    if (zi > 0) $$('.work .zoneHead')[zi]?.scrollIntoView({ block: 'start' });
  },
  'next-block': () => { if (U.k < 4) U.k++; else U.step = 'final'; render(); },
  edit: b => editDialog(b.dataset.hid, b.dataset.field, b.dataset.step != null ? +b.dataset.step : null),
  'step-add': b => addStepDialog(b.dataset.hid),
  // Литература: кнопка блокируется до ответа, второй клик не шлёт операцию (E7)
  'book-read': b => { b.disabled = true; return applyOps([{ op: 'read_book', book_id: b.dataset.book }], 'книга прочитана'); },
  'book-reject': b => { b.disabled = true; return applyOps([{ op: 'reject_book', hypothesis_id: b.dataset.hid, book_id: b.dataset.book }], 'книга не подходит'); },
  'books-restore': b => { b.disabled = true; return applyOps([{ op: 'restore_books', hypothesis_id: b.dataset.hid }], 'вернул отложенные книги'); },
  'books-pick': async b => { // R25, R26, E8
    const err = b.parentElement.querySelector('.err');
    b.disabled = true; b.textContent = 'Подбираю…'; if (err) err.textContent = '';
    try { const r = await api.pickLiterature(U.planId, b.dataset.hid); setPlan(r.plan); render(); }
    catch (e) {
      if (e.status === 401) return toLogin();
      b.disabled = false; b.textContent = 'Подобрать литературу';
      if (err) err.textContent = e.status === 409 ? 'Подожди, пока план соберётся.' : 'Не получилось подобрать литературу. Попробуй ещё раз.';
    }
  },
  'zone-add': () => zoneDialog(null),
  'zone-replace': b => zoneDialog(b.dataset.hid),
  'zone-remove': b => removeZoneDialog(b.dataset.hid),
  'retry-directions': async () => { try { const r = await api.retryDirections(U.planId); U.phase = 'directions'; poll(r.job_id); } catch (e) { fail(e, { editing: true }); } },
  chat: () => chatDialog(),
  print: () => { api.clientLog('download', { ...logCtx(), format: 'pdf' }); setTimeout(() => print(), 50); },
  'download-doc': () => downloadWord(),
  'send-open': () => sendDialog(),
  'hint-ok': () => { U.hintsSeen[screenKey()] = true; render(); },
  'hint-off': () => { U.hintsOff = true; render(); },
};

document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-act]');
  if (!b || b.disabled || !document.contains(b)) return;
  const fn = ACT[b.dataset.act];
  if (!fn) return;
  e.preventDefault();
  Promise.resolve(fn(b, e)).catch(x => fail(x));
});
document.addEventListener('input', e => {
  const t = e.target, k = t.dataset?.bind;
  if (!k) return;
  if (k === 'own') { U.d.own[+t.dataset.i] = t.value; fitAnswer(t); $('main .err').textContent = ''; saveDraft(); return; }
  if (k === 'clar') { U.clar[t.dataset.id] = t.value; $('main .err').textContent = ''; const s = $('.skip'); if (s) s.hidden = Boolean(t.value.trim()); saveClar(); return; }
  if (k === 'kind') return;
  U.d[k] = t.value; saveDraft();
  if (k === 'role') showRoles(false);
  if (['role', 'taskDraft'].includes(k)) { refreshSetup(); if (U.bad) { const i = ['role', 'taskDraft'].indexOf(k); if (t.value.trim()) { U.bad[i] = false; $('#' + ['roleTitle', 'taskTitle'][i])?.classList.remove('bad'); } } }
});
/** R6: лимит поля ответа зависит от текста (новая роль), счётчик — у лимита */
function fitAnswer(t) {
  const i = +t.dataset.q;
  t.maxLength = M.answerMax(i, t.value);
  const c = document.getElementById(t.id + 'Count'); if (c) c.textContent = M.answerCounter(i, t.value);
}
document.addEventListener('input', e => { if (e.target.dataset?.q !== undefined && !e.target.dataset.bind) fitAnswer(e.target); });
document.addEventListener('change', e => { if (e.target.dataset?.bind === 'kind') { U.d.files[0].kind = e.target.value; saveDraft(); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'taskDraft') { e.preventDefault(); ACT['task-add'](); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'email' && $('[data-act="email-login"]')) { e.preventDefault(); ACT['email-login'](); } });
// v11 R2, E1, E4: клавиатура и закрытие списка ролей
document.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' && e.target.id === 'role') { e.preventDefault(); showRoles(true); $('#roles button')?.focus(); }
  if (e.key === 'Escape' && $('#roles') && !$('#roles').hidden && e.target.closest?.('.roleInput')) { e.preventDefault(); showRoles(false); $('#role').focus(); }
});
document.addEventListener('focusin', e => { if (!e.target.closest?.('.roleInput')) showRoles(false); });
document.addEventListener('pointerdown', e => { if (!e.target.closest?.('.roleInput')) showRoles(false); });

boot();

// Счётчик времени сборки (tester-feedback F7): обновляем только текст, без перерисовки экрана
setInterval(() => {
  const el = document.getElementById('elapsed');
  if (!el || !U.buildStart) return;
  const ms = Date.now() - U.buildStart;
  el.textContent = `Прошло: ${M.elapsedText(ms)}`;
  const slow = document.getElementById('slowBuild');
  if (slow) slow.hidden = ms <= M.SLOW_BUILD_MS;
}, 1000);
