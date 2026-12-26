/* probe_boot — заставка загрузки: появляется сразу и двигается плавно, пока кабинет ещё собирается.

   Что здесь ломается:
   — заставка снова ждёт главный стиль (1,6 МБ) — человек смотрит на пустой экран;
   — в анимацию попало свойство, которое рисует главный поток (top, height, background-position), —
     пока браузер разбирает код, точки замирают рывками;
   — стили, которые код добавляет на ходу, оказались раньше главного и проигрывают ему;
   — вернулись строки «Собираем ваш кабинет…» и полоса. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const URL = 'http://127.0.0.1:8897/index.html';

(async () => {
  const b = await chromium.launch();
  const open = async (o = {}) => {
    const c = await b.newContext({ viewport: { width: o.w || 1280, height: 720 } }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e.message)));
    await p.route('**://*.supabase.co/**', () => { });
    if (o.cut) await p.route(URL, async r => { const q = await r.fetch(), t = await q.text(), i = t.indexOf('\n<style>\n'); await r.fulfill({ response: q, body: t.slice(0, i) }); });
    await p.addInitScript(o => { localStorage.setItem('dt-theme', o.th || 'dark'); if (o.auth !== false) localStorage.setItem('sb-frotqycnpnrsgncdylbq-auth-token', JSON.stringify({ access_token: 'x'.repeat(40), refresh_token: 'y', expires_at: 4e9, user: { id: 'u1' } })); }, o);
    await p.goto(URL, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(400); return p; };
  const look = p => p.evaluate(() => { const e = document.getElementById('bootld'), r = s => { const q = e.querySelector(s); if (!q) return null; const b = q.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
    const B = e.getBoundingClientRect(); return { on: getComputedStyle(e).display, full: B.width === innerWidth && B.height === innerHeight, bg: getComputedStyle(e).backgroundImage, mark: r('.bootld-mark'), sub: r('.bootld-sub'), ti: r('.bootld-ti') }; });

  console.log('[А] до главного стиля');
  let p = await open({ cut: true }); const A = await look(p);
  ok('страница пришла только до главного стиля — заставка уже на экране: знак, подпись и три точки', A.on === 'grid' && A.full && A.mark && A.mark[2] > 200 && A.sub && A.sub[2] > 80 && A.ti && A.ti[2] === 71, A);
  await p.context().close();
  p = await open(); const Z = await look(p);
  ok('главный стиль приехал — ничего не сдвинулось и не сменило цвет', JSON.stringify(A) === JSON.stringify(Z), [A, Z]);

  console.log('[Б] плавность');
  const M = await p.evaluate(() => { const bad = new Set(), n = {}; document.getElementById('bootld').getAnimations({ subtree: true }).forEach(a => { n[a.animationName] = (n[a.animationName] || 0) + 1; a.effect.getKeyframes().forEach(k => Object.keys(k).forEach(x => { if (!['offset', 'computedOffset', 'easing', 'composite', 'transform', 'opacity'].includes(x)) bad.add(a.animationName + ':' + x); })); }); return { bad: [...bad], n }; });
  ok('двигаются только transform и opacity — движение не замирает, пока браузер занят', M.bad.length === 0 && M.n.bootJump === 3 && M.n.bootFlat === 3 && M.n.bootShine === 1, M);
  const S = await p.evaluate(() => { const e = document.getElementById('bootld'); return { t: e.textContent.trim(), bar: !!e.querySelector('[class*=bar]'), label: e.getAttribute('aria-label'), role: e.getAttribute('role') }; });
  ok('ни строк, ни полосы; для тех, кто слушает экран, — «Загрузка»', S.t === '' && !S.bar && S.label === 'Загрузка' && S.role === 'status', S);
  const H = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), e = document.getElementById('bootld'), d = () => getComputedStyle(e).display; bootShow(); await w(50); const a = d(); bootHide(); await w(1300); const z = d(); bootShow(); await w(50); const c = [d(), getComputedStyle(e).opacity]; bootHide(); return [a, z, ...c]; });
  ok('показать, спрятать и показать снова', H.join() === 'grid,none,grid,1', H);
  ok('без ошибок на странице', p.errs.length === 0, p.errs);
  await p.context().close();

  console.log('[В] темы, телефон и вход');
  p = await open({ th: 'light' }); const L = await look(p); ok('светлая тема — светлая заставка', /255, 255, 255/.test(L.bg) && /245, 244, 240/.test(L.bg), L.bg); await p.context().close();
  p = await open({ w: 320 }); const T = await look(p); ok('ширина 320: знак целиком на экране', T.mark[0] >= 0 && T.mark[0] + T.mark[2] <= 320, T.mark); await p.context().close();
  p = await open({ auth: false }); const N = await p.evaluate(() => { const main = [...document.querySelectorAll('style')].find(s => !s.id && s.textContent.length > 1e6); const late = [...document.querySelectorAll('style')].filter(s => s !== main && !['boot-css'].includes(s.id) && !(main.compareDocumentPosition(s) & 4)).map(s => s.id || s.textContent.slice(0, 40));
    return { boot: getComputedStyle(document.getElementById('bootld')).display, login: document.getElementById('page-login').getClientRects().length > 0, late }; });
  ok('без сессии заставки нет — сразу вход', N.boot === 'none' && N.login, N);
  const G = await p.evaluate(() => { const h = () => getComputedStyle(document.documentElement).backgroundColor, a = document.documentElement.dataset.theme, r = [h()]; document.documentElement.dataset.theme = 'light'; r.push(h()); document.documentElement.dataset.theme = a; return r; });
  ok('после загрузки у страницы нет своего фона — свечение «Стекла» и клиентского кабинета видно, лист при печати белый', G.every(x => x === 'rgba(0, 0, 0, 0)'), G);
  ok('стили, добавленные на ходу, стоят после главного', N.late.length === 0, N.late);
  await p.context().close();
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ✗ проба рухнула: ' + e.message); console.log('\n' + pass + ' ok · ' + (fail + 1) + ' fail'); process.exit(1); });
