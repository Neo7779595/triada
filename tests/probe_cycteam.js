/* probe_cycteam — числа «Циклов» и «Команды» после аудита 30.12.2026.
   Демо-кабинет (/?demo): база в памяти вкладки. Свои строки кладём в неё, загрузчики — настоящие.
   Ожидания посчитаны на бумаге рядом с каждой проверкой. Люди — по номеру в команде, имён нет. */
const { chromium } = require('playwright'); let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 700) : '')); } };
const SETUP = () => {
  const DB = DEMO_DB, H = 36e5, D = 24 * H, N = Date.now(), iso = t => new Date(t).toISOString(), live = DB.projects.filter(x => x.status === 'active'); let q = 0;
  const Q = window.Q = { H, D, N, A: live[0].id, B: live[1].id, M: TEAM.map(x => x._id), day: t => plDayKey(new Date(t)), iso };
  Q.wipe = () => { ['stage_history', 'project_stages', 'project_tasks', 'task_history', 'time_logs', 'task_approvals', 'project_cycles'].forEach(t => { (DB[t] = DB[t] || []).length = 0; }); };
  Q.st = (id, name, x) => DB.project_stages.push(Object.assign({ id, project_id: Q.A, name, status: 'active', due_date: null, due_time: null, assignee_id: null, assignees: [], created_at: iso(N - 90 * D) }, x));
  Q.sh = (id, name, o, n, t) => DB.stage_history.push({ id: 'h' + (++q), stage_id: id, project_id: Q.A, stage_name: name, old_status: o, new_status: n, changed_by: Q.M[0], created_at: iso(t) });
  Q.tk = (id, x) => DB.project_tasks.push(Object.assign({ id, project_id: Q.A, stage_id: null, title: 'Задача ' + id, status: 'done', assignee_id: Q.M[0], assignees: [], due_date: null, due_time: null, time_spent: 0, timer_started: null, timer_plan_sec: null, review_spent: 0, review_started: null, review_by: null, review_kind: null, completed_at: null, created_at: iso(N - 60 * D), difficulty: null, priority: null }, x));
  Q.th = (id, o, n, t) => DB.task_history.push({ id: 't' + (++q), task_id: id, project_id: Q.A, task_title: id, old_status: o, new_status: n, changed_by: Q.M[0], created_at: iso(t) });
  Q.T = s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; };
  Q.cyc = async () => { CYN.old = true; await tLoadCycles(); agNav('cycles'); renderCycles(); };
  Q.team = async tab => { await tLoadTeam(true); _teamPeriod = { key: '30d', days: 30, from: null, to: null }; _teamFilter = { dept: 'all', sort: 'tpi', q: '' }; teamTab = tab || 'employees'; TMK.v = 'map'; TMK.id = ''; agNav('team'); renderTeam(); return computeTeamMetrics(); };
  Q.row = () => computeTeamMetrics().rows.find(r => r.m._id === Q.M[0]);
};
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent', reducedMotion: 'reduce' }), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.goto('http://127.0.0.1:8897/?demo=full', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof PROJECTS !== 'undefined' && PROJECTS.length > 5 && window._teamRaw && window._aggLoaded, null, { timeout: 60000 }); await p.waitForTimeout(800); await p.evaluate(SETUP);

  console.log('[1] продление договора, сбросившее два этапа');
  /* Бриф 2 дня, продление 30 дней назад, снова 2 дня; Съёмка до продления шла 28 дней и не закрыта, после — 3 дня. Последний период: 2 + 3 = 5 дней */
  const A = await p.evaluate(async () => { const { D, N, sh, st, wipe } = Q, one = cuts => { wipe(); [['s1', 'Бриф'], ['s2', 'Съёмка'], ['s3', 'Отчёт']].forEach(x => st(x[0], x[1], { assignee_id: Q.M[0] }));
    sh('s1', 'Бриф', 'wait', 'active', N - 60 * D); sh('s1', 'Бриф', 'active', 'done', N - 58 * D); sh('s2', 'Съёмка', 'wait', 'active', N - 58 * D);
    sh('s1', 'Бриф', 'done', 'wait', N - 30 * D); sh('s2', 'Съёмка', 'active', 'wait', N - 30 * D + 200); sh('s1', 'Бриф', 'wait', 'active', N - 30 * D + 600);
    sh('s1', 'Бриф', 'active', 'done', N - 28 * D); sh('s2', 'Съёмка', 'wait', 'active', N - 28 * D); sh('s2', 'Съёмка', 'active', 'done', N - 25 * D);
    if (cuts) DEMO_DB.project_cycles.push({ id: 'c1', project_id: Q.A, cycle_no: 1, period_start: null, period_end: null, snapshot: {}, archived_at: Q.iso(N - 30 * D - 1000) }); };
    one(1); await Q.cyc(); const o = { st: CYCLES.stages.map(s => s.name + ' ' + _cycDur(s.p50Ms)).sort(), pr: _cycDur(CYCLES.projMedianMs) }; await Q.team(); _teamPeriod = { key: '90d', days: 90 }; const r = Q.row(); o.ret = r.returns; o.retPct = r.retPct;
    await tLoadOverview(); o.ov = OVERVIEW.rework; one(0); await tLoadCycles(); o.old = CYCLES.stages.length; return o; });
  ok('этапы 2 и 3 дня, цикл проекта 5 дней', A.st.join() === 'Бриф 2 дн,Съёмка 3 дн' && A.pr === '5 дн', A);
  ok('продление не засчитано сотруднику как возврат, «Сводка» того же мнения', A.ret === 0 && A.retPct === 0 && A.ov === 0, A);
  ok('таблица периодов пуста или закрыта — раздел считается по прежнему правилу', A.old === 2, A);

  console.log('[2] возвраты — доля задач');
  /* одна задача, три возврата: 1 из 1 = 100% (было 120%); пять задач, вернули одну: 1 из 5 = 20% (было 8%) */
  const B = await p.evaluate(async () => { const { D, H, N, tk, th, wipe, T } = Q, o = {};
    wipe(); tk('a'); th('a', 'wait', 'active', N - 10 * D); [9, 8, 7].forEach(k => { th('a', 'active', 'review', N - k * D); th('a', 'review', 'active', N - k * D + 9 * H); }); th('a', 'active', 'review', N - 5 * D); th('a', 'review', 'done', N - 5 * D + H);
    await Q.team(); o.one = Q.row().retPct; o.oneT = T('.tmk-s'); o.cyc = _cycDur(Q.row().medCycle); tmkOpen(Q.M[0]); o.pass = T('.tmk-ft'); o.q = Q.row().pQuality;
    wipe(); for (let i = 0; i < 5; i++) { tk('b' + i); th('b' + i, 'wait', 'active', N - 5 * D); if (!i) { th('b0', 'active', 'review', N - 5 * D + 2 * H); th('b0', 'review', 'active', N - 5 * D + 3 * H); } th('b' + i, 'active', 'done', N - 4 * D); }
    await Q.team(); o.five = Q.row().retPct; o.fiveQ = Q.row().pQuality; o.fiveT = T('.tmk-s');
    wipe(); tk('c', { status: 'active' }); th('c', 'wait', 'active', N - 10 * D); th('c', 'active', 'review', N - 5 * D); th('c', 'review', 'active', N - 4 * D); await Q.team(); o.none = T('.tmk-s'); return o; });
  ok('три возврата одной задачи — 100%, а не 120%', B.one === 100 && /100%вернули/.test(B.oneT) && /100%вернули/.test(B.pass), B);
  ok('вернули одну из пяти — 20%', B.five === 20 && /20%вернули/.test(B.fiveT), B); ok('балл «Качество» прежний: 100 × (1 − 0,4 ÷ 5) = 92', Math.abs(B.fiveQ - 92) < 1e-9, B.fiveQ);
  ok('закрытий нет — прочерк, а не 0%', /—вернули/.test(B.none), B.none);
  /* первый старт 10 дней назад, сдано 5 дней назад + 1 ч = 5,04 дня */
  ok('цикл — от первого старта: 5 дней, а не 1,7', B.cyc === '5 дн' && /5 дндо сдачи/.test(B.pass), B);

  console.log('[4] свой период');
  const C = await p.evaluate(async () => { const { D, H, N, tk, th, wipe, day } = Q, o = {}; wipe(); [1, 2, 3, 4].forEach(k => { tk('g' + k); th('g' + k, 'wait', 'active', N - k * D - H); th('g' + k, 'active', 'done', N - k * D); }); await Q.team();
    _drCtx = DRCTX_TEAM; drPreset('week'); o.wk = [_teamPeriod.from === day(N - 6 * D), _teamPeriod.to === day(N), computeTeamMetrics().agg.throughput]; _drCtx = DRCTX_DL; const f = agDlFrom, t = agDlTo, rd = renderDeadlines; renderDeadlines = () => { }; drPreset('week'); o.dl = [agDlFrom === day(N), agDlTo === day(N + 6 * D)]; agDlFrom = f; agDlTo = t; renderDeadlines = rd;
    wipe(); for (let i = 0; i < 6; i++) { tk('d' + i); th('d' + i, 'wait', 'active', N - 3 * D); th('d' + i, 'active', 'done', N - 2 * D); } await Q.team(); _teamPeriod = { key: 'custom', from: day(N - 4 * D), to: day(N + 26 * D) }; o.out = Q.row().pOutput; o.t1 = _tWindow().t1 <= Date.now(); return o; });
  ok('«7 дней» в «Команде» — прошедшие семь дней, все 4 закрытия на месте', C.wk.join() === 'true,true,4', C); ok('в сроках «7 дней» по-прежнему вперёд', C.dl.join() === 'true,true', C);
  /* 6 закрытий меньше чем за неделю при норме 6 в неделю = 100 (было 22,6 — делили на месяц с будущими днями) */
  ok('будущие дни не разбавляют темп: 100', C.out === 100 && C.t1, C);

  console.log('[5] повторное закрытие');
  const E = await p.evaluate(async () => { const { D, H, N, tk, th, wipe, day, T } = Q, o = {}; wipe(); tk('a', { due_date: day(N - 6 * D) }); th('a', 'wait', 'active', N - 9 * D); th('a', 'active', 'done', N - 8 * D); th('a', 'done', 'active', N - 5 * D); th('a', 'active', 'done', N - 4 * D); await Q.team(); const g = computeTeamMetrics().agg; o.on = g.onTimePct; await tLoadOverview(); o.ov = [OVERVIEW.tOnTime, OVERVIEW.tDeadlineDone];
    wipe(); tk('c'); th('c', 'wait', 'active', N - 9 * D); [8, 7, 6].forEach((k, i) => { th('c', 'active', 'done', N - k * D); if (i < 2) th('c', 'done', 'active', N - k * D + H); }); await Q.team(); o.n = Q.row().n; o.li = T('.tmk-r[data-id="' + Q.M[0] + '"]'); pmCardOpen(Q.M[0]); pmCardTab('activity'); o.card = T('.pm-activity'); document.querySelectorAll('.ov.on').forEach(x => x.classList.remove('on')); return o; });
  ok('сдали в срок, потом переделали — в срок 100%, как в «Сводке»', E.on === 100 && E.ov.join() === '1,1', E); ok('одна задача, закрытая трижды, — это одна задача: до оценки ещё две', E.n === 1 && /ещё 2 задачи до оценки/.test(E.li), E);
  ok('в карточке сотрудника балла тоже ещё нет', /Оценки пока нет/.test(E.card), E.card);

  console.log('[6] нагрузка: счётчик и список, часы, сроки');
  const F = await p.evaluate(async () => { const { D, H, N, tk, wipe, T, day } = Q, o = {}; wipe(); tk('f1', { status: 'wait' }); tk('f2', { status: 'wait', assignee_id: null }); tk('f3', { status: 'wait', assignee_id: 'gone' }); tk('f4', { due_date: day(N - 5 * D), completed_at: Q.iso(N - 7 * D) }); tk('f5', { status: 'active', due_date: day(N), due_time: '00:00' });
    for (let i = 0; i < 5; i++) DEMO_DB.time_logs.push({ id: 'l' + i, task_id: null, project_id: Q.A, member_id: Q.M[0], kind: 'work', seconds: 8 * 3600, started_at: Q.iso(N - (i + 1) * D) });
    await Q.team('workload'); o.cnt = T('.wlx-s .v'); o.un = T('.wlx-un'); o.hrs = [...document.querySelectorAll('.wlx-s')].pop().textContent.replace(/\s+/g, ' ').trim(); o.over = computeTeamMetrics().agg.overdueNow;
    wlxOpenTasks('wait'); o.ttl = T('.wlxq-ttl'); wlxOpenTasks('done'); o.done = [T('.wlxq-due'), document.querySelector('.wlxq-due').className]; wlxOpenTasks('active'); o.act = [T('.wlxq-due'), document.querySelector('.wlxq-due').className]; pd2Close(); return o; });
  ok('в ожидании 3, в списке за счётчиком тоже 3, строка «Не назначено» — 2', /^3/.test(F.cnt) && /· 3 задачи/.test(F.ttl) && /Не назначено2 задачи/.test(F.un), F);
  ok('5 смен по 8 часов — «40 ч», а не «1.7 дн»', /^40 ч/.test(F.hrs), F.hrs); ok('сданная задача не «просрочена»', !/просрочен/.test(F.done[0]) && !/over/.test(F.done[1]), F.done);
  ok('срок сегодня в 00:00 уже прошёл — просрочена и в счётчике, и в списке', F.over === 1 && /просрочен · сегодня, 00:00/.test(F.act[0]) && /over/.test(F.act[1]), F);

  console.log('[9–13] подписи и место');
  const G = await p.evaluate(async () => { const { D, H, N, tk, th, st, sh, wipe, T } = Q, o = {}; wipe(); st('s1', 'Бриф', { status: 'done', assignee_id: Q.M[0] }); sh('s1', 'Бриф', 'wait', 'active', N - 20 * D); sh('s1', 'Бриф', 'active', 'done', N - 10 * D); tk('e'); th('e', 'wait', 'active', N - 3 * D); th('e', 'active', 'done', N - 3 * D + 2 * H); await Q.team(); o.s = T('.tmk-s');
    wipe(); TEAM.forEach((m, i) => { for (let k = 0; k < 3 + i; k++) { const id = 'z' + i + '_' + k; tk(id, { assignee_id: m._id }); th(id, 'wait', 'active', N - 6 * D); th(id, 'active', 'done', N - 6 * D + (1 + i) * H); } }); await Q.team(); _teamPeriod = { key: '7d', days: 7 }; renderTeam(); pmCardOpen(Q.M[0]); pmCardTab('activity'); o.card = T('.pm-a-tpi-l'); document.querySelectorAll('.ov.on').forEach(x => x.classList.remove('on'));
    const R = computeTeamMetrics().rows, d = [...new Set(TEAM.map(m => m.dept))].map(x => [x, R.filter(r => (r.m.dept || '—') === x).sort((a, b) => a.rank - b.rank)[0]]).sort((a, b) => b[1].rank - a[1].rank)[0]; _teamFilter.dept = d[0]; renderTeam(); const id = String(d[1].m._id); o.rank = d[1].rank; o.all = TEAM.length; o.map = T('.tmk-r[data-id="' + id + '"] .n'); tmkOpen(id); o.pass = document.querySelector('#tmk-ps').textContent; TMK.v = 'table'; renderTeam(); o.tab = T('.ti-tbl tbody .ti-rank'); TMK.v = 'map'; _teamFilter.dept = 'all'; return o; });
  ok('этап и задача названы своими именами', /^2закрыто задач и этапов/.test(G.s), G.s); ok('в карточке период тот, за который посчитан балл', G.card === 'TPI · 7 дней', G.card);
  ok('место одно и то же на карте, в паспорте и в таблице — по всему агентству', G.rank > 1 && G.map === String(G.rank) && G.tab === String(G.rank) && G.pass.includes('Место в рейтинге' + G.rank + ' из ' + G.all), G);
  const K = await p.evaluate(() => { const n = new Date(), ago = (m, d) => plDayKey(new Date(n.getFullYear(), n.getMonth() - m, n.getDate() + d)); return [_pmTenure({ hire_date: plDayKey(new Date(Date.now() - 16 * 864e5)) }).short, _pmTenure({ hire_date: ago(12, 3) }).short, _pmTenure({ hire_date: ago(12, -1) }).short]; });
  ok('стаж не забегает вперёд: 16 дней — меньше месяца, год без трёх дней — 11 месяцев', K.join('|') === 'меньше месяца|11 месяцев|1 год', K);

  console.log('[Ц] «Циклы»: утверждение, деньги, доли, удалённый этап');
  const L = await p.evaluate(async () => { const { D, H, N, tk, th, st, sh, wipe, T } = Q, o = {}; wipe(); tk('r1', { status: 'review', review_started: Q.iso(N - 10 * D) }); tk('r2', { status: 'review', review_started: Q.iso(N - 2 * D) }); await Q.cyc(); REV_PERIOD = '7'; renderCycles(); o.now = T('.cyc-card--rev .px-ov-v'); REV_PERIOD = 'all';
    /* согласования: 3 круга за один материал и 11 кругов за десять — сверху 11 */
    const ap = (pid, t, s) => DEMO_DB.task_approvals.push({ id: 'ap' + t + s + Math.random(), project_id: pid, task_id: t, title: t, status: s, round: 1, sent_at: Q.iso(N - 3 * D), decided_at: Q.iso(N - 2 * D) }); ap(Q.A, 'k', 'changes'); ap(Q.A, 'k', 'changes'); ap(Q.A, 'k', 'approved'); for (let i = 0; i < 10; i++) ap(Q.B, 'm' + i, 'approved'); ap(Q.B, 'm0', 'approved'); await Q.cyc(); o.ap = [...document.querySelectorAll('.cyc-appr .cyc-r-val')].map(e => e.textContent).join();
    wipe(); for (let i = 0; i < 4; i++) { st('d' + i, 'Бриф'); sh('d' + i, 'Бриф', 'wait', 'active', N - 50 * D); sh('d' + i, 'Бриф', 'active', 'done', N - 48 * D); } st('d9', 'Бриф'); sh('d9', 'Бриф', 'wait', 'active', N - 20 * D); sh('gone', 'Бриф', 'wait', 'active', N - 40 * D); PROJECTS.find(x => x.id === Q.A).mrr = 3044000; await Q.cyc(); o.stuck = CYCLES.agingRows.map(a => a.sid); o.boss = /заморож/.test(T('.cyc-stuck'));
    const me = tMe(), keep = Object.assign({}, me); Object.assign(me, { role: 'member', is_director: false, permissions: { cycles: { view: true }, projects: { view: true } } }); renderCycles(); o.staff = T('.cyc-stuck'); Object.assign(me, keep);
    /* семь этапов поровну: 100 ÷ 7 = 14,29 → 7 × 14 = 98, лишние два — двум первым */
    wipe(); for (let i = 0; i < 7; i++) { st('e' + i, 'Этап ' + i); sh('e' + i, 'Этап ' + i, 'wait', 'active', N - 9 * D); sh('e' + i, 'Этап ' + i, 'active', 'done', N - 8 * D); } await tLoadCycles(); o.sum = CYCLES.stages.reduce((s, x) => s + x.sharePct, 0); o.pc = pctShares([1, 1, 1]).join(); o.z = pctShares([0, 0]).join();
    wipe(); tk('w1', { completed_at: Q.iso(N - 20 * D), time_spent: 7200 }); await Q.cyc(); o.ins = T('.cyc-insight'); o.no = T('.cyc-card--work .rev-grid .cyc-r-t'); return o; });
  ok('ждут утверждения 2 задачи при любом периоде — 10-дневная не пропала', L.now === '2', L.now); ok('больше кругов — выше в списке', L.ap === '11,3', L.ap);
  ok('удалённый этап не «застрял», живой — застрял', L.stuck.join() === 'd9', L.stuck); ok('деньги видит владелец, сотрудник без «Финансов» — нет', L.boss && !/сум|заморож/.test(L.staff) && /к норме/.test(L.staff), L);
  ok('доли этапов вместе дают 100', L.sum === 100 && L.pc === '34,33,33' && L.z === '0,0', L); ok('по одной задаче выводов о концентрации нет', /Задач пока мало/.test(L.ins) && !/%/.test(L.ins), L); ok('задача без этапа — «Без этапа»', L.no === 'Без этапа', L.no);

  console.log('[З] загрузка больших журналов');
  /* 35 000 строк при потолке 30 000: остаются с 5 001-й по 35 000-ю, по порядку времени */
  const Z = await p.evaluate(async () => { const all = Array.from({ length: 35000 }, (_, i) => ({ id: i + 1, at: new Date(1.7e12 + i * 1000).toISOString() })), bld = () => { const k = []; const o = { order: (c, x) => { k.push([c, x && x.ascending === false]); return o; }, range: async (a, z) => ({ data: (k[0][1] ? all.slice().reverse() : all).slice(a, z + 1) }) }; return o; }; const r = await _sbFresh(bld, 'at'); return [r.length, r[0].id, r[r.length - 1].id]; });
  ok('при потолке теряется самое старое, последние дни на месте', Z.join() === '30000,5001,35000', Z);
  const Y = await p.evaluate(async () => { const seen = [], pg = window._sbPageAll; window._sbPageAll = function (b, c, m) { seen.push(String(b)); return pg.apply(this, arguments); }; Object.assign(window._sbPageAll, pg); await tLoadTeam(true); window._sbPageAll = pg; return [/project_members/.test(seen.join()), /'projects'/.test(seen.join())]; });
  ok('состав проектов и сами проекты «Команда» читает постранично', Y.join() === 'true,true', Y);
  ok('ошибок на странице нет', !errs.length, errs.slice(0, 3)); console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', String(e).slice(0, 900)); process.exit(2); });
