/* probe_fn2 — простой экран «Финансов»: дашборд с помощником по шагам, приход, P&L проектов, расходы.

   Расчёты (fn2…) — поверх прежней арифметики модуля (finMonthMath, finPlanBoard, finMonthPlan).
   Посчитано на бумаге для марта 2025 (давно прошедший месяц — числа не зависят от дня прогона):
     операции: оплата APOLO 10 000 000; оплата Artel 4 000 000; аванс Artel 2 000 000;
               возврат Artel 1 000 000; расход «Реклама» на APOLO 3 000 000; «Аренда» 2 500 000;
               «Сервисы» 500 000; отменённая оплата APOLO 99 000 000 — не считается.
     [M] месяц кассой, как во всём модуле: приход 10 + 4 + 2 − 1 (возврат) = 15 000 000, в нём аванс 2 000 000;
         расход 3 000 000 + 2 500 000 + 500 000 = 6 000 000; чистая прибыль 9 000 000; маржа 9/15 = 60%;
         к распределению 9 000 000 − 2 000 000 (аванс не делим) + 1 000 000 (возврат был из аванса,
         его в прибыли не было) = 8 000 000: заработано 14 000 000, потрачено 6 000 000.
     [P] APOLO: пришло 10 000 000, затраты 3 000 000, прибыль 7 000 000, маржа 70%;
         Artel: пришло 4 + 2 − 1 = 5 000 000, затрат нет, прибыль 5 000 000, маржа 100%;
         закрытый проект без денег в списке не появляется — 2 строки.
     [C] концентрация прибыли: 7/12 = 58,3 → 58%, 5/12 = 41,7 → 42%.
     [D] планы: APOLO 10 000 000 на 3-е, Artel 6 000 000 на 5-е. Оплаты без привязки к плану раздаются планам
         проекта по очереди: APOLO 10 000 000 → план закрыт; Artel: аванс 2 000 000 плановый платёж не закрывает
         (деньги вперёд), возврат 1 000 000 сперва гасит аванс (возвращают деньги за несделанную работу) —
         регулярные оплаты остаются 4 000 000 → остаток 6 000 000 − 4 000 000 = 2 000 000.
         Кто должен на 20 марта (срок до 19-го): только Artel — 2 000 000, 20 − 5 = 15 дней.
         На 4 марта (срок до 3-го) Artel ещё не наступил → никого.
     [D2] у проекта два плана: A 1 000 на 3-е, B 500 на 15-е. Оплата 1 000 привязана к A → на 25-е должен B 500
          (одни деньги не закрывают оба плана). Без привязки пришло 1 200 → A закрыт, B остаток 300.
     [E] статьи: «Реклама» 3 000 000 (проекты), «Аренда» 2 500 000 (агентство, регулярный, план 2 500 000),
         «Сервисы» 500 000, «Зарплаты» — план 8 000 000, факта нет; порядок по факту: Реклама, Аренда, Сервисы,
         Зарплаты. Регулярный расход закрывается расходами своей статьи без привязки: аренда — 0, зарплаты — 8 000 000.
         Расход 1 сум в «Зарплаты» закрывает 1 сум, а не весь план: остаток 7 999 999.
         Расход « Зарплаты » 3 000 000 с пробелами — та же статья: остаток плана 5 000 000.
         Статья «Аренда » с пробелом — та же «Аренда»: строк по-прежнему 4, аренда 2 500 100.
     [R] хватит денег: оборотные 30 000 000 при среднем расходе 6 000 000 → 5 месяцев; оборотных нет → «денег нет»;
         среднего расхода нет → не считаем.
     [G] помощник: 3 оплаты, 3 расхода, 1 неоплаченный плановый расход, 1 должник, P&L не смотрели, месяц идёт →
         шаг 1 сделан, текущий — 2 «Внести расходы», 5-й закрыт до конца месяца; сделано 1 из 5.
         Всё сделано кроме распределения, месяц прошёл → текущий — 5-й; сделано 4 из 5.
   Экран (текущий месяц, все операции 1-го числа): пять вкладок по порядку; приход 9 000 000, расход 4 000 000,
   прибыль 5 000 000, маржа 5/9 = 55,6 → 56%; в P&L две строки; имя проекта с разметкой — текстом;
   «+ Приход» открывает запись оплаты; без счетов — мастер первого запуска; шаг помощника ведёт на вкладку.
   Оплата по плану: план APOLO 6 000 000, без привязки пришло 4 000 000 → «ждём» 2 000 000 и «+ Оплата» подставляет
   остаток 2 000 000. Права: сотрудник без права на финансы — экран не рисуется; сотрудник со своими проектами —
   прежний срез. Разметка в названиях проекта, статьи и плана — текстом на всех вкладках. На телефоне (390) таблица
   прокручивается, а не обрезается. Кнопки распределения сохраняют свой вид. Смена месяца не сбрасывает вкладку. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await page.evaluate(() => { window.tLoadFin = async () => {}; window.tLoadFinance = async () => {}; });

  const R = await page.evaluate(() => {
    const P = { from: '2025-03-01', to: '2025-03-31', label: 'март', ym: '2025-03' };
    const X = { ready: true, accounts: [{ id: 'B', name: 'Карта', kind: 'card', opening_balance: 1000000, sort: 1 }], ops: [
      { id: '1', op_date: '2025-03-03', kind: 'income', amount: 10000000, account_id: 'B', project_id: 'p1', category: 'Оплата клиента' },
      { id: '2', op_date: '2025-03-06', kind: 'income', amount: 4000000, account_id: 'B', project_id: 'p2', category: 'Оплата клиента' },
      { id: '3', op_date: '2025-03-07', kind: 'prepay', amount: 2000000, account_id: 'B', project_id: 'p2', category: 'Оплата клиента' },
      { id: '4', op_date: '2025-03-10', kind: 'refund_out', amount: 1000000, account_id: 'B', project_id: 'p2' },
      { id: '5', op_date: '2025-03-08', kind: 'expense', amount: 3000000, account_id: 'B', project_id: 'p1', category: 'Реклама' },
      { id: '6', op_date: '2025-03-05', kind: 'expense', amount: 2500000, account_id: 'B', category: 'Аренда' },
      { id: '7', op_date: '2025-03-09', kind: 'expense', amount: 500000, account_id: 'B', category: 'Сервисы' },
      { id: '8', op_date: '2025-03-11', kind: 'income', amount: 99000000, account_id: 'B', project_id: 'p1', voided_at: '2025-03-12' } ] };
    const projects = [{ id: 'p1', name: 'APOLO', mrr: 10000000, status: 'active' }, { id: 'p2', name: 'Artel', mrr: 8000000, status: 'active' },
      { id: 'p3', name: 'Закрытый', mrr: 5000000, status: 'done' }];
    const plans = [
      { id: 'a', flow: 'in', title: 'APOLO', amount: 10000000, every: 'month', day_of_month: 3, project_id: 'p1' },
      { id: 'b', flow: 'in', title: 'Artel', amount: 6000000, every: 'month', day_of_month: 5, project_id: 'p2' },
      { id: 'c', flow: 'out', title: 'Аренда', amount: 2500000, every: 'month', day_of_month: 5, category: 'Аренда' },
      { id: 'd', flow: 'out', title: 'Зарплаты', amount: 8000000, every: 'month', day_of_month: 10, category: 'Зарплаты' } ];
    const out = {};
    out.M = fn2Month(X, P);
    out.P = fn2Projects(X, P, projects);
    out.L = fn2Plans(plans, X.ops, P, '2025-03-31').filter(i => i.flow === 'in').map(i => i.title + ':' + i.left);
    const P2 = { from: '2025-03-01', to: '2025-03-31' };
    const two = [{ id: 'A', flow: 'in', title: 'A', amount: 1000, every: 'month', day_of_month: 3, project_id: 'q' },
                 { id: 'B', flow: 'in', title: 'B', amount: 500, every: 'month', day_of_month: 15, project_id: 'q' }];
    out.D2a = fn2Debtors(two, [{ id: 'x', op_date: '2025-03-04', kind: 'income', amount: 1000, project_id: 'q', plan_id: 'A', plan_period: '2025-03-01' }], P2, '2025-03-25');
    // [D3] хвост: план Q 1 000 пятого числа, заведён в январе; оплаты без отметки 7 янв и 3 мар (поздняя за февраль)
    const q = [{ id: 'Q', flow: 'in', title: 'Q', amount: 1000, every: 'month', day_of_month: 5, project_id: 'q', created_at: '2025-01-10T09:00:00Z' }];
    const qo = [{ id: 'j', op_date: '2025-01-07', kind: 'income', amount: 1000, project_id: 'q', account_id: 'B' },
                { id: 'm', op_date: '2025-03-03', kind: 'income', amount: 1000, project_id: 'q', account_id: 'B' }];
    out.D3 = fn2Debtors(q, qo, P2, '2025-03-20');
    out.D3b = fn2Debtors(q, qo.slice(0, 1), P2, '2025-03-20');
    // [D3d] план заведён в марте; деньги без отметки пришли в январе — мартовский план они не закрывают
    out.D3d = fn2Debtors(q.map(x => Object.assign({}, x, { created_at: '2025-03-01T00:00:00Z' })), qo.slice(0, 1), P2, '2025-03-20');
    // [D3e] план заведён в марте; январский возврат 500 без отметки не уменьшает мартовскую оплату 1 000 — март закрыт
    out.D3e = fn2Debtors(q.map(x => Object.assign({}, x, { created_at: '2025-03-01T00:00:00Z' })),
      [{ id: 'r', op_date: '2025-01-20', kind: 'refund_out', amount: 500, project_id: 'q', account_id: 'B' }, qo[1]], P2, '2025-03-20');
    // [D3f] заплатили ровно 1 000, потом вернули 400 — план не закрыт, должен 400
    out.D3f = fn2Debtors(q, [qo[0], { id: 'f', op_date: '2025-02-05', kind: 'income', amount: 1000, project_id: 'q', account_id: 'B' },
      { id: 'g', op_date: '2025-03-05', kind: 'income', amount: 1000, project_id: 'q', account_id: 'B' },
      { id: 'h', op_date: '2025-03-06', kind: 'refund_out', amount: 400, project_id: 'q', account_id: 'B' }], P2, '2025-03-20');
    // [D5] оплата, записанная «сегодня» (12 марта) без отметки, по плану на 10-е — долга нет
    out.D5 = fn2Debtors([{ id: 'T', flow: 'in', title: 'T', amount: 1000, every: 'month', day_of_month: 10, project_id: 't' }],
      [{ id: 't1', op_date: '2025-03-12', kind: 'income', amount: 1000, project_id: 't', account_id: 'B' }], P2, '2025-03-12');
    // [D6] разовый счёт на 25 февраля, заведён 5 марта задним числом — долг за февраль, 23 дня на 20 марта
    out.D6 = fn2Debtors([{ id: 'O', flow: 'in', title: 'O', amount: 700, every: 'once', due_date: '2025-02-25', project_id: 'o', created_at: '2025-03-05T08:00:00Z' }], [], P2, '2025-03-20');
    // [D7] аванс 5 000 и его частичный возврат 2 000; оплаты 1 000 в январе, феврале, марте — никто не должен
    out.D7 = fn2Debtors(q, [{ id: 'a1', op_date: '2025-01-02', kind: 'prepay', amount: 5000, project_id: 'q', account_id: 'B' },
      { id: 'a2', op_date: '2025-01-20', kind: 'refund_out', amount: 2000, project_id: 'q', account_id: 'B' },
      { id: 'a3', op_date: '2025-01-07', kind: 'income', amount: 1000, project_id: 'q', account_id: 'B' },
      { id: 'a4', op_date: '2025-02-07', kind: 'income', amount: 1000, project_id: 'q', account_id: 'B' },
      { id: 'a5', op_date: '2025-03-07', kind: 'income', amount: 1000, project_id: 'q', account_id: 'B' }], P2, '2025-03-20');
    // [D8] план заведён 28 февраля в 20:00 UTC — это 1 марта 01:00 в Ташкенте: февраля у него нет, должен только март
    out.D8 = fn2Debtors(q.map(x => Object.assign({}, x, { created_at: '2025-02-28T20:00:00Z' })), [], P2, '2025-03-20');
    out.D3c = fn2Debtors(q.map(x => Object.assign({}, x, { created_at: '2025-03-01T00:00:00Z' })), [], P2, '2025-03-20');
    const W = fn2Win(P2, '2025-03-20'), A = fn2Alloc(q, qo, W);
    out.A = { feb: finPlanBoard(q, A.ops, { from: '2025-02-01', to: '2025-02-28' }).items.map(i => i.left),
      sum: A.ops.reduce((t, o) => t + o.amount, 0), n: A.ops.length };
    // [D4] два плана в статье «Зарплаты»: Инженер 5 000 000 пятого, Пиарщик 3 000 000 десятого; без отметки 3 000 000 двенадцатого
    const sal = [{ id: 'iv', flow: 'out', title: 'Инженер', amount: 5000000, every: 'month', day_of_month: 5, category: 'Зарплаты' },
                 { id: 'pt', flow: 'out', title: 'Пиарщик', amount: 3000000, every: 'month', day_of_month: 10, category: 'Зарплаты' }];
    out.D4 = fn2Plans(sal, [{ id: 'z', op_date: '2025-03-12', kind: 'expense', amount: 3000000, category: 'Зарплаты', account_id: 'B' }], P2, '2025-03-31').map(i => i.title + ':' + i.left);
    out.D2b = fn2Plans(two, [{ id: 'y', op_date: '2025-03-04', kind: 'income', amount: 1200, project_id: 'q' }], P2, '2025-03-25').map(i => i.title + ':' + i.left);
    out.C = fn2Conc(out.P);
    out.D20 = fn2Debtors(plans, X.ops, P, '2025-03-20');
    out.D04 = fn2Debtors(plans, X.ops, P, '2025-03-04');
    out.E = fn2Cats(X, plans, P);
    out.left = fn2Plans(plans, X.ops, P, '2025-03-31').filter(i => i.flow === 'out').map(i => i.title + ':' + i.left);
    const X1 = { accounts: X.accounts, ops: X.ops.concat([{ id: 's1', op_date: '2025-03-12', kind: 'expense', amount: 1, account_id: 'B', category: 'Зарплаты' }]) };
    out.left1 = fn2Plans(plans, X1.ops, P, '2025-03-31').filter(i => i.title === 'Зарплаты').map(i => i.left)[0];
    const X2 = { accounts: X.accounts, ops: X.ops.concat([{ id: 's2', op_date: '2025-03-13', kind: 'expense', amount: 100, account_id: 'B', category: 'Аренда ' }]) };
    const X3 = { accounts: X.accounts, ops: X.ops.concat([{ id: 's3', op_date: '2025-03-14', kind: 'expense', amount: 3000000, account_id: 'B', category: ' Зарплаты ' }]) };
    out.left3 = fn2Plans(plans, X3.ops, P, '2025-03-31').filter(i => i.title === 'Зарплаты').map(i => i.left)[0];
    const E2 = fn2Cats(X2, plans, P, '2025-03-31'); out.E2 = { n: E2.length, rent: (E2.find(r => r.cat === 'Аренда') || {}).fact };
    /* хватит денег: три прошлых месяца с расходами 3, 6, 9 млн */
    out.Rw = [fn2Runway(30000000, 6000000), fn2Runway(-1000000, 6000000), fn2Runway(30000000, null)];
    out.G1 = fn2Guide({ inOps: 3, outOps: 3, outDue: 1, debtors: 1, debtTop: 'Artel — 1 000 000, 15 дней', plSeen: false, monthOver: false, distDone: false, nextGen: 'апреля' });
    out.G3 = fn2Guide({ inOps: 1, outOps: 1, outDue: 0, debtors: 0, allIn: false, debtTop: '', plSeen: false, monthOver: false, distDone: false, nextGen: 'апреля' });
    out.G4 = fn2Guide({ inOps: 1, outOps: 1, outDue: 0, debtors: 0, allIn: true, debtTop: '', plSeen: false, monthOver: false, distDone: false, nextGen: 'апреля' });
    out.G2 = fn2Guide({ inOps: 3, outOps: 3, outDue: 0, debtors: 0, debtTop: '', plSeen: true, monthOver: true, distDone: false, nextGen: 'апреля' });
    return out;
  });

  console.log('[M] месяц');
  ok('приход 15 000 000 (с авансом 2 000 000, минус возврат), расход 6 000 000, прибыль 9 000 000, маржа 60%, к распределению 8 000 000',
    R.M.income === 15000000 && R.M.advance === 2000000 && R.M.expense === 6000000 && R.M.profit === 9000000 && R.M.margin === 60 && R.M.distBase === 8000000, R.M);

  console.log('[P] проекты');
  const pa = R.P.find(r => r.id === 'p1') || {}, pb = R.P.find(r => r.id === 'p2') || {};
  ok('две строки: закрытый проект без денег не появляется', R.P.length === 2, R.P.map(r => r.name));
  ok('APOLO: пришло 10 000 000, затраты 3 000 000, прибыль 7 000 000, маржа 70%',
    pa.got === 10000000 && pa.spent === 3000000 && pa.profit === 7000000 && pa.margin === 70, pa);
  ok('Artel: пришло 5 000 000 (с авансом, минус возврат), прибыль 5 000 000, маржа 100%',
    pb.got === 5000000 && pb.spent === 0 && pb.profit === 5000000 && pb.margin === 100, pb);

  console.log('[C] концентрация прибыли');
  ok('APOLO 58%, Artel 42%, от суммы 12 000 000',
    R.C.sum === 12000000 && R.C.rows.map(r => r.name + ' ' + r.pct).join(',') === 'APOLO 58,Artel 42', R.C);

  console.log('[D] кто должен');
  ok('планы: APOLO закрыт оплатой без привязки, у Artel остаток 2 000 000 — аванс план не закрывает, возврат гасит аванс', R.L.sort().join(',') === 'APOLO:0,Artel:2000000', R.L);
  ok('на 20 марта: только Artel — 2 000 000, 15 дней',
    R.D20.length === 1 && R.D20[0].title === 'Artel' && R.D20[0].left === 2000000 && R.D20[0].days === 15, R.D20);
  ok('на 4 марта: никого — срок Artel ещё не наступил', R.D04.length === 0, R.D04);
  ok('два плана у проекта: оплата по плану A не закрывает B — на 25-е должен B 500', R.D2a.length === 1 && R.D2a[0].title === 'B' && R.D2a[0].left === 500, R.D2a);
  ok('1 200 без привязки раздаются по очереди: A закрыт, у B остаток 300', R.D2b.join(',') === 'A:0,B:300', R.D2b);
  ok('поздняя оплата 3 марта закрывает февраль, а не март: на 20 марта должен март — 1 000, 15 дней',
    R.D3.length === 1 && R.D3[0].date === '2025-03-05' && R.D3[0].left === 1000 && R.D3[0].days === 15 && !R.D3[0].prior, R.D3);
  ok('неоплаченный февраль не пропадает в марте: должны февраль (43 дня, прошлый месяц) и март (15 дней)',
    R.D3b.map(d => d.date + ':' + d.left + ':' + d.days + ':' + d.prior).join(',') === '2025-02-05:1000:43:true,2025-03-05:1000:15:false', R.D3b);
  ok('план, заведённый в марте, не делает клиента должником за прошлые месяцы', R.D3c.length === 1 && R.D3c[0].date === '2025-03-05', R.D3c);
  ok('январские деньги не закрывают план, заведённый в марте: должен март — 1 000', R.D3d.length === 1 && R.D3d[0].date === '2025-03-05' && R.D3d[0].left === 1000, R.D3d);
  ok('январский возврат не съедает мартовскую оплату плана, заведённого в марте: должников нет', R.D3e.length === 0, R.D3e);
  ok('оплатили ровно план, потом вернули 400 — план не закрыт: должен 400', R.D3f.length === 1 && R.D3f[0].date === '2025-03-05' && R.D3f[0].left === 400, R.D3f);
  ok('оплата, записанная сегодня без отметки плана, убирает клиента из «Кто должен»', R.D5.length === 0, R.D5);
  ok('разовый счёт, заведённый после срока, остаётся долгом: 700 за февраль, 23 дня',
    R.D6.length === 1 && R.D6[0].date === '2025-02-25' && R.D6[0].left === 700 && R.D6[0].days === 23 && R.D6[0].prior, R.D6);
  ok('возврат аванса не делает должником клиента, который платил каждый месяц', R.D7.length === 0, R.D7);
  ok('дата заведения плана — по Ташкенту: заведён 1 марта в 01:00 — февраля нет, должен март', R.D8.map(d => d.date).join(',') === '2025-03-05', R.D8);
  ok('оплаты без отметки привязаны к закрытым планам: февраль закрыт и для прежнего расчёта планов; сумма денег та же — 2 000',
    R.A.feb.join(',') === '0' && R.A.sum === 2000, R.A);
  ok('3 000 000 в «Зарплатах» закрывают план Пиарщика на ту же сумму, а не половину Инженера', R.D4.join(',') === 'Инженер:5000000,Пиарщик:0', R.D4);

  console.log('[E] расходы по статьям');
  ok('порядок по факту: Реклама, Аренда, Сервисы, Зарплаты', R.E.map(r => r.cat).join(',') === 'Реклама,Аренда,Сервисы,Зарплаты', R.E.map(r => r.cat));
  const er = R.E.find(r => r.cat === 'Реклама') || {}, ea = R.E.find(r => r.cat === 'Аренда') || {}, ez = R.E.find(r => r.cat === 'Зарплаты') || {};
  ok('Реклама — 3 000 000 на проекты; Аренда — 2 500 000 агентства, регулярный, план 2 500 000; Зарплаты — план 8 000 000, факта нет',
    er.fact === 3000000 && er.proj === 3000000 && er.ag === 0 && ea.fact === 2500000 && ea.ag === 2500000 && ea.regular && ea.plan === 2500000
    && ez.plan === 8000000 && ez.fact === 0, { er, ea, ez });
  ok('регулярный расход закрыт расходом в его статье: аренда — 0, зарплаты — 8 000 000', R.left.sort().join(',') === 'Аренда:0,Зарплаты:8000000', R.left);
  ok('расход 1 сум в «Зарплаты» закрывает 1 сум, а не весь план: остаток 7 999 999', R.left1 === 7999999, R.left1);
  ok('расход « Зарплаты » с пробелами закрывает план «Зарплаты»: остаток 8 000 000 − 3 000 000 = 5 000 000', R.left3 === 5000000, R.left3);
  ok('«Аренда » с пробелом — та же статья: строк 4, аренда 2 500 100', R.E2.n === 4 && R.E2.rent === 2500100, R.E2);

  console.log('[R] хватит денег');
  ok('30 000 000 при расходе 6 000 000 → 5 месяцев; оборотных нет → «денег нет»; без среднего расхода — не считаем',
    R.Rw[0] && R.Rw[0].months === 5 && !R.Rw[0].none && R.Rw[1] && R.Rw[1].none === true && R.Rw[2] === null, R.Rw);

  console.log('[G] помощник по шагам');
  ok('сделан 1 шаг, текущий — «Внести расходы», распределение закрыто до конца месяца',
    R.G1.done === 1 && R.G1.steps.map(s => s.state).join(',') === 'done,now,todo,todo,lock' && R.G1.steps[1].d === 'Не оплачено по плану: 1 платёж', R.G1);
  ok('срок оплаты ещё не настал — «Просроченных оплат нет», а не «все пришли»; все закрыты — «Все плановые оплаты пришли»',
    R.G3.steps[2].d === 'Просроченных оплат нет' && R.G4.steps[2].d === 'Все плановые оплаты пришли', [R.G3.steps[2].d, R.G4.steps[2].d]);
  ok('всё сделано кроме распределения, месяц прошёл — текущий 5-й, 4 из 5',
    R.G2.done === 4 && R.G2.steps.map(s => s.state).join(',') === 'done,done,done,done,now', R.G2.steps.map(s => s.state));

  console.log('[U] экран');
  const seed = (accounts) => page.evaluate((accounts) => {
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    const z = v => String(v).padStart(2, '0'), n = new Date(), d1 = n.getFullYear() + '-' + z(n.getMonth() + 1) + '-01';
    window._FINOFF = 0; window._FN2TAB = 'dash';
    PROJECTS.length = 0;
    PROJECTS.push({ id: 'p1', name: 'APOLO', mrr: 6000000, status: 'active' }, { id: 'p2', name: '<img src=x onerror="window.__x=1">', mrr: 3000000, status: 'active' });
    window.FINX = { ready: true, accounts: accounts ? [{ id: 'B', name: 'Карта', kind: 'card', opening_balance: 1000000, sort: 1 }] : [], ops: [
      { id: '1', op_date: d1, kind: 'income', amount: 6000000, account_id: 'B', project_id: 'p1', category: 'Оплата клиента' },
      { id: '2', op_date: d1, kind: 'income', amount: 3000000, account_id: 'B', project_id: 'p2', category: 'Оплата клиента' },
      { id: '3', op_date: d1, kind: 'expense', amount: 4000000, account_id: 'B', category: 'Зарплаты' } ] };
    window.FINP = []; window.FINO = []; window.FINS = {}; window.FINM = [];
    if (accounts === 'plan') {
      window.FINX.ops = [{ id: '1', op_date: d1, kind: 'income', amount: 4000000, account_id: 'B', project_id: 'p1', category: 'Оплата клиента' },
        { id: '4', op_date: d1, kind: 'expense', amount: 500000, account_id: 'B', category: '<b id="xc">статья</b>' }];
      window.FINP = [{ id: 'pa', flow: 'in', title: '<i id="xp">план</i>', amount: 6000000, every: 'month', day_of_month: 1, project_id: 'p1', account_id: 'B' }];
    }
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    renderFinance();
  }, accounts);

  await seed(false);
  const W = await page.evaluate(() => { const r = document.getElementById('content-ag');
    return { wz: !!r.querySelector('.fn2-wz'), tabs: r.querySelectorAll('.fn2-tab').length, btn: Array.from(r.querySelectorAll('.fn2-wz-s.on button')).map(b => b.textContent).join('|') }; });
  ok('счетов нет — мастер первого запуска: «Четыре типовых» и «Завести счета», вкладок ещё нет', W.wz && W.tabs === 0 && W.btn === 'Четыре типовых|Завести счета', W);

  await seed(true);
  const U = await page.evaluate(() => { const r = document.getElementById('content-ag');
    return { tabs: Array.from(r.querySelectorAll('.fn2-tab')).map(e => e.textContent).join('|'),
      steps: r.querySelectorAll('.fn2-st').length,
      kpi: Array.from(r.querySelectorAll('.fn2-k .fn2-big')).map(e => e.textContent.trim()) }; });
  ok('пять вкладок по порядку: Дашборд, Приход, P&L проектов, Расходы, Распределение', U.tabs === 'Дашборд|Приход|P&L проектов|Расходы|Распределение', U.tabs);
  ok('помощник: пять шагов', U.steps === 5, U.steps);
  ok('приход 9 000 000, расход 4 000 000, прибыль 5 000 000, маржа 56%', U.kpi.join('|') === '9 000 000|4 000 000|5 000 000|56%', U.kpi);

  const S = await page.evaluate(() => { const now = document.querySelector('#content-ag .fn2-st.now');
    const i = Array.from(document.querySelectorAll('#content-ag .fn2-st')).indexOf(now);
    const want = ['in', 'out', 'in', 'pl', 'dist'][i]; now.click();
    return { want, tab: window._FN2TAB, on: (document.querySelector('#content-ag .fn2-tab.on') || {}).textContent }; });
  ok('текущий шаг помощника открывает свою вкладку', S.tab === S.want && !!S.on, S);

  const PL = await page.evaluate(() => { fn2Tab('pl'); const r = document.getElementById('content-ag');
    return { rows: r.querySelectorAll('.fnv-plt tbody tr[data-n]').length, img: r.querySelectorAll('.fnv-plt img').length, x: window.__x,
      name: (r.querySelector('.fnv-plt tbody .fnv-pn') || {}).textContent }; });
  ok('P&L: две строки проектов, имя с разметкой — текстом', PL.rows === 2 && PL.img === 0 && PL.x === undefined, PL);

  const OUTT = await page.evaluate(() => { fn2Tab('out'); return Array.from(document.querySelectorAll('#content-ag .fnv-out tbody tr[data-k] .fnv-pn')).map(e => e.textContent); });   // новый вид, 3.4
  ok('расходы: статья «Зарплаты»', OUTT.join(',') === 'Зарплаты', OUTT);

  const OP = await page.evaluate(async () => { fn2Tab('dash');
    document.querySelector('#content-ag .fn2-btn.in').click(); await new Promise(z => setTimeout(z, 120));
    const k = (typeof FIN_OP !== 'undefined' && FIN_OP) ? FIN_OP.kind : null; const am = !!document.getElementById('fnx-o-am');
    if (typeof finClose === 'function') finClose(); return { k, am }; });
  ok('«+ Приход» открывает запись оплаты клиента', OP.k === 'income' && OP.am, OP);

  await seed('plan');
  const PAY = await page.evaluate(async () => { fn2Tab('in');
    // новый вид (docs/design/finance-redesign.md 3.2): «Ждём» — четвёртая колонка, сумма — первая строка ячейки
    const rows = Array.from(document.querySelectorAll('#content-ag .fnv-inc tbody tr[data-n]'));
    const row = rows.find(r => r.textContent.indexOf('APOLO') >= 0);
    const wait = row ? row.children[3].querySelector('.fnv-c2').children[0].textContent : null;
    row.querySelector('.fn2-sbtn').click(); await new Promise(z => setTimeout(z, 200));
    const am = (document.getElementById('fnx-o-am') || {}).value; if (typeof finClose === 'function') finClose();
    return { wait, am }; });
  ok('план 6 000 000, пришло 4 000 000 без привязки → ждём 2 000 000, и «+ Оплата» подставляет 2 000 000',
    PAY.wait === '2 000 000' && String(PAY.am).replace(/\s/g, '') === '2000000', PAY);
  const XS = await page.evaluate(() => { const out = {};
    for (const t of ['dash', 'in', 'pl', 'out']) { fn2Tab(t); const r = document.getElementById('content-ag');
      out[t] = r.querySelectorAll('#xc, #xp, img').length; }
    out.x = window.__x; return out; });
  ok('разметка в названиях проекта, статьи и плана — текстом на дашборде, в приходе, P&L и расходах',
    XS.dash === 0 && XS.in === 0 && XS.pl === 0 && XS.out === 0 && XS.x === undefined, XS);

  const ROLE = await page.evaluate(() => { const r = document.getElementById('content-ag'), out = {};
    window.__me = { id: 'u2', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { projects: { view: true } } };
    r.innerHTML = '<p id="keep">прежнее</p>'; renderFinance(); out.noFin = !!r.querySelector('#keep') && !r.querySelector('.fn2');
    out.render = fn2Render();
    window.__me = { id: 'u3', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } };
    const _v = window.agVisibleProjectIds; window.agVisibleProjectIds = () => new Set(['p1']);
    renderFinance(); out.scoped = !r.querySelector('.fn2') && /только по вашим проектам/.test(r.textContent);
    out.scopedRender = fn2Render();
    window.agVisibleProjectIds = _v;
    window.__me = { id: 'u4', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } };
    for (const t of ['dash', 'in', 'out']) { window._FN2TAB = t; r.innerHTML = fn2Render();
      out['ro_' + t] = r.querySelectorAll('.fn2-btn.in, .fn2-btn.out, .fn2-sbtn').length; }
    out.ro_shown = !!r.querySelector('.fn2-tab');
    return out; });
  ok('сотрудник без права на финансы — экран не рисуется, и сам fn2Render ничего не отдаёт', ROLE.noFin && ROLE.render === '', ROLE);
  ok('сотрудник с правом только смотреть финансы видит экран без кнопок записи: приход, расход, оплата',
    ROLE.ro_shown && ROLE.ro_dash === 0 && ROLE.ro_in === 0 && ROLE.ro_out === 0, ROLE);
  ok('сотрудник со своими проектами — прежний срез «только по вашим проектам», без простого экрана, и сам fn2Render ничего не отдаёт', ROLE.scoped && ROLE.scopedRender === '', ROLE);

  await seed('plan');
  await page.setViewportSize({ width: 390, height: 844 });
  const MOB = await page.evaluate(() => { window._FN2TAB = 'in';
    // экран кабинета в пробе не открыт — рисуем вкладку в видимый блок шириной экрана телефона за вычетом полей
    const host = document.createElement('div'); host.id = 'fn2-mob'; host.style.cssText = 'position:fixed;left:16px;top:0;width:358px;z-index:99999;background:var(--bg)';
    document.body.appendChild(host); host.innerHTML = fn2Render(); const l = host.querySelector('.fnv-tw');
    const res = { ox: getComputedStyle(l).overflowX, wide: l.scrollWidth > l.clientWidth, w: l.clientWidth, sw: l.scrollWidth, page: host.scrollWidth <= 358 };
    host.remove(); return res; });
  ok('на телефоне (390) таблица прихода прокручивается вбок внутри своей рамки, страница не шире экрана', MOB.ox === 'auto' && MOB.wide && MOB.page, MOB);
  await page.setViewportSize({ width: 1400, height: 950 });
  const DB = await page.evaluate(() => { fn2Tab('dist'); const bs = Array.from(document.querySelectorAll('#content-ag .fn2-dist button'));
    return { n: bs.length, flat: bs.filter(b => { const c = getComputedStyle(b); return c.paddingLeft === '0px' && c.borderTopWidth === '0px'; }).map(b => b.textContent.trim()) }; });
  ok('кнопки распределения сохраняют свой вид: сброс простого экрана их не трогает', DB.n > 0 && DB.flat.length === 0, DB);
  const KB = await page.evaluate(() => {
    // экран кабинета в пробе не открыт, а на скрытый элемент браузер фокус не ставит — показываем на время проверки
    const shown = []; for (let e = document.getElementById('content-ag'); e && e !== document.body; e = e.parentElement)
      if (getComputedStyle(e).display === 'none') { shown.push([e, e.style.display]); e.style.display = 'block'; }
    fn2Tab('dash'); const b = document.getElementById('fn2-t-dash');
    b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); const a = window._FN2TAB;
    document.getElementById('fn2-t-in').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    return { a, b: window._FN2TAB, focus: document.activeElement && document.activeElement.id,
      panel: !!document.querySelector('#fn2-panel[role=tabpanel] .fn2-dist') && !document.querySelector('#fn2-panel [role=tablist]'),
      _r: shown.forEach(([e, d]) => { e.style.display = d; }) }; });
  ok('стрелки и End переключают вкладки и держат фокус; tabpanel — только содержимое вкладки', KB.a === 'in' && KB.b === 'dist' && KB.focus === 'fn2-t-dist' && KB.panel, KB);
  const FC = await page.evaluate(() => { window._FINOFF = -2; fn2Tab('dash');
    const lb = Array.from(document.querySelectorAll('#content-ag .fn2-g3 .fn2-lb')).map(e => e.textContent)[2] || '';
    window._FINOFF = 0; fn2Tab('dash'); return { lb, want: _finMonthOff(1).label }; });
  ok('прогноз на дашборде прошлого месяца — всё равно следующий месяц от сегодня', FC.lb.toLowerCase().indexOf(FC.want) === 0, FC);
  const PB = await page.evaluate(() => { fn2Tab('pl'); return Array.from(document.querySelectorAll('#content-ag .fnv-plt tbody th:first-child button.fn2-rb')).length; });
  // данные «plan»: деньги в месяце только у APOLO (оплата 4 000 000) — одна строка P&L
  ok('P&L: название проекта — кнопка для клавиатуры в каждой строке', PB === 1, PB);
  const MV = await page.evaluate(() => { fn2Tab('out'); finPerMove(-1); const t = window._FN2TAB, on = (document.querySelector('#content-ag .fn2-tab.on') || {}).textContent;
    finPerMove(1); return { t, on }; });
  ok('смена месяца не сбрасывает вкладку', MV.t === 'out' && MV.on === 'Расходы', MV);

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
