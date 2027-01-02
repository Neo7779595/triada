/* probe_payreq — админка «Платежи»: реквизиты и цены в долларах можно сохранить.

   Карточка «Реквизиты и бот» стоит в сетке рядом с «Историей» и ограничена по высоте. Раньше кнопка
   «Сохранить реквизиты» уходила под обрез карточки и её не было видно (после полей Visa — тем более).
   Подменяется только дверь наружу: клиент Supabase (window.SB) и запись настроек платформы — она идёт
   настоящим клиентом, поэтому её POST в /rest/v1/platform_settings перехватывается и отвечает «201».

   На бумаге: окно ноутбука 1366×760 — карточка не выше 760 − 240 = 520 px; кнопка сохранения целиком внутри неё.
   Карта Visa — 16 цифр, начинается с 4 и проходит проверку Луна: «4111 1111 1111 111» (15 цифр), «5111 1111 1111 1118»
   (не Visa) и «4111 1111 1111 1112» (опечатка) не сохраняются, «4111 1111 1111 1111» — да.
   В «Ценах в долларах» 10 продаваемых тарифов: DEMO (пробный, 0 сум), пробный с ценой и скрытый (sort 120) без цены в $
   не показаны; скрытый с ценой $5 показан с пометкой «не продаётся», чтобы цену можно было стереть. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const T = [{ key: 'dtr_demo', name: 'DTR DEMO', price: 0, sort: 0, limits: { projects: 1, is_trial: true } }]
  .concat(['SOLO', 'TEAM', 'STARTER', 'CORE', 'PRO', 'STUDIO', 'AGENCY', 'MASTER', 'ELITE', 'EMPIRE'].map((n, i) => ({
    key: 'dtr_' + n.toLowerCase(), name: 'DTR ' + n, price: 100000 * (i + 1), quarterly_price: 200000 * (i + 1), price_usd: 8 * (i + 1), quarterly_price_usd: 16 * (i + 1), sort: i + 1, limits: { projects: 5 * (i + 1) } })))
  .concat([{ key: 'dtr_hidden', name: 'скрытый', price: 1000, sort: 120, limits: {} },
    { key: 'dtr_trial2', name: 'пробный', price: 5000, sort: 2, limits: { is_trial: true } },
    { key: 'dtr_old', name: 'старый', price: 1000, sort: 130, limits: {}, price_usd: 5, quarterly_price_usd: 10 }]);

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1366, height: 760 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  const saved = [];
  await page.route(/\/rest\/v1\/platform_settings/, async (r) => {
    if (r.request().method() === 'POST') { const b = r.request().postDataJSON(); saved.push((Array.isArray(b) ? b[0] : b).data); }
    await r.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate((T) => {
    const orders = Array.from({ length: 20 }, (_, i) => ({ id: 'o' + i, ag_name: 'DeTroyd Smart', ag_slug: 'detroyd-smart', amount: 249437, currency: 'UZS',
      status: 'provisioned', confirmed_by: 'manual', created_at: new Date(Date.UTC(2026, 11, 20 - i)).toISOString() }));
    window.__upd = [];
    const q = (table) => { const st = {}; const api = { select() { return api; }, eq(k, v) { st.eq = v; return api; }, lt() { return api; }, order() { return api; }, in() { return api; }, limit() { return api; }, gt() { return api; }, single() { return api; }, maybeSingle() { return api; },
      update(r) { st.upd = r; return api; },
      then(res) { if (st.upd && table === 'tariffs') window.__upd.push([st.eq, st.upd]);
        return Promise.resolve({ data: table === 'orders' ? orders : table === 'tariffs' ? T : [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: () => Promise.resolve({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.PLATFORM_SETTINGS = { pay_card: '8600 1234 5678 9012', pay_holder: 'MIRANSHAH', pay_admin_chat: '123456789', pay_host: 'https://detroyd.com' };
    window.toast = m => { window.__toast = m; };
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
  const tryCard = async (card, holder) => { const n = saved.length;
    await page.evaluate(async ([card, holder]) => { document.querySelector('#pr-card-usd').value = card; document.querySelector('#pr-holder-usd').value = holder; await window.paySaveReq(); }, [card, holder]);
    return saved.length - n; };
  ok('не сохраняется: Visa из 15 цифр, не Visa (5…), опечатка (Луна), Visa без получателя, получатель кириллицей',
    (await tryCard('4111 1111 1111 111', 'NUR-ISLAM')) === 0 && (await tryCard('5111 1111 1111 1118', 'NUR-ISLAM')) === 0
      && (await tryCard('4111 1111 1111 1112', 'NUR-ISLAM')) === 0 && (await tryCard('4111 1111 1111 1111', '')) === 0
      && (await tryCard('4111 1111 1111 1111', 'Нур-Ислам')) === 0);
  const res = await page.evaluate(async () => { document.querySelector('#pr-card-usd').value = '4111 1111 1111 1111'; document.querySelector('#pr-holder-usd').value = 'nur-islam'; await window.paySaveReq();
    const m = document.querySelector('#pr-card-usd').closest('.card').querySelector('.pay-req-dirty');
    return { dirty: !!m && getComputedStyle(m).display !== 'none', toast: window.__toast }; });
  res.p = saved[0];
  ok('Visa из 16 цифр сохраняется, имя получателя — заглавной латиницей «NUR-ISLAM»; метка снята',
    saved.length === 1 && res.p && res.p.pay_card_usd === '4111 1111 1111 1111' && res.p.pay_holder_usd === 'NUR-ISLAM' && res.p.pay_card === '8600 1234 5678 9012' && !res.dirty, res);

  console.log('\n[Д] цены в долларах');
  await page.evaluate(async () => { await window.genNav('tariffs'); document.querySelector('.tt-old').open = true; }); await page.waitForTimeout(300);      // переехали из «Платежей» в «Подписки», под «Прежние тарифы»
  const usd = await page.evaluate(() => {
    const card = document.querySelector('input[data-bu-key]').closest('.card');
    const keys = [...new Set(Array.from(card.querySelectorAll('input[data-bu-key]')).map(x => x.dataset.buKey))];
    const inGrid = !card.parentElement.classList.contains('row2');
    return { keys, inGrid, w: Math.round(card.getBoundingClientRect().width), cw: Math.round(document.getElementById('content').getBoundingClientRect().width) };
  });
  ok('10 продаваемых тарифов и «старый» с ценой в $ (чтобы стереть); DEMO, пробный и скрытый без цены — нет',
    usd.keys.length === 11 && usd.keys.includes('dtr_old') && !usd.keys.includes('dtr_demo') && !usd.keys.includes('dtr_trial2') && !usd.keys.includes('dtr_hidden'), usd.keys);
  ok('карточка цен — своей строкой на всю ширину, не третьей ячейкой сетки реквизитов', usd.inGrid && usd.w > usd.cw * 0.8, usd);
  const keep = await page.evaluate(async () => {
    await window.genNav('payments'); document.getElementById('content').insertAdjacentHTML('beforeend', '<div class="pay-usd">' + buAdminCardHTML(TARIFFS) + '</div>');      // цены живут в «Подписках»; проверяем, что их сохранение не трогает набранные реквизиты
    const req = document.querySelector('#pr-admin'); req.value = '999'; req.dispatchEvent(new Event('input', { bubbles: true }));
    const inp = document.querySelector('.bu-adm input[data-bu-key="dtr_core"][data-bu-f="m"]'); inp.value = '21'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.bu-adm input[data-bu-key="dtr_core"][data-bu-f="q"]').value = '';
    const mark = () => { const m = document.querySelector('.bu-adm .bu-adm-dirty'); return !!m && getComputedStyle(m).display !== 'none'; };
    const before = mark();
    window.__upd.length = 0;
    await buAdminSavePrices(document.querySelector('.bu-adm .bu-adm-save'));
    return { before, after: mark(), core: (window.__upd.find(u => u[0] === 'dtr_core') || [])[1], reqVal: document.querySelector('#pr-admin').value,
      shown: document.querySelector('.bu-adm input[data-bu-key="dtr_core"][data-bu-f="m"]').value + '/' + document.querySelector('.bu-adm input[data-bu-key="dtr_core"][data-bu-f="q"]').value,
      reqDirty: document.querySelector('.pay-req').classList.contains('is-dirty') };
  });
  ok('цены: правка — «Не сохранено», сохранили — метка снята, CORE $21, квартал пустой → $42 (2 месяца), в карточке уже новые цены',
    keep.before && !keep.after && keep.core && keep.core.price_usd === 21 && keep.core.quarterly_price_usd === 42 && keep.shown === '21/42', keep);
  ok('сохранение цен не стирает несохранённую правку в «Реквизитах» (Chat ID 999 и метка на месте)', keep.reqVal === '999' && keep.reqDirty, keep);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
