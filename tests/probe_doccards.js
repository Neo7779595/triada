/* probe_doccards — карточки «Документов» и PDF проекта («Стратегии», «SMM отчёт»).

   Было: строки во всю ширину (на 1600 px название слева, кнопки через 1300 px пустоты справа), «№» в моноширинном
   шрифте рисовался как «⁋», формат загруженного файла не был виден, а при входе во вкладку всё появлялось рывком.
   Стало: сетка карточек; у загруженного файла на значке формат (DOCX); номер — обычным шрифтом; кнопки PDF — в подвале
   карточки, «Клиенту» слева и на телефоне; вход во вкладку — мягкий, карточки каскадом. И главное правило из жалобы
   «нажимаю одно — шевелится другое»: каскад играет только при входе во вкладку, обычная перерисовка (нажали «глаз»,
   пришли данные) карточки не двигает.

   Проверяется в настоящем окне проекта (openProject → вкладка), перерисовка — настоящим renderPd().
   На бумаге: колонки от 300 px с зазором 12 → на 1600 в окне проекта не меньше трёх колонок; на телефоне 390 — одна.
   Каскад: 5 документов → 5 анимаций входа; перерисовка через 0,2 с после входа — 0.
   Значок формата — по расширению имени в хранилище: .docx → DOCX, .pdf с пустым типом → PDF (не «OCTET-»). */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* Настоящее окно проекта: openProject → вкладка. Подменяются только права и данные проекта (без сети). */
