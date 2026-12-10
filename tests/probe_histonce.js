/* probe_histonce — история задач и этапов читается из базы один раз на всех.

   Сводка, команда, циклы и прогресс проектов при входе и после правок
   грузятся разом. Раньше каждый раздел сам тянул одну и ту же историю:
   4 запроса истории этапов и 2 — истории задач. Теперь — по одному.
   Что здесь ломается:
   — разделы снова тянут историю сами (лишние запросы к базе);
   — общий ответ отдаётся после правки, и разделы показывают вчерашнее;
   — общий список один на всех, и раздел, который его переставил, портит другим;
   — числа в разделах меняются от того, что история теперь общая.
   Подменён только клиент Supabase: таблицы — записью, каждый запрос считается. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const NOW = new Date('2026-12-10T09:00:00Z').getTime();

const setup = (NOW) => {
  window.toast = () => {}; window.LIVE = false;
  window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  window.ME = window.tMe(); window.agIsOwner = () => true;
  const D = n => new Date(NOW - n * 86400000).toISOString();
  const day = n => new Date(NOW + n * 86400000).toISOString().slice(0, 10);
  const T = {
    projects: [{ id: 'p1', name: 'Artel', status: 'active', closed_at: null }, { id: 'p2', name: 'Qushbegi', status: 'active', closed_at: null }],
    project_stages: [
      { id: 's1', project_id: 'p1', name: 'Бриф', status: 'done', due_date: day(-20), due_time: null },
      { id: 's2', project_id: 'p1', name: 'Съёмка', status: 'active', due_date: day(-2), due_time: null },
      { id: 's3', project_id: 'p2', name: 'Бриф', status: 'done', due_date: day(-10), due_time: null },
      { id: 's4', project_id: 'p2', name: 'Монтаж', status: 'wait', due_date: day(5), due_time: null }],
    project_tasks: [
      { id: 't1', project_id: 'p1', stage_id: 's2', title: 'Сценарий', status: 'done', due_date: day(-5), due_time: null, assignee_id: 'm1', time_spent: 3600, timer_started: null, review_spent: 600, review_started: null, review_by: null, review_kind: null, created_at: D(12), completed_at: D(4) },
      { id: 't2', project_id: 'p1', stage_id: 's2', title: 'Съёмка рилса', status: 'active', due_date: day(-1), due_time: null, assignee_id: 'm2', time_spent: 1800, timer_started: null, review_spent: 0, review_started: null, review_by: null, review_kind: null, created_at: D(6), completed_at: null },
      { id: 't3', project_id: 'p2', stage_id: 's4', title: 'Монтаж', status: 'review', due_date: day(2), due_time: null, assignee_id: 'm1', time_spent: 7200, timer_started: null, review_spent: 300, review_started: D(1), review_by: 'u1', review_kind: 'pm', created_at: D(3), completed_at: null }],
    stage_history: [], task_history: [],
    project_members: [{ project_id: 'p1', member_id: 'm1' }, { project_id: 'p1', member_id: 'm2' }, { project_id: 'p2', member_id: 'm1' }],
    project_contracts: [], project_cycles: [], task_approvals: [], time_logs: [],
  };
  /* История: этапы ходят wait → active → done, одна откатка; задачи — так же. */
  const sh = (sid, pid, name, by, o, n, d) => T.stage_history.push({ stage_id: sid, project_id: pid, stage_name: name, changed_by: by, old_status: o, new_status: n, created_at: D(d) });
  sh('s1', 'p1', 'Бриф', 'u1', 'wait', 'active', 30); sh('s1', 'p1', 'Бриф', 'u1', 'active', 'done', 21);
  sh('s2', 'p1', 'Съёмка', 'm1', 'wait', 'active', 20); sh('s2', 'p1', 'Съёмка', 'm1', 'active', 'done', 9); sh('s2', 'p1', 'Съёмка', 'u1', 'done', 'active', 8);
  sh('s3', 'p2', 'Бриф', 'u1', 'wait', 'active', 15); sh('s3', 'p2', 'Бриф', 'm1', 'active', 'done', 11);
  const th = (tid, pid, by, o, n, d) => T.task_history.push({ task_id: tid, project_id: pid, task_title: tid, changed_by: by, old_status: o, new_status: n, created_at: D(d) });
  th('t1', 'p1', 'm1', null, 'wait', 12); th('t1', 'p1', 'm1', 'wait', 'active', 10); th('t1', 'p1', 'm1', 'active', 'review', 6); th('t1', 'p1', 'u1', 'review', 'done', 4);
  th('t2', 'p1', 'm2', null, 'wait', 6); th('t2', 'p1', 'm2', 'wait', 'active', 3);
  th('t3', 'p2', 'm1', null, 'wait', 3); th('t3', 'p2', 'm1', 'wait', 'active', 2); th('t3', 'p2', 'm1', 'active', 'review', 1);
  T.stage_history.sort((a, b) => a.created_at.localeCompare(b.created_at));
  T.task_history.sort((a, b) => a.created_at.localeCompare(b.created_at));
  window.__T = T;

  /* Пакет продления: три этапа проекта уходят в «ждёт» в пределах минуты —
     разделы помечают такие строки у себя (cycMarkRenewals). */
  ['s3', 's4'].forEach((sid, k) => T.stage_history.push({ stage_id: sid, project_id: 'p2', stage_name: sid, changed_by: 'u1', old_status: 'done', new_status: 'wait', created_at: new Date(NOW - 5 * 86400000 + k * 1000).toISOString() }));
  T.stage_history.push({ stage_id: 's9', project_id: 'p2', stage_name: 's9', changed_by: 'u1', old_status: 'active', new_status: 'wait', created_at: new Date(NOW - 5 * 86400000 + 2000).toISOString() });
  T.stage_history.sort((a, b) => a.created_at.localeCompare(b.created_at));

  /* Клиент Supabase: любая цепочка, ответ — строки таблицы. Каждый from() считается,
     для истории запоминаем, какие колонки спросили. Ответ приходит не сразу, как по сети. */
  window.__calls = {}; window.__sel = []; window.__delay = 30;
  const chain = (t) => {
    let a = 0, b = Infinity, one = false;
    const q = {};
    ['order', 'eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'is', 'not', 'or', 'filter', 'match', 'contains'].forEach(k => { q[k] = () => q; });
    q.select = (cols) => { if (/_history$/.test(t)) window.__sel.push(t + ':' + String(cols).split(',').map(x => x.trim()).sort().join(',')); return q; };
    q.range = (x, y) => { a = x; b = y; return q; };
    q.limit = (n) => { b = a + n - 1; return q; };
    q.single = q.maybeSingle = () => { one = true; return q; };
    q.then = (res, rej) => new Promise(r => setTimeout(r, window.__delay)).then(() => {
      const rows = (T[t] || []).slice(a, b === Infinity ? undefined : b + 1).map(x => Object.assign({}, x));
      return { data: one ? (rows[0] || null) : rows, error: null };
    }).then(res, rej);
    return q;
  };
  /* Загрузчики держат клиент у себя (модульный SB) — меняем его методы, а не сам объект. */
  window.SB.from = (t) => { window.__calls[t] = (window.__calls[t] || 0) + 1; return chain(t); };
  window.SB.rpc = () => Promise.resolve({ data: null, error: null });
  PROJECTS = T.projects.map(p => ({ id: p.id, name: p.name, status: p.status, logo: p.name[0], _stages: [], _tasks: [] }));
  window.PROJECTS = PROJECTS;
  TEAM = [{ _id: 'm1', id: 'm1', name: 'Худойберди', color: '#37E6C8' }, { _id: 'm2', id: 'm2', name: 'Шахзод', color: '#8A8FFF' }];
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
};

