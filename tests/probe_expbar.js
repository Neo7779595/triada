/* probe_expbar — полоса подписки и ровная карточка проекта.
   Охраняет: полосу можно скрыть до завтра (и только для этого срока оплаты), завтра она вернётся, после льготных дней её не скрыть, а кабинет остаётся для просмотра,
   обычный сотрудник её не видит; у карточки проекта все три колонки кончаются на одной линии — с отчётом и без, со сроком контракта и без него. */
const { chromium } = require('playwright'); const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (w, phone) => { const p = await (await b.newContext({ viewport: { width: w, height: 900 }, timezoneId: 'Asia/Tashkent', reducedMotion: 'reduce' })).newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.clock.install({ time: new Date('2026-12-28T05:00:00Z') });
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000); await p.evaluate(setup, { projects: 0, tasks: 0, ops: 0 });
    await p.evaluate(ph => { document.getElementById('page-login').classList.add('hidden'); if (ph) document.body.classList.add('m-app'); window.me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => me; window.ME = me; window.LIVE = false; window.agIsPayViewer = () => true; window.agCanEditProject = () => true; window.__go = []; window.agRenewFlow = x => __go.push(x);
      window.bar = d => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(12, 0, 0, 0); me.agencyPaidUntil = x.toISOString(); _agBannerRender(); const e = document.querySelector('.sb-strip'); return e ? [e.querySelector('span').textContent, (e.querySelector('.sb-b') || {}).textContent || '', !!e.querySelector('.sb-x')] : []; }; }, phone); return p; };
  console.log('[1] полоса');
  let p = await open(1500); const A = await p.evaluate(() => [bar(8), bar(4), bar(3), bar(0), bar(-2)]);
  /* макет утверждён владельцем 02.01.2027: тревожим за 3 дня, одной строкой, без делений */
  ok('за 8 и за 4 дня молчит; за 3 — дата, сколько осталось и «Продлить 30 $»; в последний день и после — тоже видна', !A[0].length && !A[1].length && A[2].join('|') === 'Подписка заканчивается 31 декабря. Осталось 3 дня.|Продлить 30 $|true' && /последний день/.test(A[3][0]) && /закончилась 26 декабря\. Кабинет работает ещё 2 дня/.test(A[4][0]), A);
  await p.evaluate(() => bar(3)); await p.click('.sb-strip .sb-b'); await p.click('.sb-x');
  const H = await p.evaluate(() => { const o = [__go.length, !document.querySelector('.sb-strip'), !document.getElementById('ag-expiry-host')]; _agBannerRender(); o.push(!document.querySelector('.sb-strip')); return o; });
  ok('«Продлить» работает; крестик скрывает полосу, место возвращается, через полминуты она не вылезает снова', H.join() === '1,true,true,true', H);
  ok('другой срок оплаты — полоса снова есть', (await p.evaluate(() => bar(2))).length === 3);
  await p.evaluate(() => { bar(3); agExpHide(); }); await p.clock.setFixedTime(new Date('2026-12-29T05:00:00Z')); ok('завтра полоса вернулась', await p.evaluate(() => { _agBannerRender(); return /Осталось 2 дня/.test((document.querySelector('.sb-strip') || {}).textContent || ''); }));
  ok('льготные дни кончились: скрыть полосу нельзя, экран не заперт — смотреть можно', await p.evaluate(() => { bar(-5); agExpHide(); _agBannerRender(); return !!document.querySelector('.sb-strip') && !document.querySelector('.sb-x') && !document.getElementById('ag-ro-overlay'); }));
  ok('сотрудник без доступа к оплате полосы не видит', await p.evaluate(() => { window.agIsPayViewer = () => false; const r = bar(2); window.agIsPayViewer = () => true; return !r.length && !document.getElementById('ag-ro-overlay'); })); await p.context().close();
  p = await open(390, true); const F = await p.evaluate(() => { bar(3); const e = document.querySelector('.sb-strip').getBoundingClientRect(), h = document.getElementById('m-head').getBoundingClientRect(); return { under: e.top >= h.bottom, w: e.right <= innerWidth && e.left >= 0, btn: [...document.querySelectorAll('.sb-strip button')].every(x => x.offsetHeight >= 44) }; });
  ok('телефон: полоса под шапкой, не вылезает, кнопки крупные', F.under && F.w && F.btn, F); await p.context().close();

  console.log('[2] карточка проекта');
  for (const w of [1900, 1280, 1000]) { p = await open(w); const C = await p.evaluate(async () => { const P = (id, x) => Object.assign({ id, client_id: id, name: 'Проект ' + id, logo: 'П', cat: 'IT', svc: 'PROD', pct: 40, status: 'active', _stages: [], _tasks: [], _reports: [], _team: [], _pipeline: { done: 1, active: 1, wait: 5, total: 7 }, _taskAgg: { done: 0, total: 0 } }, x);
      PROJECTS = [P('a'), P('b', { _contract: { start: '2026-05-01', end: '2026-09-23' } }), P('c')]; window.PROJECTS = PROJECTS; _smmLbAll = [{ reportId: 'r1', proj: { id: 'c' }, m: { er: 8, total_reach: 1000, total_views: 2000, content_total: 9, subscribers_current: 500 } }]; agNav('projects'); await new Promise(r => setTimeout(r, 400)); _smmLbAll = [{ reportId: 'r1', proj: { id: 'c' }, m: { er: 8, total_reach: 1000, total_views: 2000, content_total: 9, subscribers_current: 500 } }]; paintProjList(); await new Promise(r => setTimeout(r, 400));
      return [...document.querySelectorAll('.pjh')].map(e => ({ no: !!e.querySelector('.pjh-smm-no'), btn: !!e.querySelector('.pjh-smm-add'), y: ['.pjh-id>:last-child', '.pjh-meta', '.pjh-right>:last-child'].map(q => Math.round(e.querySelector(q).getBoundingClientRect().bottom)) })); });
    ok('ширина ' + w + ': колонки кончаются на одной линии, заставка только у проектов без отчёта', C.length === 3 && C.filter(x => x.no && x.btn).length === 2 && C.every(x => Math.abs(x.y[0] - x.y[1]) <= 1 && (w < 1181 || Math.abs(x.y[1] - x.y[2]) <= 1)), C);
    if (w === 1900) { const G = await p.evaluate(() => { let o = null, t = null; window.openProject = i => { o = i; }; window.pdTab = x => { t = x; }; document.querySelector('.pjh-smm-add').click(); return [typeof o, t]; }); ok('«Открыть IG Отчёт» ведёт на вкладку отчёта этого проекта', G.join() === 'number,smm', G); } await p.context().close(); }
  console.log('[3] соседний переключатель стоит');
  for (const lang of ['ru', 'en', 'uz']) { const cx = await b.newContext({ viewport: { width: 1500, height: 900 } }); await cx.addInitScript(l => localStorage.setItem('triada-ag-lang', l), lang); p = await cx.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000); await p.evaluate(setup, { projects: 0, tasks: 0, ops: 0 });
    const M = await p.evaluate(async () => { const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }, wait = t => new Promise(r => setTimeout(r, t)); window.tMe = () => me; window.ME = me; window.LIVE = false; document.getElementById('page-login').classList.add('hidden'); PROJECTS = [{ id: 'a', client_id: 'a', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _reports: [], _prs: [] }]; window.PROJECTS = PROJECTS; openProject(0); pdTab('smm'); await wait(1200);
      /* смотрим после отрисовки кадра: то, что видит человек */
      const out = [], pos = () => { const a = document.querySelector('.prs-cl'), t = a && a.querySelector('.segm-thumb'), o = a && a.querySelector('.on'); if (!t || !o) return null; const r = t.getBoundingClientRect(), q = o.getBoundingClientRect(); return Math.round(Math.abs(r.left - q.left) + Math.abs(r.width - q.width)); };
      for (let i = 0; i < 2; i++) { document.querySelector('.prs-sub button:not(.on)').click(); for (let n = 0; n < 12; n++) { await new Promise(r => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); })); out.push(pos()); } await wait(500); } return out; });
    ok(lang + ': нажали слева — подсветка справа в каждом кадре точно на своей кнопке', M.length === 24 && M.every(x => x !== null && x <= 1), M); await cx.close(); }
  ok('ошибок страницы нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
