/* probe_ssw — вход сменился в другой вкладке.

   Вход общий на весь браузер. Две вкладки одного браузера — две настоящие
   страницы одного контекста: событие storage между ними настоящее, его шлёт
   браузер, а не проба. Что проверяем:
   — вошли в другой аккаунт в соседней вкладке — эта закрывается окном
     «обновите страницу»;
   — вышли в соседней вкладке — то же, с текстом про выход;
   — обновился токен того же человека — ничего не происходит;
   — на экране входа (кабинет не открыт) — тоже ничего;
   — окно не уходит в выход: выход общий и выкинул бы соседнюю вкладку. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const KEY = 'sb-frotqycnpnrsgncdylbq-auth-token';
const sess = (id) => JSON.stringify({ access_token: 'x'.repeat(40), user: { id, email: id + '@example.com' } });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const A = await ctx.newPage(), B = await ctx.newPage();
  const errs = []; A.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  for (const p of [A, B]) { await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); }
  await A.waitForTimeout(1200);

  /* Вкладка A — кабинет агентства пользователя u1. Выход подменён: если окно
     вызовет его, проба увидит. */
  const open = () => A.evaluate(() => {
    const o = document.getElementById('ssw'); if (o) o.remove();
    window.__out = 0; window.tLogout = async () => { window.__out++; };
    window.tMe = () => ({ id: 'u1', role: 'agency_owner' });
    document.getElementById('page-login').classList.add('hidden');
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('app-ag').classList.add('on');
  });
  const seen = () => A.evaluate(() => { const o = document.getElementById('ssw');
    return o ? { h: o.querySelector('h3').textContent, кнопка: (o.querySelector('.ssw-go') || {}).textContent, фокус: document.activeElement === o.querySelector('.ssw-go'),
      поверх: getComputedStyle(o).position === 'fixed' && o.getBoundingClientRect().width >= innerWidth - 1, выход: window.__out } : null; });
  const inB = (v) => B.evaluate(({ KEY, v }) => { if (v === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); }, { KEY, v });

  console.log('[A] своя сессия');
  await open();
  await inB(sess('u1')); await A.waitForTimeout(250);
  ok('обновился токен того же человека — кабинет работает дальше', (await seen()) === null);
  await B.evaluate(() => localStorage.setItem('unrelated', '1')); await A.waitForTimeout(150);
  ok('чужие ключи localStorage окно не вызывают', (await seen()) === null);

  console.log('\n[B] вошли в другой аккаунт');
  await inB(sess('c7')); await A.waitForTimeout(250);
  const S1 = await seen();
  ok('вкладка закрыта окном «вошли в другой аккаунт»', !!S1 && /другой аккаунт/.test(S1.h), S1);
  ok('окно — поверх всего кабинета, кнопка «Обновить страницу» в фокусе', !!S1 && S1.поверх && /Обновить страницу/.test(S1.кнопка) && S1.фокус, S1);
  ok('из аккаунта окно не выходит — иначе выкинуло бы соседнюю вкладку', !!S1 && S1.выход === 0, S1);
  await inB(sess('c8')); await A.waitForTimeout(200);
  ok('второе событие второе окно не открывает', await A.evaluate(() => document.querySelectorAll('#ssw').length === 1));

  console.log('\n[C] вышли в другой вкладке');
  await open(); await inB(sess('u1')); await A.waitForTimeout(150);
  await inB(null); await A.waitForTimeout(250);
  const S2 = await seen();
  ok('вкладка закрыта окном «вы вышли в другой вкладке»', !!S2 && /вышли в другой вкладке/.test(S2.h), S2);

  console.log('\n[D] экран входа');
  await A.evaluate(() => { const o = document.getElementById('ssw'); if (o) o.remove();
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); document.getElementById('page-login').classList.remove('hidden'); });
  await inB(sess('c9')); await A.waitForTimeout(250);
  ok('на экране входа окна нет — вкладка и так ничей кабинет не показывает', (await seen()) === null);

  console.log('\n[E] клиентский кабинет');
  await A.evaluate(() => { window.tMe = () => ({ id: 'c9', role: 'client' });
    document.getElementById('page-login').classList.add('hidden'); document.getElementById('app-cl').classList.add('on'); });
  await inB(sess('u1')); await A.waitForTimeout(250);
  const S3 = await seen();
  ok('у клиента — то же: агентство вошло в соседней вкладке, кабинет клиента закрыт', !!S3 && /другой аккаунт/.test(S3.h), S3);

  await A.screenshot({ path: '/tmp/ssw.png' }).catch(() => { });
  const R = await A.evaluate(() => { const g = document.querySelector('#ssw .ssw-go'); return g && g.getAttribute('onclick'); });
  ok('кнопка обновляет страницу', /location\.reload\(\)/.test(R || ''), R);

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  process.exit(fail ? 1 : 0);
})();
