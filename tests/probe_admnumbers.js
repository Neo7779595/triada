/* probe_admnumbers — кабинет администратора показывает честные деньги.

   Свои кабинеты (is_own) — не клиенты: тариф им нужен ради лимитов, но выручкой они не бывают. Замороженный не платит.
   Сумы и доллары — разные деньги: складывать их в одно число нельзя.
   Подменяется только дверь наружу: клиент Supabase (window.SB). Агентства и тарифы кладутся в те же массивы,
   что заполняет загрузка из базы (AGENCIES, TARIFFS), дальше работает настоящая отрисовка.

   На бумаге. Агентства:
     a1 ELITE 649 000 — свой, a2 EMPIRE 749 000 — свой, a3 STARTER 159 000 — свой,
     a4 SOLO 29 000 — заморожен, a5 CORE 249 000 — клиент, работает, a6 DEMO 0 — триал, a7 CORE — триал на платном тарифе.
   Выручка платформы = только a5 = 249 000 сум/мес; ARR = 249 000 × 12 = 2 988 000; платящих 1;
   средний чек = 249 000 / 1 = 249 000, медиана одного числа — 249 000.
   Заказы, подтверждённые в этом месяце:
     159 000 сум (a5) + $21 (продление a5) + 50 000 сум заказа без агентства (новый кабинет ещё не создан) — считаются;
     $54.92 и 649 000 сум от своего a1 — нет; 100 000 сум прошлого месяца — нет.
   Плитка «Оплачено в этом месяце»: 159 000 + 50 000 = 209 000 сум и отдельно $21. Старый код складывал всё.
   Страница тарифов: на CORE 2 агентства (a5 и триал a7), на STARTER 1, на ELITE 1; MRR платформы 249 000; платящих 1;
   популярный тариф среди платящих — DTR CORE.
   Карточка замороженного a4: вместо «MRR 29 000» — «заморожен»; у своего a1 — «свой кабинет». */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const T = [['DEMO', 0], ['SOLO', 29000], ['TEAM', 99000], ['STARTER', 159000], ['CORE', 249000], ['ELITE', 649000], ['EMPIRE', 749000]]
  .map(([n, p], i) => ({ key: 'dtr_' + n.toLowerCase(), name: 'DTR ' + n, price: p, per: p ? 'мес' : 'бесплатно', sort: i, pop: false,
    limits: n === 'DEMO' ? { is_trial: true, projects: 1 } : { projects: 5 }, feats: [[1, 'Все модули']] }));
