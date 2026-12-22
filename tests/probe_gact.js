/* probe_gact — генеральный кабинет: окно «Активность агентств» (кнопка «Все агентства» в «Росте»).

   Подменяется только дверь наружу: клиент Supabase (window.SB). Часы закреплены: 2026-12-22 10:00 UTC = 15:00 по Ташкенту.
   admin_activity отдаёт 8 агентств и ленту из 3 событий:
     A «DeTroyd Smart»  — 12 действий, последнее (движение задачи «Контент-план») 20 мин назад, заходил 10 мин назад, оплачено на 60 дней,
                          в команде 6, закрыто за 7 дней 3, по видам: закрыто 3, движение 5, новые задачи 4; в его ленте 4 события;
     B «DTR SYSTEM»     — 2 действия, последнее 5 дней назад, оплачено на 40 дней;
     C «DeTroyd System» — ни одного действия, заходил 10 дней назад, оплачено по 27.12 (ещё 5 дней и 9 часов → «на 6 дн.»);
     D «<b>x</b>»       — только оплата вчера, не заходил, срок не задан;
     E «DTR SYSTEM»     — открыто сегодня, ничего не делали; в списке кабинета (AGENCIES) его ещё нет;
     F «DTR SYSTEM»     — работал 20 часов назад (21.12 в 19:00), а час назад продлил тариф, не заходил; 1 действие;
     G «DTR SYSTEM»     — оплачено было по 12.12, с тех пор тишина (кончилось 9 дней и 15 часов назад);
     H «DTR SYSTEM»     — приостановлено, заходил 30 дней назад, оплачено на 60 дней.
   На бумаге (до 3 дней с работы или входа — «Активно», до 7 — «Остывает», дольше — «Спит»; не активно и оплачено ≤ 14 дней
   или срок кончился не больше 3 дней назад — «Риск ухода»; кончился раньше или приостановлено — «Спит» с причиной):
     A и F — Активно (оплата F не прячет вчерашнюю работу), B — Остывает, C — Риск ухода, D, E, G, H — Спит;
     у G — «Оплата кончилась 9 дней назад», у H — «Приостановлено»;
     плитки: сегодня 1 из 8 (F работал вчера); за 7 дней 3 — 38%; остывают и спят 5; риск 1;
     по активности сначала A (12), потом B (2) и F (1); фильтр «Риск ухода» — только C; поиск «detroyd» — A и C;
     у A в карточке: 12 · 6 · 3, «Задачи» 12, «Проекты» 0, 4 последних действия; CSV — заголовок и 8 строк;
     на 390 px шапка не вылезает, крестик на экране; выбранное агентство — карточкой вместо списка, с кнопками;
     «Открыть» у E (его нет в кабинете) — окно остаётся, сказано обновить страницу; у A — уходим в «Агентства» и открываем A;
     после выхода и входа без прав окно не показывает прошлую выгрузку; пока окно открыто — новый запрос раз в 2 минуты;
     логотип A — файл своего хранилища (картинка), B — чужой сервер (буква «D», картинки нет);
     в CSV у A «Когда (Ташкент)» — 2026-12-22 14:40 (10:00 UTC − 20 мин = 14:40 по Ташкенту);
     в ленте событие 23,5 часа назад — «23 ч назад», не «24»;
     на 390 px Enter на строке — фокус на «‹ К списку», Enter на ней — фокус снова на строке A;
     в поиске нет квадратной обводки внутри поля — подсвечена рамка самого поля; фильтр переключается на месте, плавно. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.clock.install({ time: new Date('2026-12-22T10:00:00Z') });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = Date.now(), M = 6e4, Dd = 864e5;
    const day = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date(ms));
    const iso = ms => new Date(ms).toISOString();
    window.__fail = null; window.__x = 0;
    const rows = [
      { id: 'A', name: 'DeTroyd Smart', owner: 'Нур-Ислам', cc: 'UZ', plan: 'dtr_starter', plan_name: 'DTR STARTER', team: 6, done7: 3, act: 12, spark: [0, 1, 0, 2, 1, 0, 0, 1, 2, 0, 1, 1, 1, 2],
        seen: iso(now - 10 * M), paid_until: day(now + 60 * Dd), created_at: iso(now - 90 * Dd), last: { at: iso(now - 20 * M), kind: 'task', what: 'Контент-план' }, logo_url: 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1/logo-1.png',
        kinds: { done: 3, task: 5, new_task: 4 }, events: [1, 2, 3, 4].map(i => ({ at: iso(now - i * 20 * M), kind: 'task', what: 'Задача ' + i, who: 'Мираншах' })) },
      { id: 'B', name: 'DTR SYSTEM', owner: 'Мираншах', cc: 'KZ', plan: 'dtr_core', plan_name: 'DTR CORE', team: 2, done7: 0, act: 2, spark: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
        seen: null, paid_until: day(now + 40 * Dd), created_at: iso(now - 60 * Dd), last: { at: iso(now - 5 * Dd), kind: 'done', what: 'Съёмка' }, logo_url: 'https://evil.example/l.png', kinds: { done: 2 }, events: [] },
      { id: 'C', name: 'DeTroyd System', owner: 'Нур-Ислам', cc: 'UZ', plan: 'dtr_starter', plan_name: 'DTR STARTER', team: 3, done7: 0, act: 0, spark: Array(14).fill(0),
        seen: iso(now - 10 * Dd), paid_until: day(now + 5 * Dd), created_at: iso(now - 40 * Dd), last: null, kinds: {}, events: [] },
      { id: 'D', name: '<b>x</b>', owner: 'Мираншах', cc: 'TJ', plan: 'dtr_core', plan_name: 'DTR CORE', team: 1, done7: 0, act: 0, spark: Array(14).fill(0),
        seen: null, paid_until: null, created_at: iso(now - 20 * Dd), last: { at: iso(now - Dd), kind: 'pay', what: 'DTR CORE' }, kinds: { pay: 1 }, events: [] },
      { id: 'E', name: 'DTR SYSTEM', owner: 'Нур-Ислам', cc: 'KG', plan: 'dtr_starter', plan_name: 'DTR STARTER', team: 1, done7: 0, act: 0, spark: Array(14).fill(0),
        seen: null, paid_until: null, created_at: iso(now - 30 * M), last: null, kinds: {}, events: [] },
      { id: 'F', name: 'DTR SYSTEM', owner: 'Мираншах', cc: 'UZ', plan: 'dtr_core', plan_name: 'DTR CORE', team: 2, done7: 0, act: 1, spark: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
        seen: null, paid_until: day(now + 30 * Dd), created_at: iso(now - 50 * Dd), work: iso(now - 20 * 60 * M), last: { at: iso(now - 60 * M), kind: 'pay', what: 'DTR CORE' },
        kinds: { pay: 1, task: 1 }, events: [{ at: iso(now - 60 * M), kind: 'pay', what: 'DTR CORE', who: null }] },
      { id: 'G', name: 'DTR SYSTEM', owner: 'Нур-Ислам', cc: 'UZ', plan: 'dtr_core', plan_name: 'DTR CORE', team: 1, done7: 0, act: 0, spark: Array(14).fill(0),
        seen: null, paid_until: day(now - 10 * Dd), created_at: iso(now - 80 * Dd), last: null, kinds: {}, events: [] },
      { id: 'H', name: 'DTR SYSTEM', owner: 'Нур-Ислам', cc: 'UZ', plan: 'dtr_core', plan_name: 'DTR CORE', team: 1, done7: 0, act: 0, spark: Array(14).fill(0), status: 'suspended',
        seen: iso(now - 30 * Dd), paid_until: day(now + 60 * Dd), created_at: iso(now - 90 * Dd), last: null, kinds: {}, events: [] }];
    const feed = [{ agency: 'DeTroyd Smart', who: 'Мираншах', kind: 'task', what: 'Контент-план', at: iso(now - 20 * M) },
      { agency: 'DTR SYSTEM', who: null, kind: 'done', what: 'Съёмка', at: iso(now - 5 * Dd) }, { agency: '<b>x</b>', who: null, kind: 'pay', what: 'DTR CORE', at: iso(now - Dd) }, { agency: 'DTR SYSTEM', who: null, kind: 'done', what: 'Монтаж', at: iso(now - 23.5 * 60 * M) }];
    const q = () => { const api = { select() { return api; }, eq() { return api; }, in() { return api; }, gte() { return api; }, order() { return api; }, limit() { return api; }, or() { return api; }, lt() { return api; }, gt() { return api; }, not() { return api; }, is() { return api; },
      maybeSingle() { return api; }, single() { return api; }, then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return api; };
    window.__calls = 0;
    const fake = { from: q, rpc: async (fn) => { if (fn !== 'admin_activity') return { data: null }; window.__calls++; if (window.__fail) return { data: null, error: window.__fail }; return { data: { rows, feed }, error: null }; },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, functions: { invoke: async () => ({}) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.gxDownload = (fn, text) => { window.__csv = [fn, text]; };
    AGENCIES.length = 0; ['A', 'B', 'C', 'D', 'F', 'G', 'H'].forEach(id => { const r = rows.find(x => x.id === id); AGENCIES.push(window.mapAgency({ id, name: r.name, plan: r.plan, status: 'active' }, { emp: {}, cl: {}, pr: {} })); });
    window.__cc = []; window.ccOpen = id => window.__cc.push(['open', id]); window.openAgency = id => window.__cc.push(['edit', id]);
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  });
  const S = () => page.evaluate(() => { const m = document.querySelector('#ov-pd2 .modal.ga'); if (!m) return null; const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return { rows: [...m.querySelectorAll('.ga-row')].map(r => ({ id: r.dataset.id, st: t(r.querySelector('.ga-st')), la: t(r.querySelector('.la b')), name: r.querySelector('.nm b').textContent })),
      tiles: [...m.querySelectorAll('.ga-tile')].map(x => t(x.querySelector('.v b')) + ' ' + t(x.querySelector('.v span'))), side: t(m.querySelector('.ga-sh b')), err: t(m.querySelector('.gr-err')),
      stats: [...m.querySelectorAll('.ga-stats b')].map(t), kinds: [...m.querySelectorAll('.ga-kind .r')].map(r => t(r.querySelector('span')) + ' ' + t(r.querySelector('b'))), ev: m.querySelectorAll('.ga-s .ga-ev').length,
      bold: m.querySelectorAll('.ga-row .nm b b, .ga-ev .tx b b').length, foot: t(m.querySelector('.ga-tf span')) }; });

  console.log('[О] окно из «Роста»');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('gr:activity'))); await page.waitForTimeout(900);
  let s = await S();
  ok('окно открылось, в нём 8 агентств', s && s.rows.length === 8, s && s.rows.length);
  const st = s ? Object.fromEntries(s.rows.map(r => [r.id, r.st])) : {};
  ok('состояния: A и F Активно (оплата F не прячет вчерашнюю работу), B Остывает, C Риск ухода, D, E, G, H Спит',
    st.A === 'Активно' && st.F === 'Активно' && st.B === 'Остывает' && st.C === 'Риск ухода' && st.D === 'Спит' && st.E === 'Спит' && st.G === 'Спит' && st.H === 'Спит', st);
  ok('плитки: сегодня 1 из 8 · за 7 дней 3 (38%) · остывают и спят 5 · риск 1', s.tiles[0] === '1 из 8' && s.tiles[1] === '3 38%' && /^5 /.test(s.tiles[2]) && /^1 /.test(s.tiles[3]), s.tiles);
  ok('по активности: сначала A, потом B и F', s.rows[0].id === 'A' && s.rows[1].id === 'B' && s.rows[2].id === 'F', s.rows.map(r => r.id));
  const la = Object.fromEntries(s.rows.map(r => [r.id, r.la]));
  ok('последнее действие: «Двигает задачу «Контент-план»», у C — «Тишина · оплачено ещё на 6 дн.», у E — «Пока ничего не делали», у D — оплата, у G — «Оплата кончилась 9 дней назад», у H — «Приостановлено»',
    la.A === 'Двигает задачу «Контент-план»' && la.C === 'Тишина · оплачено ещё на 6 дн.' && la.E === 'Пока ничего не делали' && /^Оплатил тариф/.test(la.D) && la.G === 'Оплата кончилась 9 дней назад' && la.H === 'Приостановлено', la);
  ok('имя с тегами — текстом, в строке и в ленте', s.bold === 0 && s.rows.some(r => r.name === '<b>x</b>'), s.bold);
  ok('справа лента: 4 события', s.side === 'Что происходит сейчас' && s.ev === 4, s);
  const LG = await page.evaluate(() => { const lg = id => { const r = document.querySelector('.ga-row[data-id="' + id + '"] .gr-logo'); const i = r.querySelector('img'); return i ? i.getAttribute('src') : r.textContent.trim(); };
    return { A: lg('A'), B: lg('B'), last: [...document.querySelectorAll('.ga-s .ga-ev em')].pop().textContent }; });
  ok('логотип A — файл своего хранилища, у B (чужой сервер) — буква «D» без картинки', LG.A === 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1/logo-1.png' && LG.B === 'D', LG);
  ok('событие 23,5 часа назад — «23 ч назад»', LG.last === '23 ч назад', LG.last);

  console.log('[Ф] фильтр, поиск, сортировка');
  await page.focus('#ga-q'); await page.keyboard.press('a'); await page.keyboard.press('Backspace'); await page.waitForTimeout(150);
  const FQ = await page.evaluate(() => { const i = document.getElementById('ga-q'), w = i.closest('.ga-q'), ci = getComputedStyle(i), cw = getComputedStyle(w);
    const acc = getComputedStyle(document.querySelector('.modal.ga')).getPropertyValue('--accent-line').trim(); const d = document.createElement('i'); d.style.color = acc; document.body.appendChild(d); const accRgb = getComputedStyle(d).color; d.remove();
    return { inOutline: ci.outlineStyle, inShadow: ci.boxShadow, wrapBorder: cw.borderTopColor, acc: accRgb }; });
  ok('поиск: внутри поля нет квадратной обводки и тени, подсвечена рамка самого поля', FQ.inOutline === 'none' && FQ.inShadow === 'none' && FQ.wrapBorder === FQ.acc, FQ);
  const OW = await page.evaluate(async () => { const box = document.createElement('div'); box.innerHTML = '<div class="ddx-q"><svg></svg><input id="t-ddx"></div><div class="cp-fmenu-search"><svg></svg><input id="t-cpf"></div>';
    document.body.appendChild(box); const r = {}; for (const id of ['t-ddx', 't-cpf']){ const i = document.getElementById(id), w = i.parentElement, before = getComputedStyle(w).borderBottomColor; i.focus(); await new Promise(z => setTimeout(z, 300));
      r[id] = { changed: getComputedStyle(w).borderBottomColor !== before, inner: getComputedStyle(i).outlineStyle }; i.blur(); } box.remove(); return r; });
  ok('другие поля поиска (.ddx-q, .cp-fmenu-search): в фокусе подсвечена рамка обёртки, внутри поля квадрата нет',
    OW['t-ddx'].changed && OW['t-ddx'].inner === 'none' && OW['t-cpf'].changed && OW['t-cpf'].inner === 'none', OW);
  await page.evaluate(() => { window.__mod = document.querySelector('.ga-f'); window.__side = document.querySelector('.ga-s'); });
  await page.click('.ga-f [data-v="risk"]'); await page.waitForTimeout(150); s = await S();
  ok('фильтр меняется на месте: панель фильтров та же, кнопка переключается плавно', await page.evaluate(() => document.querySelector('.ga-f') === window.__mod && /background-color/.test(getComputedStyle(document.querySelector('.ga-f [data-v="risk"]')).transitionProperty)));
  ok('«Риск ухода» — только C, «Показано 1 из 8»', s.rows.map(r => r.id).join() === 'C' && s.foot === 'Показано 1 из 8', s.rows.map(r => r.id));
  await page.click('.ga-f [data-v="all"]'); await page.fill('#ga-q', 'detroyd'); await page.waitForTimeout(150); s = await S();
  ok('поиск «detroyd» — A и C, поле не теряет фокус', s.rows.map(r => r.id).sort().join() === 'A,C' && await page.evaluate(() => document.activeElement && document.activeElement.id === 'ga-q'), s.rows.map(r => r.id));
  await page.fill('#ga-q', ''); await page.click('.ga-f .sort'); await page.waitForTimeout(150); s = await S();
  ok('«сначала риск» — первым C', s.rows[0].id === 'C', s.rows.map(r => r.id));
  await page.click('.ga-f .sort');

  console.log('[К] карточка агентства');
  await page.click('.ga-row[data-id="A"]'); await page.waitForTimeout(200); s = await S();
  ok('у A: 12 действий · 6 в команде · 3 закрыто; «Задачи» 12, «Проекты» 0; 4 последних действия',
    s.side === 'DeTroyd Smart' && s.stats.join() === '12,6,3' && s.kinds[0] === 'Задачи 12' && s.kinds[1] === 'Проекты 0' && s.ev === 4, s);
  await page.click('[data-ga="back"]'); await page.waitForTimeout(150); s = await S();
  ok('«‹ Лента» — снова лента', s.side === 'Что происходит сейчас', s.side);

  console.log('[В] выгрузка, ошибки, закрытие');
  await page.click('[data-ga="csv"]'); await page.waitForTimeout(100);
  const CSV = await page.evaluate(() => window.__csv);
  ok('CSV: заголовок и 8 строк; у A «Когда (Ташкент)» — 2026-12-22 14:40', CSV && /Агентство;Владелец;Страна;Тариф/.test(CSV[1]) && CSV[1].trim().split('\r\n').length === 9 && /DeTroyd Smart;[^\r\n]*;2026-12-22 14:40;Активно/.test(CSV[1]), CSV && CSV[1].slice(0, 100));
  console.log('[Д] кнопки, клавиатура, автообновление');
  await page.focus('.ga-row[data-id="A"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  ok('с клавиатуры: Enter на строке A открывает её карточку', (await S()).side === 'DeTroyd Smart');
  await page.focus('.ga-row[data-id="E"]'); await page.keyboard.press(' '); await page.waitForTimeout(200);
  await page.click('[data-ga="open"]'); await page.waitForTimeout(200);
  ok('«Открыть» у E, которого ещё нет в кабинете: окно на месте, сказано обновить страницу',
    !!(await S()) && /обновите страницу/.test(await page.evaluate(() => document.getElementById('toast-msg').textContent)) && (await page.evaluate(() => window.__cc.length)) === 0);
  let n0 = await page.evaluate(() => window.__calls);
  await page.clock.runFor(121000); await page.waitForTimeout(300);
  ok('пока окно открыто — новый запрос через 2 минуты, выбранное агентство на месте', (await page.evaluate(() => window.__calls)) === n0 + 1 && (await S()).side === 'DTR SYSTEM');
  await page.click('.ga-row[data-id="A"]'); await page.waitForTimeout(150);
  await page.click('[data-ga="open"]'); await page.waitForTimeout(800);
  const OP = await page.evaluate(() => ({ cc: window.__cc, modal: !!document.querySelector('#ov-pd2 .modal.ga'), title: document.getElementById('tb-title').textContent }));
  ok('«Открыть агентство» у A: окно закрыто, раздел «Агентства», открыта карточка A', !OP.modal && OP.cc.length === 1 && OP.cc[0][0] === 'open' && OP.cc[0][1] === 'A' && /Агентства/.test(OP.title), OP);
  n0 = await page.evaluate(() => window.__calls); await page.clock.runFor(121000); await page.waitForTimeout(200);
  ok('окно закрыто — таймер в базу больше не ходит', (await page.evaluate(() => window.__calls)) === n0);

  console.log('[У] узкий экран');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('gr:activity'))); await page.waitForTimeout(800);
  const NW = await page.evaluate(() => { const h = document.querySelector('.ga-h'), x = document.querySelector('[data-ga="close"]').getBoundingClientRect();
    return { over: h.scrollWidth - h.clientWidth, xr: Math.round(x.right), xl: Math.round(x.left), side: !!document.querySelector('.ga-s').offsetParent, table: !!document.querySelector('.ga-t').offsetParent }; });
  ok('на 390 px шапка не вылезает, крестик на экране; видна таблица, карточки нет', NW.over <= 0 && NW.xl >= 0 && NW.xr <= 390 && NW.table && !NW.side, NW);
  await page.click('.ga-row[data-id="A"]'); await page.waitForTimeout(200);
  const NW2 = await page.evaluate(() => { const b = document.querySelector('[data-ga="open"]'); return { side: !!document.querySelector('.ga-s').offsetParent, table: !!document.querySelector('.ga-t').offsetParent, open: !!(b && b.offsetParent) }; });
  ok('выбрали агентство — вместо списка его карточка с «Открыть агентство»', NW2.side && !NW2.table && NW2.open, NW2);
  await page.click('[data-ga="back"]'); await page.waitForTimeout(150);
  ok('«‹ К списку» — снова таблица', await page.evaluate(() => !!document.querySelector('.ga-t').offsetParent));
  await page.focus('.ga-row[data-id="A"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  const F1 = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-ga'));
  await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  const F2 = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-id'));
  ok('с клавиатуры на 390 px: фокус на «‹ К списку», потом снова на строке A', F1 === 'back' && F2 === 'A', [F1, F2]);
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.click('[data-ga="close"]'); await page.waitForTimeout(500);
  ok('крестик закрыл окно', await page.evaluate(() => !document.querySelector('#ov-pd2 .modal.ga')));
  await page.evaluate(() => { window.__fail = { code: 'PGRST202', message: 'Could not find the function public.admin_activity' }; document.dispatchEvent(new CustomEvent('gr:activity')); }); await page.waitForTimeout(700);
  s = await S();
  ok('функции в базе нет — сказано прямо и есть «Повторить»', s && /ещё не добавлена в базу/.test(s.err) && /Повторить/.test(s.err), s && s.err);
  await page.click('[data-ga="close"]'); await page.waitForTimeout(400);
  await page.evaluate(() => { window.__fail = null; document.dispatchEvent(new CustomEvent('gr:activity')); }); await page.waitForTimeout(600);
  await page.click('[data-ga="close"]'); await page.waitForTimeout(400);
  await page.evaluate(() => { window.__fail = { code: '42501', message: 'not_allowed' }; document.dispatchEvent(new CustomEvent('gr:activity')); }); await page.waitForTimeout(600);
  s = await S();
  ok('вошли без прав: прошлой выгрузки нет, сказано «только владелец платформы»', s && s.rows.length === 0 && /только владелец платформы/.test(s.err), s);

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
