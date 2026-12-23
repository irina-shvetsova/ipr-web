// HTML экранов и окон по макету v10. Весь текст из плана и ввода проходит через esc (R4).
import {
  esc, n2, STAGES, BLOCKS, BLOCK_LEADS, NEXT_LABELS, METHOD, QUESTIONS, hasOwn, ROLES, taskSuggestions, answerText, answerMax, answerCounter, ANSWER_MAX,
  showPriority, zones, zoneTitle, blockItems, evidence, meetingExtras, workloadLine, workloadText, loadBarNote, overZonesText, zonesLead, zonesCounter, summary, liveSteps,
  quarterPeriod, versionDate, docSources, timeline, firstSentence, elapsedText, SLOW_BUILD_MS, builtCount, buildReason, BOOKS_EXHAUSTED, BOOKS_NONE,
  supportTitle,
} from './model.js?v=v12.6';
import { ACCEPT, readMark, unsent } from './files.js?v=v12.6';

export const ICON = {
  edit: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 2H18V14H8L3 18V14H2Z M5 6H15 M5 10H12"/></svg>',
  pen: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 13l11-11 4 4L7 17l-5 1zM11 5l4 4"/></svg>',
  chat: '<svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 2H18V14H8L3 18V14H2Z M5 6H15 M5 10H12"/></svg>',
  upload: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 16V3M6 9l6-6 6 6M3 15v6h18v-6"/></svg>',
};

/** Стадия навигации по шагу */
export const stageOf = step => ({ data: 0, q: 1, build: 1, clarify: 1, chain: 1, work: 2, final: 3 })[step] ?? 0;

/** reached — самый дальний пройденный шаг: по нему можно вернуться вперёд (R37) */
export function navHTML(stage, { locked = false, reached = stage } = {}) {
  return STAGES.map((x, i) => (i ? '<i></i>' : '') + (i !== stage && i <= Math.max(stage, reached) && !locked
    ? `<button class=passed data-act="nav" data-stage="${i}"><span>✓</span>${x}</button>`
    : i === stage ? `<button class=active aria-current=step><span>${n2(i)}</span>${x}</button>` : `<button disabled><span>${n2(i)}</span>${x}</button>`)).join('');
}

export const dataButton = () => `<button class=dataLink data-act="data">${ICON.pen}Мои данные · изменить</button>`;
export const actions = (back, next, nextAct, { backAct = 'back', disabled = false } = {}) => `<div class=err role=alert></div><div class=actions>${back ? `<button data-act="${backAct}">← ${esc(back)}</button>` : '<span></span>'}<button class=btn data-act="${nextAct}"${disabled ? ' disabled' : ''}>${esc(next)} →</button></div>`;
export const dockHTML = hint => `<div class="dock"><button data-act="chat">${ICON.chat}<span id="purpose">${esc(hint)}</span><b>Чат с ИИ →</b></button></div>`;

/** Плашка-подсказка демо (R38) */
export const hintHTML = text => text ? `<div class=demoHint role=note><b>Что здесь происходит</b><p>${esc(text)}</p><div class=row><button class=link data-act="hint-ok">Понятно</button><button class=link data-act="hint-off">Скрыть подсказки</button></div></div>` : '';

// ---------------------------------------------------------------- вход и список планов

export function loginHTML(U) {
  let body;
  if (U.bootError) body = `<h1>Не удалось подключиться</h1><p>${esc(U.bootError)}</p><div class=actions><span></span><button class=btn data-act="boot">Повторить →</button></div>`;
  else if (U.auth?.mode === 'guest' && !U.guestCode) body = `<h1>Вход в ИПР</h1><p>Войди по рабочей почте ЭКОПСИ — планы будут доступны с любого компьютера.</p><label for=email>Рабочая почта</label><input id=email type=email autocomplete=email placeholder="name@ecopsy.ru"><div class=err role=alert></div><div class=actions><span></span><button class=btn data-act="email-login">Войти →</button></div><div class=guestEntry><button class=link data-act="guest-continue">Продолжить без почты</button><small>Планы сохранятся только в этом браузере.</small></div>`;
  else if (U.auth?.mode === 'guest') body = `<h1>Вход в ИПР</h1><p>Введи код доступа, который тебе дали. Почта не нужна.</p><label for=code>Код доступа</label><input id=code autocomplete=off><div class=err role=alert></div><div class=actions><span></span><button class=btn data-act="guest">Войти →</button></div>`;
  else if (U.loginSent) body = `<h1>Проверь почту</h1><p>Ссылка для входа отправлена на ${esc(U.loginSent.email)}. Она действует 20 минут.</p>${U.loginSent.dev_link ? `<p><a class=btn href="${esc(U.loginSent.dev_link)}">Войти по ссылке</a></p>` : ''}<button class=link data-act="relogin">Другой адрес</button>`;
  else body = `<h1>Вход по ссылке на почту</h1><p>Пароль не нужен: пришлём ссылку для входа.</p><label for=email>Рабочая почта</label><input id=email type=email autocomplete=email placeholder="name@company.ru"><div class=err role=alert></div><div class=actions><span></span><button class=btn data-act="login">Получить ссылку →</button></div>`;
  return `<div class="question screen"><span class=cap>ИПР·AI · индивидуальный план развития</span>${body}<div class=demoEntry><p>Хочешь сначала посмотреть, как это работает?</p><button class=plus data-act="demo">Посмотреть на примере</button></div></div>`;
}

const PLAN_STATUS = { ready: 'Готов', partial: 'Собран частично', needs_clarification: 'Ждёт ответов на вопросы', needs_more_evidence: 'Нужно больше данных', materials_changed: 'Данные изменены' };
/** Подпись строки «Мои планы»: роль · статус · дата изменения */
export function planMeta(p) {
  const date = p.updated_at ? new Date(p.updated_at) : null;
  return [p.job_role, PLAN_STATUS[p.build_status] || 'Черновик', date && !isNaN(date) ? date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : ''].filter(Boolean).join(' · ');
}

