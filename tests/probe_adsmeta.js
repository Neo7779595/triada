/* probe_adsmeta — выгрузке Meta можно верить.
   «Результаты» у Meta у каждой кампании свои: заявки, переписки, охват. Здесь
   проверяется, что разное не складывается, незнакомое не угадывается, а файл,
   который не сошёлся с рекламным кабинетом, записать нельзя.
   Числа посчитаны на бумаге по tests/fixtures/meta_mixed.csv:
   расход 300 000 + 200 000 + 60 000 = 560 000; заявок 4 + 6 = 10 по 30 000;
   переписок 8 + 10 = 18 по 11 111; кликов по ссылке 20+30+10+15+25+5+6 = 111. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    window.__toasts = []; window.toast = t => { window.__toasts.push(String(t)); }; window.LIVE = false; window.ADS_ON = true;
    window.tMe = () => ({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' });
    window.ME = window.tMe(); window.TEAM = [];
    window.agIsOwner = () => true; window.agCanEditProject = () => true; window.agIsPM = () => true;
    window.giEnsureStatus = async () => ({ status: 'inactive' });
    window.tLoadProjectWork = null; window.tLoadProjectToday = null;
    PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', status: 'active', _stages: [], _tasks: [], _appr: [], _reports: [] }];
    window.PROJECTS = PROJECTS; openProject(0); pdTab('ads');
    window.__open = async (text, name) => { adsImportOpen(); await adsFile(new File([new TextEncoder().encode(text)], name || 'meta.csv')); };
    window.__state = () => ({ why: (document.getElementById('ads-verdict') || {}).textContent || adsCheck().why, ok: adsCheck().ok,
      off: document.querySelector('#ads-imp-f .btn-add').disabled, ask: ADS_IMP.build.ask.map(q => q.key), txt: document.getElementById('ads-imp-b').textContent });
    window.__cab = v => { const i = document.getElementById('ads-cab'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
  });
  const mixed = await page.evaluate(async () => (await fetch('/tests/fixtures/meta_mixed.csv')).text());

  console.log('\n[A] разные результаты не складываются');
  const A = await page.evaluate(t => { const r = adsParseCSV(t), m = adsGuessMap(r[0]), b = adsBuild(r, m), s = adsTotals(b.facts); const h = {}; Object.keys(m).forEach(k => { h[k] = r[0][m[k]]; }); return { h, b, s }; }, mixed);
  ok('заявок 10, переписок 18, и общего числа «результатов» нет', A.s.kinds.lead.results === 10 && A.s.kinds.msg.results === 18 && A.s.results === null && A.s.mixed === true, A.s);
  ok('цена заявки считается только по своей кампании: 300 000 ÷ 10 = 30 000', A.s.kinds.lead.spend / A.s.kinds.lead.results === 30000, A.s.kinds.lead);
  ok('день без результатов и без индикатора отнесён к той же цели, расход не потерян', A.b.facts.find(f => f.date === '2026-12-03').result_type === 'lead', A.b.facts[A.b.facts.length - 1]);
  ok('итоговая строка файла в расход не вошла: 560 000, а не 1 120 000', A.s.spend === 560000 && A.b.bad.total === 1 && A.b.file.spend === 560000, A.s.spend);
  ok('охват по дням не сложен ни общий, ни у кампании на охват', A.s.reach === null && A.s.kinds.reach.results === null, A.s.kinds.reach);
  ok('клики взяты по ссылке (111), а не все (222), хотя «все» стоят левее', A.s.clicks === 111 && A.h.clicks === 'Клики по ссылке', A.h);
  ok('«Просмотры видео» не приняты за показы', A.h.impr === 'Показы' && A.s.impressions === 23500, A.h);
  ok('валюта прочитана из шапки', A.b.cur === 'UZS', A.b.cur);
  const A2 = await page.evaluate(() => ['actions:offsite_conversion.fb_pixel_purchase', 'actions:link_click', 'Meta leads', 'Messaging conversations started', 'actions:offsite_conversion.custom.123', 'Лиды', 'Покупки на сайте', 'ThruPlay', 'Misleading', 'profile_visit_view'].map(adsKindOf));
  ok('виды узнаются на двух языках, а своё событие и незнакомое — нет', A2.join() === 'sale,click,lead,msg,,lead,sale,thru,,visit', A2);

  console.log('\n[B] незнакомое — вопрос, а не догадка');
  const B = await page.evaluate(async t => {
    await __open(t.replace(/actions:onsite_conversion.lead_grouped/g, 'actions:offsite_conversion.custom.777')); __cab('560000');
    const s1 = __state(); adsAnswer(s1.ask[0], 'lead'); const s2 = __state(); return { s1, s2, k: adsTotals(ADS_IMP.build.facts).kinds, ans: ADS_IMP.ans };
  }, mixed);
  ok('своё событие вызвало один вопрос, и загрузить нельзя, хотя расход сошёлся', B.s1.ask.length === 1 && B.s1.off === true && /вопрос/i.test(B.s1.why), B.s1);
  ok('после ответа вопрос ушёл, заявок 10, кнопка активна', B.s2.ask.length === 0 && B.k.lead.results === 10 && B.s2.off === false, B.s2);
  const B2 = await page.evaluate(async t => {
    const l = t.split('\n').map(x => x.split(',').filter((_, i) => i !== 8).join(',')).join('\n');
    await __open(l); const s1 = __state(); adsAnswer('camp:результаты:Заявки', 'lead'); const s2 = __state();
    return { s1, s2 };
  }, mixed);
  ok('без «Индикатора результата» спрашивает про каждую кампанию с результатами', B2.s1.ask.join('|') === 'camp:результаты:Заявки|camp:результаты:Direct|camp:результаты:Знакомство', B2.s1.ask);
  ok('ответ про одну кампанию остальных не касается', B2.s2.ask.join('|') === 'camp:результаты:Direct|camp:результаты:Знакомство', B2.s2.ask);
  const B3 = await page.evaluate(() => { const r = [['День', 'Название кампании', 'Расход', 'Лиды'], ['2026-12-01', 'А', '100', '3']]; const b = adsBuild(r, adsGuessMap(r[0])); return { ask: b.ask.length, k: b.facts[0].result_type }; });
  ok('колонка названа «Лиды» — вид ясен из шапки, вопроса нет', B3.ask === 0 && B3.k === 'lead', B3);

  console.log('\n[C] сверка');
  const C = await page.evaluate(async t => {
    const o = {}; await __open(t); o.none = __state(); __cab('500 000'); o.less = __state(); __cab('700000'); o.more = __state(); __cab('560 000'); o.ok = __state();
    await __open(t.split('\n').filter(l => !/2026-12-02","Direct/.test(l)).join('\n')); __cab('440000'); o.cut = __state();
    await __open('Reporting starts,Reporting ends,Campaign name,Amount spent (USD),Results,Result indicator\n2026-12-01,2026-12-07,A,70,20,reach\n'); __cab('70'); o.week = __state();
    await __open('Reporting starts,Reporting ends,Campaign name,Amount spent (USD),Results,Result indicator\n2026-12-01,2026-12-01,A,70,20,reach\n'); __cab('70'); o.day = __state();
    PROJECTS[0]._ads = { accounts: [{ id: 'a1', project_id: 'p1', provider: 'meta', name: 'Meta', currency: 'USD', kind_map: {} }], facts: [], imports: [] };
    await __open(t); __cab('560000'); o.cur = __state(); PROJECTS[0]._ads = null; return o;
  }, mixed);
  ok('расход из кабинета не вписан — загрузить нельзя', C.none.off === true && /Впишите расход/.test(C.none.why), C.none.why);
  ok('в кабинете 700 000, в файле 560 000 — сказано, что в файле меньше на 140 000', C.more.off === true && /меньше на 140\s000/.test(C.more.why), C.more.why);
  ok('в кабинете 500 000 — больше на 60 000', C.less.off === true && /больше на 60\s000/.test(C.less.why), C.less.why);
  ok('сошлось — кнопка активна', C.ok.off === false && /сош/.test(C.ok.why), C.ok);
  ok('в файле не хватает строки: его собственный итог это выдаёт, даже если вписать «удобное» число', C.cut.off === true && /Итог самого файла/.test(C.cut.why), C.cut.why);
  ok('строка сразу за неделю — не день: просим разбивку, а не пишем семь дней в один', C.week.off === true && /разбивк/i.test(C.week.why) && /По времени/.test(C.week.txt), C.week.why);
  ok('начало и конец в один день — это день, проходит', C.day.off === false, C.day);
  ok('файл в сумах не попадёт в долларовый кабинет', C.cur.off === true && /Валюта/.test(C.cur.why), C.cur.why);

  console.log('\n[D] даты и числа');
  const D = await page.evaluate(() => {
    const go = (rows, ans) => { const r = [['Date', 'Campaign', 'Cost']].concat(rows); const b = adsBuild(r, adsGuessMap(r[0]), { ans }); return { d: b.facts.map(f => f.date).join(), ask: b.ask.map(q => q.key).join() }; };
    return { us: go([['12/01/2026', 'A', '1'], ['12/25/2026', 'A', '1']]), ru: go([['01/12/2026', 'A', '1'], ['25/12/2026', 'A', '1']]), amb: go([['12/01/2026', 'A', '1']]), ans: go([['12/01/2026', 'A', '1']], { date: 'mdy' }),
      bad: adsDate('31.02.2026'), dots: adsNum('1.234.567'), one: adsNum('12.5') };
  });
  ok('американский порядок понят по колонке: 25-го месяца не бывает', D.us.d === '2026-12-01,2026-12-25' && !D.us.ask, D.us);
  ok('русский — тоже', D.ru.d === '2026-12-01,2026-12-25' && !D.ru.ask, D.ru);
  ok('по одной дате порядок не понять — вопрос; ответ решает', D.amb.ask === 'date' && D.ans.d === '2026-12-01' && !D.ans.ask, D);
  ok('31 февраля — не дата, «1.234.567» — миллион, «12.5» — двенадцать с половиной', D.bad === null && D.dots === 1234567 && D.one === 12.5, D);

  console.log('\n[E] запись: всё или ничего');
  const E = await page.evaluate(async t => {
    window.LIVE = true; const calls = []; let mode = 'fail';
    const q = data => { const o = {}; ['select', 'eq', 'in', 'order', 'limit'].forEach(k => { o[k] = () => o; }); o.range = async () => ({ data: [] }); o.then = (f, g) => Promise.resolve({ data }).then(f, g); return o; };
    window.SB = { rpc: async (n, a) => { calls.push([n, a]); await new Promise(r => setTimeout(r, 40)); return mode === 'fail' ? { error: { message: 'boom', code: 'P0001' } } : mode === 'net' ? { error: { message: 'TypeError: Failed to fetch' } } : { data: 'acc1' }; }, from: () => q([]) };
    await __open(t); __cab('560000'); __toasts.length = 0;
    await adsImportSave(); const f = { toast: __toasts.join('|'), open: !!document.getElementById('ads-imp-b'), off: document.querySelector('#ads-imp-f .btn-add').disabled };
    mode = 'net'; __toasts.length = 0; await adsImportSave(); const net = __toasts.join('|'), id1 = calls[calls.length - 1][1].p_account;
    mode = 'ok'; calls.length = 0; await Promise.all([adsImportSave(), adsImportSave()]);
    window.LIVE = false; return { f, net, id1, n: calls.length, name: calls[0][0], a: calls[0][1], toast: __toasts[__toasts.length - 1] };
  }, mixed);
  ok('сбой: сказано, что ничего не записано, окно осталось, можно повторить', /ничего не записано/.test(E.f.toast) && E.f.open && E.f.off === false, E.f);
  ok('обрыв связи: честно сказано, что исход неизвестен', /не знаю, записалось ли/.test(E.net) && !/ничего не записано/.test(E.net), E.net);
  ok('и повтор идёт в тот же кабинет, а не заводит второй', !!E.id1 && E.id1 === E.a.p_account && E.a.p_new.project_id === 'p1', [E.id1, E.a.p_account]);
  ok('двойное нажатие — одна запись', E.n === 1 && E.name === 'ads_import_save', E.n);
  ok('ушло 7 фактов, расход файла и кабинета 560 000, период 1–3 декабря, охват из итоговой строки 11 000',
    E.a.p_rows.length === 7 && E.a.p_meta.spend_file === 560000 && E.a.p_meta.spend_cabinet === 560000 && E.a.p_meta.from === '2026-12-01' && E.a.p_meta.to === '2026-12-03' && E.a.p_meta.reach_period === 11000, E.a.p_meta);

  console.log('\n[F] экран и загрузка с сервера');
  const F = await page.evaluate(async t => {
    const r = adsParseCSV(t), bd = adsBuild(r, adsGuessMap(r[0])), p = PROJECTS[0];
    p._ads = { accounts: [{ id: 'a1', project_id: 'p1', provider: 'meta', name: 'Meta', currency: 'UZS' }], facts: bd.facts.map(f => Object.assign({ account_id: 'a1' }, f)), imports: [{ account_id: 'a1', date_from: '2026-12-01', date_to: '2026-12-03', reach_period: 11000, file_name: 'm.csv', rows_written: 7 }] };
    ADS_ST = { acc: 'a1', from: null, to: null }; renderPd();
    const tl = () => [...document.querySelectorAll('.ads-tile')].map(x => x.querySelector('.ads-tile-l').textContent + '=' + x.querySelector('.ads-tile-v').textContent.replace(/\s/g, ' '));
    const all = tl(), foot = document.querySelector('.ads-r-ft').innerText.replace(/\s+/g, ' ');
    ADS_ST.from = '2026-12-02'; ADS_ST.to = '2026-12-03'; renderPd(); const part = tl();
    /* 2500 строк по 1000: сервер больше тысячи за раз не отдаёт. */
    const big = Array.from({ length: 2500 }, (_, i) => ({ account_id: 'a1', level: 'campaign', entity_key: 'К' + i, entity_name: 'К' + i, date: '2026-12-01', spend: 100, impressions: 0, clicks: 0, result_type: '' }));
    let err = null;
    const mk = name => { const o = {}; ['select', 'eq', 'in', 'order', 'limit'].forEach(k => { o[k] = () => o; }); o.range = async (x, y) => err && x ? { error: { message: err } } : { data: big.slice(x, Math.min(y + 1, x + 1000)) }; o.then = (f, g) => Promise.resolve({ data: name === 'ad_accounts' ? [{ id: 'a1', currency: 'UZS', name: 'Meta' }] : name === 'ad_facts_daily' ? big.slice(0, 1000) : [] }).then(f, g); return o; };
    window.SB = { from: mk }; window.LIVE = true; ADS_ST = { acc: null, from: null, to: null };
    await tAdsLoad(p); const sum = adsTotals(p._ads.facts).spend;
    err = 'boom'; await tAdsLoad(p); renderPd(); const scr = document.querySelector('.ads-empty') ? document.querySelector('.ads-empty').textContent : ''; window.LIVE = false;
    return { all, foot, part, sum, scr };
  }, mixed);
  ok('на экране заявки 10 и переписки 18 отдельными плитками, цена заявки 30 000', F.all.some(x => /^Заявки=10$/.test(x)) && F.all.some(x => /^Переписки=18$/.test(x)) && F.all.some(x => /^Цена заявки=30 000/.test(x)), F.all);
  ok('охват 11 000 показан за весь период загрузки', F.all.some(x => /^Охват=11 000$/.test(x)), F.all);
  ok('а за часть периода охвата нет: такого числа никто не давал', !F.part.some(x => /^Охват/.test(x)), F.part);
  ok('в итоге таблицы виды названы, а не сложены', /Заявки: 10/.test(F.foot) && /Переписки: 18/.test(F.foot) && !/28/.test(F.foot), F.foot);
  ok('2500 строк загружены все: расход 250 000, а не 100 000', F.sum === 250000, F.sum);
  ok('сбой на второй тысяче — «не удалось загрузить», а не заниженные цифры и не «данных нет»', /Не удалось загрузить/.test(F.scr), F.scr);

  console.log('\n[G] чужой текст из файла не исполняется');
  const G = await page.evaluate(async () => {
    window.__x = 0; const x = '<img src=x onerror=__x++>';
    await __open('Date,Campaign name,Amount spent (USD),Results,Result indicator,' + x + '\n2026-12-01,' + x + ',5,2,custom' + x + ',1\n'); await new Promise(r => setTimeout(r, 300));
    const a = document.querySelectorAll('#ads-imp-b img').length; pd2Close();
    PROJECTS[0]._ads = { accounts: [{ id: 'a1', name: x, currency: x, provider: 'meta' }], facts: [{ account_id: 'a1', entity_name: x, date: '2026-12-01', spend: 1, results: 1, result_type: x }], imports: [{ account_id: 'a1', file_name: x, rows_written: 1 }] };
    ADS_ST = { acc: 'a1', from: null, to: null }; renderPd(); await new Promise(r => setTimeout(r, 300));
    return { a, b: document.querySelectorAll('.ads-tiles img,.ads-block img,.ads-bar img,.ads-foot img').length, x: window.__x };
  });
  ok('разметка из названий кампаний, колонок и файла остаётся текстом', G.a === 0 && G.b === 0 && G.x === 0, G);

  console.log('\n[I] находки ревью: расход сошёлся, а цифра была бы неверной');
  const I = await page.evaluate(async () => {
    window.LIVE = false; PROJECTS[0]._ads = null; ADS_ST = { acc: null, from: null, to: null };
    const run = async (text, cab, acts) => { await __open(text); if (acts) acts(); if (document.getElementById('ads-cab')) __cab(cab); const b = ADS_IMP.build, t = adsTotals(b.facts); return Object.assign(__state(), { t, kinds: t.kinds, noGoal: t.noGoal, spend: t.spend, cur: b.cur, bad: b.bad, used: b.used.map(q => q.key + '=' + q.val) }); };
    const H = 'Day,Campaign name,Amount spent (USD),Results,Result indicator\n', o = {};
    const z = 'Day,Campaign name,Amount spent (UZS),Results,Result indicator\n2026-12-01,A,100000,10,actions:lead\n2026-12-01,B,900000,,\n';
    o.zero = await run(z, '1000000'); o.zeroLead = await run(z, '1000000', () => adsAnswer('camp:results:B', 'lead')); o.zeroSkip = await run(z, '1000000', () => adsAnswer('camp:results:B', 'skip'));
    const N = 'Day,Campaign name,Amount spent (USD),Results\n2026-12-01,A,10,1\n2026-12-01,B,10,2\n2026-12-01,C,10,3\n2026-12-01,D,10,4\n';
    o.all = await run(N, '40', () => { adsAnswer('camp:results:A', 'lead'); adsAnswer('camp:results:B', 'msg'); }); o.btn = document.querySelector('.ads-ask .btn-ghost').textContent;
    adsAnswer('camp:results:B', 'sale'); o.fix = adsTotals(ADS_IMP.build.facts).kinds.sale.results; o.sel = document.querySelector('.ads-ask select[data-q="camp:results:B"]').value;
    o.col = await run('Day,Campaign name,Amount spent (USD),Results,Adds to cart\n2026-12-01,A,10,1,40\n', '10', () => { adsAnswer('camp:results:A', 'lead'); adsMapSet('results', '4'); });
    PROJECTS[0]._ads = { accounts: [{ id: 'a1', name: '1', currency: 'USD', provider: 'meta' }, { id: 'a2', name: '2', currency: 'USD', provider: 'meta', kind_map: { 'camp:results:A': 'msg' } }], facts: [], imports: [] };
    await __open(N); adsAnswer('camp:results:A', 'lead'); const s = document.querySelector('.ads-dest select'); s.value = 'a2'; s.dispatchEvent(new Event('change')); o.dest = ADS_IMP.build.used.map(q => q.key + '=' + q.val).join(); PROJECTS[0]._ads = null;
    o.val = await run('Day,Campaign name,Amount spent (USD),Website purchases conversion value,Website purchases\n2026-12-01,A,100,900,5\n', '100');
    o.usd = [_adsM(4.5, 'USD'), _adsM(0.45, 'USD'), _adsM(4500, 'UZS')].map(x => x.replace(/\s/g, ' '));
    o.curCol = await run('Day,Campaign name,Currency,Amount spent,Leads\n2026-12-01,A,USD,5,1\n', '5.9');
    o.noCur = await run('Day,Campaign name,Amount spent,Leads\n2026-12-01,A,5,1\n', '5');
    o.twoCur = await run('Day,Campaign name,Currency,Amount spent,Leads\n2026-12-01,A,USD,5,1\n2026-12-01,B,UZS,5,1\n', '10');
    o.summer = await run(H + '2026-12-01,Итого лето,0,4,actions:lead\n2026-12-01,A,100,10,actions:lead\n,,100,,\n', '100');
    o.brand = await run('Account name,Day,Campaign name,Amount spent (USD),Leads\nTotal Fitness,2026-12-01,A,7,2\nTotal Fitness,2026-12-02,A,8,3\n', '15');
    o.sub = await run(H + '2026-12-01,A,10,5,actions:lead\n2026-12-01,,10,5,actions:lead\n2026-12-02,A,0,3,actions:lead\n2026-12-02,,0,3,actions:lead\n', '10');
    o.range = await run('Период,Кампания,Расход (USD),Лиды\n01.12.2026 - 07.12.2026,A,7,2\n08.12.2026 - 14.12.2026,A,7,2\n', '14');
    o.lpv = await run(H + '2026-12-01,A,10,100,actions:link_click\n2026-12-01,B,10,50,actions:landing_page_view\n', '20');
    o.dots = await run('Day,Campaign name,Amount spent (UZS),Impressions,Leads\n2026-12-01,A,150.000,12.500,3\n', '150.000');
    o.ids = await run('Day,Campaign ID,Campaign name,Amount spent (USD),Leads\n2026-12-01,11,A,5,1\n2026-12-01,22,A,6,2\n', '11'); o.idn = ADS_IMP.build.facts.length;
    const X = 'Day,Campaign ID,Campaign name,Amount spent (USD),Leads\n';
    o.excel = await run(X + '2026-12-01,"1,2021E+17",Осень,10,2\n2026-12-01,"1,2021E+17",Зима,50,1\n', '60'); o.exn = ADS_IMP.build.facts.map(f => f.entity_name + f.results).join();
    o.twin = await run('Day,Campaign ID,Campaign name,Amount spent (USD),Results,Result indicator\n2026-12-01,1,A,100,10,actions:lead\n2026-12-01,2,A,900,,\n', '1000');
    o.head = await run('Day,Campaign name,Amount spent (USD),Leads\n2026-12-01,Заявки,100,10\n2026-12-01,Трафик,900,\n2026-12-02,Заявки,5,\n', '1005');
    o.words = ['Декабрь 2026', 'Nov 2025', '1 дек 2026', 'Dec 1, 2026'].map(x => adsDate(x));
    o.w7 = await run('Date,Campaign,Cost (USD),Leads\n"Dec 1 - 7, 2026",A,7,2\n', '7');
    PROJECTS[0]._ads = { accounts: [{ id: 'a1', name: '1', currency: 'сум', provider: 'meta' }], facts: [], imports: [] };
    o.sum = await run('Day,Campaign name,Amount spent (USD),Leads\n2026-12-01,A,100,1\n', '100'); PROJECTS[0]._ads = null;
    o.syn = await run('Day,Campaign name,Валюта,Amount spent (UZS),Leads\n2026-12-01,A,сум,100,1\n', '100');
    o.z = await run(H + '2026-12-01,A,0,,actions:lead\n', '0'); o.depth = adsKindOf('actions:onsite_conversion.messaging_user_depth_2_message_send');
    o.xl = adsDate(46357.75); o.subs = adsIsSkip('Subscriptions');
    const mk = im => { PROJECTS[0]._ads = { accounts: [{ id: 'a1', currency: 'USD', name: 'M' }], facts: [{ account_id: 'a1', entity_key: 'A', entity_name: 'A', date: '2026-12-01', spend: 1, result_type: '' }, { account_id: 'a1', entity_key: 'A', entity_name: 'A', date: '2026-12-02', spend: 1, result_type: '' }], imports: im }; ADS_ST = { acc: 'a1', from: null, to: null }; return adsRange(PROJECTS[0]).reach; };
    const im = (a, b, r) => ({ account_id: 'a1', date_from: a, date_to: b, reach_period: r });
    o.reach = [mk([im('2026-12-01', '2026-12-02', 900)]), mk([im('2026-12-01', '2026-12-02', null), im('2026-12-01', '2026-12-02', 900)]), mk([im('2026-12-02', '2026-12-02', 5), im('2026-12-01', '2026-12-02', 900)])];
    PROJECTS[0]._ads = null; pd2Close(); return o;
  });
  ok('кампания потратила 900 000 и ничего не принесла: без ответа о её цели загрузить нельзя', I.zero.off === true && I.zero.ask.join() === 'camp:results:B', I.zero.ask);
  ok('если её цель — заявки, цена заявки 100 000, а не 10 000', I.zeroLead.kinds.lead.spend / I.zeroLead.kinds.lead.results === 100000 && I.zeroLead.off === false, I.zeroLead.kinds);
  ok('если цели нет — 900 000 показаны отдельно, а не спрятаны', I.zeroSkip.noGoal === 900000, I.zeroSkip.noGoal);
  ok('кнопка «остальным тоже» называет, что именно проставит: последний ответ — Переписки', /Переписки/.test(I.btn), I.btn);
  ok('данный ответ виден, и его можно сменить', I.fix === 2 && I.sel === 'sale', [I.fix, I.sel]);
  ok('сменили колонку результатов — старые ответы к ней не применились', I.col.off === true && I.col.ask.length === 1 && !I.col.used.length, I.col);
  ok('сменили кабинет — действуют ответы нового кабинета, а не прежнего', I.dest === 'camp:results:A=msg', I.dest);
  ok('покупок 5, а их ценность 900 — это выручка', I.val.kinds.sale.results === 5 && I.val.t.revenue === 900, I.val.t);
  ok('доллары показаны с центами, сумы целыми', I.usd.join('|') === '4,50 USD|0,45 USD|4 500 сум', I.usd);
  ok('валюта взята из колонки, и 5 против 5,90 доллара — не сошлось', I.curCol.cur === 'USD' && I.curCol.off === true, I.curCol.why);
  ok('валюта нигде не указана — её надо выбрать, а не считать сумами', I.noCur.off === true && /валют/i.test(I.noCur.why), I.noCur.why);
  ok('две валюты в одном файле не складываются', I.twoCur.off === true && /разные валюты/.test(I.twoCur.why), I.twoCur.why);
  ok('кампания «Итого лето» — это кампания: заявок 14, а не 10', I.summer.kinds.lead.results === 14 && I.summer.off === false, I.summer);
  ok('кабинет «Total Fitness» не принят за итоговые строки: расход 15', I.brand.spend === 15 && I.brand.kinds.lead.results === 5, I.brand);
  ok('подытоги дней отброшены и при нулевом расходе: заявок 8, а не 16', I.sub.kinds.lead.results === 8 && I.sub.spend === 10, I.sub.kinds);
  ok('отрезок дат в одной ячейке — не день', I.range.off === true && /разбивк/i.test(I.range.why), I.range.why);
  ok('клики по ссылке и просмотры страницы — разные вещи: 100 и 50, а не 150', I.lpv.kinds.click.results === 100 && I.lpv.kinds.lpv.results === 50, I.lpv.kinds);
  ok('«150.000» сум — сто пятьдесят тысяч, «12.500» показов — двенадцать с половиной тысяч', I.dots.spend === 150000 && I.dots.t.impressions === 12500 && I.dots.off === false, I.dots);
  ok('две кампании с одним названием, но разными номерами, не слиты', I.idn === 2, I.idn);
  ok('дата Excel с временем после полудня остаётся своим днём: 1 декабря', I.xl === '2026-12-01' && I.subs === false, [I.xl, I.subs]);
  ok('охват берётся только из последней загрузки этих дней', I.reach[0] === 900 && I.reach[1] === null && I.reach[2] === null, I.reach);

  ok('Excel испортил номера кампаний — «Осень» и «Зима» всё равно раздельно', I.exn === 'Осень2,Зима1' || I.exn === 'Зима1,Осень2', I.exn);
  ok('у тёзки с другим номером своя цель: расход 900 требует ответа', I.twin.off === true && I.twin.ask.join() === 'camp:results:A #2', I.twin.ask);
  ok('и с колонкой «Лиды» кампания без единой заявки вызывает вопрос, а пустой день обычной — нет', I.head.ask.join() === 'camp:leads:Трафик' && I.head.kinds.lead.spend === 105, I.head.ask);
  ok('«Декабрь 2026» — не 20 декабря', I.words.join() === ',,2026-12-01,2026-12-01', I.words);
  ok('«Dec 1 - 7, 2026» — неделя, а не 1 декабря', I.w7.off === true && I.w7.bad.multi === 1, I.w7.why);
  ok('доллары не проходят и в кабинет, где валюта записана как «сум»', I.sum.off === true && /Валюта/.test(I.sum.why), I.sum.why);
  ok('«сум» в колонке и «UZS» в шапке — одна валюта', I.syn.off === false && I.syn.cur === 'UZS', I.syn.why);
  ok('глубина переписки — не новая переписка, это вопрос', I.depth === '', I.depth);
  const J = await page.evaluate(async t => {
    window.LIVE = true; PROJECTS[0]._ads = null; let saved = null, down = false; const ids = [];
    const mk = n => { const o = {}; ['select', 'eq', 'in', 'order', 'limit'].forEach(k => { o[k] = () => o; }); o.range = async () => ({ data: [] }); o.then = (f, g) => Promise.resolve(down ? { error: { message: 'offline' } } : { data: n === 'ad_accounts' && saved ? [{ id: saved, currency: 'UZS', name: 'Meta', provider: 'meta' }] : [] }).then(f, g); return o; };
    window.SB = { from: mk, rpc: async (n, a) => { ids.push(a.p_account); saved = a.p_account; return { error: { message: 'Failed to fetch' } }; } };
    await __open(t); __cab('560000'); __toasts.length = 0; await adsImportSave();
    const a = { toast: __toasts.join('|'), open: !!document.getElementById('ads-imp-b'), n: adsAccs(PROJECTS[0]).length };
    PROJECTS[0]._ads = null; saved = null; down = true; await __open(t); __cab('560000'); await adsImportSave(); pd2Close(); down = false;
    adsImportOpen(); await new Promise(r => setTimeout(r, 200)); await adsFile(new File([new TextEncoder().encode(t)], 'm.csv'));
    const b = { dest: ADS_IMP.dest, id: ids[1] }; window.LIVE = false; PROJECTS[0]._ads = null; pd2Close(); return { a, b };
  }, mixed);
  ok('связь оборвалась после записи: платформа перечитала базу и сказала, что записано', /данные записаны/.test(J.a.toast) && !J.a.open && J.a.n === 1, J.a);
  ok('окно закрыли и загружают снова — предложен уже созданный кабинет, а не второй', !!J.b.id && J.b.dest === J.b.id, J.b);

  console.log('\n[H] ошибки страницы');
  const bad = errs.filter(x => /SyntaxError|is not defined|Cannot read|Cannot set|is not a function/.test(x));
  ok('нет ошибок исполнения', bad.length === 0, bad.slice(0, 3));
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  await b.close(); process.exit(fail ? 1 : 0);
})();
