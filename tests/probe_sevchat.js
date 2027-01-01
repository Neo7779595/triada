/* probe_sevchat — в окне брони у кнопки «Написать сотруднику» видна иконка (снимок владельца 29.12.2026: поля кнопок подвала сжимали её в ноль) */
const { chromium } = require('playwright'); let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 500) : '')); } };
(async () => {
  const b = await chromium.launch();
  await Promise.all([['glass', 1440, 900], ['light', 1440, 900], ['glass', 1024, 768]].map(async ([th, w, h]) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' }), p = await c.newPage(), n = th + ' ' + w; await p.addInitScript(t => localStorage.setItem('dt-theme', t), th); await p.goto('http://127.0.0.1:8897/index.html?demo=full', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof DM !== 'undefined' && DM.on && PROJECTS.length > 5, null, { timeout: 25000 });
    await p.evaluate(async () => { agNav('calendar'); await new Promise(r => setTimeout(r, 900)); schView('month'); }); await p.waitForSelector('.sched-mev', { timeout: 12000 }); await p.waitForTimeout(600); await p.locator('.sched-mev').first().click(); await p.waitForSelector('.sev-f .dm-b', { timeout: 8000 }); await p.waitForTimeout(500);
    const M = await p.evaluate(() => { const e = document.querySelector('.sev-f .dm-b'), s = e.querySelector('svg').getBoundingClientRect(), r = e.getBoundingClientRect(), d = document.querySelector('.sev-f .ed, .sev-f .del'), k = d && d.getBoundingClientRect(); return { icon: [Math.round(s.width), Math.round(s.height)], off: [Math.round(s.x + s.width / 2 - r.x - r.width / 2), Math.round(s.y + s.height / 2 - r.y - r.height / 2)], btn: [Math.round(r.width), Math.round(r.height)], next: k && Math.round(k.height) }; });
    ok(n + ': иконка видна и стоит по центру', M.icon[0] >= 15 && M.icon[1] >= 15 && Math.abs(M.off[0]) <= 1 && Math.abs(M.off[1]) <= 1, M); ok(n + ': кнопка квадратная, той же высоты, что соседние', M.btn[0] === M.btn[1] && (!M.next || M.btn[1] === M.next), M); await c.close();
  }));
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', String(e).slice(0, 600)); process.exit(2); });
