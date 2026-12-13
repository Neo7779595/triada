/* probe_finvoidwarn — отмена операции в распределённом месяце предупреждает, а часть распределения поштучно не
   отменяется (аудит 2026-12-13).

   Посчитано на бумаге. Прошлый месяц распределён (v2), текущий — нет.
   [A] Расход 1 350 000 прошлого месяца: в окне отмены — «Прибыль за <прошлый месяц> уже распределена — отмена её
       изменит. После отмены откройте «Распределение» и пересчитайте.»; кнопка «Отменить операцию» есть.
   [B] Расход текущего месяца — без предупреждения; вклад собственника прошлого месяца (прибыль не меняет) — тоже.
   [A2] Оплата клиента прошлого месяца — тоже предупреждает.
   [C] Перевод распределения прошлого месяца (month_close_id, записан сегодня) — «Это часть распределения
       прибыли…», кнопки «Отменить операцию» нет; «Открыть «Распределение»» открывает вкладку на прошлом месяце
       (тот, что распределяли, а не текущий), и там есть «Отменить распределение».
   [D] Распределение уже отменено — перевод отменяется как обычная операция («Отменить операцию»), не тупик.
   [E] В конвертах доли совладельцев, человеку они не видны — «отменить … может владелец или директор», без кнопки.
   [F] Нет права править финансы — «может тот, кто правит финансы», без кнопки.
   Имя месяца — из своего списка пробы, а не из кода кабинета. */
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
    const d = finToday(), m0 = d.slice(0, 8) + '01', pm = _fn2AddMon(m0, -1), pd = pm.slice(0, 8) + '10';
    window.FINX = { ready: true, accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0 }, { id: 'nur', name: 'NUR', kind: 'card', purpose: 'charity', opening_balance: 0 }],
      ops: [{ id: 'e1', op_date: pd, kind: 'expense', amount: 1350000, account_id: 'card' },
        { id: 'i1', op_date: pd, kind: 'income', amount: 5000000, account_id: 'card' },
        { id: 't2', op_date: d, kind: 'transfer', amount: 100, account_id: 'card', account_to: 'nur', month_close_id: 'm0' },
        { id: 'e2', op_date: d, kind: 'expense', amount: 900000, account_id: 'card' },
        { id: 'w1', op_date: pd, kind: 'owner_in', amount: 5000000, account_id: 'card' },
        { id: 't1', op_date: d, kind: 'transfer', amount: 275000, account_id: 'card', account_to: 'nur', month_close_id: 'm1' }] };
    window.FINM = [{ id: 'm1', period: pm, closed_at: new Date().toISOString(), undone_at: null, distributed: { v: 2, base: 2750000, rows: [] } },
      { id: 'm0', period: pm, closed_at: new Date().toISOString(), undone_at: new Date().toISOString(), distributed: { v: 2, base: 1, rows: [] } }];
    window.FINS = {}; window.FINEH = null; window.FINFX = []; window._FN2CUR = 'uzs'; window._FINOFF = 0;
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    document.getElementById('app-ag').classList.add('on');
    document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.toggle('on', n.dataset.m === 'finance'));
    const RU = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
    window.FINP = []; window.FINO = []; window.FINE = [];
    const panel = async id => { finLogOpen(); await sleep(40); finOpVoid(id); await sleep(20);
      const b = document.getElementById('fnx-log-b'); const r = { txt: (b ? b.textContent : '').replace(/\s+/g, ' '),
        btns: b ? Array.from(b.querySelectorAll('button')).map(x => x.textContent.trim()) : [] }; finClose(); await sleep(20); return r; };
    const out = { mon: RU[Number(pm.slice(5, 7)) - 1], A: await panel('e1'), A2: await panel('i1'), B1: await panel('e2'), B2: await panel('w1'), C: await panel('t1'), D: await panel('t2') };
    finLogOpen(); await sleep(40); finOpVoid('t1'); await sleep(20);
    const go = document.getElementById('fnx-void-go'); if (go) go.click(); await sleep(80);
    out.Cmonth = _finMonth().from; out.Cpm = pm;
    out.Cundo = Array.from(document.querySelectorAll('#content-ag #fn2-panel button')).map(x => x.textContent.trim()).includes('Отменить распределение');   // новый вид (3.5): кнопка называется полностью
    window._FINOFF = 0;
    window.FINEH = { n: 1, pct: 10, fixed: 0, sort: 0 }; const fco = window.finCanOwners; window.finCanOwners = () => false;
    window.__me = { id: 'u2', role: 'member', agency_id: 'AG', permissions: { finance: { view: true, edit: true } }, agencyModules: { finance: true } };
    out.Ecan = fn2DistCan(); out.E = await panel('t1');
    window.__me = { id: 'u3', role: 'member', agency_id: 'AG', permissions: { finance: { view: true } }, agencyModules: { finance: true } };
    out.Fcan = fn2DistCan(); out.F = await panel('t1'); window.finCanOwners = fco; window.FINEH = null;
    return out;
  });

  ok('[A] отмена расхода распределённого месяца предупреждает: «Прибыль за ' + U.mon + ' уже распределена — отмена её изменит» и «пересчитайте»',
    U.A.txt.includes('Прибыль за ' + U.mon + ' уже распределена — отмена её изменит.') && /пересчитайте/.test(U.A.txt) && U.A.btns.includes('Отменить операцию'), U.A);
  ok('[A2] отмена оплаты клиента распределённого месяца — тоже предупреждает', U.A2.txt.includes('Прибыль за ' + U.mon + ' уже распределена — отмена её изменит.'), U.A2.txt);
  ok('[B] расход текущего месяца и вклад собственника — без предупреждения', !/уже распределена/.test(U.B1.txt) && !/уже распределена/.test(U.B2.txt), [U.B1.txt, U.B2.txt]);
  ok('[C] перевод распределения поштучно не отменяется: «часть распределения», кнопка «Открыть «Распределение»», без «Отменить операцию»',
    /Это часть распределения прибыли/.test(U.C.txt) && U.C.btns.includes('Открыть «Распределение»') && !U.C.btns.includes('Отменить операцию'), U.C);
  ok('[C] «Открыть «Распределение»» открывает распределённый (прошлый) месяц, и там есть «Отменить распределение»', U.Cmonth === U.Cpm && U.Cundo === true, [U.Cmonth, U.Cpm, U.Cundo]);
  ok('[D] распределение уже отменено — перевод отменяется как обычная операция', U.D.btns.includes('Отменить операцию') && !/часть распределения/.test(U.D.txt), U.D);
  ok('[E] нет права на доли совладельцев — «отменить … может владелец или директор», без кнопки перехода',
    /^Распределяет владелец/.test(U.Ecan) && /может владелец или директор: в конвертах есть доли совладельцев/.test(U.E.txt) && !U.E.btns.includes('Открыть «Распределение»'), [U.Ecan, U.E]);
  ok('[F] нет права править финансы — «может тот, кто правит финансы», без кнопки перехода',
    U.Fcan === 'Нет права править финансы' && /может тот, кто правит финансы/.test(U.F.txt) && !U.F.btns.includes('Открыть «Распределение»'), [U.Fcan, U.F]);
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log(`\nИТОГО ${pass} ok · ${fail} fail`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
