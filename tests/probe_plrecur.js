/* probe_plrecur — Планёрка: повторяющиеся задачи в кабинете.

   «Сейчас» — четверг 10 декабря 2026, 12:00, часы — Ташкент.
   Расписание и «следующая дата» считает база (tests/db/test_task_planner_recur.sql);
   здесь — что кабинет пишет в правило, как показывает его и как подхватывает
   следующую задачу. Ожидания посчитаны на бумаге:
     окно задачи: «каждую неделю» при сроке чт 10.12 → дни [4];
       + раз в 2 недели, + пн, до 31.01.2027 → {weekly, every 2, days [1,4], until 2027-01-31};
       «каждый месяц» при сроке 31.01.2027 → день 31; «каждый год» при 29.02.2028 → месяц 2, день 29;
       повтор без срока → срок сегодня, 10.12; сняли срок → повтор снят.
     подпись: каждый день · раз в 3 дня · раз в 5 дней · раз в 21 день · по будням · пн, ср ·
       раз в 2 недели: пт · каждое 31-е · раз в 3 месяца: 15-е · каждый год: 29 фев.
     быстрый ввод (первый раз — не раньше сегодня; время уже прошло — следующий по графику):
       «Зарядка каждый день в 7 утра»          → каждый день, 11.12 07:00 (07:00 сегодня прошло)
       «Планёрка каждый понедельник в 10»      → пн, 14.12 10:00
       «Отчёт по пятницам»                     → пт, 11.12
       «Аренда каждый месяц 25.12»             → 25-е, 25.12
       «Квартплата ежемесячно»                 → 10-е, 10.12 (сегодня)
       «Стендап по будням в 9:30»              → будни, 11.12 09:30 (сегодня 09:30 прошло)
       «Полив каждые 3 дня»                    → раз в 3 дня, 10.12
       «День рождения мамы каждый год 5 марта» → 5 марта, 05.03.2027
       «Проверка каждую неделю»                → чт, 10.12
       «Пятница — день отчётов»                → не повтор (нет «каждую/по»)
       «Поздравлять коллег каждый день рождения» → не повтор
       «Отчёт каждую пятницу 31.12»            → 31.12 — чт, первый раз в пт 01.01.2027
     окно: копия 28.02 правила «31-го» и копия 28.02.2029 правила «29.02» — правка названия правило не трогает;
       чужой пояс в правиле при правке названия сохраняется; неделя «пн, ср» при сроке чт 10.12 → срок пн 14.12.
     сделано: «Зарядка» каждый день, срок 10.12 → следующая 11.12 в той же колонке; сняли — убрана. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FAKE = fs.readFileSync(path.join(__dirname, 'planner_fake.js'), 'utf8');
const NOW = '2026-12-10T12:00:00+05:00';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(FAKE);
  await page.evaluate(async (now) => {
    window.LIVE = false;
    window.toast = t => (window.__toasts = (window.__toasts || [])).push(String(t));
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    window.ME = window.tMe();
    try { localStorage.clear(); } catch (_) {}
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('page-login').classList.add('hidden');
    document.getElementById('app-ag').classList.add('on');
    applyAgencyPerms();
    const io = __plFake(); await io.bootstrap('classic');
    PL.nowOverride = now; window.__plToday = '2026-12-10';
    await plLoad(true); agNav('planner'); plSetView('board'); await new Promise(z => setTimeout(z, 150));
  }, NOW);

  /* окно задачи: открыть, задать поля, сохранить, вернуть то, что ушло в базу */
  const win = (id, steps) => page.evaluate(async ([id, steps]) => {
    __plCalls.length = 0; window.__toasts = [];
    plTaskOpen(id || undefined); await new Promise(z => setTimeout(z, 120));
    const set = (sel, v) => { const el = document.getElementById(sel); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('input', { bubbles: true })); };
    const ui = {};
    for (const [k, v] of steps) {
      if (k === 'title') set('pl-ttl', v);
      if (k === 'date') set('pl-date', v);
      if (k === 'freq') { set('pl-rfreq', v); await new Promise(z => setTimeout(z, 30)); ui.days = [...document.querySelectorAll('.pl-rday[aria-pressed="true"]')].map(b => +b.dataset.d); }
      if (k === 'every') set('pl-revery', v);
      if (k === 'day') document.querySelector('.pl-rday[data-d="' + v + '"]').click();
      if (k === 'until') set('pl-runtil', v);
    }
    await plTaskSave(); await new Promise(z => setTimeout(z, 120));
    const c = __plCalls.find(x => x[0] === 'addTask' || x[0] === 'updTask');
    const row = c ? (c[0] === 'addTask' ? c[1] : c[2]) : null;
    return { row, ui, toasts: window.__toasts.slice(), id: c && c[0] === 'updTask' ? c[1] : (PL.tasks.find(t => t.title === (row || {}).title) || {}).id };
  }, [id, steps]);

  console.log('[A] окно задачи');
  let W = await win(null, [['title', 'Зарядка'], ['date', '2026-12-10'], ['freq', 'weekly']]);
  ok('«каждую неделю» при сроке чт 10.12 — сразу отмечен четверг', JSON.stringify(W.ui.days) === '[4]', W.ui);
  ok('в базу — {weekly, дни [4], пояс Ташкент}', JSON.stringify(W.row && W.row.recur) === JSON.stringify({ freq: 'weekly', days: [4], tz: 'Asia/Tashkent' }), W.row);
  const z1 = W.id;
  W = await win(z1, [['every', '2'], ['day', '1'], ['until', '2027-01-31']]);
  ok('раз в 2 недели, + пн, до 31.01.2027 → {weekly, every 2, days [1,4], until}', JSON.stringify(W.row && W.row.recur)
    === JSON.stringify({ freq: 'weekly', every: 2, days: [1, 4], until: '2027-01-31', tz: 'Asia/Tashkent' }), W.row);
  W = await win(z1, [['title', 'Зарядка утром']]);
  ok('правка другого поля правило не переписывает', W.row && !('recur' in W.row) && W.row.title === 'Зарядка утром', W.row);
  W = await win(null, [['title', 'Аренда'], ['date', '2027-01-31'], ['freq', 'monthly']]);
  ok('«каждый месяц» при сроке 31.01.2027 → 31-е', JSON.stringify(W.row && W.row.recur) === JSON.stringify({ freq: 'monthly', day: 31, tz: 'Asia/Tashkent' }), W.row);
  W = await win(null, [['title', 'Годовщина'], ['date', '2028-02-29'], ['freq', 'yearly']]);
  ok('«каждый год» при 29.02.2028 → месяц 2, день 29', JSON.stringify(W.row && W.row.recur) === JSON.stringify({ freq: 'yearly', month: 2, day: 29, tz: 'Asia/Tashkent' }), W.row);
  W = await win(null, [['title', 'Витамины'], ['freq', 'daily']]);
  ok('повтор без срока — срок ставится на сегодня (10.12)', W.row && W.row.due_date === '2026-12-10' && JSON.stringify(W.row.recur) === JSON.stringify({ freq: 'daily', tz: 'Asia/Tashkent' }), W.row);
  const vit = W.id;
  W = await win(vit, [['date', '']]);
  ok('сняли срок у повторяющейся — повтор снят и сказано почему', W.row && W.row.recur === null && W.row.due_date === null
    && W.toasts.some(t => t.indexOf('Повтор снят') === 0), W);
  const A9 = await page.evaluate(async (id) => { plTaskOpen(id); await new Promise(z => setTimeout(z, 100));
    const r = { freq: document.getElementById('pl-rfreq').value, every: !!document.getElementById('pl-revery'), days: document.querySelectorAll('.pl-rday').length };
    pd2Close(); return r; }, vit);
  ok('без повтора полей «раз в N» и дней недели нет', A9.freq === '' && !A9.every && A9.days === 0, A9);

  const seed = (o) => page.evaluate(async (o) => { const db = __plDB; db.tasks.push(Object.assign({ subtasks: [], links: [], category_id: null, priority: null, difficulty: null,
    description: null, completed_at: null, my_day: null, my_day_pos: 0, recur_next: null, pos: 0, created_at: '2026-12-01T10:00:00+05:00',
    column_id: db.cols.find(c => c.kind === 'inbox').id }, o)); await plLoad(true); return o.id; }, o);
  await seed({ id: 'm31', title: 'Аренда квартиры', due_date: '2027-02-28', recur: { tz: 'Asia/Tashkent', day: 31, freq: 'monthly' } });
  W = await win('m31', [['title', 'Аренда квартиры и связь']]);
  ok('копия 28.02 правила «31-го»: правка названия правило не трогает (остаётся 31-е)', W.row && !('recur' in W.row), W.row);
  await seed({ id: 'y29', title: 'Годовщина свадьбы', due_date: '2029-02-28', recur: { freq: 'yearly', month: 2, day: 29, tz: 'Asia/Tashkent' } });
  W = await win('y29', [['title', 'Годовщина']]);
  ok('копия 28.02.2029 правила «29.02»: правка названия правило не трогает', W.row && !('recur' in W.row), W.row);
  await seed({ id: 'msk', title: 'Звонок в Москву', due_date: '2026-12-11', recur: { freq: 'daily', tz: 'Europe/Moscow' } });
  W = await win('msk', [['title', 'Звонок в Москву маме']]);
  ok('правило с другим поясом: правка названия пояс не переписывает', W.row && !('recur' in W.row), W.row);
  W = await win('msk', [['every', '2']]);
  ok('поменяли само правило (раз в 2 дня) — в нём пояс браузера',
    JSON.stringify(W.row && W.row.recur) === JSON.stringify({ freq: 'daily', every: 2, tz: 'Asia/Tashkent' }), W.row);
  W = await win(null, [['title', 'Бассейн'], ['date', '2026-12-10'], ['freq', 'weekly'], ['day', '1'], ['day', '4'], ['day', '3']]);
  ok('неделя «пн, ср», а срок — чт 10.12: срок перенесён на пн 14.12 и сказано', W.row && W.row.due_date === '2026-12-14'
    && JSON.stringify(W.row.recur.days) === '[1,3]' && W.toasts.some(t => t.indexOf('Срок перенесён на первый день графика — пн, 14 дек') === 0), W);
  const A12 = await page.evaluate(async () => { __plCalls.length = 0; plTaskOpen(); await new Promise(z => setTimeout(z, 100));
    document.getElementById('pl-ttl').value = 'Таблетки'; document.getElementById('pl-time').value = '21:00';
    plRecurPick('daily'); await plTaskSave(); await new Promise(z => setTimeout(z, 100));
    const c = __plCalls.find(x => x[0] === 'addTask'); return c ? { due: c[1].due_date, time: c[1].due_time, recur: c[1].recur } : null; });
  ok('повтор и время без даты — срок сегодня, время сохранено', A12 && A12.due === '2026-12-10' && A12.time === '21:00' && A12.recur && A12.recur.freq === 'daily', A12);

  console.log('\n[B] подпись правила');
  const L = await page.evaluate(() => [
    { freq: 'daily' }, { freq: 'daily', every: 3 }, { freq: 'daily', every: 5 }, { freq: 'daily', every: 21 }, { freq: 'weekdays' },
    { freq: 'weekly', days: [1, 3] }, { freq: 'weekly', every: 2, days: [5] }, { freq: 'monthly', day: 31 }, { freq: 'monthly', every: 3, day: 15 },
    { freq: 'yearly', month: 2, day: 29 }].map(plRecurLabel));
  ok('подписи: каждый день · раз в 3 дня · раз в 5 дней · раз в 21 день · по будням · пн, ср · раз в 2 недели: пт · каждое 31-е · раз в 3 месяца: 15-е · каждый год: 29 фев',
    JSON.stringify(L) === JSON.stringify(['каждый день', 'раз в 3 дня', 'раз в 5 дней', 'раз в 21 день', 'по будням', 'пн, ср', 'раз в 2 недели: пт', 'каждое 31-е', 'раз в 3 месяца: 15-е', 'каждый год: 29 фев']), L);
  const B2 = await page.evaluate(() => { const c = document.querySelector('.pl-card[data-tid="' + PL.tasks.find(t => t.title === 'Аренда').id + '"] .pl-rec');
    return c ? { txt: c.textContent.trim(), title: c.getAttribute('title') } : null; });
  ok('на карточке — значок повтора с подписью', B2 && B2.txt === 'каждое 31-е' && B2.title === 'Повтор: каждое 31-е', B2);

  console.log('\n[C] сделано → следующая');
  const C1 = await page.evaluate(async () => {
    const db = __plDB, C = n => db.cols.find(c => c.name === n).id;
    db.tasks.push({ id: 'r1', title: 'Пробежка', column_id: C('Сегодня'), due_date: '2026-12-10', due_time: '07:00', recur: { freq: 'daily', tz: 'Asia/Tashkent' },
      recur_next: null, subtasks: [{ id: 's1', title: 'Разминка', done: true }], links: [], category_id: null, priority: null, difficulty: null, description: null,
      completed_at: null, my_day: null, my_day_pos: 0, pos: 0, created_at: '2026-12-01T10:00:00+05:00' });
    await plLoad(true); window.__toasts = [];
    await plMoveTask('r1', C('Готово'), null, null); await new Promise(z => setTimeout(z, 200));
    const n = PL.tasks.find(t => t.title === 'Пробежка' && !t.completed_at);
    const r = { next: n && { due: n.due_date, col: (plCol(n.column_id) || {}).name, sub: n.subtasks[0].done }, toast: window.__toasts.join(' | '),
      onBoard: !!(n && document.querySelector('.pl-card[data-tid="' + n.id + '"]')) };
    await plMoveTask('r1', C('Сегодня'), null, null); await new Promise(z => setTimeout(z, 200));
    r.after = PL.tasks.filter(t => t.title === 'Пробежка').length; r.db = db.tasks.filter(t => t.title === 'Пробежка').length;
    return r;
  });
  ok('сделали «Пробежку» (каждый день, срок 10.12) — на доске сразу следующая: 11.12, в «Сегодня», подзадачи сброшены', C1.next && C1.next.due === '2026-12-11'
    && C1.next.col === 'Сегодня' && C1.next.sub === false && C1.onBoard, C1);
  ok('сказано, когда следующий раз: «пт, 11 дек»', C1.toast.indexOf('Следующий раз — пт, 11 дек') >= 0, C1.toast);
  ok('сняли отметку — следующая исчезла с доски', C1.after === 1, C1);
  const C2 = await page.evaluate(async () => {
    let done; const orig = PL_IO.task; PL_IO.task = (id) => new Promise(z => { done = () => z(orig(id)); });
    const db = __plDB, C = n => db.cols.find(c => c.name === n).id;
    plMoveTask('r1', C('Готово'), null, null); await new Promise(z => setTimeout(z, 150));
    window.tMe = () => ({ id: 'u2', full_name: 'Б', role: 'member', agency_id: 'AG', permissions: {} }); plForget();
    done(); await new Promise(z => setTimeout(z, 150)); PL_IO.task = orig;
    const r = { n: PL.tasks.filter(t => t.title === 'Пробежка').length };
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' }); await plLoad(true); agNav('planner');
    await plMoveTask('r1', C('Сегодня'), null, null); await new Promise(z => setTimeout(z, 150));
    return r; });
  ok('следующая пришла уже после выхода — новому человеку не показывается', C2.n === 0, C2);

  console.log('\n[D] быстрый ввод');
  const Q = (s) => page.evaluate((s) => { const r = plParse(s, plNow(), PL.cats);
    return { t: r.title, d: r.due_date, h: r.due_time, r: r.recur ? JSON.stringify(r.recur) : null, chip: (r.hits.find(h => h.kind === 'recur') || {}).kind ? plQLabel(r.hits.find(h => h.kind === 'recur'), r, plNow()) : null }; }, s);
  const eq = (name, got, exp) => { const bad = Object.keys(exp).filter(k => JSON.stringify(got[k]) !== JSON.stringify(exp[k])); ok(name, bad.length === 0, { got, exp }); };
  eq('«Зарядка каждый день в 7 утра» — 07:00 сегодня прошло: с 11.12', await Q('Зарядка каждый день в 7 утра'), { t: 'Зарядка', d: '2026-12-11', h: '07:00', r: '{"freq":"daily"}', chip: '↻ каждый день' });
  eq('«Планёрка каждый понедельник в 10» — пн 14.12 10:00', await Q('Планёрка каждый понедельник в 10'), { t: 'Планёрка', d: '2026-12-14', h: '10:00', r: '{"freq":"weekly","days":[1]}' });
  eq('«Отчёт по пятницам» — пт 11.12', await Q('Отчёт по пятницам'), { t: 'Отчёт', d: '2026-12-11', r: '{"freq":"weekly","days":[5]}', chip: '↻ пт' });
  eq('«Аренда каждый месяц 25.12» — 25-го, с 25.12', await Q('Аренда каждый месяц 25.12'), { t: 'Аренда', d: '2026-12-25', r: '{"freq":"monthly","day":25}' });
  eq('«Квартплата ежемесячно» — 10-го, с сегодня', await Q('Квартплата ежемесячно'), { t: 'Квартплата', d: '2026-12-10', r: '{"freq":"monthly","day":10}' });
  eq('«Стендап по будням в 9:30» — сегодня 09:30 прошло: с пт 11.12', await Q('Стендап по будням в 9:30'), { t: 'Стендап', d: '2026-12-11', h: '09:30', r: '{"freq":"weekdays"}' });
  eq('«Полив каждые 3 дня» — с сегодня', await Q('Полив каждые 3 дня'), { t: 'Полив', d: '2026-12-10', r: '{"freq":"daily","every":3}' });
  eq('«День рождения мамы каждый год 5 марта» — 05.03.2027', await Q('День рождения мамы каждый год 5 марта'), { t: 'День рождения мамы', d: '2027-03-05', r: '{"freq":"yearly","month":3,"day":5}' });
  eq('«Проверка каждую неделю» — по четвергам, с сегодня', await Q('Проверка каждую неделю'), { t: 'Проверка', d: '2026-12-10', r: '{"freq":"weekly","days":[4]}' });
  eq('«каждый день рождения» — не повтор', await Q('Поздравлять коллег каждый день рождения'), { t: 'Поздравлять коллег каждый день рождения', r: null });
  eq('«каждую пятницу 31.12» — 31.12 четверг: первый раз в пт 01.01.2027', await Q('Отчёт каждую пятницу 31.12'), { t: 'Отчёт', d: '2027-01-01', r: '{"freq":"weekly","days":[5]}' });
  eq('«каждый понедельник сегодня» — первый раз в пн 14.12', await Q('Планёрка каждый понедельник сегодня'), { t: 'Планёрка', d: '2026-12-14', r: '{"freq":"weekly","days":[1]}' });
  eq('«Пятница — день отчётов» — не повтор', await Q('Пятница — день отчётов'), { t: 'Пятница — день отчётов', d: null, r: null });
  const D2 = await page.evaluate(async () => {
    __plCalls.length = 0; const inp = document.getElementById('pl-qadd'); inp.value = 'Полив цветов по средам'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const chips = [...document.querySelectorAll('#pl-qprev .pl-qchip-l')].map(e => e.textContent);
    plQuickKey({ key: 'Enter', preventDefault() {}, target: inp }); await new Promise(z => setTimeout(z, 120));
    const row = (__plCalls.find(c => c[0] === 'addTask') || [])[1] || {};
    return { chips, recur: row.recur, due: row.due_date, title: row.title };
  });
  ok('быстрая запись «по средам» — подсказка «↻ ср» и «ср, 16 дек», в базу правило с поясом и срок 16.12', JSON.stringify(D2.chips) === JSON.stringify(['ср, 16 дек', '↻ ср'])
    && JSON.stringify(D2.recur) === JSON.stringify({ freq: 'weekly', days: [3], tz: 'Asia/Tashkent' }) && D2.due === '2026-12-16' && D2.title === 'Полив цветов', D2);
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
