/* probe_fnvin — новый вид «Финансов», этап 3: вкладки «Приход» и «P&L проектов»
   (docs/design/finance-redesign.md, разделы 3.2 и 3.3).

   Стенд — общий с описью действий (_finactions_lib.js, вариант «full»), дата прогона 13.12.2026.
   Проекты: MATRAS PREMIER (договор 15 000 000, регулярный платёж 15 000 000 1-го числа),
   Chaqqon.agency (6 000 000, платёж 1-го), APOLO (договор 8 000 000, регулярного платежа нет).
   Декабрь, всё 1-го: MATRAS 5 000 000 по плану на карту, Chaqqon 6 000 000 по плану на карту,
   APOLO 4 000 000 и аванс 1 000 000 наличными; расходы на MATRAS 1 350 000 + 900 000. Ноябрь — то же.
   Посчитано на бумаге:
   ПРИХОД
     [С] план 15 + 6 + 8 (APOLO — по договору) = 29 000 000 по 3 проектам;
         пришло 5 + 6 + 5 = 16 000 000 — 16/29 = 55,2 → «55% плана», оплат 4 (MATRAS, Chaqqon, APOLO, аванс APOLO);
         ждём 10 000 000 (MATRAS, срок 1 декабря прошёл — с просрочкой) + ≈ 3 000 000 (APOLO 8 − 5, без даты) = 13 000 000
         → «с просрочкой 10 млн · без даты 3 млн»;
         просрочено за прошлые месяцы — в этой пробе ноябрьская оплата MATRAS 7 000 000 (а не 5), долг 15 − 7 = 8 000 000,
         один проект: суммы плиток «Ждём с просрочкой» и «Просрочено» разные, их нельзя перепутать.
         Полоса: пришло 55%, с просрочкой 34%, без даты 10%.
     [Т] строки по порядку проектов: MATRAS | Chaqqon | APOLO.
         MATRAS: план 15 000 000 «до 1 числа»; пришло 5 000 000, 5/15 = 33%; ждём 10 000 000 «просрочка 12 дн.»;
                 последняя оплата 5 000 000 «1 дек»; «+ Оплата 10 млн» = finPayPlan('pM','2026-12-01',10000000).
         Chaqqon: 6 000 000 «до 1 числа»; 6 000 000, 100%; ждём «—», метка «оплачено»; 6 000 000 «1 дек»; «+ Оплата».
         APOLO: «≈ 8 000 000» «по договору»; 5 000 000, 5/8 = 62,5 → 63%; «≈ 3 000 000» «без даты оплаты»;
                последняя — аванс 1 000 000 «1 дек» (записан позже); «Задать дату» и «+ Оплата».
         Итого: 29 000 000 «план»; 16 000 000, 55%; 13 000 000 «от 2 проектов».
         Значения строки — на одной линии (центр первой строки у ячеек совпадает до 1 px).
     [Ф] «Ждём» — MATRAS и APOLO; «Оплачено» — Chaqqon; поиск «apo» — одна строка, поле не теряет фокус.
     [Д] «Задать дату» открывает новый план: поступление, проект APOLO, название APOLO, сумма 8 000 000.
     [П] последние поступления (новые сверху): APOLO +1 000 000 «аванс · Наличные», APOLO +4 000 000
         «оплата клиента · Наличные», Chaqqon +6 000 000 «оплата по плану · Операционная карта»,
         MATRAS +5 000 000 «оплата по плану · Операционная карта»; «Весь журнал →» открывает журнал.
     [К] «Как вносить» — три шага и «Регулярные платежи →».
     [$] курс 12 500: 10 000 000 / 12 500 = $800 → «+ Оплата $800»; слова «сум» нет.
     [Пр] ноябрь: у MATRAS «до 1 ноя» — без «через» и «сегодня».
     [Кв] квартальный клиент «Квартал» (платёж 5 января 2027, в декабре даты нет, денег нет): метка серая
          «следующая 5 янв 2027», в «Оплачено» не попадает (Оплачено 1 — только Chaqqon).
     [∅] поиск, который ничего не нашёл, — «Ничего не найдено».
     [Чт] только просмотр: в таблице нет ни одной кнопки.
   P&L (часы: Мираншах 10 ч на MATRAS, Видеограф 2 ч на APOLO; зарплата Мираншаху за декабрь 1 000 000 выплачена
        5 декабря, январской ещё нет — оценка «≈»; Видеографу не платили)
     [Ф] выручка 16 000 000; прямые затраты 2 250 000; команда ≈ 1 000 000, «12 ч»;
         прибыль 16 − 2,25 − 1 = ≈ 12 750 000 (команда — оценка, значит и прибыль), маржа 12,75/16 = 79,7 → «маржа 80%».
     [Т] по марже: Chaqqon 100% (6 000 000), APOLO 100% (5 000 000), MATRAS 35% — при равной марже выше большая прибыль.
         MATRAS: 5 000 000 «из 15 млн»; «прямые 2 250 000», «команда ≈ 1 000 000 · 10 ч»;
                 ≈ +1 750 000 (5 − 2,25 − 1, команда — оценка), маржа 1,75/5 = 35%; полоса 35 | 45 | 20.
         APOLO: 5 000 000 «из 8 млн»; «прямые 0», «команда — · 2 ч»; +5 000 000, 100%.
         Chaqqon: 6 000 000 «из 6 млн»; «прямые 0», «команда —»; +6 000 000, 100%.
         Итого: 16 000 000 «из 29 млн»; прямые 2 250 000; команда ≈ 1 000 000 · 12 ч; ≈ +12 750 000, 80%.
     [С] «По затратам»: MATRAS (3 250 000), APOLO, Chaqqon (по 0 — по имени).
     [Р] в каждой строке «Разбор проекта» и название-кнопка — finProjOpen; поиск «cha» — одна строка.
     [Ч] «Часы команды без выплаты»: 2 ч, Видеограф 2 ч; пояснения про «≈» и как платить зарплату — на месте.
     [К] «Как считается» — четыре пункта с квадратными метками.
     [З] пока часы таймера грузятся — прибыль «…», под ней «маржа — после загрузки часов» (а не маржа без команды).
   ОБЩЕЕ: числа — Onest; кругов нет; на 1280 надписи в таблицах и суммы в плитках не обрезаны — и при суммах ×10. */
