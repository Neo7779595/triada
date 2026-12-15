/* probe_fnvdash — новый вид «Финансов», этап 2: дашборд (docs/design/finance-redesign.md, раздел 3.1).

   Стенд — общий с описью действий (_finactions_lib.js, вариант «full»), дата прогона 13.12.2026.
   Операции текущего месяца (все 1 декабря): оплаты MATRAS 5 000 000 и Chaqqon 6 000 000 на карту,
   APOLO 4 000 000 и аванс APOLO 1 000 000 наличными, расходы «Софт и подписки» 1 350 000 и 900 000
   на MATRAS, вклад собственника 5 000 000 (мимо прибыли), отменённая аренда 2 000 000 (не считается).
   Те же операции 1 ноября. Счета с нулевым началом. Посчитано на бумаге:
     [И] итог декабря: пришло 5 + 6 + 4 + 1 = 16 000 000; ушло 1 350 000 + 900 000 = 2 250 000;
         чистая прибыль 13 750 000; маржа 13 750 000 / 16 000 000 = 85,9 → 86%; из каждых 100 сум прихода
         100 − 86 = 14 ушли на расходы, 86 остались прибылью. Цель маржи на шкале — 30%.
         Плитки итога по-прежнему читаются как .fn2-k .fn2-big по порядку: 16 000 000 | 2 250 000 | 13 750 000 | 86%.
     [Д] деньги сейчас: наличные 2 × (4 + 1 + 5) = 20 000 000, карта 2 × (5 + 6 − 1,35 − 0,9) = 17 500 000,
         резерв и NUR — 0; всего 37 500 000. На начало декабря было 18 750 000 → «↑ 18 750 000 за месяц».
     [К] куда ушли деньги: одна статья «Софт и подписки» — 2 250 000, 100%.
     [П] проекты декабря по прибыли: Chaqqon 6 000 000 (оплачено 6 из 6 — «Всё оплачено»),
         APOLO 5 000 000 (без регулярного платежа — «≈», «+ Оплата»), MATRAS 2 750 000 (ждём 10 000 000 из 15 —
         «+ Оплата»); итого прибыль 13 750 000. В каждой строке значения стоят на одной линии: центр первой
         строки у всех ячеек совпадает с точностью до 1 px.
     [Ш] шаги месяца — пять в один ряд (верх у всех одинаковый), «N из 5».
     [П6] полгода — шесть месяцев и линия прибыли; ближайшие 30 дней — список и ссылка на окно «30 дней».
     [Кв] конверты — плитки NUR 10% и Налоги 5%.
     [Е] прежние блоки на месте: «Кто должен», «Концентрация прибыли», прогноз следующего месяца — в ряду .fn2-g3,
         прогноз третьим.
     [В] числа набраны Onest; на дашборде нет кругов (нет видимых элементов со скруглением 50%).
     [И+] по плану пришло (21 − 10) / 21 = 52%; по плану оплачено (6,25 − 4) / 6,25 = 36%.
     [$] курс 12 500: «+ Оплата $800»; ни одной сокращённой суммы без «$», нет слова «сум»; «из каждых $100 прихода».
     [Пр] прошлый месяц: у срока MATRAS «срок 1 ноя» без «сегодня» и «через N дней».
     [Ф] «Ждём оплату» — только MATRAS; поиск «apo» — только APOLO, поле не теряет фокус; очистили — три строки.
     [−] расход ещё 30 000 000: ушло 32 250 000 при 16 000 000, маржа −102% → «расходы больше прихода … ушло 202».
     [Чт] только просмотр: в таблице проектов нет кнопок и «Всё оплачено», в конвертах нет «Распределить».
     [Об] на 1280 ни одна надпись в таблице проектов не обрезана.
     [И2] итог месяца в новом виде (макет «Дашборд · Маржа», вариант Б): три плитки без знаков «−» и «=» между ними;
          у каждой — полгода столбиками (6, декабрь выделен) и «1–13 ноября — …» (тот же отрезок, что у стрелки):
          16 000 000 · 2 250 000 · 13 750 000 (числом целиком, как прежняя строка «1–13 ноября …»). Полоса плана: «52% плана · ждём 10 млн», «36% плана оплачено · осталось 4 млн».
          У прибыли вместо полосы — «к распределению 12 750 000» (13 750 000 − аванс 1 000 000) и «делим с 1 января».
          Маржа — полосой во всю ширину: 86% (выше цели — зелёная), «выше цели на 56 п.п.», шкала до 100% (86 > 50),
          цель отмечена на 30%; полгода маржи: июль–октябрь без прихода «—», ноябрь 86, декабрь 86; «1–13 ноября — 86%».
          Без прихода (все операции декабря отменены): маржа «—», «в декабре прихода не было — маржу не из чего считать».
     [И3] прошлый период отличается от текущего: расход 4 000 000 1 ноября → в ноябре ушло 2 250 000 + 4 000 000 = 6 250 000,
          прибыль 16 000 000 − 6 250 000 = 9 750 000, маржа 9 750 000 / 16 000 000 = 60,9 → 61%; у плиток
          «1–13 ноября — 16 000 000 | 6 250 000 | 9 750 000», у маржи «↑ 25 п.п.» (86 − 61), полгода «— — — — 61 86», «1–13 ноября — 61%».
          Ниже цели: расход ещё 10 000 000 в декабре → ушло 12 250 000, прибыль 3 750 000, маржа 23,4 → 23%: жёлтая,
          «ниже цели на 7 п.п.», шкала до 50%, заполнено 23 / 50 = 46%.
          Ровно на цели: расход ещё 9 000 000 → прибыль 4 750 000, маржа 29,7 → 30%: «ровно на цели», зелёная.
          Убыток (расход ещё 30 000 000, см. [−]): прибыль 16 000 000 − 32 250 000 = −16 250 000 — полоса красная,
          «убыток: расходы больше прихода», столбик декабря у прибыли красный, подсказка «…: −16 250 000», а не «0».
          На 1180 и 1101 (планшет) подписи шкалы маржи не налезают друг на друга — при 86% и при 30%. */
