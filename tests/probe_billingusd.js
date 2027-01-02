/* probe_billingusd — оплата подписки в долларах рядом с оплатой в сумах (tg-pay/money.mjs).

   Узбекистан платит сумами на карту Humo/Uzcard, сумма ровная, проверка чека до сума,
   текст счёта — слово в слово прежний. Казахстан, Кыргызстан, Таджикистан, другие страны — доллары на Visa:
   сумма ровная, рядом «≈ в вашей валюте» по курсу ЦБ, инструкция для банка, имя получателя латиницей.
   Чек: в долларах — до цента; в местной валюте — по курсу ЦБ ±3% (решает человек).
   Долларовая касса включена, только когда в настройках есть Visa и у тарифов есть цены в долларах.

   На бумаге: CORE — 249 000 сум / 498 000 за квартал; $20 / $40. Курс: $1 = 500 ₸ = 87,5 сом = 10 смн = 12 000 сум.
   Заказ $20.37 (хвост 37 ¢): 20,37 × 500 = 10 185 ₸. Чек 10 300 ₸ = $20.60 — 1,1% от $20.37, в допуске;
   чек 11 000 ₸ = $22.00 — 8%, не в допуске. Заказ 249 437 сум (хвост 437). */
const path = require('path');
const { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const M = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'tg-pay', 'money.mjs')).href);
  const CORE = { key: 'dtr_core', name: 'DTR CORE', price: 249000, quarterly_price: 498000, price_usd: 20, quarterly_price_usd: 40 };
  const PRO = { key: 'dtr_pro', name: 'DTR PRO', price: 299000, quarterly_price: 598000, price_usd: null, quarterly_price_usd: null };
  const FX = { UZS: 12000, KZT: 500, KGS: 87.5, TJS: 10 };
  const S = { pay_card: '8600 1234 5678 9012', pay_holder: 'MIRANSHAH', pay_card_usd: '4169 5858 0000 7777', pay_holder_usd: 'NUR-ISLAM' };
  const esc = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  console.log('[Ц] цены и суммы');
  ok('CORE: 249 000 сум за месяц и 498 000 за квартал (плати за 2 — получи 3)', M.tariffPrice(CORE, 'UZS', 1) === 249000 && M.tariffPrice(CORE, 'UZS', 3) === 498000);
  ok('CORE: $20 за месяц и $40 за квартал', M.tariffPrice(CORE, 'USD', 1) === 20 && M.tariffPrice(CORE, 'USD', 3) === 40);
  ok('PRO без цены в долларах в долларах не продаётся', M.tariffPrice(PRO, 'USD', 1) === null && M.tariffPrice(PRO, 'UZS', 1) === 299000);
  ok('суммы читаются: «249 437 сум», «$20.37», «$20»', M.fmtMoney(249437, 'UZS') === '249 437 сум' && M.fmtMoney(20.37, 'USD') === '$20.37' && M.fmtMoney(20, 'USD') === '$20',
    [M.fmtMoney(249437, 'UZS'), M.fmtMoney(20.37, 'USD'), M.fmtMoney(20, 'USD')]);
  ok('сумма для копирования в банк: «20.37» и «249437»', M.plainAmount(20.37, 'USD') === '20.37' && M.plainAmount(249437, 'UZS') === '249437');
  ok('≈ в местной валюте: $20.37 → «≈ 10 185 ₸», «≈ 1 782 сом», «≈ 204 смн»; Узбекистан и «другая страна» — без подсказки',
    M.approxLocal(20.37, 'KZ', FX) === '≈ 10 185 ₸' && M.approxLocal(20.37, 'KG', FX) === '≈ 1 782 сом' && M.approxLocal(20.37, 'TJ', FX) === '≈ 204 смн'
      && M.approxLocal(20.37, 'UZ', FX) === '' && M.approxLocal(20.37, 'XX', FX) === '',
    [M.approxLocal(20.37, 'KZ', FX), M.approxLocal(20.37, 'KG', FX), M.approxLocal(20.37, 'TJ', FX)]);
  ok('нет курса — подсказки нет (а не «≈ NaN»)', M.approxLocal(20.37, 'KZ', {}) === '');
  ok('страна → валюта: UZ — UZS, KZ/KG/TJ/другая — USD; неизвестная страна — Узбекистан',
    M.currencyOf('UZ') === 'UZS' && ['KZ', 'kg', 'TJ', 'XX'].every(c => M.currencyOf(c) === 'USD') && M.countryOf('RU') === 'UZ');

  console.log('\n[К] касса');
  ok('без Visa долларовой кассы нет — всё как раньше', M.payCard({ pay_card: S.pay_card }, 'USD') === null && !M.usdEnabled({ pay_card: S.pay_card }, [CORE]));
  ok('без цен в долларах долларовой кассы нет, даже с Visa', !M.usdEnabled(S, [PRO]));
  ok('Visa и цена в долларах — касса включена', M.usdEnabled(S, [PRO, CORE]));
  /* счёт теперь один текст на все случаи — words.mjs; сумма ровная, без хвоста (владелец, 02.01.2027) */
  const WD = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'tg-pay', 'words.mjs')).href), NOW = Date.parse('2027-01-02T10:00:00Z'), B = (o, s = S) => WD.bill({ no: 1001, ag_name: 'DeTroyd Smart', months: 1, created_at: NOW, ...o }, s, { usd: 20, fx: FX, now: NOW });
  const uz = B({ amount: 249000, currency: 'UZS' });
  ok('счёт в сумах: ровная сумма, карта, получатель; копируются «249000» и карта без пробелов', /Итого: <b>249 000 сум<\/b> \(20 \$ по курсу ЦБ\)/.test(uz.text) && /Карта: <code>8600 1234 5678 9012<\/code>/.test(uz.text) && /Получатель: MIRANSHAH/.test(uz.text) && !/оследн/.test(uz.text)
    && uz.rows[0][0].copy_text.text === '249000' && uz.rows[0][1].copy_text.text === '8600123456789012', uz);
  const kz = B({ amount: 20, currency: 'USD', country: 'KZ' });
  ok('счёт в долларах для Казахстана: $20 ≈ 10 000 ₸, Visa, имя латиницей, как перевести из Kaspi', /<b>\$20<\/b> \(≈ 10 000 ₸\)/.test(kz.text) && /Карта Visa: <code>4169 5858 0000 7777<\/code>/.test(kz.text) && /Получатель: NUR-ISLAM/.test(kz.text) && /Kaspi: Переводы → Международные переводы → на карту Visa/.test(kz.text) && kz.rows[0][0].copy_text.text === '20', kz);
  const tj = B({ amount: 9, currency: 'USD', country: 'TJ' });
  ok('Таджикистан: «≈ 90 смн», Alif', /\$9<\/b> \(≈ 90 смн\)/.test(tj.text) && /Alif/.test(tj.text), tj.text);
  ok('имя получателя и название агентства в HTML экранируются', /&lt;b&gt;X/.test(B({ amount: 20, currency: 'USD', country: 'KZ' }, { ...S, pay_holder_usd: '<b>X' }).text) && /&lt;i&gt;/.test(B({ amount: 1, currency: 'UZS', ag_name: '<i>' }).text));

  console.log('\n[Ч] чек');
  const U = { amount: 249437, currency: 'UZS' }, D = { amount: 20.37, currency: 'USD', country: 'KZ' };
  ok('сумы: 249 437 в чеке — сходится, 249 436 — нет (до сума, как раньше)',
    M.amountCheck(U, { amount: 249437 }, {}).ok && !M.amountCheck(U, { amount: 249436 }, {}).ok);
  ok('доллары: в чеке $20.37 — сходится точно', (r => r.ok && r.how === 'exact')(M.amountCheck(D, { amount: 20.37, currency: 'USD' }, FX)));
  ok('доллары: в чеке списано 10 300 ₸, зачислено $20.37 — сходится точно (по зачислению)',
    (r => r.ok && r.how === 'exact')(M.amountCheck(D, { amount: 10300, currency: 'KZT', credited: 20.37, credited_currency: 'USD' }, FX)));
  ok('доллары: в чеке 10 300 ₸ = $20.60 (1,1%) — сходится примерно, решает человек',
    (r => r.ok && r.how === 'approx' && r.usd === 20.6)(M.amountCheck(D, { amount: 10300, currency: 'KZT' }, FX)), M.amountCheck(D, { amount: 10300, currency: 'KZT' }, FX));
  ok('доллары: в чеке 11 000 ₸ = $22.00 (8%) — не сходится', (r => !r.ok && r.how === 'approx')(M.amountCheck(D, { amount: 11000, currency: 'KZT' }, FX)));
  ok('доллары: $20.36 в чеке — не сходится (до цента)', !M.amountCheck(D, { amount: 20.36, currency: 'USD' }, FX).ok);
  ok('доллары: валюта в чеке не распознана — сумма не проверена', (r => !r.ok && r.how === 'none')(M.amountCheck(D, { amount: 20.37 }, FX)));
  ok('админу: «10 300 ₸», «$20.37», «249 437 сум»',
    M.receiptAmountText({ amount: 10300, currency: 'KZT' }) === '10 300 ₸' && M.receiptAmountText({ amount: 20.37, currency: 'USD' }) === '$20.37' && M.receiptAmountText({ amount: 249437 }) === '249 437 сум');
  ok('распознавание чека в сумах — прежняя подсказка (Payme, Uzum, банк Узбекистана); в долларах — Kaspi, MBANK, Alif и валюта суммы',
    /Payme, Uzum или банк Узбекистана/.test(M.receiptPrompt('UZS')) && /Kaspi, MBANK/.test(M.receiptPrompt('USD')) && /"currency"/.test(M.receiptPrompt('USD')));

  console.log('\n[С] срок: месяц или квартал');
  const P = (x) => JSON.stringify(M.parseStartArg(x));
  ok('ссылка с сайта: «t_dtr_core» — без страны и срока; «t_dtr_core-kz-m3» — Казахстан, квартал; «t_dtr_core-m3» — квартал',
    P('t_dtr_core') === JSON.stringify({ key: 'dtr_core' }) && P('t_dtr_core-kz-m3') === JSON.stringify({ key: 'dtr_core', country: 'KZ', months: 3 })
      && P('t_dtr_core-m3') === JSON.stringify({ key: 'dtr_core', months: 3 }) && P('t_dtr_core-uz') === JSON.stringify({ key: 'dtr_core', country: 'UZ' }),
    [P('t_dtr_core'), P('t_dtr_core-kz-m3'), P('t_dtr_core-m3')]);
  ok('чужие ссылки не наши: «TRD-abc», «t_dtr_core-kz-m2», «t_dtr_core-ru»', M.parseStartArg('TRD-abc') === null && M.parseStartArg('t_dtr_core-kz-m2') === null && M.parseStartArg('t_dtr_core-ru') === null);
  ok('цена за срок: «249 000 сум за месяц», «498 000 сум за 3 месяца», «$40 за 3 месяца ≈ 20 000 ₸»',
    M.priceForText(CORE, 'UZS', 1, 'UZ', FX) === '249 000 сум за месяц' && M.priceForText(CORE, 'UZS', 3, 'UZ', FX) === '498 000 сум за 3 месяца'
      && M.priceForText(CORE, 'USD', 3, 'KZ', FX) === '$40 за 3 месяца ≈ 20 000 ₸',
    [M.priceForText(CORE, 'UZS', 1, 'UZ', FX), M.priceForText(CORE, 'UZS', 3, 'UZ', FX), M.priceForText(CORE, 'USD', 3, 'KZ', FX)]);
  ok('без квартальной цены три месяца — это три: 299 000 сум → 897 000, $25 → $75; квартальная 0 не считается', M.tariffPrice({ price: 299000 }, 'UZS', 3) === 897000
    && M.tariffPrice({ price: 299000, price_usd: 25, quarterly_price_usd: 0 }, 'USD', 3) === 75 && M.tariffPrice({ price: 299000, quarterly_price: 0 }, 'UZS', 3) === 897000);
  ok('доступ: месяц — 30 дней, квартал — 90: с 21.12.2026 — до 20.01.2027 и до 21.03.2027',
    M.paidUntilFor(1, Date.UTC(2026, 11, 21)) === '2027-01-20' && M.paidUntilFor(3, Date.UTC(2026, 11, 21)) === '2027-03-21' && M.paidUntilFor('x', Date.UTC(2026, 11, 21)) === '2027-01-20');
  ok('кнопки срока в боте: «249 000 сум», «$40 ≈ 20 000 ₸» — без повтора срока', M.priceOnlyText(CORE, 'UZS', 1, 'UZ', FX) === '249 000 сум' && M.priceOnlyText(CORE, 'USD', 3, 'KZ', FX) === '$40 ≈ 20 000 ₸');
  ok('срок — только 1 или 3: «3» → 3, 12 / «abc» / пусто → 1', M.monthsOf('3') === 3 && M.monthsOf(12) === 1 && M.monthsOf('abc') === 1 && M.monthsOf() === 1);

  console.log('\n[З] новый заказ (orders.mjs)');
  ok('долларовая касса не включается от цены в $ только у скрытого тарифа (sort ≥ 99)',
    !M.usdEnabled(S, [{ ...CORE, price_usd: null, quarterly_price_usd: null }, { key: 'x', price: 1, price_usd: 5, quarterly_price_usd: 10, sort: 120 }])
      && M.usdEnabled(S, [{ ...CORE, sort: 4 }]));
  const O = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'tg-pay', 'orders.mjs')).href);
  const log = []; let drop = 1;
  const fakeDb = {
    rpc: async (fn, a) => { log.push(['rpc', fn, a.p_currency]); if (drop-- > 0) return { data: null, error: { message: 'обрыв' } }; return { data: [{ amount: a.p_base, tail: 0 }], error: null }; },
    from: () => { const st = {}; const api = {
      update(r) { st.op = 'update'; st.row = r; return api; }, insert(r) { st.op = 'insert'; st.row = r; return api; },
      eq(k, v) { (st.f = st.f || []).push(k + '=' + v); return api; }, select() { return api; },
      single: async () => { log.push(['insert', st.row.amount]); return { data: { id: 'o1', ...st.row }, error: null }; },
      then(res) { log.push(['update', st.row.status, (st.f || []).join('&')]); return Promise.resolve({ error: null }).then(res); } }; return api; } };
  const r = await O.insertOrderUnique(fakeDb, { tg_user_id: 7, tariff_key: 'dtr_core' }, 20, 'USD');
  ok('прежний неоплаченный счёт того же человека закрыт до выдачи суммы', JSON.stringify(log[0]) === JSON.stringify(['update', 'expired', 'tg_user_id=7&status=pending']), log[0]);
  ok('база моргнула — вторая попытка; сумма ровно $20, без хвоста', r.order && r.order.amount === 20 && r.order.tail === 0 && r.order.base_amount === 20 && r.order.currency === 'USD' && log.filter(x => x[0] === 'insert').length === 1, { r, log });

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
