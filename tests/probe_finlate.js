/* probe_finlate — просроченный неоплаченный платёж остаётся в «Свободно»: его всё равно отдавать. На бумаге, сегодня 13.08.2026, на карте 20 000 000:
     последняя аренда 12 000 000, срок 12.08 (вчера), не заплачена — свободно 8 000 000, а не 20 000 000;
     заплатили 5 000 000 — на карте 15 000 000, осталось отдать 7 000 000 — свободно 8 000 000;
     заплатили всё — на карте 8 000 000, просроченного нет — свободно 8 000 000;
     клиент не заплатил 9 000 000 вчера — на «свободно» не влияет;
     ещё и налог 3 000 000 послезавтра — 20 − 12 − 3 = 5 000 000. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1300, height: 900 }, timezoneId: 'Asia/Tashkent' })).newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.clock.setFixedTime(new Date('2026-08-13T14:00:00+05:00'));
  await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof fn2Free === 'function');

  console.log('[B] «Свободно» и просроченный платёж');
  const F = await p.evaluate(() => {
    const A = [{ id: 'W', name: 'Карта', kind: 'card', opening_balance: 20000000, sort: 1 }];
    const rent = { id: 'r', flow: 'out', title: 'Аренда', category: 'Аренда', amount: 12000000, every: 'month', day_of_month: 12, starts_on: '2026-08-01', ends_on: '2026-08-31' }, tax = { id: 't', flow: 'out', title: 'Налог', category: 'Налоги', amount: 3000000, every: 'once', due_date: '2026-08-15' };
    const cl = { id: 'c', flow: 'in', project_id: 'p1', title: 'DeTroyd Smart', amount: 9000000, every: 'once', due_date: '2026-08-12' };
    const op = (id, amount, plan) => ({ id, kind: 'expense', category: 'Аренда', amount, account_id: 'W', op_date: '2026-08-13', plan_id: plan || null, plan_period: plan ? '2026-08-01' : null });
    const run = (plans, ops) => { window.FINX = { ready: true, accounts: A, ops: ops || [] }; window.FINP = plans; const f = fn2Free(); return { free: f.free, out: f.outSum, n: f.board.items.length, first: (f.board.items[0] || {}).date, day: (f.days[0] || {}).date, same: finFreeNow().free }; };
    const o = { late: run([rent]), part: run([rent], [op('o1', 5000000, 'r')]), full: run([rent], [op('o1', 12000000, 'r')]), plain: run([rent], [op('o1', 12000000)]), client: run([cl]), both: run([rent, tax]),
      old: run([Object.assign({}, rent, { starts_on: '2026-08-13' })]), arch: run([Object.assign({}, rent, { archived_at: '2026-08-01' })]), once: run([Object.assign({}, tax, { due_date: '2026-02-10' })]) }; return o; });
  ok('аренда со сроком вчера не заплачена — свободно 8 млн, а не 20', F.late.free === 8000000 && F.late.same === 8000000, F.late);
  ok('в «30 днях» она первая, со своей датой; уходит сегодня; «Уйдёт» — 12 млн', F.late.first === '2026-08-12' && F.late.day === '2026-08-13' && F.late.out === 12000000, F.late);
  ok('заплатили часть — вычитается остаток', F.part.free === 8000000 && F.part.out === 7000000, F.part);
  ok('заплатили всё, с отметкой плана и без — просроченного нет', F.full.out === 0 && F.plain.out === 0 && F.full.free === 8000000 && F.plain.free === 8000000, [F.full, F.plain]);
  ok('неоплаченное клиентом вчера ничего не прибавляет', F.client.free === 20000000 && F.client.n === 0, F.client);
  ok('просроченный и будущий складываются', F.both.out === 15000000 && F.both.free === 5000000, F.both);
  ok('правило начали сегодня — задним числом не должны; снятое с учёта — тоже', F.old.out === 0 && F.arch.out === 0, [F.old, F.arch]);
  ok('старый разовый счёт остаётся долгом', F.once.free === 17000000, F.once);
  ok('ошибок страницы нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
