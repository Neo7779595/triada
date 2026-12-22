/* probe_doccards — карточки «Документов» и PDF проекта («Стратегии», «SMM отчёт»).

   Было: строки во всю ширину (на 1600 px название слева, кнопки через 1300 px пустоты справа), «№» в моноширинном
   шрифте рисовался как «⁋», формат загруженного файла не был виден, а при входе во вкладку всё появлялось рывком.
   Стало: сетка карточек; у загруженного файла на значке формат (DOCX); номер — обычным шрифтом; кнопки PDF — в подвале
   карточки, «Клиенту» слева и на телефоне; вход во вкладку — мягкий, карточки каскадом. И главное правило из жалобы
   «нажимаю одно — шевелится другое»: каскад играет только при входе во вкладку, обычная перерисовка (нажали «глаз»,
   пришли данные) карточки не двигает.

   На бумаге: окно 1600, поля #pd-body по 44 → сетка 1512 px, колонки от 300 px с зазором 12 →
   4 колонки (4 × 300 + 3 × 12 = 1236 ≤ 1512; 5 × 300 + 4 × 12 = 1548 > 1512) — четыре документа в один ряд.
   Телефон 390: поля 16 + 16 → одна колонка. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const SETUP = (pad) => {
  window.agCanDocs = () => true; window.agIsOwner = () => true; window.agCanEdit = () => true; window.agCanEditProject = () => true;
  window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => window.__me;
  PDOC.tpl = [{ id: 't1', kind: 'contract', name: 'Договор оказания услуг', sort: 1 }];
  const p = { id: 'p1', name: 'DeTroyd Smart', clv: { strategy: 'pdf' }, _docs: [
    { id: 'd0', kind: 'upload', title: 'Договор_оказания_услуг', created_at: '2026-12-22T01:44:54Z', client_visible: false, storage_path: 'a/b.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size_bytes: 13567 },
    { id: 'd1', kind: 'contract', number: '3', title: 'Договор оказания услуг № 3 · DeTroyd Smart', url: 'https://docs.google.com/x', created_at: '2026-08-17T10:00:00Z', client_visible: true },
    { id: 'd2', kind: 'act', number: '2', title: 'Акт выполненных работ № 2 · DeTroyd Smart', url: 'https://docs.google.com/y', created_at: '2026-08-17T10:00:00Z', client_visible: false },
    { id: 'd3', kind: 'act', number: '4', title: 'Акт выполненных работ № 4 · DeTroyd Smart', url: 'https://docs.google.com/z', created_at: '2026-07-30T10:00:00Z', client_visible: true }],
    _prs: [{ id: 'x1', section: 'strategy', title: 'DeTroyd System — сценарии бота', period: '2026-12-01', size_bytes: 2202009, client_visible: false, created_at: '2026-12-09T10:00:00Z' },
           { id: 'x2', section: 'strategy', title: 'Стратегия на первый квартал', period: '2026-12-01', size_bytes: 4202009, client_visible: true, created_at: '2026-12-11T10:00:00Z' }] };
  PROJECTS = [p]; window.PROJECTS = PROJECTS; try { pdIdx = 0; } catch (_) {}
  /* настоящий #pd-body окна проекта на время пробы без id: иначе pdTabFx нашёл бы его, а не нашу вкладку */
  const real = document.getElementById('pd-body'); if (real && !real.closest('#pdc-host')) real.id = 'pd-body-off';
  let host = document.getElementById('pdc-host');
  if (!host) { host = document.createElement('div'); host.id = 'pdc-host'; host.style.cssText = 'position:fixed;inset:0;z-index:999;overflow:auto;background:#0a0d0c'; document.body.appendChild(host); }
  host.innerHTML = '<div id="pd-body" style="padding:30px ' + pad + 'px"><div id="pdc-a"></div><div id="pdc-c"></div></div>';
  document.getElementById('pdc-a').innerHTML = _pdDocsHTML(p);
  document.getElementById('pdc-c').innerHTML = prsListHTML(p, 'strategy');
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);

  console.log('[С] сетка карточек');
  await page.evaluate(SETUP, 44);
  await page.waitForTimeout(300);
  const A = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#pd-body .pdoc-card')];
    const r = cards.map(c => c.getBoundingClientRect());
    const num = document.querySelector('#pd-body .pdoc-meta .num'), mono = getComputedStyle(document.documentElement).getPropertyValue('--mono').trim();
    return { grid: getComputedStyle(document.querySelector('#pd-body .pdoc-list')).display, tops: [...new Set(r.map(x => Math.round(x.top)))].length,
      w: Math.round(r[0].width), ext: (cards[0].querySelector('.pdoc-ext') || {}).textContent || '', ext2: cards[1].querySelectorAll('.pdoc-ext').length,
      numFont: getComputedStyle(num).fontFamily, mono,
      acts: cards.map(c => [...c.querySelectorAll('.pdoc-act')].map(x => x.classList.contains('eye') ? 'eye' : x.classList.contains('del') ? 'del' : 'open').join()) };
  });
  ok('документы — сеткой: на 1600 все четыре в один ряд, а не строками во всю ширину', A.grid === 'grid' && A.tops === 1 && A.w >= 300 && A.w < 420, A);
  ok('у загруженного файла на значке формат — DOCX; у собранного из шаблона значка формата нет', A.ext === 'DOCX' && A.ext2 === 0, A);
  ok('номер документа — обычным шрифтом («№», а не «⁋» моноширинного)', A.numFont.indexOf(A.mono.split(',')[0].replace(/['"]/g, '').trim()) < 0, A);
  ok('кнопки карточки на месте и в прежнем порядке: «глаз», открыть, убрать', A.acts.every(x => x === 'eye,open,del'), A.acts);

  const P = await page.evaluate(() => {
    const it = [...document.querySelectorAll('#pd-body .prs-item')];
    return { grid: getComputedStyle(document.querySelector('#pd-body .prs-month')).display, tops: [...new Set(it.map(c => Math.round(c.getBoundingClientRect().top)))].length,
      foot: it.map(c => !!c.querySelector('.prs-acts > .prs-vis') && c.querySelectorAll('.prs-acts > .pd-bdic').length === 2) };
  });
  ok('PDF — тоже сеткой: два файла месяца в один ряд', P.grid === 'grid' && P.tops === 1, P);
  ok('у PDF «Клиенту», «изменить» и «удалить» — в подвале карточки', P.foot.every(Boolean), P);

  console.log('[Д] движение: вход во вкладку — да, перерисовка — нет');
  const M = await page.evaluate(async () => {
    const body = document.getElementById('pd-body');
    const anim = () => [...body.querySelectorAll('.pdoc-card,.prs-item')].reduce((a, c) => a + c.getAnimations().filter(x => x.animationName === 'pcardIn').length, 0);
    const idle = anim();
    pdTabFx(); await new Promise(r => setTimeout(r, 30));
    const entry = anim(), cls = body.classList.contains('pd-tabin');
    await new Promise(r => setTimeout(r, 1000));
    const after = body.classList.contains('pd-tabin');
    document.getElementById('pdc-a').innerHTML = _pdDocsHTML(PROJECTS[0]);   /* как renderPd после «глаза» */
    await new Promise(r => setTimeout(r, 30));
    return { idle, entry, cls, after, redraw: anim() };
  });
  ok('без входа во вкладку карточки не анимируются', M.idle === 0, M);
  ok('вход во вкладку: содержимое проявляется, все 6 карточек — каскадом', M.cls && M.entry === 6, M);
  ok('через 0,9 с метка входа снята', M.after === false, M);
  ok('перерисовка внутри вкладки (нажали «глаз») карточки не двигает', M.redraw === 0, M);

  console.log('[Т] телефон');
  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(SETUP, 16);
  await page.waitForTimeout(300);
  const T = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#pd-body .pdoc-card')], it = document.querySelector('#pd-body .prs-item');
    const r = it.getBoundingClientRect(), v = it.querySelector('.prs-vis').getBoundingClientRect();
    return { cols: [...new Set(cards.map(c => Math.round(c.getBoundingClientRect().left)))].length, visL: Math.round(v.left - r.left), over: document.documentElement.scrollWidth > 390 };
  });
  /* поле карточки 18 px: «Клиенту» стоит у левого края подвала, а не сдвинута на 48 px под значок */
  ok('на телефоне — одна колонка, без прокрутки вбок', T.cols === 1 && !T.over, T);
  ok('на телефоне «Клиенту» у левого края подвала (поле 18 px), а не сдвинута на 48 px', T.visL >= 17 && T.visL <= 20, T);

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
