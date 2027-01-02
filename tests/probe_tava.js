/* probe_tava — аватарка тарифа: загрузка в окне тарифа, сохранение, строка списка.

   Подменяются только двери наружу: хранилище (window.SB.storage) и запросы к таблице tariffs (REST Supabase, page.route).
   Тарифы: DTR CORE (id t1) — аватарка из своего хранилища; DTR PRO (id t2) — ссылка на чужой сервер (как если бы её вписали в обход).
   На бумаге:
     в списке у DTR CORE картинка из хранилища, у DTR PRO — ничего (чужая ссылка не показывается);
     в окне DTR CORE — превью-картинка и «Убрать»;
     текстовый файл — «только PNG, JPG или WebP», 3 МБ — «больше 2 МБ»; в хранилище ничего не ушло;
     PNG 1 КБ — ушёл в project-logos по пути tariffs/dtr_core-<время>.png, без перезаписи, тип image/png;
       в превью и скрытом поле — ссылка своего хранилища на этот файл; «Сохранить» → в базу avatar_url = эта ссылка;
       список перечитан — у DTR CORE новая картинка;
     «Убрать» → превью — буква «C» (DTR CORE без «DTR»), «Сохранить» → avatar_url = null;
     в базе нет колонки avatar_url, аватарку не трогали → один запрос без avatar_url и обычное «Тариф сохранён»;
     в базе нет колонки avatar_url → тариф всё равно сохранён вторым запросом без avatar_url, сказано прямо про колонку;
     файл аватарки DTR PRO пропал из хранилища (404) — в списке у него нет картинки, в окне — буква «P», а не «битая картинка». */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const PRE = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/';
