/* probe_teamdoer — рейтинг в «Команде»: работа засчитывается тому, кто её делал.

   Менеджер или директор принимает задачу и нажимает «Готово» — закрытие и возвраты всё равно за исполнителем.
   Раньше они доставались тому, кто передвинул карточку: у дизайнера с шестью сделанными задачами было 0,
   а у принявшего их директора — 6. Раздел KPI по тем же данным всегда считал по исполнителю; здесь проверяем
   и числа, посчитанные руками, и что оба раздела называют одно и то же количество задач.

   Данные: шесть задач Аниматора (все приняла и закрыла Директор), три из них она один раз возвращала;
   задача без исполнителя закрыта Директором; этап с ответственным Аниматором закрыт Директором;
   этап без ответственного закрыт Директором. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ timezoneId: 'Asia/Tashkent', viewport: { width: 1300, height: 900 } }), errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 180)));
  await page.route('**/*.supabase.co/**', r => r.abort());
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const r = await page.evaluate(async () => {
    const now = Date.now(), D = 864e5, iso = t => new Date(t).toISOString(), DB = { project_tasks: [], task_history: [], project_stages: [], stage_history: [] };
    const th = (id, who, from, to, t) => DB.task_history.push({ task_id: id, project_id: 'p1', changed_by: who, old_status: from, new_status: to, created_at: iso(t) });
    const sh = (id, who, from, to, t) => DB.stage_history.push({ stage_id: id, project_id: 'p1', stage_name: 'Этап ' + id, changed_by: who, old_status: from, new_status: to, created_at: iso(t) });
    const task = (id, who) => DB.project_tasks.push({ id, title: id, project_id: 'p1', assignee_id: who, status: 'done', due_date: null, due_time: null, time_spent: 3600, difficulty: 'medium', review_by: null });
    for (let i = 0; i < 6; i++) { const id = 't' + i, t = now - 3 * D + i * 36e5 - 2 * D; task(id, 'anim'); th(id, 'anim', 'wait', 'active', t); th(id, 'anim', 'active', 'review', t + 20 * 36e5);
      if (i < 3) { th(id, 'dir', 'review', 'active', t + 21 * 36e5); th(id, 'anim', 'active', 'review', t + 30 * 36e5); } th(id, 'dir', 'review', 'done', t + 31 * 36e5); }
    task('t9', null); th('t9', 'dir', 'active', 'done', now - 2 * D);
    DB.project_stages.push({ id: 's1', project_id: 'p1', assignee_id: 'anim', due_date: null }, { id: 's2', project_id: 'p1', assignee_id: null, due_date: null });
    sh('s1', 'dir', 'active', 'done', now - 2 * D); sh('s2', 'dir', 'active', 'done', now - 2 * D);
    DB.projects = [{ id: 'p1', status: 'active', name: 'DeTroyd Smart' }];
    const q = rows => { const o = {}; ['select', 'eq', 'neq', 'in', 'is', 'not', 'gte', 'lte', 'gt', 'lt', 'or', 'order', 'limit'].forEach(m => o[m] = () => o); o.range = async (a, z) => ({ data: rows.slice(a, z + 1), error: null }); o.then = f => Promise.resolve({ data: rows, error: null }).then(f); return o; };
    window.SB.from = t => q(JSON.parse(JSON.stringify(DB[t] || [])));
    ME = window.ME = { id: 'own', role: 'agency_owner', agency_id: 'a1' };
    PROJECTS.length = 0; PROJECTS.push({ id: 'p1', name: 'DeTroyd Smart', status: 'active', stages: '0 / 0' });
    TEAM.length = 0; TEAM.push({ _id: 'anim', name: 'Мираншах', role: 'Дизайнер', perms: {} }, { _id: 'dir', name: 'Нур-Ислам', role: 'Директор', perms: {} });
    await window.tLoadTeam(true); const m = computeTeamMetrics(), get = id => { const x = m.rows.find(z => (z.m || z)._id === id), a = x.a || x; return { tp: a.tp, tk: a.tpTk, st: a.tpSt, closes: a.closes, ret: Math.round((a.softReturns || 0) + (a.returns || 0) - .4 * (a.softReturns || 0)) }; };
    const raw = { tasks: DB.project_tasks, taskHist: DB.task_history, stageHist: DB.stage_history, byTask: Object.fromEntries(DB.project_tasks.map(t => [t.id, t])), toISO: iso(now) };
    const k = async id => new Set((await _kpiFilterByScope(raw, 'member', id)).taskHist.filter(h => h.new_status === 'done').map(h => h.task_id)).size;   /* правило KPI: чьи это задачи */
    return { anim: get('anim'), dir: get('dir'), kAnim: await k('anim'), kDir: await k('dir'), total: m.agg.throughput, last: [TEAM[0]._lastDays, TEAM[1]._lastDays] };
  });
  console.log('[A] закрытия и возвраты');
  ok('исполнителю — его 6 задач и 1 этап, хотя «Готово» нажимал директор', r.anim.tk === 6 && r.anim.st === 1 && r.anim.tp === 7, r.anim);
  /* считаем штуки, а не вес: мягкий возврат весит 0,4, и вес — забота формулы, а не этой пробы */
  ok('три возврата — тоже его', r.anim.ret === 3, r.anim);
  ok('директору — только то, у чего исполнителя нет: 1 задача и 1 этап, без возвратов', r.dir.tk === 1 && r.dir.st === 1 && r.dir.ret === 0, r.dir);
  ok('общая выработка не изменилась: 7 задач и 2 этапа', r.total === 9, r.total);
  console.log('[B] согласие с разделом KPI');
  ok('число закрытых задач исполнителя в «Команде» и в KPI одно и то же', r.kAnim === r.anim.tk && r.kDir === 0, [r.kAnim, r.kDir]);
  console.log('[C] что не менялось');
  ok('«был активен» считается по собственным действиям человека', r.last.every(x => x != null), r.last);
  ok('ошибок страницы нет', !errs.length, errs);
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
