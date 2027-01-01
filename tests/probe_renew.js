/* probe_renew — «Продлить контракт» не удаляет задачи.

   Раньше продление стирало все задачи проекта, в том числе недоделанные, вместе с описаниями и файлами, а из KPI
   и рейтинга пропадала вся работа по проекту. Теперь: готовые уходят в «Прошлые периоды», незавершённые остаются
   на доске, в базе остаются все. Проверяем на базе в памяти (demo/server.js): она ведёт себя как настоящая. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' })).newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html?demo=full', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('app-ag').classList.contains('on') && PROJECTS.length > 5, null, { timeout: 25000 });
  const snap = () => page.evaluate(async () => {
    const pid = window.__pid, T = DEMO_DB.project_tasks.filter(t => t.project_id === pid), P = PROJECTS.find(p => p.id === pid), now = new Date(), m0 = new Date(now); m0.setDate(m0.getDate() - 60);
    _kpiInvalidateOpsRaw(); const kpi = await kpiComputeThroughputWeighted('project', pid, m0.toISOString(), now.toISOString()); await window.tLoadTeam(true); const tm = computeTeamMetrics().agg.throughput;
    await window.tLoadProjectWork(pid); await window.tLoadProjectAggregates(); const cy = DEMO_DB.project_cycles.filter(c => c.project_id === pid).sort((a, b) => b.cycle_no - a.cycle_no);
    return { all: T.length, open: T.filter(t => t.status !== 'done').length, done: T.filter(t => t.status === 'done').length, desc: T.filter(t => t.description).length, kpi: kpi.value, team: tm, board: P._tasks.length, boardOpen: P._tasks.filter(t => t.status !== 'done').length, agg: P._taskAgg,
      doneOnStage: T.filter(t => t.status === 'done' && t.stage_id).length, st: DEMO_DB.project_stages.filter(s => s.project_id === pid).sort((a, b) => a.idx - b.idx).map(s => s.status).join(), cycles: cy.length, arch: cy[0] && { n: cy[0].snapshot.tasks.length, moved: cy[0].snapshot.tasks.filter(t => t.moved).length, stage: cy[0].snapshot.tasks.filter(t => t.stage && t.stage !== '—').length }, ct: (DEMO_DB.project_contracts.find(c => c.project_id === pid) || {}).start_date }; });
  await page.evaluate(() => { window.__pid = PROJECTS.find(p => p.name === 'Тёплый ужин').id; window.__toast = []; const t = window.toast; window.toast = m => { window.__toast.push(m); return t(m); }; });
  const a = await snap();

  console.log('[A] окно говорит, что будет с задачами');
  const note = await page.evaluate(() => { const i = PROJECTS.findIndex(p => p.id === window.__pid); pdIdx = i; const f = window.pdCompletePrompt || window.cmOpen || null; const src = [...document.scripts].map(s => s.textContent).join('\n'); return { txt: /Готовые задачи уйдут в «Прошлые периоды», незавершённые останутся на доске/.test(src), del: /from\('project_tasks'\)\.delete\(\)\.eq\('project_id'/.test(src) }; });
  ok('в тексте — куда уйдут готовые и что останется', note.txt); ok('удаления задач проекта в коде продления нет', !note.del);

  console.log('[B] первое продление');
  await page.evaluate(() => tProjectRenew(window.__pid, '2027-01-05', '2027-02-05')); await page.waitForTimeout(300); const c = await snap();
  ok('в базе остались все задачи, с описаниями', c.all === a.all && c.desc === a.desc && c.done === a.done, [a, c]);
  ok('на доске нового периода — только незавершённые, все до одной', c.board === a.open && c.boardOpen === a.open, [a.open, c.board]);
  ok('счётчик на карточке проекта — про новый период', c.agg.total === a.open && c.agg.done === 0, c.agg);
  ok('готовые сняты с этапов, первый этап в работе, остальные в очереди', c.doneOnStage === 0 && /^active(,wait)+$/.test(c.st), [c.doneOnStage, c.st]);
  ok('в «Прошлых периодах» — все задачи с этапами, переехавшие помечены', c.cycles === 1 && c.arch.n === a.all && c.arch.moved === a.open && c.arch.stage > a.done / 2, c.arch);
  ok('KPI проекта и рейтинг команды не изменились', c.kpi === a.kpi && c.team === a.team && a.kpi > 0, [a.kpi, c.kpi, a.team, c.team]);
  ok('новый срок договора записан', c.ct === '2027-01-05', c.ct);
  ok('сообщение называет число перенесённых', (await page.evaluate(() => window.__toast.join('|'))).includes('Незавершённых задач перенесено: ' + a.open));

  console.log('[C] второе продление подряд');
  await page.evaluate(async () => { const t = DEMO_DB.project_tasks.find(x => x.project_id === window.__pid && x.status !== 'done'); await SB.from('project_tasks').update({ status: 'done' }).eq('id', t.id); });
  await page.evaluate(() => tProjectRenew(window.__pid, '2027-02-05', '2027-03-05')); await page.waitForTimeout(300); const d = await snap();
  ok('во второй архив не попали задачи первого периода', d.cycles === 2 && d.arch.n === a.open && d.arch.moved === a.open - 1, d.arch);
  ok('на доске — оставшиеся, в базе — по-прежнему все', d.board === a.open - 1 && d.all === a.all, [d.board, d.all]);
  const hrs = await page.evaluate(() => { const P = PROJECTS.find(p => p.id === window.__pid), byId = {}; P._cycles.forEach(c => c.snapshot.tasks.forEach(t => { if (!t.moved) byId[t.id] = (byId[t.id] || 0) + 1; })); return Math.max(...Object.values(byId)); });
  ok('часы одной задачи не считаются в двух периодах', hrs === 1, hrs);

  console.log('[D] отказ по лимиту тарифа ничего не меняет');
  const e = await page.evaluate(async () => { const f = window.fetch; window.fetch = async (u, o) => { const m = (o && o.method) || (u && u.method); if (/rest\/v1\/projects\?/.test(String(u.url || u)) && m === 'PATCH') return new Response(JSON.stringify({ message: 'PROJECT_LIMIT_REACHED_REACTIVATE' }), { status: 400, headers: { 'Content-Type': 'application/json' } }); return f(u, o); }; const n = () => [DEMO_DB.project_cycles.length, DEMO_DB.project_stages.filter(s => s.project_id === window.__pid).map(s => s.status).join()].join(); const x = n(); await tProjectRenew(window.__pid, '2027-03-05', '2027-04-05'); window.fetch = f; return [x, n()]; });
  ok('архив и этапы прежние', e[0] === e[1], e);
  ok('ошибок страницы нет', !errs.length, errs);
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
