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
   Задачи: t1 150, t2 60, t3 30. Сегодня в фокусе: 90 + 30 + 30 = 150 → «2:30».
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
    /* выдача — как у PostgREST: order по полю, gt, limit; сверху — не больше max строк за запрос */
    let max = 1000; const calls = [];
    const q = (tbl) => { let lim = 1e9, gt = null, ord = null; const api = { select() { return api; }, order(f) { ord = f; return api; }, limit(n) { lim = n; return api; },
      gt(f, v) { gt = v; return api; },
      then(res, rej) { calls.push([tbl, gt]); let all = (rows[tbl] || []).slice(); if (ord === 'id') all.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        if (gt != null) all = all.filter(x => x.id > gt);
        /* между страницами «другое устройство» перетаскивает задачи — порядок по pos поменялся, по id нет */
        if (tbl === 'planner_tasks' && gt != null) rows.planner_tasks.forEach(t => { t.pos = -t.pos; });
        return Promise.resolve({ data: all.slice(0, Math.min(lim, max)), error: null }).then(res, rej); } }; return api; };
    const was = window.SB; window.SB = { from: q }; let r, r2;
    try { r = await PL_IO.load(); max = 300; r2 = await PL_IO.load(); } finally { window.SB = was; }
    return { tasks: r.tasks.length, logs: (r.logs || []).length, uniq: new Set(r.tasks.map(t => t.id)).size, pages: calls.filter(c => c[0] === 'planner_tasks').length,
      tasks300: r2.tasks.length, uniq300: new Set(r2.tasks.map(t => t.id)).size };
  });
  ok('2500 задач приходят все, без повторов, хотя между страницами задачи перетаскивают', A.tasks === 2500 && A.uniq === 2500, A);
  ok('1200 отрезков времени приходят все', A.logs === 1200, A);
  ok('выдача в проекте меньше 1000 строк (300) — всё равно приходят все 2500', A.tasks300 === 2500 && A.uniq300 === 2500, A);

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
    return { focus: ((document.querySelector('.pl-dfocus') || {}).textContent || '').trim(), sub: ((document.querySelector('.pl-dfsub') || {}).textContent || '').trim(), play: !!document.querySelector('.pl-dplan .pl-drow[data-tid="t1"] .pl-dplay'),
      stopOn: !!document.querySelector('.pl-dplan .pl-drow[data-tid="t3"] .pl-dplay.on') }; });
  /* сегодня в фокусе 150 мин → крупно «2:30»; время сегодня дали L1, хвост L2 (00:00–00:30) и L5 — три таймера;
     вчера с 00:00 до 12:00 отрезков нет (L2 начался в 23:30) */
  ok('в «Моём дне» — в фокусе сегодня крупно «2:30»', B2.focus === '2:30', B2);
  ok('под ним — из чего время и сколько было вчера к этому часу: «3 таймера. Вчера к этому часу — ничего.»', B2.sub === '3 таймера. Вчера к этому часу — ничего.', B2.sub);
  ok('у строк плана — запуск таймера; у идущей — остановка', B2.play && B2.stopOn, B2);

  console.log('\n[C] статистика');
  const C = await page.evaluate(async () => { plSetView('stats'); plSetPeriod(7); await new Promise(z => setTimeout(z, 100));
    const box = document.querySelector('.pl-focus'); if (!box) return null;
    const parts = r => [...r.children].map(c => c.textContent.trim()).filter(Boolean).join(' ');
    return { total: (box.querySelector('.pl-focus-n') || {}).textContent, cats: [...box.querySelectorAll('.pl-focus-cat')].map(parts),
      tasks: [...box.querySelectorAll('.pl-focus-task')].map(parts) }; });
  ok('время в фокусе за 7 дней — «4 ч»', C && C.total === '4 ч', C);
  ok('по сферам: Семья 2 ч 30 мин, Карьера 1 ч, без сферы 30 мин', C && JSON.stringify(C.cats) === JSON.stringify(['Семья 2 ч 30 мин', 'Карьера 1 ч', 'Без сферы 30 мин']), C);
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

  console.log('\n[E2] пауза');
  /* Пауза закрывает идущий отрезок (время уже посчитано), «Продолжить» открывает новый на той же задаче.
     Таймер t1: 13:00 старт, 13:20 пауза → отрезок 20 мин; продолжить в 13:30 → старт таймера без длины.
     Помодоро t2: 14:00 старт на 25 мин, 14:06:20 пауза → прошло 380 с, осталось 1500 − 380 = 1120 с = 18 мин 40 с,
     на экране «осталось 18:40»; «Продолжить» — помодоро на ⌈1120 / 60⌉ = 19 мин. «Стоп» на паузе ничего в базу не пишет. */
  const P = await page.evaluate(async () => {
    const at = t => { PL.nowOverride = '2026-12-10T' + t + '+05:00'; window.__plNow = PL.nowOverride; };
    const bar = () => ((document.querySelector('.pl-tbar') || {}).textContent || '').replace(/\s+/g, ' ').trim();
    plSetView('board'); __plCalls.length = 0; at('13:00:00'); await plTimerStart('t1'); await new Promise(z => setTimeout(z, 50));
    at('13:20:00'); plTick(); const r = { pauseBtn: !!document.querySelector('.pl-tbar .pl-tpause') };
    document.querySelector('.pl-tbar .pl-tpause').click(); await new Promise(z => setTimeout(z, 150));
    const l1 = __plDB.logs.filter(x => x.task_id === 't1').pop();
    r.pausedBar = !!document.querySelector('.pl-tbar.paused'); r.focusResume = !!(document.activeElement && document.activeElement.classList.contains('pl-tresume'));
    Object.assign(r, { stop1: __plCalls.filter(c => c[0] === 'timerStop').length, len1: (new Date(l1.ended_at) - new Date(l1.started_at)) / 6e4, run1: !!plRunning(), bar1: bar(),
      saved: (() => { try { return !!localStorage.getItem('pl.pause.' + plUid()); } catch (_) { return null; } })() });
    at('13:30:00'); __plCalls.length = 0; document.querySelector('.pl-tbar .pl-tresume').click(); await new Promise(z => setTimeout(z, 150));
    r.resume1 = __plCalls.find(c => c[0] === 'timerStart'); r.run2 = (plRunning() || {}).task_id; r.paused2 = !!PL.pause;
    r.focusPause = !!(document.activeElement && document.activeElement.classList.contains('pl-tpause'));
    await plTimerStop(); __plCalls.length = 0;
    at('14:00:00'); await plTimerStart('t2', 'pomodoro'); await new Promise(z => setTimeout(z, 50));
    at('14:06:20'); plTick(); document.querySelector('.pl-tbar .pl-tpause').click(); await new Promise(z => setTimeout(z, 150));
    r.bar3 = bar(); __plCalls.length = 0; document.querySelector('.pl-tbar .pl-tresume').click(); await new Promise(z => setTimeout(z, 150));
    r.resume3 = __plCalls.find(c => c[0] === 'timerStart');
    at('14:07:00'); document.querySelector('.pl-tbar .pl-tpause').click(); await new Promise(z => setTimeout(z, 150));
    __plCalls.length = 0; document.querySelector('.pl-tbar .pl-tstop').click(); await new Promise(z => setTimeout(z, 100));
    r.dropCalls = __plCalls.length; r.barGone = !document.querySelector('.pl-tbar'); r.cleared = !PL.pause;
    at('12:00:00'); return r; });
  ok('у идущего таймера — кнопка «Пауза»', P.pauseBtn, P);
  ok('пауза закрывает отрезок: в базу «стоп», отрезок 20 мин, таймер не идёт, полоса паузы с «Продолжить», запомнена на устройстве',
    P.stop1 === 1 && P.len1 === 20 && !P.run1 && P.pausedBar && /Продолжить/.test(P.bar1) && P.saved === true, P);
  ok('«Продолжить» — новый отрезок таймера на той же задаче', P.resume1 && P.resume1[1] === 't1' && P.resume1[2] === 'timer' && P.resume1[3] == null && P.run2 === 't1' && !P.paused2, P);
  ok('с клавиатуры: после «Пауза» фокус на «Продолжить», после «Продолжить» — на «Пауза»', P.focusResume && P.focusPause, P);
  ok('пауза помодоро через 6:20 — «осталось 18:40»', /осталось 18:40/.test(P.bar3), P.bar3);
  ok('«Продолжить» помодоро — на оставшиеся 19 минут (⌈18:40⌉)', P.resume3 && P.resume3[1] === 't2' && P.resume3[2] === 'pomodoro' && P.resume3[3] === 19, P.resume3);
  ok('«Стоп» на паузе: в базу ничего, полоса исчезла, пауза забыта', P.dropCalls === 0 && P.barGone && P.cleared, P);

  /* Пауза без связи: стоп не дошёл до базы — паузы нет, таймер идёт дальше (иначе пауза в базе засчиталась бы как работа), подсказка.
     Пауза сбрасывается: запустили другой таймер; задачу отметили сделанной; с другого устройства после паузы был таймер (отрезок позже паузы). */
  const P2 = await page.evaluate(async () => {
    const at = t => { PL.nowOverride = '2026-12-10T' + t + '+05:00'; window.__plNow = PL.nowOverride; };
    const key = () => { try { return localStorage.getItem('pl.pause.' + plUid()); } catch (_) { return null; } };
    const r = {}; window.__toasts = [];
    at('15:00:00'); await plTimerStart('t1'); const orig = PL_IO.timerStop; PL_IO.timerStop = async () => { throw new Error('Failed to fetch'); };
    at('15:10:00'); await plTimerPause(); PL_IO.timerStop = orig;
    r.netRun = (plRunning() || {}).task_id; r.netPaused = !!PL.pause || !!document.querySelector('.pl-tbar.paused'); r.netToast = window.__toasts.join(' | ');
    at('15:20:00'); await plTimerPause(); r.p1 = !!PL.pause;
    at('15:21:00'); await plTimerStart('t3'); r.otherClears = !PL.pause && !key();
    await plTimerStop(); at('15:30:00'); await plTimerStart('t1'); at('15:40:00'); await plTimerPause();
    __plDB.tasks.find(t => t.id === 't1').completed_at = '2026-12-10T15:41:00+05:00'; await plLoad(true); plPaint();
    r.doneClears = !PL.pause && !document.querySelector('.pl-tbar.paused') && !key();
    __plDB.tasks.find(t => t.id === 't1').completed_at = null; await plLoad(true);
    at('16:00:00'); await plTimerStart('t1'); at('16:10:00'); await plTimerPause();
    __plDB.logs.push({ id: 'Lx', task_id: 't2', kind: 'timer', planned_min: null, started_at: '2026-12-10T16:20:00+05:00', ended_at: '2026-12-10T16:30:00+05:00' });
    at('16:31:00'); await plLoad(true); plPaint(); r.otherDevClears = !PL.pause && !document.querySelector('.pl-tbar.paused');
    at('12:00:00'); return r; });
  ok('пауза без связи: таймер идёт дальше, паузы нет, подсказка «Нет связи — пауза не сохранилась»',
    P2.netRun === 't1' && !P2.netPaused && /Нет связи — пауза не сохранилась/.test(P2.netToast), P2);
  ok('пауза сбрасывается: запуск другого таймера, задача сделана, после паузы был таймер на другом устройстве',
    P2.p1 && P2.otherClears && P2.doneClears && P2.otherDevClears, P2);

  console.log('\n[G] сбои и гонки');
  const G1 = await page.evaluate(async () => {
    /* нет сети в конце помидора: перерыв, звук и сообщение — один раз; отрезок закрыт у себя; дозакрыт при следующей загрузке */
    PL.nowOverride = '2026-12-10T14:00:00+05:00'; window.__plNow = PL.nowOverride; await plTimerStart('t2', 'pomodoro');
    const orig = PL_IO.timerStop; let calls = 0; PL_IO.timerStop = async () => { calls++; throw new Error('Failed to fetch'); };
    window.__snd = []; window.__toasts = [];
    for (const s of ['00', '01', '02', '03', '04']) { PL.nowOverride = '2026-12-10T14:25:' + s + '+05:00'; await plTick(); }
    const r = { calls, snd: window.__snd.length, toasts: window.__toasts.slice(), running: !!plRunning(), brk: !!PL.brk };
    PL_IO.timerStop = orig; window.__plNow = '2026-12-10T14:26:00+05:00'; __plCalls.length = 0;
    await plLoad(true); await new Promise(z => setTimeout(z, 100));
    r.retry = __plCalls.filter(c => c[0] === 'timerStop').length; r.dbOpen = __plDB.logs.filter(l => !l.ended_at).length;
    r.len = (() => { const l = __plDB.logs.filter(x => x.task_id === 't2' && x.kind === 'pomodoro').pop(); return (new Date(l.ended_at) - new Date(l.started_at)) / 6e4; })();
    PL.brk = null; return r; });
  ok('нет сети в конце помидора — звук и «Помидор готов» один раз, повтор стопа не каждую секунду', G1.snd === 1 && G1.toasts.filter(t => t.indexOf('Помидор готов') >= 0).length === 1
    && G1.calls === 1 && !G1.running && G1.brk, G1);
  ok('при следующей загрузке отрезок дозакрыт в базе — ровно 25 минут', G1.retry === 1 && G1.dbOpen === 0 && G1.len === 25, G1);
  const G2 = await page.evaluate(async () => {
    /* устаревшая вкладка: здесь идёт помидор на t1, а с другого устройства запустили таймер на t3 */
    PL.nowOverride = '2026-12-10T15:00:00+05:00'; window.__plNow = PL.nowOverride; await plTimerStart('t1', 'pomodoro');
    window.__plNow = '2026-12-10T15:10:00+05:00'; await PL_IO.timerStart('t3', 'timer', null);   // «другое устройство»: прямо в базу, мимо состояния этой вкладки
    PL.nowOverride = '2026-12-10T15:25:00+05:00'; window.__plNow = PL.nowOverride; window.__snd = []; window.__toasts = [];
    await plTick(); await new Promise(z => setTimeout(z, 50));
    const r = { t3: __plDB.logs.some(l => l.task_id === 't3' && !l.ended_at), snd: window.__snd.length, local: !!plRunning() };
    await plLoad(true); const run = plRunning(); r.after = run && run.task_id;
    await plTimerStop(); PL.brk = null; return r; });
  ok('устаревшая вкладка в конце помидора не останавливает таймер, запущенный на другом устройстве', G2.t3 && G2.snd === 1 && !G2.local && G2.after === 't3', G2);
  const G3 = await page.evaluate(async () => {
    /* загрузка уже в пути — запустили таймер — загрузка пришла: таймер не пропал */
    PL.nowOverride = '2026-12-10T16:00:00+05:00'; window.__plNow = PL.nowOverride;
    let release; const gate = new Promise(z => { release = z; }); const orig = PL_IO.load; let first = true;
    PL_IO.load = async () => { const snap = await orig(); if (first) { first = false; await gate; } return snap; };
    const pending = plLoad(true); await new Promise(z => setTimeout(z, 20));
    await plTimerStart('t1'); release(); await pending; PL_IO.load = orig;
    const r = { run: (plRunning() || {}).task_id, bar: !!document.querySelector('.pl-tbar'), tick: !!PL.tickT };
    /* двойной клик по ▶ — один запрос */
    await plTimerStop(); __plCalls.length = 0; const a = plTimerStart('t2'), b2 = plTimerStart('t2'); await a; await b2;
    r.starts = __plCalls.filter(c => c[0] === 'timerStart').length; await plTimerStop(); return r; });
  ok('загрузка, начатая до запуска таймера, его не затирает', G3.run === 't1' && G3.bar && G3.tick, G3);
  ok('двойной клик по запуску — один запрос', G3.starts === 1, G3);
  const G4 = await page.evaluate(async () => {
    /* вышли, пока в конце помидора шёл стоп: следующему человеку — ни перерыва, ни звука, ни тиканья */
    PL.nowOverride = '2026-12-10T17:00:00+05:00'; window.__plNow = PL.nowOverride; await plTimerStart('t1', 'pomodoro');
    const orig = PL_IO.timerStop; let rel; PL_IO.timerStop = (id) => new Promise(z => { rel = () => z(orig(id)); });
    PL.nowOverride = '2026-12-10T17:25:00+05:00'; window.__snd = []; const tick = plTick(); await new Promise(z => setTimeout(z, 20));
    window.tMe = () => ({ id: 'u2', full_name: 'Б', role: 'member', agency_id: 'AG', permissions: {} }); plForget();
    window.__snd = []; rel(); await tick; await new Promise(z => setTimeout(z, 50)); PL_IO.timerStop = orig;
    const r = { brk: PL.brk, tick: !!PL.tickT, snd: window.__snd.length };
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' }); await plLoad(true); agNav('planner');
    return r; });
  ok('вышли, пока в конце помидора шёл стоп, — следующему ни перерыва, ни звука, ни тиканья', !G4.brk && !G4.tick && G4.snd === 0, G4);
  const G5 = await page.evaluate(async () => {
    /* фокус: ▶ в «Моём дне» и «Таймер» в окне задачи — фокус остаётся на кнопке таймера */
    plSetView('day'); await new Promise(z => setTimeout(z, 50));
    const b = document.querySelector('.pl-dplan .pl-drow[data-tid="t2"] .pl-dplay'); b.focus(); b.click(); await new Promise(z => setTimeout(z, 150));
    const r = { day: document.activeElement && document.activeElement.classList.contains('pl-dplay') && document.activeElement.closest('.pl-drow').dataset.tid };
    await plTimerStop(); plTaskOpen('t2'); await new Promise(z => setTimeout(z, 100));
    const s = document.querySelector('.pl-ttime .pl-tstart'); s.focus(); s.click(); await new Promise(z => setTimeout(z, 150));
    r.win = !!(document.activeElement && document.activeElement.closest('#pl-ttime')); r.live = !!document.querySelector('.pl-tbar[role]');
    await plTimerStop(); pd2Close(); return r; });
  ok('после запуска фокус остаётся на кнопке таймера — в «Моём дне» и в окне задачи', G5.day === 't2' && G5.win, G5);
  ok('часы на панели не зачитываются диктором каждую секунду', !G5.live, G5);

  console.log('\n[R] таймер в строке плана: пауза и время рядом');
  /* t3 без прежних отрезков. Старт 21:00:00 (позже всех отрезков в данных — иначе пауза снимается более поздним отрезком), «сейчас» 21:05:07 → время по задаче 5 мин 7 с = «05:07».
     Пауза — время то же «05:07», кнопка «Продолжить». Продолжили в 21:10:00, «сейчас» 21:11:00 → 5:07 + 1:00 = «06:07». */
  const R = await page.evaluate(async () => {
    const at = t => { PL.nowOverride = '2026-12-10T' + t + '+05:00'; window.__plNow = PL.nowOverride; };
    if (plRunning()) await plTimerStop(); plPauseDrop && plPauseDrop();
    __plDB.logs = __plDB.logs.filter(l => l.task_id !== 't3'); __plDB.tasks.find(t => t.id === 't3').completed_at = null; await plLoad(true);
    plSetView('day'); at('21:00:00'); await plTimerStart('t3'); at('21:05:07'); plPaint(); await new Promise(z => setTimeout(z, 100));
    const row = () => document.querySelector('.pl-dplan .pl-drow[data-tid="t3"]'), rr = e => e.getBoundingClientRect();
    const geo = () => { const b = row().querySelector('.pl-dplay'), t = row().querySelector('.pl-dtime'), x = row().querySelector('.pl-dx');
      return { lbl: b.getAttribute('aria-label'), time: t ? t.textContent.trim() : null, bh: Math.round(rr(b).height), bw: Math.round(rr(b).width), th: t ? Math.round(rr(t).height) : 0,
        sameRow: t ? Math.abs(rr(b).top - rr(t).top) < 1 : false, side: t ? rr(t).left > rr(b).right : false, xMid: Math.abs((rr(x).top + rr(x).bottom) / 2 - (rr(b).top + rr(b).bottom) / 2) <= 1 }; };
    const r = { run: geo() };
    row().querySelector('.pl-dplay').click(); await new Promise(z => setTimeout(z, 150));
    r.pause = Object.assign(geo(), { paused: !!row().querySelector('.pl-dtime.paused'), focus: document.activeElement === row().querySelector('.pl-dplay'), still: !plRunning() });
    at('21:10:00'); row().querySelector('.pl-dplay').click(); await new Promise(z => setTimeout(z, 150)); at('21:11:00'); plPaint();
    r.again = Object.assign(geo(), { run: (plRunning() || {}).task_id, pressed: row().querySelector('.pl-dplay').hasAttribute('aria-pressed') });
    r.pressed = row().querySelector('.pl-dplay').hasAttribute('aria-pressed');
    /* помодоро 25 мин: 21:20 старт, «сейчас» 21:23:30 → осталось 21:30; пауза — «21:30» замерло */
    await plTimerStop(); at('21:20:00'); await plTimerStart('t3', 'pomodoro'); at('21:23:30'); plPaint(); await new Promise(z => setTimeout(z, 50));
    r.pomo = row().querySelector('.pl-dtime').textContent.trim(); row().querySelector('.pl-dplay').click(); await new Promise(z => setTimeout(z, 150));
    r.pomoP = (row().querySelector('.pl-dtime') || {}).textContent; plPauseDrop();
    return r; });
  /* ноутбук 1000 px: идёт таймер — название не сжато (не уже 150 px): время уходит второй строкой, если карточка плана узкая */
  await page.setViewportSize({ width: 1000, height: 900 }); await page.waitForTimeout(150);
  const RT = await page.evaluate(async () => { PL.nowOverride = '2026-12-10T21:40:00+05:00'; window.__plNow = PL.nowOverride; await plTimerStart('t3');
    PL.nowOverride = '2026-12-10T21:41:00+05:00'; plPaint(); await new Promise(z => setTimeout(z, 50));
    const w = Math.round(document.querySelector('.pl-dplan .pl-drow[data-tid="t3"] .pl-dbody').getBoundingClientRect().width); await plTimerStop(); return w; });
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(150);
  ok('ноутбук 1000 px, идёт таймер: место под название не сжато (блок текста шире 150 px)', RT > 150, RT);
  /* 1280×800 (частый ноутбук): карточка плана шире 480 px — таймер остаётся в строке; время — плашкой по размеру, не полосой */
  await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(150);
  const RW = await page.evaluate(async () => { PL.nowOverride = '2026-12-10T21:50:00+05:00'; window.__plNow = PL.nowOverride; await plTimerStart('t3');
    PL.nowOverride = '2026-12-10T21:51:00+05:00'; plPaint(); await new Promise(z => setTimeout(z, 50));
    const row = document.querySelector('.pl-dplan .pl-drow[data-tid="t3"]'), t = row.querySelector('.pl-dtime').getBoundingClientRect(), b = row.querySelector('.pl-dbody').getBoundingClientRect();
    const o = { inline: Math.abs(t.top - row.querySelector('.pl-dplay').getBoundingClientRect().top) < 1 && t.left > b.right, tw: Math.round(t.width) }; await plTimerStop(); return o; });
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(150);
  ok('ноутбук 1280: таймер в строке, время — плашкой не шире 120 px', RW.inline && RW.tw <= 120, RW);
  ok('идёт таймер: «Пауза» и время «05:07» рядом, в один ряд, одной высоты 44 px; × — по центру той же строки',
    R.run.lbl === 'Пауза' && R.run.time === '05:07' && R.run.sameRow && R.run.side && R.run.bh === 44 && R.run.bw === 44 && R.run.th === 44 && R.run.xMid, R.run);
  ok('пауза: кнопка «Продолжить», время замерло на «05:07», таймер не идёт, фокус на кнопке', R.pause.lbl === 'Продолжить' && R.pause.time === '05:07' && R.pause.paused && R.pause.still && R.pause.focus, R.pause);
  ok('у «Пауза» нет состояния «нажата» — диктор не скажет «на паузе», пока таймер идёт', !R.again.pressed && !R.pressed, R);
  ok('помодоро в строке: осталось «21:30» (25:00 − 3:30), на паузе — те же «21:30»', R.pomo === '21:30' && R.pomoP === '21:30', R);
  ok('продолжили в 21:10, в 21:11 — «06:07» (5:07 + 1:00)', R.again.run === 't3' && R.again.lbl === 'Пауза' && R.again.time === '06:07', R.again);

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
