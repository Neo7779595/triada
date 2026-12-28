/* probe_opfix — новая Планёрка, этап 6д: фиксированная раскладка, полоска статусов в счётчике, гнездо при переносе мышью,
   движение (docs/design/planner-ops.md, раздел 6д).

   База — op_fake.js (14.12.2026, Нур-Ислам u1). Окно 1440×900: верхняя панель кабинета 60 px → раздел #content-ag
   840 px, внутренние отступы 26 + 26 → обёртка Планёрки 840 − 52 = 788 px.
   Счётчик: Ожидание 5 · В работе 2 · На утверждении 1 · Готово 2 — полоска 72 px, три зазора по 2 px → 66 px на 10 долей:
   33 · 13,2 · 6,6 · 13,2 → после округления 33 · 13 · 7 · 13, высота каждого отрезка 4 px.
   Мышь: акт t2 несём в «Сегодня» (c2: съёмка t4 1024, созвон t5 2048) выше съёмки — гнездо встаёт перед t4, высотой с карточку;
   отпустили — planner_task_place(t2, c2, (1024 − 2048 + 1024) / 2 = 0), порядок «Сегодня» — t2, t4, t5.
   Отпускание решает гнездо, а не точка: тендер t1 — гнездо перед съёмкой (t2 0, t4 1024, t5 2048), а событие drop — у самого
   низа колонки (по точке был бы конец, 3072) → место (0 + 1024) / 2 = 512, «Сегодня» — t2, t1, t4, t5.
   Фильтр «Проекты» уводит с доски дела агентства — t1, t2, t5, t7, t9: пять тающих копий. «Мой день»: план — съёмка и
   запуск (2), «Можно взять» — тендер (1), «Поставил я — другим» — 7 строк, всего 10;
   часть «Поставил я» уходит под прокрутку: видимые появляются лесенкой, скрытые — нет.
   1280×800: обёртка 1280 − 248 − 52 = 980 px < 600 + 380 + 16 = 996 — «Мой день» столбиком, листается целиком, раздел стоит.
   Телефон 390 px и низкое окно 1440×520 — раскладка прежняя: у колонок своей прокрутки нет.
   Прокрутка с центра (6д-2): доска 5 × 250 + 4 × 18 = 1322 px при видимых 1140 — вбок до 182 px. Колёсико на 120 над
   «На проверке» (одна карточка) — доска на 120; над длинным Inbox — листается Inbox, доска стоит. Схватили пустое место
   «На проверке» и потянули влево на 100 — доска на 100. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

async function open(b, opts) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' }, opts || {}));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.removeItem('pl-ops-view:u1'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(700);
  return { page, errs };
}

(async () => {
  const b = await chromium.launch();
  let { page, errs } = await open(b);
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const reset = () => page.evaluate(() => { __calls.length = 0; });
  const order = (c) => page.evaluate((c) => Array.from(document.querySelectorAll('.op-lane[data-cid="' + c + '"] .op-card')).map(x => x.dataset.tid).join(), c);

  console.log('[С] счётчик задач');
  const bar = await page.evaluate(() => Array.from(document.querySelectorAll('.op-ind .op-sbar i')).map(i => { const r = i.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  ok('под числом — полоска статусов цветами: 43 · 17 · 9 px (сделанных в полоске нет), каждый отрезок 4 px высотой', JSON.stringify(bar) === '[[43,4],[17,4],[9,4]]', bar);

  console.log('[Б] перенос — сразу, не дожидаясь базы');
  const fast = await page.evaluate(async () => { let go; window.__placeWait = new Promise(z => { go = z; }); const p = opMove('t3', 'c2', null);
    await new Promise(r => setTimeout(r, 0)); const now = !!document.querySelector('.op-lane[data-cid="c2"] .op-card[data-tid="t3"]');
    window.__placeWait = null; go(); await p; return { now, after: !!document.querySelector('.op-lane[data-cid="c2"] .op-card[data-tid="t3"]') }; });
  ok('контент-план перенесли в «Сегодня» — он там сразу, пока база ещё не ответила, и остаётся после ответа', fast.now && fast.after, fast);
  const back = await page.evaluate(async () => { let go; window.__placeWait = new Promise(z => { go = z; }); window.__placeFail = 1; const p = opMove('t3', 'c1', null);
    await new Promise(r => setTimeout(r, 0)); const now = !!document.querySelector('.op-lane[data-cid="c1"] .op-card[data-tid="t3"]');
    window.__placeWait = null; go(); await p; window.__placeFail = 0; await new Promise(r => setTimeout(r, 50));
    return { now, after: !!document.querySelector('.op-lane[data-cid="c2"] .op-card[data-tid="t3"]') }; });
  ok('база отказала — карточка, сразу вставшая в Inbox, вернулась в «Сегодня»', back.now && back.after, back);
  await page.evaluate(async () => { await opMove('t3', 'c1', null); }); await page.waitForTimeout(400);
  ok('вернули контент-план в Inbox последним: тендер, акт, контент-план', (await order('c1')) === 't1,t2,t3', await order('c1'));

  console.log('[Ф] доска во всю высоту раздела');
  let g = await page.evaluate(() => { const c = document.getElementById('content-ag'), w = c.querySelector('.op-wrap');
    return { wrap: Math.round(w.getBoundingClientRect().height), scroll: c.scrollHeight > c.clientHeight + 1 }; });
  ok('обёртка Планёрки — 788 px, раздел целиком не листается', g.wrap === 788 && !g.scroll, g);
  /* в Inbox — ещё 9 карточек: колонка длиннее видимой части */
  await page.evaluate(() => { const src = OP.tasks.find(t => t.id === 't3'); for (let i = 0; i < 9; i++) { const c = JSON.parse(JSON.stringify(src)); c.id = 'x' + i; c.title = 'Задача ' + (i + 1); c.board_pos = 5000 + i; OP.tasks.push(c); } opPaint(); });
  await page.waitForTimeout(500);
  const IN = '.op-lane[data-cid="c1"]';
  g = await page.evaluate((IN) => { const l = document.querySelector(IN), b = l.querySelector('.op-lane-b'), a = l.querySelector('.op-add');
    return { over: b.scrollHeight > b.clientHeight + 1, addOut: !!a && !b.contains(a), addH: a && a.offsetHeight, head: Math.round(l.querySelector('.op-lh').getBoundingClientRect().top) }; }, IN);
  ok('12 карточек Inbox не влезают — листается колонка; «+ Новая задача» под ней, не сжата (44 px)', g.over && g.addOut && g.addH === 44, g);
  await page.evaluate((IN) => { document.querySelector(IN + ' .op-lane-b').scrollTop = 200; }, IN);
  const head2 = await page.evaluate((IN) => Math.round(document.querySelector(IN + ' .op-lh').getBoundingClientRect().top), IN);
  ok('колонку пролистали — её заголовок стоит на месте', head2 === g.head, [g.head, head2]);
  await page.evaluate(() => opPaint()); await page.waitForTimeout(50);
  ok('перерисовка доски место в колонке не сбрасывает (200 px)', await page.evaluate((IN) => document.querySelector(IN + ' .op-lane-b').scrollTop === 200 && document.getElementById('content-ag').scrollTop === 0, IN));
  console.log('[К] прокрутка с центра');
  ok('пояснения под доской нет — доска до низа обёртки', await page.evaluate(() => { const w = document.querySelector('#content-ag .op-wrap'), b = w.querySelector('.op-board');
    return !w.querySelector('.op-foot') && Math.round(w.getBoundingClientRect().bottom) === Math.round(b.getBoundingClientRect().bottom); }));
  const BL = () => page.evaluate(() => document.querySelector('#content-ag .op-board').scrollLeft);
  await page.evaluate((IN) => { document.querySelector('#content-ag .op-board').scrollLeft = 0; document.querySelector(IN + ' .op-lane-b').scrollTop = 0; }, IN);
  const c4 = await page.evaluate(() => { const r = document.querySelector('.op-lane[data-cid="c4"] .op-lane-b').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.bottom - 40) }; });
  await page.mouse.move(c4.x, c4.y); await page.mouse.wheel(0, 120); await page.waitForTimeout(150);
  ok('колёсико над короткой колонкой — доска сразу уезжает вбок на 120 px', (await BL()) === 120, await BL());
  const inb = await page.evaluate((IN) => { const r = document.querySelector(IN + ' .op-lane-b').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + 120) }; }, IN);
  await page.mouse.move(inb.x, inb.y); await page.mouse.wheel(0, 200); await page.waitForTimeout(500);
  ok('колёсико над длинной колонкой — листается колонка, доска стоит (120)', await page.evaluate((IN) => document.querySelector(IN + ' .op-lane-b').scrollTop > 0, IN) && (await BL()) === 120, await BL());
  const lt0 = await page.evaluate((IN) => document.querySelector(IN + ' .op-lane-b').scrollTop, IN);
  const oncard = await page.evaluate((IN) => { const lb = document.querySelector(IN + ' .op-lane-b'), top = lb.getBoundingClientRect().top;   /* карточка, которую видно */
    const r = Array.from(lb.querySelectorAll('.op-card')).map(c => c.getBoundingClientRect()).find(r => r.top >= top); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }, IN);
  await page.evaluate(() => { document.querySelector('#content-ag .op-board').scrollLeft = 0; });   /* доска шире экрана на 120 px — едем от начала */
  await page.mouse.move(oncard.x, oncard.y); await page.mouse.wheel(60, 0); await page.waitForTimeout(150);
  const side = { bl: await BL(), lt: await page.evaluate((IN) => document.querySelector(IN + ' .op-lane-b').scrollTop, IN) };
  ok('тачпад вбок над карточкой длинной колонки — едет доска (0 → 60), колонка стоит', side.bl === 60 && side.lt === lt0, [side, lt0]);
  await page.keyboard.down('Shift'); await page.mouse.wheel(0, 40); await page.keyboard.up('Shift'); await page.waitForTimeout(150);
  ok('Shift+колёсико над длинной колонкой — доска вбок (60 → 100), колонка стоит',
    (await BL()) === 100 && (await page.evaluate((IN) => document.querySelector(IN + ' .op-lane-b').scrollTop, IN)) === lt0, await BL());
  await page.waitForTimeout(200);   /* пауза — новый жест */
  const lt1 = await page.evaluate((IN) => document.querySelector(IN + ' .op-lane-b').scrollTop, IN), bl1 = await BL();
  for (const [dx, dy] of [[0, 20], [1, 15], [9, 3], [2, 12], [8, 2], [1, 10]]) { await page.mouse.wheel(dx, dy); await page.waitForTimeout(16); }   /* тачпад вниз, чуть уводит вбок */
  await page.waitForTimeout(150);
  const dia = { bl: await BL(), lt: await page.evaluate((IN) => document.querySelector(IN + ' .op-lane-b').scrollTop, IN) };
  ok('жест вниз с уводом вбок: доска стоит (100), колонка ушла на все 62 px (20+15+3+12+2+10)', dia.bl === bl1 && dia.lt - lt1 === 62, [dia, bl1, lt1]);
  await page.evaluate(() => { document.querySelector('#content-ag .op-board').scrollLeft = 120; });
  ok('пока колонка листается — карточки не ловят наведение, потом снова ловят', await page.evaluate(async (IN) => { const w = document.querySelector('#content-ag .op-wrap'), b = document.querySelector(IN + ' .op-lane-b');
    b.scrollTop += 10; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const on = w.classList.contains('op-scr'); await new Promise(r => setTimeout(r, 400)); return on && !w.classList.contains('op-scr'); }, IN));
  await page.evaluate(() => { document.querySelector('#content-ag .op-board').scrollLeft = 0; });
  const c4b = await page.evaluate(() => { const r = document.querySelector('.op-lane[data-cid="c4"] .op-lane-b').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.bottom - 40) }; });
  await page.mouse.move(c4b.x, c4b.y); await page.mouse.down(); await page.mouse.move(c4b.x - 50, c4b.y, { steps: 4 }); await page.mouse.move(c4b.x - 100, c4b.y, { steps: 4 });
  const panning = await page.evaluate(() => document.documentElement.classList.contains('op-pan'));
  await page.mouse.up(); await page.waitForTimeout(150);
  ok('схватили пустое место и потянули влево на 100 px — доска уехала на 100, окно задачи не открылось', panning && (await BL()) === 100 && await page.evaluate(() => !document.getElementById('op-tw') && !document.documentElement.classList.contains('op-pan')), [panning, await BL()]);
  await page.evaluate(() => { document.querySelector('#content-ag .op-board').scrollLeft = 0; });
  await page.evaluate(() => { OP.tasks = OP.tasks.filter(t => !/^x\d$/.test(t.id)); opPaint(); }); await page.waitForTimeout(500);

  console.log('[Г] перенос мышью: гнездо');
  const src = await page.evaluate(() => { const r = document.querySelector('.op-card[data-tid="t2"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 20, h: Math.round(r.height) }; });
  const t4 = await page.evaluate(() => { const r = document.querySelector('.op-card[data-tid="t4"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 12 }; });
  await reset();
  await page.mouse.move(src.x, src.y); await page.mouse.down(); await page.mouse.move(src.x + 10, src.y + 10, { steps: 3 });
  await page.mouse.move(t4.x, t4.y, { steps: 8 });
  for (let i = 0; i < 4; i++) { await page.mouse.move(t4.x + 1 + i, t4.y); await page.waitForTimeout(60); }   /* браузер шлёт dragover, пока держат */
  await page.waitForTimeout(250);
  const ph = await page.evaluate(() => { const p = document.getElementById('op-ph'); if (!p) return null; const n = p.nextElementSibling;
    return { lane: p.closest('.op-lane').dataset.cid, next: n && n.dataset.tid, h: Math.round(p.getBoundingClientRect().height), hidden: getComputedStyle(document.querySelector('.op-card[data-tid="t2"]')).display === 'none', lit: p.closest('.op-lane').classList.contains('over') }; });
  ok('несут акт над съёмкой — в «Сегодня» гнездо перед съёмкой высотой с карточку, сам акт из Inbox убран, колонка подсвечена',
    !!ph && ph.lane === 'c2' && ph.next === 't4' && ph.h === src.h && ph.hidden && ph.lit, [ph, src.h]);
  await page.mouse.up(); await page.waitForTimeout(400);
  ok('отпустили — акт встал туда, где было гнездо: место 0, «Сегодня» — акт, съёмка, созвон', JSON.stringify(await calls('place')) === '[["place","t2","c2",0]]' && (await order('c2')) === 't2,t4,t5', [await calls('place'), await order('c2')]);
  ok('гнёзд, подсветки и спрятанных карточек не осталось', await page.evaluate(() => !document.querySelector('.op-ph,.op-lane.over,.op-card.drag,.op-card.drag-out')));
  await reset();
  const syn = await page.evaluate(async () => { const dt = new DataTransfer(), card = document.querySelector('.op-card[data-tid="t1"]'), lane = document.querySelector('.op-lane[data-cid="c2"]');
    card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const t4 = lane.querySelector('.op-card[data-tid="t4"]'), r = t4.getBoundingClientRect();
    t4.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 20, clientY: r.top + 8 }));
    const next = (document.getElementById('op-ph') || {}).nextElementSibling, b = lane.querySelector('.op-lane-b').getBoundingClientRect();
    lane.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: b.left + 20, clientY: b.bottom - 2 }));
    card.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    await new Promise(z => setTimeout(z, 300)); return next && next.dataset.tid; });
  ok('отпустили у низа колонки, а гнездо стояло перед съёмкой — кладём по гнезду: место 512, «Сегодня» — акт, тендер, съёмка, созвон',
    syn === 't4' && JSON.stringify(await calls('place')) === '[["place","t1","c2",512]]' && (await order('c2')) === 't2,t1,t4,t5', [syn, await calls('place'), await order('c2')]);

  console.log('[Д] движение');
  const mv = await page.evaluate(async () => { await opMove('t5', 'c1', null); await new Promise(r => setTimeout(r, 20));
    return { card: document.querySelector('.op-card[data-tid="t5"]').getAnimations().length, n: document.querySelector('.op-lane[data-cid="c1"] .op-lh-n').getAnimations().length }; });
  ok('карточка переехала в другую колонку — едет со старого места, а не прыгает; число колонки откликается', mv.card === 1 && mv.n === 1, mv);
  await page.waitForTimeout(400);
  const gone = await page.evaluate(async () => { opScope('proj'); await new Promise(r => setTimeout(r, 0)); return { ghosts: document.querySelectorAll('.op-mo-out .op-mo-ghost').length, attrs: document.querySelectorAll('.op-mo-out [data-tid],.op-mo-out [onclick]').length, thumb: !!document.querySelector('.op-seg .op-thumb') }; });
  ok('фильтр «Проекты»: пять дел агентства тают на своих местах (копии без data- и onclick), подсветка сегмента переезжает', gone.ghosts === 5 && gone.attrs === 0 && gone.thumb, gone);
  await page.waitForTimeout(400);
  ok('через 0,4 с копий и бегунка нет', await page.evaluate(() => !document.querySelector('.op-mo-out,.op-thumb')));
  await page.evaluate(() => opScope('all')); await page.waitForTimeout(400);
  const ent = await page.evaluate(async () => { opSetView('day'); await new Promise(r => setTimeout(r, 0));
    const rows = Array.from(document.querySelectorAll('.op-prow,.op-trow')).map(r => { const b = r.getBoundingClientRect(), c = r.closest('.op-box-b').getBoundingClientRect();
      return { vis: b.bottom > c.top && b.top < c.bottom, an: r.getAnimations().length > 0 }; });
    const vb = document.querySelector('.op-vseg .op-btn.on'), col = vb.getAnimations().filter(a => a.effect.getKeyframes().some(k => k.color)), ca = col[0];
    return { all: rows.length, vis: rows.filter(r => r.vis).length, bad: rows.filter(r => r.vis !== r.an).length, thumb: !!document.querySelector('.op-vseg .op-thumb'),
      ink: col.length === 1 && ca ? ca.effect.getKeyframes().map(k => { const i = document.createElement('i'); i.style.color = k.color; document.body.appendChild(i); const v = getComputedStyle(i).color; i.remove(); return v; }).join('→') : col.length + ' анимаций цвета', end: (() => { const c = vb.cloneNode(true); c.classList.remove('op-thumbing'); vb.parentElement.appendChild(c); const v = getComputedStyle(c).color; c.remove(); return v; })() }; });
  ok('«Мой день» (переключили без мыши): текст кнопки темнеет вместе с подъездом плашки — от серого неактивного rgb(154, 161, 172) к тёмному rgb(11, 12, 14), без скачка в конце',
    ent.ink === 'rgb(154, 161, 172)→rgb(11, 12, 14)' && ent.end === 'rgb(11, 12, 14)', ent);
  ok('открыли «Мой день» — все 10 строк (план 2 + взять 1 + поставил 7): видимые появляются лесенкой, скрытые прокруткой — нет; подсветка «Доска» → «Мой день» переезжает',
    ent.all === 10 && ent.vis >= 3 && ent.vis < 10 && ent.bad === 0 && ent.thumb, ent);
  await page.waitForTimeout(600);

  console.log('[М] «Мой день» во всю высоту');
  g = await page.evaluate(() => { const c = document.getElementById('content-ag'), d = c.querySelector('.op-day').getBoundingClientRect(), p = c.querySelector('.op-day-plan').getBoundingClientRect(),
    side = c.querySelector('.op-day-side'), sb = side.getBoundingClientRect(), bx = side.querySelectorAll(':scope>.op-box');
    return { scroll: c.scrollHeight > c.clientHeight + 1, plan: Math.round(d.bottom - p.bottom), given: Math.round(d.bottom - bx[1].getBoundingClientRect().bottom),
      take: bx[0].getBoundingClientRect().height <= sb.height * 0.46 + 1, list: getComputedStyle(c.querySelector('.op-day-plan .op-box-b')).overflowY }; });
  ok('раздел не листается; «План на сегодня» и «Поставил я — другим» — до низа, «Можно взять» — не выше 46 % колонки; строки плана листаются внутри',
    !g.scroll && g.plan === 0 && g.given === 0 && g.take && g.list === 'auto', g);
  ok('ошибок на странице нет', errs.length === 0, errs);
  await page.context().close();

  console.log('[Ш] средняя ширина, телефон, низкое окно');
  ({ page, errs } = await open(b, { viewport: { width: 1280, height: 800 } }));
  await page.evaluate(() => opSetView('day')); await page.waitForTimeout(600);
  g = await page.evaluate(() => { const c = document.getElementById('content-ag'), d = c.querySelector('.op-day'), bx = c.querySelectorAll('.op-day-side>.op-box');
    return { w: c.querySelector('.op-wrap').clientWidth, wrap: getComputedStyle(d).flexWrap, page: c.scrollHeight > c.clientHeight + 1, day: d.scrollHeight > d.clientHeight + 1,
      row: Math.round(bx[0].getBoundingClientRect().top) === Math.round(bx[1].getBoundingClientRect().top) }; });
  ok('1280×800: обёртка 980 px — «Мой день» столбиком, листается он, а не раздел; «Можно взять» и «Поставил я» рядом', g.w === 980 && g.wrap === 'wrap' && !g.page && g.day && g.row, g);
  await page.context().close();
  for (const [vp, mob, name] of [[{ width: 390, height: 844 }, true, 'телефон 390 px'], [{ width: 1440, height: 520 }, false, 'низкое окно 1440×520']]) {
    ({ page, errs } = await open(b, { viewport: vp, isMobile: mob, hasTouch: mob }));
    g = await page.evaluate(() => { const c = document.getElementById('content-ag'), l = document.querySelector('.op-lane-b');
      return { lane: getComputedStyle(l).overflowY, fix: getComputedStyle(c.querySelector('.op-wrap')).height === c.clientHeight - 52 + 'px' }; });
    ok(name + ': раскладка прежняя — у колонок своей прокрутки нет, обёртка не прибита к высоте раздела', g.lane === 'visible' && !g.fix, g);
    await page.context().close();
  }

  console.log('[О] мгновенный перенос: смена статуса, проверка, без сети');
  ({ page, errs } = await open(b));
  const inCol = (id, c) => page.evaluate(([id, c]) => !!document.querySelector('.op-lane[data-cid="' + c + '"] .op-card[data-tid="' + id + '"]'), [id, c]);
  let go = await page.evaluate(() => { window.__ioWait = new Promise(z => { window.__ioGo = z; }); window.__mv = opMove('t2', 'c5', null); return true; });
  await page.waitForTimeout(50);
  const doneNow = await inCol('t2', 'c5');
  await page.evaluate(async () => { window.__ioWait = null; window.__ioGo(); await window.__mv; }); await page.waitForTimeout(100);
  ok('акт бросили в «Готово» — он там сразу (не спрятан как старая сделанная) и после ответа базы', doneNow && await inCol('t2', 'c5'), [doneNow, await inCol('t2', 'c5')]);
  await page.evaluate(async () => { await opMove('t2', 'c4', null); }); await page.waitForTimeout(100);
  ok('на проверку перенос не рисуется заранее — акт остался в «Готово»', await inCol('t2', 'c5'));
  await page.evaluate(async () => { window.__ioFail = 1; window.__loadFail = 1; await opMove('t2', 'c1', null); window.__ioFail = 0; window.__loadFail = 0; }); await page.waitForTimeout(100);
  ok('без сети: запись и перечитывание не прошли — акт на прежнем месте, в «Готово»', await inCol('t2', 'c5') && !(await inCol('t2', 'c1')));
  const tm = await page.evaluate(async () => { await opMove('t3', 'c3', null); const t = OP.tasks.find(x => x.id === 't3'); return { st: t.status, timer: !!t.timer_started }; });
  ok('контент-план (проект) перенесли «В работу» — у карточки сразу идёт таймер (путь проекта пишет его в копию)', tm.st === 'active' && tm.timer, tm);
  const q = await page.evaluate(async () => { window.__placeWait = new Promise(z => { window.__pGo = z; }); const a = opMove('t1', 'c2', null); const b2 = opMove('t1', 'c1', null);
    await new Promise(r => setTimeout(r, 0)); window.__placeWait = null; window.__pGo(); await a; await new Promise(r => setTimeout(r, 200)); return __calls.filter(c => c[0] === 'place' && c[1] === 't1').map(c => c[2]).join(); });
  ok('второй перенос, пока база кладёт первый, не теряется: тендер в «Сегодня», затем обратно в Inbox', q === 'c2,c1', q);
  ok('ошибок на странице нет', errs.length === 0, errs);
  await page.context().close();

  console.log('[А] аватарки');
  ({ page, errs } = await open(b));
  const H = () => page.evaluate(() => ['t1', 't2', 't3'].map(id => Math.round(document.querySelector('.op-card[data-tid="' + id + '"]').getBoundingClientRect().height)).join());
  const h0 = await H();
  await page.evaluate(() => { [OP.team, __db.team].forEach(T => { T.find(p => p.id === 'u2').avatar_url = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#u2'; T.find(p => p.id === 'u3').color = '#8A8FFF'; });
    const me = window.tMe(); me.agencyName = 'DeTroyd Smart'; me.agencyLogo = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#ag'; opPaint(); });
  await page.waitForTimeout(300);
  const av = await page.evaluate(() => { const c = id => document.querySelector('.op-card[data-tid="' + id + '"]'), t = e => e.textContent.replace(/\s+/g, ' ').trim();
    const a2 = c('t2').querySelector('.op-av'), a3 = c('t3').querySelector('.op-av'), s1 = c('t1').querySelector('.op-ck .op-sav'), s3 = c('t3').querySelector('.op-ck .op-sav');
    return { photo: !!a2.querySelector('img[src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#u2"]') && t(a2) === 'МИ', color: a3.style.background,
      proj: s3.classList.contains('pr') && s3.dataset.l === 'D' && !s3.querySelector('img'), kind: t(c('t3').querySelector('.op-ck')),
      ag: s1.classList.contains('ag') && s1.dataset.l === 'D' && !!s1.querySelector('img[src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#ag"]') }; });
  ok('у Мираншаха фото поверх инициалов (их читает диктор), у Стажёра — свой цвет из профиля', av.photo && /138, 143, 255|8A8FFF/i.test(av.color), av);
  ok('у задачи проекта — буква проекта «D», у дела агентства — логотип агентства; название в карточке без лишних букв', av.proj && av.ag && av.kind === 'DeTroyd Smart', av);
  ok('фото и логотипы не меняют высоту карточек (тендер, акт, контент-план — как без них)', (await H()) === h0, [h0, await H()]);
  await page.evaluate(() => { const T = OP.team.find(p => p.id === 'u2'); T.avatar_url = 'https://bad.invalid/x.png'; T.color = 'red;background:url(x)';
    const t3 = OP.tasks.find(t => t.id === 't3'); t3.projects = Object.assign({}, t3.projects, { logo: '<b>', logo_url: 'x" onerror="window.__xss=1' }); opPaint(); });
  await page.waitForTimeout(600);
  const junk = await page.evaluate(() => { const a = document.querySelector('.op-card[data-tid="t2"] .op-av'), sv = document.querySelector('.op-card[data-tid="t3"] .op-ck .op-sav'), img = sv.querySelector('img');
    return { img: !!a.querySelector('img'), bg: a.style.background, l: sv.dataset.l, tags: sv.querySelectorAll('b').length, attrs: img ? Array.from(img.attributes).map(x => x.name).sort().join() : 'нет', xss: !!window.__xss }; });
  ok('мусор в данных: битое фото убрано (видны инициалы), «цвет» с CSS не принят, буква «<B» — текстом, ссылка с кавычкой не добавляет атрибутов',
    !junk.img && !/url/.test(junk.bg) && junk.l === '<B' && junk.tags === 0 && (junk.attrs === 'нет' || junk.attrs === 'alt,loading,onerror,src') && !junk.xss, junk);
  ok('битое фото высоту карточки тоже не меняет', (await H()) === h0, [h0, await H()]);
  await page.evaluate(() => { const T = OP.team.find(p => p.id === 'u2'); T.avatar_url = __db.team.find(p => p.id === 'u2').avatar_url; T.color = null; opPaint(); });   /* фото назад — дальше проверяем «Мой день» и статистику */
  await page.evaluate(() => opSetView('day')); await page.waitForTimeout(500);
  ok('«Мой день»: в метке задачи — значок проекта', await page.evaluate(() => !!document.querySelector('.op-prow[data-tid="t4"] .op-tag.pr .op-sav.pr[data-l="D"]')));
  await page.evaluate(() => { OP_IO.statsLoad = async () => ({ tasks: [], logs: [] }); opSetView('stats'); }); await page.waitForTimeout(600);   /* цифры здесь не важны — только строки людей */
  ok('статистика: в строке сотрудника — его фото', await page.evaluate(() => Array.from(document.querySelectorAll('.op-st-who')).some(w => /Мираншах/.test(w.textContent) && !!w.querySelector('.op-av img[src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#u2"]'))));
  ok('ошибок на странице нет', errs.length === 0, errs);
  await page.evaluate(() => opSetView('board'));
  await page.context().close();

  console.log('[Р] «меньше движения»');
  ({ page, errs } = await open(b, { reducedMotion: 'reduce' }));
  const still = await page.evaluate(async () => { await opMove('t5', 'c1', null); await new Promise(r => setTimeout(r, 20)); return document.getAnimations().length; });
  ok('система просит меньше движения — карточки и числа не анимируются', still === 0, still);
  ok('ошибок на странице нет', errs.length === 0, errs);

  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
