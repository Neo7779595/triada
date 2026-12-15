/* Замеры скорости кабинета — не проба, в ./tests/run.sh не входит.
   Что меряем: загрузку страницы, вход владельца с данными, открытие каждого
   раздела (время до кадра, самая длинная задача, узлов в документе) и
   плавность открытия окон (кадры дольше 50 мс).
   «Слабое устройство» — замедление главного потока через DevTools (4 — средний
   Android, 6 — слабый). Растеризация и сборка слоёв идут в других потоках и
   не замедляются, поэтому цену размытия фона и теней здесь видно лишь
   частично: окончательно её проверяют на телефоне.
   Наружу ничего не уходит: все запросы не к 127.0.0.1 обрываются (шрифты,
   Supabase), клиент Supabase подменён записями в памяти — тот же приём, что
   в probe_bootpar.js.

   Запуск (статика должна быть поднята):
     python3 -m http.server 8899 &
     node tests/perf/measure.js 8899 4 big     — большое агентство: 40 проектов, 4000 задач
     node tests/perf/measure.js 8899 6 small   — как сейчас в бою: 7 проектов, 70 задач
   Печатает таблицу; с --json — JSON для сравнения «до/после». */
const { chromium } = require('../node_modules/playwright');
const PORT = process.argv[2] || '8899', RATE = +(process.argv[3] || 4), LABEL = process.argv[4] || 'big';
const SIZES = { big: { projects: 40, tasks: 10, ops: 3000 }, small: { projects: 7, tasks: 1, ops: 200 } };
const JSON_OUT = process.argv.includes('--json');
if (!(RATE >= 1) || !SIZES[LABEL]) { console.error('Использование: node tests/perf/measure.js <порт> <замедление ≥1> <big|small> [--json]'); process.exit(2); }

