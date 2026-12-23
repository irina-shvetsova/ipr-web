// Чистая логика нового фронта (макет v10): константы, ответы на пять вопросов, выбор шага,
// раскладка полей направления по пяти блокам. Без DOM, проверяется в Node.

export const esc = x => String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
export const n2 = i => '0' + (i + 1);

export const STAGES = ['Мои данные', 'Уточнения', 'Работа с планом', 'Готовый ИПР'];
export const BLOCKS = ['Зоны развития', 'Практика', 'Обучение', 'Саморефлексия', 'К встрече'];
export const BLOCK_LEADS = [
  'Выбери до трёх зон на квартал. Проверь, подходят ли тебе навыки и ожидаемые результаты.',
  'Проверь действия на каждый месяц. Их можно менять и дополнять.',
  'Выбери, что поможет освоить навык.',
  'Настрой вопросы, которые помогут заметить изменения.',
  'Что важно обсудить с руководителем?',
];
export const NEXT_LABELS = ['К практике', 'К обучению', 'К саморефлексии', 'К вопросам для встречи', 'Собрать итоговый ИПР'];
export const METHOD = [
  'Зона описывает, что хочется изменить в работе. Навык показывает, чему учиться, а результат помогает заметить прогресс к концу квартала.',
  'Действие привязано к реальной задаче. Сначала попробуй новый способ, затем повтори его и сравни результаты.',
  'Выбирай материал под конкретный навык. Применяй один приём за раз, чтобы увидеть эффект.',
  'В конце месяца вспомни конкретный эпизод. Сравни свои действия и результат с тем, что происходило раньше.',
  'Вопросы помогают сверить приоритеты, поддержку и критерии результата с руководителем.',
];
const CHIP_TABLE = [
  [['title', 'shift', 'goal'], ['Сделать конкретнее', 'Предложить другой вариант']],
  [['criteria'], ['Сделать проверяемее', 'Короче']],
  [['selection_reason', 'basis', 'strength_basis'], ['Объяснить подробнее']],
  [['cost_if_nothing', 'other_approach', 'first_step_trigger', 'first_month', 'comfort', 'risk', 'control', 'if_rollback'], ['Сделать конкретнее', 'Короче']],
  [['steps'], ['Упростить действие', 'Уложить в 15 минут']],
  [['learning_goal'], ['Сделать конкретнее', 'Короче']],
  [['reflection'], ['Сделать конкретнее', 'Короче']],
  [['feedback_plan'], ['Предложить другой формат', 'Без наставника']],
  [['review_plan'], ['Сделать конкретнее', 'Короче']],
  [['manager_need'], ['Уточнить поддержку', 'Короче']],
];
/** Кнопки быстрых правок для пункта (tester-feedback F3, E3). item: { base, text } из окна правки */
export function chipsFor(item) {
  const field = item?.base?.op === 'edit_step' ? 'steps' : item?.base?.field;
  const row = CHIP_TABLE.find(([fs]) => fs.includes(field));
  if (!row) return [];
  return row[1].filter(c => c !== 'Без наставника' || /наставник/i.test(String(item.text || '')));
}

/** Прошедшее время сборки «M:SS» (tester-feedback F7) */
export const elapsedText = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const SLOW_BUILD_MS = 5 * 60 * 1000;
/** F8: первая известная причина из build_problems или '' */
export const buildReason = plan => Object.values(plan?.build_problems || {}).flat().find(x => typeof x === 'string' && x.trim()) || '';

/** Сколько зон собрано (F8): { ready, total } */
export function builtCount(plan) {
  const zs = zones(plan);
  return { ready: zs.filter(z => !z.missing && z.direction).length, total: zs.length };
}

// Литература (learning-literature-catalog R15, R19, R20)
export const BOOKS_EXHAUSTED = 'Книги из подборки по этой теме ты уже прочитал(а) или отложил(а). Дальше растёт не чтение, а опыт: пробуй действия из блока «Практика», замечай, что получается, и обсуждай это с руководителем.';
export const BOOKS_NONE = 'По этой теме в каталоге пока нет книг. Главное в этой зоне — практика: пробуй действия из блока «Практика» и обсуждай результат с руководителем.';
/** Состояние блока книг зоны: books | exhausted (R19) | none (R20) | unpicked (R25) */
export function readingOf(d) {
  const books = (d?.books || []).slice(0, 3);
  const state = d?.reading_status?.state || (books.length ? 'books' : 'none');
  return { books, state, rejected: d?.reading_status?.rejected || 0 };
}

export const CHAT_EXAMPLES = [
  'Хочу развивать переговоры с заказчиками, а не управление командой.',
  'Могу заниматься только 30 минут в неделю. Сократи практику.',
  'Замени чтение книги разбором примера с коллегой.',
  'Добавь вопрос о том, как мои действия влияют на команду.',
  'Хочу обсудить с руководителем критерии успеха.',
];

/** Пять вопросов перед планом: [заголовок, подсказка, вариант 1, 2, 3].
 *  questions-and-workload R1, R9: у вопросов 1–4 варианты — подсказки к открытому полю, у вопроса 5 — закрытый выбор */
