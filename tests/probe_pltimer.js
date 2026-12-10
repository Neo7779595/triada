/* probe_pltimer — Планёрка: таймер, помодоро, время в фокусе; загрузка больше 1000 строк.

   «Сейчас» — четверг 10 декабря 2026, 12:00, часы — Ташкент. Сферы: t1 — Семья, t2 — Карьера, t3 — без сферы.
   Отрезки (посчитано на бумаге):
     L1 t1 10.12 09:00–10:30 = 90 мин
     L2 t2 09.12 23:30–10.12 00:30 = 60 мин (30 из них — сегодня)
     L3 t1 03.12 23:00–04.12 01:00 = 120 мин (в 7 дней — с 04.12 00:00 — только 60)
     L4 t2 01.12 10:00–11:00 = 60 мин (вне 7 дней)
     L5 t3 идёт с 10.12 11:30 → к 12:00 — 30 мин
   За 7 дней (04.12 00:00 — сейчас): 90 + 60 + 60 + 30 = 240 мин = «4 ч».
   По сферам: Семья 90 + 60 = 150 → «2 ч 30 мин»; Карьера 60 → «1 ч»; без сферы 30 → «30 мин».
   Задачи: t1 150, t2 60, t3 30. Сегодня в фокусе: 90 + 30 + 30 = 150 → «2 ч 30 мин».
   Всего на карточке: t1 90 + 120 = 210 → «3 ч 30 мин»; t2 60 + 60 = 120 → «2 ч».
   Помодоро 25/5: старт в 12:00 → в 12:25:01 стоп, звук, перерыв до 12:30:01 → «Перерыв окончен».
   Загрузка: 2500 задач и 1200 отрезков при выдаче не больше 1000 строк за запрос — приходят все. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FAKE = fs.readFileSync(path.join(__dirname, 'planner_fake.js'), 'utf8');
const NOW = '2026-12-10T12:00:00+05:00';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  console.log('[A] загрузка больше 1000 строк');
  const A = await page.evaluate(async () => {
    /* настоящий PL_IO.load против выдачи «не больше 1000 строк за запрос», как у Supabase */
    const rows = { planner_columns: [{ id: 'c1', kind: 'inbox', name: 'Входящие', idx: 0 }], planner_categories: [],
      planner_tasks: Array.from({ length: 2500 }, (_, i) => ({ id: 't' + i, column_id: 'c1', title: 'T' + i, pos: i })),
      planner_time_logs: Array.from({ length: 1200 }, (_, i) => ({ id: 'l' + i, task_id: 't1', started_at: '2026-12-01T10:00:00Z', ended_at: '2026-12-01T10:01:00Z' })) };
    const calls = [];
    const q = (tbl) => { let lo = 0, hi = 1e9; const api = { select() { return api; }, order() { return api; }, range(a, z) { lo = a; hi = z; return api; },
      then(res, rej) { calls.push([tbl, lo, hi]); const all = rows[tbl] || []; return Promise.resolve({ data: all.slice(lo, Math.min(hi + 1, lo + 1000)), error: null }).then(res, rej); } }; return api; };
    const was = window.SB; window.SB = { from: q }; let r; try { r = await PL_IO.load(); } finally { window.SB = was; }
    return { tasks: r.tasks.length, logs: (r.logs || []).length, uniq: new Set(r.tasks.map(t => t.id)).size, pages: calls.filter(c => c[0] === 'planner_tasks').length };
  });
  ok('2500 задач приходят все (3 запроса по 1000), без повторов', A.tasks === 2500 && A.uniq === 2500 && A.pages === 3, A);
  ok('1200 отрезков времени приходят все', A.logs === 1200, A);

  await page.evaluate(FAKE);
  await page.evaluate(async (now) => {
    window.LIVE = false;
    window.toast = t => (window.__toasts = (window.__toasts || [])).push(String(t));
    window.__snd = []; window.ntfPlay = (k) => window.__snd.push(k);
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    window.ME = window.tMe();
    try { localStorage.clear(); } catch (_) {}
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('page-login').classList.add('hidden');
    document.getElementById('app-ag').classList.add('on');
    applyAgencyPerms();
    window.__plNow = now;
    const io = __plFake(); await io.bootstrap('classic');
    const db = __plDB, C = n => db.cols.find(c => c.name === n).id, G = n => db.cats.find(c => c.name === n).id;
    const T = (id, o) => db.tasks.push(Object.assign({ id, subtasks: [], links: [], description: null, due_date: null, due_time: null, priority: null, difficulty: null,
      category_id: null, completed_at: null, my_day: null, my_day_pos: 0, created_at: '2026-12-01T10:00:00+05:00', pos: 0, column_id: C('Сегодня') }, o));
    T('t1', { title: 'Позвонить маме', category_id: G('Семья'), my_day: '2026-12-10', my_day_pos: 1024 });
    T('t2', { title: 'Отчёт', category_id: G('Карьера'), my_day: '2026-12-10', my_day_pos: 2048 });
    T('t3', { title: 'Разобрать почту', my_day: '2026-12-10', my_day_pos: 3072 });
    const L = (id, task, s, e, o) => db.logs.push(Object.assign({ id, task_id: task, kind: 'timer', planned_min: null, started_at: s, ended_at: e }, o));
    L('L1', 't1', '2026-12-10T09:00:00+05:00', '2026-12-10T10:30:00+05:00');
    L('L2', 't2', '2026-12-09T23:30:00+05:00', '2026-12-10T00:30:00+05:00');
    L('L3', 't1', '2026-12-03T23:00:00+05:00', '2026-12-04T01:00:00+05:00');
    L('L4', 't2', '2026-12-01T10:00:00+05:00', '2026-12-01T11:00:00+05:00');
    L('L5', 't3', '2026-12-10T11:30:00+05:00', null);
    PL.nowOverride = now; await plLoad(true); agNav('planner'); plSetView('board'); await new Promise(z => setTimeout(z, 150));
  }, NOW);

  console.log('\n[B] на доске и в «Моём дне»');
  const B = await page.evaluate(() => {
    const chip = id => { const c = document.querySelector('.pl-card[data-tid="' + id + '"] .pl-time'); return c ? c.textContent.trim() : null; };
    return { t1: chip('t1'), t2: chip('t2'), t3: chip('t3'), t3on: !!document.querySelector('.pl-card[data-tid="t3"] .pl-time.on'),
      bar: ((document.querySelector('.pl-tbar') || {}).textContent || '').replace(/\s+/g, ' ').trim() };
  });
  ok('на карточках всего времени: «3 ч 30 мин» и «2 ч»', B.t1 === '3 ч 30 мин' && B.t2 === '2 ч', B);
  ok('на карточке с идущим таймером — живое время «30:00»', B.t3 === '30:00' && B.t3on, B);
  ok('над доской — идущий таймер: задача, время и «Стоп»', B.bar.indexOf('Разобрать почту') >= 0 && B.bar.indexOf('30:00') >= 0 && B.bar.indexOf('Стоп') >= 0, B.bar);
  const B2 = await page.evaluate(async () => { plSetView('day'); await new Promise(z => setTimeout(z, 100));
    return { focus: ((document.querySelector('.pl-dfocus') || {}).textContent || '').trim(), play: !!document.querySelector('.pl-dplan .pl-drow[data-tid="t1"] .pl-dplay'),
      stopOn: !!document.querySelector('.pl-dplan .pl-drow[data-tid="t3"] .pl-dplay.on') }; });
  ok('в «Моём дне» — «в фокусе сегодня 2 ч 30 мин»', B2.focus === 'в фокусе сегодня 2 ч 30 мин', B2);
  ok('у строк плана — запуск таймера; у идущей — остановка', B2.play && B2.stopOn, B2);

  console.log('\n[C] статистика');
  const C = await page.evaluate(async () => { plSetView('stats'); plSetPeriod(7); await new Promise(z => setTimeout(z, 100));
    const box = document.querySelector('.pl-focus'); if (!box) return null;
    const parts = r => [...r.children].map(c => c.textContent.trim()).filter(Boolean).join(' ');
    return { total: (box.querySelector('.pl-focus-n') || {}).textContent, cats: [...box.querySelectorAll('.pl-focus-cat')].map(parts),
      tasks: [...box.querySelectorAll('.pl-focus-task')].map(parts) }; });
  ok('время в фокусе за 7 дней — «4 ч»', C && C.total === '4 ч', C);
  ok('по сферам: Семья 2 ч 30 мин, Карьера 1 ч, без сферы 30 мин', C && JSON.stringify(C.cats) === JSON.stringify(['👨‍👩‍👧 Семья 2 ч 30 мин', '💼 Карьера 1 ч', 'Без сферы 30 мин']), C);
  ok('по задачам: Позвонить маме 2 ч 30 мин, Отчёт 1 ч, Разобрать почту 30 мин', C && JSON.stringify(C.tasks) === JSON.stringify(['Позвонить маме 2 ч 30 мин', 'Отчёт 1 ч', 'Разобрать почту 30 мин']), C);

  console.log('\n[D] таймер');
  const D = await page.evaluate(async () => {
    plSetView('day'); await new Promise(z => setTimeout(z, 50)); __plCalls.length = 0;
    document.querySelector('.pl-dplan .pl-drow[data-tid="t1"] .pl-dplay').click(); await new Promise(z => setTimeout(z, 150));
    const r = { start: __plCalls.find(c => c[0] === 'timerStart'), run: (plRunning() || {}).task_id, prev: __plDB.logs.find(l => l.id === 'L5').ended_at };
    PL.nowOverride = '2026-12-10T12:12:34+05:00'; plTick();
    r.bar = ((document.querySelector('.pl-tbar') || {}).textContent || '').replace(/\s+/g, ' ');
    document.querySelector('.pl-tbar .pl-tstop').click(); await new Promise(z => setTimeout(z, 150));
    r.stop = __plCalls.some(c => c[0] === 'timerStop'); r.after = !!plRunning(); r.barGone = !document.querySelector('.pl-tbar');
    return r; });
  ok('▶ в «Моём дне» запускает таймер на задаче; прежний закрыт', D.start && D.start[1] === 't1' && D.start[2] === 'timer' && D.run === 't1' && !!D.prev, D);
  ok('через 12:34 над доской — «12:34»', D.bar.indexOf('12:34') >= 0, D.bar);
  ok('«Стоп» останавливает, панель исчезает', D.stop && !D.after && D.barGone, D);

  console.log('\n[E] помодоро 25/5');
  const E = await page.evaluate(async () => {
    PL.nowOverride = '2026-12-10T12:00:00+05:00'; window.__plNow = PL.nowOverride; __plCalls.length = 0; window.__snd = []; window.__toasts = [];
    plTaskOpen('t2'); await new Promise(z => setTimeout(z, 100));
    document.querySelector('.pl-ttime .pl-tpomo').click(); await new Promise(z => setTimeout(z, 150));
    const r = { start: __plCalls.find(c => c[0] === 'timerStart') };
    PL.nowOverride = '2026-12-10T12:10:00+05:00'; plTick(); r.left = ((document.querySelector('.pl-tbar') || {}).textContent || '').replace(/\s+/g, ' ');
    PL.nowOverride = '2026-12-10T12:25:01+05:00'; window.__plNow = PL.nowOverride; plTick(); await new Promise(z => setTimeout(z, 150));
    r.stopped = __plCalls.some(c => c[0] === 'timerStop'); r.snd = window.__snd.slice(); r.toast1 = window.__toasts.join(' | ');
    r.brk = ((document.querySelector('.pl-tbar') || {}).textContent || '').replace(/\s+/g, ' ');
    r.logLen = (() => { const l = __plDB.logs.filter(x => x.task_id === 't2' && x.kind === 'pomodoro').pop(); return (new Date(l.ended_at) - new Date(l.started_at)) / 6e4; })();
    PL.nowOverride = '2026-12-10T12:30:02+05:00'; plTick(); await new Promise(z => setTimeout(z, 50));
    r.toast2 = window.__toasts.join(' | '); r.snd2 = window.__snd.length; r.barGone = !document.querySelector('.pl-tbar');
    pd2Close(); return r; });
  ok('«Помодоро» в окне задачи — запуск на 25 минут', E.start && E.start[1] === 't2' && E.start[2] === 'pomodoro' && E.start[3] === 25, E.start);
  ok('через 10 минут — «осталось 15:00»', E.left.indexOf('осталось 15:00') >= 0, E.left);
  ok('через 25 минут — остановлен (ровно 25 мин), звук и «перерыв 5 минут»', E.stopped && E.logLen === 25 && E.snd.length === 1 && E.toast1.indexOf('Помидор готов') >= 0 && E.brk.indexOf('Перерыв') >= 0, E);
  ok('через 5 минут перерыва — звук и «Перерыв окончен», панель исчезла', E.toast2.indexOf('Перерыв окончен') >= 0 && E.snd2 === 2 && E.barGone, E);
  const E2 = await page.evaluate(async () => {
    /* помодоро шёл, пока вкладка была закрыта: при открытии — тихо закрыть, без перерыва */
    __plDB.logs.push({ id: 'P0', task_id: 't3', kind: 'pomodoro', planned_min: 25, started_at: '2026-12-10T10:00:00+05:00', ended_at: null });
    PL.nowOverride = '2026-12-10T12:30:02+05:00'; window.__plNow = '2026-12-10T12:30:02+05:00'; window.__snd = []; window.__toasts = []; __plCalls.length = 0;
    await plLoad(true); plPaint(); plTick(); await new Promise(z => setTimeout(z, 150));
    return { stopped: __plCalls.some(c => c[0] === 'timerStop'), snd: window.__snd.length, brk: !!document.querySelector('.pl-tbar'), toast: window.__toasts.join(' | ') }; });
  ok('помодоро закончился, пока вкладка была закрыта, — закрыт тихо, без звука и перерыва', E2.stopped && E2.snd === 0 && !E2.brk && E2.toast.indexOf('пока вас не было') >= 0, E2);

  console.log('\n[F] сделано, выход');
  const F = await page.evaluate(async () => {
    PL.nowOverride = '2026-12-10T13:00:00+05:00'; window.__plNow = PL.nowOverride;
    await plTimerStart('t1'); const r = { run: (plRunning() || {}).task_id };
    await plDayDone('t1'); await new Promise(z => setTimeout(z, 150)); r.after = !!plRunning(); r.db = __plDB.logs.filter(l => !l.ended_at).length;
    await plTimerStart('t2');
    window.tMe = () => ({ id: 'u2', full_name: 'Б', role: 'member', agency_id: 'AG', permissions: {} }); plForget();
    r.logs = (PL.logs || []).length; r.bar = !!document.querySelector('.pl-tbar'); r.tick = !!PL.tickT;
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    return r; });
  ok('задачу с идущим таймером отметили сделанной — таймер остановлен и в кабинете, и в базе', F.run === 't1' && !F.after && F.db === 0, F);
  ok('после выхода — ни отрезков прежнего человека, ни панели, ни тиканья', F.logs === 0 && !F.bar && !F.tick, F);
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
