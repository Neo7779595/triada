/* probe_worklog — отработанное время попадает в журнал, даже если у задачи нет исполнителя.

   «Сегодня» на доске проекта и часы проекта считаются по журналу времени
   (time_logs), а «всего» — по самим задачам. Журнал пишется, когда таймер
   останавливают: задачу увели из «В работе» или поставили на паузу. Раньше
   запись молча не делалась, если у задачи не было исполнителя: в MATRAS за
   день так пропало почти 4 часа, и «Сегодня» показывал 1 ч 40 м при 5 ч 26 м
   работы. Работа без исполнителя — всё равно работа проекта: пишем её без
   человека (member_id пустой), чтобы не приписать часы тому, кто нажал.
   Подменены только клиент Supabase (записью) и время. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const NOW = new Date('2026-12-10T10:00:00Z').getTime();

const setup = (NOW) => {
  window.toast = () => {};
  window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  window.ME = window.tMe();
  window.__ins = []; window.__rpc = [];
  const done = (v) => Promise.resolve(v);
  window.SB.from = (t) => {
    const q = {};
    ['select', 'order', 'eq', 'in', 'gte', 'lte', 'gt', 'lt', 'limit', 'range', 'not', 'is'].forEach(k => { q[k] = () => q; });
    q.insert = (row) => { window.__ins.push({ t, row }); return { then: (r, j) => done({ data: null, error: null }).then(r, j) }; };
    q.then = (r, j) => done({ data: [], error: null }).then(r, j);
    return q;
  };
  window.SB.rpc = (fn, args) => { window.__rpc.push({ fn, args }); return done({ data: [], error: null }); };
  const ago = m => new Date(NOW - m * 60000).toISOString();
  PROJECTS.length = 0;
  PROJECTS.push({ id: 'p1', name: 'MATRAS PREMIER', status: 'active', _tasks: [
    { id: 't1', project_id: 'p1', title: 'Без исполнителя, в работе 30 мин', status: 'active', assignee_id: null, assignees: [], time_spent: 600, timer_started: ago(30) },
    { id: 't2', project_id: 'p1', title: 'С исполнителем, в работе 20 мин', status: 'active', assignee_id: 'm1', assignees: ['m1'], time_spent: 0, timer_started: ago(20) },
    { id: 't3', project_id: 'p1', title: 'Без исполнителя, пауза через 15 мин', status: 'active', assignee_id: null, assignees: [], time_spent: 0, timer_started: ago(15) },
    { id: 't4', project_id: 'p1', title: 'Ждёт — таймера нет', status: 'wait', assignee_id: null, assignees: [], time_spent: 0, timer_started: null },
  ], _stages: [] });
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.clock.setFixedTime(new Date(NOW));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup, NOW);

  const R = await page.evaluate(async () => {
    await window.tTaskMove('t1', 'done');
    await window.tTaskMove('t2', 'review');
    await window.tTimerPause('t3');
    await window.tTaskMove('t4', 'active');
    await new Promise(r => setTimeout(r, 50));
    const logs = window.__ins.filter(x => x.t === 'time_logs').map(x => x.row);
    const t1 = PROJECTS[0]._tasks.find(t => t.id === 't1');
    return { logs, t1spent: t1.time_spent };
  });
  const by = id => R.logs.filter(l => l.task_id === id);
  console.log('[A] задача без исполнителя увели из «В работе»');
  ok('30 минут работы записаны в журнал проекта', by('t1').length === 1 && by('t1')[0].seconds === 1800 && by('t1')[0].project_id === 'p1', by('t1'));
  ok('без человека — часы не приписаны тому, кто нажал', by('t1').length === 1 && by('t1')[0].member_id === null, by('t1'));
  ok('«всего» по задаче тоже выросло на 30 минут (было 10)', R.t1spent === 2400, R.t1spent);

  console.log('\n[B] задача с исполнителем — как раньше');
  ok('20 минут записаны на исполнителя', by('t2').length === 1 && by('t2')[0].seconds === 1200 && by('t2')[0].member_id === 'm1', by('t2'));

  console.log('\n[C] пауза у задачи без исполнителя');
  ok('15 минут до паузы записаны в журнал', by('t3').length === 1 && by('t3')[0].seconds === 900 && by('t3')[0].member_id === null, by('t3'));

  console.log('\n[D] лишнего не пишем');
  ok('задача, которая ждала, при взятии в работу запись не делает', by('t4').length === 0, by('t4'));
  ok('ровно три записи', R.logs.length === 3, R.logs);

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