const SETUP = (tab) => {
  window.LIVE = false;
  window.agCanDocs = () => true; window.agIsOwner = () => true; window.agCanEdit = () => true; window.agCanEditProject = () => true;
  window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => window.__me; window.ME = window.__me;
  window.toast = () => {};
  PDOC.tpl = [{ id: 't1', kind: 'contract', name: 'Договор оказания услуг', sort: 1 }];
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  if (typeof pd2Close === 'function') pd2Close();
  PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', logo: 'D', logoUrl: null, cat: 'IT', svc: 'SMM', pct: 0, stages: '0 / 3', status: 'active', mrr: 0, cost: 0,
    agency_id: 'AG', _stages: [], _tasks: [], _reports: [], _team: [], _miro: null, clv: { strategy: 'pdf' },
    _docs: [
      { id: 'd0', kind: 'upload', title: 'Договор_оказания_услуг_DeTroyd_Smart_на_первый_квартал_подписанный', created_at: '2026-12-22T01:44:54Z', client_visible: false, storage_path: 'a/b/1797903892365_vel7qve0.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size_bytes: 13567 },
      { id: 'd1', kind: 'contract', number: '3', title: 'Договор оказания услуг № 3 · DeTroyd Smart', url: 'https://docs.google.com/x', created_at: '2026-08-17T10:00:00Z', client_visible: true },
      { id: 'd2', kind: 'act', number: '2', title: 'Акт выполненных работ № 2 · DeTroyd Smart', url: 'https://docs.google.com/y', created_at: '2026-08-17T10:00:00Z', client_visible: false },
      { id: 'd3', kind: 'act', number: '4', title: 'Акт выполненных работ № 4 · DeTroyd Smart', url: 'https://docs.google.com/z', created_at: '2026-07-30T10:00:00Z', client_visible: true },
      { id: 'd4', kind: 'upload', title: 'Скан без типа', created_at: '2026-07-01T10:00:00Z', client_visible: false, storage_path: 'a/b/2_x.pdf', mime: 'application/octet-stream', size_bytes: 1000 }],
    _prs: [{ id: 'x1', section: 'strategy', title: 'DeTroyd System — сценарии бота', period: '2026-12-01', size_bytes: 2202009, client_visible: false, created_at: '2026-12-09T10:00:00Z' },
           { id: 'x2', section: 'strategy', title: 'Стратегия на первый квартал', period: '2026-12-01', size_bytes: 4202009, client_visible: true, created_at: '2026-12-11T10:00:00Z' }] }];
  window.PROJECTS = PROJECTS;
  openProject(0); pdTab(tab);
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);

  console.log('[С] сетка карточек');
  await page.evaluate(SETUP, 'docs');
  await page.waitForTimeout(1300);
  const A = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#pd-body .pdoc-card')];
    const r = cards.map(c => c.getBoundingClientRect());
    const num = document.querySelector('#pd-body .pdoc-card:nth-child(2) .pdoc-meta .num'), mono = getComputedStyle(document.documentElement).getPropertyValue('--mono').trim();
    const nm = cards[0].querySelector('.pdoc-nm');
    return { grid: getComputedStyle(document.querySelector('#pd-body .pdoc-list')).display, cols: [...new Set(r.map(x => Math.round(x.left)))].length,
      ext: cards.map(c => (c.querySelector('.pdoc-ext') || {}).textContent || ''),
      numFont: getComputedStyle(num).fontFamily, mono,
      wrap: nm.scrollWidth <= nm.clientWidth + 1, title: nm.getAttribute('title'),
      acts: cards.map(c => [...c.querySelectorAll('.pdoc-act')].map(x => x.classList.contains('eye') ? 'eye' : x.classList.contains('del') ? 'del' : 'open').join()) };
  });
  ok('документы — сеткой карточек: на 1600 в окне проекта несколько колонок, а не строки во всю ширину', A.grid === 'grid' && A.cols >= 3, A);
  ok('формат загруженного файла на значке — по расширению: DOCX, PDF (тип пришёл пустым — не «OCTET-»); у собранных — нет',
    A.ext.join() === 'DOCX,,,,PDF', A.ext);
  ok('номер документа — обычным шрифтом («№», а не «⁋» моноширинного)', A.numFont.indexOf(A.mono.split(',')[0].replace(/['"]/g, '').trim()) < 0, A);
  ok('длинное имя файла без пробелов переносится, а не режется; полное имя — в подсказке', A.wrap && /подписанный$/.test(A.title || ''), A);
  ok('кнопки карточки на месте и в прежнем порядке: «глаз», открыть, убрать', A.acts.every(x => x === 'eye,open,del'), A.acts);
  const IC = await page.evaluate(() => [...document.querySelectorAll('#pd-body .pdoc-card .pdoc-ic')].map(i => {
    const sv = i.querySelector('svg.pdoc-solid'); return sv ? getComputedStyle(sv.querySelector('path')).fill : null; }));
  /* договор — бирюзовый #37E6C8 (55,230,200), акт — фиолетовый #8A8FFF (138,143,255), файл — нейтральный #8C93A0 (140,147,160) */
  ok('у всех документов один значок — сплошной лист с загнутым углом, цвет вида из палитры платформы',
    IC.length === 5 && IC.every(Boolean) && IC[1] === 'rgb(55, 230, 200)' && IC[2] === 'rgb(138, 143, 255)' && IC[0] === 'rgb(140, 147, 160)', IC);
  /* у агентства без шаблонов вкладка показывала «Шаблонов пока нет» вместо загруженных файлов: человек загружал договор и не видел его */
  const NT = await page.evaluate(() => { const t = PDOC.tpl, p = PROJECTS[0], d = p._docs, B = () => document.getElementById('pd-body');
    PDOC.tpl = []; renderPd(); const n = B().querySelectorAll('.pdoc-card').length, up = /Загрузить свой/.test(B().innerText);
    p._docs = []; renderPd(); const e = B().innerText; PDOC.tpl = t; p._docs = d; renderPd(); return { n, up, empty: /Документов по проекту пока нет/.test(e) && /Загрузить свой/.test(e) }; });
  const ER = await page.evaluate(async () => { const o = window.SB, l = window.LIVE, p = PROJECTS[0], d = p._docs; window.LIVE = true; const q = { select: () => q, eq: () => q, is: () => q, order: () => Promise.resolve({ data: null, error: { message: 'нет ответа' } }) };
    window.SB = { from: () => q }; p._docs = undefined; await pdDocsLoad(p); const t = document.getElementById('pd-body').innerText; window.SB = o; window.LIVE = l; p._docs = d; p._docsErr = false; renderPd(); return t; });
  ok('сервер не ответил — так и пишем, а не «документов нет»; есть повтор', /Не удалось загрузить документы/.test(ER) && /Попробовать ещё раз/.test(ER), ER);
  ok('шаблонов нет — загруженные документы всё равно видны: все 5; совсем пусто — подсказка, как загрузить', NT.n === 5 && NT.up && NT.empty, NT);

  console.log('[Д] движение: вход во вкладку — да, перерисовка — нет');
  const M = await page.evaluate(async () => {
    const anim = () => [...document.querySelectorAll('#pd-body .pdoc-card')].reduce((a, c) => a + c.getAnimations().filter(x => x.animationName === 'pcardIn').length, 0);
    pdTab('stages'); await new Promise(r => setTimeout(r, 100));
    pdTab('docs'); await new Promise(r => setTimeout(r, 30));
    const entry = anim();
    await new Promise(r => setTimeout(r, 170));
    renderPd(); await new Promise(r => setTimeout(r, 30));   /* через 0,2 с после входа нажали «глаз» — раздел перерисовался */
    return { entry, redraw: anim() };
  });
  ok('вход во вкладку: все 5 карточек документов появляются каскадом', M.entry === 5, M);
  ok('перерисовка через 0,2 с после входа (нажали «глаз») карточки не двигает', M.redraw === 0, M);

  await page.evaluate(SETUP, 'board');
  await page.waitForTimeout(900);
  const P = await page.evaluate(() => {
    if (!document.querySelector('#pd-body .prs-sub button[data-k="pdf"].on')) document.querySelector('#pd-body .prs-sub button[data-k="pdf"]').click();
    const it = [...document.querySelectorAll('#pd-body .prs-item')];
    return { grid: getComputedStyle(document.querySelector('#pd-body .prs-month')).display, tops: [...new Set(it.map(c => Math.round(c.getBoundingClientRect().top)))].length,
      foot: it.map(c => !!c.querySelector('.prs-acts > .prs-vis') && c.querySelectorAll('.prs-acts > .pd-bdic').length === 2) };
  });
  ok('PDF — тоже сеткой: два файла месяца в один ряд', P.grid === 'grid' && P.tops === 1, P);
  ok('у PDF «Клиенту», «изменить» и «удалить» — в подвале карточки', P.foot.length === 2 && P.foot.every(Boolean), P);
  const RO = await page.evaluate(async () => {
    window.agCanEdit = () => false; window.agCanEditProject = () => false; renderPd(); await new Promise(r => setTimeout(r, 50));
    const it = [...document.querySelectorAll('#pd-body .prs-item')].map(c => Math.round(c.querySelector('.prs-t').getBoundingClientRect().top));
    return { tops: it };
  });
  ok('только просмотр: у скрытого файла подвала нет, но названия соседних карточек на одной высоте', RO.tops.length === 2 && Math.abs(RO.tops[0] - RO.tops[1]) <= 1, RO);

  console.log('[Т] телефон');
  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(SETUP, 'docs');
  await page.waitForTimeout(1300);
  const T = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#pd-body .pdoc-card')];
    return { cols: [...new Set(cards.map(c => Math.round(c.getBoundingClientRect().left)))].length, over: document.documentElement.scrollWidth > 390,
      op: getComputedStyle(cards[0].querySelector('.pdoc-actions')).opacity };
  });
  ok('на телефоне — одна колонка, без прокрутки вбок', T.cols === 1 && !T.over, T);
  ok('на телефоне кнопки карточки не тусклые (наведения нет)', T.op === '1', T);
  await page.evaluate(SETUP, 'board');
  await page.waitForTimeout(900);
  const TP = await page.evaluate(() => {
    if (!document.querySelector('#pd-body .prs-sub button[data-k="pdf"].on')) document.querySelector('#pd-body .prs-sub button[data-k="pdf"]').click();
    const it = document.querySelector('#pd-body .prs-item'), r = it.getBoundingClientRect(), v = it.querySelector('.prs-vis').getBoundingClientRect();
    return { visL: Math.round(v.left - r.left) };
  });
  /* поле карточки 18 px: «Клиенту» у левого края подвала, а не сдвинута на 48 px под значок */
  ok('на телефоне «Клиенту» у левого края подвала (поле 18 px)', TP.visL >= 17 && TP.visL <= 20, TP);

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
