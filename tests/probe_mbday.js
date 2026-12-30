/* probe_mbday — кабинет агентства на телефоне: «Сегодня», доска одной колонкой, статус и таймер в окне задачи.

   На бумаге (14.12, 12:00, владелец u1 — Нур-Ислам, образец из op_fake): мои открытые — t1 (18.12), t4 (сегодня 15:00),
   t6 (сегодня 18:00, таймер с 10:35:50 → 1:24:10). Просрочено моих 0, на сегодня 2. На проверке t8 без проверяющего —
   решает владелец: 1. Просрочено у команды: t5 — 1. Колонки: Inbox 3, Сегодня 2, В работе 2, На проверке 1;
   после закрытия и возврата t4 (задача проекта) — Inbox 4, Сегодня 1; после «Принять» открытых 7.
   Подменяется только дверь наружу (OP_IO) и список встреч. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (w = 390, h = 844, me) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 700, hasTouch: w < 700, timezoneId: 'Asia/Tashkent' }), p = await c.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000);
    await p.evaluate(setup, { projects: 2, tasks: 2, ops: 10 }); await p.evaluate(OP_FAKE, NOW);
    await p.evaluate(me => { localStorage.clear(); OP.loaded = false; if (me) { window.__me = Object.assign({}, window.__me, me); window.ME = window.__me; } PROJECTS = [];
      window.tLoadBookings = async () => { const n = +opNow(), B = (id, title, a, b, who, o) => Object.assign({ id, title, startsAt: n + a * 6e4, endsAt: n + b * 6e4, members: who.map(i => ({ id: i })) }, o);
        window.BOOKINGS = [B('b1', 'Созвон <b>по январю</b>', 60, 105, ['u1']), B('b2', 'Чужая встреча', 60, 90, ['u2']), B('b3', 'Уже прошла', -90, -30, ['u1']), B('b4', 'Отменённая', 90, 120, ['u1'], { status: 'cancelled' })]; };
      window.dispatchEvent(new Event('resize')); agNav('planner'); mbStart(); }, me);
    await p.waitForTimeout(900); return p;
  };
  let p = await open();
  const day = () => p.evaluate(() => { const e = document.getElementById('mb-today'), q = s => [...e.querySelectorAll(s)]; return { on: getComputedStyle(e).display, under: getComputedStyle(document.getElementById('content-ag')).display, n: q('.mb-n b').map(x => x.textContent), h: q('h2').map(x => x.textContent), rows: q('.mb-list .mb-r').map(x => x.textContent.trim()), run: (q('[data-mbrun]')[0] || {}).textContent, ids: q('.mb-r[data-tid]').map(x => x.dataset.tid + (x.classList.contains('done') ? '+' : '')) }; });

  console.log('[1] «Сегодня»');
  let D = await day();
  ok('первый экран на телефоне — «Сегодня», раздел под ним скрыт', D.on === 'block' && D.under === 'none', D);
  ok('просрочено 0, на сегодня 2, ждёт вас 1', D.n.join() === '0,2,1', D.n);
  ok('идущая задача показана отдельно, таймер 1:24:10', D.run === '1:24:10', D.run);
  ok('в «Мои задачи» — t4; идущая t6 там не повторяется', D.ids.join() === 't4', D.ids);
  ok('встречи — только мои, не прошедшие и не отменённые; название экранировано', D.rows.filter(x => /Созвон <b>по январю<\/b>/.test(x) && /^13:00/.test(x)).length === 1 && !D.rows.some(x => /Чужая|прошла|Отменённая/.test(x)), D.rows);
  ok('руководителю — «Просрочено у команды: 1 задача»', D.rows.some(x => /Просрочено у команды1 задача/.test(x)), D.rows);
  await p.click('#mb-today .mb-ck'); await p.waitForTimeout(500); D = await day();
  ok('кружок закрывает задачу t4: одна запись в базу, задача остаётся внизу отмеченной', D.ids.join() === 't4+' && await p.evaluate(() => __calls.filter(c => c[0] === 'moveProject').map(c => c[1] + c[2]).join()) === 't4done', D.ids);
  await p.evaluate(() => { window.__moves = { t4: 'c2' }; });   /* журнал переносов: в «Готово» t4 пришла из c2 */
  await p.click('#mb-today .mb-ck'); await p.waitForTimeout(500);
  ok('передумали — t4 снова в ожидании (задача проекта — в первой колонке статуса, как на компьютере), второй таймер не пошёл', await p.evaluate(() => { const t = OP.tasks.find(t => t.id === 't4'); return t.status === 'wait' && t.board_column_id === 'c1' && opRunningAll().map(x => x.id).join() === 't6'; }));
  await p.evaluate(() => { window.__dec = []; OP_IO.decide = async (id, v) => { __dec.push(id + v); const t = __db.tasks.find(x => x.id === id); t.status = 'done'; t.board_column_id = 'c5'; t.completed_at = new Date(OP.nowOverride).toISOString(); return { ok: true, status: 'done' }; }; });
  await p.click('#mb-today .mb-s .mb-b.go'); await p.waitForTimeout(600); D = await day();
  ok('«Принять» утверждает t8 одним решением, счётчик «Ждёт вас» — 0', await p.evaluate(() => __dec.join()) === 't8approve' && D.n[2] === '0', [D.n]);

  console.log('[2] доска одной колонкой');
  await p.click('#m-tabbar [data-m=planner]'); await p.waitForTimeout(500);
  const B1 = await p.evaluate(() => ({ day: document.body.classList.contains('mb-day'), lanes: document.querySelectorAll('#content-ag .op-lane').length, chips: [...document.querySelectorAll('.mb-chips .mb-chip')].map(x => x.textContent), cards: [...document.querySelectorAll('#content-ag .op-card')].map(x => x.dataset.tid), top: Math.round(document.querySelector('#content-ag .op-card').getBoundingClientRect().top) }));
  ok('колонка на экране одна, «В работе»; остальные — кнопками с числами', B1.lanes === 1 && B1.cards.join() === 't6,t7' && B1.chips.slice(0, 4).join() === 'Все 7,Inbox 4,Сегодня 1,В работе 2', B1);
  ok('первая карточка — в верхней четверти экрана (выше 211 px)', B1.top < 211, B1.top);
  await p.click('.mb-chip[data-mbc="c1"]'); await p.waitForTimeout(300);
  const swipe = (id, dx) => p.evaluate(async ([id, dx]) => { const c = document.querySelector(`#content-ag .op-card[data-tid="${id}"]`), r = c.getBoundingClientRect(), y = r.top + 30, T = x => new Touch({ identifier: 1, target: c, clientX: x, clientY: y }), f = (n, x) => c.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: n === 'touchend' ? [] : [T(x)], changedTouches: [T(x)] }));
    f('touchstart', 60); f('touchmove', 80); f('touchmove', 60 + dx); const u = document.querySelector('.mb-under'); const s = u && u.textContent; f('touchend', 60 + dx); await new Promise(r => setTimeout(r, 700)); return s; }, [id, dx]);
  const s1 = await swipe('t1', 60);
  ok('короткое движение (60 px) только подсказывает, куда уйдёт карточка: «Сегодня», сама она на месте', s1 === 'Сегодня' && await p.evaluate(() => OP.tasks.find(t => t.id === 't1').board_column_id) === 'c1', s1);
  await swipe('t1', 140);
  ok('смахнули на 140 px — карточка в следующей колонке, окно задачи не открылось', await p.evaluate(() => OP.tasks.find(t => t.id === 't1').board_column_id === 'c2' && !document.querySelector('#ov-pd2.on')));
  await p.click('#m-tabbar [data-m=today]'); await p.evaluate(() => mbGo('team')); await p.waitForTimeout(500);
  ok('«Просрочено у команды» открывает список просроченных: t5; фильтр сбрасывается одной кнопкой', await p.evaluate(() => { const a = [...document.querySelectorAll('#content-ag .op-card')].map(x => x.dataset.tid).join(); document.querySelector('.mb-fl .mb-l').click(); return a === 't5' && !OP.flt && document.querySelectorAll('#content-ag .op-card').length === 7; }));

  console.log('[3] окно задачи и «+»');
  await p.evaluate(() => opOpen('t1')); await p.waitForTimeout(400);
  await p.evaluate(() => { const i = document.getElementById('op-tw-title'); i.value = 'Новое имя'; i.dispatchEvent(new Event('input', { bubbles: true })); [...document.querySelectorAll('.mb-tw .mb-chip')].find(x => x.textContent === 'В работе').click(); }); await p.waitForTimeout(600);
  ok('поменяли название и колонку — сохранились обе правки: t1 «Новое имя», «В работе»', await p.evaluate(() => { const t = __db.tasks.find(t => t.id === 't1'); return t.status === 'active' && t.title === 'Новое имя' && !document.querySelector('#ov-pd2.on'); }));
  await p.evaluate(() => opOpen('t2')); await p.waitForTimeout(300); await p.evaluate(() => [...document.querySelectorAll('.mb-tw .mb-chip')].find(x => x.textContent === 'Сегодня').click()); await p.waitForTimeout(500);
  ok('ничего не меняли — t2 сразу в колонке «Сегодня», окно остаётся открытым', await p.evaluate(() => OP.tasks.find(t => t.id === 't2').board_column_id === 'c2' && !!document.querySelector('#ov-pd2.on') && document.querySelector('.mb-tw .mb-chip.on').textContent === 'Сегодня'));
  await p.evaluate(() => { const i = document.getElementById('op-tw-title'); i.value = 'Акт сверен'; i.dispatchEvent(new Event('input', { bubbles: true })); [...document.querySelectorAll('.mb-tw .mb-chip')].find(x => x.textContent === 'На проверке').click(); }); await p.waitForTimeout(400);
  ok('«На проверке» у дела агентства: окно спрашивает проверяющего, новое название на месте', await p.evaluate(() => document.getElementById('op-tw-title').value === 'Акт сверен' && !!document.getElementById('op-tw-rv')));
  await p.evaluate(() => opTwClose()); await p.waitForTimeout(300); await p.click('#mb-fab'); await p.waitForTimeout(300); await p.click('.mb-nt [data-n=full]'); await p.waitForTimeout(500);
  ok('«+» → «Подробно» открывает окно новой задачи', await p.evaluate(() => !!document.querySelector('#ov-pd2.on #op-tw') && !OP.tw.id));

  await p.evaluate(() => { opTwClose(); agNav('planner'); mbCol('c1'); }); await p.waitForTimeout(400); await swipe('t3', 60); await p.waitForTimeout(600); await p.click('#content-ag .op-card[data-tid="t3"] .op-ct'); await p.waitForTimeout(400);
  ok('после короткого смахивания первое же касание открывает задачу', await p.evaluate(() => !!document.querySelector('#ov-pd2.on') && OP.tw.id === 't3'));
  await p.evaluate(() => opTwClose()); await p.waitForTimeout(300);
  ok('доску просят перерисовать посреди жеста — он доводится до конца, t3 в следующей колонке', await p.evaluate(async () => { const c = document.querySelector('#content-ag .op-card[data-tid="t3"]'), T = x => new Touch({ identifier: 1, target: c, clientX: x, clientY: 300 }), f = (n, x) => c.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: n === 'touchend' ? [] : [T(x)], changedTouches: [T(x)] }));
    f('touchstart', 60); f('touchmove', 90); opPaint(); f('touchmove', 220); f('touchend', 220); await new Promise(r => setTimeout(r, 700)); return OP.tasks.find(t => t.id === 't3').board_column_id === 'c2'; }));
  await p.evaluate(() => mbToday(true)); await p.waitForTimeout(300); await p.evaluate(() => { window.BOOKINGS.find(b => b.id === 'b1').endsAt = +opNow() - 1000; MB.min = 0; }); await p.waitForTimeout(1300);
  ok('встреча закончилась — сама уходит с «Сегодня»', await p.evaluate(() => !/Созвон/.test(document.getElementById('mb-today').textContent)));
  await p.setViewportSize({ width: 900, height: 420 }); await p.waitForTimeout(500);
  const L = await p.evaluate(() => [MB.on, document.querySelectorAll('#content-ag .op-lane').length, !!document.querySelector('.mb-bar')]); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500);
  ok('повернули телефон — обычная доска с 5 колонками; повернули обратно — снова «Сегодня»', L.join() === 'false,5,false' && await p.evaluate(() => MB.on && document.querySelector('.mb-bar') !== null), L);

  console.log('[4] роли, ширина, компьютер');
  p = await open(390, 844, { id: 'u2', full_name: 'Мираншах', role: 'member' }); D = await day();
  ok('сотрудник видит свой день: просрочено 1 (t5), на сегодня 1 (t4), решать нечего; строк о команде нет', D.n.join() === '1,1,0' && !D.rows.some(x => /команды|Проекты/.test(x)) && !D.h.includes('Ждёт вашего решения'), D);
  const AL = await p.evaluate(async () => { const t = OP.tasks.find(t => t.id === 't4'); t.status = 'active'; t.board_column_id = 'c3'; t.timer_started = new Date(+opNow() - 36e5).toISOString(); t.timer_by = 'u1'; MB.h = ''; mbPaint(); const a = !!document.querySelector('#mb-today .mb-r[data-tid="t4"] .mb-tm'); opOpen('t4'); const b = !!document.querySelector('.mb-twt'); opTwClose(); const o = window.agCanViewRaw; window.agCanViewRaw = m => m !== 'calendar' && o(m); agNav('calendar'); const c = MB.on; window.agCanViewRaw = o; return [a, b, c]; });
  ok('на общей задаче идёт таймер другого — кнопки паузы нет ни в списке, ни в окне; раздел без доступа не закрывает «Сегодня»', AL.join() === 'false,false,true', AL);
  p = await open(360, 740); const bad = [];
  for (const [k, go] of [['сегодня', () => mbToday(true)], ['доска', () => agNav('planner')], ['фильтры', () => mbSheet('f')], ['окно', () => { mbSheetClose(true); opOpen('t4'); }]]) { await p.evaluate(go); await p.waitForTimeout(500);
    bad.push(...await p.evaluate(k => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push(k + ': страница вбок'); document.querySelectorAll('#mb-today .mb-n span,#mb-today .mb-b,#mb-today h2,.mb-bar .op-btn,.mb-tw .mb-b,#m-tabbar span').forEach(e => { if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') o.push(k + ': ' + e.textContent); }); return o; }, k)); }
  ok('на ширине 360 ничего не обрезано и страница не ездит вбок', !bad.length, bad);

  console.log('[5] фильтры: одна строка и лист снизу');
  p = await open(); await p.evaluate(() => agNav('planner')); await p.waitForTimeout(500);
  const F = () => p.evaluate(() => ({ sheet: !!document.querySelector('#mb-fs .op-fbar'), n: document.querySelectorAll('.op-fbar').length, cards: [...document.querySelectorAll('#content-ag .op-card')].map(x => x.dataset.tid).join() }));
  ok('в Задачах фильтров на экране нет, пока их не открыли', await p.evaluate(() => document.querySelector('.op-fbar').getClientRects().length === 0));
  await p.click('.mb-bar .mb-ib'); await p.waitForTimeout(400); await p.fill('#op-s', 'кампан'); await p.waitForTimeout(500);
  ok('поиск в листе: набрали «кампан» — на доске t6, лист открыт, курсор в поле, ряд фильтров один', JSON.stringify(await F()) === JSON.stringify({ sheet: true, n: 1, cards: 't6' }) && await p.evaluate(() => document.activeElement.id === 'op-s' && !!document.activeElement.closest('#mb-fs')), await F());
  await p.click('.mb-fsd'); await p.waitForTimeout(400);
  ok('«Готово» закрывает лист; на кнопке фильтров — «1»', await p.evaluate(() => !document.querySelector('#mb-fs') && document.querySelector('.mb-bar .mb-ib i').textContent === '1'));
  await p.evaluate(() => { mbClear(); }); const rows = {};
  for (const m of ['team', 'tools', 'kb', 'calc', 'finance', 'leaderboard', 'content']) { await p.evaluate(m => { window.__me.agencyModules = { finance: true }; if (typeof AX !== 'undefined') AX.view = 'posts'; agNav(m); }, m); await p.waitForTimeout(900);
    rows[m] = await p.evaluate(m => { const g = mbTbGet(m), h = g.box ? Math.round(g.box.getBoundingClientRect().height) : 0, vis = g.nodes.filter(e => e.getClientRects().length).length, X = document.getElementById('content-ag').getBoundingClientRect(); mbSheet('f'); const s = document.querySelectorAll('#mb-fs .mb-f').length; mbSheetClose(true); return [h, vis, s === g.nodes.length && s > 0, mbTbGet(m).nodes.length === g.nodes.length, document.documentElement.scrollWidth <= innerWidth]; }, m); }
  ok('семь разделов: панель не выше 140 px, поля не на экране, все уходят в лист и возвращаются', Object.values(rows).every(r => r[0] > 0 && r[0] <= 140 && r[1] === 0 && r[2] && r[3] && r[4]), rows);
  await p.evaluate(() => agNav('team')); await p.waitForTimeout(700); await p.click('.ti-bar .mb-fb'); await p.waitForTimeout(400);
  await p.evaluate(() => [...document.querySelectorAll('#mb-fs .segm button')].find(x => /^7 дней/.test(x.textContent.trim())).click()); await p.waitForTimeout(500);
  ok('Команда: выбрали «7 дней» — раздел пересчитан, лист открыт, на кнопке «7 дней»', await p.evaluate(() => !!document.querySelector('#mb-fs .segm') && /7 дней/.test(document.querySelector('#mb-fs .segm .on').textContent) && /7 дней/.test(document.querySelector('.ti-bar .mb-fb').textContent)));
  await p.evaluate(() => { mbSheetClose(true); agNav('tools'); }); await p.waitForTimeout(700); await p.click('#mb-fab'); await p.waitForTimeout(400);
  ok('Инструменты: «+» предлагает «Категория», «YouTube» и «Добавить»', await p.evaluate(() => [...document.querySelectorAll('#mb-fs.add .mb-fsb button')].map(x => x.textContent.trim()).join() === 'Категория,YouTube,Добавить'));
  p = await open(1440, 900);
  ok('на компьютере всё прежнее: «Сегодня» и «+» нет, доска со всеми 5 колонками', await p.evaluate(() => !MB.on && document.querySelectorAll('#content-ag .op-lane').length === 5 && getComputedStyle(document.getElementById('content-ag')).display !== 'none' && !(document.getElementById('mb-fab') && document.getElementById('mb-fab').getClientRects().length)));
  ok('ошибок в консоли нет', !errs.length, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