export const QUESTIONS = [
  ['Куда хочешь расти?', 'Выбери ориентир на ближайший квартал.', 'Расти в своей роли', 'Подготовиться к новой роли', 'Понять, в каком направлении развиваться'],
  ['Какую рабочую ситуацию сейчас важнее всего изменить?', 'Опиши, что происходит и почему тебе важно это изменить. Подсказки помогут начать', 'Мы несколько раз возвращаемся к уже согласованным требованиям…', 'Задачи не доходят до результата в срок…', 'Трудно договориться о приоритетах с коллегами…'],
  ['Что у тебя уже хорошо получается?', 'На эту сильную сторону можно опереться в практике.', 'Структурировать информацию', 'Находить общий язык с людьми', 'Замечать риски заранее'],
  ['Как прошёл прошлый ИПР?', 'Так мы поймём, стоит ли продолжать начатое.', 'Удалось выполнить основную часть', 'Часть действий осталась на потом', 'У меня ещё не было ИПР'],
  ['Сколько времени есть на развитие?', 'Прикинь, сколько времени получится выделять каждую неделю.', 'До 1 часа', '2–3 часа', 'От 4 часов'],
];
export const TIME_IDS = ['1', '3', '5'];
/** У вопроса о времени открытого поля нет: шлюзу нужен бюджет из списка (R4) */
export const hasOwn = i => i !== 4;
export const NEW_ROLE = 1; // «Подготовиться к новой роли» в первом вопросе (tester-feedback F10)
export const ROLE_TEXT_MAX = 500;
/** R5: подсказка «Подготовиться к новой роли» подставляет этот текст, роль пишется после двоеточия */
export const NEW_ROLE_PREFIX = 'Подготовиться к новой роли: ';
const NEW_ROLE_RX = /^\s*Подготовиться к новой роли\s*:\s*/i; // R5: только с двоеточием, иначе свой ответ
/** R6: лимиты ответов 1–4 — лимиты ядра (goal own 300, рабочая ситуация 2000, сильная сторона 80, прошлый ИПР 500) */
export const ANSWER_MAX = [300, 2000, 80, 500];
export const PRIORITY_MAX = 500;
/** R6: maxlength поля по текущему тексту: для «новой роли» 500 знаков после двоеточия */
export const answerMax = (i, text = '') => (i === 0 && NEW_ROLE_RX.test(text) ? NEW_ROLE_PREFIX.length + ROLE_TEXT_MAX : ANSWER_MAX[i]);
/** R6: счётчик «N / лимит», когда до лимита 20% или меньше */
export const answerCounter = (i, text = '') => { const max = answerMax(i, text), n = String(text).length; return max - n <= max * 0.2 ? `${n} / ${max}` : ''; };
/** R2: текст, который подсказка j подставляет в поле вопроса i (без многоточия в конце) */
export const hintText = (i, j) => (i === 0 && j === NEW_ROLE ? NEW_ROLE_PREFIX : QUESTIONS[i][j + 2].replace(/…$/, ''));
/** R2: подтверждать замену — в поле свой текст, а не одна из подсказок */
export const replaceNeedsConfirm = (i, text) => {
  const t = String(text || '').trim();
  return Boolean(t) && ![0, 1, 2].some(j => hintText(i, j).trim() === t);
};
export const ANSWER_KEYS = ['goal', 'priority', 'strengths', 'prev_summary', 'time'];

export const ROLES = ['Руководитель группы', 'Руководитель отдела', 'Эксперт', 'Менеджер проекта'];
export const ROLE_TASKS = {
  'Руководитель группы': ['Квартальная отчётность', 'Проверка работы команды', 'Согласования с дирекцией', 'Запуск нового направления', 'Найм в команду', 'Развитие команды'],
  'Руководитель отдела': ['Согласования с дирекцией', 'Запуск нового направления', 'Найм в команду', 'Развитие команды', 'Квартальная отчётность'],
  'Эксперт': ['Экспертиза по проектам', 'Методология и стандарты', 'Обучение коллег', 'Запуск нового направления', 'Согласования с дирекцией'],
  'Менеджер проекта': ['Сроки проекта', 'Работа с заказчиком', 'Запуск нового направления', 'Квартальная отчётность', 'Развитие команды'],
};
export const GENERIC_TASKS = ['Квартальная отчётность', 'Запуск нового направления', 'Согласования с дирекцией', 'Развитие команды', 'Обучение коллег'];

export function roleKey(role) {
  const r = String(role || '').trim();
  if (ROLES.includes(r)) return r;
  if (/руковод.*отдел/i.test(r)) return 'Руководитель отдела';
  if (/руковод/i.test(r)) return 'Руководитель группы';
  if (/эксперт|аналитик|специалист/i.test(r)) return 'Эксперт';
  if (/проект/i.test(r)) return 'Менеджер проекта';
  return null;
}
export const taskSuggestions = (role, tasks = []) => [...new Set([...(roleKey(role) ? ROLE_TASKS[roleKey(role)] : GENERIC_TASKS), ...tasks])];

/** Тип документа по имени: отчёт 360 или другой */
export const guessKind = name => (/360|триста[ _-]*шестьдесят/i.test(String(name)) ? '360' : 'other');

// ---------------------------------------------------------------- материалы после сборки (materials-after-build)