const { chromium } = require('playwright');
const { seed } = require('./_finactions_lib');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch({ args: ['--font-render-hinting=full'] });   /* полный хинтинг, как в CI: цифры там шире на ~4 %; знаки из системных шрифтов (≈) на CI могут быть ещё шире */
  const page = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.clock.install({ time: new Date('2026-12-13T12:00:00+05:00') });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await seed(page, 'full');
  await page.evaluate(() => { finClose(); window._FINOFF = 0; window._FN2TAB = 'dash'; renderFinance(); });
  await page.waitForTimeout(100);

  const D = await page.evaluate(() => {
    const r = document.querySelector('#content-ag #fn2-panel'); if (!r) return null;
    const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    const q = s => r.querySelector(s), qa = s => Array.from(r.querySelectorAll(s));
    const order = qa(':scope > *').map(e => (Array.from(e.classList).filter(c => /^fnv-|^fn2-g3$|^fn2-guide$/.test(c))[0] || e.className));
    const money = qa('.fn2-card').filter(c => /Деньги сейчас/.test(c.textContent))[0];
    const where = q('.fnv-where');
    const proj = q('.fnv-proj');
    const rows = proj ? Array.from(proj.querySelectorAll('tbody tr[data-n]')) : [];
    const rowInfo = rows.map(tr => {
      const tops = Array.from(tr.children).map(td => { const l1 = td.querySelector('.fnv-c2 > :first-child'); if (!l1) return null; const q = l1.getBoundingClientRect(); return Math.round(q.top + q.height / 2); }).filter(v => v != null);
      return { name: t(tr.querySelector('.fnv-pn')), txt: t(tr), tops: tops };
    });
    const steps = qa('.fn2-guide .fn2-st').map(s => Math.round(s.getBoundingClientRect().top));
    const g3 = qa('.fn2-g3 > .fn2-card .fn2-lb').map(e => t(e));
    const flow = q('.fnv-flow'), soon = q('.fnv-soon');
    const envs = qa('.fnv-env-t').map(e => t(e));
    const big = q('.fn2-big');
    const circles = qa('*').filter(e => { const s = getComputedStyle(e), w = e.getBoundingClientRect().width;
      const hh = e.getBoundingClientRect().height; return w >= 4 && w < 40 && Math.abs(w - hh) <= 2 && (s.borderRadius === '50%' || parseFloat(s.borderTopLeftRadius) >= w / 2 - 0.5) && s.backgroundColor !== 'rgba(0, 0, 0, 0)'; }).map(e => e.tagName + '.' + e.className + ' в ' + (e.parentElement ? e.parentElement.className : '')).slice(0, 5);
    return {
      order, kpi: qa('.fn2-k .fn2-big').map(e => t(e)), lbls: qa('.fn2-k .fn2-lb').map(e => t(e)),
      share: t(q('.fnv-share')), target: t(q('.fnv-target')), ks: qa('.fnv-sum .fnv-ks').map(t),
      money: money ? { big: t(money.querySelector('.fn2-big')), delta: t(money.querySelector('.fnv-delta')), chips: Array.from(money.querySelectorAll('.fnv-chip')).map(t), spark: !!money.querySelector('svg path') } : null,
      where: where ? Array.from(where.querySelectorAll('.fnv-wr-row')).map(t) : null,
      rows: rowInfo, foot: proj ? t(proj.querySelector('tfoot')) : '',
      steps, prog: t(q('.fn2-guide .fn2-prog')), g3,
      flow: flow ? { cols: flow.querySelectorAll('.fnv-fm').length, line: !!flow.querySelector('svg polyline, svg path.fnv-pl') } : null,
      soon: soon ? { rows: soon.querySelectorAll('.fnv-soon-r').length, link: !!soon.querySelector('[onclick*="fn2Upcoming"]') } : null,
      envs, font: big ? getComputedStyle(big).fontFamily : '', circles
    };
  });
  ok('дашборд начинается с карточки «Деньги сейчас»', !!D && D.order[0] === 'fnv-hero' && !!D.money, D && D.order);
  ok('порядок сверху вниз: деньги, итог, шаги, полгода и 30 дней, проекты, конверты, прежние блоки',
    D && D.order.join('|') === 'fnv-hero|fnv-sum|fn2-guide|fnv-row|fnv-proj|fnv-envs|fn2-g3', D && D.order);

  console.log('[И] итог месяца');
  ok('плитки итога по порядку: 16 000 000 | 2 250 000 | 13 750 000 | 86%', D && D.kpi.join('|') === '16 000 000|2 250 000|13 750 000|86%', D && D.kpi);
  ok('подписи: Пришло · Ушло · Чистая прибыль · Маржа декабря', D && D.lbls.join('|') === 'Пришло|Ушло|Чистая прибыль|Маржа декабря', D && D.lbls);
  ok('из каждых 100 сум прихода 14 ушли на расходы, 86 остались прибылью', D && /14 ушли на расходы/.test(D.share) && /86 остались прибылью/.test(D.share), D && D.share);
  ok('на шкале маржи отмечена цель 30%', D && /цель 30%/.test(D.target), D && D.target);
  ok('по плану пришло (21 − 10) / 21 = 52%, оплачено (6,25 − 4) / 6,25 = 36%', D && /52% плана/.test(D.ks.join(' ')) && /36% плана оплачено/.test(D.ks.join(' ')), D && D.ks);

  console.log('[И2] итог месяца, новый вид');
  const S2 = await page.evaluate(() => { const r = document.querySelector('#fn2-panel .fnv-sum'); const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const tiles = Array.from(r.querySelectorAll('.fnv-sk')).map(k => ({ bars: k.querySelectorAll('.fnv-sb i').length, now: k.querySelectorAll('.fnv-sb i.now').length,
      prev: t(k.querySelector('.fnv-sk-p')), plan: Array.from(k.querySelectorAll('.fnv-sk-g .fnv-ks')).map(t).join(' · ') }));
    const m = r.querySelector('.fnv-mgs');
    return { ops: r.querySelectorAll('.fnv-op').length, tiles,
      mg: m ? { v: t(m.querySelector('.fn2-big')), cls: m.className, st: t(m.querySelector('.fnv-mgs-st')), max: t(Array.from(m.querySelectorAll('.fnv-mgs-sc .fnv-n')).pop()),
        tgt: (m.querySelector('.fnv-mgs-tg') || {}).style ? m.querySelector('.fnv-mgs-tg').style.left : '', fill: (m.querySelector('.fnv-mgs-f') || {}).style ? m.querySelector('.fnv-mgs-f').style.width : '',
        six: Array.from(m.querySelectorAll('.fnv-mgs-ml b')).map(t), prev: t(m.querySelector('.fnv-mgs-p')) } : null }; });
  ok('[И2] между плитками итога нет знаков «−» и «=»', S2.ops === 0, S2.ops);
  ok('[И2] у каждой из трёх плиток — шесть месяцев столбиками, текущий выделен', S2.tiles.length === 3 && S2.tiles.every(k => k.bars === 6 && k.now === 1), S2.tiles);
  ok('[И2] «1–13 ноября — 16 000 000 | 2 250 000 | 13 750 000» (число целиком, как прежняя строка прошлого месяца)', S2.tiles.map(k => k.prev).join('|') === '1–13 ноября — 16 000 000|1–13 ноября — 2 250 000|1–13 ноября — 13 750 000', S2.tiles.map(k => k.prev));
  ok('[И2] полоса плана: «52% плана · ждём 10 млн», «36% плана оплачено · осталось 4 млн»; у прибыли — «к распределению 12 750 000 · делим с 1 января»',
    S2.tiles.map(k => k.plan).join('|') === '52% плана · ждём 10 млн|36% плана оплачено · осталось 4 млн|к распределению 12 750 000 · делим с 1 января', S2.tiles.map(k => k.plan));
  ok('[И2] маржа — полосой: 86%, зелёная, «выше цели на 56 п.п.»', S2.mg && S2.mg.v === '86%' && /\bpos\b/.test(S2.mg.cls) && S2.mg.st === 'выше цели на 56 п.п.', S2.mg);
  ok('[И2] шкала до 100% (86 > 50): заполнено 86%, цель на 30%', S2.mg && S2.mg.max === '100%' && S2.mg.fill === '86%' && S2.mg.tgt === '30%', S2.mg);
  ok('[И2] полгода маржи: — — — — 86 86; «1–13 ноября — 86%»', S2.mg && S2.mg.six.join('|') === '—|—|—|—|86|86' && S2.mg.prev === '1–13 ноября — 86%', S2.mg);
  const NI = await page.evaluate(() => { const o0 = window.FINX.ops, d = finToday().slice(0, 8);
    window.FINX.ops = o0.map(o => String(o.op_date).slice(0, 8) === d ? Object.assign({}, o, { voided_at: d + '05T00:00:00Z' }) : o); renderFinance();
    const m = document.querySelector('#fn2-panel .fnv-mgs'), t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const out = { v: t(m && m.querySelector('.fn2-big')), st: t(m && m.querySelector('.fnv-mgs-st')) }; window.FINX.ops = o0; renderFinance(); return out; });
  ok('[И2] без прихода: маржа «—», «в декабре прихода не было — маржу не из чего считать»', NI.v === '—' && NI.st === 'в декабре прихода не было — маржу не из чего считать', NI);

  console.log('[И3] прошлый период, ниже цели, ровно на цели, ширина планшета');
  const sumOf = () => { const r = document.querySelector('#fn2-panel .fnv-sum'), t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '', m = r.querySelector('.fnv-mgs');
    const sc = Array.from(m.querySelectorAll('.fnv-mgs-sc span')).map(e => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    return { prev: Array.from(r.querySelectorAll('.fnv-sk-p')).map(t), v: t(m.querySelector('.fn2-big')), cls: m.className, st: t(m.querySelector('.fnv-mgs-st')),
      chip: t(m.querySelector('.fnv-mgs-n .fnv-dchip')), six: Array.from(m.querySelectorAll('.fnv-mgs-ml b')).map(t), mp: t(m.querySelector('.fnv-mgs-p')),
      max: t(Array.from(m.querySelectorAll('.fnv-mgs-sc .fnv-n')).pop()), fill: m.querySelector('.fnv-mgs-f').style.width,
      prBar: (() => { const i = r.querySelector('.fnv-sk.res .fnv-sb i.now'); return i ? { cls: i.className, title: i.title } : null; })(),
      overlap: sc.some((q, i) => i > 0 && q.left < sc[i - 1].right - 0.5) }; };
  const withExp = (day, amt, w) => page.evaluate(([day, amt, w, f]) => { const d = finToday().slice(0, 5) + day;
    window.FINX.ops.push({ id: 'x' + day, op_date: d, kind: 'expense', amount: amt, account_id: 'card', category: 'Аренда', created_at: d + 'T09:00:00Z' });
    renderFinance(); const out = (0, eval)('(' + f + ')')(); window.FINX.ops = window.FINX.ops.filter(o => o.id !== 'x' + day); renderFinance(); return out; }, [day, amt, w, sumOf.toString()]);
  const NV = await page.evaluate(f => { const o0 = window.FINX.ops; window.FINX.ops = o0.concat([{ id: 'nov', op_date: '2026-11-01', kind: 'expense', amount: 4000000, account_id: 'card', category: 'Аренда', created_at: '2026-11-01T09:00:00Z' }]);
    renderFinance(); const out = (0, eval)('(' + f + ')')(); window.FINX.ops = o0; renderFinance(); return out; }, sumOf.toString());
  ok('[И3] «1–13 ноября — 16 000 000 | 6 250 000 | 9 750 000» — прошлый период, а не текущий', NV.prev.join('|') === '1–13 ноября — 16 000 000|1–13 ноября — 6 250 000|1–13 ноября — 9 750 000', NV.prev);
  ok('[И3] маржа 86% против 61% в ноябре — «↑ 25 п.п.»; полгода «— — — — 61 86»; «1–13 ноября — 61%»', NV.chip === '↑ 25 п.п.' && NV.six.join('|') === '—|—|—|—|61|86' && NV.mp === '1–13 ноября — 61%', NV);
  const WR = await withExp('12-01', 10000000);
  ok('[И3] маржа 23%: жёлтая, «ниже цели на 7 п.п.», шкала до 50%, заполнено 46%', WR.v === '23%' && /\bwarn\b/.test(WR.cls) && WR.st === 'ниже цели на 7 п.п.' && WR.max === '50%' && WR.fill === '46%', WR);
  const TG = await withExp('12-01', 9000000);
  ok('[И3] маржа ровно 30%: «ровно на цели», зелёная', TG.v === '30%' && /\bpos\b/.test(TG.cls) && TG.st === 'ровно на цели', TG);
  const LS = await withExp('12-01', 30000000);
  ok('[И3] убыток: полоса красная, «убыток: расходы больше прихода»; столбик декабря у прибыли красный, «…: −16 250 000»',
    /\bneg\b/.test(LS.cls) && LS.st === 'убыток: расходы больше прихода' && LS.prBar && /\bneg\b/.test(LS.prBar.cls) && /: −16 250 000$/.test(LS.prBar.title), LS);
  const OV = [];
  for (const w of [1180, 1101]) { await page.setViewportSize({ width: w, height: 1000 }); await page.evaluate(() => renderFinance());
    const a = await page.evaluate(f => (0, eval)('(' + f + ')')(), sumOf.toString()), b2 = await withExp('12-01', 9000000);
    OV.push({ w, at86: a.overlap, at30: b2.overlap }); }
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.evaluate(() => renderFinance());
  ok('[И3] на 1180 и 1101 подписи шкалы маржи не налезают друг на друга (86% и 30%)', OV.every(o => !o.at86 && !o.at30), OV);

  console.log('[Д] деньги сейчас');
  ok('карточка «Деньги сейчас»: 37 500 000', D && D.money && D.money.big === '37 500 000', D && D.money);
  ok('за месяц ↑ 18 750 000 (знак — стрелкой, как в макете)', D && D.money && D.money.delta === '↑ 18 750 000 за месяц', D && D.money && D.money.delta);
  ok('счета чипами: Наличные 20 000 000, Операционная карта 17 500 000', D && D.money && D.money.chips.some(c => /Наличные/.test(c) && /20 000 000/.test(c))
    && D.money.chips.some(c => /Операционная карта/.test(c) && /17 500 000/.test(c)), D && D.money && D.money.chips);
  ok('график остатка за месяц нарисован', D && D.money && D.money.spark);

  console.log('[К] куда ушли деньги');
  ok('одна статья: Софт и подписки — 2 250 000, 100%', D && D.where && D.where.length === 1 && /Софт и подписки/.test(D.where[0]) && /2 250 000/.test(D.where[0]) && /100%/.test(D.where[0]), D && D.where);

  console.log('[П] проекты месяца');
  ok('три проекта по прибыли: Chaqqon, APOLO, MATRAS', D && D.rows.map(r => r.name).join('|') === 'Chaqqon.agency|APOLO|MATRAS PREMIER', D && D.rows.map(r => r.name));
  ok('Chaqqon — всё оплачено', D && D.rows[0] && /Всё оплачено/.test(D.rows[0].txt), D && D.rows[0]);
  ok('APOLO — без регулярного платежа: «≈», «+ Оплата»', D && D.rows[1] && /≈/.test(D.rows[1].txt) && /\+ Оплата/.test(D.rows[1].txt), D && D.rows[1]);
  ok('MATRAS — ждём 10 000 000, «+ Оплата»', D && D.rows[2] && /10 000 000/.test(D.rows[2].txt) && /\+ Оплата/.test(D.rows[2].txt), D && D.rows[2]);
  ok('итого прибыль 13 750 000', D && /13 750 000/.test(D.foot), D && D.foot);
  ok('в каждой строке значения на одной линии: центры первой строки ячеек совпадают (±1 px)', D && D.rows.length === 3 && D.rows.every(r => r.tops.length >= 4 && Math.max(...r.tops) - Math.min(...r.tops) <= 1), D && D.rows.map(r => r.tops));

  console.log('[Ш] шаги, полгода, 30 дней, конверты, прежние блоки');
  ok('пять шагов в один ряд', D && D.steps.length === 5 && Math.max(...D.steps) - Math.min(...D.steps) <= 1, D && D.steps);
  ok('счётчик шагов «N из 5»', D && /\d из 5/.test(D.prog), D && D.prog);
  ok('полгода — шесть месяцев и линия прибыли', D && D.flow && D.flow.cols === 6 && D.flow.line, D && D.flow);
  ok('ближайшие 30 дней — список и ссылка на окно', D && D.soon && D.soon.rows >= 1 && D.soon.link, D && D.soon);
  ok('конверты — плитки NUR и Налоги', D && D.envs.join('|') === 'NUR|Налоги', D && D.envs);
  ok('прежние блоки: Кто должен, Концентрация прибыли, прогноз третьим', D && D.g3.length === 3 && /^Кто должен/.test(D.g3[0]) && /^Концентрация прибыли/.test(D.g3[1]) && /прогноз/.test(D.g3[2]), D && D.g3);

  console.log('[$] режим $ (курс 12 500)');
  const U = await page.evaluate(() => { window.FINFX = [{ day: '2026-11-30', rate: 12500 }, { day: '2026-12-13', rate: 12500 }]; fn2Cur('usd');
    const r = document.querySelector('#fn2-panel'), txt = r.textContent.replace(/\s+/g, ' ');
    const btn = Array.from(r.querySelectorAll('.fnv-proj button')).map(b => b.textContent.replace(/\s+/g, ' ').trim()).filter(x => /Оплата/.test(x));
    const bare = (txt.match(/(^|[^$\d,])\d+(,\d+)? (млн|млрд|тыс)/g) || []).slice(0, 3);
    const out = { btn, bare, som: / сум\b|100 сум/.test(txt), share: (r.querySelector('.fnv-share') || {}).textContent || '' };
    fn2Cur('uzs'); window.FINFX = []; renderFinance(); return out; });
  ok('кнопка «+ Оплата $800» (10 000 000 / 12 500)', U.btn.indexOf('+ Оплата $800') >= 0, U.btn);
  ok('в $ нет сокращённых сумм без «$» и слова «сум»', U.bare.length === 0 && !U.som, U);
  ok('«из каждых $100 прихода»', /\$100 прихода/.test(U.share), U.share);

  console.log('[Пр] прошлый месяц');
  const PM = await page.evaluate(() => { window._FINOFF = -1; renderFinance(); const r = document.querySelector('#fn2-panel .fnv-proj');
    const tx = r ? r.textContent.replace(/\s+/g, ' ') : ''; window._FINOFF = 0; renderFinance(); return tx; });
  ok('в прошлом месяце у срока нет «сегодня» и «через N дней»', PM && !/сегодня|через \d/.test(PM) && /срок 1 ноя/.test(PM), PM.slice(0, 200));

  console.log('[Ф] фильтр и поиск');
  const FL = await page.evaluate(() => { const vis = () => Array.from(document.querySelectorAll('#fn2-panel .fnv-proj tbody tr')).filter(x => !x.hidden).map(x => (x.querySelector('.fnv-pn') || {}).textContent);
    const btn = Array.from(document.querySelectorAll('#fn2-panel .fnv-seg2 button')).find(b => /Ждём оплату/.test(b.textContent)); btn.click();
    const wait = vis(); fnvProjFilter('all');
    const inp = document.getElementById('fnv-pq'); inp.focus(); inp.value = 'apo'; inp.dispatchEvent(new Event('input'));
    const q = vis(), focus = document.activeElement === inp; inp.value = ''; inp.dispatchEvent(new Event('input'));
    return { wait, q, focus, all: vis().length }; });
  ok('«Ждём оплату» — одна строка, MATRAS PREMIER', FL.wait.join('|') === 'MATRAS PREMIER', FL.wait);
  ok('поиск «apo» — только APOLO, поле не теряет фокус', FL.q.join('|') === 'APOLO' && FL.focus, FL);
  ok('поиск очищен — снова три строки', FL.all === 3, FL.all);

  console.log('[−] прибыль ниже нуля');
  const NG = await page.evaluate(() => { const d = finToday().slice(0, 8) + '01';
    window.FINX.ops.push({ id: 'big', op_date: d, kind: 'expense', amount: 30000000, account_id: 'card', category: 'Аренда', created_at: d + 'T09:00:00Z' });
    renderFinance(); const sh = (document.querySelector('#fn2-panel .fnv-share') || {}).textContent || '';
    window.FINX.ops = window.FINX.ops.filter(o => o.id !== 'big'); renderFinance(); return sh.replace(/\s+/g, ' '); });
  ok('расход 32 250 000 при приходе 16 000 000: маржа −102% → «на каждые 100 сум прихода ушло 202»', /Расходы больше прихода/.test(NG) && /ушло 202/.test(NG), NG);

  console.log('[Чт] только просмотр');
  const RO = await page.evaluate(() => { const me = window.__me; window.__me = { id: 'u4', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } };
    window.tMe = () => window.__me; renderFinance(); const r = document.querySelector('#fn2-panel');
    const out = { pay: r ? r.querySelectorAll('.fnv-proj button.fnv-btn, .fnv-done').length : -1, dist: r ? /Распределить/.test((r.querySelector('.fnv-envs') || {}).textContent || '') : null };
    window.__me = me; window.tMe = () => window.__me; renderFinance(); return out; });
  ok('без права правки — в проектах нет кнопок и «Всё оплачено», нет «Распределить»', RO.pay === 0 && RO.dist === false, RO);

  console.log('[Об] на 1280 в ячейках ничего не обрезано');
  await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(() => renderFinance());
  /* Любая надпись с многоточием, которой не хватило целого пикселя (ширины
     браузер отдаёт округлёнными, поэтому без допуска). Шрифты — свои
     (/fonts/v1), те же, что у людей, так что ширина надписей настоящая. */
  const CUT = await page.evaluate(() => Array.from(document.querySelectorAll('#fn2-panel .fnv-proj .fnv-t *'))
    .filter(e => getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth).map(e => e.textContent.trim().slice(0, 30) + ' (' + e.scrollWidth + '>' + e.clientWidth + ')'));
  ok('ни одна надпись в таблице проектов не обрезана', CUT.length === 0, CUT);
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.evaluate(() => renderFinance());

  console.log('[В] вид');
  ok('числа набраны Onest', D && /^"?Onest/.test(D.font), D && D.font);
  ok('кругов нет', D && D.circles.length === 0, D && D.circles);
  const AV = await page.evaluate(async () => { const p = PROJECTS.find(x => String(x.id) === 'AP'); if (!p) return 'нет APOLO'; p.logoUrl = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
    window._FN2TAB = 'dash'; renderFinance(); await new Promise(z => setTimeout(z, 30));
    return Array.from(document.querySelectorAll('#fn2-panel .fnv-proj tbody tr[data-n]')).map(tr => { const a = tr.querySelector('.fnv-av'); return a ? (a.querySelector('img') ? 'img' : a.textContent.trim()) : '?'; }).join('|'); });
  ok('[П] у проекта с логотипом — логотип: Chaqqon «C», APOLO — логотип, MATRAS «M»', AV === 'C|img|M', AV);
  ok('ошибок на странице нет', errs.length === 0, errs.slice(0, 3));

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
