/* probe_botfin — бот отвечает о деньгах теми же числами, что экран «Финансы», и только владельцу и директору.

   [S] Арифметика бота (supabase/functions/tg-webhook/fin_core.mjs) — дословно функции кабинета:
       пересборка из index.html даёт тот же файл (tests/botfin_sync.js --check).

   Сцена на бумаге. ПМ — прошлый месяц, М — текущий (операции М датированы 1-м числом).
   Счета: Карта, Наличка, Резерв (резерв), Фонд NUR (фонд благотворительности).
   Конверты: NUR — копится на счёте «Фонд NUR», 10%; Налоги — копится на обороте, 5%, статья «Налоги»;
   Совладелец — выплата совладельцу Абдурауфу, 40%.
   ПМ: оплата 20 000 000, аванс 5 000 000, расход «Зарплаты» 6 000 000, возврат клиенту 1 000 000 (всё — Карта),
       вклад Абдурауфа 3 000 000 на Наличку (кто — в отдельной таблице, как в боевой базе).
       Приход 20 000 000 + 5 000 000 − 1 000 000 = 24 000 000, расход 6 000 000, прибыль 18 000 000,
       к распределению 18 000 000 − 5 000 000 = 13 000 000. Распределено 1-го числа М: NUR 1 300 000,
       Налоги 650 000, Совладелец 5 200 000, из них выплачено 2 000 000.
   М: перевод 1 300 000 Карта → Фонд NUR и выплата Абдурауфу 2 000 000 (части распределения); оплата
       10 000 000; «Налоги» 400 000 с Карты (из конверта «Налоги»); «Садака» 300 000 с Фонда NUR (из конверта
       NUR); «Аренда» 1 000 000; перевод 2 000 000 Карта → Резерв.
       Приход 10 000 000, расход 1 000 000 (налоги и садака — из конвертов: 700 000), прибыль 9 000 000.
   [A] Карта 20 000 000 + 5 000 000 − 6 000 000 − 1 000 000 − 1 300 000 − 2 000 000 + 10 000 000 − 400 000
       − 1 000 000 − 2 000 000 = 21 300 000; Наличка 3 000 000; Резерв 2 000 000; Фонд NUR 1 300 000 − 300 000
       = 1 000 000. Всего 27 300 000, оборотные 27 300 000 − 2 000 000 − 1 000 000 = 24 300 000.
       Отложено в конвертах: Налоги 650 000 − 400 000 = 250 000 (NUR лежит на фонде — уже не оборотные).
   [B] М: приход 10 000 000, расход 1 000 000, прибыль 9 000 000, из конвертов 700 000.
   [C] ПМ: приход 24 000 000, авансы 5 000 000, возвраты 1 000 000, расход 6 000 000, прибыль 18 000 000,
       к распределению 13 000 000; распределение — NUR 1 300 000, Налоги 650 000, Совладелец 5 200 000 (выплачено 2 000 000).
   [D] Конверты: NUR — на счёте 1 000 000; Налоги — осталось 250 000, потрачено 400 000.
   [E] Абдурауф: вложил 3 000 000, изъял 2 000 000 — хотя «кто» лежит отдельно от операций.
   [F] Кто должен: «Бета» 4 000 000 в месяц с ПМ, оплат нет — долг за ПМ (и за М, если 1-е число уже прошло).
   [P] Те же числа даёт кабинет (finMath, finMonthMath, fn2EnvAcc, fn2Debtors) на той же сцене.
   [R] Деньги в боте: владелец и директор — да; ПМ, сотрудник с правом смотреть финансы, «финансовый
       директор» без отметки директора — нет.
   [Q] Вопрос о деньгах: «сколько в NUR» — да (название конверта), «что у меня сегодня» — нет, «а в ноябре?»
       после «какой приход в декабре» — да. */
const { chromium } = require('playwright');
const path = require('path');
const { build, OUT } = require('./botfin_sync');
const fs = require('fs');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

