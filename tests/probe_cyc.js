/* probe_cyc — рейтинги модуля «Циклы».
   Блоки фиксированной высоты (решение владельца, декабрь 2026): список — ровно восемь строк со своей прокруткой,
   строки прилипают к краю, кнопки «Ещё» нет; хвост длинного списка догружается при прокрутке.
   Семь списков в модуле говорят об одном: что дольше всего. Проверяем не
   «строка отрисовалась», а те правила, ради которых блок переделан: одна
   высота строки во всех списках, доля показана один раз и считается от
   суммы, повтор не тиражируется по строкам, список не режется посередине. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* Данные под боевой случай: один проект, шесть этапов, девять задач —
   ровно тот набор, на котором блок и разъезжался. */
const seed = (multi) => {
  const H = 3600, M = 60;
  const day = n => new Date(Date.now() + n * 86400000).toISOString();
  const A = 'DeTroyd Smart', B = 'DeTroyd System';
  TEAM = [{ _id: 'm1', name: 'Нур-Ислам', color: '#37E6C8', avatar: null },
          { _id: 'm2', name: 'Мираншах', color: '#8A8FFF', avatar: null }];
  window.TEAM = TEAM; window.TEAM_ARCHIVED = [];
  const t = (title, sec, stage, tid, sid, done, prj) =>
    ({ title, sec, stage, project: prj || A, pid: 'p1', tid, sid, done, date: day(-2), asg: 'm1' });
  Object.assign(CYCLES, {
    _loaded: true, stages: [], chartStages: [], trend: { vals: [], labels: [] }, clients: [],
    agingRows: [], projMedianMs: null, projCount: 0, bottleneck: null,
    coverageDone: 0, coverageTotal: 0, coveragePct: 0, stuckNow: 0,
    reviewTasks: [t('Настроить клиентский кабинет', 2, 'ОПЕРАЦИОНКА', 'r1', 's1', false)],
    reviewNow: 0, reviewCount: 1, reviewTotalSec: 2, reviewAvgSec: 2, reviewStages: [], reviewByWho: [],
    apr: null,
    workTopTasks: [
      t('Заполнить паспорт проекта', 1.5 * H, 'ФОРМУЛИРОВАНИЕ ПАСПОРТА', 'w1', 'sa', true),
      t('Анализ конкурентов', 1.3 * H, 'АНАЛИЗ КОНКУРЕНТОВ', 'w2', 'sb', true),
      t('Разработать бриф', 1 * H, 'БРИФИНГ', 'w3', 'sc', true),
      t('Провести брифинг', 57 * M, 'БРИФИНГ', 'w4', 'sc', true),
      t('Написание сценариев для 10 reels', 41 * M, 'НАПИСАНИЕ СЦЕНАРИЕВ', 'w5', 'sd', false),
      t('Просмотреть паспорт проекта взять ключевые данные', 35 * M, 'ПОДБОР РЕФЕРЕНСОВ', 'w6', 'se', true),
      t('Подбор референсов и идей', 26 * M, 'ПОДБОР РЕФЕРЕНСОВ', 'w7', 'se', true),
      t('Настроить клиентскую группу', 25 * M, 'ОПЕРАЦИОНКА', 'w8', 's1', true),
      t('Настроить клиентский кабинет', 23 * M, 'ОПЕРАЦИОНКА', 'w9', 's1', true, multi ? B : A),
    ],
    workCount: 9, workTotalSec: 7.3 * H, workMedianSec: 41 * M, workMeanSec: 49 * M, workP90Sec: 1.4 * H,
    workDoneCount: 8, workDoneAvgSec: 50 * M, workStages: [], workByAsg: [], workParetoPct: 67,
  });
  REV_Q = ''; WORK_Q = ''; REV_PERIOD = 'all'; WORK_PERIOD = 'all';
  REV_SORT = 'desc'; WORK_SORT = 'desc'; REV_ASG = 'all'; WORK_ASG = 'all';
  REV_PROJ = 'all'; WORK_PROJ = 'all';
  CYN.old = true; renderCycles();
};
const show = () => { const c = document.getElementById('content-ag'); if (!c) return;
  document.body.appendChild(c);
  c.style.cssText = 'position:fixed;left:0;top:0;width:1560px;height:1000px;overflow:auto;background:#0a0d0c;z-index:9;display:block;padding:20px'; };

