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
    q.insert = (row) => { (Array.isArray(row) ? row : [row]).forEach(r => window.__ins.push({ t, row: r })); return { then: (r, j) => done({ data: null, error: null }).then(r, j) }; };
    q.then = (r, j) => done({ data: t === 'time_logs' ? (window.__logsDb || []) : [], error: null }).then(r, j);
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
    { id: 't5', project_id: 'p1', title: 'Исполнитель только в составе', status: 'active', assignee_id: null, assignees: ['m2'], time_spent: 0, timer_started: ago(10) },
    { id: 't6', project_id: 'p1', title: 'Запущена вчера в 23:30, работа до 15:00', status: 'active', assignee_id: 'm1', assignees: ['m1'], time_spent: 0, timer_started: null },
    { id: 't7', project_id: 'p1', title: 'Помидор 25 мин, пауза через 40', status: 'active', assignee_id: 'm1', assignees: ['m1'], time_spent: 100, timer_started: ago(40), timer_plan_sec: 1500 },
    { id: 't8', project_id: 'p1', title: 'Помидор 25 мин, «Готово» через 10', status: 'active', assignee_id: 'm1', assignees: ['m1'], time_spent: 0, timer_started: ago(10), timer_plan_sec: 1500 },
  ], _stages: [], _todaySec: 0 });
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
    const today = PROJECTS[0]._todaySec;
    await window.tTaskMove('t5', 'review');
    const logs5 = window.__ins.filter(x => x.t === 'time_logs' && x.row.task_id === 't5').map(x => x.row);
    /* через полночь: местная полночь — 19:00 UTC накануне (Ташкент) */
    const t6 = PROJECTS[0]._tasks.find(t => t.id === 't6');
    const mid = new Date(); mid.setHours(0, 0, 0, 0);
    t6.timer_started = new Date(mid.getTime() - 30 * 60000).toISOString();
    await window.tTimerPause('t6');
    const logs6 = window.__ins.filter(x => x.t === 'time_logs' && x.row.task_id === 't6').map(x => ({ seconds: x.row.seconds, before: new Date(x.row.started_at).getTime() < mid.getTime() }));
    /* «Сегодня» читается из журнала: работа без человека в него входит */
    window.__logsDb = [{ member_id: null, seconds: 1800, kind: 'work' }, { member_id: 'm1', seconds: 1200, kind: 'work' }, { member_id: 'm1', seconds: 500, kind: 'break' }];
    const fromDb = await window.tLoadProjectToday('p1');
    /* помидор: засчитывается не больше плана, отрезок в журнал пишет база (миграция 20261214160000) */
    window.__rpc.length = 0; const today0 = PROJECTS[0]._todaySec;
    await window.tTimerPause('t7'); await window.tTaskMove('t8', 'done');
    const pomo = { logs: window.__ins.filter(x => x.t === 'time_logs' && (x.row.task_id === 't7' || x.row.task_id === 't8')).length,
      t7: PROJECTS[0]._tasks.find(t => t.id === 't7').time_spent, t8: PROJECTS[0]._tasks.find(t => t.id === 't8').time_spent,
      sent: window.__rpc.filter(x => x.fn === 'update_project_task').map(x => x.args.patch.time_spent), today: PROJECTS[0]._todaySec - today0 };
    return { logs, t1spent: t1.time_spent, today, logs5, logs6, fromDb, mid: mid.getTime(), now: Date.now(), pomo };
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

  console.log('\n[E] «Сегодня» на открытой доске не проседает');
  /* 30 + 20 + 15 минут, остановленных сейчас, — всё сегодняшнее: 3900 с */
  ok('остановили таймеры — «Сегодня» сразу выросло на 65 минут', R.today === 3900, R.today);
  ok('по журналу «Сегодня» — вся работа, и без человека тоже (перерыв не считается): 50 минут', R.fromDb === 3000, R.fromDb);

  console.log('\n[F] исполнитель только в составе');
  ok('часы записаны на него, а не «без человека»', R.logs5.length === 1 && R.logs5[0].member_id === 'm2' && R.logs5[0].seconds === 600, R.logs5);

  console.log('\n[G] таймер через полночь');
  const hrs = (R.now - R.mid) / 1000;
  ok('отрезок разделён по полуночи: 30 минут — вчера, остальное — сегодня',
    R.logs6.length === 2 && R.logs6.some(l => l.before && l.seconds === 1800) && R.logs6.some(l => !l.before && l.seconds === hrs), R.logs6);

  console.log('\n[H] помидор у задачи проекта');
  ok('пауза через 40 мин у помидора на 25 — засчитано 25 мин: 100 + 1500 = 1600, «Готово» через 10 мин — 600', R.pomo.t7 === 1600 && R.pomo.t8 === 600 && JSON.stringify(R.pomo.sent) === '[1600,600]', R.pomo);
  ok('отрезки помидора кабинет в журнал не пишет — их пишет база', R.pomo.logs === 0, R.pomo);
  ok('«Сегодня» на доске сразу выросло на 25 + 10 мин = 2100 с', R.pomo.today === 2100, R.pomo);

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
