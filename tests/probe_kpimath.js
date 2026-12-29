/* probe_kpimath — арифметика KPI, лидерборда и разбора публикации.

   Три вопроса, на которые здесь есть ответ:

   1. Сколько пройдено к цели. У метрики «чем меньше, тем лучше» ноль лежит
      ЗА целью, поэтому «база по умолчанию = 0» переворачивала знак: чем хуже
      результат, тем выше процент. Проверяем обе стороны и монотонность.
   2. За какой срок мерить. Цель живёт свой период, а значение считалось за
      скользящие 30 дней — и статус «в темпе» сравнивал разное с разным.
   3. Кто выше в рейтинге. «Нет данных» обязано быть худшим местом, а не
      первым: у «Скорости» значение отрицательное, и заглушка −1 била все
      настоящие замеры.  */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  /* время в этой пробе записано по Гринвичу («…Z») — и часы страницы по Гринвичу: сроки кабинет считает по местному времени */
  const b = await chromium.launch();
  const page = await b.newPage({ timezoneId: 'UTC', viewport: { width: 1400, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  console.log('[A] прогресс к цели');
  const P = await page.evaluate(() => {
    const up = { dir: 'up' }, dn = { dir: 'down' };
    const r = v => Math.round(v * 10) / 10;
    return {
      upBase:      r(_kpi3Progress(up, 100, 20, 60)),    // путь 80, пройдено 40
      upNoBase:    r(_kpi3Progress(up, 100, 0, 40)),
      upDone:      r(_kpi3Progress(up, 100, 0, 140)),    // перевыполнение обрезается
      upSame:      r(_kpi3Progress(up, 100, 100, 100)),  // цель равна базе
      dnBase:      r(_kpi3Progress(dn, 4, 16, 10)),      // путь 12, пройдено 6
      dnNoBaseBad: r(_kpi3Progress(dn, 4, 0, 10)),       // вдвое с половиной хуже цели
      dnNoBaseWorse: r(_kpi3Progress(dn, 4, 0, 20)),
      dnNoBaseGood:r(_kpi3Progress(dn, 4, 0, 2)),        // лучше цели
      dnNoBaseAt:  r(_kpi3Progress(dn, 4, 0, 4)),        // ровно цель
      dnZeroTgt:   r(_kpi3Progress(dn, 0, 0, 0)),        // «ноль откатов» достигнут
      dnZeroTgtBad:r(_kpi3Progress(dn, 0, 0, 5)),
      dnBaseWrongSide: r(_kpi3Progress(dn, 4, 2, 10)),   // база «не с той стороны» цели
      noVal:       _kpi3Progress(up, 100, 0, null),
      noMetric:    _kpi3Progress(null, 100, 0, 50),
      nan:         _kpi3Progress(dn, 4, 0, NaN),
    };
  });
  ok('вверх с базой: 20→100, сейчас 60 — половина пути', P.upBase === 50, P);
  ok('вверх без базы: 40 из 100', P.upNoBase === 40, P);
  ok('перевыполнение не даёт больше сотни', P.upDone === 100, P);
  ok('цель равна базе и достигнута — сто, а не ноль', P.upSame === 100, P);
  ok('вниз с базой: 16→4, сейчас 10 — половина пути', P.dnBase === 50, P);
  ok('вниз без базы и вдвое хуже цели — 40 %, а не «достигли»', P.dnNoBaseBad === 40, P);
  ok('хуже — значит меньше процентов', P.dnNoBaseWorse < P.dnNoBaseBad, P);
  ok('вниз без базы и лучше цели — сто', P.dnNoBaseGood === 100, P);
  ok('ровно цель — тоже сто', P.dnNoBaseAt === 100, P);
  ok('цель «ноль» достигнута нулём', P.dnZeroTgt === 100, P);
  ok('цель «ноль» при пяти — ноль процентов', P.dnZeroTgtBad === 0, P);
  ok('база с неверной стороны цели игнорируется', P.dnBaseWrongSide === 40, P);
  ok('нет значения — нет прогресса', P.noVal === 0, P);
  ok('нет метрики — нет прогресса', P.noMetric === 0, P);
  ok('NaN не проходит в проценты', P.nan === 0, P);

  console.log('\n[B] окно измерения — период цели');
  const W = await page.evaluate(() => {
    window._kpi3 = window._kpi3 || {};
    _kpi3.category = 'member';
    _kpi3.period = { start_date: '2026-01-01', end_date: '2026-12-31' };
    const past = _kpi3GoalWindow({ _period_start: '2026-01-01', _period_end: '2026-03-31' });
    const live = _kpi3GoalWindow({ _period_start: '2026-01-01', _period_end: '2099-12-31' });
    const roll = (() => { _kpi3.period = null; const w = _kpi3GoalWindow({}); _kpi3.period = { start_date: '2026-01-01', end_date: '2026-12-31' }; return w; })();
    const k1 = _kpi3GoalKey({ scope_id: 'm1', _period_start: '2026-01-01', _period_end: '2026-03-31' });
    const k2 = _kpi3GoalKey({ scope_id: 'm1', _period_start: '2026-04-01', _period_end: '2026-06-30' });
    const rolled = _kpi3ResolveWindow();
    return { past, live, roll, k1, k2, rollDays: rolled.days,
      liveToNow: Math.abs(new Date(live.to).getTime() - Date.now()) < 3 * 3600000 };
  });
  ok('начало окна — начало периода цели', W.past.from.slice(0, 10) === '2026-01-01', W.past);
  ok('закрытый период не тянется до сегодня', W.past.to.slice(0, 10) === '2026-03-31', W.past);
  ok('открытый период считается по «сейчас»', W.liveToNow, W.live);
  ok('без периода остаются прежние 30 дней', W.roll.days === 30 && W.rollDays === 30, W.roll);
  ok('у целей с разными периодами разные ключи кеша', W.k1 !== W.k2, [W.k1, W.k2]);

  console.log('\n[C] взвешенное среднее по охвату');
  const M = await page.evaluate(() => {
    const row = m => ({ m });
    const A = _kpiWMean([row({ er: 10, total_reach: 1000 }), row({ er: 2, total_reach: 9000 })], 'er');
    /* у второго проекта итоговое поле пустое, но охват собран по площадкам —
       он обязан попасть и в число, и в размер выборки */
    const B = _kpiWMean([row({ er: 10, total_reach: 1000 }),
                         row({ er: 2, reels_reach: 5000, stories_reach: 3000, posts_reach: 1000 })], 'er');
    const C = _kpiWMean([row({ er: 10, total_reach: 0 }), row({ er: 4, total_reach: 0 })], 'er');
    const D = _kpiWMean([row({ er: 10, total_reach: 1000 }), row({ total_reach: 9000 })], 'er');
    return { a: Math.round(A.v * 100) / 100, an: A.n,
             b: Math.round(B.v * 100) / 100, bn: B.n,
             c: C.v, cn: C.n, d: Math.round(D.v * 100) / 100, dn: D.n };
  });
  ok('вес — охват: 10×1000 + 2×9000 = 2,8', M.a === 2.8, M);
  ok('и выборка равна двум', M.an === 2, M);
  ok('охват по площадкам считается так же, как в метрике «Охват»', M.b === 2.8, M);
  ok('проект с охватом по площадкам не выпадает из выборки', M.bn === 2, M);
  ok('нулевой охват у всех — считать нечего', M.c === null && M.cn === 0, M);
  ok('проект без значения метрики в выборку не идёт', M.dn === 1 && M.d === 10, M);

  console.log('\n[D] рейтинг: «нет данных» — худшее место');
  const L = await page.evaluate(() => {
    const H = 3600000, now = Date.now();
    PROJECTS.length = 0;
    PROJECTS.push({ id: 'fast', name: 'Быстрый', status: 'active', color: '#37E6C8', pct: 50, stages: '2 / 4' });
    PROJECTS.push({ id: 'slow', name: 'Медленный', status: 'active', color: '#E3B567', pct: 50, stages: '2 / 4' });
    PROJECTS.push({ id: 'mute', name: 'Без данных', status: 'active', color: '#8A8FFF', pct: 50, stages: '0 / 4' });
    const ev = (sid, pid, from, to, ms) => ({ stage_id: sid, project_id: pid, changed_by: 'u1',
      old_status: from, new_status: to, created_at: new Date(now - ms).toISOString() });
    const hist = [
      ev('s1', 'fast', 'wait', 'active', 30 * 24 * H), ev('s1', 'fast', 'active', 'done', 30 * 24 * H - 2 * H),
      ev('s2', 'slow', 'wait', 'active', 30 * 24 * H), ev('s2', 'slow', 'active', 'done', 30 * 24 * H - 40 * H),
    ];
    window._teamRaw = { tasks: [], hist, taskHist: [], taskDue: {}, taskDueT: {}, taskDiff: {}, taskProj: {},
      stageProj: { s1: 'fast', s2: 'slow' }, stageDue: {}, stageDueT: {}, loadedAt: now };
    _opsSort = 'speed'; _opsPeriod = 'all';
    const host = document.createElement('div'); host.innerHTML = ldOpsHTML();   /* в рейтинге — строки, без замеров — в подписи под ним */
    const names = [...host.querySelectorAll('.ld-i .am-p1 b[data-own], .ld-l .ax-cap [data-own]')].map(e => e.textContent);
    const O = computeProjectOps('all');
    const byId = {}; O.rows.forEach(r => byId[r.p.id] = r);
    return { names, medFast: byId.fast.med / H, medSlow: byId.slow.med / H, medMute: byId.mute.med };
  });
  ok('замеры разошлись: 2 часа против 40', L.medFast === 2 && L.medSlow === 40, L);
  ok('у проекта без событий замера нет', L.medMute === null, L);
  ok('первым идёт самый быстрый', L.names[0] === 'Быстрый', L.names);
  ok('вторым — медленный, у него хотя бы есть замер', L.names[1] === 'Медленный', L.names);
  ok('проект без данных ушёл в конец, а не на пьедестал', L.names[2] === 'Без данных', L.names);

  console.log('\n[E] «в срок» считается по моменту дедлайна');
  const T = await page.evaluate(() => {
    const H = 3600000, now = Date.now();
    const day = n => { const d = new Date(now - n * 24 * H); return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    PROJECTS.length = 0;
    PROJECTS.push({ id: 'p1', name: 'P', status: 'active', color: '#37E6C8', pct: 0, stages: '0 / 1' });
    /* задача закрыта в 15:00 того же дня, срок — 10:00: это опоздание,
       хотя календарный день совпал */
    const closedAt = new Date(day(3) + 'T15:00:00').toISOString();
    const th = [
      { task_id: 't1', project_id: 'p1', changed_by: 'u1', old_status: 'wait', new_status: 'active',
        created_at: new Date(new Date(day(4) + 'T09:00:00')).toISOString() },
      { task_id: 't1', project_id: 'p1', changed_by: 'u1', old_status: 'active', new_status: 'done', created_at: closedAt },
    ];
    const mk = tm => { window._teamRaw = { tasks: [], hist: [], taskHist: th, taskDue: { t1: day(3) },
      taskDueT: { t1: tm }, taskDiff: {}, taskProj: { t1: 'p1' }, stageProj: {}, stageDue: {}, stageDueT: {}, loadedAt: now };
      const O = computeProjectOps('all'); const r = O.rows.filter(x => x.p.id === 'p1')[0];
      return { withDue: r.withDue, onTime: r.onTime }; };
    return { at10: mk('10:00'), at18: mk('18:00'), noTime: mk(null) };
  });
  ok('срок 10:00, сдано в 15:00 — не в срок', T.at10.withDue === 1 && T.at10.onTime === 0, T);
  ok('срок 18:00, сдано в 15:00 — в срок', T.at18.withDue === 1 && T.at18.onTime === 1, T);
  ok('без часа срок держится до конца дня — в срок', T.noTime.withDue === 1 && T.noTime.onTime === 1, T);

  console.log('\n[E2] открытая задача горит по моменту, а не по календарю');
  const OV = await page.evaluate(() => {
    const now = new Date(), z = n => String(n).padStart(2, '0');
    const today = now.getFullYear() + '-' + z(now.getMonth() + 1) + '-' + z(now.getDate());
    /* Срок «сегодня в 00:00» уже прошёл в любой час суток, кроме самой первой
       минуты, а календарное правило «дата < сегодня» его не ловит никогда —
       разница видна независимо от времени прогона. */
    if (now.getHours() === 0 && now.getMinutes() < 1) return { skip: true };
    PROJECTS.length = 0;
    PROJECTS.push({ id: 'p1', name: 'P', status: 'active', color: '#37E6C8', pct: 0, stages: '0 / 1' });
    const mk = tm => { window._teamRaw = { tasks: [{ id: 't1', project_id: 'p1', assignee_id: 'u1',
        status: 'active', due_date: today, due_time: tm }], hist: [], taskHist: [], taskDue: {}, taskDueT: {},
        taskDiff: {}, taskProj: {}, stageProj: {}, stageDue: {}, stageDueT: {}, loadedAt: Date.now() };
      const r = computeProjectOps('all').rows.filter(x => x.p.id === 'p1')[0];
      return { open: r.open, overdue: r.overdue }; };
    return { past: mk('00:00'), ahead: mk('23:59') };
  });
  ok('срок «сегодня в 00:00» уже прошёл — задача просрочена', OV.skip || (OV.past.open === 1 && OV.past.overdue === 1), OV);
  ok('срок «сегодня к 23:59» ещё держится', OV.skip || (OV.ahead.open === 1 && OV.ahead.overdue === 0), OV);

  console.log('\n[F] публикация с подписками, но без охвата');
  const CT = await page.evaluate(() => {
    const u = { title: 'Кейс', kind: 'post', reach: 0, views: 100, likes: 0, comments: 0,
      saves: 0, shares: 0, gain: 15 };
    Object.assign(u, ctRates(u));
    let html = '', crash = '';
    try { html = ctStory(u, { units: [u] }, [], { пц: null, er: null, lr: null, tr: null, sr: null, shr: null, fcr: null }); }
    catch (e) { crash = String(e); }
    return { fcr: u.fcr, crash, hasGain: /15/.test(html), honest: /не от чего|не заполнен/.test(html) };
  });
  ok('без охвата ставки на тысячу нет', CT.fcr === null, CT);
  ok('разбор публикации не падает', CT.crash === '', CT.crash);
  ok('число подписок всё равно названо', CT.hasGain, CT);
  ok('и сказано, почему ставки нет', CT.honest, CT);

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('страница не бросила ни одной ошибки', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