/** R1, R2: открыть окно «Пересобрать план?» после «Мои данные». sent: { file, note, profile, deleted } — что ушло на шлюз; status — после reloadPlan */
export const askRebuild = (sent, status, demo = false) => !demo && status === 'materials_changed' && Boolean(sent && (sent.file || sent.note || sent.profile || sent.deleted));
/** R3, R7, R8: первая строка окна */
export const rebuildLead = sent => (sent?.file ? 'Файл сохранён.' : sent ? 'Данные сохранены.' : 'Данные изменились.');
export const REBUILD_TEXT = 'Чтобы план это учёл, его нужно пересобрать. Пересборка начнётся с уточняющих вопросов, ручные правки в новый план не перенесутся. Текущая версия останется в «Истории версий».';
/** R8: ответ чата, пока план не учёл изменения */
export const CHAT_CHANGED = 'Данные изменились, и план их ещё не учёл. Сначала пересобери план, потом правь его.';
/** R19: ответ чата после уточнения, которое план ещё не учёл */
export const NOTE_CHANGED = 'Уточнение сохранено в «Мои данные». Чтобы план его учёл, его нужно пересобрать.';
/** R8, R19, R20: текст и кнопка, открывающая окно «Пересобрать план?» */
export const rebuildAskHTML = text => `${esc(text)}<br><button type=button class=plus data-act="rebuild-ask">Пересобрать план</button>`;
/** R13, R17: напомнить о файле на шаге 1 — файлов нет и напоминание ещё не показывалось */
export const askFile = d => !(d?.files || []).length && !d?.fileAsked;
/** R11: type_hint по выбранному типу */
export const typeHint = kind => (kind === '360' ? '360' : 'other');

/** Текст ответа на вопрос i: у вопросов 1–4 — текст поля (own[i]), у вопроса 5 — выбранный вариант */
export function answerText(i, choice, own) {
  if (hasOwn(i)) return String(own[i] || '').trim();
  return choice[i] >= 0 ? QUESTIONS[i][choice[i] + 2] : '';
}
/** R5: новая роль без описания */
const emptyNewRole = text => NEW_ROLE_RX.test(text) && !text.replace(NEW_ROLE_RX, '').trim();
export const answered = (i, choice, own) => Boolean(answerText(i, choice, own)) && !(i === 0 && emptyNewRole(answerText(0, choice, own)));
/** R3, R5, E5: текст ошибки, если ответ не принят */
export const answerError = (i, choice, own) => (i === 0 && emptyNewRole(answerText(0, choice, own)) ? 'Опиши роль хотя бы одной фразой' : i === 4 ? 'Выбери вариант' : 'Напиши ответ или выбери подсказку');

/** R5: ответ на первый вопрос → goal для ядра */
export function goalOf(text) {
  const t = String(text || '').trim();
  if (t === QUESTIONS[0][2]) return { type: 'role' };
  if (t === QUESTIONS[0][4]) return { type: 'search' };
  if (NEW_ROLE_RX.test(t)) return { type: 'new_role', text: t.replace(NEW_ROLE_RX, '').trim().slice(0, ROLE_TEXT_MAX) };
  return { type: 'own', text: t.slice(0, ANSWER_MAX[0]) };
}

/** Ответы на пять вопросов в формате POST /plans (R13). R11: ответ на вопрос 2 — первые 500 знаков в priority */
export function answersBody(choice, own) {
  const out = {};
  if (answered(0, choice, own)) out.goal = goalOf(answerText(0, choice, own));
  if (answered(1, choice, own)) out.priority = answerText(1, choice, own).slice(0, PRIORITY_MAX);
  if (answered(2, choice, own)) out.strengths = { selected: [], own: [answerText(2, choice, own).slice(0, ANSWER_MAX[2])] };
  if (answered(3, choice, own)) out.prev_summary = answerText(3, choice, own).slice(0, ANSWER_MAX[3]);
  if (answered(4, choice, own)) out.time = TIME_IDS[choice[4]];
  return out;
}
/** Значение одного ответа для PUT /plans/{id}/answers/{key} */
export const answerValue = (i, choice, own) => answersBody(choice, own)[ANSWER_KEYS[i]];
/** R11, R12: рабочая ситуация — ответ на вопрос 2 */
export const storyOf = d => answerText(1, d.choice || [], d.own || []);

/** questions-and-workload R28: «Твоя рабочая задача» не дублирует рабочую ситуацию */
export function showPriority(plan) {
  const pr = String(plan?.answers?.priority || '').trim();
  return Boolean(pr) && !String(plan?.development_request || '').trim().startsWith(pr);
}

/** Обратно: ответы плана → тексты полей (R8). devRequest — рабочая ситуация плана (R12, E2, E3) */
export function choicesFromAnswers(answers = {}, devRequest = '') {
  const choice = Array(5).fill(-1), own = Array(5).fill('');
  const g = answers.goal;
  if (g?.type === 'role') own[0] = QUESTIONS[0][2];
  else if (g?.type === 'search') own[0] = QUESTIONS[0][4];
  else if (g?.type === 'new_role') own[0] = NEW_ROLE_PREFIX + (g.text || '');
  else if (g?.type === 'own' || g?.type === 'compare') own[0] = g.text || '';
  own[1] = String(devRequest || '').trim();
  own[2] = answers.strengths?.own?.[0] || '';
  own[3] = answers.prev_summary || '';
  if (TIME_IDS.includes(answers.time)) choice[4] = TIME_IDS.indexOf(answers.time);
  return { choice, own };
}

