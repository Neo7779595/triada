/* Аудит темы всего кабинета — инструмент, не проба (в ./tests/run.sh не входит).
   Открывает кабинет владельца с агентством в памяти (tests/_fake_agency.js),
   обходит каждый раздел, карточку проекта и окно часов в выбранной теме и
   печатает, где текст нечитаем, где фон не посчитать и где в светлой теме
   остались тёмные острова (tests/theme/contrast.js).
   Наружу ничего не уходит: все запросы не к 127.0.0.1 обрываются.

   Запуск (статика должна быть поднята):
     python3 -m http.server 8899 &
     node tests/theme/audit.js 8899 light          — светлая тема, сводка по экранам
     node tests/theme/audit.js 8899 light --full   — с перечнем мест
     node tests/theme/audit.js 8899 dark           — то же в тёмной (для сравнения)
   Полный отчёт пишется в /tmp/theme-audit-<тема>.json. */
const fs = require('fs');
const { chromium } = require('../node_modules/playwright');
const { setup } = require('../_fake_agency');
const { auditDom } = require('./contrast');
const PORT = process.argv[2] || '8899', THEME = process.argv[3] === 'dark' ? 'dark' : 'light', FULL = process.argv.includes('--full');

(async () => {
  const b = await chromium.launch();
  const R = { theme: THEME, screens: {} };
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 2000 } });
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    await page.goto(`http://127.0.0.1:${PORT}/index.html?theme=${THEME}`, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    R.screens['вход'] = await page.evaluate(auditDom, {});
    await page.evaluate(setup, { projects: 6, tasks: 2, ops: 120 });
    await page.evaluate(() => { document.getElementById('page-login').classList.add('hidden'); return window.tLoadAll('agency_owner'); });   /* как при входе: экран входа уходит */
    await page.waitForTimeout(500);
    const mods = await page.evaluate(() => Object.keys(AG_MODULES));
    for (const m of mods) {
      const err = await page.evaluate((m) => { try { agNav(m); return null; } catch (e) { return String(e).slice(0, 120); } }, m);
      await page.waitForTimeout(900);
      R.screens['раздел ' + m] = err ? { err } : await page.evaluate(auditDom, {});
    }
    await page.evaluate(() => agNav('projects')); await page.waitForTimeout(600);
    const pj = await page.evaluate(() => { try { openProject(0); return null; } catch (e) { return String(e).slice(0, 120); } });
    await page.waitForTimeout(900);
    R.screens['карточка проекта'] = pj ? { err: pj } : await page.evaluate(auditDom, {});
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    const ck = await page.evaluate(() => { try { _clk3Open(); return null; } catch (e) { return String(e).slice(0, 120); } });
    await page.waitForTimeout(900);
    R.screens['окно часов'] = ck ? { err: ck } : await page.evaluate(auditDom, {});
    R.errs = errs.slice(0, 8);
  } finally { await b.close(); }
  fs.writeFileSync(`/tmp/theme-audit-${THEME}.json`, JSON.stringify(R, null, 1));
  let T = 0, U = 0, I = 0;
  console.log(`Тема: ${THEME}\nЭкран                        нечитаемо  глазами  тёмных островов`);
  for (const [k, v] of Object.entries(R.screens)) {
    if (v.err) { console.log(k.padEnd(28) + '  ошибка: ' + v.err); continue; }
    T += v.text.length; U += v.unsure.length; I += v.islands.length;
    console.log(k.padEnd(28) + String(v.text.length).padStart(10) + String(v.unsure.length).padStart(9) + String(v.islands.length).padStart(17));
    if (FULL) { for (const x of v.text) console.log('    ✗ ' + x.ratio + ' (' + x.need + ')  ' + x.fg + ' на ' + x.bg + '  ' + x.el + '  «' + x.text + '»');
      for (const x of v.islands) console.log('    ■ ' + x.bg + ' ' + x.size + '  ' + x.el); }
  }
  console.log(`Итого: нечитаемо ${T}, проверить глазами ${U}, тёмных островов ${I}` + (R.errs.length ? '\nОшибки страницы: ' + JSON.stringify(R.errs) : ''));
})();
