/* probe_fnteam — время команды в P&L проектов: зарплата раскладывается по часам таймера.

   Правила (согласовано с владельцем 2026-12-13):
     — оплата работы = расход, где в «Кому» выбран сотрудник (member_id), а проект не указан;
     — зарплату платят за прошлый месяц: выплата в марте — за февраль, раскладывается по февральским часам;
     — месяц часа — по часам Ташкента (started_at);
     — выплаты за месяц ещё нет, а следующий месяц не кончился — оценка по последней выплате человеку, «≈»;
     — выплата без часов — «не разложено» (остаётся общим расходом агентства);
     — часы без выплаты — только часы;
     — сумма по проектам + не разложено = выплаченное: зарплата переносится, а не добавляется.

   Посчитано на бумаге. Февраль 2025, смотрим 10 апреля (март закончился — всё точно).
     часы за февраль: Инженер — A 30 ч, B 10 ч; Пиарщик — B 20 ч; Сценарист — A 5 ч;
       не февраль: Инженер A 50 ч 10 марта; Пиарщик A 7 ч 2025-02-28T20:00Z = 1 марта 01:00 по Ташкенту.
     выплаты в марте без проекта: Инженер 4 000 000, Пиарщик 3 000 000, Оценщик 1 000 000 (часов нет);
       не зарплата: Инженеру 500 000 с проектом A (прямой расход проекта); отменённая Пиарщику 9 000 000;
       не за февраль: Инженеру 2 000 000 в феврале (это за январь).
     Инженер: 4 000 000 × 30/40 = 3 000 000 на A, × 10/40 = 1 000 000 на B.
     Пиарщик: 3 000 000 × 20/20 = 3 000 000 на B.
     A: 35 ч, 3 000 000; B: 30 ч, 4 000 000. Не разложено: Оценщик 1 000 000. Часы без выплаты: Сценарист 5 ч.
     Проверка: 3 000 000 + 4 000 000 + 1 000 000 = 8 000 000 = выплачено в марте.
   Округление: 1 000 000 на три проекта по часу — 333 334 + 333 333 + 333 333 = 1 000 000.
   Оценка: март 2025, смотрим 20 марта (апрель не наступил, выплат в апреле нет). Мартовские часы на A:
     Инженер 50 ч и Пиарщик 7 ч (его отрезок 28 февраля 20:00 UTC — это уже 1 марта в Ташкенте) = 57 ч.
     Последние выплаты (в марте, за февраль): Инженер 4 000 000, Пиарщик 3 000 000 → A ≈ 7 000 000.
   Перерыв (kind='break') с проектом — не работа: в часы не идёт. Расход сотруднику с датой позже «сегодня» —
     ещё не выплачен: месяц остаётся оценкой. 100 ч на A и 2 минуты на B при 10 000 000: B = ⌊10 000 000·120/360 120⌋
     = 3 332 (остаток 0,22), A = 9 996 667 + 1 (остаток 0,78 больше) = 9 996 668; B в часах — 0, но в деньгах не ноль.
   Экран, P&L за февраль: выручка A 5 000 000 → прибыль 5 000 000 − 3 000 000 = 2 000 000, маржа 40%;
     B 3 000 000, команда 4 000 000 → прибыль −1 000 000, маржа −33% (−1/3 = −33,3).
     Концентрация на дашборде — по прибыли с командой: только A, 100%.
     Звукорежиссёр: 2 минуты на Cosmo (денег у проекта нет), выплата 1 000 000 → Cosmo: команда 1 000 000, «< 0,1 ч»,
     прибыль −1 000 000 — строка видна, хотя в часах это 0. */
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
    const h = n => n * 3600;
    const logs = [
      { member_id: 'i', project_id: 'A', seconds: h(30), started_at: '2025-02-10T05:00:00Z' },
      { member_id: 'i', project_id: 'B', seconds: h(10), started_at: '2025-02-11T05:00:00Z' },
      { member_id: 'p', project_id: 'B', seconds: h(20), started_at: '2025-02-12T05:00:00Z' },
      { member_id: 's', project_id: 'A', seconds: h(5), started_at: '2025-02-13T05:00:00Z' },
      { member_id: 'i', project_id: 'A', seconds: h(50), started_at: '2025-03-10T05:00:00Z' },
      { member_id: 'p', project_id: 'A', seconds: h(7), started_at: '2025-02-28T20:00:00Z' } ];
    const ops = [
      { id: '1', op_date: '2025-03-05', kind: 'expense', amount: 4000000, member_id: 'i', account_id: 'K', category: 'Зарплаты' },
      { id: '2', op_date: '2025-03-05', kind: 'expense', amount: 3000000, member_id: 'p', account_id: 'K', category: 'Зарплаты' },
      { id: '3', op_date: '2025-03-06', kind: 'expense', amount: 1000000, member_id: 'o', account_id: 'K', category: 'Зарплаты' },
      { id: '4', op_date: '2025-03-07', kind: 'expense', amount: 500000, member_id: 'i', project_id: 'A', account_id: 'K', category: 'Съёмка' },
      { id: '5', op_date: '2025-03-08', kind: 'expense', amount: 9000000, member_id: 'p', account_id: 'K', voided_at: '2025-03-09' },
      { id: '6', op_date: '2025-02-05', kind: 'expense', amount: 2000000, member_id: 'i', account_id: 'K', category: 'Зарплаты' } ];
    const F = { from: '2025-02-01', to: '2025-02-28', ym: '2025-02' }, M = { from: '2025-03-01', to: '2025-03-31', ym: '2025-03' };
    const out = {};
    const T = fn2Team(ops, logs, F, '2025-04-10');
    out.A = T.byProject.A; out.B = T.byProject.B; out.un = T.unalloc; out.est = T.est;
    out.noPay = T.noPay.map(x => x.id + ':' + x.hours).join(',');
    out.unWho = T.unallocWho.map(x => x.id + ':' + x.pay).join(',');
    out.sum = Object.keys(T.byProject).reduce((s, k) => s + T.byProject[k].cost, 0) + T.unalloc;
    const T3 = fn2Team([{ id: 'r', op_date: '2025-03-05', kind: 'expense', amount: 1000000, member_id: 'r', account_id: 'K' }],
      ['x', 'y', 'z'].map(p => ({ member_id: 'r', project_id: p, seconds: h(1), started_at: '2025-02-10T05:00:00Z' })), F, '2025-04-10');
    out.round = ['x', 'y', 'z'].map(p => T3.byProject[p].cost);
    const TB = fn2Team(ops, logs.concat([{ member_id: 'i', project_id: 'A', seconds: h(8), started_at: '2025-02-14T05:00:00Z', kind: 'break' }]), F, '2025-04-10');
    out.brk = TB.byProject.A.hours;
    const TF = fn2Team([{ id: 'f', op_date: '2025-03-25', kind: 'expense', amount: 4000000, member_id: 'i', account_id: 'K' }],
      [{ member_id: 'i', project_id: 'A', seconds: h(10), started_at: '2025-02-10T05:00:00Z' }], F, '2025-03-20');
    out.fut = { est: TF.est, cost: (TF.byProject.A || {}).cost };
    const TS = fn2Team([{ id: 's', op_date: '2025-03-05', kind: 'expense', amount: 10000000, member_id: 'i', account_id: 'K' }],
      [{ member_id: 'i', project_id: 'A', seconds: h(100), started_at: '2025-02-10T05:00:00Z' },
       { member_id: 'i', project_id: 'B', seconds: 120, started_at: '2025-02-11T05:00:00Z' }], F, '2025-04-10');
    out.short = { a: TS.byProject.A.cost, b: TS.byProject.B.cost, bh: TS.byProject.B.hours,
      row: fn2WithTeam([], TS, [{ id: 'B', name: 'B' }, { id: 'A', name: 'A' }]).filter(r => r.id === 'B').map(r => r.team + ':' + r.teamSec)[0],
      alien: fn2WithTeam([], TS, [{ id: 'A', name: 'A' }]).map(r => r.id).join(',') };
    const TE = fn2Team(ops, logs, M, '2025-03-20');
    out.E = TE.byProject.A; out.Eest = TE.est;
    return out;
  });
  console.log('[T] раскладка зарплаты по часам');
  ok('проект A: 35 часов, команда 3 000 000 (Инженер 30 из 40 часов от 4 000 000; Сценарист без выплаты)',
    R.A && R.A.hours === 35 && R.A.cost === 3000000 && !R.A.est, R.A);
  ok('проект B: 30 часов, команда 4 000 000 (Инженер 1 000 000 + Пиарщик 3 000 000)', R.B && R.B.hours === 30 && R.B.cost === 4000000, R.B);
  ok('выплата без часов не разложена: Оценщик 1 000 000', R.un === 1000000 && R.unWho === 'o:1000000', [R.un, R.unWho]);
  ok('часы без выплаты: Сценарист 5 ч', R.noPay === 's:5', R.noPay);
  ok('по проектам + не разложено = выплачено в марте: 8 000 000 — зарплата переносится, а не добавляется', R.sum === 8000000, R.sum);
  ok('март закончился — цифры точные, без «≈»', R.est === false, R.est);
  ok('1 000 000 на три проекта по часу: 333 334 + 333 333 + 333 333, ровно миллион', R.round.join(',') === '333334,333333,333333', R.round);
  ok('текущий март: выплаты за него ещё нет — оценка по последним выплатам, A ≈ 7 000 000 за 57 ч (Пиарщик 1 марта по Ташкенту)',
    R.E && R.E.hours === 57 && R.E.cost === 7000000 && R.E.est === true && R.Eest === true, [R.E, R.Eest]);

  ok('перерыв с проектом не входит в часы: A по-прежнему 35 ч', R.brk === 35, R.brk);
  ok('расход сотруднику с датой позже сегодняшней ещё не выплачен — по нему не раскладываем',
    R.fut.cost === undefined || R.fut.cost === 0, R.fut);
  ok('2 минуты на B при 100 ч на A: B — 3 332 (в часах 0, в деньгах не ноль), A — 9 996 668; строка B не теряется',
    R.short.a === 9996668 && R.short.b === 3332 && R.short.bh === 0 && R.short.row === '3332:120', R.short);
  ok('часы чужого проекта (не из списка проектов агентства) строку не создают', R.short.alien === 'A', R.short.alien);

  console.log('[U] экран');
  await page.evaluate(() => {
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    PROJECTS.length = 0;
    PROJECTS.push({ id: 'A', name: 'APOLO', mrr: 0, status: 'active' }, { id: 'B', name: '<b id="xb">Artel</b>', mrr: 0, status: 'active' },
      { id: 'C', name: 'Cosmo', mrr: 0, status: 'active' });
    TEAM.length = 0; TEAM.push({ _id: 'i', name: 'Инженер' }, { _id: 'p', name: 'Пиарщик' }, { _id: 's', name: '<i id="xs">Сценарист</i>' }, { _id: 'o', name: 'Оценщик' }, { _id: 'z', name: 'Звукорежиссёр' });
    const z = v => String(v).padStart(2, '0'), n = new Date();
    const ym = k => { const d = new Date(n.getFullYear(), n.getMonth() + k, 1); return d.getFullYear() + '-' + z(d.getMonth() + 1); };
    const prev = ym(-1), cur = ym(0);
    window._FINOFF = -1; window._FN2TAB = 'pl';
    window.FINX = { ready: true, accounts: [{ id: 'K', name: 'Карта', kind: 'card', opening_balance: 0, sort: 1 }], ops: [
      { id: 'a', op_date: prev + '-03', kind: 'income', amount: 5000000, account_id: 'K', project_id: 'A' },
      { id: 'b', op_date: prev + '-04', kind: 'income', amount: 3000000, account_id: 'K', project_id: 'B' },
      { id: 'c', op_date: cur + '-01', kind: 'expense', amount: 4000000, account_id: 'K', member_id: 'i' },
      { id: 'd', op_date: cur + '-01', kind: 'expense', amount: 3000000, account_id: 'K', member_id: 'p' },
      { id: 'e', op_date: cur + '-01', kind: 'expense', amount: 1000000, account_id: 'K', member_id: 'o' },
      { id: 'f', op_date: cur + '-01', kind: 'expense', amount: 1000000, account_id: 'K', member_id: 'z' } ] };
    window.FINP = []; window.FINO = []; window.FINS = {}; window.FINM = [];
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    const h = k => k * 3600;
    // дверь наружу — клиент Supabase: отдаём часы за прошлый месяц и запоминаем запросы
    window.__tl = { calls: [], error: null, rows: [
      { member_id: 'i', project_id: 'A', seconds: h(30), started_at: prev + '-10T05:00:00Z', kind: 'work' },
      { member_id: 'i', project_id: 'B', seconds: h(10), started_at: prev + '-11T05:00:00Z', kind: 'work' },
      { member_id: 'p', project_id: 'B', seconds: h(20), started_at: prev + '-12T05:00:00Z', kind: 'work' },
      { member_id: 's', project_id: 'A', seconds: h(5), started_at: prev + '-13T05:00:00Z', kind: 'work' },
      { member_id: 'z', project_id: 'C', seconds: 120, started_at: prev + '-14T05:00:00Z', kind: 'work' } ] };
    window.SB = { from: t => { const q = { t }; const b = {
      select: x => { q.sel = x; return b; }, in: (c, v) => { q.inCol = c; q.in = v.slice(); return b; },
      gte: (c, v) => { q.gte = v; return b; }, lt: (c, v) => { q.lt = v; return b; }, order: () => b, eq: () => b,
      range: async () => { window.__tl.calls.push(q); return window.__tl.error ? { data: null, error: window.__tl.error } : { data: window.__tl.rows, error: null }; } }; return b; } };
    // раздел «Финансы» открыт так же, как в кабинете: подсвечен его пункт меню
    document.getElementById('app-ag').classList.add('on');
    document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.toggle('on', n.dataset.m === 'finance'));
    renderFinance();
    window.__wait = (document.getElementById('content-ag').textContent.indexOf('…') >= 0);
  });
  await page.waitForTimeout(300);
  const U = await page.evaluate(() => {
    const r = document.getElementById('content-ag');
    // новый вид (docs/design/finance-redesign.md 3.3): строка — [проект, выручка, прямые, команда, прибыль, маржа]
    const head = Array.from(r.querySelectorAll('.fnv-plt thead th')).map(e => e.textContent).join('|');
    const rows = Array.from(r.querySelectorAll('.fnv-plt tbody tr[data-n]')).map(tr => { const c = tr.children;
      const l = (i, k) => { const x = c[i] && c[i].querySelector('.fnv-c2'); return x ? x.children[k].textContent.trim() : ''; };
      const sp = c[2] ? Array.from(c[2].querySelectorAll('.fnv-sp > span')).map(e => e.textContent.trim()) : [];
      return [(tr.querySelector('.fnv-pn') || {}).textContent || '', l(1, 0), (sp[0] || '').replace(/^прямые\s*/, ''), (sp[1] || '').replace(/^команда\s*/, ''), l(3, 0).replace(/^\+/, ''), l(3, 1)]; });
    const note = (r.querySelector('.fnv-plteam') || {}).textContent || '';
    const xss = r.querySelectorAll('#xb, #xs').length;
    window._FN2TAB = 'dash'; renderFinance();
    const conc = Array.from(r.querySelectorAll('.fn2-cr')).map(e => e.textContent);
    const q = window.__tl.calls[0] || {}, d = new Date(); const want = new Date(d.getFullYear(), d.getMonth() - 1, 1).toISOString();
    const req = { n: window.__tl.calls.length, t: q.t, kind: /kind/.test(q.sel || ''), in: (q.in || []).join(','), inCol: q.inCol, gte: q.gte === want, lt: q.lt === new Date(d.getFullYear(), d.getMonth(), 1).toISOString() };
    return { head, rows, note, xss, conc, req, wait: window.__wait };
  });
  ok('пока часы грузятся — «…» вместо команды и прибыли', U.wait === true, U.wait);
  ok('часы запрашиваются из time_logs за месяц по Ташкенту, только по проектам агентства, с видом отрезка — один раз',
    U.req.n === 1 && U.req.t === 'time_logs' && U.req.kind && U.req.inCol === 'project_id' && U.req.in === 'A,B,C' && U.req.gte && U.req.lt, U.req);
  ok('P&L: колонки Проект · Выручка · Затраты (прямые и команда) · Прибыль и маржа · разбор', U.head === 'Проект|Выручка|Затраты|Прибыль и маржа|Разбор', U.head);
  const ra = U.rows.find(r => r[0] === 'APOLO') || [], rb = U.rows.find(r => /Artel/.test(r[0])) || [];
  const nn = s => String(s || '').replace(/\s/g, '');
  ok('APOLO: выручка 5 000 000, команда 3 000 000 · 35 ч, прибыль 2 000 000, маржа 40%',
    nn(ra[1]) === '5000000' && /^3000000/.test(nn(ra[3])) && /35ч/.test(nn(ra[3])) && nn(ra[4]) === '2000000' && nn(ra[5]) === '40%', ra);
  ok('Artel: команда 4 000 000 съедает выручку 3 000 000 — прибыль −1 000 000, маржа −33%',
    /^4000000/.test(nn(rb[3])) && nn(rb[4]) === '−1000000' && nn(rb[5]) === '−33%', rb);
  ok('под таблицей: «выплаченная в <месяце>», не разложено 1 000 000 (Оценщик, нет часов) и часы без выплаты (Сценарист 5 ч)',
    /выплаченная в [а-яё]+е и разложенная/.test(U.note) && /не разложено/i.test(U.note) && /1 000 000/.test(U.note) && /Оценщик/.test(U.note) && /Сценарист/.test(U.note) && /5 ч/.test(U.note), U.note);
  const rc = U.rows.find(r => r[0] === 'Cosmo') || [];
  ok('проект, где работали 2 минуты, а денег нет, — в P&L: команда 1 000 000 · < 0,1 ч, прибыль −1 000 000',
    /^1000000/.test(nn(rc[3])) && /<0,1ч/.test(nn(rc[3])) && nn(rc[4]) === '−1000000', rc);
  ok('имена проектов и людей с разметкой — текстом', U.xss === 0, U.xss);
  ok('концентрация прибыли — с учётом команды: Artel в минусе выпадает, APOLO 100%', U.conc.length === 1 && /APOLO/.test(U.conc[0]) && /100%/.test(U.conc[0]), U.conc);

  const E = await page.evaluate(async () => {
    window.__me = Object.assign({}, window.__me, { agency_id: 'AG2' }); window.__tl.error = { message: 'нет доступа' };
    window._FINOFF = -1; window._FN2TAB = 'pl'; renderFinance(); await new Promise(z => setTimeout(z, 300));
    const r = document.getElementById('content-ag'), note = (r.querySelector('.fnv-plteam') || {}).textContent || '';
    const err = /не загрузились/.test(note) && !/не разложено/i.test(note);
    window.__tl.error = null; const n0 = window.__tl.calls.length;
    window.__me = { id: 'u5', role: 'member', agency_id: 'AG3', agencyModules: { finance: true }, permissions: { projects: { view: true } } };
    renderFinance(); await new Promise(z => setTimeout(z, 200));
    const noFin = window.__tl.calls.length === n0;
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window._FINOFF = 0; document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.remove('on'));
    return { err, note, noFin };
  });
  ok('часы не загрузились — так и написано, а не «нет часов» и не «не разложено»', E.err, E.note);
  ok('сотрудник без права на финансы — запроса часов нет', E.noFin, E);
  const PP = await page.evaluate(async () => {
    window.FINP = [{ id: 'pl1', flow: 'out', title: 'Зарплата Пиарщика', amount: 3000000, every: 'month', day_of_month: 5, category: 'Зарплаты', member_id: 'p', counterparty: 'Пиарщик', account_id: 'K' },
                   { id: 'pl2', flow: 'out', title: 'Зарплата Инженера', amount: 4000000, every: 'month', day_of_month: 5, category: 'Зарплаты', counterparty: 'инженер ', account_id: 'K' }];
    const per = _finMonthOff(0).from, out = {};
    finPayPlan('pl1', per); await new Promise(z => setTimeout(z, 200)); out.a = (document.getElementById('fnx-o-cp-mid') || {}).value; finClose();
    finPayPlan('pl2', per); await new Promise(z => setTimeout(z, 200)); out.b = (document.getElementById('fnx-o-cp-mid') || {}).value; finClose();
    return out; });
  ok('зарплата по регулярному платежу записывается с сотрудником: из плана (Пиарщик) и по имени (Инженер) — и попадёт в «Команду»',
    PP.a === 'p' && PP.b === 'i', PP);

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
