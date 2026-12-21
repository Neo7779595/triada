/* probe_payreq — админка «Платежи»: реквизиты и цены в долларах можно сохранить.

   Карточка «Реквизиты и бот» стоит в сетке рядом с «Историей» и ограничена по высоте. Раньше кнопка
   «Сохранить реквизиты» уходила под обрез карточки и её не было видно (после полей Visa — тем более).
   Подменяется только дверь наружу: клиент Supabase (window.SB).

   На бумаге: окно ноутбука 1366×760 — карточка не выше 760 − 240 = 520 px; кнопка сохранения целиком внутри неё.
   Карта Visa — 16 цифр и начинается с 4: «4169 5858 0000 777» (15 цифр) не сохраняется, «4169 5858 0000 7777» — да.
   В «Ценах в долларах» 10 продаваемых тарифов: DEMO (пробный, 0 сум) и скрытый (sort 120) не показаны. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const T = [{ key: 'dtr_demo', name: 'DTR DEMO', price: 0, sort: 0, limits: { projects: 1, is_trial: true } }]
  .concat(['SOLO', 'TEAM', 'STARTER', 'CORE', 'PRO', 'STUDIO', 'AGENCY', 'MASTER', 'ELITE', 'EMPIRE'].map((n, i) => ({
    key: 'dtr_' + n.toLowerCase(), name: 'DTR ' + n, price: 100000 * (i + 1), quarterly_price: 200000 * (i + 1), price_usd: 8 * (i + 1), quarterly_price_usd: 16 * (i + 1), sort: i + 1, limits: { projects: 5 * (i + 1) } })))
  .concat([{ key: 'dtr_hidden', name: 'скрытый', price: 1000, sort: 120, limits: {} }]);

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1366, height: 760 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate((T) => {
    window.__saved = [];
    const orders = Array.from({ length: 20 }, (_, i) => ({ id: 'o' + i, ag_name: 'DeTroyd Smart', ag_slug: 'detroyd-smart', amount: 249437, currency: 'UZS',
      status: 'provisioned', confirmed_by: 'manual', created_at: new Date(Date.UTC(2026, 11, 20 - i)).toISOString() }));
    const q = (table) => { const api = { select() { return api; }, eq() { return api; }, lt() { return api; }, order() { return api; }, in() { return api; }, limit() { return api; }, gt() { return api; }, single() { return api; }, update() { return api; },
      then(res) { return Promise.resolve({ data: table === 'orders' ? orders : table === 'tariffs' ? T : [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: () => Promise.resolve({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.PLATFORM_SETTINGS = { pay_card: '8600 1234 5678 9012', pay_holder: 'MIRANSHAH', pay_admin_chat: '123456789', pay_host: 'https://detroyd.com' };
    window.tSavePlatformSettings = async (p) => { window.__saved.push(p); return true; };
    try { TARIFFS.length = 0; T.forEach(t => TARIFFS.push({ ...t })); } catch (_) {}
  }, T);
  await page.evaluate(async () => {
    const el = document.getElementById('content');
    for (let x = el; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).display === 'none') x.style.display = 'block';
    await window.genNav('payments');
  });
  await page.waitForTimeout(500);

  console.log('[Р] реквизиты');
  const vis = await page.evaluate(() => {
    const card = document.querySelector('#content .card input#pr-card').closest('.card');
    card.scrollIntoView({ block: 'start' });
    const btn = Array.from(card.querySelectorAll('button')).find(x => /Сохранить реквизиты/.test(x.textContent));
    if (!btn) return { btn: false };
    const c = card.getBoundingClientRect(), r = btn.getBoundingClientRect();
    return { btn: true, inside: r.top >= c.top && r.bottom <= c.bottom && r.height > 0, cardH: Math.round(c.height), btnTop: Math.round(r.top - c.top), btnBottom: Math.round(r.bottom - c.top) };
  });
  ok('кнопка «Сохранить реквизиты» целиком видна в карточке, а не под обрезом', vis.btn && vis.inside, vis);
  const dirty = await page.evaluate(() => {
    const card = document.querySelector('#pr-card-usd').closest('.card');
    const before = !!card.querySelector('.pay-req-dirty') && getComputedStyle(card.querySelector('.pay-req-dirty')).display !== 'none';
    const inp = document.querySelector('#pr-card-usd'); inp.value = '4169 5858 0000 777'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const m = card.querySelector('.pay-req-dirty');
    return { before, after: !!m && getComputedStyle(m).display !== 'none' };
  });
  ok('пока ничего не меняли — метки нет; поменяли поле — «Не сохранено»', !dirty.before && dirty.after, dirty);
  await page.evaluate(async () => { document.querySelector('#pr-holder-usd').value = 'nur-islam'; await window.paySaveReq(); });
  ok('Visa из 15 цифр не сохраняется', (await page.evaluate(() => window.__saved.length)) === 0);
  const saved = await page.evaluate(async () => { document.querySelector('#pr-card-usd').value = '4169 5858 0000 7777'; await window.paySaveReq();
    const m = document.querySelector('#pr-card-usd').closest('.card').querySelector('.pay-req-dirty');
    return { p: window.__saved[0], dirty: !!m && getComputedStyle(m).display !== 'none' }; });
  ok('Visa из 16 цифр сохраняется, имя получателя — заглавной латиницей «NUR-ISLAM»; метка снята',
    saved.p && saved.p.pay_card_usd === '4169 5858 0000 7777' && saved.p.pay_holder_usd === 'NUR-ISLAM' && !saved.dirty, saved);

  console.log('\n[Д] цены в долларах');
  const usd = await page.evaluate(() => {
    const card = document.querySelector('input[data-bu-key]').closest('.card');
    const keys = [...new Set(Array.from(card.querySelectorAll('input[data-bu-key]')).map(x => x.dataset.buKey))];
    const inGrid = !card.parentElement.classList.contains('row2');
    return { keys, inGrid, w: Math.round(card.getBoundingClientRect().width), cw: Math.round(document.getElementById('content').getBoundingClientRect().width) };
  });
  ok('10 продаваемых тарифов: DEMO и скрытый не показаны', usd.keys.length === 10 && !usd.keys.includes('dtr_demo') && !usd.keys.includes('dtr_hidden'), usd.keys);
  ok('карточка цен — своей строкой на всю ширину, не третьей ячейкой сетки реквизитов', usd.inGrid && usd.w > usd.cw * 0.8, usd);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