/* Второй список в блоке трудозатрат — «самые трудоёмкие задачи». */
const workGrid = () => document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div');

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1600, height: 1050 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(() => {
    window.LIVE = false;
    window.tMe = () => ({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' });
    window.ME = window.tMe(); window.toast = t => { window.__toast = String(t); };
    window.agIsOwner = () => true; window.agCanEditProject = () => true; window.agIsPM = () => true;
    PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', status: 'active', _stages: [], _tasks: [] }];
    window.PROJECTS = PROJECTS;
  });
  await page.evaluate(seed, false);
  await page.evaluate(show);
  await page.waitForTimeout(400);

  console.log('\n[A] строка одной высоты — иначе колонки разъезжаются');
  const A = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#content-ag .cyc-r')]
      .filter(r => r.offsetParent !== null);
    return { h: [...new Set(rows.map(r => Math.round(r.getBoundingClientRect().height)))], n: rows.length };
  });
  ok('у всех строк во всех списках одна высота', A.h.length === 1 && A.h[0] === 64, A);

  const B = await page.evaluate(() => {
    const g = [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')];
    const top = c => [...c.querySelectorAll('.cyc-r')].filter(r => r.offsetParent !== null)
      .map(r => Math.round(r.querySelector('.cyc-r-val').getBoundingClientRect().top));
    return { l: top(g[0]), r: top(g[1]) };
  });
  ok('числа в левой и правой колонке стоят на одной высоте',
    B.l.length >= 6 && B.l.slice(0, 6).every((v, i) => Math.abs(v - B.r[i]) <= 1), B);

  console.log('\n[B] блоки фиксированной высоты, данные листаются внутри');
  await page.waitForTimeout(1000);   /* прилипание строк включается после их въезда (0,9 с) */
  const C = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('#content-ag .cyc-rows').forEach(l => { const cs = getComputedStyle(l);
      out.push({ ov: cs.overflowY, h: Math.round(l.getBoundingClientRect().height), snap: cs.scrollSnapType, chain: cs.overscrollBehaviorY }); });
    const g = [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')][1];
    const w = g.querySelector('.cyc-rows'), rows = [...w.querySelectorAll('.cyc-r')];
    return { lists: out, total: rows.length, more: !!document.querySelector('#content-ag .cyc-more'),
      nums: rows.map(r => (r.querySelector('.cyc-r-n') || {}).textContent).join(' '),
      fadeTop: w.classList.contains('sc-top'), end: w.classList.contains('sc-end'), mask: getComputedStyle(w).maskImage };
  });
  /* восемь строк по 64 = 512 пикселей — высота кратна строке; строки прилипают к краю прокрутки */
  ok('у каждого из четырёх списков своя прокрутка и высота ровно восемь строк: 8 × 64 = 512 пикселей',
    C.lists.length === 4 && C.lists.every(l => l.ov === 'auto' && l.h === 512 && /y mandatory/.test(l.snap)), C.lists);
  ok('долистали список до конца — колесо дальше листает страницу (прокрутка не запирается в блоке)', C.lists.every(l => l.chain === 'auto'), C.lists.map(l => l.chain));
  ok('все девять задач в списке, кнопки «Ещё» нет: 01 … 09', C.total === 9 && !C.more && C.nums === '01 02 03 04 05 06 07 08 09', C);
  ok('внизу есть куда листать — список мягко затухает снизу, сверху нет', !C.fadeTop && !C.end && /gradient/.test(C.mask), C);
  const D = await page.evaluate(async () => {
    const w = [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')][1].querySelector('.cyc-rows');
    w.scrollTop = 40; w.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 400));
    const top = w.scrollTop;
    w.scrollTop = w.scrollHeight; w.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 300));
    return { top, max: w.scrollHeight - w.clientHeight, end: w.classList.contains('sc-end'), fadeTop: w.classList.contains('sc-top') };
  });
  /* девять строк: 9 × 64 = 576, видно 512, листать есть на 64 — ровно одну строку */
  /* 40 из 64 — ближе к следующей строке: список встаёт на 64 */
  ok('пролистали на 40 пикселей — список встал на целую строку (64), половины строки нет', D.max === 64 && D.top === 64, D);
  ok('долистали до конца — снизу затухания нет, сверху появилось', D.end && D.fadeTop, D);
  const DH = await page.evaluate(() => {
    const card = document.querySelector('#content-ag .cyc-card--work'), h0 = Math.round(card.getBoundingClientRect().height);
    WORK_Q = 'нет такой задачи'; renderCycles();
    const c2 = document.querySelector('#content-ag .cyc-card--work'), h1 = Math.round(c2.getBoundingClientRect().height);
    const e = [...c2.querySelectorAll('.rev-grid .rev-empty')].map(x => Math.round(x.getBoundingClientRect().height));
    const txt = (c2.querySelector('.rev-empty small') || {}).textContent || '';
    WORK_Q = ''; renderCycles(); return { h0, h1, e, txt };
  });
  const DK = await page.evaluate(async () => {
    const w = () => [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')][1].querySelector('.cyc-rows');
    await new Promise(r => setTimeout(r, 1000)); w().scrollTop = 64; w().dispatchEvent(new Event('scroll'));
    renderCycles(); const kept = w().scrollTop;
    WORK_SORT = 'asc'; renderCycles(); const other = w().scrollTop; WORK_SORT = 'desc'; renderCycles();
    return { kept, other };
  });
  ok('фоновая перерисовка с теми же фильтрами не сбрасывает прокрутку (64), смена сортировки — начинает сверху (0)', DK.kept === 64 && DK.other === 0, DK);
  ok('поиск ничего не нашёл — блок той же высоты, пустые списки тоже по 512 пикселей, подсказка про фильтры',
    DH.h0 === DH.h1 && DH.e.join() === '512,512' && /сбросьте фильтры/.test(DH.txt), DH);
  /* Большое агентство: 100 задач. В документ сразу кладём 40 строк, дальше — по 40 при прокрутке:
     40 → 80 → 100, номера без пропусков и повторов. */
  const DL = await page.evaluate(async () => {
    const save = CYCLES.workTopTasks;
    CYCLES.workTopTasks = Array.from({ length: 100 }, (_, i) => ({ title: 'Задача ' + (i + 1), sec: (200 - i) * 60, stage: 'БРИФИНГ', project: 'DeTroyd Smart', pid: 'p1', tid: 'z' + i, sid: 'sc', done: true, date: new Date().toISOString(), asg: 'm1' }));
    renderCycles();
    const w = () => [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')][1].querySelector('.cyc-rows');
    const n = [w().querySelectorAll('.cyc-r').length];
    for (let k = 0; k < 3; k++){ const x = w(); x.scrollTop = x.scrollHeight; x.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 120)); n.push(x.querySelectorAll('.cyc-r').length); }
    const nums = [...w().querySelectorAll('.cyc-r-n')].map(e => +e.textContent), seq = nums.every((v, i) => v === i + 1);
    const late = w().querySelectorAll('.cyc-r')[60], anim = late && getComputedStyle(late).animationName;
    CYCLES.workTopTasks = save; renderCycles();
    return { n, seq, last: nums[nums.length - 1], anim };
  });
  ok('100 задач: сразу 40 строк, при прокрутке 80, потом все 100; номера 1…100 без пропусков', DL.n.join() === '40,80,100,100' && DL.seq && DL.last === 100, DL);
  ok('догруженные строки появляются сразу, без задержки анимации', DL.anim === 'none', DL.anim);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { const c = document.getElementById('content-ag'); c.style.width = '390px'; renderCycles(); });
  await page.waitForTimeout(300);
  const DM = await page.evaluate(() => ({ h: [...document.querySelectorAll('#content-ag .cyc-rows')].map(l => Math.round(l.getBoundingClientRect().height)) }));
  /* 5 × 64 = 320: между списками остаётся место листать страницу */
  ok('на телефоне (390) списки по пять строк: 5 × 64 = 320 пикселей', DM.h.length === 4 && DM.h.every(h => h === 320), DM);
  await page.setViewportSize({ width: 1600, height: 1050 });
  await page.evaluate(() => { const c = document.getElementById('content-ag'); c.style.width = '1560px'; renderCycles(); });
  await page.waitForTimeout(1000);

  console.log('\n[C] доля показана один раз и считается от суммы списка');
  const E = await page.evaluate(() => {
    const g = [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')];
    const sh = c => [...c.querySelectorAll('.cyc-r')]
      .map(r => parseFloat(getComputedStyle(r).getPropertyValue('--cyc-sh')) || 0);
    const bars = c => [...c.querySelectorAll('.cyc-r')].filter(r => r.querySelector('.cyc-bar, .cyc-body .cyc-bar')).length;
    const st = sh(g[0]), tk = sh(g[1]);
    return { st, tk, sumSt: Math.round(st.reduce((a, x) => a + x, 0)), sumTk: Math.round(tk.reduce((a, x) => a + x, 0)),
      oldBars: bars(g[0]) + bars(g[1]),
      firstTk: tk[0] };
  });
  ok('доли этапов складываются в сто процентов', Math.abs(E.sumSt - 100) <= 1, E.sumSt);
  ok('доли задач тоже складываются в сто, а не считаются от максимума',
    Math.abs(E.sumTk - 100) <= 1 && E.firstTk < 40, { sum: E.sumTk, first: E.firstTk });
  ok('отдельной полосы в теле строки больше нет — доля живёт в основании', E.oldBars === 0, E.oldBars);

  const F = await page.evaluate(() => {
    const r = document.querySelector('#content-ag .cyc-card--work .rev-grid .cyc-r');
    const after = getComputedStyle(r, '::after');
    return { sh: getComputedStyle(r).getPropertyValue('--cyc-sh').trim(),
      bg: after.backgroundImage, h: after.height,
      anim: getComputedStyle(r).animationName };
  });
  ok('полоса нарисована без анимации: доля видна сразу, а не после кадров',
    parseFloat(F.sh) > 0 && /linear-gradient/.test(F.bg) && !/cycFill/.test(F.anim), F);

  console.log('\n[D] в строке не осталось двойного сигнала');
  const G = await page.evaluate(() => {
    const g = [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')];
    const cell = c => [...c.querySelectorAll('.cyc-r')].map(r => (r.querySelector('.cyc-r-s') || {}).textContent.trim());
    const rk = [...document.querySelectorAll('#content-ag .cyc-r-n')].map(n => ({
      t: n.textContent.trim(), bg: getComputedStyle(n).backgroundColor, w: Math.round(n.getBoundingClientRect().width) }));
    return { st: cell(g[0]), tk: cell(g[1]), rk: rk.slice(0, 4) };
  });
  ok('у этапов вторая строка — доля, и только она', G.st.every(x => /^\d+%$/.test(x)), G.st);
  ok('у задач вторая строка — состояние, а не второй процент',
    G.tk.every(x => /^(готово|в работе)$/.test(x)), G.tk);
  ok('номер строки — порядок, а не медаль: без плашек',
    G.rk.every(r => /^0\d$/.test(r.t) && /rgba\(0, 0, 0, 0\)|transparent/.test(r.bg)), G.rk);

  console.log('\n[E] повтор не тиражируется по строкам');
  const H = await page.evaluate(() => {
    const g = [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')][1];
    return { head: (g.querySelector('.cyc-lh-x') || {}).textContent || '',
      inRows: g.querySelectorAll('.cyc-r .cyc-pchip').length };
  });
  ok('один проект на весь список — его имя написано в заголовке один раз',
    /DeTroyd Smart/.test(H.head) && H.inRows === 0, H);

  await page.evaluate(seed, true);
  await page.waitForTimeout(200);
  const I = await page.evaluate(() => {
    const g = [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')][1];
    return { head: (g.querySelector('.cyc-lh-x') || {}).textContent || '',
      inRows: g.querySelectorAll('.cyc-r .cyc-pchip').length };
  });
  ok('проектов несколько — метка возвращается в строки (все 9), из заголовка уходит',
    I.head === '' && I.inRows === 9, I);

  console.log('\n[F] переход по строке остался');
  const J = await page.evaluate(() => {
    window.__go = null; window.dlGoto = (...a) => { window.__go = a; };
    const g = [...document.querySelectorAll('#content-ag .cyc-card--work .rev-grid > div')];
    const task = g[1].querySelector('.cyc-r.cyc-go');
    const stage = g[0].querySelector('.cyc-r.cyc-go');
    const cur = getComputedStyle(task).cursor;
    task.click();
    return { go: window.__go, cur, stageHasData: !!(stage && stage.dataset.st) };
  });
  ok('строка задачи по-прежнему ведёт на доску', Array.isArray(J.go) && J.go[1] === 'task', J.go);
  ok('и выглядит нажимаемой', J.cur === 'pointer', J.cur);
  ok('строка этапа помнит, какой этап открыть', J.stageHasData === true, J);

  console.log('\n[G] фильтры стоят одной строкой');
  const K = await page.evaluate(() => {
    const f = document.querySelector('#content-ag .cyc-card--work .cyc-filters');
    const kids = [...f.children].map(c => c.getBoundingClientRect());
    return { h: Math.round(f.getBoundingClientRect().height), n: kids.length,
      tall: Math.round(Math.max(...kids.map(k => k.height))) };
  });
  ok('пять полей помещаются в одну строку, а не рвутся на 4 + 1',
    K.n === 5 && K.h <= K.tall + 2, K);

  console.log('\n[I] таблицы: строки уезжают под край, а не под прозрачную шапку');
  /* решение владельца от 29.12.2026: в прозрачной теме строки просвечивали сквозь закреплённую шапку */
  const TB = await page.evaluate(async () => {
    const d = 86400000, st = i => ({ name: 'Этап ' + i, n: 6, p50Ms: d * 4, p90Ms: d * 8, actMedMs: d, lossMs: d * 3, sharePct: 9, reworkPct: 12, lowSample: i === 2, bn: i === 1 });
    CYCLES.stages = Array.from({ length: 12 }, (_, i) => st(i + 1)); CYCLES.chartStages = CYCLES.stages;
    CYCLES.clients = Array.from({ length: 12 }, (_, i) => ({ pid: 'p' + i, client: 'DTR SYSTEM ' + (i + 1), logo: 'D', logoUrl: null, n: 2, medianMs: d * 4, avgMs: d * 5, reworkPct: 0 }));
    renderCycles(); await new Promise(r => setTimeout(r, 1300));
    const out = []; for (const w of document.querySelectorAll('#content-ag .cyc-tsc')) {
      const head = w.querySelector('thead'), body = w.querySelector('tbody'), xs = r => [...r.cells].map(c => Math.round(c.getBoundingClientRect().left) + ':' + Math.round(c.getBoundingClientRect().right)).join();
      const y0 = head.getBoundingClientRect().top; w.scrollTop = 100; body.scrollTop = 100; await new Promise(r => setTimeout(r, 200)); const hr = head.getBoundingClientRect(), under = [];
      /* что лежит под серединой каждой ячейки шапки: только сама шапка */
      for (const th of head.rows[0].cells) { const b = th.getBoundingClientRect(); w.scrollIntoView({ block: 'center' }); const c = th.getBoundingClientRect(); if (document.elementsFromPoint(c.left + c.width / 2, c.top + c.height / 2).some(e => e.closest('tbody'))) under.push(th.textContent); }
      const c = body.rows[0].cells.length; out.push({ under, columns: xs(head.rows[0]) === xs(body.rows[0]), n: c, stands: Math.abs(y0 - hr.top) < 1, moved: Math.max(w.scrollTop, body.scrollTop) > 40, wide: w.scrollWidth - w.clientWidth, fades: getComputedStyle(body).maskImage !== 'none', total: body.rows.length }); }
    return out;
  });
  ok('обе таблицы на месте, в каждой все строки', TB.length === 2 && TB.every(x => x.total === 12) && TB[0].n === 8 && TB[1].n === 5, TB);
  ok('строки листаются, шапка стоит', TB.every(x => x.moved && x.stands), TB);
  ok('под шапкой не лежит ни одна строка', TB.every(x => x.under.length === 0), TB);
  ok('у края строки тают', TB.every(x => x.fades), TB);
  ok('колонки шапки и строк совпадают', TB.every(x => x.columns), TB);
  ok('таблица не шире своей карточки', TB.every(x => x.wide <= 0), TB);
  await page.focus('#content-ag .cyc-tsc tbody'); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
  const FC = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('#content-ag .cyc-tsc tbody')); return { mask: c.maskImage, out: c.outlineStyle, off: c.outlineOffset }; });
  ok('с клавиатуры таблица листается, рамка фокуса видна', FC.mask === 'none' && FC.out === 'solid' && FC.off === '-2px', FC);

  const bad = errs.filter(e => /SyntaxError|is not defined|Cannot read|Cannot set/.test(e));
  console.log('\n[H] ошибки страницы');
  ok('нет ошибок исполнения', bad.length === 0, bad.slice(0, 3));

  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
