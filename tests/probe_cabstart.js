/* probe_cabstart — с чего начинается кабинет и как он появляется.

   Владелец платформы: вход → сразу «Рост агентств» (а не «Пульс»). Пока данные идут (здесь 1 с), экран скрыт —
   проверяем то, что видно глазу (visibility), а не класс. С данными — стартовая анимация: блоки поднимаются по очереди
   (у каждого своя задержка: 80, 140, 200… мс), световая линия и свечение (.cab-in); через 2,2 с класса нет,
   а собственные анимации карточек не запускаются второй раз (экран не мигает). Повторный заход в «Рост» — без анимации;
   выход и вход заново в той же вкладке — снова с анимацией; ушли из «Роста» до данных — анимация не ждёт следующего захода.
   Агентство: вход → «Планёрка» (если доступна сотруднику; раздел из адреса — главнее). Пока Планёрка грузится —
   та же заставка, что при загрузке платформы: знак DETROYD, прыгающие точки, строка «Загружаем Планёрку…», бегущая полоса.
   Первая доска после входа — со стартовой анимацией: шапка, фильтры и каждая колонка по очереди; перерисовка доски
   во время вступления (реалтайм) свечение не обрывает. Сотрудник без «Планёрки» — заставка не взводится.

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
    const fake = { rpc: async (fn, a) => { if (fn !== 'admin_growth') return { data: null }; window.__growth++; await new Promise(r => setTimeout(r, window.__delay || 300)); return { data: payload(a.p_from, a.p_to, a.p_step), error: null }; },
      from: () => { const q = { select() { return q; }, eq() { return q; }, in() { return q; }, order() { return q; }, limit() { return q; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }; return q; },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {} };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    document.getElementById('bootld') && document.getElementById('bootld').classList.remove('on');
  });
  /* вступление — анимации блоков с id «cabIntro» */
  await page.evaluate(() => { window.__intro = r => r.getAnimations({ subtree: true }).filter(a => a.id === 'cabIntro'); });
  await page.evaluate(() => { window.__delay = 1000; enter('general'); });
  await page.waitForTimeout(600);
  const W0 = await page.evaluate(() => { const p = document.querySelector('#content .gr-page'); return { page: !!p, vis: p && getComputedStyle(p).visibility, wait: !!(p && p.classList.contains('cab-wait')) }; });
  ok('вход владельца платформы — сразу «Рост агентств»; данные ещё идут (0,6 с из 1 с) — экран не виден глазу', W0.page && W0.wait && W0.vis === 'hidden', W0);
  await page.waitForTimeout(600);
  const W1 = await page.evaluate(() => { const p = document.querySelector('#content .gr-page'), A = __intro(p);
    return { title: document.getElementById('tb-title').textContent, nav: !!document.querySelector('#nav-general [data-gm="growth"].on'), vis: getComputedStyle(p).visibility, intro: p.classList.contains('cab-in'),
      n: A.length, delays: A.map(a => a.effect.getTiming().delay).sort((x, y) => x - y).slice(0, 3), kpi: A.filter(a => a.effect.target.classList.contains('gr-k')).length }; });
  ok('заголовок «Рост агентств», пункт «Рост» подсвечен', W1.title === 'Рост агентств' && W1.nav, W1);
  ok('данные пришли — экран виден и собирается: блоки по очереди (задержки 80, 140, 200 мс), 4 плитки среди них, линия и свечение',
    W1.vis === 'visible' && W1.intro && W1.n >= 10 && W1.delays.join() === '80,140,200' && W1.kpi === 4, W1);
  await page.waitForTimeout(2300);
  const W2 = await page.evaluate(() => { const p = document.querySelector('#content .gr-page');
    const again = [...p.querySelectorAll('.gr-card, .gr-k')].flatMap(e => e.getAnimations()).filter(a => a.animationName && a.playState === 'running');
    return { intro: p.classList.contains('cab-in'), left: __intro(p).filter(a => a.playState !== 'finished').length, again: again.map(a => a.animationName) }; });
  ok('через 2,2 с вступление закончено, а карточки не проявляются второй раз (экран не мигает)', !W2.intro && W2.left === 0 && W2.again.length === 0, W2);
  await page.evaluate(async () => { window.__delay = 300; await window.genNav('agencies'); await window.genNav('growth'); });
  await page.waitForTimeout(500);
  const W3 = await page.evaluate(() => { const p = document.querySelector('#content .gr-page'); return { wait: p.classList.contains('cab-wait'), intro: p.classList.contains('cab-in'), n: __intro(p).length }; });
  ok('повторный заход в «Рост» — без стартовой анимации', !W3.wait && !W3.intro && W3.n === 0, W3);
  await page.evaluate(() => { enter('general'); });   /* вышли и вошли снова в той же вкладке */
  await page.waitForTimeout(150);
  const W4 = await page.evaluate(() => { const p = document.querySelector('#content .gr-page'); return { wait: p.classList.contains('cab-wait') }; });
  await page.waitForTimeout(400);
  const W5 = await page.evaluate(() => { const p = document.querySelector('#content .gr-page'); return { intro: p.classList.contains('cab-in'), n: __intro(p).length }; });
  ok('вход заново в той же вкладке — «Рост» снова собирается со стартовой анимацией', W4.wait && W5.intro && W5.n >= 10, { W4, W5 });
  await page.waitForTimeout(2300);
  const W6 = await page.evaluate(async () => { window.__delay = 800; window.goGeneral(); await window.genNav('agencies'); const w = CAB_INTRO.want;
    await new Promise(r => setTimeout(r, 900)); await window.genNav('growth'); await new Promise(r => setTimeout(r, 400));
    const p = document.querySelector('#content .gr-page'); return { want: w, intro: p.classList.contains('cab-in'), n: __intro(p).length }; });
  ok('ушли из «Роста» до данных — анимация не ждёт и не играет при следующем заходе', W6.want === '' && !W6.intro && W6.n === 0, W6);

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
  const PI = await page.evaluate(() => { const w = document.querySelector('#content-ag .op-wrap'), A = __intro(w);
    return { intro: w.classList.contains('cab-in'), n: A.length, lanes: A.filter(a => a.effect.target.classList.contains('op-lane')).length, want: CAB_INTRO.want, loader: !!document.querySelector('#content-ag .bootld-emb') }; });
  ok('первая доска после входа — стартовая анимация: шапка, фильтры и все 5 колонок по очереди; заставки загрузки больше нет',
    PI.intro && PI.lanes === 5 && PI.n >= 7 && PI.want === '' && !PI.loader, PI);
  await page.evaluate(() => renderPlanner()); await page.waitForTimeout(50);   /* реалтайм перерисовал доску посреди вступления */
  const PR = await page.evaluate(() => document.querySelector('#content-ag .op-wrap').classList.contains('cab-in'));
  ok('перерисовка доски во время вступления не обрывает свечение и линию', PR === true, PR);
  await page.waitForTimeout(2300);
  await page.evaluate(() => renderPlanner()); await page.waitForTimeout(150);
  const P2 = await page.evaluate(() => { const w = document.querySelector('#content-ag .op-wrap'); return { intro: w.classList.contains('cab-in'), n: __intro(w).filter(a => a.playState === 'running').length }; });
  ok('следующие перерисовки доски — без стартовой анимации', !P2.intro && P2.n === 0, P2);
  const NP = await page.evaluate(() => { const was = window.agNav, wc = window.agCanView; CAB_INTRO.arm('planner');
    window.agNav = () => {}; window.agCanView = m => m !== 'planner'; try { enterAgency(); } finally { window.agNav = was; window.agCanView = wc; } return CAB_INTRO.want; });
  ok('сотрудник без «Планёрки» — стартовая анимация не взводится (и прошлый вход её не оставил)', NP === '', NP);

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
