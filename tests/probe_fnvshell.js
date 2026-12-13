/* probe_fnvshell — новый вид «Финансов», этап 1: шапка модуля и окна во весь экран в стекле.
   Эталон — docs/design/finance-redesign.md, разделы 2 и 4.

   Посчитано на бумаге (окно браузера 1440 × 950):
     [Ш] шапка без слова «Финансы» и подзаголовка; два ряда. Ряд 1 (на узком экране переносится,
         вкладки остаются у левого края, действия — у правого; на 1700 — один ряд): вкладки по порядку
         Дашборд · Приход · P&L проектов · Расходы · Распределение — слева; справа месяц, валюта,
         «− Расход», «+ Приход» — в этом порядке. Ряд 2: «Ещё:» Счета · Журнал · Регулярные платежи ·
         30 дней · Следующий месяц и линия под рядом.
     [М] месяц — четыре кнопки: позапрошлый, прошлый, текущий с годом, следующий.
         На текущем месяце следующий недоступен (будущего факта нет); нажатие на прошлый — минус один
         месяц (_FINOFF = −1), на позапрошлый — минус два (_FINOFF = −2). История — десять лет:
         за 119 месяцев назад позапрошлый (−121) недоступен, прошлый (−120) ещё да; на −120 недоступны оба.
     [О] окно стоит на 18 px от каждого края: left 18, top 18, ширина 1440 − 36 = 1404, высота 950 − 36 = 914;
         скругление 26 px; стекло — размытие 34 px; под окном страница видна притемнённой (фон оверлея
         не сплошной). У оверлея нет ни backdrop-filter, ни анимации ovFade (fill both): любое из них
         делает оверлей отдельным слоем, и стекло листа размывает пустоту вместо страницы.
         Шапка окна закреплена, прокручивается только тело (overflow-y: auto, тело выше своего места —
         scrollHeight > clientHeight на длинном журнале, а шапка при прокрутке остаётся на 18 px сверху).
         Содержимое тела не шире 1120 px и стоит по центру: левый край (1440 − 1120) / 2 = 160.
         В шапке окна — «× Esc»: нажатие закрывает окно; клавиша Esc — тоже; открытый внутри окна
         выпадающий список Esc закрывает сам, а окно остаётся. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const seed = () => page.evaluate(() => {
    window.tLoadFin = async () => {}; window.tLoadFinance = async () => {};
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    document.getElementById('app-ag').classList.add('on');
    document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.toggle('on', n.dataset.m === 'finance'));
    const d = finToday();
    const ops = [];
    for (let i = 0; i < 60; i++) ops.push({ id: 'o' + i, op_date: d, kind: i % 2 ? 'income' : 'expense', amount: 100000 + i, account_id: 'B',
      category: 'Статья ' + i, created_at: d + 'T06:' + String(i).padStart(2, '0') + ':00Z' });
    window.FINX = { ready: true, accounts: [{ id: 'B', name: 'Карта', kind: 'card', opening_balance: 0, sort: 1 }], ops };
    window.FINP = [{ id: 'p1', flow: 'out', title: 'Аренда', amount: 1000000, every: 'month', day_of_month: 1, category: 'Аренда' }];
    window.FINO = []; window.FINE = []; window.FINM = []; window.FINS = {}; window.FINEH = null; window.FINFX = [];
    window._FN2CUR = 'uzs'; window._FINOFF = 0; window._FN2TAB = 'dash';
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    finClose(); renderFinance();
  });
  await seed();

  console.log('[Ш] шапка модуля');
  const H = await page.evaluate(() => {
    const root = document.querySelector('#content-ag .fn2'); if (!root) return null;
    const txt = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    const head = root.querySelector('.fnv-head');
    const rows = head ? Array.from(head.children).filter(e => e.offsetHeight > 0) : [];
    const r1 = rows[0], r2 = rows[1];
    const tabs = r1 ? Array.from(r1.querySelectorAll('[role=tab]')).map(txt) : [];
    const act = r1 ? r1.querySelector('.fnv-act') : null;
    const order = act ? Array.from(act.children).map(e => Array.from(e.classList).filter(c => /^fnv-(mon|cur|out|in)$/.test(c))[0] || e.className) : [];
    const btns = act ? Array.from(act.querySelectorAll('button')).map(txt).filter(t => /Расход|Приход/.test(t)) : [];
    const tabsBox = r1 && r1.querySelector('[role=tablist]'), actBox = act;
    const links = r2 ? Array.from(r2.querySelectorAll('button')).map(txt) : [];
    const r2s = r2 ? getComputedStyle(r2) : null;
    return { h1: !!root.querySelector('h1') || /Агентство · Деньги/.test(txt(root.querySelector('.fnv-head'))), rows: rows.length, tabs, order, btns,
      tabsLeft: tabsBox && actBox && head ? Math.abs(tabsBox.getBoundingClientRect().left - head.getBoundingClientRect().left) < 1
        && Math.abs(actBox.getBoundingClientRect().right - head.getBoundingClientRect().right) < 1 : false,
      r2first: r2 ? txt(r2.firstElementChild) : '', links, line: r2s ? r2s.borderBottomStyle === 'solid' && parseFloat(r2s.borderBottomWidth) >= 1 : false };
  });
  ok('шапка модуля нарисована новым видом', !!H && H.rows >= 2, H && H.rows);
  ok('слова «Финансы» и «Агентство · Деньги» в шапке нет', H && !H.h1);
  ok('вкладки по порядку: Дашборд · Приход · P&L проектов · Расходы · Распределение',
    H && H.tabs.join('|') === 'Дашборд|Приход|P&L проектов|Расходы|Распределение', H && H.tabs);
  ok('вкладки слева, действия справа', H && H.tabsLeft);
  await page.setViewportSize({ width: 1700, height: 950 }); await page.evaluate(() => renderFinance());
  const W = await page.evaluate(() => { const t = document.querySelector('#content-ag .fnv-head [role=tablist]'), a = document.querySelector('#content-ag .fnv-act');
    return t && a ? { t: Math.round(t.getBoundingClientRect().top), a: Math.round(a.getBoundingClientRect().top), th: Math.round(t.getBoundingClientRect().height), ah: Math.round(a.getBoundingClientRect().height) } : null; });
  ok('на широком экране (1700) вкладки и действия — в одном ряду, по центру друг друга', W && Math.abs((W.t + W.th / 2) - (W.a + W.ah / 2)) <= 1, W);
  await page.setViewportSize({ width: 1440, height: 950 }); await page.evaluate(() => renderFinance());
  ok('справа по порядку: месяц, валюта, «− Расход», «+ Приход»', H && H.order.join('|') === 'fnv-mon|fnv-cur|fnv-out|fnv-in', H && H.order);
  ok('кнопки называются «− Расход» и «+ Приход»', H && H.btns.join('|').replace(/\s/g, '') === '−Расход|+Приход', H && H.btns);
  ok('второй ряд начинается с «Ещё:»', H && H.r2first === 'Ещё:', H && H.r2first);
  ok('во втором ряду Счета · Журнал · Регулярные платежи · 30 дней · Следующий месяц',
    H && H.links.join('|') === 'Счета|Журнал|Регулярные платежи|30 дней|Следующий месяц', H && H.links);
  ok('под вторым рядом линия', H && H.line);

  console.log('[М] месяц — четыре кнопки');
  const M = await page.evaluate(() => {
    const mon = document.querySelector('#content-ag .fnv-mon'); if (!mon) return null;
    const bs = Array.from(mon.querySelectorAll('button'));
    const P = _finMonth(), P1 = _finMonthOff(-1), P2 = _finMonthOff(-2), N = _finMonthOff(1);
    return { n: bs.length, txt: bs.map(x => x.textContent.trim()), dis: bs.map(x => x.disabled), on: bs.map(x => x.getAttribute('aria-current') === 'true'),
      exp: [P2.short, P1.short, FIN_MON_NAME[Number(P.ym.slice(5, 7)) - 1], N.short], year: String(P.year) };
  });
  ok('кнопок месяца четыре', M && M.n === 4, M && M.n);
  ok('по порядку: позапрошлый, прошлый, текущий, следующий', M && M.txt[0].toLowerCase() === M.exp[0].toLowerCase()
    && M.txt[1].toLowerCase() === M.exp[1].toLowerCase() && M.txt[3].toLowerCase() === M.exp[3].toLowerCase(), M && { txt: M.txt, exp: M.exp });
  ok('текущий назван полностью и с годом, отмечен', M && M.txt[2].toLowerCase().indexOf(M.exp[2].toLowerCase()) === 0 && M.txt[2].indexOf(M.year) > 0 && M.on[2], M && M.txt[2]);
  ok('на текущем месяце следующий недоступен', M && M.dis[3] === true && !M.dis[0] && !M.dis[1]);
  const off1 = await page.evaluate(() => { document.querySelectorAll('#content-ag .fnv-mon button')[1].click(); return window._FINOFF; });
  ok('прошлый месяц — минус один', off1 === -1, off1);
  const off2 = await page.evaluate(() => { window._FINOFF = 0; renderFinance(); document.querySelectorAll('#content-ag .fnv-mon button')[0].click(); return window._FINOFF; });
  ok('позапрошлый — минус два', off2 === -2, off2);
  const EDGE = await page.evaluate(() => {
    const dis = off => { window._FINOFF = off; renderFinance(); return Array.from(document.querySelectorAll('#content-ag .fnv-mon button')).map(x => x.disabled); };
    return { mid: dis(-1), e119: dis(-119), e120: dis(-120) };
  });
  ok('в прошлом месяце доступны и прошлые, и следующий', EDGE.mid && !EDGE.mid[0] && !EDGE.mid[1] && !EDGE.mid[3], EDGE.mid);
  ok('за 119 месяцев назад позапрошлый уже недоступен (предел — 120), прошлый — ещё да', EDGE.e119 && EDGE.e119[0] === true && EDGE.e119[1] === false, EDGE.e119);
  ok('на пределе истории назад больше нельзя — и это видно', EDGE.e120 && EDGE.e120[0] === true && EDGE.e120[1] === true && EDGE.e120[3] === false, EDGE.e120);
  await seed();

  console.log('[О] окна во весь экран, стекло');
  await page.evaluate(() => finLogOpen());
  await page.waitForTimeout(400);
  const O = await page.evaluate(() => {
    const ov = document.getElementById('ov-fin'), m = ov && ov.querySelector('.modal'); if (!m) return null;
    const r = m.getBoundingClientRect(), s = getComputedStyle(m), os = getComputedStyle(ov);
    const bf = s.backdropFilter || s.webkitBackdropFilter || '';
    const body = m.querySelector('.modal-b'), bs = body ? getComputedStyle(body) : null;
    const inner = body ? Array.from(body.children).filter(e => e.offsetWidth > 0) : [];
    const lefts = inner.map(e => Math.round(e.getBoundingClientRect().left)), widths = inner.map(e => Math.round(e.getBoundingClientRect().width));
    const close = m.querySelector('.modal-h .fnv-x');
    return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), rad: s.borderTopLeftRadius, bf,
      ovBg: os.backgroundColor, ovAnim: os.animationName, ovBf: os.backdropFilter || os.webkitBackdropFilter || 'none', scroll: bs ? bs.overflowY : '', tall: body ? body.scrollHeight > body.clientHeight : false,
      lefts, widths, close: close ? close.textContent.replace(/\s+/g, ' ').trim() : '' };
  });
  ok('окно открыто', !!O);
  ok('окно стоит на 18 px от краёв: 18 · 18 · 1404 × 914', O && O.l === 18 && O.t === 18 && O.w === 1404 && O.h === 914, O && [O.l, O.t, O.w, O.h]);
  ok('скругление окна 26 px', O && O.rad === '26px', O && O.rad);
  ok('стекло: размытие 34 px', O && /blur\(34px\)/.test(O.bf), O && O.bf);
  ok('под окном страница видна притемнённой, а не закрыта сплошным фоном', O && /rgba\(.*,\s*0?\.\d+\)/.test(O.ovBg), O && O.ovBg);
  ok('стекло видит страницу: у оверлея нет ни своего размытия, ни анимации прозрачности (иначе размывать нечего)',
    O && O.ovAnim === 'none' && O.ovBf === 'none', O && [O.ovAnim, O.ovBf]);
  ok('прокручивается тело окна', O && O.scroll === 'auto' && O.tall, O && [O.scroll, O.tall]);
  ok('содержимое тела не шире 1120 px и по центру: левый край 160', O && O.widths.length && O.widths.every(w => w <= 1120) && O.lefts.every(x => x === 160), O && { l: O.lefts, w: O.widths });
  ok('в шапке окна кнопка «× Esc»', O && /Esc/.test(O.close), O && O.close);
  const st = await page.evaluate(async () => {
    const b = document.querySelector('#ov-fin .modal-b'); b.scrollTop = 600; await new Promise(r => setTimeout(r, 50));
    return { top: Math.round(document.querySelector('#ov-fin .modal-h').getBoundingClientRect().top), sc: b.scrollTop };
  });
  ok('при прокрутке шапка окна остаётся наверху: 18 + рамка 1 = 19', st.sc > 0 && st.top === 19, st);
  const c1 = await page.evaluate(() => { document.querySelector('#ov-fin .fnv-x').click(); return document.getElementById('ov-fin').classList.contains('on'); });
  ok('«× Esc» закрывает окно', c1 === false);
  await page.evaluate(() => finAccOpen()); await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  const c2 = await page.evaluate(() => document.getElementById('ov-fin').classList.contains('on'));
  ok('Esc закрывает окно', c2 === false);
  await page.evaluate(() => finLogOpen()); await page.waitForTimeout(200);
  await page.evaluate(() => { const t = document.querySelector('#ov-fin .ddsel .dd-btn'); if (t) t.click(); });
  await page.waitForTimeout(100);
  const ddOpen = await page.evaluate(() => !!document.querySelector('#ov-fin .ddsel.open, #ov-fin .dd.open'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  const c3 = await page.evaluate(() => ({ on: document.getElementById('ov-fin').classList.contains('on'), dd: !!document.querySelector('#ov-fin .ddsel.open, #ov-fin .dd.open') }));
  ok('Esc при открытом списке закрывает список, а окно остаётся', ddOpen && c3.on && !c3.dd, { ddOpen, c3 });
  ok('ошибок на странице нет', errs.length === 0, errs.slice(0, 3));

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
