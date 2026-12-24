/* probe_tglogin — кабинет внутри Telegram: вход по подписи, запоминание после пароля, выход, ссылки из уведомлений.

   [A] правила функции tg-login (core.mjs, чистые функции): подпись считаем здесь сами, по описанию Telegram
       (HMAC-SHA256: ключ = HMAC("WebAppData", токен), строка — поля по алфавиту), выдуманным токеном.
   [B] кнопки «Открыть …» в уведомлениях: tg-staff (cards.ts), Планёрка (card.mjs), кнопка меню бота.
   [C] кабинет живьём: подменяется только сеть (ответы Supabase и функции tg-login). На бумаге:
       первый запуск — «none» → форма входа с подсказкой; пароль → запрос «link» с токеном входа; следующий запуск — «ok» →
       одноразовый пропуск меняется на сессию, кабинет открыт без пароля; чужая сессия на том же устройстве не показывается;
       «Выйти» удаляет связь этого Telegram; подпись из адреса убрана сразу; ссылка ?op= открывает дело агентства. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FN = path.join(__dirname, '..', 'supabase', 'functions');
const TOKEN = '000000:проба';
const sign = (f, token = TOKEN) => { const p = new URLSearchParams(f), line = [...p.entries()].map(([k, v]) => k + '=' + v).sort().join('\n');
  const key = crypto.createHmac('sha256', 'WebAppData').update(token).digest(); p.set('hash', crypto.createHmac('sha256', key).update(line).digest('hex')); return p.toString(); };
const user = (id, o) => JSON.stringify(Object.assign({ id, first_name: 'Нур-Ислам' }, o));

(async () => {
  const M = await import(pathToFileURL(path.join(FN, 'tg-login', 'core.mjs')).href), now = 1798200000000, at = String(now / 1000 - 60);
  console.log('[A] подпись и вход');
  const good = sign({ auth_date: at, query_id: 'q', user: user(777) });
  ok('верная подпись — узнаём, кто открыл', JSON.stringify(await M.verify(good, TOKEN, now)) === '{"id":"777","name":"Нур-Ислам"}', await M.verify(good, TOKEN, now));
  ok('подпись с полем signature (новые клиенты) — тоже', (await M.verify(sign({ auth_date: at, signature: 'zz', user: user(777) }), TOKEN, now) || {}).id === '777');
  const no = async (n, d, t = TOKEN) => ok(n, await M.verify(d, t, now) === null);
  await no('подменили номер — отказ', good.replace('777', '778'));
  await no('подписано токеном другого бота — отказ', sign({ auth_date: at, user: user(777) }, '1:чужой'));
  await no('подписи больше часа — отказ', sign({ auth_date: String(now / 1000 - 3601), user: user(777) }));
  await no('подпись из будущего — отказ', sign({ auth_date: String(now / 1000 + 400), user: user(777) }));
  await no('без даты — отказ', sign({ user: user(777) }));
  await no('бот вместо человека — отказ', sign({ auth_date: at, user: user(777, { is_bot: true }) }));
  await no('повтор поля — отказ', good + '&user=' + encodeURIComponent(user(778)));
  await no('без токена бота не пускаем никого', good, '');
  const log = [], deps = { token: TOKEN, now: () => now, take: async id => { log.push('take' + id); return id === '777' ? { state: 'ok', email: 'o@t' } : id === '5' ? { state: 'password' } : { state: 'none' }; },
    ticket: async e => 'T:' + e, user: async j => j === 'J' ? 'u1' : null, link: async (u, t) => { log.push('link' + u + t); return u === 'u1' ? 'ok' : 'denied'; }, menu: async c => { log.push('menu' + c); return true; }, secretOk: async s => s === 'S' };
  const H = (r) => M.handle(r, deps);
  let r = await H({ action: 'login', initData: good });
  ok('связь есть — одноразовый пропуск; адрес учётной записи наружу не уходит', r.status === 200 && r.body.token_hash === 'T:o@t' && Object.keys(r.body).join() === 'state,token_hash');
  r = await H({ action: 'login', initData: sign({ auth_date: at, user: user(9) }) });
  ok('связи нет — «none», без пропуска', r.body.state === 'none' && !r.body.token_hash);
  ok('пароль сменили — «password»', (await H({ action: 'login', initData: sign({ auth_date: at, user: user(5) }) })).body.state === 'password');
  log.length = 0; r = await H({ action: 'login', initData: 'user=1' });
  ok('без подписи база даже не спрашивается', r.status === 401 && !log.length, log);
  ok('запомнить без входа по паролю нельзя', (await H({ action: 'link', initData: good, jwt: '' })).status === 401 && !log.length, log);
  r = await H({ action: 'link', initData: good, jwt: 'J' });
  ok('вошёл по паролю — запомнили за ним и поставили ему кнопку «Кабинет»', r.body.state === 'ok' && log.join() === 'linku1777,menu777', log);
  log.length = 0;
  ok('кнопку меню для всех ставит только служба', (await H({ action: 'menu', secret: 'x' })).status === 403 && !log.length && (await H({ action: 'menu', secret: 'S' })).body.ok && log.join() === 'menunull', log);
  ok('кнопка меню ведёт на detroyd.com', JSON.stringify(M.menuBody(null)) === '{"menu_button":{"type":"web_app","text":"Кабинет","web_app":{"url":"https://detroyd.com/"}}}' && M.menuBody('777').chat_id === 777);

  console.log('[B] кнопки в уведомлениях');
  const C = await import(pathToFileURL(path.join(FN, 'tg-staff', 'cards.ts')).href);
  const T = '11111111-1111-4111-8111-111111111111', P = '22222222-2222-4222-8222-222222222222', S = '33333333-3333-4333-8333-333333333333';
  const url = b => b.text + ' ' + b.web_app.url.replace('https://detroyd.com/', '');
  ok('задача проекта — в её проект, дело агентства — в Планёрку', url(C.openButton({ task_id: T, project_id: P })) === `Открыть задачу ?p=${P}&task=${T}` && url(C.openButton({ task_id: T, project_id: null })) === `Открыть задачу ?op=${T}`);
  ok('этап — на вкладку этапов; ничего не известно или мусор — просто кабинет', url(C.openButton({ stage_id: S, project_id: P })) === `Открыть этап ?p=${P}&t=stages` && url(C.openButton(null)) === 'Открыть кабинет ' && url(C.openButton({ task_id: 'x&y' })) === 'Открыть кабинет ');
  ok('кнопки решения остаются первыми, «Открыть» — ниже', JSON.stringify(C.withOpen({ inline_keyboard: [['a']] }, 'b')) === '{"inline_keyboard":[["a"],["b"]]}');
  const PL = await import(pathToFileURL(path.join(FN, 'tg-planner', 'card.mjs')).href);
  ok('утренняя сводка — с кнопкой «Открыть Планёрку», и с баннером, и без', [PL.tgCall('1', 't', 'https://x/b.png'), PL.tgCall('1', 't', null)].every(c => c.body.reply_markup.inline_keyboard[0][0].web_app.url === 'https://detroyd.com/?section=planner'));

  console.log('[C] кабинет');
  const b = await chromium.launch(), errs = [];
  const U = { u1: { id: 'u1', email: 'o@t', aud: 'authenticated', role: 'authenticated' }, u2: { id: 'u2', email: 'm@t', aud: 'authenticated', role: 'authenticated' } };
  const jwt = id => ['{"alg":"HS256"}', JSON.stringify({ sub: id, exp: 4102444800, role: 'authenticated' }), 's'].map(x => Buffer.from(x).toString('base64url')).join('.');
  const ses = id => ({ access_token: jwt(id), token_type: 'bearer', expires_in: 9e6, expires_at: 4102444800, refresh_token: 'r' + id, user: U[id] });
  const W = { calls: [], state: 'none' };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tashkent' });
  await ctx.route('**/*.supabase.co/**', async rt => { const q = rt.request(), u = new URL(q.url()), J = (x, s = 200) => rt.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(x) });
    if (q.method() === 'OPTIONS') return J({});
    if (u.pathname.endsWith('/functions/v1/tg-login')) { const d = q.postDataJSON(); W.calls.push(d.action + (d.initData ? '+' : '-') + ((q.headers().authorization || '').includes(jwt('u1')) ? 'u1' : '')); return J(d.action === 'login' ? (W.state === 'ok' ? { state: 'ok', token_hash: 'TH' } : { state: W.state }) : { state: 'ok' }); }
    if (u.pathname.endsWith('/auth/v1/verify')) { W.calls.push('verify:' + q.postDataJSON().token_hash); return J(ses('u1')); }
    if (u.pathname.endsWith('/auth/v1/token')) return J(ses('u1'));
    if (u.pathname.startsWith('/auth/v1/')) return J(u.pathname.endsWith('/user') ? U.u1 : {});
    if (u.pathname.endsWith('/rest/v1/_tg_logins')) { W.calls.push(q.method() + u.search); return J(q.method() === 'GET' ? [{ tg_user_id: '777', tg_name: 'Нур-Ислам <b>', last_at: '2026-12-25T05:00:00Z' }] : []); }
    if (u.pathname.endsWith('/rest/v1/profiles')) { const one = (q.headers().accept || '').includes('object'), me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', full_name: 'Нур-Ислам', permissions: {} }; return J(one ? me : [me]); }
    return J((q.headers().accept || '').includes('object') ? {} : []); });
  const frag = '#tgWebAppData=' + encodeURIComponent(sign({ auth_date: at, user: user(777) })) + '&tgWebAppVersion=8.0&tgWebAppPlatform=ios';
  const open = async (q = '') => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.addInitScript(() => { window.__tg = []; window.TelegramWebviewProxy = { postEvent: (t, d) => window.__tg.push([t, JSON.parse(d)]) }; });
    await p.goto('http://127.0.0.1:8897/index.html' + q + frag, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500); return p; };
  const on = p => p.evaluate(() => document.getElementById('app-ag').classList.contains('on'));
  let p = await open();
  ok('первый запуск — форма входа с подсказкой «Войдите один раз…»', !await on(p) && await p.evaluate(() => { const e = document.getElementById('lg-tg'); return !e.hidden && /Войдите один раз/.test(e.textContent); }));
  ok('подпись Telegram из адреса убрана', await p.evaluate(() => !location.href.includes('tgWebAppData')));
  ok('Telegram получил «готово», окно на весь экран, прокрутка его не сворачивает', await p.evaluate(() => ['web_app_ready', 'web_app_expand', 'web_app_setup_swipe_behavior', 'web_app_set_header_color'].every(t => __tg.some(x => x[0] === t))));
  await p.fill('#lg-login', 'o@t'); await p.fill('#lg-pass', 'x1'); await p.evaluate(() => doLogin()); await p.waitForTimeout(3000);
  ok('вошли по паролю — кабинет открыт, вход запомнен с токеном этого человека', await on(p) && W.calls.join() === 'login+,link+u1', W.calls); await p.close();
  W.calls.length = 0; p = await open('?op=t9');
  ok('снова открыли на этом устройстве — кабинет сразу, без запросов к функции входа', await on(p) && !W.calls.length, W.calls);
  ok('в окне Telegram кнопка «Назад» скрыта на «Сегодня»… и появляется в разделе', await p.evaluate(async () => { mbToday(true); tgwSync(); const a = tgwCan(); agNav('team'); mbToday(false); tgwSync(); const v = tgwCan(); return !a && v && __tg.filter(x => x[0] === 'web_app_setup_back_button').slice(-1)[0][1].is_visible === true; }));
  await p.evaluate(() => window.Telegram.WebView.receiveEvent('back_button_pressed', null)); await p.waitForTimeout(500);
  ok('«Назад» из раздела возвращает на «Сегодня»', await p.evaluate(() => mbOn()));
  await p.evaluate(() => { pd2Open('<div class="modal"><p>окно</p></div>'); }); await p.waitForTimeout(300); await p.evaluate(() => tgwBack()); await p.waitForTimeout(600);
  ok('«Назад» при открытом окне закрывает окно', await p.evaluate(() => !document.querySelector('#ov-pd2.on')));
  ok('ссылку наружу открывает сам Telegram', await p.evaluate(() => { __tg.length = 0; const w = window.open('https://example.com/a', '_blank'); window.open('https://t.me/bot?start=1'); return !!w && JSON.stringify(__tg) === '[["web_app_open_link",{"url":"https://example.com/a"}],["web_app_open_tg_link",{"path_full":"/bot?start=1"}]]'; }), await p.evaluate(() => __tg));
  await p.evaluate(() => myProfileOpen('tg')); await p.waitForTimeout(700);
  ok('в профиле видно, какой Telegram открывает кабинет; имя экранировано', await p.evaluate(() => { const e = document.getElementById('tgw-list'); return e.querySelectorAll('.tgw-r').length === 1 && e.querySelector('b').textContent === 'Нур-Ислам <b>'; }));
  await p.evaluate(() => pd2Close()); W.calls.length = 0; await p.evaluate(() => logout()); await p.waitForTimeout(1200);
  ok('«Выйти» снимает связь именно этого Telegram', !await on(p) && W.calls.some(c => /^DELETE.*tg_user_id=eq\.777/.test(c)) && await p.evaluate(() => !localStorage.getItem('tgw_uid')), W.calls); await p.close();
  W.calls.length = 0; W.state = 'ok'; p = await open();
  ok('связь есть, сессии нет — пропуск меняется на сессию, кабинет открыт без пароля', await on(p) && W.calls.slice(0, 2).join() === 'login+,verify:TH', W.calls);
  await p.evaluate(() => localStorage.setItem('tgw_uid', '888')); await p.close(); W.calls.length = 0; W.state = 'none'; p = await open();
  ok('на устройстве осталась сессия другого Telegram — её не показываем, спрашиваем пароль', !await on(p) && W.calls[0] === 'login+', W.calls); await p.close();
  W.state = 'password'; p = await open();
  ok('пароль сменили — форма объясняет, почему просит снова', await p.evaluate(() => /Пароль изменился/.test(document.getElementById('lg-tg').textContent))); await p.close();
  const c2 = await b.newContext({ viewport: { width: 1300, height: 900 } }), q = await c2.newPage(); await q.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await q.waitForTimeout(1500);
  ok('в обычном браузере ничего этого нет: ни подсказки, ни подмены ссылок', await q.evaluate(() => !TGW.on && document.getElementById('lg-tg').hidden && /native code/.test(String(window.open))));
  ok('ошибок в консоли нет', !errs.length, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