function scene() {
  const tk = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const y = +tk.slice(0, 4), m = +tk.slice(5, 7);
  const ym = (yy, mm) => yy + '-' + String(mm).padStart(2, '0');
  const M = ym(y, m), PM = m === 1 ? ym(y - 1, 12) : ym(y, m - 1);
  const closedAt = M + '-01T05:00:00Z', after = M + '-01T06:00:00Z';
  const accounts = [
    { id: 'card', name: 'Карта', kind: 'card', opening_balance: 0, sort: 1 },
    { id: 'cash', name: 'Наличка', kind: 'cash', opening_balance: 0, sort: 2 },
    { id: 'res', name: 'Резерв', kind: 'bank', opening_balance: 0, is_reserve: true, purpose: 'reserve', sort: 3 },
    { id: 'nur', name: 'Фонд NUR', kind: 'card', opening_balance: 0, purpose: 'charity', sort: 4 }];
  const envelopes = [
    { id: 'eN', name: 'NUR', kind: 'account', pct: 10, account_id: 'nur', sort: 0, created_at: PM + '-01T00:00:00Z' },
    { id: 'eT', name: 'Налоги', kind: 'keep', pct: 5, category: 'Налоги', sort: 1, created_at: PM + '-01T00:00:00Z' },
    { id: 'eO', name: 'Совладелец', kind: 'owner', pct: 40, owner_id: 'o1', sort: 2, created_at: PM + '-01T00:00:00Z' }];
  const owners = [{ id: 'o1', name: 'Абдурауф', share_pct: 100 }];
  const months = [{ id: 'm1', period: PM + '-01', closed_at: closedAt, undone_at: null,
    distributed: { v: 2, base: 13000000, rows: [
      { env: 'eN', kind: 'account', name: 'NUR', amount: 1300000 },
      { env: 'eT', kind: 'keep', name: 'Налоги', amount: 650000 },
      { env: 'eO', kind: 'owner', name: 'Совладелец', amount: 5200000 }],
      paid: [{ k: 'env:eO', amount: 2000000 }] } }];
  const op = (id, d, kind, amount, acc, x) => Object.assign({ id, op_date: d, kind, amount, account_id: acc, created_at: after }, x || {});
  const ops = [
    op('1', PM + '-05', 'income', 20000000, 'card', { project_id: 'P1', created_at: PM + '-05T06:00:00Z' }),
    op('2', PM + '-06', 'prepay', 5000000, 'card', { project_id: 'P1', created_at: PM + '-06T06:00:00Z' }),
    op('3', PM + '-07', 'expense', 6000000, 'card', { category: 'Зарплаты', created_at: PM + '-07T06:00:00Z' }),
    op('4', PM + '-08', 'refund_out', 1000000, 'card', { project_id: 'P1', created_at: PM + '-08T06:00:00Z' }),
    op('5', PM + '-10', 'owner_in', 3000000, 'cash', { created_at: PM + '-10T06:00:00Z' }),
    op('6', M + '-01', 'transfer', 1300000, 'card', { account_to: 'nur', month_close_id: 'm1' }),
    op('7', M + '-01', 'owner_out', 2000000, 'card', { owner_id: 'o1', month_close_id: 'm1' }),
    op('8', M + '-01', 'income', 10000000, 'card', { project_id: 'P1' }),
    op('9', M + '-01', 'expense', 400000, 'card', { category: 'Налоги' }),
    op('10', M + '-01', 'expense', 300000, 'nur', { category: 'Садака' }),
    op('11', M + '-01', 'expense', 1000000, 'card', { category: 'Аренда' }),
    op('12', M + '-01', 'transfer', 2000000, 'card', { account_to: 'res' }),
    op('13', M + '-01', 'expense', 999999, 'card', { category: 'Аренда', voided_at: after })];
  const plans = [{ id: 'pB', flow: 'in', title: 'Бета', amount: 4000000, every: 'month', day_of_month: 1, starts_on: PM + '-01', project_id: 'P2' }];
  const projects = [{ id: 'P1', name: 'Альфа', status: 'active', mrr: 15000000 }, { id: 'P2', name: 'Бета', status: 'active', mrr: 4000000 }];
  return { tk, M, PM, accounts, envelopes, owners, months, ops, plans, projects };
}

