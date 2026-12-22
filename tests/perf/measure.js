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

const { setup } = require('../_fake_agency');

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