/** R7, E1: черновик старого вида (выбор варианта + свой текст, рабочая ситуация на шаге 1) → тексты полей */
export const DRAFT_V = 2;
export function migrateDraft(d) {
  if (!d || d.v === DRAFT_V) return d;
  const choice = [...(d.choice || Array(5).fill(-1))], old = [...(d.own || Array(5).fill(''))];
  const own = Array(5).fill('');
  for (let i = 0; i < 4; i++) {
    const c = choice[i];
    if (i === 0 && c === NEW_ROLE) own[0] = NEW_ROLE_PREFIX + String(old[0] || '').trim();
    else if (c === 3) own[i] = String(old[i] || '').trim(); // прежний «Свой вариант»
    else if (c >= 0) own[i] = (i === 1 ? OLD_PRIORITY : QUESTIONS[i])[c + 2] || '';
    choice[i] = -1;
  }
  if (String(d.story || '').trim()) own[1] = String(d.story).trim(); // E1
  return { ...d, choice, own, story: own[1], v: DRAFT_V };
}
/** Варианты прежнего вопроса 2 — для переноса старых черновиков (E1) */
const OLD_PRIORITY = ['', '', 'Доводить задачи до результата в срок', 'Договариваться о приоритетах с коллегами', 'Передать часть задач команде'];

/** Тело POST /plans из данных шага 1 и ответов шага 2 (R11: story — ответ на вопрос 2) */
export function createBody(d) {
  return {
    profile: { name: String(d.name || '').trim(), role: String(d.role || '').trim() },
    tasks: (d.tasks || []).map(t => String(t).trim()).filter(Boolean),
    story: storyOf(d),
    answers: answersBody(d.choice, d.own),
  };
}

/** Шаг, на который попадает открытый план (R3). job — активная задача сборки, если есть */
export function stepFor(plan, job = null) {
  if (job && ['queued', 'running', 'failed'].includes(job.status)) return 'build';
  const st = plan?.build_status;
  if (st === 'needs_clarification' || st === 'needs_more_evidence') return 'clarify';
  if (['ready', 'partial', 'materials_changed'].includes(st)) return 'work';
  return 'build';
}

// ---------------------------------------------------------------- зоны и блоки

const hasText = v => typeof v === 'string' ? v.trim().length > 0 : Array.isArray(v) ? v.some(x => String(x ?? '').trim()) : v != null && v !== false;
export const hypothesisOf = (plan, hid) => (plan?.hypotheses || []).find(h => h.id === hid) || null;
export const directionOf = (plan, hid) => (plan?.directions || []).find(d => d.hypothesis_id === hid) || null;

/** Зоны плана в порядке selected. missing — направление не достроено */
export function zones(plan) {
  const missing = new Set(plan?.missing_directions || []);
  return (plan?.selected || []).map(hid => {
    const direction = directionOf(plan, hid);
    return { hid, hypothesis: hypothesisOf(plan, hid), direction, missing: missing.has(hid) || !direction };
  });
}
export const zoneTitle = z => z.direction?.title || z.hypothesis?.topic || 'Зона';

/** Невыбранные гипотезы для окна «Добавить/Заменить зону» (R27) */
export function zoneOptions(plan) {
  const sel = new Set(plan?.selected || []);
  return (plan?.ranking || []).filter(r => !sel.has(r.hypothesis_id)).map(r => {
    const h = hypothesisOf(plan, r.hypothesis_id);
    return { hid: r.hypothesis_id, topic: h?.topic || r.hypothesis_id, reason: (r.reasons || [])[0] || h?.statement || '' };
  });
}

const F = (label, field, d, extra = {}) => ({ kind: 'field', label, field, value: d?.[field], editable: true, ...extra });
const L = (label, field, d) => ({ kind: 'list', label, field, value: d?.[field], editable: true });

/**
 * Пункты блока k для зоны (R24). Пустые и null поля не попадают.
 * kind: field (edit_field), list (set_list), steps (группы шагов), book, readonly
 */
export function blockItems(plan, zone, k) {
  const d = zone.direction;
  if (!d) return [];
  let items = [];
  if (k === 0) {
    items = [
      F('Зона развития', 'title', d, { big: true, sub: d.skill_label || null, also: ['skill_label'] }),
      F('Почему эта зона', 'selection_reason', d),
      F('Что видно в материалах', 'basis', d),
      F('Ключевой сдвиг', 'shift', d),
      F('Результат к концу квартала', 'goal', d),
      L('Признаки, что получилось', 'criteria', d),
      F('Если ничего не менять', 'cost_if_nothing', d),
      F('На что опереться', 'strength_basis', d),
      F('В этот раз иначе', 'other_approach', d),
    ];
  } else if (k === 1) {
    items = [
      F('Ситуация для практики', 'first_step_trigger', d),
      L('Как начать: первые недели', 'first_month', d),
      ...stepGroups(d).map(g => ({ kind: 'steps', label: g.when, field: 'steps', value: g.steps })),
      F('Что будет непривычно', 'comfort', d, { group: 'Подводные камни' }),
      F('Когда захочется откатиться', 'risk', d, { group: 'Подводные камни' }),
      F('Как это предупредить', 'control', d, { group: 'Подводные камни' }),
      F('Если откат случился', 'if_rollback', d, { group: 'Подводные камни' }),
    ];
  } else if (k === 2) {
    items = [
      F('Чему учусь', 'learning_goal', d),
      { kind: 'books', label: 'Литература', field: 'books', value: readingOf(d) },
    ];
  } else if (k === 3) {
    items = [L('Вопросы для саморефлексии', 'reflection', d), F('У кого спросить обратную связь', 'feedback_plan', d), F('Когда сверяться', 'review_plan', d)];
  } else if (k === 4) {
    items = [F(supportTitle(d), 'manager_need', d)];
  }
  return items.filter(it => hasText(it.value));
}