const { chromium } = require('playwright');
const { seed } = require('./_finactions_lib');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.clock.install({ time: new Date('2026-12-13T12:00:00+05:00') });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await seed(page, 'full');
  await page.evaluate(() => { FINX.ops.filter(o => o.id === 'p1')[0].amount = 7000000; });   // ноябрь MATRAS: 7 000 000 — долг 8 000 000
  const show = (tab, off) => page.evaluate(({ tab, off }) => { finClose(); window._FINOFF = off || 0; window._FN2TAB = tab; renderFinance(); }, { tab, off });
  await show('in');
  await page.waitForTimeout(100);

  /* общий разбор таблицы: строки → ячейки → [линия 1, линия 2] */
  const TBL = sel => page.evaluate(sel => {
    const r = document.querySelector('#content-ag #fn2-panel'); if (!r) return null;
    const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    const tb = r.querySelector(sel); if (!tb) return null;
    const row = tr => ({ name: t(tr.querySelector('.fnv-pn')), hidden: tr.hidden,
      cells: Array.from(tr.children).map(td => { const c = td.querySelector('.fnv-c2'); return c ? [t(c.children[0]), t(c.children[1])] : [t(td)]; }),
      tops: Array.from(tr.children).map(td => { const l1 = td.querySelector('.fnv-c2 > :first-child'); if (!l1) return null; const q = l1.getBoundingClientRect(); return Math.round(q.top + q.height / 2); }).filter(v => v != null),
      btns: Array.from(tr.querySelectorAll('button')).map(x => ({ t: t(x), on: x.getAttribute('onclick') || '' })), on: tr.getAttribute('onclick') || '' });
    return { head: Array.from(tb.querySelectorAll('thead th')).map(t), rows: Array.from(tb.querySelectorAll('tbody tr[data-n]')).map(row),
      foot: tb.querySelector('tfoot tr') ? row(tb.querySelector('tfoot tr')) : null };
  }, sel);
  const flat = s => String(s || '').replace(/\s/g, '');

  /* ═══ ПРИХОД ═══ */
  const S = await page.evaluate(() => {
    const r = document.querySelector('#content-ag #fn2-panel'); const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    const tiles = Array.from(r.querySelectorAll('.fnv-isum .fnv-it')).map(e => ({ k: e.getAttribute('data-k'), l: t(e.querySelector('.fnv-il')), v: t(e.querySelector('.fnv-iv')), s: t(e.querySelector('.fnv-is')) }));
    const segs = Array.from(r.querySelectorAll('.fnv-isum .fnv-bt i')).map(i => ({ c: i.className, w: parseFloat(i.style.width) }));
    const recent = Array.from(r.querySelectorAll('.fnv-recent .fnv-rc-r')).map(e => ({ n: t(e.querySelector('.fnv-pn, .fnv-rc-n')), s: t(e.querySelector('.fnv-s')), a: t(e.querySelector('.fnv-rc-a')) }));
    const how = r.querySelector('.fnv-how');
    const fe = r.querySelector('.fnv-iv'), font = fe ? getComputedStyle(fe).fontFamily : '';
    return { order: Array.from(r.children).map(e => (Array.from(e.classList).filter(c => /^fnv-/.test(c) && c !== 'fnv-card')[0] || e.className)),
      tiles, segs, recent, log: !!r.querySelector('.fnv-recent [onclick*="finLogOpen"]'),
      how: how ? { n: how.querySelectorAll('.fnv-step').length, plans: !!how.querySelector('[onclick*="finPlanList"]') } : null, font,
      title: t(r.querySelector('.fnv-inc .fnv-ttl')) };
  });
  ok('приход: сводка, таблица «Кто платит», затем поступления и «Как вносить»', S.order.join('|') === 'fnv-isum|fnv-inc|fnv-ibot', S.order);
  ok('[С] плитки: План на декабрь 29 000 000 · Пришло 16 000 000 · Ждём 13 000 000 · Просрочено 8 000 000',
    S.tiles.map(x => x.l).join('|') === 'План на декабрь|Пришло|Ждём|Просрочено' && S.tiles.map(x => flat(x.v)).join('|') === '29000000|16000000|13000000|8000000', S.tiles);
  ok('[С] подписи: «по 3 проектам», «55% плана · 4 оплаты», «с просрочкой 10 млн · без даты 3 млн», «за прошлые месяцы · 1 проект»',
    (S.tiles[0] || {}).s === 'по 3 проектам' && (S.tiles[1] || {}).s === '55% плана · 4 оплаты' && (S.tiles[2] || {}).s === 'с просрочкой 10 млн · без даты 3 млн' && (S.tiles[3] || {}).s === 'за прошлые месяцы · 1 проект', S.tiles.map(x => x.s));
  ok('[С] полоса: пришло 55%, с просрочкой 34%, без даты 10%',
    S.segs.length === 3 && /pos/.test(S.segs[0].c) && Math.round(S.segs[0].w) === 55 && /late/.test(S.segs[1].c) && Math.round(S.segs[1].w) === 34 && /nodate/.test(S.segs[2].c) && Math.round(S.segs[2].w) === 10, S.segs);
  ok('заголовок таблицы — «Кто платит в декабре»', S.title === 'Кто платит в декабре', S.title);

  const I = await TBL('.fnv-inc table');
  ok('[Т] колонки: Проект · План на месяц · Пришло · Ждём · Последняя оплата · действие',
    I && I.head.slice(0, 5).join('|') === 'Проект|План на месяц|Пришло|Ждём|Последняя оплата' && I.head.length === 6, I && I.head);
  ok('[Т] строки по порядку: MATRAS PREMIER | Chaqqon.agency | APOLO', I && I.rows.map(r => r.name).join('|') === 'MATRAS PREMIER|Chaqqon.agency|APOLO', I && I.rows.map(r => r.name));
  const IR = (I && I.rows) || []; const im = IR[0] || { cells: [], btns: [] }, ic = IR[1] || { cells: [], btns: [] }, ia = IR[2] || { cells: [], btns: [] };
  ok('[Т] MATRAS: план 15 000 000 «до 1 числа», пришло 5 000 000 · 33%, ждём 10 000 000 «просрочка 12 дн.», последняя 5 000 000 «1 дек»',
    flat(im.cells[1] && im.cells[1][0]) === '15000000' && (im.cells[1] || [])[1] === 'до 1 числа' && flat((im.cells[2] || [])[0]) === '5000000' && /33%$/.test((im.cells[2] || [])[1] || '')
      && flat((im.cells[3] || [])[0]) === '10000000' && (im.cells[3] || [])[1] === 'просрочка 12 дн.' && flat((im.cells[4] || [])[0]) === '5000000' && (im.cells[4] || [])[1] === '1 дек', im.cells);
  ok('[Т] MATRAS: «+ Оплата 10 млн» вносит остаток по плану', im.btns.length === 1 && im.btns[0].t === '+ Оплата 10 млн' && im.btns[0].on === "finPayPlan('pM','2026-12-01',10000000)", im.btns);
  ok('[Т] Chaqqon: 6 000 000 «до 1 числа», 6 000 000 · 100%, ждём «—» «оплачено», 6 000 000 «1 дек», «+ Оплата»',
    flat((ic.cells[1] || [])[0]) === '6000000' && (ic.cells[1] || [])[1] === 'до 1 числа' && /100%$/.test((ic.cells[2] || [])[1] || '') && (ic.cells[3] || [])[0] === '—' && (ic.cells[3] || [])[1] === 'оплачено'
      && flat((ic.cells[4] || [])[0]) === '6000000' && ic.btns.length === 1 && ic.btns[0].t === '+ Оплата' && ic.btns[0].on === "fn2PayProject('CH')", { c: ic.cells, b: ic.btns });
  ok('[Т] APOLO: «≈ 8 000 000» «по договору», 5 000 000 · 63%, «≈ 3 000 000» «без даты оплаты», последняя 1 000 000 «1 дек»',
    flat((ia.cells[1] || [])[0]) === '≈8000000' && (ia.cells[1] || [])[1] === 'по договору' && flat((ia.cells[2] || [])[0]) === '5000000' && /63%$/.test((ia.cells[2] || [])[1] || '')
      && flat((ia.cells[3] || [])[0]) === '≈3000000' && (ia.cells[3] || [])[1] === 'без даты оплаты' && flat((ia.cells[4] || [])[0]) === '1000000' && (ia.cells[4] || [])[1] === '1 дек', ia.cells);
  ok('[Т] APOLO: «Задать дату» и «+ Оплата»', ia.btns.map(x => x.t).join('|') === 'Задать дату|+ Оплата' && ia.btns[0].on === "fnvPlanFor('AP')" && ia.btns[1].on === "fn2PayProject('AP')", ia.btns);
  const fi = (I && I.foot) || { cells: [] };
  ok('[Т] Итого: 29 000 000 «план», 16 000 000 · 55%, 13 000 000 «от 2 проектов»',
    flat((fi.cells[1] || [])[0]) === '29000000' && (fi.cells[1] || [])[1] === 'план' && flat((fi.cells[2] || [])[0]) === '16000000' && /55%$/.test((fi.cells[2] || [])[1] || '')
      && flat((fi.cells[3] || [])[0]) === '13000000' && (fi.cells[3] || [])[1] === 'от 2 проектов', fi.cells);
  ok('[Т] значения каждой строки — на одной линии', IR.length && IR.every(r => r.tops.length >= 5) && IR.concat([fi]).every(r => r.tops.length >= 4 && Math.max(...r.tops) - Math.min(...r.tops) <= 1), IR.map(r => r.tops));

  const F = await page.evaluate(async () => {
    const vis = () => Array.from(document.querySelectorAll('#fn2-panel .fnv-inc tbody tr[data-n]')).filter(tr => !tr.hidden).map(tr => tr.querySelector('.fnv-pn').textContent);
    const click = t => { const btn = Array.from(document.querySelectorAll('#fn2-panel .fnv-inc .fnv-seg2 button')).filter(x => x.textContent.indexOf(t) === 0)[0]; if (btn) btn.click(); return !!btn; };
    const out = {};
    out.chips = Array.from(document.querySelectorAll('#fn2-panel .fnv-inc .fnv-seg2 button')).map(x => x.textContent.replace(/\s+/g, ' ').trim());
    click('Ждём'); out.wait = vis(); click('Оплачено'); out.paid = vis(); click('Все'); out.all = vis();
    const q = document.getElementById('fnv-iq'); if (!q) return out; q.focus(); q.value = 'apo'; q.dispatchEvent(new Event('input', { bubbles: true }));
    out.q = vis(); out.focus = document.activeElement === q;
    q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); out.q0 = vis();
    return out; });
  ok('[Ф] фильтр: Все 3 · Ждём 2 · Оплачено 1', (F.chips || []).join('|') === 'Все 3|Ждём 2|Оплачено 1', F.chips);
  ok('[Ф] «Ждём» — MATRAS и APOLO, «Оплачено» — Chaqqon, «Все» — три',
    String(F.wait) === 'MATRAS PREMIER,APOLO' && String(F.paid) === 'Chaqqon.agency' && (F.all || []).length === 3, F);
  ok('[Ф] поиск «apo» — только APOLO, поле не теряет фокус; очистили — три', String(F.q) === 'APOLO' && F.focus && (F.q0 || []).length === 3, F);

  const D = await page.evaluate(async () => { if (typeof fnvPlanFor !== 'function') return {}; fnvPlanFor('AP'); await new Promise(z => setTimeout(z, 200));
    const v = id => (document.getElementById(id) || {}).value;
    const r = { fl: v('fnx-p-fl'), pj: v('fnx-p-pj'), ti: v('fnx-p-ti'), am: v('fnx-p-am'), title: ((document.querySelector('#ov-fin .modal-h h3') || {}).textContent || '') };
    finClose(); return r; });
  ok('[Д] «Задать дату» — новый план: поступление, проект APOLO, название APOLO, сумма 8 000 000',
    D.title === 'Новый план' && D.fl === 'in' && D.pj === 'AP' && D.ti === 'APOLO' && flat(D.am) === '8000000', D);

  ok('[П] последние поступления: APOLO +1 000 000 аванс, APOLO +4 000 000, Chaqqon +6 000 000, MATRAS +5 000 000',
    S.recent.map(x => x.n + ' ' + flat(x.a)).join('|') === 'APOLO +1000000|APOLO +4000000|Chaqqon.agency +6000000|MATRAS PREMIER +5000000', S.recent);
  ok('[П] подписи: «аванс · Наличные», «оплата клиента · Наличные», «оплата по плану · Операционная карта»',
    S.recent.length === 4 && S.recent[0].s === 'аванс · Наличные' && S.recent[1].s === 'оплата клиента · Наличные' && S.recent[2].s === 'оплата по плану · Операционная карта', S.recent.map(x => x.s));
  ok('[П] «Весь журнал →» открывает журнал', S.log, S.log);
  ok('[К] «Как вносить» — три шага и ссылка на регулярные платежи', S.how && S.how.n === 3 && S.how.plans, S.how);
  ok('числа сводки — Onest', /Onest/.test(S.font), S.font);

  const U = await page.evaluate(() => { window.FINFX = [{ day: '2026-11-30', rate: 12500 }, { day: '2026-12-13', rate: 12500 }]; fn2Cur('usd');
    const r = document.querySelector('#fn2-panel'), t = r.textContent.replace(/\s+/g, ' ');
    const out = { btn: Array.from(r.querySelectorAll('.fnv-inc tbody button')).map(x => x.textContent.replace(/\s+/g, ' ').trim()), sum: /(^|[^а-яё])сум([^а-яё]|$)/i.test(t) };
    fn2Cur('uzs'); window.FINFX = []; renderFinance(); return out; });
  ok('[$] в долларах: «+ Оплата $800», слова «сум» нет', (U.btn || [])[0] === '+ Оплата $800' && !U.sum, U);

  await show('in', -1);
  const PR = await TBL('.fnv-inc table');
  ok('[Пр] ноябрь: у MATRAS «до 1 ноя», без «через» и «сегодня»', PR && PR.rows[0] && (PR.rows[0].cells[3] || [])[1] === 'до 1 ноя', PR);

  await show('in');
  const KV = await page.evaluate(() => {
    PROJECTS.push({ id: 'QQ', name: 'Квартал', status: 'active', mrr: 0 });
    FINP.push({ id: 'pQ', title: 'Квартал', flow: 'in', amount: 9000000, every: 'quarter', day_of_month: 5, project_id: 'QQ', starts_on: '2027-01-05', category: 'Оплата клиента' });
    renderFinance();
    const tr = Array.from(document.querySelectorAll('#fn2-panel .fnv-inc tbody tr[data-n]')).filter(x => /Квартал/.test(x.textContent))[0];
    const tag = tr && tr.children[3].querySelector('.fnv-tag');
    const chips = Array.from(document.querySelectorAll('#fn2-panel .fnv-inc .fnv-seg2 button')).map(x => x.textContent.replace(/\s+/g, ' ').trim());
    const q = document.getElementById('fnv-iq'); q.value = 'zzz'; q.dispatchEvent(new Event('input', { bubbles: true }));
    const none = document.querySelector('#fn2-panel .fnv-inc tr.fnv-none'), noneShown = !!none && !none.hidden && /Ничего не найдено/.test(none.textContent);
    q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); const noneHid = !!none && none.hidden;
    PROJECTS.pop(); FINP.pop(); renderFinance();
    return { tag: tag ? tag.textContent.trim() : '', cls: tag ? tag.className : '', chips, noneShown, noneHid }; });
  ok('[Кв] квартальный без даты в декабре: серая метка «следующая 5 янв 2027», не «Оплачено»',
    KV.tag === 'следующая 5 янв 2027' && /grey/.test(KV.cls) && KV.chips[2] === 'Оплачено 1', KV);
  ok('[∅] поиск без совпадений — «Ничего не найдено», очистили — строка исчезла', KV.noneShown && KV.noneHid, KV);
  const RO = await page.evaluate(() => { const me = window.__me;
    window.__me = { id: 'u4', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } };
    renderFinance(); const n = document.querySelectorAll('#fn2-panel .fnv-inc table button').length; window.__me = me; renderFinance(); return n; });
  ok('[Чт] только просмотр: в таблице прихода нет кнопок', RO === 0, RO);

  /* ═══ P&L ═══ */
  await page.evaluate(() => {
    TEAM.push({ _id: 'm1', name: 'Мираншах' }, { _id: 'm2', name: 'Видеограф' });
    FINX.ops.push({ id: 's1', op_date: '2026-12-05', kind: 'expense', amount: 1000000, account_id: 'card', member_id: 'm1', category: 'Зарплаты', created_at: '2026-12-05T06:00:00Z' });
    FN2H['AG|' + _finMonthOff(0).ym] = { at: Date.now(), rows: [
      { member_id: 'm1', project_id: 'MP', seconds: 36000, started_at: '2026-12-03T05:00:00Z', kind: 'work' },
      { member_id: 'm2', project_id: 'AP', seconds: 7200, started_at: '2026-12-04T05:00:00Z', kind: 'work' }] };
  });
  await show('pl');
  const L = await page.evaluate(() => {
    const r = document.querySelector('#content-ag #fn2-panel'); const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    const team = r.querySelector('.fnv-plteam'), how = r.querySelector('.fnv-plhow');
    return { order: Array.from(r.children).map(e => (Array.from(e.classList).filter(c => /^fnv-/.test(c) && c !== 'fnv-card')[0] || e.className)),
      tiles: Array.from(r.querySelectorAll('.fnv-plsum .fnv-kc')).map(e => ({ l: t(e.querySelector('.fn2-lb')), v: t(e.querySelector('.fn2-big')), s: t(e.querySelector('.fnv-ks')) })),
      title: t(r.querySelector('.fnv-plt .fnv-ttl')),
      team: team ? { ttl: t(team.querySelector('.fnv-ttl')), tot: t(team.querySelector('.fnv-ch .fnv-n')), rows: Array.from(team.querySelectorAll('.fnv-hr')).map(t), note: t(team.querySelector('.fn2-team-n')) } : null,
      how: how ? { n: how.querySelectorAll('.fnv-hi').length, sq: how.querySelectorAll('.fnv-hi .fnv-sq').length } : null,
      legend: Array.from(r.querySelectorAll('.fnv-plt .fnv-lg2 span')).map(t) };
  });
  ok('P&L: формула, таблица проектов, затем часы команды и «Как считается»', L.order.join('|') === 'fnv-plsum|fnv-plt|fnv-pbot', L.order);
  ok('[Ф] плитки: Выручка проектов 16 000 000 − Прямые затраты 2 250 000 − Команда ≈ 1 000 000 = Прибыль проектов ≈ 12 750 000',
    L.tiles.map(x => x.l).join('|') === 'Выручка проектов|Прямые затраты|Команда|Прибыль проектов' && L.tiles.map(x => flat(x.v)).join('|') === '16000000|2250000|≈1000000|≈12750000', L.tiles);
  ok('[Ф] под командой «12 ч …», под прибылью «маржа 80% · общие расходы — на дашборде»',
    /^12 ч · /.test(L.tiles[2] && L.tiles[2].s) && (L.tiles[3] || {}).s === 'маржа 80% · общие расходы — на дашборде', L.tiles.map(x => x.s));
  ok('заголовок таблицы — «Проекты за декабрь»', L.title === 'Проекты за декабрь', L.title);
  const T = await TBL('.fnv-plt table');
  ok('[Т] колонки: Проект · Выручка · Затраты · Прибыль и маржа · действие', T && T.head.slice(0, 4).join('|') === 'Проект|Выручка|Затраты|Прибыль и маржа' && T.head.length === 5, T && T.head);
  const TR = (T && T.rows) || [];
  ok('[Т] по марже: Chaqqon.agency | APOLO | MATRAS PREMIER', TR.map(r => r.name).join('|') === 'Chaqqon.agency|APOLO|MATRAS PREMIER', TR.map(r => r.name));
  const pc = TR[0] || { cells: [] }, pa = TR[1] || { cells: [] }, pm = TR[2] || { cells: [] };
  ok('[Т] MATRAS: 5 000 000 «из 15 млн»; «прямые 2 250 000 … команда ≈ 1 000 000 · 10 ч»; ≈ +1 750 000 · 35%',
    flat(pm.cells[1] && pm.cells[1][0]) === '5000000' && (pm.cells[1] || [])[1] === 'из 15 млн' && flat((pm.cells[2] || [])[0]) === 'прямые2250000команда≈1000000·10ч'
      && flat((pm.cells[3] || [])[0]) === '≈+1750000' && /35%$/.test((pm.cells[3] || [])[1] || ''), pm.cells);
  ok('[Т] MATRAS: полоса затрат 35 | 45 | 20 (прибыль, прямые, команда)', await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('#fn2-panel .fnv-plt tbody tr[data-n]')).filter(x => /MATRAS/.test(x.textContent))[0];
    if (!tr) return false; const w = Array.from((tr.children[2] || tr).querySelectorAll('.fnv-bt i')).map(i => i.className + ':' + Math.round(parseFloat(i.style.width)));
    return w.join(',') === 'acc:35,neg:45,vio:20'; }) === true);
  ok('[Т] APOLO: 5 000 000 «из 8 млн»; «прямые 0 … команда — · 2 ч»; +5 000 000 · 100%',
    flat((pa.cells[1] || [])[0]) === '5000000' && (pa.cells[1] || [])[1] === 'из 8 млн' && flat((pa.cells[2] || [])[0]) === 'прямые0команда—·2ч' && flat((pa.cells[3] || [])[0]) === '+5000000' && /100%$/.test((pa.cells[3] || [])[1] || ''), pa.cells);
  ok('[Т] Chaqqon: 6 000 000 «из 6 млн»; «прямые 0 … команда —»; +6 000 000 · 100%',
    flat((pc.cells[1] || [])[0]) === '6000000' && (pc.cells[1] || [])[1] === 'из 6 млн' && flat((pc.cells[2] || [])[0]) === 'прямые0команда—' && flat((pc.cells[3] || [])[0]) === '+6000000' && /100%$/.test((pc.cells[3] || [])[1] || ''), pc.cells);
  const pf = (T && T.foot) || { cells: [] };
  ok('[Т] Итого: 16 000 000 «из 29 млн»; прямые 2 250 000, команда ≈ 1 000 000 · 12 ч; ≈ +12 750 000 · 80%',
    flat((pf.cells[1] || [])[0]) === '16000000' && (pf.cells[1] || [])[1] === 'из 29 млн' && flat((pf.cells[2] || [])[0]) === 'прямые2250000команда≈1000000·12ч'
      && flat((pf.cells[3] || [])[0]) === '≈+12750000' && /80%$/.test((pf.cells[3] || [])[1] || ''), pf.cells);
  ok('[Т] значения каждой строки — на одной линии', TR.length && TR.concat([pf]).every(r => r.tops.length >= 4 && Math.max(...r.tops) - Math.min(...r.tops) <= 1), TR.map(r => r.tops));
  ok('[Р] в каждой строке: название-кнопка и «Разбор проекта» открывают разбор, строка — тоже',
    TR.length === 3 && TR.every(r => { const id = { 'MATRAS PREMIER': 'MP', 'Chaqqon.agency': 'CH', APOLO: 'AP' }[r.name];
      const want = "finProjOpen('" + id + "')"; return r.btns.length === 2 && r.btns.every(x => x.on === want) && r.btns[1].t === 'Разбор проекта' && r.on.indexOf(want) >= 0; }), TR.map(r => r.btns));
  ok('легенда: прибыль, прямые затраты, команда', L.legend.join('|') === 'прибыль|прямые затраты|команда', L.legend);

  const SO = await page.evaluate(async () => {
    const vis = () => Array.from(document.querySelectorAll('#fn2-panel .fnv-plt tbody tr[data-n]')).filter(tr => !tr.hidden).map(tr => tr.querySelector('.fnv-pn').textContent);
    if (typeof fnvPlSort !== 'function') return {}; fnvPlSort('cost'); const cost = vis(); const lbl = (document.querySelector('#fn2-panel .fnv-plt .fnv-tools') || {}).textContent || '';
    fnvPlSort('margin');
    const q = document.getElementById('fnv-lq'); q.focus(); q.value = 'cha'; q.dispatchEvent(new Event('input', { bubbles: true }));
    const out = { cost, lbl: /По затратам/.test(lbl), q: vis(), focus: document.activeElement === q };
    q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); return out; });
  ok('[С] «По затратам»: MATRAS PREMIER | APOLO | Chaqqon.agency', String(SO.cost) === 'MATRAS PREMIER,APOLO,Chaqqon.agency' && SO.lbl, SO);
  ok('[Р] поиск «cha» — только Chaqqon, поле не теряет фокус', String(SO.q) === 'Chaqqon.agency' && SO.focus, SO);

  ok('[Ч] «Часы команды без выплаты»: всего 2 ч, Видеограф 2 ч', L.team && L.team.ttl === 'Часы команды без выплаты' && L.team.tot === '2 ч' && L.team.rows.length === 1 && /^В\s*Видеограф\s*2 ч$/.test(L.team.rows[0]), L.team);
  ok('[Ч] пояснения на месте: «≈» — оценка по последней выплате; зарплату платить с сотрудником в поле «Кому»',
    L.team && /«≈» — выплаты за декабрь ещё нет: оценка по последней выплате/.test(L.team.note) && /в поле «Кому»/.test(L.team.note), L.team && L.team.note);
  ok('[К] «Как считается» — четыре пункта с квадратными метками', L.how && L.how.n === 4 && L.how.sq === 4, L.how);
  const LD = await page.evaluate(() => { const k = 'AG|' + _finMonthOff(0).ym, keep = FN2H[k]; FN2H[k] = { loading: true }; renderFinance();
    const t = Array.from(document.querySelectorAll('#fn2-panel .fnv-plsum .fnv-kc')).map(e => ({ v: e.querySelector('.fn2-big').textContent.trim(), s: e.querySelector('.fnv-ks').textContent.trim() }))[3] || {};
    FN2H[k] = keep; renderFinance(); return t; });
  ok('[З] часы грузятся: прибыль «…», «маржа — после загрузки часов»', LD.v === '…' && LD.s === 'маржа — после загрузки часов · общие расходы — на дашборде', LD);

  /* ═══ общее ═══ */
  const G = await page.evaluate(async () => { const out = {};
    for (const t of ['in', 'pl']) { window._FN2TAB = t; renderFinance(); const r = document.querySelector('#fn2-panel');
      out[t] = Array.from(r.querySelectorAll('*')).filter(e => { const s = getComputedStyle(e), q = e.getBoundingClientRect(), w = q.width;
        return w >= 4 && w < 40 && Math.abs(w - q.height) <= 2 && parseFloat(s.borderTopLeftRadius) >= w / 2 - 0.5 && s.backgroundColor !== 'rgba(0, 0, 0, 0)'; }).map(e => e.tagName + '.' + e.className).slice(0, 4); }
    return out; });
  ok('кругов нет ни в приходе, ни в P&L', G.in.length === 0 && G.pl.length === 0, G);
  await page.setViewportSize({ width: 1280, height: 900 });
  const CL = await page.evaluate(async () => { const out = {};
    const cut = () => Array.from(document.querySelectorAll('#fn2-panel .fnv-t .fnv-c2 > *, #fn2-panel .fnv-t .fnv-sp > *, #fn2-panel .fnv-iv, #fn2-panel .fnv-plsum .fn2-big, #fn2-panel .fnv-tw'))
      .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => (e.className === 'fnv-tw' ? 'таблица шире рамки' : e.textContent.trim()) + ' (' + e.scrollWidth + '>' + e.clientWidth + ')').slice(0, 4);
    for (const t of ['in', 'pl']) { window._FN2TAB = t; renderFinance(); await new Promise(z => setTimeout(z, 30)); out[t] = cut(); }
    FINX.ops.forEach(o => { o.amount *= 10; }); FINP.forEach(p => { p.amount *= 10; }); PROJECTS.forEach(p => { p.mrr *= 10; });
    for (const t of ['in', 'pl']) { window._FN2TAB = t; renderFinance(); await new Promise(z => setTimeout(z, 30)); out[t + '10'] = cut(); }
    FINX.ops.forEach(o => { o.amount /= 10; }); FINP.forEach(p => { p.amount /= 10; }); PROJECTS.forEach(p => { p.mrr /= 10; });
    return out; });
  ok('на 1280 надписи в таблицах и суммы в плитках не обрезаны, таблица без прокрутки вбок — и при суммах ×10', ['in', 'pl', 'in10', 'pl10'].every(k => CL[k].length === 0), CL);
  /* аватарки: у APOLO есть логотип, у Видеографа (m2) — фото; у остальных — буква, как было */
  const AVS = await page.evaluate(async () => { const img = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
    PROJECTS.find(p => String(p.id) === 'AP').logoUrl = img; TEAM.find(m => m._id === 'm2').avatar = img; const out = {};
    const av = a => a ? (a.querySelector('img') ? 'img' : a.textContent.trim()) : '?';
    for (const t of ['in', 'pl']) { window._FN2TAB = t; renderFinance(); await new Promise(z => setTimeout(z, 30));
      out[t] = Array.from(document.querySelectorAll('#fn2-panel .fnv-t tbody tr[data-n]')).map(tr => tr.getAttribute('data-n').split(' ')[0] + ':' + av(tr.querySelector('.fnv-av'))).join('|');
      if (t === 'in') out.rec = Array.from(document.querySelectorAll('#fn2-panel .fnv-rc-r .fnv-av')).map(av).join('|');
      if (t === 'pl') out.team = Array.from(document.querySelectorAll('#fn2-panel .fnv-hr .fnv-av')).map(av).join('|'); }
    return out; });
  ok('аватарки проектов: «Приход» — MATRAS «M», Chaqqon «C», APOLO — логотип; последние поступления APOLO, APOLO, Chaqqon, MATRAS — логотип, логотип, «C», «M»',
    AVS.in === 'matras:M|chaqqon.agency:C|apolo:img' && AVS.rec === 'img|img|C|M', AVS);
  ok('P&L: Chaqqon «C», APOLO — логотип, MATRAS «M»; в «Часах команды» у Видеографа — фото', AVS.pl === 'chaqqon.agency:C|apolo:img|matras:M' && AVS.team === 'img', AVS);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
