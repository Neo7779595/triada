/* probe_optouch — новая Планёрка, этап 6а: перетаскивание пальцем (docs/design/planner-ops.md, раздел 8, 6а).
   База — op_fake.js (14.12.2026, Нур-Ислам u1). Палец — события указателя с pointerType «touch».
   На бумаге: Inbox (c1) — тендер t1 (1024), акт t2 (2048), контент-план t3 (3072); «Сегодня» (c2) — съёмка t4 (1024),
   созвон t5 (2048).
   · подержали тендер и отпустили на своём месте (верхняя половина его же карточки) — он остаётся первым: записи нет;
   · подержали тендер, отпустили в «Сегодня» на верхней половине созвона — встаёт между съёмкой и созвоном:
     planner_task_place(t1, c2, (1024 + 2048) / 2 = 1536);
   · в «Моём дне» план — съёмка, запуск; ⋮⋮ запуска пальцем выше съёмки — порядок [t6, t4] → позиции 1024, 2048;
     у запуска сегодня уже 1024 — не пишем, съёмки в сегодняшнем плане нет — одна запись: t4 на 2048.
   1440×700 (этап 6д, фиксированная раскладка): раздел целиком не листается — шапка и заголовки колонок стоят. После переноса
   тендера в «Сегодня» там три карточки — съёмка, тендер, созвон (≈128 + 128 + 140 и два промежутка по 10 ≈ 416 px) при
   видимой части колонки ≈ 320 px — палец у её нижнего края листает колонку.
   Телефон 390 px: палец у правого края — доска листается вбок. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

async function open(b, vp, mobile) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tashkent', hasTouch: true, isMobile: !!mobile });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.removeItem('pl-ops-view:u1'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(300);
  return { page, errs };
}

(async () => {
  const b = await chromium.launch();
  let { page, errs } = await open(b, { width: 1440, height: 700 });
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const reset = () => page.evaluate(() => { __calls.length = 0; });
  /* палец: событие указателя в точке (как у браузера на телефоне) */
  const P = (type, x, y) => page.evaluate(([type, x, y]) => { const el = document.elementFromPoint(x, y) || document;
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })); }, [type, x, y]);
  const R = (sel) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), top: Math.round(r.top), h: Math.round(r.height) }; }, sel);
  const TM = (sel) => page.evaluate((sel) => { const e = new TouchEvent('touchmove', { bubbles: true, cancelable: true }); document.querySelector(sel).dispatchEvent(e); return e.defaultPrevented; }, sel);
  const lifted = () => page.evaluate(() => !!document.querySelector('.op-td-ghost'));
  const order = (c) => page.evaluate((c) => Array.from(document.querySelectorAll('.op-lane[data-cid="' + c + '"] .op-card')).map(x => x.dataset.tid).join(), c);

  console.log('[Д] доска');
  let c1 = await R('.op-card[data-tid="t1"]');
  await reset(); await P('pointerdown', c1.x, c1.top + 10);
  ok('до 0,35 с палец ещё прокручивает страницу (touchmove не отменён)', !(await TM('.op-card[data-tid="t1"]')));
  ok('долгое нажатие не открывает меню браузера', await page.evaluate(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('.op-card[data-tid="t1"]').dispatchEvent(e); return e.defaultPrevented; }));
  ok('пока держат — у карточки выключено перетаскивание браузера (iPad не перебьёт)', await page.evaluate(() => document.querySelector('.op-card[data-tid="t1"]').draggable === false));
  await page.waitForTimeout(450);
  ok('подержали 0,35 с — карточка поднялась (копия под пальцем, оригинал притушен)', await lifted() && await page.evaluate(() => document.querySelector('.op-card[data-tid="t1"]').classList.contains('drag')));
  ok('после подъёма страница под пальцем не едет (touchmove отменён)', await TM('.op-card[data-tid="t1"]'));
  ok('своё перетаскивание браузера в это время не начинается', await page.evaluate(() => { const e = new DragEvent('dragstart', { bubbles: true, cancelable: true }); document.querySelector('.op-card[data-tid="t1"]').dispatchEvent(e); return e.defaultPrevented; }));
  await P('pointerup', c1.x, c1.top + 10); await page.waitForTimeout(200);
  ok('отпустили на своём месте — тендер остался первым в Inbox, записи нет', !(await calls('place')).length && (await order('c1')) === 't1,t2,t3', [await calls('place'), await order('c1')]);
  ok('после переноса перетаскивание мышью у карточки вернулось', await page.evaluate(() => document.querySelector('.op-card[data-tid="t1"]').draggable === true));
  await page.waitForTimeout(700);

  c1 = await R('.op-card[data-tid="t1"]'); const t5 = await R('.op-card[data-tid="t5"]');
  await reset(); await P('pointerdown', c1.x, c1.y); await page.waitForTimeout(450);
  await page.evaluate(() => opPaint()); await page.waitForTimeout(50);              /* доска перерисовалась посреди переноса (правка коллеги) */
  await P('pointermove', t5.x, t5.top + 6); await page.waitForTimeout(50);
  ok('перерисовка посреди переноса: новый оригинал притушен и без перетаскивания браузера, «Сегодня» подсвечена', await page.evaluate(() => { const c = document.querySelector('.op-card[data-tid="t1"]'); return c.classList.contains('drag') && c.draggable === false && document.querySelector('.op-lane[data-cid="c2"]').classList.contains('over'); }));
  await P('pointerup', t5.x, t5.top + 6); await page.waitForTimeout(200);
  ok('отпустили на верхней половине созвона — тендер в «Сегодня» между съёмкой и созвоном: место 1536', JSON.stringify(await calls('place')) === '[["place","t1","c2",1536]]' && (await order('c2')) === 't4,t1,t5', [await calls('place'), await order('c2')]);
  ok('копия убрана, подсветка и «несём» сняты', await page.evaluate(() => !document.querySelector('.op-td-ghost,.op-lane.over,.op-card.drag') && !document.documentElement.classList.contains('op-td-on')));
  await page.evaluate(() => document.querySelector('.op-card[data-tid="t1"]').click()); await page.waitForTimeout(150);
  ok('щелчок от самого переноса окно задачи не открывает', await page.evaluate(() => !document.getElementById('op-tw')));
  await page.waitForTimeout(700);
  /* браузер мог и не прислать щелчок от переноса: тогда следующее касание (в пределах 0,6 с) — уже новый жест */
  const c2b = await R('.op-card[data-tid="t2"]');
  await reset(); await P('pointerdown', c2b.x, c2b.y); await page.waitForTimeout(450); await P('pointerup', c2b.x, c2b.y); await page.waitForTimeout(50);   /* подняли и положили на место */
  await P('pointerdown', c2b.x, c2b.y); await P('pointerup', c2b.x, c2b.y); await page.evaluate(() => document.querySelector('.op-card[data-tid="t2"]').click()); await page.waitForTimeout(200);
  ok('щелчка от переноса не было — следующее касание открывает окно сразу, без ожидания', await page.evaluate(() => !!document.getElementById('op-tw')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok('окно задачи закрылось', await page.evaluate(() => !document.getElementById('op-tw')));

  c1 = await R('.op-card[data-tid="t2"]');
  await reset(); await P('pointerdown', c1.x, c1.y); await page.waitForTimeout(100); await P('pointermove', c1.x, c1.y + 40); await page.waitForTimeout(450);
  await P('pointerup', c1.x, c1.y + 40); await page.waitForTimeout(150);
  ok('палец сдвинулся раньше 0,35 с — это прокрутка: ничего не поднялось и не переехало', !(await calls('place')).length && !(await lifted()));
  const c2a = await R('.op-card[data-tid="t2"]');
  await P('pointerdown', c2a.x, c2a.y); await page.waitForTimeout(100); await page.evaluate(() => opPaint()); await page.waitForTimeout(400);
  ok('перерисовка до подъёма: копия встала под палец, а не в угол экрана', await page.evaluate(([x, y]) => { const g = document.querySelector('.op-td-ghost'); if (!g) return false; const r = g.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }, [c2a.x, c2a.y]));
  await P('pointercancel', c2a.x, c2a.y); await page.waitForTimeout(100);
  ok('система прервала касание — копия, притушенность и «несём» сняты', await page.evaluate(() => !document.querySelector('.op-td-ghost,.op-card.drag') && !document.documentElement.classList.contains('op-td-on') && document.querySelector('.op-card[data-tid="t2"]').draggable === true));

  const sun = await R('.op-card[data-tid="t1"] .op-sun');
  await reset(); await P('pointerdown', sun.x, sun.y); await page.waitForTimeout(450);
  ok('кнопка ☀ внутри карточки перенос не начинает', !(await lifted()));
  await P('pointerup', sun.x, sun.y); await page.waitForTimeout(100);
  await page.evaluate(() => { document.querySelector('.op-card[data-tid="t2"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 8, pointerType: 'mouse', clientX: 10, clientY: 10 })); });
  await page.waitForTimeout(450);
  ok('мышь этим путём не поднимает (у неё обычное перетаскивание)', !(await lifted()));
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 8, pointerType: 'mouse' })));

  /* у края колонки: листается сама колонка, раздел стоит */
  const IN = '.op-lane[data-cid="c2"] .op-lane-b';
  const sc = await page.evaluate((IN) => { const c = document.getElementById('content-ag'), b = document.querySelector(IN), r = b.getBoundingClientRect();
    return { page: c.scrollHeight > c.clientHeight + 1, can: b.scrollHeight > b.clientHeight + 1, top: b.scrollTop, bottom: Math.round(r.bottom) }; }, IN);
  ok('на 1440×700 раздел целиком не листается, а в «Сегодня» карточек больше, чем видно (проверке края есть что листать)', !sc.page && sc.can, sc);
  c1 = await R('.op-card[data-tid="t4"]');   /* палец посередине карточки — там строка подзадач: карточку берут и за неё */
  await P('pointerdown', c1.x, c1.y); await page.waitForTimeout(450); await P('pointermove', c1.x, sc.bottom - 10); await page.waitForTimeout(400);
  ok('палец у нижнего края колонки — колонка сама листается вниз, раздел стоит', await page.evaluate(([IN, t]) => document.querySelector(IN).scrollTop > t && document.getElementById('content-ag').scrollTop === 0, [IN, sc.top]));
  await P('pointercancel', c1.x, sc.bottom - 10); await page.waitForTimeout(100);
  await page.evaluate((IN) => { document.querySelector(IN).scrollTop = 0; }, IN);
  /* низкое окно (ниже 560 px) — фиксированной раскладки нет: у края листается раздел, как раньше */
  { const ctx2 = await b.newContext({ viewport: { width: 1440, height: 520 }, timezoneId: 'Asia/Tashkent', hasTouch: true }); const p2 = await ctx2.newPage();
    await p2.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(1200); await p2.evaluate(OP_FAKE, NOW); await p2.waitForTimeout(300);
    const P2 = (type, x, y) => p2.evaluate(([type, x, y]) => { const el = document.elementFromPoint(x, y) || document;
      el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })); }, [type, x, y]);
    const r2 = await p2.evaluate(() => { const r = document.querySelector('.op-card[data-tid="t1"]').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + 20) }; });
    await P2('pointerdown', r2.x, r2.y); await p2.waitForTimeout(450); await P2('pointermove', r2.x, 520 - 10); await p2.waitForTimeout(400);
    ok('низкое окно 1440×520: палец у нижнего края — листается раздел (своей прокрутки у колонок нет)', await p2.evaluate(() => document.getElementById('content-ag').scrollTop > 0));
    await P2('pointercancel', r2.x, 510); await ctx2.close(); }

  console.log('[П] «Мой день»');
  await page.evaluate(() => { __db.tasks.find(x => x.id === 't6').due_time = '15:00'; OP.loaded = false; return opLoad(true).then(opPaint); });   /* один срок — порядок задаёт человек */
  await page.click('.op-vseg .op-btn:has-text("Мой день")'); await page.waitForTimeout(300);
  ok('в плане: съёмка, запуск (оба сегодня 15:00)', (await page.evaluate(() => Array.from(document.querySelectorAll('.op-day-plan .op-prow')).map(r => r.dataset.tid).join())) === 't4,t6');
  const g6 = await R('.op-prow[data-tid="t6"] .op-grip'), r4 = await R('.op-prow[data-tid="t4"]');
  await reset(); await P('pointerdown', g6.x, g6.y); await page.waitForTimeout(450);
  await P('pointermove', r4.x, r4.top + 4); await page.waitForTimeout(50);
  ok('над верхом «Съёмки» — перед ней раздвинулось место', await page.evaluate(() => { const h = document.querySelector('.op-day-plan .op-ph + .op-prow[data-tid="t4"]'); return !!h; }));
  await P('pointerup', r4.x, r4.top + 4); await page.waitForTimeout(200);
  ok('«Запуск» пальцем выше «Съёмки» — порядок «запуск, съёмка», одна запись: съёмка на 2048', JSON.stringify((await calls('dayPutMany')).map(x => x[1])) === '[[["t4",2048]]]'
    && (await page.evaluate(() => Array.from(document.querySelectorAll('.op-day-plan .op-prow')).map(r => r.dataset.tid).join())) === 't6,t4', await calls('dayPutMany'));
  await page.evaluate(() => { __db.tasks.find(x => x.id === 't6').due_time = '18:00'; OP.loaded = false; return opLoad(true).then(opPaint); }); await page.waitForTimeout(300);
  const solo = await R('.op-prow[data-tid="t6"] .op-grip'); await reset();
  await P('pointerdown', solo.x, solo.y); await page.waitForTimeout(450);
  const lifted2 = await page.evaluate(() => !!document.querySelector('.op-td-ghost'));
  await P('pointerup', solo.x, solo.y); await page.waitForTimeout(150);
  ok('сроки снова разные — ⋮⋮ нет, но строку берут за любое место: её можно унести в другой блок; отпустили на месте — записей нет', lifted2 && !(await page.evaluate(() => __calls.some(c => /^day/.test(c[0])))) && !(await page.$('.op-prow[data-tid="t6"] button.op-grip')));
  ok('без ошибок на странице (1440)', errs.length === 0, errs);

  console.log('[Т] телефон 390 px');
  ({ page, errs } = await open(b, { width: 390, height: 844 }, true));
  /* с 24.12.2026 на телефоне одна колонка на экран: перенос в другую — смахиванием (probe_mbday), долгим нажатием — порядок внутри колонки */
  await page.evaluate(() => mbCol('c1')); await page.waitForTimeout(300);
  const ord = () => page.evaluate(() => Array.from(document.querySelectorAll('#content-ag .op-card')).map(x => x.dataset.tid).join());
  const box = id => page.evaluate(id => { const r = document.querySelector('#content-ag .op-card[data-tid="' + id + '"]').getBoundingClientRect(); return { x: Math.round(r.left + 40), y: Math.round(r.top + 20), b: Math.round(r.bottom - 6) }; }, id);
  const ev = (n, x, y) => page.evaluate(([n, x, y]) => (n === 'pointerdown' ? document.elementFromPoint(x, y) : document).dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', clientX: x, clientY: y })), [n, x, y]);
  ok('на телефоне видна одна колонка: в Inbox t1, t2, t3', (await ord()) === 't1,t2,t3', await ord());
  c1 = await box('t1'); const c2 = await box('t2');
  await ev('pointerdown', c1.x, c1.y); await page.waitForTimeout(450);
  ok('на телефоне долгое нажатие поднимает карточку', await page.evaluate(() => !!document.querySelector('.op-td-ghost')));
  await ev('pointermove', c2.x, c2.b); await page.waitForTimeout(80); await ev('pointerup', c2.x, c2.b); await page.waitForTimeout(500);
  ok('отпустили под второй карточкой — порядок t2, t1, t3', (await ord()) === 't2,t1,t3', await ord());
  ok('без ошибок на странице (телефон)', errs.length === 0, errs);

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
