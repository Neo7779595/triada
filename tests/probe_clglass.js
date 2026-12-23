/* probe_clglass — кабинет клиента на компьютере и движение на любом экране.

   Что охраняет:
   — стеклянный вид живёт только в кабинете клиента: у агентства и на входе его нет;
   — презентации, доска Miro и таблица Google занимают всю рабочую область, край в край;
   — каждое число стоит в своей плитке, ничего не вылезает и не мельче 12px на 1024–1920;
   — раздел собирается по карточкам один раз: живое обновление ничего не проигрывает заново;
   — «Уменьшить движение» отключает движение целиком. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '\n      → ' + JSON.stringify(x) : '')); } };
const prs = fs.readFileSync(path.join(__dirname, 'probe_prs.js'), 'utf8'), mob = fs.readFileSync(path.join(__dirname, 'probe_clmob.js'), 'utf8');
const FAKE_SRC = prs.slice(prs.indexOf('const FAKE = (seed) => {') + 'const FAKE = '.length, prs.indexOf('\n};\n\nconst AGENCY') + 2);
const SETUP = '(' + mob.slice(mob.indexOf('const SETUP = ') + 'const SETUP = '.length, mob.indexOf('\n};\n/* Что не так с видом') + 2) + ')';
const SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });

/* Вылезло за край окна или своей карточки, мельче 12px. */
const LOOK = () => {
  const W = innerWidth, out = [], tiny = [], cut = [], root = document.querySelector('.ov.on') || document.querySelector('#app-cl');
  const scrolls = e => { for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(q).overflowX) && q.getBoundingClientRect().right <= W + 1) return true; return false; };
  root.querySelectorAll('*').forEach(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (!r.width || !r.height || s.visibility === 'hidden' || e.closest('svg')) return;
    const nm = String(e.className || e.tagName).slice(0, 30);
    if (r.right > W + 1 && !scrolls(e)) out.push(nm + ':' + Math.round(r.right));
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) { const f = parseFloat(s.fontSize); if (f > 0 && f < 12) tiny.push(nm + ':' + f); }
    if (/(^| )(v|rm-v|crep-t|cls-name)( |$)/.test(nm) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) cut.push(nm + ':' + e.textContent.slice(0, 20)); });
  const c = document.getElementById('content-cl'); if (!document.querySelector('.ov.on') && c.scrollWidth > c.clientWidth + 1) out.push('раздел:' + c.scrollWidth + '>' + c.clientWidth);
  return { out: out.slice(0, 5), tiny: [...new Set(tiny)].slice(0, 8), cut: cut.slice(0, 5) };
};

