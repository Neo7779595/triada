/* probe_admlayout — кабинет администратора на телефоне (390 px) и поиск по Ctrl+K.

   Подменяется только дверь наружу: клиент Supabase (window.SB).

   На бумаге.
   На 390 px ни один из пяти разделов (Обзор, Агентства, Платежи, Подписки, Настройки) не шире экрана:
   ширина документа ≤ 390 px (широкие таблицы прокручиваются в своей рамке).
   Меню: внизу экрана панель из пяти кнопок — Рост, Клиенты, Агентства, Платежи, Ещё; боковой панели на телефоне нет.
   «Ещё» открывает все семь разделов плитками; касание плитки «Подписки» открывает «Подписки» и закрывает «Ещё».
   Содержимое раздела начинается сверху экрана (не ниже 200 px).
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
  /* настоящие касания, а не click(): click() не замечает, что поверх пункта лежит затемнение */
  const M0 = await page.evaluate(async () => {
    await window.genNav('pulse'); await new Promise(r => setTimeout(r, 300));
    const bar = [...document.querySelectorAll('.m-tab')].filter(x => x.getBoundingClientRect().width > 0), last = bar[bar.length - 1].getBoundingClientRect();
    return { tabs: bar.map(x => x.textContent.trim()), inView: last.bottom <= innerHeight && last.right <= 390, side: getComputedStyle(document.querySelector('#app .side')).display,
      contentTop: Math.round(document.getElementById('content').getBoundingClientRect().top) };
  });
  let tapErr = null;
  try { await page.tap('.m-tab-more', { timeout: 3000 }); } catch (e) { tapErr = String(e).slice(0, 120); }
  await page.waitForTimeout(500);
  const pt = await page.evaluate(() => { const r = document.querySelector('#m-more-body [data-m="tariffs"]').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { x, y, n: document.querySelectorAll('#m-more-body .m-more-it').length, onItem: !!(top && top.closest('[data-m="tariffs"]')) }; });
  await page.touchscreen.tap(pt.x, pt.y); await page.waitForTimeout(700);
  const M1 = await page.evaluate(() => { const r = document.querySelector('#m-more-body').getBoundingClientRect(); return { closed: !(document.elementFromPoint(195, 300) || document.body).closest('#m-more-body') || r.height === 0, title: document.getElementById('tb-title').textContent }; });
  const M = { ...M0, tapErr, n: pt.n, onItem: pt.onItem, ...M1 };
  ok('внизу панель: Рост, Клиенты, Агентства, Платежи, Ещё — на экране целиком, боковой панели нет', JSON.stringify(M.tabs) === JSON.stringify(['Рост', 'Клиенты', 'Агентства', 'Платежи', 'Ещё']) && M.inView && M.side === 'none', M);
  ok('содержимое начинается сверху (не ниже 200 px)', M.contentTop < 200, M);
  ok('«Ещё» — 7 разделов; касание «Подписки» попадает в плитку, открывает «Подписки» и закрывает «Ещё»', !M.tapErr && M.n === 7 && M.onItem && M.closed && M.title === 'Подписки', M);

  console.log('\n[K] Ctrl+K');
  const K = await page.evaluate(async () => {
    cmdkOpen(); await new Promise(r => setTimeout(r, 300));
    const txt = cmdkList.map(x => x.t).join(' | '); cmdkClose();   /* всё, что находит поиск в генеральном кабинете */
    const run = t => { const it = cmdkList.find(x => x.t === t); if (it) it.run(); };
    run('Новое агентство'); await new Promise(r => setTimeout(r, 300));
    const agOv = document.getElementById('ov-agency'), agOpen = !!agOv && agOv.classList.contains('on') && /Новое агентство/.test(agOv.textContent);
    if (typeof closeAgency === 'function') closeAgency(); else if (agOv) agOv.classList.remove('on');
    run('Цена подписки'); await new Promise(r => setTimeout(r, 300));
    const tfOpen = document.getElementById('ov-pd2').classList.contains('on') && !!document.getElementById('sp-usd') && document.getElementById('tb-title').textContent === 'Подписки';
    pd2Close();
    return { agency: /DTR SYSTEM/.test(txt), over: /Обзор/.test(txt), pay: /Платежи/.test(txt), add: /Новое агентство/.test(txt), agOpen, tfOpen };
  });
  ok('в поиске: агентство DTR SYSTEM, разделы «Обзор» и «Платежи», действие «Новое агентство»', K.agency && K.over && K.pay && K.add, K);
  ok('«Новое агентство» открывает окно создания, «Цена подписки» — поле с ценой на странице «Подписки»', K.agOpen && K.tfOpen, K);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
