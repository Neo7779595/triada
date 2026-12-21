/* probe_finplankind — в зачёт договора идёт только оплата, а не вклад собственника (случай из продакшена 2026-12-13).

   Посчитано на бумаге. Договор MATRAS PREMIER — приход 15 000 000 в месяц. Клиент заплатил 5 000 000
   («Оплата клиента», привязана к договору), владелец внёс 5 000 000 («Вклад собственника», по ошибке тоже
   с привязкой к договору) → по договору оплачено 5 000 000, ждём 15 000 000 − 5 000 000 = 10 000 000.
   Регулярный расход 1 000 000: оплачено 400 000 расходом, изъятие собственника 300 000 с привязкой не в
   счёт → осталось 600 000.
   Форма, открытая «+ Оплата» по договору: переключили на «Вклад собственника» — записывается без привязки к
   договору; оставили «Оплату клиента» — с привязкой (договор и период декабря).
   На вкладке «Приход» в строке проекта — ждём 10 000 000.
   Что закрывает: договор 15 000 000 — оплата 5 000 000 и аванс 2 000 000 → оплачено 7 000 000, ждём
   8 000 000; возврат клиенту 1 000 000 с привязкой оплатой не считается. «Транш займа» 3 000 000 (поступление
   без проекта) — получение займа 3 000 000 закрывает полностью. Регулярный расход 1 000 000 — платёж по займу
   250 000 → осталось 750 000; возврат клиенту 100 000 и «дали в долг» 50 000 с привязкой к нему не в счёт
   (1 000 000 − 250 000 = 750 000).
   Раздача денег без отметки (fn2Plans): оплата клиента 5 000 000 по проекту MATRAS по ошибке привязана к
   плану расхода «Разработка» — его она не оплачивает, а уходит в договор как оплата без отметки: по договору
   ждём 15 000 000 − 5 000 000 = 10 000 000, по «Разработке» осталось 1 000 000.
   В форме переключили на «Вклад собственника» — «…план «MATRAS PREMIER» не закрывает»; вернули «Оплату
   клиента» — снова «Закрывает план «MATRAS PREMIER»». */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  const U = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    const today = finToday(), per = today.slice(0, 8) + '01';
    const pin = { id: 'pm', title: 'MATRAS PREMIER', flow: 'in', amount: 15000000, every: 'month', day_of_month: 28, project_id: 'P1' };
    const pout = { id: 'po', title: 'Разработка', flow: 'out', amount: 1000000, every: 'month', day_of_month: 28 };
    const ops = [
      { id: '1', op_date: today, kind: 'income', amount: 5000000, account_id: 'card', project_id: 'P1', plan_id: 'pm', plan_period: per },
      { id: '2', op_date: today, kind: 'owner_in', amount: 5000000, account_id: 'card', owner_id: 'a', plan_id: 'pm', plan_period: per },
      { id: '3', op_date: today, kind: 'expense', amount: 400000, account_id: 'card', plan_id: 'po', plan_period: per },
      { id: '4', op_date: today, kind: 'owner_out', amount: 300000, account_id: 'card', owner_id: 'a', plan_id: 'po', plan_period: per }];
    const B = finPlanBoard([pin, pout], ops, { from: per, to: finPlus(per, 40) });
    const it = id => B.items.filter(i => i.planId === id && i.period === per)[0] || {};
    const out = { in: { paid: it('pm').paid, left: it('pm').left }, out: { paid: it('po').paid, left: it('po').left } };
    const pt = { id: 'pt', title: 'Транш займа', flow: 'in', amount: 3000000, every: 'month', day_of_month: 28 };
    const B2 = finPlanBoard([pin, pt, pout], [
      { id: 'a', op_date: today, kind: 'income', amount: 5000000, account_id: 'card', plan_id: 'pm', plan_period: per },
      { id: 'b', op_date: today, kind: 'prepay', amount: 2000000, account_id: 'card', plan_id: 'pm', plan_period: per },
      { id: 'c', op_date: today, kind: 'refund_out', amount: 1000000, account_id: 'card', plan_id: 'pm', plan_period: per },
      { id: 'd', op_date: today, kind: 'loan_in', amount: 3000000, account_id: 'card', plan_id: 'pt', plan_period: per },
      { id: 'e', op_date: today, kind: 'loan_repay', amount: 250000, account_id: 'card', plan_id: 'po', plan_period: per },
      { id: 'f', op_date: today, kind: 'refund_out', amount: 100000, account_id: 'card', plan_id: 'po', plan_period: per },
      { id: 'g', op_date: today, kind: 'lend_out', amount: 50000, account_id: 'card', plan_id: 'po', plan_period: per }], { from: per, to: finPlus(per, 40) });
    const it2 = id => B2.items.filter(i => i.planId === id && i.period === per)[0] || {};
    out.b2 = it2('pm').paid + '/' + it2('pm').left + ',' + it2('pt').paid + '/' + it2('pt').left + ',' + it2('po').paid + '/' + it2('po').left;
    const P = { from: per, to: _fn2MonEnd(per) };
    const L = fn2Plans([Object.assign({ starts_on: per }, pin), Object.assign({ starts_on: per }, pout)],
      [{ id: 'w', op_date: today, kind: 'income', amount: 5000000, account_id: 'card', project_id: 'P1', plan_id: 'po', plan_period: per }], P, today);
    out.alloc = L.map(i => i.title + ':' + i.left).sort().join(',');
    // форма из «+ Оплата»
    window.FINX = { ready: true, accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0 }], ops: [] };
    window.FINP = [pin, pout]; window.FINO = [{ id: 'a', name: 'Мираншах', share_pct: 100 }];
    let saved = null; window.tFinSaveOp = async row => { saved = row; };
    window._finReload = () => Promise.resolve();
    finPayPlan('pm', per); await sleep(200);
    out.hint0 = ((document.querySelector('.fnx-plan-n') || {}).textContent || '');
    finOpGrp('in'); finOpKind('owner_in'); await sleep(50);
    out.hint1 = ((document.querySelector('.fnx-plan-n') || {}).textContent || '');
    finOpKind('income'); await sleep(30);
    out.hint2 = ((document.querySelector('.fnx-plan-n') || {}).textContent || '');
    finOpKind('owner_in'); await sleep(30);
    _finFill('fnx-o-ow', 'a'); document.getElementById('fnx-o-am').value = '5 000 000';
    finOpSave(); await sleep(50);
    out.ownerIn = saved && { kind: saved.kind, plan: saved.plan_id || null, per: saved.plan_period || null };
    saved = null;
    finPayPlan('pm', per); await sleep(200);
    document.getElementById('fnx-o-am').value = '5 000 000';
    window._finDupOk = true; finOpSave(); await sleep(50);
    out.income = saved && { kind: saved.kind, plan: saved.plan_id || null, per: saved.plan_period || null };
    finClose();
    // вкладка «Приход»
    PROJECTS.length = 0; PROJECTS.push({ id: 'P1', name: 'MATRAS PREMIER', status: 'active', mrr: 15000000 });
    window.FINX = { ready: true, accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0 }], ops: ops.slice(0, 2) };
    window.FINE = []; window.FINM = []; window.FINS = {}; window.FINEH = null; window.FINFX = []; window._FN2CUR = 'uzs';
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    window._FINOFF = 0; window._FN2TAB = 'in'; renderFinance();
    // «Ждём» — плитка сводки вкладки (новый вид, docs/design/finance-redesign.md 3.2)
    out.tab = ((document.querySelector('#content-ag #fn2-panel [data-k="wait"] .fnv-iv') || {}).textContent || '').replace(/^≈\s*/, '').trim();
    return out;
  });
  ok('договор 15 000 000: в зачёт только оплата клиента 5 000 000, вклад собственника — нет; ждём 10 000 000',
    U.in.paid === 5000000 && U.in.left === 10000000, U.in);
  ok('регулярный расход 1 000 000: в зачёт расход 400 000, изъятие — нет; осталось 600 000', U.out.paid === 400000 && U.out.left === 600000, U.out);
  ok('форма из «+ Оплата», переключили на «Вклад собственника» — без привязки к договору',
    U.ownerIn && U.ownerIn.kind === 'owner_in' && U.ownerIn.plan === null && U.ownerIn.per === null, U.ownerIn);
  ok('оставили «Оплату клиента» — с привязкой к договору и периоду', U.income && U.income.kind === 'income' && U.income.plan === 'pm' && !!U.income.per, U.income);
  ok('вкладка «Приход»: ждём 10 000 000', U.tab === '10 000 000', U.tab);
  ok('договор: оплата 5 000 000 + аванс 2 000 000 = 7 000 000, ждём 8 000 000, возврат не в счёт; «Транш займа» закрыт займом 3 000 000; расход: платёж по займу 250 000 — осталось 750 000, возврат клиенту и «дали в долг» не в счёт',
    U.b2 === '7000000/8000000,3000000/0,250000/750000', U.b2);
  ok('оплата клиента, по ошибке привязанная к плану расхода, уходит в договор: ждём 10 000 000, «Разработке» осталось 1 000 000',
    U.alloc === 'MATRAS PREMIER:10000000,Разработка:1000000', U.alloc);
  ok('форма: «Закрывает план «MATRAS PREMIER»» → «Вклад собственника» — «…не закрывает» → снова «Оплата клиента» — «Закрывает план»',
    /Закрывает план «MATRAS PREMIER»/.test(U.hint0) && /план «MATRAS PREMIER» не закрывает/.test(U.hint1) && /Закрывает план «MATRAS PREMIER»/.test(U.hint2), [U.hint0, U.hint1, U.hint2]);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
