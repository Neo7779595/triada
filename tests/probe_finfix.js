/* probe_finfix — аудит расчётов «Финансов» 30.12.2026: девятнадцать найденных ошибок не возвращаются.

   Сегодня — 15.12.2026, Ташкент. Все числа посчитаны на бумаге.

   [1] Клиент платит 5 000 000 5-го числа, сентябрь–декабрь оплачены. «Следующий месяц»: 6 000 000 на январь →
       долгов нет, январь 6 000 000. «Убрать» аренду 5 000 000 с 25-го: декабрь к оплате остаётся, января нет.
       Карточка: декабрь не оплачен — 6 000 000 с 5 декабря; оплачен — с 5 января. Январь внесён заранее — с 5 февраля.
       Квартал с 20 августа, ноябрь оплачен — новая сумма с 20 февраля. Вторая запись не прошла — всё как было.
   [2] Оплата 10, расход 4, аванс 9 и его возврат 9 → к распределению 6. Аванс в ноябре, возврат в декабре → 6 и у долей 6.
   [3] Приход 10, расход 4, платёж по займу 1,2 (проценты 0,2) → ушло 4,2; прибыль 5,8 на дашборде и в лицевых счетах.
   [4] Возврат 5 без оплат → пришло −5 во всех плитках.
   [5][6] Пришло 1, потрачено 1,5, оплата 7 будущим числом → разбор −0,5, как строка P&L. Ноябрь: пришло 10, зарплата 4
       по часам → разбор 6 и 60%, как строка P&L.
   [7] Платёж раз в квартал, в декабре его нет → не «Оплачено» и не «ежемесячно».
   [8][9] На счёте −500 000: «По факту» −500 000, сходится; ввели −700 000 — недостача 200 000. Начальный остаток
       −2 000 000 сохраняется с минусом.
   [10] Остаток −2 и −1 — с минусом.
   [11] Расход без статьи не закрывает план без статьи; «аренда» и «Аренда» — одна статья.
   [12] Приход 10, расход 2 и 0,8 из конверта → KPI агентства: прибыль 8, маржа 80%, как на дашборде.
   [13] Приход 10 по проекту и 5 без него → «ещё 5 млн без проекта».
   [14] Платежи 5 (10-го, просрочен) и 7 (25-го) → с просрочкой 5, в срок 7.
   [15][16] «500.000» — 500 000; «50%» — 50; «пол» — не сохраняется.
   [17] Журнал из 2600 операций читается страницами по дате и номеру — без повторов.
   [18] «Без категории» и «Проценты по займам» открывают свои операции.
   [19] 33,33 × 3 — без предупреждения; доли в сумме 100%; 999 950 000 — «1 млрд». */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const eq = (n, a, b) => ok(n, JSON.stringify(a) === JSON.stringify(b), { есть: a, надо: b });

