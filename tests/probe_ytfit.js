/* probe_ytfit — окно с роликом стоит на месте: подгонщик окон (mxFit) ограничивал плеер по высоте, 16:9 делало его уже, предел снимался —
   и плеер прыгал между двумя размерами до 30 раз в секунду. Размеры экранов — где это было видно. YouTube подменяем. */
const { chromium } = require('playwright'); let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), errs = [], p = await (await b.newContext()).newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.route(/ytimg|youtube/, r => r.fulfill(/ytimg/.test(r.request().url()) ? { contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"/>' } : { contentType: 'text/html', body: '<body>player</body>' }));
  await p.setViewportSize({ width: 1455, height: 760 }); await p.goto('http://127.0.0.1:8897/?demo=full&theme=glass', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
  await p.evaluate(() => { agNav('tools'); window.DEMO = false;
    /* сколько раз сменился размер за время t; what — что мерить */
    window.__jumps = async (what, t) => { let n = -1, last = ''; const t0 = performance.now(); while (performance.now() - t0 < t) { await new Promise(requestAnimationFrame); const e = document.querySelector(what); if (!e) continue; const k = e.offsetWidth + 'x' + e.offsetHeight; if (k !== last) { n++; last = k; } } return n; }; });
  const show = async (w, h, u) => { await p.setViewportSize({ width: w, height: h }); return p.evaluate(async u => { ytClose(); ytShow({ name: 'Ролик' }, u); const n = await __jumps('.modal.yt-w .yt-f', 900), m = document.querySelector('.modal.yt-w'), f = m.querySelector('.yt-f'), r = m.getBoundingClientRect(); return { n, w: f.offsetWidth, h: f.offsetHeight, strip: m.clientWidth - f.offsetWidth, bottom: Math.round(innerHeight - r.bottom), ratio: +(f.offsetWidth / f.offsetHeight).toFixed(2) }; }, u); };
  console.log('[1] ролик');
  for (const [w, h] of [[1455, 760], [1455, 745], [1536, 730], [1366, 650], [1280, 600], [1920, 945]]) { const q = await show(w, h, 'https://www.youtube.com/watch?v=aaaaaaaaaa1'); ok(w + '×' + h + ': размер не меняется, полос нет, 16:9, окно на экране целиком', q.n === 0 && q.strip === 0 && Math.abs(q.ratio - 1.78) < .02 && q.bottom >= 0, q); }
  for (const [w, h] of [[1455, 760], [1366, 650]]) { const q = await show(w, h, 'https://youtube.com/shorts/ccccccccc-3'); ok('Shorts ' + w + '×' + h + ': то же, 9:16', q.n === 0 && q.strip === 0 && Math.abs(q.ratio - .56) < .02 && q.bottom >= 0, q); }
  ok('фон под роликом не размывается', await p.evaluate(() => getComputedStyle(document.getElementById('ov-yt')).backdropFilter) === 'none');
  await p.setViewportSize({ width: 1455, height: 760 }); ok('окно браузера уменьшили при открытом ролике — подстроился и встал', await (async () => { await show(1920, 945, 'https://youtu.be/bbbbbbbbbb2'); await p.setViewportSize({ width: 1455, height: 745 }); await p.waitForTimeout(150); return p.evaluate(async () => { const n = await __jumps('.modal.yt-w .yt-f', 700), r = document.querySelector('.modal.yt-w').getBoundingClientRect(); return n === 0 && r.bottom <= innerHeight; }); })());

  console.log('[2] ролик из поиска');
  for (const [w, h] of [[1455, 760], [1366, 650]]) for (const tall of [0, 1]) { await p.setViewportSize({ width: w, height: h }); const n = await p.evaluate(async tall => { ytClose(); YTS.sel = null; YTS.kind = 'video'; ytsOpen(); YTS.items = Array.from({ length: 12 }, (_, i) => ({ id: 'aaaaaaaaa' + (10 + i), t: 'Ролик ' + i, ch: 'DeTroyd Smart', v: 5, d: 90 })); if (tall) YTS.kind = 'shorts'; ytsPlay(0); return __jumps('.yts-p .yt-f', 900); }, tall).catch(e => String(e).slice(0, 200)); ok('поиск ' + w + '×' + h + (tall ? ', Shorts' : '') + ': плеер не прыгает', n === 0, n); }

  console.log('[3] любое окно с блоком, чья ширина зависит от высоты');
  await p.setViewportSize({ width: 1455, height: 760 });
  const g = await p.evaluate(async () => { ytClose(); pd2Open('<div class="modal" style="max-width:none;width:1102px;padding:0"><div style="height:68px"></div><div class="zz" style="aspect-ratio:16/9;background:#234"></div></div>'); const n = await __jumps('.zz', 1500); return { n, m: document.querySelector('.modal').offsetHeight, room: innerHeight - 96 }; });
  ok('подгонщик останавливается, окно на экране', g.n <= 2 && g.m <= g.room, g);
  const t = await p.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)); pd2Close(); pd2Open('<div class="modal"><div class="modal-h">Шапка</div><div class="modal-b"><div id="zq" style="height:1500px">длинное</div></div></div>'); await w(900); const b = document.querySelector('#ov-pd2 .modal-b'), a = [b.scrollHeight > b.clientHeight, b.classList.contains('mx-b')]; document.getElementById('zq').style.height = '100px'; await w(300); return [...a, b.classList.contains('mx-b'), b.offsetHeight < 200]; });
  ok('обычное длинное окно: листается, содержимое ушло — предел снят', JSON.stringify(t) === '[true,true,false,true]', t);
  ok('ошибок на странице нет', !errs.length, errs); console.log(pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH ' + e); process.exit(2); });