/* Большое агентство: 40 проектов, 20 человек, ~4000 задач, 3000 операций. */
const setup = (N) => {
  window.toast = () => {}; window.LIVE = false;
  window.tMe = () => ({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } });
  window.ME = window.tMe(); window.agIsOwner = () => true;
  const D = n => new Date(Date.now() - n * 86400000).toISOString();
  const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const names = ['Нур-Ислам', 'Мираншах', 'Худойберди'];
  const comp = ['DeTroyd Smart', 'DeTroyd System', 'DTR SYSTEM'];
  const T = { projects: [], profiles: [], stage_templates: [], project_stages: [], project_tasks: [], stage_history: [], task_history: [],
    project_members: [], project_contracts: [], project_cycles: [], fin_accounts: [{ id: 'a1', name: 'Касса', sort: 1 }, { id: 'a2', name: 'Банк', sort: 2 }],
    fin_ops: [], fin_plans: [{ id: 'pl1', day_of_month: 5, amount: 300000 }], fin_owners: [{ id: 'w1', name: 'Нур-Ислам', sort: 1 }],
    fin_settings: [{ id: 1, currency: 'UZS' }], fin_months: [], fin_snapshots: [], project_services: [],
    tariffs: [{ id: 'tr1', key: 'pro', name: 'Pro', price: 990000, per: 'мес', sort: 1, popular: true, limits: {}, features: [[1, 'Всё']] }],
    tariff_templates: [], project_tags: [], tools: [], kb_materials: [], task_approvals: [], time_logs: [], bookings: [], booking_members: [] };
  for (let m = 0; m < 20; m++) T.profiles.push({ id: 'm' + m, role: 'member', full_name: names[m % 3] + ' ' + (m + 1), agency_id: 'AG', created_at: D(200 - m), permissions: {} });
  const st = ['done', 'active', 'wait'], ts = ['done', 'active', 'wait', 'review'];
  let sid = 0, tid = 0;
  for (let p = 0; p < N.projects; p++) {
    const pid = 'p' + p;
    T.projects.push({ id: pid, name: comp[p % 3] + ' ' + (p + 1), status: 'active', agency_id: 'AG', created_at: D(300 - p), closed_at: null, mrr: 5000000 + p * 1000, cost: 1000000, service: 'SMM', category: 'Ритейл', tariff: 'pro' });
    T.project_services.push({ project_id: pid, service: 'SMM', tariff: 'pro', mrr: 5000000, cost: 1000000, status: 'active' });
    T.project_contracts.push({ project_id: pid, start_date: day(-100), end_date: day(200) });
    for (let k = 0; k < 4; k++) T.project_members.push({ project_id: pid, member_id: 'm' + ((p + k) % 20) });
    for (let s = 0; s < 10; s++) {
      const id = 's' + (sid++);
      T.project_stages.push({ id, project_id: pid, name: 'Этап ' + (s + 1), status: st[s % 3], due_date: day(s * 3 - 10), due_time: null, completed_at: s % 3 === 0 ? D(5) : null });
      for (let t = 0; t < N.tasks; t++) {
        const x = tid++, status = ts[x % 4];
        T.project_tasks.push({ id: 't' + x, project_id: pid, stage_id: id, title: 'Задача ' + x, status, due_date: day((x % 40) - 20), due_time: null, assignee_id: 'm' + (x % 20), assignees: ['m' + (x % 20)], time_spent: (x % 7) * 900, timer_started: null, completed_at: status === 'done' ? D(x % 30) : null, created_at: D(40 + x % 30), difficulty: 1 + x % 3, priority: x % 3, review_by: null, review_kind: null });
        if (x % 2 === 0) T.task_history.push({ task_id: 't' + x, project_id: pid, task_title: 'Задача ' + x, changed_by: 'm' + (x % 20), old_status: 'active', new_status: status, created_at: D(x % 60) });
      }
    }
  }
  for (let i = 0; i < N.ops; i++) { const inc = i % 5 !== 0;
    T.fin_ops.push({ id: 'o' + i, account_id: i % 2 ? 'a1' : 'a2', kind: inc ? 'income' : 'expense', category: inc ? 'Оплата проекта' : 'Зарплата', amount: (inc ? 1 : -1) * (100000 + i), op_date: day(-(i % 365)), project_id: 'p' + (i % N.projects), note: '', created_at: D(i % 365) }); }
  for (let i = 0; i < 300; i++) { T.bookings.push({ id: 'b' + i, agency_id: 'AG', project_id: 'p' + (i % N.projects), title: 'Съёмка ' + i, kind: 'shoot', status: 'planned', starts_at: D(30 - i % 60), ends_at: D(30 - i % 60), all_day: false, created_by: 'u1', created_at: D(2) });
    T.booking_members.push({ booking_id: 'b' + i, member_id: 'm' + (i % 20), role: 'operator' }); }
  window.__T = T;
  const chain = (t) => {
    let a = 0, b = Infinity, one = false;
    const q = {};
    q.select = () => q;
    ['order', 'eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'is', 'or', 'filter', 'match', 'contains', 'not', 'ilike', 'like', 'overlaps', 'textSearch'].forEach(k => { q[k] = () => q; });
    q.range = (x, y) => { a = x; b = y; return q; };
    q.limit = (n) => { b = a + n - 1; return q; };
    q.single = q.maybeSingle = () => { one = true; return q; };
    q.insert = q.update = q.upsert = q.delete = () => q;
    q.then = (res, rej) => Promise.resolve().then(() => {
      let rows = (T[t] || []).slice(a, b === Infinity ? undefined : b + 1).map(x => Object.assign({}, x));
      return { data: one ? (rows[0] || null) : rows, error: null, count: rows.length };
    }).then(res, rej);
    return q;
  };
  window.SB.from = (t) => chain(t);
  window.SB.rpc = () => Promise.resolve({ data: null, error: null });
  window.SB.channel = () => { const c = { on: () => c, subscribe: () => c, unsubscribe: () => {} }; return c; };
  window.SB.removeChannel = () => {};
  PROJECTS.length = 0; TEAM.length = 0;
  document.querySelectorAll('.app').forEach(x => x.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
};

(async () => {
  const b = await chromium.launch();
  try {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await page.addInitScript(() => {
    window.__lt = [];
    new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true });
  });
  const R = { label: LABEL, cpu: RATE };
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  R.load_wall = Date.now() - t0;
  const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) }; });
  await page.waitForTimeout(1500);
  const lt0 = await page.evaluate(() => window.__lt.slice());
  R.load = { ...nav, longest: Math.max(0, ...lt0.map(x => x[1])), longSum: lt0.reduce((s, x) => s + x[1], 0), nodes: await page.evaluate(() => document.getElementsByTagName('*').length) };

  await page.evaluate(setup, SIZES[LABEL] || SIZES.big);
  const boot = await page.evaluate(async () => {
    window.__lt.length = 0; const t = performance.now();
    await window.tLoadAll('agency_owner');
    const ms = performance.now() - t;
    await new Promise(r => setTimeout(r, 300));
    return { ms: Math.round(ms), longest: Math.max(0, ...window.__lt.map(x => x[1])), longSum: window.__lt.reduce((s, x) => s + x[1], 0), tasks: window.__T.project_tasks.length, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
  });
  R.boot = boot;

  const mods = ['projects', 'planner', 'deadlines', 'calendar', 'overview', 'finance', 'team', 'kpi', 'cycles', 'leaderboard', 'kb', 'tools', 'content'];
  R.tabs = {};
  for (const m of mods) {
    const r = await page.evaluate(async (m) => {
      window.__lt.length = 0; const t = performance.now(); let err = null;
      try { agNav(m); } catch (e) { err = String(e).slice(0, 120); }
      const on = document.querySelector('#app-ag .nav-i.on');
      if (!err && (!on || on.dataset.m !== m)) err = 'раздел не открылся, на экране: ' + (on ? on.dataset.m : '—');
      const sync = performance.now() - t;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const paint = performance.now() - t;
      await new Promise(r => setTimeout(r, 700));
      return { sync: Math.round(sync), paint: Math.round(paint), longest: Math.max(0, ...window.__lt.map(x => x[1])), nodes: document.getElementsByTagName('*').length, err };
    }, m);
    R.tabs[m] = r;
  }
  /* Плавность: окно часов открывается — кадры дольше 50 мс (заметный рывок). */
  const frames = async (fn) => page.evaluate(async (src) => {
    const d = []; let last = performance.now(), on = true;
    const tick = (t) => { d.push(t - last); last = t; if (on) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    try { (0, eval)(src)(); } catch (e) { return { err: String(e).slice(0, 120) }; }
    await new Promise(r => setTimeout(r, 900)); on = false;
    return { frames: d.length, worst: Math.round(Math.max(...d)), jank: d.filter(x => x > 50).length };
  }, fn);
  await page.evaluate(() => agNav('projects'));
  R.anim = {};
  R.anim.clock = await frames('() => { if (typeof _clk3Open !== "function") throw new Error("нет _clk3Open"); _clk3Open(); }');
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  R.anim.project = await frames('() => { if (!document.querySelector("#content-ag .pjh")) throw new Error("нет карточки проекта"); openProject(0); }');
  R.errs = errs.slice(0, 5);
  if (JSON_OUT) console.log(JSON.stringify(R));
  else {
    console.log(`Процессор ×${RATE}, данные: ${LABEL} (${R.boot.tasks} задач)`);
    console.log(`Загрузка: DOMContentLoaded ${R.load.dcl} мс, самая длинная задача ${R.load.longest} мс`);
    console.log(`Вход: ${R.boot.ms} мс, память JS ${R.boot.heapMB} МБ`);
    console.log('Раздел        до кадра  длинная задача  узлов');
    for (const [m, v] of Object.entries(R.tabs)) console.log(m.padEnd(13) + String(v.paint).padStart(8) + String(v.longest).padStart(16) + String(v.nodes).padStart(8) + (v.err ? '  ' + v.err : ''));
    for (const [k, v] of Object.entries(R.anim)) console.log(v.err ? `Окно ${k}: не открылось — ${v.err}` : `Окно ${k}: кадров ${v.frames} за 0,9 с, худший ${v.worst} мс, рывков ${v.jank}`);
    if (R.errs.length) console.log('Ошибки страницы:', R.errs);
  }
  const bad = R.errs.length || Object.values(R.tabs).some(v => v.err) || Object.values(R.anim).some(v => v.err);
  process.exitCode = bad ? 1 : 0;
  } finally { await b.close(); }
})();