const OLD = PRE + 'tariffs/dtr_core-1.png';

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  /* таблица tariffs «в базе» */
  const db = { mode: 'ok', writes: [], rows: [
    { id: 't1', key: 'dtr_core', name: 'DTR CORE', price: 249000, per: 'мес', popular: false, features: [], sort: 1, limits: {}, avatar_url: OLD },
    { id: 't2', key: 'dtr_pro', name: 'DTR PRO', price: 299000, per: 'мес', popular: false, features: [], sort: 2, limits: {}, avatar_url: 'https://evil.example/a.png' }] };
  await page.route('**/rest/v1/tariffs**', async route => {
    const r = route.request(), m = r.method();
    if (m === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(db.rows) });
    if (m === 'PATCH') {
      const body = JSON.parse(r.postData() || '{}'); db.writes.push(body);
      if (db.mode === 'nocol' && 'avatar_url' in body)
        return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST204', message: "Could not find the 'avatar_url' column of 'tariffs' in the schema cache" }) });
      const id = (new URL(r.url())).searchParams.get('id').replace(/^eq\./, ''); const row = db.rows.find(x => x.id === id); if (row) Object.assign(row, body);
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  /* файлы хранилища: настоящий PNG 1×1, а «missing» — 404 */
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route('**/storage/v1/object/public/**', route => /missing/.test(route.request().url()) ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate((OLD) => {
    window.__up = [];
    const real = window.SB;
    const storage = { from: bucket => ({
      upload: async (path, file, o) => { window.__up.push({ bucket, path, type: o && o.contentType, upsert: o && o.upsert, size: file.size }); return { data: { path }, error: null }; },
      getPublicUrl: path => ({ data: { publicUrl: 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/' + bucket + '/' + path } }) }) };
    const fake = Object.create(real || {}); fake.storage = storage;
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.LIVE = true;
    TARIFFS.length = 0;
    TARIFFS.push({ id: 't1', key: 'dtr_core', name: 'DTR CORE', price: 249000, per: 'мес', sort: 1, limits: {}, feats: [], avatar_url: OLD },
                 { id: 't2', key: 'dtr_pro', name: 'DTR PRO', price: 299000, per: 'мес', sort: 2, limits: {}, feats: [], avatar_url: 'https://evil.example/a.png' });
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  }, OLD);
  await page.evaluate(() => window.genNav('tariffs')); await page.waitForTimeout(400); await page.evaluate(() => { const r = renderTariffs; window.renderTariffs = renderTariffs = (...a) => { r(...a); document.querySelector('.tt-old').open = true; }; renderTariffs(); });   /* прежние тарифы свёрнуты под «Подписками» */
  const list = () => page.evaluate(() => [...document.querySelectorAll('.tt-tr')].map(r => { const i = r.querySelector('img.tt-ava-sm'); return [r.querySelector('.tt-nm').textContent, i ? i.getAttribute('src') : null]; }));
  const toast = () => page.evaluate(() => document.getElementById('toast-msg').textContent);
  const ava = () => page.evaluate(() => { const pv = document.getElementById('tf-ava-pv'), i = pv && pv.querySelector('img'), c = document.querySelector('[data-tt-ava="clear"]');
    return { img: i ? i.getAttribute('src') : null, letter: pv && !i ? pv.textContent : null, val: (document.getElementById('tf-ava') || {}).value, clear: c ? !c.hidden : null }; });

  console.log('[С] список тарифов');
  let L = await list();
  ok('у DTR CORE картинка из своего хранилища, у DTR PRO (чужая ссылка) — ничего', L[0][0] === 'DTR CORE' && L[0][1] === OLD && L[1][0] === 'DTR PRO' && L[1][1] === null, L);

  console.log('[О] окно тарифа и загрузка');
  await page.click('.tt-tr >> nth=0'); await page.waitForTimeout(300);
  let A = await ava();
  ok('в окне DTR CORE — превью-картинка и кнопка «Убрать»', A.img === OLD && A.val === OLD && A.clear === true, A);
  await page.setInputFiles('#tf-ava-file', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await page.waitForTimeout(200);
  ok('текстовый файл — «только PNG, JPG или WebP», в хранилище ничего', /только PNG, JPG или WebP/.test(await toast()) && (await page.evaluate(() => window.__up.length)) === 0, await toast());
  await page.setInputFiles('#tf-ava-file', { name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(3 * 1024 * 1024) }); await page.waitForTimeout(200);
  ok('картинка 3 МБ — «больше 2 МБ», в хранилище ничего', /больше 2 МБ/.test(await toast()) && (await page.evaluate(() => window.__up.length)) === 0, await toast());
  await page.setInputFiles('#tf-ava-file', { name: 'logo.PNG', mimeType: 'image/png', buffer: Buffer.alloc(1024) }); await page.waitForTimeout(300);
  const UP = await page.evaluate(() => window.__up[0]);
  ok('PNG 1 КБ ушёл в project-logos по пути tariffs/dtr_core-<время>.png, без перезаписи, тип image/png',
    UP && UP.bucket === 'project-logos' && /^tariffs\/dtr_core-\d{13}\.png$/.test(UP.path) && UP.upsert === false && UP.type === 'image/png' && UP.size === 1024, UP);
  const NEW = PRE + (UP ? UP.path : '');
  A = await ava();
  ok('в превью и в поле — ссылка своего хранилища на этот файл; подсказка нажать «Сохранить»', A.img === NEW && A.val === NEW && /Сохранить/.test(await toast()), A);
  await page.click('#tf-go'); await page.waitForTimeout(600);
  let W = db.writes[db.writes.length - 1] || {};
  ok('«Сохранить» — в базу ушла avatar_url = ссылка на новый файл', W.avatar_url === NEW && W.name === 'DTR CORE', W);
  L = await list();
  ok('список перечитан из базы — у DTR CORE новая картинка, у DTR PRO по-прежнему ничего', L[0][1] === NEW && L[1][1] === null, L);

  console.log('[У] убрать');
  await page.click('.tt-tr >> nth=0'); await page.waitForTimeout(300);
  await page.click('[data-tt-ava="clear"]'); await page.waitForTimeout(150);
  A = await ava();
  ok('«Убрать» — в превью буква «C», поле пустое, кнопка спряталась', A.letter === 'C' && A.val === '' && A.clear === false, A);
  await page.click('#tf-go'); await page.waitForTimeout(600);
  W = db.writes[db.writes.length - 1] || {};
  ok('«Сохранить» — в базу avatar_url = null', 'avatar_url' in W && W.avatar_url === null, W);

  console.log('[К] в базе ещё нет колонки');
  db.mode = 'nocol'; let n0 = db.writes.length;
  await page.click('.tt-tr >> nth=0'); await page.waitForTimeout(300);
  await page.click('#tf-go'); await page.waitForTimeout(600);
  const W1 = db.writes.slice(n0);
  ok('колонки нет, аватарку не трогали — один запрос без avatar_url и «Тариф сохранён»', W1.length === 1 && !('avatar_url' in W1[0]) && (await toast()) === 'Тариф сохранён', { W1, t: await toast() });
  n0 = db.writes.length;
  await page.click('.tt-tr >> nth=0'); await page.waitForTimeout(300);
  await page.setInputFiles('#tf-ava-file', { name: 'b.webp', mimeType: 'image/webp', buffer: Buffer.alloc(512) }); await page.waitForTimeout(300);
  await page.click('#tf-go'); await page.waitForTimeout(800);
  const W2 = db.writes.slice(n0);
  ok('тариф сохранён вторым запросом без avatar_url, сказано про колонку tariffs.avatar_url',
    W2.length === 2 && 'avatar_url' in W2[0] && !('avatar_url' in W2[1]) && W2[1].name === 'DTR CORE' && /tariffs\.avatar_url/.test(await toast()), { W2, t: await toast() });

  console.log('[Ф] файл пропал');
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(200);
  await page.evaluate(PRE => { TARIFFS[1].avatar_url = PRE + 'tariffs/missing.png'; renderTariffs(); }, PRE); await page.waitForTimeout(400);
  L = await list();
  ok('в списке у DTR PRO с пропавшим файлом картинки нет', L[1][0] === 'DTR PRO' && L[1][1] === null, L);
  await page.click('.tt-tr >> nth=1'); await page.waitForTimeout(500);
  A = await ava();
  ok('в окне DTR PRO вместо «битой картинки» буква «P»', A.img === null && A.letter === 'P', A);

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
