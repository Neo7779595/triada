/* probe_admlayout — кабинет администратора на телефоне (390 px) и поиск по Ctrl+K.

   Подменяется только дверь наружу: клиент Supabase (window.SB).

   На бумаге.
   На 390 px ни один из пяти разделов (Обзор, Агентства, Платежи, Тарифы, Настройки) не шире экрана:
   ширина документа ≤ 390 px (широкие таблицы прокручиваются в своей рамке).
   Меню: кнопка «Открыть меню» в шапке видна; панель разделов сначала за левым краем (правее 0 её нет),
   по кнопке выезжает (левый край = 0) и закрывается выбором раздела; содержимое раздела начинается сверху
   экрана (не ниже 200 px), а не под панелью высотой в экран.
   Ctrl+K в генеральном кабинете: есть агентство «DTR SYSTEM», разделы «Обзор» и «Платежи», действие «Новое агентство». */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const q = () => { const api = { select() { return api; }, eq() { return api; }, in() { return api; }, gte() { return api; }, order() { return api; }, limit() { return api; }, or() { return api; }, lt() { return api; }, gt() { return api; },
      maybeSingle() { return api; }, single() { return api; }, then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: async () => ({ data: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, functions: { invoke: async () => ({}) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.PLATFORM_SETTINGS = { pay_card: '8600 1234 5678 9012' };
    TARIFFS.length = 0; [['STARTER', 159000], ['CORE', 249000], ['EMPIRE', 749000]].forEach(([n, p], i) => TARIFFS.push(buFillQuarter({ key: 'dtr_' + n.toLowerCase(), name: 'DTR ' + n, price: p, price_usd: 20, per: 'мес', sort: i, pop: false, limits: { projects: 5 }, feats: [[1, 'Все модули']] })));
    AGENCIES.length = 0;
    [['DeTroyd Smart', 'dtr_starter', 'active', false], ['DTR SYSTEM', 'dtr_core', 'suspended', false], ['DeTroyd System', 'dtr_empire', 'active', true]].forEach(([name, plan, status, own], i) =>
      AGENCIES.push({ id: 'a' + i, name, slug: 'detroyd-' + i, plan, status, isOwn: own, mrr: 0, vertical: 'SMM и контент', accent: '#37E6C8', owner: 'Нур-Ислам', employees: 6, clients: 2, projects: 4, modules: {}, active: 'сегодня', lastSeenTs: Date.now() }));
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  });

  console.log('[Ш] ширина разделов на 390 px');
  const W = await page.evaluate(async () => {
    const out = {};
    for (const m of ['pulse', 'agencies', 'payments', 'tariffs', 'settings']) {
      await window.genNav(m); await new Promise(r => setTimeout(r, 350));
      out[m] = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
    }
    return out;
  });
  const wide = Object.entries(W).filter(([, w]) => w > 391);
  ok('ни один раздел не шире 390 px', wide.length === 0, W);

  console.log('\n[М] меню на телефоне');
  const M = await page.evaluate(async () => {
    await window.genNav('pulse'); await new Promise(r => setTimeout(r, 300));
    const btn = document.querySelector('#app .topbar2 .nav-toggle'), side = document.querySelector('#app .side');
    const vis = !!btn && getComputedStyle(btn).display !== 'none' && btn.getBoundingClientRect().width > 0;
    const closedRight = Math.round(side.getBoundingClientRect().right);
    const contentTop = Math.round(document.getElementById('content').getBoundingClientRect().top);
    if (btn) btn.click(); await new Promise(r => setTimeout(r, 400));
    const openLeft = Math.round(side.getBoundingClientRect().left);
    side.querySelector('.nav-i[data-gm="tariffs"]').click(); await new Promise(r => setTimeout(r, 500));
    return { vis, closedRight, contentTop, openLeft, closed: !side.classList.contains('open'), title: document.getElementById('tb-title').textContent };
  });
  ok('в шапке есть кнопка «Открыть меню»', M.vis, M);
  ok('панель закрыта за краем, содержимое начинается сверху (не ниже 200 px)', M.closedRight <= 0 && M.contentTop < 200, M);
  ok('по кнопке панель выезжает, выбор раздела её закрывает и открывает «Тарифы»', M.openLeft === 0 && M.closed && M.title === 'Тарифы', M);

  console.log('\n[K] Ctrl+K');
  const K = await page.evaluate(async () => {
    cmdkOpen(); await new Promise(r => setTimeout(r, 300));
    const txt = cmdkList.map(x => x.t).join(' | '); cmdkClose();   /* всё, что находит поиск в генеральном кабинете */
    return { agency: /DTR SYSTEM/.test(txt), over: /Обзор/.test(txt), pay: /Платежи/.test(txt), add: /Новое агентство/.test(txt) };
  });
  ok('в поиске: агентство DTR SYSTEM, разделы «Обзор» и «Платежи», действие «Новое агентство»', K.agency && K.over && K.pay && K.add, K);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
