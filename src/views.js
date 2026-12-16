// HTML экранов и окон по макету v10. Весь текст из плана и ввода проходит через esc (R4).
import {
  esc, n2, STAGES, BLOCKS, BLOCK_LEADS, NEXT_LABELS, METHOD, QUESTIONS, OWN, hasOwn, ROLES, taskSuggestions, answerText,
  zones, zoneTitle, blockItems, evidence, meetingExtras, workloadLine, summary, liveSteps,
} from './model.js';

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
  const files = d.files.map((f, i) => `<div class=row style="overflow-wrap:anywhere"><span>${esc(f.name)}${f.lost ? ' <small class=lost>добавь файл заново</small>' : ''}</span><button class=link data-act="file-remove" data-i="${i}">Убрать</button></div>`).join('');
  const kind = d.files.length === 1 ? `<div class=filetype><label for=kind>Тип документа</label><select id=kind data-bind="kind"><option value=360 ${d.files[0].kind === '360' ? 'selected' : ''}>Отчёт 360°</option><option value=other ${d.files[0].kind !== '360' ? 'selected' : ''}>Другой документ</option></select></div>` : '';
  const valid = [d.role.trim(), d.tasks.length || d.taskDraft.trim(), d.story.trim()];
  return `<div class="split setup">
<aside><div class=guide><div class=welcome><div class=cap>Индивидуальный план развития</div><h1>План развития <br><em>на квартал</em></h1><p>Дальше — пять вопросов о твоих целях и возможностях. Затем ты сможешь настроить план под себя.</p></div>
<div class=materials><h2>Материалы</h2><p>Подойдут отчёт 360°, прошлый ИПР, описание роли или заметки со встречи.</p><input id=file type=file multiple hidden style="display:none" accept=".pdf,.doc,.docx,.txt,.md,.csv,.xlsx"><button class=drop data-act="pick-files">${ICON.upload}Выбрать файлы<small>или перетащить их сюда</small></button>${files}${kind}</div><button class=reportIssue data-act="feedback"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 2H18V14H8L3 18V14H2Z M10 5V9M10 11V12"/></svg>Сообщить о проблеме</button></div></aside>
<article>${U.hint}<div class=formTitle><h1>Мои данные</h1><small id=count aria-live=polite style="--pct:${valid.filter(Boolean).length * 100 / 3}%">Заполнено ${valid.filter(Boolean).length} из 3</small></div><p class=lead>Ответь на три вопроса, даже если прикладываешь отчёт 360°. Обязательные поля отмечены <b class=req>*</b></p>
<div class=group><div class=pair><div><label id=roleTitle for=role class="${U.bad?.[0] ? 'bad' : ''}"><span>01</span> Твоя роль<b class=req aria-hidden=true>*</b></label><div class=roleInput><input id=role autocomplete=off aria-controls=roles aria-expanded=false required placeholder="Выбери или впиши свою роль" value="${esc(d.role)}" data-bind="role" data-act="role-open"><button class=roleArrow aria-label="Показать роли" data-act="role-toggle"><svg width=16 height=16 viewBox="0 0 16 16" fill=none stroke=currentColor stroke-width="1.4" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg></button><div id=roles class=pick hidden>${ROLES.map(r => `<button aria-pressed="${d.role === r}" data-act="role" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div></div></div><div><label for=person>Имя</label><input id=person placeholder="Как тебя зовут?" value="${esc(d.name)}" data-bind="name"></div></div></div>
<div class=group><div class="fieldtitle ${U.bad?.[1] ? 'bad' : ''}" id=taskTitle><span>02</span> Какие задачи у тебя в этом квартале?<b class=req aria-hidden=true>*</b></div><small id=tip>${d.role.trim() ? 'Выбери задачи по своей роли или добавь свои.' : 'Можно выбрать несколько задач. Подсказки зависят от роли.'}</small><div id=choices class=pick>${list.map(t => `<button aria-pressed="${d.tasks.includes(t)}" data-act="task" data-v="${esc(t)}">${esc(t)}</button>`).join('')}<button class=moreTask data-act="task-open">Добавить свою задачу</button></div>
<div class=custom ${d.taskDraft ? '' : 'hidden'}><input aria-label="Своя задача" id=taskDraft placeholder="Своя задача, например переход на новую систему" value="${esc(d.taskDraft)}" data-bind="taskDraft"><button data-act="task-add">Добавить</button><button aria-label="Отменить ввод задачи" data-act="task-close">×</button></div></div>
<div class=group><label id=storyTitle for=story class="${U.bad?.[2] ? 'bad' : ''}"><span>03</span> Какую рабочую ситуацию сейчас важнее всего изменить?<b class=req aria-hidden=true>*</b></label><small>Опиши, что происходит и почему тебе важно это изменить.</small>
<textarea required id=story rows=2 placeholder="Например, мы несколько раз возвращаемся к уже согласованным требованиям." data-bind="story">${esc(d.story)}</textarea></div>
${d.notes.length ? `<div class=box><small>Дополнительные данные</small>${d.notes.map((x, i) => `<div class=row><p>${esc(x)}</p><button class=link data-act="note-remove" data-i="${i}">Убрать</button></div>`).join('')}</div>` : ''}
<div class=err role=alert>${esc(U.err || '')}</div><div class=actions>${dockHTML('Есть что добавить?')}<button class=btn data-act="begin">К пяти вопросам →</button></div></article></div>`;
}

// ---------------------------------------------------------------- шаг 2

const track = (i, total) => `<div class=track>${Array.from({ length: total }, (_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div>`;
const intro = (i, total, data = true) => `<div class=tools><span class=cap>Вопрос ${i + 1} из ${total}</span>${data ? dataButton() : ''}</div>${track(i, total)}`;

export function questionHTML(U, i) {
  const q = QUESTIONS[i], d = U.d;
  const opts = [...q.slice(2), ...(hasOwn(i) ? ['Свой вариант'] : [])];
  const last = i === 4 ? (d.files.some(f => f.kind === '360') ? 'Подготовить вопросы по 360°' : 'К зонам развития') : 'Далее';
  return `<div class=question>${U.hint}${intro(i, 5)}<h1 tabindex=-1>${esc(q[0])}</h1><p style="overflow-wrap:anywhere">${esc(q[1])}</p>${opts.map((v, j) => `<button class="opt ${d.choice[i] === j ? 'on' : ''}" aria-pressed="${d.choice[i] === j}" data-act="choose" data-i="${i}" data-j="${j}"><span class=num>${n2(j)}</span>${esc(v)}<span>${d.choice[i] === j ? '✓' : ''}</span></button>`).join('')}${d.choice[i] === OWN && hasOwn(i) ? `<textarea id=own aria-label="Свой ответ" placeholder="Напиши свой ответ" data-bind="own" data-i="${i}">${esc(d.own[i])}</textarea>` : ''}${actions(i ? 'Назад' : 'Назад', last, 'next')}</div>`;
}

/** Ход сборки (R15), а также ошибки цепочки создания плана (R14) */
export function buildHTML(U) {
  const j = U.job;
  if (U.chainError) return `<div class=question role=alert>${U.hint}<span class=cap>План не создан до конца</span><h1 tabindex=-1>Не получилось отправить данные</h1><p>${esc(U.chainError)}</p><p>Повтор продолжит с этого места, второй план не появится.</p><div class=actions><button data-act="back">← К вопросам</button><button class=btn data-act="chain-retry">Повторить →</button></div></div>`;
  if (U.pollError) return `<div class=question role=alert>${U.hint}<span class=cap>Связь с сервером</span><h1 tabindex=-1>Не удалось узнать статус</h1><p>${esc(U.pollError)}</p><p>Сборка может продолжаться на сервере.</p><div class=actions><span></span><button class=btn data-act="poll-again">Проверить статус →</button></div></div>`;
  if (j?.status === 'failed') return `<div class=question role=alert>${U.hint}<span class=cap>Сборка</span><h1 tabindex=-1>Сборка остановлена</h1><p>${esc(j.error || 'Сервис не завершил сборку.')}</p><div class=actions><button data-act="check-answers">Проверить ответы</button><button class=btn data-act="rebuild">Повторить сборку →</button></div></div>`;
  const steps = j?.steps?.length ? j.steps : ['Отправляю данные'];
  const cur = j?.current ?? 0;
  const has360 = U.d.files.some(f => f.kind === '360') || (U.uploaded || []).some(m => m.type_hint === '360');
  const final = U.phase === 'finalize';
  return `<div class=question role=status aria-live=polite>${U.hint}<span class=cap>${final ? 'Ответы получены' : 'Первые 5 вопросов пройдены'}</span><h1 style="margin-top:22px" tabindex=-1>${final ? 'ИИ собирает план развития' : has360 ? 'ИИ готовит вопросы по отчёту 360°' : 'ИИ готовит вопросы по твоим материалам'}</h1><p>${final ? 'Учитываем ответы, выбираем зоны развития и пишем действия на квартал.' : 'Сопоставляем материалы с твоей ролью, задачами, рабочей ситуацией и пятью ответами. Затем могут появиться вопросы со свободным ответом.'}</p><div class=building></div><ul class=steps>${steps.map((s, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}"><span>${i < cur ? '✓' : n2(i)}</span>${esc(s)}</li>`).join('')}</ul></div>`;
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

const editBtn = (attrs, title = 'Обсудить с ИИ или изменить вручную') => `<button class="link editChat" aria-haspopup="dialog" title="${title}" data-act="edit" ${attrs}>${ICON.edit}Изменить</button>`;
const listHTML = items => `<ul class=plain>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;

function evidenceHTML(plan, z, open) {
  const ev = evidence(plan, z);
  if (!ev) return '';
  return `<details class=basis${open ? ' open' : ''}><summary>На чём основано</summary>${ev.statement ? `<p>${esc(ev.statement)}</p>` : ''}${ev.supports.length ? `<small>Опоры из материалов</small><ul class=plain>${ev.supports.map(s => `<li>«${esc(s.text)}»${s.source ? ` <small>— ${esc(s.source)}</small>` : ''}</li>`).join('')}</ul>` : ''}${ev.alternative ? `<small>Другое объяснение</small><p>${esc(ev.alternative)}</p>` : ''}${ev.links.length ? `<small>Связи</small>${listHTML(ev.links)}` : ''}</details>`;
}

/** Пункты блока k одной зоны. edit=false — документ (шаг 4, руководитель, Word) */
export function fieldsHTML(plan, z, k, { edit = true, zi = 0 } = {}) {
  const items = blockItems(plan, z, k);
  let group = '';
  const out = items.map(it => {
    const head = it.group && it.group !== group ? `<h4 class=group>${esc(group = it.group)}</h4>` : '';
    const a = `data-hid="${esc(z.hid)}" data-field="${esc(it.field)}"`;
    if (it.kind === 'steps') {
      return head + `<div class=section><div class=row><small>${esc(it.label)}</small></div>${it.value.map(s => `<div class=stepRow><p>${esc(s.text)}${s.minutes ? ` <small class=min>~${esc(s.minutes)} мин</small>` : ' <small class=min>время не указано</small>'}</p>${edit ? editBtn(`data-hid="${esc(z.hid)}" data-step="${s.index}"`) : ''}</div>`).join('')}</div>`;
    }
    if (it.kind === 'book') {
      return `<div class=section><div class=row><small>${esc(it.label)}</small>${edit ? `<span class=bookActs>${it.exhausted ? '' : `<button class=link data-act="book-next" data-hid="${esc(z.hid)}">Другая книга</button>`}<button class=link data-act="book-remove" data-hid="${esc(z.hid)}">Убрать</button></span>` : ''}</div><p><b>${esc(it.value.t)}</b></p>${it.value.d ? `<p>${esc(it.value.d)}</p>` : ''}</div>`;
    }
    const body = it.kind === 'list' ? listHTML(it.value) : `<p${it.big ? ' style="font-size:26px"' : ''}>${esc(it.value)}</p>`;
    return head + `<div class=section><div class=row><small>${esc(it.label)}</small>${edit && it.editable ? editBtn(a) : ''}</div>${body}</div>`;
  });
  return out.join('') + (k === 0 ? evidenceHTML(plan, z, !edit) : '') + (edit && k === 1 ? `<button class=link data-act="step-add" data-hid="${esc(z.hid)}">+ Добавить действие</button>` : '');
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
    + (m.guesses.length ? `<div class="row zoneHead"><h3>Стоит проверить</h3></div>${m.guesses.map(g => `<div class=section><p>${esc(g.text)}</p>${g.missing ? `<small>Что подтвердит: ${esc(g.missing)}</small>` : ''}</div>`).join('')}` : '');
}

function workloadHTML(plan) {
  const w = workloadLine(plan);
  const warns = plan.methodology_warnings || [];
  if (!w && !warns.length) return '';
  return `<div class="box load${w?.over ? ' over' : ''}">${w ? `<small>Нагрузка</small><p>Пик в неделю: ${esc(w.peak)} мин из ${esc(w.budget)}</p>` : ''}${warns.map(x => `<p class=warn>${esc(x)}</p>`).join('')}</div>`;
}

export function bannersHTML(plan) {
  if (plan.build_status === 'materials_changed') return '<div class=banner role=status><p>Данные изменились. Готовые блоки остались прежними.</p><button class=plus data-act="rebuild">Пересобрать план</button></div>';
  if (plan.build_status === 'partial') return '<div class=banner role=status><p>План собран частично.</p><button class=plus data-act="retry-directions">Дополнить план</button></div>';
  return '';
}

export function workHTML(U, k, hint) {
  const p = U.plan, zs = zones(p);
  const top = k === 0
    ? `<div class=row><span>${zs.length} из 3 зон</span>${zs.length < 3 && !U.zoneBusy?.size ? '<button class=plus data-act="zone-add">+ Добавить зону</button>' : ''}</div><div class=box>${p.answers?.priority ? `<small>Твоя рабочая задача</small><p>${esc(p.answers.priority)}</p>` : ''}<small>Рабочая ситуация</small><p>${esc(p.development_request || '—')}</p></div>`
    : `<button class=link data-act="block" data-k="0">← К зонам развития</button>${k === 1 ? workloadHTML(p) : ''}`;
  return `<div class="split work"><aside><div class=rail><div class=cap>Шаг 03 / 04</div><h2>Работа с планом</h2>${BLOCKS.map((v, i) => `<button class="block ${k === i ? 'selected' : ''}" data-act="block" data-k="${i}"><em>${n2(i)}</em>${v}</button>`).join('')}<p style="margin-top:auto;padding-top:28px;font-size:14px">Можно вернуться к любому блоку. Все изменения сохраняются на сервере.</p></div></aside><article>${U.hint}${bannersHTML(p)}<div class=tools><span class=cap>Блок ${k + 1} из 5</span>${dataButton()}</div><h1 tabindex=-1>${BLOCKS[k]}</h1><p>${BLOCK_LEADS[k]}</p>
${top}
${zoneRowsHTML(U, p, k)}${k === 4 ? meetingHTML(p) : ''}
${dockHTML(hint)}${actions(k ? 'Назад' : 'Назад', NEXT_LABELS[k], 'next-block')}</article></div>`;
}

/** Документ: шаг 4, вид руководителя и основа Word (R33–R35) */
export function docBody(plan, { editLinks = false } = {}) {
  return `<div class=box>${summary(plan).map(([t, v]) => `<small>${esc(t)}</small><p>${esc(v)}</p>`).join('')}</div>`
    + BLOCKS.map((b, i) => `<div class=row><h2><span class=num>${n2(i)}</span> ${b}</h2>${editLinks ? `<button class=link data-act="block" data-k="${i}">Изменить</button>` : ''}</div>`
      + zones(plan).map(z => `<div class="row zoneHead"><h3>${esc(zoneTitle(z))}</h3></div>${z.missing ? '<p class=empty>Зона не достроена.</p>' : fieldsHTML(plan, z, i, { edit: false })}`).join('')
      + (i === 4 ? meetingHTML(plan) : '')).join('');
}

export function finalHTML(U, { manager = false, hint = '' } = {}) {
  const p = manager ? U.mvPlan : U.plan;
  const who = [p.profile?.name, p.profile?.role].filter(Boolean).join(' · ');
  const body = docBody(p, { editLinks: !manager });
  const tools = manager
    ? `<div class=tools><span class=cap>План сотрудника · версия ${esc(p.version)}</span><button class=link data-act="download-doc">Скачать Word</button><button class=btn data-act="print">Сохранить PDF</button></div>`
    : `<div class=tools><button class=link data-act="block" data-k="0">← К работе с планом</button>${dataButton()}<button class=btn data-act="print">Сохранить PDF</button></div>`;
  return `<div class=doc>${U.hint}${tools}<div class=cap>${manager ? 'Вид руководителя' : 'Шаг 04 / 04 · Готовый ИПР'}</div><h1 style="margin-top:20px" tabindex=-1>План развития на квартал</h1><p>${esc(who)}</p>${body}
${manager ? '' : dockHTML(hint)}${manager ? '' : `<div class=actions><button data-act="block" data-k="4">← К вопросам для встречи</button><span class=finalActs><button class=link data-act="download-doc">Скачать Word</button><button class=link data-act="send-open">Отправить руководителю</button><button class=btn data-act="print">Сохранить PDF</button></span></div>`}</div>`;
}

/** Word: HTML с расширением .doc, те же блоки и порядок (R34) */
export function wordHTML(plan) {
  const who = [plan.profile?.name, plan.profile?.role].filter(Boolean).join(' · ');
  const body = docBody(plan).replace(/<details[^>]*>/g, '<div class=basis>').replace(/<\/details>/g, '</div>').replace(/<summary>(.*?)<\/summary>/g, '<h4>$1</h4>');
  return `<html><head><meta charset="utf-8"><title>План развития</title><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#121111}h1{font-size:20pt;font-weight:normal}h2{font-size:15pt;margin-top:18pt;border-bottom:1px solid #ccc}h3{font-size:12pt;margin-top:12pt}h4{font-size:11pt;color:#5b50c8}small{color:#6f6d78;font-size:9pt}.box{background:#f2f1fc;padding:8pt}.num{color:#5b50c8}</style></head><body><h1>План развития на квартал</h1><p>${esc(who)}</p>${body}</body></html>`;
}

// ---------------------------------------------------------------- окна

export const infoHTML = k => `<p>План на квартал состоит из пяти блоков. Начни с рабочей задачи и выбери до трёх зон развития. Для каждой зоны определи навык, ожидаемый результат и действия.</p>${BLOCKS.map((t, i) => `<details ${i === (k >= 0 && k < 5 ? k : 0) ? 'open' : ''}><summary>${n2(i)} ${t}</summary><p>${METHOD[i]}</p></details>`).join('')}`;

export function answerFieldsHTML(d) {
  return QUESTIONS.map((q, i) => {
    if (i === 4) return `<label for="a4">${esc(q[0])}</label><select id=a4><option value=-1>—</option>${q.slice(2).map((v, j) => `<option value="${j}" ${d.choice[4] === j ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    if (d.choice[i] < 0) return '';
    return `<label for="a${i}">${esc(q[0])}</label><textarea id="a${i}" rows=2 required>${esc(answerText(i, d.choice, d.own))}</textarea>`;
  }).join('');
}

export { zones, liveSteps };
