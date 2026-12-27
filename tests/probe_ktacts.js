/* probe_ktacts — Нусайба выполняет каждое своё дело до конца.
   Радость у карточки: 4,5 с улыбки, сердечки в 0, 1,5 и 3 с. Раньше перерисовка доски стирала улыбку через четверть секунды,
   взятая в руки карточка прогоняла её насовсем, а новая задача обрывала еду. Состояние смотрим каждые 50 мс.
   Данные — op_fake (t1, t2 — дела агентства); база рыбок — подмена. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const ST = { fish: 45, xp: 172, level: 3, look: { house: 'felt', food: 'dry', toy: 'ball', wear: 'none', coat: 'auto' }, freq: 'mid', got: 0, items: [], today: { closed: 1, wait: 1, cap: 5, news: 1, news_ok: false, feed: true, play: false, done: false, gift: false }, week: { n: 3, ready: false }, goal: { n: 4, target: 20 } };

(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async () => { const c = await b.newContext({ viewport: { width: 1800, height: 900 }, timezoneId: 'Asia/Tashkent' }), p = await c.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(900); await p.evaluate(setup, { projects: 3, tasks: 2, ops: 10 });
    await p.evaluate(st => { localStorage.clear(); window.__S = st; window.__rpc = []; SB.rpc = async (f, a) => { if (/^kitten/.test(f)) __rpc.push(a && a.p_kind || f); if (f === 'kitten_freq') __S.freq = a.p_freq; return { data: /^kitten/.test(f) ? JSON.parse(JSON.stringify(__S)) : null, error: null }; }; document.getElementById('page-login').classList.add('hidden'); }, ST);
    await p.evaluate(OP_FAKE, NOW); await p.evaluate(() => { OP.loaded = false; const me = window.ME; window.tMe = () => me; agNav('planner'); KT.home(); }); await p.waitForTimeout(1000); await p.evaluate(() => KT.told('sum'));
    /* новости о сроках в этой пробе ни к чему: задачи без сроков */
    await p.evaluate(() => { OP.tasks.forEach(t => { t.created_at = '2026-12-10T10:00:00Z'; t.due_date = null; t.review_started = null; }); __db.tasks.forEach(t => { t.due_date = null; }); KT.scan();
      window.W = ms => new Promise(r => setTimeout(r, ms)); window.__T = { glad: 0, sad: 0, hearts: 0, paws: 0, at: 0, visits: 0, head: 0 }; let up = 0; const t0 = performance.now(); let prev = t0;
      window.__iv = setInterval(() => { const n = performance.now(), d = n - prev; prev = n; const w = document.querySelector('.kt-peek'), c = w && w.querySelector('.win .kt-cat'); if (document.querySelector('.kt-kit:not(.away)[data-v="front"] .kt-cat.happy')) __T.head += d; if (!c) { up = 0; return; }
        const vis = c.getBoundingClientRect().top - w.querySelector('.win').getBoundingClientRect().top < 25, happy = c.classList.contains('happy'), paws = +getComputedStyle(w.querySelector('.kt-paws')).opacity > .3;
        if (vis && !up) { up = 1; __T.visits++; if (!__T.at) __T.at = n - t0; } if (vis) __T[happy ? 'glad' : 'sad'] += d; if (paws && !vis) __T.paws += d; }, 50);
      new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(e => { if (e.classList && e.classList.contains('kt-fx')) __T.hearts++; }))).observe(document.body, { childList: true, subtree: true }); });
    return p; };
  const T = p => p.evaluate(() => { const o = {}; Object.keys(__T).forEach(k => { o[k] = Math.round(__T[k]); }); return o; });

  console.log('[1] радость у карточки');
  let p = await open(); await p.evaluate(() => opMove('t1', 'c5', null)); await p.waitForTimeout(8500); let t = await T(p);
  ok('подошла к закрытой задаче быстрее, чем за 2,5 секунды', t.at > 0 && t.at < 2500, t);
  ok('радуется не меньше 4,4 секунды, три раза с сердечками (9), без улыбки не сидит', t.glad >= 4400 && t.hearts === 9 && t.sad < 120, t);
  ok('лапки без самой Нусайбы не торчат', t.paws < 120, t); await p.context().close();
  p = await open(); await p.evaluate(() => { opMove('t1', 'c5', null); [1500, 1900, 2600, 3200, 3800, 4600].forEach(x => setTimeout(() => opPaint(), x)); }); await p.waitForTimeout(8500); t = await T(p);
  ok('доску перерисовали шесть раз — улыбка и сердечки те же', t.glad >= 4400 && t.sad < 120 && t.hearts === 9 && t.visits === 1, t); await p.context().close();
  p = await open(); await p.evaluate(async () => { opMove('t1', 'c5', null); await W(2300); document.dispatchEvent(new Event('dragstart')); }); await p.waitForTimeout(12500); t = await T(p);
  ok('взяли другую карточку — уступила, вернулась и порадовалась полностью', t.visits === 2 && t.glad >= 4800, t); await p.context().close();
  p = await open(); await p.evaluate(async () => { opMove('t1', 'c5', null); await W(2300); const c = document.querySelector('.op-card[data-tid="t1"]').parentNode, h = c.innerHTML; c.innerHTML = ''; await W(200); c.innerHTML = h; }); await p.waitForTimeout(8000); t = await T(p);
  ok('колонку перерисовали в два приёма — не ушла', t.glad >= 4200, t); await p.context().close();

  console.log('\n[2] одно дело за раз');
  p = await open(); await p.evaluate(async () => { __S.today.feed = false; __rpc.length = 0; KT.start('feed'); await W(1500); opMove('t1', 'c5', null); }); await p.waitForTimeout(6000); const mid = await T(p);
  await p.waitForFunction(() => __T.glad >= 4400, null, { timeout: 25000 }).catch(() => {}); t = await T(p);
  ok('задачу закрыли, пока она ест, — сначала доела (засчитано), потом порадовалась полностью', mid.glad === 0 && t.glad >= 4400 && await p.evaluate(() => __rpc.includes('feed')), [mid, t]); await p.context().close();
  p = await open(); await p.evaluate(async () => { opMove('t1', 'c5', null); await W(2200); __S.level = 4; KT.home(); }); await p.waitForTimeout(3500); const g0 = await p.evaluate(() => !!document.querySelector('.kt-talk')); await p.waitForTimeout(4500); t = await T(p);
  ok('новый уровень пришёл во время радости — дорадовалась, потом сказала про уровень', t.glad >= 4400 && !g0 && await p.evaluate(() => /Новый уровень: 4/.test((document.querySelector('.kt-talk') || {}).textContent || '')), [t, g0]); await p.context().close();
  p = await open(); await p.evaluate(async () => { KT.start('feed'); await W(1200); document.querySelector('.kt-bowl').click(); await W(300); }); const f1 = await p.evaluate(() => document.querySelector('.kt-kit').dataset.v);
  await p.evaluate(() => KT.sync()); await p.waitForFunction(() => __rpc.filter(x => x === 'feed').length > 0, null, { timeout: 15000 }).catch(() => {});
  ok('повторный щелчок по миске еду не начинает заново', f1 === 'side' && await p.evaluate(() => __rpc.filter(x => x === 'feed').length) === 1); await p.context().close();

  console.log('\n[3] другие места');
  p = await open(); await p.evaluate(() => { PROJECTS.length = 0; PROJECTS.push({ id: 'pz', name: 'DTR SYSTEM', status: 'active' }); PROJECTS[0]._stages = []; window.tLoadProjectWork = async () => {}; PROJECTS[0]._tasks = ['k1', 'k2'].map(id => ({ id, project_id: PROJECTS[0].id, title: 'Ролик ' + id, status: 'active', assignee_id: 'u1', assignees: ['u1'], time_spent: 0, created_at: '2026-12-10T10:00:00Z' })); openProject(0); }); await p.waitForTimeout(600);
  await p.evaluate(() => { pdTab('kanban'); renderPd(); }); await p.waitForTimeout(700); await p.evaluate(() => { PROJECTS[0]._tasks[0].status = 'done'; PROJECTS[0]._tasks[0].completed_at = new Date().toISOString(); renderPd(); setTimeout(() => renderPd(), 2500); });
  await p.waitForTimeout(3300); const at = await p.evaluate(() => { const h = document.querySelector('.kt-hot'); return h ? h.dataset.tkid + '|' + !!h.closest('#ov-proj') : ''; }); await p.waitForTimeout(4500); t = await T(p);
  ok('закрыли на доске проекта — радуется там же, у этой карточки, и не ждёт, пока проект закроют', at === 'k1|true' && t.glad >= 4400 && t.sad < 120, [at, t]); await p.context().close();
  /* доска проекта: пять карточек, закрываем по номерам */
  const proj = async () => { const p = await open(); await p.evaluate(() => { PROJECTS.length = 0; PROJECTS.push({ id: 'pz', name: 'DTR SYSTEM', status: 'active', _stages: [] }); window.tLoadProjectWork = async () => {}; PROJECTS[0]._tasks = ['k0', 'k1', 'k2', 'k3', 'k4'].map(id => ({ id, project_id: 'pz', title: 'Ролик ' + id, status: 'active', assignee_id: 'u1', assignees: ['u1'], time_spent: 0, created_at: '2026-12-10T10:00:00Z' })); openProject(0); }); await p.waitForTimeout(600);
    await p.evaluate(() => { pdTab('kanban'); renderPd(); window.shut = ids => { PROJECTS[0]._tasks.forEach(t => { if (ids.includes(t.id)) { t.status = 'done'; t.completed_at = new Date().toISOString(); } }); renderPd(); }; }); await p.waitForTimeout(700); return p; };
  p = await proj(); await p.evaluate(async () => { shut(['k0']); await W(2600); document.querySelector('.pk-card[data-tkid="k4"]').classList.add('dragging'); document.dispatchEvent(new Event('dragstart')); await W(400); }); const y0 = await p.evaluate(() => document.querySelector('.pk-card[data-tkid="k4"]').getBoundingClientRect().top); await p.waitForTimeout(3500);
  const y1 = await p.evaluate(() => { const c = document.querySelector('.pk-card[data-tkid="k4"]'), r = [c.getBoundingClientRect().top, document.querySelectorAll('.kt-peek').length]; c.classList.remove('dragging'); return r; }); await p.waitForTimeout(7000); t = await T(p);
  ok('на доске проекта несут карточку — доска не двигается и Нусайба ждёт; опустили — порадовалась полностью', Math.abs(y1[0] - y0) < 1 && y1[1] === 0 && t.glad >= 4800, [y0, y1, t]); await p.context().close();
  p = await proj(); const y2 = await p.evaluate(async () => { const Y = () => document.querySelector('.pk-card[data-tkid="k4"]').offsetTop; shut(['k0']); await W(750); const a = Y(), c = document.querySelector('.pk-card[data-tkid="k4"]'); c.classList.add('dragging'); c.dispatchEvent(new Event('dragstart', { bubbles: true })); let m = 0; for (let i = 0; i < 30; i++) { await W(100); m = Math.max(m, Math.abs(Y() - a)); } document.querySelector('.pk-card[data-tkid="k4"]').classList.remove('dragging'); return m; }); await p.waitForTimeout(8000); t = await T(p);
  ok('карточку взяли, пока она только шла, — доска не сдвинулась; опустили — порадовалась', y2 < 1 && t.glad >= 4400, [y2, t]); await p.context().close();
  p = await proj(); await p.evaluate(async () => { shut(['k0']); await W(2600); __T.head = 0; document.getElementById('ov-proj').classList.remove('on'); }); await p.waitForTimeout(8500); t = await T(p);
  ok('проект закрыли посреди радости — порадовалась на виду заново и полностью', t.head >= 4400, t); await p.context().close();
  p = await open(); await p.evaluate(async () => { opMove('t1', 'c5', null); await W(2400); const o = document.createElement('div'); o.className = 'ov on'; o.id = 'zz'; document.body.append(o); await W(5000); __T.glad = 0; o.remove(); }); await p.waitForTimeout(8500); t = await T(p);
  ok('поверх открыли окно — радость под ним не засчитана, закрыли — порадовалась полностью', t.glad >= 4400, t); await p.context().close();
  p = await proj(); await p.evaluate(async () => { __S.level = 4; KT.home(); await W(1500); }); const g1 = await p.evaluate(() => !!document.querySelector('.kt-talk')); await p.evaluate(() => document.getElementById('ov-proj').classList.remove('on')); const g2 = await p.waitForFunction(() => /Новый уровень: 4/.test((document.querySelector('.kt-talk') || {}).textContent || ''), null, { timeout: 9000 }).then(() => true, () => false);
  ok('новый уровень при открытом проекте — говорит, когда его закроют', !g1 && g2, [g1, g2]); await p.context().close();
  p = await proj(); await p.evaluate(() => shut(['k0', 'k1', 'k2'])); await p.waitForTimeout(3500); const pack = await p.evaluate(() => { const h = document.querySelector('.kt-hot'); return h ? h.textContent : ''; }); await p.waitForTimeout(4000); t = await T(p);
  ok('в проекте закрыли три разом — одна реплика у карточки, а не под окном', /Закрыто сразу 3 задачи!/.test(pack) && t.glad >= 4400, [pack.slice(0, 80), t]); await p.context().close();
  p = await proj(); await p.evaluate(async () => { document.querySelector('#kt-btn').click(); const b = document.querySelector('#kt-pan [data-f="off"]') || (document.querySelector('#kt-pan [data-cog]').click(), document.querySelector('#kt-pan [data-f="off"]')); b.click(); KT.panel(null); __T.head = 0; shut(['k0']); await W(4000); }); const h0 = (await T(p)).head;
  await p.evaluate(() => { document.getElementById('ov-proj').classList.remove('on'); }); await p.waitForTimeout(7000); t = await T(p);
  ok('«Сидит дома» и открыт проект — ждёт, пока его закроют, и радуется на виду', h0 < 200 && t.head >= 4400, [h0, t]); await p.context().close();
  p = await open(); await p.evaluate(async () => { KT.start('feed'); await W(1500); agNav('kb'); }); await p.waitForFunction(() => __rpc.includes('feed'), null, { timeout: 15000 }).catch(() => {});
  ok('ушли в другой раздел, пока она ест, — доела, засчитано', await p.evaluate(() => __rpc.includes('feed'))); await p.context().close();
  p = await open(); await p.evaluate(async () => { opMove('t1', 'c5', null); await W(2500); Object.defineProperty(document, 'hidden', { get: () => window.__hid, configurable: true }); window.__hid = true; await W(12000); window.__hid = false; }); await p.waitForTimeout(8000); t = await T(p);
  ok('вкладку сворачивали посреди радости — дорадовалась один раз, без повтора', t.visits === 1 && t.hearts === 9, t); await p.context().close();
  p = await open(); await p.evaluate(async () => { opMove('t1', 'c5', null); await W(100); agNav('kb'); }); await p.waitForTimeout(7500); t = await T(p);
  ok('ушли в другой раздел — порадовалась в шапке не меньше 4,4 секунды', t.head >= 4400, t); await p.context().close();
  p = await open(); await p.evaluate(async () => { document.querySelectorAll('.op-lane').length; OP.tasks = OP.tasks.filter(x => x.board_column_id !== 'c4'); opPaint(); await W(200); const l = [...document.querySelectorAll('.op-lane-b')].find(x => x.querySelector('.op-empty')); KT.start('nap', l); }); await p.waitForTimeout(2500);
  const n1 = await p.evaluate(() => document.querySelectorAll('.kt-nap').length); await p.evaluate(() => opPaint()); await p.waitForTimeout(300); const n2 = await p.evaluate(() => document.querySelectorAll('.kt-nap').length);
  ok('спит в пустой колонке — перерисовка доски её не будит', n1 === 1 && n2 === 1, [n1, n2]);
  await p.evaluate(async () => { const t = OP.tasks.find(x => x.id === 't1'), c = t.board_column_id; t.board_column_id = 'c4'; opPaint(); await W(5500); t.board_column_id = c; opPaint(); await W(600); });
  ok('в колонку положили задачу — ушла домой; убрали — второй котёнок там не появляется', await p.evaluate(() => document.querySelectorAll('.kt-nap').length === 0 && !document.querySelector('.kt-kit').classList.contains('away'))); await p.context().close();
  ok('ошибок на странице нет', errs.length === 0, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
