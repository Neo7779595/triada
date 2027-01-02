/* probe_pulse — пульс проекта у названия: рисунок по состоянию, причина по нажатию, точка идёт ровно по линии */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const setup = () => {
  window.__me = { id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me; window.toast = () => {}; localStorage.removeItem('triada_pin_AG_u1');
  const iso = n => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE');
  const P = (id, name, o) => Object.assign({ id, name, status: 'active', pct: 30, cat: '—', svc: '—', mrr: 0, cost: 0, lead_id: 'm1', _overdue: false,
    _overdueStages: 0, _overdueTasks: 0, _overdueAll: 0, _lastActDays: 1, _nextDue: null, createdAt: '2026-06-01', logo: name[0], logoUrl: null, _stages: [], _tasks: [] }, o || {});
  PROJECTS = [
    P('ok', 'Спокойный', { _nextDue: iso(12) }), P('free', 'Без сроков'),
    P('over', 'Просрочки', { _overdue: true, _overdueStages: 1, _overdueTasks: 2, _overdueAll: 3, _lastActDays: 20 }),
    P('stop', 'Тихий', { _lastActDays: 25 }), P('due', 'Скоро срок', { _nextDue: iso(1), pct: 20 }),
    P('soon', 'Почти сделан', { _nextDue: iso(1), pct: 90 }), P('mar', 'Маржа', { mrr: 1000000, cost: 900000 }),
    P('end', 'Завершённый', { status: 'done', pct: 100 }), P('hack', '<b id=zz>Взлом</b>'),
  ];
  TEAM = [{ _id: 'm1', name: 'Инженер', color: '#37E6C8' }]; window._teamRaw = { tasks: [] }; window._timeLogs = []; window.tLoadTeam = async () => {}; window._pjAggFallback = true; agFilter = 'all';
  window.__open = []; openProject = i => __open.push(PROJECTS[i].id); window.__due = []; pjqOpen = (id, v) => __due.push(id + ':' + v); window.__dm = []; dmOpen = id => __dm.push(id); dmOk = () => true;
  window.card = id => [...document.querySelectorAll('.pjh')].find(c => c.querySelector('.pjp').dataset.pjp === id);
  window.why = id => [...card(id).querySelectorAll('.pjp-t>*')].map(e => e.textContent);
};
(async () => {
  const b = await chromium.launch();
  const open = async o => { const page = await (await b.newContext(Object.assign({ viewport: { width: 1700, height: 950 } }, o))).newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e)));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200); await page.evaluate(setup);
    await page.evaluate(() => { renderProjects(); const c = document.getElementById('content-ag'); document.body.appendChild(c); c.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#0a0d0c;z-index:1;display:block;padding:12px'; const s = document.createElement('style'); s.textContent = '.pjh{content-visibility:visible!important}'; document.head.append(s); });
    await page.waitForTimeout(250); return page; };
  const p = await open();

  console.log('\n[A] состояние и слова');
  const k = await p.evaluate(() => Object.fromEntries(PROJECTS.map(x => [x.id, card(x.id).querySelector('.pjp').className.split(' ')[1]])));
  ok('у каждого проекта свой рисунок', k.ok === 'ok' && k.free === 'ok' && k.over === 'crit' && k.stop === 'stop' && k.due === 'warn' && k.soon === 'ok' && k.mar === 'warn' && k.end === 'done', k);
  ok('тусклой точки больше нет', await p.evaluate(() => !document.querySelector('.pjh-dot')));
  const w = await p.evaluate(() => ({ over: why('over'), stop: why('stop'), due: why('due'), mar: why('mar'), ok: why('ok'), free: why('free'), end: why('end') }));
  ok('просрочка: сколько этапов, задач и дней тишины', w.over.join('|') === 'Просрочено|Этапов: 1, задач: 2|Без движения, дней: 20', w.over);
  ok('тишина: сколько дней', w.stop.join() === 'Без движения, дней: 25', w.stop);
  ok('срок завтра и готовность', w.due.join('|') === 'Срок завтра|Готово: 20%', w.due);
  ok('маржа числом', w.mar.join() === 'Маржа проекта: 10%', w.mar);
  ok('в норме и завершён', w.ok[0] === 'В норме' && w.free[1] === 'Просрочек нет, ближайших сроков тоже' && w.end.join() === 'Завершён', w);
  ok('название с разметкой не исполняется', await p.evaluate(() => !document.getElementById('zz')));
  ok('без доступа к финансам про маржу ни слова', await p.evaluate(() => { const f = agCanViewRaw; agCanViewRaw = m => m !== 'finance' && f(m); const r = pjpWhy(PROJECTS.find(x => x.id === 'mar')); agCanViewRaw = f; return r.k === 'ok' && !r.L.join().includes('Марж'); }));

  console.log('\n[B] нажатия');
  await p.evaluate(() => card('over').querySelector('.pjp').click());
  ok('пульс открывает причину, а не проект', await p.evaluate(() => card('over').querySelector('.pjp-p').classList.contains('on') && !__open.length && card('over').querySelector('.pjp').getAttribute('aria-expanded') === 'true'));
  await p.evaluate(() => card('stop').querySelector('.pjp').click());
  ok('открыта только одна причина', await p.evaluate(() => document.querySelectorAll('.pjp-p.on').length === 1 && card('stop').querySelector('.pjp-p').classList.contains('on')));
  await p.evaluate(() => renderProjects()); await p.waitForTimeout(150);
  ok('после обновления списка причина остаётся открытой', await p.evaluate(() => card('stop').querySelector('.pjp-p').classList.contains('on')));
  await p.evaluate(() => { card('stop').querySelector('.pjp-go').click(); card('over').querySelector('.pjp-go').click(); card('ok').querySelector('.pjp-go').click(); card('due').querySelector('.pjh-name-b').click(); });
  const g = await p.evaluate(() => [__dm, __due, __open]);
  ok('тишина — написать менеджеру, просрочка — сроки, норма — проект', g[0].join() === 'm1' && g[1].join() === 'over:due' && g[2][0] === 'ok', g);
  ok('название по-прежнему открывает проект', g[2][1] === 'due' && g[2].length === 2, g[2]);
  await p.evaluate(() => card('stop').querySelector('.pjp').click());
  ok('второе нажатие закрывает', await p.evaluate(() => !document.querySelector('.pjp-p.on')));
  ok('ушедшему из команды писать не предлагаем', await p.evaluate(() => pjpWhy(Object.assign({}, PROJECTS.find(y => y.id === 'stop'), { lead_id: 'ушёл' })).b.a === 'open'));
  ok('всё сделано — так и сказано', await p.evaluate(() => pjpWhy(Object.assign({}, PROJECTS.find(y => y.id === 'free'), { _pipeline: { done: 3, total: 3 }, _taskAgg: { done: 2, total: 2 } })).L[1] === 'Все этапы и задачи готовы'));
  ok('новое действие в проекте сразу снимает «без движения»', await p.evaluate(async () => { const x = PROJECTS.find(y => y.id === 'stop'), h = window._sbHist, g = window._sbPageAll, s = window.SB; window.SB = s || {}; window._sbPageAll = async () => []; window._sbHist = async k => k === 'stage' ? [{ project_id: 'stop', changed_by: 'm1', new_status: 'done', created_at: new Date().toISOString() }] : []; try { await window.tLoadProjectAggregates(); return x._lastActDays === 0; } finally { window._sbHist = h; window._sbPageAll = g; window.SB = s; } }));
  ok('себе писать не предлагаем', await p.evaluate(() => { const x = Object.assign({}, PROJECTS.find(y => y.id === 'stop'), { lead_id: 'u1' }); return pjpWhy(x).b.a === 'open'; }));

  console.log('\n[C] движение');
  await p.evaluate(setup); await p.evaluate(() => renderProjects()); await p.waitForTimeout(150);      /* прошлая проверка пересчитала данные проектов */
  const m = await p.evaluate(() => ['ok', 'due', 'over', 'stop'].map(id => {
    const c = card(id).querySelector('.pjp'), box = c.querySelector('.pjp-in').getBoundingClientRect(), z = box.width / 84, path = c.querySelector('.pjp-in>svg path'), len = path.getTotalLength(), pts = [];
    for (let i = 0; i <= 1200; i++) { const q = path.getPointAtLength(len * i / 1200); pts.push([q.x, q.y]); }
    const A = c.getAnimations({ subtree: true }); let off = 0, lag = 0;
    for (let s = 1; s < 73; s += 3) { A.forEach(a => { a.pause(); a.currentTime = a.effect.getTiming().duration * s / 100; });
      const r = c.querySelector('.pjp-d').getBoundingClientRect(), x = (r.x + r.width / 2 - box.x) / z, y = (r.y + r.height / 2 - box.y) / z; off = Math.max(off, Math.min(...pts.map(q => Math.hypot(q[0] - x, q[1] - y))));
      lag = Math.max(lag, Math.abs((c.querySelector('.pjp-w').getBoundingClientRect().right - box.x) / z - x), Math.abs(c.querySelector('.pjp-w svg').getBoundingClientRect().x - box.x)); }
    const props = [...new Set(A.flatMap(a => a.effect.getKeyframes().flatMap(f => Object.keys(f))))].filter(q => !['offset', 'easing', 'composite', 'computedOffset'].includes(q)).sort().join();
    return { id, n: A.length, off: +off.toFixed(2), lag: +lag.toFixed(2), props, d: A[0].effect.getTiming().duration }; }));
  ok('точка идёт ровно по линии', m.every(x => x.n === 4 && x.off < 0.35), m);
  ok('яркий след не отстаёт и не съезжает', m.every(x => x.lag < 0.35), m);
  ok('двигаются только сдвиг и прозрачность', m.every(x => x.props === 'opacity,transform'), m);
  ok('чем срочнее, тем чаще', m[2].d < m[1].d && m[1].d < m[0].d && m[0].d < m[3].d, m.map(x => x.d));
  ok('завершённый стоит', await p.evaluate(() => getComputedStyle(card('end').querySelector('.pjp-d')).display === 'none'));
  ok('закрытая причина не занимает места', await p.evaluate(() => { const c = card('ok'), h = c.querySelector('.pjh-head').getBoundingClientRect(), g = c.querySelector('.pjh-mgrid').getBoundingClientRect(); return Math.abs(g.top - h.bottom - 14) < 1; }));
  ok('ошибок страницы нет', !p.errs.length, p.errs);

  console.log('\n[D] спокойный режим и телефон');
  const q = await open({ reducedMotion: 'reduce' });
  ok('при отключённых анимациях линия яркая и стоит', await q.evaluate(() => { const c = card('over').querySelector('.pjp'); return !c.getAnimations({ subtree: true }).length && getComputedStyle(c.querySelector('.pjp-in>svg')).opacity === '1' && getComputedStyle(c.querySelector('.pjp-w')).display === 'none'; }));
  const t = await open({ viewport: { width: 1100, height: 812 } });
  await t.evaluate(() => card('stop').querySelector('.pjp').click()); await t.waitForTimeout(350);
  const z = await t.evaluate(() => PROJECTS.map(x => { const c = card(x.id), n = c.querySelector('.pjh-name').getBoundingClientRect(), u = c.querySelector('.pjp').getBoundingClientRect(), T = c.querySelector('.pjh-name-t'); return { id: x.id, in: u.right <= n.right + 1, w: Math.round(u.width), h: Math.round(u.height), cut: T.scrollWidth > T.clientWidth + 1 }; }));
  ok('на узком экране название цело, пульс внутри', z.every(x => x.in && !x.cut && x.w >= 44 && x.h >= 40), z);
  ok('пульс не растягивает кнопку с названием: высота как у соседних', await t.evaluate(() => PROJECTS.every(x => { const c = card(x.id), h = c.querySelector('.pjh-name').getBoundingClientRect().height, n = c.querySelector('.pjh-pin').getBoundingClientRect().height, T = c.querySelector('.pjh-name-t'); return Math.abs(h - n) < 1 && (T.textContent.length > 12 || h < 46); })));
  const f = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  ok('на телефоне состояние написано словами', await f.evaluate(() => /просроч/i.test(document.getElementById('content-ag').innerText) && document.documentElement.scrollWidth <= innerWidth));
  ok('ошибок на других экранах нет', !t.errs.length && !q.errs.length && !f.errs.length, [t.errs, q.errs, f.errs]);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(1); });
