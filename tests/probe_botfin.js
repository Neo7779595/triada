/* probe_botfin — бот отвечает о деньгах теми же числами, что экран «Финансы», и только владельцу и директору.

   [S] Арифметика бота (supabase/functions/tg-webhook/fin_core.mjs) — дословно функции кабинета:
       пересборка из index.html даёт тот же файл (tests/botfin_sync.js --check).

   Сцена на бумаге. ПМ — прошлый месяц, М — текущий (операции М датированы 1-м числом).
   Счета: Карта, Наличка, Резерв (резерв), Фонд NUR (фонд благотворительности).
   Конверты: NUR — копится на счёте «Фонд NUR», 10%; Налоги — копится на обороте, 5%, статья «Налоги»;
   Совладелец — выплата совладельцу Мираншаху, 40%.
   ПМ: оплата 20 000 000, аванс 5 000 000, расход «Зарплаты» 6 000 000, возврат клиенту 1 000 000 (всё — Карта),
       вклад Мираншаха 3 000 000 на Наличку (кто — в отдельной таблице, как в боевой базе).
       Приход 20 000 000 + 5 000 000 − 1 000 000 = 24 000 000, расход 6 000 000, прибыль 18 000 000,
       к распределению 18 000 000 − 5 000 000 + 1 000 000 = 14 000 000: возврат сперва гасит аванс того же проекта,
       а его в прибыли не было. Распределили раньше, от 13 000 000, 1-го числа М: NUR 1 300 000,
       Налоги 650 000, Совладелец 5 200 000, из них выплачено 2 000 000.
   М: перевод 1 300 000 Карта → Фонд NUR и выплата Мираншаху 2 000 000 (части распределения); оплата
       10 000 000; «Налоги» 400 000 с Карты (из конверта «Налоги»); «Садака» 300 000 с Фонда NUR (из конверта
       NUR); «Аренда» 1 000 000; перевод 2 000 000 Карта → Резерв; Мираншах позже взял ещё 1 000 000 с Налички.
       Завтрашним числом — «Аренда» 500 000 с Карты (в остатках её ещё нет).
       В боевой базе строки и выдачи совладельца лежат отдельно (fin_month_owner): в распределении — общая строка
       «Совладельцам» и общая отметка; бот сводит их обратно.
       Приход 10 000 000, расход 1 000 000 (налоги и садака — из конвертов: 700 000), прибыль 9 000 000.
   [A] Карта 20 000 000 + 5 000 000 − 6 000 000 − 1 000 000 − 1 300 000 − 2 000 000 + 10 000 000 − 400 000
       − 1 000 000 − 2 000 000 = 21 300 000; Наличка 3 000 000 − 1 000 000 = 2 000 000; Резерв 2 000 000;
       Фонд NUR 1 300 000 − 300 000 = 1 000 000. Всего 26 300 000, оборотные 26 300 000 − 2 000 000 − 1 000 000
       = 23 300 000. Отложено в конвертах: Налоги 650 000 − 400 000 = 250 000 (NUR лежит на фонде).
   [G] Свободно: оборотные 23 300 000, завтра уйдёт 500 000 → самый низкий остаток 22 800 000 (поступление «Беты»
       позже его только поднимает); минус отложенное 250 000 = 22 550 000. Будущим числом — 1 операция.
   [B] М: приход 10 000 000, расход 1 000 000, прибыль 9 000 000, из конвертов 700 000.
   [C] ПМ: приход 24 000 000, авансы 5 000 000, возвраты 1 000 000, расход 6 000 000, прибыль 18 000 000,
       к распределению 14 000 000; распределение — NUR 1 300 000, Налоги 650 000, Совладелец 5 200 000 (выдано при
       распределении 2 000 000).
   [D] Конверты: NUR — на счёте 1 000 000, со счёта ушло «Садака» 300 000; Налоги — осталось 250 000, потрачено 400 000.
   [E] Мираншах (100%): прибыль за всё время = (20 000 000 + 10 000 000) − (6 000 000 + 1 000 000)
       = 23 000 000 (аванс — не выручка, и его возврат её не уменьшает, траты из конвертов — не расход); отложено в конверты 1 300 000 + 650 000
       = 1 950 000 → делится 21 050 000. Внёс 3 000 000, взял 2 000 000 + 1 000 000 = 3 000 000 → может ещё взять
       3 000 000 + 21 050 000 − 3 000 000 = 21 050 000. «Кто» вклада лежит отдельно от операций.
   [F] Кто должен: «Бета» 4 000 000 в месяц с ПМ, оплат нет — долг за ПМ (и за М, если 1-е число уже прошло).
   [P] Те же числа даёт кабинет (finMath, finMonthMath, fn2EnvAcc, fn2Debtors) на той же сцене.
   [U] Сервер Supabase живёт в UTC: та же сводка, посчитанная в UTC, совпадает с ташкентской до знака.
   [R] Деньги в боте: владелец и директор с правом «Финансы» — да; директор без этого права, ПМ, сотрудник с
       правом смотреть финансы, «финансовый директор» без отметки директора, клиент, ушедший, профиль без
       агентства — нет.
   [Q] Вопрос о деньгах: «сколько в NUR», «кто нам должен», «500 сум куда ушли», «сколько ушло на Офис» — да;
       «Что насчёт проекта Stella?», «Кто должен сдать отчёт?», «Какая должность у Инженера?», «Свободна ли Модератор
       завтра?», «Ждём ответа клиента», «Как дела у Мираншаха с задачами?», «Офисные задачи», «сколько осталось
       задач», «сколько у нас проектов», «сколько пришло заявок», «какой остаток задач», «должна ли Модератор прийти»,
       «Реклама в Instagram — какие идеи?» (статья «Реклама») — нет. После ответа бота о деньгах: «а в ноябре?»,
       «а за год?» — да; «Спасибо», «Какие задачи у меня на завтра?», «Что с проектом Stella?», «А что у меня сегодня?», «что будет на этой
       неделе?» — нет; после
       обычного ответа «а в ноябре?» — нет.
   [T] Кабинет: «Деньги в Telegram» — у того, кому можно: без Telegram — «сначала привяжите», без кнопки;
       привязан — номер «…4321» и «Включить»; нажали — код FIN-… для бота; подтверждён — «Выключить»;
       кому нельзя — карточки нет. */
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
  const tm = new Date(Date.parse(tk + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10), tomorrow = tm;
  const accounts = [
    { id: 'card', name: 'Карта', kind: 'card', opening_balance: 0, sort: 1 },
    { id: 'cash', name: 'Наличка', kind: 'cash', opening_balance: 0, sort: 2 },
    { id: 'res', name: 'Резерв', kind: 'bank', opening_balance: 0, is_reserve: true, purpose: 'reserve', sort: 3 },
    { id: 'nur', name: 'Фонд NUR', kind: 'card', opening_balance: 0, purpose: 'charity', sort: 4 }];
  const envelopes = [
    { id: 'eN', name: 'NUR', kind: 'account', pct: 10, account_id: 'nur', sort: 0, created_at: PM + '-01T00:00:00Z' },
    { id: 'eT', name: 'Налоги', kind: 'keep', pct: 5, category: 'Налоги', sort: 1, created_at: PM + '-01T00:00:00Z' },
    { id: 'eO', name: 'Совладелец', kind: 'owner', pct: 40, owner_id: 'o1', sort: 2, created_at: PM + '-01T00:00:00Z' }];
  const owners = [{ id: 'o1', name: 'Мираншах', share_pct: 100 }];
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
    op('5', PM + '-10', 'owner_in', 3000000, 'cash', { owner_id: 'o1', created_at: PM + '-10T06:00:00Z' }),
    op('6', M + '-01', 'transfer', 1300000, 'card', { account_to: 'nur', month_close_id: 'm1' }),
    op('7', M + '-01', 'owner_out', 2000000, 'card', { owner_id: 'o1', month_close_id: 'm1' }),
    op('8', M + '-01', 'income', 10000000, 'card', { project_id: 'P1' }),
    op('9', M + '-01', 'expense', 400000, 'card', { category: 'Налоги' }),
    op('10', M + '-01', 'expense', 300000, 'nur', { category: 'Садака' }),
    op('11', M + '-01', 'expense', 1000000, 'card', { category: 'Аренда' }),
    op('12', M + '-01', 'transfer', 2000000, 'card', { account_to: 'res' }),
    op('13', M + '-01', 'expense', 999999, 'card', { category: 'Аренда', voided_at: after }),
    op('14', M + '-01', 'owner_out', 1000000, 'cash', { owner_id: 'o1' }),
    op('15', tomorrow, 'expense', 500000, 'card', { category: 'Аренда' })];
  const plans = [{ id: 'pB', flow: 'in', title: 'Бета', amount: 4000000, every: 'month', day_of_month: +tk.slice(8) === 1 ? 3 : 1, starts_on: PM + '-01', project_id: 'P2' }];      // оплата «Беты» — всегда позже завтрашней аренды; первого числа она пришлась бы на сегодня
  const projects = [{ id: 'P1', name: 'Альфа', status: 'active', mrr: 15000000 }, { id: 'P2', name: 'Бета', status: 'active', mrr: 4000000 }];
  /* как в боевой базе: совладелец в распределении — общей строкой, сам — в fin_month_owner */
  const d0 = months[0].distributed;
  const monthsDb = [Object.assign({}, months[0], { distributed: Object.assign({}, d0, {
    rows: d0.rows.filter(r => r.kind !== 'owner').concat([{ env: '__own', kind: 'owner', name: 'Совладельцам', split: true, amount: 5200000 }]),
    paid: [{ k: 'env:__own', amount: 2000000 }] }) })];
  const mnOwn = [{ month_id: 'm1', rows: d0.rows.filter(r => r.kind === 'owner'), paid: d0.paid }];
  return { tk, M, PM, accounts, envelopes, owners, months, monthsDb, mnOwn, ops, plans, projects };
}

