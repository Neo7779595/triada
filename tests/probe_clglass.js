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
  /* много записей: блоки одной высоты и целиком на экране, шапки стоят, листаются только списки — каждый свой; показаны все отчёты, а не первые четыре */
  await page.setViewportSize({ width: 1440, height: 800 }); await wait(300); const Fx = await page.evaluate(async () => { const f0 = CLP.feed, r0 = CLP.reports, w = t => new Promise(r => setTimeout(r, t)); CLP.reports = Array.from({ length: 9 }, (_, i) => Object.assign({}, r0[0], { id: 'm' + i })); CLP.feed = Array.from({ length: 14 }, (_, i) => ({ k: 'start', txt: 'Событие ' + i, t: '1 дн назад', tag: 'Этап' })); clNav('overview'); await w(900);
    const c = [...document.querySelectorAll('.cl-home2>.card')], b = c.map(e => e.querySelector('.card-body')), H = c.map(e => Math.round(e.getBoundingClientRect().height)); c[0].scrollIntoView({ block: 'end' }); await w(200); const hd = c.map(e => e.querySelector('.card-h').getBoundingClientRect().top), pg = document.getElementById('content-cl').scrollTop;
    b[0].scrollTop = 300; await w(100); const o = { H, fit: H[0] <= innerHeight - 100, rows: [document.querySelectorAll('.cl-rep-row').length, document.querySelectorAll('.cl-home2 .act-row').length], own: b[0].scrollTop === 300 && b[1].scrollTop === 0 && b[1].scrollHeight > b[1].clientHeight + 50, still: c.map(e => e.querySelector('.card-h').getBoundingClientRect().top).join() === hd.join() && document.getElementById('content-cl').scrollTop === pg, strip: !!document.querySelector('#content-cl .smm-strip') };
    b[0].scrollTop = 1e5; await w(50); o.last = [...document.querySelectorAll('.cl-rep-row')].pop().getBoundingClientRect().bottom <= b[0].getBoundingClientRect().bottom + 1; CLP.feed = f0; CLP.reports = r0; clNav('overview'); return o; });
  ok('«Отчёты» и «Активность» стоят одной высоты и помещаются на экран; листаются только списки внутри, видны все 9 отчётов; полосы показателей внизу нет', Fx.H[0] === Fx.H[1] && Fx.fit && Fx.rows.join() === '9,14' && Fx.own && Fx.still && Fx.last && !Fx.strip, Fx);
  /* отчётов нет — «Активность» на всю ширину, события в две колонки; этап в работе живой, при «Уменьшить движение» — нет */
  const Az = await page.evaluate(async () => { const f0 = CLP.feed, r0 = CLP.reports, p0 = CLP.presentations, w = t => new Promise(r => setTimeout(r, t)); CLP.reports = []; CLP.presentations = []; CLP.feed = Array.from({ length: 6 }, (_, i) => ({ k: 'start', txt: 'Событие ' + i, t: '1 дн назад', tag: 'Этап' })); clNav('overview'); await w(600);
    const c = document.querySelectorAll('.cl-home2>.card'), W = document.querySelector('.cl-cur').getBoundingClientRect(), r = c[0].getBoundingClientRect(), a = [...document.querySelectorAll('.cl-home2 .act-row')].map(e => Math.round(e.getBoundingClientRect().left)); const o = { n: c.length, rep: !!document.querySelector('.cl-repcard'), wide: Math.abs(r.width - W.width) <= 2, cols: new Set(a).size, live: document.getAnimations().filter(x => /^clWork/.test(x.animationName || '')).length }; CLP.feed = f0; CLP.reports = r0; CLP.presentations = p0; clNav('overview'); return o; });
  await page.emulateMedia({ reducedMotion: 'reduce' }); await wait(200); Az.calm = await page.evaluate(() => document.getAnimations().filter(x => /^clWork/.test(x.animationName || '')).length); await page.emulateMedia({ reducedMotion: 'no-preference' });
  ok('без отчётов «Активность» растянута на всю ширину, пустой колонки нет; блок этапа в работе движется, а с «Уменьшить движение» стоит', Az.n === 1 && !Az.rep && Az.wide && Az.cols === 2 && Az.live === 3 && Az.calm === 0, Az);
  /* «Этапы»: сводка с процентом стоит, листаются только этапы; уходящий тает и уменьшается, последний долистывается целиком */
  const St = await page.evaluate(async () => { const s0 = CLP.stages, w = t => new Promise(r => setTimeout(r, t)); CLP.stages = Array.from({ length: 16 }, (_, i) => ({ id: i, name: 'Этап ' + (i + 1), status: i < 5 ? 'done' : i === 5 ? 'active' : 'wait' })); clNav('stages'); await w(1700); const top = document.querySelector('.cl-stg>.card'), l = document.querySelector('.cl-stg-list'), R = [...l.querySelectorAll('.cls-row')], y = top.getBoundingClientRect().top, c = document.getElementById('content-cl');
    const o = { scr: l.scrollHeight > l.clientHeight + 100, fit: l.getBoundingClientRect().bottom <= innerHeight, whole: getComputedStyle(R[1]).opacity }; l.scrollTop = 42; await w(150); const g = getComputedStyle(R[0]); o.fade = +g.opacity; o.small = g.transform !== 'none'; o.next = getComputedStyle(R[2]).opacity; o.still = top.getBoundingClientRect().top === y && c.scrollTop === 0; l.scrollTop = 1e5; await w(150); const z = R[15].getBoundingClientRect(); o.last = z.bottom <= l.getBoundingClientRect().bottom && getComputedStyle(R[15]).opacity === '1'; CLP.stages = s0; clNav('overview'); return o; });
  ok('«Этапы»: сводка стоит, листаются только этапы, уходящий мягко тает, последний виден целиком', St.scr && St.fit && St.whole === '1' && St.fade < 1 && St.fade > 0 && St.small && St.next === '1' && St.still && St.last, St);
  /* «Отчёты» — по месяцам, свежие сверху; «Документы» — колонка на каждый вид во всю ширину, шапка стоит; прогресс сбоку — отрезок на этап */
  const Rp = await page.evaluate(async () => { const r0 = CLP.reports, d0 = CLP.documents, w = t => new Promise(r => setTimeout(r, t)); CLP.reports = ['2026-11-12', '2026-12-03', '2026-12-20', '2026-08-01'].map((d, i) => Object.assign({}, r0[0], { id: 'q' + i, published_at: d + 'T10:00:00Z' })); clNav('reports'); await w(700);
    const o = { мес: [...document.querySelectorAll('.cl-mon')].map(e => e.querySelector('h3').textContent + ' ' + e.querySelectorAll('.crep').length), kpi: !!document.querySelector('#content-cl .kpis') }; { const T = [...document.querySelectorAll('.crep-r.top')], w = document.querySelector('.cl-mon-g').clientWidth, v = [...T[0].querySelectorAll('.st .v')].map(e => parseFloat(getComputedStyle(e).fontSize)); o.top = T.length === 1 && T[0] === document.querySelector('.crep-r') && Math.abs(T[0].offsetWidth - w) <= 1 && v.slice(1).every(x => x * 1.8 < v[0]) && [...document.querySelectorAll('.crep-r .st:first-child .v')].every(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getClientRects().length === 1; }); const f = window.clOpenReport; let n = []; window.clOpenReport = x => n.push(x); const c = document.querySelectorAll('.crep-r')[1]; c.querySelector('.crep-stats').click(); c.querySelector('.crep-open').click(); window.clOpenReport = f; o.click = n.join(); } CLP.reports = r0;
    CLP.documents = Array.from({ length: 15 }, (_, i) => ({ id: 'd' + i, kind: i < 12 ? 'contract' : i < 14 ? 'act' : 'upload', number: i < 14 ? String(i + 1) : null, title: (i < 12 ? 'Договор № ' + (i + 1) : i < 14 ? 'Акт' : 'Скан') + ' · ' + CLP.name, created_at: '2026-08-10T10:00:00Z', mime: 'application/pdf' })); renderClDocs(); await w(300);
    const c = [...document.querySelectorAll('.cdoc-col')].map(e => e.getBoundingClientRect()), h = document.querySelector('.cdoc-hero'), H = h.getBoundingClientRect(), g = document.querySelector('.cdoc-grid'); o.cols = c.length; o.full = Math.abs(c[0].left - H.left) <= 1 && Math.abs(c[2].right - H.right) <= 1 && new Set(c.map(r => Math.round(r.height))).size === 1; g.scrollTop = 200; o.fix = g.scrollTop === 200 && h.getBoundingClientRect().top === H.top && document.querySelectorAll('.cdoc-grid')[1].scrollTop === 0; o.name = document.querySelector('.cdoc-title').textContent; o.num = document.querySelectorAll('.cdoc-num').length;
    CLP.documents = d0; renderClShell(); o.seg = [...document.querySelectorAll('.clp-seg i')].map(e => e.className).join() === CLP.stages.map(s => s.status === 'done' ? 'done' : s.status === 'active' ? 'act' : '').join(); o.ring = !!document.querySelector('.cl-prog2 circle'); clNav('overview'); return o; });
  ok('«Отчёты» по месяцам, свежие сверху, без полосы показателей', Rp.мес.join('|') === 'Декабрь 2026 2|Ноябрь 2026 1|Август 2026 1' && !Rp.kpi, Rp);
  ok('свежий отчёт один, во всю ширину, главный показатель крупнее остальных; карточка и кнопка открывают отчёт по одному разу', Rp.top && Rp.click === 'q1,q1', Rp);
  ok('«Документы»: три вида — три колонки во всю ширину одной высоты, шапка стоит, колонка листается сама; имя проекта и номер не повторяются', Rp.cols === 3 && Rp.full && Rp.fix && Rp.name === 'Договор № 1' && Rp.num === 2, Rp);
  ok('прогресс сбоку: отрезок на каждый этап, кольца нет', Rp.seg && !Rp.ring, Rp);
  const Ks = await page.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)), s0 = CLP.stages, d0 = CLP.documents; CLP.stages = Array.from({ length: 20 }, (_, i) => Object.assign({}, s0[0], { id: 'k' + i, name: 'Этап ' + i })); clNav('stages'); await w(400); const l = () => document.querySelector('.cl-stg-list'); l().scrollTop = 300; const a = l().scrollTop; clKeepScroll(() => clNav('stages')); const b = l().scrollTop; clNav('stages'); const c = l().scrollTop; CLP.stages = s0;
    CLP.documents = ['contract', 'act', 'invoice', 'upload'].map((k, i) => ({ id: 'z' + i, kind: k, title: 'Файл', created_at: '2026-08-10T10:00:00Z', mime: 'application/pdf' })); return { a, b, c, d0: !!d0 }; });
  await page.setViewportSize({ width: 900, height: 640 }); await wait(300); const Dw = await page.evaluate(() => { renderClDocs(); const c = document.querySelector('.cdoc-cols'), r = { full: [...document.querySelectorAll('.cdoc-grid')].every(e => e.clientHeight >= e.querySelector('.cdoc').offsetHeight), more: c.scrollHeight > c.clientHeight + 20 }; CLP.documents = []; clNav('overview'); return r; }); await page.setViewportSize({ width: 1440, height: 900 }); await wait(300);
  ok('живое обновление не бросает в начало списка, а открытие раздела — с начала', Ks.a > 100 && Ks.b === Ks.a && Ks.c === 0, Ks);
  ok('узкое окно: карточки документов целиком, листается вся область', Dw.full && Dw.more, Dw);
  ok('верх панели: логотип и название компании, без «Онлайн»', await page.evaluate(() => { const b = document.querySelector('.cl-brand'), a = b.querySelector('.av').getBoundingClientRect(); return a.width >= 52 && b.querySelector('.nm').textContent.trim().length > 0 && !/Онлайн/.test(b.textContent) && b.scrollWidth <= b.clientWidth + 1; }));
  { await page.setViewportSize({ width: 1440, height: 900 }); const Rc = await page.evaluate(async () => { const r0 = CLP.reports, p0 = CLP.presentations, w = x => new Promise(r => setTimeout(r, x)), S = (i, d, r) => ({ id: 'h' + i, kind: 'SMM', title: 'О <b>' + i, published_at: d + 'T09:00:00Z', payload: { metrics: { total_reach: r, er: 5, followers: 10, content_total: 9 } } }), T = (i, d, v) => ({ id: 'k' + i, kind: 'TABLE', title: 'Т' + i, published_at: d + 'T09:00:00Z', payload: { m: [{ t: 'Покупки' }], views: [{ kpi: [v] }] } });
      CLP.presentations = []; CLP.reports = [S(1, '2026-08-11', 200), S(2, '2026-07-10', 100), S(3, '2026-06-05', 50), T(1, '2026-08-01', '210'), T(2, '2026-07-01', '8,84 USD')]; clNav('reports'); await w(500); const C = id => [...document.querySelectorAll('.crep')].find(e => e.getAttribute('onclick').includes("'" + id + "'")), H = id => [...C(id).querySelectorAll('.bars i')].map(e => Math.round(parseFloat(e.style.height))).join();
      const o = { h: ['h1', 'h2', 'h3', 'k1', 'k2'].map(H), dt: C('h1').querySelector('.dt').textContent, html: document.querySelectorAll('.crep-t b').length, ic: C('h1').querySelectorAll('.st .ic').length, row: new Set([...C('h1').querySelectorAll('.st:not(:first-child)')].map(e => Math.round(e.getBoundingClientRect().top))).size }; window.__rc = () => { CLP.reports = r0; CLP.presentations = p0; clNav('overview'); }; return o; });
    ok('карточка отчёта: ход показателя — только этот и прежние отчёты, те же числа; сравнивать не с чем или единицы разные — без столбцов', Rc.h.join('|') === '25,50,100|50,100|||' && Rc.dt === '11авг 2026' && !Rc.html && Rc.ic === 4 && Rc.row === 1, Rc);
    await page.waitForFunction(() => !document.querySelectorAll('.crep')[1].getAnimations().length && !document.querySelector('.cl-enter'), null, { timeout: 4000 }).catch(() => {});
    const Hv = {}; for (const th of ['', 'light']) { await page.evaluate(t => t ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme'), th); await page.mouse.move(2, 2); await page.waitForTimeout(350); const q = () => page.evaluate(() => { const c = document.querySelectorAll('.crep')[1], s = getComputedStyle(c); return [s.backgroundColor, s.transform, getComputedStyle(c, '::after').boxShadow]; }), a = await q(); await page.hover('.cl-mon:nth-of-type(2) .crep, .crep:nth-child(2)'); await page.waitForTimeout(350); const c = await q(); Hv[th || 'тёмная'] = a[0] === c[0] && a[1] !== c[1] && a[2] !== c[2]; if (!Hv[th || 'тёмная']) console.log(th, a, c); }
    ok('наведение на отчёт: цвет карточки прежний, меняются кромка и подъём — в обеих темах', Hv['тёмная'] && Hv.light, Hv); await page.evaluate(() => { document.documentElement.removeAttribute('data-theme'); __rc(); }); await page.waitForTimeout(500); }
  await page.hover('.cl-prog2'); await wait(300); ok('при наведении на прогресс нет ни свечения, ни сдвига', await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.cl-prog2')), a = getComputedStyle(document.querySelector('.cl-prog2'), '::after'); return s.boxShadow === 'none' && s.transform === 'none' && a.content === 'none'; }));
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
