/* probe_opreassign — в готовой задаче Планёрки сменили ответственного: новому приходит «Новая задача» в Telegram.
   Раньше сообщение уходило только при создании, а смена через окно задачи проходила молча. База — op_fake.js, вошёл Нур-Ислам u1. */
const { chromium } = require('playwright'), { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' })).newPage(), errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW); await page.evaluate(() => agNav('planner')); await page.waitForTimeout(500);
  /* открыть задачу, поменять ответственных (и, если надо, название), сохранить; вернуть, кому и что ушло */
  const save = (pr, who, o = {}) => page.evaluate(async ([pr, who, o]) => { window.__tgOff = o.off || [];
    const t = OP.tasks.find(x => !!x.project_id === pr && x.status !== 'done' && x.status !== 'review'), was = { a: t.assignee_id, s: t.assignees }; t.assignee_id = o.from ? o.from[0] : 'u1'; t.assignees = o.from || ['u1'];
    __calls.length = 0; opTwOpen(t.id); OP.tw.who = who; if (o.title) OP.tw.title = o.title; await opTwSave(); await new Promise(r => setTimeout(r, 120));
    const n = __calls.filter(c => c[0] === 'notify').map(c => ({ to: c[1], ev: c[2], id: c[3].task_id === t.id, title: c[3].title, pr: c[3].project_id || '' })), r = { n, title: t.title, pid: t.project_id || '', now: opWho(t), toast: String(window.__toasts || '') };
    t.assignee_id = was.a; t.assignees = was.s; return r; }, [pr, who, o]);
  let r = await save(false, ['u2']);
  ok('дело агентства отдали Мираншаху — ему «Новая задача» с названием', r.now.join() === 'u2' && r.n.length === 1 && r.n[0].to === 'u2' && r.n[0].ev === 'new_task' && r.n[0].id && r.n[0].title === r.title, r);
  r = await save(true, ['u2']); ok('задача проекта — то же, и проект указан', r.n.length === 1 && r.n[0].to === 'u2' && r.n[0].pr === r.pid && !!r.pid, r);
  r = await save(false, ['u2', 'u3'], { from: ['u2'] }); ok('добавили второго — пишем только ему, прежнему второй раз нет', r.n.map(x => x.to).join() === 'u3', r);
  r = await save(false, ['u1'], { from: ['u2'] }); ok('забрали себе — себе не пишем', r.n.length === 0, r);
  r = await save(false, ['u2'], { from: ['u2'], title: 'Другое название' }); ok('поменяли только название — никому', r.n.length === 0, r);
  r = await save(false, ['u2'], { off: ['u2'] }); ok('у человека нет Telegram — так и сказано', /не подключил Telegram/.test(r.toast), r.toast);
  ok('ошибок страницы нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
