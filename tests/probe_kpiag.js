/* probe_kpiag — дела агентства (задачи без проекта) и их время не попадают в KPI и «Нагрузку».
   Время дел агентства с этапа 4 Планёрки считает база (time_logs с пустым project_id); отдельной строкой в KPI
   оно появится на этапе 5 (docs/design/planner-ops.md). До этого цифры KPI — только по проектам, как были.
   Подменяется только дверь наружу: SB.from отдаёт заготовленные строки и применяет .not(поле,'is',null). */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x ? '  → ' + JSON.stringify(x) : '')); } };

const setup = () => {
  const now = new Date(), day = now.toLocaleDateString('sv-SE'), at = new Date(now.getTime() - 3600000).toISOString();
  const DB = {
    projects: [{ id: 'p1', status: 'active', name: 'DeTroyd Smart' }],
    project_members: [{ project_id: 'p1', member_id: 'u1' }],
    project_stages: [],
    project_tasks: [
      { id: 't1', title: 'Монтаж ролика', assignee_id: 'u1', project_id: 'p1', status: 'active', due_date: day, time_spent: 600, timer_started: null },
      { id: 't2', title: 'Отчёт агентства', assignee_id: 'u1', project_id: null, status: 'active', due_date: day, time_spent: 7200, timer_started: null },
      { id: 't3', title: 'Найм дизайнера', assignee_id: 'u1', project_id: null, status: 'wait', due_date: day, time_spent: 0, timer_started: null },
    ],
    time_logs: [
      { member_id: 'u1', project_id: 'p1', task_id: 't1', seconds: 1800, started_at: at, logged_at: at, kind: 'work' },
      { member_id: 'u1', project_id: null, task_id: 't2', seconds: 7200, started_at: at, logged_at: at, kind: 'work' },
    ],
  };
  const q = (table) => {
    let rows = (DB[table] || []).slice(); const b = {};
    const self = new Proxy(b, { get(_, k) {
      if (k === 'then') return (res, rej) => Promise.resolve({ data: rows, error: null }).then(res, rej);
      if (k === 'not') return (col, op, val) => { if (op === 'is' && val === null) rows = rows.filter(r => r[col] != null); return self; };
      if (k === 'single' || k === 'maybeSingle') return () => Promise.resolve({ data: rows[0] || null, error: null });
      return () => self; } });
    return self;
  };
  SB.from = q; SB.rpc = async () => ({ data: [], error: null });
  window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me;
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup);

  console.log('\n[A] KPI и «Нагрузка» (tLoadTeam)');
  const tm = await page.evaluate(async () => { window._teamRaw = null; window._tmLoading = null; await window.tLoadTeam(true);
    return { logs: (window._timeLogs || []).map(l => l.seconds), tasks: ((window._teamRaw || {}).tasks || []).map(t => t.id) }; });
  console.log('    ' + JSON.stringify(tm));
  ok('журнал времени KPI — только отрезки проектов: 1 строка, 1800 с', tm.logs.length === 1 && tm.logs[0] === 1800, tm.logs);
  ok('задачи KPI — только задачи проектов: t1', tm.tasks.length === 1 && tm.tasks[0] === 't1', tm.tasks);

  ok('без ошибок страницы', !errs.length, errs.slice(0, 3));
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})();
