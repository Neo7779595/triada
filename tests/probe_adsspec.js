/* probe_adsspec — экран специалиста с выгрузкой Meta. Числа придуманы и посчитаны вручную.
   Охраняет: стрелки у цен и ROAS (цена выросла — красная, упала — зелёная; считаются по сумме половин, а не по дням),
   цену и ROAS под каждым объявлением, «Показать все», статусы словами, «в среднем за день» по дням, а не по строкам.
   И то, что клиенту уходит ровно то же, что раньше. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 900 } }), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    window.toast = () => { }; window.ADS_ON = true; window.LIVE = false; const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = []; window.agIsOwner = () => true; window.agCanEditProject = () => true;
    PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS; openProject(0);
    const o = {}, sp = x => String(x).replace(/[\u00a0\u202f]/g, ' '), load = async t => { utOpen(); await utFile(new File([t], 'Meta.csv')); }, box = () => document.getElementById('ut-b'), z = i => ('0' + i).slice(-2), wait = t => new Promise(r => setTimeout(r, t));
    const tiles = () => Object.fromEntries([...document.querySelectorAll('.ut-tile')].map(t => { const d = t.querySelector('.utc-d'); return [t.querySelector('.utd-th span').textContent, d ? [sp(d.textContent), d.classList.contains('up') ? 'зелёная' : d.classList.contains('dn') ? 'красная' : 'серая', d.title] : null]; }));
    const card = rx => [...document.querySelectorAll('.utd-c .ut-card')].find(c => rx.test(c.querySelector('h4').textContent)), rows = rx => { const c = card(rx); return c ? [...c.querySelectorAll('.ut-br')].map(e => sp(e.innerText).replace(/\s*\n\s*/g, ' | ')) : null; }, metric = h => utSet('m', UT.T.metrics.findIndex(c => c.h === h));
    /* 10 дней. Ролик (покупки): первые пять дней 20 USD и 4 покупки по 50, вторые — 30 USD и 3 покупки по 50, на 7-й день покупок нет.
       Цена: 100/20 = 5 → 150/12 = 12,5 (+150 %). ROAS: 1000/100 = 10 → 600/150 = 4 (−60 %).
       Форма (заявки): 20 USD и 2 заявки → 20 USD и 4 заявки. Цена: 10 → 5 (−50 %).
       Акция (покупки): только 9-й и 10-й день, 5 USD и 1 покупка по 90. С ней вторая половина: 160/14 = 11,4286 (+129 %), ROAS 780/160 = 4,875 (−51 %). */
    let t = 'День;Название кампании;Название объявления;ID объявления;Показ рекламы;Сумма затрат (USD);Показы;Клики по ссылке;Результаты;Индикатор результата;Ценность конверсии покупок;ROAS (окупаемость инвестиций в рекламу) для покупок\n';
    const S = 'actions:offsite_conversion.fb_pixel_purchase', L = 'actions:onsite_conversion.lead_grouped';
    for (let i = 1; i <= 10; i++) { const two = i > 5, n = two ? i === 7 ? 0 : 3 : 4, s = two ? 30 : 20;
      t += ['2026-11-' + z(i), 'Продажи', 'Ролик', '120210000000000101', 'active', s, 1000, 50, n || '', n ? S : '', n ? n * 50 : '', n ? n * 50 / s : ''].join(';') + '\n';
      t += ['2026-11-' + z(i), 'Опт', 'Форма', '120210000000000202', 'active', 20, 1000, 40, two ? 4 : 2, L, '', ''].join(';') + '\n';
      if (i > 8) t += ['2026-11-' + z(i), 'Акция', 'Скидка', '120210000000000303', 'inactive', 5, 500, 20, 1, S, 90, 18].join(';') + '\n'; }
    await load(t); o.ask = UT.T.ask.length; o.t = tiles(); o.txt = sp(box().innerText);
    metric('Расход'); await wait(60); o.ads = rows(/по объявлениям/); o.snap = null;
    metric('Покупки'); await wait(60); o.buy = rows(/по объявлениям/); o.goal = rows(/^Показ рекламы$|^Результат$/); o.goalS = document.querySelectorAll('.utd-c .ut-br-s').length; metric('Цена покупки'); await wait(60); o.pr = rows(/объявлени/i);
    metric('Расход'); const camp = UT.T.dims.find(d => /^кампани/i.test(d.h)); utFilter(camp.i, 'Продажи'); await wait(60); o.one = tiles(); utReset();
    /* за день: Ролик 250/10 = 25, Форма 200/10 = 20, Скидка 10/2 = 5 */
    utSet('avg', 1); await wait(60); o.day = rows(/по объявлениям/); o.camp = rows(/по кампаниям/); o.seg = [...document.querySelectorAll('.ut-seg button')].map(e => e.textContent); o.cap = card(/по объявлениям/).querySelector('.ut-ch span').textContent; utSet('avg', 0);
    /* статус словами везде, где он виден; фильтр работает */
    await wait(60); const st = UT.T.dims.find(d => /Показ рекламы/.test(d.h)); utFold(st.i); utFilter(st.i, 'inactive'); await wait(60); o.st = sp(box().innerText); o.html = /(^|[^a-z_-])(in)?active([^a-z_-]|$)/i.test([...box().querySelectorAll('*')].flatMap(e => [e.title, e.dataset && e.dataset.tip, e.getAttribute('aria-label'), e.childElementCount ? '' : e.textContent]).filter(Boolean).join('\n')); o.n = utPick().length; o.val = st.vals.join(); utReset();
    /* клиенту: числа и подписи прежние, статус — как в файле */
    utRep(); UT.T.metrics.forEach(m => UT.rep.m[m.key] = true); UT.T.dims.forEach(d => UT.rep.d[d.key] = true); const P = utSnap(); utSet('avg', 1); const P2 = utSnap(); utSet('avg', 0); o.same = JSON.stringify(P) === JSON.stringify(P2); o.how = P.m.map(x => x.t + ':' + x.how).join('|'); o.cl = JSON.stringify(P); utRepOff();
    /* 14 объявлений по двум строкам в день: строк вдвое больше, чем дней. Объявление k тратит k USD в строке: за день 2k */
    let q = 'День;Название кампании;Название объявления;Площадка;Сумма затрат (USD);Показы;Клики по ссылке;Результаты;Индикатор результата\n'; for (let i = 1; i <= 3; i++) for (let k = 1; k <= 14; k++) for (const pl of ['Лента', 'Истории']) q += ['2026-11-' + z(i), 'К' + k % 2, 'Креатив ' + z(k), pl, k, 100, 5, 1, L].join(';') + '\n';
    await load(q); metric('Расход'); await wait(900); const all = () => card(/по объявлениям/).querySelector('.ut-all'); o.n12 = rows(/по объявлениям/).length; o.b1 = all() && all().textContent; if (all()) { all().focus(); all().click(); } await wait(60); o.n14 = rows(/по объявлениям/); o.b2 = all() && [all().textContent, all().getAttribute('aria-expanded'), document.activeElement === all()]; if (all()) all().click(); await wait(60); o.back = rows(/по объявлениям/).length;
    utSet('avg', 1); await wait(60); o.dbl = rows(/по объявлениям/)[0]; o.over = [...box().querySelectorAll('.ut-br-s')].filter(e => e.scrollWidth > e.clientWidth + 1).length;
    /* без дней делить не на что: переключателя нет */
    await load('Название кампании;Сумма затрат (USD);Показы;Клики;Результаты;Индикатор результата\nА;10;100;5;2;' + L + '\nБ;20;100;5;2;' + L + '\nВ;30;100;5;0;' + L + '\n'); metric('Расход'); await wait(60); o.nod = [...document.querySelectorAll('.ut-seg button')].length; o.zero = sp(box().innerText);
    /* обычная таблица, не реклама: дни есть — среднее за день; цен под строками нет */
    await load('Дата;Филиал;Выручка\n' + [1, 2, 3, 4].map(i => `0${i}.12.2026;Центр;100\n0${i}.12.2026;Центр;50\n0${i}.12.2026;Юг;30\n`).join('')); utSet('avg', 1); await wait(60); o.bizS = [...document.querySelectorAll('.ut-seg button')].map(e => e.textContent).pop();
    o.biz = [...box().querySelectorAll('.utd-c .ut-br')].map(e => sp(e.innerText).replace(/\s*\n\s*/g, ' | '));
    /* что значит дата: неделя, месяц, весь период. 700 в неделю — не «700 в день» */
    const seg = async (t, h, avg) => { await load(t); metric(h); if (avg) utSet('avg', 1); await wait(40); return ([...document.querySelectorAll('.ut-seg button')].map(e => e.textContent).pop() || 'нет') + (avg ? ' ' + [...box().querySelectorAll('.utd-c .ut-br')].map(e => sp(e.innerText).replace(/\s*\n\s*/g, ' | ')).join(' ; ') : ''); };
    const wk = (h, ds, x) => h + ';Кампания;Расход;Показы;Клики\n' + ds.map(d => d + ';А;700;1000;50\n' + d + ';Б;350;1000;50\n').join('');
    o.step = [await seg(wk('Неделя', ['2026-11-02', '2026-11-09', '2026-11-16']), 'Расход', 1), await seg(wk('Месяц', ['2026-08-01', '2026-09-01', '2026-10-01']), 'Расход', 1), await seg(wk('Дата начала отчетности;Дата окончания отчетности', ['2026-11-01;2026-11-30']), 'Расход', 1), await seg(wk('Дата', ['2026-11-01']), 'Расход', 1), await seg(wk('Дата', ['2026-11-01', '2026-11-02', '']), 'Расход', 1)];
    /* реклама шла 10 дней, покупки записаны в двух: 10 / 10 = 1, а не 5 */
    o.gap = await seg('День;Кампания;Расход;Показы;Клики;Покупки\n' + [...Array(10)].map((_, i) => '2026-11-' + z(i + 1) + ';А;10;1000;50;' + (i < 2 ? 5 : '') + '\n2026-11-' + z(i + 1) + ';Б;10;1000;50;1\n').join(''), 'Покупки', 1);
    await load('Day,Campaign name,Cost,Impressions,Clicks,Conversions,CPA\n' + [...Array(4)].map((_, i) => '2026-11-0' + (i + 1) + ',А,30,1000,50,4,7.5\n2026-11-0' + (i + 1) + ',Б,10,1000,50,2,5\n').join('')); metric('Cost'); await wait(40); o.cpa = sp(box().innerText);
    await load('Дата;Канал;Расход;Заявки;Цена заявки\n' + [...Array(10)].map((_, i) => '2026-11-' + z(i + 1) + ';А;' + (i < 5 ? 10 : 20) * (2 + i % 3) + ';' + (2 + i % 3) + ';' + (i < 5 ? 10 : 20) + '\n').join('')); o.pl = tiles();
    await load('День;Кампания;Код валюты;Показы;Клики;Стоимость;Конверсии;Стоимость/конв.;Ценность конв.;Ценность конв./стоимость\n' + [...Array(10)].map((_, i) => '2026-11-' + z(i + 1) + ';А;USD;1000;50;70;1;70;210;3\n2026-11-' + z(i + 1) + ';Б;USD;1000;50;35;1;35;35;1\n').join('')); metric('Стоимость'); await wait(40); o.goo = sp(box().innerText);
    return o;
  });
  const T = R.t || {}, eq = (a, v, c) => !!a && a[0] === v && a[1] === c;
  ok('цена покупки: 5 → 11,43, стрелка ↑ 129 % красная', R.ask === 0 && eq(T['Цена покупки'], '↑ 129 %', 'красная'), [R.ask, T]);
  ok('цена заявки: 10 → 5, стрелка ↓ 50 % зелёная', eq(T['Цена заявки'], '↓ 50 %', 'зелёная'), T['Цена заявки']);
  ok('ROAS: 10 → 4,875, стрелка ↓ 51 % красная', eq(T.ROAS, '↓ 51 %', 'красная'), T.ROAS);
  ok('стрелки количества и расхода прежние: покупки ↓ 30 %, заявки ↑ 100 %, расход серый ↑ 30 %', eq(T['Покупки'], '↓ 30 %', 'красная') && eq(T['Заявки'], '↑ 100 %', 'зелёная') && eq(T['Расход'], '↑ 30 %', 'серая'), T);
  ok('в подсказке стрелки — свои даты и слово «подорожало»', /6–10 ноя к 1–5 ноя/.test((T['Цена покупки'] || [])[2]) && /подорожало/.test((T['Цена покупки'] || [])[2]) && /подешевело/.test((T['Цена заявки'] || [])[2]), T['Цена покупки']);
  ok('под фильтром «Продажи»: цена ↑ 150 %, ROAS ↓ 60 % — день без покупок вошёл', eq(R.one['Цена покупки'], '↑ 150 %', 'красная') && eq(R.one.ROAS, '↓ 60 %', 'красная'), R.one);
  ok('под объявлением видно, что дали деньги: число, цена, ROAS', !!R.ads && R.ads.length === 3 && R.ads.includes('Ролик | 250 USD | 54 % | Покупки 32, цена покупки 7,81 USD, ROAS 6,4') && R.ads.includes('Форма | 200 USD | 43 % | Заявки 30, цена заявки 6,67 USD') && R.ads.includes('Скидка | 10 USD | 2,2 % | Покупки 2, цена покупки 5 USD, ROAS 18, мало данных'), R.ads);
  ok('у «Покупок» под объявлением цена и ROAS без повтора числа', !!R.buy && R.buy.includes('Ролик | 32 | 94 % | Цена покупки 7,81 USD, ROAS 6,4'), R.buy);
  ok('в среднем за день: 25, 20 и 5 — каждый делится на свои дни', !!R.day && /^Ролик \| 25 USD/.test(R.day[0]) && /^Форма \| 20 USD/.test(R.day[1]) && /^Скидка \| 5 USD/.test(R.day[2]) && R.seg.join() === 'Всего,В среднем за день' && R.cap === 'в среднем за день', [R.day, R.seg, R.cap]);
  ok('две строки в день — всё равно один день: 28, а не 14', /\| 28 USD/.test(R.dbl), R.dbl);
  ok('слова «строка» в подписях цифр нет', !/сумма по строкам|на строку|середина по строкам/.test(R.txt), (R.txt.match(/.{30}(по строкам|на строку).{10}/s) || [])[0]);
  ok('статус по-русски везде, фильтр по нему работает', /Неактивна/.test(R.st) && /Активна/.test(R.st) && !R.html && R.n === 2, [R.n, R.html]);
  ok('показаны 12, «Показать все 14» открывает остальные и сворачивает обратно, фокус на месте', R.n12 === 12 && R.b1 === 'Показать все 14' && R.n14.length === 14 && /Креатив 01/.test(R.n14[13]) && JSON.stringify(R.b2) === '["Свернуть","true",true]' && R.back === 12, [R.n12, R.b1, R.n14 && R.n14.length, R.b2, R.back]);
  ok('подписи под полосками не обрезаны', R.over === 0, R.over);
  ok('без дней переключателя «за день» нет; деньги без результата видны', R.nod === 0 && /Заявки 0/.test(R.zero), [R.nod, R.zero.slice(0, 900)]);
  ok('обычная таблица: Центр 150 в день, Юг 30, рекламных подписей нет', R.biz.some(x => /^Центр \| 150( |$)/.test(x)) && R.biz.some(x => /^Юг \| 30( |$)/.test(x)) && !/цена/i.test(R.biz.join()), R.biz);
  ok('клиенту уходит то же: статус как в файле, переключатель на отчёт не влияет', R.same && /inactive/.test(R.cl) && !/Неактивна|в среднем/.test(R.cl) && /Цена покупки:/.test(R.how), [R.same, R.how]);
  ok('неделя — «за неделю» 700, месяц — «за месяц», весь период, одна дата или строки без даты — переключателя нет', /^В среднем за неделю .*А \| 700/.test(R.step[0]) && /^В среднем за месяц .*А \| 700/.test(R.step[1]) && R.step.slice(2).every(x => /^нет/.test(x)), R.step);
  ok('дни рекламы без результата входят в среднее: 10 покупок за 10 дней — 1', /за день .*А \| 1( |$)/.test(R.gap), R.gap);
  ok('«CPA» под полоской не портится, у Google видна окупаемость 3', /Conversions 16, CPA 7,5/.test(R.cpa) && /Конверсии 10, стоимость\/конв\. 70 USD, Ценность конв\.\/стоимость 3/.test(R.goo), [R.cpa.slice(-900, -300), R.goo.slice(-1200, -400)]);
  ok('цена заявки без показов и кликов: ↑ 100 % красная', eq(R.pl['Цена заявки'], '↑ 100 %', 'красная'), R.pl);
  for (const th of ['light', 'dark']) { await page.setViewportSize({ width: 390, height: 844 }); const m = await page.evaluate(async th => { document.documentElement.setAttribute('data-theme', th); utOpen(); let q = 'День;Название кампании;Название объявления;Сумма затрат (USD);Показы;Клики по ссылке;Результаты;Индикатор результата\n'; for (let i = 1; i <= 8; i++) for (let k = 1; k <= 14; k++) q += ['2026-11-0' + i, 'К' + k % 2, 'Очень длинное название креатива ' + k, k, 100, 5, 1, 'actions:onsite_conversion.lead_grouped'].join(';') + '\n'; await utFile(new File([q], 'M.csv')); utSet('m', UT.T.metrics.findIndex(c => c.h === 'Расход')); await new Promise(r => setTimeout(r, 400)); const B = document.getElementById('ut-b'), a = B.querySelector('.ut-all'), s = B.querySelector('.ut-br-s'); return { w: B.scrollWidth - B.clientWidth, h: a ? a.getBoundingClientRect().height : 0, cut: [...B.querySelectorAll('.ut-br-s,.ut-tile .utc-d,.ut-tile .utd-th>span')].filter(e => e.scrollWidth > e.clientWidth + 1).length, s: !!s }; }, th);
    ok('телефон 390, ' + th + ': вбок не едет, подписи целые, кнопка не ниже 44', m.w <= 0 && m.h >= 44 && m.cut === 0 && m.s, m); }
  ok('ошибок на странице нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────'); process.exit(fail ? 1 : 0);
})();
