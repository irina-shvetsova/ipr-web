import { BOOK_CATALOG } from './books.js?v=answers-edit-20261130';
// Рендер плана из PlanState. Только отображение: всё, что считается, приходит из шлюза.

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const low = s => { s = s == null ? '' : String(s); return s ? s.charAt(0).toLowerCase() + s.slice(1) : ''; };
export const cap = s => { s = s == null ? '' : String(s); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; };
export const listRu = (a = []) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' и ' + a[a.length - 1]);
export function plural(n, a, b, c) { const m = n % 10, h = n % 100; if (m === 1 && h !== 11) return a; if (m >= 2 && m <= 4 && (h < 12 || h > 14)) return b; return c; }

export const TYPE_LABEL = { '360': 'Отчёт 360', ipr: 'Прошлый ИПР', notes: 'Заметки', delta: 'Delta', job: 'Описание должности', competency_model: 'Модель компетенций', self_assessment: 'Самооценка', other: 'Документ' };
export const HTYPE = { agree: 'одно и то же в разных источниках', self: 'как видишь себя и как видят другие', say: 'что заявлено и что в задачах', time: 'что важно на словах и куда уходит время', ctx: 'поведение в разных контекстах', plan: 'что планировали и что вышло' };
export const TIME = [
  { id: '0', t: 'Сейчас не до этого', d: 'Один маленький шаг' },
  { id: '1', t: 'До 1 часа', d: 'Хватит на одно направление' },
  { id: '3', t: '2–3 часа', d: 'Хватит на два' },
  { id: '5', t: 'От 4 часов', d: 'Хватит на три' },
];
export const GOALS = [
  { id: 'role', t: 'Расти в своей роли', d: 'Делать текущую работу лучше и спокойнее.' },
  { id: 'own', t: 'Есть конкретная цель', d: 'Например, новая должность или экспертиза.' },
  { id: 'compare', t: 'Выбираю из нескольких вариантов', d: 'Добавим шаг, чтобы попробовать их на практике.' },
  { id: 'search', t: 'Пока не знаю', d: 'Добавим практический шаг, чтобы выбрать направление роста.' },
];
export const PREV_ST = [
  { id: 'done', t: 'Получилось' }, { id: 'partial', t: 'Частично' }, { id: 'not_done', t: 'Не дошли руки' }, { id: 'stale', t: 'Стало неактуально' },
];
export const REASONS = ['Не узнаю себя', 'Так было раньше', 'Причина другая'];
const QUARTERS = ['1 квартал', '2 квартал', '3 квартал', '4 квартал'];
const EXPL = {
  compare: { title: 'Выбрать, куда расти', why: 'Ты выбираешь из нескольких вариантов роста. Этот шаг помогает сравнить их на практике.', goal: 'К концу квартала понятно, какой вариант ближе.', work: ['Выбрать два варианта и поговорить с человеком, который уже так работает.', 'Взять пробную задачу по одному из вариантов и обсудить результат с руководителем.'] },
  search: { title: 'Найти, куда расти', why: 'План опирается на задачи квартала. Этот шаг поможет сравнить возможности и выбрать направление роста.', goal: 'К концу квартала есть 2–3 варианта роста, которые хочется проверить.', work: ['Два разговора по 30 минут с людьми на других ролях в компании.', 'Записать, что откликнулось, и обсудить с руководителем.'] },
};

const docOf = id => String(id).split('.')[0];
export const hyp = (s, id) => s.hypotheses.find(h => h.id === id);
export const dir = (s, id) => s.directions.find(d => d.hypothesis_id === id);
const fl = (flash, key, cls = '') => (flash?.[key] ? `${cls} flash`.trim() : cls);

export function goalShort(g) {
  if (!g) return 'Расти в своей роли';
  if (g.type === 'own') return g.hidden && !g.text ? 'Своя цель (скрыта)' : (g.text || 'Своя цель, не записана');
  return GOALS.find(x => x.id === g.type)?.t || 'Расти в своей роли';
}

function srcLabel(s, factId) {
  const m = (s.materials || []).find(x => x.id === docOf(factId));
  const f = (s.facts || []).find(x => x.id === factId);
  const label = f?.kind === 'self_note' ? 'Твой ответ' : m?.type === 'notes' ? 'Из заметок' : (m ? TYPE_LABEL[m.type] || 'Документ' : 'Документ');
  const cls = f?.kind === 'self_note' || (m && ['notes', 'self_assessment'].includes(m.type)) ? 'self' : (m?.type === '360' ? '' : 'doc');
  return { label, cls };
}

