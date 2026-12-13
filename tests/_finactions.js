/* Снимает опись действий модуля «Финансы» в finactions_baseline.json с текущего кабинета.
   Запускать осознанно: опись снята с main до редизайна (13.12.2026) и охраняет одно —
   ни одна кнопка, ссылка, поле или переключатель не пропали из-за смены оформления.
   Пересобирать её можно, только когда действие убрано намеренно и это решил владелец;
   в коммите — что именно убрано и почему. Обход общий с probe_finactions.js: _finactions_lib.js. */
const { chromium } = require('playwright');
const fs = require('fs');
const { inventory } = require('./_finactions_lib');
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const inv = await inventory(page);
  fs.writeFileSync(__dirname + '/finactions_baseline.json', JSON.stringify(inv, null, 1) + '\n');
  const n = Object.values(inv).reduce((s, a) => s + a.length, 0);
  console.log('экранов и окон: ' + Object.keys(inv).length + ', действий всего: ' + n);
  await b.close();
})();