/** Шаги направления по срокам, без удалённых; index — номер шага в d.steps для операций */
export function stepGroups(d) {
  const groups = [];
  (d?.steps || []).forEach((st, index) => {
    if (st.removed) return;
    let g = groups.find(x => x.when === st.when);
    if (!g) groups.push(g = { when: st.when || 'Срок обсудить', steps: [] });
    g.steps.push({ index, text: st.text, minutes: st.estimated_minutes ?? null });
  });
  return groups;
}
export const liveSteps = d => (d?.steps || []).filter(s => !s.removed).length;

/** Раздел «На чём основано» для зоны: гипотеза, опоры с именем материала, альтернатива, связи */
export function evidence(plan, zone) {
  const h = zone.hypothesis;
  if (!h) return null;
  const mats = new Map((plan.materials || []).map(m => [m.id, m.file_name]));
  const facts = new Map((plan.facts || []).map(f => [f.id, f]));
  const supports = (h.supports || []).map(s => {
    const f = facts.get(s.fact_id);
    const text = s.text || f?.quote || f?.behavior || '';
    return { text, source: mats.get(String(s.fact_id || '').split('.')[0]) || '' };
  }).filter(s => s.text);
  const links = (h.link_ids || []).map(id => (plan.links || []).find(l => l.id === id)).filter(Boolean).map(l => l.summary).filter(Boolean);
  const out = { statement: h.statement || '', supports, alternative: h.alternative || '', links };
  return hasText(out.statement) || supports.length || links.length || hasText(out.alternative) ? out : null;
}

// ---------------------------------------------------------------- у кого просить поддержку (support-role)

/** R1: ключ, подпись, родительный падеж */
export const SUPPORT_ROLES = [
  ['manager', 'Руководитель', 'руководителя'],
  ['project_lead', 'Руководитель проекта', 'руководителя проекта'],
  ['account', 'Аккаунт-менеджер проекта', 'аккаунт-менеджера проекта'],
  ['mentor', 'Наставник', 'наставника'],
];
const roleRow = d => SUPPORT_ROLES.find(r => r[0] === d?.support_role) || SUPPORT_ROLES[0];
/** E1, E2: без поля или с неизвестным значением — руководитель */
export const supportRole = d => roleRow(d)[0];
/** R8: заголовок раздела зоны и подпись поля manager_need */
export const supportTitle = d => `Что нужно от ${roleRow(d)[2]}`;
/** R6, E3, E5: просьбы выбранных зон не к руководителю, в порядке зон */
export const otherSupport = plan => zones(plan).filter(z => !z.missing && supportRole(z.direction) !== 'manager' && hasText(z.direction.manager_need))
  .map(z => ({ role: roleRow(z.direction)[1], text: z.direction.manager_need, why: `Нужно для направления «${zoneTitle(z)}».` }));

/** Общие пункты блока «К встрече»: вопросы шлюза, просьбы к другим ролям и наблюдения, которые стоит проверить */
export function meetingExtras(plan) {
  return {
    questions: (plan?.meeting_questions || []).filter(q => hasText(q.text)).map(q => ({ text: q.text, why: q.why || '' })),
    others: otherSupport(plan),
    guesses: (plan?.guesses || []).filter(g => hasText(g.text)).map(g => ({ text: g.text, missing: g.missing || '' })),
  };
}

