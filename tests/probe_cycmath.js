/* probe_cycmath — арифметика модуля «Циклы».

   Раньше эта математика жила внутри загрузчика, рядом с запросами в базу, и
   проверить её было нечем: probe_cyc подставляет уже готовые числа и смотрит
   на списки. А ровно здесь считается то, из-за чего в модуле спорят: сколько
   на самом деле шёл этап.

   Три величины, которые нельзя путать:
     lead   — от первого «В работе» до «Завершён». Календарное время: ночь,
              выходные и возврат на доработку входят.
     active — сколько из этого этап реально стоял в «В работе».
     idle   — lead − active.

   История ниже собрана руками, все ожидания посчитаны на бумаге.

   БРИФ (этап s1, проект p1) — один инстанс с возвратом:
     10:00 active · 11:00 wait · 09:00 следующего дня active · 10:00 done
     lead = 24 ч, active = 1 ч + 1 ч = 2 ч, idle = 22 ч, возвратов 1.
   СЦЕНАРИИ (s2, p1) — два инстанса без возвратов:
     инстанс 1: 2 ч lead, 2 ч active
     инстанс 2: 6 ч lead, 6 ч active
     медиана lead = 4 ч, медиана active = 4 ч, idle = 0, возвратов 0%.
   СЪЁМКА (s3, p1) — открыт и не закрыт: в инстансы не идёт, попадает в WIP.
   МОНТАЖ (s4, p2) — закрыт без единого «В работе»: инстанса нет,
     в покрытие данными идёт как этап с историей, но без замера.

   Отсюда:
     инстансов 3, этапов с замером 2 из 4 → покрытие 50%
     узкое место — БРИФ (24 ч против 4 ч)
     доля p50 БРИФА = 24 / (24 + 4) = 86%
     цикл проекта p1 = от старта БРИФА до финиша последнего этапа прохода
     p90 не показывается ни у кого: у обоих n < 5. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const H = 3600000, D = 24 * H;

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 180)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  const R = await page.evaluate(({ H, D }) => {
    /* Точка отсчёта фиксированная: иначе «сейчас» уедет между прогонами и
       WIP-часы будут каждый раз другими. */
    const T0 = Date.parse('2026-06-01T10:00:00Z');
    const now = T0 + 3 * D;
    const e = (sid, pid, name, st, at) => ({ stage_id: sid, project_id: pid, stage_name: name, new_status: st, created_at: new Date(at).toISOString() });
    const hist = [
      e('s1', 'p1', 'БРИФ', 'active', T0),
      e('s1', 'p1', 'БРИФ', 'wait', T0 + H),
      e('s1', 'p1', 'БРИФ', 'active', T0 + 23 * H),
      e('s1', 'p1', 'БРИФ', 'done', T0 + 24 * H),
      e('s2', 'p1', 'СЦЕНАРИИ', 'active', T0 + 24 * H),
      e('s2', 'p1', 'СЦЕНАРИИ', 'done', T0 + 26 * H),
      e('s2', 'p1', 'СЦЕНАРИИ', 'active', T0 + 30 * H),
      e('s2', 'p1', 'СЦЕНАРИИ', 'done', T0 + 36 * H),
      e('s3', 'p1', 'СЪЁМКА', 'active', T0 + 40 * H),
      e('s4', 'p2', 'МОНТАЖ', 'done', T0 + 5 * H),
    ];
    const r = cycStageMath(hist, now);
    const row = n => r.stageRows.filter(x => x.name === n)[0] || null;
    return {
      inst: r.instances.length,
      brief: row('БРИФ'), scen: row('СЦЕНАРИИ'),
      bn: r.bottleneck, cov: { d: r.coverageDone, t: r.coverageTotal, p: r.coveragePct },
      wip: r.wips.map(w => ({ n: w.name, since: Math.round(w.sinceMs / H) })),
      proj: { ms: r.projMedianMs, n: r.projCount },
      names: r.stageRows.map(x => x.name),
    };
  }, { H, D });

  console.log('[A] инстанс собирается из пары «старт → финиш»');
  ok('незакрытый этап в замеры не идёт, а становится WIP',
    R.inst === 3 && R.wip.length === 1 && R.wip[0].n === 'СЪЁМКА', { inst: R.inst, wip: R.wip });
  ok('этап, закрытый без единого «в работе», замера не даёт',
    R.names.indexOf('МОНТАЖ') < 0, R.names);
  ok('WIP считает часы от старта, а не от начала истории', R.wip[0].since === 32, R.wip);

  console.log('[B] БРИФ: возврат удлиняет цикл, но не работу');
  ok('цикл этапа — сутки: от первого «в работе» до «завершён»',
    R.brief.p50Ms === 24 * H, R.brief.p50Ms / H);
  ok('в работе он был два часа из этих суток', R.brief.actMedMs === 2 * H, R.brief.actMedMs / H);
  ok('простой — ровно разница, 22 часа', R.brief.lossMs === 22 * H, R.brief.lossMs / H);
  ok('возврат засчитан один, но процент не показывается: замер один',
    R.brief.n === 1 && R.brief.reworkPct === null, R.brief);
  ok('p90 по одному замеру не выдумывается', R.brief.p90Ms === null, R.brief.p90Ms);
  ok('и сам замер помечен как ненадёжный', R.brief.lowSample === true, R.brief.lowSample);

  console.log('[C] СЦЕНАРИИ: два инстанса, медиана между ними');
  ok('медиана цикла 4 часа — середина между 2 и 6', R.scen.p50Ms === 4 * H, R.scen.p50Ms / H);
  ok('работа равна циклу: этап не откладывали', R.scen.actMedMs === 4 * H, R.scen.actMedMs / H);
  ok('простоя нет', R.scen.lossMs === 0, R.scen.lossMs);
  ok('возвратов ноль процентов, а не «нет данных»', R.scen.reworkPct === 0, R.scen.reworkPct);
  ok('два замера — уже не «мало данных»? нет, порог три', R.scen.lowSample === true, R.scen);

  console.log('[D] сводные числа');
  ok('узкое место — БРИФ, он же самый долгий',
    R.bn && R.bn.name === 'БРИФ' && R.bn.p50Ms === 24 * H, R.bn);
  /* В знаменателе покрытия — этапы, которые хотя бы раз ЗАКРЫЛИСЬ: БРИФ,
     СЦЕНАРИИ и МОНТАЖ. СЪЁМКА идёт прямо сейчас, измерять в ней пока нечего,
     и держать её в знаменателе значило бы вечно занижать покрытие. */
  ok('покрытие: замер есть у двух этапов из трёх закрытых',
    R.cov.d === 2 && R.cov.t === 3 && R.cov.p === 67, R.cov);
  ok('доля p50 БРИФА — 86% от суммы медиан', R.brief.sharePct === 86, R.brief.sharePct);
  ok('доля СЦЕНАРИЕВ — оставшиеся 14%', R.scen.sharePct === 14, R.scen.sharePct);
  ok('доли складываются в сотню', R.brief.sharePct + R.scen.sharePct === 100,
    [R.brief.sharePct, R.scen.sharePct]);
  /* Цикл проекта — от старта первого этапа последнего прохода до финиша
     последнего. БРИФ стартовал в T0, СЦЕНАРИИ закрылись в T0+36ч, причём
     СЦЕНАРИИ шли дважды: повтор этапа не должен выкидывать проект из замера. */
  ok('цикл проекта — 36 часов по одному проекту',
    R.proj.ms === 36 * H && R.proj.n === 1, R.proj);

  console.log('[E] правила, на которых модуль легко соврал бы');
  const E = await page.evaluate(({ H, D }) => {
    const T0 = Date.parse('2026-06-01T10:00:00Z'), now = T0 + 10 * D;
    const e = (sid, pid, name, st, at) => ({ stage_id: sid, project_id: pid, stage_name: name, new_status: st, created_at: new Date(at).toISOString() });
    /* Продление договора переводит все этапы в wait одним пакетом. Это граница
       нового цикла, а не возврат: иначе открытый инстанс тянулся бы через
       продление и завышал все медианы. */
    const bulk = [];
    ['a', 'b', 'c'].forEach((k, i) => { bulk.push(e('r' + k, 'p9', 'ЭТАП ' + k, 'active', T0)); });
    ['a', 'b', 'c'].forEach((k, i) => { bulk.push(e('r' + k, 'p9', 'ЭТАП ' + k, 'wait', T0 + 5 * H + i)); });
    ['a', 'b', 'c'].forEach((k, i) => { bulk.push(e('r' + k, 'p9', 'ЭТАП ' + k, 'active', T0 + 6 * H)); });
    ['a', 'b', 'c'].forEach((k, i) => { bulk.push(e('r' + k, 'p9', 'ЭТАП ' + k, 'done', T0 + 8 * H)); });
    const withBulk = cycStageMath(bulk, now);
    /* Пять замеров одного этапа — здесь p90 уже честен. */
    const many = [];
    for (let i = 0; i < 5; i++) {
      many.push(e('m1', 'p8', 'МНОГО', 'active', T0 + i * D));
      many.push(e('m1', 'p8', 'МНОГО', 'done', T0 + i * D + (i + 1) * H));   // 1,2,3,4,5 часов
    }
    const withMany = cycStageMath(many, now);
    const mrow = withMany.stageRows[0];
    return {
      bulkRow: withBulk.stageRows[0],
      bulkInst: withBulk.instances.map(x => ({ n: x.name, lead: x.leadMs / H, ret: x.returns })),
      p90: mrow.p90Ms, p50: mrow.p50Ms, n: mrow.n, low: mrow.lowSample,
    };
  }, { H, D });
  ok('массовый сброс при продлении не оставляет за собой возвратов',
    E.bulkInst.length === 3 && E.bulkInst.every(x => x.ret === 0), E.bulkInst);
  ok('и цикл после сброса меряется от нового старта: 2 часа, а не 8',
    E.bulkRow.p50Ms === 2 * H, E.bulkRow.p50Ms / H);
  ok('на пяти замерах медиана — третий по величине, 3 часа', E.p50 === 3 * H, E.p50 / H);
  ok('и p90 наконец показывается: 4,6 часа', Math.round(E.p90 / H * 100) === 460, E.p90 / H);
  ok('пять замеров — уже не «мало данных»', E.low === false, E.low);

  console.log('[F] продление, растянутое во времени');
  const F = await page.evaluate(({ H, D }) => {
    const T0 = Date.parse('2026-06-01T10:00:00Z'), now = T0 + 10 * D;
    const e = (sid, pid, name, st, at) => ({ stage_id: sid, project_id: pid, stage_name: name, new_status: st, created_at: new Date(at).toISOString() });
    /* Пакет пишется в базу построчно и растягивается на десятки секунд. Раньше
       события раскладывались по фиксированным вёдрам в 10 секунд, и продление,
       попавшее на границу, не опознавалось: открытый инстанс тянулся сквозь
       него, завышая медиану вчетверо и дорисовывая возврат. */
    const edge = Math.ceil((T0 + 5 * H) / 10000) * 10000;
    const mk = (offsets) => { const h = [];
      ['a', 'b', 'c'].forEach(k => h.push(e('e' + k, 'pE', 'ЭТАП ' + k, 'active', T0)));
      ['a', 'b', 'c'].forEach((k, i) => h.push(e('e' + k, 'pE', 'ЭТАП ' + k, 'wait', offsets[i])));
      ['a', 'b', 'c'].forEach(k => h.push(e('e' + k, 'pE', 'ЭТАП ' + k, 'active', T0 + 6 * H)));
      ['a', 'b', 'c'].forEach(k => h.push(e('e' + k, 'pE', 'ЭТАП ' + k, 'done', T0 + 8 * H)));
      return cycStageMath(h, now); };
    const onEdge = mk([edge - 40, edge - 20, edge + 30]);      // через границу ведра
    const slow   = mk([T0 + 5 * H, T0 + 5 * H + 12000, T0 + 5 * H + 29000]);   // 29 секунд
    const tooSlow = mk([T0 + 5 * H, T0 + 5 * H + 40000, T0 + 5 * H + 95000]);  // 95 секунд — уже не пакет
    /* три «ожидания» ОДНОГО этапа за минуту — это возвраты, а не сброс доски */
    const one = [e('o1', 'pO', 'ОДИН', 'active', T0)];
    [1, 2, 3].forEach(i => { one.push(e('o1', 'pO', 'ОДИН', 'wait', T0 + i * 1000)); one.push(e('o1', 'pO', 'ОДИН', 'active', T0 + i * 1000 + 100)); });
    one.push(e('o1', 'pO', 'ОДИН', 'done', T0 + 4 * H));
    const oneR = cycStageMath(one, now);
    return { edge: onEdge.instances.map(x => ({ l: x.leadMs / H, r: x.returns })),
      slow: slow.instances.map(x => ({ l: x.leadMs / H, r: x.returns })),
      tooSlow: tooSlow.instances.map(x => ({ l: x.leadMs / H, r: x.returns })),
      one: oneR.instances.map(x => ({ l: x.leadMs / H, r: x.returns })) };
  }, { H, D });
  ok('продление на границе окна опознаётся: цикл 2 часа, а не 8',
    F.edge.length === 3 && F.edge.every(x => x.l === 2 && x.r === 0), F.edge);
  ok('и растянутое на полминуты — тоже',
    F.slow.length === 3 && F.slow.every(x => x.l === 2 && x.r === 0), F.slow);
  ok('а разбросанное на полторы минуты пакетом уже не считается',
    F.tooSlow.length === 3 && F.tooSlow.every(x => x.l === 8 && x.r === 1), F.tooSlow);
  ok('три отката одного этапа — это возвраты, а не сброс доски',
    F.one.length === 1 && F.one[0].r === 3 && F.one[0].l === 4, F.one);

  console.log('[G] длительность: единица выбирается после округления');
  const G = await page.evaluate(() => [59500, 3599000, 3599999, 86399000, 5400000, 3600000, 86400000, 0, -5, null].map(_cycDur));
  ok('59,5 секунды — это минута, а не «60 с»', G[0] === '1 мин', G[0]);
  ok('59,98 минуты — это час, а не «60 мин»', G[1] === '1 ч' && G[2] === '1 ч', G.slice(1, 3));
  ok('23,99 часа — это сутки, а не «24 ч»', G[3] === '1 дн', G[3]);
  ok('полтора часа остаются полутора часами', G[4] === '1.5 ч', G[4]);
  ok('ровные значения не ломаются', G[5] === '1 ч' && G[6] === '1 дн', [G[5], G[6]]);
  ok('ноль и пустота честны', G[7] === '0' && G[8] === '0' && G[9] === '—', G.slice(7));

  console.log('[H] секунды на утверждении и в работе');
  const Hh = await page.evaluate(() => {
    const now = Date.parse('2026-06-01T12:00:00Z');
    const T = o => Object.assign({ status: 'done', time_spent: 0, review_spent: 0 }, o);
    return {
      base: cycReviewSec(T({ review_spent: 120 }), now),
      live: cycReviewSec(T({ review_spent: 120, review_started: new Date(now - 60000).toISOString(), status: 'review' }), now),
      closed: cycReviewSec(T({ review_spent: 120, review_started: new Date(now - 60000).toISOString(), status: 'done' }), now),
      broken: cycReviewSec(T({ review_spent: 120, review_started: 'мусор', status: 'review' }), now),
      nul: cycReviewSec(null, now),
      wLive: cycWorkSec(T({ time_spent: 300, status: 'active', timer_started: new Date(now - 120000).toISOString() }), now),
      wBroken: cycWorkSec(T({ time_spent: 300, status: 'active', timer_started: 'мусор' }), now),
      wNeg: cycWorkSec(T({ time_spent: -5 }), now),
      wFuture: cycWorkSec(T({ time_spent: 300, status: 'active', timer_started: new Date(now + 99999).toISOString() }), now),
      wClosed: cycWorkSec(T({ time_spent: 300, status: 'done', timer_started: new Date(now - 120000).toISOString() }), now) };
  });
  ok('без запущенного счётчика — только накопленное', Hh.base === 120, Hh.base);
  ok('пока задача на проверке, счётчик тикает', Hh.live === 180, Hh.live);
  ok('у закрытой задачи счётчик стоит', Hh.closed === 120, Hh.closed);
  /* порченая дата раньше давала NaN, а `if(sec<=0) return` мимо NaN пропускает:
     NaN уходил в сумму и обнулял «всего», «в среднем» и разрезы по этапам */
  ok('порченая дата не превращает сумму в NaN', Hh.broken === 120, Hh.broken);
  ok('пустая задача даёт ноль, а не падение', Hh.nul === 0, Hh.nul);
  ok('работа считается так же', Hh.wLive === 420 && Hh.wBroken === 300, [Hh.wLive, Hh.wBroken]);
  ok('отрицательное накопленное не вычитается', Hh.wNeg === 0, Hh.wNeg);
  ok('счётчик из будущего не даёт отрицательных секунд', Hh.wFuture === 300, Hh.wFuture);
  ok('у закрытой задачи счётчик работы тоже стоит', Hh.wClosed === 300, Hh.wClosed);

  console.log('[I] правила, которые не различить на простой истории');
  const I = await page.evaluate(({ H, D }) => {
    const T0 = Date.parse('2026-06-01T10:00:00Z'), now = T0 + 40 * D;
    const e = (sid, pid, name, st, at) => ({ stage_id: sid, project_id: pid, stage_name: name, new_status: st, created_at: new Date(at).toISOString() });
    /* Три этапа с разной надёжностью выборки в одном проекте:
       ДОЛГИЙ  — 3 замера, циклы 10/8/6 ч, работа 1/8/2 ч → простои 9/0/4 ч.
                 Медиана простоя 4 ч, а разность медиан дала бы 8 − 2 = 6 ч.
       ЧАСТЫЙ  — 5 замеров по 1…5 ч: p50 = 3 ч, p90 = 4,6 ч (единственный, у
                 кого p90 вообще есть).
       РЕДКИЙ  — один замер на 40 ч: самый долгий, но верить ему нельзя. */
    const h = []; let day = 0;
    [[10, 1], [8, 8], [6, 2]].forEach(([lead, act]) => {
      const s = T0 + (day++) * D;
      h.push(e('L', 'pI', 'ДОЛГИЙ', 'active', s));
      if (act < lead) { h.push(e('L', 'pI', 'ДОЛГИЙ', 'wait', s + act * H));
                        h.push(e('L', 'pI', 'ДОЛГИЙ', 'active', s + lead * H - 0.0001)); }
      h.push(e('L', 'pI', 'ДОЛГИЙ', 'done', s + lead * H));
    });
    for (let i = 0; i < 5; i++) { const s = T0 + (day++) * D;
      h.push(e('F', 'pI', 'ЧАСТЫЙ', 'active', s)); h.push(e('F', 'pI', 'ЧАСТЫЙ', 'done', s + (i + 1) * H)); }
    { const s = T0 + (day++) * D;
      h.push(e('R', 'pI', 'РЕДКИЙ', 'active', s)); h.push(e('R', 'pI', 'РЕДКИЙ', 'done', s + 40 * H)); }
    const r = cycStageMath(h, now);
    const row = n => r.stageRows.filter(x => x.name === n)[0];

    /* Проект с единственным измеренным этапом: это длительность одного этапа,
       а не цикл проекта, и в замер он идти не должен. */
    const one = [e('o1', 'pJ', 'ОДИН', 'active', T0), e('o1', 'pJ', 'ОДИН', 'done', T0 + 5 * H)];
    const rOne = cycStageMath(one, now);

    /* Проект с продлением: первый проход 5 часов, последний 4. Считать надо
       последний — иначе метрика вечно показывает, как было полгода назад. */
    const ren = [];
    ren.push(e('k1', 'pK', 'A', 'active', T0), e('k1', 'pK', 'A', 'done', T0 + 5 * H));
    ren.push(e('k2', 'pK', 'B', 'active', T0 + H), e('k2', 'pK', 'B', 'done', T0 + 5 * H));
    ['k1', 'k2', 'k3'].forEach((sid, i) => ren.push(e(sid, 'pK', 'C' + i, 'wait', T0 + 10 * H + i * 500)));
    ren.push(e('k1', 'pK', 'A', 'active', T0 + 20 * H), e('k1', 'pK', 'A', 'done', T0 + 21 * H));
    ren.push(e('k2', 'pK', 'B', 'active', T0 + 22 * H), e('k2', 'pK', 'B', 'done', T0 + 24 * H));
    const rRen = cycStageMath(ren, now);

    return { long: row('ДОЛГИЙ'), fast: row('ЧАСТЫЙ'), rare: row('РЕДКИЙ'), bn: r.bottleneck,
      one: { n: rOne.projCount, ms: rOne.projMedianMs, inst: rOne.instances.length },
      ren: { n: rRen.projCount, h: rRen.projMedianMs / H } };
  }, { H, D });
  ok('простой — медиана простоев, а не разность медиан', I.long.lossMs === 4 * H, I.long.lossMs / H);
  ok('медиана цикла и медиана работы при этом свои', I.long.p50Ms === 8 * H && I.long.actMedMs === 2 * H,
    [I.long.p50Ms / H, I.long.actMedMs / H]);
  ok('p90 есть только у того, у кого пять замеров',
    Math.round(I.fast.p90Ms / H * 100) === 460 && I.long.p90Ms === null && I.rare.p90Ms === null,
    [I.fast.p90Ms / H, I.long.p90Ms, I.rare.p90Ms]);
  /* доля считается от суммы медиан: 8 + 3 + 40 = 51 */
  ok('доля этапа — от суммы медиан, а не от худших случаев',
    I.long.sharePct === 16 && I.fast.sharePct === 6 && I.rare.sharePct === 78,
    [I.long.sharePct, I.fast.sharePct, I.rare.sharePct]);
  /* узкое место сначала ищется среди надёжных: иначе один медленный замер
     случайного этапа объявляет себя главной болью агентства */
  ok('узкое место — самый долгий среди надёжных, а не самый долгий вообще',
    I.bn && I.bn.name === 'ДОЛГИЙ' && I.bn.n === 3, I.bn);
  ok('проект с одним измеренным этапом в цикл проекта не идёт',
    I.one.inst === 1 && I.one.n === 0 && I.one.ms === null, I.one);
  ok('цикл проекта считается по последнему проходу: 4 часа, а не 5',
    I.ren.n === 1 && I.ren.h === 4, I.ren);

  console.log(errs.length ? 'ОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('страница не бросила ни одной ошибки', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
