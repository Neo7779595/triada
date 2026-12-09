/* probe_prsload — PDF открывается, не дожидаясь всего файла.

   Хранилище здесь ведёт себя как Supabase: куски файла по Range отдаёт (206),
   но заголовки Accept-Ranges/Content-Range браузеру не открывает. Скорость —
   около 1 МБ/с (8 Мбит/с, как у пользователя). Файл — тяжёлый: слайды с
   фотографиями, первый слайд лёгкий.

   Что проверяем:
   — первый слайд на экране, когда скачано меньше половины файла;
   — первый запрос — хвост файла (там оглавление PDF);
   — остаток докачивается в фоне, «Скачать» отдаёт файл целиком;
   — повторное открытие — без сети;
   — размер в базе не совпал с файлом, хранилище Range не понимает, ссылка
     истекла посреди докачки — файл всё равно открывается;
   — маленький файл — целиком, одним запросом, как раньше.
   Подделка базы — та же, что в probe_prs.js; сеть к «хранилищу» — page.route. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const prsSrc = fs.readFileSync(path.join(__dirname, 'probe_prs.js'), 'utf8');
const FAKE_SRC = prsSrc.slice(prsSrc.indexOf('const FAKE = (seed) => {') + 'const FAKE = '.length, prsSrc.indexOf('\n};\n\nconst AGENCY') + 2);

(async () => {
  const b = await chromium.launch();
  /* Тяжёлый PDF: первый слайд — текст, следующие — «фото» (шум не сжимается). */
  const gen = await b.newPage();
  await gen.setContent('<style>@page{size:1600px 900px;margin:0}body{margin:0}.s{width:1600px;height:900px;background:#121110;color:#C9A887;font:100px sans-serif;page-break-after:always;display:flex;align-items:center;justify-content:center}.s img{width:1600px;height:900px}</style><div id="d"></div>');
  await gen.evaluate(() => {
    const d = document.getElementById('d'); d.innerHTML = '<div class="s">Обложка</div>';
    for (let i = 0; i < 6; i++) {
      const c = document.createElement('canvas'); c.width = 900; c.height = 500; const x = c.getContext('2d'), im = x.createImageData(900, 500);
      for (let k = 0; k < im.data.length; k++) im.data[k] = (k % 4 === 3) ? 255 : (Math.random() * 255) | 0;
      x.putImageData(im, 0, 0); const s = document.createElement('div'); s.className = 's'; const img = new Image(); img.src = c.toDataURL('image/png'); s.appendChild(img); d.appendChild(s);
    }
  });
  await gen.waitForTimeout(500);
  const BIG = await gen.pdf({ width: '1600px', height: '900px', printBackground: true });
  await gen.setContent('<style>@page{size:1600px 900px;margin:0}body{margin:0}.s{width:1600px;height:900px;background:#121110;color:#fff;font:100px sans-serif}</style><div class="s">Малый</div>');
  const SMALL = await gen.pdf({ width: '1600px', height: '900px', printBackground: true });
  await gen.close();
  console.log('  (файл ' + (BIG.length / 1048576).toFixed(1) + ' МБ, малый ' + Math.round(SMALL.length / 1024) + ' КБ)');

  const union = (iv) => { const s = iv.slice().sort((x, y) => x[0] - y[0]); let end = 0, gap = false; for (const [a, z] of s) { if (a > end) gap = true; end = Math.max(end, z); } return !gap && end; };
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  /* «Хранилище»: Range → 206 и кусок, без открытых заголовков; ~1 МБ/с. */
  const S = { bytes: 0, reqs: [], mode: 'range', expireAfter: 0, served: 0, dropAt: -1, drops: 0, cover: [] };
  await page.route(/^https:\/\/signed\.example\//, async r => {
    const u = r.request().url(), file = /small/.test(u) ? SMALL : BIG, rg = r.request().headers()['range'];
    S.served++;
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/pdf' };
    if (S.expireAfter && S.served > S.expireAfter && !/fresh/.test(u)) { S.reqs.push({ rg, st: 400 }); return r.fulfill({ status: 400, headers: cors, body: '{"error":"expired"}' }); }
    if (S.deny && S.served > S.deny) { S.reqs.push({ rg, st: 403 }); return r.fulfill({ status: 403, headers: cors, body: '{"error":"denied"}' }); }
    if (rg && S.mode === 'range') {
      const m = /bytes=(\d+)-(\d*)/.exec(rg), a = +m[1], z = m[2] === '' ? file.length - 1 : +m[2];
      if (a >= file.length) { S.reqs.push({ rg, st: 416 }); return r.fulfill({ status: 416, headers: cors, body: '' }); }
      /* Обрыв связи: кусок, начинающийся с dropAt, не отдаётся `drops` раз подряд. */
      if (a === S.dropAt && S.drops > 0) { S.drops--; S.reqs.push({ rg, st: 'abort' }); return r.abort('connectionreset'); }
      S.cover.push([a, Math.min(z + 1, file.length)]);
      const part = file.subarray(a, Math.min(z + 1, file.length));
      S.bytes += part.length; S.reqs.push({ rg, st: 206, n: part.length });
      await new Promise(res => setTimeout(res, 60 + part.length / 1048576 * 1000));
      return r.fulfill({ status: 206, headers: cors, body: Buffer.from(part) });
    }
    S.bytes += file.length; S.reqs.push({ rg: rg || null, st: 200, n: file.length });
    await new Promise(res => setTimeout(res, 60 + file.length / 1048576 * 1000));
    return r.fulfill({ status: 200, headers: cors, body: file });
  });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);

  /* Открыть файл в плеере клиента; ссылка подписывается «хранилищем» выше. */
  const OPEN = (row) => page.evaluate(async ({ FAKE_SRC, row }) => {
    const nf = window.__nativeFetch || (window.__nativeFetch = window.fetch);
    eval('(' + FAKE_SRC + ')')({}); window.fetch = nf;             // сеть — настоящая, через page.route
    window.__signs = window.__signs || 0;
    const orig = window.SB.storage.from;
    window.SB.storage.from = (bk) => Object.assign(orig(bk), { createSignedUrl: (p, ttl) => { window.__signs++;
      /* __signNet — сколько раз подпись не дойдёт (нет связи, как у supabase-js: error без статуса);
         __signDeny — сервер отказал (доступ закрыт). */
      if (window.__signNet > 0) { window.__signNet--; return Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }); }
      if (window.__signDeny) return Promise.resolve({ data: null, error: { status: 400, statusCode: '404', message: 'Object not found' } });
      return Promise.resolve({ data: { signedUrl: 'https://signed.example/' + p + (window.__signs > 1 && window.__fresh ? '?fresh=' + window.__signs : '') }, error: null }); } });
    document.getElementById('page-login').classList.add('hidden');
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); document.getElementById('app-cl').classList.add('on');
    window.CLP = { id: 'p1', name: 'MATRAS', reports: [], documents: [], approvals: [], cl_hidden: [], board: null, views: { strategy: 'pdf' }, presentations: [row] };
    PRS_VIEW.cl = null; window.__t0 = performance.now(); clNav('board');
  }, { FAKE_SRC, row });
  const firstSlide = () => page.waitForFunction(() => document.querySelector('#content-cl .prs-cv'), null, { timeout: 30000 }).then(() => page.evaluate(() => Math.round(performance.now() - window.__t0)), () => -1);
  const ROW = (o) => Object.assign({ id: 'big', section: 'strategy', title: 'Стратегия', period: '2026-12-01', storage_path: 'AG/p1/strategy/big.pdf', size_bytes: BIG.length, created_at: '2026-12-01T09:00:00Z' }, o || {});

  console.log('\n[A] большой файл — по частям');
  S.bytes = 0; S.reqs = [];
  await OPEN(ROW());
  const t = await firstSlide();
  const atFirst = S.bytes;
  console.log('  · первый слайд через ' + t + ' мс, скачано ' + (atFirst / 1048576).toFixed(1) + ' из ' + (BIG.length / 1048576).toFixed(1) + ' МБ; весь файл качался бы ' + Math.round(60 + BIG.length / 1048576 * 1000) + ' мс');
  ok('первый слайд на экране, когда скачано меньше половины файла', t > 0 && atFirst < BIG.length / 2, { мс: t, скачано: atFirst, файл: BIG.length });
  const full = 60 + BIG.length / 1048576 * 1000;
  ok('и раньше, чем скачался бы весь файл', t > 0 && t < full, { мс: t, весьФайлМс: Math.round(full) });
  ok('первым спрошен хвост файла — там оглавление PDF', !!S.reqs[0] && /bytes=\d+-$/.test(S.reqs[0].rg) && +/bytes=(\d+)/.exec(S.reqs[0].rg)[1] > BIG.length / 2, S.reqs[0]);
  /* Фоновая докачка — без нажатия «Скачать»: ждём, пока куски перестанут идти. */
  for (let i = 0, last = -1; i < 40 && S.bytes !== last; i++) { last = S.bytes; await page.waitForTimeout(600); }
  ok('остаток файла докачан в фоне сам — без дыр', union(S.cover) === BIG.length, { конец: union(S.cover), файл: BIG.length });
  ok('ни один кусок не скачан дважды', S.bytes === BIG.length, { скачано: S.bytes, файл: BIG.length });
  await page.waitForFunction(() => { const d = PRS_VIEW.deck; return d && d.doc; }, null, { timeout: 5000 });
  const dl = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), page.click('#content-cl .prs-dlb')]);
  const got = dl[0] ? fs.readFileSync(await dl[0].path()) : null;
  ok('«Скачать» отдаёт файл целиком — ровно тот, что в хранилище', !!got && got.length === BIG.length && Buffer.compare(got, BIG) === 0, got && got.length);
  ok('в разметке нет адреса хранилища', await page.evaluate(() => document.body.innerHTML.indexOf('signed.example') < 0));

  console.log('\n[B] повторное открытие');
  S.bytes = 0; S.reqs = [];
  await page.evaluate(() => { clNav('overview'); }); await page.waitForTimeout(100);
  await page.evaluate(() => { window.__t0 = performance.now(); PRS_VIEW.cl = null; clNav('board'); });
  const t2 = await firstSlide();
  await page.evaluate(async () => { const d = PRS_VIEW.deck; for (let k = 1; k <= d.n; k++) { d.go(k); await new Promise(r => setTimeout(r, 150)); }
    d.el.querySelector('.prs-tg').click(); await new Promise(r => setTimeout(r, 800)); });
  ok('тот же файл второй раз — без сети, даже пройдя все слайды и миниатюры', t2 > 0 && S.bytes === 0, { мс: t2, скачано: S.bytes });

  console.log('\n[C] когда по частям нельзя');
  await page.evaluate(() => { PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; });
  S.reqs = [];
  await OPEN(ROW({ id: 'big2', size_bytes: BIG.length + 5 * 1048576 }));
  ok('размер в базе больше файла (хвоста нет — 416) — открылся целиком', (await firstSlide()) > 0 && S.reqs.some(q => q.st === 416) && S.reqs.some(q => q.st === 200), S.reqs.map(q => q.st));
  await page.evaluate(() => { PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; });
  S.mode = 'full'; S.reqs = [];
  await OPEN(ROW({ id: 'big3' }));
  ok('хранилище не понимает Range — файл пришёл целиком и открыт', (await firstSlide()) > 0 && S.reqs.length === 1 && S.reqs[0].st === 200, S.reqs);
  S.mode = 'range';
  await page.evaluate(() => { PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; window.__signs = 0; window.__fresh = true; });
  S.reqs = []; S.served = 0; S.expireAfter = 2;
  await OPEN(ROW({ id: 'big4' }));
  const t4 = await firstSlide();
  await page.waitForTimeout(2500);
  const signs = await page.evaluate(() => window.__signs);
  ok('ссылка истекла посреди загрузки — подписана заново, файл открыт', t4 > 0 && signs >= 2 && S.reqs.some(q => q.st === 400), { t4, signs, st: S.reqs.map(q => q.st).slice(0, 6) });
  const dl4 = await Promise.all([page.waitForEvent('download', { timeout: 40000 }).catch(() => null), page.click('#content-cl .prs-dlb')]);
  const got4 = dl4[0] ? fs.readFileSync(await dl4[0].path()) : null;
  ok('и после новой подписи файл докачан целиком', !!got4 && Buffer.compare(got4, BIG) === 0, got4 && got4.length);
  S.expireAfter = 0; await page.evaluate(() => { window.__fresh = false; });

  console.log('\n[E] обрывы связи и неверный размер');
  await page.evaluate(() => { PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; });
  S.reqs = []; S.cover = []; S.dropAt = 0; S.drops = 4;              // начало файла не отдаётся 4 раза подряд
  await OPEN(ROW({ id: 'big5' }));
  const t5 = await firstSlide();
  ok('кусок оборвался 4 раза подряд — плеер дождался связи и показал слайд', t5 > 0 && S.drops === 0, { t5, обрывов: S.reqs.filter(q => q.st === 'abort').length });
  const dl5 = await Promise.all([page.waitForEvent('download', { timeout: 40000 }).catch(() => null), page.click('#content-cl .prs-dlb')]);
  const got5 = dl5[0] ? fs.readFileSync(await dl5[0].path()) : null;
  ok('и «Скачать» после обрывов отдаёт файл целиком', !!got5 && Buffer.compare(got5, BIG) === 0, got5 && got5.length);
  S.dropAt = -1;
  await page.evaluate(() => { PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; });
  await OPEN(ROW({ id: 'big6', size_bytes: BIG.length - 100000 }));
  const t6 = await firstSlide();
  const n6 = await page.evaluate(() => PRS_VIEW.deck && PRS_VIEW.deck.n);
  const dl6 = await Promise.all([page.waitForEvent('download', { timeout: 40000 }).catch(() => null), page.click('#content-cl .prs-dlb')]);
  const got6 = dl6[0] ? fs.readFileSync(await dl6[0].path()) : null;
  ok('в базе размер меньше настоящего — файл не обрезан: все 7 слайдов, «Скачать» отдаёт целый', t6 > 0 && n6 === 7 && !!got6 && Buffer.compare(got6, BIG) === 0, { t6, n6, got: got6 && got6.length });
  await page.evaluate(() => { PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; });
  S.reqs = [];
  await OPEN(ROW({ id: 'big7' }));
  await page.waitForTimeout(250);
  await page.evaluate(() => clNav('overview'));
  await page.waitForTimeout(400); const after = S.reqs.length; await page.waitForTimeout(2500);
  ok('плеер закрыли посреди загрузки — запросы к хранилищу прекратились', S.reqs.length - after <= 1, { до: after, после: S.reqs.length });

  console.log('\n[F] доступ и выход');
  await page.evaluate(() => { PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; window.__signs = 0; window.__signNet = 0; window.__signDeny = false; });
  S.reqs = []; S.served = 0; S.deny = 3;                                       // после первых кусков хранилище отказывает: 403
  await OPEN(ROW({ id: 'big8' }));
  await page.waitForFunction(() => /больше не открыт|не открыт/.test((document.querySelector('#content-cl .prs-note') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => { });
  await page.waitForTimeout(1500);
  const F1 = await page.evaluate(() => ({ note: (document.querySelector('#content-cl .prs-note') || {}).textContent || '', deck: !!PRS_VIEW.deck }));
  const n403 = S.reqs.filter(q => q.st === 403).length;
  ok('хранилище отказало посреди просмотра (403) — плеер убран, сказано почему, без повторов по кругу', /не открыт/.test(F1.note) && !F1.deck && n403 <= 3, { ...F1, n403 });
  S.deny = 0;
  await page.evaluate(() => { PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; window.__signs = 0; window.__signNet = 2; });
  S.reqs = [];
  await OPEN(ROW({ id: 'big9' }));
  const t9 = await firstSlide();
  ok('подпись ссылки дважды не дошла (нет связи) — это не отказ в доступе: файл открылся', t9 > 0, { t9, signs: await page.evaluate(() => window.__signs) });
  /* Файл был открыт, доступ закрыли, прошло больше 90 с — повторное открытие
     сверяет доступ новой подписью и из памяти не показывает. */
  await page.evaluate(() => { PRS_VIEW.parts['big9'].at = Date.now() - 100000; window.__signDeny = true; clNav('overview'); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { PRS_VIEW.cl = null; clNav('board'); });
  await page.waitForFunction(() => /не открыт/.test((document.querySelector('#content-cl .prs-note') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => { });
  const F3 = await page.evaluate(() => ({ note: (document.querySelector('#content-cl .prs-note') || {}).textContent || '', слайд: !!document.querySelector('#content-cl .prs-cv'), вПамяти: !!PRS_VIEW.parts['big9'] }));
  ok('доступ к файлу закрыли — из памяти вкладки он больше не показывается', /не открыт/.test(F3.note) && !F3.слайд && !F3.вПамяти, F3);
  await page.evaluate(() => { window.__signDeny = false; PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; });
  S.reqs = [];
  await OPEN(ROW({ id: 'big10' }));
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.tLogout = () => { }; logout(); });
  await page.waitForTimeout(300); const lo = S.reqs.length; await page.waitForTimeout(2500);
  const F4 = await page.evaluate(() => ({ части: Object.keys(PRS_VIEW.parts).length, копии: Object.keys(PRS_VIEW.cache).length, плеер: !!PRS_VIEW.deck }));
  ok('выход посреди загрузки — запросы к хранилищу прекратились, память вкладки пуста', S.reqs.length - lo <= 1 && F4.части === 0 && F4.копии === 0 && !F4.плеер, { до: lo, после: S.reqs.length, ...F4 });

  console.log('\n[D] маленький файл');
  await page.evaluate(() => { PRS_VIEW.parts = {}; PRS_VIEW.cache = {}; });
  S.reqs = [];
  await OPEN(ROW({ id: 'small', storage_path: 'AG/p1/strategy/small.pdf', size_bytes: SMALL.length }));
  ok('маленький файл — целиком одним запросом, как раньше', (await firstSlide()) > 0 && S.reqs.length === 1 && S.reqs[0].st === 200 && !S.reqs[0].rg, S.reqs);

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  process.exit(fail ? 1 : 0);
})();