/** Бюджет в неделю по ответу о времени — как timeBudget в core */
export const TIME_BUDGET = { '0': 15, '1': 60, '3': 120, '5': 240 };
/** questions-and-workload R14: уровень по P, U (на действия) и B (весь бюджет) — как workloadLevel в core */
export const loadLevel = (peak, usable, full) => (peak > full ? 'over' : peak > usable ? 'reserve' : 'ok');
/** Нагрузка плана: peak — P, budget — U, full — B, level — R14; null, если нагрузка неизвестна */
export function workloadLine(plan) {
  const w = plan?.workload;
  if (!w || !Number.isFinite(w.usable_budget_minutes)) return null;
  const peak = w.weekly_peak_minutes || 0, budget = w.usable_budget_minutes;
  const full = Number.isFinite(w.budget_minutes) ? w.budget_minutes : TIME_BUDGET[plan?.answers?.time] ?? Math.round(budget / 0.8);
  const level = loadLevel(peak, budget, full);
  return { peak, budget, full, level, over: level === 'over', complete: w.complete !== false };
}
/** R15: строка нагрузки в блоке «Практика» */
export function workloadText(w) {
  if (w.level === 'over') return `Практика — до ${w.peak} мин в неделю, а у тебя ${w.full}. Сократи действия, убери зону или выбери больше времени`;
  if (w.level === 'reserve') return `Практика — до ${w.peak} мин в неделю из ${w.full}. Запаса на срывы почти не осталось, лучше сократить действия`;
  return `Практика — до ${w.peak} мин в самую загруженную неделю из ${w.full}. Остальное — запас на срывы`;
}
/** R16: вторая строка полосы нагрузки в документе */
export const loadBarNote = w => (w.level === 'over' ? 'План не помещается в твоё время: сократи действия, убери зону или выбери больше времени' : w.level === 'reserve' ? 'Запаса на срывы почти не осталось' : '');
/** R19: строка рядом со счётчиком зон при переборе */
export const overZonesText = w => (w?.complete && w.level === 'over' ? `План не помещается в твоё время: ${w.peak} мин из ${w.full}` : '');
/** R20: прогноз в окне «Добавить зону»: F = P + ⌈U / (N + 1)⌉. null — нагрузка неизвестна (E6) */
export function zoneForecast(plan, count) {
  const w = workloadLine(plan);
  if (!w || !w.complete) return null;
  const f = w.peak + Math.ceil(w.budget / (count + 1));
  return { peak: w.peak, f, full: w.full, over: f > w.full, text: `Сейчас практика — до ${w.peak} мин в неделю. С новой зоной станет около ${f} мин, у тебя ${w.full}` };
}
/** R21: текст окна пересчёта при добавлении зоны */
export const REBALANCE_TITLE = 'План не поместится в твоё время';
const REBALANCE_TAIL = 'Чтобы уложиться, ИИ заново соберёт действия всех зон. Ручные правки в действиях пропадут, текущая версия останется в „Истории версий“';
export const rebalanceZoneText = fc => `С новой зоной практика займёт около ${fc.f} мин в неделю, а у тебя ${fc.full}. ${REBALANCE_TAIL}`;
/** R22: окно пересчёта при уменьшении времени. from, to — индексы вариантов вопроса 5; null — окно не нужно (E8) */
export function timeRebalance(plan, from, to) {
  if (!(from >= 0 && to >= 0 && to < from)) return null;
  const w = workloadLine(plan);
  const full = TIME_BUDGET[TIME_IDS[to]];
  if (!w || !w.complete || w.peak <= full) return null;
  return { full, peak: w.peak, text: `С новым временем у тебя ${full} мин в неделю, а практика занимает ${w.peak}. ${REBALANCE_TAIL}` };
}
export const DEMO_NO_REBALANCE = 'В демо пересчёт недоступен';

// ---------------------------------------------------------------- tester-feedback R21–R24: рекомендация по времени

/** R21: рекомендованное число зон по ответу о времени — та же таблица, что TIME_OPTIONS в core; нет ответа — null (E9) */
const TIME_ZONES = { '1': 1, '3': 2, '5': 3, '0': 1 };
export const recommendedZones = plan => TIME_ZONES[plan?.answers?.time] ?? null;
const plural = (n, one, few, many) => { const a = n % 100, b = n % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many; };
export const zonesWord = n => plural(n, 'зона', 'зоны', 'зон');
const CHECK = 'Проверь, подходят ли тебе навыки и ожидаемые результаты.';
/** R22: подзаголовок блока «Зоны развития» */
export function zonesLead(plan) {
  const t = plan?.answers?.time, n = recommendedZones(plan);
  if (t === '1' || t === '3') return `С твоим временем (${QUESTIONS[4][2 + TIME_IDS.indexOf(t)].toLowerCase()} в неделю) лучше ${n} ${zonesWord(n)}. ${CHECK}`;
  if (t === '0') return `Сейчас у тебя мало времени на развитие: лучше 1 зона. ${CHECK}`;
  return BLOCK_LEADS[0];
}
/** R23: счётчик зон и предупреждение, если зон больше рекомендованного */
export function zonesCounter(plan, count) {
  const n = recommendedZones(plan);
  if (n == null) return { text: `${count} из 3 зон`, warn: '' };
  return { text: `${count} ${zonesWord(count)} · рекомендуем ${n}`, warn: count > n ? 'Зон больше, чем помещается в твоё время: действия придётся сокращать' : '' };
}
// ---------------------------------------------------------------- tester-feedback R7: просьбы про зоны в демо (как в core tutor.js)

