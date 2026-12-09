/* probe_ssw — вход сменился в другой вкладке.

   Вход общий на весь браузер. Две вкладки — две настоящие страницы одного
   контекста; сессию во вкладке B пишет настоящий клиент Supabase (тем же
   форматом, что и при входе), а событие storage между вкладками шлёт браузер.
   Сеть наружу перекрыта: проба ничего не отправляет в базу.

   Проверяем то, что видит и может человек во вкладке A:
   — другой аккаунт в B → окно «другой аккаунт», кабинет под ним неживой:
     клавиатура не уходит за окно, запросы к базе не уходят вовсе;
   — вход в B начинается с выхода → окно не врёт «вы вышли»: тот же человек —
     окна нет, другой — «другой аккаунт»;
   — выход в B → «вы вышли», но не раньше, чем станет ясно, что это не вход;
   — обновление токена того же человека, экран входа → ничего;
   — вкладка пропустила событие (была заморожена) → узнаёт при возврате;
   — полноэкранный режим снимается, иначе окна не видно;
   — сама вкладка из аккаунта не выходит: ключ входа не тронут;
   — кнопка обновляет страницу. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.route(/supabase\.co/, r => r.abort());
  const A = await ctx.newPage(), B = await ctx.newPage();
  const errs = []; for (const p of [A, B]) p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  for (const p of [A, B]) await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await A.waitForTimeout(1200);

  /* B: войти / выйти настоящим клиентом. */
  const login = (id) => B.evaluate(async (id) => {
    const now = Math.floor(Date.now() / 1000);
    await SB.auth._saveSession({ access_token: 'h.' + btoa(JSON.stringify({ sub: id, exp: now + 3600 })) + '.s', refresh_token: 'r-' + id,
      token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user: { id, aud: 'authenticated', email: id + '@x.app' } });
  }, id);
  const logout = () => B.evaluate(async () => { await SB.auth._removeSession(); });
  const KEY = await B.evaluate(() => SB.auth.storageKey);

  /* A: открытый кабинет; выход подсмотрен. */
  /* Каждый сценарий — с чистого листа: окно, его состояние и отложенная проверка
     прошлого сценария сброшены (в жизни это делает перезагрузка страницы). */
  const open = async (role) => { await A.waitForTimeout(300); return A.evaluate((role) => {
    _sswKind = ''; clearTimeout(_sswT);
    for (const el of document.querySelectorAll('[inert]')) el.inert = false;
    const o = document.getElementById('ssw'); if (o) o.remove();
    window.__signOut = 0; SB.auth.signOut = async () => { window.__signOut++; return { error: null }; };
    window.tMe = () => ({ id: role === 'client' ? 'c1' : 'u1', role: role || 'agency_owner' });
    document.getElementById('page-login').classList.add('hidden');
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById(role === 'client' ? 'app-cl' : 'app-ag').classList.add('on');
  }, role); };
  /* Окно показывается или нет — ждём явно, без секундомера. */
  const shown = (re, ms) => A.waitForFunction(re => { const h = document.querySelector('#ssw h3'); return !!h && new RegExp(re).test(h.textContent); }, re, { timeout: ms || 4000 }).then(() => true, () => false);
  const none = () => A.evaluate(() => !document.getElementById('ssw'));

  console.log('[A] тот же человек');
  await login('u1'); await open();
  await login('u1'); await A.waitForTimeout(300);
  ok('обновился токен того же человека — кабинет работает дальше', await none());

  console.log('\n[B] другой аккаунт');
  await login('c7');
  ok('вошли в другой аккаунт в соседней вкладке — сразу окно «другой аккаунт»', await shown('другой аккаунт', 1500));
  const S = await A.evaluate(async (KEY) => {
    const box = document.getElementById('ssw'), go = box.querySelector('.ssw-go'), r = go.getBoundingClientRect();
    const c = document.elementFromPoint(innerWidth / 2, r.top + r.height / 2);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); document.body.dispatchEvent(esc);
    let q = null; try { const res = await SB.from('projects').select('id').limit(1); q = res.error && res.error.message; } catch (e) { q = String(e.message || e); }
    return { поверх: box.contains(c), фокус: document.activeElement === go, фон: document.getElementById('app-ag').inert === true, escОстановлен: esc.defaultPrevented,
      запрос: q, выход: window.__signOut, ключ: localStorage.getItem(KEY) && JSON.parse(localStorage.getItem(KEY)).user.id, кнопка: go.textContent };
  }, KEY);
  ok('окно поверх кабинета, кнопка «Обновить страницу» в фокусе', S.поверх && S.фокус && /Обновить страницу/.test(S.кнопка), S);
  ok('кабинет под окном неживой: фон отключён, Tab и Esc за окно не уходят', S.фон && S.фокус && S.escОстановлен, S);
  ok('запросы этой вкладки к базе остановлены — от чужого имени ничего не сохранится', /Вход сменился в другой вкладке/.test(S.запрос || ''), S.запрос);
  ok('из аккаунта вкладка не выходит — вход соседней вкладки цел', S.выход === 0 && S.ключ === 'c7', S);
  ok('второе событие второе окно не открывает', await A.evaluate(() => document.querySelectorAll('#ssw').length === 1));

  console.log('\n[C] вход в соседней вкладке начинается с выхода');
  await login('u1'); await open();
  await logout(); await A.waitForTimeout(400); await login('u1');
  await A.waitForTimeout(2600);
  ok('вышли и вошли тем же человеком — окна нет', await none());
  await logout(); await A.waitForTimeout(400); await login('c8');
  ok('вышли и вошли другим — «другой аккаунт», а не «вы вышли»', await shown('другой аккаунт', 1500));

  console.log('\n[D] выход');
  await login('u1'); await open();
  await logout();
  ok('сразу после выхода окна ещё нет — это может быть начало входа', await none());
  ok('выход без входа — «вы вышли в другой вкладке»', await shown('вышли в другой вкладке', 4000));
  await login('u1');
  ok('вошли обратно тем же — окно честно говорит «вход обновился»: вкладка уже остановлена', await shown('Вход обновился', 1500));

  console.log('\n[E] пропущенное событие и экран входа');
  await login('u1'); await open();
  await A.evaluate(() => { localStorage.setItem(SB.auth.storageKey, JSON.stringify({ access_token: 'x', user: { id: 'c9' } })); });   // своя вкладка: storage не придёт
  ok('пока не вернулись на вкладку — окна нет (событие пропущено)', await none());
  await A.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  ok('вернулись на вкладку — узнала о смене сама', await shown('другой аккаунт', 1500));
  await login('u1'); await A.waitForTimeout(300); await A.evaluate(() => { _sswKind = ''; clearTimeout(_sswT); for (const el of document.querySelectorAll('[inert]')) el.inert = false; const o = document.getElementById('ssw'); if (o) o.remove();
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); document.getElementById('page-login').classList.remove('hidden'); });
  await login('c9'); await A.waitForTimeout(300);
  ok('на экране входа окна нет — вкладка и так ничей кабинет не показывает', await none());

  console.log('\n[F] полноэкранный режим, клиент, телефон');
  await login('c1'); await open('client');
  await A.evaluate(() => { window.__exitFs = 0; const el = document.getElementById('content-cl');
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => el });
    document.exitFullscreen = () => { window.__exitFs++; return Promise.resolve(); }; });
  await login('u1');
  ok('у клиента — то же: агентство вошло в соседней вкладке, кабинет закрыт', await shown('другой аккаунт', 1500));
  ok('полноэкранный режим (плеер PDF, таблица) снят — иначе окна не видно', await A.evaluate(() => window.__exitFs === 1));

  await A.setViewportSize({ width: 375, height: 640 });
  const N = await A.evaluate(() => { const r = document.querySelector('#ssw .ssw-card').getBoundingClientRect(); return { l: r.left, r: r.right, W: innerWidth }; });
  ok('на телефоне окно целиком на экране', N.l >= 0 && N.r <= N.W, N);

  const nav = A.waitForEvent('load');
  await A.click('#ssw .ssw-go');
  await nav; await A.waitForTimeout(300);
  ok('кнопка обновляет страницу — окна после неё нет', await none());

  ok('без ошибок на страницах', errs.length === 0, errs);
  await b.close();
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  process.exit(fail ? 1 : 0);
})();
