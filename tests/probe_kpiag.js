/* probe_kpiag — дела агентства (задачи без проекта) в KPI и «Нагрузке» — с ними и отдельной строкой «агентство»
   (решение владельца, этап 5б Планёрки, docs/design/planner-ops.md). До 5б они в KPI и «Нагрузку» не попадали.
   Подменяется только дверь наружу: SB.from отдаёт заготовленные строки и применяет .not(поле,'is',null).
   Посчитано на бумаге: у Нур-Ислама 3 задачи — t1 проекта (в работе), t2 агентства (в работе), t3 агентства (ожидание);
   журнал: 1800 с проекта и 7200 с агентства (2 ч); в «Нагрузке» под именем — «агентство: 2 · 2 ч»;
   в KPI по проектам — строка «Дела агентства», и в ней ровно задачи t2 и t3. */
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
  window.__from = []; SB.from = (t) => { window.__from.push(t); return q(t); }; SB.rpc = async () => ({ data: [], error: null });
  window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me;
  TEAM = [{ _id: 'u1', name: 'Нур-Ислам', role: 'member', color: '#C8E57F' }];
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
    const m = TEAM[0]; return { logs: (window._timeLogs || []).map(l => l.seconds), tasks: ((window._teamRaw || {}).tasks || []).map(t => t.id), ag: m._agCnt, active: m._active, wait: m._wait }; });
  console.log('    ' + JSON.stringify(tm));
  ok('журнал времени — с отрезками дел агентства: 1800 с проекта и 7200 с агентства', JSON.stringify(tm.logs) === '[1800,7200]', tm.logs);
  ok('задачи — с делами агентства: t1, t2, t3', tm.tasks.join() === 't1,t2,t3', tm.tasks);
  ok('у Нур-Ислама 2 дела агентства; «в работе» 2 (проект + агентство), «ожидание» 1', tm.ag === 2 && tm.active === 2 && tm.wait === 1, tm);

  console.log('\n[B] «Нагрузка»: строка «агентство» под именем');
  const wl = await page.evaluate(() => { try { setTeamTab('workload'); } catch (e) { return 'ERR ' + e.message; }
    const r = Array.from(document.querySelectorAll('.wlx-tbl tbody tr')).find(tr => /Нур-Ислам/.test(tr.textContent)); return r ? (r.querySelector('.wlx-ag') || {}).textContent || '' : 'нет строки'; });
  ok('под именем — «агентство: 2 · 2 ч»', wl === 'агентство: 2 · 2 ч', wl);

  console.log('\n[C] KPI по проектам: строка «Дела агентства»');
  const kp = await page.evaluate(async () => { const nav = _kpi3NavRows('project'), real = _kpiScopeRows('project'), ag = nav.find(r => r.id === '__agency');
    const raw = { tasks: (window._teamRaw.tasks || []).map(t => Object.assign({}, t)), taskHist: [{ task_id: 't2', project_id: null, old_status: 'active', new_status: 'done', created_at: new Date().toISOString() },
      { task_id: 't1', project_id: 'p1', old_status: 'wait', new_status: 'active', created_at: new Date().toISOString() }], stageHist: [], byTask: {}, toISO: new Date().toISOString() };
    raw.tasks.forEach(t => { raw.byTask[t.id] = t; });
    const f = await _kpiFilterByScope(raw, 'project', '__agency'), p1 = await _kpiFilterByScope(raw, 'project', 'p1');
    /* сотрудник с проектами «только свои»: его дела агентства в KPI остаются (их видимость уже решила база) */
    const am = window.agProjectAccessMode, av = window.agVisibleProjectIds; window.agProjectAccessMode = () => 'assigned'; window.agVisibleProjectIds = () => new Set(['p9']);
    const mem = await _kpiFilterByScope(raw, 'member', 'u1'); window.agProjectAccessMode = am; window.agVisibleProjectIds = av;
    window.__from.length = 0; const snaps = await kpiFetchSnapshots('project', '__agency', 'vyrabotka'); const tg = await kpiUpsertTarget({ scope_kind: 'project', scope_id: '__agency', metric_key: 'vyrabotka', target: 1 });
    return { name: ag && ag.name, last: nav[nav.length - 1].id, inReal: real.some(r => r.id === '__agency'), ag: f.tasks.map(t => t.id), agH: f.taskHist.map(h => h.task_id), p1: p1.tasks.map(t => t.id),
      mem: mem.tasks.map(t => t.id), snaps, tg, from: window.__from.slice() }; });
  ok('в навигации KPI по проектам последней строкой — «Дела агентства»', kp.name === 'Дела агентства' && kp.last === '__agency', kp);
  ok('…но это не проект: в счётчик, агрегат «Все», лидерборд и окно цели не входит', !kp.inReal, kp);
  ok('в строке «Дела агентства» — ровно дела агентства (t2, t3) и их история (t2), в проекте — только его задача (t1)', kp.ag.join() === 't2,t3' && kp.agH.join() === 't2' && kp.p1.join() === 't1', kp);
  ok('сотрудник с областью «только свои проекты»: свои дела агентства в KPI остаются (t2, t3), чужой проект — нет', kp.mem.join() === 't2,t3', kp.mem);
  ok('снимков и целей у «Дел агентства» нет — в kpi_snapshots и kpi_targets с таким id не ходим', Array.isArray(kp.snaps) && !kp.snaps.length && kp.tg === null && !kp.from.length, kp);

  ok('без ошибок страницы', !errs.length, errs.slice(0, 3));
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})();
