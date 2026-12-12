/* probe_guard — экранирование, границы доступа и защита от порчи данных.

   Здесь собраны инварианты, ошибки в которых стоят дороже неверной цифры:
   выполнение чужого кода в сессии сотрудника, агентские деньги на экране у
   того, кому видны два проекта, и молчаливая перезапись того, что уже лежит
   в базе. Проверяем ровно те правила, а не их следствия. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  console.log('[A] значение внутри JS-строки в атрибуте');
  const E = await page.evaluate(() => {
    /* Имя вложения задаёт отправитель письма — то есть кто угодно. Собираем
       разметку ровно так, как это делает список писем, и смотрим, что
       получилось после разбора браузером. */
    const evil = "x',this);window.__pwned=1;//";
    const html = `<button onclick="window.__called=arguments.length===0?1:1;__probeFn('${_ddJ(evil)}')">f</button>`;
    const d = document.createElement('div'); d.innerHTML = html; document.body.appendChild(d);
    window.__pwned = 0; window.__got = null;
    window.__probeFn = v => { window.__got = v; };
    d.querySelector('button').click();
    const r = { pwned: window.__pwned, got: window.__got, evil };
    d.remove();
    return Object.assign(r, {
      quote:  _ddJ("O'Key"),
      slash:  _ddJ('C:\\путь'),
      both:   _ddJ("a\\'b"),
      amp:    _ddJ('R&D'),
      nul:    _ddJ(null),
      lt:     _ddJ('<b>'),
    });
  });
  ok('код из имени файла не выполнился', E.pwned === 0, E);
  ok('и функция получила имя целиком, как есть', E.got === E.evil, E);
  ok('апостроф экранирован', E.quote === "O\\'Key", E.quote);
  ok('обратный слэш экранирован', E.slash === 'C:\\\\путь', E.slash);
  ok('слэш экранируется раньше апострофа', E.both === "a\\\\\\'b", E.both);
  ok('амперсанд по-прежнему уходит в сущность', E.amp === 'R&amp;D', E.amp);
  ok('пустое значение — пустая строка, а не «null»', E.nul === '', E.nul);
  ok('угловые скобки закрыты', E.lt === '&lt;b&gt;', E.lt);

  console.log('\n[B] значение внутри HTML-атрибута');
  const H = await page.evaluate(() => {
    const name = 'Гайд "Как писать посты"';
    const d = document.createElement('div');
    d.innerHTML = `<input value="${_ddH(name)}">`;
    const got = d.querySelector('input').value;
    return { got, name, nul: _ddH(null), und: _ddH(undefined), zero: _ddH(0),
      apos: _ddH("O'Key").indexOf("'") < 0 };
  });
  ok('название с кавычками доезжает до поля целиком', H.got === H.name, H);
  ok('null не превращается в слово «null»', H.nul === '', H);
  ok('undefined не превращается в слово «undefined»', H.und === '', H);
  ok('ноль остаётся нулём', H.zero === '0', H);
  ok('апостроф в атрибуте тоже закрыт', H.apos, H);

  console.log('\n[C] мигрированный отчёт не обнуляется при открытии');
  const S = await page.evaluate(() => {
    /* Такой payload приходит от старых отчётов: построчных публикаций нет,
       есть только сводные числа. */
    _smmCur = { metrics: { reels_reach: 833222, reels_views: 1200000, reels_count: 11,
      total_reach: 833222, total_views: 1200000, er: 2.0 }, reels: [], posts: [] };
    smmComputeGeneral(); smmComputeMetrics();
    const legacy = { reach: _smmCur.metrics.reels_reach, er: _smmCur.metrics.er };
    /* А здесь публикации есть: значит сводные числа обязаны пересчитаться. */
    _smmCur = { metrics: { reels_reach: 999, reels_views: 999, reels_count: 9, er: 5 },
      reels: [{ views: 100, reach: 80, likes: 8, comments: 0, saves: 0, shares: 0 }], posts: [] };
    smmComputeGeneral(); smmComputeMetrics();
    const live = { reach: _smmCur.metrics.reels_reach, count: _smmCur.metrics.reels_count, er: _smmCur.metrics.er };
    /* Рилсов нет, а посты есть — отчёт не мигрированный, значит сводные
       цифры рилсов обязаны обнулиться, а не остаться от прошлого раза. */
    _smmCur = { metrics: { reels_reach: 999, reels_views: 999, reels_count: 9 },
      reels: [], posts: [{ views: 10, reach: 10, likes: 1, comments: 0, saves: 0, shares: 0 }] };
    smmComputeGeneral();
    const mixed = { count: _smmCur.metrics.reels_count, reach: _smmCur.metrics.reels_reach };
    /* Публикация есть, охват есть, реакций нет — это честный ноль. */
    _smmCur = { metrics: { er: 5 }, reels: [], posts: [{ views: 10, reach: 10, likes: 0, comments: 0, saves: 0, shares: 0 }] };
    smmComputeGeneral(); smmComputeMetrics();
    const zeroER = _smmCur.metrics.er;
    /* Публикация есть, а охвата у неё нет — делить не на что, и старое число
       держать нельзя: оно относилось к другому набору публикаций. */
    _smmCur = { metrics: { er: 5 }, reels: [], posts: [{ views: 0, reach: 0, likes: 0, comments: 0, saves: 0, shares: 0 }] };
    smmComputeGeneral(); smmComputeMetrics();
    return { legacy, live, mixed, zeroER, noReach: _smmCur.metrics.er };
  });
  ok('охват старого отчёта уцелел', S.legacy.reach === 833222, S.legacy);
  ok('и ER не стёрся в пустоту', S.legacy.er === 2.0, S.legacy);
  ok('там, где публикации есть, охват пересчитан по ним', S.live.reach === 80, S.live);
  ok('и счётчик тоже', S.live.count === 1, S.live);
  ok('ER пересчитан по публикациям: 8 из 80 — это 10 %', S.live.er === 10, S.live);
  ok('рилсов нет, но посты есть — счётчик рилсов обнулился', S.mixed.count === 0 && S.mixed.reach === 0, S.mixed);
  ok('публикация с охватом и без реакций даёт честный ноль', S.zeroER === 0, S.zeroER);
  ok('публикация без охвата даёт «нет данных», а не прежнее число', S.noReach === null, S.noReach);

  console.log('\n[D] охват и просмотры считает одна функция');
  const R = await page.evaluate(() => {
    const m = { reels_reach: 300000, stories_reach: 0, posts_reach: 200000,
      reels_views: 100000, stories_views: null, stories_reach2: 0, posts_views: 0 };
    const m2 = { total_views: null, reels_views: 100000, stories_views: null, stories_reach: 40000, posts_views: 0 };
    return { reach: smmTotalReach(m), views: smmTotalViews(m2),
      manual: smmTotalReach({ total_reach: 500, reels_reach: 1 }) };
  });
  ok('посты не теряются: 300 000 + 200 000', R.reach === 500000, R);
  ok('у старых отчётов охват сторис заменяет просмотры', R.views === 140000, R);
  ok('заполненный итог сильнее слагаемых', R.manual === 500, R);

  console.log('\n[E] секунды в работе — только у активной задачи');
  const T = await page.evaluate(() => {
    const now = Date.now(), h = 3600000;
    const run = new Date(now - 3 * h).toISOString();
    return {
      active: cycWorkSec({ status: 'active', time_spent: 60, timer_started: run }, now),
      done:   cycWorkSec({ status: 'done',   time_spent: 60, timer_started: run }, now),
      broken: cycWorkSec({ status: 'active', time_spent: 60, timer_started: 'не дата' }, now),
      future: cycWorkSec({ status: 'active', time_spent: 60, timer_started: new Date(now + h).toISOString() }, now),
      neg:    cycWorkSec({ status: 'done',   time_spent: -5, timer_started: null }, now),
    };
  });
  ok('у активной задачи идущий таймер прибавляется', T.active === 60 + 3 * 3600, T);
  ok('у закрытой — нет, сколько бы ни висел timer_started', T.done === 60, T);
  ok('битая дата не даёт NaN', T.broken === 60, T);
  ok('таймер из будущего не уводит счётчик в минус', T.future === 60, T);
  ok('отрицательное накопленное не вычитается', T.neg === 0, T);

  console.log('\n[F] агентские деньги не показываются срезу по своим проектам');
  const F = await page.evaluate(async () => {
    const out = {};
    const F0 = window.FINANCE = window.FINANCE || {};
    Object.assign(F0, { ready: true, scoped: false, marginPct: 42, totalMrr: 60000000, paying: 10 });
    out.mrrFull = (await kpiComputeMRR('agency')).value;
    out.mrgFull = (await kpiComputeMargin('agency')).value;
    F0.scoped = true;
    out.mrrScoped = (await kpiComputeMRR('agency')).value;
    out.mrgScoped = (await kpiComputeMargin('agency')).value;
    return out;
  });
  ok('владельцу MRR агентства виден', F.mrrFull === 60000000, F);
  ok('и маржа тоже', F.mrgFull === 42, F);
  ok('срезу по своим проектам MRR агентства не выдаётся', F.mrrScoped === null, F);
  ok('и маржа агентства тоже', F.mrgScoped === null, F);

  console.log('\n[G] месячный снимок пишет только тот, кто видит всё агентство и правит финансы');
  const SN = await page.evaluate(async () => {
    window.SB = window.SB || {};
    const F0 = window.FINANCE; F0.ready = true;
    const _tMe = window.tMe; window.__gme = { id: 'u1', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => window.__gme;
    F0.scoped = true;  const allowScoped = finSnapshotAllowed();
    /* Проверяем не только правило, но и то, что снимок к нему обращается:
       без этого можно было убрать проверку из tFinAutoSnapshot, и проба
       осталась бы зелёной — она сверяла бы правило, которое никто не спросил. */
    const _real = window.finSnapshotAllowed; let _calls = 0;
    window.finSnapshotAllowed = function(){ _calls++; return _real.apply(this, arguments); };
    const wrote = await tFinAutoSnapshot([]);
    window.finSnapshotAllowed = _real;
    F0.scoped = false; const allowFull = finSnapshotAllowed();
    /* Писать снимок база даёт только тому, кто правит финансы (миграция 20261212090000) */
    const as = me => { window.__gme = me; return finSnapshotAllowed(); };
    const roles = {
      viewOnly: as({ id: 'u2', role: 'member', agency_id: 'AG', permissions: { finance: { view: true } } }),
      editor:   as({ id: 'u3', role: 'member', agency_id: 'AG', permissions: { finance: { view: true, edit: true } } }),
      editOnly: as({ id: 'u5', role: 'member', agency_id: 'AG', permissions: { finance: { edit: true } } }),
      client:   as({ id: 'u4', role: 'client', agency_id: 'AG', permissions: { finance: { view: true, edit: true } } }),
      nobody:   as(null) };
    window.tMe = _tMe;
    return { allowScoped, allowFull, wrote, calls: _calls, roles };
  });
  ok('со срезом по своим проектам писать снимок нельзя', SN.allowScoped === false, SN);
  ok('с полным доступом — можно', SN.allowFull === true, SN);
  ok('и сама запись со срезом не идёт', SN.wrote === false, SN);
  ok('снимок действительно спрашивает разрешение, а не решает сам', SN.calls >= 1, SN);
  ok('сотрудник только с просмотром финансов снимок не пишет', SN.roles.viewOnly === false, SN.roles);
  ok('сотрудник с правом править финансы — пишет', SN.roles.editor === true, SN.roles);
  ok('правит, но не видит финансы — не пишет: базе нечего сравнить, upsert прошлого месяца упадёт', SN.roles.editOnly === false, SN.roles);
  ok('клиент — не пишет, даже с флагами в профиле; без входа — тоже', SN.roles.client === false && SN.roles.nobody === false, SN.roles);

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('страница не бросила ни одной ошибки', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
