/* probe_briefbar — конструктор брифа: панель «Добавить в конец» лежит поверх вопросов и не просвечивает
   (снимок владельца 29.12.2026: в теме «стекло» вопросы читались вперемешку с кнопками, под панелью — пустая полоса). */
const { chromium } = require('playwright'); let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 500) : '')); } };
(async () => {
  const b = await chromium.launch();
  await Promise.all(['glass', 'light', 'dark'].map(async th => {
    const c = await b.newContext({ viewport: { width: 1500, height: 850 }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.addInitScript(t => localStorage.setItem('dt-theme', t), th); await p.goto('http://127.0.0.1:8897/index.html?demo=full', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof DM !== 'undefined' && DM.on && PROJECTS.length > 5, null, { timeout: 25000 });
    await p.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)); agNav('projects'); await w(700); openProject(0); await w(1000); pdTab('brief'); }); await p.waitForSelector('.bf-addbar', { timeout: 12000 }); await p.waitForTimeout(700);
    const M = await p.evaluate(() => { const s = document.getElementById('bf-editor'), a = document.querySelector('.bf-addbar'); s.scrollTop = s.scrollHeight * .35; const c = getComputedStyle(a), x = document.createElement('canvas').getContext('2d'), al = v => { x.clearRect(0, 0, 1, 1); x.fillStyle = v; x.fillRect(0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data[3]; }, r = a.getBoundingClientRect(); return { solid: al(c.backgroundColor) === 255 || /linear-gradient/.test(c.backgroundImage), under: s.scrollHeight - s.clientHeight - s.scrollTop > 40, gap: Math.round(innerHeight - r.bottom), fits: s.scrollWidth <= s.clientWidth + 1 }; });
    ok(th + ': под панелью есть вопросы, и они сквозь неё не видны', M.under && M.solid, M); ok(th + ': панель у нижнего края, пустой полосы под ней нет', M.gap >= 8 && M.gap <= 24, M); ok(th + ': ошибок на странице нет', !errs.length && M.fits, errs); await c.close();
  }));
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', String(e).slice(0, 600)); process.exit(2); });
