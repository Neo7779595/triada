/* probe_navcount — число проектов в меню кабинета агентства видно сразу, без захода в раздел «Проекты».

   Было: число ставил только сам раздел «Проекты». Кабинет открылся на «Планёрке» — вместо числа висела пустая
   заглушка, а в свёрнутом меню она ещё и сдвигала значок вбок.
   На бумаге: в базе 7 проектов, один завершён (done) → 7 − 1 = 6. Завершили второй → 5.
   Сотрудник с доступом «только свои»: участник 2 активных проектов → 2; пока состав команд не пришёл — заглушка, не 0 и не 6.
   Наружу ничего не уходит: база подменена, запросы не к 127.0.0.1 обрываются. */
const { chromium } = require('playwright');
const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await p.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
  await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'load' });
  await p.evaluate(setup, { projects: 7, tasks: 1, ops: 10 });
  const S = () => p.evaluate(() => { const e = document.getElementById('ag-proj-ct'); return { t: e.textContent, skel: e.classList.contains('skel') }; });
  /* раздел «Проекты» ни разу не рисуем: считаем его вызовы */
  await p.evaluate(() => { window.__T.projects[6].status = 'done'; window.__rp = 0; const o = renderProjects; renderProjects = function () { window.__rp++; return o.apply(this, arguments); };
    document.querySelectorAll('#app-ag .nav-i').forEach(i => i.classList.toggle('on', i.getAttribute('data-m') === 'planner')); document.getElementById('page-login').classList.add('hidden'); document.getElementById('app-ag').classList.add('on'); agNav('planner'); });
  const a = await S(); ok('до загрузки — заглушка, а не выдуманное число', a.skel && a.t === '', a);
  /* свёрнутое меню: заглушка не сдвигает значок */
  const X = await p.evaluate(async () => { const s = document.querySelector('#app-ag .side'); s.classList.add('side-compact'); await new Promise(r => setTimeout(r, 500)); const c = m => { const q = s.querySelector('.nav-i[data-m="' + m + '"] svg').getBoundingClientRect(); return Math.round(q.left + q.width / 2); }; const r = [c('planner'), c('projects')]; s.classList.remove('side-compact'); return r; });
  ok('в свёрнутом меню значок «Проекты» — ровно под соседним, пока число грузится', Math.abs(X[0] - X[1]) <= 1, X);
  await p.evaluate(() => window.tLoadAll('agency_owner')); await p.waitForTimeout(400);
  const c = await S(); ok('открыта «Планёрка», проекты пришли — в меню 6 (7 − 1 завершённый), раздел «Проекты» не открывали', c.t === '6' && !c.skel && await p.evaluate(() => window.__rp) === 0, [c, await p.evaluate(() => window.__rp)]);
  await p.evaluate(() => { window.__T.projects[5].status = 'done'; return window.tLoadAll('agency_owner'); }); await p.waitForTimeout(300);
  ok('коллега завершил проект — число сменилось на 5', (await S()).t === '5', await S());
  /* сбой сети при обновлении: число и список остаются, а не превращаются в 0 */
  const E = await p.evaluate(async () => { const o = SB.from; SB.from = t => t === 'projects' ? (() => { const q = {}; ['select', 'order', 'eq', 'in', 'neq', 'is', 'limit', 'range', 'gte', 'lte', 'or', 'not'].forEach(k => q[k] = () => q); q.then = (a, z) => Promise.resolve({ data: null, error: { message: 'сеть' } }).then(a, z); return q; })() : o.call(SB, t);
    try { await window.tLoadAll('agency_owner'); } catch (e) {} _sideRefreshBadges(); SB.from = o; return [document.getElementById('ag-proj-ct').textContent, PROJECTS.length]; });
  ok('обновление не прошло — в меню по-прежнему 5, все 7 проектов на месте', E.join() === '5,7', E);
  await p.evaluate(() => agNav('projects')); await p.waitForTimeout(400); ok('в самом разделе «Проекты» — то же число', (await S()).t === '5', await S());
  const M = await p.evaluate(() => { const me = { id: 'm77', role: 'member', agency_id: 'AG', permissions: { projects: { scope: 'assigned' } } }; window.tMe = () => me; const g = () => { const e = document.getElementById('ag-proj-ct'); return e.classList.contains('skel') ? 'skel' : e.textContent; };
    window._aggLoaded = 0; window._pmVisIds = null; sideProjCount(true); const x = g(); window._pmVisIds = new Set([PROJECTS[0].id, PROJECTS[1].id]); sideProjCount(); return [x, g()]; });
  ok('сотрудник «только свои»: пока не известно, какие его, — заглушка; потом 2, а не 5', M.join() === 'skel,2', M);
  await p.evaluate(() => { try { logout(); } catch (e) {} }); ok('вышли — чужое число не остаётся', (await S()).skel, await S());
  const N = await p.evaluate(() => { window.tMe = () => ({ id: 'm88', role: 'member', agency_id: 'AG', permissions: { projects: { scope: 'assigned' } } }); window._aggLoaded = 0; sideProjCount(true); return document.getElementById('ag-proj-ct').classList.contains('skel') && !window._pmVisIds; });
  ok('следом вошёл другой сотрудник — чужие проекты к нему не попадают: заглушка, пока не известны его', N);
  ok('страница без ошибок', !errs.length, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
