/* probe_adstruth — отчёт рекламы не врёт в мелочах. Числа придуманы и посчитаны вручную.
   Охраняет: одни половины периода на весь отчёт (кампания, которая остановилась 14-го, раньше показывала 0 %), расход и ROAS
   в первых плитках, «мало данных», причину роста; у клиента — лидеров по каждой цифре («Остальные — 100 %» и «0 % — самая
   большая доля» у переписок), одинаковые лучшие дни, предупреждение о скрытых деньгах, набор «Главное», название и
   переименование кампаний и объявлений. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 900 }, reducedMotion: 'reduce' }), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    window.toast = () => { }; window.ADS_ON = true; window.LIVE = false; const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = []; window.agIsOwner = () => true; window.agCanEditProject = () => true;
    PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS; openProject(0);
    const o = {}, sp = x => String(x).replace(/[\u00a0\u202f]/g, ' ').replace(/\s*\n\s*/g, ' ').trim(), wait = t => new Promise(r => setTimeout(r, t)), $ = q => document.querySelector(q), A = (q, e) => [...(e || document).querySelectorAll(q)].map(x => sp(x.innerText)), z = i => ('0' + i).slice(-2);
    /* 26 дней, половины 1–13 и 14–26. Шесть объявлений на покупки (по 4 USD в день, шестое — с 16-го, 10 USD и 2 покупки).
       Покупки: 32 → 42 (+31 %), расход на них 260 → 370 (+42 %), цена 8,125 → 8,81 (+8 %). Всего 74 за 630 = 8,51; ценность 30 за каждую, ROAS 3,52.
       Кампания «Заявки»: анкета (8 USD, 4 заявки, 4-го — 10: всего 110) и две темы переписок (142 и 78, лучшие дни 6, 8 и 11 — по 12).
       «Блог»: 1–14 декабря, по 1 USD и 30 переходов — 420. Расход всего 630 + 208 + 104 + 14 = 956. */
    const S = 'actions:offsite_conversion.fb_pixel_purchase', L = 'actions:onsite_conversion.lead_grouped', M = 'actions:onsite_conversion.messaging_conversation_started_7d', K = 'actions:link_click';
    let t = 'День;Название кампании;Название группы объявлений;Название объявления;Сумма затрат (USD);Показы;Клики по ссылке;Результаты;Индикатор результата;Покупки;Ценность конверсии покупок;ROAS (окупаемость инвестиций в рекламу) для покупок\n';
    const row = (i, c, g, a, s, n, k) => { const p = k === S && n; t += ['2026-12-' + z(i), c, g, a, s, 1000, 20, n || '', n ? k : '', p || '', p ? p * 30 : '', p ? p * 30 / s : ''].join(';') + '\n'; };
    for (let i = 1; i <= 26; i++) {
      row(i, 'Каталог', 'Широкая', 'Кухня', 4, 1, S); row(i, 'Каталог', 'Широкая', 'Шкаф', 4, i % 2 ? 0 : 1, S); row(i, 'Каталог', 'Широкая', 'Стол', 4, i < 9 ? 1 : 0, S); row(i, 'Каталог', 'Широкая', 'Диван', 4, [2, 4, 6].includes(i) ? 1 : 0, S); row(i, 'Каталог', 'Широкая', 'Лампа', 4, [1, 3].includes(i) ? 1 : 0, S);
      if (i > 15) row(i, 'Новинка', 'Похожие', 'Ролик_v2', 10, 2, S);
      row(i, 'Заявки', 'Форма', 'Анкета', 8, i === 4 ? 10 : 4, L); row(i, 'Заявки', 'Директ', 'Вопрос', 2, [6, 8, 11].includes(i) ? 9 : 5, M); row(i, 'Заявки', 'Директ', 'Размер', 2, 3, M);
      if (i < 15) row(i, 'Блог', 'Читатели', 'Статья', 1, 30, K);
    }
    window.__t = t; utOpen(); await utFile(new File([t], 'DTR-Кампании-1-дек-2026-26-дек-2026.csv')); await wait(300);
    const tile = () => A('.ut-tile'), metric = h => utSet('m', UT.T.metrics.findIndex(c => c.h === h)), rows = rx => { const c = [...document.querySelectorAll('.utd-c .ut-card')].find(c => rx.test(c.querySelector('h4').textContent)); return c ? A('.ut-br', c) : []; };
    o.ask = UT.T.ask.length; o.tiles = tile(); o.kpa = A('.ut-kp'); o.h2 = A('.utd-top h2')[0]; const talk = () => A('#ut-b .ut-p').concat([...document.querySelectorAll('.utd-say')].map(e => e.getAttribute('aria-label')), A('.utd-say p')).join(' ').replace(/[\u00a0\u202f]/g, ' '); o.p = talk(); o.fact = A('.utd-say strong').join('|'); o.names = UT.T.metrics.map(c => c.h); o.note = UT.T.notes.map(n => n.b).join(' '); o.fl = A('.utd-o')[0]; o.flN = document.querySelectorAll('.utd-o b').length;
    o.ads = rows(/по объявлениям/); o.top = sp(($('.utd-main') || {}).innerText || ''); o.hi = document.querySelectorAll('.utd-main .hi').length; metric('Переписки'); await wait(60); o.top2 = sp($('.utd-main').innerText); o.p2 = talk();
    metric('Переходы'); await wait(60); o.blog = tile().find(x => /^Переходы/.test(x)); metric('Цена перехода'); await wait(60); o.blogP = tile().find(x => /^Цена перехода/.test(x)); const C = _utCardCalc(UT.T, 'x').a, cd = h => (C.find(c => c.h === h) || {}).d; o.card = [cd('Покупки'), cd('Переходы'), cd('Расход')];
    /* под фильтром «Блог» период отчёта — его четырнадцать дней: 7 к 7, сравнивать честно */
    metric('Переходы'); utFilter(UT.T.dims.find(d => /^кампани/i.test(d.h)).i, 'Блог'); await wait(60); o.only = tile().find(x => /^Переходы/.test(x)); utReset(); await wait(60);
    /* ── клиент ── */
    utRep(); await wait(60); const lab = h => [...document.querySelectorAll('.utp-c')].find(l => l.querySelector('span').firstChild.textContent === h).querySelector('input'), see = async (m, g) => { utrSet('m', UTR.p.m.findIndex(x => x.t === m)); if (g) utrSet('g', UTR.A.o.G.findIndex(x => x.t === g)); await wait(30); return { h: A('.ur-top h2')[0], s: A('.ur-top p')[0], l: A('.ur-br .ur-o'), w: A('.ur-f'), b: A('.ur-br')[0] }; };
    o.title = $('#utp-t').value; o.onSafe = [lab('Переходы').checked, lab('Покупки').checked, lab('Расход').checked]; o.warn = A('#utp-w .utp-cash')[0]; o.lead = await see('Заявки', 'Объявление'); o.msg = await see('Переписки', 'Объявление'); o.buy = await see('Покупки', 'Объявление'); o.pins = document.querySelectorAll('.ur-bs .hi').length;
    const P = JSON.stringify(utSnap()); o.sum = UTR.p.m.map((m, i) => m.t + '=' + sp(UTR.p.views[0].kpi[i])).join('|');
    utrSet('m', UTR.p.m.findIndex(x => x.t === 'Переписки')); utrSet('day', 3); await wait(30); o.play = A('.ur-br .ur-o').concat(A('.ur-br h4')); utrSet('day', -1);
    $('.utp-cash button').click(); await wait(60); o.cash = [lab('Расход').checked, lab('Цена покупки').checked, lab('ROAS').checked, lab('Цена перехода').checked, !!$('.utp-cash')]; o.price = await see('Цена переписки', 'Объявление');
    $('[data-ps=main]').click(); await wait(60); o.kp = A('.ur-kp'); utrSet('g', UTR.A.o.G.findIndex(x => x.t === 'Кампания')); utrSet('f', 0); await wait(30); o.kpf = A('.ur-kp').find(x => /^Расход/.test(x)); utrSet('f', 0); o.main = [UTR.p.m.map((m, i) => m.t + '=' + sp(UTR.p.views[0].kpi[i])).join('|'), !!$('.utp-cash'), $('[data-ps=main]').getAttribute('aria-pressed')]; utRepText(); o.txt = $('#utp-n').value; o.go = [$('#utp-go').disabled, A('#utp-w [role=alert]')];
    /* названия для клиента */
    const D = $('#utp-nn details'); D.open = true; const f = [...D.querySelectorAll('input')], one = v => f.find(i => i.dataset.v === v); o.list = f.map(i => i.dataset.v); const i = one('Ролик_v2'); i.focus(); i.value = 'Новогодний ролик'; i.dispatchEvent(new Event('input', { bubbles: true })); await wait(500); o.keep = document.activeElement === i; i.blur();
    const nn = p => { p.note = ''; return JSON.stringify(p); }, Q = nn(_utRepPay()); o.ren = [/Ролик_v2/.test(Q), /Новогодний ролик/.test(Q), /Ролик_v2/.test($('#utr-box').innerText), /Новогодний ролик/.test($('#utp-n').value), Q.replace(/Новогодний ролик/g, 'Ролик_v2').length === nn(utSnap()).length]; const j = [...document.querySelectorAll('#utp-nn input')].find(x => x.dataset.v === 'Стол'); j.value = 'Новогодний ролик'; utRepNm(j); await wait(500); o.same = A('#utp-w .ads-hint').join(' '); j.value = ''; utRepNm(j); await wait(450);
    /* отправка: клиенту — новые названия, у себя помним замену */
    const sent = []; utSave = async () => true; const q = new Proxy(() => { }, { get: (_, k) => k === 'then' ? r => r({ data: [{ id: 1 }], error: null }) : k === 'update' ? x => { if (x.payload) sent.push(x); return q; } : () => q }); window.SB = { from: () => q }; await utRepSend(); const say = []; window.tgNotify = (...a) => say.push(a); Object.assign(PROJECTS[0], { tg_chat_id: 1, tg_settings: {} }); utRep(); await wait(60); const uts = PROJECTS[0]._uts; PROJECTS[0]._uts = { rows: [], sent: [] }; utRepView(); const first = $('#utp-i').textContent; const q0 = new Proxy(() => { }, { get: (_, k) => k === 'then' ? r => r({ data: [], error: null }) : () => q0 }); window.SB = { from: () => q0 }; await utRepSend(); o.tg = [/В Telegram-группу придёт сообщение/.test(first), say.length, say[0] && say[0][1], say[0] && say[0][2].title]; window.SB = { from: () => q }; PROJECTS[0]._uts = uts; delete PROJECTS[0].tg_chat_id; o.sent = sent.length && [sent[0].title, /Ролик_v2/.test(JSON.stringify(sent[0].payload)), JSON.stringify(Object.values(UT.mems)[0].nm)]; utRep(); await wait(60); o.again = $('#utr-box').innerText.includes('Новогодний ролик'); utRepOff();
    /* своё название дашборда не трогаем */
    UT.mems = {}; UT.title = 'Декабрь для DeTroyd Smart'; utRep(); o.own = $('#utp-t').value; utRepOff();
    /* отчёт, отправленный раньше: тот же снимок — лидеры верные, период из названия второй раз не пишем */
    utrOpen('Реклама Meta, 1–26 декабря 2026', '26 декабря 2026', JSON.parse(P)); await wait(60); utrSet('m', UTR.p.m.findIndex(x => x.t === 'Переписки')); utrSet('g', UTR.A.o.G.findIndex(x => x.t === 'Объявление')); await wait(30); o.old = [A('#utr-box .ur-br .ur-o'), A('.ur-per')[0], $('#utr-ttl').textContent]; pd2Close(); return o;
  });
  const T = R.tiles || [];
  ok('вопросов нет, цели разобраны', R.ask === 0, R.ask);
  ok('первые плитки: результаты с ценой, расход 956 и ROAS 3,52', T.map(x => x.replace(/ (Шла|[↑↓]).*| [\d].*/, '')).join('|') === 'Покупки|Цена покупки|ROAS|Заявки|Цена заявки|Переписки|Цена переписки|Расход' && /956 USD/.test(T[7]) && /3,52/.test(T[2]) && R.kpa.length === 4 && /ROAS/.test(R.kpa[0]) && /^Расход.*Из них на покупки 630 USD$/.test(R.kpa[3]), [T, R.kpa]);
  ok('вывод сверху: сколько, почём, окупаемость; факты роста крупно', R.h2 === 'Покупки: 74 по цене 8,51 USD, ROAS 3,52' && R.fact === '+31 %|+42 %|+8 %', [R.h2, R.fact]);
  ok('половины 14–26 к 1–13: покупки ↑ 31 %, цена ↑ 8 %', /↑ 31 % 74/.test(T[0]) && /↑ 8 % 8,51 USD/.test(T[1]) && /14–26 дек к 1–13 дек/.test(R.p), [T, R.p]);
  ok('кампания шла не весь период — вместо процента её дни', /Шла 1–14 дек 420/.test(R.blog) && /Шла 1–14 дек/.test(R.blogP) && !/%/.test(R.blog), [R.blog, R.blogP]);
  ok('под фильтром одной кампании сравниваются её дни', /0 % 420/.test(R.only), R.only);
  ok('карточка в списке говорит то же', R.card[0] === 31 && R.card[1] === undefined && R.card[2] > 0, R.card);
  ok('рост объяснён: расход на покупки +42 % и новая кампания', /Покупки: \+31 % во второй половине периода, расход на них \+42 %, цена покупки \+8 %\. С 16 декабря идёт «Новинка», на неё пришлось 22 из 42/.test(R.p) && !/идёт/.test(R.p2), [R.p, R.p2]);
  ok('«Покупки» без приписки, колонка файла — «все кампании»', R.names[0] === 'Покупки' && R.names.includes('Покупки (все кампании)') && !R.names.some(h => /результат/.test(h)), R.names);
  ok('цель взята из той же группы объявлений — так и написано', /той же группы объявлений, поэтому/.test(R.note), R.note);
  ok('в фильтрах рекламы нет чисел, похожих на продажи', R.flN === 0 && !/\d/.test(R.fl), [R.fl, R.flN]);
  ok('меньше десяти покупок — «мало данных», больше — нет', R.ads.some(x => /^Диван.*мало данных/.test(x)) && R.ads.some(x => /^Стол.*мало данных/.test(x)) && !R.ads.some(x => /^(Кухня|Шкаф|Ролик_v2).*мало данных/.test(x)), R.ads);
  ok('одинаковые лучшие дни: девять — числом, три — списком', /выше всего 4, так 9 раз/.test(R.top) && R.hi === 9 && /выше всего 12: 6\.12, 8\.12 и 11\.12/.test(R.top2), [R.top.slice(0, 80), R.hi, R.top2.slice(0, 80)]);
  ok('название для клиента вместо имени файла; своё не меняем', R.title === 'Реклама Meta, 1–26 декабря 2026' && R.own === 'Декабрь для DeTroyd Smart', [R.title, R.own]);
  ok('«Безопасное»: мелкая цель и деньги выключены, о деньгах сказано', R.onSafe.join() === 'false,true,false' && /Клиент не увидит расход, цену результата и ROAS\. Добавить/.test(R.warn), [R.onSafe, R.warn]);
  ok('переписки по объявлениям: 142 и 78, без «Остальных»', R.msg.l.join('|') === 'Вопрос 142 65 %|Размер 78 35 %' && R.msg.w.some(x => /^65 % Вопрос — самая большая доля/.test(x)) && !R.msg.w.some(x => /^0 %/.test(x)), R.msg);
  ok('переписки: три лучших дня', /Лучшие дни — 6, 8 и 11 декабря: по 12/.test(R.msg.s), R.msg.s);
  ok('заявки дало одно объявление: ни «Остальных — 100 %», ни «0 %»; лучший день один', !R.lead.l.length && /делить нечего/.test(R.lead.b) && !R.lead.w.some(x => /^0 %|Кухня/.test(x)) && /Лучший день — 4 декабря: 10/.test(R.lead.s), R.lead);
  ok('покупки: все шесть объявлений с покупками, девять лучших дней не перечисляем', R.buy.l.join('|') === 'Кухня 26 35 %|Ролик_v2 22 30 %|Шкаф 13 18 %|Стол 8 11 %|Диван 3 4 %|Лампа 2 3 %' && !/Лучш/.test(R.buy.s || '') && R.pins === 9, [R.buy, R.pins]);
  ok('показ по дням: список за весь период и подписан', R.play.includes('Вопрос 142 65 %') && /за весь период/.test(R.play.join(' ')), R.play);
  ok('«Добавить» включает расход, цены открытых результатов и ROAS', R.cash.join() === 'true,true,true,false,false', R.cash);
  ok('цена переписки по объявлениям — у тех, где переписки', R.price.l.length === 2 && /^Вопрос 0,37 USD/.test(R.price.l[0]) && /^Размер 0,67 USD/.test(R.price.l[1]), R.price.l);
  ok('«Главное»: результаты, цены, расход, ROAS', R.main[0].split('|').sort().join('|') === 'ROAS=3,52|Заявки=110|Переписки=220|Покупки=74|Расход=956 USD|Цена заявки=1,89 USD|Цена переписки=0,47 USD|Цена покупки=8,51 USD' && !R.main[1] && R.main[2] === 'true', R.main);
  ok('ROAS стоит у покупок, под общим расходом — часть на покупки: 630 из 956', R.kp.some(x => /^Покупки 74 Цена покупки 8,51 USD ROAS 3,52$/.test(x)) && R.kp.includes('Расход 956 USD Из них на покупки 630 USD'), R.kp);
  ok('выбрана кампания — часть расхода считается по ней: 26 × 20 = 520', R.kpf === 'Расход 520 USD Из них на покупки 520 USD', R.kpf);
  ok('черновик комментария без «0 %» и не мешает отправить', /^С 1 по 26 декабря получили 74 покупки по 8,51 USD, 110 заявок по 1,89 USD и 220 переписок по 0,47 USD\. Расход — 956 USD, ROAS покупок — 3,52\.$/m.test(R.txt.replace(/[\u00a0\u202f]/g, ' ')) && !/0 %/.test(R.txt) && !R.go[0] && !R.go[1].length, [R.txt, R.go]);
  ok('переименование: клиент видит новое имя, цифры те же, поле не сбивается', R.list.includes('Ролик_v2') && R.keep && R.ren.join() === 'false,true,false,true,true', [R.ren, R.keep, R.list]);
  ok('два одинаковых названия — предупреждаем', /В группе «Объявление» два одинаковых названия/.test(R.same), R.same);
  ok('клиенту ушли новые названия, замена запомнилась', R.sent && !R.sent[1] && /Новогодний ролик/.test(R.sent[2]) && R.again, [R.sent, R.again]);
  ok('группа Telegram подключена: о сообщении сказано, новый отчёт его отправляет', R.tg.join('|') === 'true|1|report_published|Реклама Meta, 1–26 декабря 2026', R.tg);
  ok('раньше отправленный отчёт показывает верных лидеров; период в шапке один раз', R.old[0].join('|') === 'Вопрос 142 65 %|Размер 78 35 %' && /^1–26 декабря 2026/.test(R.old[1]) && R.old[2] === 'Реклама Meta', R.old);
  /* ── переименование и редкие случаи ── */
  const G = await page.evaluate(async () => {
    const o = {}, sp = x => String(x).replace(/[\u00a0\u202f]/g, ' ').replace(/\s*\n\s*/g, ' ').trim(), wait = t => new Promise(r => setTimeout(r, t)), $ = q => document.querySelector(q), A = q => [...document.querySelectorAll(q)].map(x => sp(x.innerText)), z = i => ('0' + i).slice(-2), S = 'actions:offsite_conversion.fb_pixel_purchase', L = 'actions:onsite_conversion.lead_grouped';
    const H = 'День;Название кампании;Название объявления;Сумма затрат (USD);Показы;Клики по ссылке;Результаты;Индикатор результата', load = async (t, n) => { utOpen(); await utFile(new File([t], n || 'Meta.csv')); }, dim = rx => UT.T.dims.find(d => rx.test(d.h)), key = rx => (dim(rx) || UT.T.label).key, nm = (k, m) => { UT.rep.nm = { [k]: m }; utRepView(); };
    /* похожие, длинные и служебные имена в строке фильтра: каждое меняется само, соседнее не задето */
    const long = 'Д'.repeat(120) + '_СЕКРЕТ', C = ['Лето', 'Лето 2', long, 'constructor', 'Осень']; let t = H + '\n'; for (let i = 1; i <= 26; i++) C.forEach((c, q) => { t += ['2026-12-' + z(i), c, 'Ролик ' + q, 5 + q, 100, 5, 1 + q, S].join(';') + '\n'; });
    await load(t); const ci = dim(/^кампани/i).i; UT.f[ci] = ['Лето', 'Лето 2']; utRep(); nm(key(/^кампани/i), { 'Лето': 'Лето 2', 'Лето 2': 'Лето' }); o.swap = _utRepPay().sub; nm(key(/^кампани/i), { 'Лето': 'Сезон' }); o.one = _utRepPay().sub; utRepOff();
    UT.f = {}; UT.f[ci] = [long]; utRep(); o.offer = [...document.querySelectorAll('#utp-nn input')].map(i => i.dataset.v).includes(long.slice(0, 120)); nm(key(/^кампани/i), { [long.slice(0, 120)]: 'Ролик' }); o.long = _utRepPay().sub; utRepOff(); UT.f = {};
    utRep(); o.proto = [...document.querySelectorAll('#utp-nn input')].filter(i => i.value).length; UT.rep.note = 'Хорошо сработала Осень'; nm(key(/^кампани/i), { 'Осень': 'Сезон' }); o.said = [$('#utp-go').disabled, /Осень/.test(A('#utp-w [role=alert]').join())]; utRepOff();
    /* сразу после замены нажали «Отправить» */
    const sent = [], q = new Proxy(() => { }, { get: (_, k) => k === 'then' ? r => r({ data: [{ id: 1 }], error: null }) : k === 'update' ? x => { if (x.payload) sent.push(x); return q; } : () => q }); window.SB = { from: () => q }; utSave = async () => true; UT.mems = {};
    utRep(); utRepText(); document.querySelector('#utp-nn details').open = true; const e = [...document.querySelectorAll('#utp-nn input')].find(i => i.dataset.v === 'Осень'); e.value = 'Сезон'; utRepNm(e); await utRepSend(); o.quick = [/Осень/.test(JSON.stringify(sent[0].payload)), /Сезон/.test(sent[0].payload.note)];
    /* сорок пять объявлений: это уже строки «Самые заметные», их имена тоже можно заменить */
    t = H + '\n'; for (let i = 1; i <= 45; i++) t += ['2026-12-' + z(i % 26 + 1), i % 2 ? 'А' : 'Б', 'Банер_' + i, 5, 100, 5, i, S].join(';') + '\n'; await load(t); UT.mems = {}; utRep(); o.lab = [!!UT.T.label, UT.rep.best, [...document.querySelectorAll('#utp-nn input')].some(i => i.dataset.v === 'Банер_45')]; nm(UT.T.label.key, { Банер_45: 'Главный ролик' }); const J = JSON.stringify(_utRepPay()); o.lab.push(/Банер_45/.test(J), /Главный ролик/.test(J)); utRepOff();
    /* своё название помним, поставленное платформой — пересчитываем под новый период */
    t = H + '\n'; for (let i = 0; i < 56; i++) { const d = new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10); t += [d, 'Каталог', 'Кухня', 5, 100, 5, 2, S].join(';') + '\n' + [d, 'Осень', 'Анкета', 3, 100, 5, 3, L].join(';') + '\n'; if (i >= 28) t += [d, 'Осень', 'Шкаф', 9, 100, 5, 3, S].join(';') + '\n'; }
    await load(t, 'DTR-Кампании-1-нояб-2026-26-дек-2026.csv'); UT.mems = {}; utRep(); o.t1 = $('#utp-t').value; await utRepSend(); utSet('p', '2026-11'); utRep(); o.t2 = $('#utp-t').value; UT.rep.title = 'Моё'; await utRepSend(); utSet('p', ''); utRep(); o.t3 = $('#utp-t').value; utRepOff();
    /* «Осень» шла и раньше, только с другой целью: новой её не называем */
    utSet('m', 0); await wait(50); o.why = A('#ut-b .ut-p').concat([...document.querySelectorAll('.utd-say')].map(e => sp(e.getAttribute('aria-label'))), A('.utd-say p')).join(' ');
    /* в файле своя цена: она по всем покупкам, и формула, и имя об этом говорят. Цель: 5 USD, файл: 260/52 + заявки */
    t = H + ';Покупки;Цена за покупку (USD)\n'; for (let i = 1; i <= 26; i++) t += ['2026-12-' + z(i), 'Каталог', 'Кухня', 10, 100, 5, 2, S, 2, 5].join(';') + '\n' + ['2026-12-' + z(i), 'Заявки', 'Анкета', 6, 100, 5, 3, L, 1, 6].join(';') + '\n';
    await load(t); o.f = UT.T.metrics.filter(c => c.agg === 'ratio' && /окупк/.test(c.h)).map(c => c.h + ': ' + _utHow(c)); UT.mems = {}; utRep(); UT.T.metrics.forEach(c => { UT.rep.m[c.key] = c.h === 'Покупки' || c.h === 'Расход' || /^Цена за покупку/.test(c.h); }); UTR.m = 0; utRepView(); o.h = A('.ur-top h2')[0]; utRepOff();
    /* выбрали объявление с покупками и перешли к заявкам: строка на месте, фильтр снимается */
    t = H + '\n'; for (let i = 1; i <= 26; i++) { for (let k = 1; k <= 7; k++) t += ['2026-12-' + z(i), 'К', 'Т' + k, 5, 100, 5, 9 - k, S].join(';') + '\n'; for (let k = 1; k <= 3; k++) t += ['2026-12-' + z(i), 'З', 'Ф' + k, 5, 100, 5, k, L].join(';') + '\n'; }
    await load(t); UT.mems = {}; utRep(); const m = h => UTR.p.m.findIndex(x => x.t === h); utrSet('m', m('Покупки')); utrSet('g', UTR.A.o.G.findIndex(x => x.t === 'Объявление')); utrSet('f', 0); utrSet('m', m('Заявки')); const on = $('.ur-br .ur-o[aria-pressed=true]'); o.sel = [on && sp(on.innerText), A('.ur-br .ur-o').length]; if (on) on.click(); o.sel.push(A('.ur-br .ur-o').join('|')); utRepOff();
    /* обычная таблица: последний день не заполнен — стрелка по заполненным дням; доля в процентах по товарам в одном масштабе */
    t = 'Дата;Товар;Выручка;Заказы\n'; for (let i = 1; i <= 30; i++) t += [z(i) + '.11.2026', i % 2 ? 'А' : 'Б', i === 30 ? '' : i < 15 ? 100 : 200, 5].join(';') + '\n'; await load(t); o.rev = A('.ut-tile').find(x => /^Выручка/.test(x)); return o;
  });
  ok('строка фильтра: имена меняются по отдельности, соседние и длинные не задеты', G.swap === 'Кампания: Лето 2, Лето' && G.one === 'Кампания: Сезон, Лето 2' && G.long === 'Кампания: Ролик' && G.offer, [G.swap, G.one, G.long, G.offer]);
  ok('имя «constructor» ничего не ломает', G.proto === 0, G.proto);
  ok('прежнее имя в комментарии — отправка ждёт решения', G.said.join() === 'true,true', G.said);
  ok('замена и сразу «Отправить»: прежнего имени нет и в комментарии', G.quick.join() === 'false,true', G.quick);
  ok('«Самые заметные»: имена строк тоже меняются', G.lab.join() === 'true,true,true,false,true', G.lab);
  ok('название следует за периодом, своё — остаётся', G.t1 === 'Реклама Meta, 1 ноября – 26 декабря 2026' && G.t2 === 'Реклама Meta, 1–30 ноября 2026' && G.t3 === 'Моё', [G.t1, G.t2, G.t3]);
  ok('кампания сменила цель — «с … идёт» не пишем', /Покупки: \+/.test(G.why) && !/идёт|закончилась/.test(G.why), G.why);
  ok('цена из файла — про все кампании, в заголовок цели не попадает', G.f.some(x => /^Цена за покупку \(все кампании\): .*÷ Покупки \(все кампании\)$/.test(x)) && G.h === 'Покупки: 52', [G.f, G.h]);
  ok('выбранное объявление остаётся в списке и снимается', /^Т1/.test(G.sel[0] || '') && G.sel[1] === 4 && /^Ф3 78 50 %\|Ф2 52 33 %\|Ф1 26 17 %$/.test(G.sel[2]), G.sel);
  ok('обычная таблица без последнего дня: стрелка есть', /↑/.test(G.rev), G.rev);
  /* телефон: ничего не вылезает, кнопка «Добавить» под палец */
  await page.setViewportSize({ width: 390, height: 780 });
  const F = await page.evaluate(async () => { utOpen(); await utFile(new File([window.__t], 'DTR-Кампании-1-дек-2026-26-дек-2026.csv')); utRep(); document.querySelector('#utp-nn details').open = true; await new Promise(r => setTimeout(r, 200)); const r = q => document.querySelector(q).getBoundingClientRect(); const o = [r('.utp-cash button').height, r('#utp-nn summary').height, r('#utp-nn input').height, [...document.querySelectorAll('.utp *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > innerWidth + 1 && !e.closest('.ur-sc,.ur-gs,.utr-per'); }).length]; utRepOff(); return o; });
  ok('телефон: кнопки не меньше 44, по ширине всё помещается', F[0] >= 44 && F[1] >= 44 && F[2] >= 44 && F[3] === 0, F);
  /* ── новый вид: ничего ложного и ничего обрезанного ── */
  const K = await page.evaluate(async () => {
    const sp = x => String(x).replace(/[\u00a0\u202f]/g, ' ').trim(), z = i => ('0' + i).slice(-2), o = {}, h2 = () => sp((document.querySelector('.utd-top h2') || { innerText: '' }).innerText).replace(/\s+/g, ' '), pick = h => utSet('m', UT.T.metrics.findIndex(c => c.h === h));
    let t = 'День;Кампания;Код валюты;Расход;Показы;Клики;CPM;CPC\n'; for (let i = 1; i <= 12; i++) t += ['2026-12-' + z(i), 'А', 'USD', 10, 1000, 20, 10, 0.5].join(';') + '\n' + ['2026-12-' + z(i), 'Б', 'UZS', 120000, 1000, 20, 120000, 6000].join(';') + '\n';
    utOpen(); await utFile(new File([t], 'x.csv')); pick('Показы'); o.cur = h2(); pick('Клики'); o.cur += '|' + h2();
    t = 'День;Кампания;Расход (USD);Показы;Клики;CPM (USD)\n'; for (let i = 1; i <= 12; i++) t += ['2026-12-' + z(i), 'А', 10, 1000, 20, 10].join(';') + '\n'; utOpen(); await utFile(new File([t], 'x.csv')); pick('Показы'); o.cpm = h2(); return o;
  });
  ok('две валюты: цены в выводе нет; CPM не выдаём за цену одного показа', !/по цене/.test(K.cur) && /Показы: 24 000/.test(K.cur) && K.cpm === 'Показы: 12 000', K);
  const out = []; for (const w of [1010, 1280, 1440, 390]) { await page.setViewportSize({ width: w, height: 850 }); out.push(...await page.evaluate(async w => {
    const z = i => ('0' + i).slice(-2), S = 'actions:offsite_conversion.fb_pixel_purchase', L = 'actions:onsite_conversion.lead_grouped', M = 'actions:onsite_conversion.messaging_conversation_started_7d'; let t = 'День;Название кампании;Сумма затрат (UZS);Показы;Клики по ссылке;Результаты;Индикатор результата;Ценность конверсии покупок;ROAS (окупаемость инвестиций в рекламу) для покупок\n';
    for (let i = 1; i <= 26; i++) t += ['2026-12-' + z(i), 'К', 2400000.5, 1000, 20, 900 + i, S, 9000000, 3.75].join(';') + '\n' + ['2026-12-' + z(i), 'З', 700000, 1000, 20, 400 + i % 7, L, '', ''].join(';') + '\n' + ['2026-12-' + z(i), 'П', 200000, 1000, 20, 600 + i % 5, M, '', ''].join(';') + '\n';
    utOpen(); await utFile(new File([t], 'x.csv')); UT_PN = true; utRender(); await new Promise(r => setTimeout(r, 250)); const o = [], R = e => e.getBoundingClientRect();
    document.querySelectorAll('.ut-kp').forEach(k => { const b = R(k); k.querySelectorAll('b,.ut-mn i,.utc-d,.utd-pt').forEach(e => { const r = R(e); if (r.width && (r.right > b.right - 4 || r.left < b.left + 4)) o.push([w, e.className || e.tagName, e.textContent]); }); const m = k.querySelector('.ut-mn'); if (m && [...m.children].some(i => R(i).left < R(m).left - 1)) o.push([w, 'столбики', k.innerText.slice(0, 20)]);
      k.querySelectorAll('.utd-th').forEach(h => { const n = h.firstElementChild, d = n.nextElementSibling; if (!d) return; const g = document.createRange(); g.selectNodeContents(n); const a = g.getBoundingClientRect(), c = R(d); if (c.width && a.right > c.left + 1 && a.bottom > c.top + 1 && c.bottom > a.top + 1) o.push([w, 'название на стрелке', n.textContent]); }); }); return o; }, w)); }
  ok('миллионы в сумах: числа, столбики и стрелки не обрезаны и не наезжают (1010, 1280, 1440, 390)', !out.length, out.slice(0, 8));
  await page.setViewportSize({ width: 1500, height: 900 });
  ok('ошибок на странице нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
