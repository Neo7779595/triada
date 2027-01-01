/* probe_opaudit — этап 6в Планёрки: где задачи без проекта (дела агентства) появляться не должны
   (docs/design/planner-ops.md, раздел 7). Правило владельца: KPI и «Нагрузка» — с делами агентства, отдельной строкой;
   экраны и сводки по проектам — без них.
   Подменяется только дверь наружу: SB.from отдаёт заготовленные строки и применяет .not(поле,'is',null) и .eq/.neq/.gte.
   На бумаге: проект DeTroyd Smart (p1); задача проекта t1 «Монтаж ролика» — просрочена (срок вчера), в работе, 600 с работы,
   журнал: ожидание → в работе; дела агентства (без проекта): t2 «Отчёт агентства» — просрочено (вчера), в работе, 7200 с;
   t3 «Найм дизайнера» — сделано сегодня. Ответственный у всех — Нур-Ислам.
   Ожидается — только t1, кроме «Дедлайнов»:
   · «Дедлайны»: обе задачи со сроком — t1 и t2 (слово владельца 30.12.2026: задачи агентства там тоже; подробно — probe_dlagency); лента — только проекты;
   · «Обзор»: просроченных задач 1, в работе 1;
   · «Циклы»: время в работе — у одной задачи (600 с);
   · Telegram-группа «Загрузка команды»: Нур-Ислам: 2; «Сделано за 7 дней» — закрытых 1: дела агентства в счёт (слово владельца 01.01.2027);
   · колокольчик: о новом деле агентства и его смене статуса из realtime не сообщаем (опрос и так берёт только проекты);
   · KPI и «Нагрузка» — по-прежнему с делами (их проверяет probe_kpiag). */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const setup = () => {
  const now = new Date(), day = (d) => new Date(now.getTime() + d * 86400000).toLocaleDateString('sv-SE');
  const at = (h) => new Date(now.getTime() - h * 3600000).toISOString();
  const DB = {
    projects: [{ id: 'p1', status: 'active', name: 'DeTroyd Smart', logo: 'D', agency_id: 'AG' }],
    project_members: [{ project_id: 'p1', member_id: 'u1' }],
    project_stages: [],
    project_contracts: [], project_cycles: [], project_services: [], task_approvals: [], stage_history: [],
    project_tasks: [
      { id: 't1', title: 'Монтаж ролика', assignee_id: 'u1', project_id: 'p1', status: 'active', due_date: day(-1), due_time: null, time_spent: 600, timer_started: null, created_at: at(48), completed_at: null },
      { id: 't2', title: 'Отчёт агентства', assignee_id: 'u1', project_id: null, status: 'active', due_date: day(-1), due_time: null, time_spent: 7200, timer_started: null, created_at: at(48), completed_at: null },
      { id: 't3', title: 'Найм дизайнера', assignee_id: 'u1', project_id: null, status: 'done', due_date: null, due_time: null, time_spent: 0, timer_started: null, created_at: at(48), completed_at: at(1) },
    ],
    task_history: [
      ...(window.__DB_TH || []),
      { task_id: 't1', project_id: 'p1', task_title: 'Монтаж ролика', old_status: 'wait', new_status: 'active', changed_by: 'u1', created_at: at(24) },
      { task_id: 't2', project_id: null, task_title: 'Отчёт агентства', old_status: 'wait', new_status: 'active', changed_by: 'u1', created_at: at(24) },
      { task_id: 't3', project_id: null, task_title: 'Найм дизайнера', old_status: 'active', new_status: 'done', changed_by: 'u1', created_at: at(1) },
    ],
  };
  const q = (table) => {
    let rows = (table === 'task_history' ? (window.__DB_TH || []).concat(DB.task_history) : (DB[table] || [])).slice(); const b = {};
    const self = new Proxy(b, { get(_, k) {
      if (k === 'then') return (res, rej) => Promise.resolve({ data: rows, error: null }).then(res, rej);
      if (k === 'not') return (col, op, val) => { if (op === 'is' && val === null) rows = rows.filter(r => r[col] != null); return self; };
      if (k === 'eq') return (col, val) => { rows = rows.filter(r => !(col in r) || r[col] === val); return self; };
      if (k === 'neq') return (col, val) => { rows = rows.filter(r => !(col in r) || r[col] !== val); return self; };
      if (k === 'gte') return (col, val) => { rows = rows.filter(r => !(col in r) || String(r[col]) >= String(val)); return self; };
      if (k === 'limit') return (n) => { rows = rows.slice(0, n); return self; };
      if (k === 'single' || k === 'maybeSingle') return () => Promise.resolve({ data: rows[0] || null, error: null });
      return () => self; } });
    return self;
  };
  SB.from = (t) => q(t); SB.rpc = async () => ({ data: [], error: null });
  SB.auth.getSession = async () => ({ data: { session: { access_token: 'tok-nur' } }, error: null });
  window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me;
  TEAM = [{ _id: 'u1', name: 'Нур-Ислам', role: 'member', color: '#C8E57F' }];
  PROJECTS.length = 0; PROJECTS.push({ id: 'p1', name: 'DeTroyd Smart', status: 'active' });
  window.__sent = [];
  window.fetch = async (url, o) => { window.__sent.push({ url: String(url), body: o && o.body ? JSON.parse(o.body) : null }); return { json: async () => ({ ok: true }) }; };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup);

  console.log('\n[Д] «Дедлайны»');
  const dl = await page.evaluate(async () => { await window.tLoadDeadlines(); return DEADLINES.filter(d => d.type === 'task').map(d => d.stage); });
  ok('в «Дедлайнах» — задача проекта и дело агентства со сроком, каждая один раз; дела без срока нет', dl.sort().join() === 'Монтаж ролика,Отчёт агентства', dl);
  /* лента берёт 60 последних записей журнала: 60 свежих записей дел агентства не должны вытеснить задачу проекта */
  const fd = await page.evaluate(async () => {
    const add = Array.from({ length: 60 }, (_, i) => ({ task_id: 'a' + i, project_id: null, task_title: 'Дело ' + i, old_status: 'wait', new_status: 'active', changed_by: 'u1', created_at: new Date().toISOString() }));
    window.__DB_TH = add; return true; });
  const feed = await page.evaluate(async () => { await window.tLoadDeadlines(); return DL_ACT.filter(x => x.type === 'task').map(x => x.tag); });
  ok('лента «Дедлайнов»: 60 свежих записей дел агентства не вытесняют задачу проекта — в ленте «Монтаж ролика · DeTroyd Smart»', feed.join() === 'Монтаж ролика · DeTroyd Smart', feed);

  console.log('\n[О] «Обзор»');
  const ov = await page.evaluate(async () => { window.__DB_TH = []; await window.tLoadOverview(); return { over: OVERVIEW.overdueTasks, active: OVERVIEW.tkActive, done: OVERVIEW.tkDone, trans: OVERVIEW.tTrans, v7: OVERVIEW.tV7 }; });
  ok('в «Обзоре» просроченных задач 1, в работе 1, сделанных 0 — дела агентства не считаются', ov.over === 1 && ov.active === 1 && ov.done === 0, ov);
  ok('в «Обзоре» журнал задач — только по проектам: один переход, закрытых за неделю 0', ov.trans === 1 && ov.v7 === 0, ov);

  console.log('\n[Ц] «Циклы»');
  const cy = await page.evaluate(async () => { await window.tLoadCycles(); return { n: CYCLES.workCount, sec: CYCLES.workTotalSec }; });
  ok('в «Циклах» время в работе — у одной задачи проекта, 600 с', cy.n === 1 && cy.sec === 600, cy);

  console.log('\n[Т] Telegram-группа');
  const tg = await page.evaluate(async () => {
    const box = document.createElement('div'); box.innerHTML = '<span id="tgt-sum-res"></span><span id="tgt-done-res"></span>'; document.body.appendChild(box);
    window.__sent.length = 0; await tgTeamSummary(); await tgTeamDone();
    return window.__sent.filter(s => /tg-team/.test(s.url)).map(s => s.body.text); });
  ok('«Загрузка команды»: у Нур-Ислама 2 задачи — проекта и агентства, всего активных 2', !!tg[0] && /Нур-Ислам<\/b>: 2\n/.test(tg[0]) && /Всего активных: <b>2<\/b>/.test(tg[0]), tg[0]);
  ok('«Сделано за 7 дней»: закрытых 1 — дело агентства в счёт', !!tg[1] && /Всего закрыто: <b>1<\/b>/.test(tg[1]), tg[1]);

  console.log('\n[К] колокольчик');
  const nt = await page.evaluate(() => {
    const before = NTF.length;
    _ntfTaskNew({ new: { id: 'tx', title: 'Новое дело', project_id: null, assignee_id: 'u1', created_by: 'u2', created_at: new Date().toISOString(), status: 'wait' } });
    _ntfTaskHist({ new: { task_id: 't2', project_id: null, old_status: 'wait', new_status: 'active', changed_by: 'u2', created_at: new Date().toISOString() } });
    _ntfTaskUpd({ new: { id: 't2', title: 'Отчёт агентства', project_id: null, assignee_id: 'u1', status: 'wait' } });
    _ntfTaskUpd({ new: { id: 't2', title: 'Отчёт агентства', project_id: null, assignee_id: 'u1', status: 'review', review_by: 'u1', review_kind: 'team' } });
    const mid = NTF.length;
    _ntfTaskNew({ new: { id: 'ty', title: 'Задача проекта', project_id: 'p1', assignee_id: 'u1', created_by: 'u2', created_at: new Date().toISOString(), status: 'wait' } });
    return { added: mid - before, proj: NTF.length - mid }; });
  ok('о новом деле агентства, смене его статуса и проверке колокольчик молчит (это — Планёрка и Telegram), о задаче проекта — сообщает', nt.added === 0 && nt.proj === 1, nt);

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
