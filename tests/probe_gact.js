/* probe_gact — генеральный кабинет: окно «Активность агентств» (кнопка «Все агентства» в «Росте»).

   Подменяется только дверь наружу: клиент Supabase (window.SB). admin_activity отдаёт 5 агентств и ленту из 3 событий:
     A «DeTroyd Smart»  — 12 действий, последнее (движение задачи «Контент-план») 20 мин назад, заходил 10 мин назад, оплачено на 60 дней,
                          в команде 6, закрыто за 7 дней 3, по видам: закрыто 3, движение 5, новые задачи 4; в его ленте 4 события;
     B «DTR SYSTEM»     — 2 действия, последнее 5 дней назад, оплачено на 40 дней;
     C «DeTroyd System» — ни одного действия, заходил 10 дней назад, оплачено ещё на 5 дней;
     D «<b>x</b>»       — только оплата вчера, не заходил, срок не задан;
     E «DTR SYSTEM»     — открыто сегодня, ничего не делали.
   На бумаге (до 3 дней — «Активно», до 7 — «Остывает», дольше — «Спит»; не активно и оплачено ≤ 14 дней — «Риск ухода»):
     A — Активно, B — Остывает, C — Риск ухода, D и E — Спит; активны сегодня 1, за 7 дней 2 (40%), остывают и спят 3, риск 1;
     по активности сначала A, потом B; фильтр «Риск ухода» — только C; поиск «detroyd» — A и C;
     у A в карточке: 12 · 6 · 3, «Задачи» 12, «Проекты» 0, 4 последних действия; CSV — заголовок и 5 строк. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = Date.now(), M = 6e4, Dd = 864e5;
    const day = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date(ms));
    const iso = ms => new Date(ms).toISOString();
    window.__fail = null; window.__x = 0;
    const rows = [
      { id: 'A', name: 'DeTroyd Smart', owner: 'Нур-Ислам', cc: 'UZ', plan: 'dtr_starter', plan_name: 'DTR STARTER', team: 6, done7: 3, act: 12, spark: [0, 1, 0, 2, 1, 0, 0, 1, 2, 0, 1, 1, 1, 2],
        seen: iso(now - 10 * M), paid_until: day(now + 60 * Dd), created_at: iso(now - 90 * Dd), last: { at: iso(now - 20 * M), kind: 'task', what: 'Контент-план' },
        kinds: { done: 3, task: 5, new_task: 4 }, events: [1, 2, 3, 4].map(i => ({ at: iso(now - i * 20 * M), kind: 'task', what: 'Задача ' + i, who: 'Мираншах' })) },
      { id: 'B', name: 'DTR SYSTEM', owner: 'Мираншах', cc: 'KZ', plan: 'dtr_core', plan_name: 'DTR CORE', team: 2, done7: 0, act: 2, spark: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
        seen: null, paid_until: day(now + 40 * Dd), created_at: iso(now - 60 * Dd), last: { at: iso(now - 5 * Dd), kind: 'done', what: 'Съёмка' }, kinds: { done: 2 }, events: [] },
      { id: 'C', name: 'DeTroyd System', owner: 'Нур-Ислам', cc: 'UZ', plan: 'dtr_starter', plan_name: 'DTR STARTER', team: 3, done7: 0, act: 0, spark: Array(14).fill(0),
        seen: iso(now - 10 * Dd), paid_until: day(now + 5 * Dd), created_at: iso(now - 40 * Dd), last: null, kinds: {}, events: [] },
      { id: 'D', name: '<b>x</b>', owner: 'Мираншах', cc: 'TJ', plan: 'dtr_core', plan_name: 'DTR CORE', team: 1, done7: 0, act: 0, spark: Array(14).fill(0),
        seen: null, paid_until: null, created_at: iso(now - 20 * Dd), last: { at: iso(now - Dd), kind: 'pay', what: 'DTR CORE' }, kinds: { pay: 1 }, events: [] },
      { id: 'E', name: 'DTR SYSTEM', owner: 'Нур-Ислам', cc: 'KG', plan: 'dtr_starter', plan_name: 'DTR STARTER', team: 1, done7: 0, act: 0, spark: Array(14).fill(0),
        seen: null, paid_until: null, created_at: iso(now - 30 * M), last: null, kinds: {}, events: [] }];
    const feed = [{ agency: 'DeTroyd Smart', who: 'Мираншах', kind: 'task', what: 'Контент-план', at: iso(now - 20 * M) },
      { agency: 'DTR SYSTEM', who: null, kind: 'done', what: 'Съёмка', at: iso(now - 5 * Dd) }, { agency: '<b>x</b>', who: null, kind: 'pay', what: 'DTR CORE', at: iso(now - Dd) }];
    const q = () => { const api = { select() { return api; }, eq() { return api; }, in() { return api; }, gte() { return api; }, order() { return api; }, limit() { return api; }, or() { return api; }, lt() { return api; }, gt() { return api; }, not() { return api; }, is() { return api; },
      maybeSingle() { return api; }, single() { return api; }, then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: async (fn) => { if (fn !== 'admin_activity') return { data: null }; if (window.__fail) return { data: null, error: window.__fail }; return { data: { rows, feed }, error: null }; },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, functions: { invoke: async () => ({}) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.gxDownload = (fn, text) => { window.__csv = [fn, text]; };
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
  ok('окно открылось, в нём 5 агентств', s && s.rows.length === 5, s && s.rows.length);
  const st = s ? Object.fromEntries(s.rows.map(r => [r.id, r.st])) : {};
  ok('состояния: A Активно, B Остывает, C Риск ухода, D и E Спит', st.A === 'Активно' && st.B === 'Остывает' && st.C === 'Риск ухода' && st.D === 'Спит' && st.E === 'Спит', st);
  ok('плитки: сегодня 1 из 5 · за 7 дней 2 (40%) · остывают и спят 3 · риск 1', s.tiles[0] === '1 из 5' && s.tiles[1] === '2 40%' && /^3 /.test(s.tiles[2]) && /^1 /.test(s.tiles[3]), s.tiles);
  ok('по активности: сначала A, потом B', s.rows[0].id === 'A' && s.rows[1].id === 'B', s.rows.map(r => r.id));
  const la = Object.fromEntries(s.rows.map(r => [r.id, r.la]));
  ok('последнее действие: «Двигает задачу «Контент-план»», у C — «Тишина · оплачено ещё на N дн.», у E — «Пока ничего не делали», у D — оплата',
    la.A === 'Двигает задачу «Контент-план»' && /^Тишина · оплачено ещё на [56] дн\./.test(la.C) && la.E === 'Пока ничего не делали' && /^Оплатил тариф/.test(la.D), la);
  ok('имя с тегами — текстом, в строке и в ленте', s.bold === 0 && s.rows.some(r => r.name === '<b>x</b>'), s.bold);
  ok('справа лента: 3 события', s.side === 'Что происходит сейчас' && s.ev === 3, s);

  console.log('[Ф] фильтр, поиск, сортировка');
  await page.click('.ga-f [data-v="risk"]'); await page.waitForTimeout(150); s = await S();
  ok('«Риск ухода» — только C, «Показано 1 из 5»', s.rows.map(r => r.id).join() === 'C' && s.foot === 'Показано 1 из 5', s.rows.map(r => r.id));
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
  ok('CSV: заголовок и 5 строк', CSV && /Агентство;Владелец;Страна;Тариф/.test(CSV[1]) && CSV[1].trim().split('\r\n').length === 6, CSV && CSV[1].slice(0, 100));
  await page.click('[data-ga="close"]'); await page.waitForTimeout(500);
  ok('крестик закрыл окно', await page.evaluate(() => !document.querySelector('#ov-pd2 .modal.ga')));
  await page.evaluate(() => { window.__fail = { code: 'PGRST202', message: 'Could not find the function public.admin_activity' }; document.dispatchEvent(new CustomEvent('gr:activity')); }); await page.waitForTimeout(700);
  s = await S();
  ok('функции в базе нет — сказано прямо и есть «Повторить»', s && /ещё не добавлена в базу/.test(s.err) && /Повторить/.test(s.err), s && s.err);

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
