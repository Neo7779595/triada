/* probe_admtariffs — тарифы в кабинете администратора: таблица и редактор со всеми полями.

   Подменяется только дверь наружу: клиент Supabase. Запись тарифа идёт настоящим клиентом, поэтому её запрос
   в /rest/v1/tariffs перехватывается (PATCH записывается, GET отдаёт список тарифов из пробы).

   На бумаге.
   Таблица: 4 тарифа по порядку — DEMO (триал 14 дн., бесплатно), SOLO, CORE, скрытый OLD (порядок 120).
   CORE: 249 000 / 498 000 / $21 / $42, агентств 2; OLD — «Скрыт»; DEMO — «Триал».
   У SOLO квартал 40 000 при месяце 29 000: 40 000 ≤ 29 000 × 1,5 = 43 500 — предупреждение; у CORE (498 000 > 373 500) — нет.
   Название «<img src=x onerror=…>» показано текстом.
   Редактор CORE: квартал в сумах 498 000, месяц $21, квартал $42 (в базе цена в $ — всегда парой, tariffs_usd_quarter).
   Меняем месяц в $ на 22, квартал в $ стираем, снимаем «В продаже» → в базу:
     price_usd 22, quarterly_price_usd 44 (пустой квартал — 2 месяца, база пустой не примет), quarterly_price 498000, sort 100 + 4 = 104.
   Ошибка базы при сохранении — окно не закрывается, введённое остаётся.
   Редактор DEMO: «пробный период» 14 → 21 дней; limits сохраняет is_trial и projects 1, trial_days 21.
   Ошибки: квартал 0, месяц в $ 0 и «12а» в цене — в базу не уходят. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const DB = [
  { id: 't0', key: 'dtr_demo', name: 'DTR DEMO', price: 0, per: 'бесплатно', sort: 0, popular: false, limits: { is_trial: true, projects: 1, trial_days: 14 }, features: [[1, '14 дней бесплатно']] },
  { id: 't1', key: 'dtr_solo', name: 'DTR SOLO', price: 29000, quarterly_price: 40000, price_usd: '3.00', quarterly_price_usd: '6.00', per: 'мес', sort: 1, popular: false, limits: { projects: 1 }, features: [[1, '1 проект']] },
  { id: 't2', key: 'dtr_core', name: 'DTR CORE', price: 249000, quarterly_price: 498000, price_usd: '21.00', quarterly_price_usd: '42.00', per: 'мес', sort: 4, popular: true, limits: { projects: 10 }, features: [[1, 'До 10 проектов'], [1, 'Все модули']] },
  { id: 't3', key: 'dtr_old', name: '<img src=x onerror="window.__xss=1">', price: 1000, per: 'мес', sort: 120, popular: false, limits: {}, features: [] }
];

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  const writes = []; let failNext = false;
  await page.route(/\/rest\/v1\/tariffs/, async (r) => {
    const m = r.request().method();
    if (m === 'PATCH' || m === 'POST') { writes.push({ m, url: r.request().url(), body: r.request().postDataJSON() });
      if (failNext) { failNext = false; return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: '23514', message: 'new row violates check constraint "tariffs_usd_quarter"' }) }); }
      return r.fulfill({ status: 204, body: '' }); }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DB) });
  });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate((DB) => {
    const q = () => { const api = { select() { return api; }, eq() { return api; }, in() { return api; }, gte() { return api; }, order() { return api; }, limit() { return api; }, or() { return api; }, lt() { return api; }, gt() { return api; },
      maybeSingle() { return api; }, single() { return api; }, then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: async () => ({ data: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, functions: { invoke: async () => ({}) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.toast = m => { window.__toast = m; };
    TARIFFS.length = 0;
    DB.forEach(t => TARIFFS.push(buFillQuarter({ id: t.id, key: t.key, name: t.name, price: t.price, per: t.per, sort: t.sort, pop: t.popular, limits: t.limits || {}, feats: t.features,
      quarterly_price: t.quarterly_price || null, price_usd: t.price_usd != null ? Number(t.price_usd) : null, quarterly_price_usd: t.quarterly_price_usd != null ? Number(t.quarterly_price_usd) : null })));
    AGENCIES.length = 0;
    ['dtr_core', 'dtr_core', 'dtr_solo'].forEach((plan, i) => AGENCIES.push({ id: 'a' + i, name: 'DeTroyd Smart', slug: 'a' + i, plan, status: 'active', isOwn: false, mrr: 0, vertical: '—', accent: '#37E6C8', owner: 'Нур-Ислам', employees: 1, clients: 1, projects: 1, modules: {}, active: '', lastSeenTs: 0 }));
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  }, DB);

  console.log('[Т] таблица');
  const T = await page.evaluate(async () => { try { await window.genNav('tariffs'); } catch (e) { window.__gerr = String(e && e.stack || e); } await new Promise(r => setTimeout(r, 300));
    if (window.__gerr) return { rows: [], warn: [], gerr: window.__gerr };
    const rows = Array.from(document.querySelectorAll('#content .tt-t tbody tr')).map(tr => Array.from(tr.children).map(c => c.textContent.replace(/[\s\u00a0\u202f]+/g, ' ').trim()));
    return { rows, warn: Array.from(document.querySelectorAll('#content .tt-warn')).map(w => w.textContent.replace(/\s+/g, ' ').trim()), img: !!document.querySelector('#content .tt-t img'), xss: window.__xss || 0 }; });
  const core = T.rows.find(r => /DTR CORE/.test(r[0])) || [];
  ok('4 тарифа по порядку: DEMO, SOLO, CORE, скрытый', T.rows.length === 4 && /DTR DEMO/.test(T.rows[0][0]) && /DTR SOLO/.test(T.rows[1][0]) && /DTR CORE/.test(T.rows[2][0]), T.rows.map(r => r[0]));
  ok('CORE: 249 000 · 498 000 · $21 · $42, агентств 2, в продаже', core[2] === '249 000' && core[3] === '498 000' && core[4] === '$21' && /^\$42/.test(core[5]) && core[6] === '2' && core[7] === 'Да', core);
  ok('DEMO — «Триал», 14 дн.; скрытый — «Скрыт»', T.rows[0][7] === 'Триал' && /14 дн\./.test(T.rows[0][0]) && T.rows[3][7] === 'Скрыт', [T.rows[0], T.rows[3]]);
  ok('предупреждение только про SOLO: квартал 40 000 дешевле полутора месяцев (43 500)', T.warn.length === 1 && /DTR SOLO/.test(T.warn[0]) && /43[\s\u00a0\u202f]?500/.test(T.warn[0]), T.warn);
  ok('название тарифа показано текстом: картинки нет, скрипт не выполнился', !T.img && !T.xss && /<img src=x/.test(T.rows[3][0]), T.rows[3][0]);

  console.log('\n[Р] редактор');
  const E = await page.evaluate(async () => {
    window.LIVE = true;
    const i = TARIFFS.findIndex(t => t.key === 'dtr_core'); tariffEdit(i);
    const shown = { q: document.getElementById('tf-q').value, qusd: document.getElementById('tf-qusd').value, usd: document.getElementById('tf-usd').value, sell: document.getElementById('tf-sell').checked };
    document.getElementById('tf-usd').value = '22'; document.getElementById('tf-qusd').value = ''; document.getElementById('tf-sell').checked = false;
    await tariffSave(i); await new Promise(r => setTimeout(r, 400));
    return shown;
  });
  const w1 = (writes.find(x => x.m === 'PATCH' && /id=eq\.t2/.test(x.url)) || {}).body || null;
  ok('в окне CORE: квартал 498 000, месяц $21, квартал $42, в продаже',
    E.q.replace(/[\s\u00a0\u202f]/g, '') === '498000' && E.qusd === '42' && E.usd === '21' && E.sell === true, E);
  ok('в базу: price_usd 22, quarterly_price_usd 44 (пустой — 2 месяца), quarterly_price 498 000, скрыт — порядок 104',
    w1 && w1.price_usd === 22 && w1.quarterly_price_usd === 44 && w1.quarterly_price === 498000 && w1.sort === 104 && w1.popular === true, w1);
  const n0 = writes.length;
  const E2 = await page.evaluate(async () => {
    const i = TARIFFS.findIndex(t => t.key === 'dtr_demo'); tariffEdit(i);
    document.getElementById('tf-trial').value = '21'; await tariffSave(i); await new Promise(r => setTimeout(r, 400)); return 1;
  });
  const w2 = (writes.slice(n0).find(x => /id=eq\.t0/.test(x.url)) || {}).body || null;
  ok('DEMO: пробный период 21 день, is_trial и «1 проект» на месте', E2 && w2 && w2.limits && w2.limits.is_trial === true && w2.limits.projects === 1 && w2.limits.trial_days === 21, w2 && w2.limits);
  const n1 = writes.length;
  const E3 = await page.evaluate(async () => {
    const i = TARIFFS.findIndex(t => t.key === 'dtr_solo'), T = [];
    tariffEdit(i); document.getElementById('tf-q').value = '0'; await tariffSave(i); T.push(window.__toast);
    document.getElementById('tf-q').value = ''; document.getElementById('tf-usd').value = '0'; await tariffSave(i); T.push(window.__toast);
    document.getElementById('tf-usd').value = '3'; document.getElementById('tf-price').value = '12а'; await tariffSave(i); T.push(window.__toast);
    pd2Close(); return T;
  });
  ok('квартал 0, месяц в $ 0 и «12а» в цене в базу не уходят', writes.length === n1 && /не может стоить 0/.test(E3[0]) && /не может быть 0/.test(E3[1]) && /только цифры/.test(E3[2]), E3);
  failNext = true;
  const E4 = await page.evaluate(async () => {
    const i = TARIFFS.findIndex(t => t.key === 'dtr_solo'); tariffEdit(i); document.getElementById('tf-name').value = 'DTR SOLO+';
    await tariffSave(i); await new Promise(r => setTimeout(r, 300));
    return { open: document.getElementById('ov-pd2').classList.contains('on'), name: (document.getElementById('tf-name') || {}).value, go: (document.getElementById('tf-go') || {}).disabled, toast: window.__toast };
  });
  ok('ошибка базы — окно открыто, введённое на месте, кнопка снова активна', E4.open && E4.name === 'DTR SOLO+' && E4.go === false && /Ошибка тарифа/.test(E4.toast || ''), E4);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
