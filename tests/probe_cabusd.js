/* probe_cabusd — кабинет: оплата в долларах рядом с оплатой в сумах (модуль «Оплата в долларах» в index.html).

   Узбекистан платит в сумах как раньше. Казахстан, Кыргызстан, Таджикистан и другие страны — в долларах,
   рядом «≈ в вашей валюте». Доллары видны, только когда база говорит billing_fx().usd = true.
   Подменяется только дверь наружу: клиент Supabase (window.SB).

   На бумаге: CORE — 249 000 сум / 498 000 за квартал, $20 / $40, 10 проектов. PRO — 299 000 сум, $25 / $50, 15 проектов.
   STUDIO — 349 000 сум, в долларах не продаётся. Курс: $1 = 500 ₸.
   $20 × 500 = 10 000 ₸; $40 × 500 = 20 000 ₸. PRO за проект: 25 / 15 = 1,666… → $1.67.
   Счёт в долларах: продление на квартал — $40.37 (хвост 37 центов), переход на PRO — $25.12. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const sp = s => String(s == null ? '' : s).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();

const TARIFFS = [
  { key: 'dtr_core',   name: 'DTR CORE',   price: 249000, quarterly_price: 498000, price_usd: 20, quarterly_price_usd: 40, limits: { projects: 10 }, sort: 4 },
  { key: 'dtr_pro',    name: 'DTR PRO',    price: 299000, quarterly_price: 598000, price_usd: 25, quarterly_price_usd: 50, limits: { projects: 15 }, sort: 5 },
  { key: 'dtr_studio', name: 'DTR STUDIO', price: 349000, quarterly_price: 698000, price_usd: null, quarterly_price_usd: null, limits: { projects: 20 }, sort: 6 },
];
const opt = (t, kind, allowed, ccy, cc) => ({ key: t.key, name: t.name, price: t.price, quarterly_price: t.quarterly_price, projects_limit: t.limits.projects,
  kind, allowed, sort: t.sort, price_usd: t.price_usd, quarterly_price_usd: t.quarterly_price_usd, billing_currency: ccy, billing_country: cc,
  reason: allowed ? null : 'В долларах этот тариф пока не продаётся — напишите в DETROYD' });
const OPTS = (ccy, cc) => [opt(TARIFFS[0], 'renew', true, ccy, cc), opt(TARIFFS[1], 'upgrade', true, ccy, cc), opt(TARIFFS[2], 'upgrade', ccy !== 'USD', ccy, cc)];

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate((T) => {
    window.__calls = [];
    window.__fx = { day: '2026-12-19', UZS: 12000, KZT: 500, KGS: 87.5, TJS: 10, usd: true };
    const q = (table) => { const st = { table, op: 'select', filters: [] };
      const api = { select() { return api; }, eq(k, v) { st.filters.push([k, v]); return api; }, lt() { return api; }, order() { return api; },
        update(r) { st.op = 'update'; st.row = r; return api; },
        then(res, rej) { window.__calls.push(st); return Promise.resolve({ data: table === 'tariffs' && st.op === 'select' ? window.__tariffs : null, error: null }).then(res, rej); } };
      return api; };
    window.SB = { from: q, rpc: (fn, args) => { window.__calls.push({ rpc: fn, args });
      return Promise.resolve(fn === 'billing_fx' ? { data: window.__fx, error: null } : { data: null, error: null }); } };
    window.__tariffs = T;
    window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyPlan: 'dtr_core', agencyPaidUntil: null };
    window.tMe = () => window.__me; window.toast = m => { window.__toast = m; };
    window.agIsOwner = () => true; window.agIsPayViewer = () => true; window.agProjUsed = () => 5;
    try { TARIFFS.length = 0; T.forEach(t => TARIFFS.push({ ...t })); } catch (_) {}
  }, TARIFFS);

  console.log('\n[Р] регистрация');
  const reg = async (usdOn, country, period) => page.evaluate(async ([usdOn, country, period]) => {
    window.__fx.usd = usdOn;
    document.getElementById('page-register').style.display = 'block';
    window._regState = { step: 2, period, tariffs: [], picked: null };
    buState.country = country;
    await _regLoadTariffs();
    const cards = Array.from(document.querySelectorAll('#rg-tariffs .rg-tf'));
    return { picker: !!document.getElementById('rg-country'), on: (document.querySelector('#rg-country button.on') || {}).textContent || null,
      cards: cards.map(c => ({ price: c.querySelector('.rg-tf-price').textContent, per: c.querySelector('.rg-tf-per').textContent, off: c.disabled })) };
  }, [usdOn, country, period]);
  {
    const r = await reg(false, 'KZ', 'month');
    ok('доллары выключены: выбора страны нет, CORE — «249 000 сум/мес», ссылка в бот без страны',
      !r.picker && sp(r.cards[0].price) === '249 000сум/мес' && (await page.evaluate(() => buStartArg('dtr_core'))) === 't_dtr_core', r);
    const u = await reg(true, 'UZ', 'month');
    ok('доллары включены, Узбекистан: те же цены в сумах, строка из 5 стран, ссылка «t_dtr_core-uz»',
      u.picker && sp(u.cards[0].price) === '249 000сум/мес' && (await page.evaluate(() => document.querySelectorAll('#rg-country button').length)) === 5
        && (await page.evaluate(() => buStartArg('dtr_core'))) === 't_dtr_core-uz', u);
    const k = await reg(true, 'KZ', 'month');
    ok('Казахстан: CORE — «$20/мес», под ценой «≈ 10 000 ₸ в месяц»', sp(k.cards[0].price) === '$20/мес' && sp(k.cards[0].per) === '≈ 10 000 ₸ в месяц', k.cards[0]);
    ok('STUDIO без цены в $ — «в долларах пока не продаётся», кнопка выключена', k.cards[2].off === true && /в долларах пока не продаётся/.test(k.cards[2].per), k.cards[2]);
    const kq = await reg(true, 'KZ', 'quarter');
    ok('квартал: CORE — «$40/квартал», «≈ 20 000 ₸ за квартал»', sp(kq.cards[0].price) === '$40/квартал' && sp(kq.cards[0].per) === '≈ 20 000 ₸ за квартал', kq.cards[0]);
    const sum = await page.evaluate(() => { _regPickTariff('dtr_core'); _regRenderSummary();
      return { price: document.querySelector('#rg-summary .rg-summary-price').textContent, per: document.querySelector('#rg-summary .rg-summary-per').textContent, arg: buStartArg('dtr_core') }; });
    ok('итог: «$40» за квартал · ≈ 20 000 ₸; ссылка в бот «t_dtr_core-kz»', sp(sum.price) === '$40' && sp(sum.per) === 'за квартал · ≈ 20 000 ₸' && sum.arg === 't_dtr_core-kz', sum);
    const sw = await page.evaluate(() => { _regState.period = 'month'; buRegSetCountry('UZ'); _regPickTariff('dtr_studio'); buRegSetCountry('TJ');
      return { picked: _regState.picked, btn: document.getElementById('rg-continue-btn') ? document.getElementById('rg-continue-btn').disabled : null }; });
    ok('выбрали STUDIO в сумах и переключились на Таджикистан — выбор снят (в долларах не продаётся)', sw.picked === null && sw.btn !== false, sw);
    await page.evaluate(() => { document.getElementById('page-register').style.display = 'none'; });
  }

  console.log('\n[К] кабинет · «Изменить тариф»');
  {
    const uzs = await page.evaluate((o) => { window.__fx.usd = false; buState.usd = false; _agShowTariffsPage(o);
      const r = { picker: !!document.querySelector('#ov-tariffs .bu-cc'), hero: document.querySelector('.tf-hc-tag').textContent,
        pro: document.querySelector('.tf-card[data-key="dtr_pro"] .tf-hero-p').textContent };
      _agCloseTariffsPage(true); return r; }, OPTS('UZS', 'UZ'));
    ok('агентство в сумах, доллары выключены: как раньше — «299 000 сум/мес», выбора страны нет',
      !uzs.picker && sp(uzs.pro) === '299 000сум/мес' && /249 000 сум\/мес/.test(sp(uzs.hero)), uzs);
    const usd = await page.evaluate(async (o) => { await buLoad(SB); _agShowTariffsPage(o);
      const q = s => (document.querySelector(s) || {}).textContent;
      const r = { on: q('#ov-tariffs .bu-cc button.on'), note: q('.bu-note'), hero: q('.tf-hc-tag'),
        ctaM: q('.tf-hc-cta:not(.tf-hc-cta-q) .tf-hc-cta-p'), ctaQ: q('.tf-hc-cta-q .tf-hc-cta-p'),
        pro: q('.tf-card[data-key="dtr_pro"] .tf-hero-p'), proPer: q('.tf-card[data-key="dtr_pro"] .tf-hero-c'),
        studio: document.querySelector('.tf-card[data-key="dtr_studio"]').className, studioP: q('.tf-card[data-key="dtr_studio"] .tf-hero-p') };
      return r; }, OPTS('USD', 'KZ'));
    ok('агентство из Казахстана: выбрана страна Казахстан, «$1 ≈ 500 ₸»', /Казахстан/.test(usd.on || '') && /\$1 ≈ 500 ₸/.test(sp(usd.note)), usd);
    ok('текущий тариф: «$20/мес», продлить на месяц — «$20», на квартал — «$40»',
      /\$20\/мес/.test(sp(usd.hero)) && sp(usd.ctaM) === '$20' && sp(usd.ctaQ) === '$40', usd);
    ok('PRO: «$25/мес», за проект «≈ $1.67»', sp(usd.pro) === '$25/мес' && /≈ \$1\.67 за проект в месяц/.test(sp(usd.proPer)), usd);
    ok('STUDIO в долларах не продаётся: карточка заблокирована, цена «—»', /tf-blocked/.test(usd.studio) && sp(usd.studioP) === '—/мес', usd);
    await page.evaluate(() => { window.__calls.length = 0; });
    await page.click('#ov-tariffs .bu-cc button:has-text("Узбекистан")');
    await page.waitForTimeout(200);
    const set = await page.evaluate(() => window.__calls.filter(c => c.rpc === 'billing_set_country').map(c => c.args));
    ok('нажали «Узбекистан» — в базу уходит billing_set_country(UZ)', set.length === 1 && set[0].p_country === 'UZ', set);
    await page.evaluate(() => _agCloseTariffsPage(true));
  }

  console.log('\n[М] счёт в окне оплаты');
  {
    const m = await page.evaluate(() => {
      const cur = TARIFFS.find(t => t.key === 'dtr_core'), pro = TARIFFS.find(t => t.key === 'dtr_pro');
      _agShowRenewModal(cur, { code: 'abc1234567', id: 'i1', months: 3, currency: 'USD', amount_expected: 40.37 }, 3);
      const rn = { pr: document.querySelector('#ov-pd2 .ag-rn-pr').textContent, btn: document.querySelector('#ov-pd2 .modal-f .btn-add').textContent,
        save: (document.querySelector('#ov-pd2 .ag-up-save') || {}).textContent };
      pd2Close();
      _agShowUpgradeModal(cur, pro, { code: 'abc1234568', id: 'i2', months: 1, currency: 'USD', amount_expected: 25.12 }, { reason: 'upgrade', months: 1 });
      const up = { prs: Array.from(document.querySelectorAll('#ov-pd2 .ag-up-pr')).map(x => x.textContent), btn: document.querySelector('#ov-pd2 .modal-f .btn-add').textContent };
      pd2Close();
      _agShowRenewModal(cur, { code: 'abc1234569', id: 'i3', months: 1, currency: 'UZS', amount_expected: 249000 }, 1);
      const old = { btn: document.querySelector('#ov-pd2 .modal-f .btn-add').textContent, all: document.querySelector('#ov-pd2').textContent };
      pd2Close();
      _agShowUpgradeModal(cur, pro, { code: 'abc1234570', id: 'i4', months: 3, currency: 'UZS', amount_expected: 598000 }, { reason: 'upgrade', months: 3 });
      old.up = Array.from(document.querySelectorAll('#ov-pd2 .ag-up-pr')).map(x => x.textContent);
      old.upBtn = document.querySelector('#ov-pd2 .modal-f .btn-add').textContent; old.all += document.querySelector('#ov-pd2').textContent;
      pd2Close();
      return { rn, up, old };
    });
    ok('продление на квартал в долларах: «$40.37 · квартал», кнопка «Оплатить в боте · $40.37», экономия $20',
      sp(m.rn.pr) === '$40.37 · квартал · 3 мес' && sp(m.rn.btn) === 'Оплатить в боте · $40.37' && /экономия \$20$/.test(sp(m.rn.save)), m.rn);
    ok('переход на PRO в долларах: «$20 /мес» → «$25 /мес», к оплате ровно $25.12',
      sp(m.up.prs[0]) === '$20 /мес' && sp(m.up.prs[1]) === '$25 /мес' && sp(m.up.btn) === 'Оплатить в боте · $25.12 · 1 мес', m.up);
    ok('счёт в сумах: «Оплатить в боте · 249 000 сум»; квартал PRO — «598 000 сум /квартал», «Оплатить в боте · 598 000 сум · квартал (3 мес)»',
      sp(m.old.btn) === 'Оплатить в боте · 249 000 сум' && sp(m.old.up[1]) === '598 000 сум /квартал' && sp(m.old.upBtn) === 'Оплатить в боте · 598 000 сум · квартал (3 мес)', m.old);
    ok('в окнах оплаты «сум» не повторяется дважды (раньше было «249 000 сум сум/мес»)', !/сум\s+сум/.test(sp(m.old.all)), sp(m.old.all).match(/.{20}сум\s+сум.{10}/));
    const e = await page.evaluate(() => [_agFriendlyBillingError('BILLING_NO_PRICE: тариф dtr_studio не продаётся в USD'),
      _agFriendlyBillingError('BILLING_TARIFF_UNAVAILABLE: тариф недоступен для оплаты'), _agFriendlyBillingError('BILLING_FORBIDDEN')]);
    ok('ошибки базы — человеческими словами', /не продаётся в вашей валюте/.test(e[0]) && /недоступен для покупки/.test(e[1]) && /Нет доступа к оплате/.test(e[2]), e);
  }

  console.log('\n[А] админка · цены в долларах');
  {
    const a = await page.evaluate(() => {
      const host = document.createElement('div'); host.id = '__bu'; document.body.appendChild(host);
      host.innerHTML = buAdminCardHTML([{ key: 'dtr_core', name: '<img src=x onerror=window.__x=1>', price: 249000, quarterly_price: 498000, price_usd: 20, quarterly_price_usd: 40, sort: 4 },
        { key: 'dtr_pro', name: 'DTR PRO', price: 299000, quarterly_price: 598000, price_usd: null, quarterly_price_usd: null, sort: 5 },
        { key: 'dtr_hidden', name: 'скрытый', price: 1, sort: 120 }]);
      return { rows: host.querySelectorAll('.set-row').length, img: !!host.querySelector('img'), m: host.querySelector('input[data-bu-key="dtr_core"][data-bu-f="m"]').value,
        q: host.querySelector('input[data-bu-key="dtr_core"][data-bu-f="q"]').value, d: host.querySelector('.set-row .d').textContent };
    });
    ok('две продаваемые строки (скрытый тариф не показан), имя тарифа — текстом, CORE: $20 / $40',
      a.rows === 2 && !a.img && a.m === '20' && a.q === '40' && sp(a.d) === '249 000 сум · квартал 498 000 сум', a);
    const bad = await page.evaluate(async () => { window.__calls.length = 0;
      document.querySelector('input[data-bu-key="dtr_pro"][data-bu-f="m"]').value = '25.555';
      await buAdminSavePrices(); return { toast: window.__toast, writes: window.__calls.filter(c => c.op === 'update').length }; });
    ok('«25.555» — не цена: ничего не пишем, объясняем', bad.writes === 0 && /до центов/.test(bad.toast || ''), bad);
    const good = await page.evaluate(async () => { window.__calls.length = 0;
      document.querySelector('input[data-bu-key="dtr_pro"][data-bu-f="m"]').value = '25';
      document.querySelector('input[data-bu-key="dtr_core"][data-bu-f="m"]').value = '';
      await buAdminSavePrices();
      return window.__calls.filter(c => c.op === 'update').map(c => ({ key: c.filters[0][1], row: c.row })); });
    const g = Object.fromEntries(good.map(x => [x.key, x.row]));
    ok('PRO $25 без квартала → квартал $50 (2 месяца, как в сумах); CORE очищен → не продаётся в $ (и квартал тоже)',
      g.dtr_pro && g.dtr_pro.price_usd === 25 && g.dtr_pro.quarterly_price_usd === 50 && g.dtr_core && g.dtr_core.price_usd === null && g.dtr_core.quarterly_price_usd === null, good);
    await page.evaluate(() => document.getElementById('__bu').remove());
  }

  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
