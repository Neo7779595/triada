/* probe_teamwin — окна «Команда проекта» и «Ответственные» стоят на месте, листается только список (просьба владельца 29.12.2026) */
const { chromium } = require('playwright'); let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 500) : '')); } };
(async () => {
  const b = await chromium.launch();
  await Promise.all([['glass', 1440, 900], ['light', 1366, 640], ['glass', 390, 844]].map(async ([th, w, h]) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' }), p = await c.newPage(), n = th + ' ' + w + '×' + h; await p.addInitScript(t => localStorage.setItem('dt-theme', t), th); await p.goto('http://127.0.0.1:8897/index.html?demo=full', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof DM !== 'undefined' && DM.on && TEAM.length > 5, null, { timeout: 25000 });
    const m = () => p.evaluate(() => { const o = document.getElementById('ov-npteam'), R = s => { const r = o.querySelector(s).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }, l = o.querySelector('.np-pick-list'), B = o.querySelector('.modal-b'), M = o.querySelector('.modal'); return { at: [R('.modal'), R('.modal-h'), R('.np-pick-q'), R('.modal-f')].join('|'), in: R('.modal')[0] >= 0 && R('.modal')[1] <= innerHeight, long: l.scrollHeight - l.clientHeight, top: l.scrollTop, still: B.scrollHeight <= B.clientHeight + 1 && M.scrollHeight <= M.clientHeight + 1, f: getComputedStyle(l).overflowY }; });
    for (const [t, open, list, find] of [['команда', 'npTeamPickerOpen', 'np-pick-list', '#np-pick-q'], ['ответственные', 'pjLeadsPickerOpen', 'pj-leads-list', '#pj-leads-q']]) {
      await p.evaluate(o => window[o] ? window[o]() : eval(o + '()'), open); await p.waitForFunction(() => { const M = document.querySelector('#ov-npteam .modal'); return M && getComputedStyle(M).transform.replace('matrix(1, 0, 0, 1, 0, 0)', 'none') === 'none'; }, null, { timeout: 5000 }); await p.waitForTimeout(150); const A = await m(); await p.evaluate(i => { document.getElementById(i).scrollTop = 1e4; }, list); const B = await m(); await p.fill(find, 'Ева'); await p.waitForTimeout(150); const C = await m();
      ok(n + ', ' + t + ': листается только список', A.in && A.still && A.f === 'auto' && A.long > 40 && B.top > 40 && B.at === A.at, { A, B }); ok(n + ', ' + t + ': поиск не меняет размер окна', C.at === A.at && C.still, { A, C });
    } await c.close();
  }));
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', String(e).slice(0, 600)); process.exit(2); });
