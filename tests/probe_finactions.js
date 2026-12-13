/* probe_finactions — редизайн «Финансов» не теряет ни одного действия.

   Опись finactions_baseline.json снята с main до редизайна (13.12.2026, _finactions.js):
   на каждой вкладке за текущий и прошлый месяц, в распределённом месяце, без счетов и в каждом
   окне, которое оттуда открывается (два уровня вглубь), — все кнопки, ссылки, переключатели,
   фильтры и поля с тем, что они вызывают. Проба обходит кабинет тем же путём
   (_finactions_lib.js) и требует, чтобы каждое действие описи было на своём месте.
   Новые действия разрешены; пропавшее — красный, с названием экрана и действия. */
const { chromium } = require('playwright');
const base = require('./finactions_baseline.json');
const { inventory } = require('./_finactions_lib');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const live = await inventory(page);
  for (const key of Object.keys(base)) {
    const now = live[key];
    if (!now) { ok('экран «' + key + '» по-прежнему открывается', false); continue; }
    const lost = base[key].filter(s => now.indexOf(s) < 0);
    ok('«' + key + '»: на месте все ' + base[key].length + ' действий', lost.length === 0, lost);
  }
  ok('обход прошёл без ошибок на странице', errs.length === 0, errs.slice(0, 3));
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
