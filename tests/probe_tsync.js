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

  console.log('\n[D] быстрые переносы, отказы и очередь');
  const D = {}, scn = async (name, fn) => { const q = await b.newPage({ viewport: { width: 1800, height: 900 }, timezoneId: 'Asia/Tashkent' }); q.on('pageerror', e => errs.push(name + ' ' + String(e).slice(0, 200)));
    await q.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await q.waitForTimeout(900); await q.evaluate(OP_FAKE, NOW); await q.waitForTimeout(300); await q.evaluate(prep);
    await q.evaluate(() => { window.all4 = () => [pst('t4'), opTaskById('t4').status, lane('t4'), DEADLINES[0].status].join(); window.dbc = id => __db.tasks.find(t => t.id === id).board_column_id;
      window.key = k => { const c = document.querySelector('.op-card[data-tid="t1"]'); opCardKey({ key: k, altKey: true, target: c, currentTarget: c, preventDefault() {} }, 't1'); }; });
    D[name] = await q.evaluate(fn); await q.close(); };
  await scn('first', async () => { const o = SB.rpc; let n = 0; SB.rpc = async (f, a) => { if (f === 'update_project_task' && ++n === 1) { await W(600); return { data: null, error: { message: 'Failed to fetch' } }; } return o(f, a); };
    const p = tTaskMove('t4', 'active'); await W(150); const q = tTaskMove('t4', 'done'); await p; await W(50); const a = all4(); await q; await W(60); return [a, all4(), __db.tasks.find(t => t.id === 't4').status]; });
  await scn('both', async () => { __fail = true; const p = tTaskMove('t4', 'active'); await W(150); const q = tTaskMove('t4', 'done'); await p; await q; for (let i = 0; i < 20 && lane('t4') !== 'c2'; i++) await W(50); return all4(); });
  await scn('off', async () => { __fail = true; __loadFail = true; await opMove('t4', 'c5', null); const a = [opTaskById('t4').status, opTaskById('t4').completed_at || null, pst('t4')].join(); await opTimer('t4'); const t = opTaskById('t4'); return [a, [t.status, !!t.timer_started, pst('t4')].join()]; });
  await scn('mid', async () => { OP_IO.loadTasks = async () => { await W(30); const r = __db.tasks.map(x => Object.assign({}, x)); await W(30); return r; }; return watchLane('t4', 2000, async () => { tTaskMove('t4', 'active'); await W(500); tTaskMove('t4', 'done'); await W(130); opLoadTasks().then(opPaint); }); });
  await scn('gate', async () => { const g = opGateMiss; window.opGateMiss = function (t, c) { return c && c.id === 'c5' ? ['due'] : g.apply(null, arguments); }; const l = await watchLane('t1', 2400, async () => { opMove('t1', 'c2', null); await W(100); opMove('t1', 'c3', null); await W(100); opMove('t1', 'c5', null); }); return [l, dbc('t1')]; });
  await scn('ask', async () => { await watchLane('t1', 2400, async () => { opMove('t1', 'c2', null); await W(100); opMove('t1', 'c3', null); await W(100); opMove('t1', 'c4', null); }); const w = !!document.querySelector('#ov-pd2.on'); pd2Close(); await W(100); return [w, lane('t1'), dbc('t1')]; });
  await scn('keys', async () => { const l = await watchLane('t1', 2400, async () => { key('ArrowRight'); await W(100); key('ArrowRight'); await W(100); key('ArrowLeft'); }); return [l, dbc('t1')]; });
  await scn('rule', async () => { const au = [], f = opAuRun; window.opAuRun = async function (t, a, c) { au.push(a + '>' + c); return f.apply(null, arguments); }; opRv = { id: 't2', col: 'c4', pos: 1, pid: '', was: 'c1' }; opRvPick('t2', 'pm', 'u3'); await W(150); opMove('t2', 'c5', null); await W(2600); return au.join(); });
  await scn('col', async () => { opMove('t1', 'c2', null); await W(100); opMove('t1', 'c3', null); await W(100); __db.cols = __db.cols.filter(c => c.id !== 'c3'); await opLoad(true); opPaint(); await W(2000); return [lane('t1'), dbc('t1')].join(); });
  await scn('tmr', async () => watchLane('t1', 2400, async () => { opTimer('t1'); await W(150); opMove('t1', 'c5', null); }));
  await scn('make', async () => { const f = OP_IO.addProject; OP_IO.addProject = async p => { await W(300); return f(p); }; const seen = []; const iv = setInterval(() => { const c = [...document.querySelectorAll('.op-card')].find(x => x.textContent.includes('Новая-икс')), l = c && lane(c.dataset.tid); if (l && seen[seen.length - 1] !== l) seen.push(l); }, 8);
    await opCreate({ kind: 'pr', proj: 'p1', title: 'Новая-икс', col: 'c2', who: ['u1'], tg: false }); opPaint(); await W(300); clearInterval(iv); return [seen.join(), PROJECTS[0]._tasks.filter(t => t.title === 'Новая-икс').length, OP.tasks.filter(t => t.title === 'Новая-икс').length].join(); });
  await scn('snd', async () => { const s = []; window.ntfPlay = k => s.push(k); opMove('t1', 'c2', null); await W(100); opMove('t1', 'c3', null); await W(100); opMove('t1', 'c3', 't7'); await W(2400); return s.join(); });
  await scn('twice', async () => { opRv = { id: 't2', col: 'c4', pos: 1, pid: '', was: 'c1' }; __calls.length = 0; opRvPick('t2', 'pm', 'u3'); await W(150); opMove('t2', 'c5', null); await W(100); opMove('t2', 'c3', null); await W(3000);
    return [__calls.filter(c => c[0] === 'reviewDrop').map(c => c[2]).join(), __calls.filter(c => c[0] === 'notify' && c[2] === 'review_verdict').map(c => c[3].status).join(), dbc('t2')].join('|'); });
  await scn('tg', async () => { const f = OP_IO.notify; OP_IO.notify = async (...a) => { await W(4000); return f(...a); }; opRv = { id: 't2', col: 'c4', pos: 1, pid: '', was: 'c1' }; opRvPick('t2', 'pm', 'u3'); await W(1200); return watchLane('t2', 300, () => { opMove('t2', 'c5', null); }); });
  await scn('hang', async () => { TMV.wait = 800; const o = SB.rpc; let n = 0; SB.rpc = (f, a) => f === 'update_project_task' && ++n === 1 ? new Promise(() => {}) : o(f, a); tTaskMove('t4', 'active'); await W(100); await tTaskMove('t4', 'done'); await W(60); return [all4(), __db.tasks.find(t => t.id === 't4').status].join(); });
  await scn('slow', async () => { const o = SB.rpc; SB.rpc = async (f, a) => { await W(3100); return o(f, a); }; OP.loaded = false; const p = tTaskMove('t4', 'active'), q = tTaskMove('t4', 'done'); await W(3300);
    tskRemote({ eventType: 'UPDATE', table: 'project_tasks', new: { id: 't4', project_id: 'p1', status: 'active', board_column_id: 'c3', board_pos: 1 } }); const a = pst('t4'); await p; await q; return [a, pst('t4')].join(); });
  ok('на проверке передумали дважды — решение одно, последнее: «вернули», без ложного «утверждено»', D.twice === 'c3|changes|c3', D.twice);
  ok('Telegram отвечает 4 секунды — карточка его не ждёт', soon(D.tg) && cols(D.tg) === 'c5', D.tg);
  ok('первый запрос завис — второй перенос всё равно записан', D.hang === 'done,done,c5,done,done', D.hang);
  ok('база отвечает дольше 3 секунд — эхо первого переноса второй не отменяет', D.slow === 'done,done', D.slow);
  ok('из двух переносов база отвергла первый — везде остаётся второй, и в базе он же', D.first.join('|') === 'done,done,c5,done|done,done,c5,done|done', D.first);
  ok('отвергла оба — везде то, что было до них', D.both === 'wait,wait,c2,wait', D.both);
  ok('связи нет и перечитать нельзя — ни «Готово», ни идущего таймера не осталось', D.off[0] === 'wait,,wait' && D.off[1] === 'wait,false,wait', D.off);
  ok('доску перечитали между двумя записями — карточка не прыгает назад', cols(D.mid) === 'c3,c5', D.mid);
  ok('третья колонка не приняла по условиям — второй перенос в силе, на экране и в базе', cols(D.gate[0]) === 'c2,c3' && D.gate[1] === 'c3', D.gate);
  ok('«На проверке» третьей — спросили проверяющего, передумали: карточка на втором месте', D.ask.join() === 'true,c3,c3', D.ask);
  ok('Alt+→ → ← подряд — считаются от места на экране: c2', cols(D.keys[0]) === 'c2,c3,c2' && D.keys[1] === 'c2', D.keys);
  ok('правила «На проверке» сработали раньше правил «Готово», каждое один раз', D.rule === 'c1>c4,c4>c5', D.rule);
  ok('колонку удалили, пока перенос ждал, — карточка видна там, где она в базе', D.col === 'c2,c2', D.col);
  ok('запустили таймер и тут же унесли в «Готово» — назад не прыгает', cols(D.tmr) === 'c3,c5', D.tmr);
  ok('новая задача проекта — сразу в выбранной колонке, одна в проекте и одна в Планёрке', D.make === 'c2,1,1', D.make);
  ok('перестановка внутри колонки мелодию не повторяет', D.snd === 'dtr7,dtr1', D.snd);
  ok('ошибок на странице нет', errs.length === 0, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
