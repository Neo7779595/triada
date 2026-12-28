/* probe_oproles — у задачи две роли: исполнитель (исполнители) и проверяющий. Проверяющего назначают заранее.
   Охраняет бота и уведомления: «Новая задача» уходит только исполнителям, проверяющему — «Просят проверить» и только когда задачу отправили на проверку;
   исполнители в базе на прежнем месте (assignee_id, assignees); перенос по доске проверяющего не стирает; чужая роль не навязывается тому, кому база её не даст. */
const { chromium } = require('playwright'); const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent', reducedMotion: 'reduce' })).newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200); await p.evaluate(OP_FAKE, NOW); await p.waitForTimeout(300);
  const calls = k => p.evaluate(k => __calls.filter(c => c[0] === k), k), reset = () => p.evaluate(() => { __calls.length = 0; (window.__toasts || []).length = 0; }), wait = ms => p.waitForTimeout(ms || 250), db = id => p.evaluate(id => __db.tasks.find(t => t.id === id), id);
  const pick = async id => { await p.click('#op-tw-rv'); await p.click('#op-tw .op-tw-pick [data-k="rv-' + id + '"]'); };

  console.log('[1] новое дело агентства: Мираншах делает, Стажёр проверяет');
  await p.evaluate(() => opNewTask()); await p.fill('#op-tw-title', 'Смонтировать ролик'); await p.click('#op-tw [data-k="who-stack"]'); await p.click('#op-tw [data-k="who-u2"]'); await p.click('#op-tw [data-k="who-u1"]'); await pick('u3');
  ok('роли видны: исполнитель Мираншах, проверяющий Стажёр', await p.evaluate(() => [...document.querySelectorAll('.op-tw-ppl .op-tw-pn')].map(e => e.textContent).join() === 'Мираншах' && document.querySelector('#op-tw-rv .op-tw-nm').textContent === 'Стажёр' && !document.querySelector('.op-tw-pick')));
  await reset(); await p.click('#op-tw .op-tw-ok'); await wait(); let a = await calls('addAgency'), n = await calls('notify'); const row = a[0] && a[0][1];
  ok('в базу: исполнитель на прежнем месте, проверяющий — в своём поле', a.length === 1 && row.assignee_id === 'u2' && row.assignees.join() === 'u2' && row.review_by === 'u3' && row.review_kind === 'pm' && row.status === undefined, row);
  ok('в Telegram «Новая задача» — только исполнителю; проверяющего раньше времени не дёргаем', n.length === 1 && n[0][1] === 'u2' && n[0][2] === 'new_task', n);
  const id = await p.evaluate(() => __db.tasks[__db.tasks.length - 1].id);

  console.log('[2] по доске и на проверку');
  await reset(); await p.evaluate(id => opMove(id, 'c3', null), id); await wait(400);
  ok('перенесли «В работу» — проверяющий на месте', (await db(id)).status === 'active' && (await db(id)).review_by === 'u3' && !(await calls('updAgency')).some(c => 'review_by' in c[2]), [await db(id), await calls('updAgency')]);
  await reset(); await p.evaluate(id => opMove(id, 'c4', null), id); await wait(500); n = await calls('notify'); const t = await db(id);
  ok('бросили на «На проверке» — не переспрашивает: отправлено Стажёру, он получил «Просят проверить» один раз', !(await p.$('#ov-pd2.on .pkrv')) && t.status === 'review' && t.review_by === 'u3' && n.length === 1 && n[0][1] === 'u3' && n[0][2] === 'review_request' && n[0][3].task_id === id, [n, t.status]);
  await p.evaluate(id => opOpen(id), id); await wait();
  ok('на проверке проверяющего уже не сменить — там решают', await p.evaluate(() => document.getElementById('op-tw-rv').disabled && /Стажёр/.test(document.getElementById('op-tw-rv').textContent)));
  await p.evaluate(() => opTwClose());

  console.log('[3] правка и задача проекта');
  await reset(); await p.evaluate(() => opOpen('t2')); await wait(); await pick('u2'); await p.click('#op-tw .op-tw-ok'); await wait(); a = await calls('updAgency');
  ok('назначили заранее — уходит только проверяющий, сообщений нет', a.length === 1 && JSON.stringify(a[0][2]) === '{"review_by":"u2","review_kind":"pm"}' && !(await calls('notify')).length, a);
  await reset(); await p.evaluate(() => opOpen('t2')); await wait(); await pick(''); await p.click('#op-tw .op-tw-ok'); await wait(); a = await calls('updAgency');
  ok('сняли — в базе пусто', a.length === 1 && JSON.stringify(a[0][2]) === '{"review_by":null,"review_kind":null}', a);
  await reset(); await p.evaluate(() => { opNewTask(); opTwKind('pr'); }); await wait(); await p.fill('#op-tw-title', 'Обложки'); await pick('u3'); await p.click('#op-tw .op-tw-ok'); await wait(400); a = await calls('addProject'); const pp = await calls('projPatch');
  ok('задача проекта: создаётся как раньше, проверяющий — отдельной записью', a.length === 1 && !('review_by' in a[0][1]) && pp.length === 1 && JSON.stringify(pp[0][2]) === '{"review_by":"u3","review_kind":"pm"}', [a, pp]);

  /* исполнитель, не автор: выбрал проверяющего под «На проверке», передумал и вернул колонку — сохраняется остальное */
  const Q = await p.evaluate(async () => { const keep = window.opMe, me = Object.assign({}, opMe(), { id: 'u2', role: 'member', is_director: false, is_pm: false }), t = OP.tasks.find(x => x.id === 't2'), d = __db.tasks.find(x => x.id === 't2'), was = [t.created_by, t.assignee_id, t.assignees]; window.opMe = () => me; [t, d].forEach(x => Object.assign(x, { created_by: 'u1', assignee_id: 'u2', assignees: ['u2'], review_by: null, review_kind: null })); __calls.length = 0;
    try { opTwOpen('t2'); const o = { l0: document.getElementById('op-tw-rv').disabled }; opTwCol('c4'); o.l1 = document.getElementById('op-tw-rv').disabled; opTwRv('u3'); opTwCol(OP.tw.orig.col); o.rv = OP.tw.rv; OP.tw.title = 'Новое имя'; await opTwSave(); o.sent = __calls.filter(c => c[0] === 'updAgency').map(c => Object.keys(c[2]).join()); return o; } finally { window.opMe = keep; } });
  ok('исполнитель выбирает проверяющего, только отправляя на проверку; вернул колонку — выбор снят, остальное сохранилось', Q.l0 && !Q.l1 && Q.rv === '' && Q.sent.join('|') === 'title', Q);

  console.log('[4] перенос задачи проекта: что уходит в базу');
  const M = await p.evaluate(async () => { const out = [], o = SB.rpc, L = window.LIVE; const P = { id: 'zz', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [{ id: 'q1', project_id: 'zz', title: 'x', status: 'wait', review_by: 'u3', review_kind: 'pm', time_spent: 0 }] }; const was = PROJECTS.slice(); PROJECTS.push(P);
    SB.rpc = async (f, a) => { if (f === 'update_project_task') out.push(a.patch); return { data: null, error: null }; }; const go = window.__REAL_MOVE || window.tTaskMove;
    await go('q1', 'active'); const k = P._tasks[0].review_by; await go('q1', 'review', { review_kind: 'pm', review_by: 'u3' }); await go('q1', 'active'); SB.rpc = o; PROJECTS.length = 0; was.forEach(x => PROJECTS.push(x)); return { a: 'review_by' in out[0], k, b: out[2] && out[2].review_by, n: out.length }; });
  ok('«Ожидание» → «В работе» проверяющего не трогает, возврат с проверки — снимает, как раньше', M.a === false && M.k === 'u3' && M.b === '' && M.n === 3, M);

  console.log('[5] кто кого может');
  const R = await p.evaluate(() => { const o = window.tMe, me = Object.assign({}, opMe(), { id: 'u2', role: 'member', is_director: false, is_pm: true }); const keep = window.opMe; window.opMe = () => me; const out = {}; try { opNewTask(); OP.tw.pick = 'rv'; opTwPaint(); out.self = !!document.querySelector('[data-k="rv-u2"]'); out.others = document.querySelectorAll('.op-tw-pick .op-qp-o').length; opTwClose(); } finally { window.opMe = keep; } return out; });
  ok('не руководитель себя проверяющим не ставит (база не даст), остальных — может', R.self === false && R.others >= 2, R);
  await p.evaluate(() => { opNewTask(); for (let i = 0; i < 7; i++) OP.team.push({ id: 'z' + i, full_name: 'Сотрудник ' + i, role: 'member' }); opTwPick('who'); }); await p.fill('.op-tw-pkq', 'сотрудник 3');
  ok('в списке — поиск и сколько у кого задач', await p.evaluate(() => [...document.querySelectorAll('.op-tw-pick .op-qp-o')].filter(e => e.offsetHeight).length === 1 && document.querySelector('.op-tw-pkq').offsetHeight >= 40 && /\d+ задач|свободен/.test(document.querySelector('.op-tw-pick .op-tw-ld').textContent)));
  ok('ошибок страницы нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
