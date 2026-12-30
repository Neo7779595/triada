/* probe_finadv — аванс входит в прибыль равными частями за месяцы, которые он покрывает (решение владельца 30.12.2026).

   Сегодня — 15.12.2026, Ташкент. Посчитано на бумаге.
   [1] 9 000 000 пришли 5 октября за октябрь–декабрь → 3 / 3 / 3. На 15 ноября вошло 6, отложено 3.
   [2] 10 000 000 на три месяца → 3 333 333 / 3 333 333 / 3 333 334.
   [3] Через стык лет: 6 000 000 пришли 20 ноября за ноябрь–февраль → 1,5 в ноябре и декабре, январь и февраль отложены (3).
       15 октября – 3 декабря — это три месяца поровну, дни не считаем.
   [4] Пришли 10 декабря 10 000 000 за октябрь–февраль: октябрь, ноябрь и декабрь — все в декабре (6), январь и февраль отложены (4);
       прошлые месяцы не меняются.
   [5] Возврат в середине: 9 за октябрь–декабрь, 10 ноября вернули 2 → гасит декабрь: 3 / 3 / 1. Вернули 3 → 3 / 3 / 0.
       Вернули 5 → отложено было 3, остальные 2 уменьшают ноябрь: 3 / 1 / 0. Вернули все 9 → 3 / −3 / 0: к распределению 3 / 0 / 0, у долей 0.
       Возврат по другому проекту и без проекта аванс не трогает.
   [6] Без периода и с перевёрнутым периодом аванс ждёт: к распределению 0, ссылка «Укажите месяцы…»; указали — вошёл.
   [7] Отменённый аванс не входит нигде.
   [8] Два проекта: 9 за октябрь–декабрь и 4 за ноябрь–декабрь → 3 / 5 / 5; возврат 1 по второму в ноябре → 3 / 5 / 4.
   [9] Касса прежняя: октябрь — пришло 9, прибыль 9, маржа 100%, на счёте 9.
   [10] Случайные журналы: сумма частей + возвращено из отложенного + ждёт = сумма авансов; к распределению и прибыль лицевых счетов
        за месяц совпадают; сумма месяцев = прибыль долей.
   [11] Форма: период обязателен, «3 000 000 сум в месяц, 3 месяца»; распределённый месяц — предупреждение и «прибыль изменилась». */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const eq = (n, a, b) => ok(n, JSON.stringify(a) === JSON.stringify(b), { есть: a, надо: b });