(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1400, height: 950 }, timezoneId: 'Asia/Tashkent' });
  const page = await c.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00+05:00'));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  await page.evaluate(() => {
    const me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.__me = me; window.tMe = () => me; window.ME = me; window._finReload = () => Promise.resolve(); window.toast = m => { window.__t = m; };
    PROJECTS.length = 0; PROJECTS.push({ id: 'a', name: 'DeTroyd Smart', status: 'active', mrr: 0 }, { id: 'b', name: 'DeTroyd System', status: 'active', mrr: 0 }, { id: 'c', name: 'DTR SYSTEM', status: 'active', mrr: 0 });
    let n = 0; window.zT = s => String(s == null ? '' : s).replace(/[\s\u00a0]+/g, ' ').trim();
    window.zO = (kind, amount, op_date, x) => Object.assign({ id: 'o' + (++n), kind, amount, op_date, account_id: 'B', project_id: null, member_id: null, category: null, voided_at: null, plan_id: null, plan_period: null, interest: 0, created_at: op_date + 'T06:00:00Z' }, x || {});
    window.zP = (flow, title, amount, x) => Object.assign({ id: 'p' + (++n), flow, title, amount, every: 'month', day_of_month: 5, starts_on: null, ends_on: null, due_date: null, project_id: null, category: null, archived_at: null, created_at: '2026-08-01T06:00:00Z' }, x || {});
    window.zPaid = (p, per, amt, x) => zO(p.flow === 'in' ? 'income' : 'expense', amt, per + '-05', Object.assign({ project_id: p.project_id, category: p.category, plan_id: p.id, plan_period: per + '-01' }, x || {}));
    window.zS = o => {
      window.FINX = { ready: true, accounts: o.acc || [{ id: 'A', name: 'Касса', kind: 'cash', opening_balance: 1000000, sort: 1 }, { id: 'B', name: 'Карта', kind: 'card', opening_balance: 20000000, sort: 2 }], ops: o.ops || [] };
      window.FINP = o.plans || []; window.FINO = o.own || []; window.FINM = o.mon || []; window.FINE = o.env || []; window.FINEH = null; window.FINS = {}; window.FINFX = [];
      window._FINOFF = o.off || 0; window._FN2CUR = 'uzs'; FIN_LOG.q = ''; FIN_LOG.grp = ''; FIN_LOG.acc = '';
      for (let k = -7; k <= 1; k++) FN2H['AG|' + _finMonthOff(k).ym] = { rows: o.logs || [], at: Date.now() };
    };
    window.zV = t => { window._FN2TAB = t; const d = document.createElement('div'); d.innerHTML = fn2Render(); return d; };
    window.zQ = (d, s) => zT((d.querySelector(s) || {}).textContent);
    /* база: правки ложатся в FINP; zBad — на какой по счёту записи отказать */
    window.zDb = bad => { window.zN = 0; window.zBad = bad || 0; window.zW = [];
      window.tFinSavePlan = async (r, add) => { zN++; if (add && FINP.some(x => x.id === r.id)) throw Object.assign(new Error('duplicate key'), { code: '23505' }); zW.push(Object.assign({}, r)); if (zN === zBad) throw new Error('нет связи');
        const q = FINP.find(x => x.id === r.id); if (q) Object.assign(q, r); else if (r.id && !add) return; else FINP.push(Object.assign({ id: 'new' + FINP.length, archived_at: null, created_at: '2026-12-15T06:00:00Z' }, r)); }; };
    window.zItems = (to) => finPlanBoard(FINP, FINX.ops, { from: '2026-12-01', to: to || '2027-02-28' }).items.map(i => i.date + ':' + i.left);
    window.zDebt = () => fn2Debtors(FINP, FINX.ops, _finMonth(), finToday()).map(x => x.date + ':' + x.left);
    window.zSleep = ms => new Promise(r => setTimeout(r, ms));
  });

  console.log('[1] новая сумма не меняет прошлое');
  const R1 = await page.evaluate(async () => {
    const o = {}; const seed = (months) => { const p = zP('in', 'DeTroyd Smart', 5000000, { project_id: 'a' }); zS({ plans: [p], ops: months.map(m => zPaid(p, m, 5000000)) }); return p; };
    const paid4 = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
    seed(paid4); zDb(); finNextOpen(); document.getElementById('fnx-nx-a0').value = '6 000 000'; fnvNextLive(0); finNextSave(); await zSleep(60);
    o.debt = zDebt(); o.items = zItems(); o.n = zW.length; o.link = FINX.ops.every(x => FINP.some(p => p.id === x.plan_id && !p.archived_at));
    finNextOpen(); o.cur = _FINNEXT.rows.map(r => r.cur + '→' + r.amount); finClose();
    fnvPlanList(); o.month = zQ(document, '#ov-fin .fnv-pmo .fnv-ow-l .pos'); finClose();
    finEcoOpen('a'); o.eco = _FINECO.inc.amount; finClose();
    const rent = zP('out', 'Аренда', 5000000, { category: 'Аренда', day_of_month: 25 }); zS({ plans: [rent], ops: ['2026-08', '2026-09', '2026-10', '2026-11'].map(m => zPaid(rent, m, 5000000)) }); zDb();
    finNextOpen(); finNextMode(0, 'drop'); finNextSave(); await zSleep(60); o.drop = zItems(); o.dropTile = zQ(zV('out'), '.fnv-k4 > :nth-child(5) .fn2-big') || zT(zV('out').querySelector('.fnv-k4').textContent);
    const card = async (months, sum, extra) => { const p = seed(months); if (extra) extra(p); zDb(window.__bad); finPlanEdit(p.id); await zSleep(20); document.getElementById('fnx-p-am').value = sum; finPlanAmtHint(); const h = zT(document.getElementById('fnx-p-amh').textContent); finPlanSave(p.id); await zSleep(60); finClose(); return { h, items: zItems(), debt: zDebt(), n: zW.length, live: FINP.filter(x => !x.archived_at).map(x => x.amount + ':' + (x.starts_on || '') + ':' + (x.ends_on || '')) }; };
    o.open = await card(paid4.slice(0, 4), '6 000 000'); o.shut = await card(paid4, '6 000 000');
    o.ahead = await card(paid4.concat('2027-01'), '6 000 000'); o.owed = await card(['2026-08', '2026-09', '2026-11'], '6 000 000');
    window.__bad = 2; o.fail = await card(paid4, '6 000 000'); o.failT = window.__t; window.__bad = 0;
    o.same = await card(paid4, '5 000 000');
    const q = zP('out', 'Налог', 9000000, { every: 'quarter', starts_on: '2026-08-20', day_of_month: 20, category: 'Налоги' }); zS({ plans: [q], ops: [zPaid(q, '2026-08', 9000000), zPaid(q, '2026-11', 9000000)] }); zDb();
    finPlanEdit(q.id); await zSleep(20); document.getElementById('fnx-p-am').value = '12 000 000'; finPlanSave(q.id); await zSleep(60); finClose();
    o.quarter = finPlanBoard(FINP, FINX.ops, { from: '2026-08-01', to: '2027-06-30' }).items.map(i => i.date + ':' + i.left);
    return o;
  });
  eq('окно: долгов за прошлое не появилось', R1.debt, []);
  eq('окно: декабрь закрыт, январь и февраль — 6 000 000', R1.items, ['2026-12-05:0', '2027-01-05:6000000', '2027-02-05:6000000']);
  ok('окно: оплаты остались привязаны к своему правилу', R1.link && R1.n === 2, [R1.link, R1.n]);
  eq('окно, открытое снова: в декабре 5, в январе 6', R1.cur, ['5000000→6000000']);
  eq('список платежей: в месяц +5 000 000, а не 11', R1.month, '+5 000 000');
  eq('мастер проекта берёт новую сумму', R1.eco, 6000000);
  eq('убрали с января: 25 декабря ещё к оплате, дальше нет', R1.drop, ['2026-12-25:5000000']);
  ok('карточка, декабрь не оплачен: новая сумма с 5 декабря', /с 5 декабря/.test(R1.open.h) && R1.open.items[0] === '2026-12-05:6000000' && R1.open.debt.join() === '2026-12-05:6000000', R1.open);
  ok('карточка, декабрь оплачен: с 5 января', /с 5 января/.test(R1.shut.h) && R1.shut.items.join() === '2026-12-05:0,2027-01-05:6000000,2027-02-05:6000000' && !R1.shut.debt.length, R1.shut);
  ok('карточка, январь внесён заранее: с 5 февраля', /с 5 февраля/.test(R1.ahead.h) && R1.ahead.items.join() === '2026-12-05:0,2027-01-05:0,2027-02-05:6000000', R1.ahead);
  eq('старый долг за октябрь остался прежним', R1.owed.debt, ['2026-10-05:5000000', '2026-12-05:6000000']);
  ok('вторая запись не прошла — действует прежнее правило, одно', R1.fail.live.join() === '5000000::' && /нет связи/.test(R1.failT), [R1.fail.live, R1.failT]);
  ok('сумма та же — одна запись и без подсказки', R1.same.n === 1 && R1.same.h === '', R1.same);
  eq('квартальный: ноябрь закрыт, с 20 февраля 12 000 000', R1.quarter, ['2026-08-20:0', '2026-11-20:0', '2027-02-20:12000000', '2027-05-20:12000000']);

  console.log('[1б] новая сумма: повтор, прежняя строка, мастер, оплата вперёд, излишек, обрыв');
  const RB = await page.evaluate(async () => {
    const o = {}, five = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'], rules = () => FINP.filter(x => !x.archived_at).map(x => x.title + ' ' + x.amount / 1e6 + ' ' + (x.starts_on || '') + '…' + (x.ends_on || ''));
    const seed = (ms, x) => { const p = zP('in', 'Абонплата', 5000000, Object.assign({ project_id: 'a' }, x || {})); zS({ plans: [p], ops: ms.map(m => zPaid(p, m, 5000000)) }); zDb(); return p; };
    const slow = () => { const w = window.tFinSavePlan; window.tFinSavePlan = async (r, a) => { await zSleep(30); return w(r, a); }; };
    const card = async (id, sum, f) => { finPlanEdit(id); await zSleep(20); if (sum) document.getElementById('fnx-p-am').value = sum; if (f) f(); window.__t = ''; finPlanSave(id); await zSleep(60); finClose(); return window.__t; };
    const eco = async (sum, f) => { finEcoOpen('a'); const E = _FINECO, r = [E.inc.amount, E.rows.map(x => x.title + ' ' + x.amount / 1e6)]; if (sum) { E.inc.amount = sum; E.step = 9; if (f) f(E); finEcoSave(); await zSleep(60); } finClose(); window._FINECO = null; return r; };
    /* 1. два клика */
    let p = seed(five); slow(); finPlanEdit(p.id); await zSleep(20); document.getElementById('fnx-p-am').value = '6 000 000'; finPlanSave(p.id); finPlanSave(p.id); await zSleep(250); o.dbl1 = [rules().length, zItems()]; finClose();
    p = seed(five); slow(); finNextOpen(); document.getElementById('fnx-nx-a0').value = '6 000 000'; fnvNextLive(0); finNextSave(); finNextSave(); await zSleep(250); o.dbl2 = [rules().length, zItems()]; finClose();
    p = seed(five); slow(); finEcoOpen('a'); _FINECO.inc.amount = 6000000; _FINECO.rows = []; _FINECO.step = 9; finEcoSave(); finEcoSave(); await zSleep(250); o.dbl3 = [rules().length, zItems()]; finClose(); window._FINECO = null;
    seed([]); FINP.length = 0; slow(); finPlanEdit(''); await zSleep(20); document.getElementById('fnx-p-ti').value = 'Новый'; document.getElementById('fnx-p-am').value = '1 000 000'; finPlanSave(''); finPlanSave(''); await zSleep(200); o.dbl4 = rules().length; finClose();
    /* ответ вставки потерян, откат тоже не прошёл; повтор пишет ту же строку */
    p = seed(five); { const w = window.tFinSavePlan; let n = 0; window.tFinSavePlan = async (r, a) => { n++; if (n === 3 || n === 4) throw new Error('обрыв'); await w(r, a); if (n === 2) throw new Error('обрыв'); }; o.lost = [await card(p.id, '6 000 000'), rules().length]; window.tFinSavePlan = w; p.ends_on = null; o.again = [await card(p.id, '6 000 000'), rules(), zItems()]; }
    /* 2. прежняя строка и позапрошлый месяц */
    p = seed(five); await card(p.id, '6 000 000'); o.old = [await card(p.id, '6 000 000'), rules(), zDebt()];
    window._FINOFF = -2; window._FINNEXT = null; window.__t = ''; finNextOpen(); o.past = [!!window._FINNEXT, window.__t]; window._FINOFF = -1; finNextOpen(); o.lock = _FINNEXT.rows.map(r => [r.amount, r.lock, document.getElementById('fnx-nx-a0').disabled]); finClose(); window._FINOFF = 0;
    p = seed(five.slice(0, 3), { ends_on: '2026-10-31' }); o.over = await card(p.id, '6 000 000'); o.renew = [await card(p.id, '6 000 000', () => { document.getElementById('fnx-p-en').value = ''; }), rules(), zDebt()];
    /* 3. мастер: другое название, переименованный расход, две оплаты одного проекта */
    p = seed(five); const r = zP('out', 'Монтаж', 2000000, { project_id: 'a', category: 'Подрядчики', day_of_month: 10 }); FINP.push(r); FINX.ops = FINX.ops.concat(five.map(m => zPaid(r, m, 2000000)));
    await eco(6000000, E => { E.rows[0].title = 'Монтажёр'; E.rows[0].amount = 3000000; }); o.eco = [await eco(6000000), rules(), zDebt()]; finNextOpen(); o.ecoNext = _FINNEXT.rows.map(x => x.cur / 1e6 + '→' + x.amount / 1e6); finClose();
    const mk = (id, t, a, st, en, x) => Object.assign(zP('in', t, a, Object.assign({ project_id: 'a', starts_on: st, ends_on: en }, x)), { id }); const L = l => { const m = finPlanLinks(l).next; return Object.keys(m).sort().map(k => k + m[k].id).join(); };
    o.links = [L([mk('A', 'Абонплата', 5, null, '2026-12-31'), mk('B', 'Реклама', 3, null, '2026-12-31'), mk('a', 'Абонплата', 6, '2027-01-01', null), mk('b', 'Реклама', 4, '2027-01-01', null)]), L([mk('A', 'Абонплата', 5, null, '2026-12-31'), mk('b', 'Реклама', 4, '2027-01-01', null), mk('a', 'Абонплата', 6, '2027-01-01', null)]),
      L([mk('A', 'Абонплата', 5, null, '2026-12-31'), mk('B', 'Реклама', 3, null, '2026-12-31'), mk('x', 'Третье', 6, '2027-01-01', null)]), L([mk('A', 'Абонплата', 5, null, '2026-12-31'), mk('a', 'DeTroyd Smart', 6, '2027-01-01', null)])];
    /* 4. заплатили 28 декабря за январь без отметки; 6 января должников нет. Осенний излишек новую строку точной суммой не закрывает */
    p = seed(five); await card(p.id, '6 000 000'); FINX.ops = FINX.ops.concat([zO('income', 6000000, '2026-12-28', { project_id: 'a' })]); const Jan = _finMonthOff(1); o.ahead = fn2Debtors(FINP, FINX.ops, Jan, '2027-01-06').map(x => x.left);
    o.aheadNo = (() => { zS({ plans: [zP('in', 'Новый договор', 6000000, { project_id: 'a', starts_on: '2027-01-01' })], ops: [zO('income', 6000000, '2026-12-28', { project_id: 'a' })] }); return fn2Debtors(FINP, FINX.ops, Jan, '2027-01-06').map(x => x.left); })();
    /* 5. аренда 6 вместо 5 без отметки: новая сумма всё равно с января, излишек 1 зачтён в январь */
    const rent = zP('out', 'Аренда', 5000000, { category: 'Аренда' }); zS({ plans: [rent], ops: five.slice(0, 4).map(m => zPaid(rent, m, 5000000)).concat([zO('expense', 6000000, '2026-12-05', { category: 'Аренда' })]) }); zDb(); finNextOpen(); document.getElementById('fnx-nx-a0').value = '6 000 000'; fnvNextLive(0); finNextSave(); await zSleep(40);
    o.extra = [rules(), fn2Plans(FINP, FINX.ops, Jan, finToday()).map(i => i.amount + '/' + i.left)];
    /* 15 млн 10 декабря — это декабрь, январь и февраль: новая сумма с марта */
    p = seed(five.slice(0, 4)); FINX.ops = FINX.ops.concat([zO('income', 15000000, '2026-12-10', { project_id: 'a' })]); await card(p.id, '6 000 000'); o.three = rules();
    /* 6. первая запись прошла, ответ потерян */
    p = seed(five); { const w = window.tFinSavePlan; let n = 0; window.tFinSavePlan = async (q, a) => { await w(q, a); if (++n === 1) throw new Error('обрыв'); }; let re = 0; const rl = window._finReload; window._finReload = () => { re++; return Promise.resolve(); }; o.cut = [await card(p.id, '6 000 000'), rules(), re]; window._finReload = rl; }
    /* 7. прежнюю строку нельзя продлить на новую, а новую — начать раньше */
    p = seed(five); await card(p.id, '6 000 000'); const q = n => () => { document.getElementById('fnx-p-en').value = n; }; o.stretch = [await card(p.id, null, q('')), await card(p.id, null, q('2027-03-31')), await card(p.id, null, q('2026-12-31')), rules()];
    p = seed([]); FINP.length = 0; const k1 = zP('out', 'Налог', 9000000, { every: 'quarter', starts_on: '2026-08-20', day_of_month: 20, category: 'Налоги' }); FINP.push(k1); FINX.ops = [zPaid(k1, '2026-08', 9000000), zPaid(k1, '2026-11', 9000000)]; await card(k1.id, '12 000 000'); o.early = [await card(FINP[1].id, null, () => { document.getElementById('fnx-p-st').value = '2027-01-20'; }), FINP[1].starts_on];
    return o;
  });
  const LK = await page.evaluate(async () => { const o = {}, L = () => Object.entries(finPlanLinks(FINP).next).map(([a, b]) => { const p = FINP.find(x => x.id === a); return [p.title, p.counterparty, b.title, b.counterparty].filter(Boolean).join('/'); });
    const long = async p => { finPlanEdit(p.id); await zSleep(20); finPlanEndClear(); window.__t = ''; finPlanSave(p.id); await zSleep(50); finClose(); return window.__t; };
    const h = zP('out', 'Хостинг', 1000000, { every: 'year', starts_on: '2025-12-31', day_of_month: 31, ends_on: '2026-12-31', category: 'Сервисы' }); zS({ plans: [h, zP('out', 'Домен', 500000, { every: 'year', starts_on: '2027-01-01', day_of_month: 1, category: 'Сервисы' })] }); zDb(); o.year = [L(), await long(h)];
    const s = (w, x) => zP('out', 'Зарплата', 3000000, Object.assign({ category: 'Зарплата', counterparty: w }, x)), n = s('Нур-Ислам', { ends_on: '2026-12-31' }); zS({ plans: [n, s('Мираншах', { starts_on: '2027-01-01' })] }); zDb(); o.who = [L(), await long(n)];
    zS({ plans: [s('Нур-Ислам'), s('Мираншах')] }); zDb(); for (const p of FINP.slice()) { finPlanEdit(p.id); await zSleep(20); document.getElementById('fnx-p-am').value = '4 000 000'; finPlanSave(p.id); await zSleep(50); finClose(); } o.both = L();
    const q = (t, x) => zP('in', t, 9000000, Object.assign({ every: 'quarter', project_id: 'a', day_of_month: 20 }, x)); zS({ plans: [q('Первый договор', { starts_on: '2026-08-20', ends_on: '2027-02-19' }), q('Второй договор', { starts_on: '2027-02-20' })] }); o.quarter = L(); FINP[1].title = 'Первый договор'; o.same = L(); return o; });
  eq('«Хостинг» до 31 декабря и «Домен» с 1 января — разные, продлить можно', LK.year, [[], 'Сохранено']);
  eq('зарплаты разных людей не связаны', LK.who, [[], 'Сохранено']);
  eq('подняли обоим — каждая к своей', LK.both.sort(), ['Зарплата/Мираншах/Зарплата/Мираншах', 'Зарплата/Нур-Ислам/Зарплата/Нур-Ислам']);
  eq('два квартальных договора проекта — не пара, одно название — пара', [LK.quarter, LK.same], [[], ['Первый договор/Первый договор']]);
  const one6 = ['2026-12-05:0', '2027-01-05:6000000', '2027-02-05:6000000'];
  eq('двойной клик в карточке: одна новая строка, январь 6, а не 12', RB.dbl1, [2, one6]);
  eq('двойной клик в «Следующем месяце»', RB.dbl2, [2, one6]);
  eq('двойной клик в мастере проекта', RB.dbl3, [2, one6]);
  eq('двойной клик в новом платеже: один', RB.dbl4, 1);
  ok('обрыв на полпути назван, повтор не заводит вторую строку', /полпути/.test(RB.lost[0]) && RB.again[0] === 'Сохранено' && RB.again[1].length === 2 && JSON.stringify(RB.again[2]) === JSON.stringify(one6), [RB.lost, RB.again]);
  ok('прежняя строка: сумму не меняем, говорим где', /действует новая сумма/.test(RB.old[0]) && RB.old[1].join() === 'Абонплата 5 …2026-12-31,Абонплата 6 2027-01-01…' && !RB.old[2].length, RB.old);
  ok('из позапрошлого месяца окно не открывается', RB.past[0] === false && /декабрь/.test(RB.past[1]), RB.past);
  eq('из прошлого — оплаченная строка закрыта от правки', RB.lock, [[5000000, true, true]]);
  ok('законченный платёж: отказ с понятной фразой', /закончился/.test(RB.over), RB.over);
  eq('продлили и подняли сумму: новая с декабря, ноябрь долгом не стал', RB.renew, ['Сохранено', ['Абонплата 5 …2026-10-31', 'Абонплата 6 2026-12-01…'], ['2026-12-05:6000000']]);
  eq('мастер видит новую сумму и переименованный расход, повтор ничего не портит', RB.eco, [[6000000, ['Монтажёр 3']], ['Абонплата 5 …2026-12-31', 'Монтаж 2 …2026-12-31', 'Абонплата 6 2027-01-01…', 'Монтажёр 3 2027-01-01…'], []]);
  eq('и окно месяца: 5→6, 2→3', RB.ecoNext, ['5→6', '2→3']);
  eq('абонплата и реклама не склеились; лишний кандидат — без связи; переименованная — связана', RB.links, ['Aa,Bb', 'Aa', '', 'Aa']);
  eq('оплата 28 декабря закрывает январь по новой сумме', RB.ahead, []);
  eq('но не договор, который только начнётся в январе', RB.aheadNo, [6000000]);
  eq('излишек декабря новую сумму не сдвинул и зачтён в январь', RB.extra, [['Аренда 5 …2026-12-31', 'Аренда 6 2027-01-01…'], ['6000000/5000000']]);
  eq('заплачено за три месяца вперёд — новая сумма с марта', RB.three, ['Абонплата 5 …2027-02-28', 'Абонплата 6 2027-03-01…']);
  ok('ответ первой записи потерян — платёж не закончился, экран перечитан', /обрыв/.test(RB.cut[0]) && RB.cut[1].join() === 'Абонплата 5 …' && RB.cut[2] === 1, RB.cut);
  ok('прежнюю строку не продлить поверх новой', /1 янв/.test(RB.stretch[0]) && /1 янв/.test(RB.stretch[1]) && RB.stretch[2] === 'Сохранено' && RB.stretch[3].join() === 'Абонплата 5 …2026-12-31,Абонплата 6 2027-01-01…', RB.stretch);
  ok('и новую не начать внутри прежней', /прежняя сумма/.test(RB.early[0]) && RB.early[1] === '2027-02-20', RB.early);

  console.log('[2] возврат аванса');
  const R2 = await page.evaluate(() => { const own = [{ id: 'w', name: 'Нур-Ислам', share_pct: 100 }], base = [zO('income', 10000000, '2026-12-03'), zO('expense', 4000000, '2026-12-04'), zO('refund_out', 9000000, '2026-12-10', { project_id: 'a' })];
    const g = d => { zS({ own, ops: base.concat([zO('prepay', 9000000, d, { project_id: 'a' })]) }); return [fn2Month(FINX, _finMonth(), finToday()).distBase, finOwnersNow().b.rows[0].due]; };
    return [g('2026-12-02'), g('2026-11-02')]; });
  eq('в том же месяце: к распределению 6 000 000 и доля 6 000 000', R2[0], [6000000, 6000000]);
  eq('аванс в ноябре, возврат в декабре: то же', R2[1], [6000000, 6000000]);

  console.log('[3] проценты по займу');
  const R3 = await page.evaluate(() => { zS({ own: [{ id: 'w', name: 'Нур-Ислам', share_pct: 100 }], ops: [zO('income', 10000000, '2026-12-03'), zO('expense', 4000000, '2026-12-04', { category: 'Аренда' }), zO('loan_repay', 1200000, '2026-12-05', { interest: 200000 })] });
    const m = fn2Month(FINX, _finMonth(), finToday()), d = zV('out');
    return { m: [m.expense, m.profit, m.nonOut], own: finOwnersNow().b.profit, cats: fn2Cats(FINX, [], _finMonth(), finToday()).map(r => r.cat + ':' + r.fact), leg: zQ(d, '.fnv-osum .fnv-legend'), kpi: fkCalc(FK_ROW, '2026-12-01', '2026-12-31').fin_profit, warn: _finLoanInt({ kind: 'loan_repay', amount: 100, interest: 0 }) }; });
  eq('ушло 4 200 000, прибыль 5 800 000, мимо прибыли — тело займа 1 000 000', R3.m, [4200000, 5800000, 1000000]);
  eq('лицевые счета делят те же 5 800 000', R3.own, 5800000);
  eq('KPI агентства — та же прибыль', R3.kpi, 5800000);
  eq('статьи в сумме дают «Ушло»', R3.cats, ['Аренда:4000000', 'Проценты по займам:200000']);
  ok('в полосе расходов проценты видны', /проценты по займам · 200 000/.test(R3.leg), R3.leg);

  console.log('[4]–[6] знак минус, разбор проекта');
  const R4 = await page.evaluate(() => { const o = {}; zS({ ops: [zO('refund_out', 5000000, '2026-12-05', { project_id: 'a' })] });
    o.neg = [zQ(zV('dash'), '.fnv-sk.in .fn2-big'), zQ(zV('in'), '[data-k=got] .fnv-iv'), zQ(zV('pl'), '.fnv-plsum .fn2-big'), zQ(zV('dist'), '.fnv-formula .fn2-big'), zQ(zV('pl'), '.fnv-plt tfoot td .fnv-n')];
    window.tProjectHours = null; const tiles = () => [...document.querySelectorAll('#fnx-prj-b .fst-c')].slice(0, 4).map(e => zT(e.querySelector('.v').textContent)); const row = () => { const t = zV('pl').querySelector('.fnv-plt tbody tr'); return [zQ(t, '.fnv-pv'), zQ(t, '.fnv-pct')]; };
    zS({ ops: [zO('income', 1000000, '2026-12-03', { project_id: 'a' }), zO('expense', 1500000, '2026-12-04', { project_id: 'a' }), zO('income', 7000000, '2026-12-28', { project_id: 'a' })] }); finProjOpen('a'); o.loss = tiles(); o.lossRow = row(); o.lossT = zT(document.getElementById('fnx-prj-b').textContent); finClose();
    zS({ off: -1, ops: [zO('income', 10000000, '2026-11-03', { project_id: 'a' }), zO('expense', 4000000, '2026-12-05', { member_id: 'm', category: 'Зарплаты' })], logs: [{ member_id: 'm', project_id: 'a', kind: 'work', seconds: 36000, started_at: '2026-11-10T06:00:00Z' }] });
    finProjOpen('a'); o.team = tiles(); o.teamRow = row(); o.teamT = zT(document.getElementById('fnx-prj-b').textContent); finClose();
    zS({ ops: [zO('income', 1000000, '2026-12-03', { project_id: 'a' }), zO('expense', 3000000, '2026-12-04', { project_id: 'a' }), zO('income', 1000000, '2026-11-03', { project_id: 'a' }), zO('expense', 2000000, '2026-11-04', { project_id: 'a' })] });
    const d = document.createElement('div'); d.innerHTML = finStepCompare(); o.cmp = [...d.querySelectorAll('.fcmp')].map(e => zT(e.textContent)).filter(t => /^Остаток/.test(t))[0]; return o; });
  eq('пришло −5 000 000 на дашборде, в «Приходе», P&L, распределении и итоге', R4.neg, Array(5).fill('−5 000 000'));
  eq('убыток проекта — с минусом, будущая оплата не в счёт', R4.loss, ['+1 000 000', '−1 500 000', '—', '−500 000']);
  ok('и равен строке P&L', R4.lossRow.join() === '−500 000,−50%' && /маржа −50%/.test(R4.lossT), R4.lossRow);
  eq('команда в разборе: 10 − 4 = 6', R4.team, ['+10 000 000', '—', '−4 000 000', '6 000 000']);
  ok('и равен строке P&L: 6 000 000, 60%', R4.teamRow.join() === '+6 000 000,60%' && /маржа 60%/.test(R4.teamT) && !/ста процентам/.test(R4.teamT), [R4.teamRow, R4.teamT]);
  ok('сравнение месяцев: −2 000 000 и −1 000 000', /−2 000 000 ?−1 000 000/.test(R4.cmp), R4.cmp);

  console.log('[7] квартальный клиент на дашборде');
  const R7 = await page.evaluate(() => { const q = zP('in', 'К', 9000000, { project_id: 'a', every: 'quarter', starts_on: '2026-11-20', day_of_month: 20 }); zS({ plans: [q], ops: [zO('income', 9000000, '2026-11-20', { project_id: 'a', plan_id: q.id, plan_period: '2026-11-01' })] }); const d = zV('dash'); return [zQ(d, '.fnv-proj tbody tr'), zQ(d, '.fnv-proj .fnv-seg2')]; });
  ok('не «Оплачено» и не «ежемесячно»', /раз в квартал/.test(R7[0]) && /В этом месяце не ждём/.test(R7[0]) && !/плачено/.test(R7[0]) && /Оплачено 0/.test(R7[1]), R7);

  console.log('[8][9] счёт в минусе');
  const R8 = await page.evaluate(async () => { const o = {}, sv = []; window.tFinSaveOp = async r => { sv.push(r); }; window.tFinSaveAcc = async r => { sv.push(r); };
    zS({ ops: [zO('expense', 1500000, '2026-12-02', { account_id: 'A' })] }); finRecOpen('A'); const e = document.getElementById('fnx-rc-am'); o.v = e.value; finRecCalc(); o.t0 = zT(document.getElementById('fnx-rc-out').textContent);
    e.value = '-700000'; finAmtFmt(e, 1); o.v2 = e.value; finRecCalc(); o.t = zT(document.getElementById('fnx-rc-out').textContent); document.getElementById('fnx-rc-nt').value = 'x'; finRecSave(); o.s = [sv[0].kind, sv[0].amount]; await zSleep(20);
    finOpOpen('expense'); o.acb = zT(document.getElementById('fnv-o-acb').textContent); document.getElementById('fnx-o-am').value = '200 000'; fnvOpLive(); o.sum = zT(document.getElementById('fnv-o-sum').textContent); const am = document.getElementById('fnx-o-am'); am.value = '-5'; finAmtFmt(am); o.op = am.value; finClose();
    FINX.accounts[1].opening_balance = -2000000; finAccEdit('B'); o.ob = document.getElementById('fnx-a-ob').value; finAccSave('B'); o.obs = sv[1].opening_balance; await zSleep(20); finClose(); return o; });
  ok('«По факту» −500 000, сходится', R8.v === '−500 000' && /Сходится/.test(R8.t0), R8);
  ok('ввели −700 000 — недостача 200 000', R8.v2 === '−700 000' && /Недостача 200 000/.test(R8.t) && R8.s.join() === 'adjust_out,200000', R8);
  ok('форма операции: на счёте −500 000 → −700 000', R8.acb === 'на счёте −500 000' && /−500 000 → −700 000/.test(R8.sum), R8);
  ok('в сумме операции минуса по-прежнему нет', R8.op === '5', R8.op);
  ok('начальный остаток −2 000 000 не теряет минус', R8.ob === '−2 000 000' && R8.obs === -2000000, R8);

  console.log('[11] план и статья');
  const R11 = await page.evaluate(() => { const g = (pc, oc) => { zS({ plans: [zP('out', 'Офис', 5000000, { day_of_month: 10, category: pc, created_at: '2026-12-01T06:00:00Z' })], ops: [zO('expense', 5000000, '2026-12-10', { category: oc })] }); return [fn2Plans(FINP, FINX.ops, _finMonth(), finToday())[0].left, fn2Cats(FINX, FINP, _finMonth(), finToday()).length]; }; return [g(null, null), g('аренда', 'Аренда'), g('Аренда', 'Аренда')]; });
  eq('расход без статьи план без статьи не закрывает', R11[0][0], 5000000);
  eq('«аренда» и «Аренда» — закрыт, строка одна', R11[1], [0, 1]);
  eq('та же статья — закрыт', R11[2], [0, 1]);

  console.log('[12]–[14] KPI, приход');
  const R12 = await page.evaluate(() => { const o = {}; zS({ env: [{ id: 'e', name: 'Обучение', kind: 'keep', pct: 10, created_at: '2026-10-01T06:00:00Z' }], mon: [{ id: 'm', period: '2026-11-01', closed_at: '2026-12-01T06:00:00Z', distributed: { v: 2, base: 10000000, given: 1000000, rows: [{ env: 'e', kind: 'keep', amount: 1000000 }] } }],
      ops: [zO('income', 10000000, '2026-12-03'), zO('expense', 2000000, '2026-12-04', { category: 'Аренда' }), zO('expense', 800000, '2026-12-05', { category: 'Обучение' })] });
    const k = fkCalc(FK_ROW, '2026-12-01', '2026-12-31'); o.kpi = [k.fin_got, k.fin_spent, k.fin_profit, k.fin_margin];
    zS({ ops: [zO('income', 10000000, '2026-12-03', { project_id: 'a' }), zO('income', 5000000, '2026-12-04')] }); o.noP = zQ(zV('in'), '[data-k=got]');
    zS({ plans: [zP('in', 'Первая', 5000000, { project_id: 'a', day_of_month: 10, created_at: '2026-12-01T06:00:00Z' }), zP('in', 'Вторая', 7000000, { project_id: 'a', day_of_month: 25, created_at: '2026-12-01T06:00:00Z' })] }); o.wait = zQ(zV('in'), '[data-k=wait]'); return o; });
  eq('KPI агентства = дашборд: 10, 2, 8 и 80%', R12.kpi, [10000000, 2000000, 8000000, 80]);
  ok('оплата без проекта названа', /10 000 000/.test(R12.noP) && /ещё 5 млн без проекта/.test(R12.noP), R12.noP);
  ok('с просрочкой 5, в срок 7', /в срок 7 млн/.test(R12.wait) && /с просрочкой 5 млн/.test(R12.wait), R12.wait);

  console.log('[15]–[19] ввод, журнал, проценты');
  const R15 = await page.evaluate(async () => { const o = {}; o.env = ['500.000', '1.500.000', '500 000', '-5'].map(v => { const r = fn2EnvRow({ name: 'x', kind: 'keep', mode: 'fixed', value: v }, 0); return r.row ? r.row.fixed : 'err'; });
    zS({}); const sv = []; window.tFinSaveOwner = async r => { sv.push(r.share_pct); }; for (const v of ['50%', '33,33 %', 'пол']) { finOwnerEdit(''); document.getElementById('fnx-w-nm').value = 'Мираншах'; document.getElementById('fnx-w-pc').value = v; finOwnerSave(''); await zSleep(10); } finClose(); o.own = sv;
    const st = []; window.tFinSaveSettings = async r => { st.push(r.reserve_target_months); }; for (const v of ['4,5', 'три']) { finResCfg(); document.getElementById('fnx-rs-tm').value = v; finResCfgSave(); await zSleep(10); } finClose(); o.res = st;
    zS({ ops: [zO('expense', 100, '2026-12-04'), zO('expense', 200, '2026-12-04', { category: 'Аренда' }), zO('loan_repay', 300, '2026-12-04', { interest: 50 })] });
    window._FINCAT = ['Без категории', 'Проценты по займам']; const log = i => { finCatOpen(i); const r = _fnvLogOps().map(x => x.amount); finClose(); return r; }; o.log = [log(0), log(1)]; FIN_LOG.q = '';
    o.pct = [finPct100([1, 1, 1]), finPct100([2, 1]), finPct100([]), finPct100([0, 0]), fn2Conc([{ id: 1, profit: 1 }, { id: 2, profit: 1 }, { id: 3, profit: 1 }]).rows.map(r => r.pct)];
    o.sh = [999950000, 999999, 9999999, 2250000, 400000].map(fnvMln);
    zS({ ops: [zO('income', 9000000, '2026-12-04')], own: [1, 2, 3].map(i => ({ id: 'w' + i, name: 'Партнёр ' + i, share_pct: 33.33 })) }); o.warn = zQ(zV('dist'), '.fnv-owners .fnv-warn'); return o; });
  eq('фиксированная сумма понимает точки', R15.env, [500000, 1500000, 500000, 'err']);
  eq('доля «50%» — 50, «пол» не сохраняется', R15.own, [50, 33.33]);
  eq('цель резерва «три» не сохраняется нулём', R15.res, [4.5]);
  eq('«Без категории» и «Проценты по займам» — свои операции', R15.log, [[100], [300]]);
  eq('доли в сумме 100', R15.pct, [[34, 33, 33], [67, 33], [], [0, 0], [34, 33, 33]]);
  eq('сокращения сумм', R15.sh, ['1 млрд', '1 млн', '10 млн', '2,3 млн', '400 тыс']);
  eq('33,33 × 3 — без предупреждения', R15.warn, '');

  const R20 = await page.evaluate(async () => { const o = {}, mon = b => [{ id: 'm', period: '2026-12-01', closed_at: '2026-12-14T06:00:00Z', distributed: { v: 2, base: b, given: 0, rows: [] } }], w = () => (zQ(zV('dist'), '.fnv-dhead .fnv-warn').match(/Причина: [^.]*/) || [''])[0], inc = zO('income', 10000000, '2026-12-03'), loan = zO('loan_repay', 1200000, '2026-12-05', { interest: 200000 }), adv = [zO('prepay', 9000000, '2026-12-02', { project_id: 'a' }), zO('refund_out', 3000000, '2026-12-06', { project_id: 'a' })];
    zS({ mon: mon(10000000), ops: [inc, loan] }); o.int = w(); zS({ mon: mon(7000000), ops: [inc].concat(adv) }); o.back = w(); zS({ mon: mon(7000000), ops: [inc, loan].concat(adv) }); o.both = w(); zS({ mon: mon(9000000), ops: [inc, loan] }); o.other = w();
    zS({ ops: [inc, zO('prepay', 9000000, '2026-12-02', { project_id: 'a' }), zO('refund_out', 9000000, '2026-12-20', { project_id: 'a' }), zO('refund_out', 1000000, '2026-12-21', { project_id: 'b' })] }); o.fut = fn2DistAhead(FINX, _finMonth()).out;
    zS({ ops: [zO('expense', 500000, '2026-12-03', { category: 'Проценты по займам' })] }); FIN_LOG.q = 'Проценты по займам'; o.log = _fnvLogOps().length; FIN_LOG.q = '';
    const sv = []; window.tFinSaveOp = async r => { sv.push(r); }; finRecOpen('B'); for (const v of ['−', '']) { document.getElementById('fnx-rc-am').value = v; document.getElementById('fnx-rc-nt').value = 'x'; finRecSave(); } o.rec = sv.length; finClose(); return o; });
  eq('причина «пересчитайте» названа, когда сходится до сума', [R20.int, R20.back, R20.both, R20.other], ['Причина: проценты по займу теперь входят в расход месяца: 200 000', 'Причина: возврат аванса больше не уменьшает прибыль: 3 000 000', 'Причина: проценты по займу теперь входят в расход месяца: 200 000; возврат аванса больше не уменьшает прибыль: 3 000 000', '']);
  eq('будущий возврат аванса прибыль не ждёт, обычный — ждёт', R20.fut, 1000000);
  eq('своя статья «Проценты по займам» открывает свои расходы', R20.log, 1);
  eq('пустое «По факту» — не ноль', R20.rec, 0);

  const R17 = await page.evaluate(async () => { const src = String(window.tLoadFin); return /from\('fin_ops'\)[^;]*order\('op_date'[^;]*order\('id'\)[^;]*range/.test(src); });
  ok('журнал читается страницами по дате и номеру', R17);

  ok('страница работала без ошибок', errs.length === 0, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log(String(e).slice(0, 600)); process.exit(1); });