(async () => {
  console.log('[S] арифметика бота — дословно из кабинета');
  ok('fin_core.mjs совпадает с пересборкой из index.html', fs.readFileSync(OUT, 'utf8') === build());

  const S = scene();
  const dir = path.join(__dirname, '../supabase/functions/tg-webhook/');
  const D = await import(path.join(dir, 'fin_digest.mjs'));
  const AC = await import(path.join(dir, 'access.mjs'));
  /* «кто» вклада — в отдельной таблице, как в боевой базе: сводим так же, как бот */
  const ops = S.ops.map(o => Object.assign({}, o)), months = JSON.parse(JSON.stringify(S.months));
  D.finMergeOwners(ops, months, S.envelopes, [{ op_id: '5', owner_id: 'o1', who: null }], []);
  const G = D.finDigest({ accounts: S.accounts, ops, plans: S.plans, months, envelopes: S.envelopes, owners: S.owners, projects: S.projects }, { owners: true });
  const ds = G.деньги_сейчас, m0 = G.месяцы[0], m1 = G.месяцы.filter(x => x.месяц.indexOf(' (') < 0)[0] || {};
  const env = n => G.конверты.filter(e => e.конверт === n)[0] || {};

  console.log('[A] деньги сейчас');
  ok('[A] всего 27 300 000, оборотные 24 300 000, резерв 2 000 000, фонд 1 000 000, в конвертах 250 000',
    ds.всего_на_счетах === 27300000 && ds.оборотные_без_резерва_и_фонда === 24300000 && ds.в_резерве === 2000000
    && ds.в_фонде_благотворительности === 1000000 && ds.отложено_в_конвертах === 250000, ds);
  ok('[A] по счетам: Карта 21 300 000, Наличка 3 000 000, Резерв 2 000 000, Фонд NUR 1 000 000',
    G.счета.map(a => a.счёт + ':' + a.остаток).join(',') === 'Карта:21300000,Наличка:3000000,Резерв:2000000,Фонд NUR:1000000', G.счета);
  console.log('[B] этот месяц');
  ok('[B] приход 10 000 000, расход 1 000 000, прибыль 9 000 000, из конвертов 700 000; отменённая аренда не в счёт',
    m0.приход === 10000000 && m0.расход === 1000000 && m0.прибыль === 9000000 && m0.потрачено_из_конвертов_не_в_расходе === 700000, m0);
  console.log('[C] прошлый месяц и его распределение');
  ok('[C] приход 24 000 000, авансы 5 000 000, возвраты 1 000 000, расход 6 000 000, прибыль 18 000 000, к распределению 13 000 000',
    m1.приход === 24000000 && m1.из_него_авансы === 5000000 && m1.возвраты_клиентам === 1000000 && m1.расход === 6000000
    && m1.прибыль === 18000000 && m1.к_распределению === 13000000, m1);
  const rows = (m1.распределение && m1.распределение.строки) || [];
  ok('[C] распределено: NUR 1 300 000, Налоги 650 000, Совладелец 5 200 000 (выплачено 2 000 000)',
    rows.map(r => r.конверт + ':' + r.сумма + (r.выплачено != null ? '/' + r.выплачено : '')).join(',') === 'NUR:1300000,Налоги:650000,Совладелец:5200000/2000000', rows);
  console.log('[D] конверты');
  ok('[D] NUR на счёте 1 000 000; Налоги — осталось 250 000, потрачено 400 000',
    env('NUR').сейчас_на_счёте === 1000000 && env('Налоги').осталось === 250000 && env('Налоги').потрачено === 400000, G.конверты);
  console.log('[E] совладельцы');
  const ab = (G.совладельцы || [])[0] || {};
  ok('[E] Абдурауф вложил 3 000 000 и изъял 2 000 000', ab.имя === 'Абдурауф' && ab.вложил_всего === 3000000 && ab.изъял_всего === 2000000, G.совладельцы);
  console.log('[F] кто должен');
  const want = S.tk > S.M + '-01' ? 8000000 : 4000000;
  ok('[F] «Бета» должна ' + want + ' (с прошлого месяца, оплат нет)',
    G.кто_должен.every(x => x.что === 'Бета') && G.кто_должен.reduce((s, x) => s + x.долг, 0) === want, G.кто_должен);
  ok('без совладельцев в сводке нет ни имён, ни долей', !('совладельцы' in D.finDigest({ accounts: S.accounts, ops, plans: S.plans, months, envelopes: S.envelopes, owners: S.owners, projects: S.projects }, { owners: false })));

  console.log('[P] те же числа — в кабинете');
  const b = await chromium.launch();
  const page = await b.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const C = await page.evaluate(S => {
    const ops = S.ops.map(o => Object.assign({}, o, o.id === '5' ? { owner_id: 'o1' } : {}));
    window.FINX = { ready: true, accounts: S.accounts, ops }; window.FINE = S.envelopes; window.FINM = S.months;
    window.FINP = S.plans; window.FINO = S.owners; window.FINEH = null; window._FINOFF = 0;
    PROJECTS.length = 0; S.projects.forEach(p => PROJECTS.push(p));
    const X = _FX(), t = finToday(), P0 = _finMonthOff(0), P1 = _finMonthOff(-1);
    const m = finMath(X.accounts, X.ops, { asOf: t });
    const a = finMonthMath(X.ops, P0, { today: t }), p = finMonthMath(X.ops, P1, { today: t });
    const acc = fn2EnvAcc(_FE(), X, _FM(), m.byId);
    return { total: m.total, working: m.working, reserve: m.reserve, charity: m.charity,
      aside: fn2EnvAside(_FE(), acc, X.accounts).total,
      cur: [a.income, a.expense, a.rest, a.envOut], prev: [p.income, p.advance, p.refund, p.expense, p.rest, p.distBase],
      nur: acc.eN, tax: acc.eT, debt: fn2Debtors(_FP(), X.ops, P0, t).reduce((s, x) => s + x.left, 0) };
  }, S);
  ok('[P] остатки: кабинет и бот — одно и то же',
    C.total === ds.всего_на_счетах && C.working === ds.оборотные_без_резерва_и_фонда && C.reserve === ds.в_резерве
    && C.charity === ds.в_фонде_благотворительности && C.aside === ds.отложено_в_конвертах, [C, ds]);
  ok('[P] этот и прошлый месяц: кабинет и бот — одно и то же',
    C.cur.join() === [m0.приход, m0.расход, m0.прибыль, m0.потрачено_из_конвертов_не_в_расходе].join()
    && C.prev.join() === [m1.приход, m1.из_него_авансы, m1.возвраты_клиентам, m1.расход, m1.прибыль, m1.к_распределению].join(), [C.cur, C.prev]);
  ok('[P] конверты и долги: кабинет и бот — одно и то же',
    C.nur === env('NUR').сейчас_на_счёте && C.tax === env('Налоги').осталось && C.debt === want, C);
  ok('кабинет без ошибок на странице', errs.length === 0, errs);
  await b.close();

  console.log('[R] кому бот говорит о деньгах');
  const R = p => AC.accessOf(p).isFin;
  ok('[R] владелец и директор — да', R({ role: 'agency_owner' }) && R({ role: 'member', is_director: true }));
  ok('[R] ПМ, сотрудник с правом смотреть финансы и «финансовый директор» без отметки директора — нет',
    !R({ role: 'member', is_pm: true }) && !R({ role: 'member', permissions: { finance: { view: true } } })
    && !R({ role: 'member', role_title: 'Финансовый директор' }));
  ok('[R] и в списке разделов у ПМ финансов нет', AC.accessOf({ role: 'member', is_pm: true }).modules.indexOf('finance') < 0);
  console.log('[Q] вопрос о деньгах');
  const F = { envelopes: [{ name: 'NUR' }], accounts: [{ name: 'Карта' }] };
  ok('[Q] «сколько в NUR» — о деньгах, «что у меня сегодня» — нет', AC.isFinanceQ('сколько в NUR', F) && !AC.isFinanceQ('что у меня сегодня', F));
  ok('[Q] «а в ноябре?» после вопроса о приходе — о деньгах', AC.isFinanceQ('а в ноябре?', F, [{ role: 'user', content: 'какой приход в декабре' }]));
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
