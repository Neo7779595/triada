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

  /* Клиент Supabase: любая цепочка, ответ — строки таблицы; каждый from() считается.
     Ответ приходит не сразу, как по сети — иначе нечему «идти одновременно». */
  window.__calls = {}; window.__delay = 30;
  const chain = (t) => {
    let a = 0, b = Infinity, one = false;
    const q = {};
    ['select', 'order', 'eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'is', 'not', 'or', 'filter', 'match', 'contains'].forEach(k => { q[k] = () => q; });
    q.range = (x, y) => { a = x; b = y; return q; };
    q.limit = (n) => { b = a + n - 1; return q; };
    q.single = q.maybeSingle = () => { one = true; return q; };
    q.then = (res, rej) => new Promise(r => setTimeout(r, window.__delay)).then(() => {
      const rows = (T[t] || []).slice(a, b === Infinity ? undefined : b + 1);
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

  console.log('[A] вход: разделы грузятся разом');
  const A = await page.evaluate(async (snapSrc) => {
    window.__calls = {};
    await Promise.all([window.tLoadProjectAggregates(), window.tLoadOverview(), window.tLoadCycles(), window.tLoadTeam(true)]);
    return { calls: Object.assign({}, window.__calls), snap: (0, eval)('(' + snapSrc + ')')() };
  }, snap.toString());
  ok('история этапов запрошена один раз на все разделы', A.calls.stage_history === 1, A.calls);
  /* второй запрос к журналу задач — дешёвая проверка сводки «есть ли таблица» (limit 1) */
  ok('история задач запрошена один раз на все разделы (плюс проверка, что журнал есть)', A.calls.task_history === 2, A.calls);
  ok('сводка насчитала переходы по истории', (A.snap.overview.trans || 0) > 0, A.snap.overview.trans);

  console.log('\n[B] числа те же, что когда раздел грузит историю сам');
  const B = await page.evaluate(async (snapSrc) => {
    const s = (0, eval)('(' + snapSrc + ')');
    const one = async (f) => { window._histDirtyAt = Date.now() + 1; await new Promise(r => setTimeout(r, 2)); await f(); };
    window.__calls = {};
    await one(() => window.tLoadProjectAggregates());
    await one(() => window.tLoadOverview());
    await one(() => window.tLoadCycles());
    await one(() => window.tLoadTeam(true));
    return { calls: Object.assign({}, window.__calls), snap: s() };
  }, snap.toString());
  ok('по отдельности каждый раздел запрашивает историю сам', B.calls.stage_history === 4 && B.calls.task_history === 3, B.calls);
  for (const k of ['overview', 'cycles', 'team', 'projects']) {
    ok('числа «' + k + '» не зависят от того, общая история или своя', JSON.stringify(A.snap[k]) === JSON.stringify(B.snap[k]),
      JSON.stringify(A.snap[k]) === JSON.stringify(B.snap[k]) ? undefined : { общая: JSON.stringify(A.snap[k]).slice(0, 300), своя: JSON.stringify(B.snap[k]).slice(0, 300) });
  }

  console.log('\n[C] правка во время загрузки — общий ответ не отдаётся');
  const C = await page.evaluate(async () => {
    window.__calls = {}; window.__delay = 80;
    const first = window.tLoadOverview();
    await new Promise(r => setTimeout(r, 10));
    /* пришло живое обновление: этап перевели — запрос, начатый раньше, уже устарел */
    window.__T.stage_history.push({ stage_id: 's4', project_id: 'p2', stage_name: 'Монтаж', changed_by: 'm1', old_status: 'wait', new_status: 'active', created_at: new Date().toISOString() });
    /* живое обновление (любое структурное: здесь — по сотрудникам) помечает историю
       устаревшей; перезагрузку по нему глушим «тишиной после подписки» — нам важна метка */
    window._rtSubscribedAt = Date.now();
    window.onProfileRt({ eventType: 'UPDATE', new: { id: 'm1', role: 'member' }, old: { id: 'm1', role: 'client' } });
    const second = window.tLoadCycles();
    await Promise.all([first, second]);
    const calls = Object.assign({}, window.__calls);
    /* своя правка тоже считается */
    window.__calls = {};
    const third = window.tLoadOverview();
    await new Promise(r => setTimeout(r, 10));
    window._localTaskWriteTs = Date.now() + 1; await new Promise(r => setTimeout(r, 2));
    const fourth = window.tLoadCycles();
    await Promise.all([third, fourth]);
    window.__delay = 30;
    return { rt: calls, own: Object.assign({}, window.__calls), seen: (window.CYCLES && window.CYCLES._loaded) ? true : false };
  });
  ok('после живого обновления следующий раздел берёт историю заново', C.rt.stage_history === 2, C.rt);
  ok('после своей правки — тоже', C.own.stage_history === 2, C.own);

  console.log('\n[D] свой список у каждого раздела');
  const D = await page.evaluate(async () => {
    window._histDirtyAt = 0; window._localTaskWriteTs = 0;
    const [x, y] = await Promise.all([window._sbHist('stage'), window._sbHist('stage')]);
    const same = x === y; x.reverse(); x.push({ junk: 1 });
    return { same, yFirst: y[0] && y[0].created_at, yLen: y.length, src: window.__T.stage_history.length, srcFirst: window.__T.stage_history[0].created_at };
  });
  ok('разделы получают разные списки — перестановка в одном не портит другой', !D.same && D.yFirst === D.srcFirst && D.yLen === D.src, D);

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
