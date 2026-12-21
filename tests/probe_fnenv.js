/* probe_fnenv — конверты распределения прибыли (этап 4а, макет «Финансы v2»).

   Посчитано на бумаге.
   [M] Прибыль к распределению 24 400 000, конверты как в макете: NUR 10%, Партнёр 10% (совладельцы), Резерв 10%
       (счёт), Налоги 12% и Развитие 5% (на обороте), Садака 2,5% (отдаётся) → 2 440 000 ×3, 2 928 000, 1 220 000,
       610 000; распределяется 12 078 000, в работе 12 322 000; доли 49,5%.
       Фиксированные: 1 000 000, «50%» + «300 000» + «400 000» → 500 000, 300 000, 200 000 (не хватило 200 000), в работе 0.
       Округление: 3 сума по 50% и 50% → 2 и 2 = 4 > 3 — лишний сум с крупнейшей → 1 и 2.
   [P] «Отдаётся» — доля прибыли, не расход: приход 1000, расход 300, расход распределения (month_close_id) 50
       → прибыль 700, расход 300, «прочее ушло» 50; так же в P&L периода (finMath: прибыль 700, от неё — доли
       совладельцев) и в среднем расходе для «хватит на N месяцев» (единственный полный месяц: 300).
   [A] Накоплено. «Налоги» (на обороте, заведён 1 ноября): отложено в закрытых месяцах 2 928 000 + 2 972 000
       (отменённый месяц с 1 000 000 не в счёт) = 5 900 000; расходы статьи « налоги » после 1 ноября 1 500 000
       (до 1 ноября 999 и отменённый 777 — не в счёт) → 4 400 000. «Резерв» (счёт) — остаток счёта 14 200 000.
       Выплата — не копится (—). «Развитие» перерасходован: 100 − 200 = −100. Отложено на обороте (из «свободно»):
       4 400 000 + 0 (минус не вычитаем) = 4 400 000. Расход «Налоги» 555, записанный распределением, — не трата.
       Переименованный «Налог УСН» со статьёй «Налоги» — те же 4 400 000. Отдельный (не резервный) счёт «Копилка»
       с остатком 3 000 000, на него копят два конверта — в «отложено» один раз: 4 400 000 + 3 000 000 = 7 400 000.
   [L] Распределение: в этом месяце на «Резерв» вручную переведено 1 000 000 (перевод 700 000 с month_close_id —
       распределение прошлого месяца — не в счёт) → перевод 1 440 000 (отмечен);
       выплата NUR 2 440 000 — не отмечена (отмечают, когда выдали); Садака — расход статьи «Садака», не отмечен;
       Налоги и Развитие — «отложить», без операций; счёт конверта закрыт — строка недоступна; счёт конверта —
       оборотный — строка недоступна. Два конверта на «Резерв» (10% и 5%) и 1 000 000 вручную → 1 440 000 и
       1 220 000 (вручную переведённое вычитается один раз).
   [H] Совладельцы не видны (конвертов NUR и Партнёр нет, база дала общую долю: 2 конверта, 20%): строка
       «Совладельцам» 20% = 4 880 000, распределяется те же 12 078 000; у полностью видимых — без лишней строки.
   [V] Форма конверта: пустое название, >100%, вместе с другими 95% + 10% = 105%, выплата без совладельца — ошибки;
       «2,5» → 2,5%; «500 000» → 500 000 в месяц; «10%» → 10%; «0,001» — меньше 0,01%; сумма «0,4» — меньше 1;
       единственный оборотный счёт (с него распределяют) у «копится на счёте» — ошибка; цвет не #RRGGBB — без цвета.
   [U] Экран (текущий месяц: приход 49 000 000, расход 24 600 000 → прибыль 24 400 000): шесть конвертов по порядку,
       суммы как в [M], «Распределяется 12 078 000 (49,5%) · остаётся в работе 12 322 000»; название-разметка — текстом;
       «Распределить» записывает месяц (v2, суммы по конвертам) и отмеченные операции: перевод 2 440 000 на «Резерв»
       (в этом месяце переводов не было); расход-«отдаётся» распределения в месяце (610 000) прибыль 24 400 000
       не меняет; закрытый месяц показывает свои записанные суммы, а не нынешние проценты: NUR 111, «Старый» 5
       (конверта больше нет), заведённые позже — «—»; прибыль после распределения изменилась — так и сказано;
       закрытый по прежней схеме — без сумм и без «Распределить»; таблицы ещё нет — «появятся после обновления»;
       совладельцы не видны — строка «Совладельцам» без «Изменить», «Распределить» нет, сказано, кто распределяет;
       дашборд: отложено в «Налогах» 2 928 000 − 1 000 000 = 1 928 000, свободно = оборотные 73 400 000
       − 1 928 000 = 71 472 000 (планов нет);
       сотрудник с правом только смотреть — без «Изменить» и «Распределить»; без конвертов — «Типовой набор». */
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
    const env = (id, name, kind, pct, x) => Object.assign({ id, name, kind, pct, fixed: null, sort: 0, created_at: '2025-11-01T00:00:00Z' }, x || {});
    const E6 = [env('n', 'NUR', 'owner', 10, { owner_id: 'o1' }), env('p', 'Партнёр', 'owner', 10, { owner_id: 'o2' }),
      env('r', 'Резерв', 'account', 10, { account_id: 'res' }), env('t', 'Налоги', 'keep', 12), env('d', 'Развитие', 'keep', 5), env('s', 'Садака', 'give', 2.5)];
    const out = {};
    const M = fn2EnvMath(24400000, E6); out.M = { a: M.rows.map(r => r.amount).join(','), given: M.given, active: M.active, pct: M.pctTotal };
    const F = fn2EnvMath(1000000, [env('a', 'A', 'keep', 50), env('b', 'B', 'keep', null, { fixed: 300000 }), env('c', 'C', 'keep', null, { fixed: 400000 })]);
    out.F = { a: F.rows.map(r => r.amount + '/' + r.short).join(','), active: F.active };
    out.Rd = fn2EnvMath(3, [env('a', 'A', 'keep', 50), env('b', 'B', 'keep', 50)]).rows.map(r => r.amount).join(',');
    const months = [{ undone_at: null, distributed: { v: 2, rows: [{ env: 't', amount: 2928000 }, { env: 'd', amount: 100 }] } },
      { undone_at: null, distributed: { v: 2, rows: [{ env: 't', amount: 2972000 }] } },
      { undone_at: '2025-12-02', distributed: { v: 2, rows: [{ env: 't', amount: 1000000 }] } }];
    const ops = [{ kind: 'expense', category: ' налоги ', amount: 1500000, op_date: '2025-12-05' },
      { kind: 'expense', category: 'Налоги', amount: 999, op_date: '2025-10-20' },
      { kind: 'expense', category: 'Налоги', amount: 777, op_date: '2025-12-06', voided_at: '2025-12-07' },
      { kind: 'expense', category: 'Развитие', amount: 200, op_date: '2025-12-06' }];
    ops.push({ kind: 'expense', category: 'Налоги', amount: 555, op_date: '2025-12-07', month_close_id: 'm0' });
    const A = fn2EnvAcc(E6, { ops }, months, { res: { bal: 14200000 } });
    out.A = { t: A.t, r: A.r, n: A.n, d: A.d, keep: fn2EnvAside(E6, A, [{ id: 'res', is_reserve: true }]).total };
    out.Aren = fn2EnvAcc([env('t', 'Налог УСН', 'keep', 12, { category: 'Налоги' })], { ops }, months, {}).t;
    const E2 = E6.concat([env('k1', 'Копилка', 'account', 1, { account_id: 'sav' }), env('k2', 'Копилка 2', 'account', 1, { account_id: 'sav' })]);
    out.Aacc = fn2EnvAside(E2, fn2EnvAcc(E2, { ops }, months, { res: { bal: 14200000 }, sav: { bal: 3000000 } }), [{ id: 'res', is_reserve: true }, { id: 'sav' }]).total;
    const PM = finMonthMath([{ kind: 'income', amount: 1000, op_date: '2025-12-02' }, { kind: 'expense', amount: 300, op_date: '2025-12-02' },
      { kind: 'expense', amount: 50, op_date: '2025-12-03', month_close_id: 'm1', category: 'Садака' }], { from: '2025-12-01', to: '2025-12-31' });
    out.PM = { rest: PM.rest, expense: PM.expense, nonOut: PM.nonOut };
    const pops = [{ kind: 'income', amount: 1000, op_date: '2025-11-02', account_id: 'a' }, { kind: 'expense', amount: 300, op_date: '2025-11-02', account_id: 'a' },
      { kind: 'expense', amount: 50, op_date: '2025-11-03', month_close_id: 'm1', category: 'Садака', account_id: 'a' }];
    out.PF = finMath([{ id: 'a', name: 'Карта' }], pops, { from: '2025-11-01', to: '2025-11-30' }).profit;
    out.PR = finReserveMath([{ id: 'a', name: 'Карта' }], pops, {}, { today: '2026-12-13' }).avgExpense;
    const P = { from: '2025-12-01', to: '2025-12-31', label: 'декабрь' };
    const accs = [{ id: 'work', name: 'Карта' }, { id: 'res', name: 'Резерв' }];
    const lops = [{ kind: 'transfer', account_id: 'work', account_to: 'res', amount: 1000000, op_date: '2025-12-03' },
      { kind: 'transfer', account_id: 'work', account_to: 'res', amount: 700000, op_date: '2025-12-04', month_close_id: 'mNov' },
      { kind: 'transfer', account_id: 'work', account_to: 'res', amount: 300000, op_date: '2026-01-02' }];
    const L = fn2DistLines(M, P, lops, { id: 'work' }, accs, [{ id: 'o1', name: 'Нур-Ислам' }, { id: 'o2', name: 'Партнёр' }]);
    out.L = { lines: L.lines.map(l => l.k + ':' + l.amount + ':' + (l.on ? 1 : 0) + ':' + (l.op ? l.op.kind : '-')).join(','), keep: L.keep.map(k => k.name + ':' + k.amount).join(',') };
    const Lc = fn2DistLines(M, P, [], { id: 'work' }, [{ id: 'work', name: 'Карта' }, { id: 'res', name: 'Резерв', archived_at: '2025-12-01' }], []);
    const rl = Lc.lines.filter(l => l.k === 'env:r')[0] || {}; out.Lc = { blocked: rl.blocked, on: rl.on, op: rl.op };
    const Lw = fn2DistLines(fn2EnvMath(24400000, [env('w', 'Касса', 'account', 10, { account_id: 'work' })]), P, [], { id: 'work' }, accs, []);
    const wl = Lw.lines[0] || {}; out.Lw = { blocked: wl.blocked, on: wl.on, op: wl.op };
    const L2 = fn2DistLines(fn2EnvMath(24400000, [env('r', 'Резерв', 'account', 10, { account_id: 'res' }), env('r2', 'Резерв 2', 'account', 5, { account_id: 'res' })]), P, lops, { id: 'work' }, accs, []);
    out.L2 = L2.lines.map(l => l.amount).join(',');
    out.Lgive = (L.lines.filter(l => l.k === 'env:s')[0] || {}).op;
    out.Lnote = ((L.lines.filter(l => l.k === 'env:n')[0] || {}).op || {}).note;
    out.Lafter = (L.lines.filter(l => l.k === 'env:r')[0] || {}).s;
    window.FINE = E6.filter(e => e.kind !== 'owner'); window.FINEH = { n: 2, pct: 20, fixed: 0, sort: 0 };
    const HL = fn2EnvList(), HM = fn2EnvMath(24400000, HL);
    out.H = { names: HL.map(e => e.name + ':' + (e.pct || '')).join(','), own: (HM.rows.filter(r => r.id === '__own')[0] || {}).amount, given: HM.given };
    window.FINE = E6.slice(); out.Hvis = fn2EnvList().length; window.FINE = []; window.FINEH = null;
    const v = f => { const r = fn2EnvRow(Object.assign({ name: 'X', kind: 'keep', mode: 'pct', value: '10' }, f), f.used || 0); return r.err || JSON.stringify(r.row); };
    out.V = { empty: v({ name: '  ' }), big: v({ value: '120' }), sum: v({ value: '10', used: 95 }), owner: v({ kind: 'owner' }),
      pct: fn2EnvRow({ name: ' Садака ', kind: 'give', mode: 'pct', value: '2,5' }, 0).row, fixed: fn2EnvRow({ name: 'Подарки', kind: 'give', mode: 'fixed', value: '500 000' }, 0).row,
      pcts: (fn2EnvRow({ name: 'X', kind: 'keep', mode: 'pct', value: '10%' }, 0).row || {}).pct, tiny: v({ value: '0,001' }), tinyF: v({ mode: 'fixed', value: '0,4' }),
      work: v({ kind: 'account', account_id: 'work', lastSrc: 'work' }), badColor: (fn2EnvRow({ name: 'X', kind: 'keep', mode: 'pct', value: '1', color: 'red;x' }, 0).row || {}).color };
    return out;
  });
  console.log('[M] доли');
  ok('макет: 24 400 000 → 2 440 000 ×3, 2 928 000, 1 220 000, 610 000; распределяется 12 078 000, в работе 12 322 000, доли 49,5%',
    R.M.a === '2440000,2440000,2440000,2928000,1220000,610000' && R.M.given === 12078000 && R.M.active === 12322000 && R.M.pct === 49.5, R.M);
  ok('фиксированные — из остатка после процентов, по порядку: 500 000, 300 000, 200 000 (не хватило 200 000), в работе 0',
    R.F.a === '500000/0,300000/0,200000/200000' && R.F.active === 0, R.F);
  ok('округление не даёт больше прибыли: 3 сума по 50% и 50% → 1 и 2', R.Rd === '1,2', R.Rd);
  console.log('[P] «отдаётся» — не расход');
  ok('расход распределения (month_close_id) в прибыль и расходы месяца не входит: прибыль 700, расход 300, прочее 50',
    R.PM.rest === 700 && R.PM.expense === 300 && R.PM.nonOut === 50, R.PM);
  ok('и в P&L периода (прибыль 700 — от неё доли совладельцев), и в среднем расходе (300)', R.PF === 700 && R.PR === 300, { PF: R.PF, PR: R.PR });
  console.log('[A] накоплено');
  ok('«Налоги» на обороте: отложено 5 900 000 (отменённый месяц не в счёт) − расходы статьи 1 500 000 = 4 400 000', R.A.t === 4400000, R.A);
  ok('«Резерв» на счёте — остаток счёта 14 200 000; выплата не копится', R.A.r === 14200000 && R.A.n === null, R.A);
  ok('перерасход виден минусом (−100), из «свободно» вычитается только отложенное: 4 400 000; расход распределения «Налоги» 555 — не трата',
    R.A.d === -100 && R.A.keep === 4400000, R.A);
  ok('переименованный «Налог УСН» списывает расходы своей статьи «Налоги» — те же 4 400 000', R.Aren === 4400000, R.Aren);
  ok('отдельный не резервный счёт конверта — в «отложено» один раз, даже если на него копят два конверта: 7 400 000', R.Aacc === 7400000, R.Aacc);
  console.log('[L] что запишет распределение');
  ok('перевод на «Резерв» за вычетом уже переведённого (1 440 000, отмечен); выплаты и «Садака» — не отмечены; Налоги и Развитие — отложить',
    R.L.lines === 'env:n:2440000:0:owner_out,env:p:2440000:0:owner_out,env:r:1440000:1:transfer,env:s:610000:0:expense'
    && R.L.keep === 'Налоги:2928000,Развитие:1220000', R.L);
  ok('счёт конверта закрыт — строка перевода недоступна и ничего не запишет', R.Lc.blocked === true && R.Lc.on === false && R.Lc.op === null, R.Lc);
  ok('счёт конверта — оборотный: перевода самому себе нет, строка недоступна', R.Lw.blocked === true && R.Lw.on === false && R.Lw.op === null, R.Lw);
  ok('два конверта на один счёт: переведённое вручную 1 000 000 вычитается один раз — 1 440 000 и 1 220 000', R.L2 === '1440000,1220000', R.L2);
  ok('«отдаётся» пишется расходом своей статьи «Садака» (доля прибыли — по month_close_id)', R.Lgive && R.Lgive.kind === 'expense' && R.Lgive.category === 'Садака', R.Lgive);
  ok('примечание к выплате совладельцу — без названия конверта: «Доля совладельца за декабрь» (журнал видят все с правом на финансы)',
    R.Lnote === 'Доля совладельца за декабрь', R.Lnote);
  ok('ручной перевод после конца месяца назван: 300 000 зачтётся в следующем месяце', /после конца месяца вручную переведено 300 000 — зачтётся в следующем месяце/.test(R.Lafter || ''), R.Lafter);
  console.log('[H] совладельцы не видны');
  ok('общая доля совладельцев — строкой «Совладельцам» 20% = 4 880 000, распределяется те же 12 078 000; видимым — без лишней строки (6)',
    /Совладельцам:20/.test(R.H.names) && R.H.own === 4880000 && R.H.given === 12078000 && R.Hvis === 6, R);
  console.log('[V] форма конверта');
  ok('ошибки формы: пустое название, больше 100%, вместе с другими больше 100%, выплата без совладельца',
    R.V.empty === 'Назовите конверт' && R.V.big === 'Процент — не больше 100' && /105%/.test(R.V.sum) && R.V.owner === 'Выберите совладельца', R.V);
  ok('«2,5» → 2,5% (название без пробелов по краям); «500 000» → 500 000 в месяц; «10%» → 10%',
    R.V.pct.pct === 2.5 && R.V.pct.fixed === null && R.V.pct.name === 'Садака' && R.V.fixed.fixed === 500000 && R.V.fixed.pct === null && R.V.pcts === 10, R.V);
  ok('слишком малые доли и сумма — понятные ошибки, единственный оборотный счёт — ошибка, кривой цвет — без цвета',
    R.V.tiny === 'Процент — от 0,01' && R.V.tinyF === 'Сумма — от 1 сума' && /оборотный счёт/.test(R.V.work) && R.V.badColor === null, R.V);

  console.log('[U] экран');
  const U = await page.evaluate(async () => {
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    const z = v => String(v).padStart(2, '0'), n = new Date(), d1 = n.getFullYear() + '-' + z(n.getMonth() + 1) + '-01';
    PROJECTS.length = 0;
    window._FINOFF = 0; window._FN2TAB = 'dist';
    window.FINX = { ready: true, accounts: [{ id: 'work', name: 'Карта', kind: 'card', opening_balance: 50000000, sort: 1 },
      { id: 'res', name: 'Резерв', kind: 'card', is_reserve: true, purpose: 'reserve', opening_balance: 0, sort: 2 }], ops: [
      { id: '1', op_date: d1, kind: 'income', amount: 49000000, account_id: 'work', category: 'Оплата' },
      { id: '2', op_date: d1, kind: 'expense', amount: 24600000, account_id: 'work', category: 'Зарплаты' },
      { id: '3', op_date: d1, kind: 'expense', amount: 610000, account_id: 'work', category: 'Садака', month_close_id: 'mPrev' } ] };
    window.FINP = []; window.FINS = {}; window.FINM = [];
    window.FINO = [{ id: 'o1', name: 'Нур-Ислам', share_pct: 50 }, { id: 'o2', name: 'Партнёр', share_pct: 50 }];
    const env = (id, name, kind, pct, sort, x) => Object.assign({ id, name, kind, pct, fixed: null, sort, created_at: '2025-01-01T00:00:00Z' }, x || {});
    window.FINE = [env('n', 'NUR', 'owner', 10, 0, { owner_id: 'o1' }), env('p', 'Партнёр', 'owner', 10, 1, { owner_id: 'o2' }),
      env('r', 'Резерв', 'account', 10, 2, { account_id: 'res' }), env('t', 'Налоги', 'keep', 12, 3), env('d', 'Развитие', 'keep', 5, 4),
      env('s', '<img id="xe" src=x onerror="window.__x=1">', 'give', 2.5, 5)];
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    window._finReload = () => {};
    renderFinance();
    const r = document.getElementById('content-ag'), out = {};
    /* новый вид (docs/design/finance-redesign.md 3.5): конверт — плитка .fnv-denv[data-e], сумма за месяц — «+N» в .fnv-em,
       чистая прибыль — плитка .fnv-kc.res в шапке .fnv-dhead */
    const tl = () => Array.from(r.querySelectorAll('.fnv-denv[data-e]'));
    const em = x => ((x.querySelector('.fnv-em b') || {}).textContent || '').replace(/[\s+]/g, '');
    out.names = tl().map(e => e.querySelector('.fnv-env-t').textContent).join('|');
    out.sums = tl().map(em).join(',');
    out.dl = Array.from(r.querySelectorAll('.fnv-dhead .fnv-note')).map(e => e.textContent.replace(/\s+/g, ' ')).join(' | ');
    out.big = (r.querySelector('.fnv-dhead .fnv-kc.res .fn2-big') || {}).textContent.replace(/\s/g, '');
    out.xss = r.querySelectorAll('#xe').length; out.x = window.__x;
    out.edit = Array.from(r.querySelectorAll('.fnv-denv[data-e] button')).filter(b => b.textContent.trim() === 'Изменить').length; out.distBtn = !!Array.from(r.querySelectorAll('.fnv-dhead button')).find(b => /Распределить/.test(b.textContent));
    fn2EnvEdit('t'); out.formColor = window._FN2ENV && window._FN2ENV.color === FN2_ENV_COLORS[3]; finClose();
    const sq = getComputedStyle(r.querySelector('.fnv-denv[data-e] .fnv-ei'));   // экран в пробе может быть скрыт — меряем по стилю
    out.squares = { w: parseFloat(sq.width), h: parseFloat(sq.height), r: parseFloat(sq.borderTopLeftRadius) };
    // распределить
    const saved = { month: null, ops: [] };
    window.tFinSaveMonth = async row => { saved.month = row; return 'm1'; };
    window.tFinSaveOp = async row => { saved.ops.push(row); };
    fn2DistOpen();
    await new Promise(z2 => setTimeout(z2, 50));
    await fn2DistGo();
    out.saved = { v: saved.month && saved.month.distributed.v, rows: saved.month && saved.month.distributed.rows.map(x => x.env + ':' + x.amount).join(','),
      ops: saved.ops.map(o => o.kind + ':' + o.amount + ':' + (o.account_to || o.owner_id || o.category || '') + ':' + o.month_close_id).join(',') };
    // закрытый месяц — свои суммы
    const rows = tl;
    const sums = () => rows().map(em).join(',');
    window.FINM = [{ id: 'm1', period: d1, closed_at: d1 + 'T10:00:00Z', undone_at: null, distributed: { v: 2, base: 1000, given: 116, active: 884,
      rows: [{ env: 'n', kind: 'owner', amount: 111 }, { env: 'zz', name: 'Старый', kind: 'keep', amount: 5 }] } }];
    renderFinance();
    out.closed = { sums: sums(), names: rows().map(x => x.querySelector('.fnv-env-t').textContent).join('|'),
      gone: /конверта больше нет/.test(rows()[1].textContent), undo: !!Array.from(r.querySelectorAll('.fnv-dhead button')).find(b => /Отменить/.test(b.textContent)), done: (r.querySelector('.fnv-dhead .fnv-ch .fnv-tag') || {}).textContent || '',
      changed: /прибыль месяца изменилась: распределяли 1 000, к распределению сейчас 24 400 000/.test(r.querySelector('.fnv-dhead').textContent.replace(/\s+/g, ' ')) };
    window.FINM = [{ id: 'm0', period: d1, closed_at: d1 + 'T10:00:00Z', undone_at: null, distributed: { owners: 5, reserve: 3 } }];
    renderFinance();
    out.v1 = { sums: sums(), txt: /по прежней схеме/.test(r.textContent), dist: !!Array.from(r.querySelectorAll('.fnv-dhead button')).find(b => /Распределить/.test(b.textContent)) };
    window.FINM = [];
    window.FINE_NA = true; renderFinance();
    out.na = { txt: /Конверты появятся после обновления базы/.test(r.textContent), btn: r.querySelectorAll('.fn2-dist button').length }; window.FINE_NA = false;
    // совладельцы не видны: сотрудник правит финансы без «Расчётов с владельцами»
    const fe = window.FINE; window.FINE = fe.filter(e => e.kind !== 'owner'); window.FINEH = { n: 2, pct: 20, fixed: 0, sort: 0 };
    window.__me = { id: 'u5', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true, edit: true } } };
    renderFinance();
    out.hid = { first: rows()[0].querySelector('.fnv-env-t').textContent, sum0: sums().split(',')[0], editFirst: !!Array.from(rows()[0].querySelectorAll('button')).find(b => b.textContent.trim() === 'Изменить'),
      dist: !!Array.from(r.querySelectorAll('.fnv-dhead button')).find(b => /Распределить/.test(b.textContent)),
      who: /Распределяет владелец или директор/.test(r.textContent),
      dl: /Распределяется 12 078 000/.test(r.querySelector('.fnv-dhead').textContent.replace(/\s+/g, ' ')) };
    window.FINM = [{ id: 'm1', period: d1, closed_at: d1 + 'T10:00:00Z', undone_at: null, distributed: { v: 2, base: 1000, given: 111, active: 889, rows: [{ env: 'n', kind: 'owner', amount: 111 }] } }];
    renderFinance(); out.hid.undo = !!Array.from(r.querySelectorAll('.fnv-dhead button')).find(b => /Отменить/.test(b.textContent)); window.FINM = [];
    window.FINE = fe; window.FINEH = null;
    // дашборд: отложено и свободно
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    const pz = new Date(n.getFullYear(), n.getMonth() - 1, 1), pm = pz.getFullYear() + '-' + z(pz.getMonth() + 1) + '-01';
    window.FINM = [{ id: 'mp', period: pm, closed_at: pm + 'T10:00:00Z', undone_at: null, distributed: { v: 2, base: 1, given: 1, active: 0, rows: [{ env: 't', kind: 'keep', amount: 2928000 }] } }];
    const xo = window.FINX.ops; window.FINX.ops = xo.filter(o => o.id !== '3').concat([{ id: '4', op_date: d1, kind: 'expense', amount: 1000000, account_id: 'work', category: 'Налоги' }]);
    window._FN2TAB = 'dash'; renderFinance();
    const dt = r.textContent.replace(/\s+/g, ' ');
    out.dash = { aside: /отложено в конвертах 1 928 000/.test(dt), free: /свободно до .{1,12} 71 472 000/.test(dt), txt: (dt.match(/без резерва.{0,200}/) || [''])[0] };
    window.FINX.ops = xo; window.FINM = []; window._FN2TAB = 'dist';
    // только смотреть
    window.__me = { id: 'u2', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } };
    renderFinance();
    out.ro = { edit: Array.from(r.querySelectorAll('.fnv-denv button')).filter(b => b.textContent.trim() === 'Изменить').length, add: r.querySelectorAll('.fnv-addt').length,
      dist: !!Array.from(r.querySelectorAll('.fnv-dhead button')).find(b => /Распределить/.test(b.textContent)) };
    // без конвертов
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.FINE = []; renderFinance();
    out.empty = Array.from(r.querySelectorAll('.fnv-denvs .fnv-note button')).map(b => b.textContent).join('|');
    document.getElementById('app-ag').classList.add('on');   /* измерять можно только на экране: показываем кабинет агентства */
    { const eb = r.querySelector('.fnv-denvs .fnv-note .fnv-eb'), deg = r.querySelector('.fnv-denvs .fnv-deg'), tx = (() => { const rg = document.createRange(), nt = r.querySelector('.fnv-denvs .fnv-note'); rg.setStartBefore(nt.firstChild); rg.setEndBefore(eb); return rg; })(), g = parseFloat(getComputedStyle(deg).rowGap);
      out.gap = { below: Math.round(deg.getBoundingClientRect().top - eb.getBoundingClientRect().bottom), above: Math.round(eb.getBoundingClientRect().top - tx.getBoundingClientRect().bottom), g }; }
    window._FN2TAB = 'dash';
    return out;
  });
  ok('шесть конвертов по порядку, название-разметка — текстом', U.names.split('|').slice(0, 5).join('|') === 'NUR|Партнёр|Резерв|Налоги|Развитие'
    && U.names.split('|')[5] === '<img id="xe" src=x onerror="window.__x=1">' && U.xss === 0 && !U.x, U);
  ok('суммы за месяц как в макете', U.sums === '2440000,2440000,2440000,2928000,1220000,610000', U.sums);
  ok('«Распределяется 12 078 000 (49,5%) · остаётся в работе 12 322 000»', /Распределяется 12 078 000 \(49,5%\) · остаётся в работе 12 322 000/.test(U.dl), U.dl);
  ok('расход-«отдаётся» распределения в месяце прибыль не меняет: 24 400 000', U.big === '24400000', U.big);
  ok('форма конверта без своего цвета открывается с тем же цветом, что в списке (четвёртый — четвёртый в палитре)', U.formColor === true, U.formColor);
  ok('значок конверта — квадрат со скруглением, не круг (новый вид, 3.5)', U.squares.w === U.squares.h && U.squares.w > 0 && U.squares.r > 0 && U.squares.r < U.squares.w / 2, U.squares);
  ok('владелец видит «Изменить» у каждого конверта и «Распределить»', U.edit === 6 && U.distBtn, U);
  ok('«Распределить» записывает месяц v2 с суммами по конвертам и отмеченный перевод 2 440 000 на «Резерв» в этот месяц',
    U.saved.v === 2 && U.saved.rows === 'n:2440000,p:2440000,r:2440000,t:2928000,d:1220000,s:610000' && U.saved.ops === 'transfer:2440000:res:m1', U.saved);
  ok('закрытый месяц — записанные строки (NUR 111, «Старый» 5 — конверта больше нет), заведённые позже — «—»; сказано, что прибыль изменилась',
    U.closed.sums === '111,5,—,—,—,—,—' && U.closed.undo && U.closed.names.split('|').slice(0, 2).join('|') === 'NUR|Старый' && U.closed.gone && /распределено/i.test(U.closed.done) && U.closed.changed, U.closed);
  ok('месяц, закрытый по прежней схеме, — без сумм по конвертам и без «Распределить»', U.v1.sums === '—,—,—,—,—,—' && U.v1.txt && !U.v1.dist, U.v1);
  ok('таблицы конвертов ещё нет — «появятся после обновления базы», без кнопок', U.na.txt && U.na.btn === 0, U.na);
  ok('совладельцы не видны: первая строка «Совладельцам» 4 880 000 без «Изменить», «Распределить» нет, сказано, кто распределяет; итог тот же',
    U.hid.first === 'Совладельцам' && U.hid.sum0 === '4880000' && !U.hid.editFirst && !U.hid.dist && U.hid.who && U.hid.dl, U.hid);
  ok('тому, кто не может распределить (совладельцы не видны), «Отменить» тоже не показывается; владельцу — показывается', U.hid.undo === false && U.closed.undo === true, U.hid);
  ok('дашборд: отложено в конвертах 1 928 000, свободно 71 472 000', U.dash.aside && U.dash.free, U.dash);
  ok('сотрудник с правом только смотреть — без «Изменить», «Добавить» и «Распределить»', U.ro.edit === 0 && U.ro.add === 0 && !U.ro.dist, U.ro);
  ok('без конвертов — «Типовой набор» и «Свой конверт»', U.empty === 'Типовой набор|Свой конверт', U.empty);
  ok('без конвертов кнопки не прилипают: до карточек и до текста над ними — не меньше шага между карточками (14 px)', U.gap && U.gap.below >= 14 && U.gap.above >= 14 && U.gap.g === 14, U.gap);

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