function zoneNumbers(s) {
  const order = [];
  const roots = s.hypotheses.filter(h => !h.symptom_of || !s.hypotheses.some(x => x.id === h.symptom_of));
  for (const r of roots) { order.push(r.id); s.hypotheses.filter(h => h.symptom_of === r.id).forEach(h => order.push(h.id)); }
  s.hypotheses.forEach(h => { if (!order.includes(h.id)) order.push(h.id); });
  const ref = {};
  order.forEach((id, i) => { ref[id] = `2.${i + 1}`; });
  return { order, ref };
}

/** Сильные стороны: с шлюза приходят готовыми (s.strengths), в демо-снимках берём из связей */
export const strengthsOf = s => s.strengths || (s.links || []).filter(l => l.polarity === 'strength').map(l => ({ id: l.id, topic: l.topic, summary: l.summary, level: 'peers' }));
const SELF_NOTE = 'Источник — твои ответы и материалы; оценка коллег для этих сильных сторон не указана.';

// ---------------------------------------------------------------- «Главное»

function mainHTML(s, o) {
  const mid = s.selected[0];
  const d = dir(s, mid);
  const h = hyp(s, mid);
  if (!d || !h) return '';
  const { ref } = zoneNumbers(s);
  const rk = (s.ranking || []).find(r => r.hypothesis_id === mid);
  const why = rk?.reasons?.length ? cap(rk.reasons.join('; ')) + '.' : 'Выбрано по задачам квартала и твоим ответам.';
  const notNow = (s.ranking || []).filter(r => !s.selected.includes(r.hypothesis_id)).slice(0, 3)
    .map(r => `<li><b>${esc(hyp(s, r.hypothesis_id)?.topic)}:</b> ${esc((s.deferred || []).includes(r.hypothesis_id) ? 'перенесено на следующий квартал.' : 'в этот квартал не помещается, вернёмся при пересборке.')}</li>`).join('');
  const strengths = strengthsOf(s);
  const selfS = strengths.filter(x => x.level === 'self');
  const strengthText = d.strength_basis
    || (selfS.length ? `Опирайся на то, что уже получается: ${listRu(selfS.map(x => low(x.topic)))}. ${SELF_NOTE}`
      : o.manager ? 'Сильные стороны в плане пока не указаны.'
        : s.ask_strengths ? 'Ответь на вопрос «Что у тебя получается лучше всего?» слева: на это будет опираться план.'
          : 'Сильные стороны появятся, когда в материалах будет оценка окружения.');
  let x = `<div class="${fl(o.flash, 'main', 'mainbox')}" id="main"><div class="kick2">Главное в плане<span>С чего начать в этом квартале и почему</span></div>`;
  x += `<div class="mb-t">${esc(d.title)}</div>`;
  x += `<p class="mb-why"><b>Почему с этого.</b> ${esc(why)} Объяснение и опоры в пункте ${ref[mid]}.</p>`;
  if (s.answers.time === '0') x += '<p class="light-note">Сейчас не до развития, и план это учитывает: в этом квартале один шаг в спокойном темпе.</p>';
  x += `<div class="quad"><div><div class="qh2">Что это даст в задачах квартала</div>${esc(d.goal)}</div>`
    + `<div><div class="qh2">Как: через сильную сторону</div>${esc(strengthText)}</div>`
    + `<div><div class="qh2">Что пока не трогать</div><ul class="notnow">${notNow}${strengths.length ? `<li><b>Сильные стороны:</b> ${esc(listRu(strengths.map(l => low(l.topic))))}. Развивать отдельно не нужно, на них опираемся.</li>` : ''}</ul></div>`
    + `<div><div class="qh2">Если ничего не менять</div>${esc(d.cost_if_nothing)}</div></div>`;
  return x + '</div>';
}

// ---------------------------------------------------------------- раздел 2

