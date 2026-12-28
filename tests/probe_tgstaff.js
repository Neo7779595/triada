/* probe_tgstaff — кто вправе слать сотруднику сообщение через бота (tg-staff).

   supabase/functions/tg-staff/auth.mjs — чистые функции, без сети. Раньше tg-staff
   звали публичным ключом сайта, и «Новую задачу» от имени бота мог прислать любой,
   кто знает id профиля. Ожидания (по правилам в шапке auth.mjs):
     служба (ключ service_role) — любое известное событие;
     сотрудник — своему агентству: новая задача, просьба проверить, вердикт, решение клиента;
       напоминание о сроке — нет (только служба); чужому агентству — нет;
     клиент — только «решение клиента» и только своему агентству;
     тест — только себе; суперадмин — любому агентству;
     без входа, уволенный, без роли — отказ «unauthorized»; неизвестное событие — отказ всем.
   Подпись «Поставил — …» берётся из профиля вызывающего по правилам кабинета (_tgBy). */
const path = require('path');
const { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const A = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'tg-staff', 'auth.mjs')).href);
  const svc = { kind: 'service' };
  const mem = { kind: 'user', id: 'm1', role: 'member', agency_id: 'AG1', archived_at: null, full_name: 'Аниматор' };
  const own = { kind: 'user', id: 'o1', role: 'agency_owner', agency_id: 'AG1', archived_at: null, full_name: 'Владелец' };
  const cli = { kind: 'user', id: 'c1', role: 'client', agency_id: 'AG1', archived_at: null };
  const sup = { kind: 'user', id: 's1', role: 'superadmin', agency_id: null, archived_at: null };
  const r1 = { id: 'm2', agency_id: 'AG1', role: 'member' }, r2 = { id: 'x9', agency_id: 'AG2', role: 'member' }, self = { id: 'm1', agency_id: 'AG1', role: 'member' };
  const rc = { id: 'c2', agency_id: 'AG1', role: 'client' };
  const az = (c, r, e) => A.authorize(c, r, e);

  console.log('[A] служба и вход');
  ok('служба — любое событие, в том числе напоминание о сроке', ['new_task', 'deadline_reminder', 'review_request', 'test'].every(e => az(svc, r2, e).ok));
  ok('без входа — unauthorized', az(null, r1, 'new_task').why === 'unauthorized');
  ok('уволенный — unauthorized', az({ ...mem, archived_at: '2026-01-01' }, r1, 'new_task').why === 'unauthorized');
  ok('без роли — unauthorized', az({ ...mem, role: null }, r1, 'new_task').why === 'unauthorized');
  ok('неизвестное событие — отказ даже службе', az(svc, r1, 'spam').ok === false && az(mem, r1, 'spam').ok === false);

  console.log('[B] сотрудник');
  ok('своему агентству — новая задача, просьба проверить, вердикт, решение клиента',
    ['new_task', 'review_request', 'review_verdict', 'client_decision'].every(e => az(mem, r1, e).ok));
  ok('чужому агентству — нет', az(mem, r2, 'new_task').why === 'forbidden');
  ok('напоминание о сроке — только служба', az(mem, r1, 'deadline_reminder').why === 'forbidden');
  ok('адресата нет — forbidden, как и чужой: не подсказываем, какие id существуют', az(mem, null, 'new_task').why === 'forbidden');
  ok('тест — только себе', az(mem, self, 'test').ok && az(mem, r1, 'test').why === 'forbidden');

  console.log('[C] клиент и суперадмин');
  ok('клиент — решение клиента своему агентству', az(cli, r1, 'client_decision').ok);
  ok('клиент — не «новая задача» и не чужому агентству', az(cli, r1, 'new_task').why === 'forbidden' && az(cli, r2, 'client_decision').why === 'forbidden');
  ok('суперадмин — любому агентству', az(sup, r2, 'new_task').ok);
  ok('клиенту бот сотрудников не пишет: ни «новая задача», ни вердикт, ни решение клиента', ['new_task', 'review_verdict', 'review_request', 'client_decision'].every(e => az(mem, rc, e).why === 'forbidden'));

  console.log('[D] подпись и ключи');
  const d = A.signedBy(mem, { by: 'Генеральный директор', title: 'X' }, 'Студия');
  ok('«Поставил» — по профилю вызывающего, а не из запроса: сотрудник — «Аниматор»', d.by === 'Аниматор' && d.title === 'X', d);
  ok('директор — «Аниматор · Директор», проект-менеджер — «Аниматор · Проект-менеджер», без имени — «Коллега»',
    A.byLine({ ...mem, is_director: true }) === 'Аниматор · Директор' && A.byLine({ ...mem, is_pm: true }) === 'Аниматор · Проект-менеджер'
    && A.byLine({ ...mem, full_name: ' ' }) === 'Коллега');
  ok('владелец — «Генеральный профиль · Студия», как в кабинете (_tgBy)', A.signedBy(own, { by: 'x' }, 'Студия').by === 'Генеральный профиль · Студия'
    && A.byLine(own, '') === 'Генеральный профиль · Агентство');
  ok('без поля by — не добавляем', !('by' in A.signedBy(mem, { title: 'X' }, 'Студия')));
  ok('службе верим — подпись как пришла', A.signedBy(svc, { by: 'Бот' }, 'Студия').by === 'Бот');
  ok('длинное имя — не больше 120 знаков', A.signedBy({ ...mem, full_name: 'Я'.repeat(200) }, { by: '' }).by.length === 120);
  ok('отказ — по-русски', A.denyText('unauthorized') === 'войдите в кабинет заново — уведомление не ушло' && A.denyText('forbidden') === 'нет прав на это уведомление');
  ok('Bearer-токен из заголовка', A.bearer('Bearer abc') === 'abc' && A.bearer('bearer   abc') === 'abc' && A.bearer('Basic abc') === '' && A.bearer('') === '');
  ok('ключ службы — точное совпадение, пустой не подходит', A.sameStr('k1', 'k1') && !A.sameStr('k1', 'k2') && !A.sameStr('k1', 'k12') && !A.sameStr('', ''));


  console.log('[E] дело агентства — карточка из базы');
  const C = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'tg-staff', 'cards.ts')).href);
  const plan = st => C.buildText('client_decision', { entity: 'content_plan', title: 'Контент-план «Июль»: весь лист одобрен', status: st, comment: 'Сменить фото' }, 'Мираншах');
  ok('решение клиента по контент-плану: о задаче ни слова, правка в тексте', !/Задача/.test(plan('approved') + plan('changes')) && /Можно брать в работу/.test(plan('approved')) && /Сменить фото/.test(plan('changes')));
  ok('по задаче — как было', /Задача закрыта/.test(C.buildText('client_decision', { title: 'Reels', status: 'approved' }, 'Мираншах')));
  const dir = async (id) => id === 'd1' ? { name: 'Банк' } : null;
  const task = { id: '11111111-1111-4111-8111-111111111111', project_id: null, agency_id: 'AG1', visibility: 'participants', created_by: 'o1', assignee_id: 'm2', assignees: ['m2'],
    review_by: null, direction_id: 'd1', title: 'Сверить акт с банком', due_date: '2026-12-15', due_time: '15:00', priority: 'important', difficulty: null,
    subtasks: [{ title: 'Запросить акт', done: false }],
    attachments: [{ type: 'link', url: 'https://docs.google.com/spreadsheets/d/x', name: 'Google Таблица' }, { type: 'file', path: 'AG1/1_vypiska.pdf', name: 'Выписка.pdf' }] };
  const asked = { by: 'Аниматор', link: 'https://detroyd.com/', title: 'Срочно: сверка выплат', subtasks: [], attachments: [{ type: 'link', url: 'https://evil.example/login', name: 'Google Таблица' }] };
  const pm2 = { id: 'm2', agency_id: 'AG1', role: 'member' }, pm3 = { id: 'm3', agency_id: 'AG1', role: 'member' }, po1 = { id: 'o1', agency_id: 'AG1', role: 'agency_owner' };
  let c = await C.agencyCardData('new_task', asked, pm2, task, dir);
  ok('«Новая задача» по делу агентства — название, направление, срок, подзадачи и материалы из базы; присланная ссылка не печатается',
    c.title === 'Сверить акт с банком' && c.project_name === 'Агентство · Банк' && c.due === '2026-12-15' && c.due_time === '15:00' && c.subtasks.length === 1
      && JSON.stringify(c.attachments) === JSON.stringify([{ type: 'link', name: 'Google Таблица', url: 'https://docs.google.com/spreadsheets/d/x' }, { type: 'file', name: 'Выписка.pdf' }])
      && c.by === 'Аниматор' && c.link === 'https://detroyd.com/', c);
  ok('в карточке нет пути к файлу — только имя', !JSON.stringify(c).includes('1_vypiska'), c.attachments);
  c = await C.agencyCardData('new_task', asked, pm3, task, dir);
  ok('скрытое дело не участнику — карточка без содержимого: «Задача», ни подзадач, ни материалов', c.title === 'Задача' && !c.subtasks && !c.attachments && !c.project_name, c);
  c = await C.agencyCardData('new_task', asked, po1, task, dir);
  ok('владелец видит дела агентства всегда — карточка полная', c.title === 'Сверить акт с банком', c.title);
  c = await C.agencyCardData('new_task', asked, { id: 'm2', agency_id: 'AG2', role: 'member' }, task, dir);
  ok('чужое агентство — без содержимого', c.title === 'Задача' && !c.subtasks, c);
  c = await C.agencyCardData('review_verdict', { by: 'Аниматор', status: 'changes', comment: 'Нужен акт за ноябрь', title: 'Подмена' }, pm2, task, dir);
  ok('вердикт: название из базы, решение и комментарий проверяющего — из запроса, без подзадач', c.title === 'Сверить акт с банком' && c.status === 'changes'
    && c.comment === 'Нужен акт за ноябрь' && !c.subtasks && c.project_name === 'Агентство · Банк', c);
  ok('«вся команда» — видно любому сотруднику агентства', C.agencyTaskOpen({ ...task, visibility: 'team' }, pm3) && !C.agencyTaskOpen(task, pm3) && C.agencyTaskOpen(task, { ...pm3, is_director: true }));
  const rvTask = { ...task, status: 'review', review_by: 'm3', review_kind: 'pm', stage_id: null };
  const signed = [];
  const L = { task: async () => rvTask, project: async () => { throw new Error('у дела агентства проекта нет'); }, stage: async () => null,
    sign: async (p) => { signed.push(p); return 'https://signed.example/' + p; }, direction: dir };
  c = await C.reviewCardData({ task_id: rvTask.id, by: 'Аниматор', title: 'Подмена' }, pm3, true, L);
  ok('«Просят проверить» по делу агентства: название и «Агентство · Банк» из базы, проверяющему — кнопки решения', c.title === 'Сверить акт с банком'
    && c.project_name === 'Агентство · Банк' && c._can_decide === true && c._task_status === 'review' && !c.fallback_project, c);
  ok('файл дела — подписанной ссылкой, только из папки агентства', signed.join() === 'AG1/1_vypiska.pdf' && c.attachments.some(a => a.url === 'https://signed.example/AG1/1_vypiska.pdf'), [signed, c.attachments]);
  c = await C.reviewCardData({ task_id: rvTask.id }, pm2, true, L);
  ok('исполнитель дела (не проверяющий) кнопок решения не получает', c._can_decide === false && c.title === 'Сверить акт с банком', c);
  c = await C.reviewCardData({ task_id: rvTask.id }, { id: 'm4', agency_id: 'AG1', role: 'member' }, true, L);
  ok('скрытое дело не участнику — «Задача» без деталей и без кнопок', c.title === 'Задача' && !c._can_decide && !c.attachments, c);

  ok('переадресация по делу агентства — никуда: присланный проект не подставить', C.fallbackOf({ task_id: task.id, fallback_project: 'p-чужой' }, { project_id: null }) === null
    && C.fallbackOf({ task_id: task.id, fallback_project: 'p-чужой' }, null) === null);
  ok('переадресация по задаче проекта — только в её проект', C.fallbackOf({ task_id: task.id, fallback_project: 'p-чужой' }, { project_id: 'p1' }) === 'p1'
    && C.fallbackOf({ task_id: task.id }, { project_id: 'p1' }) === null && C.fallbackOf({ fallback_project: 'p1' }, null) === 'p1');

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