(async () => {
  const b = await chromium.launch();
  const open = async w => { const c = await b.newContext({ viewport: { width: w, height: 900 }, timezoneId: 'Asia/Tashkent' }), page = await c.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e).slice(0, 200)));
    await page.clock.setFixedTime(new Date('2026-12-15T12:00:00+05:00')); await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1400);
    await page.evaluate(() => {
      const me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } }; window.tMe = () => me; window.ME = me; window._finReload = () => Promise.resolve(); window.toast = m => { window.__t = m; };
      PROJECTS.length = 0; PROJECTS.push({ id: 'a', name: 'DeTroyd Smart', status: 'active', mrr: 0 }, { id: 'b', name: 'DeTroyd System', status: 'active', mrr: 0 });
      let n = 0; window.zT = s => String(s == null ? '' : s).replace(/[\s\u00a0]+/g, ' ').trim();
      window.zO = (kind, amount, op_date, x) => Object.assign({ id: 'o' + (++n), kind, amount, op_date, account_id: 'B', project_id: null, category: null, voided_at: null, interest: 0, created_at: op_date + 'T06:00:00Z' }, x || {});
      window.zA = (a, d, f, t, x) => zO('prepay', a, d, Object.assign({ project_id: 'a', period_from: f, period_to: t }, x || {}));
      window.zS = (ops, o) => { o = o || {}; window.FINX = { ready: true, accounts: [{ id: 'B', name: 'Карта', kind: 'card', opening_balance: 0, sort: 1 }], ops };
        window.FINP = []; window.FINO = [{ id: 'w', name: 'Нур-Ислам', share_pct: 100 }]; window.FINM = o.mon || []; window.FINE = o.env || []; window.FINEH = null; window.FINS = {}; window.FINFX = []; window._FINOFF = o.off || 0; window._FN2CUR = 'uzs'; FIN_LOG.q = ''; FIN_LOG.grp = ''; FIN_LOG.acc = '';
        for (let k = -9; k <= 1; k++) FN2H['AG|' + _finMonthOff(k).ym] = { rows: [], at: Date.now() }; };
      window.zM = k => fn2Month(FINX, _finMonthOff(k), finToday());
      window.zB = () => [-2, -1, 0].map(k => zM(k).distBase);
      window.zF = () => [-2, -1, 0].map(k => { const P = _finMonthOff(k); return finMath(FINX.accounts, FINX.ops, { from: P.from, to: P.to, asOf: finToday() }).profit; });
      window.zDue = () => finOwnersNow().b.rows[0].due;
      window.zV = t => { window._FN2TAB = t; const d = document.createElement('div'); d.innerHTML = fn2Render(); return d; };
      window.zSleep = ms => new Promise(r => setTimeout(r, ms));
    }); return page; };
  const page = await open(1440);

  console.log('[1]–[4] деление по месяцам');
  const R = await page.evaluate(() => { const o = {}; const g = ops => { zS(ops); return [zB(), zM(0).advLater, zDue()]; };
    o.a = g([zA(9000000, '2026-10-05', '2026-10-01', '2026-12-31')]); o.cash = (m => [m.income, m.profit, m.margin])(zM(-2)); o.bal = finM().total;
    o.nov = [zM(-1).advIn, zM(-1).advLater];
    o.b = g([zA(10000000, '2026-10-05', '2026-10-01', '2026-12-31')]);
    o.c = g([zA(6000000, '2026-11-20', '2026-11-01', '2027-02-28')]); o.c2 = finAdvMath([zA(9000000, '2026-10-05', '2026-10-15', '2026-12-03')]).parts.map(p => p.a);
    o.d = g([zA(10000000, '2026-12-10', '2026-10-01', '2027-02-28')]); o.d2 = [zM(-1).distBase, zM(-1).income];
    o.fut = g([zA(9000000, '2026-12-20', '2026-12-01', '2027-02-28')]);
    return o; });
  eq('9 млн за октябрь–декабрь: 3 / 3 / 3, у долей 9', R.a, [[3000000, 3000000, 3000000], 0, 9000000]);
  eq('в ноябре вошло 3, отложено 3', R.nov, [3000000, 3000000]);
  eq('касса октября прежняя: пришло 9, прибыль 9, 100%', R.cash, [9000000, 9000000, 100]);
  eq('на счёте 9 000 000', R.bal, 9000000);
  eq('10 млн на три месяца: остаток в последнем', R.b[0], [3333333, 3333333, 3333334]);
  eq('через стык лет: 1,5 и 1,5, отложено 3', R.c, [[0, 1500000, 1500000], 3000000, 3000000]);
  eq('с 15 октября по 3 декабря — три равные части', R.c2, [3000000, 3000000, 3000000]);
  eq('пришёл в декабре за октябрь–февраль: в декабре 6, отложено 4', R.d, [[0, 0, 6000000], 4000000, 6000000]);
  eq('ноябрь задним числом не изменился', R.d2, [0, 0]);
  eq('аванс будущим числом ещё не вошёл', R.fut, [[0, 0, 0], 0, 0]);

  console.log('[5]–[8] возврат, без месяцев, отмена, два проекта');
  const Q = await page.evaluate(() => { const o = {}, A = () => zA(9000000, '2026-10-05', '2026-10-01', '2026-12-31'), r = (a, x) => zO('refund_out', a, '2026-11-10', Object.assign({ project_id: 'a' }, x || {}));
    const g = ops => { zS(ops); return [zB(), zF(), zDue()]; };
    o.r2 = g([A(), r(2000000)]); o.r3 = g([A(), r(3000000)]); o.r5 = g([A(), r(5000000)]); o.r9 = g([A(), r(9000000)]); o.rb = g([A(), r(1000000, { project_id: 'b' })]); o.rn = g([A(), r(1000000, { project_id: null })]);
    o.none = g([zA(9000000, '2026-10-05', null, null)]); o.rev = g([zA(9000000, '2026-10-05', '2026-12-01', '2026-10-01')]); o.half = g([zA(9000000, '2026-10-05', '2026-12-01', null)]);
    o.ask = zT(zV('dist').textContent); o.askD = zT(zV('dash').textContent);
    o.void = g([Object.assign(A(), { voided_at: '2026-11-01T00:00:00Z' })]);
    const two = [A(), zA(4000000, '2026-11-02', '2026-11-01', '2026-12-31', { project_id: 'b' })]; o.two = g(two); o.two1 = g(two.concat([r(1000000, { project_id: 'b' })]));
    o.loss = g([A(), zO('expense', 5000000, '2026-11-05')]);
    return o; });
  eq('вернули 2: 3 / 3 / 1', Q.r2, [[3000000, 3000000, 1000000], [3000000, 3000000, 1000000], 7000000]);
  eq('вернули 3: 3 / 3 / 0', Q.r3, [[3000000, 3000000, 0], [3000000, 3000000, 0], 6000000]);
  eq('вернули 5: отложенных 3, остальное из ноября — 3 / 1 / 0', Q.r5, [[3000000, 1000000, 0], [3000000, 1000000, 0], 4000000]);
  eq('вернули всё: у долей ноль', Q.r9, [[3000000, 0, 0], [3000000, -3000000, 0], 0]);
  eq('возврат по другому проекту аванс не трогает', Q.rb, [[3000000, 2000000, 3000000], [3000000, 2000000, 3000000], 8000000]);
  eq('возврат без проекта — тоже', Q.rn[2], 8000000);
  eq('без месяцев — ждёт', [Q.none[0], Q.none[2]], [[0, 0, 0], 0]);
  eq('перевёрнутый период и один конец — ждёт', [Q.rev[0], Q.half[0]], [[0, 0, 0], [0, 0, 0]]);
  ok('на экране — «Укажите месяцы, и аванс войдёт в прибыль»', /Аванс 9 000 000 пока не делится/.test(Q.ask) && /Укажите месяцы, и аванс войдёт в прибыль/.test(Q.ask) && /Укажите месяцы/.test(Q.askD), Q.ask.slice(0, 300));
  eq('отменённый аванс не входит нигде', Q.void, [[0, 0, 0], [0, 0, 0], 0]);
  eq('два проекта: 3 / 5 / 5', Q.two, [[3000000, 5000000, 5000000], [3000000, 5000000, 5000000], 13000000]);
  eq('возврат 1 по второму: 3 / 5 / 4', Q.two1, [[3000000, 5000000, 4000000], [3000000, 5000000, 4000000], 12000000]);
  eq('убыток месяца — как у обычной прибыли: к распределению 0, доли считают минус', Q.loss, [[3000000, 0, 3000000], [3000000, -2000000, 3000000], 4000000]);

  console.log('[9б] ревью: без проекта, прошлым числом, месяцы после распределения');
  const V = await page.evaluate(async () => { const o = {}, A = x => zA(9000000, '2026-10-05', '2026-10-01', '2026-12-31', x), r = (a, d, x) => zO('refund_out', a, d, x), g = ops => { zS(ops); return [zB(), zDue()]; }, no = { project_id: null };
    o.all = g([A(no), r(9000000, '2026-10-20')]); o.six = g([A(no), r(6000000, '2026-10-20')]); o.other = g([A(), r(1000000, '2026-11-10')]); o.back = g([A(no), r(1000000, '2026-11-10', { project_id: 'a' })]);
    const mon = (p, b) => ({ id: 'm' + p, period: p + '-01', closed_at: '2026-12-02T06:00:00Z', distributed: { v: 2, base: b, given: 0, rows: [] } }), w = id => { const e = document.getElementById(id); return e.style.display === 'none' ? '' : zT(e.textContent); };
    const a = A(); zS([a], { mon: [mon('2026-10', 3000000), mon('2026-11', 3000000)] }); finOpOpen('refund_out'); await zSleep(60); dpPick('fnx-o-dt', '2026-10-20'); _finFill('fnx-o-pj', 'a'); document.getElementById('fnx-o-am').value = '6 000 000'; fnvOpLive(); o.w = w('fnx-o-mw'); o.sum = zT(document.getElementById('fnv-o-sum').textContent); finClose();
    const q = r(6000000, '2026-10-20', { project_id: 'a' }); FINX.ops = [a, q]; finLogOpen(); finOpVoid(q.id); o.void = zT(document.getElementById('fnx-log-b').textContent); finClose();
    const e = A({ period_from: null, period_to: null }); zS([e, zO('income', 5000000, '2026-11-03')], { mon: [mon('2026-11', 5000000)] }); finAdvOpen(e.id); dpPick('fnx-av-f', '2026-10-01'); o.w0 = w('fnx-av-w'); dpPick('fnx-av-t', '2026-12-31'); o.w1 = w('fnx-av-w'); o.h1 = zT(document.getElementById('fnx-av-h').textContent); dpPick('fnx-av-t', '2026-10-31'); o.w2 = w('fnx-av-w'); finClose();
    zS([e, r(5000000, '2026-10-20', { project_id: 'a' })]); finAdvOpen(e.id); dpPick('fnx-av-f', '2026-10-01'); dpPick('fnx-av-t', '2026-12-31'); o.h2 = zT(document.getElementById('fnx-av-h').textContent); finClose(); e.period_from = '2026-10-01'; e.period_to = '2026-12-31'; o.after = g(FINX.ops)[0]; return o; });
  eq('аванс и полный возврат без проекта: 0 / 0 / 0', V.all, [[0, 0, 0], 0]);
  eq('вернули 6 из 9 без проекта: 3 / 0 / 0', V.six, [[3000000, 0, 0], 3000000]);
  eq('возврат без проекта аванс проекта не трогает: 3 / 2 / 3', V.other, [[3000000, 2000000, 3000000], 8000000]);
  eq('возврат по проекту аванс без проекта не трогает', V.back, [[3000000, 2000000, 3000000], 8000000]);
  ok('возврат 6 от 20 октября меняет ноябрь, а не октябрь: форма так и говорит', /^Прибыль за ноябрь уже/.test(V.w) && /Из отложенного аванса ?−6 000 000/.test(V.sum), [V.w, V.sum]);
  ok('и отмена такого возврата — тоже', /Прибыль за ноябрь уже распределена — отмена/.test(V.void), V.void);
  ok('месяцы: предупреждаем, если распределённый ноябрь изменится, и только тогда', V.w0 === '' && /^Прибыль за ноябрь уже/.test(V.w1) && V.w2 === '' && V.h1 === '3 000 000 сум в месяц, 3 месяца', [V.w0, V.w1, V.w2, V.h1]);
  ok('часть вернули: 4 из 9, это октябрь 3 и ноябрь 1 — так и войдёт', V.h2 === 'После возврата осталось 4 000 000 сум: окт 3 000 000, ноя 1 000 000' && V.after.join() === '3000000,1000000,0', [V.h2, V.after]);

  console.log('[10] случайные журналы');
  const F = await page.evaluate(() => { let s = 20261230; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }, pick = a => a[Math.floor(rnd() * a.length)], bad = []; let months = 0;
    const day = (m, d) => { const x = new Date(2026, 3 + m, d); return _finS(x); };
    for (let j = 0; j < 60; j++) { const ops = []; const N = 5 + Math.floor(rnd() * 40);
      for (let i = 0; i < N; i++) { const m = Math.floor(rnd() * 9), d = day(m, 1 + Math.floor(rnd() * 28)), k = pick(['prepay', 'prepay', 'income', 'expense', 'refund_out', 'refund_out']); const f = day(m - 2 + Math.floor(rnd() * 5), 1 + Math.floor(rnd() * 28)), t = _finS(new Date(new Date(f).getTime() + rnd() * 3e10));
        ops.push(zO(k, 1 + Math.floor(rnd() * 1e8), d, { project_id: pick(['a', 'b', null]), voided_at: rnd() < .1 ? 'x' : null, period_from: k === 'prepay' && rnd() < .85 ? f : null, period_to: k === 'prepay' && rnd() < .9 ? t : null })); }
      zS(ops); const A = finAdvMath(ops), sum = l => l.reduce((x, y) => x + y, 0), adv = sum(ops.filter(o => o.kind === 'prepay' && !o.voided_at).map(o => o.amount));
      if (sum(A.parts.map(p => p.a)) + sum(A.none.map(x => x.left)) + sum([...A.back.values()]) !== adv || A.parts.some(p => p.a < 0) || A.none.some(x => x.left < 0)) bad.push('сумма ' + j);
      let all = 0; for (let k = -9; k <= 0; k++) { const P = _finMonthOff(k), m = fn2Month(FINX, P, finToday()), pr = finMath(FINX.accounts, ops, { from: P.from, to: P.to, asOf: finToday() }).profit; months++; all += pr; if (m.distBase !== Math.max(0, pr)) bad.push('месяц ' + j + '/' + k + ' ' + m.distBase + ' ' + pr); }
      if (all !== finMath(FINX.accounts, ops, { asOf: finToday() }).profit || all !== zDue()) bad.push('доли ' + j); }
    return { bad: bad.slice(0, 5), n: bad.length, months }; });
  ok('60 журналов: деньги аванса не теряются и не задваиваются, числа месяца совпадают везде', F.n === 0 && F.months === 600, F);

  console.log('[11] экран и форма');
  const E = await page.evaluate(async () => { const o = {}; zS([zA(9000000, '2026-12-05', '2026-12-01', '2027-02-28')]); const t = (d, s) => zT((d.querySelector(s) || {}).textContent);
    o.tile = t(zV('dash'), '.fnv-sk.res .fnv-sk-n'); o.steps = [...zV('dist').querySelectorAll('.fnv-advs>div')].map(e => zT(e.querySelector('span').textContent) + ': ' + zT(e.querySelector('b').textContent));
    zS([zO('income', 5000000, '2026-12-03')]); o.clean = [t(zV('dash'), '.fnv-sk.res .fnv-adv'), !!zV('dist').querySelector('.fnv-advs')];
    const sv = []; window.tFinSaveOp = async r => { sv.push(r); }; finOpOpen('prepay'); await zSleep(60); const h = () => zT(document.getElementById('fnv-o-adv').textContent), sum = () => zT(document.getElementById('fnv-o-sum').textContent);
    o.def = [_finV('fnx-o-pf'), _finV('fnx-o-pt'), h()]; document.getElementById('fnx-o-am').value = '9 000 000'; fnvOpLive(); finOpSave(); o.no = [sv.length, window.__t];
    dpPick('fnx-o-pt', '2026-11-30'); o.rev = h(); finOpSave(); o.no2 = [sv.length, window.__t]; dpPick('fnx-o-pt', '2032-12-31'); finOpSave(); o.no3 = [sv.length, window.__t];
    dpPick('fnx-o-pt', '2027-02-28'); o.h = h(); o.sum = sum(); document.getElementById('fnx-o-am').value = '10 000 000'; fnvOpLive(); o.h2 = h(); dpPick('fnx-o-pt', '2026-12-31'); o.h1 = h(); dpPick('fnx-o-pt', '2027-04-30'); o.h5 = h();
    finOpKind('income'); finOpKind('prepay'); o.keep = [_finV('fnx-o-pf'), _finV('fnx-o-pt')]; finOpSave(); await zSleep(30); o.sv = sv[0] && [sv[0].period_from, sv[0].period_to, sv[0].amount]; finClose();
    /* без месяцев → окно */
    const a = zA(9000000, '2026-12-05', null, null); zS([a]); const set = []; window.tFinSetAdv = async (id, f, t2) => { set.push([id, f, t2]); a.period_from = f; a.period_to = t2; }; finAdvOpen(a.id); finAdvSave(); o.e0 = [set.length, window.__t]; dpPick('fnx-av-t', '2027-02-28'); o.eh = zT(document.getElementById('fnx-av-h').textContent); finAdvSave(); await zSleep(30); o.set = set[0] && [set[0][0] === a.id, set[0][1], set[0][2]]; o.after = zM(0).distBase; finClose();
    finLogOpen(); o.log = zT(document.querySelector('.fnv-lrow').textContent); finClose();
    /* ноябрь распределён от нуля аванса */
    const mon = [{ id: 'm', period: '2026-11-01', closed_at: '2026-12-01T06:00:00Z', distributed: { v: 2, base: 5000000, given: 0, rows: [] } }], inc = zO('income', 5000000, '2026-11-03'); zS([inc], { mon, off: -1 }); o.ch0 = /изменилась/.test(zT(zV('dist').textContent));
    finOpOpen('prepay'); await zSleep(60); dpPick('fnx-o-dt', '2026-11-20'); dpPick('fnx-o-pf', '2026-11-01'); dpPick('fnx-o-pt', '2026-12-31'); const mw = () => { const e = document.getElementById('fnx-o-mw'); return e.style.display === 'none' ? '' : zT(e.textContent); }; o.w0 = mw(); document.getElementById('fnx-o-am').value = '4 000 000'; fnvOpLive(); o.w1 = mw(); dpPick('fnx-o-dt', '2026-12-10'); o.w2 = mw(); finClose();
    zS([inc, zA(4000000, '2026-11-20', '2026-11-01', '2026-12-31')], { mon, off: -1 }); o.ch1 = /изменилась/.test(zT(zV('dist').textContent)) && !!fn2DistChanged(mon[0], zM(-1)); return o; });
  ok('плитка: к распределению 3, из авансов +3 млн, отложено 6 млн', /к распределению 3 000 000/.test(E.tile) && /из авансов \+3 млн, отложено на следующие месяцы 6 млн/.test(E.tile), E.tile);
  eq('«Распределение»: от чистой прибыли к сумме', E.steps, ['Чистая прибыль: 9 000 000', 'Аванс, который пришёл в этом месяце: −9 000 000', 'Из авансов за этот месяц: +3 000 000', 'К распределению: 3 000 000', 'Отложено на следующие месяцы: 6 000 000']);
  eq('без авансов — ничего лишнего', E.clean, ['', false]);
  eq('форма: период с 1-го числа, конец спрашивает', E.def, ['2026-12-01', '', 'Укажите, за какие месяцы аванс: он войдёт в прибыль равными частями']);
  eq('без периода не записывается', E.no, [0, 'Укажите, за какие месяцы аванс']);
  ok('перевёрнутый и слишком длинный — тоже', /раньше первого/.test(E.rev) && E.no2[0] === 0 && /раньше первого/.test(E.no2[1]) && E.no3[0] === 0 && /60 месяцев/.test(E.no3[1]), [E.rev, E.no2, E.no3]);
  eq('подсказка склоняется и считает', [E.h, E.h2, E.h1, E.h5], ['3 000 000 сум в месяц, 3 месяца', '3 333 333 сум в месяц, 3 месяца', '10 000 000 сум в месяц, 1 месяц', '2 000 000 сум в месяц, 5 месяцев']);
  ok('«Что запишется»: в прибыль декабря +3, отложено 6', /В прибыль декабря ?\+3 000 000/.test(E.sum) && /На следующие месяцы ?6 000 000/.test(E.sum), E.sum);
  eq('смена вида период не теряет, записан целиком', [E.keep, E.sv], [['2026-12-01', '2027-04-30'], ['2026-12-01', '2027-04-30', 10000000]]);
  eq('записанному без месяцев — своё окно', [E.e0, E.eh, E.set, E.after], [[0, 'Укажите, за какие месяцы аванс'], '3 000 000 сум в месяц, 3 месяца', [true, '2026-12-01', '2027-02-28'], 3000000]);
  ok('в журнале видно, за какие месяцы', /за дек 2026 – фев 2027/.test(E.log), E.log);
  ok('распределённый ноябрь: предупреждаем, только если он меняется', E.w0 === '' && /Прибыль за ноябрь уже распределена/.test(E.w1) && E.w2 === '', [E.w0, E.w1, E.w2]);
  ok('и сам месяц говорит «прибыль изменилась»', !E.ch0 && E.ch1, [E.ch0, E.ch1]);
  const W = await page.evaluate(() => { const inc = zO('income', 5000000, '2026-11-03'), a = zA(4000000, '2026-11-20', '2026-11-01', '2026-12-31'), mon = [{ id: 'm', period: '2026-11-01', closed_at: '2026-12-01T06:00:00Z', distributed: { v: 2, base: 5000000, given: 0, rows: [] } }]; zS([inc, a], { mon, off: -1 }); const o = { why: fn2DistWhy(mon[0], zM(-1)) };
    zS([zA(9000000, '2026-12-02', '2026-12-01', '2027-02-28'), zA(6000000, '2026-12-20', '2026-12-01', '2027-01-31', { project_id: 'b' }), zO('refund_out', 7000000, '2026-12-21', { project_id: 'a' })]); const A = fn2DistAhead(FINX, _finMonth()); o.ahead = [A.in, A.out]; return o; });
  eq('причина «пересчитайте»: часть аванса', W.why, 'часть аванса за этот месяц вошла в прибыль: 2 000 000');
  eq('до конца декабря ещё: часть будущего аванса +3, возврат 7 гасит отложенные 6 и берёт 1', W.ahead, [3000000, 1000000]);
  ok('ошибок на странице нет', page.errs.length === 0, page.errs);

  console.log('[телефон 390]');
  const m = await open(390);
  const M = await m.evaluate(async () => { zS([zA(900000000, '2026-12-05', '2026-12-01', '2027-02-28'), zA(5000000, '2026-12-06', null, null)]); document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.toggle('on', n.dataset.m === 'finance')); document.querySelectorAll('.screen,#app-ag').forEach(e => e.classList.toggle('on', e.id === 'app-ag')); const o = {};
    for (const t of ['dash', 'dist']) { window._FN2TAB = t; renderFinance(); await zSleep(80); const W = innerWidth, l = [...document.querySelectorAll('#content-ag .fnv-adv,#content-ag .fnv-adv *,#content-ag .fnv-advs,#content-ag .fnv-advs *')].map(e => [e.getBoundingClientRect(), parseFloat(getComputedStyle(e).fontSize)]).filter(x => x[0].width); o[t] = [l.length, l.filter(x => x[0].right > W + 1 || x[0].left < -1).length, Math.min(...l.map(x => x[1]))]; }
    finOpOpen('prepay'); await zSleep(80); const h = document.getElementById('fnv-o-adv').getBoundingClientRect(); o.form = h.width > 0 && h.right <= innerWidth + 1; finClose(); return o; });
  ok('всё помещается, текст от 14 px', M.dash[0] > 0 && M.dist[0] > 5 && !M.dash[1] && !M.dist[1] && M.dash[2] >= 14 && M.dist[2] >= 14 && M.form, M);
  ok('ошибок на телефоне нет', m.errs.length === 0, m.errs);

  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log(String(e).slice(0, 600)); process.exit(1); });
