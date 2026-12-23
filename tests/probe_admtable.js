/* probe_admtable — в кабинете администратора таблицы не обрезаются, кнопки строки агентства всегда видны.

   Было: на экране уже ~1500 px таблица «Все агентства» шире своей рамки, а рамка (.card{overflow:hidden})
   обрезала столбец с кнопками «Открыть / Редактировать / Удалить» — удалить агентство было нечем.
   Подменяется только дверь наружу: клиент Supabase (window.SB).

   На бумаге, экран 1280×800, обычный режим и полный экран:
   в «Агентствах» 3 строки → 3 кнопки «Удалить», каждая целиком внутри рамки таблицы и сверху (не под чем-то) —
   без прокрутки; во всех пяти разделах таблица шире рамки только там, где рамку можно прокрутить по горизонтали. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const q = () => { const api = { select() { return api; }, eq() { return api; }, in() { return api; }, gte() { return api; }, order() { return api; }, limit() { return api; }, or() { return api; }, lt() { return api; }, gt() { return api; },
      maybeSingle() { return api; }, single() { return api; }, then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: async () => ({ data: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, functions: { invoke: async () => ({}) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.PLATFORM_SETTINGS = { pay_card: '8600 1234 5678 9012' };
    TARIFFS.length = 0; [['STARTER', 159000], ['CORE', 249000], ['EMPIRE', 749000]].forEach(([n, p], i) => TARIFFS.push(buFillQuarter({ key: 'dtr_' + n.toLowerCase(), name: 'DTR ' + n, price: p, price_usd: 20, per: 'мес', sort: i, pop: false, limits: { projects: 5 }, feats: [[1, 'Все модули']] })));
    AGENCIES.length = 0;
    [['DeTroyd Smart', 'dtr_starter', 'active', false], ['DTR SYSTEM', 'dtr_core', 'suspended', false], ['DeTroyd System', 'dtr_empire', 'active', true]].forEach(([name, plan, status, own], i) =>
      AGENCIES.push({ id: 'a' + i, name, slug: 'detroyd-' + i, plan, status, isOwn: own, mrr: 0, vertical: 'SMM и контент', accent: '#37E6C8', owner: 'Нур-Ислам', employees: 6, clients: 2, projects: 4, modules: {}, active: 'сегодня', lastSeenTs: Date.now() }));
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  });


  for (const fs of [false, true]) {
    const tag = fs ? 'полный экран' : 'обычный режим';
    const R = await page.evaluate(async (fs) => {
      document.getElementById('app').classList.toggle('gx-fs', fs);
      const clipped = [];
      for (const m of ['pulse', 'agencies', 'payments', 'tariffs', 'settings']) {
        await window.genNav(m); await new Promise(r => setTimeout(r, 400));
        document.querySelectorAll('#content table').forEach(t => {
          let p = t.parentElement;
          while (p && p.id !== 'content') {
            const cs = getComputedStyle(p);
            if (cs.overflowX !== 'visible') {
              if (t.getBoundingClientRect().width > p.clientWidth + 1 && !/auto|scroll/.test(cs.overflowX)) clipped.push(m + ': ' + Math.round(t.getBoundingClientRect().width) + ' > ' + p.clientWidth);
              break;
            }
            p = p.parentElement;
          }
        });
      }
      await window.genNav('agencies'); await new Promise(r => setTimeout(r, 400));
      const card = document.querySelector('#content table').closest('.card').getBoundingClientRect();
      const btns = [...document.querySelectorAll('#content table .act.del')].map(b => {
        const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { inside: r.left >= card.left && r.right <= card.right, onTop: !!(top && top.closest('.act.del') === b) };
      });
      return { clipped, n: btns.length, shown: btns.filter(x => x.inside && x.onTop).length };
    }, fs);
    console.log('[' + tag + ']');
    ok(tag + ': у каждого из 3 агентств кнопка «Удалить» видна без прокрутки', R.n === 3 && R.shown === 3, R);
    ok(tag + ': ни одна таблица не обрезана — шире рамки только там, где рамка прокручивается', R.clipped.length === 0, R.clipped);
  }
  /* Новый вид: кнопки лежат на том же стекле, что и строка, — без закрашенной подложки. Без неё таблица обязана поместиться целиком:
     лишней ширины 0 px на каждом экране, даже с длинными названием, адресом и тарифом без пробелов; короткое слово («DeTroyd») посреди не рвётся; 9 агентств → 9 кнопок «Удалить» внутри рамки. */
  console.log('[новый вид]');
  for (const theme of ['dark', 'light']) {
    const p2 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p2.on('pageerror', e => errs.push(String(e)));
    await p2.goto('http://127.0.0.1:8897/index.html?theme=' + theme, { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(1000);
    await p2.evaluate(require('./_fake_admin.js').ADMIN_FAKE); await p2.waitForTimeout(500);
    const bad = [];
    for (const w of [1024, 1281, 1300, 1366, 1381, 1439, 1440, 1536, 1920]) {
      await p2.setViewportSize({ width: w, height: 900 });
      const r = await p2.evaluate(async () => {
        AGENCIES[1].name = 'DETROYD SYSTEM GROUP'; AGENCIES[2].name = 'DetroydSystemMarketingGroupTashkent'; AGENCIES[2].slug = 'detroydsystemmarketinggroup';
        const tf = TARIFFS.find(t => t.key === AGENCIES[2].plan); if (tf) tf.name = 'DTR STARTER PROFESSIONAL';
        await window.genNav('agencies'); await new Promise(r => setTimeout(r, 500));
        const tw = document.querySelector('#content .gx-tw'), box = tw.getBoundingClientRect(), cells = [...tw.querySelectorAll('tr > :last-child')];
        const short = [...tw.querySelectorAll('.nm')].filter(e => e.textContent === 'DeTroyd Smart').some(e => { const c = document.createRange(), t = e.firstChild; c.setStart(t, 0); c.setEnd(t, 7); return c.getClientRects().length > 1; });
        return { short, long: !!tf && /PROFESSIONAL/.test(tw.textContent), over: tw.scrollWidth - tw.clientWidth, painted: cells.filter(c => { const s = getComputedStyle(c); return s.backgroundImage !== 'none' || !/rgba\(.*, 0\)|transparent/.test(s.backgroundColor); }).length,
          del: [...tw.querySelectorAll('.act.del')].filter(x => { const q = x.getBoundingClientRect(); return q.width > 0 && q.left >= box.left && q.right <= box.right; }).length };
      });
      if (r.short || !r.long || r.over > 0 || r.painted || r.del !== 9) bad.push({ w, ...r });
    }
    ok(theme + ': под кнопками нет закрашенной области, таблица помещается на всех экранах от 1024 до 1920, 9 кнопок «Удалить» внутри рамки', !bad.length, bad);
    await p2.setViewportSize({ width: 1440, height: 900 });
    const map = await p2.evaluate(async () => { await window.genNav('growth'); await new Promise(r => setTimeout(r, 1500)); const bx = document.querySelector('.gr-map .box'); const al = c => { const m = c.match(/[\d.]+/g).map(Number); return m.length > 3 ? m[3] : 1; };
      return bx && { box: al(getComputedStyle(bx).backgroundColor), rects: [...bx.querySelectorAll('svg > rect')].map(x => getComputedStyle(x).fill) }; });
    ok(theme + ': карта стран лежит на стекле — своего сплошного фона нет', !!map && map.box < .5 && map.rects.length === 2 && map.rects.every(f => f === 'none'), map);
    await p2.close();
  }
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
