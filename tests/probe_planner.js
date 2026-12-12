/* probe_planner — Планёрка: личная доска сотрудника.

   Числа на экране посчитаны на бумаге по данным ниже (часы — Ташкент,
   «сейчас» — четверг 10 декабря 2026, 12:00):
     t1 Входящие · Семья · срок 10.12 (без времени)          открыта
     t2 Входящие · без сферы · без срока                     открыта
     t3 Сегодня · Здоровье · срок 09.12                      открыта, просрочена
     t4 Сегодня · Карьера · срок 10.12 11:00                 открыта, просрочена (и «сегодня»)
     t5 Готово · Карьера · создана 02.12 09:00, сделана 04.12 09:00, срок 05.12 — вовремя, 48 ч
     t6 Готово · Семья · создана 03.12 20:00, сделана 03.12 23:59 — вне недели
     t7 Готово · Карьера · создана 09.12 08:00, сделана 10.12 08:00, срок 09.12 — опоздала, 24 ч
     t8 Готово · Здоровье · создана 08.12 09:00, сделана 09.12 15:00, срок 09.12 15:00 — вовремя (минута в минуту), 30 ч
     t9 Готово · без сферы · создана 20.11, сделана 25.11 — только в 30 днях, 120 ч
   Полосы счётчиков над доской нет — место отдано доске. Просрочено 2 (t3, t4) —
   значком на «Мой день»; t3 в «Готово» → 1, обратно → 2. Окно 1600×1000: колонки
   тянутся до низа окна (не выше 960) и с таймером над панелью — без прокрутки.
   Статистика за 7 дней: сделано 3; создано 5 (t1 t3 t4 t7 t8), из них сделано 2 — 40%;
   вовремя 2 из 3 — 67%; медиана до выполнения 30 ч = «1 д 6 ч»; просрочено 2, открыто 4;
   по дням недели — ср 1, чт 1, пт 1; серия 2 дня (9 и 10), лучшая 2.
   За 30 дней: сделано 5, создано 9, из них сделано 5 — 56%, медиана 30 ч.

   База подменена памятью (tests/planner_fake.js) с теми же правилами, что в миграции. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FAKE = fs.readFileSync(path.join(__dirname, 'planner_fake.js'), 'utf8');
const NOW = '2026-12-10T12:00:00+05:00';

const enter = (role) => {
  window.LIVE = false;
  window.toast = t => (window.__toasts = (window.__toasts || [])).push(String(t));
  window.tMe = () => (role === 'member'
    ? { id: 'u2', full_name: 'Вася', role: 'member', agency_id: 'AG', permissions: { projects: { view: true } } }
    : role === 'bare' ? { id: 'u3', full_name: 'Петя', role: 'member', agency_id: 'AG', permissions: {} }
    : role === 'client' ? { id: 'u9', full_name: 'Клиент', role: 'client', agency_id: 'AG' }
    : { id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  window.ME = window.tMe();
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('page-login').classList.add('hidden');
  document.getElementById('app-ag').classList.add('on');
};
const seed = async () => {
  const io = __plFake(); await io.bootstrap('classic');
  const db = __plDB;
  const C = n => db.cols.find(c => c.name === n).id, G = n => db.cats.find(c => c.name === n).id;
  const T = (id, o) => db.tasks.push(Object.assign({ id, subtasks: [], links: [], description: null, due_date: null, due_time: null,
    priority: null, difficulty: null, category_id: null, completed_at: null, created_at: '2026-12-01T10:00:00+05:00', column_since: '2026-12-01T10:00:00+05:00' }, o));
  T('t1', { title: 'Позвонить маме', column_id: C('Входящие'), category_id: G('Семья'), due_date: '2026-12-10', created_at: '2026-12-09T10:00:00+05:00', pos: 0 });
  T('t2', { title: 'Разобрать шкаф', column_id: C('Входящие'), pos: 1024, description: '<p>старые <b>зимние</b> куртки</p>' });
  T('t3', { title: 'Сдать анализы', column_id: C('Сегодня'), category_id: G('Здоровье'), due_date: '2026-12-09', created_at: '2026-12-05T10:00:00+05:00', pos: 0 });
  T('t4', { title: 'Отчёт для курса', column_id: C('Сегодня'), category_id: G('Карьера'), due_date: '2026-12-10', due_time: '11:00', created_at: '2026-12-08T10:00:00+05:00', pos: 1024 });
  T('t5', { title: 'Резюме', column_id: C('Готово'), category_id: G('Карьера'), due_date: '2026-12-05', created_at: '2026-12-02T09:00:00+05:00', completed_at: '2026-12-04T09:00:00+05:00', pos: 0 });
  T('t6', { title: 'Ужин с семьёй', column_id: C('Готово'), category_id: G('Семья'), created_at: '2026-12-03T20:00:00+05:00', completed_at: '2026-12-03T23:59:00+05:00', pos: 1024 });
  T('t7', { title: 'Созвон с ментором', column_id: C('Готово'), category_id: G('Карьера'), due_date: '2026-12-09', created_at: '2026-12-09T08:00:00+05:00', completed_at: '2026-12-10T08:00:00+05:00', pos: 2048 });
  T('t8', { title: 'Тренировка', column_id: C('Готово'), category_id: G('Здоровье'), due_date: '2026-12-09', due_time: '15:00', created_at: '2026-12-08T09:00:00+05:00', completed_at: '2026-12-09T15:00:00+05:00', pos: 3072 });
  T('t9', { title: 'Налоги', column_id: C('Готово'), created_at: '2026-11-20T10:00:00+05:00', completed_at: '2026-11-25T10:00:00+05:00', pos: 4096 });
};
const layout = () => { const r = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
  const segn = document.querySelector('.pl-vsegm button .pl-segn');
  return { strip: !!document.querySelector('.pl-strip, .pl-wrap .px-ov'), wrapTop: r('.pl-wrap').top, tbTop: r('.pl-tb').top, tbBot: r('.pl-tb').bottom,
    boardTop: r('.pl-board').top, ih: innerHeight, scroll: (c => c.scrollHeight - c.clientHeight)(document.getElementById('content-ag')), cols: [...document.querySelectorAll('.pl-col')].map(c => Math.round(c.getBoundingClientRect().bottom)),
    gaps: [...document.querySelectorAll('.pl-col')].map(c => Math.round(c.getBoundingClientRect().bottom - c.querySelector('.pl-body').getBoundingClientRect().bottom)),
    over: segn ? segn.textContent.replace(/\D/g, '') : null, overLbl: segn ? segn.textContent.trim() : null }; };
const cardsIn = (name) => { const col = [...document.querySelectorAll('.pl-col')].find(c => c.querySelector('.pl-cname').textContent === name);
  return col ? [...col.querySelectorAll('.pl-card')].map(c => c.dataset.tid) : null; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(FAKE);

  console.log('[A] раздел у каждого сотрудника');
  await page.evaluate('window.__plEnter = ' + enter.toString());
  const A = await page.evaluate(() => {
    window.__plEnter('member');
    const first = applyAgencyPerms();
    const nav = document.querySelector('#app-ag .nav-i[data-m="planner"]');
    const items = [...document.querySelectorAll('#app-ag .nav-group .nav-i[data-m]')].map(n => n.dataset.m);
    return { first, shown: !!nav && nav.style.display !== 'none', view: agCanView('planner'), proj: agCanView('finance'),
      order: items.indexOf('planner') + 1 === items.indexOf('projects'), title: AG_MODULES.planner };
  });
  const A0 = await page.evaluate(() => { window.__plEnter('bare'); applyAgencyPerms();
    const nav = document.querySelector('#app-ag .nav-i[data-m="planner"]'); return { shown: !!nav && nav.style.display !== 'none', view: agCanView('planner') }; });
  ok('сотрудник совсем без прав видит «Планёрку» в меню', A0.shown && A0.view, A0);
  ok('и сотрудник с правом только на проекты — тоже', A.shown && A.view, A);
  ok('она стоит перед «Проектами» и называется «Планёрка»', A.order && A.title === 'Планёрка', A);
  ok('стартовый раздел сотрудника — по-прежнему рабочий, а не Планёрка', A.first === 'projects', A);
  const AC = await page.evaluate(async () => {
    window.__plEnter('client'); __plFake(); __plCalls.length = 0; PL.loaded = false; PL.err = '';
    const r = { clNav: !!document.querySelector('#app-cl [data-m="planner"], #app-cl [onclick*="planner"]'), view: agCanView('planner') };
    renderPlanner(); await new Promise(z => setTimeout(z, 200));
    r.calls = __plCalls.map(c => c[0]); r.board = !!document.querySelector('#content-ag .pl-board, #content-ag .pl-tpl');
    return r;
  });
  ok('у клиента Планёрки нет: ни пункта в кабинете, ни права на раздел', !AC.clNav && AC.view === false, AC);
  ok('даже открытая в обход меню, Планёрка у клиента ничего не грузит и не показывает', AC.calls.length === 0 && !AC.board, AC);

  console.log('\n[B] первый вход — шаблон доски');
  const B = await page.evaluate(async () => {
    window.__plEnter('owner'); applyAgencyPerms();
    __plFake(); PL.loaded = false; PL.cols = []; agNav('planner'); await new Promise(r => setTimeout(r, 200));
    const tpls = [...document.querySelectorAll('.pl-tpl .pl-tpl-n')].map(e => e.textContent);
    document.querySelectorAll('.pl-tpl')[1].click(); await new Promise(r => setTimeout(r, 300));
    return { tpls, calls: __plCalls.filter(c => c[0] === 'bootstrap'), cols: [...document.querySelectorAll('.pl-col .pl-cname')].map(e => e.textContent),
      done: [...document.querySelectorAll('.pl-col')].map(c => !!c.querySelector('.pl-cbadge.done')) };
  });
  ok('на первом входе — три шаблона', JSON.stringify(B.tpls) === '["Классика","GTD","По горизонту"]', B.tpls);
  ok('выбрали GTD — доска из шаблона GTD', B.calls.length === 1 && B.calls[0][1] === 'gtd' && JSON.stringify(B.cols) === '["Входящие","Следующие","Жду","Когда-нибудь","Готово"]', B);
  ok('«готово» помечена только последняя колонка', JSON.stringify(B.done) === '[false,false,false,false,true]', B.done);

  console.log('\n[C] доске — всё место');
  await page.evaluate(async ([s, now]) => {
    await (0, eval)('(' + s + ')')(); PL.nowOverride = now; PL.view = 'board'; PL.fCat = 'all'; PL.fDue = 'all'; PL.q = '';
    await plLoad(true); plPaint();
  }, [seed.toString(), NOW]);
  const S = await page.evaluate('(' + layout + ')()');
  ok('полосы счётчиков над доской нет', !S.strip, S);
  /* решение владельца: отдельной шапки нет — место задачам; панель (с переключателем вида) первой, доска сразу под ней */
  ok('панель — первой в разделе, доска — сразу под ней', S.tbTop === S.wrapTop && S.boardTop - S.tbBot <= 16, S);
  ok('колонки тянутся до низа окна — бросить задачу можно в любое место колонки', S.cols.length === 4 && S.cols.every(b => b >= S.ih - 40 && b <= S.ih), S);
  ok('просроченное не потерялось: «Мой день» с отметкой 2', S.over === '2' && /просрочено/i.test(S.overLbl), S);
  ok('и прокрутки нет — всё помещается в окно', S.scroll === 0, S);
  ok('список карточек доходит до низа колонки — пустой полосы под ним нет', S.gaps.every(g => g >= 0 && g <= 2), S.gaps);
  const SO = await page.evaluate(async (L) => {
    const inb = __plDB.cols.find(c => c.kind === 'inbox').id;
    for (let i = 0; i < 30; i++) __plDB.tasks.push({ id: 'x' + i, title: 'Дело ' + i, column_id: inb, pos: 9000 + i, subtasks: [], links: [], description: null, due_date: null, due_time: null,
      priority: null, difficulty: null, category_id: null, completed_at: null, created_at: '2026-12-01T10:00:00+05:00', column_since: '2026-12-01T10:00:00+05:00' });
    await plLoad(true); plPaint();
    const r = (0, eval)('(' + L + ')')(); const b = document.querySelector('.pl-col .pl-body'); r.inner = b.scrollHeight > b.clientHeight;
    __plDB.tasks = __plDB.tasks.filter(t => !/^x\d+$/.test(t.id)); await plLoad(true); plPaint(); return r;
  }, layout.toString());
  ok('30 дел во «Входящих» — колонка листается сама, до низа окна, страница не растёт',
    SO.inner && SO.scroll === 0 && SO.cols[0] >= SO.ih - 40 && SO.cols[0] <= SO.ih && SO.gaps[0] <= 2, SO);
  await page.setViewportSize({ width: 2400, height: 1000 }); await page.waitForTimeout(150);
  const SW = await page.evaluate(() => { const b = document.querySelector('.pl-board').getBoundingClientRect();
    const c = [...document.querySelectorAll('.pl-col')].map(e => e.getBoundingClientRect());
    return { right: Math.round(b.right - c[c.length - 1].right), w: c.map(r => Math.round(r.width)) }; });
  await page.setViewportSize({ width: 1000, height: 1000 }); await page.waitForTimeout(150);
  const SN = await page.evaluate(() => { const b = document.querySelector('.pl-board');
    return { scroll: b.scrollWidth > b.clientWidth, w: [...document.querySelectorAll('.pl-col')].map(e => Math.round(e.getBoundingClientRect().width)) }; });
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(150);
  ok('широкий экран (2400 px): колонки делят ширину поровну, справа пустоты нет',
    SW.w.length === 4 && SW.right >= 0 && SW.right <= 2 && Math.max(...SW.w) - Math.min(...SW.w) <= 1, SW);
  ok('узкий экран (1000 px): колонки не уже 280 px — доска едет вбок', SN.scroll && SN.w.every(x => x >= 280), SN);
  const ST = await page.evaluate(async (L) => { await plTimerStart('t2'); await new Promise(z => setTimeout(z, 100));
    const r = (0, eval)('(' + L + ')')(); r.bar = !!document.querySelector('.pl-tbar'); await plTimerStop(); return r; }, layout.toString());
  ok('идёт таймер — полоса над панелью, а колонки всё так же до низа и без прокрутки',
    ST.bar && ST.scroll === 0 && ST.cols.every(b => b >= ST.ih - 40 && b <= ST.ih), ST);

  /* Тема «Пульт» — только у Планёрки: акцент авокадо #B7D77A = rgb(183, 215, 122), на плашке акцента
     текст тёмный #0B0C0E = rgb(11, 12, 14); текст Onest, крупные цифры и заголовки Unbounded.
     Та же кнопка кабинета вне Планёрки остаётся бирюзовой #37E6C8 = rgb(55, 230, 200) и в Geist. */
  const AV = 'rgb(183, 215, 122)', INK = 'rgb(11, 12, 14)', TEAL = 'rgb(55, 230, 200)';
  const TH = await page.evaluate(async () => {
    const cs = (s, p) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[p] : null; };
    const probe = (host) => { const x = document.createElement('button'); x.className = 'btn-add'; host.appendChild(x);
      const g = getComputedStyle(x), r = { bg: g.backgroundColor, font: g.fontFamily }; x.remove(); return r; };
    const r = { out: probe(document.getElementById('app-ag')), in: probe(document.querySelector('.pl-wrap')) };
    const col = document.querySelector('.pl-col'), plain = getComputedStyle(col).borderTopColor;
    col.classList.add('wip-over'); r.wipOver = getComputedStyle(col).borderTopColor !== plain; col.classList.remove('wip-over');
    await plTimerStart('t2'); await new Promise(z => setTimeout(z, 100));
    Object.assign(r, { add: cs('.pl-tb .pl-new', 'backgroundColor'), bar: cs('.pl-tbar', 'backgroundColor'), clockC: cs('.pl-tbar .pl-tclock', 'color'),
      run: cs('.pl-card[data-tid="t2"]', 'borderTopColor'), text: cs('.pl-card .pl-ct', 'fontFamily'),
      ct: cs('.pl-col .pk-col-h .ct', 'fontFamily'), clock: cs('.pl-tbar .pl-tclock', 'fontFamily') });
    await plTimerStop();
    plSetView('day'); await new Promise(z => setTimeout(z, 100));
    r.dhead = cs('.pl-dhead', 'backgroundColor'); r.dpct = cs('.pl-dprog-p', 'fontFamily'); r.dpctC = cs('.pl-dprog-p', 'color');
    plSetView('stats'); await new Promise(z => setTimeout(z, 100));
    const k = [...document.querySelectorAll('.pl-kpi')];
    r.kpis = k.map(e => [e.querySelector('.pl-kpi-l').textContent, getComputedStyle(e).backgroundColor]);
    r.kpiv = cs('.pl-kpi-v', 'fontFamily'); r.kpivC = cs('.pl-kpi-v', 'color');
    plSetView('board'); await new Promise(z => setTimeout(z, 100));
    return r; });
  const OVB = async () => page.evaluate(() => getComputedStyle(document.querySelector('.pl-card[data-tid="t3"]')).borderTopColor);
  const ov0 = await OVB(); await page.hover('.pl-card[data-tid="t3"]'); await page.waitForTimeout(300); const ov1 = await OVB(); await page.mouse.move(0, 0);
  ok('вне Планёрки кнопка кабинета — прежняя: бирюзовая и в Geist', TH.out.bg === TEAL && /^"?Geist/.test(TH.out.font), TH.out);
  ok('та же кнопка внутри Планёрки — авокадо и в Onest', TH.in.bg === AV && /^"?Onest/.test(TH.in.font), TH.in);
  ok('в Планёрке акцент — авокадо: кнопка «Задача» и полоса идущего таймера', TH.add === AV && TH.bar === AV, TH);
  ok('карточка с идущим таймером обведена акцентом', TH.run === AV, TH.run);
  ok('текст Планёрки — Onest, крупные цифры (счётчик колонки, часы таймера) — Unbounded',
    /^"?Onest/.test(TH.text) && /^"?Unbounded/.test(TH.ct) && /^"?Unbounded/.test(TH.clock), TH);
  ok('«Мой день»: итог дня — плашка акцента, процент — Unbounded', TH.dhead === AV && /^"?Unbounded/.test(TH.dpct), TH);
  ok('«Статистика»: акцент — только у плитки «Сделано», цифры — Unbounded',
    TH.kpis.length === 5 && TH.kpis[0][0] === 'Сделано за период' && TH.kpis[0][1] === AV && TH.kpis.slice(1).every(x => x[1] !== AV) && /^"?Unbounded/.test(TH.kpiv), TH.kpis);
  ok('на плашке акцента текст тёмный: часы таймера, процент дня, число «Сделано»', TH.clockC === INK && TH.dpctC === INK && TH.kpivC === INK, TH);
  ok('колонка сверх лимита выделена рамкой', TH.wipOver, TH.wipOver);
  ok('просроченная карточка не теряет красную рамку при наведении', ov0 === ov1, [ov0, ov1]);

  /* Доска как в макете. «Сегодня» с лимитом 5: в ней t3, t4 → «02/5», «Лимит 5 — место ещё есть», полоска 2/5 = 40 %.
     «Входящие»: t1, t2 → «02», «Разберите — перетащите в работу». «В работе» пуста → «00», без подсказки.
     «Готово»: t5…t9 → «05»; сделаны с 04.12 00:00 по сейчас — t5, t7, t8 → «За 7 дней — 3».
     Приоритет словами: t4 «важно и срочно» → «Срочно и важно», t1 «важно» → «Важно». Серия — 9 и 10 декабря → «Серия 2 дня». */
  const BD = await page.evaluate(async () => {
    const col = __plDB.cols.find(c => c.name === 'Сегодня'); col.wip_limit = 5;
    __plDB.tasks.find(t => t.id === 't4').priority = 'urgent_important'; __plDB.tasks.find(t => t.id === 't1').priority = 'important';
    await plLoad(true); plPaint();
    const cols = [...document.querySelectorAll('.pl-col')].map(c => [c.querySelector('.pl-cname').textContent, c.querySelector('.pk-col-h .ct').textContent,
      (c.querySelector('.pl-chint') || {}).textContent || '', c.querySelector('.pl-cbar i') ? c.querySelector('.pl-cbar i').style.width : '']);
    const prio = id => (document.querySelector('.pl-card[data-tid="' + id + '"] .pl-prio') || {}).textContent || '';
    /* видимый текст шапки — без даты, периода, «Видите только вы» и названия раздела; видимого h1 в разделе нет */
    /* в каждом виде: нет шапки и видимого h1, нет серии; переключатель вида — в панели (доска), в карточке управления («Мой день»), в ряду плиток (статистика) */
    const look = () => ({ head: !!document.querySelector('.pl-head') || [...document.querySelectorAll('.pl-wrap h1')].some(h => h.offsetWidth > 1),
      streak: !!document.querySelector('.pl-streak'), tgCard: !!document.querySelector('#pl-tgcard'), newBtn: !!document.querySelector('.pl-tb .pl-new'),
      seg: document.querySelector('.pl-vsegm') ? (document.querySelector('.pl-vsegm').closest('.pl-tb.toolbar:not(.pl-tbc)') ? 'panel' : document.querySelector('.pl-vsegm').closest('.pl-dctl') ? 'card' : document.querySelector('.pl-vsegm').closest('.pl-kpi-ctl') ? 'kpis' : 'other') : null,
      tgIn: document.getElementById('pl-tg') ? (document.getElementById('pl-tg').closest('.pl-dctl') ? 'card' : document.getElementById('pl-tg').closest('.pl-tb') ? 'panel' : 'other') : null,
      period: !!document.querySelector('.pl-kpi-ctl .pl-psegm'),
      /* подпись активной вкладки читается: её цвет не совпадает с заливкой бегунка под ней */
      onRead: (() => { const on = document.querySelector('.pl-vsegm button.on'), bg = on && getComputedStyle(on).backgroundColor;   // заливка — у самой кнопки (бегунка нет)
        return !!on && bg !== 'rgba(0, 0, 0, 0)' && getComputedStyle(on).color !== bg; })() });
    const views = {}; for (const v of ['day', 'stats', 'board']) { plSetView(v); await new Promise(z => setTimeout(z, 600)); views[v] = look(); }   // бегунок встаёт после отрисовки; последней — доска
    const r = { cols, p4: prio('t4'), p1: prio('t1'), p2: prio('t2'), views,
      qbar: !!document.querySelector('.pl-tb .pl-qbar #pl-qadd'), qInCol: !!document.querySelector('.pl-col #pl-qadd') };
    col.wip_limit = null; __plDB.tasks.find(t => t.id === 't4').priority = null; __plDB.tasks.find(t => t.id === 't1').priority = null;
    await plLoad(true); plPaint(); return r; });
  ok('колонки: крупный счёт двумя цифрами, подсказка, полоска лимита — по числам выше',
    JSON.stringify(BD.cols) === JSON.stringify([['Входящие', '02', 'Разберите — перетащите в работу', ''], ['Сегодня', '02/5', 'Лимит 5 — место ещё есть', '40%'], ['В работе', '00', '', ''], ['Готово', '05', 'За 7 дней — 3', '']]), BD.cols);
  ok('приоритет на карточке — словами: «Срочно и важно», «Важно»; без приоритета — ничего', BD.p4 === 'Срочно и важно' && BD.p1 === 'Важно' && BD.p2 === '', BD);
  /* решение владельца: верх — компактный, всё место задачам */
  const V3 = BD.views;
  ok('доска: шапки и серии нет; в одной панели — запись, значки, «+ Задача» и переключатель вида', !V3.board.head && !V3.board.streak && V3.board.seg === 'panel' && V3.board.newBtn && V3.board.tgIn === 'panel', V3.board);
  ok('«Мой день»: карточки Telegram нет — значок в карточке управления рядом с переключателем вида; «+ Задача» нет', !V3.day.head && !V3.day.tgCard && V3.day.seg === 'card' && V3.day.tgIn === 'card' && !V3.day.newBtn && !V3.day.streak, V3.day);
  ok('«Статистика»: переключатели вида и периода — в ряду плиток, без отдельной шапки', !V3.stats.head && V3.stats.seg === 'kpis' && V3.stats.period, V3.stats);
  ok('во всех видах подпись активной вкладки читается — не того же цвета, что бегунок', V3.board.onRead && V3.day.onRead && V3.stats.onRead, V3);
  ok('быстрая запись — широкой строкой в панели над доской, а не в колонке', BD.qbar && !BD.qInCol, BD);
  const SQ = await page.evaluate(async () => { const r = { before: !!document.getElementById('pl-q') };
    document.querySelector('.pl-tb .pl-ibtn[aria-label="Поиск по задачам"]').click(); await new Promise(z => setTimeout(z, 50));
    const q = document.getElementById('pl-q'); r.open = !!q; r.focus = document.activeElement === q;
    plResetFilters(); await new Promise(z => setTimeout(z, 50)); r.closed = !document.getElementById('pl-q'); return r; });
  ok('поиск — значком: нажали — поле открылось и в фокусе; «Сбросить» сворачивает обратно', !SQ.before && SQ.open && SQ.focus && SQ.closed, SQ);
  const SX = await page.evaluate(async () => { const open = () => { document.querySelector('.pl-tb .pl-ibtn[aria-label="Поиск по задачам"]').click(); };
    open(); await new Promise(z => setTimeout(z, 50)); plSetQ('мам'); await new Promise(z => setTimeout(z, 200));
    const r = { narrowed: document.querySelectorAll('.pl-card').length };
    document.querySelector('.pl-search .pl-qx').click(); await new Promise(z => setTimeout(z, 50));
    r.xClosed = !document.getElementById('pl-q') && PL.q === ''; r.back = document.querySelectorAll('.pl-card').length;
    open(); await new Promise(z => setTimeout(z, 50)); const q = document.getElementById('pl-q'); q.value = 'шкаф'; q.dispatchEvent(new Event('input'));
    q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise(z => setTimeout(z, 50));
    r.escClosed = !document.getElementById('pl-q') && PL.q === ''; return r; });
  /* «мам» есть только в t1 «Позвонить маме» → на доске 1 карточка; без поиска — 8 (t9 свёрнута) */
  ok('поиск закрывается крестиком и Esc — и очищается: доска снова целиком', SX.narrowed === 1 && SX.xClosed && SX.back === 8 && SX.escClosed, SX);
  /* Фильтры — значком, как соседние кнопки панели; у полей ввода одна подсветка — рамка вокруг поля, без второй обводки внутри или снаружи */
  const FX = await page.evaluate(async () => {
    const f = document.querySelector('.pl-tb .tb-fbtn'), ib = document.querySelector('.pl-tb .pl-ibtn'), lbl = f.querySelector('.lbl');
    const r = { lblShown: !!lbl && getComputedStyle(lbl).display !== 'none', fw: Math.round(f.getBoundingClientRect().width), iw: Math.round(ib.getBoundingClientRect().width), name: f.getAttribute('aria-label') };
    const ring = (inp, wrap) => { inp.focus(); [inp, wrap].forEach(e => e && e.getAnimations().forEach(a => a.finish()));          // плавные переходы — сразу к концу
      const gi = getComputedStyle(inp), gw = wrap ? getComputedStyle(wrap) : null;
      return { inOutline: gi.outlineStyle, inShadow: gi.boxShadow, wrapOutline: gw ? gw.outlineStyle : null, wrapBorder: gw ? gw.borderTopColor : null, inBorder: gi.borderTopColor }; };
    r.q = ring(document.getElementById('pl-qadd'), document.querySelector('.pl-qbar'));
    document.querySelector('.pl-tb .pl-ibtn[aria-label="Поиск по задачам"]').click(); await new Promise(z => setTimeout(z, 50));
    r.s = ring(document.getElementById('pl-q'), document.querySelector('.pl-search')); r.sBorder = r.s.inBorder;
    plResetFilters(); plSetView('day'); await new Promise(z => setTimeout(z, 400));
    r.d = ring(document.getElementById('pl-dadd'), null); r.dFocused = document.activeElement && document.activeElement.id === 'pl-dadd'; r.dBorder = r.d.inBorder;
    document.activeElement.blur(); plSetView('board'); await new Promise(z => setTimeout(z, 100)); return r; });
  ok('«Фильтры» — кнопка-значок без текста, той же ширины, что соседние; имя для диктора — «Фильтры»', !FX.lblShown && FX.fw === FX.iw && FX.name === 'Фильтры', FX);
  const FN = await page.evaluate(async () => { plSetDue('overdue'); await new Promise(z => setTimeout(z, 50)); const f = document.querySelector('.pl-tb .tb-fbtn');
    const r = { name: f.getAttribute('aria-label'), badge: (f.querySelector('i') || {}).textContent }; plResetFilters(); return r; });
  ok('включён один фильтр — кружок «1» на значке, диктор слышит «Фильтры, включено: 1»', FN.badge === '1' && FN.name === 'Фильтры, включено: 1', FN);
  ok('быстрая запись в фокусе: подсвечена только рамка строки, у самого поля обводки нет', FX.q.inOutline === 'none' && FX.q.inShadow === 'none' && FX.q.wrapOutline === 'none' && FX.q.wrapBorder === AV, FX.q);
  ok('поиск в фокусе: одна рамка у поля (авокадо), без второй обводки снаружи', FX.s.inOutline === 'none' && FX.s.inShadow === 'none' && FX.s.wrapOutline === 'none' && FX.s.wrapBorder === AV, FX);
  ok('«Добавить в план» в фокусе: рамка авокадо, без отдельной обводки', FX.dFocused && FX.d.inOutline === 'none' && FX.dBorder === AV, FX);
  /* поиск на доске: той же высоты, что кнопки панели; × по центру и с равным отступом; ничего не сдвигается */
  const BS = await page.evaluate(async () => { plSearchOpen(); await new Promise(z => setTimeout(z, 150)); const r = x => x.getBoundingClientRect();
    const w = document.querySelector('.pl-tb .pl-search'), x = w.querySelector('.pl-qx'), ib = document.querySelector('.pl-tb .pl-ibtn'), W = r(w), X = r(x);
    const o = { h: Math.round(W.height), ih: Math.round(r(ib).height), top: Math.abs(W.top - r(ib).top) <= 1, mid: Math.abs((X.top + X.bottom) / 2 - (W.top + W.bottom) / 2) <= 1,
      sym: Math.abs((W.right - X.right) - (X.top - W.top)) <= 1.5, xT: getComputedStyle(x).transform };
    plSearchClose(); await new Promise(z => setTimeout(z, 100)); return o; });
  ok('поиск на доске: высотой с кнопки панели и на одной линии с ними, × по центру, отступ справа = сверху', BS.h === BS.ih && BS.top && BS.mid && BS.sym && BS.xT === 'none', BS);
  /* переключатели: кнопки внутри своей рамки во всех видах; бегунка нет — заливка у выбранной кнопки;
     при выборе анимируется только выбранная кнопка, при обычной перерисовке — ничего */
  await page.emulateMedia({ reducedMotion: 'no-preference' });                    // эта проверка — про анимацию
  const SW2 = await page.evaluate(async () => { const r = x => x.getBoundingClientRect(), out = {};
    const inside = () => [...document.querySelectorAll('.pl-wrap .segm')].every(s => { const S = r(s); return [...s.querySelectorAll('button')].every(b => { const B = r(b); return B.top >= S.top - 0.5 && B.bottom <= S.bottom + 0.5 && B.left >= S.left - 0.5 && B.right <= S.right + 0.5; }); });
    const anim = () => [...document.querySelectorAll('.pl-wrap .segm button, .pl-wrap .segm .segm-thumb')].filter(e => e.getAnimations().some(a => a.playState === 'running')).map(e => e.textContent.trim() || 'thumb');
    const thumbs = () => [...document.querySelectorAll('.pl-wrap .segm-thumb')].filter(t => getComputedStyle(t).display !== 'none' && t.getBoundingClientRect().width > 0).length;
    for (const v of ['board', 'day', 'stats']) { plSetView(v); await new Promise(z => setTimeout(z, 700)); out[v] = { inside: inside(), thumbs: thumbs() }; }
    plSetPeriod(30); await new Promise(z => requestAnimationFrame(() => requestAnimationFrame(z))); out.period = anim();
    await new Promise(z => setTimeout(z, 700)); plPaint(); await new Promise(z => requestAnimationFrame(() => requestAnimationFrame(z))); out.repaint = anim();
    plSetView('board'); await new Promise(z => requestAnimationFrame(() => requestAnimationFrame(z))); out.view = anim();
    await new Promise(z => setTimeout(z, 700)); plSetPeriod(7); return out; });
  /* телефон и ноутбук: на доске кнопки вида — внутри рамки; открытый поиск не делает панель выше (поле тянется по ряду) */
  const MB = {};
  for (const w of [390, 768, 820, 1100, 1366]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200);
    MB[w] = await page.evaluate(async () => { plSetView('board'); await new Promise(z => setTimeout(z, 150)); const r = x => x.getBoundingClientRect();
      const s = document.querySelector('.pl-tb .pl-vsegm'), S = r(s), tb = () => Math.round(r(document.querySelector('.pl-tb')).height);
      const inside = [...s.querySelectorAll('button')].every(b => { const B = r(b); return B.top >= S.top - 0.5 && B.bottom <= S.bottom + 0.5; });
      const qw = () => Math.round(r(document.getElementById('pl-qadd')).width);
      const h0 = tb(), q0 = qw(); plSearchOpen(); await new Promise(z => setTimeout(z, 150)); const h1 = tb(), q1 = qw(), sw = Math.round(r(document.querySelector('.pl-tb .pl-search')).width); plSearchClose(); await new Promise(z => setTimeout(z, 100));
      return { inside, h0, h1, sw, q0, q1 }; }); }
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(200);
  ok('доска на 390–1366: кнопки вида внутри рамки; поиск открыли — панель не выше, поле поиска не сжато, быстрая запись не уже 120 px (1100, 1366)', [390, 768, 820, 1100, 1366].every(w => MB[w].inside && MB[w].h1 <= MB[w].h0) && MB[390].sw >= 200 && MB[1366].sw >= 180
    && MB[1100].q1 >= 120 && MB[1366].q1 >= 120, MB);
  ok('переключатели во всех видах: кнопки внутри своей рамки, бегунка нет', ['board', 'day', 'stats'].every(v => SW2[v].inside && SW2[v].thumbs === 0), SW2);
  ok('выбрали «30 дн» — анимируется только она; перерисовка без выбора — ничего; выбрали «Доска» — только она',
    JSON.stringify(SW2.period) === '["30 дн"]' && SW2.repaint.length === 0 && JSON.stringify(SW2.view) === '["Доска"]', SW2);
  const C0 = await page.evaluate(() => ({ over: [...document.querySelectorAll('.pl-card.over')].map(c => c.dataset.tid).sort(),
    done: [...document.querySelectorAll('.pl-card.done')].map(c => c.dataset.tid).sort(),
    hidden: (document.querySelector('.pl-old .pl-old-t') || {}).textContent || '' }));   // строка под сделанными — как в макете «Автоматизация по времени»
  ok('просроченные карточки помечены: t3 и t4', JSON.stringify(C0.over) === '["t3","t4"]', C0.over);
  /* t9 сделана 25.11; «за 14 дней» — сегодня и 13 до него, с 27.11 → скрыта одна */
  ok('сделанные зачёркнуты; сделанное раньше 14 дней свёрнуто — «1 сделанная раньше 27 ноября скрыта»', JSON.stringify(C0.done) === '["t5","t6","t7","t8"]' && C0.hidden === '1 сделанная раньше 27 ноября скрыта', C0);

  console.log('\n[D] фильтры и поиск');
  const D = await page.evaluate(async () => {
    const vis = () => [...document.querySelectorAll('.pl-card')].map(c => c.dataset.tid).sort().join(',');
    const r = {};
    const k = __plDB.cats.find(c => c.name === 'Карьера').id;
    plSetCat(k); r.cat = vis(); plSetCat('_none'); r.none = vis(); plSetCat('all');
    plSetDue('overdue'); r.over = vis(); plSetDue('today'); r.today = vis(); plSetDue('week'); r.week = vis(); plSetDue('nodate'); r.nodate = vis(); plSetDue('all');
    plSetQ('ЗИМНИЕ'); await new Promise(z => setTimeout(z, 200)); r.q = vis(); plResetFilters(); r.reset = vis();
    return r;
  });
  ok('фильтр по сфере «Карьера» — t4, t5, t7', D.cat === 't4,t5,t7', D.cat);
  ok('«Без сферы» — t2 (t9 свёрнута как давно сделанная)', D.none === 't2', D.none);
  ok('«Просрочено» — t3, t4', D.over === 't3,t4', D.over);
  ok('«Сегодня» — открытые со сроком сегодня: t1, t4', D.today === 't1,t4', D.today);
  ok('«Ближайшие 7 дней» — открытые со сроком с сегодня по 16.12; просроченные — не здесь: t1, t4', D.week === 't1,t4', D.week);
  ok('«Без срока» — t2, t6 (t9 свёрнута)', D.nodate === 't2,t6', D.nodate);
  ok('поиск находит слово из описания без учёта регистра', D.q === 't2', D.q);
  ok('«Сбросить» возвращает всё', D.reset === 't1,t2,t3,t4,t5,t6,t7,t8', D.reset);

  console.log('\n[E] быстрая запись во «Входящие»');
  await page.evaluate(() => { __plCalls.length = 0; window.__toasts = []; });
  await page.fill('#pl-qadd', '   ');
  await page.press('#pl-qadd', 'Enter');
  await page.fill('#pl-qadd', 'Купить хлеб');
  await page.press('#pl-qadd', 'Enter');
  await page.waitForTimeout(150);
  await page.fill('#pl-qadd', 'Забрать посылку');
  await page.press('#pl-qadd', 'Enter');
  await page.waitForTimeout(200);
  const E = await page.evaluate(() => {
    const adds = __plCalls.filter(c => c[0] === 'addTask').map(c => c[1]);
    const inbox = __plDB.cols.find(c => c.kind === 'inbox').id;
    return { adds, inbox, order: [...document.querySelectorAll('.pl-col')][0].querySelectorAll('.pl-card .pl-ct')[0].textContent,
      second: [...document.querySelectorAll('.pl-col')][0].querySelectorAll('.pl-card .pl-ct')[1].textContent,
      focus: document.activeElement && document.activeElement.id, val: document.getElementById('pl-qadd').value };
  });
  ok('пустая строка задачу не создаёт, две записи — две задачи во «Входящих»', E.adds.length === 2 && E.adds.every(a => a.column_id === E.inbox), E.adds);
  ok('новое — сверху: последняя запись первой', E.order === 'Забрать посылку' && E.second === 'Купить хлеб', E);
  ok('поле очищено и курсор остался в нём — можно писать дальше', E.focus === 'pl-qadd' && E.val === '', E);

  console.log('\n[F] перенос между колонками');
  const F = await page.evaluate(async () => {
    const C = n => __plDB.cols.find(c => c.name === n).id;
    const r = {};
    await plMoveTask('t1', C('Готово'), 't5', 't6');
    const t1 = __plDB.tasks.find(t => t.id === 't1');
    r.pos = t1.pos; r.done = !!t1.completed_at; r.card = !!document.querySelector('.pl-card.done[data-tid="t1"]');
    const segn = () => ((document.querySelector('.pl-vsegm .pl-segn') || {}).textContent || '').trim();
    await plMoveTask('t3', C('Готово'), null, null); r.overDone = segn();
    await plMoveTask('t3', C('Сегодня'), null, 't4'); r.overBack = segn();
    await plMoveTask('t1', C('Сегодня'), null, null);
    r.back = __plDB.tasks.find(t => t.id === 't1').completed_at;
    r.order = [...document.querySelectorAll('.pl-col')].find(c => c.querySelector('.pl-cname').textContent === 'Сегодня')
      ? [...[...document.querySelectorAll('.pl-col')].find(c => c.querySelector('.pl-cname').textContent === 'Сегодня').querySelectorAll('.pl-card')].map(c => c.dataset.tid).join(',') : '';
    return r;
  });
  ok('между двумя сделанными — позиция посередине (0 и 1024 → 512)', F.pos === 512, F);
  ok('в «Готово» — задача сделана (дату ставит база), карточка зачёркнута', F.done && F.card, F);
  ok('просроченная t3 сделана — на «Мой день» просрочено 1 (осталась t4), вернули — снова 2',
    /^,?\s*просрочено\s*1$/.test(F.overDone) && /^,?\s*просрочено\s*2$/.test(F.overBack), F);
  ok('вернули в «Сегодня» — снова не сделана, встала первой', F.back === null && F.order === 't1,t3,t4', F);
  /* настоящее перетаскивание мышью */
  const drop = await page.evaluate(() => { const col = [...document.querySelectorAll('.pl-col')].find(c => c.querySelector('.pl-cname').textContent === 'В работе'); return col.dataset.col; });
  await page.dragAndDrop('.pl-card[data-tid="t2"]', '.pl-col[data-col="' + drop + '"] .pl-body');
  await page.waitForTimeout(300);
  const F2 = await page.evaluate((d) => ({ col: __plDB.tasks.find(t => t.id === 't2').column_id === d, ins: document.querySelectorAll('.pl-ins').length,
    vis: !!document.querySelector('.pl-col[data-col="' + d + '"] .pl-card[data-tid="t2"]') }), drop);
  ok('перетаскивание мышью переносит карточку в другую колонку', F2.col && F2.vis && F2.ins === 0, F2);
  const F3 = await page.evaluate(async () => {
    window.__toasts = [];
    const c = __plDB.cols.find(x => x.name === 'Сегодня'); c.wip_limit = 2; await plLoad(true);
    await plMoveTask('t2', c.id, null, null);
    return { t: window.__toasts.slice(), over: !!document.querySelector('.pl-col.wip-over[data-col="' + c.id + '"]') };
  });
  ok('сверх лимита колонки — предупреждение и красная колонка, но перенос не запрещён', F3.over && F3.t.some(t => /сверх лимита/.test(t)), F3);

  console.log('\n[G] новая задача через окно');
  await page.evaluate(() => { __plCalls.length = 0; window.__toasts = []; plTaskOpen(null); });
  await page.waitForTimeout(150);
  const G0 = await page.evaluate(async () => {
    const r = {};
    plTaskSave(); await new Promise(z => setTimeout(z, 50)); r.empty = window.__toasts.slice(); r.calls1 = __plCalls.length;
    document.getElementById('pl-ttl').value = 'Подарок маме';
    document.getElementById('pl-time').value = '09:30';
    window.__toasts = []; plTaskSave(); await new Promise(z => setTimeout(z, 50)); r.time = window.__toasts.slice(); r.calls2 = __plCalls.length;
    return r;
  });
  ok('без названия задача не создаётся — подсказка', G0.calls1 === 0 && G0.empty.some(t => /Напишите/.test(t)), G0);
  ok('время без даты — подсказка «нужна дата»', G0.calls2 === 0 && G0.time.some(t => /нужна дата/.test(t)), G0);
  await page.fill('#pl-lurl', 'javascript:alert(1)');
  await page.click('.pl-ladd .btn-ghost');
  await page.fill('#pl-lname', 'Магазин');
  await page.fill('#pl-lurl', 'example.com/flowers');
  await page.click('.pl-ladd .btn-ghost');
  await page.fill('#pd2-subnew', 'Выбрать цветы');
  await page.press('#pd2-subnew', 'Enter');
  await page.click('#tdesc-ed');
  await page.keyboard.type('Любимые — тюльпаны');
  const G = await page.evaluate(async () => {
    const C = n => __plDB.cols.find(c => c.name === n), G_ = n => __plDB.cats.find(c => c.name === n);
    const today = C('Сегодня');
    const o1 = [...document.querySelectorAll('#seldd-pl-col .dd-opt')].find(x => x.dataset.v === today.id); selPick('pl-col', o1.dataset.v, o1.dataset.l, o1);
    const fam = G_('Семья'); const o2 = [...document.querySelectorAll('#seldd-pl-cat .dd-opt')].find(x => x.dataset.v === fam.id); selPick('pl-cat', o2.dataset.v, o2.dataset.l, o2);
    document.getElementById('pl-date').value = '2026-12-12'; document.getElementById('pl-time').value = '09:30';
    _qtDiffPick('pl-diff', 'hard'); _qtEisenPick('pl-prio', 'urgent');
    const first = plColTasks(today.id)[0];
    window.__toasts = [];
    await plTaskSave(); await new Promise(z => setTimeout(z, 50));
    const add = __plCalls.filter(c => c[0] === 'addTask').map(c => c[1])[0];
    return { add, firstPos: first.pos, today: today.id, fam: fam.id, toasts: window.__toasts.slice(), open: !!document.getElementById('pl-ttl'),
      card: (() => { const c = [...document.querySelectorAll('.pl-card')].find(x => x.querySelector('.pl-ct').textContent === 'Подарок маме'); return c ? c.textContent : null; })() };
  });
  ok('задача уходит в базу со всеми полями окна',
    G.add && G.add.title === 'Подарок маме' && G.add.column_id === G.today && G.add.category_id === G.fam && G.add.due_date === '2026-12-12' && G.add.due_time === '09:30'
    && G.add.difficulty === 'hard' && G.add.priority === 'urgent', G.add);
  ok('подзадача и ссылка — тоже; «example.com» стал https://', G.add && G.add.subtasks.length === 1 && G.add.subtasks[0].title === 'Выбрать цветы' && G.add.subtasks[0].done === false
    && JSON.stringify(G.add.links) === JSON.stringify([{ name: 'Магазин', url: 'https://example.com/flowers' }]), G.add && { s: G.add.subtasks, l: G.add.links });
  ok('описание — из редактора досье', G.add && G.add.description === '<p>Любимые — тюльпаны</p>', G.add && G.add.description);
  ok('новая задача — первой в колонке (позиция на 1024 меньше первой)', G.add && G.add.pos === G.firstPos - 1024, G.add && [G.add.pos, G.firstPos]);
  ok('окно закрылось, карточка на доске со сферой, сроком и подзадачами', !G.open && G.card && /Семья/.test(G.card) && /12 дек · 09:30/.test(G.card) && /0\/1/.test(G.card), G.card);
  const GJ = await page.evaluate(async () => { plTaskOpen(null); await new Promise(z => setTimeout(z, 80)); window.__toasts = [];
    document.getElementById('pl-lurl').value = 'javascript:alert(1)'; plLinkAdd(); const r = { t: window.__toasts.slice(), n: _plLinks.length }; pd2Close(); return r; });
  ok('ссылка javascript: в задачу не попадает — подсказка', GJ.n === 0 && GJ.t.some(t => /https/.test(t)), GJ);

  console.log('\n[H] правка задачи');
  const H = await page.evaluate(async () => {
    const r = {};
    __plCalls.length = 0;
    plTaskOpen('t3'); await new Promise(z => setTimeout(z, 100)); await plTaskSave(); await new Promise(z => setTimeout(z, 30));
    r.noop = __plCalls.filter(c => c[0] === 'updTask').length;
    plTaskOpen('t3'); await new Promise(z => setTimeout(z, 100));
    document.getElementById('pl-ttl').value = 'Сдать анализы крови'; await plTaskSave(); await new Promise(z => setTimeout(z, 30));
    r.title = __plCalls.filter(c => c[0] === 'updTask').map(c => c[2]);
    __plCalls.length = 0;
    plTaskOpen('t3'); await new Promise(z => setTimeout(z, 100));
    const w = __plDB.cols.find(c => c.name === 'В работе'); const o = [...document.querySelectorAll('#seldd-pl-col .dd-opt')].find(x => x.dataset.v === w.id); selPick('pl-col', o.dataset.v, o.dataset.l, o);
    await plTaskSave(); await new Promise(z => setTimeout(z, 30));
    r.move = __plCalls.filter(c => c[0] === 'updTask').map(c => Object.keys(c[2]).sort().join(','));
    r.inW = __plDB.tasks.find(t => t.id === 't3').column_id === w.id;
    /* удаление — вторым нажатием */
    __plCalls.length = 0;
    plTaskOpen('t3'); await new Promise(z => setTimeout(z, 100));
    plTaskDel(); r.afterOne = __plCalls.filter(c => c[0] === 'delTask').length; r.btn = document.getElementById('pl-del').textContent;
    await plTaskDel(); await new Promise(z => setTimeout(z, 30));
    r.afterTwo = __plCalls.filter(c => c[0] === 'delTask').length; r.gone = !document.querySelector('.pl-card[data-tid="t3"]');
    return r;
  });
  ok('сохранили без изменений — в базу ничего не ушло', H.noop === 0, H);
  ok('поменяли только название — уходит только название', JSON.stringify(H.title) === JSON.stringify([{ title: 'Сдать анализы крови' }]), H.title);
  ok('поменяли колонку — уходят колонка и место в ней', JSON.stringify(H.move) === '["column_id,pos"]' && H.inW, H);
  ok('удаление — только со второго нажатия', H.afterOne === 0 && /навсегда/.test(H.btn) && H.afterTwo === 1 && H.gone, H);

  console.log('\n[I] колонки');
  const I = await page.evaluate(async () => {
    const r = {};
    plColsOpen(); await new Promise(z => setTimeout(z, 50));
    const rows = () => [...document.querySelectorAll('#pl-set .pl-srow')];
    const inbox = rows()[0];
    r.inboxLocked = inbox.querySelector('.pl-sname').disabled && !inbox.querySelector('button.pl-sdel') && !inbox.querySelector('.pl-sdone input');
    __plCalls.length = 0;
    document.getElementById('pl-newcol').value = 'Жду ответа'; await plColAdd();
    r.add = __plCalls.filter(c => c[0] === 'addCol').map(c => c[1].name);
    r.names = rows().map(x => x.querySelector('.pl-sname').value);
    const id = __plDB.cols.find(c => c.name === 'Жду ответа').id;
    window.__toasts = []; await plColSet(id, 'name', '   '); r.emptyName = window.__toasts.slice(); r.kept = __plDB.cols.find(c => c.id === id).name;
    await plColMove(id, -1); r.reorder = __plCalls.filter(c => c[0] === 'reorderCols').map(c => c[1].map(x => __plDB.cols.find(cc => cc.id === x).name));
    r.board = [...document.querySelectorAll('.pl-col .pl-cname')].map(e => e.textContent);
    /* удаление колонки с задачами */
    const today = __plDB.cols.find(c => c.name === 'Сегодня');
    plColDelAsk(today.id); r.defTarget = document.getElementById('pl-deltgt').value === __plDB.cols.find(c => c.kind === 'inbox').id;
    const done = __plDB.cols.find(c => c.name === 'Готово');
    const before = __plCalls.filter(c => c[0] === 'addCol').length; await plColAdd(); r.emptyAdd = __plCalls.filter(c => c[0] === 'addCol').length === before;   // пустое поле — колонки нет
    document.getElementById('pl-newcol').value = 'Архив'; await plColAdd();
    const arch = __plDB.cols.find(c => c.name === 'Архив'); await plColSet(arch.id, 'is_done', true);
    plColDelAsk(done.id); r.doneTarget = document.getElementById('pl-deltgt').value === arch.id; r.hint = /перестанут считаться/.test(document.getElementById('pl-delask').textContent);
    const nDone = __plDB.tasks.filter(t => t.column_id === done.id).length;
    await plColDel(done.id);
    r.moved = __plDB.tasks.filter(t => t.column_id === arch.id).length === nDone && __plDB.tasks.filter(t => t.column_id === arch.id).every(t => t.completed_at);
    pd2Close();
    return r;
  });
  ok('«Входящие» не переименовать, не удалить и не сделать «готово»', I.inboxLocked, I);
  ok('без названия колонка не добавляется', I.emptyAdd, I);
  ok('новая колонка добавляется в конец', JSON.stringify(I.add) === '["Жду ответа"]' && I.names[I.names.length - 1] === 'Жду ответа', I);
  ok('пустое название не сохраняется', I.emptyName.some(t => /название/.test(t)) && I.kept === 'Жду ответа', I);
  ok('«выше» меняет порядок одним запросом, «Входящие» остаются первыми', I.reorder.length === 1 && I.reorder[0][0] === 'Входящие' && I.board.indexOf('Жду ответа') === I.board.length - 2, I);
  ok('удаляя обычную колонку, задачи по умолчанию — во «Входящие»', I.defTarget, I);
  ok('удаляя «Готово», по умолчанию — в другую «готовую», с предупреждением', I.doneTarget && I.hint, I);
  ok('после удаления сделанные задачи в «Архиве» и по-прежнему сделаны', I.moved, I);

  console.log('\n[J] сферы');
  const J = await page.evaluate(async () => {
    const r = {};
    plCatsOpen(); await new Promise(z => setTimeout(z, 50));
    window.__toasts = []; document.getElementById('pl-newcat').value = 'семья'; await plCatAdd(); r.dup = window.__toasts.slice();
    document.getElementById('pl-newcat-e').value = 'i:music'; document.getElementById('pl-newcat').value = 'Музыка'; await plCatAdd();
    r.added = __plDB.cats.find(c => c.name === 'Музыка');
    const k = __plDB.cats.find(c => c.name === 'Карьера');
    PL.fCat = k.id;
    await plCatSet(k.id, 'archived_at', 1);
    r.filterReset = PL.fCat === 'all';
    pd2Close(); plTaskOpen(null); await new Promise(z => setTimeout(z, 80));
    r.newOpts = [...document.querySelectorAll('#seldd-pl-cat .dd-opt')].map(o => o.dataset.l);
    pd2Close(); plTaskOpen('t4'); await new Promise(z => setTimeout(z, 80));
    r.oldOpt = [...document.querySelectorAll('#seldd-pl-cat .dd-opt')].map(o => o.dataset.l).find(l => /Карьера/.test(l));
    r.oldCur = document.getElementById('pl-cat').value === k.id;
    pd2Close();
    const z = __plDB.cats.find(c => c.name === 'Здоровье');
    plCatsOpen(); await new Promise(q => setTimeout(q, 50));
    const nz = __plDB.tasks.filter(t => t.category_id === z.id).length;
    [...document.querySelectorAll('#pl-set .pl-catrow')].find(x => x.querySelector('.pl-sname').value === 'Здоровье').querySelector('.pl-sdel').click();
    r.ask = (document.getElementById('pl-delask') || {}).textContent || ''; r.nz = nz; r.still = !!__plDB.cats.find(c => c.id === z.id);
    document.querySelector('#pl-delask .pl-danger').click(); await new Promise(q => setTimeout(q, 50));
    r.deleted = !__plDB.cats.find(c => c.id === z.id) && __plDB.tasks.every(t => t.category_id !== z.id);
    pd2Close();
    return r;
  });
  ok('сферу-двойника (без учёта регистра) не завести — понятная подсказка', J.dup.some(t => /уже есть/.test(t)), J.dup);
  ok('новая сфера — со значком из набора (ключ «i:music») и цветом из палитры', J.added && J.added.emoji === 'i:music' && /^#[0-9A-F]{6}$/i.test(J.added.color), J.added);
  ok('сфера ушла в архив — выбранный по ней фильтр сброшен', J.filterReset, J);
  ok('в новой задаче архивной сферы нет', !J.newOpts.some(l => /Карьера/.test(l)), J.newOpts);
  ok('у старой задачи она осталась, с пометкой «в архиве»', J.oldCur && /в архиве/.test(J.oldOpt || ''), J);
  ok('удаление сферы — через подтверждение, где видно, сколько задач останется без сферы',
    J.still && J.nz === 1 && /1 задача останется без сферы/.test(J.ask) && J.deleted, J);

  console.log('\n[J2] окна «Сферы» и «Колонки»: значки, цвет, порядок перетаскиванием');
  /* после [J]: Карьера — в архиве, Здоровье — удалена, добавлена Музыка (i:music).
     Активные по порядку: Семья, Финансы, Учёба, Отдых, Музыка. */
  await page.evaluate(async () => { plCatsOpen(); await new Promise(z => setTimeout(z, 50)); });
  const act = () => page.evaluate(() => [...document.querySelectorAll('#pl-set > .pl-slist .pl-catrow .pl-sname')].map(x => x.value));
  const J2a = await page.evaluate(async () => {
    const r = {}, row = n => [...document.querySelectorAll('#pl-set > .pl-slist .pl-catrow')].find(x => x.querySelector('.pl-sname').value === n);
    r.arch = (document.querySelector('#pl-set .pl-sarh summary') || {}).textContent;
    r.tiles = ['Семья', 'Музыка', 'Финансы'].map(n => !!row(n).querySelector('.pl-stile svg'));
    row('Семья').querySelector('.pl-stile').click(); await new Promise(z => setTimeout(z, 30));
    const pick = row('Семья').querySelector('.pl-spick');
    r.pick = pick ? [pick.querySelectorAll('.pl-spk-g')[0].children.length, pick.querySelectorAll('.pl-spk-g')[1].children.length] : null;
    const sz = s => { const b = row('Семья').querySelector(s).getBoundingClientRect(); return Math.round(b.width) + 'x' + Math.round(b.height); };
    r.sizes = ['.pl-stile', '.pl-sdot', '.pl-sarch', '.pl-sdel'].map(sz).concat([Math.round(row('Семья').querySelector('.pl-sn').getBoundingClientRect().height),
      Math.round(pick.querySelector('.pl-spk').getBoundingClientRect().height), Math.round(pick.querySelector('.pl-swb').getBoundingClientRect().height)]);
    __plCalls.length = 0;
    pick.querySelector('.pl-spk[aria-label="Дом"]').click(); await new Promise(z => setTimeout(z, 30));
    row('Семья').querySelector('.pl-spick .pl-swb[aria-label="Цвет #6AA9FF"]').click(); await new Promise(z => setTimeout(z, 30));
    r.calls = __plCalls.filter(c => c[0] === 'updCat').map(c => c[2]);
    r.stillOpen = !!row('Семья').querySelector('.pl-spick') && row('Семья').querySelector('.pl-spk[aria-label="Дом"]').getAttribute('aria-pressed');
    row('Семья').querySelector('.pl-stile').click(); await new Promise(z => setTimeout(z, 30));
    r.closed = !document.querySelector('#pl-set .pl-spick');
    __plCalls.length = 0;
    return r;
  });
  ok('в строке сферы — SVG-значок: прежний эмодзи 👨‍👩‍👧 → «Семья», «i:music», 💰 → «Деньги»', JSON.stringify(J2a.tiles) === '[true,true,true]', J2a.tiles);
  ok('архив свёрнут под строкой «В архиве · 1»', J2a.arch === 'В архиве · 1', J2a.arch);
  ok('панель под строкой: 13 значков (12 + «без значка») и 8 цветов', JSON.stringify(J2a.pick) === '[13,8]', J2a.pick);
  ok('кнопки строки и плитки панели — все 44 px', JSON.stringify(J2a.sizes) === JSON.stringify(['44x44', '44x44', '44x44', '44x44', 44, 44, 44]), J2a.sizes);
  ok('значок «Дом» уходит ключом «i:home», цвет — одним полем; панель остаётся открытой',
    JSON.stringify(J2a.calls) === JSON.stringify([{ emoji: 'i:home' }, { color: '#6AA9FF' }]) && J2a.stillOpen === 'true', J2a);
  ok('второе нажатие на плитку закрывает панель', J2a.closed, J2a);

  /* перетаскиваем «Музыку» (5-я) на верхнюю половину «Семьи» → [Музыка, Семья, Финансы, Учёба, Отдых], один запрос */
  const rowSel = n => `#pl-set > .pl-slist .pl-catrow:nth-child(${n})`;
  await page.dragAndDrop(rowSel(5) + ' .pl-sgrip', rowSel(1), { targetPosition: { x: 200, y: 6 } });
  await page.waitForTimeout(80);
  const J2b = await page.evaluate(() => __plCalls.filter(c => c[0] === 'reorderCats').map(c => c[1].map(x => __plDB.cats.find(cc => cc.id === x).name)));
  ok('перетаскивание за ⋮⋮: «Музыка» — первой, одним запросом', JSON.stringify(J2b) === JSON.stringify([['Музыка', 'Семья', 'Финансы', 'Учёба', 'Отдых']]), J2b);
  ok('после перетаскивания окно показывает новый порядок', JSON.stringify(await act()) === JSON.stringify(['Музыка', 'Семья', 'Финансы', 'Учёба', 'Отдых']), await act());
  /* Alt+↓ на ручке «Музыки» → [Семья, Музыка, …], фокус остаётся на её ручке */
  await page.focus(rowSel(1) + ' .pl-sgrip'); await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(80);
  const J2c = await page.evaluate(() => ({ order: [...document.querySelectorAll('#pl-set > .pl-slist .pl-catrow .pl-sname')].map(x => x.value),
    focus: document.activeElement && document.activeElement.closest('.pl-catrow') && document.activeElement.closest('.pl-catrow').querySelector('.pl-sname').value }));
  ok('Alt+↓ двигает сферу ниже, фокус остаётся на её ручке', JSON.stringify(J2c.order) === JSON.stringify(['Семья', 'Музыка', 'Финансы', 'Учёба', 'Отдых']) && J2c.focus === 'Музыка', J2c);
  /* новая сфера со значком: плитка «+» → «Спорт» → имя «Бег» → Enter */
  const J2d = await page.evaluate(async () => {
    __plCalls.length = 0;
    document.querySelector('#pl-set .pl-sadd .pl-stile').click(); await new Promise(z => setTimeout(z, 30));
    const colors = document.querySelectorAll('#pl-set .pl-sadd .pl-swb').length;
    document.querySelector('#pl-set .pl-sadd .pl-spk[aria-label="Спорт"]').click(); await new Promise(z => setTimeout(z, 30));
    const tile = !!document.querySelector('#pl-set .pl-sadd .pl-stile:not(.empty) svg');
    const inp = document.getElementById('pl-newcat'); inp.value = 'Бег';
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await new Promise(z => setTimeout(z, 60));
    return { colors, tile, add: __plCalls.filter(c => c[0] === 'addCat').map(c => c[1].emoji), left: document.getElementById('pl-newcat').value, e: document.getElementById('pl-newcat-e').value };
  });
  ok('новая сфера: значок выбирают той же панелью (без цветов), уходит «i:sport», поле и значок очищены',
    J2d.colors === 0 && J2d.tile && JSON.stringify(J2d.add) === '["i:sport"]' && J2d.left === '' && J2d.e === '', J2d);
  await page.evaluate(() => pd2Close());

  /* колонки: лимит степпером ∞ → 1 → ∞, «готово» — переключателем, превью над списком */
  const I2 = await page.evaluate(async () => {
    plColsOpen(); await new Promise(z => setTimeout(z, 50));
    const rows = () => [...document.querySelectorAll('#pl-set .pl-srow')];
    const r = { inboxIcon: !!rows()[0].querySelector('.pl-stile svg'), pv: document.querySelectorAll('#pl-set .pl-pv').length === rows().length };
    const id = rows().find((x, i) => i > 0 && x.querySelector('.pl-swip').textContent === '∞' && !x.querySelector('.pl-sdone input').checked).dataset.id;
    const row = () => document.querySelector('#pl-set .pl-srow[data-id="' + id + '"]');
    __plCalls.length = 0;
    row().querySelector('.pl-step button[aria-label="Лимит больше"]').click(); await new Promise(z => setTimeout(z, 30));
    r.one = row().querySelector('.pl-swip').textContent;
    r.pvLim = [...document.querySelectorAll('#pl-set .pl-pv-c i')].map(e => e.textContent).includes('/1');
    row().querySelector('.pl-step button[aria-label="Лимит меньше"]').click(); await new Promise(z => setTimeout(z, 30));
    r.back = row().querySelector('.pl-swip').textContent;
    row().querySelector('.pl-sdone').click(); await new Promise(z => setTimeout(z, 60));
    r.done = row().querySelector('.pl-sdone input').checked;
    r.calls = __plCalls.filter(c => c[0] === 'updCol').map(c => c[2]);
    await plColSet(id, 'is_done', false);
    pd2Close(); return r;
  });
  ok('«Входящие» — со значком по смыслу; превью — по колонке на строку', I2.inboxIcon && I2.pv, I2);
  ok('лимит: «+» → 1 (и «/1» в превью), «−» → без лимита; «готово» — переключателем',
    I2.one === '1' && I2.pvLim && I2.back === '∞' && I2.done && JSON.stringify(I2.calls) === JSON.stringify([{ wip_limit: 1 }, { wip_limit: null }, { is_done: true }]), I2);

  /* колонки: перетаскивание не может поставить что-то выше «Входящих»; бросок на место — без запроса */
  await page.evaluate(async () => { plColsOpen(); await new Promise(z => setTimeout(z, 50)); __plCalls.length = 0; });
  const colNames = () => page.evaluate(() => [...document.querySelectorAll('#pl-set .pl-srow .pl-sname')].map(x => x.value));
  const CL0 = await colNames();
  const crow = n => `#pl-set .pl-slist .pl-srow:nth-child(${n})`;
  await page.dragAndDrop(crow(3) + ' .pl-sgrip', crow(2), { targetPosition: { x: 200, y: 6 } }); await page.waitForTimeout(80);
  const CL1 = await colNames();
  await page.dragAndDrop(crow(2) + ' .pl-sgrip', crow(1), { targetPosition: { x: 200, y: 6 } }); await page.waitForTimeout(80);
  await page.dragAndDrop(crow(3) + ' .pl-sgrip', crow(3), { targetPosition: { x: 200, y: 30 } }); await page.waitForTimeout(80);
  const CL2 = await page.evaluate(() => __plCalls.filter(c => c[0] === 'reorderCols').length);
  ok('колонка, брошенная над второй строкой, встаёт второй, «Входящие» — первыми; на «Входящие» и на себя — ни одного запроса',
    CL1[0] === 'Входящие' && CL1[1] === CL0[2] && CL1[2] === CL0[1] && CL2 === 1, { CL0, CL1, CL2 });
  /* недописанное имя новой колонки переживает перерисовку окна; фокус после выбора значка и «+» лимита — на той же кнопке */
  const FO = await page.evaluate(async () => {
    const r = {};
    document.getElementById('pl-newcol').value = 'Черновик';
    const id = document.querySelectorAll('#pl-set .pl-srow')[1].dataset.id, row = () => document.querySelector('#pl-set .pl-srow[data-id="' + id + '"]');
    row().querySelector('.pl-sdot').focus(); row().querySelector('.pl-sdot').click(); await new Promise(z => setTimeout(z, 30));
    r.afterDot = document.activeElement.className;
    row().querySelector('.pl-spk[aria-label="Важное"]').focus(); row().querySelector('.pl-spk[aria-label="Важное"]').click(); await new Promise(z => setTimeout(z, 30));
    r.afterIcon = document.activeElement.getAttribute('aria-label') + '|' + document.activeElement.getAttribute('aria-pressed');
    row().querySelector('.pl-step button[aria-label="Лимит больше"]').focus(); await plColStep(id, 1);
    r.afterPlus = document.activeElement.getAttribute('aria-label');
    row().querySelector('.pl-step button[aria-label="Лимит меньше"]').focus(); await plColStep(id, -1);
    r.afterMinus = document.activeElement.getAttribute('aria-label');                       // «−» стал недоступен — фокус на «+»
    r.draft = document.getElementById('pl-newcol').value;
    r.inbox = (() => { plSetPick('col', document.querySelectorAll('#pl-set .pl-srow')[0].dataset.id); const b = document.querySelector('#pl-set .pl-spick .pl-spk'); return b.getAttribute('aria-label') + '|' + b.getAttribute('aria-pressed'); })();
    await plIO().updCol(id, { icon: null, wip_limit: null }); await plLoad(true);
    pd2Close(); return r;
  });
  ok('фокус остаётся: точка цвета → на ней, значок → на нём (нажат), «+» → на «+», «−» стал недоступен → на «+»',
    FO.afterDot === 'pl-sdot' && FO.afterIcon === 'Важное|true' && FO.afterPlus === 'Лимит больше' && FO.afterMinus === 'Лимит больше', FO);
  ok('недописанное «Черновик» в поле новой колонки не пропадает при перерисовке', FO.draft === 'Черновик', FO);
  ok('у «Входящих» первый пункт — «По умолчанию» (значок входящих), он и отмечен', FO.inbox === 'По умолчанию|true', FO);
  /* не вышло добавить — имя остаётся в поле; ключ значка — только свой, не из цепочки прототипов */
  const AE = await page.evaluate(async () => {
    plCatsOpen(); await new Promise(z => setTimeout(z, 50));
    const io = plIO(), orig = io.addCat; io.addCat = async () => { throw new Error('planner_categories_name'); };
    document.getElementById('pl-newcat').value = 'Сад'; await plCatAdd(); io.addCat = orig;
    const left = document.getElementById('pl-newcat').value; pd2Close();
    return { left, proto: [plGlyph('i:constructor'), plIconKey('constructor'), plIconKey('i:toString'), plIconSVG('constructor')] };
  });
  ok('ошибка при добавлении — имя «Сад» остаётся в поле', AE.left === 'Сад', AE);
  ok('«i:constructor» и прочие имена из прототипа — не значки', JSON.stringify(AE.proto) === '[null,null,null,""]', AE.proto);
  /* враждебные названия в окнах: ни картинок, ни выполнения — ни в атрибутах, ни в onclick */
  const XS = await page.evaluate(async () => {
    window.__x9 = 0;
    __plDB.cats.push({ id: 'c-h1', owner_id: 'u1', name: '"><img src=x onerror=window.__x9=1>', emoji: 'i:star', color: '#F06292', idx: 90, archived_at: null, created_at: '2026-12-01' });
    __plDB.cats.push({ id: "c-h2');window.__x9=2;//", owner_id: 'u1', name: "');window.__x9=3;//", emoji: null, color: null, idx: 91, archived_at: null, created_at: '2026-12-01' });
    __plDB.cols.push({ id: "k-h');window.__x9=4;//", kind: 'custom', name: '<img src=x onerror=window.__x9=5>', idx: 90, is_done: false, color: null, icon: null, wip_limit: 2, created_at: '2026-12-01' });
    await plLoad(true);
    plCatsOpen(); await new Promise(z => setTimeout(z, 50));
    document.querySelectorAll('#pl-set .pl-catrow').forEach(r => { if (/c-h/.test(r.dataset.id)) r.querySelectorAll('.pl-stile,.pl-sdot').forEach(b => b.click()); });
    const a = document.querySelectorAll('#ov-pd2 img').length; pd2Close();
    plColsOpen(); await new Promise(z => setTimeout(z, 50));
    const row = [...document.querySelectorAll('#pl-set .pl-srow')].find(r => /k-h/.test(r.dataset.id));
    row.querySelector('.pl-stile').click(); await new Promise(z => setTimeout(z, 20));
    document.querySelector('#pl-set .pl-srow[data-id="' + CSS.escape("k-h');window.__x9=4;//") + '"] .pl-step button[aria-label="Лимит больше"]').click(); await new Promise(z => setTimeout(z, 30));
    const b = document.querySelectorAll('#ov-pd2 img').length; pd2Close();
    const lim = __plDB.cols.find(c => c.id === "k-h');window.__x9=4;//").wip_limit;
    __plDB.cats = __plDB.cats.filter(c => !/c-h/.test(c.id)); __plDB.cols = __plDB.cols.filter(c => !/k-h/.test(c.id)); await plLoad(true);
    return { x: window.__x9, a, b, lim };
  });
  ok('враждебные названия и id в окнах «Сферы» и «Колонки» — только текстом, кнопки работают (лимит 2 → 3)', XS.x === 0 && XS.a === 0 && XS.b === 0 && XS.lim === 3, XS);
  /* эмодзи на экранах больше нет: доска, «Мой день», статистика */
  const EM = await page.evaluate(async () => {
    const out = {};
    for (const v of ['board', 'day', 'stats']) { plSetView(v); await new Promise(z => setTimeout(z, 30)); out[v] = (document.querySelector('.pl-wrap').textContent.match(/\p{Extended_Pictographic}/gu) || []).join(''); }
    plSetView('board'); out.svg = !!document.querySelector('.pl-card .pl-cat svg.pl-ic');
    return out;
  });
  ok('на доске, в «Моём дне» и статистике — ни одного эмодзи, у сфер — SVG-значки', EM.board === '' && EM.day === '' && EM.stats === '' && EM.svg, EM);

  console.log('\n[K] статистика (числа — на бумаге, см. шапку)');
  await page.evaluate(async ([s, now]) => { await (0, eval)('(' + s + ')')(); PL.nowOverride = now; await plLoad(true); }, [seed.toString(), NOW]);
  const K = await page.evaluate(async () => {
    const s7 = plStats(plNow(), 7), s30 = plStats(plNow(), 30);
    plSetView('stats'); plSetPeriod(7);
    await new Promise(z => setTimeout(z, 900));                                   // числа добегают (движение) — читаем итог
    const kp = {}; document.querySelectorAll('.pl-kpi').forEach(k => { kp[k.querySelector('.pl-kpi-l').textContent.trim()] = { v: k.querySelector('.pl-kpi-v').textContent.trim(), c: k.querySelector('.pl-kpi-c').textContent.trim() }; });
    return { s7: Object.assign({}, s7, { byCat: undefined, byDay: s7.byDay.length }), byCat: s7.byCat, s30: { done: s30.done, created: s30.created, cd: s30.createdDone, lead: s30.lead }, kp };
  });
  ok('за 7 дней сделано 3', K.s7.done === 3, K.s7);
  ok('плитка «Сделано за период» — 3; под ней «Создано 5, из них сделано 2 — 40%»', K.s7.created === 5 && K.s7.createdDone === 2 && K.kp['Сделано за период'].v === '3' && K.kp['Сделано за период'].c === 'Создано 5, из них сделано 2 — 40%', K);
  ok('вовремя 2 из 3 со сроком — 67% (минута в минуту — вовремя)', K.s7.onTime === 2 && K.s7.withDue === 3 && K.kp['Вовремя'].v === '67%', K);
  ok('медиана до выполнения 30 ч — «1 д 6 ч»', K.s7.lead === 30 * 36e5 && K.kp['До выполнения'].v === '1 д 6 ч', K);
  ok('просрочено 2, открыто 4', K.s7.overdue === 2 && K.s7.open === 4, K.s7);
  ok('по дням недели: ср 1, чт 1, пт 1', JSON.stringify(K.s7.byWd) === '[0,0,1,1,1,0,0]', K.s7.byWd);
  ok('серия 2 дня, лучшая 2', K.s7.streak === 2 && K.s7.best === 2 && /^2 дня$/.test(K.kp['Серия'].v), K);
  ok('по сферам: Карьера 2 сделано / 1 открыта, Здоровье 1 / 1, Семья 0 / 1, без сферы 0 / 1',
    JSON.stringify(Object.keys(K.byCat).map(k => [k === '_none' ? 'none' : 'x', K.byCat[k].done, K.byCat[k].open]).sort()) === JSON.stringify([['none', 0, 1], ['x', 0, 1], ['x', 1, 1], ['x', 2, 1]]), K.byCat);
  ok('последние 7 дней — 7 столбиков', K.s7.byDay === 7, K.s7.byDay);
  ok('за 30 дней: сделано 5, создано 9, из них сделано 5, медиана 30 ч', K.s30.done === 5 && K.s30.created === 9 && K.s30.cd === 5 && K.s30.lead === 30 * 36e5, K.s30);
  const K2 = await page.evaluate(() => {
    const all = plStats(plNow(), 0), d90 = plStats(plNow(), 90);
    plSetView('stats'); plSetPeriod(7);
    const bars = [...document.querySelectorAll('.pl-bar')].map(b => [b.querySelector('.pl-bar-n').textContent, b.querySelector('.pl-bar-v').textContent, b.querySelector('.pl-bar-o').textContent]);
    const wd = [...document.querySelectorAll('.pl-col-bar .pl-cb-v')].map(e => e.textContent).join(',');
    const sum = ((document.querySelector('.pl-st-sum') || {}).textContent || '').trim(), max = [...document.querySelectorAll('.pl-col-bar.max .pl-cb-n')].map(e => e.textContent).join(',');
    const dur = [47.6 * 36e5, (23 * 60 + 58) * 6e4, 90 * 6e4, 30e3, 30 * 36e5].map(plFmtDur);
    PL.nowOverride = '2026-12-10T10:00:00+05:00'; const morning = plStats(plNow(), 7); PL.nowOverride = '2026-12-10T12:00:00+05:00';
    return { all: [all.done, all.created, all.createdDone], d90: [d90.done, d90.created], bars, wd, sum, max, dur, morning: [morning.streak, morning.best] };
  });
  ok('«всё время» и 90 дней: сделано 5, создано 9', JSON.stringify(K2.all) === '[5,9,5]' && JSON.stringify(K2.d90) === '[5,9]', K2);
  ok('на экране — полосы сфер: Карьера 2 / 1 откр., Здоровье 1 / 1, Семья 0 / 1, без сферы 0 / 1',
    JSON.stringify(K2.bars) === JSON.stringify([['Карьера', '2', '1 откр.'], ['Здоровье', '1', '1 откр.'], ['Семья', '0', '1 откр.'], ['Без сферы', '0', '1 откр.']]), K2.bars);
  ok('на экране — дни недели: 0,0,1,1,1,0,0', K2.wd === '0,0,1,1,1,0,0', K2.wd);
  /* за 7 дней сделано 3: Карьера 2, Здоровье 1 → «Карьера и Здоровье — 100% сделанного за период»; дни недели все по 1 — выделены ср, чт, пт */
  ok('под балансом — вывод: «Карьера и Здоровье — 100% сделанного за период.»', K2.sum === 'Карьера и Здоровье — 100% сделанного за период.', K2.sum);
  ok('лучшие дни недели выделены: ср, чт, пт', K2.max === 'Ср,Чт,Пт', K2.max);
  ok('длительности: 47,6 ч → «2 д», 23 ч 58 мин → «1 д», 90 мин → «1,5 ч», 30 с → «1 мин», 30 ч → «1 д 6 ч»',
    JSON.stringify(K2.dur) === JSON.stringify(['2 д', '1 д', '1,5 ч', '1 мин', '1 д 6 ч']), K2.dur);
  ok('утром, в 10:00, серия и лучшая серия — по 2 (сегодняшний день считается с полуночи)', JSON.stringify(K2.morning) === '[2,2]', K2.morning);

  /* статистика на ноутбуке и на полном экране — как в макете: итог, четыре плитки и карточка «вид + период» в ОДИН ряд;
     ничего не вылезает, числа плиток — одной строкой, значок сферы — в строку с названием.
     1536×864 — Full HD при масштабе 125% (частый Windows), 1920×1080 — полный экран; 1280 — уже тесно: итог и переключатели — первым рядом */
  const STL = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200);
    return page.evaluate(() => { const k = document.querySelector('.pl-kpis'), kids = [...k.children], top = e => Math.round(e.getBoundingClientRect().top);
      const ctl = k.querySelector('.pl-kpi-ctl'), hero = k.querySelector('.pl-kpi-hero'), cells = kids.filter(e => e !== ctl && e !== hero);
      const over = [...k.querySelectorAll('.pl-kpi,.pl-kpi-ctl,.pl-kpi-ctl button,.pl-kpi-l')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className + ':' + e.textContent.trim());
      const multi = [...k.querySelectorAll('.pl-kpi:not(.pl-kpi-hero) .pl-kpi-v')].filter(e => e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).fontSize) * 1.5).map(e => e.textContent);
      const barN = [...document.querySelectorAll('.pl-bar-n')].filter(e => e.querySelector('svg')).map(e => Math.round(e.getBoundingClientRect().height) <= Math.ceil(parseFloat(getComputedStyle(e).lineHeight) || 20) + 1);
      /* худшие значения плиток: «365 дней», «1 д 23 ч» — подставляем и смотрим, что одной строкой и не вылезают */
      const worst = [...k.querySelectorAll('.pl-kpi:not(.pl-kpi-hero) .pl-kpi-v')].map((e, i) => { const was = e.textContent; e.textContent = i % 2 ? '1 д 23 ч' : '365 дней';
        const bad = e.scrollWidth > e.clientWidth + 1 || e.closest('.pl-kpi').scrollWidth > e.closest('.pl-kpi').clientWidth + 1 || e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).fontSize) * 1.5; e.textContent = was; return bad; }).filter(Boolean).length;
      return { rows: new Set(kids.map(top)).size, heroCtl: top(hero) === top(ctl), cellsRow: new Set(cells.map(top)).size, over, multi, barN, worst }; }); };
  await page.evaluate(() => { plSetView('stats'); plSetPeriod(7); });
  const ST1 = await STL(1536, 864), ST2 = await STL(1920, 1080), ST3 = await STL(1280, 800), ST4 = await STL(360, 800);
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(150);
  ok('статистика 1536×864: итог, 4 плитки и «вид + период» — одним рядом, ничего не вылезает, числа — одной строкой', ST1.rows === 1 && !ST1.over.length && !ST1.multi.length, ST1);
  ok('статистика 1920×1080 (полный экран): тот же один ряд', ST2.rows === 1 && !ST2.over.length && !ST2.multi.length, ST2);
  ok('статистика 1280: итог и «вид + период» — первым рядом, 4 плитки — вторым, ничего не вылезает', ST3.rows === 2 && ST3.heroCtl && ST3.cellsRow === 1 && !ST3.over.length, ST3);
  ok('полосы сфер: значок и название — в одну строку (не выше высоты строки)', ST1.barN.length === 3 && ST1.barN.every(Boolean), ST1.barN);
  ok('«365 дней» и «1 д 23 ч» в плитках — одной строкой и в рамке: 1536, 1920, 1280 и телефон 360', [ST1, ST2, ST3, ST4].every(x => x.worst === 0), [ST1.worst, ST2.worst, ST3.worst, ST4.worst]);

  console.log('\n[K3] статистика: блоки фиксированной высоты, данные листаются внутри');
  /* 24 сферы со сделанной задачей и 20 задач с таймером — содержимое обоих блоков выше окна.
     На 1600×900: страница не листается, низ блоков — в окне, листаются сами блоки. Телефон — листается страница, как раньше. */
  await page.setViewportSize({ width: 1600, height: 900 }); await page.waitForTimeout(150);
  const K3 = await page.evaluate(async () => {
    const inbox = __plDB.cols.find(c => c.kind === 'inbox').id, done = __plDB.cols.find(c => c.is_done).id;
    for (let i = 0; i < 24; i++) { __plDB.cats.push({ id: 'kc' + i, owner_id: 'u1', name: 'Сфера ' + i, emoji: null, color: '#6AA9FF', idx: 50 + i, archived_at: null, created_at: '2026-12-01' });
      __plDB.tasks.push({ id: 'kt' + i, title: 'Дело ' + i, category_id: 'kc' + i, column_id: done, completed_at: '2026-12-09T10:00:00+05:00', created_at: '2026-12-08T10:00:00+05:00', column_since: '2026-12-09T10:00:00+05:00', subtasks: [], links: [], pos: 0, my_day: null, my_day_pos: 0 });
      if (i < 20) __plDB.logs.push({ id: 'kl' + i, owner_id: 'u1', task_id: 'kt' + i, kind: 'timer', started_at: '2026-12-09T0' + (i % 9) + ':00:00+05:00', ended_at: '2026-12-09T0' + (i % 9) + ':20:00+05:00', planned_min: null }); }
    await plLoad(true); plSetView('stats'); plSetPeriod(7); await new Promise(z => setTimeout(z, 200));
    const c = document.getElementById('content-ag'), r = s => document.querySelector(s).getBoundingClientRect();
    const sc = s => { const e = document.querySelector(s + ' .pl-stscroll'); return e ? { over: e.scrollHeight > e.clientHeight + 10, ov: getComputedStyle(e).overflowY } : null; };
    const o = { page: c.scrollHeight - c.clientHeight, bal: sc('.pl-st-bal'), when: sc('.pl-st-when'), balBot: Math.round(r('.pl-st-bal').bottom), whenBot: Math.round(r('.pl-st-when').bottom), ih: innerHeight,
      title: Math.round(r('.pl-st-bal .pl-st-t').top) };
    return o; });
  ok('статистика 1600×900: страница не листается, низ обоих блоков — в окне', K3.page <= 1 && K3.balBot <= K3.ih && K3.whenBot <= K3.ih, K3);
  ok('«Баланс по сферам» и «Когда вы успеваете» листаются внутри себя', K3.bal && K3.bal.over && K3.bal.ov === 'auto' && K3.when && K3.when.over && K3.when.ov === 'auto', K3);
  const days = () => page.evaluate(() => Math.round(document.querySelector('.pl-days').getBoundingClientRect().height));
  const K3d = { d1600: await days() };
  for (const [w, h] of [[1366, 768], [1920, 1080]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200); K3d['d' + w] = await days(); }
  /* 1100×800: блоки в один столбец — листается страница, оба блока видны целиком, ничего не схлопнуто */
  await page.setViewportSize({ width: 1100, height: 800 }); await page.waitForTimeout(200);
  K3d.narrow = await page.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), c = document.getElementById('content-ag');
    const e = document.querySelector('.pl-st-bal .pl-stscroll'); return { bal: Math.round(r('.pl-st-bal').height), inner: e.scrollHeight - e.clientHeight, page: c.scrollHeight > c.clientHeight || document.documentElement.scrollHeight > innerHeight }; });
  await page.setViewportSize({ width: 1600, height: 900 }); await page.waitForTimeout(200);
  ok('полоска «По дням» — 40 px при длинных списках (1600, 1366×768, 1920)', K3d.d1600 === 40 && K3d.d1366 === 40 && K3d.d1920 === 40, K3d);
  ok('1100×800 (блоки в столбец): «Баланс» не схлопнут — виден целиком, листается страница', K3d.narrow.bal > 600 && K3d.narrow.inner <= 1 && K3d.narrow.page, K3d.narrow);
  const K3r = await page.evaluate(() => [...document.querySelectorAll('.pl-stscroll')].map(e => [e.getAttribute('role'), e.getAttribute('aria-label'), e.tabIndex]));
  ok('области прокрутки — с именем для диктора и доступны с клавиатуры', JSON.stringify(K3r) === JSON.stringify([['region', 'Баланс по сферам', 0], ['region', 'Когда вы успеваете', 0]]), K3r);
  const K3b = await page.evaluate(async () => { const e = document.querySelector('.pl-st-bal .pl-stscroll'); e.scrollTop = 200; plPaint(); await new Promise(z => setTimeout(z, 50));
    return document.querySelector('.pl-st-bal .pl-stscroll').scrollTop; });
  ok('перерисовка не сбрасывает прокрутку блока', K3b === 200, K3b);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
  const K3c = await page.evaluate(() => { const c = document.getElementById('content-ag'), e = document.querySelector('.pl-st-bal .pl-stscroll'); return { page: c.scrollHeight > c.clientHeight || document.documentElement.scrollHeight > innerHeight, inner: e.scrollHeight - e.clientHeight }; });   // на телефоне листается само окно
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(200);
  ok('телефон: листается страница, у блоков своей прокрутки нет', K3c.page && K3c.inner <= 1, K3c);
  await page.evaluate(async () => { __plDB.cats = __plDB.cats.filter(c => !/^kc/.test(c.id)); __plDB.tasks = __plDB.tasks.filter(t => !/^kt/.test(t.id)); __plDB.logs = __plDB.logs.filter(l => !/^kl/.test(l.id));
    await plLoad(true); plSetView('board'); plPaint(); });

  console.log('\n[P] перерисовка без мигания');
  /* Вход в раздел — плавное появление (общая анимация кабинета). Любая перерисовка внутри раздела (создали, перетащили,
     отредактировали, убрали из «Моего дня») — без повторного появления: экран не мигает и не прыгает.
     Прокрутка колонок и доски вбок сохраняется — и при перерисовке, и при поиске. */
  await page.emulateMedia({ reducedMotion: 'no-preference' });                    // вход с появлением — анимация
  const PP = await page.evaluate(async () => {
    const wrap = () => document.querySelector('#content-ag > .pl-wrap'), anim = () => getComputedStyle(wrap()).animationName;
    agNav('projects'); await new Promise(z => setTimeout(z, 150)); const other = !document.querySelector('#content-ag > .pl-wrap'); agNav('planner'); await new Promise(z => setTimeout(z, 50));
    const w0 = wrap(), a0 = w0.getAnimations()[0], t0 = a0 ? a0.currentTime : null;
    const r = { other, enter: anim() };
    plSetView('board'); r.view = wrap() === w0;
    /* настоящие действия: быстрая запись (Enter), правка в окне задачи, снятие из «Моего дня» */
    const q = document.getElementById('pl-qadd'); q.value = 'Проверка без мигания'; plQuickKey({ key: 'Enter', preventDefault() {}, target: q }); await new Promise(z => setTimeout(z, 150));
    r.add = wrap() === w0;
    plTaskOpen('t1'); await new Promise(z => setTimeout(z, 100)); document.getElementById('pl-ttl').value = 'Позвонить маме вечером'; await plTaskSave(); await new Promise(z => setTimeout(z, 150));
    r.edit = wrap() === w0;
    plSetView('day'); await plDaySet('t1', true); await plDaySet('t1', false); await new Promise(z => setTimeout(z, 100)); r.day = wrap() === w0;
    await plLoad(true); plPaint(); r.load = wrap() === w0;
    const a1 = wrap().getAnimations()[0]; r.notRestarted = !a1 || (t0 !== null && a1.currentTime >= t0);   // появление идёт дальше или уже закончилось — не сначала
    __plDB.tasks.find(t => t.id === 't1').title = 'Позвонить маме'; const nt = __plDB.tasks.find(t => t.title === 'Проверка без мигания'); __plDB.tasks = __plDB.tasks.filter(t => t !== nt);
    plSetView('board'); await plLoad(true); plPaint();
    /* открытый выпадающий список фильтра закрывается при перерисовке, не висит в body */
    window._tbAdvSet(true); ddToggle('plcat'); await new Promise(z => setTimeout(z, 50)); r.ddOpen = document.querySelectorAll('.dd-menu.dd-portal').length;
    plPaint(); await new Promise(z => setTimeout(z, 50)); r.ddAfter = document.querySelectorAll('.dd-menu.dd-portal').length; window._tbAdvSet(false);
    return r; });
  ok('вход в Планёрку — с появлением; запись, правка, «Мой день», смена вида, обновление — экран тот же, без повторного появления', PP.other && PP.enter === 'riseIn' && PP.view && PP.add && PP.edit && PP.day && PP.load && PP.notRestarted, PP);
  ok('открытый список фильтра не повисает после перерисовки', PP.ddOpen >= 1 && PP.ddAfter === 0, PP);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
  const PS = await page.evaluate(async () => { const b = () => document.getElementById('pl-board'); b().scrollLeft = 250; await new Promise(z => setTimeout(z, 300));   // колонки «защёлкиваются» — ждём, пока доска встанет
    const r = { set: b().scrollLeft };
    plPaint(); r.paint = b().scrollLeft; plSetQ('а'); await new Promise(z => setTimeout(z, 250)); r.search = b().scrollLeft; plSetQ(''); await new Promise(z => setTimeout(z, 250)); r.back = b().scrollLeft;
    return r; });
  const PF2 = await page.evaluate(async () => { window._tbAdvSet(true); await new Promise(z => setTimeout(z, 100)); plSetDue('overdue'); await new Promise(z => setTimeout(z, 150));
    const sh = document.querySelector('body > .tb-adv.on'); const r = { open: !!sh, txt: sh ? sh.textContent.replace(/\s+/g, ' ') : '' }; window._tbAdvSet(false); plResetFilters(); await new Promise(z => setTimeout(z, 100)); return r; });
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(200);
  ok('телефон: доска, пролистанная вбок, остаётся на месте после перерисовки и при поиске', PS.set > 0 && PS.paint === PS.set && PS.search === PS.set && PS.back === PS.set, PS);
  ok('телефон: выбрали «Просрочено» в шторке фильтров — шторка открыта и показывает новое значение', PF2.open && /Просрочено/.test(PF2.txt), PF2);

  console.log('\n[MO] движение: карточки переезжают, статистика оживает, скорость не страдает');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const MOB = await page.evaluate(async () => {
    plSetView('board'); await new Promise(z => setTimeout(z, 700));
    const done = __plDB.cols.find(c => c.is_done), t = __plDB.tasks.find(x => !x.completed_at && x.column_id !== done.id && document.querySelector('.pl-card[data-tid="' + x.id + '"]'));
    const r = { id: t.id };
    await plMoveTask(t.id, done.id, null, null); await new Promise(z => setTimeout(z, 30));
    const c = document.querySelector('.pl-card[data-tid="' + t.id + '"]'); r.moving = !!c && c.getAnimations().some(a => a.playState === 'running');
    r.burst = document.querySelectorAll('.pl-burst').length;
    await new Promise(z => setTimeout(z, 1100)); plPaint(); r.still = [...document.querySelectorAll('.pl-wrap .pl-card')].filter(e => e.getAnimations().some(a => a.playState === 'running')).length;
    await plMoveTask(t.id, t.column_id, null, null); await new Promise(z => setTimeout(z, 600));
    plSetView('stats'); await new Promise(z => setTimeout(z, 60));
    r.bars = [...document.querySelectorAll('.pl-bar-t i,.pl-cb-t i')].filter(e => e.getAnimations().some(a => a.playState === 'running')).length;
    r.counting = document.querySelectorAll('.pl-kpi-v.pl-counting').length;
    await new Promise(z => setTimeout(z, 1300)); plPaint(); await new Promise(z => setTimeout(z, 30));
    r.repaint = [...document.querySelectorAll('.pl-bar-t i,.pl-cb-t i')].filter(e => e.getAnimations().some(a => a.playState === 'running')).length;
    plSetPeriod(30); await new Promise(z => setTimeout(z, 60)); r.period = [...document.querySelectorAll('.pl-bar-t i')].filter(e => e.getAnimations().some(a => a.playState === 'running')).length;
    await new Promise(z => setTimeout(z, 1300)); plSetPeriod(7); await new Promise(z => setTimeout(z, 1300));
    /* скорость: 20 перерисовок доски с движением и без — разница в среднем не больше 5 мс */
    plSetView('board'); await new Promise(z => setTimeout(z, 300));
    const time = () => { const t0 = performance.now(); for (let i = 0; i < 20; i++) plPaint(); return (performance.now() - t0) / 20; };
    r.withMo = time(); return r; });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  MOB.noMo = await page.evaluate(() => { const t0 = performance.now(); for (let i = 0; i < 20; i++) plPaint(); return (performance.now() - t0) / 20; });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  /* перетаскивание настоящей мышью: карточку бросили в начало другой колонки — она встаёт туда, где была метка вставки,
     и не прилетает из старой колонки. Старт переезда — сдвиг от метки до нового места: не больше 4 px (или переезда нет);
     от старого места был бы сдвиг на расстояние между колонками — не меньше ширины колонки (сотни px) */
  const DR0 = await page.evaluate(async () => { plSetView('board'); await new Promise(z => setTimeout(z, 400));
    const cols = [...document.querySelectorAll('.pl-col')].filter(c => !__plDB.cols.find(x => String(x.id) === c.dataset.col).is_done);
    const src = cols.find(c => c.querySelector('.pl-card')), dst = cols.filter(c => c !== src).pop(), card = src.querySelector('.pl-card');
    const b = card.getBoundingClientRect(); return { id: card.dataset.tid, from: src.dataset.col, to: dst.dataset.col, x: b.left, y: b.top }; });
  await page.dragAndDrop('.pl-card[data-tid="' + DR0.id + '"]', '.pl-col[data-col="' + DR0.to + '"] .pl-body', { targetPosition: { x: 40, y: 4 } });
  const DR = await page.evaluate(async (d) => { await new Promise(z => setTimeout(z, 30));
    const c = document.querySelector('.pl-col[data-col="' + d.to + '"] .pl-card[data-tid="' + d.id + '"]'), b = c ? c.getBoundingClientRect() : null;
    const start = c ? c.getAnimations().filter(a => a.constructor.name === 'Animation').map(a => { const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(a.effect.getKeyframes()[0].transform || ''); return m ? Math.abs(+m[1]) + Math.abs(+m[2]) : 0; }) : [];
    const r = { landed: !!c, shift: start.length ? Math.max(...start) : 0, away: b ? Math.round(Math.abs(b.left - d.x) + Math.abs(b.top - d.y)) : 0, ins: document.querySelectorAll('.pl-ins').length };
    await new Promise(z => setTimeout(z, 500)); await plMoveTask(d.id, d.from, null, null); await new Promise(z => setTimeout(z, 400)); return r; }, DR0);
  ok('перетащили мышью в другую колонку — карточка встаёт на место метки (сдвиг ' + DR.shift + ' px ≤ 4), не летит из старой колонки (' + DR.away + ' px)', DR.landed && DR.shift <= 4 && DR.away >= 200 && DR.ins === 0, DR);
  /* большая доска: 140 карточек, перенос одной карточки из начала «Входящих» (все ниже съезжают — FLIP по всем видимым).
     Время до готового кадра (перерисовка + раскладка + отрисовка) с движением и без — медиана из 7 переносов.
     Замер «после» вызывает раскладку раньше, но ту же самую — кадр без движения делает её позже, в том же кадре.
     Разница — запуск анимаций в первом кадре (в тестовом браузере без видеокарты дороже, чем у человека); дальше кадры идут на видеокарте */
  const big = async () => page.evaluate(async () => { const inbox = __plDB.cols.find(c => c.kind === 'inbox').id, other = __plDB.cols.find(c => c.kind !== 'inbox' && !c.is_done).id;
    if (!__plDB.tasks.some(t => t.id === 'bg0')) { for (let i = 0; i < 140; i++) __plDB.tasks.push({ id: 'bg' + i, title: 'Карточка ' + i, subtasks: [], links: [], column_id: inbox, pos: i * 10, created_at: '2026-12-01T10:00:00+05:00', column_since: '2026-12-01T10:00:00+05:00' }); await plLoad(true); }
    plSetView('board'); plPaint(); await new Promise(z => setTimeout(z, 400));
    const ts = []; for (let i = 0; i < 7; i++) { const t = PL.tasks.find(x => x.id === 'bg0'); t.column_id = i % 2 ? inbox : other; PL.ver = (PL.ver || 0) + 1;
      const t0 = performance.now(); plPaint(); await new Promise(z => requestAnimationFrame(() => setTimeout(z, 0))); ts.push(performance.now() - t0); await new Promise(z => setTimeout(z, 350)); }   // до готового кадра: раскладка нужна и без движения
    ts.sort((x, y) => x - y); return ts[3]; });                                       // медиана из 7 — случайный долгий кадр машины не решает
  MOB.bigMo = await big();
  await page.emulateMedia({ reducedMotion: 'reduce' }); MOB.bigNo = await big(); await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(async () => { __plDB.tasks = __plDB.tasks.filter(t => !/^bg/.test(t.id)); await plLoad(true); plPaint(); });
  ok('карточку перенесли в «Готово» — она едет на новое место, звёздочки; потом обычная перерисовка — ничего не двигается', MOB.moving && MOB.burst === 1 && MOB.still === 0, MOB);
  ok('статистика: при входе и смене периода полосы растут, числа добегают; обычная перерисовка — без анимации', MOB.bars > 0 && MOB.counting > 0 && MOB.repaint === 0 && MOB.period > 0, MOB);
  ok('скорость: перерисовка доски с движением не дольше обычной более чем на 2 мс (' + MOB.withMo.toFixed(1) + ' против ' + MOB.noMo.toFixed(1) + ' мс)', MOB.withMo - MOB.noMo <= 2, { withMo: +MOB.withMo.toFixed(2), noMo: +MOB.noMo.toFixed(2) });
  ok('скорость на большой доске (140 карточек, переезд всех ниже): первый кадр после действия с движением ' + MOB.bigMo.toFixed(1) + ' мс, без — ' + MOB.bigNo.toFixed(1) + ' мс; запуск анимаций — не больше 12 мс, один раз на действие', MOB.bigMo - MOB.bigNo <= 12, { bigMo: MOB.bigMo, bigNo: MOB.bigNo });

  console.log('\n[L] чужой html не исполняется');
  const L = await page.evaluate(async () => {
    window.__x = 0;
    const db = __plDB;
    db.tasks.push({ id: 'tx', title: '<img src=x onerror="window.__x=1">', column_id: db.cols[0].id, category_id: db.cats[0].id, subtasks: [{ id: 's', title: '<img src=y onerror="window.__x=2">', done: false }],
      links: [{ name: 'зло', url: 'javascript:window.__x=3' }], description: '<p>ok<img src=z onerror="window.__x=4"></p>', pos: -5000, created_at: new Date().toISOString(), completed_at: null });
    db.cats[0].name = '<b onmouseover=x>Семья</b>'; db.cols[1].name = '<i>Сегодня</i>';
    db.cats[0].color = '#000000;background:url(https://evil.example/x)'; db.cols[1].color = 'red;background-image:url(//e)';
    db.cols[2].name = '$& onmouseover="window.__x=5" x=';
    await plLoad(true); plSetView('board'); await new Promise(z => setTimeout(z, 300));
    plTaskOpen('tx'); await new Promise(z => setTimeout(z, 400));
    const lnk = [...document.querySelectorAll('#pl-links a')].length;
    const styles = [...document.querySelectorAll('.pl-wrap [style], #ov-pd2 [style]')].map(e => e.getAttribute('style')).join(' ');
    plTaskOpen('tx'); await new Promise(z => setTimeout(z, 200));
    const colBtn = document.querySelector('#seldd-pl-col .dd-btn'); colBtn.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    const colAttrs = [...colBtn.attributes].map(a => a.name);
    pd2Close();
    return { x: window.__x, url: /url\(/.test(styles), colAttrs, title: (document.querySelector('.pl-card[data-tid="tx"] .pl-ct') || {}).textContent, imgs: document.querySelectorAll('.pl-wrap img').length, lnk,
      col: [...document.querySelectorAll('.pl-cname')].some(e => e.textContent === '<i>Сегодня</i>') };
  });
  ok('название с html показано текстом, код не выполнился', L.x === 0 && L.title === '<img src=x onerror="window.__x=1">' && L.imgs === 0, L);
  ok('ссылка javascript: в окне задачи — не ссылка', L.lnk === 0, L);
  ok('названия колонок и сфер — тоже текстом', L.col, L);
  ok('цвет из базы с «;background:url(…)» в стиль не попадает', !L.url, L);
  ok('«$&» в названии колонки не добавляет полю выбора обработчиков', L.colAttrs.indexOf('onmouseover') < 0, L.colAttrs);

  console.log('\n[N] порядок, откат, клавиатура, задержка сети');
  await page.evaluate(async ([s, now]) => { await (0, eval)('(' + s + ')')(); PL.nowOverride = now; PL.view = 'board'; PL.q = ''; PL.fCat = 'all'; PL.fDue = 'all'; await plLoad(true); plPaint(); }, [seed.toString(), NOW]);
  const inboxId = await page.evaluate(() => __plDB.cols.find(c => c.kind === 'inbox').id);
  /* отпустить последнюю карточку под ней же — на своём месте */
  const box = await page.evaluate((ib) => { const c = document.querySelector('.pl-card[data-tid="t2"]').getBoundingClientRect(); return { x: c.left + 20, y: c.bottom + 6 }; }, inboxId);
  const src = await page.$('.pl-card[data-tid="t2"]'); const sb = await src.boundingBox();
  await page.mouse.move(sb.x + 20, sb.y + 10); await page.mouse.down(); await page.mouse.move(box.x, box.y, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(300);
  const N1 = await page.evaluate(() => ({ pos: __plDB.tasks.find(t => t.id === 't2').pos, calls: __plCalls.filter(c => c[0] === 'updTask' && c[1] === 't2').length,
    order: [...[...document.querySelectorAll('.pl-col')][0].querySelectorAll('.pl-card')].map(c => c.dataset.tid).join(',') }));
  ok('карточку отпустили на её же месте — порядок не изменился', N1.order === 't1,t2' && N1.pos === 1024, N1);
  const N2 = await page.evaluate(async () => {
    window.__toasts = [];
    const orig = PL_IO.updTask; PL_IO.updTask = async () => { throw new Error('Failed to fetch'); };
    const today = __plDB.cols.find(c => c.name === 'Сегодня').id;
    await plMoveTask('t1', today, null, null);
    PL_IO.updTask = orig;
    return { col: PL.tasks.find(t => t.id === 't1').column_id === __plDB.cols.find(c => c.kind === 'inbox').id, t: window.__toasts.slice(),
      onBoard: [...[...document.querySelectorAll('.pl-col')][0].querySelectorAll('.pl-card')].map(c => c.dataset.tid).join(',') };
  });
  ok('сервер не принял перенос — карточка вернулась на место, понятная подсказка без технического текста',
    N2.col && N2.onBoard === 't1,t2' && N2.t.some(t => /Нет связи/.test(t)) && !N2.t.some(t => /Failed/.test(t)), N2);
  await page.focus('.pl-card[data-tid="t1"]');
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(200);
  const N3 = await page.evaluate(() => ({ order: [...[...document.querySelectorAll('.pl-col')][0].querySelectorAll('.pl-card')].map(c => c.dataset.tid).join(','), focus: document.activeElement && document.activeElement.dataset.tid }));
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForTimeout(200);
  const N4 = await page.evaluate(() => ({ col: __plDB.cols.find(c => c.id === __plDB.tasks.find(t => t.id === 't1').column_id).name, focus: document.activeElement && document.activeElement.dataset.tid }));
  ok('с клавиатуры: Alt+↓ — ниже в колонке, фокус остался на карточке', N3.order === 't2,t1' && N3.focus === 't1', N3);
  ok('Alt+→ — в соседнюю колонку', N4.col === 'Сегодня' && N4.focus === 't1', N4);
  /* быстрая запись при медленной сети */
  await page.evaluate(() => { window.__slow = PL_IO.addTask; PL_IO.addTask = async (r) => { await new Promise(z => setTimeout(z, 400)); return window.__slow(r); }; });
  await page.fill('#pl-qadd', 'Первое'); await page.press('#pl-qadd', 'Enter');
  await page.type('#pl-qadd', 'Второе');
  await page.press('#pl-qadd', 'Enter');
  await page.type('#pl-qadd', 'Третье нача');
  await page.waitForTimeout(1100);
  const N5 = await page.evaluate(() => { PL_IO.addTask = window.__slow;
    const ib = __plDB.cols.find(c => c.kind === 'inbox').id;
    return { val: document.getElementById('pl-qadd').value, focus: document.activeElement && document.activeElement.id,
      order: [...[...document.querySelectorAll('.pl-col')][0].querySelectorAll('.pl-card .pl-ct')].map(e => e.textContent).slice(0, 2).join(','),
      pos: __plDB.tasks.filter(t => ['Первое', 'Второе'].indexOf(t.title) >= 0).map(t => t.pos) }; });
  ok('медленная сеть: начатый текст в поле быстрой записи не пропал, курсор там же', N5.val === 'Третье нача' && N5.focus === 'pl-qadd', N5);
  ok('две быстрые записи подряд — разные места, новая сверху', N5.order === 'Второе,Первое' && N5.pos[0] !== N5.pos[1], N5);
  const N6 = await page.evaluate(async () => { window.__x = 0; const c = __plDB.cols.find(x => x.name === 'Сегодня'); c.icon = '<img src=x onerror="window.__x=7">'; __plDB.cats[0].emoji = '<img src=y onerror="window.__x=8">';
    await plLoad(true); plPaint(); await new Promise(z => setTimeout(z, 300)); plColsOpen(); await new Promise(z => setTimeout(z, 200)); pd2Close();
    return { x: window.__x, imgs: document.querySelectorAll('.pl-wrap img').length }; });
  ok('значок колонки и эмодзи сферы с html — текстом, код не выполняется', N6.x === 0 && N6.imgs === 0, N6);
  const N7 = await page.evaluate(() => [plGlyph('👨‍👩‍👧'), plGlyph(' 🎸x '), plGlyph('')]);
  ok('эмодзи-семья сохраняется целиком, лишнее после первого знака отрезается, пусто — без значка',
    N7[0] === '👨‍👩‍👧' && N7[1] === '🎸' && N7[2] === null, N7);
  /* значок из набора хранится ключом «i:имя»; неизвестный ключ — без значка; прежние эмодзи рисуются значками, незнакомые — точкой */
  const N7b = await page.evaluate(() => ({ keep: plGlyph('i:music'), bad: plGlyph('i:nope'), fam: plIconKey('👨‍👩‍👧'), unknown: plIconKey('🦄'), key: plIconKey('i:career') }));
  ok('значки: «i:music» сохраняется, «i:nope» — нет; 👨‍👩‍👧 → «семья», 🦄 → без значка, «i:career» → «работа»',
    N7b.keep === 'i:music' && N7b.bad === null && N7b.fam === 'family' && N7b.unknown === null && N7b.key === 'career', N7b);

  const N8 = await page.evaluate(async () => {
    const r = {};
    /* снимок базы, начатый до своей записи, её не стирает */
    let release; const gate = new Promise(z => { release = z; }); const orig = PL_IO.load;
    let first = true; PL_IO.load = async () => { const snap = await orig(); if (first) { first = false; await gate; } return snap; };
    const pending = plLoad(true);
    const ib = __plDB.cols.find(c => c.kind === 'inbox').id;
    plReplaceTask(await PL_IO.addTask({ column_id: ib, title: 'Записано во время загрузки', pos: -99999 }));
    release(); await pending; PL_IO.load = orig;
    r.kept = PL.tasks.some(t => t.title === 'Записано во время загрузки');
    /* ответ пришёл, когда человек уже в другом разделе — чужой экран не затирается */
    const slow = PL_IO.addTask; PL_IO.addTask = async (row) => { await new Promise(z => setTimeout(z, 300)); return slow(row); };
    const inp = document.getElementById('pl-qadd'); inp.value = 'Уходя'; plQuickKey({ key: 'Enter', preventDefault() {}, target: inp });
    agNav('deadlines'); await new Promise(z => setTimeout(z, 500)); PL_IO.addTask = slow;
    r.foreign = !!document.querySelector('#content-ag .pl-wrap'); r.nav = _agCurModule();
    agNav('planner'); await new Promise(z => setTimeout(z, 300));
    r.back = PL.tasks.some(t => t.title === 'Уходя');
    /* отпустили в середине колонки на своём месте — записи нет */
    __plCalls.length = 0;
    const list = plColTasks(ib); const mid = list[1];
    await plMoveTask(mid.id, ib, list[0].id, list[2] && list[2].id);
    r.noWrite = __plCalls.filter(c => c[0] === 'updTask').length === 0;
    return r;
  });
  ok('свою запись во время загрузки снимок базы не стирает', N8.kept, N8);
  ok('ответ после ухода в другой раздел не затирает его экран Планёркой', !N8.foreign && N8.nav === 'deadlines' && N8.back, N8);
  ok('отпустили карточку посреди колонки на своём месте — в базу ничего не ушло', N8.noWrite, N8);

  console.log('\n[M] выход из аккаунта');
  const M = await page.evaluate(async () => {
    let release; const slow = new Promise(r => { release = r; });
    const io = PL_IO; const orig = io.load;
    io.load = async () => { await slow; return orig(); };
    const pending = plLoad(true);
    try { logout(); } catch (_) { plForget(); }
    release(); await pending; await new Promise(z => setTimeout(z, 50));
    io.load = orig;
    return { loaded: PL.loaded, tasks: PL.tasks.length, cols: PL.cols.length, q: PL.q, cat: PL.fCat };
  });
  const M2 = await page.evaluate(async () => {
    const io = PL_IO; let n = 0; const orig = io.load; io.load = async () => { n++; return orig(); };
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    await plLoad(true); const had = PL.tasks.length;
    window.tMe = () => ({ id: 'u9', full_name: 'Другой', role: 'member', agency_id: 'AG', permissions: {} });
    n = 0; agNav('planner'); const shownNow = document.querySelectorAll('.pl-card').length;
    await new Promise(z => setTimeout(z, 200)); io.load = orig;
    return { had, shownNow, loads: n, uid: PL.uid };
  });
  ok('в той же вкладке вошёл другой человек — доска прежнего не показывается, грузится своя',
    M2.had > 0 && M2.shownNow === 0 && M2.loads === 1 && M2.uid === 'u9', M2);
  ok('после выхода личные дела прежнего человека из памяти вкладки стёрты — и загрузка, начатая до выхода, их не вернула',
    M.loaded === false && M.tasks === 0 && M.cols === 0 && M.q === '' && M.cat === 'all', M);
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
