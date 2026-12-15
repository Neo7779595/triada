/* probe_opclock — Планёрка большого агентства не тонет в сборке мусора.

   «Сегодня» и начало недели «Готово» доска, счётчик и «Мой день» спрашивали у
   каждой задачи по нескольку раз, и каждый раз собирали новые даты: на 4000
   задач — сотни тысяч new Date за одну отрисовку, четверть открытия Планёрки
   уходила на сборку мусора. Теперь эти значения одни на отрисовку.
   Что здесь ломается:
   — «сегодня» и неделя снова собираются у каждой задачи;
   — запомненное «сегодня» отстаёт от часов: сдвинули часы (полночь) — доска
     должна считать уже по новому дню, а не по запомненному;
   — счётчик недели «Готово» считает не то.
   База — op_fake.js: понедельник 14.12.2026 12:00 (Ташкент), неделя «Готово» — с 08.12. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW);
  await page.evaluate(() => agNav('planner'));
  await page.waitForTimeout(400);

  /* Сколько раз за одну отрисовку доски собирается «сегодня» (plDayKey) и
     начало недели «Готово» (opDoneSince) — то, что было на каждую задачу. */
  const calls = () => page.evaluate(() => { const k0 = window.plDayKey, s0 = window.opDoneSince; let k = 0, d = 0;
    window.plDayKey = function () { k++; return k0.apply(this, arguments); }; window.opDoneSince = function () { d++; return s0.apply(this, arguments); };
    try { renderPlanner(); } finally { window.plDayKey = k0; window.opDoneSince = s0; } return { k, d }; });

  console.log('[A] «сегодня» и неделя — один раз на отрисовку, а не на задачу');
  const c11 = await calls();
  /* +1000 задач: копии t1…t10 (по 100), со сроками и сделанные — всё, что считают доска и счётчик. */
  await page.evaluate(() => { const base = OP.tasks.filter(t => /^t([1-9]|10)$/.test(t.id));
    for (let k = 0; k < 100; k++) base.forEach(t => OP.tasks.push(Object.assign({}, t, { id: t.id + '-' + k, board_pos: (t.board_pos || 1024) + k }))); });
  const cBig = await calls();
  const total = await page.evaluate(() => OP.tasks.length);
  ok('задач стало ' + total + ' (11 + 1000)', total === 1011, total);
  /* На бумаге: число вызовов не зависит от числа задач — с 1011 столько же, сколько с 11. Было: на каждую задачу. */
  ok('вызовов «сегодня» и «начала недели» с 1011 задачами столько же, сколько с 11', cBig.k === c11.k && cBig.d === c11.d, { c11, cBig });

  console.log('\n[B] «сегодня» не отстаёт от часов');
  const B = await page.evaluate(() => {
    const before = opToday();
    OP.nowOverride = '2026-12-15T00:00:30+05:00';            // перевели часы за полночь в той же задаче
    const after = opToday();
    OP.nowOverride = '2026-12-14T12:00:00+05:00';
    return { before, after, back: opToday() };
  });
  ok('14.12 → часы за полночь → 15.12 → обратно 14.12 — в той же задаче, без задержки', B.before === '2026-12-14' && B.after === '2026-12-15' && B.back === '2026-12-14', B);
  /* Настоящие часы (без подмены в Планёрке): 23:59:59 → запомнили; полночь
     прошла, следующая задача — «сегодня» уже новое. Без сброса запомненного
     доска так и считала бы по вчерашнему дню. */
  const BR = await page.evaluate(async () => {
    const D = Date; let now = new D('2026-12-14T23:59:59+05:00').getTime();
    window.Date = new Proxy(D, { construct(t, a) { return a.length ? new t(...a) : new t(now); } });
    const ov = OP.nowOverride; OP.nowOverride = null;
    try {
      const a = opToday(); now += 2000; const sameTick = opToday();
      await Promise.resolve();
      const b = opToday(); return { a, sameTick, b };
    } finally { window.Date = D; OP.nowOverride = ov; } });
  ok('настоящие часы: 23:59:59 → 14.12; в той же задаче — тот же день; после полуночи, в следующей — 15.12', BR.a === '2026-12-14' && BR.sameTick === '2026-12-14' && BR.b === '2026-12-15', BR);

  console.log('\n[C] неделя «Готово» считает как раньше');
  /* t9 закрыта 12.12, t10 — 13.12: обе внутри недели с 08.12. Сдвигаем t9 на 07.12 23:59 — вне недели; на 08.12 00:00 — внутри. */
  const C = await page.evaluate(() => { const t = OP.tasks.find(x => x.id === 't9'), was = t.completed_at, r = {};
    r.in = opWeek(t);
    t.completed_at = '2026-12-07T23:59:00+05:00'; r.edgeOut = opWeek(t);
    t.completed_at = '2026-12-08T00:00:00+05:00'; r.edgeIn = opWeek(t);
    t.completed_at = null; r.noDate = opWeek(t);
    t.completed_at = was;
    r.open = opWeek(OP.tasks.find(x => x.id === 't1'));
    return r; });
  ok('закрыта 12.12 — в неделе; 07.12 23:59 — нет; 08.12 00:00 — да; без даты — нет; открытая — всегда да',
    C.in === true && C.edgeOut === false && C.edgeIn === true && C.noDate === false && C.open === true, C);

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
