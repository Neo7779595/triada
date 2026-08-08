/* probe_tmmath — арифметика модуля «Команда» и лидерборда.

   Модуль отвечает на самый чувствительный вопрос в агентстве: кто сколько
   сделал. Ошибка здесь стоит дороже любой другой — её читают как оценку
   человека, а не как погрешность расчёта.

   Договорённость об именах:
     кредит   — выработка и возвраты кредитуются АВТОРУ перехода (changed_by),
                а не исполнителю задачи: на доске видно, кто закрыл и кто вернул.
     uniq     — первое «готово» предмета за всю историю, попавшее в окно.
     redo     — повторное закрытие после возврата: переделка, а не новая работа.
     возврат  — переход назад по лестнице wait/hold → active → review → done.
                Продление договора возвратом не считается.
     просрочка — по МОМЕНТУ дедлайна, как на карточке проекта и в «Сводке». */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const D = 86400000;

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 180)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  /* ═════════ A. кредит идёт автору перехода ═════════ */
  console.log('\n[A] кому засчитывается движение');
  const A = await page.evaluate(({ D }) => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const since = now - 30 * D;
    const e = (id, who, from, to, at, extra) => Object.assign(
      { task_id: id, project_id: 'p1', changed_by: who, old_status: from, new_status: to, created_at: new Date(at).toISOString() }, extra || {});
    const rows = [
      e('t1', 'ann', 'active', 'review', now - 5 * D),
      e('t1', 'bob', 'review', 'active', now - 4 * D),   // вернул Боб — возврат его
      e('t1', 'ann', 'active', 'done', now - 3 * D),     // закрыла Аня — выработка её
      e('t2', 'ann', 'active', 'done', now - 2 * D),
      e('t2', 'bob', 'done', 'active', now - 1.5 * D),   // переоткрыл Боб — возврат его
      e('t2', 'ann', 'active', 'done', now - 1 * D),     // повторное закрытие — redo Ани
      e('t3', 'cid', 'active', 'wait', now - 1 * D, { __bulkReset: true }),   // продление — не возврат
      e('t4', null, 'active', 'done', now - 1 * D)       // без автора — не кредитуется никому
    ];
    const c = tmCredit(rows, 'task_id', since);
    return { ann: c.ann, bob: c.bob, cid: c.cid || null, keys: Object.keys(c).sort() };
  }, { D });
  ok('кредит получают только авторы переходов', A.keys.join() === 'ann,bob,cid', A.keys);
  ok('закрытия засчитаны закрывшему', A.ann.uniq === 2 && A.ann.redo === 1, A.ann);
  ok('возвраты засчитаны вернувшему, а не автору работы', A.bob.rework === 2 && A.ann.rework === 0, [A.bob, A.ann]);
  ok('вернувший не получает чужую выработку', A.bob.uniq === 0 && A.bob.redo === 0, A.bob);
  ok('продление договора возвратом не считается', A.cid && A.cid.rework === 0, A.cid);
  ok('последнее событие человека запомнено', A.ann.last === Date.parse('2026-06-19T12:00:00Z'), A.ann.last);

  /* ═════════ B. окно и правило «первое за всю историю» ═════════ */
  console.log('\n[B] окно и повторные закрытия');
  const B = await page.evaluate(({ D }) => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const since = now - 30 * D;
    const e = (id, at) => ({ task_id: id, project_id: 'p1', changed_by: 'ann', old_status: 'active', new_status: 'done', created_at: new Date(at).toISOString() });
    const rows = [
      e('old', now - 200 * D),   // закрыто задолго до окна — в окно не идёт
      e('old', now - 10 * D),    // повторное закрытие внутри окна → redo
      e('new', now - 5 * D)      // первое закрытие внутри окна → uniq
    ];
    const c = tmCredit(rows, 'task_id', since);
    return c.ann;
  }, { D });
  ok('закрытие вне окна в счёт не идёт', B.uniq + B.redo === 2, B);
  ok('первое закрытие внутри окна — уникальное', B.uniq === 1, B);
  ok('повторное — переделка, даже если первое было год назад', B.redo === 1, B);

  /* ═════════ C. лестница статусов та же, что в «Сводке» ═════════ */
  console.log('\n[C] что считается возвратом');
  const C = await page.evaluate(({ D }) => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const e = (from, to, i) => ({ task_id: 't' + i, project_id: 'p1', changed_by: 'ann', old_status: from, new_status: to, created_at: new Date(now - i * 1000).toISOString() });
    const back = [['review', 'active'], ['active', 'wait'], ['done', 'active'], ['done', 'wait'], ['review', 'wait']];
    const fwd = [['wait', 'active'], ['active', 'review'], ['review', 'done'], ['wait', 'hold'], ['hold', 'wait'], ['hold', 'active']];
    const cb = tmCredit(back.map((x, i) => e(x[0], x[1], i)), 'task_id', 0);
    const cf = tmCredit(fwd.map((x, i) => e(x[0], x[1], i)), 'task_id', 0);
    const same = tmCredit([e('active', 'active', 1)], 'task_id', 0);
    const created = tmCredit([e(null, 'wait', 1)], 'task_id', 0);
    return { back: cb.ann.rework, fwd: cf.ann.rework, same: same.ann.rework, created: created.ann.rework,
      rank: (typeof OV_RANK !== 'undefined') ? OV_RANK : null };
  }, { D });
  ok('все пять движений назад — возвраты', C.back === 5, C.back);
  ok('движения вперёд возвратами не считаются', C.fwd === 0, C.fwd);
  ok('«ожидание» и «на паузе» — одна ступень', C.rank && C.rank.wait === C.rank.hold, C.rank);
  ok('холостая запись возвратом не считается', C.same === 0, C.same);
  ok('строка создания тоже', C.created === 0, C.created);

  /* ═════════ D. просрочка у человека — по моменту ═════════ */
  console.log('\n[D] просрочка на лидерборде');
  const Dd = await page.evaluate(() => {
    const now = Date.parse('2026-06-20T18:00:00Z');
    return {
      timedPassed: ovOverMoment('active', '2026-06-20', '10:00', now),
      timedAhead: ovOverMoment('active', '2026-06-20', '20:00', now),
      noTime: ovOverMoment('active', '2026-06-20', null, now),
      done: ovOverMoment('done', '2026-06-01', '10:00', now)
    };
  });
  ok('срок сегодня в 10:00, сейчас 18:00 — просрочено', Dd.timedPassed, Dd);
  ok('срок сегодня в 20:00 — ещё нет', !Dd.timedAhead, Dd);
  ok('без времени — до конца дня не просрочено', !Dd.noTime, Dd);
  ok('выполненное не висит просрочкой на человеке', !Dd.done, Dd);
  /* лидерборд, сводка и карточка проекта обязаны отвечать одинаково */
  const D2 = await page.evaluate(() => {
    const src = [...document.querySelectorAll('script')].map(s => s.textContent).join('\n');
    return { oldRule: (src.match(/due_date\+'T00:00:00'\) < today/g) || []).length,
      shared: (src.match(/ovOverMoment\(/g) || []).length };
  });
  /* определение плюс два места вызова: «Сводка» и лидерборд */
  ok('правило просрочки одно на модули', D2.shared >= 3, D2);
  ok('старое правило «по дате» из лидерборда убрано', D2.oldRule === 0, D2);

  /* ═════════ E. секунды в работе ═════════ */
  console.log('\n[E] время в работе');
  const E = await page.evaluate(() => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const T = o => Object.assign({ status: 'done', time_spent: 0 }, o);
    return {
      stored: cycWorkSec(T({ time_spent: 600 }), now),
      live: cycWorkSec(T({ time_spent: 600, status: 'active', timer_started: new Date(now - 60000).toISOString() }), now),
      closed: cycWorkSec(T({ time_spent: 600, status: 'done', timer_started: new Date(now - 60000).toISOString() }), now),
      broken: cycWorkSec(T({ time_spent: 600, status: 'active', timer_started: 'мусор' }), now),
      neg: cycWorkSec(T({ time_spent: -10 }), now)
    };
  });
  ok('накопленное берётся как есть', E.stored === 600, E.stored);
  ok('у задачи в работе счётчик тикает', E.live === 660, E.live);
  ok('у закрытой задачи стоит', E.closed === 600, E.closed);
  ok('порченая дата не роняет сумму в NaN', E.broken === 600, E.broken);
  ok('отрицательное накопленное не вычитается', E.neg === 0, E.neg);
  const E2 = await page.evaluate(() => {
    const src = [...document.querySelectorAll('script')].map(s => s.textContent).join('\n');
    return (src.match(/const _ws=\(t\.time_spent\|\|0\)/g) || []).length;
  });
  ok('своей копии счётчика в загрузчике команды не осталось', E2 === 0, E2);

  /* ═════════ F. «Время задачи» не подменяет определение ═════════ */
  console.log('\n[F] метрика «Время задачи»');
  const F = await page.evaluate(() => {
    const src = [...document.querySelectorAll('script')].map(s => s.textContent).join('\n');
    return { fallback: /Fallback: если time_spent не трекается/.test(src),
      wall: /возвращаемся к wall-clock подходу/.test(src),
      metrics: (typeof KPI_METRICS !== 'undefined') ? {
        vy: KPI_METRICS.vyrabotka && KPI_METRICS.vyrabotka.weight,
        sk: KPI_METRICS.skorost && KPI_METRICS.skorost.weight,
        nd: KPI_METRICS.nadezhnost && KPI_METRICS.nadezhnost.weight,
        ka: KPI_METRICS.kachestvo && KPI_METRICS.kachestvo.weight } : null };
  });
  /* при отсутствии трекнутого времени метрика обязана сказать «нет данных»:
     иначе у одного в колонке отработанные часы, у соседнего — календарные */
  ok('молчаливого перехода на календарные часы больше нет', !F.fallback && !F.wall, F);
  ok('веса четырёх операционных метрик складываются в сотню',
    F.metrics && (F.metrics.vy + F.metrics.sk + F.metrics.nd + F.metrics.ka) === 100, F.metrics);

  /* ═════════ G. пустое и битое ═════════ */
  console.log('\n[G] пустое и битое');
  const G = await page.evaluate(() => {
    const now = Date.parse('2026-06-20T12:00:00Z');
    const empty = tmCredit([], 'task_id', 0);
    const nul = tmCredit(null, 'task_id', 0);
    const junk = tmCredit([{ task_id: 'x', changed_by: 'ann', old_status: 'active', new_status: 'done', created_at: 'не-дата' }], 'task_id', now - 30 * 86400000);
    /* порядок решает, какое «готово» первое: метки приходят в разной записи */
    const mixed = tmCredit([
      { task_id: 'y', changed_by: 'ann', old_status: 'active', new_status: 'done', created_at: '2026-06-10T12:00:00+03:00' },
      { task_id: 'y', changed_by: 'bob', old_status: 'active', new_status: 'done', created_at: '2026-06-10T10:00:00Z' }
    ], 'task_id', 0);
    return { empty: Object.keys(empty).length, nul: Object.keys(nul).length,
      junkUniq: junk.ann.uniq, junkLast: junk.ann.last,
      annUniq: mixed.ann.uniq, annRedo: mixed.ann.redo, bobUniq: mixed.bob.uniq, bobRedo: mixed.bob.redo };
  });
  ok('пустой журнал даёт пустой результат', G.empty === 0, G.empty);
  ok('отсутствие журнала не роняет расчёт', G.nul === 0, G.nul);
  ok('битая дата в окно не попадает', G.junkUniq === 0, G);
  ok('и не становится последней активностью', G.junkLast === null, G.junkLast);
  ok('первым считается более раннее по времени, а не по написанию метки',
    G.annUniq === 1 && G.bobRedo === 1 && G.bobUniq === 0, G);

  console.log(errs.length ? 'ОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('страница не бросила ни одной ошибки', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
