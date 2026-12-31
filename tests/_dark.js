/* Подключает run.sh: node -r ./_dark.js probe_x.js.
   С 31.12.2026 без выбора включается «Стекло», а пробы писались под тёмную тему. Поэтому каждая страница пробы
   открывается так, будто человек выбрал тёмную. Что стоит без выбора — проверяет probe_agglass, раздел [Т]:
   он этот выбор снимает сам. */
const { chromium } = require('playwright');
const launch = chromium.launch;
chromium.launch = async function (...a) {
  const b = await launch.apply(this, a), make = b.newContext;
  b.newContext = async function (...o) {
    const c = await make.apply(this, o);
    await c.addInitScript(() => { try { if (!localStorage.getItem('dt-theme')) localStorage.setItem('dt-theme', 'dark'); } catch (_) { } });
    return c;
  };
  return b;
};
