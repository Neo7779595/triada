/* probe_bootpar — вход в кабинет не ходит в базу по очереди там, где можно разом.

   База стоит в Сеуле, люди — в Ташкенте: каждый запрос — дорога туда и
   обратно, ~0,4 с, сколько бы ни весил ответ. Поэтому время входа — это
   число шагов «спросил → дождался → спросил следующее». Финансы шли шестью
   шагами по очереди, дедлайны — четырьмя, тарифы ждали всех остальных.
   Что здесь ломается:
   — какой-то загрузчик снова спрашивает базу по очереди без нужды — вход
     удлиняется на шаг (проба меряет шаги временем при задержке каждого ответа);
   — при параллельной загрузке что-то теряется: финансы, дедлайны, тарифы,
     прогресс проектов, команда должны получить те же данные, что и раньше;
   — ошибка одной мягкой догрузки валит загрузчик целиком.
   Подменён только клиент Supabase: таблицы — записью, каждый ответ — с задержкой. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const DELAY = 150;   // мс на каждый ответ — «дорога до базы»

const setup = (DELAY) => {
  window.toast = () => {}; window.LIVE = false;
  window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  window.ME = window.tMe(); window.agIsOwner = () => true;
  const D = n => new Date(Date.now() - n * 86400000).toISOString();
  const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const T = {
    projects: [
      { id: 'p1', name: 'Artel', status: 'active', agency_id: 'AG', created_at: D(60), closed_at: null, mrr: 9000000, cost: 2000000, service: 'SMM', category: 'Ритейл', tariff: 'pro' },
      { id: 'p2', name: 'Qushbegi', status: 'active', agency_id: 'AG', created_at: D(40), closed_at: null, mrr: 5000000, cost: 1000000, service: 'Ads', category: 'HoReCa', tariff: 'base' }],
    profiles: [{ id: 'm1', role: 'member', full_name: 'Стажёр', agency_id: 'AG', created_at: D(90), permissions: {} }, { id: 'm2', role: 'member', full_name: 'Шеф', agency_id: 'AG', created_at: D(80), permissions: {} }],
    stage_templates: [],
    project_stages: [
      { id: 's1', project_id: 'p1', name: 'Бриф', status: 'done', due_date: day(-20), due_time: null, completed_at: D(21) },
      { id: 's2', project_id: 'p1', name: 'Съёмка', status: 'active', due_date: day(-2), due_time: null, completed_at: null },
      { id: 's3', project_id: 'p2', name: 'Монтаж', status: 'wait', due_date: day(5), due_time: null, completed_at: null }],
    project_tasks: [
      { id: 't1', project_id: 'p1', stage_id: 's2', title: 'Сценарий', status: 'done', due_date: day(-5), due_time: null, assignee_id: 'm1', time_spent: 3600, timer_started: null, completed_at: D(4), created_at: D(12), difficulty: 2, priority: 1, review_by: null, review_kind: null },
      { id: 't2', project_id: 'p2', stage_id: 's3', title: 'Монтаж', status: 'active', due_date: day(2), due_time: null, assignee_id: 'm2', time_spent: 1800, timer_started: null, completed_at: null, created_at: D(3), difficulty: 1, priority: 2, review_by: null, review_kind: null }],
    stage_history: [{ stage_id: 's1', project_id: 'p1', stage_name: 'Бриф', changed_by: 'u1', old_status: 'active', new_status: 'done', created_at: D(21) }],
    task_history: [{ task_id: 't1', project_id: 'p1', task_title: 'Сценарий', changed_by: 'm1', old_status: 'review', new_status: 'done', created_at: D(4) }],
    project_members: [{ project_id: 'p1', member_id: 'm1' }, { project_id: 'p2', member_id: 'm2' }],
    project_contracts: [{ project_id: 'p1', start_date: day(-60), end_date: day(300) }],
    project_cycles: [{ project_id: 'p1', archived_at: D(30) }],
    fin_accounts: [{ id: 'a1', name: 'Касса', sort: 1 }, { id: 'a2', name: 'Банк', sort: 2 }],
    fin_ops: [{ id: 'o1', account_id: 'a1', amount: 1000000, op_date: day(-3) }, { id: 'o2', account_id: 'a2', amount: -250000, op_date: day(-1) }],
    fin_plans: [{ id: 'pl1', day_of_month: 5, amount: 300000 }],
    fin_owners: [{ id: 'w1', name: 'DTR', sort: 1 }],
    fin_settings: [{ id: 1, currency: 'UZS' }],
    fin_months: [{ id: 'fm1', period: '2026-11' }],
    fin_snapshots: [],
    project_services: [{ project_id: 'p1', service: 'SMM', tariff: 'pro', mrr: 9000000, cost: 2000000, status: 'active' }],
    tariffs: [{ id: 'tr1', key: 'pro', name: 'Pro', price: 990000, per: 'мес', sort: 1, popular: true, limits: {}, features: [[1, 'Всё']] }],
    tariff_templates: [], project_tags: [], tools: [], kb_materials: [], task_approvals: [], time_logs: [],
    bookings: [{ id: 'b1', agency_id: 'AG', project_id: 'p1', title: 'Съёмка', kind: 'shoot', status: 'planned', starts_at: D(-1), ends_at: D(-1), all_day: false, created_by: 'u1', created_at: D(2) }],
    booking_members: [{ booking_id: 'b1', member_id: 'm1', role: 'operator' }],
  };
  window.__T = T;
  /* Клиент Supabase: любая цепочка; фильтр .not('completed_at','is',null) и
     limit соблюдаем, остальное отдаём как есть. Каждый ответ — через DELAY мс. */
  window.__fail = {};
  const chain = (t) => {
    let a = 0, b = Infinity, one = false, notNull = null, err = null, cols = '';
    const q = {};
    q.select = (c) => { cols = String(c || ''); return q; };
    ['order', 'eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'is', 'or', 'filter', 'match', 'contains'].forEach(k => { q[k] = () => q; });
    q.not = (col, op, v) => { if (op === 'is' && v === null) notNull = col; return q; };
    q.range = (x, y) => { a = x; b = y; return q; };
    q.limit = (n) => { b = a + n - 1; return q; };
    q.single = q.maybeSingle = () => { one = true; return q; };
    q.then = (res, rej) => new Promise(r => setTimeout(r, DELAY)).then(() => {
      if (window.__fail[t] === 'throw') throw new Error('сеть пропала: ' + t);
      if (window.__fail[t]) return { data: null, error: { message: 'сбой ' + t } };
      const col = Object.keys(window.__failCol || {}).find(c => cols.indexOf(c) >= 0);
      if (col) return { data: null, error: { message: 'column ' + col + ' does not exist' } };
      let rows = (T[t] || []).map(x => Object.assign({}, x));
      if (notNull) rows = rows.filter(x => x[notNull] != null);
      rows = rows.slice(a, b === Infinity ? undefined : b + 1);
      return { data: one ? (rows[0] || null) : rows, error: err };
    }).then(res, rej);
    return q;
  };
  window.SB.from = (t) => chain(t);
  window.SB.rpc = n => new Promise(r => setTimeout(r, DELAY)).then(() => ({ data: n === 'tools_list' ? [] : null, error: null }));   // список инструментов отдаёт функция (20261230120000)
  PROJECTS.length = 0; TEAM.length = 0;
  document.querySelectorAll('.app').forEach(x => x.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
};

/* Что загрузилось: финансы, тарифы, дедлайны, прогресс проектов, команда. */
const snap = () => {
  const pick = (o) => JSON.parse(JSON.stringify(o === undefined ? null : o, (k, v) => (typeof v === 'function' || (v && v.nodeType)) ? undefined : v));
  return {
    finx: pick(window.FINX && { ready: window.FINX.ready, accounts: window.FINX.accounts.length, ops: window.FINX.ops.length, err: window.FINX.err || null }),
    finp: (window.FINP || []).length, fino: (window.FINO || []).length, fins: pick(window.FINS), finm: (window.FINM || []).length,
    tariffs: (typeof TARIFFS !== 'undefined' ? TARIFFS : []).map(t => t.key),
    deadlines: (typeof DEADLINES !== 'undefined' ? DEADLINES : []).map(d => [d._id, d.type, d.done_at ? 'done_at' : '', d.spent]),
    projects: pick((typeof PROJECTS !== 'undefined' ? PROJECTS : []).map(p => [p.id, p._overdue, p._overdueN, p._taskAgg, p._closedAt || null])),
    finance: pick(window.FINANCE && { ready: window.FINANCE.ready, scoped: window.FINANCE.scoped }),
    team: (typeof TEAM !== 'undefined' ? TEAM : []).map(m => m._id || m.id),
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup, DELAY);

  console.log('[A] вход владельца: сколько шагов до базы');
  const A = await page.evaluate(async ([snapSrc]) => {
    const t0 = performance.now();
    await window.tLoadAll('agency_owner');
    const ms = performance.now() - t0;
    return { ms: Math.round(ms), snap: (0, eval)('(' + snapSrc + ')')() };
  }, [snap.toString()]);
  const steps = A.ms / DELAY;
  console.log('    ' + A.ms + ' мс ≈ ' + steps.toFixed(1) + ' шага по ' + DELAY + ' мс');
  /* Шаги на бумаге: ядро (проекты, команда, шаблоны) → залп разделов = 2.
     (Брони с участниками дали бы у живого владельца третий шаг; здесь брони не
     грузятся — им нужен вошедший человек, — так что порог строгий.)
     Раньше: ядро → финансы шестью шагами подряд → тарифы = 8; любой вернувшийся
     «по очереди» добавляет шаг и роняет проверку. */
  ok('вход укладывается в 2 шага до базы, а не 8', steps < 2.8, A.ms);

  console.log('\n[B] всё загрузилось');
  const S = A.snap;
  ok('финансы: 2 счёта, 2 операции, план, совладелец, настройки, закрытый месяц',
    S.finx && S.finx.ready && S.finx.accounts === 2 && S.finx.ops === 2 && S.finp === 1 && S.fino === 1 && S.fins && S.fins.currency === 'UZS' && S.finm === 1, S);
  ok('тарифы загружены', JSON.stringify(S.tariffs) === '["pro"]', S.tariffs);
  ok('дедлайны: 3 этапа и 2 задачи; у завершённых — дата завершения, у задач — время в работе',
    S.deadlines.length === 5 && S.deadlines.some(d => d[0] === 's1' && d[2] === 'done_at') && S.deadlines.some(d => d[0] === 't1' && d[2] === 'done_at' && d[3] === 3600), S.deadlines);
  ok('прогресс проектов посчитан для обоих', S.projects.length === 2 && S.projects.every(p => p[3] && typeof p[3].total === 'number'), S.projects);
  ok('команда загружена', JSON.stringify(S.team) === '["m1","m2"]', S.team);

  console.log('\n[C] сбой мягкой догрузки не валит загрузчик');
  const C = await page.evaluate(async ([snapSrc]) => {
    window.__fail = { fin_owners: 1, project_cycles: 1, project_contracts: 1 };
    await window.tLoadAll('agency_owner');
    window.__fail = {};
    return (0, eval)('(' + snapSrc + ')')();
  }, [snap.toString()]);
  ok('без совладельцев финансы всё равно готовы', C.finx && C.finx.ready && C.fino === 0, C.finx);
  ok('без архива циклов и договоров прогресс проектов всё равно посчитан', C.projects.length === 2 && C.projects.every(p => p[3]), C.projects);
  const C2 = await page.evaluate(async ([snapSrc]) => {
    window.__fail = { fin_ops: 1 };
    await window.tLoadAll('agency_owner');
    window.__fail = {};
    return (0, eval)('(' + snapSrc + ')')();
  }, [snap.toString()]);
  ok('операции не загрузились — финансы честно не готовы, с причиной', C2.finx && C2.finx.ready === false && /fin_ops/.test(C2.finx.err || ''), C2.finx);

  console.log('\n[D] нет новых колонок или сеть падает у мягкой догрузки');
  const D = await page.evaluate(async ([snapSrc]) => {
    const s = (0, eval)('(' + snapSrc + ')');
    const rej = []; const onRej = e => rej.push(String(e.reason && e.reason.message || e.reason)); window.addEventListener('unhandledrejection', onRej);
    window.__failCol = { difficulty: 1, completed_at: 1 };
    await window.tLoadAll('agency_owner'); const cols = s();
    window.__failCol = {};
    window.__fail = { project_cycles: 'throw' };
    let thrown = null; try { await window.tLoadAll('agency_owner'); } catch (e) { thrown = String(e && e.message || e); }
    const net = s();
    window.__fail = {};
    await new Promise(r => setTimeout(r, 50));
    window.removeEventListener('unhandledrejection', onRej);
    return { cols, net, thrown, rej };
  }, [snap.toString()]);
  ok('нет колонок уровня и приоритета — команда всё равно загружена из обычных задач', JSON.stringify(D.cols.team) === '["m1","m2"]', D.cols.team);
  ok('нет дат завершения — дедлайны на месте, просто без даты', D.cols.deadlines.length === 5 && D.cols.deadlines.every(d => d[2] === ''), D.cols.deadlines);
  ok('сеть упала у мягкой догрузки (архив циклов) — вход не сорван, прогресс проектов посчитан',
    !D.thrown && D.net.projects.length === 2 && D.net.projects.every(p => p[3]), { thrown: D.thrown, projects: D.net.projects });
  ok('и ни одного необработанного сбоя', D.rej.length === 0, D.rej);

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
