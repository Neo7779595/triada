/* probe_ppass — PDF в «Паспорте проекта».

   Агентство во вкладке «Бриф» загружает сколько угодно PDF-документов (без
   месяца) и отмечает, какие видит клиент. Клиент в «Паспорте проекта» видит
   отмеченные PDF первыми, во всю правую часть, а если агентство открыло и
   анкету — переключается «Документы / Анкета» и выбор помнится.

   Права решает база (tests/db/test_prs_passport.sql). Здесь — интерфейс:
   переключатель вкладки, список без месяцев, загрузка в папку паспорта,
   кабинет клиента и то, что стратегия и SMM от паспорта не изменились.
   Подделка базы и сборка PDF — те же, что в probe_prs.js. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const prsSrc = fs.readFileSync(path.join(__dirname, 'probe_prs.js'), 'utf8');
const FAKE_SRC = prsSrc.slice(prsSrc.indexOf('const FAKE = (seed) => {') + 'const FAKE = '.length, prsSrc.indexOf('\n};\n\nconst AGENCY') + 2);

/* Паспорт: старый открытый, свежий открытый, черновик, название с разметкой.
   Стратегия открыта отметкой, но режим у клиента не выбран — её быть не должно. */
const ROWS = [
  { id: 'pp1', section: 'passport', title: 'Паспорт v1', period: '2026-10-01', storage_path: 'AG/p1/passport/1.pdf', size_bytes: 1048576, client_visible: true, created_at: '2026-10-05T09:00:00Z' },
  { id: 'pp3', section: 'passport', title: 'Черновик', period: '2026-12-01', storage_path: 'AG/p1/passport/3.pdf', size_bytes: 2048, client_visible: false, created_at: '2026-12-01T09:00:00Z' },
  { id: 'pp2', section: 'passport', title: 'Паспорт v2', period: '2026-11-01', storage_path: 'AG/p1/passport/2.pdf', size_bytes: 3355443, client_visible: true, created_at: '2026-11-20T09:00:00Z' },
  { id: 'pp4', section: 'passport', title: '<img src=x onerror="window.__xss=1">Анализ', period: '2026-09-01', storage_path: 'AG/p1/passport/4.pdf', size_bytes: 1000, client_visible: false, created_at: '2026-09-02T09:00:00Z' },
  { id: 'st1', section: 'strategy', title: 'Стратегия', period: '2026-11-01', storage_path: 'AG/p1/strategy/1.pdf', size_bytes: 1000, client_visible: true, created_at: '2026-11-02T09:00:00Z' },
];
const BRIEF = (visible) => ({ project_id: 'p1', fields: { briefs: [{ id: 'b1', name: 'Бриф проекта', fields: [{ id: 'f1', type: 'text', label: 'Ниша' }], visible }] }, answers: {} });

