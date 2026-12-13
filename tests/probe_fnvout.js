/* probe_fnvout — новый вид «Финансов», этап 4а: вкладка «Расходы» (docs/design/finance-redesign.md, 3.4).

   Стенд — общий с описью действий (_finactions_lib.js, вариант «full»), дата прогона 13.12.2026.
   Регулярные расходы (все 1-го числа, все на проект MATRAS):
     «Разработка · Claude» 1 350 000 и «Разработка · Vercel» 900 000 — статья «Софт и подписки»;
     «Видео · Оператор Умар» 4 000 000 — статья «Подрядчики».
   Декабрь: оплачены Claude и Vercel (1 декабря, по плану); отменённая «Аренда» 2 000 000 не считается.
   Посчитано на бумаге:
     [С] план 1,35 + 0,9 + 4 = 6 250 000, «2 статьи · всё из регулярных платежей»;
         потрачено 2 250 000, 2,25 / 6,25 = 36% → «36% плана · 2 оплаты»;
         осталось оплатить 4 000 000 — «1 платёж до конца месяца»;
         сегодня к оплате (срок прошёл или сегодня) 4 000 000 — «Видео · Оператор Умар · 1 дек».
         Полоса: Claude 1,35 / 6,25 = 21,6%, Vercel 14,4%, не оплачено 64%;
         легенда «Claude · 1 350 000», «Vercel · 900 000», «ещё не оплачено · 4 000 000».
     [Т] статьи по потраченному: «Софт и подписки» | «Подрядчики».
         Софт: «Claude, Vercel»; «на проекты» · «регулярный»; план 2 250 000 «в месяц»; потрачено 2 250 000, 100%;
               осталось 0 «оплачено 1 дек»; «✓ Всё оплачено».
         Подрядчики: «Оператор Умар»; «на проекты» · «регулярный»; 4 000 000 «в месяц»; потрачено «—», 0%;
               осталось 4 000 000 «просрочка 12 дн.»; «Оплатить 4 млн» = finPayPlan('pU','2026-12-01',4000000).
         Итого: «2 статьи»; «всё на проекты»; 6 250 000 «план»; 2 250 000, 36%; 4 000 000 «к оплате».
         Значения строки — на одной линии (±1 px). Название статьи открывает её операции в журнале (finCatOpen).
     [Ф] «На проекты» — обе статьи, «Общие» — ни одной («Ничего не найдено»).
     [+] «+ Статья» открывает новый регулярный платёж.
     [Р] регулярные платежи: «оплачено 2 из 3»; сначала неоплаченный «Видео · Оператор Умар» (−4 000 000, «Оплатить»),
         затем «Разработка · Claude» и «Разработка · Vercel» с «оплачено»; «Все платежи →» — окно регулярных платежей.
     [К] «Как вносить» — три шага.
     [$] курс 12 500: 4 000 000 / 12 500 = $320 → «Оплатить $320»; слова «сум» нет.
     [Чт] только просмотр: ни одной кнопки в таблице и в платежах, «+ Статьи» нет; неоплаченный — «не оплачено».
     [Кв] из конверта «Налоги» потрачено 500 000 расходом его статьи — в расходы не входит: «Потрачено» прежние 2 250 000
          («2 оплаты»), в полосе этих денег нет, заметка об этом на месте.
     [Б] ещё три траты в декабре: «Такси» 300 000 без плана и без проекта; «Софт и подписки» 100 000 без отметки плана
         и без проекта; часть «Видео» 1 500 000 по плану. Тогда:
         статьи по потраченному: Софт 2 350 000 | Подрядчики 1 500 000 | Такси 300 000;
         Софт — «на проекты и общий», потрачено 2,35 / 2,25 = 104%, осталось 0 «перерасход 100 000», «✓ Всё оплачено»;
         Подрядчики — потрачено 1,5 / 4 = 37,5 → 38%, осталось 2 500 000 «просрочка 12 дн.», «Оплатить 2,5 млн»;
         Такси — «общий» · «вне плана», плана нет, осталось «—» «вне плана», кнопки нет;
         потрачено 2,25 + 0,1 + 1,5 + 0,3 = 4 150 000, 4,15 / 6,25 = 66,4 → «66% плана · 5 оплат»; осталось 2 500 000;
         легенда «Claude · 1 350 000 | Vercel · 900 000 | Оператор Умар · 1 500 000 | вне плана · 400 000 |
         ещё не оплачено · 2 500 000»; «Общие» — Софт и Такси; итого «на проекты и общие», к оплате 2 500 000.
     [Пр] ноябрь: «Не оплачено за месяц» 4 000 000 «без оплаты: 1 платёж»; у «Подрядчиков» — «не оплачено».
     [Тл] телефон (358): у платежа на название не меньше 150 px, сумма не наезжает на название.
   ОБЩЕЕ: числа — Onest; кругов нет; на 1280 ничего не обрезано и таблица без прокрутки вбок — и при суммах ×10. */