(async () => {
  const b = await chromium.launch(), gen = await b.newPage();
  await gen.setContent('<style>@page{size:1600px 900px;margin:0}body{margin:0}div{height:900px;font:120px sans-serif;page-break-after:always}</style><div>1</div><div>2</div><div>3</div>');
  const PDF = (await gen.pdf({ width: '1600px', height: '900px' })).toString('base64'); await gen.close();
  const open = async (o) => {
    const ctx = await b.newContext(o), page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e).slice(0, 200)));
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<body>SHEET</body>' }));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
    page.login = await page.evaluate(() => /(^| )[dm]-cl( |$)/.test(document.body.className));
    await page.evaluate(([src, arg]) => { eval(src)(arg); }, [SETUP, { FAKE_SRC, b64: PDF }]); await page.waitForTimeout(400);
    return page;
  };
  const page = await open({ viewport: { width: 1440, height: 900 } }), wait = ms => page.waitForTimeout(ms), shot = n => SHOT ? page.screenshot({ path: SHOT + '/pc_' + n + '.png' }) : null;

  console.log('\n[A] вид живёт только в кабинете клиента');
  ok('на экране входа стеклянного вида нет', page.login === false);
  ok('на компьютере включён общий стеклянный вид, телефонный выключен', await page.evaluate(() => document.body.classList.contains('d-cl') && !document.body.classList.contains('m-cl')));
  ok('цвета те же, что на телефоне', await page.evaluate(() => { const g = () => getComputedStyle(document.body).getPropertyValue('--accent') + getComputedStyle(document.body).getPropertyValue('--bg'); const d = g(); document.body.classList.replace('d-cl', 'm-cl'); const m = g(); document.body.classList.replace('m-cl', 'd-cl'); return d === m && d.length > 8; }));
  ok('у агентства — прежний вид', await page.evaluate(async () => { document.getElementById('app-cl').classList.remove('on'); document.getElementById('app-ag').classList.add('on'); await new Promise(r => setTimeout(r, 300)); const q = document.body.classList.contains('d-cl') || document.body.classList.contains('m-cl'); document.getElementById('app-ag').classList.remove('on'); document.getElementById('app-cl').classList.add('on'); await new Promise(r => setTimeout(r, 300)); return !q && document.body.classList.contains('d-cl'); }));

  console.log('\n[B] доски, презентации и таблицы — во всю рабочую область');
  /* Экран 1440×900, меню 248, шапка 76: рабочая область — от 248 до 1440 и от 76 до 900, то есть 1192×824. */
  const box = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }, sel);
  await page.evaluate(() => { CLP.board = { board_id: 'uXjVBOARD', name: 'Доска' }; CLP.views.strategy = 'board'; CLP.presentations = CLP.presentations.filter(x => x.section !== 'strategy'); clNav('board'); }); await wait(500);
  const mi = await box('#content-cl iframe'); ok('доска Miro — край в край: 248…1440 × 76…900', JSON.stringify(mi) === '[248,76,1440,900]', mi); await shot('miro');
  await page.evaluate(() => { CLP.board = null; CLP.views.strategy = 'pdf'; CLP.presentations.push({ id: 's1', section: 'strategy', title: 'Стратегия', period: '2026-12-01', storage_path: 'AG/p1/strategy/1.pdf', created_at: new Date().toISOString() }); clNav('board'); });
  await page.waitForFunction(() => document.querySelector('#content-cl .prs-deck .prs-cv'), null, { timeout: 15000 }).catch(() => { }); await wait(600);
  const dk = await box('#content-cl .prs-deck'); ok('презентация — край в край: 248…1440 × 76…900', JSON.stringify(dk) === '[248,76,1440,900]', dk); await shot('deck');
  await page.evaluate(() => { __T.content_shares[0].data.gs = { id: '1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', gid: '0', book: 'План' }; clNav('content'); }); await wait(900);
  const gs = await box('#content-cl .clcp-gscard'); ok('таблица Google — от меню до правого и нижнего края', gs && gs[0] === 248 && gs[2] === 1440 && gs[3] === 900 && gs[1] <= 140, gs); await shot('gs');
  await page.evaluate(() => { delete __T.content_shares[0].data.gs; });

  console.log('\n[C] разделы: всё помещается и читается');
  const MODS = ['overview', 'stages', 'content', 'reports', 'documents', 'passport', 'updates'];
  for (const [w, h] of [[1024, 768], [1440, 900], [1920, 1080]]) { await page.setViewportSize({ width: w, height: h }); await wait(300);
    for (const m of MODS) { await page.evaluate(m => clNav(m), m); await wait(m === 'content' ? 700 : 250); const L = await page.evaluate(LOOK); ok(w + ' · ' + m + ': ничего не вылезает, не обрезано и не мельче 12px', !L.out.length && !L.tiny.length && !L.cut.length, L); if (w === 1440) { await wait(1300); await shot(m); } } }
  await page.setViewportSize({ width: 1440, height: 900 });
  ok('в разделе сверху его название', await page.evaluate(() => { clNav('stages'); const t = document.querySelector('#clm-t h1').getBoundingClientRect(); return t.height > 20 && document.querySelector('#clm-t h1').textContent === 'Этапы' && getComputedStyle(document.querySelector('#app-cl .topbar2 .pg')).display === 'none'; }));
  await page.evaluate(() => clNav('overview')); await wait(1800);
  const Tl = await page.evaluate(() => { const bg = e => getComputedStyle(e).backgroundColor, rm = [...document.querySelectorAll('.rep-metrics .rm')], ac = [...document.querySelectorAll('.act-row')], k = [...document.querySelectorAll('.kpi')].map(e => e.getBoundingClientRect()); return { плитки: rm.length > 2 && rm.every(e => bg(e) !== 'rgba(0, 0, 0, 0)'), события: ac.every(e => bg(e) !== 'rgba(0, 0, 0, 0)'), зазор: Math.round(k[1].left - k[0].right) }; });
  ok('каждое число и событие — в своей плитке, между карточками 14px', Tl.плитки && Tl.события && Tl.зазор === 14, Tl);

  /* Слева отчёт с цифрами (две карточки событий), отчёт без цифр и PDF (по одной); справа четыре события. Верх каждой карточки слева совпадает с событием справа. */
  for (const w of [900, 1024, 1440]) { await page.setViewportSize({ width: w, height: 900 }); await wait(300); const Sy = await page.evaluate(async () => { const f0 = CLP.feed, r0 = CLP.reports, p0 = CLP.presentations; CLP.feed = ['Операционка', 'Брифинг', 'Анализ конкурентов', 'Продакшн'].map((t, i) => ({ k: i % 2 ? 'done' : 'start', txt: 'Команда начала работу над этапом', t: '5 мин назад', tag: t }));
    const v0 = CLP.views.smm; CLP.views.smm = 'both'; CLP.reports = [r0[0]]; CLP.presentations = [1, 2].map(i => ({ id: 'z' + i, section: 'smm', title: 'Сценарии бота ' + i, period: '2026-12-01', storage_path: 'AG/p1/smm/' + i + '.pdf', created_at: new Date().toISOString() })); clNav('stages'); clNav('overview'); await new Promise(x => setTimeout(x, 1700));
    const y = s => [...document.querySelectorAll(s)].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }), o = { отчёты: y('.cl-rep-row'), события: y('.act-feed .act-row') }; CLP.feed = f0; CLP.reports = r0; CLP.presentations = p0; CLP.views.smm = v0; clNav('overview'); return o; });
  ok(w + ': карточки отчётов и событий стоят на одном уровне', Sy.отчёты.length === 3 && Sy.события.length === 4 && [[0, 0, 1], [1, 2, 2], [2, 3, 3]].every(([a, b, c]) => Math.abs(Sy.отчёты[a][0] - Sy.события[b][0]) <= 1 && Math.abs(Sy.отчёты[a][1] - Sy.события[c][1]) <= 1), Sy); }
  const Nl = {}; for (const w of [900, 1024, 1280, 1440]) { await page.setViewportSize({ width: w, height: 900 }); await wait(300); Nl[w] = await page.evaluate(() => { const s0 = CLP.stages; CLP.stages = ['Операционка', 'Брифинг', 'Формулирование паспорта проекта', 'Анализ конкурентов', 'Подбор референсов', 'Разработка контент плана', 'Написание сценариев', 'Продакшн', 'Публикация'].map((n, i) => ({ id: i, name: n, status: i < 3 ? 'done' : i === 3 ? 'active' : 'wait' })); clNav('overview');
      const b = [...document.querySelectorAll('.cl-node .nl')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }); CLP.stages = s0; clNav('overview'); return Math.round(Math.min(...b.slice(1).map((r, i) => r.left - b[i].right))); }); }
  ok('подписи девяти этапов не наезжают друг на друга на 900–1440', Object.values(Nl).every(x => x >= 2), Nl);
  const Mn = await page.evaluate(() => Object.entries({ 'Анализ конкурентов': 'lens', 'Бриф и доступы': 'chats', 'Съёмка контента': 'video', 'Монтаж контента': 'strip', 'Публикация контента': 'send', 'Согласование контент-плана': 'list', 'Контекстная реклама': 'horn', 'Запуск рекламы': 'horn', 'Отчёт по рекламе': 'chart', 'Контент-план': 'calendar', 'Аналитика': 'lens' }).filter(([n, k]) => clStageIc(n, 0) !== clIc(k)).map(x => x[0]));
  ok('значок этапа — по смыслу названия', !Mn.length, Mn);
  const Em = await page.evaluate(() => { const s0 = CLP.stages; CLP.stages = []; clNav('stages'); const r = document.querySelector('#content-cl .cic').getBoundingClientRect(); CLP.stages = s0; clNav('overview'); return r.width; });
  ok('значок пустого раздела — 22px, рамку не распирает', Em === 22, Em);
  const Ic = await page.evaluate(() => { const g = n => clStageIc(n, 0); return { смысл: ['Анализ конкурентов', 'Брифинг', 'Формулирование паспорта проекта', 'Подбор референсов', 'Разработка контент плана', 'Написание сценариев', 'Продакшн', 'Публикация', 'Операционка'].map(g), меню: [...document.querySelectorAll('#app-cl .nav-i>svg')].every(e => e.classList.contains('cic')) }; });
  ok('у девяти типовых этапов девять разных значков, в меню — тот же набор', new Set(Ic.смысл).size === 9 && Ic.меню, [new Set(Ic.смысл).size, Ic.меню]);

  console.log('\n[D] движение');
  const E = await page.evaluate(async () => { clNav('stages'); const c = document.getElementById('content-cl'), r = { вход: c.classList.contains('cl-enter'), имя: getComputedStyle(c.querySelector('.cls-row')).animationName }; await new Promise(x => setTimeout(x, 1800)); r.после = c.classList.contains('cl-enter'); r.видно = [...c.querySelectorAll('.cls-row')].every(e => getComputedStyle(e).opacity === '1' && getComputedStyle(e).transform === 'none'); clNav('stages'); r.повтор = c.classList.contains('cl-enter') || getComputedStyle(c.querySelector('.cls-row')).animationName !== 'none'; return r; });
  ok('раздел открыли — карточки собираются по очереди и встают на место', E.вход && E.имя === 'clIn' && !E.после && E.видно, E);
  ok('повторная отрисовка того же раздела ничего не проигрывает', !E.повтор, E);
  const Lv = await page.evaluate(async () => { clNav('overview'); await new Promise(x => setTimeout(x, 1700)); window.tLoadClient = async () => { CLP.stages[2].status = 'done'; CLP.stages[2].completed_at = new Date().toISOString(); }; window._rtSubscribedAt = 0; onClLive(); await new Promise(x => setTimeout(x, 2400)); const c = document.getElementById('content-cl'); return { v: [...c.querySelectorAll('.kpi')].find(k => /Прогресс/.test(k.textContent)).querySelector('.v').textContent, enter: c.classList.contains('cl-enter') }; });
  ok('новые данные приходят сами: 3 из 6 этапов — 50%, без повторной сборки экрана', Lv.v === '50%' && !Lv.enter, Lv);
  const Pi = await page.evaluate(async () => { clNav('documents'); await new Promise(x => setTimeout(x, 700)); const p = document.querySelector('.cl-pill').getBoundingClientRect(), n = document.querySelector('#app-cl .nav-i.on').getBoundingClientRect(); return [p.top - n.top, p.height - n.height].map(Math.round); });
  ok('подсветка меню стоит ровно под выбранным разделом', Pi[0] === 0 && Math.abs(Pi[1]) <= 1, Pi);
  const pill = () => page.evaluate(() => { const n = document.querySelector('#app-cl .nav-i.on'); return parseFloat(document.querySelector('.cl-pill').style.getPropertyValue('--y')) - n.offsetTop; });
  await page.evaluate(() => { window.tLoadClient = async () => { CLP.cl_hidden = ['documents', 'stages', 'passport']; }; clNav('content'); }); await wait(900); await page.evaluate(() => { window._rtSubscribedAt = 0; onClLive(); }); await wait(1500);
  const Ph = await page.evaluate(() => getComputedStyle(document.querySelector('#app-cl .nav-i[data-cm="stages"]')).display); const dP = await pill();
  ok('агентство скрыло разделы выше — подсветка меню осталась под открытым', Ph === 'none' && dP === 0, { Ph, dP });
  await page.evaluate(() => { CLP.cl_hidden = []; });
  ok('перерисовка, пока раздел ещё собирается, его не прячет', await page.evaluate(async () => { clNav('overview'); clNav('stages'); await new Promise(x => setTimeout(x, 700)); clNav('stages'); const c = document.getElementById('content-cl'); return !c.classList.contains('cl-enter') && [...c.querySelectorAll('.cls-row')].every(e => getComputedStyle(e).opacity === '1'); }));
  await page.setViewportSize({ width: 390, height: 844 }); await wait(500); await page.setViewportSize({ width: 1180, height: 820 }); await wait(500);
  const dR = await pill(); ok('планшет повернули — подсветка на месте', dR === 0, dR);
  await page.setViewportSize({ width: 800, height: 1100 }); await wait(400);
  const Hb = await page.evaluate(() => { const g = () => document.querySelector('#app-cl .nav-toggle').getBoundingClientRect().left; clNav('overview'); const a = g(); clNav('stages'); return [Math.round(a), Math.round(g()), document.querySelector('#clm-t').getBoundingClientRect().left > g()]; });
  ok('на 800px кнопка меню всегда слева от названия', Hb[0] === Hb[1] && Hb[2], Hb);
  const L8 = await page.evaluate(() => { clNav('reports'); return true; }) && (await wait(300), await page.evaluate(LOOK)); ok('800 · отчёты: ничего не вылезает и не мельче 12px', !L8.out.length && !L8.tiny.length && !L8.cut.length, L8);
  ok('на компьютере без ошибок на странице', page.errs.length === 0, page.errs);
  await page.context().close();

  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const Mb = await m.evaluate(async () => { clNav('reports'); await new Promise(x => setTimeout(x, 800)); const t = document.querySelector('#m-tabbar'), b = getComputedStyle(t, '::before'), on = t.querySelector('.m-tab.on').getBoundingClientRect(), x = new DOMMatrix(b.transform).m41 + t.getBoundingClientRect().left + 5; return { dx: Math.round(x - on.left), w: Math.round(parseFloat(b.width) - on.width) }; });
  ok('на телефоне подсветка нижней панели едет к выбранной кнопке', Math.abs(Mb.dx) <= 1 && Math.abs(Mb.w) <= 1, Mb);
  ok('на телефоне без ошибок на странице', m.errs.length === 0, m.errs); await m.context().close();
  const q = await open({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  ok('«Уменьшить движение» — карточки сразу на месте', await q.evaluate(() => { clNav('stages'); const c = document.getElementById('content-cl'); return [...c.querySelectorAll('*')].every(e => getComputedStyle(e).animationName === 'none'); }), await q.evaluate(() => [...document.getElementById('content-cl').querySelectorAll('*')].filter(e => getComputedStyle(e).animationName !== 'none').map(e => e.className + ':' + getComputedStyle(e).animationName).slice(0, 5)));

  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
