/* probe_counts — счётчики считают по местным суткам и по одним правилам.

   Часы браузера — Ташкент (+5), время — ночь на 1 декабря 2026, 02:30: в Гринвиче ещё 30 ноября, 21:30.
   Раньше дата бралась по Гринвичу: месяц начинался последним днём прошлого, а «сегодня» до пяти утра было вчера.
   На бумаге:
   период KPI «Декабрь 2026» — 2026-12-01 … 2026-12-31; снимок финансов за декабрь — 2026-12-01, первая точка отсчёта — 2026-11-01;
   старый снимок «2026-11-30» — это декабрь (записан старым кодом), «2026-10-31» — ноябрь; свой период команды — 2026-11-01 … 2026-12-01;
   дедлайн цели «через неделю» — 2026-12-08; сутки 1 декабря — с 2026-11-30T19:00Z до 2026-12-01T19:00Z;
   часы проекта: 1500 записей по 60 с = 90 000 с (ответ базы — не больше 1000 строк за раз); запись 20 ч считается как 16 ч = 57 600 с, перерыв не считается;
   MRR: 10 + 20 млн по живым проектам; завершённый, архивный, закрытый и заблокированный — мимо. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
  await p.evaluate(() => {
    const R = Date, T = R.parse('2026-12-01T02:30:00+05:00');
    window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } };
    window.toast = () => {}; window.tMe = () => ({ id: 'u1', role: 'agency_owner', agency_id: 'AG', full_name: 'Нур-Ислам' });
  });
  /* подмена базы: запрос помнит условия, ответ — не больше 1000 строк, как у настоящей */
  await p.evaluate(() => { window.__q = []; window.__rows = {}; window.fakeSB = { from(t) { const q = { t, f: [], r: null }; window.__q.push(q);
    const o = new Proxy({}, { get: (_, k) => k === 'then' ? (res => { const all = window.__rows[t] || [], [a, z] = q.r || [0, 999], c = (q.f.find(f => f[0] === 'select') || [])[1]; if (window.__failAt && a >= window.__failAt) return res({ data: null, error: { message: 'Failed to fetch' } });
        res({ data: all.slice(a, Math.min(z + 1, a + 1000)).map(r => !c || c === '*' ? r : Object.fromEntries(c.split(',').filter(k => k in r).map(k => [k, r[k]]))), error: null }); })
      : (...a) => { if (k === 'range') q.r = a; else q.f.push([k, ...a]); return o; } }); return o; } }; });
  /* вошедший человек (ME) спрятан внутри скрипта кабинета: те же функции — с ним */
  await p.evaluate(() => { window.__as = f => new Function('ME', 'return ' + String(f))({ id: 'u1', role: 'agency_owner', agency_id: 'AG' }); });
  const run = f => p.evaluate(f).catch(e => String(e).slice(0, 200));

  console.log('[Д] даты — местные');
  const per = await run(async () => { let row = null; const was = window.kpiCreatePeriod; window.kpiCreatePeriod = async r => { row = r; return null; }; await kpiCreateDefaultPeriod(); window.kpiCreatePeriod = was; return row; });
  ok('период KPI «Декабрь 2026» — с 1 по 31 декабря', per.name === 'Декабрь 2026' && per.start_date === '2026-12-01' && per.end_date === '2026-12-31', per);
  const tm = await run(() => { _teamPeriod.from = null; _teamPeriod.to = null; const w = window.renderTeam; try { setTeamPeriod('custom'); } catch (_) {} return [_teamPeriod.from, _teamPeriod.to]; });
  ok('свой период команды до пяти утра — по сегодняшний день, а не по вчера', tm.join() === '2026-11-01,2026-12-01', tm);
  const wk = await run(() => { let v = null; const w = window._kpi3DPPick; window._kpi3DPPick = x => { v = x; }; _kpi3DPQuickJump('week'); window._kpi3DPPick = w; return v; });
  ok('дедлайн цели «через неделю» — 8 декабря', wk === '2026-12-08', wk);

  const src = await run(() => ['_kpi3NewPeriod', '_kpi3EnsurePeriodForDate', 'kpiOpenNewPeriodForm'].filter(k => /toISOString\(\)\.slice/.test(String(window[k]))));
  const np = await run(() => { _kpi3NewPeriod(); return document.querySelector('.kpi3-scrim').innerHTML.match(/2026-1[12]-\d\d|\d\d\.1[12]\.2026|\d{1,2} (?:ноя|дек)[а-я]*/g) || []; });
  ok('окно «Новый период» предлагает 1–31 декабря, а не 30 ноября – 30 декабря', !src.length && Array.isArray(np) && np.some(x => /^(2026-12-01|01\.12\.2026|1 дек)/.test(x)) && np.some(x => /31/.test(x)) && !np.some(x => /ноя|2026-11|\.11\./.test(x)), [np, src]);
  await p.evaluate(() => { document.querySelectorAll('.kpi3-scrim').forEach(x => x.remove()); });
  console.log('[С] месячные снимки');
  const snap = (rows) => p.evaluate(async (rows) => { const real = SB.from; SB.from = window.fakeSB.from; window.__q.length = 0; window.ME = { id: 'u1', role: 'agency_owner', agency_id: 'AG' };
    window.FINANCE = { ready: true, scoped: false, totalMrr: 30e6, totalCost: 5e6, profit: 25e6, marginPct: 83, paying: 2, totalHours: 10 };
    await tFinAutoSnapshot(rows); const u = window.__q.filter(q => q.t === 'fin_snapshots').map(q => q.f.find(f => f[0] === 'upsert')).filter(Boolean)[0]; SB.from = real; return u ? u[1].map(r => r.period) : []; }, rows).catch(e => String(e).slice(0, 200));
  ok('первый снимок — декабрь, точка отсчёта — ноябрь: оба первым числом', String(await snap([])) === '2026-12-01,2026-11-01', await snap([]));
  const same = { period: '2026-11-30', mrr: 30e6, cost: 5e6, clients: 2, updated_at: '2026-12-01T01:00:00Z' };
  ok('декабрьский снимок, записанный раньше как «30 ноября», узнаём — второй за тот же месяц не пишем', String(await snap([same])) === '', await snap([same]));
  const old = Object.assign({}, same, { mrr: 1 });
  ok('цифры изменились — обновляем ту же строку декабря, второй за месяц не появляется', String(await snap([old])) === '2026-11-30', await snap([old]));
  const nrr = await run(async () => { const real = SB.from; SB.from = window.fakeSB.from; window.__rows.fin_snapshots = [{ period: '2026-10-31', mrr: 20e6, updated_at: '2026-11-10T00:00:00Z' }, { period: '2026-11-30', mrr: 25e6, updated_at: '2026-12-01T00:00:00Z' }, { period: '2026-12-01', mrr: 30e6, updated_at: '2026-12-02T00:00:00Z' }];
    const r = await window.__as(kpiComputeNRR)('agency'); SB.from = real; return r; });
  ok('удержание выручки: ноябрь 20 млн → декабрь 30 млн = 150%, месяцев два, а не три', nrr.value === 150 && nrr.sample_size === 2, nrr);
  const has = await run(async () => { const real = SB.from; SB.from = window.fakeSB.from; window.__q.length = 0; await window.__as(_kpiHasSnapshotToday)('agency', null, 'mrr'); SB.from = real; const f = window.__q[0].f; return [f.find(x => x[0] === 'gte')[2], (f.find(x => x[0] === 'lt') || f.find(x => x[0] === 'lte'))[2]]; });
  ok('«сегодняшний снимок KPI» ищем в местных сутках', String(has) === '2026-11-30T19:00:00.000Z,2026-12-01T19:00:00.000Z', has);

  console.log('[Ч] часы проекта');
  const h = await run(async () => { const real = SB.from; SB.from = window.fakeSB.from; const out = {};
    window.__rows.time_logs = Array.from({ length: 1500 }, (_, i) => ({ id: i, seconds: 60, kind: 'work' })); out.many = await tProjectHours('p1', null, null);
    window.__rows.time_logs = [{ seconds: 72000, kind: 'work' }, { seconds: 3600, kind: 'break' }]; out.cap = await tProjectHours('p1', null, null);
    PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', status: 'active', mrr: 32e6, cost: 0 }]; out.ph = (await kpiComputeProfitHour('project', 'p1', '2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z')).value;
    window.__rows.time_logs = Array.from({ length: 2500 }, (_, i) => ({ id: i, seconds: 1440, kind: 'work' })); out.big = (await kpiComputeProfitHour('project', 'p1', '2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z')).value;
    window.__failAt = 1000; out.fail = (await kpiComputeProfitHour('project', 'p1', '2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z')).value; out.failT = await tLoadProjectToday('p1'); window.__failAt = 0;
    window.__rows.time_logs = [{ id: 1, seconds: 7200, kind: 'work' }]; PROJECTS[0].finance = { hlog: [{ date: '2026-11-30', h: 5 }, { date: '2026-12-01', h: 2 }] }; out.man = (await kpiComputeProfitHour('project', 'p1', '2026-11-30T19:00:00.000Z', '2026-12-31T18:59:59.000Z')).value; delete PROJECTS[0].finance;
    window.LIVE = true; let win = null; const w = window.tProjectHours; window.tProjectHours = async (a, f, t) => { win = [f, t]; return 0; }; window._FINPRJ = { pid: 'p1', p: PROJECTS[0], P: { from: '2026-12-01', to: '2026-12-31', label: '' }, r: {}, man: 0 }; try { _finProjHours(); } catch (_) {} window.tProjectHours = w; window._FINPRJ = null; window.LIVE = false; out.win = win; SB.from = real; return out; });
  ok('больше тысячи записей — считаем все: 90 000 с', h.many === 90000, h);
  ok('запись длиннее 16 ч — как 16 ч, перерыв — не работа: 57 600 с', h.cap === 57600, h);
  ok('прибыль за час — по тем же часам: 32 млн / 16 ч = 2 млн', h.ph === 2000000, h.ph);
  ok('2 500 одинаковых помидоров по 24 минуты — 1 000 ч: 32 млн / 1 000 = 32 000 в час', h.big === 32000, h.big);
  ok('вторая тысяча не загрузилась — прочерк, а не число по первой', h.fail === null && h.failT === null, [h.fail, h.failT]);
  ok('ручные часы — по местному дню: 30 ноября в декабрь не попадает, 32 млн / (2 + 2) = 8 млн', h.man === 8000000, h.man);
  ok('часы за декабрь — с местной полуночи 1-го до конца 31-го', h.win && h.win.join() === '2026-11-30T19:00:00.000Z,2026-12-31T18:59:59.999Z', h.win);

  console.log('[М] один ответ на всех экранах');
  const mrr = await run(async () => { PROJECTS = [['active', 10], ['hold', 20], ['done', 1], ['archived', 2], ['closed', 4], ['blocked', 8]].map(([status, m], i) => ({ id: 'p' + i, name: 'DTR SYSTEM', status, mrr: m * 1e6, cost: 0 })); window.FINANCE = { };
    return [(await kpiComputeMRR('agency')).value, (await kpiComputeMarginPct('agency')).sample_size, (await kpiComputeConcentration('agency')).sample_size]; });
  ok('MRR в KPI — как в «Финансах»: архивные и закрытые проекты мимо, 30 млн по двум', String(mrr) === '30000000,2,2', mrr);
  const team = await run(() => { TEAM = [{ _id: 'u2', name: 'Мираншах', role: 'member' }]; window._teamRaw = { tasks: ['wait', 'active', 'review', 'done'].map((status, i) => ({ id: 't' + i, status, assignee_id: 'u2' })), hist: [], taskHist: [] }; const A = computeTeamMetrics(); const a = A.agg || A; return a.openNow; });
  const lbl = await run(() => String(renderTeam));
  ok('«Команда»: три незакрытые задачи подписаны «открыто», а не «в работе»', team === 3 && /openNow\} открыт/.test(lbl) && !/openNow\} в работе/.test(lbl), [team]);
  /* 1 декабря, 02:30: срок сегодня в 01:00 прошёл, в 05:00 — нет, без времени — до конца дня, вчера — прошёл → просрочено 2 */
  const due = await run(() => { const T = [['2026-12-01', '01:00'], ['2026-12-01', '05:00'], ['2026-12-01', null], ['2026-11-30', null], ['2026-12-02', '01:00'], [null, null]].map(([due_date, due_time], i) => ({ id: 'd' + i, due_date, due_time, status: 'active' }));
    OP.nowOverride = new Date().toISOString(); const n = f => T.filter(f).length;
    return [n(t => opDueKey(t) === 'over'), n(t => _pkDueBucket(t) === 'overdue'), n(t => dlBucket(t.due_date, t.status, t.due_time) === 'overdue'), n(t => ovOverMoment(t.status, t.due_date, t.due_time, Date.now())), n(t => { const d = plDeadline(t); return !!d && d < new Date(); })]; });
  ok('«Просрочено» — 2 везде: доска Планёрки, фильтр доски проекта, «Дедлайны» и меню, «Сводка», статистика', String(due) === '2,2,2,2,2', due);
  const say = await run(() => [opDueText({ due_date: '2026-12-01', due_time: '01:00', status: 'active' }), opDueText({ due_date: '2026-12-01', due_time: '05:00', status: 'active' }), _pkDueBucket({ due_date: '2026-11-20', status: 'done' })]);
  ok('подпись: «просрочено · сегодня в 01:00», «сегодня · 05:00»; сделанная с прошлым сроком — не «Позже»', String(say) === 'просрочено · сегодня в 01:00,сегодня · 05:00,past', say);
  /* запись ещё идёт (ожидаемое «сделано» наложено поверх), а просроченная задача в памяти открыта: доска не должна рисоваться каждую секунду */
  const rp = await run(() => { OP.loaded = true; OP.cols = [{ id: 'c1', name: 'Inbox', status: 'wait', idx: 0 }, { id: 'c5', name: 'Готово', status: 'done', idx: 1 }]; OP.tasks = [{ id: 'w1', title: 'Задача', status: 'wait', board_column_id: 'c1', due_date: '2026-11-20', assignees: ['u1'], assignee_id: 'u1', subtasks: [] }]; OP.want = { w1: { status: 'done', board_column_id: 'c5' } };
    const h = document.createElement('div'); opRenderInto(h); return [OP.overN, opOverN()]; });
  ok('пока запись идёт, доска Планёрки не перерисовывается каждую секунду', Array.isArray(rp) && rp[0] === rp[1], rp);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})();
