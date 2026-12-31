/* probe_dlagency — задачи агентства (без проекта) в «Дедлайнах» наравне с остальными (слово владельца 30.12.2026).

   На бумаге. Сейчас 14.12.2026, 12:00 (Ташкент). Владелец u1 — Нур-Ислам, u2 — Мираншах, u3 — Стажёр (открыт только DeTroyd Smart).
   Проекты:   s1 этап «Монтаж» (DeTroyd Smart, 13.12) · t1 «Съёмка» (DeTroyd Smart, 14.12, u2) · t2 «Макеты» (DeTroyd System, 18.12, u1).
   Агентство: a1 «Сверить акт» · Банк, 13.12, u1 и u2 · a2 «Созвон с юристом», 14.12 в 10:00, u2 — час прошёл, просрочена ·
              a3 «Заказать воду», 14.12, без ответственного · a4 «Отчёт за год», 10.01, u1 · a5 «Подать заявку», 13.12, сделана 12.12, u1 ·
              a6 «Скрытая», 15.12, только участники, u2 · a7 «Когда-нибудь», без срока.
   Владелец:  просрочено s1, a1, a2 = 3 · сегодня t1, a3 = 2 · неделя t2, a6 = 2 · будущие a4 = 1 · готово a5 = 1 · всего 9.
   Отбор:     агентство — 6 (a1–a6); Мираншах — t1, a1, a2, a6 = 4; Нур-Ислам — t2, a1, a4, a5 = 4; без ответственного — s1, a3 = 2;
              «банк» — 1; 14.12 — t1, a2, a3 = 3; только задачи — 8.
   Стажёр:    s1, t1, a1–a5 = 7; ни чужого проекта, ни «Скрытой»; просрочено 3.
   Другие места: меню 3; радар «Сводки» — только проекты s1, t1, t2 = 3; часы 13–18.12 — каждая открытая один раз: 7; телефон 14.12 — t1, a2, a3.
   Подменяется только дверь наружу: SB.from (строки отдаёт по правилам RLS) и OP_IO (op_fake). */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const DATA = () => {
  document.querySelectorAll('.app').forEach(x => x.classList.toggle('on', x.id === 'app-ag'));
  const X = (id, title, o) => Object.assign({ id, title, status: 'wait', project_id: null, agency_id: 'AG', assignee_id: null, assignees: [], created_by: 'u1', due_date: null, due_time: null, subtasks: [],
    visibility: o.project_id ? null : 'team', direction_id: null, board_column_id: o.status === 'done' ? 'c5' : 'c1', board_pos: 1024, timer_started: null, time_spent: 0, completed_at: null, created_at: '2026-12-10T10:00:00Z', projects: null }, o);
  const P = { p1: { name: 'DeTroyd Smart', status: 'active' }, p2: { name: 'DeTroyd System', status: 'active' } };
  __db.tasks = [
    X('t1', 'Съёмка', { project_id: 'p1', projects: P.p1, assignee_id: 'u2', due_date: '2026-12-14' }),
    X('t2', 'Макеты', { project_id: 'p2', projects: P.p2, assignee_id: 'u1', due_date: '2026-12-18' }),
    X('a1', 'Сверить акт', { direction_id: 'd1', assignee_id: 'u1', assignees: ['u1', 'u2'], due_date: '2026-12-13', time_spent: 3600 }),
    X('a2', 'Созвон с юристом', { direction_id: 'd3', assignee_id: 'u2', due_date: '2026-12-14', due_time: '10:00:00' }),
    X('a3', 'Заказать воду', { due_date: '2026-12-14' }),
    X('a4', 'Отчёт за год', { assignee_id: 'u1', due_date: '2027-01-10' }),
    X('a5', 'Подать заявку', { assignee_id: 'u1', due_date: '2026-12-13', status: 'done', completed_at: '2026-12-12T10:00:00+05:00' }),
    X('a6', 'Скрытая', { assignee_id: 'u2', due_date: '2026-12-15', visibility: 'participants' }),
    X('a7', 'Когда-нибудь', { assignee_id: 'u1' })];
  const DB = { project_stages: [{ id: 's1', name: 'Монтаж', status: 'active', due_date: '2026-12-13', due_time: null, project_id: 'p1', projects: P.p1, completed_at: null }], stage_history: [],
    task_history: [{ task_id: 't1', project_id: 'p1', task_title: 'Съёмка', old_status: 'wait', new_status: 'active', changed_by: 'u2', created_at: '2026-12-13T10:00:00Z' }] };
  /* RLS project_tasks: задача проекта — кому открыт проект; агентства — «вся команда», участник или руководитель */
  const see = t => { const me = window.__me, boss = me.role === 'agency_owner'; if (t.project_id) return boss || t.project_id === 'p1';
    return boss || t.visibility === 'team' || [t.created_by, t.assignee_id].concat(t.assignees).includes(me.id); };
  const seen = () => __db.tasks.filter(see).map(t => JSON.parse(JSON.stringify(t)));
  ['load', 'loadTasks'].forEach(k => { const f = OP_IO[k]; OP_IO[k] = async (...a) => { const d = await f(...a), ids = new Set(seen().map(t => t.id)); if (k === 'loadTasks') return d.filter(t => ids.has(t.id)); d.tasks = d.tasks.filter(t => ids.has(t.id)); return d; }; });
  window.__q = { ag: 0 };
  SB.from = tb => { let rows = tb === 'project_tasks' ? seen().map(t => Object.assign(t, { planner_directions: t.direction_id ? { name: __db.dirs.find(d => d.id === t.direction_id).name } : null })) : (DB[tb] || []).slice(), ag = false;
    const self = new Proxy({}, { get(_, k) {
      if (k === 'then') return (a, b) => new Promise(r => setTimeout(r, 20)).then(() => ag && window.__agFail ? { data: null, error: { message: 'сбой' } } : { data: rows, error: null }).then(a, b);
      if (k === 'not') return (c, op, v) => { if (op === 'is' && v === null) rows = rows.filter(r => r[c] != null); return self; };
      if (k === 'is') return (c, v) => { if (v === null) rows = rows.filter(r => r[c] == null); if (c === 'project_id' && tb === 'project_tasks') { ag = true; __q.ag++; } return self; };
      if (k === 'range') return (x, y) => { rows = rows.slice(x, y + 1); return self; };
      return () => self; } });
    return self; };
  TEAM = [{ _id: 'u1', name: 'Нур-Ислам', color: '#C8E57F' }, { _id: 'u2', name: 'Мираншах', color: '#8A8FFF' }, { _id: 'u3', name: 'Стажёр', color: '#6AA9FF' }];
  PROJECTS.length = 0; PROJECTS.push({ id: 'p1', name: 'DeTroyd Smart', status: 'active', _team: [{ _id: 'u3' }] }, { id: 'p2', name: 'DeTroyd System', status: 'active', _team: [] });
  window._aggLoaded = true; window.BOOKINGS = []; window.tLoadBookings = async () => {}; window.ME = window.__me; try { ME = window.__me; } catch (_) {}
};