/* Что разделы насчитали: числа сводки, циклов, команды и прогресса проектов. */
const snap = () => {
  const pick = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'function' || (v && v.nodeType)) ? undefined : v));
  return {
    overview: pick(window.OVERVIEW || {}),
    cycles: pick(window.CYCLES || {}),
    team: pick((window.TEAM || []).map(m => Object.fromEntries(Object.entries(m).filter(([k]) => k[0] === '_')))),
    projects: pick((window.PROJECTS || []).map(p => Object.fromEntries(Object.entries(p).filter(([k]) => k[0] === '_' && k !== '_tasks' && k !== '_stages')))),
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.clock.setFixedTime(new Date(NOW));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup, NOW);
  const all4 = () => Promise.all([window.tLoadProjectAggregates(), window.tLoadOverview(), window.tLoadCycles(), window.tLoadTeam(true)]);

  console.log('[A] вход: разделы грузятся разом');
  const A = await page.evaluate(async ([all4Src, snapSrc]) => {
    window.__calls = {}; window.__sel = [];
    await (0, eval)('(' + all4Src + ')')();
    return { calls: Object.assign({}, window.__calls), sel: window.__sel.slice(), snap: (0, eval)('(' + snapSrc + ')')() };
  }, [all4.toString(), snap.toString()]);
  ok('история этапов запрошена один раз на все разделы', A.calls.stage_history === 1, A.calls);
  /* второй запрос к журналу задач — дешёвая проверка сводки «есть ли таблица» (limit 1) */
  ok('история задач запрошена один раз на все разделы (плюс проверка, что журнал есть)', A.calls.task_history === 2, A.calls);
  ok('в общем запросе — колонки, нужные всем разделам, и ничего сверх',
    A.sel.indexOf('stage_history:changed_by,created_at,new_status,old_status,project_id,stage_id,stage_name') >= 0, A.sel);

  console.log('\n[B] числа — по истории, посчитанной на бумаге');
  /* Этапов 10 строк: 7 обычных переходов и пакет продления — три этапа ушли в «ждёт»
     за минуту. Пакет — не работа, в переходы не идёт: 7. Откат «готово → в работе»
     один (s2). Задач 9 строк, у 3 нет старого статуса → 6 переходов. */
  ok('сводка видит 7 переходов этапов: пакет продления не считается', A.snap.overview.trans === 7, A.snap.overview.trans);
  ok('и один откат', A.snap.overview.rework === 1, A.snap.overview.rework);
  ok('переходов задач — 6', A.snap.overview.tTrans === 6, A.snap.overview.tTrans);

  console.log('\n[C] раздел, который грузится один, тянет только своё');
  const C = await page.evaluate(async () => {
    window.__calls = {}; window.__sel = [];
    await window.tLoadProjectAggregates();
    return { calls: Object.assign({}, window.__calls), sel: window.__sel.slice() };
  });
  ok('прогресс проектов после правки коллеги берёт из истории этапов только 4 колонки, как раньше',
    C.calls.stage_history === 1 && C.sel.length === 1 && C.sel[0] === 'stage_history:changed_by,created_at,new_status,project_id', C.sel);

  console.log('\n[D] после правки разделы видят свежую историю');
  const D = await page.evaluate(async ([all4Src]) => {
    window.__delay = 80;
    const first = window.tLoadOverview();                 // запрос истории уже ушёл
    await new Promise(r => setTimeout(r, 10));
    /* коллега перевёл этап — пришло живое обновление, разделы грузятся снова */
    window.__T.stage_history.push({ stage_id: 's4', project_id: 'p2', stage_name: 'Монтаж', changed_by: 'm1', old_status: 'wait', new_status: 'active', created_at: new Date().toISOString() });
    await (0, eval)('(' + all4Src + ')')();
    await first;
    const afterRt = window.OVERVIEW.trans;
    /* своя правка: сразу после неё — снова залп загрузчиков */
    window.__T.stage_history.push({ stage_id: 's4', project_id: 'p2', stage_name: 'Монтаж', changed_by: 'u1', old_status: 'active', new_status: 'done', created_at: new Date().toISOString() });
    const again = (0, eval)('(' + all4Src + ')')();
    await again;
    window.__delay = 30;
    return { afterRt, afterOwn: window.OVERVIEW.trans };
  }, [all4.toString()]);
  ok('правку, пришедшую пока шла загрузка, следующий залп видит: 8 переходов', D.afterRt === 8, D);
  ok('после своей правки сводка видит новый переход: 9', D.afterOwn === 9, D);

  console.log('\n[E] у каждого раздела свои строки');
  const E = await page.evaluate(async () => {
    if (typeof window._sbHist !== 'function') return { нет: true };
    const [x, y] = await Promise.all([window._sbHist('stage', 'stage_id,created_at'), window._sbHist('stage', 'stage_id,created_at')]);
    x.reverse(); x[0].__bulkReset = true; x[0].new_status = 'испорчено';
    return { sameRow: y.some(r => r.__bulkReset || r.new_status === 'испорчено'), yFirst: y[0].created_at, srcFirst: window.__T.stage_history[0].created_at };
  });
  ok('пометка или перестановка в одном разделе не попадает в другой', !E.нет && !E.sameRow && E.yFirst === E.srcFirst, E);

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
