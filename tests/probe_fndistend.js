/* probe_fndistend — прибыль делят после конца месяца; изменилась после распределения — это видно (продакшен 2026-12-13).

   Посчитано на бумаге. Текущий месяц: оплата клиента MATRAS 5 000 000 (договор 15 000 000 в месяц → ждём
   ещё 10 000 000), расходы 1 350 000 и 900 000 → прибыль 2 750 000. План «Видео» — расход 4 000 000, не оплачен.
   Конверт NUR 10%.
   [A] Месяц не распределён: кнопка — «Распределить досрочно» (а не основная «Распределить»), над ней сказано:
       «ещё уйдёт 4 000 000 и придёт 10 000 000 — прибыль изменится … с 1 <следующего месяца>».
   [B] Окно досрочного распределения перечисляет, чего ещё не было: «Видео −4 000 000», «MATRAS PREMIER +10 000 000».
   [C] Распределено (база 2 750 000), потом оплатили «Видео» 4 000 000 → прибыль 2 750 000 − 4 000 000 =
       −1 250 000, к распределению 0. Вкладка: «распределяли 2 750 000, к распределению сейчас 0», кнопка
       «Отменить распределение». Помощник: шаг 5 не закрыт — «Прибыль изменилась после распределения — пересчитайте».
   [D] Распределено, потом пришла ещё оплата 1 000 000 → к распределению 3 750 000: кнопка «Пересчитать»;
       «Пересчитать» отменяет распределение m2 с причиной «Пересчёт: …» и сразу открывает новое окно за месяц.
   [E] Распределено и ничего не менялось: шаг 5 закрыт — «Распределено».
   [F] Форма операции: расход с датой распределённого месяца — «Прибыль за <месяц> уже распределена …»;
       переключили на «Вклад собственника» — предупреждения нет (прибыль он не меняет); расход с датой
       следующего месяца (не распределён) — предупреждения нет. Дата выбирается календарём (dpPick). Аванс базу
       распределения не меняет — предупреждения нет.
   [G] Распределили досрочно в 11:30 с базой 2 650 000 (в 11:02 уже была трата 100 000 из NUR), ничего больше не
       записывали: «изменилась» нет, шаг помощника закрыт — отложенное покрывает только траты после распределения.
   [P] Прошлый месяц с прибылью: кнопка — основная «Распределить», «досрочно» и «ещё идёт» нет.
   [Q] «Видео» 4 000 000 записали заранее последним днём месяца: план закрыт, но в прибыль по сегодня запись
       ещё не вошла — в предупреждении «уйдёт 4 000 000», в окне «Записано будущими числами: −4 000 000»
       (если сегодня последний день месяца — запись сегодняшняя, и это уже прибыль: проверка про пустой «уйдёт»).
   [R] В конвертах есть доли совладельцев, которых человеку не видно: «Пересчитать» и «Отменить» ему не дают —
       отмены не было, окно не открылось. */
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
    /* раздел «Финансы» открыт — как у человека на экране: после «Пересчитать» окно открывается только там */
    document.getElementById('app-ag').classList.add('on');
    document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.toggle('on', n.dataset.m === 'finance'));
    const finModal = () => { const o = _finOv(); return o && o.classList.contains('on') ? o.querySelector('.modal-h') : null; };
    const d = finToday(), m0 = d.slice(0, 8) + '01', closedAt = new Date().toISOString();
    const nextM = _fn2AddMon(m0, 1), nextGen = PPD_MONF[Number(nextM.slice(5, 7)) - 1], monName = FIN_MON_NAME[Number(m0.slice(5, 7)) - 1];
    PROJECTS.length = 0; PROJECTS.push({ id: 'MP', name: 'MATRAS PREMIER', status: 'active', mrr: 15000000 });
    const accounts = [{ id: 'card', name: 'Операционная карта', kind: 'card', opening_balance: 0 },
      { id: 'nur', name: 'Баланс NUR', kind: 'card', purpose: 'charity', opening_balance: 0 }];
    const plans = [
      { id: 'pM', title: 'MATRAS PREMIER', flow: 'in', amount: 15000000, every: 'month', day_of_month: 28, project_id: 'MP', starts_on: m0 },
      { id: 'pV', title: 'Видео', flow: 'out', amount: 4000000, every: 'month', day_of_month: 28, category: 'Подрядчики', starts_on: m0 }];
    const nur = { id: 'eN', name: 'NUR', kind: 'account', pct: 10, account_id: 'nur', category: 'NUR', sort: 0, created_at: m0 + 'T00:00:00Z' };
    const base = () => [
      { id: '1', op_date: d, kind: 'income', amount: 5000000, account_id: 'card', project_id: 'MP', created_at: d + 'T06:00:00Z' },
      { id: '2', op_date: d, kind: 'expense', amount: 1350000, account_id: 'card', category: 'Софт', created_at: d + 'T06:01:00Z' },
      { id: '3', op_date: d, kind: 'expense', amount: 900000, account_id: 'card', category: 'Софт', created_at: d + 'T06:02:00Z' }];
    const closed = [{ id: 'm2', period: m0, income: 5000000, expense: 2250000, rest: 2750000, closed_at: closedAt, undone_at: null,
      distributed: { v: 2, base: 2750000, rows: [{ env: 'eN', kind: 'account', name: 'NUR', amount: 275000 }], given: 275000, active: 2475000 } }];
    const tr = { id: '4', op_date: d, kind: 'transfer', amount: 275000, account_id: 'card', account_to: 'nur', month_close_id: 'm2', created_at: d + 'T06:03:00Z' };
    const set = (ops, months) => {
      window.FINX = { ready: true, accounts, ops }; window.FINE = [nur]; window.FINM = months; window.FINP = plans;
      window.FINO = []; window.FINS = {}; window.FINEH = null; window.FINFX = []; window._FN2CUR = 'uzs'; window._FINOFF = 0;
      window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    };
    const tab = async t => { window._FN2TAB = t; renderFinance(); await sleep(40); return document.querySelector('#content-ag #fn2-panel'); };
    const T = el => ((el || {}).textContent || '').replace(/\s+/g, ' ');
    const step5 = async () => { const p = await tab('dash'); const st = Array.from(p.querySelectorAll('.fn2-st')).filter(x => /Распределить прибыль/.test(x.textContent))[0];
      return st ? (st.classList.contains('done') ? 'done' : 'open') + ' · ' + T(st.querySelector('.dd')) : ''; };
    const out = { nextGen, monName };
    // [A]
    set(base(), []); let p = await tab('dist');
    out.A = { btn: Array.from(p.querySelectorAll('.fn2-dhead button')).map(x => x.textContent.trim()), txt: T(p.querySelector('.fn2-dhead')) };
    // [B]
    fn2DistOpen(); await sleep(60); out.B = T(document.querySelector('.fn2-distm .modal-h')); finClose(); await sleep(30);
    // [C]
    set(base().concat([tr, { id: 'v', op_date: d, kind: 'expense', amount: 4000000, account_id: 'card', category: 'Подрядчики', created_at: d + 'T08:00:00Z' }]), closed);
    p = await tab('dist'); out.C = { txt: T(p.querySelector('.fn2-dhead')), btn: Array.from(p.querySelectorAll('.fn2-dhead .fn2-warn button')).map(x => x.textContent.trim()) };
    out.C5 = await step5();
    // [D]
    set(base().concat([tr, { id: 'x', op_date: d, kind: 'income', amount: 1000000, account_id: 'card', project_id: 'MP', created_at: d + 'T08:00:00Z' }]), closed);
    p = await tab('dist'); out.D = { txt: T(p.querySelector('.fn2-dhead')), btn: Array.from(p.querySelectorAll('.fn2-dhead .fn2-warn button')).map(x => x.textContent.trim()) };
    let undo = null; window.tFinUndoMonth = async (id, why) => { undo = { id, why }; };
    window._finReload = () => { window.FINM = [Object.assign({}, closed[0], { undone_at: closedAt })];
      window.FINX = Object.assign({}, window.FINX, { ops: window.FINX.ops.map(o => o.month_close_id ? Object.assign({}, o, { voided_at: closedAt }) : o) }); return Promise.resolve(); };
    fn2DistRedo(); await sleep(40); out.Dmodal = T(finModal());
    const go = Array.from(document.querySelectorAll('.modal-f button')).filter(x => /Пересчитать/.test(x.textContent))[0]; if (go) go.click();
    await sleep(200); out.Dundo = undo; out.Dnew = T(document.querySelector('.fn2-distm .modal-h')); finClose(); await sleep(30);
    // [E]
    set(base().concat([tr]), closed); out.E5 = await step5();
    // [F]
    set(base().concat([tr]), closed);
    finOpOpen('expense'); await sleep(80);
    const mw = () => { const w = document.getElementById('fnx-o-mw'); return w && w.style.display !== 'none' ? w.textContent : ''; };
    out.F1 = mw(); finOpGrp('in'); finOpKind('owner_in'); await sleep(30); out.F2 = mw();
    finOpGrp('out'); finOpKind('expense'); await sleep(30);
    dpPick('fnx-o-dt', nextM); out.F3 = mw(); dpPick('fnx-o-dt', d); out.F4 = mw();
    finOpGrp('in'); finOpKind('prepay'); await sleep(30); out.F5 = mw(); finClose();
    // [G]
    const g = [{ id: '1', op_date: d, kind: 'income', amount: 5000000, account_id: 'card', project_id: 'MP', created_at: d + 'T06:00:00Z' },
      { id: '2', op_date: d, kind: 'expense', amount: 2250000, account_id: 'card', category: 'Софт', created_at: d + 'T06:01:00Z' },
      { id: 'n', op_date: d, kind: 'expense', amount: 100000, account_id: 'nur', category: 'Помощь', created_at: d + 'T06:02:00Z' },
      { id: 't', op_date: d, kind: 'transfer', amount: 265000, account_id: 'card', account_to: 'nur', month_close_id: 'm2', created_at: d + 'T06:03:00Z' }];
    set(g, [Object.assign({}, closed[0], { closed_at: d + 'T06:30:00Z', distributed: { v: 2, base: 2650000, rows: [{ env: 'eN', kind: 'account', name: 'NUR', amount: 265000 }], given: 265000, active: 2385000 } })]);
    p = await tab('dist'); out.G = T(p.querySelector('.fn2-dhead')); out.G5 = await step5();
    // [P]
    const pm = _fn2AddMon(m0, -1), pd = pm.slice(0, 8) + '10';
    set([{ id: 'p1', op_date: pd, kind: 'income', amount: 5000000, account_id: 'card', project_id: 'MP', created_at: pd + 'T06:00:00Z' },
      { id: 'p2', op_date: pd, kind: 'expense', amount: 2250000, account_id: 'card', category: 'Софт', created_at: pd + 'T06:01:00Z' }], []);
    window._FINOFF = -1; window._FN2TAB = 'dist'; renderFinance(); await sleep(40); p = document.querySelector('#content-ag #fn2-panel');
    out.P = { btn: Array.from(p.querySelectorAll('.fn2-dhead button')).map(x => x.textContent.trim()), txt: T(p.querySelector('.fn2-dhead')) }; window._FINOFF = 0;
    // [Q]
    const end = _fn2MonEnd(m0); out.Qlast = end === d;
    set(base().concat([{ id: 'q', op_date: end, kind: 'expense', amount: 4000000, account_id: 'card', category: 'Подрядчики', plan_id: 'pV', plan_period: m0, created_at: d + 'T08:00:00Z' }]), []);
    p = await tab('dist'); out.Q = T(p.querySelector('.fn2-dhead')); fn2DistOpen(); await sleep(60); out.Qm = T(document.querySelector('.fn2-distm .modal-h')); finClose(); await sleep(30);
    // [R]
    set(base().concat([tr, { id: 'x', op_date: d, kind: 'income', amount: 1000000, account_id: 'card', project_id: 'MP', created_at: d + 'T08:00:00Z' }]), closed);
    window.FINEH = { n: 1, pct: 10, fixed: 0, sort: 0 }; const fco = window.finCanOwners; window.finCanOwners = () => false;
    finClose(); undo = null; fn2DistRedo(); await sleep(40); out.Rmodal = !!finModal();
    finDistUndo(); await sleep(40); out.Rmodal2 = !!finModal(); out.Rundo = undo;
    window.finCanOwners = fco; window.FINEH = null; finClose();
    return out;
  });

  ok('[A] текущий месяц: кнопка «Распределить досрочно», основной «Распределить» нет', U.A.btn.includes('Распределить досрочно') && !U.A.btn.includes('Распределить'), U.A.btn);
  ok('[A] сказано, сколько ещё уйдёт и придёт: «уйдёт 4 000 000 и придёт 10 000 000 — прибыль изменится», распределяют с 1 ' + U.nextGen,
    /ещё уйдёт 4 000 000 и придёт 10 000 000 — прибыль изменится/.test(U.A.txt) && U.A.txt.includes('с 1 ' + U.nextGen), U.A.txt);
  ok('[B] окно досрочного распределения перечисляет несделанное: «Видео −4 000 000», «MATRAS PREMIER +10 000 000»',
    /Досрочно/.test(U.B) && /Видео −4 000 000/.test(U.B) && /MATRAS PREMIER \+10 000 000/.test(U.B), U.B);
  ok('[C] после оплаты «Видео»: «распределяли 2 750 000, к распределению сейчас 0» и кнопка «Отменить распределение»',
    /распределяли 2 750 000, к распределению сейчас 0/.test(U.C.txt) && U.C.btn.join() === 'Отменить распределение', U.C);
  ok('[C] помощник не ставит галочку: «Прибыль изменилась после распределения — пересчитайте»', U.C5 === 'open · Прибыль изменилась после распределения — пересчитайте', U.C5);
  ok('[D] пришла ещё оплата 1 000 000: «к распределению сейчас 3 750 000» и кнопка «Пересчитать»',
    /к распределению сейчас 3 750 000/.test(U.D.txt) && U.D.btn.join() === 'Пересчитать', U.D);
  ok('[D] «Пересчитать» отменяет распределение m2 с причиной и сразу открывает новое',
    U.Dundo && U.Dundo.id === 'm2' && /^Пересчёт: /.test(U.Dundo.why) && /Распределение за/.test(U.Dnew), [U.Dundo, U.Dnew, U.Dmodal]);
  ok('[E] ничего не менялось — шаг закрыт: «Распределено»', /^done · Распределено/.test(U.E5), U.E5);
  ok('[F] расход в распределённый месяц — предупреждение «Прибыль за ' + U.monName + ' уже распределена» до записи',
    U.F1.indexOf('Прибыль за ' + U.monName + ' уже распределена') === 0, U.F1);
  ok('[F] вклад собственника прибыль не меняет — предупреждения нет; расход в следующем месяце — тоже нет', U.F2 === '' && U.F3 === '', [U.F2, U.F3]);
  ok('[F] дата выбрана календарём: в распределённый месяц — предупреждение есть, в следующий — нет', U.F3 === '' && U.F4.indexOf('Прибыль за ' + U.monName) === 0, [U.F3, U.F4]);
  ok('[F] аванс в распределённый месяц базу не меняет — предупреждения нет', U.F5 === '', U.F5);
  ok('[G] трата из NUR в том же месяце уже в базе 2 650 000 — «изменилась» нет, шаг помощника закрыт',
    !/изменилась/.test(U.G) && /^done · Распределено/.test(U.G5), [U.G, U.G5]);
  ok('[P] прошлый месяц: основная «Распределить», без «досрочно» и «ещё идёт»',
    U.P.btn.includes('Распределить') && !U.P.btn.includes('Распределить досрочно') && !/ещё идёт/.test(U.P.txt), U.P);
  ok('[Q] записанный заранее на конец месяца расход «Видео» 4 000 000 — в «уйдёт» и в «Записано будущими числами: −4 000 000»',
    U.Qlast ? !/уйдёт/.test(U.Q) : (/уйдёт 4 000 000/.test(U.Q) && /Записано будущими числами: −4 000 000/.test(U.Qm)), [U.Qlast, U.Q, U.Qm]);
  ok('[R] доли совладельцев не видны — «Пересчитать» и «Отменить» не выполняются: окна нет, отмены нет', !U.Rmodal && !U.Rmodal2 && U.Rundo === null, [U.Rmodal, U.Rmodal2, U.Rundo]);
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log(`\nИТОГО ${pass} ok · ${fail} fail`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
