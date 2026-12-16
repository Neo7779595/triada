/* probe_imgown — фото и логотипы показываются только из своего хранилища.

   Было: сотрудник мог записать себе в фото ссылку на свой сервер (видно, кто и когда открыл экран)
   или кавычку с кодом — на экранах KPI фото вставлялось без экранирования, и код выполнялся у руководителя.
   Стало: на экране — только файл из Supabase Storage проекта (…supabase.co/storage/v1/object/public/…)
   или картинка прямо в адресе (blob:, data:image — сети нет, следить нечем); всё прочее — буква.
   Правило в базе (img_own_url, миграция 20261216150000) не даёт такое сохранить; экран не доверяет и старым данным.

   [Л] logoFill — общий для ~50 экранов: своё хранилище и data:image — фото; чужой сервер, кавычка с кодом,
       чужой проект Supabase, похожий домен, http, javascript:, data:text — только буква.
   [К] KPI, строка сотрудника (_kpiRowNameHTML): фото с чужого сервера — буква; из хранилища — фото;
       имя «<b>Худойберди» и подпись (отдел, категория проекта) «<i>DTR SYSTEM» — текстом, без тегов.
   [Ш] ни один экран не вставляет avatar_url в src напрямую (без imgOwn/logoFill/экранирования). */
const fs = require('fs');
const path = require('path');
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
    const own = window.SUPA_URL + '/storage/v1/object/public/project-logos/a1/1734.png';
    const img = u => { const d = document.createElement('div'); d.innerHTML = logoFill(u, 'Н'); const i = d.querySelector('img'); return { img: i ? i.getAttribute('src') : null, txt: d.textContent, attrs: i ? i.getAttributeNames().join(',') : '' }; };
    return { own, r: {
      own: img(own), ownV: img(own + '?v=2'), png: img('data:image/png;base64,iVBORw0KGgo='),
      evil: img('https://evil.example/p.png'), quote: img(own + '" onerror="window.__xss=1'), other: img('https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/x/a.png'),
      look: img('https://frotqycnpnrsgncdylbq.supabase.co.evil.example/storage/v1/object/public/a.png'), http: img(own.replace('https:', 'http:')),
      js: img('javascript:alert(1)'), svg: img('data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4='), none: img('') } };
  });
  const R = L.r;
  ok('файл из своего хранилища — фото (и со ссылкой-версией ?v=2)', R.own.img === L.own && R.ownV.img === L.own + '?v=2', [R.own, R.ownV]);
  ok('превью до загрузки (data:png) — фото', R.png.img === 'data:image/png;base64,iVBORw0KGgo=', R.png);
  ok('чужой сервер — буква «Н», картинки нет', R.evil.img === null && R.evil.txt === 'Н', R.evil);
  ok('кавычка с кодом — буква, картинки нет', R.quote.img === null && R.quote.txt === 'Н', R.quote);
  ok('чужой проект Supabase и похожий домен — буква', R.other.img === null && R.look.img === null, [R.other, R.look]);
  ok('http, javascript:, data:text — буква', R.http.img === null && R.js.img === null && R.svg.img === null, [R.http, R.js, R.svg]);
  ok('пусто — буква', R.none.img === null && R.none.txt === 'Н', R.none);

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

  console.log('\n[Ш] разметка');
  const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const raw = src.match(/src="\$\{[^}]*avatar_url\}"/g) || [];
  ok('avatar_url нигде не вставляется в src напрямую', raw.length === 0, raw.slice(0, 3));
  ok('ошибок страницы нет', errs.length === 0, errs);

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
