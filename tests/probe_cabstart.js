/* probe_cabstart — с чего начинается кабинет и как он появляется.

   Владелец платформы: вход → сразу «Рост агентств» (а не «Пульс»). До данных экран прозрачный (.cab-wait),
   с данными — стартовая анимация: блоки по очереди (.cab-ci, у каждого свой номер --ci), световая линия и свечение (.cab-in);
   через 2,2 с от неё не остаётся ни класса. Повторный заход в «Рост» — без стартовой анимации.
   Агентство: вход → «Планёрка» (если доступна сотруднику; раздел из адреса — главнее). Пока Планёрка грузится —
   та же заставка, что при загрузке платформы: знак DETROYD, прыгающие точки, строка «Загружаем Планёрку…», бегущая полоса.
   Первая доска после входа — со стартовой анимацией: шапка, фильтры и каждая колонка по очереди.

   Подменяется только дверь наружу: клиент Supabase (window.SB.rpc для «Роста») и OP_IO (память) для Планёрки. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const { NOW, OP_FAKE } = require('./op_fake');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  console.log('[Г] генеральный кабинет');
  await page.evaluate(() => {
    const add = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const payload = (from, to, step) => { const B = []; for (let d = from; d <= to; d = add(d, 1)) B.push({ start: d, end: d, n: 0, prev: 0 });
      return { from, to, step, buckets: B, kpi: { new: 0, prev: 0, total: 0, before: 0, renew: 0, eligible: 0, renew_prev: 0, eligible_prev: 0, act: 0, act_base: 0, act_prev: 0, act_base_prev: 0, best: null },
        monthly: Array.from({ length: 12 }, (_, i) => ({ m: '2026-' + String(i + 1).padStart(2, '0') + '-01', new: 0, total: 0, renew: 0, eligible: 0, act: 0, base: 0 })),
        funnel: { started: 0, paid: 0, project: 0, team: 0, renew: 0, eligible: 0 }, tariffs: [], countries: [], heat: [], recent: [] }; };
    window.__growth = 0;
    const fake = { rpc: async (fn, a) => { if (fn !== 'admin_growth') return { data: null }; window.__growth++; await new Promise(r => setTimeout(r, 300)); return { data: payload(a.p_from, a.p_to, a.p_step), error: null }; },
      from: () => { const q = { select() { return q; }, eq() { return q; }, in() { return q; }, order() { return q; }, limit() { return q; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }; return q; },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {} };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    document.getElementById('bootld') && document.getElementById('bootld').classList.remove('on');
  });
  const W0 = await page.evaluate(() => { enter('general'); const p = document.querySelector('#content .gr-page'); return { page: !!p, wait: !!(p && p.classList.contains('cab-wait')) }; });
  ok('вход владельца платформы — сразу «Рост агентств»; до данных экран прозрачный', W0.page && W0.wait, W0);
  await page.waitForTimeout(420);
  const W1 = await page.evaluate(() => { const p = document.querySelector('#content .gr-page'), ci = [...p.querySelectorAll('.cab-ci')];
    return { title: document.getElementById('tb-title').textContent, nav: !!document.querySelector('#nav-general [data-gm="growth"].on'), wait: p.classList.contains('cab-wait'), intro: p.classList.contains('cab-in'),
      n: ci.length, order: ci.slice(0, 3).map(e => e.style.getPropertyValue('--ci')), kpi: ci.filter(e => e.classList.contains('gr-k')).length, anim: ci[0] && getComputedStyle(ci[0]).animationName }; });
  ok('заголовок «Рост агентств», пункт «Рост» подсвечен', W1.title === 'Рост агентств' && W1.nav, W1);
  ok('данные пришли — стартовая анимация: блоки по очереди (--ci 0, 1, 2…), 4 плитки среди них, анимация cabIn', !W1.wait && W1.intro && W1.n >= 10 && W1.order.join() === '0,1,2' && W1.kpi === 4 && W1.anim === 'cabIn', W1);
  await page.waitForTimeout(2300);
  const W2 = await page.evaluate(() => { const p = document.querySelector('#content .gr-page'); return { intro: p.classList.contains('cab-in'), ci: p.querySelectorAll('.cab-ci, [style*="--ci"]').length }; });
  ok('через 2,2 с от стартовой анимации не осталось ни класса, ни номеров', !W2.intro && W2.ci === 0, W2);
  await page.evaluate(async () => { await window.genNav('agencies'); await window.genNav('growth'); });
  await page.waitForTimeout(500);
  const W3 = await page.evaluate(() => { const p = document.querySelector('#content .gr-page'); return { wait: p.classList.contains('cab-wait'), intro: p.classList.contains('cab-in') }; });
  ok('повторный заход в «Рост» — без стартовой анимации', !W3.wait && !W3.intro, W3);

  console.log('[А] кабинет агентства');
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(300);
  const NV = await page.evaluate(() => { const was = window.agNav; let to = null; window.agNav = m => { to = m; }; try { history.replaceState(null, '', location.pathname); enterAgency(); } finally { window.agNav = was; }
    return { to, want: CAB_INTRO.want }; });
  ok('вход в кабинет агентства — сразу «Планёрка», и она ждёт стартовую анимацию', NV.to === 'planner' && NV.want === 'planner', NV);
  const LD = await page.evaluate(() => { OP.loaded = false; OP.loading = new Promise(() => {}); renderPlanner(); const h = document.getElementById('content-ag');
    return { emb: !!h.querySelector('.bootld-emb'), mark: (h.querySelector('.bootld-mark') || {}).textContent, dots: h.querySelectorAll('.bootld-ti .c').length,
      t: (h.querySelector('.bootld-t') || {}).textContent, run: !!h.querySelector('.bootld-bar-run > i'), anim: h.querySelector('.bootld-bar-run > i') && getComputedStyle(h.querySelector('.bootld-bar-run > i')).animationName }; });
  ok('пока «Планёрка» грузится — та же заставка, что у платформы: DETROYD, три прыгающие точки, «Загружаем Планёрку…», бегущая полоса',
    LD.emb && LD.mark === 'DETROYD' && LD.dots === 3 && LD.t === 'Загружаем Планёрку…' && LD.run && LD.anim === 'bootRun', LD);
  await page.evaluate(() => { OP.loading = null; return opLoad(true).then(opPaint); }); await page.waitForTimeout(250);
  const PI = await page.evaluate(() => { const w = document.querySelector('#content-ag .op-wrap'), ci = [...w.querySelectorAll('.cab-ci')];
    return { intro: w.classList.contains('cab-in'), n: ci.length, lanes: ci.filter(e => e.classList.contains('op-lane')).length, want: CAB_INTRO.want, loader: !!document.querySelector('#content-ag .bootld-emb') }; });
  ok('первая доска после входа — стартовая анимация: шапка, фильтры и все 5 колонок по очереди; заставки загрузки больше нет',
    PI.intro && PI.lanes === 5 && PI.n >= 7 && PI.want === '' && !PI.loader, PI);
  await page.waitForTimeout(2300);
  await page.evaluate(() => renderPlanner()); await page.waitForTimeout(150);
  const P2 = await page.evaluate(() => { const w = document.querySelector('#content-ag .op-wrap'); return { intro: w.classList.contains('cab-in'), ci: w.querySelectorAll('.cab-ci').length }; });
  ok('следующие перерисовки доски — без стартовой анимации', !P2.intro && P2.ci === 0, P2);

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
