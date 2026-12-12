/* probe_pltime — Планёрка: правила колонок по времени.
     «Если задача лежит здесь дольше…» (planner_columns.stale_days) — метка на карточке и подсказка «Застряли» в «Моём дне»;
     «Показывать на доске сделанные за…» (planner_columns.done_days) — старые сделанные прячутся под «Показать».

   «Сейчас» — четверг 10 декабря 2026, 12:00, Ташкент. Доска «классика»: Входящие, Сегодня, В работе, Готово.
   Дни в колонке — полные сутки с момента, как задача попала в колонку (column_since) (посчитано на бумаге):
     a «Прайс»   — Входящие с 01.12 10:00 → 9 сут 2 ч → 9     b «Звонок» — Входящие с 08.12 23:30 → 36,5 ч → 1
     c «Отчёт»   — В работе с 07.12 09:00 → 3 сут 3 ч → 3     d «Письмо» — В работе с 09.12 20:00 → 16 ч → 0
     e «Встреча» — Сегодня с 20.11 → 20 (у «Сегодня» отметки нет)
   Входящие — 7 дней: застряла a (9 ≥ 7), b нет. В работе — 3 дня: застряла c (3 ≥ 3), d нет.
   Готово (сделано): f 09.12 15:00 · g 03.12 10:00 · h 02.12 23:00 · i 20.11 10:00 · j 09.11 12:00.
   «Сделанные за N дней» — сегодня и N−1 дней до него, то есть с начала дня «сегодня − (N−1)»:
     N=14 (по умолчанию, поле пустое) — с 27.11: f g h, скрыты 2 — «2 сделанные раньше 27 ноября скрыты»;
     N=7  — с 04.12: f, скрыты 4 — «4 сделанные раньше 4 декабря скрыты»;
     N=1  — с 10.12: никого, скрыты 5 — «5 сделанных раньше 10 декабря скрыты» (и без «Под фильтры ничего не попало»);
     N=30 — с 11.11: f g h i, скрыта 1 — «1 сделанная раньше 11 ноября скрыта»;
     «Все» (0) — все пять, строки нет. */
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
    window.LIVE = false; window.__toasts = []; window.toast = m => window.__toasts.push(String(m));
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' }); window.ME = window.tMe();
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); document.getElementById('page-login').classList.add('hidden'); document.getElementById('app-ag').classList.add('on'); applyAgencyPerms();
    const io = __plFake(); await io.bootstrap('classic'); const db = __plDB, C = n => db.cols.find(c => c.name === n).id;
    const T = (id, o) => db.tasks.push(Object.assign({ id, subtasks: [], links: [], description: null, due_date: null, due_time: null, priority: null, difficulty: null, category_id: null,
      completed_at: null, my_day: null, my_day_pos: 0, recur: null, recur_next: null, created_at: '2026-11-01T10:00:00+05:00', column_since: '2026-12-10T09:00:00+05:00' }, o));
    T('a', { title: 'Прайс', column_id: C('Входящие'), pos: 1, column_since: '2026-12-01T10:00:00+05:00' });
    T('b', { title: 'Звонок', column_id: C('Входящие'), pos: 2, column_since: '2026-12-08T23:30:00+05:00' });
    T('c', { title: 'Отчёт', column_id: C('В работе'), pos: 1, column_since: '2026-12-07T09:00:00+05:00' });
    T('d', { title: 'Письмо', column_id: C('В работе'), pos: 2, column_since: '2026-12-09T20:00:00+05:00' });
    T('e', { title: 'Встреча', column_id: C('Сегодня'), pos: 1, column_since: '2026-11-20T10:00:00+05:00' });
    const D = (id, title, at, pos) => T(id, { title, column_id: C('Готово'), pos, column_since: at, completed_at: at });
    D('f', 'Счёт', '2026-12-09T15:00:00+05:00', 1); D('g', 'Отзыв', '2026-12-03T10:00:00+05:00', 2); D('h', 'Смета', '2026-12-02T23:00:00+05:00', 3);
    D('i', 'Договор', '2026-11-20T10:00:00+05:00', 4); D('j', 'Акт', '2026-11-09T12:00:00+05:00', 5);
    window.__plNow = now; PL.nowOverride = now; await plLoad(true); agNav('planner'); plSetView('board'); await new Promise(z => setTimeout(z, 600));
    window.__C = C; window.__w = ms => new Promise(z => setTimeout(z, ms));
    /* настройка колонки — сразу и в кабинете, и в «базе»: перезагрузка (plLoad) её не потеряет */
    window.__time = (cid, p) => { Object.assign(PL.cols.find(x => x.id === cid), p); Object.assign(__plDB.cols.find(x => x.id === cid), p); };
    window.__task = (id, p) => { Object.assign(__plDB.tasks.find(x => x.id === id), p); const t = PL.tasks.find(x => x.id === id); if (t) Object.assign(t, p); };
    const q = s => document.querySelector(s);
    window.__col = cid => '.pl-col[data-col="' + cid + '"] ';
    window.__cards = cid => [...document.querySelectorAll(__col(cid) + '.pl-card')].map(e => e.dataset.tid);
    window.__stale = () => [...document.querySelectorAll('.pl-card.stale')].map(e => e.dataset.tid).sort();
    window.__badge = id => { const e = q('.pl-card[data-tid="' + id + '"] .pl-stale'); return e ? { t: e.textContent.trim(), title: e.getAttribute('title') } : null; };
    window.__old = cid => { const r = q(__col(cid) + '.pl-old'); if (!r) return null; const bt = r.querySelector('button');
      return { t: r.querySelector('.pl-old-t').textContent.trim(), b: bt.textContent.trim(), exp: bt.getAttribute('aria-expanded') }; };
    window.__au = cid => { const e = q(__col(cid) + '.pl-cau'); return e ? { lbl: e.getAttribute('aria-label'), n: e.textContent.trim(), h: !!e.querySelector('.pl-cau-h') } : null; };
    window.__blk = () => { const k = q('#pl-au .pl-au-time'); if (!k) return null; const ch = [...k.querySelectorAll('input[type="radio"]')];
      return { title: k.querySelector('.pl-au-th>span').textContent.trim(), tag: k.querySelector('.pl-au-ttag').textContent.trim(),
        labels: ch.map(x => x.closest('label').textContent.trim()), on: ch.filter(x => x.checked).map(x => x.closest('label').textContent.trim()),
        dis: ch.map(x => x.disabled), sample: (k.querySelector('.pl-au-tsam .pl-stale') || {}).textContent || '' }; };
    window.__pick = async lbl => { [...document.querySelectorAll('#pl-au .pl-au-time label')].find(l => l.textContent.trim() === lbl).querySelector('input').click(); await __w(80); };
    window.__colCalls = f => __plCalls.filter(c => c[0] === 'updCol' && f in c[2]).map(c => c[2]);
  }, NOW);
  const C = n => page.evaluate(n => __C(n), n);
  const WORK = await C('В работе'), TODAY = await C('Сегодня'), DONE = await C('Готово'), INBOX = await C('Входящие');

  console.log('\n[R] база без полей stale_days / done_days (миграция не применена)');
  const R = await page.evaluate(async ([w, inb, dn]) => {
    __time(inb, { stale_days: 7 }); const keep = PL.cols.map(c => [c.stale_days, c.done_days]);
    PL.cols.forEach(c => { delete c.stale_days; delete c.done_days; }); plPaint(); await __w(50);
    const r = { ready: plTimeReady(), stale: __stale(), au: __au(inb), old: __old(dn), done: __cards(dn) };
    plAuOpen(w); await __w(80); r.blk = __blk(); pd2Close(); await __w(30);
    PL.cols.forEach((c, i) => { c.stale_days = keep[i][0]; c.done_days = keep[i][1]; }); __time(inb, { stale_days: null }); plPaint(); await __w(50);
    r.readyAfter = plTimeReady(); return r; }, [WORK, INBOX, DONE]);
  ok('без полей: меток нет, ⚡ у «Входящих» нет; в окне блок «скоро», выбрать нельзя', !R.ready && R.stale.length === 0 && R.au === null && R.blk && R.blk.tag === 'скоро' && R.blk.dis.every(Boolean), R);
  ok('без полей «Готово» прячет как раньше (14 дней): f g h и строка «2 сделанные раньше 27 ноября скрыты»',
    JSON.stringify(R.done) === '["f","g","h"]' && R.old && R.old.t === '2 сделанные раньше 27 ноября скрыты', R);
  ok('поля на месте — правила по времени доступны', R.readyAfter, R);

  console.log('\n[B] доска: застрявшие карточки, ⚡ с часами, старые сделанные');
  const B = await page.evaluate(async ([w, inb, td, dn]) => {
    __time(inb, { stale_days: 7 }); __time(w, { stale_days: 3 }); plPaint(); await __w(50);
    return { stale: __stale(), a: __badge('a'), c: __badge('c'), b: __badge('b'), e: __badge('e'), au: [__au(inb), __au(w), __au(td), __au(dn)],
      done: __cards(dn), old: __old(dn), aLbl: document.querySelector('.pl-card[data-tid="a"]').getAttribute('aria-label') }; }, [WORK, INBOX, TODAY, DONE]);
  ok('застряли a (9 дн. во «Входящих», порог 7) и c (3 дн. «В работе», порог 3); b, d и e (у «Сегодня» отметки нет) — нет', JSON.stringify(B.stale) === '["a","c"]' && !B.b && !B.e, B);
  ok('метки: «9 дн. здесь» (в колонке с 1 декабря), «3 дн. здесь» (с 7 декабря)',
    B.a && B.a.t === '9 дн. здесь' && B.a.title === 'В колонке с 1 декабря' && B.c && B.c.t === '3 дн. здесь' && B.c.title === 'В колонке с 7 декабря', B);
  ok('⚡ без правил — только часы, без числа; подпись говорит порог; у «Сегодня» и «Готово» (по умолчанию) ⚡ нет',
    B.au[0] && B.au[0].h && B.au[0].n === '' && B.au[0].lbl === 'Автоматизация колонки «Входящие»: правил нет, застрявшие — через 7 дней'
    && B.au[1] && B.au[1].lbl === 'Автоматизация колонки «В работе»: правил нет, застрявшие — через 3 дня' && B.au[2] === null && B.au[3] === null, B.au);
  ok('«Готово» по умолчанию: f g h, «2 сделанные раньше 27 ноября скрыты · Показать»',
    JSON.stringify(B.done) === '["f","g","h"]' && B.old && B.old.t === '2 сделанные раньше 27 ноября скрыты' && B.old.b === 'Показать' && B.old.exp === 'false', B);

  /* b — во «Входящих» 36,5 ч (по календарю было бы 2 дня), d — «В работе» 16 ч (по календарю — 1 день) */
  const B2 = await page.evaluate(async ([inb, w]) => { __time(inb, { stale_days: 2 }); plPaint(); await __w(50); const r = { s2: __stale() };
    __time(inb, { stale_days: 1 }); __time(w, { stale_days: 1 }); plPaint(); await __w(50); r.s1 = __stale(); r.b = __badge('b'); r.d = __badge('d');
    __time(inb, { stale_days: 7 }); __time(w, { stale_days: 3 }); plPaint(); await __w(50); return r; }, [INBOX, WORK]);
  ok('дни — полные сутки: порог 2 — b (36,5 ч) ещё нет; порог 1 — b «1 дн. здесь», d (16 ч) — нет',
    JSON.stringify(B2.s2) === '["a","c"]' && JSON.stringify(B2.s1) === '["a","b","c"]' && B2.b && B2.b.t === '1 дн. здесь' && B2.d === null, B2);

  console.log('\n[D] «Мой день»: подсказка «Застряли»');
  const DY = await page.evaluate(async () => {
    plSetView('day'); await __w(120);
    const g = document.querySelector('.pl-dsug[data-g="stale"]'); if (!g) return { none: true, groups: [...document.querySelectorAll('.pl-dsug')].map(x => x.dataset.g) };
    const r = { head: g.querySelector('.pl-dsh>span').textContent.trim(), rows: [...g.querySelectorAll('.pl-drow')].map(x => x.dataset.tid),
      meta: [...g.querySelectorAll('.pl-drow')].map(x => x.querySelector('.pl-dstale').textContent.trim()), all: !!g.querySelector('.pl-dall'),
      order: [...document.querySelectorAll('.pl-dsug')].map(x => x.dataset.g) };
    g.querySelector('.pl-dall').click(); await __w(250);
    r.plan = PL.tasks.filter(t => t.my_day === '2026-12-10').map(t => t.id).sort(); r.after = !!document.querySelector('.pl-dsug[data-g="stale"]');
    __task('a', { my_day: null }); __task('c', { my_day: null }); plSetView('board'); await __w(120); return r; });
  ok('группа «Застряли · 2» — последней; сначала дольше: a (9 дн.), потом c (3 дн.)',
    DY.head === 'Застряли · 2' && JSON.stringify(DY.rows) === '["a","c"]' && JSON.stringify(DY.meta) === '["9 дн.","3 дн."]' && DY.order[DY.order.length - 1] === 'stale', DY);
  ok('«Всё в план» — a и c в плане на сегодня, группа исчезла', DY.all && JSON.stringify(DY.plan) === '["a","c"]' && !DY.after, DY);

  console.log('\n[M] окно «Автоматизация» обычной колонки');
  const M = await page.evaluate(async (w) => {
    __plCalls.length = 0; plAuOpen(w); await __w(120); const r = { b0: __blk() };
    await __pick('7 дней'); await __w(100); r.b1 = __blk(); r.calls1 = __colCalls('stale_days'); r.db1 = __plDB.cols.find(c => c.id === w).stale_days; r.stale1 = __stale();
    r.focus1 = (document.activeElement.closest('label') || {}).textContent;
    return r; }, WORK);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250);
  const M2 = await page.evaluate(async (w) => { const r = { b2: __blk(), db2: __plDB.cols.find(c => c.id === w).stale_days, focus2: (document.activeElement.closest('label') || {}).textContent };
    await __pick('Не отмечать'); await __w(100); r.b3 = __blk(); r.calls = __colCalls('stale_days'); r.au = __au(w); r.keys = __plCalls.filter(c => c[0] === 'updCol').map(c => Object.keys(c[2]).join(','));
    pd2Close(); await __w(50); __time(w, { stale_days: 3 }); plPaint(); await __w(50); return r; }, WORK);
  ok('блок «Если задача лежит здесь дольше…»: шесть вариантов, выбрано «3 дня», метка «3 дня», пример «3 дн. здесь»',
    M.b0 && M.b0.title === 'Если задача лежит здесь дольше…' && JSON.stringify(M.b0.labels) === '["Не отмечать","1 день","3 дня","7 дней","14 дней","30 дней"]'
    && JSON.stringify(M.b0.on) === '["3 дня"]' && M.b0.tag === '3 дня' && M.b0.sample === '3 дн. здесь' && M.b0.dis.every(x => !x), M.b0);
  ok('«7 дней» — в базу одно поле {stale_days:7}; c (3 дн.) больше не застряла; фокус на «7 дней»',
    JSON.stringify(M.calls1) === '[{"stale_days":7}]' && M.db1 === 7 && M.b1.tag === '7 дней' && JSON.stringify(M.stale1) === '["a"]' && M.focus1 === '7 дней', M);
  ok('стрелка вправо — «14 дней» сохранено, фокус на нём', M2.db2 === 14 && JSON.stringify(M2.b2.on) === '["14 дней"]' && M2.focus2 === '14 дней', M2);
  ok('«Не отмечать» — {stale_days:null}, метка «выключено», примера нет; ⚡ «В работе» без правил исчез; писали только stale_days',
    JSON.stringify(M2.calls) === '[{"stale_days":7},{"stale_days":14},{"stale_days":null}]' && M2.b3.tag === 'выключено' && M2.b3.sample === '' && M2.au === null
    && M2.keys.every(k => k === 'stale_days'), M2);

  console.log('\n[O] окно колонки «Готово»: сколько дней показывать сделанные');
  const O = await page.evaluate(async (dn) => {
    __plCalls.length = 0; plAuOpen(dn); await __w(120); const r = { b0: __blk(), noStale: !document.querySelector('#pl-au .pl-au-time input[value="3"]') }, step = async (l) => { await __pick(l); await __w(80); return { tag: __blk().tag, cards: __cards(dn), old: __old(dn), au: __au(dn) }; };
    r.s7 = await step('7 дней'); r.s1 = await step('1 день'); r.s1.cempty = !!document.querySelector(__col(dn) + '.pl-cempty');
    r.s30 = await step('30 дней'); r.all = await step('Все'); r.s14 = await step('14 дней');
    r.calls = __colCalls('done_days').map(p => p.done_days); r.db = __plDB.cols.find(c => c.id === dn).done_days; pd2Close(); await __w(30); return r; }, DONE);
  ok('блок «Показывать на доске сделанные за…»: «Все», 1, 7, 14, 30; пустое поле — выбрано «14 дней»',
    O.b0 && O.b0.title === 'Показывать на доске сделанные за…' && JSON.stringify(O.b0.labels) === '["Все","1 день","7 дней","14 дней","30 дней"]' && JSON.stringify(O.b0.on) === '["14 дней"]' && O.b0.tag === '14 дней' && O.noStale, O.b0);
  ok('7 дней: f, «4 сделанные раньше 4 декабря скрыты»; ⚡ с часами — «на доске — сделанные за 7 дней»',
    JSON.stringify(O.s7.cards) === '["f"]' && O.s7.old.t === '4 сделанные раньше 4 декабря скрыты' && O.s7.au && O.s7.au.h && O.s7.au.lbl === 'Автоматизация колонки «Готово»: правил нет, на доске — сделанные за 7 дней', O.s7);
  ok('1 день: никого, «5 сделанных раньше 10 декабря скрыты», без «Под фильтры ничего не попало»; 30 дней: f g h i, «1 сделанная раньше 11 ноября скрыта»',
    JSON.stringify(O.s1.cards) === '[]' && O.s1.old.t === '5 сделанных раньше 10 декабря скрыты' && !O.s1.cempty && JSON.stringify(O.s30.cards) === '["f","g","h","i"]' && O.s30.old.t === '1 сделанная раньше 11 ноября скрыта', O);
  ok('«Все» — пять карточек, строки нет, метка «все», ⚡ «на доске — все сделанные»; «14 дней» (как по умолчанию) — ⚡ нет; в базу 7, 1, 30, 0, 14',
    JSON.stringify(O.all.cards) === '["f","g","h","i","j"]' && O.all.old === null && O.all.tag === 'все' && O.all.au && O.all.au.lbl === 'Автоматизация колонки «Готово»: правил нет, на доске — все сделанные'
    && O.s14.au === null && JSON.stringify(O.calls) === '[7,1,30,0,14]' && O.db === 14, O);

  console.log('\n[S] «Показать» / «Скрыть» старые сделанные');
  const S = await page.evaluate(async (dn) => {
    __time(dn, { done_days: 7 }); plPaint(); await __w(50);
    document.querySelector(__col(dn) + '.pl-old button').click(); await __w(80);
    const r = { open: __cards(dn), old1: __old(dn), f1: document.activeElement.closest('.pl-old') && document.activeElement.textContent.trim() };
    document.querySelector(__col(dn) + '.pl-old button').click(); await __w(80);
    r.closed = __cards(dn); r.old2 = __old(dn); r.f2 = document.activeElement.closest('.pl-old') && document.activeElement.textContent.trim(); return r; }, DONE);
  ok('«Показать» — пять карточек, «Показаны сделанные раньше 4 декабря — 4 · Скрыть», фокус на «Скрыть»',
    JSON.stringify(S.open) === '["f","g","h","i","j"]' && S.old1.t === 'Показаны сделанные раньше 4 декабря — 4' && S.old1.b === 'Скрыть' && S.old1.exp === 'true' && S.f1 === 'Скрыть', S);
  ok('«Скрыть» — снова f, фокус на «Показать»', JSON.stringify(S.closed) === '["f"]' && S.old2.b === 'Показать' && S.f2 === 'Показать', S);

  console.log('\n[V] перенос: счёт дней заново');
  const V = await page.evaluate(async ([w, td]) => {
    await plMoveTask('c', td, null, null); await __w(80); const r = { inToday: __badge('c') };
    await plMoveTask('c', w, null, null); await __w(80); r.back = __badge('c'); r.since = PL.tasks.find(t => t.id === 'c').column_since; r.stale = __stale(); return r; }, [WORK, TODAY]);
  ok('c ушла в «Сегодня» — метки нет; вернулась «В работу» — 0 дн., метки нет; застряла только a',
    V.inToday === null && V.back === null && JSON.stringify(V.stale) === '["a"]' && V.since === '2026-12-10T07:00:00.000Z', V);

  console.log('\n[E] отказ базы, гонка сохранений, чужие данные');
  const E = await page.evaluate(async ([w, inb]) => {
    const io = plIO(), upd = io.updCol; window.__toasts.length = 0; const r = {};
    io.updCol = async (i, p) => { if ('stale_days' in p && p.stale_days === 30) throw new Error('planner_columns_stale_ok'); return upd.call(io, i, p); };
    plAuOpen(w); await __w(120); await __pick('30 дней'); await __w(120);
    /* считаем только ошибку сохранения: в песочнице кабинет при запуске сам стучится в настоящий Supabase и иногда показывает своё */
    r.refused = { on: __blk().on, pl: plCol(w).stale_days, db: __plDB.cols.find(c => c.id === w).stale_days, toast: window.__toasts.filter(t => /^Не удалось сохранить/.test(t)).length, all: window.__toasts.slice() };
    /* база записывает сразу, отвечает позже; пока ждём — меняют условия входа: ни один ответ не затрёт чужое поле */
    io.updCol = async (i, p) => { const row = await upd.call(io, i, p); if ('stale_days' in p) await __w(300); return row; };
    /* «7» уйдёт сразу; «14» встанет в очередь и запишется на ~300 мс, ответ — к ~600 мс; условие меняем в этом окне (≈510 мс):
       ответ «14» несёт старые условия и не должен их вернуть */
    await __pick('7 дней'); await __pick('14 дней'); await __w(350); plGateSet('due', true); await __w(900);
    const c = plCol(w), d = __plDB.cols.find(x => x.id === w);
    r.race = { pl: [c.stale_days, c.gates], db: [d.stale_days, d.gates], on: __blk().on };
    io.updCol = upd; plGateSet('due', false); await __w(150); pd2Close(); await __w(30);
    /* название колонки с разметкой — только текстом */
    __plDB.cols.find(x => x.id === inb).name = '<img src=x onerror="window.__x=1">'; PL.cols.find(x => x.id === inb).name = '<img src=x onerror="window.__x=1">'; plPaint(); await __w(50);
    plSetView('day'); await __w(100); r.xss = { img: document.querySelectorAll('img[src="x"]').length, x: window.__x, lbl: (__au(inb) || {}).lbl };
    plSetView('board'); await __w(60); r.lbl = (__au(inb) || {}).lbl; __plDB.cols.find(x => x.id === inb).name = 'Входящие'; PL.cols.find(x => x.id === inb).name = 'Входящие'; plPaint(); return r; }, [WORK, INBOX]);
  ok('база отказала («30 дней») — вернулось подтверждённое (3), выбор «3 дня», ошибка показана',
    E.refused.pl === 3 && E.refused.db === 3 && JSON.stringify(E.refused.on) === '["3 дня"]' && E.refused.toast === 1, E.refused);
  ok('быстрые «7» → «14» и условие входа между ними: в базе и на экране 14 и [due], выбор «14 дней»',
    JSON.stringify(E.race.pl) === '[14,["due"]]' && JSON.stringify(E.race.db) === '[14,["due"]]' && JSON.stringify(E.race.on) === '["14 дней"]', E.race);
  ok('название колонки с разметкой — текстом (на доске и в подписи ⚡)', E.xss.img === 0 && E.xss.x === undefined && E.lbl === 'Автоматизация колонки «<img src=x onerror="window.__x=1">»: правил нет, застрявшие — через 7 дней', E);

  console.log('\n[X] значение не из списка, битая дата, просроченная и застрявшая');
  const X = await page.evaluate(async ([w, inb]) => {
    __time(w, { stale_days: 5 }); plAuOpen(w); await __w(120); const r = { b: __blk() }; pd2Close(); await __w(30); __time(w, { stale_days: 3 });
    /* b с битой датой попадания при пороге 1 — не застряла, ошибок нет; a — и просрочена (срок 05.12), и застряла — только в «Просрочено» */
    __time(inb, { stale_days: 1 }); __task('b', { column_since: 'мусор' }); __task('a', { due_date: '2026-12-05' }); plPaint(); await __w(50);
    r.stale = __stale(); plSetView('day'); await __w(120);
    r.groups = [...document.querySelectorAll('.pl-dsug')].map(g => g.dataset.g + ':' + [...g.querySelectorAll('.pl-drow')].map(x => x.dataset.tid).join(','));
    plSetView('board'); await __w(80);
    __task('b', { column_since: '2026-12-08T23:30:00+05:00' }); __task('a', { due_date: null }); __time(inb, { stale_days: 7 }); plPaint(); await __w(50); return r; }, [WORK, INBOX]);
  ok('в базе 5 дней (не из списка) — вариант «5 дней» на своём месте и выбран', X.b && JSON.stringify(X.b.labels) === '["Не отмечать","1 день","3 дня","5 дней","7 дней","14 дней","30 дней"]' && JSON.stringify(X.b.on) === '["5 дней"]' && X.b.tag === '5 дней', X.b);
  /* c после [V] «В работе» 0 дней — не застряла; значит, «Застряли» пуста: a — только в «Просрочено», второй раз не показана */
  ok('битая дата попадания — без метки; просроченная и застрявшая a — только в «Просрочено», группы «Застряли» нет',
    JSON.stringify(X.stale) === '["a"]' && JSON.stringify(X.groups) === '["over:a"]', X);

  console.log('\n[F] выход из аккаунта посреди сохранения');
  const F = await page.evaluate(async (w) => {
    const io = plIO(), upd = io.updCol; io.updCol = async (i, p) => { await __w(200); return upd.call(io, i, p); };
    plAuOpen(w); await __w(120); const before = __plCalls.length; await __pick('30 дней'); plForget(); await __w(400);
    io.updCol = upd; pd2Close(); return { calls: __plCalls.slice(before).filter(c => c[0] === 'updCol').length, cols: PL.cols.length, ok: PL.colOk, seq: PL.colSeq }; }, WORK);
  ok('вышли до ответа: колонки и ожидания стёрты (запрос уже ушёл — ответ не применён)', F.cols === 0 && JSON.stringify(F.ok) === '{}' && JSON.stringify(F.seq) === '{}', F);

  console.log('\n[Ph] телефон 390 px');
  await page.evaluate(async (now) => { PL.nowOverride = now; await plLoad(true); agNav('planner'); plSetView('board'); }, NOW);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  const P = await page.evaluate(async ([w, dn]) => {
    const card = document.querySelector('.pl-card[data-tid="a"]'), bd = document.querySelector('.pl-card[data-tid="a"] .pl-stale');
    const r = { badgeIn: !!bd && bd.getBoundingClientRect().right <= card.getBoundingClientRect().right + 0.5 };
    plAuOpen(w); await __w(150); const m = document.getElementById('pl-au'), k = m.querySelector('.pl-au-time');
    r.modal = { sw: m.scrollWidth, cw: m.clientWidth, blk: k.scrollWidth <= k.clientWidth + 1 };
    r.tap = [...k.querySelectorAll('label')].every(l => l.getBoundingClientRect().height >= 40); pd2Close(); await __w(30);
    const row = document.querySelector(__col(dn) + '.pl-old'); r.row = row ? row.scrollWidth <= row.clientWidth + 1 : null;
    r.btn = row ? row.querySelector('.pl-old-b').getBoundingClientRect().height : 0; return r; }, [WORK, DONE]);
  await page.setViewportSize({ width: 1600, height: 1000 });
  ok('метка внутри карточки; блок в окне без прокрутки вбок; варианты и «Показать» не ниже 40 px; строка «скрыты» помещается',
    P.badgeIn && P.modal.sw <= P.modal.cw + 1 && P.modal.blk && P.tap && P.row === true && P.btn >= 40, P);

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