(async () => {
  console.log('[S] арифметика бота — дословно из кабинета');
  ok('fin_core.mjs совпадает с пересборкой из index.html', fs.readFileSync(OUT, 'utf8') === build());

  const S = scene();
  const dir = path.join(__dirname, '../supabase/functions/tg-webhook/');
  const D = await import(require('url').pathToFileURL(path.join(dir, 'fin_digest.mjs')).href);
  const AC = await import(require('url').pathToFileURL(path.join(dir, 'access.mjs')).href);
  /* «кто» вклада — в отдельной таблице, как в боевой базе: сводим так же, как бот */
  /* «кто» операций совладельца — тоже отдельно: в операциях owner_id пуст */
  const ops = S.ops.map(o => Object.assign({}, o, /^owner_/.test(o.kind) ? { owner_id: null } : {})), months = JSON.parse(JSON.stringify(S.monthsDb));
  D.finMergeOwners(ops, months, S.envelopes, S.ops.filter(o => o.owner_id).map(o => ({ op_id: o.id, owner_id: o.owner_id, who: null })), S.mnOwn);
  const data = { accounts: S.accounts, ops, plans: S.plans, months, envelopes: S.envelopes, owners: S.owners, projects: S.projects };
  const G = D.finDigest(data, { owners: true, today: S.tk });
  const ds = G.деньги_сейчас, m0 = G.месяцы[0], m1 = G.месяцы.filter(x => x.месяц.indexOf(' (') < 0)[0] || {};
  const env = n => G.конверты.filter(e => e.конверт === n)[0] || {};

  console.log('[A] деньги сейчас');
  ok('[A] всего 26 300 000, оборотные 23 300 000, резерв 2 000 000, фонд 1 000 000, в конвертах 250 000',
    ds.всего_на_счетах === 26300000 && ds.оборотные_без_резерва_и_фонда === 23300000 && ds.в_резерве === 2000000
    && ds.в_фонде_благотворительности === 1000000 && ds.отложено_в_конвертах === 250000, ds);
  ok('[A] по счетам: Карта 21 300 000, Наличка 2 000 000, Резерв 2 000 000, Фонд NUR 1 000 000',
    G.счета.map(a => a.счёт + ':' + a.остаток).join(',') === 'Карта:21300000,Наличка:2000000,Резерв:2000000,Фонд NUR:1000000', G.счета);
  ok('[G] свободно 22 550 000; будущим числом 1 операция, и она помечена в списке',
    ds.свободно_можно_тратить === 22550000 && ds.операций_будущим_числом_не_в_остатке === 1
    && G.операции.filter(x => /БУДУЩИМ ЧИСЛОМ/.test(x)).length === 1, [ds.свободно_можно_тратить, ds.операций_будущим_числом_не_в_остатке]);
  console.log('[B] этот месяц');
  ok('[B] приход 10 000 000, расход 1 000 000, прибыль 9 000 000, из конвертов 700 000; отменённая аренда не в счёт',
    m0.приход === 10000000 && m0.расход === 1000000 && m0.прибыль === 9000000 && m0.потрачено_из_конвертов_не_в_расходе === 700000, m0);
  console.log('[C] прошлый месяц и его распределение');
  ok('[C] приход 24 000 000, авансы 5 000 000, возвраты 1 000 000, расход 6 000 000, прибыль 18 000 000, к распределению 14 000 000',
    m1.приход === 24000000 && m1.из_него_авансы === 5000000 && m1.возвраты_клиентам === 1000000 && m1.расход === 6000000
    && m1.прибыль === 18000000 && m1.к_распределению === 14000000, m1);
  const rows = (m1.распределение && m1.распределение.строки) || [];
  ok('[C] распределено (общая строка совладельцев сведена обратно): NUR 1 300 000, Налоги 650 000, Совладелец 5 200 000, выдано 2 000 000',
    rows.map(r => r.конверт + ':' + r.сумма + (r.выдано_при_распределении != null ? '/' + r.выдано_при_распределении : '')).join(',') === 'NUR:1300000,Налоги:650000,Совладелец:5200000/2000000', rows);
  console.log('[D] конверты');
  ok('[D] NUR на счёте 1 000 000, ушло «Садака» 300 000; Налоги — осталось 250 000, потрачено 400 000',
    env('NUR').сейчас_на_счёте === 1000000 && JSON.stringify(env('NUR').ушло_со_счёта) === JSON.stringify([{ куда: 'Садака', сумма: 300000 }])
    && env('Налоги').осталось === 250000 && env('Налоги').потрачено === 400000, G.конверты);
  console.log('[E] совладельцы');
  const ab = ((G.совладельцы || {}).строки || [])[0] || {};
  ok('[E] Мираншах: делится 21 050 000, внёс 3 000 000, взял 3 000 000, может ещё взять 21 050 000',
    G.совладельцы.делится_прибыль_за_всё_время === 21050000 && ab.имя === 'Мираншах' && ab.внёс === 3000000 && ab.взял === 3000000
    && ab.доля_прибыли === 21050000 && ab.может_ещё_взять === 21050000, G.совладельцы);
  console.log('[F] кто должен');
  const want = S.tk > S.M + '-01' ? 8000000 : 4000000;
  ok('[F] «Бета» должна ' + want + ' (с прошлого месяца, оплат нет)',
    G.кто_должен.every(x => x.что === 'Бета') && G.кто_должен.reduce((s, x) => s + x.долг, 0) === want, G.кто_должен);
  console.log('[U] сервер в UTC');
  const tmp = path.join(require('os').tmpdir(), 'botfin_' + process.pid + '.json');
  fs.writeFileSync(tmp, JSON.stringify({ data, today: S.tk }));
  const U = require('child_process').execFileSync(process.execPath, ['--input-type=module', '-e',
    "import fs from 'fs'; const { finDigest } = await import(" + JSON.stringify(require('url').pathToFileURL(path.join(dir, 'fin_digest.mjs')).href) + ");"
    + "const x = JSON.parse(fs.readFileSync(" + JSON.stringify(tmp) + ", 'utf8')); process.stdout.write(JSON.stringify(finDigest(x.data, { owners: true, today: x.today })));"],
    { env: Object.assign({}, process.env, { TZ: 'UTC' }) }).toString();
  fs.unlinkSync(tmp);
  ok('[U] сводка в UTC — та же, что в Ташкенте', U === JSON.stringify(G), U.length + ' / ' + JSON.stringify(G).length);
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
    const aside = fn2EnvAside(_FE(), acc, X.accounts).total, own = finOwnersNow().b.rows[0];
    return { total: m.total, working: m.working, reserve: m.reserve, charity: m.charity, aside,
      free: Math.max(0, fn2Free().free - aside), saldo: own && own.saldo, due: own && own.due,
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
  ok('[P] «свободно» и карточка совладельца: кабинет и бот — одно и то же',
    C.free === ds.свободно_можно_тратить && C.due === ab.доля_прибыли && C.saldo === ab.может_ещё_взять, [C.free, C.due, C.saldo]);
  /* [L] вчера не заплатили за зал 3 000 000: 22 550 000 − 3 000 000 = 19 550 000 — и в кабинете, и в боте */
  const yd = new Date(new Date(S.tk + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10), late = { id: 'late', flow: 'out', title: 'Зал', category: 'Зал', amount: 3000000, every: 'once', due_date: yd };
  const L = D.finDigest(Object.assign({}, data, { plans: S.plans.concat([late]) }), { owners: true, today: S.tk });
  const LC = await page.evaluate(p => { const keep = window.FINP; window.FINP = keep.concat([p]); const X = _FX(), f = fn2Free(), a = fn2EnvAside(_FE(), fn2EnvAcc(_FE(), X, _FM(), finMath(X.accounts, X.ops, { asOf: finToday() }).byId), X.accounts).total; window.FINP = keep; return Math.max(0, f.free - a); }, late);
  const LB = (Object.values(L).find(x => x && x.свободно_можно_тратить !== undefined) || {}).свободно_можно_тратить, row = L.ближайшие_платежи_30_дней[0];
  ok('[L] просроченный платёж вычтен одинаково: 19 550 000 в боте и в кабинете', LB === 19550000 && LC === 19550000, [LB, LC]);
  ok('[L] в списке бота он первый и помечен', row.что === 'Зал' && row.дата === yd && row.просрочен === true, row);
  console.log('[T] «Деньги в Telegram» в кабинете');
  const T = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } }; window.tMe = () => window.__me;
    window.FINS = {}; window.FINFX = []; window.FINEH = null; window._FN2CUR = 'uzs'; window._FN2TAB = 'dash';
    window.FINANCE = { ready: true, projects: PROJECTS, services: [], tariffs: [], snapshots: [] };
    document.getElementById('app-ag').classList.add('on');
    document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.toggle('on', n.dataset.m === 'finance'));
    const card = () => { const e = document.getElementById('fn2-tg'); return e ? e.textContent.replace(/\s+/g, ' ') : null; };
    const out = {};
    window.FINTG = { can: true, linked: false, trusted: false }; renderFinance(); out.unlinked = card(); out.unlinkedBtn = !!document.getElementById('fn2-tg-b');
    window.FINTG = { can: true, linked: true, tg_tail: '4321', trusted: false }; renderFinance(); out.off = card();
    let called = null; window.tFinTgSet = async on => { called = on; return { code: 'FIN-ABCDEF0123', expires_at: new Date(Date.now() + 6e5).toISOString() }; };
    document.getElementById('fn2-tg-b').click(); await sleep(80); out.called = called; out.code = card();
    window.FINTG = { can: true, linked: true, tg_tail: '4321', trusted: true }; window.tFinTgSet = async on => { called = on; return { state: { can: true, linked: true, trusted: false } }; };
    renderFinance(); out.on = card();
    window.FINTG = { can: false, linked: true, trusted: false }; renderFinance(); out.cannot = card();
    return out;
  });
  ok('[T] без Telegram — «сначала привяжите», кнопки нет', /Сначала привяжите Telegram/.test(T.unlinked || '') && T.unlinkedBtn === false, T);
  ok('[T] привязан — номер «…4321» и «Включить»; нажали — код FIN-ABCDEF0123 для бота; подтверждён — «Выключить»',
    /…4321/.test(T.off || '') && /Включить$/.test((T.off || '').trim()) && T.called === true
    && /Отправьте боту в Telegram код FIN-ABCDEF0123/.test(T.code || '') && /Выключить$/.test((T.on || '').trim()), T);
  ok('[T] кому деньги в Telegram не положены — карточки нет', T.cannot === null, T.cannot);
  ok('кабинет без ошибок на странице', errs.length === 0, errs);
  await b.close();

  console.log('[R] кому бот говорит о деньгах');
  const R = p => AC.accessOf(Object.assign({ agency_id: 'AG' }, p)).isFin, FV = { finance: { view: true } };
  ok('[R] владелец и директор с правом «Финансы» — да', R({ role: 'agency_owner' }) && R({ role: 'member', is_director: true, permissions: FV }));
  ok('[R] директор без права «Финансы», ПМ, сотрудник с правом смотреть финансы, «финансовый директор» без отметки — нет',
    !R({ role: 'member', is_director: true }) && !R({ role: 'member', is_pm: true, permissions: FV }) && !R({ role: 'member', permissions: FV })
    && !R({ role: 'member', role_title: 'Финансовый директор', permissions: FV }));
  ok('[R] клиент, ушедший владелец и профиль без агентства — нет',
    !R({ role: 'client' }) && !R({ role: 'agency_owner', archived_at: '2026-01-01' }) && !AC.accessOf({ role: 'agency_owner' }).isFin);
  ok('[R] и в списке разделов у ПМ финансов нет', AC.accessOf({ role: 'member', is_pm: true, agency_id: 'AG' }).modules.indexOf('finance') < 0);
  console.log('[Q] вопрос о деньгах');
  const F = { envelopes: [{ name: 'NUR' }], accounts: [{ name: 'Карта' }], categories: ['Офис', 'Реклама'] };
  const yes = ['сколько в NUR', 'кто нам должен', '500 сум куда ушли', 'сколько ушло на Офис'], no = ['Что насчёт проекта Stella?', 'Кто должен сдать отчёт?',
    'Какая должность у Инженера?', 'Свободна ли Модератор завтра?', 'Ждём ответа клиента', 'Как дела у Мираншаха с задачами?', 'Офисные задачи', 'что у меня сегодня',
    'сколько осталось задач', 'сколько у нас проектов', 'сколько пришло заявок', 'какой остаток задач', 'должна ли Модератор прийти', 'Реклама в Instagram — какие идеи?'];
  ok('[Q] о деньгах: ' + yes.join(' · '), yes.every(q => AC.isFinanceQ(q, F)), yes.filter(q => !AC.isFinanceQ(q, F)));
  ok('[Q] не о деньгах: ' + no.length + ' обычных вопросов', no.every(q => !AC.isFinanceQ(q, F)), no.filter(q => AC.isFinanceQ(q, F)));
  const HF = [{ role: 'user', content: 'сколько в NUR' }, { role: 'assistant', content: '…', meta: { fin: true } }];
  ok('[Q] после ответа о деньгах: «а в ноябре?», «а за год?» — о деньгах; «Спасибо», «Какие задачи у меня на завтра?», «Что с проектом Stella?» — нет',
    AC.isFinanceQ('а в ноябре?', F, HF) && AC.isFinanceQ('а за год?', F, HF)
    && !AC.isFinanceQ('Спасибо', F, HF) && !AC.isFinanceQ('Какие задачи у меня на завтра?', F, HF) && !AC.isFinanceQ('Что с проектом Stella?', F, HF)
    && !AC.isFinanceQ('А что у меня сегодня?', F, HF) && !AC.isFinanceQ('что будет на этой неделе?', F, HF));
  ok('[Q] «а в ноябре?» после обычного ответа — не о деньгах',
    !AC.isFinanceQ('а в ноябре?', F, [{ role: 'user', content: 'что у меня сегодня' }, { role: 'assistant', content: '…', meta: null }]));
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
