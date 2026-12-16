/* probe_imgown — фото, логотипы и баннеры показываются только из своего хранилища.

   Было: сотрудник мог записать себе в фото ссылку на свой сервер — по ней видно, кто и когда открыл экран.
   Главная защита — правило в базе (img_own_url, миграция 20261216150000, tests/db/test_storage_img_own.sql):
   чужую ссылку не сохранить. Экран — второй слой: logoFill (~50 экранов), строка KPI и загрузка команды,
   проектов и агентств пропускают только файл из бакета project-logos своего Supabase (без «..», «%» и
   свободного «?») или картинку прямо в адресе (blob:, data:image — сети нет); всё прочее — буква.
   Остальные места, где фото вставляется само (≈20, кавычки там уже экранированы), получают данные из базы,
   где чужих ссылок больше нет; здесь они не проверяются.

   [Л] logoFill: своё хранилище (и ?v=2) и data:image — фото; чужой сервер, кавычка с кодом, чужой проект Supabase,
       похожий домен, http, javascript:, data:text, «..», «%2e%2e», «?redirect_to=», другой бакет — только буква.
   [К] KPI, строка сотрудника (_kpiRowNameHTML): фото с чужого сервера — буква; из хранилища — фото;
       имя «<b>Худойберди» и подпись (отдел, категория проекта) «<i>DTR SYSTEM» — текстом, без тегов.
   [А] форма агентства у суперадмина: логотип чужой ссылкой — ничего не отправлено, понятное сообщение
       «Логотип — только загруженный в платформу файл…»; ссылка из хранилища — уходит в правку агентства. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  console.log('[Л] logoFill');
  const L = await page.evaluate(() => {
    const own = window.SUPA_URL + '/storage/v1/object/public/project-logos/a1/1734-x7.png', root = window.SUPA_URL + '/storage/v1/object/public/';
    const img = u => { const d = document.createElement('div'); d.innerHTML = logoFill(u, 'Н'); const i = d.querySelector('img'); return { img: i ? i.getAttribute('src') : null, txt: d.textContent, attrs: i ? i.getAttributeNames().join(',') : '' }; };
    return { own, r: {
      own: img(own), ownV: img(own + '?v=2'), png: img('data:image/png;base64,iVBORw0KGgo='),
      evil: img('https://evil.example/p.png'), quote: img(own + '" onerror="window.__xss=1'), other: img('https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/x/a.png'),
      look: img('https://frotqycnpnrsgncdylbq.supabase.co.evil.example/storage/v1/object/public/a.png'), http: img(own.replace('https:', 'http:')),
      js: img('javascript:alert(1)'), svg: img('data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4='), none: img(''),
      dots: img(root + 'project-logos/../../../auth/v1/verify'), pct: img(root + 'project-logos/%2e%2e/%2e%2e/x.png'),
      redir: img(own + '?redirect_to=https%3A%2F%2Fevil.example'), bucket: img(root + 'brief-files/a/b.png') } };
  });
  const R = L.r;
  ok('файл из своего хранилища — фото (и со ссылкой-версией ?v=2)', R.own.img === L.own && R.ownV.img === L.own + '?v=2', [R.own, R.ownV]);
  ok('превью до загрузки (data:png) — фото', R.png.img === 'data:image/png;base64,iVBORw0KGgo=', R.png);
  ok('чужой сервер — буква «Н», картинки нет', R.evil.img === null && R.evil.txt === 'Н', R.evil);
  ok('кавычка с кодом — буква, картинки нет', R.quote.img === null && R.quote.txt === 'Н', R.quote);
  ok('чужой проект Supabase и похожий домен — буква', R.other.img === null && R.look.img === null, [R.other, R.look]);
  ok('http, javascript:, data:text — буква', R.http.img === null && R.js.img === null && R.svg.img === null, [R.http, R.js, R.svg]);
  ok('пусто — буква', R.none.img === null && R.none.txt === 'Н', R.none);
  ok('выход из хранилища («..», «%2e%2e»), хвост ?redirect_to=, другой бакет — буква', R.dots.img === null && R.pct.img === null && R.redir.img === null && R.bucket.img === null, [R.dots, R.pct, R.redir, R.bucket]);

  console.log('\n[К] KPI — строка сотрудника');
  const K = await page.evaluate(() => {
    const own = window.SUPA_URL + '/storage/v1/object/public/project-logos/a1/m2.png', d = document.createElement('div');
    const row = r => { d.innerHTML = _kpiRowNameHTML(r); const i = d.querySelector('img'); return { img: i ? i.getAttribute('src') : null, nm: d.querySelector('.kpi-nm').textContent, sub: d.querySelector('.kpi-nsub').textContent, tags: d.querySelectorAll('.kpi-nameC b, .kpi-nameC i').length }; };
    return { own, a: row({ name: 'Нур-Ислам', subtitle: 'Продакшн', avatarUrl: 'https://x/a.png', initials: 'Н' }),
      b: row({ name: 'Мираншах', subtitle: 'Продакшн', avatarUrl: own, initials: 'М' }),
      c: row({ name: '<b>Худойберди', subtitle: '<i>DTR SYSTEM', avatarUrl: '', initials: 'Х' }) }; });
  ok('Нур-Ислам с фото на чужом сервере — без картинки (буква)', K.a.img === null, K.a);
  ok('Мираншах — фото из хранилища', K.b.img === K.own, K.b);
  ok('имя «<b>Худойберди» и подпись «<i>DTR SYSTEM» — текстом, без тегов', K.c.nm === '<b>Худойберди' && K.c.sub === '<i>DTR SYSTEM' && K.c.tags === 0, K.c);

  console.log('\n[А] форма агентства у суперадмина');
  const A = await page.evaluate(() => {
    const own = window.SUPA_URL + '/storage/v1/object/public/project-logos/ag1/logo-1765.png', sent = [], was = { live: window.LIVE, up: window.tUpdateAgency, close: window.closeAgency };
    window.LIVE = true; window.tUpdateAgency = (id, p) => sent.push(p); window.closeAgency = () => {}; _editId = 'ag-test';
    const put = (k, v) => { const e = document.getElementById('f-' + k); if (e) e.value = v; };
    put('name', 'DeTroyd System'); put('slug', 'detroyd-system'); put('logo', 'https://evil.example/logo.png');
    saveAgency(); const msg = document.getElementById('toast-msg').textContent, n1 = sent.length;
    put('logo', own); saveAgency(); const p2 = sent[sent.length - 1] || {};
    window.LIVE = was.live; window.tUpdateAgency = was.up; window.closeAgency = was.close; _editId = null; put('logo', '');
    return { n1, msg, n2: sent.length, logo: p2.logo_url, own, name: p2.name };
  });
  ok('логотип чужой ссылкой — правка не отправлена, понятное сообщение', A.n1 === 0 && /^Логотип — только загруженный в платформу файл/.test(A.msg), [A.n1, A.msg]);
  ok('ссылка из хранилища — правка агентства уходит целиком (название и логотип)', A.n2 === 1 && A.logo === A.own && A.name === 'DeTroyd System', A);
  ok('ошибок страницы нет', errs.length === 0, errs);

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
