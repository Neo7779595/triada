/* probe_brieffiles — файлы брифа открываются по временной ссылке: хранилище закрыто (миграция 20261229100000_brief_files_private,
   права проверяет tests/db/test_scope_brief_files.sql). Здесь — что кабинет нигде не ставит прямую ссылку. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }), page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof briefFileClient === 'function' && typeof ppdBuild === 'function');
  await page.evaluate(() => {
    const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    window.__signs = []; window.__bad = false; window.toast = t => { window.__toast = t; };
    window.SB = { storage: { from: bk => ({ createSignedUrl: async (p, s) => { __signs.push([bk, p, s]); return __bad ? { data: null, error: { message: 'Object not found' } } : { data: { signedUrl: /jpg$/.test(p) ? PIC : 'https://signed.example/' + p }, error: null }; } }) } };
    const pub = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/brief-files/';
    window.__file = { name: 'Логотип.pdf', path: 'p1/f1-1.pdf', url: pub + 'p1/f1-1.pdf', size: 10 };
    window.__old = { name: 'Старый.pdf', url: pub + 'p1/f%201.pdf' };
    window.__brief = { id: 'b1', name: 'Бриф', title: 'Бриф', banner: pub + 'banner/p1/x.jpg', fields: [{ id: 'f1', type: 'file', label: 'Логотип' }, { id: 'f2', type: 'file', label: 'Старый' }], answers: { f1: __file, f2: __old } };
    window.__box = h => { const d = document.createElement('div'); d.id = 'pb'; d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff'; document.getElementById('pb') && document.getElementById('pb').remove(); d.innerHTML = h; document.body.appendChild(d); return d; };
  });

  console.log('[A] прямых ссылок нет');
  const A = await page.evaluate(() => { const f = { id: 'f1', type: 'file', label: 'Логотип' };
    return [briefFileClient(f, __file, 'f1').replace(/<input[^>]*>/g, ''), briefPassportFieldHTML(f, __file), briefBannerHTML(__brief)].map(h => /object\/public/.test(h)); });
  ok('форма клиента, паспорт и обложка — без прямой ссылки', A.every(x => !x), A);
  ok('старый ответ без пути — путь берётся из ссылки', await page.evaluate(() => bfPath(__old)) === 'p1/f 1.pdf');
  ok('чужая картинка показывается как была', await page.evaluate(() => bfImgTag('https://site.example/a.png')) === '<img src="https://site.example/a.png" alt="">');

  console.log('[B] обложка');
  await page.evaluate(() => { __box(briefBannerHTML(__brief)); });
  await page.waitForTimeout(250);
  const B = await page.evaluate(() => ({ src: document.querySelector('#pb img').src.slice(0, 15), s: __signs.slice() }));
  ok('обложка загрузилась по временной ссылке', B.src === 'data:image/png;' && B.s.length === 1 && B.s[0][1] === 'banner/p1/x.jpg', B);
  ok('второй показ — без нового запроса', await page.evaluate(() => { __box(briefBannerHTML(__brief)); return __signs.length; }) === 1);

  console.log('[C] файл');
  await ctx.route('https://signed.example/**', r => r.fulfill({ body: 'ok' }));
  await page.evaluate(() => { __box(briefPassportFieldHTML({ id: 'f1', type: 'file', label: 'Логотип' }, __file)); });
  const [pop] = await Promise.all([ctx.waitForEvent('page'), page.click('#pb a')]);
  await pop.waitForURL('https://signed.example/**', { timeout: 4000 }).catch(() => {});
  ok('нажатие открывает файл по временной ссылке', pop.url() === 'https://signed.example/p1/f1-1.pdf', pop.url());
  ok('открытая вкладка не управляет кабинетом', await pop.evaluate(() => window.opener === null)); await pop.close();
  await page.evaluate(() => { __bad = true; __box(briefPassportFieldHTML({ id: 'f2', type: 'file', label: 'Старый' }, __old)); });
  const [pop2] = await Promise.all([ctx.waitForEvent('page'), page.click('#pb a')]); await page.waitForTimeout(300);
  ok('нет доступа — вкладка закрыта, сказано по-русски', pop2.isClosed() && /Файл не открылся/.test(await page.evaluate(() => window.__toast || '')));

  console.log('[D] PDF');
  const D = await page.evaluate(async () => { __bad = false; __signs.length = 0; let html = ''; window.print = () => { html = document.querySelector('.ppd-host').innerHTML; };
    for (const k in _BFU) delete _BFU[k]; await passportPdf('p1', __brief); await new Promise(r => setTimeout(r, 400));
    return { pub: /object\/public/.test(html), links: [...html.matchAll(/class="ppd-link" href="([^"]+)"/g)].map(m => m[1]), ban: /ppd-banner"><img src="data:image\/png/.test(html), sec: __signs.map(s => s[2]) }; });
  ok('в PDF ссылки на неделю и обложка на месте', !D.pub && D.links.length === 2 && D.links.every(u => /^https:\/\/signed/.test(u)) && D.ban && D.sec.every(s => s === 604800), D);

  ok('ошибок страницы нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