const ZONE_WORD = /(?:^|[^а-яё])зон[уы](?![а-яё])/i;
const ZONE_VERB = /(добав|замен|убер|убра|удал)[а-яё]*[\s,]+(?:(?!(?:в|во|для|из|по|к|на|у|с|со|рамках|шаг[а-яё]*|действи[а-яё]*|пункт[а-яё]*)[\s,])[а-яё]+[\s,]+){0,3}зон[уы](?![а-яё])/i;
const ASK_PREFIX = /^Зона «[^»]*»(?:, блок «[^»]*»)?(?:, пункт «[^»]*»)?: /; // префикс, который дописывает фронт
const afterText = (t, rx, zoneWord) => {
  const m = t.match(rx);
  const rest = m ? t.slice(m.index + m[0].length) : '';
  return (zoneWord ? rest.replace(/^\s*развити[а-яё]*/i, '') : rest).replace(/^[\s\-–—:,.]+/, '').replace(/^(про|о|об|по|на)\s+/i, '').replace(/[\s.!?]+$/, '').trim().slice(0, 300);
};
export function zoneAsk(message) {
  const t = String(message || '').replace(ASK_PREFIX, '');
  const v = t.match(ZONE_VERB)?.[1]?.toLowerCase();
  if (!v) return null;
  if (v === 'замен') return { intent: 'zone_replace', text: afterText(t, /(?:^|\s)(?:на|про)\s+/i) };
  if (v !== 'добав') return { intent: 'zone_remove', text: '' };
  return { intent: 'zone_add', text: afterText(t, ZONE_WORD, true) };
}
/** Ответ на просьбу про зону: { reply, ui_action? } — тексты R3–R5 */
export function zoneReply(plan, ask, hid = null) {
  const zs = zones(plan);
  const q = x => (/[«»"]/.test(x) ? x : `«${x}»`);
  const names = zs.map(z => q(zoneTitle(z)));
  const list = names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} или ${names.at(-1)}`;
  const z = hid ? zs.find(x => x.hid === hid) : null;
  const filled = ask.text ? ' Я подставил твой текст, проверь его' : '';
  if (ask.intent === 'zone_add') {
    if (zs.length < 3) return { reply: `Добавить зону можно в окне выбора зон.${filled}`, ui_action: { kind: 'zone_add', text: ask.text } };
    if (z) return { reply: 'В плане уже три зоны. Замени одну из них', ui_action: { kind: 'zone_replace', text: ask.text, hid: z.hid } };
    return { reply: `В плане уже три зоны. Замени одну из них. Какую зону заменить: ${list}?` };
  }
  if (!z) return { reply: `Какую зону ${ask.intent === 'zone_replace' ? 'заменить' : 'убрать'}: ${list}?` };
  if (ask.intent === 'zone_replace') return { reply: `Заменить зону ${q(zoneTitle(z))} можно в окне выбора зон.${filled}`, ui_action: { kind: 'zone_replace', text: ask.text, hid: z.hid } };
  if (zs.length <= 1) return { reply: 'В плане одна зона, её нельзя убрать. Её можно заменить в окне выбора зон' };
  return { reply: `Убрать зону ${q(zoneTitle(z))} можно в окне подтверждения`, ui_action: { kind: 'zone_remove', hid: z.hid } };
}
/** R6: подпись кнопки под ответом чата */
export const UI_ACTION_LABELS = { zone_add: 'Добавить зону →', zone_replace: 'Заменить зону →', zone_remove: 'Убрать зону →' };
/** R16: подтверждение удаления действия: срок шага как есть, со строчной буквы («на январь», «на каждую неделю») */
export const removeStepQuestion = when => `Действие на ${String(when || '').toLowerCase()} исчезнет из плана. Удалить?`;

/** Тексты пунктов блока для сравнения «до/после» правки тьютора */
export function blockTexts(plan, hid, k) {
  const z = zones(plan).find(x => x.hid === hid);
  if (!z) return [];
  return blockItems(plan, z, k).flatMap(it => {
    if (it.kind === 'steps') return it.value.map(s => ({ key: `step:${s.index}`, label: `${it.label}: действие`, text: s.text, op: { op: 'edit_step', hypothesis_id: hid, index: s.index } }));
    if (it.kind === 'list') return [{ key: it.field, label: it.label, text: it.value.join('\n'), op: { op: 'set_list', hypothesis_id: hid, field: it.field }, list: true }];
    if (it.kind === 'field') return [{ key: it.field, label: it.label, text: it.value, op: { op: 'edit_field', hypothesis_id: hid, field: it.field } }];
    if (it.kind === 'books') return [{ key: 'books', label: it.label, text: it.value.books.map(b => b.t).join('\n'), readonly: true }];
    return [];
  });
}
/** Что изменилось в блоке зоны между двумя версиями плана */
export function changedTexts(before, after, hid, k) {
  const old = new Map(blockTexts(before, hid, k).map(x => [x.key, x.text]));
  return blockTexts(after, hid, k).filter(x => old.get(x.key) !== x.text).map(x => ({ ...x, before: old.get(x.key) ?? '' }));
}
/** Операция ручной правки пункта: поле, шаг или список (по строкам) */
export function editOp(base, text) {
  if (base.op === 'set_list') return { ...base, items: String(text).split('\n').map(s => s.trim()).filter(Boolean) };
  return { ...base, text: String(text).trim() };
}

/** Сводка для «Готового ИПР» (R33) */
export function summary(plan) {
  const a = plan?.answers || {};
  const goal = a.goal?.type === 'role' ? QUESTIONS[0][2] : a.goal?.type === 'search' ? QUESTIONS[0][4] : a.goal?.type === 'compare' ? 'Выбрать из вариантов роста' : a.goal?.type === 'new_role' ? `${QUESTIONS[0][3]}: ${a.goal.text || ''}` : a.goal?.text || '';
  const time = TIME_IDS.includes(a.time) ? QUESTIONS[4][2 + TIME_IDS.indexOf(a.time)] : '';
  return [
    ['Задачи квартала', (plan?.tasks || []).map(t => t.title).join(', ')],
    ['Цель', goal],
    ['Задача', a.priority || ''],
    ['Сильная сторона', (a.strengths?.own || []).join(', ')],
    ['Время в неделю', time],
  ].filter(([, v]) => hasText(v));
}

/** Текст отказа проверки правки: общая фраза, затем причина и совет модели по каждой непрошедшей правке */
/** Текст отказа проверки связи действия с зоной (tester-feedback F2, E2): без служебных статусов */
export function reviewText(review) {
  if (!review) return '';
  const as = (review.assessments || []).filter(a => a.status !== 'aligned');
  const strip = t => String(t || '').trim().replace(/[.\s]+$/, '');
  const notes = as.map(a => {
    if (a.status === 'different_zone') return `Это действие развивает другой навык: ${strip(a.reason)}. Если хочешь развивать его, смени зону.`;
    if (a.status === 'unclear') return [`Не понятно, какой навык тренирует это действие: ${strip(a.reason)}.`, a.suggestion ? `Совет: ${a.suggestion}` : ''].filter(Boolean).join(' ');
    return 'Не удалось проверить связь действия с зоной. Правка не внесена, попробуй ещё раз.';
  });
  return [...new Set(notes)].join(' ') || review.message || '';
}

/** Зона, которую стоит сменить: первая оценка different_zone (F2) */
export function reviewZone(review) {
  const a = (review?.assessments || []).find(x => x.status === 'different_zone');
  return a ? (a.hypothesis_id || null) : undefined;
}

/** Отказ проверки как HTML: текст и кнопка «Сменить зону» для different_zone (F2) */
export function reviewHTML(review, fallbackHid = null) {
  const z = reviewZone(review);
  const hid = z === undefined ? null : (z || fallbackHid);
  return `${esc(reviewText(review))}${hid ? ` <button type=button class=plus data-act="zone-replace" data-hid="${esc(hid)}">Сменить зону</button>` : ''}`;
}

// ---------------------------------------------------------------- готовый ИПР как документ (final-doc-360-style)

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const yearOf = plan => { const t = new Date(plan?.created_at || plan?.updated_at || NaN); return Number.isNaN(+t) ? null : t.getFullYear(); };

/** Период плана для обложки: «Январь — март 2027» или «Декабрь 2026 — февраль 2027» (R6) */
export function quarterPeriod(plan) {
  const ms = plan?.quarter?.months || [];
  if (ms.length < 1) return '';
  const first = String(ms[0]), last = String(ms[ms.length - 1]);
  const y = yearOf(plan);
  const lower = last.charAt(0).toLowerCase() + last.slice(1);
  if (y == null) return `${first} — ${lower}`;
  const a = MONTHS.indexOf(first.toLowerCase()), b = MONTHS.indexOf(last.toLowerCase());
  if (a >= 0 && b >= 0 && b < a) return `${first} ${y} — ${lower} ${y + 1}`;
  return `${first} — ${lower} ${y}`;
}

/** Дата версии «15 декабря 2026» */
export function versionDate(plan) {
  const t = new Date(plan?.updated_at || plan?.created_at || NaN);
  return Number.isNaN(+t) ? '' : t.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.?$/, '');
}

const filled = v => typeof v === 'string' ? v.trim().length > 0 : Array.isArray(v) ? v.some(filled) : v && typeof v === 'object' ? Object.entries(v).some(([k, x]) => k !== 'hidden' && filled(x)) : v != null && v !== false;

/** Таблица «Из чего собран план» (R8): прочитанные материалы без рассказа m0, ответы на пять вопросов, отвеченные уточнения */
export function docSources(plan) {
  const a = plan?.answers || {}, c = plan?.clarifications || {};
  return [
    ['Материалы', (plan?.materials || []).filter(m => m.id !== 'm0' && m.status === 'ok').length],
    ['Ответы на вопросы', ANSWER_KEYS.filter(k => filled(a[k])).length],
    ['Уточнения', (c.questions || []).filter(q => { const x = c.answers?.[q.id]; return typeof x === 'string' && x.trim() && x.trim() !== 'Не знаю'; }).length],
  ];
}

const REGULAR = ['каждую неделю', 'каждый месяц'];
/** Раскладка шагов направления по месяцам квартала (R15); null — у плана нет quarter */
export function timeline(plan, d) {
  const months = plan?.quarter?.months || [];
  if (!months.length) return null;
  const cols = months.map(() => []), band = [], other = [];
  (d?.steps || []).forEach((st, index) => {
    if (st.removed) return;
    const s = { index, text: st.text, minutes: st.estimated_minutes ?? null, when: st.when || '' };
    const w = String(st.when || '').trim().toLowerCase();
    const m = months.findIndex(x => String(x).toLowerCase() === w);
    if (m >= 0) cols[m].push(s);
    else if (REGULAR.includes(w)) band.push(s);
    else other.push(s);
  });
  return { months, cols, band, other };
}

/** Первое предложение текста */
export const firstSentence = t => String(t || '').trim().split(/(?<=[.!?…])\s+/)[0] || '';
