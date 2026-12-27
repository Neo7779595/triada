/* probe_threads — выгрузка Threads: публикации, профиль по дням, переходы по ссылкам. Числа придуманы и посчитаны вручную.
   Охраняет: репост чужой записи — не публикация; день публикации — по Ташкенту, а не по мировому времени; ER от просмотров;
   подписчики — последнее число и прирост; русские названия колонок, форматов и листов. Похожие, но чужие таблицы не меняются. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 900 }, reducedMotion: 'reduce' }), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    window.toast = () => { }; window.ADS_ON = true; window.LIVE = false; const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = []; window.agIsOwner = () => true; window.agCanEditProject = () => true;
    PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS; openProject(0);
    const o = {}, sp = x => String(x).replace(/[\u00a0\u202f]/g, ' '), all = () => Object.fromEntries(UT.T.metrics.map(c => [c.h, utLocked(c) ? 'по группам' : sp(_utVal(c, utAgg(utPick(), c)))])), sub = () => sp(document.getElementById('ut-sub').textContent);
    const sheets = B => Object.keys(B).map(k => ({ name: k, merges: [], rows: B[k].map((r, i) => ({ n: i + 1, c: r.map(v => v === '' || v == null ? null : typeof v === 'number' ? { k: 'n', v } : { k: 's', v }) })) })), open = async B => { utXlsx = async () => sheets(B); utOpen(); await utFile(new File([new Uint8Array([80, 75, 3, 4, 0, 0, 0, 0])], 'T.xlsx')); await new Promise(r => setTimeout(r, 60)); };
    const load = async t => { utOpen(); await utFile(new File([t], 'T.csv')); }, tab = i => { utTable(i); return { name: UT.groups[i].name, sub: sub(), m: all(), dims: UT.T.dims.map(d => d.h + ': ' + [...d.vals].sort().join('/')), ask: UT.T.ask.length, notes: UT.T.notes.map(n => sp(n.t)), tiles: [...document.querySelectorAll('.ut-tile .utd-th span:first-child')].map(e => e.textContent) }; };
    /* 4 публикации: просмотры 1000 + 500 + 300 + 230 = 2030; реакции (40+10+6+4) + (20+3+1+1) + (9+2+1+0) + (2+1+0+0) = 100; ER = 100 ÷ 2030 = 4,93 %.
       По Ташкенту (+5 часов) вторая публикация — уже 1 ноября, третья — ровно полночь 4 ноября, четвёртая — ещё 5 ноября. Два репоста — без цифр. */
    const H = ['id', 'timestamp', 'username', 'permalink', 'media_type', 'topic_tag', 'text', 'is_quote_post', 'views', 'likes', 'replies', 'reposts', 'quotes', 'shares'], row = (i, t, k, g, x, ...n) => ['1700000000000000' + i, t, 'dtr_system', 'https://threads.example/' + i, k, g, x, 'Нет', ...n];
    const P = [H, row(4, '2026-11-05T18:59:59+0000', 'CAROUSEL_ALBUM', 'Новости', 'Три новости', 230, 2, 1, 0, 0, 0), row(5, '2026-11-04T09:00:00+0000', 'REPOST_FACADE', '', ''), row(3, '2026-11-03T19:00:00+0000', 'VIDEO', 'Советы', 'Второй совет', 300, 9, 2, 1, 0, 1),
      row(1, '2026-11-01T06:00:00+0000', 'TEXT_POST', 'Советы', 'С чего начать', 1000, 40, 10, 6, 4, 9), row(2, '2026-10-31T19:30:00+0000', 'IMAGE', 'Новости', 'Фото клиента', 500, 20, 3, 1, 1, 2), row(6, '2026-10-30T09:00:00+0000', 'REPOST_FACADE', '', '')];
    /* подписчики 100 → 104 → 103 → 110, пятый день ещё не заполнен: последнее число 110, прирост 10 */
    const D = [['date', 'profile_views', 'followers_count'], ['2026-11-01', 5, 100], ['2026-11-02', 6, 104], ['2026-11-03', 7, 103], ['2026-11-04', 8, 110], ['2026-11-05', 4, 0]], L = [['link_url', 'clicks'], ['https://example.com/a?from=test', 10], ['https://example.com/b', 20], ['https://t.example/<img src=x onerror=window.__x=1>', 5]];
    const TH = { posts: P, account_daily: D, link_clicks: L }; await open(TH); o.gs = UT.groups.map(g => g.name + ' · ' + g.n); const at = n => UT.groups.findIndex(g => g.parts[0].sheet === n);
    o.p = tab(at('posts')); o.pl = [UT.T.pl, document.querySelector('.ut-tb select[aria-label="Источник"] option').textContent, sp(document.querySelector('.utd-n').textContent), UT.T.label && UT.T.label.h]; o.days = UT.T.rows.map(r => UT.T.rows.length && r.v[UT.T.date.i]).join(); o.post = UT.T.rows.map(r => r.v[UT.T.label.i]).join('|'); o.how = _utHow(UT.T.metrics.find(c => /^ER/.test(c.h)) || { agg: 'sum' });
    utFilter(UT.T.dims.find(d => /Формат|media/.test(d.h)).i, 'Текст'); o.flt = [all()['Просмотры'], all()['ER по просмотрам'], sp(document.querySelector('.utd-n').textContent)]; utReset();
    /* клиент видит тот же ER, и в снимке, и когда отчёт пересчитан из него */
    utRep(); UT.T.metrics.forEach(m => UT.rep.m[m.key] = true); { const S = JSON.parse(JSON.stringify(utSnap())), i = S.m.findIndex(m => /^ER/.test(m.t)), k = _urModel(S, {}); o.cl = [sp(S.views[0].kpi[i]), sp(_urVal(k, i, k.num(i))), S.m.map(m => m.t).join()]; } utRepOff();
    _utApply({ gi: UT.gi, f: { media_type: 'TEXT_POST' }, m: 'reposts' }); o.old = [Object.values(UT.f).join(), UT.T.metrics[UT.m].h];
    o.d = tab(at('account_daily')); o.dk = UT.T.metrics.map(c => c.h + ':' + _utHow(c)).join('|'); UT.id = 1; o.st = (() => { const s = JSON.parse(JSON.stringify(_utState())); _utApply(s); return all()['Прирост подписчиков']; })();
    o.l = tab(at('link_clicks')); o.lb = [...document.querySelectorAll('.utd-lg .ut-br')].map(e => sp(e.innerText).replace(/\s*\n\s*/g, ' ').trim()); await new Promise(r => setTimeout(r, 200)); o.x = window.__x;
    /* сохранили и открыли снова: те же строки */
    { const G = utGroups(_utUnpack(JSON.parse(JSON.stringify(_utPack(UT.sheets)))), ''); o.re = G.map(g => g.name + ' · ' + g.n).join(); }
    /* один лист с публикациями файлом CSV — то же самое; время со смещением «+05:00» и «Z» */
    await load(P.map((r, i) => r.map((v, k) => i && k === 1 ? v.replace('+0000', 'Z') : v == null ? '' : v).join(';')).join('\n')); o.csv = [sub(), all()['ER по просмотрам'], UT.T.dims.map(d => d.h).join()];
    await load(P.map((r, i) => r.map((v, k) => i && k === 1 ? v.replace('+0000', '+05:00') : v == null ? '' : v).join(';')).join('\n')); o.tz5 = sub();
    /* чужие таблицы: профиль без публикаций Threads и похожая на Threads выгрузка другой сети читаются как раньше */
    await open({ account_daily: D }); o.alone = tab(0);
    await load('timestamp;text;views;likes;replies;reposts\n' + [1, 2, 3, 4].map(i => `2026-11-0${i}T22:00:00+0000;т${i};100;5;1;1`).join('\n')); o.alien = [sub(), Object.keys(all()).join(), UT.T.rows[0].v[0]];
    /* человек выбрал рекламный кабинет сам — правила Threads не вмешиваются */
    await open(TH); utPlSet('meta'); o.forced = [UT.groups.some(g => g.th), UT.groups.find(g => g.parts[0].sheet === 'posts').n]; utPlSet('smm'); o.smm = [UT.groups.find(g => g.parts[0].sheet === 'posts').n, sub()];
    /* в книге из других соцсетей листы Threads стоят под русскими именами, а у соседей ничего не меняется */
    const S = f => [['Дата', 'Подписчики', 'Охват', 'Лайки'], ...[1, 2, 3, 4, 5].map(i => ['0' + i + '.11.2026', 1000 + i, f, 2])], CP = [['Дата', 'Тема', 'Формат', 'Охват', 'Лайки'], ...[1, 2, 3, 4].map(i => ['0' + i + '.11.2026', 'Тема ' + i, ['IMAGE', 'VIDEO'][i % 2], 10 * i, 1])];
    await open(Object.assign({ 'Instagram': S(10), 'Facebook': S(20), 'Посты Instagram': CP }, TH)); o.bk = [!!UT.ov, _utNodes().map(x => x.t).join('|')]; const ci = UT.groups.findIndex(g => g.parts[0].sheet === 'Посты Instagram'); o.nb = UT.groups[ci].parts[0].data.length + ':' + utRead(UT.groups[ci], {}).dims.map(d => d.vals.join('/')).join();
    /* слова из постов и тем — не названия показателей */
    const W = (g, x) => [H, ...[1, 2, 3, 4].map(i => row(i, '2026-11-0' + i + 'T06:00:00+0000', 'TEXT_POST', g[i % 2], x[i - 1], 100, 2, 1, 1, 1, 0))]; await open({ posts: W(['Бюджет', 'Клиенты'], ['Клиент пришёл к нам', 'Расходы на рекламу', 'Выручка кафе', 'Заявки из Threads']) }); o.w1 = all(); await open({ posts: W(['Продажи', 'Расходы'], ['а', 'б', 'в', 'г']) }); o.w2 = all();
    /* новый аккаунт растёт быстро: 10 → 45 — это 45 и +35 */
    const F = (a, m, u) => a.map((v, i) => ['2026-' + (m || '11') + '-0' + (i + 1), ...(u ? [u] : []), 1, v]), dh = u => ['date', ...(u ? ['username'] : []), 'profile_views', 'followers_count'], dg = () => tab(UT.groups.findIndex(g => g.th === 'd')).m;
    await open({ posts: P, account_daily: [dh(), ...F([10, 14, 20, 30, 45])] }); o.fast = dg();
    /* два аккаунта: 100 → 105 и 900 → 925; вместе прирост 30, у второго 25 */
    await open({ posts: P, account_daily: [dh(1), ...F([100, 102, 105], '', 'dtr_a'), ...F([900, 910, 925], '', 'dtr_b')] }); o.two = dg(); utFilter(UT.T.dims.find(d => d.h === 'Аккаунт').i, 'dtr_b'); o.twoB = all();
    /* месяцы на разных листах — один аккаунт: 100 → 110 → 118 */
    await open({ posts: P, 'Октябрь': [dh(), ...F([100, 105, 110], '10')], 'Ноябрь': [dh(), ...F([112, 115, 118])] }); o.mon = dg();
    /* репостов больше, чем публикаций: порядок листов прежний, сохранённый отчёт открывается на публикациях */
    await open({ posts: P.concat([...Array(14)].map((_, i) => row(20 + i, '2026-11-02T09:00:00+0000', 'REPOST_FACADE', '', ''))), account_daily: [dh(), ...[...Array(26)].map((_, i) => ['2026-11-' + ('0' + (i + 1)).slice(-2), 1, 100 + i])] }); o.ord = UT.groups.map(g => g.name).join();
    /* рядом лежат листы Instagram и рекламы с теми же именами колонок */
    const IG = [['date', 'reach', 'profile_views', 'followers_count'], ['2026-11-01', 5, 1, 100], ['2026-11-02', 6, 1, 101], ['2026-11-03', 7, 1, 102]], AD = [['Campaign', 'Link URL', 'Clicks', 'Cost'], ['А', 'https://example.com', 5, 10], ['Б', 'https://example.com', 6, 11], ['В', 'https://example.com', 7, 12]];
    await open({ posts: P, ig_daily: IG, meta_ads: AD }); o.mix = UT.groups.map(g => g.name + ':' + (g.th || '')).sort().join('|');
    await load('Post id;Date;Media type;Views;Likes;Replies;Reposts;Quotes;Bookmarks\n' + [1, 2, 3, 4].map(i => `${i}7;2026-11-0${i}T22:00:00+0000;image;100;5;1;1;1;1`).join('\n')); o.xx = [sub(), UT.T.th];
    /* другое написание колонок, пояс словом «UTC», время без пояса, нет колонки quotes, цитата числом */
    const alt = (h, f) => P.map((r, i) => i ? r.map((v, k) => f(v, k)) : r.map(h)); await open({ posts: alt(h => h.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), (v, k) => k === 1 ? v.replace('T', ' ').replace('+0000', ' UTC') : v) }); o.alt = [sub(), all()['ER по просмотрам'], UT.T.dims.map(d => d.h).join()];
    await open({ posts: alt(h => h, (v, k) => k === 1 ? v.replace('T', ' ').replace('+0000', '') : k === 7 ? 0 : v) }); o.noz = [sub(), UT.T.notes.map(n => n.t).join('|'), UT.T.ask.length, UT.T.cols.find(c => /^Цитата/.test(c.h)).one];
    await open({ posts: P.map(r => r.filter((_, k) => k !== 12)) }); o.noq = [UT.T.rows.length, Object.keys(all()).join(), UT.T.notes.map(n => n.t).join('|')];
    /* незнакомый формат клиенту не уходит как есть; лист «constructor» — просто название */
    await open({ constructor: alt(h => h, (v, k) => k === 4 && v === 'VIDEO' ? 'constructor' : v) }); o.odd = [UT.groups[0].name, UT.T.dims[0].vals.slice().sort().join()];
    /* сохранённый месяц опустел: октябрьская запись по Ташкенту уже ноябрьская */
    await open(TH); let said = ''; window.toast = t => { said = t; }; _utApply({ gi: UT.gi, p: '2026-10' }); o.gone = [UT.p, utPick().length, /снят/.test(said)]; window.toast = () => { };
    return o;
  });
  const has = (a, w) => a && Object.keys(w).every(k => a[k] === w[k]), p = R.p, d = R.d, l = R.l;
  ok('публикаций 4: репосты чужих записей не считаются', R.gs.includes('Публикации · 4') && /4 публикации/.test(p.sub) && R.pl[2] === 'Все 4 публикации', [R.gs, p.sub, R.pl]);
  ok('о двух репостах сказано в заметке', p.notes.some(n => /^2 репоста чужих записей/.test(n)), p.notes);
  ok('просмотры 2 030, реакции 100, ER 4,93 %', has(p.m, { 'Просмотры': '2 030', 'Лайки': '71', 'Ответы': '16', 'Репосты': '8', 'Цитаты': '5', 'Отправки': '12', 'Реакции': '100', 'ER по просмотрам': '4,93 %' }) && Object.keys(p.m).length === 8, p.m);
  ok('отправки в ER не входят, формула видна', R.how === '(лайки + ответы + репосты + цитаты) ÷ просмотры', R.how);
  ok('день публикации — по Ташкенту: период с 1 по 5 ноября', R.days === '2026-11-05,2026-11-04,2026-11-01,2026-11-01' && /01\.11\.2026 — 05\.11\.2026$/.test(p.sub), [R.days, p.sub]);
  ok('о переносе дней сказано: две публикации', p.notes.some(n => /Ташкент/.test(n) && /: 2$/.test(n)), p.notes);
  ok('источник — Threads, вопросов нет', /^Threads · Публикации · /.test(p.sub) && R.pl[0] === '' && R.pl[1] === 'Узнала сама: Threads' && p.ask === 0, [p.sub, R.pl]);
  ok('форматы и темы по-русски', p.dims.join('|') === 'Формат: Видео/Карусель/Текст/Фото|Тема: Новости/Советы', p.dims);
  ok('публикация названа текстом и датой, а не номером', R.pl[3] === 'Публикация' && /^Три новости · 05\.11\|Второй совет · 04\.11/.test(R.post), [R.pl[3], R.post]);
  ok('фильтр «Текст»: 1 000 просмотров, ER 6 %, 1 из 4', R.flt.join() === '1 000,6 %,1 из 4 публикаций', R.flt);
  ok('сохранённый раньше отчёт: фильтр TEXT_POST и показатель reposts находятся', R.old.join() === 'Текст,Репосты', R.old);
  ok('у клиента тот же ER 4,93 % и русские названия', R.cl[0] === '4,93 %' && R.cl[1] === '4,93 %' && !/[a-z]{3}/.test(R.cl[2]), R.cl);
  ok('подписчики — последнее число 110 и прирост 10', has(d.m, { 'Подписчики': '110', 'Прирост подписчиков': '10', 'Просмотры профиля': '30' }) && Object.keys(d.m).length === 3 && R.st === '10', [d.m, R.st]);
  ok('подписчиков не складываем', /Подписчики:на последнюю дату/.test(R.dk), R.dk);
  ok('лист профиля назван по-русски, источник Threads', d.name === 'Профиль по дням' && /^Threads · Профиль по дням · 5 строк/.test(d.sub) && d.ask === 0, d);
  ok('переходы: 35 кликов, видно каждую ссылку', l.name === 'Переходы по ссылкам' && l.m['Клики'] === '35' && /^example\.com\/b 20/.test(R.lb[0]) && R.lb.length === 3, [l, R.lb]);
  ok('ссылка из файла — текст, а не разметка', R.x === undefined, R.x);
  ok('после сохранения читается так же', R.re === R.gs.join(), R.re);
  ok('CSV и время с «Z» — то же самое', /4 публикации · 01\.11\.2026 — 05\.11\.2026$/.test(R.csv[0]) && R.csv[1] === '4,93 %', R.csv);
  ok('время уже ташкентское — день не сдвигаем', /31\.10\.2026 — 05\.11\.2026$/.test(R.tz5), R.tz5);
  ok('профиль без публикаций Threads читается как раньше', R.alone.name === 'account_daily' && Object.keys(R.alone.m).join() === 'profile_views,followers_count', R.alone);
  ok('чужая выгрузка с replies и reposts — не Threads, день не сдвинут', /^SMM · /.test(R.alien[0]) && R.alien[2] === '2026-11-01' && !/ER/.test(R.alien[1]), R.alien);
  ok('источник выбран руками: Meta — без правил Threads, SMM — с ними', R.forced.join() === 'false,6' && R.smm[0] === 4 && /^Threads · /.test(R.smm[1]), [R.forced, R.smm]);
  ok('книга: листы Threads по-русски, форматы соседних листов не тронуты', R.bk[0] && /Threads: Публикации/.test(R.bk[1]) && /Профиль по дням/.test(R.bk[1]) && /Переходы по ссылкам/.test(R.bk[1]) && /Посты Instagram/.test(R.bk[1]) && /IMAGE/.test(R.nb) && /^4:/.test(R.nb), [R.bk, R.nb]);
  ok('слова «клиент», «расходы», «бюджет» в постах и темах не ломают суммы', has(R.w1, { 'Просмотры': '400', 'ER по просмотрам': '5 %' }) && has(R.w2, { 'Просмотры': '400', 'ER по просмотрам': '5 %' }), [R.w1, R.w2]);
  ok('быстрый рост: подписчиков 45, прирост 35', has(R.fast, { 'Подписчики': '45', 'Прирост подписчиков': '35' }), R.fast);
  ok('два аккаунта: прирост вместе 30, у выбранного 25', has(R.two, { 'Подписчики': 'по группам', 'Прирост подписчиков': '30' }) && has(R.twoB, { 'Подписчики': '925', 'Прирост подписчиков': '25' }), [R.two, R.twoB]);
  ok('месяцы на разных листах — один аккаунт: 118 и +18', has(R.mon, { 'Подписчики': '118', 'Прирост подписчиков': '18' }), R.mon);
  ok('порядок листов от репостов не зависит', R.ord === 'Публикации,Профиль по дням', R.ord);
  ok('листы Instagram и рекламы рядом — не Threads', R.mix === 'Threads: Публикации:p|ig_daily:|meta_ads:', R.mix);
  ok('выгрузка X с закладками — не Threads', !/Threads/.test(R.xx[0]) && R.xx[1] === '', R.xx);
  ok('колонки «Media type» и время «UTC» читаются так же', /4 публикации · 01\.11\.2026 — 05\.11\.2026$/.test(R.alt[0]) && R.alt[1] === '4,93 %' && R.alt[2] === 'Формат,Тема', R.alt);
  ok('времени без пояса не сдвигаем и говорим об этом, 0 в «цитате» — «Нет»', /31\.10\.2026/.test(R.noz[0]) && /нет часового пояса/.test(R.noz[1]) && R.noz[2] === 0 && R.noz[3] === 'Нет', R.noz);
  ok('нет колонки quotes: репосты всё равно не считаются, ER не выдумываем', R.noq[0] === 4 && !/ER/.test(R.noq[1]) && /ER не посчитан/.test(R.noq[2]), R.noq);
  ok('незнакомый формат — «Другое», странное имя листа — как в файле', R.odd.join('|') === 'constructor|Другое,Карусель,Текст,Фото', R.odd);
  ok('опустевший месяц в сохранённом отчёте снимается, и об этом сказано', R.gone.join() === ',4,true', R.gone);
  ok('ошибок на странице нет', !errs.length, errs);
  await b.close(); console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────'); process.exit(fail ? 1 : 0);
})();
