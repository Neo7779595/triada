/* probe_prsfast — плеер PDF листается без задержек.

   Плеер общий для «Стратегии», «Паспорта проекта» и «Отчётов». Экран —
   с двойной плотностью точек, как Retina. Что проверяем:
   — соседние слайды готовы заранее: переход на них — в тот же миг, без
     ожидания отрисовки;
   — слайда нет в запасе (прыжок) — он появляется в два прохода: сначала
     быстрый, следом чёткий;
   — запас маленький и не течёт: только соседи, после закрытия всё отдано;
   — ссылки поверх слайда — на своём месте и на Retina;
   — колесо: щелчок мыши — слайд, быстро крутанули трижды — три слайда;
     два свайпа тачпадом подряд — два слайда; длинная инерция — один.
   Подделка базы — та же, что в probe_prs.js. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const prsSrc = fs.readFileSync(path.join(__dirname, 'probe_prs.js'), 'utf8');
const FAKE_SRC = prsSrc.slice(prsSrc.indexOf('const FAKE = (seed) => {') + 'const FAKE = '.length, prsSrc.indexOf('\n};\n\nconst AGENCY') + 2);
const N = 8;

(async () => {
  const b = await chromium.launch();
  /* Слайд 1600×900, на первом — ссылка ровно в прямоугольнике
     x 100…500, y 100…200 (доли 1/16…5/16 по ширине, 1/9…2/9 по высоте). */
  const gen = await b.newPage();
  await gen.setContent('<style>@page{size:1600px 900px;margin:0}body{margin:0}.s{position:relative;width:1600px;height:900px;background:#121110;color:#C9A887;font:120px sans-serif;page-break-after:always}'
    + '.s b{position:absolute;left:600px;top:380px}.s a{position:absolute;left:100px;top:100px;width:400px;height:100px;background:#37E6C8;display:block}</style>'
    + Array.from({ length: N }, (_, i) => '<div class="s"><b>Слайд ' + (i + 1) + '</b>' + (i === 0 ? '<a href="https://miro.com/app/board/uXjVTEST/"></a>' : '') + '</div>').join(''));
  const PDF = (await gen.pdf({ width: '1600px', height: '900px', printBackground: true })).toString('base64');
  await gen.close();

  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  /* Каждый холст слайда на учёте: ненулевых не должно копиться. */
  await page.addInitScript(() => { window.__cvs = []; const ce = document.createElement.bind(document);
    document.createElement = function (t, o) { const e = ce(t, o); if (String(t).toLowerCase() === 'canvas') window.__cvs.push(e); return e; }; });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(({ FAKE_SRC, b64 }) => {
    eval('(' + FAKE_SRC + ')')({}); window.__pdf = b64;
    document.getElementById('page-login').classList.add('hidden');
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('app-cl').classList.add('on');
    window.CLP = { id: 'p1', name: 'MATRAS', reports: [], documents: [], approvals: [], cl_hidden: [], board: null, views: { strategy: 'pdf' },
      presentations: [{ id: 's1', section: 'strategy', title: 'Стратегия', period: '2026-12-01', storage_path: 'AG/p1/strategy/1.pdf', created_at: '2026-12-01T09:00:00Z' }] };
    clNav('board');
  }, { FAKE_SRC, b64: PDF });
  await page.waitForFunction(() => document.querySelector('#content-cl .prs-deck .prs-cv'), null, { timeout: 15000 });
  const D = () => page.evaluate(() => { const d = PRS_VIEW.deck; return d && { page: d.page, shown: d.el.dataset.page, cache: d.cache ? [...d.cache.keys()].sort((a, b) => a - b) : [] }; });

  console.log('[A] соседние слайды — заранее');
  await page.waitForFunction(() => PRS_VIEW.deck && PRS_VIEW.deck.cache && PRS_VIEW.deck.cache.has(2), null, { timeout: 8000 }).catch(() => { });
  const A1 = await D();
  ok('пока смотрим первый слайд, второй уже нарисован в запасе', A1.cache.indexOf(2) >= 0, A1);
  const A2 = await page.evaluate(() => { const t = performance.now(); PRS_VIEW.deck.go(2);
    return { сразу: PRS_VIEW.deck.el.dataset.page, мс: Math.round(performance.now() - t) }; });
  ok('переход на готовый слайд — в тот же миг, без ожидания отрисовки', A2.сразу === '2', A2);
  await page.waitForFunction(() => PRS_VIEW.deck.cache && PRS_VIEW.deck.cache.has(3), null, { timeout: 8000 }).catch(() => { });
  const A3 = await page.evaluate(() => { PRS_VIEW.deck.go(1); return PRS_VIEW.deck.el.dataset.page; });
  ok('и назад — тоже мгновенно: предыдущий слайд в запасе', A3 === '1', A3);

  console.log('\n[B] прыжок — в два прохода');
  const B = await page.evaluate(async () => {
    const d = PRS_VIEW.deck, slot = d.el.querySelector('.prs-slide'), seen = [];
    const mo = new MutationObserver(() => { const cv = slot.querySelector('canvas'); if (cv) seen.push(Math.round(cv.width / parseFloat(cv.style.width) * 10) / 10); });
    mo.observe(slot, { childList: true });
    d.go(7);
    for (let i = 0; i < 80 && !(seen.length && seen[seen.length - 1] === 2); i++) await new Promise(r => setTimeout(r, 50));
    mo.disconnect();
    return { плотности: seen, показан: d.el.dataset.page };
  });
  ok('сначала быстрый слайд, следом чёткий для Retina', B.плотности.length >= 2 && B.плотности[0] === 1 && B.плотности[B.плотности.length - 1] === 2 && B.показан === '7', B);

  console.log('\n[C] запас не течёт');
  await page.waitForTimeout(1500);
  const C1 = await D();
  ok('в запасе только открытый и соседи (6, 7, 8)', C1.cache.every(p => p >= 6 && p <= 8) && C1.cache.indexOf(7) >= 0, C1);
  const C2 = await page.evaluate(async () => {
    const d = PRS_VIEW.deck; for (const k of [6, 5, 4, 3]) { d.go(k); await new Promise(r => setTimeout(r, 30)); }
    await new Promise(r => setTimeout(r, 1500));
    if (!d.cache) return { запас: ['нет запаса'], живых: 0 };
    const live = [...d.cache.values()].filter(c => c.box.querySelector('canvas').width > 0).length;
    return { запас: [...d.cache.keys()].sort((a, b) => a - b), живых: live };
  });
  ok('пролистали — запас сдвинулся на новых соседей', C2.запас.length <= 4 && C2.запас.every(p => p >= 2 && p <= 5), C2);
  /* Быстро прогнали все слайды туда и обратно — отрисовки рвутся на полпути.
     Живых холстов слайдов: не больше запаса (4), открытый — в нём. */
  const C3 = await page.evaluate(async () => {
    const d = PRS_VIEW.deck; for (const k of [1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1, 5]) { d.go(k); await new Promise(r => setTimeout(r, 15)); }
    await new Promise(r => setTimeout(r, 2500));
    const live = window.__cvs.filter(c => c.className === 'prs-cv' && c.width > 0).length;
    return { живых: live, запас: d.cache.size, открыт: d.el.dataset.page };
  });
  ok('быстрое листание с обрывами не копит холсты: живых не больше 4', C3.живых <= 4 && C3.открыт === '5', C3);

  console.log('\n[D] ссылки на Retina');
  const L = await page.evaluate(async () => {
    const d = PRS_VIEW.deck; d.go(1);
    for (let i = 0; i < 60 && !d.el.querySelector('.prs-slide .prs-ln'); i++) await new Promise(r => setTimeout(r, 50));
    const box = d.el.querySelector('.prs-slide .prs-sbox'), ln = box && box.querySelector('.prs-ln');
    if (!ln) return null;
    const W = parseFloat(box.style.width), H = parseFloat(box.style.height);
    return { x: +(parseFloat(ln.style.left) / W).toFixed(3), y: +(parseFloat(ln.style.top) / H).toFixed(3), w: +(parseFloat(ln.style.width) / W).toFixed(3), h: +(parseFloat(ln.style.height) / H).toFixed(3) };
  });
  /* Ожидание: 100/1600 = 0,0625; 100/900 = 0,111; 400/1600 = 0,25; 100/900 = 0,111. */
  const near = (a, e) => Math.abs(a - e) <= 0.01;
  ok('ссылка поверх слайда — ровно там, где нарисована (на Retina тоже)', !!L && near(L.x, 0.0625) && near(L.y, 0.111) && near(L.w, 0.25) && near(L.h, 0.111), L);

  console.log('\n[E] колесо и тачпад');
  const wheel = (seq, gap) => page.evaluate(async ({ seq, gap }) => {
    const d = PRS_VIEW.deck, st = d.el.querySelector('.prs-stage'), from = d.page;
    await new Promise(r => setTimeout(r, 400));                    // тишина перед жестом
    for (const y of seq) { st.dispatchEvent(new WheelEvent('wheel', { deltaY: y, bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, gap)); }
    await new Promise(r => setTimeout(r, 200));
    return d.page - from;
  }, { seq, gap });
  await page.evaluate(() => PRS_VIEW.deck.go(1));
  ok('щелчок колеса мыши — один слайд', (await wheel([100], 20)) === 1);
  ok('быстро крутанули колесо три раза — три слайда', (await wheel([100, 100, 100], 100)) === 3);
  await page.evaluate(() => PRS_VIEW.deck.go(1));
  const swipe = [6, 14, 30, 46, 40, 30, 22, 15, 10, 7, 5, 3];
  ok('два свайпа тачпадом подряд, без паузы — два слайда', (await wheel(swipe.concat(swipe), 16)) === 2);
  const tail = Array.from({ length: 60 }, (_, i) => Math.max(2, Math.round(40 * Math.pow(0.95, i))));
  ok('длинная инерция одного свайпа — ровно один слайд', (await wheel(tail, 16)) === 1);
  ok('назад колесом — тоже по слайду', (await wheel([-100, -100], 100)) === -2);
  await page.evaluate(() => PRS_VIEW.deck.go(1));
  /* Ровный быстрый свайп трекпада Mac: целые и повторяющиеся значения около 54
     каждые 16 мс — это не щелчки колеса. */
  ok('ровный быстрый свайп трекпада (повторы 54–55) — один слайд, а не три', (await wheel([8, 20, 40, 54, 54, 55, 55, 54, 54, 50, 45, 38, 30, 22, 15, 10, 6, 3], 16)) === 1);
  ok('медленный неровный свайп — один слайд', (await wheel([2, 3, 2, 4, 3, 5, 4, 7, 6, 13, 12, 9, 6, 4, 2], 30)) === 1);
  await page.evaluate(() => PRS_VIEW.deck.go(1));
  ok('щелчки колеса в строках (Firefox) — слайд за щелчок', await page.evaluate(async () => { const d = PRS_VIEW.deck, st = d.el.querySelector('.prs-stage'), f = d.page;
    await new Promise(r => setTimeout(r, 400));
    for (let i = 0; i < 3; i++) { st.dispatchEvent(new WheelEvent('wheel', { deltaY: 3, deltaMode: 1, bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 80)); }
    await new Promise(r => setTimeout(r, 200)); return d.page - f; }) === 3);
  ok('дробные щелчки (масштаб страницы 110%, Firefox в точках) — три щелчка, три слайда', (await wheel([90.909, 90.909, 90.909], 80)) === 3);
  /* Свайп вперёд, затухает — и тут же быстрый жест назад: вперёд и назад. */
  const dir = await page.evaluate(async () => { const d = PRS_VIEW.deck, st = d.el.querySelector('.prs-stage'); d.go(3);
    await new Promise(r => setTimeout(r, 400)); const seen = []; const go0 = d.go; d.go = k => { seen.push(k); go0(k); };
    for (const y of [10, 30, 40, 30, 20, 16, -4, -8, -14, -20, -12, -6]) { st.dispatchEvent(new WheelEvent('wheel', { deltaY: y, bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 16)); }
    d.go = go0; return seen; });
  ok('жест в обратную сторону поверх инерции листает назад', dir.join(',') === '4,3', dir);
  /* Главный поток занят (pdf.js рисует) — события инерции копятся и приходят
     пачкой. Пауза в доставке — не пауза в жесте: один слайд. */
  const stall = await page.evaluate(async () => { const d = PRS_VIEW.deck, st = d.el.querySelector('.prs-stage'); d.go(1);
    await new Promise(r => setTimeout(r, 400)); const f = d.page, ev = [];
    for (const y of [30, 28, 26, 24, 22, 20, 18, 16, 14, 12, 10, 8, 6, 4]) { ev.push(new WheelEvent('wheel', { deltaY: y, bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 16)); }
    for (let i = 0; i < ev.length; i++) { if (i === 5) { const t = performance.now(); while (performance.now() - t < 170) { } } st.dispatchEvent(ev[i]); }
    await new Promise(r => setTimeout(r, 200)); return d.page - f; });
  ok('инерция, пришедшая пачкой после занятого потока, — один слайд', stall === 1, stall);

  console.log('\n[FS] полный экран — слайд на месте с первого кадра');
  const FS = await page.evaluate(async () => {
    const d = PRS_VIEW.deck, st = d.el.querySelector('.prs-stage'), slot = d.el.querySelector('.prs-slide'), raf = () => new Promise(r => requestAnimationFrame(r)), app = document.getElementById('app-cl'), o = {};
    const fill = () => { const c = slot.querySelector('canvas'), W = st.clientWidth - 24, H = st.clientHeight - 24; return c ? Math.max(c.getBoundingClientRect().width / W, c.getBoundingClientRect().height / H) : 0; };
    const go = async () => { const w0 = st.clientWidth, seen = []; let n = 0, black = 0; const t0 = performance.now(); d.full(); for (let i = 0; i < 240; i++) { await raf(); if (st.clientWidth !== w0) { n++; const f = fill(); if (n > 1) seen.push(f); if (!slot.querySelector('canvas')) black++; } if (n > 40) break; }
      await new Promise(r => setTimeout(r, 900)); const c = slot.querySelector('canvas'); return { кадров: n, меньше: Math.min(...seen).toFixed(3), больше: Math.max(...seen).toFixed(3), пусто: black, чёткий: Math.abs(c.width / c.getBoundingClientRect().width - devicePixelRatio) < .02, стр: d.el.dataset.page }; };
    o.вход = await go(); o.fs = document.fullscreenElement === d.el; o.кабинет = app.classList.contains('cl-fs'); o.выход = await go(); o.обычный = !document.fullscreenElement; return o; });
  const good = x => x.кадров > 5 && +x.меньше > .97 && +x.больше < 1.01 && !x.пусто && x.чёткий;
  ok('вход: слайд сразу во всю область, без пустого и маленького кадра, следом — чёткий', FS.fs && good(FS.вход), FS);
  ok('выход — так же; кабинет под слайдом не перестраивается', FS.обычный && good(FS.выход) && !FS.кабинет, FS);

  console.log('\n[F] закрыли — всё отдано');
  const F = await page.evaluate(() => { const d = PRS_VIEW.deck; if (!d.cache) return { запас: -1, живых: -1 }; const boxes = [...d.cache.values()].map(c => c.box); prsDeckDrop(d);
    return { запас: d.cache.size, живых: boxes.filter(b => b.querySelector('canvas').width > 0).length }; });
  ok('после закрытия плеера холсты запаса освобождены', F.запас === 0 && F.живых === 0, F);

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  process.exit(fail ? 1 : 0);
})();
