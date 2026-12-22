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
     нет права на «Финансы» — значка нет;
     права сотрудника ещё не пришли — значка нет (не гадаем);
     в разделе открыт ноябрь (_FINOFF = −1) — значок всё равно про декабрь: «25%», «Маржа декабря»;
     пришло 10 000, ушло 7 500 000 → (10 000 − 7 500 000) ÷ 10 000 = −74 900% — на значке «<−99%», точное число в подсказке;
     деньги загрузились (tLoadFin, ответы REST подменены) — значок обновился сам: «25%»;
     плановые финансы (tLoadFinance) у сотрудника со своими проектами — FINANCE.scoped = true, агентская маржа KPI — null,
     месячный снимок не пишется; у владельца — scoped = false, маржа KPI = (1 000 000 − 0) ÷ 1 000 000 = 100. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.clock.install({ time: new Date('2026-12-22T10:00:00Z') });
  /* REST Supabase: деньги (fin_*) и проекты для плановых финансов; остальное — пусто */
  await page.route('**/rest/v1/**', route => { const u = route.request().url(), m = route.request().method();
    const J = d => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
    if (m !== 'GET') return J(null);
    if (/\/fin_accounts\b/.test(u)) return J([{ id: 'a1', name: 'Карта', kind: 'card', sort: 0, created_at: '2026-01-01T00:00:00Z' }]);
    if (/\/fin_ops\b/.test(u)) return J(/offset=|range/.test(u) && /offset=[1-9]/.test(u) ? [] : [
      { id: 'o1', kind: 'income', amount: 10000000, op_date: '2026-12-05', account_id: 'a1', voided_at: null, category: 'Оплата клиента' },
      { id: 'o2', kind: 'expense', amount: 7500000, op_date: '2026-12-10', account_id: 'a1', voided_at: null, category: 'Зарплаты' }]);
    if (/\/projects\?/.test(u) && /mrr/.test(u)) return J([{ id: 'p1', name: 'DeTroyd Smart', service: 'SMM', status: 'active', mrr: 1000000, cost: 0, finance: {}, created_at: '2026-11-01T00:00:00Z' }]);
    return J([]); });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  /* сценарий: операции → значок */
  const badge = (ops, opt) => page.evaluate(([ops, opt]) => {
    opt = opt || {};
    window.agCanView = m => opt.noFin ? m !== 'finance' : true; window._FINOFF = opt.off || 0;
    window.tMe = () => opt.member ? { id: 'u2', role: 'member', agency_id: 'AG' } : { id: 'u1', role: 'agency_owner', agency_id: 'AG', permissions: {} };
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
  ok('25% ниже цели 30% — жёлтый, в подсказке «Маржа декабря по деньгам — 25%, ниже цели 30%»', /alert-warn/.test(B.cls) && B.title === 'Маржа декабря по деньгам — 25%, ниже цели 30%', B);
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
  B = await badge([IN, { kind: 'expense', amount: 7500000, op_date: '2026-12-10' }], { member: true });
  ok('права сотрудника ещё не пришли — значка нет', !B.shown, B);

  console.log('[Д] детали');
  B = await badge([IN, { kind: 'expense', amount: 7500000, op_date: '2026-12-10' }], { off: -1 });
  ok('в разделе открыт ноябрь — значок всё равно про декабрь: «25%», «Маржа декабря»', B.text === '25%' && /^Маржа декабря/.test(B.title), B);
  B = await badge([{ kind: 'income', amount: 10000, op_date: '2026-12-02' }, { kind: 'expense', amount: 7500000, op_date: '2026-12-10' }]);
  ok('крошечный приход: на значке «<−99%», точное «−74900%» — в подсказке', B.text === '<−99%' && /−74900%/.test(B.title), B);

  console.log('[З] загрузка');
  const AU = await page.evaluate(async () => { window.FINX = { ready: false, accounts: [], ops: [] }; window._FINOFF = 0;
    const el = document.getElementById('ag-fin-ct'); el.style.display = 'none'; el.textContent = '';
    await window.tLoadFin(); return { shown: el.style.display !== 'none', text: el.textContent, ops: (window.FINX.ops || []).length }; });
  ok('деньги загрузились — значок обновился сам: «25%»', AU.shown && AU.text === '25%' && AU.ops === 2, AU);
  const SC = await page.evaluate(async () => {
    window.agVisibleProjectIds = () => new Set(['p1']); window.tMe = () => ({ id: 'u2', role: 'member', agency_id: 'AG', permissions: { finance: { view: true, edit: true } } });
    await window.tLoadFinance(); const a = { scoped: FINANCE.scoped, kpi: (await window.kpiComputeMargin('agency')).value, snap: finSnapshotAllowed() };
    window.agVisibleProjectIds = () => null; window.tMe = () => ({ id: 'u1', role: 'agency_owner', agency_id: 'AG', permissions: {} });
    await window.tLoadFinance(); const o = { scoped: FINANCE.scoped, kpi: (await window.kpiComputeMargin('agency')).value };
    return { a, o }; });
  ok('плановые финансы сотрудника со своими проектами помечены срезом: агентской маржи KPI нет, снимок не пишется', SC.a.scoped === true && SC.a.kpi === null && SC.a.snap === false, SC);
  ok('у владельца — не срез, маржа KPI 100', SC.o.scoped === false && SC.o.kpi === 100, SC);

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