const AG = [
  ['a1', 'DeTroyd Smart', 'dtr_elite', 'active', true],
  ['a2', 'DeTroyd System', 'dtr_empire', 'active', true],
  ['a3', 'DTR SYSTEM', 'dtr_starter', 'active', true],
  ['a4', 'DeTroyd Smart', 'dtr_solo', 'suspended', false],
  ['a5', 'DTR SYSTEM', 'dtr_core', 'active', false],
  ['a6', 'DeTroyd System', 'dtr_demo', 'trial', false],
  ['a7', 'DTR SYSTEM', 'dtr_core', 'trial', false]
].map(([id, name, plan, status, own]) => ({ id, name, slug: id, plan, status, isOwn: own, mrr: 0, vertical: '—', accent: '#37E6C8', owner: 'owner',
  employees: 2, clients: 1, projects: 1, modules: {}, active: 'сегодня', lastSeenTs: Date.now() }));

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(([T, AG]) => {
    const now = new Date(), thisM = new Date(now.getFullYear(), now.getMonth(), Math.min(now.getDate(), 2), 12).toISOString();
    const lastM = new Date(now.getFullYear(), now.getMonth() - 1, 15, 12).toISOString();
    const o = (id, ag, cur, base, at, renew) => ({ id, agency_id: renew ? null : ag, renew_agency_id: renew ? ag : null, ag_name: ag, tariff_key: 'dtr_core', currency: cur,
      base_amount: base, amount: base, months: 1, status: 'provisioned', confirmed_at: at, created_at: at });
    const orders = [o('o1', 'a5', 'UZS', 159000, thisM), o('o2', 'a1', 'USD', 54.92, thisM), o('o3', 'a5', 'USD', 21, thisM, true),
      o('o4', 'a1', 'UZS', 649000, thisM), o('o5', 'a5', 'UZS', 100000, lastM), o('o6', null, 'UZS', 50000, thisM)];
    const q = (table) => { const api = { select() { return api; }, eq() { return api; }, lt() { return api; }, order() { return api; }, in() { return api; }, limit() { return api; },
      gt() { return api; }, gte() { return api; }, single() { return api; }, maybeSingle() { return api; }, update() { return api; },
      then(res) { return Promise.resolve({ data: table === 'orders' ? orders : table === 'tariffs' ? [] : [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: () => Promise.resolve({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
      functions: { invoke: async () => ({ data: null, error: null }) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.PLATFORM_SETTINGS = { pay_card: '8600 1234 5678 9012', pay_admin_chat: '1' };
    TARIFFS.length = 0; T.forEach(t => TARIFFS.push({ ...t }));
    AGENCIES.length = 0; AG.forEach(a => AGENCIES.push({ ...a }));
    const el = document.getElementById('content');
    for (let x = el; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).display === 'none') x.style.display = 'block';
  }, [T, AG]);

  console.log('[В] выручка платформы');
  const E = await page.evaluate(async () => { await window.genNav('agencies'); await new Promise(r => setTimeout(r, 300)); const e = window.CC.economics(); return { own: e.own, arr: e.arr, paying: e.paying }; });
  ok('выручка — только клиент a5: 249 000 сум/мес, ARR 2 988 000, платящих 1 (свои кабинеты и заморозка не в счёт)',
    E.own === 249000 && E.arr === 2988000 && E.paying === 1, E);
  const own = await page.evaluate(() => ['a1', 'a2', 'a3', 'a4', 'a5', 'a7'].map(id => window.CC.ownMrr(AGENCIES.find(a => a.id === id))));
  ok('доход по агентствам: свои 0, 0, 0; заморожен 0; клиент 249 000; триал на CORE 0', JSON.stringify(own) === JSON.stringify([0, 0, 0, 0, 249000, 0]), own);

  console.log('\n[П] платежи');
  const P = await page.evaluate(async () => {
    await window.genNav('payments'); await new Promise(r => setTimeout(r, 2000));   /* числа на плитках докручиваются анимацией */
    const tile = Array.from(document.querySelectorAll('#content .cc-tile')).find(x => /Оплачено в этом месяце/.test(x.textContent));
    return tile ? { v: tile.querySelector('.v').textContent.replace(/\s+/g, ' ').trim(), all: tile.textContent.replace(/\s+/g, ' ').trim() } : null;
  });
  const digits = s => (s || '').replace(/[^\d$.,]/g, '');
  ok('«Оплачено в этом месяце» — 209 000 сум (заказ без агентства в счёт), без своих кабинетов и без долларов внутри суммы', P && digits(P.v) === '209000', P);
  ok('доллары показаны отдельно: $21 (свои $54.92 не в счёт)', P && /\$\s?21(?![\d.])/.test(P.all) && !/54[.,]92/.test(P.all), P);

  console.log('\n[Т] тарифы');
  const R = await page.evaluate(async () => {
    await window.genNav('tariffs'); await new Promise(r => setTimeout(r, 2000));
    const cards = {}; document.querySelectorAll('#content .price-card').forEach(c => { cards[c.querySelector('.pl-name').textContent.trim()] = (c.querySelector('.pl-meta').textContent.match(/\d+/) || [''])[0]; });
    const kpis = Array.from(document.querySelectorAll('#content .kpi')).map(k => k.textContent.replace(/\s+/g, ' ').trim());
    return { cards, kpis };
  });
  ok('на карточках тарифов настоящие счётчики: CORE 2, STARTER 1, ELITE 1, SOLO 1, TEAM 0',
    R.cards['DTR CORE'] === '2' && R.cards['DTR STARTER'] === '1' && R.cards['DTR ELITE'] === '1' && R.cards['DTR SOLO'] === '1' && R.cards['DTR TEAM'] === '0', R.cards);
  const k = R.kpis;
  ok('MRR платформы 249 000, платящих 1', k[0] && digits(k[0]).startsWith('249000') && k[1] && /Платящих агентств\s*1(?!\d)/.test(k[1]), k);
  ok('средний чек 249 000 и медиана 249 000 (триал на платном тарифе не в счёт)', k[2] && /Средний чек\s*249\s?000/.test(k[2].replace(/\u202F|\u00A0/g, ' ')) && /медиана:\s*249\s?000/.test(k[2].replace(/\u202F|\u00A0/g, ' ')), k[2]);
  ok('популярный тариф среди платящих — DTR CORE, а не несуществующий Pro', k[3] && /DTR CORE/.test(k[3]) && !/\bPro\b/.test(k[3]), k[3]);

  console.log('\n[К] карточка агентства');
  const D = await page.evaluate(() => {
    const row = id => { openDrawer(id); const d = document.querySelector('#drawer, .drawer.on, .drawer'); const t = d ? d.textContent.replace(/\s+/g, ' ') : ''; const m = t.match(/MRR\s*(.{0,20})/); return m ? m[1].trim() : t.slice(0, 80); };
    return { a4: row('a4'), a1: row('a1'), a5: row('a5'), a7: row('a7') };
  });
  ok('замороженный: «заморожен», а не цена тарифа 29 000', /^заморожен/.test(D.a4) && !/29/.test(D.a4), D);
  ok('свой кабинет: «свой кабинет», триал — «триал», клиент — 249 000', /^свой кабинет/.test(D.a1) && /^триал/.test(D.a7) && /^249/.test(D.a5.replace(/\s/g, '')), D);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