const { chromium } = require('playwright');
const { seed } = require('./_finactions_lib');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const flat = s => String(s || '').replace(/\s/g, '');

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.clock.install({ time: new Date('2026-12-13T12:00:00+05:00') });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await seed(page, 'full');
  await page.evaluate(() => { finClose(); window._FINOFF = 0; window._FN2TAB = 'out'; renderFinance(); });
  await page.waitForTimeout(100);

  const D = await page.evaluate(() => {
    const r = document.querySelector('#content-ag #fn2-panel'); if (!r) return null;
    const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    const row = tr => ({ name: t(tr.querySelector('.fnv-pn')), hidden: tr.hidden,
      cells: Array.from(tr.children).map(td => { const c = td.querySelector('.fnv-c2'); return c ? [t(c.children[0]), t(c.children[1])] : [t(td)]; }),
      tops: Array.from(tr.children).map(td => { const l1 = td.querySelector('.fnv-c2 > :first-child'); if (!l1) return null; const q = l1.getBoundingClientRect(); return Math.round(q.top + q.height / 2); }).filter(v => v != null),
      btns: Array.from(tr.querySelectorAll('button')).map(x => ({ t: t(x), on: x.getAttribute('onclick') || '' })), done: t(tr.querySelector('.fnv-done')) });
    const tb = r.querySelector('.fnv-out table');
    const pays = r.querySelector('.fnv-pays');
    return {
      order: Array.from(r.children).map(e => (Array.from(e.classList).filter(c => /^fnv-/.test(c) && c !== 'fnv-card')[0] || e.className)),
      tiles: Array.from(r.querySelectorAll('.fnv-osum .fnv-kc')).map(e => ({ l: t(e.querySelector('.fn2-lb')), v: t(e.querySelector('.fn2-big')), s: t(e.querySelector('.fnv-ks')) })),
      segs: Array.from(r.querySelectorAll('.fnv-osum .fnv-bt i')).map(i => ({ c: i.className, w: parseFloat(i.style.width) })),
      legend: Array.from(r.querySelectorAll('.fnv-osum .fnv-lg2 > span')).map(t),
      head: tb ? Array.from(tb.querySelectorAll('thead th')).map(t) : [],
      rows: tb ? Array.from(tb.querySelectorAll('tbody tr[data-k]')).map(row) : [],
      foot: tb && tb.querySelector('tfoot tr') ? row(tb.querySelector('tfoot tr')) : null,
      title: t(r.querySelector('.fnv-out .fnv-ttl')), add: (r.querySelector('.fnv-out .fnv-ch [onclick*="finPlanEdit"]') || {}).textContent || '',
      note: t(r.querySelector('.fnv-out .fnv-note')),
      pays: pays ? { ttl: t(pays.querySelector('.fnv-ttl')), cnt: t(pays.querySelector('.fnv-ch .fnv-s')), all: !!pays.querySelector('.fnv-ch [onclick*="finPlanList"]'),
        rows: Array.from(pays.querySelectorAll('.fnv-pay')).map(p => ({ t: t(p.querySelector('.fnv-pay-t')), s: t(p.querySelector('.fnv-pay-t + .fnv-s, .fnv-pay-c .fnv-s')), a: t(p.querySelector('.fnv-pay-a')),
          act: t(p.querySelector('.fnv-pay-x')), on: ((p.querySelector('.fnv-pay-x button') || {}).getAttribute ? p.querySelector('.fnv-pay-x button').getAttribute('onclick') : '') })) } : null,
      how: (r.querySelector('.fnv-ohow') || { querySelectorAll: () => [] }).querySelectorAll('.fnv-step').length,
      font: (() => { const e = r.querySelector('.fnv-osum .fn2-big'); return e ? getComputedStyle(e).fontFamily : ''; })()
    };
  });
  ok('расходы: сводка, статьи, затем регулярные платежи и «Как вносить»', D && D.order.join('|') === 'fnv-osum|fnv-out|fnv-obot', D && D.order);
  ok('[С] плитки: План на декабрь 6 250 000 · Потрачено 2 250 000 · Осталось оплатить 4 000 000 · Сегодня к оплате 4 000 000',
    D.tiles.map(x => x.l).join('|') === 'План на декабрь|Потрачено|Осталось оплатить|Сегодня к оплате' && D.tiles.map(x => flat(x.v)).join('|') === '6250000|2250000|4000000|4000000', D.tiles);
  ok('[С] подписи: «2 статьи · всё из регулярных платежей», «36% плана · 2 оплаты», «1 платёж до конца месяца», «Видео · Оператор Умар · 1 дек»',
    D.tiles.map(x => x.s).join('|') === '2 статьи · всё из регулярных платежей|36% плана · 2 оплаты|1 платёж до конца месяца|Видео · Оператор Умар · 1 дек', D.tiles.map(x => x.s));
  ok('[С] полоса: Claude 21,6% · Vercel 14,4% · не оплачено 64%',
    D.segs.length === 3 && Math.round(D.segs[0].w * 10) === 216 && Math.round(D.segs[1].w * 10) === 144 && Math.round(D.segs[2].w) === 64 && /unpaid/.test(D.segs[2].c), D.segs);
  ok('[С] легенда: «Claude · 1 350 000», «Vercel · 900 000», «ещё не оплачено · 4 000 000»',
    D.legend.join('|') === 'Claude · 1 350 000|Vercel · 900 000|ещё не оплачено · 4 000 000', D.legend);
  ok('заголовок «Статьи расходов», «+ Статья» — новый регулярный платёж', D.title === 'Статьи расходов' && /\+ Статья/.test(D.add), [D.title, D.add]);
  ok('[Т] колонки: Статья · Чей расход · План · Потрачено · Осталось · действие', D.head.slice(0, 5).join('|') === 'Статья|Чей расход|План|Потрачено|Осталось' && D.head.length === 6, D.head);
  ok('[Т] статьи: Софт и подписки | Подрядчики', D.rows.map(r => r.name).join('|') === 'Софт и подписки|Подрядчики', D.rows.map(r => r.name));
  const rs = D.rows[0] || { cells: [], btns: [] }, rp = D.rows[1] || { cells: [], btns: [] };
  ok('[Т] Софт: «Claude, Vercel»; «на проекты» · «регулярный»; 2 250 000 «в месяц»; 2 250 000 · 100%; 0 «оплачено 1 дек»; «✓ Всё оплачено»',
    (rs.cells[0] || [])[1] === 'Claude, Vercel' && (rs.cells[1] || []).join('|') === 'на проекты|регулярный' && flat((rs.cells[2] || [])[0]) === '2250000' && (rs.cells[2] || [])[1] === 'в месяц'
      && flat((rs.cells[3] || [])[0]) === '2250000' && /100%$/.test((rs.cells[3] || [])[1] || '') && (rs.cells[4] || [])[0] === '0' && (rs.cells[4] || [])[1] === 'оплачено 1 дек' && rs.done === '✓ Всё оплачено', rs);
  ok('[Т] Подрядчики: «Оператор Умар»; 4 000 000 «в месяц»; «—» · 0%; 4 000 000 «просрочка 12 дн.»; «Оплатить 4 млн»',
    (rp.cells[0] || [])[1] === 'Оператор Умар' && (rp.cells[1] || []).join('|') === 'на проекты|регулярный' && flat((rp.cells[2] || [])[0]) === '4000000' && (rp.cells[3] || [])[0] === '—' && /0%$/.test((rp.cells[3] || [])[1] || '')
      && flat((rp.cells[4] || [])[0]) === '4000000' && (rp.cells[4] || [])[1] === 'просрочка 12 дн.' && rp.btns.some(x => x.t === 'Оплатить 4 млн' && x.on === "finPayPlan('pU','2026-12-01',4000000)"), rp);
  ok('[Т] название статьи открывает её операции в журнале', D.rows.length === 2 && D.rows.every((r, i) => r.btns[0] && r.btns[0].on === 'finCatOpen(' + i + ')'), D.rows.map(r => r.btns));
  const f = D.foot || { cells: [] };
  ok('[Т] Итого: «2 статьи»; «всё на проекты»; 6 250 000 «план»; 2 250 000 · 36%; 4 000 000 «к оплате»',
    (f.cells[0] || [])[1] === '2 статьи' && (f.cells[1] || [])[0] === 'всё на проекты' && flat((f.cells[2] || [])[0]) === '6250000' && (f.cells[2] || [])[1] === 'план'
      && flat((f.cells[3] || [])[0]) === '2250000' && /36%$/.test((f.cells[3] || [])[1] || '') && flat((f.cells[4] || [])[0]) === '4000000' && (f.cells[4] || [])[1] === 'к оплате', f.cells);
  ok('[Т] значения каждой строки — на одной линии', D.rows.length === 2 && D.rows.concat([f]).every(r => r.tops.length >= 5 && Math.max(...r.tops) - Math.min(...r.tops) <= 1), D.rows.concat([f]).map(r => r.tops));
  ok('под таблицей: название статьи открывает операции, проценты по займам — там же', /открывает её операции в журнале/.test(D.note) && /займам/.test(D.note), D.note);

  const F = await page.evaluate(() => {
    const vis = () => Array.from(document.querySelectorAll('#fn2-panel .fnv-out tbody tr[data-k]')).filter(tr => !tr.hidden).map(tr => tr.querySelector('.fnv-pn').textContent);
    const none = () => { const n = document.querySelector('#fn2-panel .fnv-out tr.fnv-none'); return !!n && !n.hidden; };
    const click = t => { const b = Array.from(document.querySelectorAll('#fn2-panel .fnv-out .fnv-seg2 button')).filter(x => x.textContent.trim().indexOf(t) === 0)[0]; if (b) b.click(); return !!b; };
    const out = {}; click('На проекты'); out.proj = vis(); click('Общие'); out.ag = vis(); out.none = none(); click('Все'); out.all = vis(); return out; });
  ok('[Ф] «На проекты» — обе статьи, «Общие» — ни одной и «Ничего не найдено», «Все» — две',
    String(F.proj) === 'Софт и подписки,Подрядчики' && F.ag.length === 0 && F.none && F.all.length === 2, F);

  const A = await page.evaluate(async () => { const b = document.querySelector('#fn2-panel .fnv-out .fnv-ch [onclick*="finPlanEdit"]'); if (!b) return {};
    b.click(); await new Promise(z => setTimeout(z, 120)); const r = { h: (document.querySelector('#ov-fin .modal-h h3') || {}).textContent, fl: (document.getElementById('fnx-p-fl') || {}).value }; finClose(); return r; });
  ok('[+] «+ Статья» — окно «Новый план», платёж (мы платим)', A.h === 'Новый план' && A.fl === 'out', A);

  const P = D.pays || { rows: [] };
  ok('[Р] «Регулярные платежи · декабрь», «оплачено 2 из 3», «Все платежи →»', P.ttl === 'Регулярные платежи · декабрь' && P.cnt === 'оплачено 2 из 3' && P.all, P);
  ok('[Р] сначала неоплаченный «Видео · Оператор Умар» −4 000 000 «Оплатить», затем Claude и Vercel «оплачено»',
    P.rows.map(x => x.t).join('|') === 'Видео · Оператор Умар|Разработка · Claude|Разработка · Vercel' && flat((P.rows[0] || {}).a) === '−4000000'
      && (P.rows[0] || {}).act === 'Оплатить' && (P.rows[0] || {}).on === "finPayPlan('pU','2026-12-01',4000000)" && (P.rows[1] || {}).act === 'оплачено' && (P.rows[2] || {}).act === 'оплачено', P.rows);
  ok('[Р] подпись платежа: «Подрядчики · на проект»', (P.rows[0] || {}).s === 'Подрядчики · на проект', P.rows[0]);
  ok('[К] «Как вносить» — три шага', D.how === 3, D.how);
  ok('числа сводки — Onest', /Onest/.test(D.font), D.font);

  const U = await page.evaluate(() => { window.FINFX = [{ day: '2026-11-30', rate: 12500 }, { day: '2026-12-13', rate: 12500 }]; fn2Cur('usd');
    const r = document.querySelector('#fn2-panel'), t = r.textContent.replace(/\s+/g, ' ');
    const out = { btn: Array.from(r.querySelectorAll('.fnv-out tbody button')).map(x => x.textContent.replace(/\s+/g, ' ').trim()), sum: /(^|[^а-яё])сум([^а-яё]|$)/i.test(t) };
    fn2Cur('uzs'); window.FINFX = []; renderFinance(); return out; });
  ok('[$] в долларах: «Оплатить $320», слова «сум» нет', U.btn.indexOf('Оплатить $320') >= 0 && !U.sum, U);

  const RO = await page.evaluate(() => { const me = window.__me;
    window.__me = { id: 'u4', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } }; renderFinance();
    const r = document.querySelector('#fn2-panel');
    const out = { tbl: r.querySelectorAll('.fnv-out table button:not(.fn2-rb)').length, pays: r.querySelectorAll('.fnv-pays .fnv-pay button').length,
      add: !!r.querySelector('.fnv-out [onclick*="finPlanEdit"]'), tag: ((r.querySelector('.fnv-pays .fnv-pay .fnv-pay-x') || {}).textContent || '').trim(), done: r.querySelectorAll('.fnv-out .fnv-done').length };
    window.__me = me; renderFinance(); return out; });
  ok('[Чт] только просмотр: нет кнопок оплаты и «+ Статьи», «Всё оплачено» не кнопка-действие, неоплаченный — «не оплачено»',
    RO.tbl === 0 && RO.pays === 0 && !RO.add && RO.tag === 'не оплачено' && RO.done === 0, RO);

  const KV = await page.evaluate(() => {
    // новые массивы, а не push: расчёты конвертов помнят прежний массив операций по ссылке
    const ops0 = FINX.ops, m0 = window.FINM;
    FINX.ops = ops0.concat([{ id: 'kv1', op_date: '2026-12-10', kind: 'expense', amount: 500000, account_id: 'card', category: 'Налоги', created_at: '2026-12-10T06:00:00Z' }]);
    window.FINM = m0.concat([{ id: 'mP', period: _fn2AddMon(finToday().slice(0, 8) + '01', -1), income: 16000000, expense: 2250000, rest: 13750000, closed_at: '2026-11-30T20:00:00Z', undone_at: null,
      distributed: { v: 2, base: 12750000, rows: [{ env: 'eT', kind: 'keep', name: 'Налоги', amount: 637500 }], given: 637500, active: 12112500 } }]);
    renderFinance(); const r = document.querySelector('#fn2-panel'), n = (r.querySelector('.fnv-out .fnv-envout') || {}).textContent || '';
    const sp = Array.from(r.querySelectorAll('.fnv-osum .fnv-kc'))[1], lg = Array.from(r.querySelectorAll('.fnv-osum .fnv-lg2 > span')).map(e => e.textContent.replace(/\s+/g, ' ').trim());
    const out = { n: n.replace(/\s+/g, ' ').trim(), v: sp ? sp.querySelector('.fn2-big').textContent.trim() : '', s: sp ? sp.querySelector('.fnv-ks').textContent.trim() : '', lg };
    FINX.ops = ops0; window.FINM = m0; renderFinance(); return out; });
  ok('[Кв] трата из конверта «Налоги» 500 000 — заметка «Из конвертов потрачено 500 000 — в расходы не входит»', /Из конвертов потрачено 500 000/.test(KV.n) && /в расходы не входит/.test(KV.n), KV);
  ok('[Кв] «Потрачено» прежние 2 250 000 «36% плана · 2 оплаты», в полосе денег конверта нет',
    flat(KV.v) === '2250000' && KV.s === '36% плана · 2 оплаты' && !KV.lg.some(x => /500 000|Налог/.test(x)), KV);

  const B = await page.evaluate(() => { const o0 = FINX.ops;
    FINX.ops = o0.concat([
      { id: 'b1', op_date: '2026-12-05', kind: 'expense', amount: 300000, account_id: 'cash', category: 'Такси', created_at: '2026-12-05T06:00:00Z' },
      { id: 'b2', op_date: '2026-12-06', kind: 'expense', amount: 100000, account_id: 'card', category: 'Софт и подписки', created_at: '2026-12-06T06:00:00Z' },
      { id: 'b3', op_date: '2026-12-07', kind: 'expense', amount: 1500000, account_id: 'card', project_id: 'MP', plan_id: 'pU', plan_period: '2026-12-01', category: 'Подрядчики', created_at: '2026-12-07T06:00:00Z' }]);
    renderFinance(); const r = document.querySelector('#fn2-panel'); const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    const rows = Array.from(r.querySelectorAll('.fnv-out tbody tr[data-k]')).map(tr => ({ n: t(tr.querySelector('.fnv-pn')), c: Array.from(tr.children).map(td => { const c = td.querySelector('.fnv-c2'); return c ? [t(c.children[0]), t(c.children[1])] : [t(td)]; }), done: t(tr.querySelector('.fnv-done')), b: Array.from(tr.querySelectorAll('button:not(.fn2-rb)')).map(t) }));
    const tiles = Array.from(r.querySelectorAll('.fnv-osum .fnv-kc')).map(e => [t(e.querySelector('.fn2-big')), t(e.querySelector('.fnv-ks'))]);
    const lg = Array.from(r.querySelectorAll('.fnv-osum .fnv-lg2 > span')).map(t);
    fnvOutFilter('ag'); const ag = Array.from(document.querySelectorAll('#fn2-panel .fnv-out tbody tr[data-k]')).filter(x => !x.hidden).map(x => t(x.querySelector('.fnv-pn')));
    fnvOutFilter('all'); const foot = Array.from(document.querySelectorAll('#fn2-panel .fnv-out tfoot .fnv-c2')).map(c => t(c.children[0]));
    FINX.ops = o0; renderFinance(); return { rows, tiles, lg, ag, foot }; });
  const bs = B.rows[0] || { c: [] }, bp = B.rows[1] || { c: [], b: [] }, bt = B.rows[2] || { c: [], b: [] };
  ok('[Б] статьи: Софт и подписки | Подрядчики | Такси', B.rows.map(x => x.n).join('|') === 'Софт и подписки|Подрядчики|Такси', B.rows.map(x => x.n));
  ok('[Б] Софт: «на проекты и общий», 104%, осталось 0 «перерасход 100 000», «✓ Всё оплачено»',
    (bs.c[1] || [])[0] === 'на проекты и общий' && flat((bs.c[3] || [])[0]) === '2350000' && /104%$/.test((bs.c[3] || [])[1] || '') && (bs.c[4] || []).join('|') === '0|перерасход 100 000' && bs.done === '✓ Всё оплачено', bs);
  ok('[Б] Подрядчики: 1 500 000 · 38%, осталось 2 500 000 «просрочка 12 дн.», «Оплатить 2,5 млн»',
    flat((bp.c[3] || [])[0]) === '1500000' && /38%$/.test((bp.c[3] || [])[1] || '') && flat((bp.c[4] || [])[0]) === '2500000' && (bp.c[4] || [])[1] === 'просрочка 12 дн.' && bp.b.indexOf('Оплатить 2,5 млн') >= 0, bp);
  ok('[Б] Такси: «общий» · «вне плана», плана нет, осталось «—» «вне плана», кнопки нет',
    (bt.c[1] || []).join('|') === 'общий|вне плана' && (bt.c[2] || [])[0] === '—' && (bt.c[4] || []).join('|') === '—|вне плана' && bt.b.length === 0 && !bt.done, bt);
  ok('[Б] плитки: потрачено 4 150 000 «66% плана · 5 оплат», осталось 2 500 000',
    flat((B.tiles[1] || [])[0]) === '4150000' && (B.tiles[1] || [])[1] === '66% плана · 5 оплат' && flat((B.tiles[2] || [])[0]) === '2500000', B.tiles);
  ok('[Б] легенда: Claude · Vercel · Оператор Умар 1 500 000 · вне плана 400 000 · не оплачено 2 500 000',
    B.lg.join('|') === 'Claude · 1 350 000|Vercel · 900 000|Оператор Умар · 1 500 000|вне плана · 400 000|ещё не оплачено · 2 500 000', B.lg);
  ok('[Б] «Общие» — Софт и Такси; итого «на проекты и общие», к оплате 2 500 000',
    B.ag.join('|') === 'Софт и подписки|Такси' && B.foot[1] === 'на проекты и общие' && flat(B.foot[4]) === '2500000', { ag: B.ag, foot: B.foot });

  const NV = await page.evaluate(() => { window._FINOFF = -1; renderFinance(); const r = document.querySelector('#fn2-panel'); const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    const k = Array.from(r.querySelectorAll('.fnv-osum .fnv-kc'))[2], tr = Array.from(r.querySelectorAll('.fnv-out tbody tr[data-k]')).filter(x => /Подрядчики/.test(x.textContent))[0];
    const out = { l: k ? t(k.querySelector('.fn2-lb')) : '', v: k ? t(k.querySelector('.fn2-big')) : '', s: k ? t(k.querySelector('.fnv-ks')) : '', w: tr ? t(tr.children[4].querySelector('.fnv-c2').children[1]) : '' };
    window._FINOFF = 0; renderFinance(); return out; });
  ok('[Пр] ноябрь: «Не оплачено за месяц» 4 000 000 «без оплаты: 1 платёж», у «Подрядчиков» — «не оплачено»',
    NV.l === 'Не оплачено за месяц' && flat(NV.v) === '4000000' && NV.s === 'без оплаты: 1 платёж' && NV.w === 'не оплачено', NV);

  await page.setViewportSize({ width: 390, height: 844 });
  const PH = await page.evaluate(() => { const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:16px;top:0;width:358px;z-index:99999';
    document.body.appendChild(host); host.innerHTML = fn2Render();
    const ps = Array.from(host.querySelectorAll('.fnv-pay')).map(p => { const tt = p.querySelector('.fnv-pay-t').getBoundingClientRect(), a = p.querySelector('.fnv-pay-a').getBoundingClientRect();
      return { w: Math.round(tt.width), over: a.left < tt.right - 1 && a.top < tt.bottom && a.bottom > tt.top }; });
    const wide = host.scrollWidth; host.remove(); return { ps, wide }; });
  await page.setViewportSize({ width: 1600, height: 1000 });
  ok('[Тл] телефон: у платежа на название ≥ 150 px, сумма не наезжает, страница не шире экрана',
    PH.ps.length === 3 && PH.ps.every(x => x.w >= 150 && !x.over) && PH.wide <= 358, PH);

  const XS = await page.evaluate(() => { const p0 = FINP, o0 = FINX.ops;
    FINP = p0.concat([{ id: "x'1", title: '<img id=xp src=x onerror="window.__x=1">', flow: 'out', amount: 100000, every: 'month', day_of_month: 1,
      category: '<img id=xc src=x onerror="window.__x=1">', counterparty: 'a\'b"c<img id=xk src=x>', starts_on: p0[0].starts_on }]); window.FINP = FINP;
    renderFinance(); const r = document.querySelector('#fn2-panel');
    const btn = Array.from(r.querySelectorAll('.fnv-pays button')).filter(x => /x'1|x\\'1/.test(x.getAttribute('onclick') || ''))[0];
    let parsed = null; try { new Function(btn.getAttribute('onclick')); parsed = true; } catch (e) { parsed = false; }
    const out = { img: r.querySelectorAll('#xp, #xc, #xk, img').length, x: window.__x, parsed, txt: /<img id=xc/.test(r.textContent) };
    window.FINP = p0; FINX.ops = o0; renderFinance(); return out; });
  ok('разметка в статье, контрагенте и названии платежа — текстом; «Оплатить» с кавычкой в id — рабочий вызов',
    XS.img === 0 && XS.x === undefined && XS.parsed === true && XS.txt, XS);
  const G = await page.evaluate(() => { const r = document.querySelector('#fn2-panel');
    return Array.from(r.querySelectorAll('*')).filter(e => { const s = getComputedStyle(e), q = e.getBoundingClientRect(), w = q.width;
      return w >= 4 && w < 40 && Math.abs(w - q.height) <= 2 && parseFloat(s.borderTopLeftRadius) >= w / 2 - 0.5 && s.backgroundColor !== 'rgba(0, 0, 0, 0)'; }).map(e => e.tagName + '.' + e.className).slice(0, 4); });
  ok('кругов нет', G.length === 0, G);
  await page.setViewportSize({ width: 1280, height: 900 });
  const CL = await page.evaluate(async () => { const out = {};
    const cut = () => Array.from(document.querySelectorAll('#fn2-panel .fnv-t .fnv-c2 > *, #fn2-panel .fnv-t .fnv-sp > *, #fn2-panel .fnv-osum .fn2-big, #fn2-panel .fnv-pay-t, #fn2-panel .fnv-pay-a, #fn2-panel .fnv-tw'))
      .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className === 'fnv-tw' ? 'таблица шире рамки' : e.textContent.trim()).slice(0, 4);
    renderFinance(); await new Promise(z => setTimeout(z, 30)); out.x1 = cut();
    FINX.ops.forEach(o => { o.amount *= 10; }); FINP.forEach(p => { p.amount *= 10; });
    renderFinance(); await new Promise(z => setTimeout(z, 30)); out.x10 = cut();
    FINX.ops.forEach(o => { o.amount /= 10; }); FINP.forEach(p => { p.amount /= 10; }); renderFinance();
    return out; });
  ok('на 1280 ничего не обрезано и таблица без прокрутки вбок — и при суммах ×10', CL.x1.length === 0 && CL.x10.length === 0, CL);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
