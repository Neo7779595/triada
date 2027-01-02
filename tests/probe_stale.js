/* Вкладка со старой версией (02.01.2027): сайт сам замечает, что вышла новая, и обновляется; занятому человеку показывает кнопку.
   Старая страница — с файлами /app-aaa, новая — с /app-bbb: их отдаёт сама проба. */
const { chromium } = require('playwright'); const U = 'http://127.0.0.1:8897/';
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || x === undefined ? '' : '  → ' + JSON.stringify(x))); };
(async () => {
  const b = await chromium.launch(), open = async (prep, srv = 'bbb') => {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage(), S = { nav: 0, head: 0, get: 0, cur: 'aaa', errs: [] }; p.on('pageerror', e => S.errs.push(String(e).slice(0, 200)));
    await p.route(/app-(aaa|bbb)/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    await p.route(u => new URL(u).pathname === '/' , async r => { const q = r.request(), nav = q.isNavigationRequest(); if (nav) S.nav++; else if (q.method() === 'HEAD') S.head++; else S.get++;
      const ver = nav ? (S.nav === 1 ? 'aaa' : S.stuck ? 'aaa' : srv) : srv; if (q.method() === 'HEAD') return r.fulfill({ status: 200, headers: { etag: '"' + ver + '"' }, body: '' });
      const f = await r.fetch({ url: U + 'index.html', method: 'GET' }); r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: (x => { const i = x.lastIndexOf('</body>'); return x.slice(0, i) + '<script src="/app-' + ver + '.js"></script>' + x.slice(i); })(await f.text()) }); });
    if (prep && prep.stuck) S.stuck = true; await p.goto(U, { waitUntil: 'load' }); if (prep && prep.js) await p.evaluate(prep.js); for (let i = 0; i < 150; i++) { if (prep && prep.stuck ? S.nav > 1 && await p.$('#ver-new').catch(() => 0) : prep ? await p.$('#ver-new').catch(() => 0) : srv === 'aaa' ? S.head : S.nav > 1) break; await new Promise(r => setTimeout(r, 100)); } await p.waitForTimeout(1500); S.bar = await p.evaluate(() => { const e = document.getElementById('ver-new'); return e && [...e.children].map(x => x.textContent).join(' '); }).catch(() => 'перезагрузка'); for (let i = 0; i < 20 && S.bar === 'перезагрузка'; i++) { await p.waitForTimeout(400); S.bar = await p.evaluate(() => { const e = document.getElementById('ver-new'); return e && [...e.children].map(x => x.textContent).join(' '); }).catch(() => 'перезагрузка'); } return { p, S }; };
  const [A, B, C, D] = await Promise.all([open(), open({ js: "document.querySelector('#page-login input').value='detroyd'" }), open({ stuck: true }), open(null, 'aaa')]);
  ok('вышла новая версия, человек ничего не делает — вкладка обновилась сама, один раз', A.S.nav === 2 && !A.S.bar, A.S);
  ok('человек уже набирает — не перебиваем: строка «Вышло обновление · Обновить»', B.S.nav === 1 && B.S.bar === 'Вышло обновление Обновить' && await B.p.evaluate(() => document.querySelector('#page-login input').value) === 'detroyd', B.S);
  await B.p.evaluate(() => { document.querySelector('#page-login input').value = ''; }); await B.p.click('#ver-new button'); await B.p.waitForTimeout(1500); ok('кнопка обновляет', B.S.nav === 2, B.S);
  ok('браузер снова отдал старую — по кругу не перезагружаемся, остаётся кнопка', C.S.nav === 2 && /Обновить/.test(C.S.bar || ''), C.S);
  ok('версия та же — ничего не происходит', D.S.nav === 1 && !D.S.bar && D.S.head === 1, D.S);
  const n = D.S.get; await D.p.evaluate(() => { VER.at = 0; document.dispatchEvent(new Event('visibilitychange')); }); await D.p.waitForTimeout(600); ok('вернулись на вкладку — короткий вопрос серверу, страницу заново не качаем', D.S.head === 2 && D.S.get === n, D.S);
  ok('открыто окно — сами не обновляемся', await D.p.evaluate(() => { pd2Open('<div class="modal"><div class="modal-b">x</div></div>'); const r = verIdle(); pd2Close(); return r; }) === false);
  ok('ошибок нет', ![A, B, C, D].some(x => x.S.errs.length), [A, B, C, D].map(x => x.S.errs)); await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(1); });
