/* probe_fnfx — переключатель СУМ / $ по курсу ЦБ на простом экране «Финансы» (этап 4б, макет «Финансы v2»).

   Посчитано на бумаге.
   [R] Курс на дату — последний опубликованный не позже неё. Курсы: 12.12 — 12 850, 30.11 — 12 000, 31.10 — 11 900
       (в любом порядке): на 13.12 → 12 850 (12.12); на 30.11 → 12 000; на 15.11 → 11 900 (31.10); на 01.09 → нет.
   [F] При курсе 12 850: 12 078 000 → 939,92 → «$940»; −1 234 567 → «−$96»; со знаком плюс 55 000 000 → 4 280,16 →
       «+$4 280»; −1 000 → $0 без минуса, +1 000 → «$0» без плюса; после отрисовки — снова сумы: 1 000 → «1 000».
       Дата курса прошлого года — с годом: 2025-11-30 → «30.11.25». Курс в шапке всегда
       в сумах: 12 850,37 → «12 850,37», 12 850 → «12 850», 11 974,5 → «11 974,50».
   [U] Владелец, текущий месяц: приход 49 000 000, расход 24 600 000, курс сегодня 12 850 → в $ (как в макете)
       приход «$3 813», расход «$1 914», прибыль «$1 899»; в шапке «1 $ = 12 850 сум · курс ЦБ на <сегодня>»,
       нажата «$», выбор запомнен (fn2.cur = usd). Распределение: NUR 10% = 2 440 000 → «$190»; резерв 1 285 000 → «$100» без «сум»; нигде нет «$… сум».
       Окно конверта «Подарки» 500 000 в месяц, открытое из экрана в $, — в сумах: «500 000».
       Обратно в СУМ — «49 000 000», fn2.cur = uzs. Прошлый месяц — по курсу его последнего дня: «1 $ = 12 000 сум».
       Курсов нет — «курс ЦБ ещё не загружен», «$» неактивна, суммы в сумах даже при выбранном $.
       Ошибка во время отрисовки — курс всё равно снят (суммы вне экрана не уходят в $).
       На всех пяти вкладках в $ нет ни одного числа с разрядами без «$».
       Приход прошлого месяца 12 000 000 (1-го числа — дашборд сравнивает «на то же число»): на экране текущего месяца подпись «ноябрь» — по курсу прошлого месяца
       12 000 → «$1 000»; при просмотре прошлого месяца «Деньги» (сегодняшний остаток 50 000 000 + 1 285 000
       + 12 000 000 + 49 000 000 − 24 600 000 = 87 685 000) — по сегодняшнему курсу 12 850 → «$6 824» (не 7 307).
       Курс есть, но не за этот месяц (только сегодняшний) — «курса ЦБ за этот месяц нет». */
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
    const rows = [{ day: '2026-10-31', rate: 11900 }, { day: '2026-12-12', rate: 12850 }, { day: '2026-11-30', rate: '12000.0000' }];
    const pk = t => { const x = fn2FxPick(rows, t); return x ? x.day + '=' + x.rate : null; };
    const out = { r: [pk('2026-12-13'), pk('2026-11-30'), pk('2026-11-15'), pk('2026-09-01')] };
    _FIN_FX = 12850;
    out.f = [_finNum(12078000), _finSig(-1234567), _fn2Pm(55000000), _finSig(-1000), _fn2Pm(1000)];
    _FIN_FX = 0;
    out.f.push(_finNum(1000));
    out.rate = [_fn2Rate(12850.37), _fn2Rate(12850), _fn2Rate(11974.5)];
    const y = finToday().slice(0, 4); out.day = [_fn2FxDay((y - 1) + '-11-30'), _fn2FxDay(y + '-11-30')];
    return out;
  });
  console.log('[R] курс на дату');
  ok('последний опубликованный не позже даты: 13.12 → 12 850, 30.11 → 12 000, 15.11 → 11 900 (31.10), 01.09 → нет',
    JSON.stringify(R.r) === JSON.stringify(['2026-12-12=12850', '2026-11-30=12000', '2026-10-31=11900', null]), R.r);
  console.log('[F] формат');
  ok('в $: «$940», «−$96», «+$4 280», ±1 000 → «$0» без знака; вне отрисовки — снова «1 000»',
    JSON.stringify(R.f) === JSON.stringify(['$940', '−$96', '+$4 280', '$0', '$0', '1 000']), R.f);
  ok('дата курса прошлого года — с годом («30.11.25»), этого — без', R.day[0] === '30.11.' + String(Number(new Date().getFullYear()) - 1).slice(2) && R.day[1] === '30.11', R.day);
  ok('курс в шапке — в сумах: «12 850,37», «12 850», «11 974,50»', JSON.stringify(R.rate) === JSON.stringify(['12 850,37', '12 850', '11 974,50']), R.rate);

  console.log('[U] экран');
  const U = await page.evaluate(() => {
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    const z = v => String(v).padStart(2, '0'), n = new Date(), today = finToday(), d1 = n.getFullYear() + '-' + z(n.getMonth() + 1) + '-01';
    const prevEnd = finPlus(d1, -1);
    PROJECTS.length = 0;
    window._FINOFF = 0; window._FN2TAB = 'dash';
    window.FINX = { ready: true, accounts: [{ id: 'work', name: 'Карта', kind: 'card', opening_balance: 50000000, sort: 1 },
      { id: 'res', name: 'Резерв', kind: 'card', is_reserve: true, purpose: 'reserve', opening_balance: 1285000, sort: 2 }], ops: [
      { id: '1', op_date: d1, kind: 'income', amount: 49000000, account_id: 'work', category: 'Оплата' },
      { id: '2', op_date: d1, kind: 'expense', amount: 24600000, account_id: 'work', category: 'Зарплаты' },
      { id: '0', op_date: prevEnd.slice(0, 8) + '01', kind: 'income', amount: 12000000, account_id: 'work', category: 'Оплата' }] };
    window.FINP = []; window.FINS = {}; window.FINM = []; window.FINEH = null;
    window.FINO = [{ id: 'o1', name: 'Нур-Ислам', share_pct: 100 }];
    window.FINE = [{ id: 'n', name: 'NUR', kind: 'owner', pct: 10, fixed: null, owner_id: 'o1', sort: 0 },
      { id: 'g', name: 'Подарки', kind: 'give', pct: null, fixed: 500000, sort: 1 }];
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    window._finReload = () => {};
    window.FINFX = [{ day: today, rate: 12850 }, { day: prevEnd, rate: 12000 }];
    const r = document.getElementById('content-ag'), txt = () => r.textContent.replace(/\s+/g, ' ');
    const out = {};
    fn2Cur('usd');
    const t1 = txt();
    out.dash = { inc: t1.includes('$3 813'), exp: t1.includes('$1 914'), pr: t1.includes('$1 899'), som: t1.includes('49 000 000') };
    out.prevKpi = t1.includes('$1 000');
    const bare = /(^|[^$\d ])\d{1,3}( \d{3})+/;
    out.bare = {};
    for (const t of ['dash', 'in', 'pl', 'out', 'dist']) { window._FN2TAB = t; renderFinance();
      const pn = (r.querySelector('#fn2-panel') || {}).textContent || '', m = pn.replace(/\s+/g, ' ').match(bare); out.bare[t] = m ? m[0] : ''; }
    window._FN2TAB = 'dash'; renderFinance();
    out.head = { lbl: (r.querySelector('.fn2-fx-l') || {}).textContent || '', on: (r.querySelector('.fn2-cur button.on') || {}).textContent || '',
      want: 'курс ЦБ на ' + today.slice(8, 10) + '.' + today.slice(5, 7) };
    out.ls1 = localStorage.getItem('fn2.cur');
    window._FN2TAB = 'dist'; renderFinance();
    const t2 = txt();
    // новый вид (3.5): сумма конверта за месяц — «+N» в .fnv-em, остаток резерва — .fnv-resv
    out.dist = { nur: Array.from(r.querySelectorAll('.fnv-denv[data-e]')).map(x => ((x.querySelector('.fnv-em b') || {}).textContent || '').trim().replace(/^\+/, ''))[0],
      mix: /\$\d[\d ]*\s*сум/.test(t2), res: ((r.querySelector('.fnv-resv') || {}).textContent || '').trim() };
    out.after = _finNum(1000);
    fn2EnvEdit('g'); out.form = (document.getElementById('fn2-ev-v') || {}).value; finClose();
    window._FN2TAB = 'dash'; fn2Cur('uzs');
    out.back = { som: txt().includes('49 000 000'), usd: txt().includes('$3 813'), ls: localStorage.getItem('fn2.cur') };
    fn2Cur('usd'); window._FINOFF = -1; renderFinance();
    out.prev = { lbl: (r.querySelector('.fn2-fx-l') || {}).textContent || '', want: 'курс ЦБ на ' + _fn2FxDay(prevEnd),
      money: (Array.from(r.querySelectorAll('.fn2-card')).find(c => /Деньги/.test(c.textContent)) || { querySelector: () => null }).querySelector('.fn2-big') };
    out.prev.money = out.prev.money ? out.prev.money.textContent.trim() : '';
    window.FINFX = [{ day: today, rate: 12850 }]; renderFinance();
    out.prev.none = ((r.querySelector('.fn2-fx-l') || {}).textContent || '').replace(/\s+/g, ' ');
    window.FINFX = [{ day: today, rate: 12850 }, { day: prevEnd, rate: 12000 }];
    window._FINOFF = 0; window.FINFX = []; renderFinance();
    const usdBtn = Array.from(r.querySelectorAll('.fn2-cur button')).find(x => x.textContent === '$');
    out.none = { lbl: (r.querySelector('.fn2-fx-l') || {}).textContent || '', dis: !!(usdBtn && usdBtn.disabled), som: txt().includes('49 000 000'), usd: /\$\d/.test(txt()) };
    window.FINFX = [{ day: today, rate: 12850 }];
    const keep = window.fn2Dash; window.fn2Dash = () => { throw new Error('сбой'); };
    try { fn2Render(); } catch (_) {}
    window.fn2Dash = keep;
    out.reset = _finNum(1000);
    fn2Cur('uzs');
    return out;
  });
  ok('в $ дашборд как в макете: приход «$3 813», расход «$1 914», прибыль «$1 899», сумов нет',
    U.dash.inc && U.dash.exp && U.dash.pr && !U.dash.som, U.dash);
  ok('в шапке «1 $ = 12 850 сум · курс ЦБ на <сегодня>», нажата «$», выбор запомнен',
    /1 \$ = 12 850 сум/.test(U.head.lbl) && U.head.lbl.includes(U.head.want) && U.head.on === '$' && U.ls1 === 'usd', U);
  ok('распределение в $: NUR 10% = 2 440 000 → «$190»; резерв 1 285 000 → «$100» без «сум»; нигде нет «$… сум»',
    U.dist.nur === '$190' && U.dist.res === '$100' && !U.dist.mix, U.dist);
  ok('окно конверта, открытое из экрана в $, — в сумах: «500 000»; после отрисовки форматтер снова в сумах', U.form === '500 000' && U.after === '1 000', U);
  ok('обратно в СУМ — «49 000 000», выбор запомнен', U.back.som && !U.back.usd && U.back.ls === 'uzs', U.back);
  ok('прошлый месяц — по курсу его последнего дня: «1 $ = 12 000 сум»', /1 \$ = 12 000 сум/.test(U.prev.lbl) && U.prev.lbl.includes(U.prev.want), U.prev);
  ok('при просмотре прошлого месяца сегодняшние «Деньги» — по сегодняшнему курсу: «$6 824»', U.prev.money === '$6 824', U.prev.money);
  ok('курс есть, но не за этот месяц — «курса ЦБ за этот месяц нет»', /курса ЦБ ?за этот месяц нет/.test(U.prev.none), U.prev.none);
  ok('в текущем месяце подпись прошлого — по его курсу: приход 12 000 000 при 12 000 → «$1 000»', U.prevKpi === true, U.prevKpi);
  ok('на всех пяти вкладках в $ нет чисел с разрядами без «$»', Object.values(U.bare).every(v => v === ''), U.bare);
  ok('курсов нет — «курс ЦБ ещё не загружен», «$» неактивна, суммы в сумах при выбранном $',
    /курс ЦБ ещё\s*не загружен/.test(U.none.lbl) && U.none.dis && U.none.som && !U.none.usd, U.none);
  ok('сбой во время отрисовки — курс всё равно снят: «1 000»', U.reset === '1 000', U.reset);

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
