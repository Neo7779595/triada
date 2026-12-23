/* probe_tsync — «Одна задача — везде сразу» и «перенос без ожидания».
   База в пробе отвечает 600 мс (запись видна через 300 мс, ответ — через 600), карточка обязана встать раньше ответа — до 200 мс.
   Данные — op_fake: t1 — дело агентства в Inbox (c1), t4 — задача DeTroyd Smart в «Сегодня» (c2), t7 — дело «В работе» (c3).
   Колонки: c1, c2 — ожидание, c3 — в работе, c4 — на проверке, c5 — готово. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const prep = () => {
  const lag = 600, W = ms => new Promise(r => setTimeout(r, ms)); window.W = W; window.__fail = false;
  for (const k of ['updAgency', 'place', 'loadTasks', 'reviewDrop']) { const f = OP_IO[k]; OP_IO[k] = async (...a) => { await W(lag / 2); if (window.__fail && k !== 'loadTasks') { await W(lag / 2); throw new Error('Failed to fetch'); } const r = await f(...a); await W(lag / 2); return r; }; }
  OP_IO.moveProject = window.__REAL_IO.moveProject;                                   /* путь проекта — боевой tTaskMove, база — ниже */
  window.SB.rpc = async (fn, a) => { await W(lag / 2); if (window.__fail) { await W(lag / 2); return { data: null, error: { message: 'no_edit_permission' } }; }
    if (fn === 'update_project_task') { const t = __db.tasks.find(x => x.id === a.task_id); Object.assign(t, a.patch); if (a.patch.status) { t.board_column_id = __db.cols.find(c => c.status === a.patch.status).id; t.completed_at = a.patch.status === 'done' ? new Date(OP.nowOverride).toISOString() : null; } }
    await W(lag / 2); return { data: [], error: null }; };
  window.SB.from = () => { const q = {}; ['select', 'order', 'eq', 'in', 'gte', 'lte', 'gt', 'lt', 'limit', 'range', 'not', 'is', 'single', 'update', 'insert'].forEach(k => { q[k] = () => q; }); q.then = (r, j) => Promise.resolve({ data: [], error: null }).then(r, j); return q; };
  window.tLoadProjectWork = async () => {}; window._rtSubscribedAt = Date.now() + 1e9;    /* полное перечитывание в пробе выключено — видно только мгновенное */
  const row = id => Object.assign({}, __db.tasks.find(t => t.id === id));
  PROJECTS.length = 0; PROJECTS.push({ id: 'p1', name: 'DeTroyd Smart', logo: 'D', status: 'active', _stages: [], _tasks: ['t3', 't4', 't8'].map(row) }); pdIdx = 0;
  DEADLINES.length = 0; DEADLINES.push({ _id: 't4', type: 'task', pid: 'p1', stage: 'Съёмка', project: 'DeTroyd Smart', due: '2099-12-14', dueTime: '', status: 'wait', bucket: 'future', assignee: 'u1' });
  window.lane = id => { const c = document.querySelector('.op-card[data-tid="' + id + '"]'), l = c && c.closest('.op-lane'); return l ? String(l.getAttribute('ondrop') || '').replace(/^.*'(c\d+)'.*$/s, '$1') : null; };
  /* что видел человек: [когда, колонка] на каждую смену */
  window.watchLane = async (id, ms, fn) => { const t0 = performance.now(), log = []; let last = lane(id); const iv = setInterval(() => { const x = lane(id); if (x !== last) { log.push([Math.round(performance.now() - t0), x]); last = x; } }, 8); await fn(); await W(ms); clearInterval(iv); return log; };
  window.pst = id => PROJECTS[0]._tasks.find(t => t.id === id).status;
};
const cols = l => l.map(x => x[1]).join();

