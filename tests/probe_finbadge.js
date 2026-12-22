/* probe_finbadge — значок маржи у пункта «Финансы» в меню кабинета агентства.

   Было: значок брал плановую маржу проектов (MRR − «расход» в карточке проекта). Расходы у проектов
   обычно не заполнены — и значок всегда горел «100%», а сам раздел «Финансы» показывал настоящую маржу месяца.
   Стало: значок — та же маржа, что крупно в разделе: текущий месяц по деньгам, (пришло − ушло) ÷ пришло (fn2Month),
   цвет по той же цели 30%.

   Подменяется только дверь наружу: деньги (window.FINX), права (agCanView) и видимость проектов.
   Часы: 2026-12-22 10:00 UTC (15:00 по Ташкенту), месяц — декабрь 2026.
   На бумаге:
     плановая маржа проектов FINANCE.marginPct = 100 (расходов проектов нет) — значок её больше не показывает;
     декабрь: пришло 10 000 000, ушло 7 500 000 → (10 000 000 − 7 500 000) ÷ 10 000 000 = 25% — «25%», жёлтый (ниже цели 30%);
     ушло 5 000 000 → 50% — «50%», без предупреждения;
     ушло 12 000 000 → (10 000 000 − 12 000 000) ÷ 10 000 000 = −20% — «−20%», красный;
     приход только в ноябре → в декабре маржу не из чего считать — значка нет;
     сотрудник видит только свои проекты — число не агентское — значка нет;
     нет права на «Финансы» — значка нет. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.clock.install({ time: new Date('2026-12-22T10:00:00Z') });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  /* сценарий: операции → значок */
  const badge = (ops, opt) => page.evaluate(([ops, opt]) => {
    opt = opt || {};
    window.agCanView = m => opt.noFin ? m !== 'finance' : true;
    window.agVisibleProjectIds = () => opt.scoped ? new Set(['p1']) : null;
    window.FINANCE = { ready: true, scoped: false, marginPct: 100, totalMrr: 10000000, totalCost: 0 };
    window.FINX = { ready: true, accounts: [{ id: 'a1', name: 'Карта', kind: 'card', sort: 0 }],
      ops: ops.map((o, i) => Object.assign({ id: 'o' + i, account_id: 'a1', voided_at: null, category: o.kind === 'expense' ? 'Зарплаты' : 'Оплата клиента' }, o)) };
    _sideRefreshBadges();
    const el = document.getElementById('ag-fin-ct');
    return { shown: el.style.display !== 'none', text: el.textContent, cls: el.className, title: el.title };
  }, [ops, opt || null]);
  const IN = { kind: 'income', amount: 10000000, op_date: '2026-12-05' };

  console.log('[М] маржа месяца по деньгам');
  let B = await badge([IN, { kind: 'expense', amount: 7500000, op_date: '2026-12-10' }]);
  ok('пришло 10 млн, ушло 7,5 млн — значок «25%», а не плановые «100%»', B.shown && B.text === '25%', B);
  ok('25% ниже цели 30% — жёлтый, в подсказке «Маржа декабря по деньгам — ниже цели 30%»', /alert-warn/.test(B.cls) && B.title === 'Маржа декабря по деньгам — ниже цели 30%', B);
  B = await badge([IN, { kind: 'expense', amount: 5000000, op_date: '2026-12-10' }]);
  ok('ушло 5 млн — «50%», без предупреждения', B.shown && B.text === '50%' && B.cls === 'ct', B);
  B = await badge([IN, { kind: 'expense', amount: 12000000, op_date: '2026-12-10' }]);
  ok('ушло 12 млн — «−20%», красный, «расходы больше прихода»', B.text === '−20%' && /alert-neg/.test(B.cls) && /расходы больше прихода/.test(B.title), B);

  console.log('[П] когда значка нет');
  B = await badge([{ kind: 'income', amount: 10000000, op_date: '2026-11-20' }, { kind: 'expense', amount: 3000000, op_date: '2026-12-10' }]);
  ok('в декабре прихода не было — значка нет', !B.shown, B);
  B = await badge([IN, { kind: 'expense', amount: 7500000, op_date: '2026-12-10' }], { scoped: true });
  ok('сотрудник видит только свои проекты — значка нет', !B.shown, B);
  B = await badge([IN, { kind: 'expense', amount: 7500000, op_date: '2026-12-10' }], { noFin: true });
  ok('нет права на «Финансы» — значка нет', !B.shown, B);

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
