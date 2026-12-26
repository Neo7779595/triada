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
  ok('виды узнаются на двух языках, а своё событие и незнакомое — нет', A2.join() === 'sale,click,lead,msg,,lead,sale,video,,visit', A2);

  console.log('\n[B] незнакомое — вопрос, а не догадка');
  const B = await page.evaluate(async t => {
    await __open(t.replace(/actions:onsite_conversion.lead_grouped/g, 'actions:offsite_conversion.custom.777')); __cab('560000');
    const s1 = __state(); adsAnswer(0, 'lead'); const s2 = __state(); return { s1, s2, k: adsTotals(ADS_IMP.build.facts).kinds, ans: ADS_IMP.ans };
  }, mixed);
  ok('своё событие вызвало один вопрос, и загрузить нельзя, хотя расход сошёлся', B.s1.ask.length === 1 && B.s1.off === true && /вопрос/i.test(B.s1.why), B.s1);
  ok('после ответа вопрос ушёл, заявок 10, кнопка активна', B.s2.ask.length === 0 && B.k.lead.results === 10 && B.s2.off === false, B.s2);
  const B2 = await page.evaluate(async t => {
    const l = t.split('\n').map(x => x.split(',').filter((_, i) => i !== 8).join(',')).join('\n');
    await __open(l); const s1 = __state(); adsAnswer(s1.ask.indexOf('camp:Заявки'), 'lead'); const s2 = __state();
    return { s1, s2 };
  }, mixed);
  ok('без «Индикатора результата» спрашивает про каждую кампанию с результатами', B2.s1.ask.join('|') === 'camp:Заявки|camp:Direct|camp:Знакомство', B2.s1.ask);
  ok('ответ про одну кампанию остальных не касается', B2.s2.ask.join('|') === 'camp:Direct|camp:Знакомство', B2.s2.ask);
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
    window.SB = { rpc: async (n, a) => { calls.push([n, a]); await new Promise(r => setTimeout(r, 40)); return mode === 'fail' ? { error: { message: 'network' } } : { data: 'acc1' }; }, from: () => q([]) };
    await __open(t); __cab('560000'); __toasts.length = 0;
    await adsImportSave(); const f = { toast: __toasts.join('|'), open: !!document.getElementById('ads-imp-b'), off: document.querySelector('#ads-imp-f .btn-add').disabled };
    mode = 'ok'; calls.length = 0; await Promise.all([adsImportSave(), adsImportSave()]);
    window.LIVE = false; return { f, n: calls.length, name: calls[0][0], a: calls[0][1], toast: __toasts[__toasts.length - 1] };
  }, mixed);
  ok('сбой: сказано, что ничего не записано, окно осталось, можно повторить', /ничего не записано/.test(E.f.toast) && E.f.open && E.f.off === false, E.f);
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

  console.log('\n[H] ошибки страницы');
  const bad = errs.filter(x => /SyntaxError|is not defined|Cannot read|Cannot set|is not a function/.test(x));
  ok('нет ошибок исполнения', bad.length === 0, bad.slice(0, 3));
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  await b.close(); process.exit(fail ? 1 : 0);
})();