(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1800, height: 900 }, timezoneId: 'Asia/Tashkent' });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW); await page.waitForTimeout(500); await page.evaluate(prep);

  console.log('[A] Планёрка');
  const A = await page.evaluate(async () => { const out = {};
    out.one = await watchLane('t1', 700, () => opMove('t1', 'c3', null));
    out.fast = await watchLane('t1', 2600, async () => { opMove('t1', 'c1', null); await W(150); opMove('t1', 'c2', null); await W(150); opMove('t1', 'c5', null); });
    out.db = __db.tasks.find(t => t.id === 't1').board_column_id;
    out.echo = await watchLane('t1', 2600, async () => { opMove('t1', 'c1', null); setTimeout(() => opRtEvent('project_tasks'), 50); await W(150); opMove('t1', 'c3', null); });
    out.old = await watchLane('t1', 1500, async () => { opLoadTasks().then(opPaint); await W(20); opMove('t1', 'c2', null); });
    __fail = true; out.no = await watchLane('t1', 1500, () => opMove('t1', 'c5', null)); __fail = false;
    out.dn = await watchLane('t7', 900, () => opSetStatus(opTaskById('t7'), 'done'));
    Object.assign(__db.tasks.find(t => t.id === 't1'), { status: 'review', board_column_id: 'c4' }); await opLoad(true); opPaint();
    out.rv = await watchLane('t1', 1500, () => opMove('t1', 'c5', null));
    opRv = { id: 't2', col: 'c4', pos: 1, pid: '', was: 'c1' }; out.pick = await watchLane('t2', 1500, () => { opRvPick('t2', 'pm', 'u3'); });
    return out; });
  const soon = l => l.length > 0 && l[0][0] < 200;
  ok('карточка в новой колонке раньше ответа базы', soon(A.one) && cols(A.one) === 'c3', A.one);
  ok('три быстрых переноса — карточка переезжает на каждый сразу: c1, c2, c5', cols(A.fast) === 'c1,c2,c5' && A.fast[1][0] < 350 && A.fast[2][0] < 500, A.fast);
  ok('в базе — последнее место, c5', A.db === 'c5', A.db);
  ok('эхо первого переноса пришло во время второго — назад карточка не прыгает', cols(A.echo) === 'c1,c3', A.echo);
  ok('доску начали перечитывать до переноса — старый список её не возвращает', cols(A.old) === 'c2', A.old);
  ok('база отказала — карточка вернулась на место', cols(A.no) === 'c5,c2', A.no);
  ok('отметили «готово» — карточка сразу в «Готово»', soon(A.dn) && cols(A.dn) === 'c5', A.dn);
  ok('утвердили переносом — сразу в «Готово»', soon(A.rv) && cols(A.rv) === 'c5', A.rv);
  ok('выбрали проверяющего — карточка сразу «На проверке»', soon(A.pick) && cols(A.pick) === 'c4', A.pick);

  console.log('\n[B] задача проекта — во всех разделах');
  const B = await page.evaluate(async () => { const out = {}, all = () => [pst('t4'), (OP.tasks.find(t => t.id === 't4') || {}).status, DEADLINES[0].status, DEADLINES[0].bucket].join();
    out.pl = await watchLane('t4', 900, async () => { const p = opMove('t4', 'c5', null); out.now = all(); await p; }); out.after = all();
    const mv = window.tTaskMove('t4', 'active'); out.pr = all(); await W(60); out.lane = lane('t4'); await mv; out.pr2 = all();
    __fail = true; const no = window.tTaskMove('t4', 'done'); out.no1 = all(); await no; await W(60); out.no2 = all() + '|' + lane('t4'); __fail = false; return out; });
  ok('из Планёрки в «Готово» — в проекте и в «Дедлайнах» в тот же миг', B.now === 'done,done,done,done', B.now);
  ok('карточка с доски не пропадает', cols(B.pl) === 'c5', B.pl);
  ok('и после ответа базы — то же', B.after === 'done,done,done,done', B.after);
  ok('из проекта «В работу» — в Планёрке и в «Дедлайнах» в тот же миг', B.pr === 'active,active,active,future' && B.lane === 'c3' && B.pr2 === B.pr, B);
  ok('база отказала — во всех разделах прежний статус', B.no1 === 'done,done,done,done' && B.no2 === 'active,active,active,future|c3', B);

  console.log('\n[C] перенёс коллега');
  const C = await page.evaluate(async () => { const out = {}, all = () => [pst('t3'), OP.tasks.find(t => t.id === 't3').status].join(), rt = r => tskRemote({ eventType: 'UPDATE', table: 'project_tasks', new: r });
    window.renders = 0; const f = renderDeadlines; rt({ id: 't3', project_id: 'p1', status: 'done', board_column_id: 'c5', board_pos: 5, completed_at: new Date(OP.nowOverride).toISOString() }); out.s = all(); await W(60); out.l = lane('t3');
    rt({ id: 't1', project_id: null, status: 'active', board_column_id: 'c3', board_pos: 5 }); await W(60); out.ag = lane('t1');
    const p = window.tTaskMove('t4', 'wait'); rt({ id: 't4', project_id: 'p1', status: 'active', board_column_id: 'c3', board_pos: 1 }); out.mine = pst('t4'); await p; rt({ id: 't4', project_id: 'p1', status: 'active', board_column_id: 'c3', board_pos: 1 }); out.mine2 = pst('t4');
    tskBorn({ id: 'nn', project_id: 'p1', title: 'Новая', status: 'wait', assignee_id: 'u1', assignees: ['u1'], subtasks: [], attachments: [], created_at: new Date(OP.nowOverride).toISOString() }); await W(60); out.born = [lane('nn'), !!PROJECTS[0]._tasks.find(t => t.id === 'nn')]; return out; });
  ok('задача проекта — сразу в проекте и в Планёрке, без перечитывания', C.s === 'done,done' && C.l === 'c5', C);
  ok('дело агентства — сразу в своей колонке', C.ag === 'c3', C);
  ok('запоздалое эхо моего прошлого переноса карточку не возвращает', C.mine === 'wait' && C.mine2 === 'wait', C);
  ok('новая задача проекта — сразу и в Планёрке, и на доске проекта', C.born[0] === 'c1' && C.born[1], C);
  ok('ошибок на странице нет', errs.length === 0, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
