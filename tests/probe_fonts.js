/* probe_fonts — шрифты кабинета идут со своего сервера, а не от Google.

   Раньше главная таблица стилей начиналась с @import fonts.googleapis.com:
   первый кадр ждал соединения с Google, а вид зависел от того, что Google
   отдаст сегодня (в проверках на GitHub — настоящие шрифты, у разработчика
   без сети — запасные, и вёрстка расходилась). Теперь — те же семейства
   из /fonts/v1 с кэшем на год.
   Что здесь ломается:
   — страница снова идёт к Google за шрифтами;
   — файл из @font-face не лежит в /fonts/v1 (опечатка, переименование);
   — кириллица и латиница рисуются запасным шрифтом, а не Geist;
   — кэш файлов шрифтов пропал из vercel.json. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const ROOT = path.join(__dirname, '..');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const ext = [];
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => { ext.push(r.request().url()); return r.abort(); });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);

  console.log('[A] к Google за шрифтами не ходим');
  const g = ext.filter(u => /fonts\.(googleapis|gstatic)\.com/.test(u));
  ok('ни одного запроса к fonts.googleapis.com и fonts.gstatic.com', g.length === 0, g);

  console.log('\n[B] файлы на месте');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const urls = [...new Set([...html.matchAll(/url\((\/fonts\/v1\/[^)]+\.woff2)\)/g)].map(m => m[1]))];
  /* На бумаге: 5 семейств × 4 набора знаков (латиница, латиница+, кириллица, кириллица+) = 20. */
  ok('в @font-face 20 файлов: 5 семейств × 4 набора знаков', urls.length === 20, urls.length);
  const missing = urls.filter(u => !fs.existsSync(path.join(ROOT, u)));
  ok('все 20 лежат в репозитории', missing.length === 0, missing);
  const served = await page.evaluate(async (urls) => (await Promise.all(urls.map(u => fetch(u).then(r => r.status)))).filter(s => s !== 200).length, urls);
  ok('и отдаются сервером (200)', served === 0, served);
  const lic = ['geist', 'geist-mono', 'onest', 'unbounded', 'jetbrains-mono'].filter(f => !fs.existsSync(path.join(ROOT, 'fonts/v1/LICENSE-' + f + '.txt')));
  ok('рядом лицензии OFL всех пяти семейств', lic.length === 0, lic);

  console.log('\n[C] текст рисуется своими шрифтами');
  const C = await page.evaluate(() => ({
    ru: document.fonts.check('600 16px Geist', 'Агентство'), en: document.fonts.check('600 16px Geist', 'DETROYD'),
    mono: document.fonts.check('500 14px "Geist Mono"', '1 250 000'),
    used: performance.getEntriesByType('resource').map(e => e.name.replace(location.origin, '')).filter(n => /\/fonts\/v1\//.test(n)),
  }));
  ok('Geist для кириллицы и латиницы загружен', C.ru && C.en, C);
  ok('загружены именно наши файлы: кириллица и латиница Geist из /fonts/v1',
    C.used.includes('/fonts/v1/geist-cyrillic-wght-normal.woff2') && C.used.includes('/fonts/v1/geist-latin-wght-normal.woff2'), C.used);

  console.log('\n[E] толщины — как отдавал Google');
  /* Google объявлял каждую запрошенную толщину отдельно: Geist 300–800, Geist
     Mono и Onest 400–700, Unbounded 700–800, JetBrains Mono 400/500/700 — 19
     толщин. Промежуточная (650) рисуется ближайшей объявленной (700), а не
     как есть: иначе текст на ~1 % уже или шире и переносится по-другому. */
  const faces = [...html.matchAll(/@font-face\{font-family:'([^']+)';[^}]*font-weight:([^;]+);/g)].map(m => [m[1], m[2]]);
  ok('76 правил: 19 толщин × 4 набора знаков, у каждого одна толщина, а не диапазон', faces.length === 76 && faces.every(f => /^\d+$/.test(f[1])), faces.filter(f => !/^\d+$/.test(f[1])).slice(0, 3));
  await page.evaluate(() => Promise.all(['400', '500', '600', '650', '700', '750', '800', '900'].flatMap(w => [document.fonts.load(w + ' 20px Geist', 'Аа'), document.fonts.load(w + ' 20px "Geist Mono"', 'Аа')])));
  /* Моноширинный шрифт одной ширины при любой толщине — сравниваем «чернила»: сколько точек закрашено. */
  const SN = await page.evaluate(() => { const ink = (w, f) => { const cv = document.createElement('canvas'); cv.width = 900; cv.height = 70; const c = cv.getContext('2d');
      c.font = w + ' 40px ' + f; c.fillStyle = '#000'; c.fillText('Агентство 1 250 000', 4, 50); const d = c.getImageData(0, 0, 900, 70).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 127) n++; return n; };
    const m = (w, f) => { const c = document.createElement('canvas').getContext('2d'); c.font = w + ' 40px ' + f; return c.measureText('Агентство DETROYD 1 250 000').width.toFixed(2); };
    return { g650: m(650, 'Geist'), g700: m(700, 'Geist'), g900: m(900, 'Geist'), g800: m(800, 'Geist'), g400: m(400, 'Geist'), m800: ink(800, '"Geist Mono"'), m700: ink(700, '"Geist Mono"'), m500: ink(500, '"Geist Mono"'),
      nope: m(600, '__нет_такого__'), g600: m(600, 'Geist') }; });
  ok('Geist: 650 рисуется как 700, 900 — как 800', SN.g650 === SN.g700 && SN.g900 === SN.g800 && SN.g400 !== SN.g700, SN);
  ok('Geist Mono: 800 рисуется как 700 — столько же «чернил» (у моно запрошено до 700)', SN.m800 === SN.m700 && SN.m500 < SN.m700, SN);
  ok('Geist рисуется не запасным шрифтом: ширина другая', SN.g600 !== SN.nope, SN);

  console.log('\n[D] кэш');
  const vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const h = (vj.headers || []).find(x => x.source === '/fonts/v1/(.*)');
  const cc = h && (h.headers.find(x => x.key === 'Cache-Control') || {}).value;
  ok('vercel.json: /fonts/v1 — public, max-age=31536000, immutable', cc === 'public, max-age=31536000, immutable', cc);

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
