/* probe_tabread — чтение таблиц: конверсии TikTok и подписчики. Числа придуманы и посчитаны вручную.
   TikTok складывает «Conversions» по разным Objective, а мы прятали их за «По группам». Подписчики — уровень: за период
   верно последнее число, а не середина. Остальное чтение обязано остаться прежним. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 900 }, reducedMotion: 'reduce' }), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    window.toast = () => { }; window.ADS_ON = true; window.LIVE = false; const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = []; window.agIsOwner = () => true; window.agCanEditProject = () => true;
    PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS; openProject(0);
    const o = {}, sp = x => String(x).replace(/[\u00a0\u202f]/g, ' '), z = i => ('0' + i).slice(-2), load = async t => { utOpen(); await utFile(new File([t], 'T.csv')); }, M = h => UT.T.metrics.find(c => c.h === h), v = h => { const c = M(h); return !c ? null : utLocked(c) ? 'по группам' : sp(_utVal(c, utAgg(utPick(), c))); }, by = (h, dim) => { const c = M(h), d = UT.T.dims.find(d => d.h === dim); return d.vals.map(x => x + '=' + sp(_utVal(c, utAgg(UT.T.rows.filter(r => r.v[d.i] === x), c)))).join(); };
    const snap = () => { utRep(); UT.T.metrics.forEach(m => UT.rep.m[m.key] = true); UT.T.dims.forEach(d => UT.rep.d[d.key] = true); const P = JSON.parse(JSON.stringify(utSnap())); utRepOff(); return P; }, kpi = (P, t, i) => { const k = P.views[i || 0].kpi[P.m.findIndex(m => m.t === t)]; return k == null ? k : sp(k); };
    /* TikTok, 6 дней. Сайт: 10 USD, 3 конверсии, 20 кликов в день. Трафик: 4 USD, 1 конверсия, 60 кликов.
       Вместе: 84 USD, 24 конверсии, 480 кликов. Цена 3,5; доля 5 % */
    const H = 'By Day,Campaign name,Ad group name,Primary status,Objective,Currency,Cost,Impressions,Clicks (destination),Conversions,Cost per conversion,Conversion rate (CVR)\n'; let t = H;
    for (let i = 1; i <= 6; i++) t += `2026-11-0${i},А,Г1,Active,Website conversions,USD,10,1000,20,3,3.33,15.00%\n2026-11-0${i},Б,Г2,Active,Traffic,USD,4,3000,60,1,4.00,1.67%\n`;
    await load(t); o.tt = ['Conversions', 'Cost per conversion', 'Conversion rate (CVR)', 'Cost'].map(v); o.ttO = by('Conversions', 'Objective'); o.ttN = UT.T.notes.map(n => n.t + ' ' + n.b).join('|'); o.ttA = UT.T.ask.length; const P = snap(); o.ttS = [kpi(P, 'Conversions'), kpi(P, 'Cost per conversion')];
    /* то же «Objective» не из TikTok — правило прежнее: разное не складываем */
    await load(t.replace('Clicks (destination)', 'Clicks').replace('Ad group name', 'Set').replace('By Day', 'Date').replace('Primary status', 'State')); o.not = v('Conversions');
    /* Results у TikTok при разных целях — показы у одной, клики у другой: не складываем */
    await load(t.replace(/Conversions,Cost per conversion/, 'Results,Cost per result')); o.res = v('Results');
    /* подписчики: 1000 + 10 в день, 10 дней → 1090, а не середина 1045 */
    const D = f => [...Array(10)].map((_, i) => f(i)).join('\n'); await load('Дата;Подписчики;Охват\n' + D(i => `${z(i + 1)}.11.2026;${1000 + 10 * i};50`)); o.f = v('Подписчики'); const Q = snap(), q = Q.m.find(m => m.t === 'Подписчики'); o.fS = [kpi(Q, 'Подписчики'), q.last, q.med]; o.P = Q;
    /* строки в файле от новых к старым; в последний день подписчики не вписаны */
    await load('Дата;Подписчики;Охват\n' + D(i => `${z(10 - i)}.11.2026;${i === 0 ? '' : 1090 - 10 * i};50`)); o.rev = v('Подписчики');
    /* два месяца: у каждого своё последнее число */
    let two = 'Дата;Подписчики;Охват\n'; for (let i = 1; i <= 10; i++) two += `${z(i)}.10.2026;${900 + i};50\n`; for (let i = 1; i <= 10; i++) two += `${z(i)}.11.2026;${950 + i};50\n`; await load(two); const W = snap(); o.mon = W.views.map((x, i) => x.p + '=' + kpi(W, 'Подписчики', i)).join(); utSet('p', '2026-10'); o.monS = v('Подписчики');
    /* два канала в один день: общего числа нет, у каждого своё */
    await load('Дата;Соцсеть;Подписчики;Охват\n' + D(i => `${z(i + 1)}.11.2026;Instagram;${1000 + i};50\n${z(i + 1)}.11.2026;TikTok;${300 + i};20`)); o.ch = [v('Подписчики'), by('Подписчики', 'Соцсеть')]; utFilter(UT.T.dims.find(d => d.h === 'Соцсеть').i, 'TikTok'); o.chF = v('Подписчики'); utReset();
    /* прирост за день под тем же словом, новые подписчики, таблица без дат — как раньше: середина */
    await load('Дата;Подписчики;Охват\n' + [5, 30, 8, 2, 40].map((x, i) => `0${i + 1}.11.2026;${x};50`).join('\n')); o.gain = v('Подписчики'); await load('Дата;Новые подписчики;Охват\n' + D(i => `${z(i + 1)}.11.2026;${100 + i};50`)); o.nw = !(M('Новые подписчики') || {}).at; await load('Блогер;Подписчики;Охват\nА;100;5\nБ;300;6\nВ;200;7'); o.nd = v('Подписчики');
    /* посты: одно и то же число подписчиков в каждой строке дня */
    await load('Дата;Тема;Подписчики;Охват\n' + D(i => `${z(i + 1)}.11.2026;т${i}а;${500 + i};5\n${z(i + 1)}.11.2026;т${i}б;${500 + i};5`)); o.post = v('Подписчики');
    pd2Close(); utrOpen('Отчёт', '27 дек 2026', o.P); await new Promise(r => setTimeout(r, 600)); [...document.querySelectorAll('.utr-modal button')].filter(e => /^Подписчики/.test(e.textContent.trim())).slice(0, 1).forEach(e => e.click()); await new Promise(r => setTimeout(r, 500)); o.cl = sp(document.querySelector('.utr-modal').innerText); delete o.P; return o;
  });
  ok('TikTok: 24 конверсии одним числом, цена 3,5, доля 5 %', R.tt.join('|') === '24|3,5|5 %|84', R.tt);
  ok('TikTok: по целям видно 18 и 6, об этом сказано в заметке, вопросов нет', R.ttO === 'Website conversions=18,Traffic=6' && /сложены разные цели.*Website conversions — 18, Traffic — 6/.test(R.ttN) && !/Складывать нельзя/.test(R.ttN) && R.ttA === 0, [R.ttO, R.ttN, R.ttA]);
  ok('TikTok: клиент видит 24 и 3,5', R.ttS.join('|') === '24|3,5', R.ttS);
  ok('не TikTok и «Results» — правило прежнее, по группам', R.not === 'по группам' && R.res === 'по группам', [R.not, R.res]);
  ok('подписчики — последнее число 1 090, и у клиента тоже', R.f === '1 090' && R.fS.join() === '1 090,1,1', [R.f, R.fS]);
  ok('порядок строк не важен, пустой последний день — берём предыдущий: 1 080', R.rev === '1 080', R.rev);
  ok('у каждого месяца своё последнее число', R.mon === '=960,2026-10=910,2026-11=960' && R.monS === '910', [R.mon, R.monS]);
  ok('два канала: общего числа нет, у каждого своё 1 009 и 309', R.ch[0] === 'по группам' && R.ch[1] === 'Instagram=1 009,TikTok=309' && R.chF === '309', [R.ch, R.chF]);
  ok('прирост за день, новые подписчики и таблица без дат — как раньше', R.gain === '8' && R.nw && R.nd === '200', [R.gain, R.nw, R.nd]);
  ok('число подписчиков повторено у каждого поста — всё равно 509', R.post === '509', R.post);
  ok('в отчёте клиента подписано «Последнее число за период», слова «Середина» нет', /1 090/.test(R.cl) && /Последнее число за период/.test(R.cl) && !/Середина/.test(R.cl), R.cl.slice(0, 700));
  ok('ошибок на странице нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────'); process.exit(fail ? 1 : 0);
})();
