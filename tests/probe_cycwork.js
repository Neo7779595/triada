/* probe_cycwork — трудозатраты в «Циклах»: сколько реально работали, кто и когда.

   Было: время задачи брали из project_tasks.time_spent, а идущий таймер добавлял время до текущей минуты без
   ограничения. Таймер задачи проекта запускается сам, когда задачу переводят в «В работе», поэтому задача,
   забытая в этом статусе на выходные, «работала» 60–70 часов. Эти часы шли в «Трудозатраты», в «Кто сколько
   работал», в часы и прибыль на час в «Финансах» и в KPI. Время отдавали нынешнему ответственному, а не тому,
   кто вёл таймер. «За 7 дней» отбирало задачи по дате события, а не по тому, когда шла работа.
   Стало: время берётся по отрезкам из журнала time_logs, каждый отрезок не больше 16 ч (как у дел агентства),
   идущий таймер — тоже не больше 16 ч. Время идёт тому, кто вёл таймер; период считается по датам отрезков.
   Показывается в часах, а не в календарных днях.

   Подменяется только дверь наружу: ответы REST Supabase. Часы: 2026-12-22 10:00 UTC.
   Люди: m1 — Нур-Ислам, m2 — Мираншах. Проект p1 «DeTroyd Smart», этап s1 «Монтаж».
   На бумаге:
     T1 «Монтаж ролика» (готова, ответственный m1, time_spent 60 ч — раздут таймером). Журнал:
        m1 3 ч, 2026-12-01; m2 60 ч, 2026-12-20 → не больше 16 ч. Итого 3 + 16 = 19 ч.
     T2 «Обложки» (в работе, ответственный m2, журнала нет, таймер идёт с 2026-12-19 10:00 — 72 ч) → 16 ч.
     T3 «Сценарий» (готова 2026-12-02, ответственный m1, time_spent 2 ч, журнала нет) → 2 ч одним отрезком.
     Всего 19 + 16 + 2 = 37 ч = 133 200 с.
     Кто сколько: Мираншах 16 + 16 = 32 ч (2 задачи), Нур-Ислам 3 + 2 = 5 ч (2 задачи).
     За 7 дней (с 2026-12-15 10:00): T1 — только отрезок 20-го, 16 ч; T2 — 16 ч; T3 — нет. Итого 32 ч.
     Нур-Ислам за всё время: T1 3 ч, T3 2 ч. Нур-Ислам за 7 дней — ничего.
     В блоке T1 показан как «19 ч», а не «0.8 дн».
     Идущий таймер (общая taskRunSec): 72 ч → 57 600 с; 2 ч → 7 200 с; помидор 25 мин при 2 ч хода → 1 500 с; не в работе → 0.
     Часы для «Финансов» (cycWorkSec): записано 3 600 + идущий 72 ч → 3 600 + 57 600 = 61 200 с. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const H = 3600;

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.clock.install({ time: new Date('2026-12-22T10:00:00Z') });
  const TASKS = [
    { id: 't1', title: 'Монтаж ролика', status: 'done', stage_id: 's1', project_id: 'p1', time_spent: 60 * H, timer_started: null, review_spent: 0, review_started: null, assignee_id: 'm1', created_at: '2026-11-30T09:00:00Z', completed_at: '2026-12-21T09:00:00Z' },
    { id: 't2', title: 'Обложки', status: 'active', stage_id: 's1', project_id: 'p1', time_spent: 0, timer_started: '2026-12-19T10:00:00Z', review_spent: 0, review_started: null, assignee_id: 'm2', created_at: '2026-12-18T09:00:00Z', completed_at: null },
    { id: 't3', title: 'Сценарий', status: 'done', stage_id: 's1', project_id: 'p1', time_spent: 2 * H, timer_started: null, review_spent: 0, review_started: null, assignee_id: 'm1', created_at: '2026-11-28T09:00:00Z', completed_at: '2026-12-02T09:00:00Z' }];
  const LOGS = [
    { id: 1, task_id: 't1', member_id: 'm1', seconds: 3 * H, started_at: '2026-12-01T09:00:00Z' },
    { id: 2, task_id: 't1', member_id: 'm2', seconds: 60 * H, started_at: '2026-12-20T09:00:00Z' }];
  await page.route('**/rest/v1/**', route => { const u = route.request().url();
    const J = d => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
    if (route.request().method() !== 'GET' || /offset=[1-9]/.test(u)) return J([]);
    if (/\/project_tasks\?/.test(u)) return J(TASKS);
    if (/\/time_logs\?/.test(u)) return J(LOGS);
    if (/\/project_stages\?/.test(u)) return J([{ id: 's1', name: 'Монтаж', project_id: 'p1' }]);
    if (/\/projects\?/.test(u)) return J([{ id: 'p1', status: 'active' }]);
    return J([]); });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const R = await page.evaluate(async () => {
    window.tMe = () => ({ id: 'u1', role: 'agency_owner', agency_id: 'AG', permissions: {} });
    window.agProjectAccessMode = () => 'all';
    TEAM = [{ _id: 'm1', name: 'Нур-Ислам' }, { _id: 'm2', name: 'Мираншах' }]; window.TEAM = TEAM; window.TEAM_ARCHIVED = [];
    PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', status: 'active', mrr: 0 }]; window.PROJECTS = PROJECTS;
    await window.tLoadCycles();
    const C = CYCLES, by = id => C.workTopTasks.find(x => x.tid === id) || {};
    const sum = L => L.reduce((a, t) => a + t.sec, 0);
    const p7 = _cycFilterTasks(C.workTopTasks, '7', '', 'long', 'all', 'all');
    const m1 = _cycFilterTasks(C.workTopTasks, 'all', '', 'long', 'm1', 'all');
    const m1w = _cycFilterTasks(C.workTopTasks, '7', '', 'long', 'm1', 'all');
    return { t1: by('t1').sec, t2: by('t2').sec, t3: by('t3').sec, total: C.workTotalSec,
      asg: C.workByAsg.map(x => x.name + ':' + x.total / 3600 + ':' + x.count).join(' '),
      asgF: _cycByAsg(C.workTopTasks).map(x => x.name + ':' + x.total / 3600 + ':' + x.count).join(' '),
      p7: sum(p7) / 3600, p7ids: p7.map(t => t.tid).sort().join(), p7asg: _cycByAsg(p7).map(x => x.name + ':' + x.total / 3600).join(' '),
      m1: m1.map(t => t.tid + ':' + t.sec / 3600).sort().join(), m1w: m1w.length,
      run: typeof taskRunSec === 'function' ? [
        taskRunSec({ status: 'active', timer_started: '2026-12-19T10:00:00Z' }),
        taskRunSec({ status: 'active', timer_started: new Date(Date.now() - 2 * 3600000).toISOString() }),
        taskRunSec({ status: 'active', timer_started: new Date(Date.now() - 2 * 3600000).toISOString(), timer_plan_sec: 1500 }),
        taskRunSec({ status: 'wait', timer_started: '2026-12-19T10:00:00Z' })] : [],
      fin: cycWorkSec({ status: 'active', time_spent: 3600, timer_started: '2026-12-19T10:00:00Z' }, Date.now()),
      hrs: typeof _cycHrs === 'function' ? [_cycHrs(19 * 3600000), _cycHrs(2.5 * 3600000), _cycHrs(30 * 60000)] : [] };
  });
  console.log('[В] время задачи');
  ok('отрезок журнала 60 ч засчитан как 16 ч: «Монтаж ролика» = 3 + 16 = 19 ч, а не 60 ч из time_spent', R.t1 === 19 * H, R);
  ok('таймер «Обложек» идёт 72 ч — засчитано не больше 16 ч', R.t2 === 16 * H, R);
  ok('задача без журнала («Сценарий») — 2 ч из time_spent', R.t3 === 2 * H, R);
  ok('трудозатраты всего — 37 ч (133 200 с)', R.total === 133200, R);
  console.log('[К] кто сколько работал');
  ok('время идёт тому, кто вёл таймер: Мираншах 32 ч в 2 задачах, Нур-Ислам 5 ч в 2 задачах', R.asg === 'Мираншах:32:2 Нур-Ислам:5:2', R.asg);
  ok('то же в блоке после фильтров', R.asgF === 'Мираншах:32:2 Нур-Ислам:5:2', R.asgF);
  console.log('[П] период и исполнитель');
  ok('за 7 дней — только работа этих дней: 16 ч «Монтажа» + 16 ч «Обложек» = 32 ч, «Сценария» нет', R.p7 === 32 && R.p7ids === 't1,t2', R);
  ok('за 7 дней всё время у Мираншаха — 32 ч', R.p7asg === 'Мираншах:32', R.p7asg);
  ok('фильтр «Нур-Ислам» — его собственные часы: «Монтаж ролика» 3 ч, «Сценарий» 2 ч', R.m1 === 't1:3,t3:2', R.m1);
  ok('Нур-Ислам за 7 дней — ничего', R.m1w === 0, R.m1w);
  console.log('[Т] идущий таймер — везде одинаково (Финансы, KPI, карточка проекта, Планёрка)');
  ok('таймер идёт 72 ч → 57 600 с (16 ч); идёт 2 ч → 7 200 с; помидор на 25 мин → 1 500 с; задача не в работе → 0',
    R.run.join() === '57600,7200,1500,0', R.run);
  ok('часы задачи для «Финансов»: записано 1 ч + идущий 72 ч → 3 600 + 57 600 = 61 200 с', R.fin === 61200, R.fin);
  console.log('[Ч] показ');
  ok('трудозатраты в часах: 19 ч → «19 ч», 2,5 ч → «2.5 ч», меньше часа — как раньше «30 мин»', R.hrs[0] === '19 ч' && R.hrs[1] === '2.5 ч' && R.hrs[2] === '30 мин', R.hrs);
  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
