/* probe_ktpanel — панель Нусайбы: новости без повторов, уход за день, маркет с примерочной.

   Проверяется то, что обещано: об одной просрочке говорится один раз; скрыто только то, что уже названо точнее;
   примерка держится, пока открыт Маркет, и ничего не стоит; купить можно прямо из примерочной; карточки не слипаются,
   кнопки в ряду на одной линии, ничего не вылезает ни на компьютере, ни на телефоне.
   Подменяется только дверь наружу: SB.rpc('kitten_…') и готовые списки сроков и циклов. */
const { chromium } = require('playwright');
const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const STATE = { fish: 93, xp: 22, level: 2, look: { house: 'felt', food: 'dry', toy: 'ball', wear: 'none', coat: 'auto' }, freq: 'off', got: 0, items: ['yurt', 'milk'],
  today: { closed: 2, wait: 2, cap: 5, news: 1, news_ok: false, feed: true, play: false, done: false, gift: false }, week: { n: 3, ready: false }, goal: { n: 4, target: 20 } };

(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (w, h) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, timezoneId: 'Asia/Tashkent' }), p = await c.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000);
    await p.evaluate(setup, { projects: 3, tasks: 2, ops: 10 });
    await p.evaluate(st => { localStorage.clear(); window.__S = st; window.__rpc = [];
      SB.rpc = async (f, a) => { if (!/^kitten_/.test(f)) return { data: null, error: null }; __rpc.push([f, a || {}]); const S = __S;
        if (f === 'kitten_buy') { S.fish -= 90; S.items.push(a.p_item); S.look.wear = a.p_item; } return { data: JSON.parse(JSON.stringify(S)), error: null }; };
      document.getElementById('page-login').classList.add('hidden');
      /* первый проект просрочен: его этап s1 — и в Дедлайнах, и среди застрявших */
      const day = n => new Date(Date.now() + 5 * 36e5 - n * 864e5).toISOString().slice(0, 10);
      PROJECTS = ['DTR SYSTEM', 'DeTroyd Smart', 'DeTroyd System'].map((name, i) => ({ id: 'kp' + i, name, status: 'active', _overdue: i === 0, _overdueStages: i ? 0 : 1, _overdueTasks: 0, _lastActDays: 0, finance: null, _stages: [], stages: [] }));
      window.__dl = [{ _id: 's1', type: 'stage', status: 'active', pid: PROJECTS[0].id, project: 'DTR SYSTEM', stage: 'Отчётность <b>', due: day(3), bucket: 'overdue' }];
      window.dlSyncBuckets = () => __dl; CYCLES.agingRows = [{ pid: PROJECTS[0].id, sid: 's1', client: 'DTR SYSTEM', stage: 'Отчётность <b>' }, { pid: PROJECTS[1].id, sid: 's2', client: 'DeTroyd Smart', stage: 'Бриф' }];
      if (typeof OP !== 'undefined') OP.loaded = false; return KT.home(); }, JSON.parse(JSON.stringify(STATE)));
    await p.evaluate(() => KT.panel('news')); await p.waitForTimeout(500); return p;
  };
  const p = await open(1440, 900);
  const ids = () => p.evaluate(() => { KT.scan(); return KT.live().map(n => n.id).filter(i => /^(dl|pover|cyc|ov):/.test(i)).map(i => i.replace(/^ov:.*/, 'ov')); });

  console.log('[1] новости');
  const A = await ids();
  ok('этап просрочен — одна новость о нём, а не четыре: проект, сводка и «застрял» о том же не повторяют; чужой застрявший s2 остаётся', A.join() === 'dl:s1,cyc:s2', A);
  ok('число на вкладке — столько же, сколько карточек', await p.evaluate(() => { const n = document.querySelectorAll('#kt-pan .kt-nc').length; return n > 0 && document.querySelector('#kt-pan [data-t=news]').dataset.b === String(n); }));
  const A2 = await p.evaluate(() => { PROJECTS[0]._overdueStages = 1; PROJECTS[0]._overdueTasks = 1; KT.scan(); const a = KT.live().some(n => /^pover:kp0/.test(n.id)); PROJECTS[0]._overdueTasks = 0; KT.scan(); return [a, KT.live().some(n => /^pover:kp0/.test(n.id))]; });
  const A3 = await p.evaluate(() => { __dl[0].bucket = 'today'; KT.scan(); const l = KT.live().map(n => n.id); __dl[0].bucket = 'overdue'; KT.scan(); return l.includes('cyc:s1'); });
  ok('срок этапа сегодня, а идёт он дольше обычного — это разные новости, видны обе', A3);
  ok('в проекте просрочены этап и чужая задача, а назван только этап — новость о проекте остаётся; просрочен один этап — лишняя', A2.join() === 'true,false', A2);
  await p.evaluate(() => { KT.panel(null); KT.panel('news'); });
  const N = await p.evaluate(() => { const c = document.querySelector('[data-nid="dl:s1"]'); return [c.querySelector('b').textContent, c.querySelector('em').textContent, c.querySelector('small').textContent]; });
  ok('карточка: название этапа, проект, «просрочен на 3 дня»; название экранировано', N.join('|') === 'Отчётность <b>|DTR SYSTEM|DTR SYSTEMЭтап просрочен на 3 дня', N);
  await p.click('[data-lt="dl:s1"]'); await p.waitForTimeout(500); const B = await ids();
  ok('этап отложили до завтра — общие слова о той же просрочке вместо него не появляются', B.join() === 'cyc:s2', B);
  const C = await p.evaluate(() => { PROJECTS[1]._overdue = true; KT.scan(); const a = KT.live().map(n => n.id); PROJECTS[2]._overdue = true; KT.scan(); const z = KT.live().map(n => n.id); return [a.filter(i => /^pover/.test(i)).length, a.some(i => /^ov:/.test(i)), z.filter(i => /^pover/.test(i)).length, z.some(i => /^ov:/.test(i))]; });
  ok('просрочен и второй проект, а срок по имени не назван — о нём говорится; от трёх проектов возвращается сводка', C.join() === '1,false,2,true', C);
  await p.evaluate(() => { KT.panel(null); KT.panel('news'); }); await p.mouse.move(5, 5); await p.waitForTimeout(500);
  const G = await p.evaluate(() => { const c = [...document.querySelectorAll('#kt-pan .kt-nc')]; return c.slice(1).filter((x, i) => c[i].nextElementSibling === x).map((x, i) => Math.round(x.getBoundingClientRect().top - x.previousElementSibling.getBoundingClientRect().bottom)); });
  ok('карточки новостей не слипаются: между соседними 8 px', G.length > 0 && G.every(v => v === 8), G);

  console.log('[2] уход за день');
  const K = await p.evaluate(() => [...document.querySelectorAll('#kt-pan .kt-care button')].map(e => e.querySelector('b').textContent + ':' + e.querySelector('small').textContent));
  ok('две плитки: сыта, скучает; подарка нет, пока он не готов', K.join() === 'Покормить:Сыта,Поиграть:Скучает', K);
  await p.evaluate(async () => { Object.assign(__S.today, { play: true, news_ok: true, done: true }); await KT.home(); }); await p.click('#kt-pan .kt-care .go'); await p.waitForTimeout(200);
  ok('все три сделаны — плитка «Забрать» забирает подарок одним вызовом', await p.evaluate(() => __rpc.filter(r => r[0] === 'kitten_claim' && r[1].p_kind === 'gift').length === 1));

  console.log('[3] маркет');
  await p.click('#kt-pan [data-t=shop]'); await p.waitForTimeout(400);
  const M = await p.evaluate(() => { const g = [...document.querySelectorAll('#kt-pan .kt-g>div')], y = g.slice(0, 6).map(e => Math.round(e.querySelector('.kt-pr').getBoundingClientRect().bottom)); return { row: new Set(g.slice(0, 3).map(e => Math.round(e.getBoundingClientRect().top))).size, y, price: g.map(e => +e.querySelector('.kt-pr').textContent || 0).filter(Boolean), n: document.querySelector('#kt-pan .kt-gh span').textContent }; });
  ok('витрина по три в ряд, кнопки в ряду на одной линии', M.row === 1 && M.y[0] === M.y[1] && M.y[1] === M.y[2] && M.y[3] === M.y[4] && M.y[4] === M.y[5], M.y);
  ok('товары — от дешёвых к дорогим; домиков есть 2 из 9', M.price.length > 3 && M.price.every((v, i, a) => !i || a[i - 1] <= v) && M.n === '2 из 9', M);
  await p.evaluate(() => { __rpc.length = 0; }); await p.click('#kt-pan [data-try=tipi]'); await p.waitForTimeout(200);
  const T = await p.evaluate(() => [document.querySelector('.kt-try b').textContent, document.querySelector('.kt-try em').textContent, document.querySelector('.kt-try .kt-pr').disabled, __rpc.length]);
  ok('примерили вигвам за 120 при 93 рыбках: «Не хватает 27», купить нельзя, в базу ничего не ушло', T.join() === 'Вигвам,Не хватает 27,true,0', T);
  await p.waitForTimeout(7500);
  ok('примерка держится и через 7,5 секунды, пока открыт Маркет', await p.evaluate(() => document.querySelector('.kt-try b').textContent === 'Вигвам'));
  await p.evaluate(() => document.querySelector('[data-set="wear:doppi"]').click()); await p.waitForTimeout(200);
  ok('щелчок по вещи из набора открывает её раздел и надевает на Нусайбу в примерочной', await p.evaluate(() => document.querySelector('.kt-try b').textContent === 'Тюбетейка' && document.querySelector('#kt-pan [data-c=wear]').getAttribute('aria-pressed') === 'true' && !!document.querySelector('.kt-rm .kt-wear, .kt-rm .kt-head g[transform]')));
  await p.evaluate(() => { document.querySelector('.kt-try .kt-pr').click(); document.querySelector('#kt-pan [data-id=doppi]').click(); }); await p.waitForTimeout(400);
  const Y = await p.evaluate(() => [__rpc.filter(r => r[0] === 'kitten_buy').map(r => r[1].p_item).join(), document.querySelector('#kt-pan .fi').textContent, document.querySelector('#kt-pan [data-id=doppi]').textContent, [...document.querySelectorAll('.kt-sets .kt-sh span')][0].textContent]);
  ok('купили из примерочной и тут же нажали на витрине: один вызов, 93 − 90 = 3 рыбки, «Выбрано», в наборе «Кочевник» 3 из 4', Y.join() === 'doppi,3,Выбрано,3 из 4', Y);
  ok('после покупки фокус остался в панели, а не ушёл на страницу под ней', await p.evaluate(() => document.getElementById('kt-pan').contains(document.activeElement)));
  ok('пришёл свежий ответ базы — награды наборов своего цвета: песочный и золотой', await p.evaluate(async () => { await KT.home(); return [...document.querySelectorAll('.kt-rw .kt')].map(e => e.dataset.coat).join() === 'sand,gold'; }));
  await p.click('#kt-pan [data-try=bow]'); await p.click('#kt-pan [data-t=skills]'); await p.waitForTimeout(200);
  ok('ушли из Маркета — примерка снята: на ней купленная тюбетейка, а не бантик', await p.evaluate(() => { document.querySelector('#kt-pan [data-t=shop]').click(); return document.querySelector('.kt-try b').textContent === 'Нажмите на товар' && document.querySelector('#kt-pan [data-id=doppi]').textContent === 'Выбрано'; }));

  console.log('[4] ширина');
  for (const [w, h] of [[1440, 900], [390, 844], [360, 740]]) {
    const q = w === 1440 ? p : await open(w, h), bad = [];
    for (const t of ['news', 'shop', 'skills']) { await q.evaluate(t => { KT.panel(null); KT.panel(t); }, t); await q.waitForTimeout(450);
      bad.push(...await q.evaluate(t => { const P = document.getElementById('kt-pan'), o = []; const pb = P.querySelector('.kt-pb'); if (pb.scrollWidth > pb.clientWidth) o.push(t + ': прокрутка вбок');
        P.querySelectorAll('.kt-care b,.kt-care small,.kt-g b,.kt-g small,.kt-pr,.kt-sh b,.kt-sh span,.kt-sk b,.kt-sub,.kt-tabs button').forEach(e => { if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 1) o.push(t + ': ' + e.textContent); const c = e.closest('.kt-care button,.kt-g>div,.kt-card,.kt-sk'); if (c && e.getClientRects().length && e.getBoundingClientRect().right > c.getBoundingClientRect().right - 2) o.push(t + ' за край: ' + e.textContent); }); return o; }, t)); }
    ok(`ширина ${w}: ничего не обрезано и не вылезает`, !bad.length, bad.slice(0, 6));
  }
  /* слабый телефон: размытия нет, панель сплошная. В «Стекле» --bg-1 — плёнка, и сквозь панель читалась страница */
  { const q = await b.newPage({ viewport: { width: 393, height: 830 } }); q.on('pageerror', e => errs.push(String(e).slice(0, 160))); await q.goto('http://127.0.0.1:8897/index.html?demo=full', { waitUntil: 'domcontentloaded' });
    await q.waitForFunction(() => window.KT && KT.panel && typeof PROJECTS !== 'undefined' && PROJECTS.length > 5, null, { timeout: 30000 });
    const A = await q.evaluate(async () => { const o = []; for (const lite of [true, false]) for (const t of ['glass', 'dark', 'light']) { document.documentElement.classList.toggle('fx-lite', lite); thSet(t); KT.panel('news'); await new Promise(r => setTimeout(r, 420));
      const e = document.getElementById('kt-pan'), c = getComputedStyle(e), n = (c.backgroundColor.match(/[\d.]+/g) || []).map(Number), al = n.length > 3 ? n[3] : 1; if (!e.classList.contains('on') || ((lite || t === 'glass') && al < 1)) o.push([lite, t, c.backgroundColor, e.className]); KT.panel(null); } return o; });
    ok('слабый телефон и «Стекло»: сквозь панель страница не видна ни в одной теме', !A.length, A); await q.close(); }
  ok('ошибок в консоли нет', !errs.length, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