(async () => {
  const b = await chromium.launch();
  const gen = await b.newPage();
  await gen.setContent('<style>@page{size:1600px 900px;margin:0}body{margin:0}.s{width:1600px;height:900px;display:flex;align-items:center;justify-content:center;font:120px sans-serif;background:#121110;color:#C9A887;page-break-after:always}</style>'
    + [1, 2, 3].map(i => '<div class="s">Лист ' + i + '</div>').join(''));
  const PDF3 = (await gen.pdf({ width: '1600px', height: '900px', printBackground: true })).toString('base64');
  await gen.close();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);

  /* ─────────── агентство ─────────── */
  await page.evaluate(({ FAKE_SRC, ROWS, BRIEF, b64 }) => {
    eval('(' + FAKE_SRC + ')')({ project_presentations: ROWS.map(x => Object.assign({ project_id: 'p1' }, x)), projects: [{ id: 'p1', client_views: {} }], project_briefs: [BRIEF] });
    window.__pdf = b64; window.LIVE = true;
    window.__me = { id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' };
    window.tMe = () => window.__me; window.ME = window.__me;
    window.__toasts = []; window.toast = t => window.__toasts.push(String(t));
    window.agCanEdit = () => true; window.agCanEditProject = () => true;
    window.giEnsureStatus = async () => ({ status: 'inactive' }); window.miroEnsureStatus = async () => ({});
    window.ctBadge = () => ''; window.tLoadProjectWork = null;
    document.getElementById('page-login').classList.add('hidden');
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('app-ag').classList.add('on');
    PROJECTS = [{ id: 'p1', name: 'MATRAS PREMIER', logo: 'M', status: 'active', agency_id: 'AG', _stages: [], _tasks: [], _reports: [], _team: [], clv: {} }];
    window.PROJECTS = PROJECTS;
    openProject(0); pdTab('brief');
  }, { FAKE_SRC, ROWS, BRIEF: BRIEF(true), b64: PDF3 });
  await page.waitForTimeout(300);

  console.log('[A] агентство: вкладка «Бриф»');
  const A = await page.evaluate(() => {
    const body = document.getElementById('pd-body'), t = s => [...body.querySelectorAll(s)].map(e => e.textContent.replace(/\s+/g, ' ').trim());
    return { под: t('.prs-sub button'), on: t('.prs-sub button.on'), клиентВидит: !!body.querySelector('.prs-clw'), анкета: !!body.querySelector('.bf2'),
      счётчик: (body.querySelector('.prs-sub button[data-k="pdf"] .ct') || {}).textContent };
  });
  ok('во вкладке «Бриф» — «Анкета брифа» и «PDF-документы»', A.под.length === 2 && /Анкета брифа/.test(A.под[0]) && /PDF-документы/.test(A.под[1]), A);
  ok('открывается на анкете — конструктор брифа на месте', /Анкета/.test(A.on[0] || '') && A.анкета, A);
  ok('у PDF счётчик файлов паспорта — 4, стратегия не в счёт', A.счётчик === '4', A);
  ok('выбора «Клиент видит» нет: анкета — по своему флагу, PDF — по отметке', !A.клиентВидит, A);

  const B = await page.evaluate(async () => {
    document.querySelector('#pd-body .prs-sub button[data-k="pdf"]').click(); await new Promise(r => setTimeout(r, 120));
    const body = document.getElementById('pd-body'), t = s => [...body.querySelectorAll(s)].map(e => e.textContent.replace(/\s+/g, ' ').trim());
    return { названия: t('.prs-item .prs-t'), месяцы: body.querySelectorAll('.prs-month-h').length, подсказка: t('.prs-hint')[0], загрузить: !!body.querySelector('.prs-up'),
      правка: (body.querySelector('.prs-item [onclick^="prsEdit"]') || {}).title, img: body.querySelectorAll('.prs-list img').length, full: body.classList.contains('pd-bd-full'),
      отмечено: body.querySelectorAll('.prs-item .prs-vis.on').length };
  });
  ok('PDF паспорта — одним списком, без деления на месяцы', B.месяцы === 0 && B.названия.length === 4, B);
  ok('свежие сверху — по дате загрузки', B.названия.slice(0, 3).join('|') === 'Черновик|Паспорт v2|Паспорт v1', B.названия);
  ok('отмечены «Клиенту» ровно открытые: 2', B.отмечено === 2, B);
  ok('подсказка — про «Паспорт проекта», а не про месяцы и режимы', /Паспорте проекта/.test(B.подсказка || '') && !/месяц/i.test(B.подсказка || ''), B.подсказка);
  ok('есть «Загрузить PDF», правка — только название', B.загрузить && B.правка === 'Название', B);
  ok('разметка из названия — текстом', B.img === 0 && B.названия.some(n => n.indexOf('<img') === 0), B.названия);
  ok('список PDF во всю высоту вкладки', B.full, B);

  const C = await page.evaluate(async () => {
    window.__log = [];
    await prsAccept(PROJECTS[0], 'passport', new File(['%PDF-1.4'], 'Паспорт MATRAS.pdf', { type: 'application/pdf' }));
    const form = { месяц: !!document.querySelector('.prs-meta input[type="month"]'), название: (document.getElementById('prs-title') || {}).value };
    await prsMetaSave(); await new Promise(r => setTimeout(r, 150));
    const up = window.__log.find(l => l.t === 'storage' && l.op === 'upload'), ins = window.__log.find(l => l.t === 'project_presentations' && l.op === 'insert');
    const row = ins && ins.p && ins.p[0];
    return { form, path: up && up.path, row: row && { section: row.section, title: row.title, period: row.period, vis: row.client_visible },
      первый: (document.querySelector('#pd-body .prs-item .prs-t') || {}).textContent };
  });
  const ym = new Date().toISOString().slice(0, 7);
  ok('при загрузке спрашивается только название — без месяца', !C.form.месяц && C.form.название === 'Паспорт MATRAS', C.form);
  ok('файл уходит в папку паспорта своего проекта', /^AG\/p1\/passport\/\d+_[a-z0-9]{8}\.pdf$/.test(C.path || ''), C.path);
  ok('строка — раздел «passport», месяц загрузки, клиенту закрыт', C.row && C.row.section === 'passport' && C.row.period === ym + '-01' && !C.row.vis, C.row);
  ok('новый файл — первым в списке', C.первый === 'Паспорт MATRAS', C.первый);

  const D = await page.evaluate(async () => {
    document.querySelector('#pd-body .prs-sub button[data-k="brief"]').click(); await new Promise(r => setTimeout(r, 120));
    const body = document.getElementById('pd-body');
    return { анкета: !!body.querySelector('.bf2'), full: body.classList.contains('pd-bd-full') };
  });
  ok('назад на «Анкету брифа» — конструктор, высота как раньше', D.анкета && !D.full, D);
  const D2 = await page.evaluate(async () => {
    const p = PROJECTS[0], bf = document.querySelector('#pd-body .bf2'); bf.dataset.mark = 'keep';
    window.__db.project_presentations.push({ id: 'pp9', project_id: 'p1', section: 'passport', title: 'Ещё', period: '2026-12-01', storage_path: 'AG/p1/passport/9.pdf', size_bytes: 1, client_visible: false, created_at: '2026-12-09T08:00:00Z' });
    await prsLoad(p); await new Promise(r => setTimeout(r, 50));
    const now = document.querySelector('#pd-body .bf2');
    return { тот: now === bf && now.dataset.mark === 'keep', счётчик: (document.querySelector('#pd-body .prs-sub button[data-k="pdf"] .ct') || {}).textContent };
  });
  ok('список PDF догрузился, пока открыта анкета, — конструктор не перерисован, курсор не сбит', D2.тот, D2);
  ok('а счётчик PDF обновился', D2.счётчик === '6', D2);
  const D3 = await page.evaluate(async () => { PRS_SUB['p1:passport'] = 'pdf'; _openProjTab('p1', 'brief'); await new Promise(r => setTimeout(r, 150));
    return { on: (document.querySelector('#pd-body .prs-sub button.on') || {}).textContent, анкета: !!document.querySelector('#pd-body .bf2') }; });
  ok('«Открыть бриф» из поиска и уведомлений ведёт в анкету, а не в список PDF', /Анкета/.test(D3.on || '') && D3.анкета, D3);

  /* ─────────── клиент ─────────── */
  const CLIENT = (o) => page.evaluate(async ({ FAKE_SRC, ROWS, BRIEF, b64, o }) => {
    eval('(' + FAKE_SRC + ')')({ project_briefs: [BRIEF] }); window.__pdf = b64;
    window.tMe = () => ({ id: 'c1', role: 'client' });
    document.querySelectorAll('.ov.on').forEach(x => x.classList.remove('on'));
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('app-cl').classList.add('on');
    /* База отдаёт клиенту только открытые файлы — фикстура повторяет это. */
    window.CLP = { id: 'p1', name: 'MATRAS PREMIER', reports: [], documents: [], approvals: [], cl_hidden: [], board: null, views: o.views || {},
      presentations: o.pdf ? ROWS.filter(x => x.client_visible) : [] };
    window._BRIEFDOC = {}; PRS_VIEW.cache = {}; PRS_VIEW.clTab = {}; PRS_VIEW.clPass = null;
    try { localStorage.removeItem('prs-cl-pass:p1'); } catch (_) { }
    clNav('passport');
    for (let i = 0; i < 60 && !(document.querySelector('#content-cl .prs-cv') || document.querySelector('#cl-pass-host .bfc-layout, #cl-pass-host .bpass-none')); i++) await new Promise(r => setTimeout(r, 100));
  }, { FAKE_SRC, ROWS, BRIEF: BRIEF(o.brief !== false), b64: PDF3, o });
  const SEE = () => page.evaluate(() => { const h = document.getElementById('content-cl'), t = s => [...h.querySelectorAll(s)].map(e => e.textContent.replace(/\s+/g, ' ').trim());
    return { вкладки: t('.prs-clseg button'), on: t('.prs-clseg button.on'), слайд: !!h.querySelector('.prs-cv'), анкета: !!h.querySelector('#cl-pass-host .bfc-layout'),
      пусто: /Паспорт скоро появится/.test(h.textContent), full: h.classList.contains('cl-bd-full'),
      выбор: [...h.querySelectorAll('.prs-dl select option, .prs-dl .ddx-btn')].map(e => e.textContent.trim()) }; });

  console.log('\n[B] клиент: «Паспорт проекта»');
  await CLIENT({ pdf: true });
  const E = await SEE();
  ok('есть PDF и анкета — переключатель «Документы / Анкета»', E.вкладки.join('|') === 'Документы|Анкета', E);
  ok('первыми — документы: слайд нарисован', /Документы/.test(E.on[0] || '') && E.слайд, E);
  ok('документ — во всю правую часть, как презентации', E.full, E);
  const E1 = await page.evaluate(() => (PRS_VIEW.clPass));
  ok('открыт самый свежий из открытых — «Паспорт v2»', E1 === 'pp2', E1);
  const E2 = await page.evaluate(() => { const sel = document.querySelector('#content-cl .prs-dsel');
    return { групп: sel ? sel.querySelectorAll('optgroup').length : -1, файлы: sel ? [...sel.options].map(o => o.textContent) : [] }; });
  ok('в выборе файла у паспорта нет месяцев — просто список', E2.групп === 0 && E2.файлы.join('|') === 'Паспорт v2|Паспорт v1', E2);
  const E3 = await page.evaluate(async () => {
    const v = document.getElementById('prs-clview'), deck = PRS_VIEW.deck; v.dataset.mark = 'keep';
    clNav('passport');
    const full = document.getElementById('content-cl').classList.contains('cl-bd-full');
    await new Promise(r => setTimeout(r, 300));
    const v2 = document.getElementById('prs-clview');
    return { full, тот: v2 === v && v2.dataset.mark === 'keep', плеер: PRS_VIEW.deck === deck, слайд: !!document.querySelector('#content-cl .prs-cv') };
  });
  ok('повторный вход в раздел (обновление данных) не пересобирает документ', E3.тот && E3.плеер && E3.слайд, E3);
  ok('и раздел не мигает обычными полями', E3.full, E3);

  await page.evaluate(async () => { [...document.querySelectorAll('#content-cl .prs-clseg button')].find(x => /Анкета/.test(x.textContent)).click();
    for (let i = 0; i < 40 && !document.querySelector('#cl-pass-host .bfc-layout'); i++) await new Promise(r => setTimeout(r, 100)); });
  const F = await SEE();
  ok('«Анкета» — анкета брифа на месте, переключатель над ней', F.анкета && /Анкета/.test(F.on[0] || ''), F);
  ok('у анкеты обычные поля раздела', !F.full, F);
  ok('документ при переходе на анкету освобождён', await page.evaluate(() => !PRS_VIEW.deck));
  await page.evaluate(async () => { clNav('overview'); await new Promise(r => setTimeout(r, 60)); clNav('passport');
    for (let i = 0; i < 40 && !document.querySelector('#cl-pass-host .bfc-layout, #content-cl .prs-cv'); i++) await new Promise(r => setTimeout(r, 100)); });
  const F2 = await SEE();
  ok('выбор помнится: вернулись в раздел — снова анкета', F2.анкета && /Анкета/.test(F2.on[0] || ''), F2);
  await page.evaluate(async () => { [...document.querySelectorAll('#content-cl .prs-clseg button')].find(x => /Документы/.test(x.textContent)).click();
    for (let i = 0; i < 40 && !document.querySelector('#content-cl .prs-cv'); i++) await new Promise(r => setTimeout(r, 100)); });
  const F3 = await SEE();
  ok('и обратно на «Документы»', F3.слайд && F3.full, F3);

  await CLIENT({ pdf: true, brief: false });
  const G = await SEE();
  ok('анкета не открыта — сразу документы, без переключателя', G.слайд && G.вкладки.length === 0, G);
  /* Живое обновление брифа доходит через подписку Supabase (её в пробе нет);
     обновление раздела идёт тем же путём — prsClPassport по свежему брифу. */
  const G2 = await page.evaluate(async () => { const v = document.getElementById('prs-clview');
    window.__db.project_briefs[0].fields.briefs[0].visible = true; clNav('passport');
    for (let i = 0; i < 40 && !document.querySelector('#content-cl .prs-clseg'); i++) await new Promise(r => setTimeout(r, 100));
    return { вкладки: [...document.querySelectorAll('#content-cl .prs-clseg button')].map(e => e.textContent.trim()), тот: document.getElementById('prs-clview') === v }; });
  ok('агентство открыло анкету, пока клиент смотрит документы, — переключатель появился, документ на месте', G2.вкладки.join('|') === 'Документы|Анкета' && G2.тот, G2);
  await CLIENT({ pdf: false });
  const H = await SEE();
  ok('PDF нет — раздел как раньше: анкета, без переключателя', H.анкета && H.вкладки.length === 0 && !H.слайд && !H.full, H);
  await CLIENT({ pdf: false, brief: false });
  const I = await SEE();
  ok('ни PDF, ни анкеты — «Паспорт скоро появится», как раньше', I.пусто, I);

  console.log('\n[C] соседние разделы не задеты');
  const J = await page.evaluate(({ ROWS }) => { window.CLP.presentations = ROWS.filter(x => x.client_visible); window.CLP.views = {};
    return { стратегия: prsClList('strategy').length, паспорт: prsClList('passport').length }; }, { ROWS });
  ok('стратегия без режима «PDF» клиенту по-прежнему не показывается', J.стратегия === 0 && J.паспорт === 2, J);

  const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const loader = src.slice(src.indexOf('window.tLoadClient = async'), src.indexOf('window.CLP = { id:pid'));
  ok('кабинет клиента грузит PDF и тогда, когда открыт только «Паспорт» (скрыты стратегия и отчёты)', /_shown\('passport'\)\)\s*\n?\s*\?\s*_safe\(SB\.from\('project_presentations'\)/.test(loader));
  ok('разметка из названия не исполнилась', await page.evaluate(() => !window.__xss));
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  process.exit(fail ? 1 : 0);
})();
