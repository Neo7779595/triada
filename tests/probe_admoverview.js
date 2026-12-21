/* probe_admoverview — «Обзор» кабинета администратора на настоящих деньгах и сроках оплаты.

   Подменяется только дверь наружу: клиент Supabase (window.SB). Строки агентств (оплачено до, свой кабинет, статус)
   и заказы отдаются из подмены.

   На бумаге (T — сегодня по Ташкенту):
     a1 работает, оплачено до T+3   — платит, продление на этой неделе;
     a2 работает, оплачено до T+9   — платит, продление не на этой неделе;
     a3 заморожен, оплачено до T−19 — не платит;
     a4 свой кабинет                — не клиент;
     a5 работает, оплачено до T−2   — просрочено, «платит» не считается;
     a6 триал.
   Клиенты без триала: a1, a2, a3, a5 — 4; платят сейчас a1 и a2 — «2 из 4».
   Заказы этого месяца: 159 000 сум (a1) и $21 (продление a2) — в «Поступило»; 649 000 сум своего a4 — нет;
   чек $42 от a3 на проверке — «Ждут подтверждения 1 · $42».
   «Сделать сегодня» — 4 строки по порядку: подтвердить оплату a3 ($42), a1 — через 3 дня, a5 — просрочено на 2 дня, a3 заморожен.
   Столбец текущего месяца — 159 (тыс. сум), под ним $21.
   Кнопка «Проверить» ведёт в «Платежи», «Открыть» — в карточку агентства. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const T0 = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const add = n => { const d = new Date(T0 + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(([U]) => {
    const now = new Date(Date.now() - 3600e3).toISOString();
    const rows = [['a1', U.p3, false, 'active'], ['a2', U.p9, false, 'active'], ['a3', U.m19, false, 'suspended'], ['a4', null, true, 'active'], ['a5', U.m2, false, 'active'], ['a6', null, false, 'trial']]
      .map(([id, paid_until, is_own, status]) => ({ id, paid_until, is_own, status }));
    const o = (id, ag, renew, cur, amt, st) => ({ id, created_at: now, confirmed_at: st === 'provisioned' ? now : null, agency_id: renew ? null : ag, renew_agency_id: renew ? ag : null,
      ag_name: { a1: 'DeTroyd Smart', a2: 'DTR SYSTEM', a3: 'DeTroyd System', a4: 'DeTroyd Smart' }[ag], tariff_key: 'dtr_core', tariff_name: 'DTR CORE', months: amt === 42 ? 3 : 1, currency: cur, base_amount: amt, status: st });
    const orders = [o('o1', 'a1', false, 'UZS', 159000, 'provisioned'), o('o2', 'a2', true, 'USD', 21, 'provisioned'), o('o3', 'a4', false, 'UZS', 649000, 'provisioned'), o('o4', 'a3', true, 'USD', 42, 'receipt')];
    window.__q = {};
    const q = (table) => { const api = { select() { return api; }, eq() { return api; }, in(k, v) { window.__q[table + '.in'] = v; return api; }, gte() { return api; }, lt() { return api; }, order() { return api; }, limit() { return api; },
      gt() { return api; }, or() { return api; }, single() { return api; }, maybeSingle() { return api; }, update() { return api; },
      then(res) { return Promise.resolve({ data: table === 'agencies' ? rows : table === 'orders' ? orders : [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: async () => ({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
      functions: { invoke: async () => ({ data: null, error: null }) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.LIVE = true;
    const nm = { a1: 'DeTroyd Smart', a2: 'DTR SYSTEM', a3: 'DeTroyd System', a4: 'DeTroyd Smart', a5: 'DTR SYSTEM', a6: 'DeTroyd System' };
    AGENCIES.length = 0;
    rows.forEach(r => AGENCIES.push({ id: r.id, name: nm[r.id] + ' ' + r.id, slug: r.id, plan: 'dtr_core', status: r.status, isOwn: r.is_own, mrr: 0, vertical: '—', accent: '#37E6C8', owner: 'Нур-Ислам',
      employees: 1, clients: 1, projects: 1, modules: {}, active: 'сегодня', lastSeenTs: Date.now() }));
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  }, [{ p3: add(3), p9: add(9), m19: add(-19), m2: add(-2) }]);
  const R = await page.evaluate(async () => {
    await window.genNav('pulse'); await new Promise(r => setTimeout(r, 400));
    const tiles = Array.from(document.querySelectorAll('#content .gv-tile')).map(t => t.textContent.replace(/\s+/g, ' ').trim());
    const todo = Array.from(document.querySelectorAll('#content .gv-it')).map(t => ({ h: t.querySelector('.gv-h').textContent, b: t.querySelector('button').textContent, go: t.querySelector('button').getAttribute('onclick') }));
    const cols = Array.from(document.querySelectorAll('#content .gv-col')).map(c => c.textContent.replace(/\s+/g, ' ').trim());
    return { tiles, todo, cols, title: document.getElementById('tb-title').textContent, q: window.__q, old: /NRR|Quick Ratio|HHI|Take rate/i.test(document.getElementById('content').textContent) };
  });
  const sp = s => (s || '').replace(/[\u00a0\u202f]/g, ' ');
  console.log('[П] плитки');
  ok('раздел называется «Обзор»; NRR, Quick Ratio, HHI и take rate на нём нет', R.title === 'Обзор' && !R.old, R.title);
  ok('«Поступило в этом месяце»: 159 000 сум и отдельно $21 — свой кабинет не в счёт', /159 000\s*сум/.test(sp(R.tiles[0])) && /\$21\b/.test(R.tiles[0]) && !/649/.test(R.tiles[0]), R.tiles[0]);
  ok('«Платят сейчас 2 из 4»: просроченный и замороженный не платят, свой и триал не клиенты', /Платят сейчас\s*2\s*из 4/.test(R.tiles[1]), R.tiles[1]);
  ok('«Продления за 7 дней 1» — оплата до T+3, а T+9 — нет', /Продления за 7 дней\s*1(?!\d)/.test(R.tiles[2]) && /a1/.test(R.tiles[2]) && !/a2/.test(R.tiles[2]), R.tiles[2]);
  ok('«Ждут подтверждения 1 · $42»', /Ждут подтверждения\s*1(?!\d)/.test(R.tiles[3]) && /\$42/.test(R.tiles[3]), R.tiles[3]);
  ok('заказы грузятся только подтверждённые и на проверке', JSON.stringify(R.q['orders.in']) === JSON.stringify(['provisioned', 'receipt']), R.q);

  console.log('\n[С] сделать сегодня');
  const h = R.todo.map(t => t.h);
  ok('4 строки по порядку: чек a3, продление a1 через 3 дня, просрочка a5 на 2 дня, заморозка a3',
    h.length === 4 && /^Подтвердить оплату/.test(h[0]) && /a1 — оплата заканчивается через 3 дня/.test(h[1]) && /a5 — оплата просрочена на 2 дня/.test(h[2]) && /a3 заморожен/.test(h[3]), h);
  ok('«Проверить» ведёт в «Платежи», «Открыть» — в карточку агентства',
    R.todo[0].b === 'Проверить' && /genNav\('payments'\)/.test(R.todo[0].go) && R.todo[1].b === 'Открыть' && R.todo[1].go === "openDrawer('a1')", R.todo.slice(0, 2));

  console.log('\n[Г] график');
  const last = R.cols[R.cols.length - 1];
  ok('6 месяцев; текущий — 159 тыс. сум и $21 под ним', R.cols.length === 6 && /^159\b/.test(last) && /\$21/.test(last), R.cols);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