export function plansHTML(U) {
  const byDate = (a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
  const own = U.plans.filter(p => p.role === 'owner').sort(byDate), mgr = U.plans.filter(p => p.role === 'manager').sort(byDate);
  const row = (p, act) => `<button class="opt planRow" data-act="${act}" data-id="${esc(p.plan_id)}"><span class=num>${p.version ? 'v' + esc(p.version) : '—'}</span><span class=planName>${esc(p.name || 'План без имени')}<small>${esc(planMeta(p))}</small></span><span>→</span></button>`;
  return `<div class="question screen"><span class=cap>ИПР·AI</span><h1>Мои планы</h1><p>${own.length ? 'Открой план, чтобы продолжить, или начни новый.' : 'Планов пока нет. Начни первый: это займёт около 15 минут.'}</p>
${own.map(p => row(p, 'open-plan')).join('')}
${mgr.length ? `<h2 class=sub>Планы сотрудников</h2>${mgr.map(p => row(p, 'open-manager')).join('')}` : ''}
<div class=actions>${U.hr ? '<a class=link href="hr.html">Аналитика для HR →</a>' : '<span></span>'}<button class=btn data-act="new-plan">Новый план →</button></div></div>`;
}

// ---------------------------------------------------------------- шаг 1

export function dataHTML(U) {
  const d = U.d;
  const list = taskSuggestions(d.role, d.tasks);
  const files = d.files.map((f, i) => { const m = readMark(f); return `<div class=row style="overflow-wrap:anywhere"><span>${esc(f.name)}${m ? ` <small${f.lost ? ' class=lost' : ''}>${esc(m)}</small>` : ''}</span><button class=link data-act="file-remove" data-i="${i}">Убрать</button></div>`; }).join('')
    + (U.refused || []).map((f, i) => `<div class=row style="overflow-wrap:anywhere"><span>${esc(f.name)}<small class=reason>${esc(f.reason)}</small></span><button class=link data-act="refused-remove" data-i="${i}">Убрать</button></div>`).join('');
  const kind = d.files.length === 1 ? `<div class=filetype><label for=kind>Тип документа</label><select id=kind data-bind="kind"><option value=360 ${d.files[0].kind === '360' ? 'selected' : ''}>Отчёт 360°</option><option value=other ${d.files[0].kind !== '360' ? 'selected' : ''}>Другой документ</option></select></div>` : '';
  const valid = [d.role.trim(), d.tasks.length || d.taskDraft.trim()];
  return `<div class="split setup">
<aside><div class=guide><div class=welcome><div class=cap>Индивидуальный план развития</div><h1>План развития <br><em>на квартал</em></h1><p>Дальше — пять вопросов о твоих целях и возможностях. Затем ты сможешь настроить план под себя.</p></div>
<div class=materials><h2>Материалы</h2><p>Подойдут отчёт 360°, прошлый ИПР, описание роли или заметки со встречи.</p><input id=file type=file multiple hidden style="display:none" accept="${ACCEPT}"><button class=drop data-act="pick-files">${ICON.upload}Выбрать файлы<small>или перетащить их сюда</small></button>${files}${kind}</div><button class=reportIssue data-act="feedback"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 2H18V14H8L3 18V14H2Z M10 5V9M10 11V12"/></svg>Сообщить о проблеме</button></div></aside>
<article>${U.hint}<div class=formTitle><h1>Мои данные</h1><small id=count aria-live=polite style="--pct:${valid.filter(Boolean).length * 100 / 2}%">Заполнено ${valid.filter(Boolean).length} из 2</small></div><p class=lead>Ответь на два вопроса, даже если прикладываешь отчёт 360°. Обязательные поля отмечены <b class=req>*</b></p>
<div class=group><div class=pair><div><label id=roleTitle for=role class="${U.bad?.[0] ? 'bad' : ''}"><span>01</span> Твоя роль<b class=req aria-hidden=true>*</b></label><div class=roleInput><input id=role autocomplete=off aria-controls=roles aria-expanded=false required placeholder="Выбери или впиши свою роль" value="${esc(d.role)}" data-bind="role" data-act="role-open"><button class=roleArrow aria-label="Показать роли" data-act="role-toggle"><svg width=16 height=16 viewBox="0 0 16 16" fill=none stroke=currentColor stroke-width="1.4" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg></button><div id=roles class=pick hidden>${ROLES.map(r => `<button aria-pressed="${d.role === r}" data-act="role" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div></div></div><div><label for=person>Имя</label><input id=person placeholder="Как тебя зовут?" value="${esc(d.name)}" data-bind="name"></div></div></div>
<div class=group><div class="fieldtitle ${U.bad?.[1] ? 'bad' : ''}" id=taskTitle><span>02</span> Какие задачи у тебя в этом квартале?<b class=req aria-hidden=true>*</b></div><small id=tip>${d.role.trim() ? 'Выбери задачи по своей роли или добавь свои.' : 'Можно выбрать несколько задач. Подсказки зависят от роли.'}</small><div id=choices class=pick>${list.map(t => `<button aria-pressed="${d.tasks.includes(t)}" data-act="task" data-v="${esc(t)}">${esc(t)}</button>`).join('')}<button class=moreTask data-act="task-open">Добавить свою задачу</button></div>
<div class=custom ${d.taskDraft ? '' : 'hidden'}><input aria-label="Своя задача" id=taskDraft placeholder="Своя задача, например переход на новую систему" value="${esc(d.taskDraft)}" data-bind="taskDraft"><button data-act="task-add">Добавить</button><button aria-label="Отменить ввод задачи" data-act="task-close">×</button></div></div>
${d.notes.length ? `<div class=box><small>Дополнительные данные</small>${d.notes.map((x, i) => `<div class=row><p>${esc(x)}</p><button class=link data-act="note-remove" data-i="${i}">Убрать</button></div>`).join('')}</div>` : ''}
<div class=err role=alert>${esc(U.err || '')}</div><div class=actions>${dockHTML('Есть что добавить?')}<button class=btn data-act="begin">К пяти вопросам →</button></div></article></div>`;
}

// ---------------------------------------------------------------- шаг 2

const track = (i, total) => `<div class=track>${Array.from({ length: total }, (_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div>`;
const intro = (i, total, data = true) => `<div class=tools><span class=cap>Вопрос ${i + 1} из ${total}</span>${data ? dataButton() : ''}</div>${track(i, total)}`;

/** questions-and-workload R1, R2, R6: поле ответа на вопрос i (1–4) с лимитом и счётчиком */
export function answerFieldHTML(i, text, { id = 'own', label = 'Твой ответ', bind = true } = {}) {
  const c = answerCounter(i, text);
  return `<label for=${id}>${esc(label)}</label><textarea id=${id} rows=${i === 1 ? 5 : 3} maxlength="${answerMax(i, text)}" placeholder="Напиши своими словами"${bind ? ` data-bind="own" data-i="${i}"` : ''} data-q="${i}">${esc(text)}</textarea><small class=count id=${id}Count aria-live=polite>${esc(c)}</small>`;
}

export function questionHTML(U, i) {
  const q = QUESTIONS[i], d = U.d;
  const last = i === 4 ? (d.files.some(f => f.kind === '360') ? 'Подготовить вопросы по 360°' : 'К зонам развития') : 'Далее';
  const body = hasOwn(i)
    ? `<small class=hintsCap>Можно начать с подсказки и дописать своими словами</small><div class=hints>${q.slice(2).map((v, j) => `<button class=chip data-act="hint" data-i="${i}" data-j="${j}">${esc(v)}</button>`).join('')}</div>${answerFieldHTML(i, d.own[i] || '')}`
    : q.slice(2).map((v, j) => `<button class="opt ${d.choice[i] === j ? 'on' : ''}" aria-pressed="${d.choice[i] === j}" data-act="choose" data-i="${i}" data-j="${j}"><span class=num>${n2(j)}</span>${esc(v)}<span>${d.choice[i] === j ? '✓' : ''}</span></button>`).join('');
  return `<div class=question>${U.hint}${intro(i, 5)}<h1 tabindex=-1>${esc(q[0])}</h1><p style="overflow-wrap:anywhere">${esc(q[1])}</p>${body}${actions('Назад', last, 'next')}</div>`;
}

/** Ход сборки (R15), а также ошибки цепочки создания плана (R14) */
export function buildHTML(U) {
  const j = U.job;
  if (U.chainError) {
    // materials-upload R20, E5: что ещё не отправлено, и где это убрать
    const left = unsent(U.chain?.items);
    const rows = left.map(it => `<div class=row><span>${esc(it.kind === 'note' ? it.name.replace(/\.txt$/, '') : it.name)} <small class=lost>${it.state === 'lost' ? 'добавь файл заново' : 'ещё не отправлен'}</small></span></div>`).join('');
    return `<div class=question role=alert>${U.hint}<span class=cap>План не создан до конца</span><h1 tabindex=-1>Не получилось отправить данные</h1><p>${esc(U.chainError)}</p>${rows}${left.length ? '<p>Повтори или убери файл в «Моих данных».</p>' : ''}<p>Повтор продолжит с этого места, второй план не появится.</p><div class=actions><button data-act="back">← К вопросам</button><button class=btn data-act="chain-retry">Повторить →</button></div></div>`;
  }
  if (U.pollError) return `<div class=question role=alert>${U.hint}<span class=cap>Связь с сервером</span><h1 tabindex=-1>Не удалось узнать статус</h1><p>${esc(U.pollError)}</p><p>Сборка может продолжаться на сервере.</p><div class=actions><span></span><button class=btn data-act="poll-again">Проверить статус →</button></div></div>`;
  if (j?.status === 'failed') return `<div class=question role=alert>${U.hint}<span class=cap>Сборка</span><h1 tabindex=-1>Сборка остановлена</h1><p>${esc(j.error || 'Сервис не завершил сборку.')}</p><div class=actions><button data-act="check-answers">Проверить ответы</button><button class=btn data-act="rebuild">Повторить сборку →</button></div></div>`;
  if (U.built) {
    const { ready, total } = U.built;
    if (!ready) return `<div class=question role=alert>${U.hint}<span class=cap>Сборка</span><h1 tabindex=-1>Не получилось собрать план</h1><p>${esc(buildReason(U.plan) || 'ИИ не смог построить ни одной зоны развития.')}</p><div class=actions><button data-act="check-answers">Проверить ответы</button><button class=btn data-act="rebuild">Собрать ещё раз →</button></div></div>`;
    return `<div class=question role=status>${U.hint}<span class=cap>Сборка завершена</span><h1 tabindex=-1>План готов</h1><p>${ready === total ? `Собрано зон развития: ${esc(ready)}.` : `Собрано зон: ${esc(ready)} из ${esc(total)}. Недостающие можно дополнить в плане.`}</p><div class=actions><span></span><button class=btn data-act="open-built">Открыть план →</button></div></div>`;
  }
  const steps = j?.steps?.length ? j.steps : [U.reading ? 'Читаю файлы…' : 'Отправляю данные']; // materials-upload E1
  const cur = j?.current ?? 0;
  const has360 = U.d.files.some(f => f.kind === '360') || (U.uploaded || []).some(m => m.type_hint === '360');
  const final = U.phase === 'finalize';
  return `<div class=question role=status aria-live=polite>${U.hint}<span class=cap>${final ? 'Ответы получены' : 'Первые 5 вопросов пройдены'}</span><h1 style="margin-top:22px" tabindex=-1>${final ? 'ИИ собирает план развития' : has360 ? 'ИИ готовит вопросы по отчёту 360°' : 'ИИ готовит вопросы по твоим материалам'}</h1><p>${final ? 'Учитываем ответы, выбираем зоны развития и пишем действия на квартал.' : 'Сопоставляем материалы с твоей ролью, задачами, рабочей ситуацией и пятью ответами. Затем могут появиться вопросы со свободным ответом.'}</p><p class=eta>Обычно это занимает около 2 минут · <span id=elapsed>Прошло: ${elapsedText(Date.now() - (U.buildStart || Date.now()))}</span></p><p class=hint id=slowBuild${Date.now() - (U.buildStart || Date.now()) > SLOW_BUILD_MS ? '' : ' hidden'}>Дольше обычного. Можно закрыть страницу — план сохранится, вернись к нему позже.</p><div class=building></div><ul class=steps>${steps.map((s, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}"><span>${i < cur ? '✓' : n2(i)}</span>${esc(s)}</li>`).join('')}</ul></div>`;
}

/** Открытые вопросы шлюза (R16, R17, E8) */
export function clarifyHTML(U) {
  const p = U.plan, c = p.clarifications || {};
  if (p.build_status === 'needs_more_evidence') {
    return `<div class=question role=alert>${U.hint}<div class=tools><span class=cap>Уточнения</span>${dataButton()}</div><h1 tabindex=-1>Нужно больше данных</h1><p>${esc(c.message || 'Пока не удалось выбрать обоснованный фокус.')}</p><div class=actions><span></span><button class=btn data-act="data">Добавить материалы →</button></div></div>`;
  }
  const qs = c.questions || [];
  if (!qs.length) return `<div class=question role=status>${U.hint}<span class=cap>Уточнения</span><h1 tabindex=-1>Вопросов больше нет</h1><p>Данные изменились, план нужно пересобрать.</p><div class=actions><span></span><button class=btn data-act="rebuild">Пересобрать план →</button></div></div>`;
  const i = Math.min(U.ci, qs.length - 1), q = qs[i];
  const val = U.clar[q.id] || '';
  const has360 = (U.uploaded || []).some(m => m.type_hint === '360' && m.readable) || (p.materials || []).some(m => m.type === '360' && m.status !== 'unreadable');
  return `<div class="question openQ">${U.hint}${intro(i, qs.length)}<span class=cap2>${has360 ? 'По отчёту 360°' : 'По твоим материалам'} · свободный ответ</span><h1 tabindex=-1>${esc(q.text)}</h1>${q.why ? `<p style="overflow-wrap:anywhere">${esc(q.why)}</p>` : ''}<label for=free>Твой ответ</label><textarea id=free rows=5 placeholder="Достаточно нескольких предложений" data-bind="clar" data-id="${esc(q.id)}">${esc(val)}</textarea><small class=saved aria-live=polite>${esc(U.clarSaved || '')}</small><div class=err role=alert></div><div class=actions><button data-act="clar-back">← Назад</button><button class=skip ${val.trim() ? 'hidden' : ''} data-act="clar-skip">Пропустить</button><button class=btn data-act="clar-next">${i === qs.length - 1 ? 'К зонам развития' : 'Далее'} →</button></div></div>`;
}

// ---------------------------------------------------------------- шаг 3 и 4

const editBtn = (attrs, title = 'Изменить: обсудить с ИИ или вручную') => `<button class="link editChat" aria-haspopup="dialog" aria-label="Изменить" title="${title}" data-act="edit" ${attrs}>${ICON.pen}</button>`;
const listHTML = items => `<ul class=plain>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;

function evidenceHTML(plan, z, open) {
  const ev = evidence(plan, z);
  if (!ev) return '';
  return `<details class=basis${open ? ' open' : ''}><summary>На чём основано</summary>${ev.statement ? `<p>${esc(ev.statement)}</p>` : ''}${ev.supports.length ? `<small>Опоры из материалов</small><ul class=plain>${ev.supports.map(s => `<li>«${esc(s.text)}»${s.source ? ` <small>— ${esc(s.source)}</small>` : ''}</li>`).join('')}</ul>` : ''}${ev.alternative ? `<small>Другое объяснение</small><p>${esc(ev.alternative)}</p>` : ''}${ev.links.length ? `<small>Связи</small>${listHTML(ev.links)}` : ''}</details>`;
}

/** Книги зоны (learning-literature-catalog R15, R19–R22, R25): в документе без кнопок */
export function booksHTML(z, r, edit, building = false) {
  const hid = `data-hid="${esc(z.hid)}"`;
  const head = '<div class=row><small>Литература</small></div>';
  if (r.state === 'unpicked') return edit ? `<div class="section books">${head}<button type=button class=plus data-act="books-pick" ${hid}${building ? ' disabled' : ''}>Подобрать литературу</button>${building ? '<p class=hint>Подожди, пока план соберётся.</p>' : ''}<p class=err role=alert></p></div>` : '';
  if (r.state === 'exhausted' || (r.state === 'books' && !r.books.length)) return `<div class="section books">${head}<p>${esc(BOOKS_EXHAUSTED)}</p>${edit && r.rejected ? `<button type=button class=link data-act="books-restore" ${hid}>Вернуть отложенные книги</button>` : ''}</div>`;
  if (r.state !== 'books') return `<div class="section books">${head}<p>${esc(BOOKS_NONE)}</p></div>`;
  return `<div class="section books">${head}${r.books.map(b => `<div class=book><p><b>${esc(b.t)}</b></p>${b.d ? `<p>${esc(b.d)}</p>` : ''}${b.chapters?.length ? `<small>Полезные главы</small><ul class=plain>${b.chapters.map(c => `<li>«${esc(c.title)}»${c.why ? ` — ${esc(c.why)}` : ''}</li>`).join('')}</ul>` : ''}${edit ? `<div class=bookActs><button type=button class=link data-act="book-read" ${hid} data-book="${esc(b.id)}">Уже читал(а)</button><button type=button class=link data-act="book-reject" ${hid} data-book="${esc(b.id)}">Не подходит</button></div>` : ''}</div>`).join('')}</div>`;
}

/** Пункты блока k одной зоны. edit=false — документ (шаг 4, руководитель, Word) */
export function fieldsHTML(plan, z, k, { edit = true, zi = 0, skip = [], steps = null, basisOpen = !edit } = {}) {
  const items = blockItems(plan, z, k).filter(it => !skip.includes(it.field));
  let group = '', stepsDone = false;
  const out = items.map(it => {
    if (steps != null && it.kind === 'steps') { if (stepsDone) return ''; stepsDone = true; return steps; }
    const head = it.group && it.group !== group ? `<h4 class=group>${esc(group = it.group)}</h4>` : '';
    const a = `data-hid="${esc(z.hid)}" data-field="${esc(it.field)}"`;
    if (it.kind === 'steps') {
      return head + `<div class=section><div class=row><small>${esc(it.label)}</small></div>${it.value.map(s => `<div class=stepRow><p>${esc(s.text)}${s.minutes ? ` <small class=min>~${esc(s.minutes)} мин</small>` : ' <small class=min>время не указано</small>'}</p>${edit ? editBtn(`data-hid="${esc(z.hid)}" data-step="${s.index}"`) : ''}</div>`).join('')}</div>`;
    }
    if (it.kind === 'books') return booksHTML(z, it.value, edit, !!plan?.active_job);
    const body = it.kind === 'list' ? listHTML(it.value) : `<p${it.big ? ' style="font-size:26px"' : ''}>${esc(it.value)}</p>${it.sub ? `<p class=skill>${esc(it.sub)}</p>` : ''}`;
    return head + `<div class=section><div class=row><small>${esc(it.label)}</small>${edit && it.editable ? editBtn(a) : ''}</div>${body}</div>`;
  });
  return out.join('') + (k === 0 ? evidenceHTML(plan, z, basisOpen) : '') + (edit && k === 1 ? `<button class=link data-act="step-add" data-hid="${esc(z.hid)}">+ Добавить действие</button>` : '');
}

export function zoneRowsHTML(U, plan, k, { edit = true } = {}) {
  const zs = zones(plan);
  if (!zs.length) return k === 0 ? '<p class=empty>Пока нет ни одной зоны.</p>' : '<p class=empty>Сначала выбери зону.</p>';
  return zs.map((z, j) => {
    const busy = edit && U.zoneBusy?.has(z.hid);
    const controls = edit && k === 0 && !U.zoneBusy?.size ? `<button class=link data-act="zone-replace" data-hid="${esc(z.hid)}">Заменить</button>${zs.length > 1 ? `<button class=link data-act="zone-remove" data-hid="${esc(z.hid)}">Убрать</button>` : ''}` : '';
    const title = k === 0 ? `Зона ${j + 1}` : esc(zoneTitle(z));
    let body;
    if (busy) body = '<div class=zoneState role=status><div class=building></div><p>Готовлю зону…</p></div>';
    else if (z.missing) body = `<div class="zoneState warn"><p><b>Не достроена.</b> ${esc(z.hypothesis?.topic || '')}</p>${edit ? '<button class=plus data-act="retry-directions">Дополнить</button>' : ''}</div>`;
    else body = fieldsHTML(plan, z, k, { edit, zi: j });
    return `<div class="row zoneHead"><h3>${title}</h3>${controls}</div>${body}`;
  }).join('') + (edit && U.zoneBusy?.has('new') ? '<div class="row zoneHead"><h3>Новая зона</h3></div><div class=zoneState role=status><div class=building></div><p>Готовлю зону…</p></div>' : '');
}

function meetingHTML(plan) {
  const m = meetingExtras(plan);
  return (m.questions.length ? `<div class="row zoneHead"><h3>Общие вопросы</h3></div>${m.questions.map(q => `<div class=section><p>${esc(q.text)}</p>${q.why ? `<small>${esc(q.why)}</small>` : ''}</div>`).join('')}` : '')
    // support-role R6: просьбы к другим ролям — между «Общими вопросами» и «Стоит проверить»
    + (m.others.length ? `<div class="row zoneHead"><h3>Обсудить с другими</h3></div>${m.others.map(o => `<div class=section><p><b>${esc(o.role)}:</b> ${esc(o.text)}</p><small>${esc(o.why)}</small></div>`).join('')}` : '')
    + (m.guesses.length ? `<div class="row zoneHead"><h3>Стоит проверить</h3></div>${m.guesses.map(g => `<div class=section><p>${esc(g.text)}</p>${g.missing ? `<small>Что подтвердит: ${esc(g.missing)}</small>` : ''}</div>`).join('')}` : '');
}

function workloadHTML(plan) {
  const w = workloadLine(plan);
  const warns = plan.methodology_warnings || [];
  if (!w && !warns.length) return '';
  return `<div class="box load ${w?.complete ? w.level : ''}">${w?.complete ? `<small>Нагрузка</small><p>${esc(workloadText(w))}</p>` : ''}${warns.map(x => `<p class=warn>${esc(x)}</p>`).join('')}</div>`;
}

/** materials-after-build R6, R7: плашка «Данные изменились» на шагах 3 и 4; кнопка открывает окно с предупреждением */
export const changedBannerHTML = plan => (plan?.build_status === 'materials_changed' ? '<div class=banner role=status><p>Данные изменились, план их ещё не учёл.</p><button class=plus data-act="rebuild-ask">Пересобрать план</button></div>' : '');

export function bannersHTML(plan) {
  if (plan.build_status === 'materials_changed') return changedBannerHTML(plan);
  if (plan.build_status === 'partial') {
    const { ready, total } = builtCount(plan);
    return ready ? `<div class=banner role=status><p>План собран частично. Собрано зон: ${esc(ready)} из ${esc(total)}.</p><button class=plus data-act="retry-directions">Дополнить план</button></div>` : '';
  }
  return '';
}

export function workHTML(U, k, hint) {
  const p = U.plan, zs = zones(p);
  const counter = zonesCounter(p, zs.length); // tester-feedback R23, E9
  const top = k === 0
    ? `<div class=row><span>${esc(counter.text)}</span>${zs.length < 3 && !U.zoneBusy?.size ? '<button class=plus data-act="zone-add">+ Добавить зону</button>' : ''}</div>${counter.warn ? `<p class=warn role=status>${esc(counter.warn)}</p>` : ''}${overZonesText(workloadLine(p)) ? `<p class="warn over" role=status>${esc(overZonesText(workloadLine(p)))}</p>` : ''}<div class=box>${showPriority(p) ? `<small>Твоя рабочая задача</small><p>${esc(p.answers.priority)}</p>` : ''}<small>Рабочая ситуация</small><p>${esc(p.development_request || '—')}</p></div>`
    : `<button class=link data-act="block" data-k="0">← К зонам развития</button>${k === 1 ? workloadHTML(p) : ''}`;
  return `<div class="split work"><aside><div class=rail><div class=cap>Шаг 03 / 04</div><h2>Работа с планом</h2>${BLOCKS.map((v, i) => `<button class="block ${k === i ? 'selected' : ''}" data-act="block" data-k="${i}"><em>${n2(i)}</em>${v}</button>`).join('')}<p style="margin-top:auto;padding-top:28px;font-size:14px">Можно вернуться к любому блоку. Все изменения сохраняются на сервере.</p></div></aside><article>${U.hint}${bannersHTML(p)}<div class=tools><span class=cap>Блок ${k + 1} из 5</span>${dataButton()}</div><h1 tabindex=-1>${BLOCKS[k]}</h1><p>${esc(k === 0 ? zonesLead(p) : BLOCK_LEADS[k])}</p>
${top}
${zoneRowsHTML(U, p, k)}${k === 4 ? meetingHTML(p) : ''}
${dockHTML(hint)}${actions(k ? 'Назад' : 'Назад', NEXT_LABELS[k], 'next-block')}</article></div>`;
}

// ---------------------------------------------------------------- документ шага 4 (final-doc-360-style)

/** Постоянный текст страницы «Об этом документе» (R7) */
export const ABOUT = [
  ['Что это за документ', 'Это индивидуальный план развития на квартал. Его собрал помощник ИПР·AI по твоим ответам и материалам: отчёту 360°, прошлому ИПР, описанию роли, заметкам. Каждый блок ты можешь поправить, поэтому это твой рабочий план, а не оценка.'],
  ['Как читать', '«Кратко о плане» — главное на одной странице: рабочая задача, ориентир роста, время в неделю и выбранные зоны. На странице зоны — почему она выбрана и на какие факты опирается, какой результат нужен к концу квартала и как понять, что получилось, что делать на практике и когда, чему учиться, какие вопросы задавать себе по ходу. «К встрече с руководителем» — что обсудить и что проверить.'],
  ['Как пользоваться', 'Обсуди план с руководителем в первые две недели квартала. Начни с первого шага по каждой зоне. Раз в месяц сверяйся с признаками результата и вопросами саморефлексии. Если что-то изменилось, поправь план на сайте и скачай новую версию: номер версии указан на обложке.'],
];
/** Разделы страницы зоны: блок k → подзаголовок (R14) */
const ZONE_SECTIONS = ['Почему эта зона и что изменится', 'Практика', 'Обучение', 'Саморефлексия', 'Что нужно от руководителя'];
/** support-role R8: пятый раздел зоны называется по роли */
const sectionTitle = (title, k, d) => (k === 4 ? supportTitle(d) : title);
const ZONE_HEAD_FIELDS = ['title', 'skill_label'];
const BAD_ZONE = 'Зона не достроена.';
const minutes = m => (Number.isFinite(m) && m > 0 ? `~${esc(m)} мин` : '');

const docWho = plan => plan.profile?.name || plan.profile?.role || 'План развития';
const versionLine = plan => `Версия ${esc(plan.version ?? '')}${versionDate(plan) ? ` · ${esc(versionDate(plan))}` : ''}`;

function page(plan, cls, n, total, inner) {
  return `<section class="page ${cls}"><div class=pageHead>ИПР·AI / ${esc(docWho(plan))}</div>${inner}<div class=pageFoot><span>${versionLine(plan)}</span><span>${n} из ${total}</span></div></section>`;
}

function coverHTML(plan) {
  const period = quarterPeriod(plan);
  return `<section class="page cover"><div class=cap>ИПР·AI</div><h1 tabindex=-1>План развития</h1>${plan.profile?.name ? `<p class=coverName>${esc(plan.profile.name)}</p>` : ''}${plan.profile?.role ? `<p>${esc(plan.profile.role)}</p>` : ''}${period ? `<p class=period>${esc(period)}</p>` : ''}<p class=coverVer>${versionLine(plan)}</p></section>`;
}

function aboutHTML() {
  return `<h2>Об этом документе</h2>${ABOUT.map(([h, t]) => `<h3>${h}</h3><p>${t}</p>`).join('')}`;
}

function sourcesHTML(plan) {
  return `<h3>Из чего собран план</h3><table class=sources><tbody>${docSources(plan).map(([t, n]) => `<tr><th scope=row>${t}</th><td>${n ? esc(n) : '—'}</td></tr>`).join('')}</tbody></table>`;
}

const pairsHTML = plan => {
  const pairs = summary(plan);
  return pairs.length ? `<dl class=pairs>${pairs.map(([t, v]) => `<dt>${esc(t)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '';
};
const whyLine = d => firstSentence(d.selection_reason) || firstSentence(d.basis);

function tilesHTML(plan) {
  return `<div class=tiles style="--cols:${Math.min(3, Math.max(1, zones(plan).length))}">${zones(plan).map((z, i) => {
    const d = z.direction;
    if (z.missing) return `<div class=tileCell><div class="tile off"><span class=tileNum>${n2(i)}</span><b>${esc(z.hypothesis?.topic || zoneTitle(z))}</b><small>Зона не достроена</small></div></div>`;
    const why = whyLine(d);
    return `<div class=tileCell><div class="tile t${i % 3 + 1}"><span class=tileNum>${n2(i)}</span><b>${esc(zoneTitle(z))}</b>${d.skill_label ? `<span>${esc(d.skill_label)}</span>` : ''}<small>Действий: ${esc(liveSteps(d))} · ${Number.isFinite(d.weekly_minutes) && d.weekly_minutes > 0 ? `~${esc(d.weekly_minutes)} мин в неделю` : 'время не указано'}</small></div>${why ? `<small>Почему эта зона</small><p>${esc(why)}</p>` : ''}${d.goal ? `<small>Результат к концу квартала</small><p>${esc(d.goal)}</p>` : ''}</div>`;
  }).join('')}</div>`;
}

function loadBarHTML(plan) {
  const w = workloadLine(plan);
  if (!w) return '';
  const segs = zones(plan).map((z, i) => ({ i, m: z.direction?.weekly_minutes, t: zoneTitle(z) })).filter(s => Number.isFinite(s.m) && s.m > 0);
  const sum = segs.reduce((a, s) => a + s.m, 0);
  const scale = Math.max(sum, w.full) || 1; // R16: отметка бюджета на B
  const pct = x => `${Math.round(x / scale * 1000) / 10}%`;
  return `<div class="loadBar ${w.level}"><small>Нагрузка в неделю</small><div class=bar>${segs.map(s => `<i class=t${s.i % 3 + 1} style="width:${pct(s.m)}" title="${esc(s.t)}: ${esc(s.m)} мин"></i>`).join('')}<b class=budget style="left:${pct(w.full)}" aria-hidden=true></b></div><p class=loadCap>План: до ${esc(w.peak)} мин в неделю · твоё время ${esc(w.full)} мин в неделю</p>${loadBarNote(w) ? `<p class=loadCap>${esc(loadBarNote(w))}</p>` : ''}</div>`;
}

const stepCard = s => `<div class=stepCard><p>${esc(s.text)}</p>${minutes(s.minutes) ? `<small>${minutes(s.minutes)}</small>` : ''}</div>`;

/** Таймлайн квартала (R15); без quarter — список по stepGroups как раньше */
function timelineHTML(plan, z) {
  const t = timeline(plan, z.direction);
  if (!t) return null;
  if (!t.cols.some(c => c.length) && !t.band.length && !t.other.length) return '';
  return `<div class=timeline><small>Действия по месяцам</small><div class=tlGrid>${t.months.map(m => `<div class=tlHead>${esc(m)}</div>`).join('')}${t.band.map(s => `<div class=tlBand><small>${esc(s.when)}</small><p>${esc(s.text)}</p>${minutes(s.minutes) ? `<small>${minutes(s.minutes)}</small>` : ''}</div>`).join('')}${t.cols.map((c, i) => `<div class=tlCol><div class=tlMonth>${esc(t.months[i])}</div>${c.map(stepCard).join('')}</div>`).join('')}</div>${t.other.length ? `<div class=tlOther><small>Срок не указан</small>${t.other.map(stepCard).join('')}</div>` : ''}</div>`;
}

function zonePageHTML(plan, z, i, edit) {
  const head = `<div class=cap>Зона ${n2(i)}</div>`;
  if (z.missing) return `${head}<h2>${esc(z.hypothesis?.topic || zoneTitle(z))}</h2><p class=empty>${edit ? 'Зона не достроена. Её можно достроить на шаге «Работа с планом».' : BAD_ZONE}</p>`;
  const d = z.direction;
  const sections = ZONE_SECTIONS.map((title, k) => {
    const tl = k === 1 ? timelineHTML(plan, z) : null;
    const body = fieldsHTML(plan, z, k, { edit: false, skip: k === 0 ? ZONE_HEAD_FIELDS : [], steps: tl, basisOpen: false });
    if (!body.trim()) return '';
    return `<div class="row docSec"><h3>${esc(sectionTitle(title, k, d))}</h3>${edit ? `<button class="link editChat" aria-label="Изменить" title="Изменить раздел" data-act="block" data-k="${k}" data-hid="${esc(z.hid)}">${ICON.pen}</button>` : ''}</div>${body}`;
  }).join('');
  return `${head}<h2>${esc(zoneTitle(z))}</h2>${d.skill_label ? `<p class=skill>${esc(d.skill_label)}</p>` : ''}${sections}`;
}

function meetingPageHTML(plan) {
  const body = meetingHTML(plan);
  return `<div class=cap>Встреча</div><h2>К встрече с руководителем</h2>${body || '<p class=empty>Общих вопросов к встрече нет.</p>'}`;
}

/** Документ шага 4 и вида руководителя: обложка, «Об этом документе», «Кратко о плане», зоны, встреча (R1) */
export function docBody(plan, { editLinks = false } = {}) {
  const zs = zones(plan), total = 4 + zs.length;
  let n = 1;
  return coverHTML(plan)
    + page(plan, 'about', ++n, total, aboutHTML() + sourcesHTML(plan))
    + page(plan, 'brief', ++n, total, `<div class=cap>Резюме</div><h2>Кратко о плане</h2>${pairsHTML(plan)}${zs.length ? tilesHTML(plan) : ''}${loadBarHTML(plan)}`)
    + zs.map((z, i) => page(plan, 'zone', ++n, total, zonePageHTML(plan, z, i, editLinks))).join('')
    + page(plan, 'meeting', ++n, total, meetingPageHTML(plan));
}

export function finalHTML(U, { manager = false, hint = '' } = {}) {
  const p = manager ? U.mvPlan : U.plan;
  const body = docBody(p, { editLinks: !manager });
  const tools = manager
    ? `<div class=tools><span class=cap>План сотрудника · версия ${esc(p.version)}</span><button class=link data-act="download-doc">Скачать Word</button><button class=btn data-act="print">Сохранить PDF</button></div>`
    : `<div class=tools><button class=link data-act="block" data-k="0">← К работе с планом</button>${dataButton()}<button class=btn data-act="print">Сохранить PDF</button></div>`;
  return `<div class="doc final">${U.hint || ''}${manager ? '' : changedBannerHTML(p)}${tools}<div class=pages>${body}</div>
${manager ? '' : dockHTML(hint)}${manager ? '' : `<div class=actions><button data-act="block" data-k="4">← К вопросам для встречи</button><span class=finalActs><button class=link data-act="download-doc">Скачать Word</button><button class=link data-act="send-open">Отправить руководителю</button><button class=btn data-act="print">Сохранить PDF</button></span></div>`}</div>`;
}

/** Word: HTML с расширением .doc, порядок как у документа, без плиток, полосы и таймлайна (R20) */
export function wordHTML(plan) {
  const BR = '<br style="page-break-before:always">';
  const flat = html => html.replace(/<details[^>]*>/g, '<div class=basis>').replace(/<\/details>/g, '</div>').replace(/<summary>(.*?)<\/summary>/g, '<h4>$1</h4>');
  const zs = zones(plan), period = quarterPeriod(plan);
  const cover = `<h1>План развития</h1>${plan.profile?.name ? `<p><b>${esc(plan.profile.name)}</b></p>` : ''}${plan.profile?.role ? `<p>${esc(plan.profile.role)}</p>` : ''}${period ? `<p>${esc(period)}</p>` : ''}<p>${versionLine(plan)}</p>`;
  const about = `<h2>Об этом документе</h2>${ABOUT.map(([h, t]) => `<h3>${h}</h3><p>${t}</p>`).join('')}`;
  const brief = `<h2>Кратко о плане</h2>${summary(plan).map(([t, v]) => `<p><small>${esc(t)}</small><br>${esc(v)}</p>`).join('')}${zs.map((z, i) => {
    if (z.missing) return `<h3>${n2(i)} ${esc(z.hypothesis?.topic || zoneTitle(z))}</h3><p>Зона не достроена</p>`;
    const d = z.direction, why = whyLine(d);
    return `<h3>${n2(i)} ${esc(zoneTitle(z))}</h3>${d.skill_label ? `<p>Навык: ${esc(d.skill_label)}</p>` : ''}${why ? `<p><small>Почему эта зона</small><br>${esc(why)}</p>` : ''}${d.goal ? `<p><small>Результат к концу квартала</small><br>${esc(d.goal)}</p>` : ''}<p>${Number.isFinite(d.weekly_minutes) && d.weekly_minutes > 0 ? `~${esc(d.weekly_minutes)} мин в неделю` : 'Время не указано'}</p>`;
  }).join('')}`;
  const zonePages = zs.map((z, i) => {
    if (z.missing) return `<p class=cap>Зона ${n2(i)}</p><h2>${esc(z.hypothesis?.topic || zoneTitle(z))}</h2><p>Зона не достроена.</p>`;
    const d = z.direction;
    return `<p class=cap>Зона ${n2(i)}</p><h2>${esc(zoneTitle(z))}</h2>${d.skill_label ? `<p>${esc(d.skill_label)}</p>` : ''}${ZONE_SECTIONS.map((title, k) => {
      const body = flat(fieldsHTML(plan, z, k, { edit: false, skip: k === 0 ? ZONE_HEAD_FIELDS : [], basisOpen: true }));
      return body.trim() ? `<h3>${esc(sectionTitle(title, k, d))}</h3>${body}` : '';
    }).join('')}`;
  });
  const meeting = `<h2>К встрече с руководителем</h2>${meetingHTML(plan) || '<p>Общих вопросов к встрече нет.</p>'}`;
  const pages = [cover, about, brief, ...zonePages, meeting];
  return `<html><head><meta charset="utf-8"><title>План развития</title><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#121111}h1{font-size:26pt;font-weight:normal}h2{font-size:17pt;font-weight:normal;margin-top:12pt;border-bottom:1px solid #ccc}h3{font-size:12pt;margin-top:14pt}h4{font-size:11pt;color:#5b50c8}small{color:#6f6d78;font-size:9pt}.cap{color:#5b50c8;font-size:9pt;text-transform:uppercase;margin:0}</style></head><body>${pages.join(BR)}</body></html>`;
}

// ---------------------------------------------------------------- окна

export const infoHTML = k => `<p>План на квартал состоит из пяти блоков. Начни с рабочей задачи и выбери до трёх зон развития. Для каждой зоны определи навык, ожидаемый результат и действия.</p>${BLOCKS.map((t, i) => `<details ${i === (k >= 0 && k < 5 ? k : 0) ? 'open' : ''}><summary>${n2(i)} ${t}</summary><p>${METHOD[i]}</p></details>`).join('')}`;

/** R12, R13: ответы в окне «Мои данные · изменить». Вопрос 2 (рабочая ситуация) — отдельно, его можно менять и до сборки */
export function answerFieldsHTML(d) {
  return QUESTIONS.map((q, i) => {
    if (i === 1) return '';
    if (i === 4) return `<label for="a4">${esc(q[0])}</label><select id=a4><option value=-1>—</option>${q.slice(2).map((v, j) => `<option value="${j}" ${d.choice[4] === j ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    if (!String(d.own[i] || '').trim()) return '';
    return answerFieldHTML(i, d.own[i], { id: `a${i}`, label: q[0], bind: false });
  }).join('');
}
export const storyFieldHTML = d => answerFieldHTML(1, d.own[1] || '', { id: 'a1', label: QUESTIONS[1][0], bind: false }).replace('</label>', '<b class=req aria-hidden=true>*</b></label>');

export { zones, liveSteps };
