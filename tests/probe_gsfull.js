/* probe_gsfull — таблица Google во весь раздел и без лишних перезагрузок.

   Окно Google грузится секундами, поэтому каждая лишняя загрузка — это то,
   что человек видит как «медленно и рывками». Здесь считаем настоящие
   загрузки таблицы браузером (запросы к docs.google.com) в обоих кабинетах:
   — клиент: возврат во вкладку браузера, переход в другой раздел и назад,
     переключение листов туда-обратно;
   — агентство: отметка «показывать клиенту», переход между таблицами проекта
     и вкладками карточки.
   И раскладку: таблица до краёв раздела, кнопки — одной тонкой строкой. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const IDA = '1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const IDB = '1BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
const IDC = '1CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC';

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  /* Таблица Google — заглушка; считаем, сколько раз её грузили, по документу. */
  const loads = {};
  await page.route(/^https:\/\/docs\.google\.com\//, r => {
    const u = r.request().url(); const m = /\/d\/([A-Za-z0-9_-]+)/.exec(u); const k = m ? m[1] : u;
    if (r.request().resourceType() === 'document') loads[k] = (loads[k] || 0) + 1;
    const slow = (loads[k] || 0) > 1;
    setTimeout(() => r.fulfill({ status: 200, contentType: 'text/html', body: '<body style="margin:0"><div style="height:4000px">SHEET</div></body>' }).catch(() => { }), slow ? 2500 : 0);
  });
  const n = k => loads[k] || 0;
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const wait = ms => page.waitForTimeout(ms);
  /* Ждём, пока окно с этим документом догрузится — беречь можно только его. */
  const loaded = id => page.waitForFunction(id => [...document.querySelectorAll('iframe[data-gf]')].some(f => f.src.indexOf(id) >= 0 && f.dataset.gfOk === '1'), id, { timeout: 8000 });

  console.log('[0] заготовки');
  const head = await page.evaluate(() => { const before = !!document.querySelector('link[rel="preconnect"][href="https://docs.google.com"]'); gfWarm(); gfWarm();
    return { before, after: document.querySelectorAll('link[rel="preconnect"][href="https://docs.google.com"]').length }; });
  ok('на лендинге к Google не подключаемся — только при входе в кабинет', !head.before, head);
  ok('при входе соединение с Google готовится заранее, один раз', head.after === 1, head);

  /* ─────────── кабинет клиента ─────────── */
  await page.evaluate(({ IDA, IDB }) => {
    /* Порядок — как отдаёт база: от старых к новым (order by shared_at).
       На экране вкладки наоборот — новые сверху. */
    const shares = [
      { sheet_id: 'sB', name: 'Бриф', shared_at: '2026-12-08T10:00:00Z', data: { name: 'Бриф', cols: [], rows: [], gs: { id: IDB, book: 'Бриф', gid: null } } },
      { sheet_id: 'sA', name: 'Декабрь', shared_at: '2026-12-09T10:00:00Z', data: { name: 'Декабрь', cols: [], rows: [], gs: { id: IDA, book: 'Контент-план', gid: 1 } } },
    ];
    window.__sel = 0;
    const tbl = { content_shares: shares, content_approvals: [] };
    const chain = (t) => { const q = { select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => q, upsert: () => q, update: () => q, insert: () => q, delete: () => q,
      range: () => Promise.resolve({ data: tbl[t] || [], error: null }), maybeSingle: () => Promise.resolve({ data: null, error: null }),
      then: (r, j) => Promise.resolve({ data: tbl[t] || [], error: null }).then(r, j) }; return q; };
    window.SB = { from: chain, rpc: () => Promise.resolve({ data: null, error: null }) };
    window.LIVE = true;
    window.tMe = () => ({ id: 'c1', role: 'client' });
    document.getElementById('page-login').classList.add('hidden');
    document.querySelectorAll('.ov.on').forEach(o => o.classList.remove('on'));
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('app-cl').classList.add('on');
    window.CLP = { id: 'p1', name: 'MATRAS PREMIER', reports: [], documents: [], approvals: [], cl_hidden: [], board: null, views: {}, presentations: [] };
    clNav('content');
  }, { IDA, IDB });
  await loaded(IDA);

  console.log('\n[A] клиент: раскладка');
  const A = await page.evaluate(() => {
    const box = document.getElementById('content-cl'), bar = box.querySelector('.clcp-gsbar'), card = box.querySelector('.clcp-gscard');
    const R = e => e.getBoundingClientRect(), bx = R(box), br = R(bar), cr = R(card), cs = getComputedStyle(card);
    const tall = Math.max(...[...bar.children].map(e => e.getBoundingClientRect().height));
    return { left: cr.left - bx.left, right: bx.right - cr.right, bottom: bx.bottom - cr.bottom, gap: cr.top - br.bottom, bar: Math.round(br.height), tall: Math.round(tall),
      radius: cs.borderTopLeftRadius, shadow: cs.boxShadow };
  });
  ok('таблица от края до края раздела — без полей слева, справа и снизу', Math.abs(A.left) < 1 && Math.abs(A.right) < 1 && Math.abs(A.bottom) < 1, A);
  ok('начинается сразу под строкой кнопок', Math.abs(A.gap) < 2, A);
  /* Строка = самые высокие кнопки + поля 6+6 + линия 1. Было 14+12 полей. */
  ok('строка кнопок тонкая: высота кнопок + 13 px', A.bar <= A.tall + 13, A);
  ok('без скругления и тени вокруг окна', A.radius === '0px' && A.shadow === 'none', A);

  console.log('\n[B] клиент: без лишних загрузок');
  const b0 = n(IDA);
  ok('первое открытие — одна загрузка таблицы', b0 === 1, loads);
  const bLoad = await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange'));
    return /Загрузка…/.test(document.getElementById('content-cl').textContent) || !document.querySelector('#content-cl iframe'); });
  ok('возврат во вкладку не стирает открытую таблицу заглушкой «Загрузка…»', !bLoad);
  await wait(400);
  ok('и не грузит таблицу заново', n(IDA) === b0, loads);

  await page.evaluate(() => clNav('overview')); await wait(150);
  await page.evaluate(() => clNav('content')); await wait(400);
  ok('ушли в «Обзор» и вернулись — таблица та же, без новой загрузки', n(IDA) === b0, loads);
  const bLd = await page.evaluate(() => document.querySelectorAll('#content-cl .dtld:not(.off)').length);
  ok('и без заглушки «Открываем…» — она уже открыта', bLd === 0, bLd);

  await page.evaluate(() => { const t = [...document.querySelectorAll('#content-cl .clcp-tab')].find(x => /Бриф/.test(x.textContent)); t.click(); });
  await loaded(IDB);
  ok('второй лист грузится один раз', n(IDB) === 1, loads);
  await page.evaluate(() => { const t = [...document.querySelectorAll('#content-cl .clcp-tab')].find(x => /Декабрь/.test(x.textContent)); t.click(); });
  await wait(400);
  ok('вернулись на первый — он уже загружен, мгновенно', n(IDA) === b0, loads);
  const bVis = await page.evaluate(IDA => { const f = document.querySelector('#content-cl .clcp-gscard iframe'); return f && f.src.indexOf(IDA) >= 0 && document.querySelectorAll('#content-cl iframe').length; }, IDA);
  ok('на экране ровно одно окно — открытого листа', bVis === 1, bVis);
  /* Клиент кликнул в таблицу Google, потом обратно по вкладке — окно браузера
     получает фокус, раздел перечитывается. Открытым должен остаться выбранный лист. */
  const bKeep = await page.evaluate(async () => { window.dispatchEvent(new Event('focus'));
    await new Promise(r => setTimeout(r, 500));
    return { on: (document.querySelector('#content-cl .clcp-tab.on') || {}).textContent, src: (document.querySelector('#content-cl .clcp-gscard iframe') || {}).src }; });
  ok('после возврата в окно открыт тот лист, что выбран, — а не соседний', /Декабрь/.test(bKeep.on || '') && (bKeep.src || '').indexOf(IDA) >= 0, bKeep);
  await page.evaluate(() => { const t = [...document.querySelectorAll('#content-cl .clcp-tab')].find(x => /Бриф/.test(x.textContent)); t.click(); });
  await page.waitForTimeout(300);
  const bKeep2 = await page.evaluate(async () => { window.dispatchEvent(new Event('focus'));
    await new Promise(r => setTimeout(r, 500));
    return { on: (document.querySelector('#content-cl .clcp-tab.on') || {}).textContent, src: (document.querySelector('#content-cl .clcp-gscard iframe') || {}).src }; });
  ok('и для второй таблицы тоже — выбрали «Бриф», вернулись в окно, открыт «Бриф»', /Бриф/.test(bKeep2.on || '') && (bKeep2.src || '').indexOf(IDB) >= 0, bKeep2);
  await page.evaluate(() => { const t = [...document.querySelectorAll('#content-cl .clcp-tab')].find(x => /Декабрь/.test(x.textContent)); t.click(); });
  await page.waitForTimeout(300);
  /* Клиент в таблице Google жмёт «Обзор»: окно получает фокус (раздел начал
     перечитываться) и тут же меняется раздел. Вернулся — открыт его лист. */
  const bKeep3 = await page.evaluate(async () => { window.dispatchEvent(new Event('focus')); clNav('overview');
    await new Promise(r => setTimeout(r, 500)); clNav('content'); await new Promise(r => setTimeout(r, 500));
    return { on: (document.querySelector('#content-cl .clcp-tab.on') || {}).textContent }; });
  ok('ушли в другой раздел, пока раздел перечитывался, — вернулись к своему листу', /Декабрь/.test(bKeep3.on || ''), bKeep3);

  const Z = await page.evaluate(() => { clCpZoomStep(1); const f = document.querySelector('#content-cl .clcp-gscard iframe'); const r = f.style.transform; clCpZoomStep(0); return r; });
  ok('масштаб действует на сбережённое окно', /scale\(1\.\d+\)/.test(Z), Z);

  /* ─────────── кабинет агентства ─────────── */
  await page.evaluate(({ IDA, IDC }) => {
    window.__gi = []; window._giFetch = async (fn, params) => { window.__gi.push(params && params.action); return { status: 200, data: { ok: true } }; };
    window.toast = () => { };
    window.__who = 'u1';
    window.tMe = () => ({ id: window.__who, full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    window.ME = window.tMe(); window.TEAM = [];
    window.agIsOwner = () => true; window.agCanEditProject = () => true; window.agIsPM = () => true; window.agCanEdit = () => true;
    window.giEnsureStatus = async () => ({ status: 'inactive' });
    window.tLoadProjectWork = null; window.tLoadProjectToday = null; window.cpLoadServer = async () => { };
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('app-ag').classList.add('on');
    PROJECTS = [{
      id: 'p1', name: 'MATRAS PREMIER', status: 'active', agency_id: 'AG', _stages: [], _tasks: [], _appr: [], _reports: [], _team: [],
      _cp: {
        books: [{ id: 'bk1', name: 'Контент-план', color: 'teal', gs: { id: IDA, at: '2026-12-09T06:19:00Z' } },
                { id: 'bk2', name: 'Бриф 4P', color: 'blue', gs: { id: IDC, ext: true, cl: false, at: '2026-12-09T06:19:00Z' } }],
        activeBook: 'bk1', active: 'sh1',
        sheets: [{ id: 'sh1', book: 'bk1', name: 'Декабрь', color: 'teal', hidden: false, cols: [{ id: 'c1', name: 'Дата', type: 'date' }], rows: [] },
                 { id: 'sh2', book: 'bk2', name: 'Бриф 4P', color: 'blue', hidden: false, cols: [], rows: [] }],
      },
    }];
    window.PROJECTS = PROJECTS;
    gfClear();
  }, { IDA, IDC });
  for (const k of Object.keys(loads)) delete loads[k];
  await page.evaluate(() => { openProject(0); pdTab('content'); });
  await loaded(IDA);

  console.log('\n[C] агентство: раскладка');
  const C = await page.evaluate(() => {
    const bar = document.querySelector('#pd-body .cp-gsbar'), books = document.querySelector('#pd-body .cp-books'), vp = document.querySelector('#pd-body .cp-gsvp');
    const R = e => e && e.getBoundingClientRect();
    const tall = Math.max(...[...bar.children].map(e => e.getBoundingClientRect().height));
    return { inBar: !!(bar && books && bar.contains(books)), two: bar.classList.contains('two'), rows: document.querySelectorAll('#pd-body .cp > .cp-books').length, bar: Math.round(R(bar).height), tall: Math.round(tall),
      gap: Math.round(R(vp).top - R(bar).bottom), add: !!(bar && bar.querySelector('.cp-bookadd')), tools: !!(bar && bar.querySelector('.cp-gstools')),
      tip: (bar.querySelector('.cp-gsttl .g') || { title: '' }).title };
  });
  ok('таблицы проекта и инструменты — одной строкой над таблицей', C.inBar && !C.two && C.rows === 0 && C.add && C.tools, C);
  ok('строка тонкая (высота кнопок + 13 px), таблица сразу под ней', C.bar <= C.tall + 13 && Math.abs(C.gap) <= 1, C);
  for (const w of [820, 390]) {
    await page.setViewportSize({ width: w, height: 900 }); await wait(250);
    const N = await page.evaluate(() => { const bar = document.querySelector('#pd-body .cp-gsbar'), bk = bar.querySelector('.cp-books'), on = bk.querySelector('.cp-book.on'), add = bk.querySelector('.cp-bookadd');
      const W = innerWidth, R = e => e.getBoundingClientRect();
      return { W, open: Math.round(R(bar.querySelector('.cp-gsopen')).right), books: Math.round(R(bk).width), on: [Math.round(R(on).left), Math.round(R(on).right)], add: Math.round(R(add).right), two: bar.classList.contains('two') }; });
    ok('ширина ' + w + ': таблицы проекта уходят второй строкой, «В Google» на экране', N.two && N.open <= N.W && N.books > 0, N);
    ok('ширина ' + w + ': открытая таблица и «+ Таблица» видны', N.on[0] >= 0 && N.on[1] <= N.W && N.add <= N.W, N);
  }
  await page.setViewportSize({ width: 1600, height: 900 }); await wait(250);
  ok('когда выгружали — видно в подсказке к значку Google', /Контент-план · /.test(C.tip), C.tip);

  console.log('\n[D] агентство: без лишних загрузок');
  const d0 = n(IDA);
  /* openProject и pdTab — две перерисовки подряд, вторая посреди загрузки окна. */
  ok('первое открытие — одна загрузка, даже если экран перерисовался посреди неё', d0 === 1, loads);
  await page.evaluate(() => { cpRerender(); cpRerender(); }); await wait(300);
  ok('перерисовка раздела (любая правка) не грузит таблицу заново', n(IDA) === d0, loads);
  await page.evaluate(() => pdTab('stages')); await wait(150);
  await page.evaluate(() => pdTab('content')); await wait(300);
  ok('ушли во вкладку «Этапы» и вернулись — без новой загрузки', n(IDA) === d0, loads);
  await page.evaluate(() => cpBookPick('bk2')); await loaded(IDC);
  await page.evaluate(() => cpBookPick('bk1')); await wait(300);
  ok('переключились на другую таблицу и обратно — первая уже загружена', n(IDA) === d0 && n(IDC) === 1, loads);
  const Dld = await page.evaluate(() => document.querySelectorAll('#pd-body .dtld:not(.off)').length);
  ok('заглушка «Открываем…» над сбережённой таблицей не висит', Dld === 0, Dld);

  const c0 = n(IDA);
  await page.evaluate(() => cpGSCleanToggle()); await wait(400);
  const CL = await page.evaluate(() => { const f = document.querySelector('#pd-body .cp-gsfr'); return { src: f && f.getAttribute('src') }; });
  ok('«чистый вид» — другой адрес: окно грузится один раз, а не остаётся пустым', /rm=minimal/.test(CL.src || '') && n(IDA) === c0 + 1, { CL, loads });
  await loaded('rm=minimal').catch(() => { });
  await page.evaluate(() => cpGSCleanToggle()); await wait(400);
  ok('и обратно — прежнее окно из кармана, без новой загрузки', n(IDA) === c0 + 1, loads);
  const d0b = n(IDA);

  console.log('\n[E] срок жизни, чужие окна, выход');
  await page.evaluate(() => { const f = document.querySelector('#pd-body .cp-gsfr'); f.dataset.gfAt = String(Date.now() - 21 * 60 * 1000); cpRerender(); });
  await wait(300);
  ok('окно старше 20 минут заменяется свежим (например, после входа в нужный аккаунт Google)', n(IDA) === d0b + 1, loads);
  await loaded(IDA);
  const d1 = n(IDA);
  await page.evaluate(() => { window.__who = 'u2'; cpRerender(); }); await wait(300);
  ok('окно, открытое другим пользователем вкладки, новому не достаётся', n(IDA) === d1 + 1, loads);
  await loaded(IDA);
  const LO = await page.evaluate(() => { window.tLogout = () => { }; document.querySelector('#pd-body .cp-gsfr').dataset.mark = 'prev';
    logout(); return { frames: document.querySelectorAll('iframe[data-gf]').length, dock: document.querySelectorAll('#gf-dock iframe').length }; });
  ok('выход убирает со страницы все окна Google — и в кармане, и на экране', LO.frames === 0 && LO.dock === 0, LO);
  const d2 = n(IDA);
  const NX = await page.evaluate(async () => { window.__who = 'u3'; document.getElementById('app-ag').classList.add('on'); openProject(0); pdTab('content');
    await new Promise(r => setTimeout(r, 300)); const f = document.querySelector('#pd-body .cp-gsfr'); return { mark: f && f.dataset.mark || null }; });
  ok('следующий вход получает своё окно, а не окно прошлого пользователя', NX.mark === null && n(IDA) === d2 + 1, { NX, loads });

  const E = await page.evaluate(() => {
    gfClear();
    for (let i = 0; i < 6; i++) { const f = document.createElement('iframe'); f.dataset.gf = 'x' + i; f.dataset.gfOk = '1'; f.dataset.gfu = window.__who; f.setAttribute('src', 'about:blank'); document.getElementById('pd-body').appendChild(f); }
    gfPark(document.getElementById('pd-body'));
    return { kept: document.querySelectorAll('#gf-dock iframe').length, keys: [...GF.live.keys()] };
  });
  ok('в кармане не больше 3 окон — самые давние выгружаются', E.kept === 3 && E.keys.join() === 'x3,x4,x5', E);

  console.log('\n[F] браузер без moveBefore (Firefox, Safari)');
  const ctx2 = await b.newContext({ viewport: { width: 1600, height: 900 } });
  await ctx2.addInitScript(() => { delete Element.prototype.moveBefore; });
  const p2 = await ctx2.newPage();
  const loads2 = {};
  await p2.route(/^https:\/\/docs\.google\.com\//, r => { const m = /\/d\/([A-Za-z0-9_-]+)/.exec(r.request().url()); if (r.request().resourceType() === 'document') loads2[m[1]] = (loads2[m[1]] || 0) + 1;
    r.fulfill({ status: 200, contentType: 'text/html', body: '<body>SHEET</body>' }); });
  await p2.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(1200);
  await p2.evaluate(({ IDA }) => {
    const shares = [{ sheet_id: 'sA', name: 'Декабрь', shared_at: '2026-12-09T10:00:00Z', data: { name: 'Декабрь', cols: [], rows: [], gs: { id: IDA, book: 'Контент-план', gid: 1 } } }];
    const tbl = { content_shares: shares, content_approvals: [] };
    const chain = (t) => { const q = { select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => q, range: () => Promise.resolve({ data: tbl[t] || [], error: null }),
      then: (r, j) => Promise.resolve({ data: tbl[t] || [], error: null }).then(r, j) }; return q; };
    window.SB = { from: chain }; window.LIVE = true; window.tMe = () => ({ id: 'c1' });
    document.getElementById('page-login').classList.add('hidden');
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); document.getElementById('app-cl').classList.add('on');
    window.CLP = { id: 'p1', name: 'MATRAS PREMIER', reports: [], documents: [], approvals: [], cl_hidden: [], board: null, views: {}, presentations: [] };
    clNav('content');
  }, { IDA });
  await p2.waitForTimeout(800);
  const F1 = await p2.evaluate(() => { const f = document.querySelector('#content-cl iframe'); return f && f.getAttribute('src'); });
  ok('без moveBefore таблица открывается как раньше — у окна есть адрес', /docs\.google\.com\/spreadsheets\/d\//.test(F1 || ''), F1);
  await p2.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p2.waitForTimeout(500);
  ok('и возврат во вкладку её тоже не перезагружает', loads2[IDA] === 1, loads2);
  await ctx2.close();

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  process.exit(fail ? 1 : 0);
})();
