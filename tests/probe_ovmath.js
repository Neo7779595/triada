/* probe_ovmath — арифметика модуля «Сводка».

   Раньше эта математика жила внутри загрузчика, рядом с запросами в базу, и
   проверить её было нечем. А именно она отвечает на вопросы, по которым
   агентство судит о себе: сколько закрыли, сколько вернули, сколько сдали в
   срок и что горит прямо сейчас.

   Договорённость об именах, без которой числа читаются неверно:
     переход  — реальная смена статуса. Строка создания (старого статуса нет)
                и «wait→wait» переходами не считаются: они раздували знаменатель
                и занижали процент откатов.
     откат    — переход назад по лестнице wait/hold → active → review → done.
     доставка — ПЕРВОЕ «готово» предмета за всю историю. Повторное закрытие
                после возврата — redo, а не новая доставка.
     в срок   — доставка не позже МОМЕНТА дедлайна: дата плюс время, а без
                времени — 23:59 того же дня. Ровно так же считают карточка
                проекта и модуль «Дедлайны». */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const H = 3600000, D = 24 * H;

(async () => {
  /* время в этой пробе записано по Гринвичу («…Z») — и часы страницы по Гринвичу: сроки кабинет считает по местному времени */
  const b = await chromium.launch();
  const page = await b.newPage({ timezoneId: 'UTC', viewport: { width: 1200, height: 800 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 180)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  /* ═════════ A. переходы и откаты ═════════ */
  console.log('\n[A] переходы и откаты');
  const A = await page.evaluate(({ H, D }) => {
    /* «сейчас» фиксируем: иначе окна 7/30 уедут между прогонами */
    const now = Date.parse('2026-06-20T12:00:00Z');
    const e = (id, from, to, at, extra) => Object.assign({ stage_id: id, project_id: 'p1', old_status: from, new_status: to, created_at: new Date(at).toISOString() }, extra || {});
    const T = now - 2 * D;
    const rows = [
      e('s1', null, 'wait', T),                 // строка создания — не переход
      e('s1', 'wait', 'wait', T + 1),           // холостая запись — не переход
      e('s1', 'wait', 'active', T + H),         // вперёд
      e('s1', 'active', 'review', T + 2 * H),   // вперёд
      e('s1', 'review', 'active', T + 3 * H),   // назад — откат
      e('s1', 'active', 'wait', T + 4 * H),     // назад — откат
      e('s1', 'wait', 'hold', T + 5 * H),       // одна ступень — не откат
      e('s1', 'hold', 'wait', T + 5.5 * H),     // и обратно — тоже не откат
      e('s1', 'hold', 'active', T + 6 * H),     // вперёд
      e('s1', 'active', 'done', T + 7 * H),     // вперёд
      e('s1', 'done', 'active', T + 8 * H),     // назад — откат
      e('s2', 'active', 'wait', T + 9 * H, { __bulkReset: true })   // продление — не откат
    ];
    const r = ovTally(rows, {}, {}, 'stage_id', now);
    return { trans: r.trans, rework: r.rework, last: r.lastAct.p1 === T + 9 * H };
  }, { H, D });
  ok('строка создания и «wait→wait» переходами не считаются', A.trans === 9, A.trans);
  ok('откатов ровно три: review→active, active→wait, done→active', A.rework === 3, A.rework);
  ok('«ожидание» и «на паузе» — одна ступень: откатов между ними нет', A.rework === 3, A);
  ok('продление договора откатом не считается', A.trans === 9 && A.rework === 3, A);
  ok('последняя активность — по самому свежему событию', A.last);

  /* ═════════ B. доставки: уникальные и повторные ═════════ */
  console.log('\n[B] доставки и окна');
  const B = await page.evaluate(({ H, D }) => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const e = (id, from, to, at) => ({ stage_id: id, project_id: 'p1', old_status: from, new_status: to, created_at: new Date(at).toISOString() });
    const rows = [
      e('a', 'active', 'done', now - 200 * D),   // очень давно: в окна не попадает
      e('a', 'done', 'active', now - 199 * D),
      e('a', 'active', 'done', now - 20 * D),    // повторное закрытие → redo30
      e('b', 'active', 'done', now - 3 * D),     // первое закрытие → uniq7 и uniq30
      e('c', 'active', 'done', now - 10 * D)     // первое закрытие → uniq30, но не uniq7
    ];
    const r = ovTally(rows, {}, {}, 'stage_id', now);
    return { v7: r.v7, v30: r.v30, u7: r.uniq7, u30: r.uniq30, r7: r.redo7, r30: r.redo30 };
  }, { H, D });
  ok('за 7 дней — одна доставка', B.v7 === 1 && B.u7 === 1 && B.r7 === 0, B);
  ok('за 30 дней — три закрытия', B.v30 === 3, B.v30);
  ok('из них две уникальные и одно повторное', B.u30 === 2 && B.r30 === 1, B);
  ok('«первое за всю историю» смотрит дальше окна', B.u30 + B.r30 === B.v30, B);

  /* ═════════ C. on-time считается по моменту дедлайна ═════════ */
  console.log('\n[C] сдача в срок');
  const C = await page.evaluate(() => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const day = '2026-06-10';
    const e = (id, at) => ({ stage_id: id, project_id: 'p1', old_status: 'active', new_status: 'done', created_at: new Date(at).toISOString() });
    const at = (h, m) => Date.parse(day + 'T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00Z');
    const due = { early: day, late: day, timed: day, timedLate: day, exact: day, nodue: null, second: day };
    const dueT = { timed: '14:00', timedLate: '14:00', exact: '14:00' };
    const rows = [
      e('early', at(9, 0)),          // без времени → предел 23:59, успел
      e('late', at(9, 0) + 2 * 86400000),   // на два дня позже — не успел
      e('timed', at(13, 59)),        // до 14:00 — успел
      e('timedLate', at(14, 30)),    // после 14:00 — не успел
      e('exact', at(14, 0) + 59000), // ровно в предельную секунду — ещё в срок
      e('nodue', at(9, 0)),          // срока нет — в знаменатель не идёт
      e('second', at(9, 0)),         // первая доставка в срок
      e('second', at(9, 0) + 5 * 86400000)  // повторное закрытие мимо срока — не считается
    ];
    const r = ovTally(rows, due, dueT, 'stage_id', now);
    return { done: r.deadlineDone, ok: r.onTime };
  });
  ok('в знаменатель идут только доставки со сроком', C.done === 6, C.done);
  ok('без времени предел — конец дня', C.ok === 4, C);
  ok('со временем предел — само время, а не полночь', C.ok === 4 && C.done === 6, C);
  /* граница включительная: сдал ровно в предельную секунду — успел */
  ok('доставка ровно в предельную секунду — в срок', C.ok === 4, C);

  const C2 = await page.evaluate(() => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const e = (id, at) => ({ stage_id: id, project_id: 'p1', old_status: 'active', new_status: 'done', created_at: new Date(at).toISOString() });
    const rows = [e('x', Date.parse('2026-06-10T09:00:00Z')), e('x', Date.parse('2026-06-19T09:00:00Z'))];
    const r = ovTally(rows, { x: '2026-06-10' }, {}, 'stage_id', now);
    return { done: r.deadlineDone, ok: r.onTime, redo: r.redo30 };
  });
  ok('повторное закрытие второй раз в знаменатель не идёт', C2.done === 1 && C2.ok === 1, C2);
  ok('и засчитывается как повторное', C2.redo === 1, C2.redo);

  /* Порядок решает, какая доставка считается первой. Сравнение строк держится
     на том, что у всех меток одинаковая запись времени; стоит одной прийти со
     смещением «+03:00», а другой с «Z» — и порядок ломается. */
  const C3 = await page.evaluate(() => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const rows = [
      { stage_id: 'x', project_id: 'p1', old_status: 'active', new_status: 'done', created_at: '2026-06-10T12:00:00+03:00' },   // это 09:00 UTC
      { stage_id: 'x', project_id: 'p1', old_status: 'active', new_status: 'done', created_at: '2026-06-10T10:00:00Z' }
    ];
    const r = ovTally(rows, { x: '2026-06-10' }, { x: '09:30' }, 'stage_id', now);
    return { done: r.deadlineDone, ok: r.onTime };
  });
  ok('первой считается более ранняя по времени, а не по написанию метки',
    C3.done === 1 && C3.ok === 1, C3);

  /* ═════════ D. просрочка — по моменту, как на карточке проекта ═════════ */
  console.log('\n[D] просрочка');
  const Dd = await page.evaluate(() => {
    const now = Date.parse('2026-06-20T18:00:00Z');
    const today = '2026-06-20', yest = '2026-06-19', tom = '2026-06-21';
    return {
      todayPassed: ovOverMoment('active', today, '10:00', now),
      todayAhead: ovOverMoment('active', today, '20:00', now),
      todayNoTime: ovOverMoment('active', today, null, now),
      yesterday: ovOverMoment('active', yest, null, now),
      tomorrow: ovOverMoment('active', tom, null, now),
      done: ovOverMoment('done', yest, null, now),
      noDue: ovOverMoment('active', null, null, now),
      junk: ovOverMoment('active', 'не-дата', null, now)
    };
  });
  ok('срок сегодня в 10:00, сейчас 18:00 — просрочен', Dd.todayPassed, Dd);
  ok('срок сегодня в 20:00 — ещё нет', !Dd.todayAhead, Dd);
  ok('срок сегодня без времени — до конца дня не просрочен', !Dd.todayNoTime, Dd);
  ok('вчерашний срок просрочен', Dd.yesterday, Dd);
  ok('завтрашний — нет', !Dd.tomorrow, Dd);
  ok('выполненное не просрочено никогда', !Dd.done, Dd);
  ok('без срока просрочки нет', !Dd.noDue, Dd);
  ok('битая дата не считается просрочкой', !Dd.junk, Dd);

  /* ═════════ E. продление доски — один детектор на два модуля ═════════ */
  console.log('\n[E] продление договора');
  const E = await page.evaluate(({ H }) => {
    const T0 = Date.parse('2026-06-01T10:00:00Z');
    const w = (sid, at) => ({ stage_id: sid, project_id: 'pR', new_status: 'wait', created_at: new Date(at).toISOString() });
    /* пакет пишется построчно и растягивается: раньше он резался фиксированными
       вёдрами по 10 секунд и на границе не опознавался */
    const spread = [w('a', T0), w('b', T0 + 12000), w('c', T0 + 29000)];
    cycMarkRenewals(spread);
    const slow = [w('a', T0), w('b', T0 + 40000), w('c', T0 + 95000)];
    cycMarkRenewals(slow);
    /* три отката ОДНОГО этапа за минуту — это возвраты, а не сброс доски */
    const one = [w('z', T0), w('z', T0 + 1000), w('z', T0 + 2000)];
    cycMarkRenewals(one);
    const two = [w('a', T0), w('b', T0 + 1000)];
    cycMarkRenewals(two);
    return { spread: spread.map(x => !!x.__bulkReset), slow: slow.map(x => !!x.__bulkReset),
      one: one.map(x => !!x.__bulkReset), two: two.map(x => !!x.__bulkReset) };
  }, { H });
  ok('пакет, растянутый на полминуты, опознан целиком', E.spread.every(Boolean), E.spread);
  ok('разбросанный на полторы минуты пакетом не считается', !E.slow.some(Boolean), E.slow);
  ok('три отката одного этапа — не сброс доски', !E.one.some(Boolean), E.one);
  ok('двух этапов для пакета мало', !E.two.some(Boolean), E.two);
  /* сводка и циклы обязаны считать продление одинаково: журнал один */
  const E2 = await page.evaluate(() => {
    const src = [...document.querySelectorAll('script')].map(s => s.textContent).join('\n');
    return { calls: (src.match(/cycMarkRenewals\(/g) || []).length,
      oldBucket: /Math\.floor\(t\s*\/\s*10000\)/.test(src) };
  });
  ok('детектор продления вызывается из обоих модулей', E2.calls >= 3, E2);
  ok('старая нарезка по вёдрам из кода убрана', !E2.oldBucket, E2);

  /* ═════════ F. пустые и битые данные ═════════ */
  console.log('\n[F] пустое и битое');
  const F = await page.evaluate(() => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const empty = ovTally([], {}, {}, 'stage_id', now);
    const junk = ovTally([{ stage_id: 'x', project_id: 'p', old_status: 'active', new_status: 'done', created_at: 'не-дата' }], { x: '2026-06-10' }, {}, 'stage_id', now);
    return { emptyTrans: empty.trans, emptyV30: empty.v30, emptyOn: empty.onTime,
      junkTrans: junk.trans, junkV30: junk.v30, junkDone: junk.deadlineDone, junkOn: junk.onTime,
      nullRows: ovTally(null, null, null, 'stage_id', now).trans };
  });
  ok('пустой журнал даёт нули, а не падение', F.emptyTrans === 0 && F.emptyV30 === 0 && F.emptyOn === 0, F);
  ok('отсутствие журнала не роняет расчёт', F.nullRows === 0, F.nullRows);
  ok('битая дата не попадает в окна', F.junkV30 === 0, F);
  ok('и не засчитывается как сдача в срок', F.junkOn === 0 && F.junkDone === 1, F);
  ok('но переход при этом считается', F.junkTrans === 1, F.junkTrans);

  console.log(errs.length ? 'ОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('страница не бросила ни одной ошибки', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