(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (w = 1440, h = 900, me) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 700, hasTouch: w < 700, timezoneId: 'Asia/Tashkent' }), p = await c.newPage();
    p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.clock.setFixedTime(new Date(NOW)); await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
    await p.evaluate(OP_FAKE, NOW); await p.evaluate(DATA);
    if (me) await p.evaluate(me => { window.__me = me; window.ME = me; try { ME = me; } catch (_) {} }, me);
    await p.evaluate(async () => { await tLoadDeadlines(); agNav('deadlines'); }); await p.waitForTimeout(400); return p; };
  const S = p => p.evaluate(() => { const q = s => [...document.querySelectorAll('#content-ag ' + s)]; const g = {}; q('.dl-group-h').forEach(h => { g[h.querySelector('.dl-glbl').textContent] = +h.querySelector('.ct').textContent; });
    return { g, n: q('.dlx').length, t: q('.dlx .dlx-tl').map(x => x.textContent), tiles: ['all', 'overdue', 'today', 'done'].map(k => +(document.querySelector('.dl-cnt [data-seg="' + k + '"] b') || {}).textContent), badge: (document.getElementById('ag-dl-ct') || {}).textContent }; });
  const F = async (p, o) => { await p.evaluate(o => { dlResetFilters(); if (o.proj) setDlProj(o.proj); if (o.resp) setDlResp(o.resp); if (o.type) setDlType(o.type); if (o.group) setDlGroup(o.group); if (o.from) { setDlFrom(o.from); setDlTo(o.from); } if (o.q) { agDlSearch = o.q; renderDeadlines(); } }, o); return S(p); };

  console.log('[1] владелец: группы, счётчики, строка');
  let p = await open(); await p.waitForTimeout(1500); let s = await S(p);   /* числа в плитках набегают */
  ok('группы: просрочено 3, сегодня 2, неделя 2, будущие 1, выполнено 1', JSON.stringify(s.g) === JSON.stringify({ 'Просрочено': 3, 'Сегодня': 2, 'На неделе': 2, 'Будущие': 1, 'Выполнено': 1 }), s.g);
  ok('плитки: активных 8, просрочено 3, сегодня 2, выполнено 1', s.tiles.join() === '8,3,2,1', s.tiles);
  ok('задачи без срока нет в списке', s.n === 9 && !s.t.includes('Когда-нибудь'), s.t);
  ok('в меню у «Дедлайнов» то же число просроченных: 3', s.badge === '3', s.badge);
  const row = await p.evaluate(() => { const r = [...document.querySelectorAll('.dlx')].find(x => x.querySelector('.dlx-tl').textContent === 'Сверить акт') || document.createElement('i'), t = s => (r.querySelector(s) || {}).textContent; return [t('.dlx-pjn'), t('.dlx-resp .rn'), t('.dlx-more'), t('.dlx-type'), t('.dlx-spent b'), t('.dlx-bt .l1')]; });
  ok('вместо проекта «Агентство · Банк», ответственный Нур-Ислам и ещё один, задача, час работы, просрочена', row.join('|') === 'Агентство · Банк|Нур-Ислам|+1|задача|1 ч|Просрочен', row);

  console.log('[2] отбор');
  s = await F(p, { proj: '__ag' }); ok('«Задачи агентства» — 6', s.n === 6, s.t);
  ok('пункт «Задачи агентства» есть в фильтре «Проект»', await p.evaluate(() => /Задачи агентства/.test(document.querySelector('#content-ag .toolbar').innerHTML)));
  s = await F(p, { proj: 'p1' }); ok('проект DeTroyd Smart — только его 2', s.t.join() === 'Монтаж,Съёмка', s.t);
  s = await F(p, { resp: 'u2' }); ok('Мираншах — 4, вместе с задачей, где он второй ответственный', s.n === 4 && s.t.includes('Сверить акт'), s.t);
  s = await F(p, { resp: 'u1' }); ok('Нур-Ислам — 4', s.n === 4, s.t);
  s = await F(p, { resp: '__none' }); ok('без ответственного — 2', s.t.sort().join() === 'Заказать воду,Монтаж', s.t);
  s = await F(p, { q: 'банк' }); ok('поиск «банк» — 1', s.t.join() === 'Сверить акт', s.t);
  s = await F(p, { from: '2026-12-14' }); ok('период 14.12 — 3', s.t.sort().join() === 'Заказать воду,Созвон с юристом,Съёмка', s.t);
  s = await F(p, { type: 'task' }); ok('только задачи — 8', s.n === 8, s.n);
  await F(p, { group: 'project' });
  const gr = await p.evaluate(() => [...document.querySelectorAll('.dl-ghead')].map(x => x.querySelector('.gnm').textContent + ' ' + parseInt(x.querySelector('.gsub').textContent))); ok('по проектам: агентство — одна группа из 6, не по направлениям', gr.sort().join() === 'DeTroyd Smart 2,DeTroyd System 1,Агентство 6', gr);
  await F(p, { group: 'owner', resp: 'u2' });
  const gw = await p.evaluate(() => [...document.querySelectorAll('.dl-ghead .gnm')].map(x => x.textContent)); ok('по исполнителям с отбором «Мираншах» — одна его группа', gw.join() === 'Мираншах', gw);
  ok('«Активность» с отбором агентства объясняет, что там события проектов', await p.evaluate(() => { dlResetFilters(); setDlProj('__ag'); setDlView('activity'); const t = document.querySelector('#content-ag .modph').textContent; setDlView('deadlines'); dlResetFilters(); return /только события проектов/.test(t); }));

  const act = await p.evaluate(async () => {
    dlResetFilters(); const R = n => [...document.querySelectorAll('.dlx')].find(x => x.querySelector('.dlx-tl').textContent === n), d = DEADLINES.find(x => x.pid && x.type === 'task' && x.bucket !== 'done'), pj = R(d.stage), P = PROJECTS.find(x => String(x.id) === String(d.pid)), out = {};
    const was = [P._tasks, P._stages, window.tTaskMove, window.dlGoto, agCanEdit]; P._stages = []; P._tasks = [{ id: d._id, title: d.stage, status: 'active' }];
    window.tTaskMove = async (id, st) => { out.move = id === d._id && st; }; window.dlGoto = () => { out.went = 1; };
    out.assign = !!R('Монтаж').querySelector('.dlx-as'); pj.querySelector('.dlx-a[title="Готово"]').click(); await new Promise(r => setTimeout(r, 60));
    out.ag = R('Сверить акт').querySelectorAll('.dlx-a').length;
    window.agCanEdit = () => false; try { agCanEdit = window.agCanEdit; } catch (_) {} renderDeadlines(); out.ro = document.querySelectorAll('.dlx-a,.dlx-as').length;
    [P._tasks, P._stages, window.tTaskMove, window.dlGoto] = was; window.agCanEdit = was[4]; try { agCanEdit = was[4]; } catch (_) {} renderDeadlines();
    setDlFilter('overdue'); out.seg = document.querySelectorAll('.dlx').length; dlResetFilters(); return out; });
  ok('в строке: «Назначить», «Готово» закрывает задачу и не уводит с экрана; без права кнопок нет; отбор «Просрочено» — 3', act.move === 'done' && !act.went && act.assign && act.ag === 0 && act.ro === 0 && act.seg === 3, act);

  console.log('[3] соседние места');
  const near = await p.evaluate(async () => { await opLoad(true); const ck = _clkItemsRange(+new Date('2026-12-13T00:00:00'), +new Date('2026-12-18T00:00:00')).map(x => x.title).sort().join();
    renderOverview(); const rd = [...document.querySelectorAll('#content-ag .rd-stage')].map(x => x.textContent).sort().join(); return { ck, rd }; });
  ok('часы: каждая задача один раз, 7 строк', near.ck === 'Заказать воду,Макеты,Монтаж,Сверить акт,Скрытая,Созвон с юристом,Съёмка', near.ck);
  ok('радар «Сводки» — только проекты: 3', near.rd === 'Макеты,Монтаж,Съёмка', near.rd);

  console.log('[4] загрузка');
  const two = await p.evaluate(async () => { const n = () => [DEADLINES.length, new Set(DEADLINES.map(d => d._id)).size].join('/'); await Promise.all([tLoadDeadlines(), tLoadDeadlines(), dlAgRefresh()]); return n(); });
  ok('три чтения разом не задваивают строки: 9 из 9', two === '9/9', two);
  const bad = await p.evaluate(async () => { window.__agFail = 1; await tLoadDeadlines(); const n = DEADLINES.length; window.__agFail = 0; return n; });
  ok('запрос задач агентства не ответил — сроки проектов и прежние задачи на месте: 9', bad === 9, bad);
  await p.evaluate(() => { agNav('planner'); const t = __db.tasks.find(x => x.id === 'a1'); t.due_date = '2027-01-15'; __db.tasks = __db.tasks.filter(x => x.id !== 'a3'); agNav('deadlines'); }); await p.waitForTimeout(400); s = await S(p);
  ok('в Планёрке перенесли срок и удалили задачу — при входе в раздел это видно: просрочено 2, сегодня 1, будущие 2; в меню 2', s.g['Просрочено'] === 2 && s.g['Сегодня'] === 1 && s.g['Будущие'] === 2 && s.badge === '2', s);
  await p.evaluate(() => { agNav('planner'); __db.tasks.find(x => x.id === 'a4').due_date = '2026-12-12'; __rt('project_tasks'); }); await p.waitForTimeout(1800);
  ok('пока открыта Планёрка, коллега сдвинул срок — число в меню обновилось само: 3', (await S(p)).badge === '3', (await S(p)).badge);

  console.log('[5] нажатие');
  await p.evaluate(() => agNav('deadlines')); await p.waitForTimeout(400);
  await p.evaluate(() => [...document.querySelectorAll('.dlx')].find(x => x.querySelector('.dlx-tl').textContent === 'Созвон с юристом').click()); await p.waitForTimeout(900);
  const cl = await p.evaluate(() => ({ m: _agCurModule(), hl: [...document.querySelectorAll('.op-card.dl-hl')].map(x => x.dataset.tid).join(), dl: __dl.length }));
  ok('строка открывает карточку этой задачи в Планёрке, а не проект', cl.m === 'planner' && cl.hl === 'a2' && cl.dl === 0, cl);
  await p.evaluate(() => agNav('deadlines')); await p.waitForTimeout(300); await p.evaluate(() => [...document.querySelectorAll('.dlx')].find(x => x.querySelector('.dlx-tl').textContent === 'Съёмка').click());
  ok('задача проекта открывается как раньше', await p.evaluate(() => __dl.map(x => x.join()).join('|')) === 'p1,task,t1');
  await p.context().close();

  console.log('[6] сотрудник, которому открыт один проект');
  p = await open(1440, 900, { id: 'u3', full_name: 'Стажёр', role: 'member', agency_id: 'AG', permissions: { projects: { view: true, scope: 'assigned' }, deadlines: { view: true } } }); s = await S(p);
  ok('видит 7: свой проект и командные задачи агентства, без «Скрытой» и чужого проекта', s.n === 7 && !s.t.includes('Скрытая') && !s.t.includes('Макеты') && s.t.includes('Сверить акт'), s.t);
  ok('в меню просроченных 3', s.badge === '3', s.badge);
  await p.evaluate(async () => { __db.tasks = []; SB.from = (f => t => t === 'project_stages' ? f('нет') : f(t))(SB.from); await tLoadDeadlines(); renderDeadlines(); });
  ok('пусто: текст говорит и про задачу агентства', await p.evaluate(() => /задаче агентства в Планёрке/.test(document.querySelector('#content-ag .modph').textContent)));
  await p.context().close();

  console.log('[7] телефон');
  p = await open(390, 844); await p.evaluate(async () => { await opLoad(true); agNav('calendar'); }); await p.waitForTimeout(500);
  const ph = await p.evaluate(() => ({ r: [...document.querySelectorAll('.mb-ev b')].map(x => x.textContent).sort().join(), over: (document.querySelector('.mb-chip.neg') || {}).textContent }));
  ok('календарь 14.12: три срока, каждый один раз; «Просрочено 3» — как в «Дедлайнах»', ph.r === 'Заказать воду,Созвон с юристом,Съёмка' && ph.over === 'Просрочено 3', ph);
  await p.evaluate(() => [...document.querySelectorAll('.mb-ev')].find(x => /Созвон/.test(x.textContent)).click()); await p.waitForTimeout(400);
  ok('задача агентства из календаря открывается своим окном', await p.evaluate(() => { const i = OP.tw && OP.tw.id; if (i) opTwClose(); return i; }) === 'a2');

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