function whyBlock(s, h, o) {
  const draft = o.mode === 'draft';
  if (h.rejected) {
    if (!draft) return '';
    return `<div class="why-blk rej"><div class="wt">Почему так может быть · отклонено</div><div class="hf">${esc(h.statement)}</div><div class="hfoot">`
      + `<span style="font-size:13px;color:var(--muted)">${h.reject_reason ? `Причина: ${esc(low(h.reject_reason))}. План перестроен без этого объяснения.` : 'Почему не про тебя? Это поможет плану.'}</span>`
      + (!h.reject_reason ? `<div class="reasons">${REASONS.map(r => `<button class="chip" data-reason="${h.id}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>` : '')
      + `<label class="check"><input type="checkbox" data-rejmeet="${h.id}"${h.discuss_at_meeting ? ' checked' : ''}><span>Обсудить с руководителем<small>Добавим вопрос в раздел 6. Без отметки руководитель этот отказ не увидит.</small></span></label>`
      + `<button class="link" data-unrej="${h.id}">Вернуть</button></div></div>`;
  }
  const sup = (h.supports || []).map(p => {
    const l = srcLabel(s, p.fact_id);
    // Модель часто начинает опору с названия источника: «заметки: …». Подпись уже есть, повтор убираем
    const material = (s.materials || []).find(m => m.id === docOf(p.fact_id));
    const lab = String(TYPE_LABEL[material?.type] || l.label || '').toLowerCase();
    let t = String(p.text || '');
    if (lab && t.toLowerCase().startsWith(lab)) t = cap(t.slice(lab.length).replace(/^[\s:,.–—-]+/, ''));
    return `<li><span class="src ${l.cls}">${esc(l.label)}</span>${esc(t)}</li>`;
  }).join('');
  let x = `<div class="why-blk"><div class="wt">${h.user_defined ? 'Фокус, выбранный тобой' : 'Почему так может быть · ' + esc(HTYPE[h.type] || '')}</div><div class="hf">${esc(h.statement)}</div>`
    + `<div class="hrow det"><b>Опоры</b><ul class="sup">${sup}${h.supports_hidden ? `<li class="later">Ещё ${h.supports_hidden} из личных заметок сотрудника скрыты.</li>` : ''}</ul></div>`
    + `<div class="hrow"><b>Другое объяснение</b><span>${esc(h.alternative)}</span></div>`
    + `<div class="hrow det"><b>Как проверить</b><span><span class="chk2">${esc(h.check?.kind)}.</span> ${esc(h.check?.text)}</span></div>`;
  if (draft) x += `<div class="hfoot"><button class="notme" data-notme="${h.id}">Не про меня</button><span style="font-size:12.5px;color:var(--muted)">План перестроится</span></div>`;
  return x + '</div>';
}

function zonesHTML(s, o) {
  const { order, ref } = zoneNumbers(s);
  const draft = o.mode === 'draft';
  let x = `<p>Здесь то, что показали данные, и предположения, почему так. Каждое предположение описывает поведение в работе, сопоставляется с конкретными наблюдениями и имеет другое объяснение. Несколько фактов из одного отчёта не считаются независимыми источниками.${draft ? ' Если что-то не про тебя, отметь, и план перестроится.' : ''} Действия собраны в разделе 3.</p>`;
  for (const id of order) {
    const h = hyp(s, id);
    if (h.rejected && !draft) continue;
    const inPlan = s.selected.includes(id) || (h.symptom_of && s.selected.includes(h.symptom_of));
    x += `<div class="zhead" id="z_${id}"><div><span class="zn">${ref[id]}</span><h3>${esc(h.topic)}${inPlan ? '' : '<span class="out">Не в плане</span>'}</h3></div></div>`;
    if (h.symptom_of && hyp(s, h.symptom_of)) x += `<p class="zone-note">Похоже на следствие пункта ${ref[h.symptom_of]}: направление по нему должно помочь и здесь.</p>`;
    x += whyBlock(s, h, o);
  }
  if (!draft && !o.manager) {
    const rc = s.hypotheses.filter(h => h.rejected).length;
    if (rc) x += `<p class="later" style="font-size:13.5px">${rc === 1 ? 'Одно объяснение' : rc + ' объяснения'} отмечено как «не про меня». План собран без них.</p>`;
  }
  if (s.guesses?.length) x += '<h4>Наблюдения без второй опоры</h4>' + s.guesses.map(g => `<div class="guess">${esc(g.text)} <span class="later">${esc(g.missing)}</span></div>`).join('') + '<p class="later" style="font-size:13px">Это догадки. В план они не входят.</p>';
  return x;
}

// ---------------------------------------------------------------- раздел 3

function stepLi(s, d, st, k, o) {
  const draft = o.mode === 'draft';
  const key = `${d.hypothesis_id}:${k}`;
  let li = `<li><span class="when2">${esc(st.when)}</span>${esc(st.text)}${st.origin === 'own' ? ' <span class="owntag">своё</span>' : ''}`;
  if (draft) {
    li += `<span class="wact"><button class="wbtn" data-wmove="${key}" aria-expanded="${o.wmOpen === key}">Перенести</button><button class="wbtn" data-wrm="${key}">Убрать</button></span>`;
    if (o.wmOpen === key) li += `<span class="wmonths" role="group" aria-label="Новый срок">${[...s.quarter.months, ...(['Каждую неделю', 'Каждый месяц'].includes(st.when) ? [st.when] : [])].map(m => `<button class="chip${m === st.when ? ' on' : ''}" data-wto="${key}|${esc(m)}">${esc(m)}</button>`).join('')}<button class="link" data-wmclose="1">Отмена</button></span>`;
  }
  if (k === 0 && d.first_month?.length) li += `<details class="wk det"><summary>По неделям</summary><ol>${d.first_month.map(q => `<li>${esc(q)}</li>`).join('')}</ol></details>`;
  if (Number.isInteger(st.estimated_minutes)) li += `<small>Дополнительное время: ${st.estimated_minutes} мин на выполнение</small>`;
  if (s.methodology_version >= 2 && !o.manager && !o.export) {
    const pr = st.practice || {};
    li += `<details class="practice-controls"><summary>${pr.done ? '✓ Проба выполнена' : 'Проба, разбор и сверка'}</summary>
      <label>Минут на одно выполнение, включая разбор<input type="number" min="1" max="240" data-estimate="${key}" value="${esc(st.estimated_minutes ?? '')}"></label><button class="btn ghost" data-estimate-save="${key}">Сохранить время</button>
      <label><input type="checkbox" data-practice-done="${key}"${pr.done ? ' checked' : ''}> Проба выполнена</label>
      ${[['happened','Что произошло?'],['worked','Что сработало?'],['change','Что сделать иначе?']].map(([f,l]) => `<label>${l}<textarea data-practice-${f}="${key}" maxlength="2000">${esc(pr[f] || '')}</textarea></label>`).join('')}
      ${pr.note ? `<label>Ранее сохранённая заметка<textarea data-practice-note="${key}" maxlength="2000">${esc(pr.note)}</textarea></label>` : ''}
      <label>Дата следующей сверки<input type="date" data-practice-date="${key}" value="${esc(pr.review_date || '')}"></label>
      <label><input type="checkbox" data-practice-reviewed="${key}"${pr.review_done ? ' checked' : ''}> Сверка проведена</label>
      <button class="btn ghost" data-practice-save="${key}">Сохранить результат</button><small>Личные ответы не передаются руководителю и не включаются в Word. Дата сверки не создаёт напоминание.</small></details>`;
  }
  return li + '</li>';
}

function directionsHTML(s, o) {
  const { ref } = zoneNumbers(s);
  const draft = o.mode === 'draft';
  const P = (s.selected || []).filter(id => dir(s, id));
  if (!P.length) return '<p class="later">Направления пока не сформированы.</p>';
  let x = `<p>${P.length === 1 ? 'Одно направление' : P.length === 2 ? 'Два направления' : 'Три направления'} на год, шаги расписаны на ближайший квартал. Больше трёх навыков за квартал не берём.</p>`;
  if (s.methodology_warnings?.length) x += '<div class="bdiag">' + s.methodology_warnings.map(t => `<p>${esc(t)}</p>`).join('') + '</div>';
  if (s.workload) x += `<p>Доступно: ${s.workload.budget_minutes} мин в неделю. На действия: ${s.workload.usable_budget_minutes ?? s.workload.budget_minutes} мин; запас: ${s.workload.reserve_minutes ?? 0} мин. Максимальная расчётная нагрузка: ${s.workload.weekly_peak_minutes} мин в неделю${s.workload.complete ? '' : ' (оценка неполная)'}. За квартал: ${s.workload.quarter_minutes} мин.</p><p class="later">Для повторений считаем 4 недели в месяце. Разовые действия могут совпасть с регулярными — проверяем и такую неделю.</p>`;
  P.forEach((id, i) => {
    const d = dir(s, id);
    const steps = (d.steps || []).map((st, k) => ({ st, k })).filter(({ st }) => !st.removed).sort((a,b) => { const rank = st => { const i = s.quarter.months.indexOf(st.when); return i < 0 ? 99 : i; }; return rank(a.st) - rank(b.st) || a.k - b.k; });
    const removed = (d.steps || []).length - steps.length;
    x += `<div class="${fl(o.flash, 'dir_' + id)}" id="dir_${id}"><div class="dirhead"><h3>3.${i + 1} ${esc(d.title)}</h3>${i === 0 && P.length > 1 ? '<span class="dirtag">Главное</span>' : ''}</div>`;
    x += '<table class="kv">'
      + `<tr><th>Навык</th><td>${esc(d.skill_label)}</td></tr>`
      + `<tr><th>Основание</th><td>${esc(String(d.basis).replace(/\.$/, ''))} (см. ${ref[id]}).</td></tr>`
      + (d.strength_basis ? `<tr><th>Опора на сильное</th><td>${esc(d.strength_basis)}</td></tr>` : '')
      + (d.other_approach ? `<tr><th>Другой подход</th><td>${esc(d.other_approach)}</td></tr>` : '')
      + `<tr><th>Рабочий результат</th><td>${esc(d.goal)}</td></tr>`
      + [['learning_goal','Чему учиться'],['selection_reason','Почему этот фокус'],['first_step_trigger','Первая проба'],['feedback_plan','Обратная связь'],['review_plan','Разбор и сверка']].filter(([k]) => d[k]).map(([k,label]) => `<tr><th>${label}</th><td>${esc(d[k])}</td></tr>`).join('')
      + (Number.isFinite(d.weekly_minutes) ? `<tr><th>Дополнительное время</th><td>Около ${d.weekly_minutes} мин в неделю на практику и разбор</td></tr>` : '')
      + `<tr class="det"><th>Ключевой сдвиг</th><td>${esc(d.shift)}</td></tr>`
      + `<tr><th>На рабочем месте</th><td><ul class="wsteps">${steps.map(({ st, k }) => stepLi(s, d, st, k, o)).join('')}</ul>`
      + (draft && removed ? `<p class="rmline">Убрано шагов: ${removed}. Вернуть можно через историю версий.</p>` : '')
      + (draft ? `<div class="addtask own"><input type="text" data-ownin="${id}" value="${esc(id === s.selected?.[0] ? o.actionDraft || '' : '')}" aria-label="Своё действие" placeholder="Своё действие, например: обсудить формат отчёта в декабре"><button class="btn ghost sm" data-ownadd="${id}">Добавить</button></div>` : '')
      + '</td></tr>'
      + `<tr class="det"><th>Выход из зоны комфорта</th><td>${esc(d.comfort)}</td></tr>`
      + `<tr><th>Критерии достижения</th><td><ul>${(d.criteria || []).map(c => `<li>${esc(c)}</li>`).join('')}</ul></td></tr>`
      + `<tr><th>Риски и поддержка</th><td class="rk"><p><b>Риск:</b> ${esc(d.risk)}</p><p><b>Управление:</b> ${esc(d.control)}</p><p><b>Поддержка:</b> ${esc(d.if_rollback)}</p></td></tr>`
      + '</table>';
    if (draft) {
      x += `<p class="det"><button class="ask-t" data-askdir="${id}">Попросить тьютора поправить это направление</button>`
        + (P.length > 1 ? ` <button class="link" data-defer="${id}">Перенести на следующий квартал</button>` : '') + '</p>';
    }
    x += '</div>';
  });
  const g = s.answers.goal?.type;
  if ((g === 'compare' || g === 'search') && s.answers.time !== '0') {
    const e = EXPL[g];
    x += `<div id="dir_ex"><div class="dirhead"><h3>3.${P.length + 1} ${esc(e.title)}</h3></div><table class="kv"><tr><th>Зачем</th><td>${esc(e.why)}</td></tr><tr><th>Цель</th><td>${esc(e.goal)}</td></tr><tr><th>На рабочем месте</th><td><ul>${e.work.map((t, i) => `<li><span class="when2">${esc(s.quarter.months[i + 1] || '')}</span>${esc(t)}</li>`).join('')}</ul></td></tr></table></div>`;
  }
  return x;
}

// ---------------------------------------------------------------- документ целиком

export function planHTML(s, o = {}) {
  const draft = o.mode === 'draft';
  const P = (s.selected || []).filter(id => dir(s, id));
  const main = dir(s, P[0]);
  const g = s.answers.goal || {};
  const materials = s.materials || [];
  const readable = materials.filter(m => m.status !== 'unreadable');
  let x = `<div class="ipr${draft ? ' draft' : ''}${s.compact ? ' compact' : ''}">`;
  x += `<div class="kick"><span>Индивидуальный план развития</span><span${draft ? ' style="color:var(--lt)"' : ''}>${draft ? 'Черновик' : o.manager ? 'Версия для руководителя' : 'Конфиденциально'}</span></div><h1>${esc(s.profile.name || 'Сотрудник')}</h1>`;
  x += `<p class="sub">${esc(s.profile.role)} · период: год, шаги расписаны на ${esc(listRu(s.quarter.months.map(low)))}</p>`;
  x += `<p class="sub">Собран из: ${esc(listRu([...new Set(readable.map(m => low(TYPE_LABEL[m.type] || 'документ')))]) || 'рассказа о работе')}</p><div class="conf">Конфиденциальный документ</div>`;
  x += mainHTML(s, o);
  if (draft) x += '<div class="toc"><a href="#s1"><span>01</span>Контекст</a><a href="#s2"><span>02</span>Зоны роста</a><a href="#s3"><span>03</span>Направления</a><a href="#s4"><span>04</span>Обучение</a><a href="#s5"><span>05</span>Точки контроля</a><a href="#s6"><span>06</span>Согласование</a></div>';
  x += `<details class="about det"${draft ? '' : ' open'}><summary>О плане и как его читать</summary>`
    + '<p>Этот документ подготовлен искусственным интеллектом с опорой на экспертизу и базу знаний ЭКОПСИ. Относись к нему как к источнику идей: оставь то, что откликается, и доработай под себя. Последнее слово за тобой и твоим руководителем.</p>'
    + '<p>План принадлежит тебе: его задача поддержать твою работу, а не оценить тебя. Развитие идёт неровно, откаты нормальны.</p></details>';

  // 1. Контекст
  const strengths = strengthsOf(s);
  x += `<h2 id="s1"><span class="sn">01</span>Контекст развития</h2><div class="${fl(o.flash, 'ctx')}">`;
  x += `<p>${(s.tasks || []).length ? `В этом квартале у тебя ${esc(listRu(s.tasks.map(t => low(t.title))))}. ` : ''}План строится вокруг того, что сейчас важнее всего для работы.</p>`;
  if (strengths.length) {
    const peers = strengths.filter(l => l.level !== 'self'), self = strengths.filter(l => l.level === 'self');
    const li = l => `<li><span class="sc">${esc(l.topic)}.</span> ${esc(l.summary)}</li>`;
    x += '<h4>Сильные стороны, на которые опирается план</h4>';
    if (peers.length) x += `${self.length ? '<p class="sh2">По оценкам коллег</p>' : ''}<ul>${peers.map(li).join('')}</ul>`;
    if (self.length) x += `<p class="sh2">${SELF_NOTE}</p><ul>${self.map(li).join('')}</ul>`;
  }
  const goalRow = g.type === 'own' && g.hidden
    ? (o.manager ? '' : `<tr><th>Твои ожидания</th><td>${esc(g.text || 'Цель не записана')} <span class="owntag">руководитель не увидит</span></td></tr>`)
    : `<tr><th>Твои ожидания</th><td>${esc(goalShort(g))}</td></tr>`;
  x += `<table class="kv">${goalRow}${s.manager_inputs?.expectations ? `<tr><th>Ожидания руководителя</th><td>${esc(s.manager_inputs.expectations)} <span class="owntag">вводные руководителя</span></td></tr>` : ''}`
    + `<tr><th>Навыки в плане</th><td>${esc(cap(listRu(P.map(id => low(dir(s, id).skill_label)))))}</td></tr>`
    + (main ? `<tr><th>Ключевой сдвиг</th><td>${esc(main.shift)}</td></tr>` : '') + '</table>';
  const prev = (s.facts || []).filter(f => f.kind === 'prev_goal');
  if (prev.length) {
    x += `<h4>Прошлый план</h4>${s.answers.role_changed ? '<p class="later">Роль сменилась: прошлый план учтён как контекст, без итогов.</p>' : ''}<table class="kv">`
      + prev.map(f => { const st = s.answers.prev?.[f.id] || f.status; return `<tr><th>${esc(f.source_label || f.behavior)}</th><td>${esc(PREV_ST.find(p => p.id === st)?.t || 'Итог не отмечен')}</td></tr>`; }).join('') + '</table>';
  }
  x += '<div class="basis det"><b>На чём построен план</b><ul>' + materials.map(m => `<li>${esc(m.file_name || TYPE_LABEL[m.type])}: ${m.status === 'unreadable' ? `<span class="later">${esc(m.status_reason || 'не удалось прочитать')}</span>` : esc(`${low(TYPE_LABEL[m.type] || 'документ')}${m.period && typeof m.period !== 'object' ? ', ' + m.period : ''}${m.scale && typeof m.scale !== 'object' ? ', шкала ' + m.scale : ''}`)}</li>`).join('') + '</ul></div></div>';

  // 2. Зоны роста
  x += `<h2 id="s2"><span class="sn">02</span>Зоны роста и почему так</h2><div class="${fl(o.flash, 'hyp')}">${zonesHTML(s, o)}</div>`;
  // 3. Направления
  x += `<h2 id="s3"><span class="sn">03</span>Направления развития</h2>${directionsHTML(s, o)}`;
  // 4. Обучение
  x += '<h2 id="s4"><span class="sn">04</span>Обучение и источники</h2>';
  const withBooks = P.map(id => dir(s, id));
  x += '<h4>Книги</h4>' + withBooks.map(d => {
    const st = d.reading_status || {}, editing = s.methodology_version >= 1 && draft;
    const current = d.books || [], hid = esc(d.hypothesis_id);
    const available = BOOK_CATALOG.filter(b => (st.available || []).includes(b.id));
    let html = `<div class="book-group"><p><b>${esc(d.skill_label || d.title)}</b></p><ul>${current.map((b,i) => `<li>${esc(b.t)}. ${esc(b.d)}${editing ? ` <button class="link" data-book-read="${hid}:${i}">Уже читал — предложить другой</button> <button class="link" data-book-remove="${hid}:${i}">Убрать</button>` : ''}</li>`).join('')}</ul>`;
    if (st.practice) html += '<p>Переходим к практике. Выбери рабочий шаг в разделе 03 и проверь, что из прочитанного помогает в деле.</p>';
    else if (!current.length && st.exhausted) html += `<p>${st.offered >= 3 ? 'Мы уже предложили три варианта.' : 'Подборка книг для этой зоны завершена.'} Следующий шаг — применить знакомые идеи в работе. Давай выберем небольшую практику и разберём результат.</p>`;
    if (editing && !st.practice) {
      html += `<div class="book-controls"><p class="later">До трёх вариантов для выбранной зоны. Уже прочитанное больше не предлагаем.</p>`;
      if (!st.exhausted && available.length) html += `<label>Другой подходящий вариант<select data-book-select="${hid}">${available.map(b => `<option value="${esc(b.id)}">${esc(b.t)}</option>`).join('')}</select></label><button class="btn ghost" data-book-add="${hid}">Выбрать вместо текущего</button>`;
      html += `<button class="btn ghost" data-book-practice="${hid}">Перейти к практике</button></div>`;
    }
    return html + '</div>';
  }).join('');
  x += '<h4>Форматы внутреннего обучения</h4><ul><li>Регулярные разборы рабочих случаев с руководителем</li><li>Разговоры с коллегами, у которых этот навык сильный</li></ul><p class="later" style="font-size:13px">На встрече выбери с руководителем подходящие программы и наставников в компании. Вопрос для обсуждения — в разделе 6.</p>';
  // 5. Точки контроля
  const refl = main?.reflection?.length ? main.reflection : ['Что изменилось в этом навыке за квартал?', 'Приведи пример, когда новый подход сработал.', 'Вспомни ситуацию, когда вернулась старая привычка. Что помогло?', 'Что будешь делать иначе в следующем году?'];
  x += '<h2 id="s5"><span class="sn">05</span>Точки контроля: вопросы для саморефлексии</h2><p class="later">Раз в квартал отвечай на эти вопросы. Они постепенно становятся конкретнее.</p><ul>'
    + refl.slice(0, 4).map((q, i) => `<li><b>${QUARTERS[i]}.</b> ${esc(q)}</li>`).join('') + '</ul>';
  if (!o.manager && !o.export && s.methodology_version >= 2) {
    const reviews = P.flatMap(id => (dir(s,id).steps || []).filter(st => !st.removed && st.practice?.review_date).map(st => `<li>${esc(st.practice.review_date)} — ${esc(st.text)}: ${st.practice.review_done ? 'сверка проведена' : 'сверка запланирована'}</li>`));
    x += `<div class="private-review"><h4>Твои ближайшие сверки</h4>${reviews.length ? '<ul>' + reviews.join('') + '</ul>' : '<p>Дату сверки можно указать под каждым шагом.</p>'}</div>`;
  }
  // 6. Согласование
  const Q = s.meeting_questions || [];
  x += '<h2 id="s6"><span class="sn">06</span>Согласование</h2><p>План предстоит обсудить с руководителем. После согласования он станет рабочим документом на год.</p>';
  x += `<div class="${fl(o.flash, 'meet', 'meetbox')}"><h4>Что обсудить на встрече</h4><ol>${Q.map(q => `<li>${esc(q.text)}<small>${esc(q.why === 'Тьютор не знает, какие возможности есть в компании, и не предлагает их сам.' ? 'Выберите доступные в компании программы, наставников и практики для этой цели.' : q.why)}</small></li>`).join('')}</ol></div>`;
  const meeting = s.meeting || { status: 'not_scheduled', date: '', shared_summary: '' };
  const statuses = { not_scheduled: 'Не назначена', scheduled: 'Назначена', completed: 'Проведена' };
  x += `<p><b>Встреча:</b> ${esc(statuses[meeting.status] || statuses.not_scheduled)}${meeting.date ? ' · ' + esc(meeting.date) : ''}</p>`;
  if (meeting.shared_summary) x += `<h4>Сводка для встречи, открытая руководителю</h4><div class="shared-summary">${esc(meeting.shared_summary).replace(/\n/g,'<br>')}</div>`;
  if (!o.manager && !o.export && s.methodology_version >= 2) x += `<div class="meeting-controls"><label>Дата встречи<input type="date" data-meeting-date value="${esc(meeting.date)}"></label><label>Статус<select data-meeting-status>${Object.entries(statuses).map(([v,l]) => `<option value="${v}"${meeting.status === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label>Что из разбора ты хочешь обсудить с руководителем?<textarea data-meeting-summary maxlength="2000">${esc(meeting.shared_summary)}</textarea></label><small>Эта сводка будет видна руководителю в отправленной версии. Личные ответы под шагами автоматически сюда не копируются.</small><button class="btn ghost" data-meeting-save="1">Сохранить встречу и сводку</button><button class="btn ghost" data-hr-download="1">Скачать статус для HR</button><small>HR получит только имя, наличие плана, дату и статус встречи. Сначала сохрани изменения.</small></div>`;
  x += '<div class="sign export-only"><div>Сотрудник / подпись, дата:</div><div>Руководитель / подпись, дата:</div><div>HR-партнёр / подпись, дата:</div></div></div>';
  return x;
}

/** Документ для скачивания: Word открывает HTML с расширением .doc */
export function exportHTML(s, o = {}) {
  const css = 'body{font-family:Arial,sans-serif;font-size:11pt;color:#111;max-width:760px;margin:24px auto;line-height:1.45}h1{font-size:20pt}h2{font-size:14pt;margin-top:22px;border-bottom:1px solid #999}h3{font-size:12pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:6px;vertical-align:top;text-align:left}th{width:28%;background:#f3f3f3}.kick,.toc,.hfoot,.wact,.wmonths,.addtask,.ask-t,.conf,button{display:none}.sn{display:inline-block;margin-right:8px}.hf{display:block;margin:8px 0}.hrow{display:block;margin:8px 0}.hrow>b{display:block;margin-bottom:4px}.book-controls{display:none}.kick2{font-size:14pt;font-weight:bold;margin:16px 0}.kick2 span{display:block;font-size:10pt;font-weight:normal}.mb-t{font-size:13pt;font-weight:bold;margin:12px 0}.qh2{font-weight:bold;margin-top:12px}.src{font-size:9pt;background:#eee;padding:0 4px;margin-right:6px}small{display:block;color:#555}.later{color:#555}';
  const body = planHTML(s, { ...o, mode: 'final', export: true }).replace(/<div class="kick">[\s\S]*?<\/div>/, '').replace(/<div class="kick2">([^<]*)<span>(.*?)<\/span><\/div>/g, '<h2>$1</h2><p>$2</p>').replace(/<div class="qh2">(.*?)<\/div>/g, '<p><b>$1</b></p>').replace(/<div class="mb-t">(.*?)<\/div>/g, '<h3>$1</h3>').replace(/<span class="sn">(.*?)<\/span>/g, '$1. ').replace(/<details[^>]*>/g, '<div>').replace(/<\/details>/g, '</div>').replace(/<summary>/g, '<p><b>').replace(/<\/summary>/g, '</b></p>');
  return `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>ИПР · ${esc(s.profile.name)}</title><style>${css}</style></head><body>${body}</body></html>`;
}

export function methodologyHTML() {
  return `<details class="bdiag methodology"><summary>На чём основан подход</summary>
  <p>Связываем обратную связь с рабочими задачами, предлагаем цель, небольшие пробы, обратную связь и разбор результата. Фокус можно изменить.</p>
  <p>План на год, подробные шаги — на ближайший квартал. После квартала пересмотрите их по результатам практики.</p>
  <p>Подход опирается на исследования постановки целей, обратной связи и переноса обучения в работу. ИПР помогает выбрать фокус развития, спланировать практику и подготовиться к разговору с руководителем или наставником.</p>
  <ul><li><a href="https://doi.org/10.1037/0003-066X.57.9.705" target="_blank" rel="noopener">Locke и Latham, 2002 — постановка целей</a></li>
  <li><a href="https://doi.org/10.1037/0033-2909.119.2.254" target="_blank" rel="noopener">Kluger и DeNisi, 1996 — обратная связь</a></li>
  <li><a href="https://doi.org/10.1177/0149206309352880" target="_blank" rel="noopener">Blume и соавторы, 2010 — перенос обучения в работу</a></li></ul></details>`;
}


export function hrStatusHTML(s) {
  const hr = s.hr_summary || {};
  const status = { not_scheduled: 'Не назначена', scheduled: 'Назначена', completed: 'Проведена' };
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><title>Статус ИПР для HR</title><h1>Статус ИПР</h1><p>Сотрудник: ${esc(hr.name || '')}</p><p>План: ${hr.has_plan ? 'составлен' : 'не завершён'}</p><p>Встреча: ${esc(status[hr.meeting_status] || status.not_scheduled)}</p><p>Дата встречи: ${esc(hr.meeting_date || 'не назначена')}</p></html>`;
}

export function actionReviewHTML(review) {
  if (!review) return '';
  return `<section class="bdiag action-review" role="status"><h3>Проверим связь с зоной развития</h3><p>${esc(review.message)}</p>${review.assessments.map(a => `<div><b>${esc(a.zone)}</b><p>${esc(a.reason)}</p>${a.suggestion ? `<p>Вариант уточнения: ${esc(a.suggestion)}</p>` : ''}<label>Твоё предложение<textarea data-review-action="${a.position}" maxlength="600">${esc(review.ops[a.position].text)}</textarea></label></div>`).join('')}<button class="btn" data-review-retry="1">Проверить уточнённое действие</button><button class="btn ghost" data-review-zone="1">Изменить зону развития</button><button class="link" data-review-dismiss="1">Оставить план как есть</button></section>`;
}
