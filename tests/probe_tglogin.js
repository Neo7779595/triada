/* probe_tglogin — кабинет внутри Telegram: вход по подписи, запоминание после пароля, выход, ссылки из уведомлений.

   [A] правила функции tg-login (core.mjs, чистые функции): подпись считаем здесь сами, по описанию Telegram
       (HMAC-SHA256: ключ = HMAC("WebAppData", токен), строка — поля по алфавиту), выдуманным токеном.
   [B] кнопки «Открыть …» в уведомлениях: tg-staff (cards.ts), Планёрка (card.mjs), кнопка меню бота.
   [C] кабинет живьём: подменяется только сеть (ответы Supabase и функции tg-login). На бумаге:
       первый запуск — «none» → форма входа с подсказкой; пароль → окно с кодом из бота (ask, link — с токеном входа); следующий запуск — «ok» →
       одноразовый пропуск меняется на сессию, кабинет открыт без пароля; чужая сессия на том же устройстве не показывается;
       «Выйти» снимает связь этого Telegram через функцию, по подписи; ссылка с чужой подписью в обычном браузере и два поля подписи в адресе — ничего не делают; подпись из адреса убрана сразу; ссылка ?op= открывает дело агентства. */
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
  await no('войти подписью старше 10 минут нельзя', sign({ auth_date: String(now / 1000 - 601), user: user(777) }));
  ok('запомнить — до часа, пока набирают пароль; забыть — до суток', M.AGE.link === 3600 && M.AGE.forget === 86400 && (await M.verify(sign({ auth_date: String(now / 1000 - 3599), user: user(777) }), TOKEN, now, M.AGE.link) || {}).id === '777');
  await no('подпись из будущего — отказ', sign({ auth_date: String(now / 1000 + 400), user: user(777) }));
  await no('без даты — отказ', sign({ user: user(777) }));
  await no('бот вместо человека — отказ', sign({ auth_date: at, user: user(777, { is_bot: true }) }));
  await no('повтор поля — отказ', good + '&user=' + encodeURIComponent(user(778)));
  await no('без токена бота не пускаем никого', good, '');
  const J = (sec, m = 'password') => ['{}', JSON.stringify({ amr: [{ method: m, timestamp: now / 1000 - sec }] }), 's'].map(x => Buffer.from(x).toString('base64url')).join('.'), S64 = 's'.repeat(64);
  const log = [], deps = { tokens: ['0:пустой', TOKEN], now: () => now, take: async id => { log.push('take' + id); return id === '777' ? { state: 'ok', email: 'o@t' } : id === '5' ? { state: 'password' } : { state: 'none' }; }, forget: async id => { log.push('forget' + id); }, code: () => '012345', say: async (c, t, kb) => { log.push('say' + c); deps.said = t; deps.kb = kb; return !deps.mute; },
    ticket: async e => 'T:' + e, user: async j => j ? 'u1' : null, ask: async (u, t, c) => { log.push('ask' + u + t + c); return 'ok'; }, link: async (u, t, n, c) => { log.push('link' + u + t); return c === '012345' ? 'ok' : 'code'; }, menu: async c => { log.push('menu' + c); return true; }, secretOk: async s => { log.push('secret'); return s === S64; } };
  const H = (r) => M.handle(r, deps);
  let r = await H({ action: 'login', initData: good });
  ok('связь есть — одноразовый пропуск; адрес учётной записи наружу не уходит', r.status === 200 && r.body.token_hash === 'T:o@t' && Object.keys(r.body).join() === 'state,token_hash');
  r = await H({ action: 'login', initData: sign({ auth_date: at, user: user(9) }) });
  ok('связи нет — «none», без пропуска', r.body.state === 'none' && !r.body.token_hash);
  ok('пароль сменили — «password»', (await H({ action: 'login', initData: sign({ auth_date: at, user: user(5) }) })).body.state === 'password');
  log.length = 0; r = await H({ action: 'login', initData: 'user=1' });
  ok('без подписи база даже не спрашивается', r.status === 401 && !log.length, log);
  ok('без входа ни код, ни запоминание', (await H({ action: 'ask', initData: good, jwt: '' })).status === 401 && (await H({ action: 'link', initData: good, jwt: '' })).status === 401 && !log.length, log);
  ok('украденная сессия Telegram не привяжет: пароль давно (16 минут) или вход был по пропуску', (await H({ action: 'ask', initData: good, jwt: J(960) })).body.error === 'password' && (await H({ action: 'link', initData: good, jwt: J(10, 'otp'), code: '012345' })).body.error === 'password' && !log.length, log);
  r = await H({ action: 'ask', initData: good, jwt: J(10) });
  ok('после пароля код уходит в тот Telegram, что подписал, — и только туда; в ответе кода нет', r.body.state === 'sent' && log.join() === 'asku1777012345,say777' && /012345/.test(deps.said) && deps.kb.inline_keyboard[0][0].web_app.url === 'https://detroyd.com/?tgk=012345' && !JSON.stringify(r).includes('012345'), [log, r]);
  ok('в сообщении с кодом нет имени и адреса учётной записи', !/o@t|u1|Нур/.test(deps.said));
  deps.mute = 1; ok('бот не может написать первым — «start»', (await H({ action: 'ask', initData: good, jwt: J(10) })).body.state === 'start'); deps.mute = 0; log.length = 0;
  ok('неверный код — не запоминаем и кнопку не ставим', (await H({ action: 'link', initData: good, jwt: J(10), code: '999999' })).body.state === 'code' && log.join() === 'linku1777', log); log.length = 0;
  r = await H({ action: 'link', initData: good, jwt: J(10), code: '012 345' });
  ok('верный код — запомнили и поставили этому человеку кнопку «Кабинет»', r.body.state === 'ok' && log.join() === 'linku1777,menu777', log);
  log.length = 0; await H({ action: 'forget', initData: good });
  ok('«Выйти» — по подписи, без сессии', log.join() === 'forget777', log); log.length = 0;
  ok('кнопку меню для всех ставит только служба; короткий секрет до базы не доходит', (await H({ action: 'menu', secret: 'x' })).status === 403 && !log.length && (await H({ action: 'menu', secret: 'z'.repeat(64) })).status === 403 && (await H({ action: 'menu', secret: S64 })).body.ok && log.slice(-1)[0] === 'menunull', log);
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
  const T0 = Math.floor(Date.now() / 1000) - 5, jwt = id => ['{"alg":"HS256"}', JSON.stringify({ sub: id, exp: 4102444800, role: 'authenticated', amr: [{ method: 'password', timestamp: T0 }] }), 's'].map(x => Buffer.from(x).toString('base64url')).join('.');
  const ses = id => ({ access_token: jwt(id), token_type: 'bearer', expires_in: 9e6, expires_at: 4102444800, refresh_token: 'r' + id, user: U[id] });
  const W = { calls: [], state: 'none' };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tashkent' });
  await ctx.route('**/*.supabase.co/**', async rt => { const q = rt.request(), u = new URL(q.url()), J = (x, s = 200) => rt.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(x) });
    if (q.method() === 'OPTIONS') return J({});
    if (u.pathname.endsWith('/functions/v1/tg-login')) { const d = q.postDataJSON(); W.calls.push(d.action + (d.initData ? '+' : '-') + ((q.headers().authorization || '').includes(jwt('u1')) ? 'u1' : '')); return J(d.action === 'login' ? (W.state === 'ok' ? { state: 'ok', token_hash: 'TH' } : { state: W.state }) : d.action === 'ask' ? { state: W.ask || 'sent' } : d.action === 'link' ? { state: W.link || (d.code === '012345' ? 'ok' : 'code') } : { state: 'ok' }); }
    if (u.pathname.endsWith('/auth/v1/verify')) { W.calls.push('verify:' + q.postDataJSON().token_hash); return J(ses('u1')); }
    if (u.pathname.endsWith('/auth/v1/token')) return J(ses('u1'));
    if (W.hang && u.pathname.endsWith('/logout')) return;
    if (u.pathname.startsWith('/auth/v1/')) return J(u.pathname.endsWith('/user') ? U.u1 : {});
    if (u.pathname.endsWith('/rest/v1/_tg_logins')) { W.calls.push(q.method() + u.search); return J(q.method() === 'GET' && !W.gone && !W.none ? [{ tg_user_id: '777', tg_name: 'Нур-Ислам <b>', last_at: '2026-12-25T05:00:00Z' }] : []); }
    if (u.pathname.endsWith('/rest/v1/profiles')) { const one = (q.headers().accept || '').includes('object'), me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', full_name: 'Нур-Ислам', permissions: {} }; return J(one ? me : [me]); }
    return J((q.headers().accept || '').includes('object') ? {} : []); });
  const frag = '#tgWebAppData=' + encodeURIComponent(sign({ auth_date: at, user: user(777) })) + '&tgWebAppVersion=8.0&tgWebAppPlatform=ios';
  const open = async (q = '', fr = frag, bridge = true) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.addInitScript(b => { window.__tg = []; if (b) window.TelegramWebviewProxy = { postEvent: (t, d) => window.__tg.push([t, JSON.parse(d)]) }; }, bridge);
    await p.goto('http://127.0.0.1:8897/index.html' + q + fr, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500); return p; };
  const on = p => p.evaluate(() => document.getElementById('app-ag').classList.contains('on'));
  let p = await open();
  ok('первый запуск — форма входа с подсказкой «Войдите один раз…»', !await on(p) && await p.evaluate(() => { const e = document.getElementById('lg-tg'); return !e.hidden && /Войдите один раз/.test(e.textContent); }));
  ok('подпись Telegram из адреса убрана', await p.evaluate(() => !location.href.includes('tgWebAppData')));
  ok('Telegram получил «готово», окно на весь экран, прокрутка его не сворачивает', await p.evaluate(() => ['web_app_ready', 'web_app_expand', 'web_app_setup_swipe_behavior', 'web_app_set_header_color'].every(t => __tg.some(x => x[0] === t))));
  await p.fill('#lg-login', 'o@t'); await p.fill('#lg-pass', 'x1'); await p.evaluate(() => doLogin()); await p.waitForTimeout(3000);
  ok('вошли по паролю — сразу кабинет: ни кода, ни окон поверх, бот ничего не шлёт', await on(p) && W.calls.join() === 'login+' && await p.evaluate(() => !document.getElementById('tgx-dlg')), W.calls);
  await p.close(); W.calls.length = 0; p = await open(); await p.waitForTimeout(1200);
  ok('закрыли и открыли снова на этом телефоне — кабинет сразу, без пароля, кода и окон', await on(p) && !W.calls.some(c => /\+/.test(c)) && await p.evaluate(() => !document.getElementById('tgx-dlg')), W.calls);
  W.none = 1; await p.evaluate(() => myProfileOpen('tg')); await p.waitForSelector('#tgx-list .pm2-tg-act', { state: 'attached' });
  await p.waitForTimeout(700);
  ok('профиль на телефоне: раздел «Telegram» виден целиком, без прокрутки в узкой щели', await p.evaluate(() => { const v = document.getElementById('pm3-view'), b = document.querySelector('#tgx-list .pm2-tg-act').getBoundingClientRect(), r = v.getBoundingClientRect(); return v.scrollHeight <= v.clientHeight + 1 && b.bottom <= r.bottom; }), await p.evaluate(() => { const v = document.getElementById('pm3-view'); return [v.scrollHeight, v.clientHeight]; }));
  await p.click('#tgx-list .pm2-tg-act'); await p.waitForTimeout(400); W.none = 0;
  ok('вход без пароля на новых устройствах — по просьбе, из профиля', await p.evaluate(() => /на всех устройствах/.test(document.getElementById('tgx-dlg').innerText)));
  W.ask = 'start'; await p.click('#tgx-dlg .on'); await p.waitForTimeout(400);
  ok('бот ещё не может писать — просим разрешение в самом Telegram', await p.evaluate(() => __tg.some(x => x[0] === 'web_app_request_write_access') && /Разрешите боту/.test(document.getElementById('tgx-dlg').innerText)));
  W.ask = 'sent'; await p.evaluate(() => window.Telegram.WebView.receiveEvent('write_access_requested', { status: 'allowed' })); await p.waitForTimeout(500);
  ok('бот прислал кнопку — окно ведёт к ней и предупреждает: чужой код не вводить', await p.evaluate(() => /Нажмите кнопку в сообщении бота/.test(document.getElementById('tgx-dlg').innerText) && /прислал другой человек или другой бот — не вводите/.test(document.getElementById('tgx-dlg').innerText)));
  await p.click('#tgx-dlg .on'); ok('«Открыть чат с ботом» открывает чат, кабинет не закрывая', await p.evaluate(() => __tg.some(x => x[0] === 'web_app_open_tg_link' && x[1].path_full === '/triadahunterbot')));
  await p.fill('#tgx-code', '111111'); await p.waitForTimeout(500);
  ok('код можно и вписать: неверный — остаёмся в окне', await p.evaluate(() => /не подошёл/.test(document.getElementById('tgx-err').textContent)));
  W.link = 'expired'; await p.fill('#tgx-code', '222222'); await p.waitForTimeout(500);
  ok('кнопка устарела — предлагаем прислать новую, старое ожидание снято', await p.evaluate(() => /больше не действует/.test(document.getElementById('tgx-dlg').innerText) && !localStorage.getItem('tgx_code'))); W.link = '';
  await p.click('#tgx-dlg .on'); await p.waitForTimeout(400);
  await p.evaluate(() => tgxBack()); await p.close(); W.calls.length = 0; p = await open('?tgk=012345'); await p.waitForTimeout(900);
  ok('кнопка бота: код уже вписан, набирать нечего; сам вход не включается — видно, чей это Telegram (имя и номер); из адреса код убран', !W.calls.some(c => /^link/.test(c)) && await p.evaluate(() => /Нур-Ислам\s+ID 777/.test(document.getElementById('tgx-dlg').innerText) && !document.querySelector('#tgx-dlg input:not([type=hidden])') && !/tgk/.test(location.href)), W.calls);
  await p.click('#tgx-dlg .on'); await p.waitForTimeout(600);
  ok('«Подтвердить» — одно нажатие, вход запомнен за этим человеком', await p.evaluate(() => !document.getElementById('tgx-dlg') && localStorage.getItem('tgx_uid') === '777:u1:1') && W.calls.some(c => c === 'link+u1'), W.calls);
  await p.evaluate(() => { localStorage.setItem('tgx_uid', '777:u1:0'); }); await p.close(); W.calls.length = 0; p = await open('?tgk=012345'); await p.waitForTimeout(900);
  ok('подложенная ссылка с кодом, которого на этом устройстве не просили, ничего не включает', await on(p) && !W.calls.some(c => /link/.test(c)) && await p.evaluate(() => !document.getElementById('tgx-dlg')), W.calls);
  /* клиентский кабинет: карточки там полупрозрачные, окно — нет */
  ok('окно Telegram непрозрачно в каждом кабинете и теме', await p.evaluate(() => { tgxDlgOpen(); const c = document.body.className, r = []; for (const k of ['m-cl', 'd-cl', 'ag-cl', '']) for (const t of ['dark', 'light', 'glass']) { thSet(t); document.body.className = k; const m = getComputedStyle(document.querySelector('.tgx-p')).backgroundColor.match(/[\d.]+/g).map(Number); if (m.length > 3 && m[3] < 1) r.push(k + '/' + t + ' ' + m); } document.body.className = c; tgxDlgClose(); return r.join() || 'ok'; }) === 'ok');
  await p.evaluate(() => localStorage.setItem('tgx_uid', '777:u1:1')); await p.close();
  W.calls.length = 0; p = await open('?op=t9');
  ok('снова открыли на этом устройстве — кабинет сразу, без функции входа; связь проверена', await on(p) && !W.calls.some(c => /login|link|verify/.test(c)) && W.calls.some(c => /^GET.*tg_user_id=eq\.777/.test(c)), W.calls);
  ok('в окне Telegram кнопка «Назад» скрыта на «Сегодня»… и появляется в разделе', await p.evaluate(async () => { mbToday(true); tgxSync(); const a = tgxCan(); agNav('team'); mbToday(false); tgxSync(); const v = tgxCan(); return !a && v && __tg.filter(x => x[0] === 'web_app_setup_back_button').slice(-1)[0][1].is_visible === true; }));
  await p.evaluate(() => window.Telegram.WebView.receiveEvent('back_button_pressed', null)); await p.waitForTimeout(500);
  ok('«Назад» из раздела возвращает на «Сегодня»', await p.evaluate(() => mbOn()));
  await p.evaluate(() => { pd2Open('<div class="modal"><p>окно</p></div>'); }); await p.waitForTimeout(300); await p.evaluate(() => tgxBack()); await p.waitForTimeout(600);
  ok('«Назад» при открытом окне закрывает окно', await p.evaluate(() => !document.querySelector('#ov-pd2.on')));
  await p.evaluate(() => { ntfOpen(); }); await p.waitForTimeout(400); await p.evaluate(() => tgxBack()); await p.waitForTimeout(400);
  ok('«Назад» закрывает панель уведомлений, раздел не меняется', await p.evaluate(() => !document.querySelector('#ntf-panel.on') && mbOn()));
  ok('пустое окно «под файл» — null, как если бы его заблокировали', await p.evaluate(() => window.open('') === null && window.open('about:blank') === null));
  ok('файл, который телефонный Telegram не сохранит, — с подсказкой', await p.evaluate(() => { let t = ''; const o = window.toast; window.toast = toast = m => { t = m; }; const a = document.createElement('a'); a.href = 'blob:x'; a.download = 'a'; a.click(); window.toast = toast = o; return /Откройте detroyd.com в браузере/.test(t); }));
  ok('ссылку наружу открывает сам Telegram', await p.evaluate(() => { __tg.length = 0; const w = window.open('https://example.com/a', '_blank'); window.open('https://t.me/bot?start=1'); return !!w && JSON.stringify(__tg) === '[["web_app_open_link",{"url":"https://example.com/a"}],["web_app_open_tg_link",{"path_full":"/bot?start=1"}]]'; }), await p.evaluate(() => __tg));
  await p.evaluate(() => myProfileOpen('tg')); await p.waitForTimeout(700);
  ok('в профиле видно, какой Telegram открывает кабинет; имя экранировано', await p.evaluate(() => { const e = document.getElementById('tgx-list'); return e.querySelectorAll('.tgx-r').length === 1 && e.querySelector('b').textContent === 'Нур-Ислам <b>'; }));
  await p.evaluate(() => pd2Close()); W.calls.length = 0; await p.evaluate(() => logout()); await p.waitForTimeout(1200);
  ok('«Выйти» снимает связь по подписи; обновление страницы само не входит', !await on(p) && W.calls.some(c => /^forget\+/.test(c)) && await p.evaluate(() => !localStorage.getItem('tgx_uid')), W.calls);
  W.state = 'ok'; W.calls.length = 0; await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2000);
  ok('после «Выйти» обновили страницу — форма входа, а не автоматический вход; режим Telegram жив', !await on(p) && !W.calls.some(c => /^login/.test(c)) && await p.evaluate(() => TGX.on), W.calls); await p.close();
  W.calls.length = 0; W.state = 'ok'; p = await open();
  ok('связь есть, сессии нет — пропуск меняется на сессию, кабинет открыт без пароля', await on(p) && W.calls.slice(0, 2).join() === 'login+,verify:TH', W.calls);
  await p.evaluate(() => localStorage.setItem('tgx_uid', '888:u1:1')); await p.close(); W.calls.length = 0; W.state = 'none'; p = await open();
  ok('на устройстве осталась сессия другого Telegram — её не показываем, спрашиваем пароль', !await on(p) && W.calls[0] === 'login+', W.calls); await p.close();
  W.state = 'ok'; W.calls.length = 0; p = await open();
  ok('и к этому Telegram привязан вход — молча не меняем, а спрашиваем', !await on(p) && await p.evaluate(() => /Открыть другой кабинет/.test((document.getElementById('tgx-dlg') || {}).innerText || '')) && !W.calls.some(c => /^verify/.test(c)), W.calls);
  await p.evaluate(() => tgxBack()); await p.waitForTimeout(500);
  ok('«Назад» — это «Отмена»: форма входа, прежняя сессия на устройстве цела', !await on(p) && await p.evaluate(() => Object.keys(localStorage).some(k => /auth-token$/.test(k)) && localStorage.getItem('tgx_uid') === '888:u1:1')); await p.close();
  p = await open(); await p.click('#tgx-dlg [data-y]'); await p.waitForTimeout(2500);
  ok('согласились — открыт кабинет этого Telegram', await on(p) && await p.evaluate(() => localStorage.getItem('tgx_uid') === '777:u1:1')); await p.close();
  W.state = 'ok'; p = await open(); await p.close(); W.gone = 1; W.state = 'none'; p = await open();
  ok('связь сняли с другого устройства — этот Telegram снова спрашивает пароль', !await on(p), W.calls); await p.close(); W.gone = 0;
  W.state = 'ok'; p = await open(); await p.close(); W.calls.length = 0; const evil = '#tgWebAppData=' + encodeURIComponent(sign({ auth_date: at, user: user(666) }));
  p = await open('', evil, false);
  ok('ссылка с чужой подписью в обычном браузере: кабинет остаётся своим, функция входа не вызвана, адрес очищен', await on(p) && !W.calls.some(c => /\+/.test(c)) && await p.evaluate(() => !TGX.on && !location.href.includes('tgWebAppData')), W.calls); await p.close();
  W.calls.length = 0; p = await open('', evil + '&' + frag.slice(1));
  ok('в адресе две подписи (подложенная и настоящая) — не верим ни одной', !W.calls.some(c => /\+/.test(c)) && await p.evaluate(() => !TGX.on), W.calls); await p.evaluate(() => localStorage.clear()); await p.close();
  W.hang = 1; W.state = 'none'; p = await ctx.newPage(); await p.close(); W.state = 'ok'; p = await open(); await p.close(); W.state = 'none'; W.gone = 1; p = await open(); await p.waitForTimeout(6000);
  ok('сервер не отвечает на выход — через 5 секунд форма входа, а не вечная заставка', !await on(p) && await p.evaluate(() => { const b = document.getElementById('bootld'); return !b || !b.getClientRects().length || getComputedStyle(b).opacity === '0' || b.classList.contains('off') || !b.classList.contains('on'); }), await p.evaluate(() => document.getElementById('bootld').className)); await p.evaluate(() => localStorage.clear()); await p.close(); W.hang = 0; W.gone = 0;
  W.state = 'password'; p = await open();
  ok('пароль сменили — форма объясняет, почему просит снова', await p.evaluate(() => /Пароль изменился/.test(document.getElementById('lg-tg').textContent))); await p.close();

  console.log('[D] Telegram на компьютере');
  /* Узкое окошко Telegram 480×860. Задачу из кнопки открываем в обычном браузере, телефон остаётся внутри Telegram. */
  W.state = 'none'; W.gone = 0; W.hang = 0; const pc = f => f.replace('Platform=ios', 'Platform=tdesktop'), links = () => p.evaluate(() => __tg.filter(x => x[0] === 'web_app_open_link').map(x => x[1].url)), shut = () => p.evaluate(() => __tg.some(x => x[0] === 'web_app_close'));
  p = await open('?p=p1&task=t1', pc(frag)); await p.setViewportSize({ width: 480, height: 860 });
  ok('с компьютера та же задача открывается в браузере — один раз и без подписи Telegram в адресе', JSON.stringify(await links()) === '["' + new URL(p.url()).origin + '/index.html?p=p1&task=t1"]', await links());
  ok('окно объясняет, что происходит, и даёт остаться', await p.evaluate(() => /Открываем кабинет в браузере/.test(document.getElementById('tgx-dlg').innerText) && !!document.querySelector('#tgx-dlg [data-n]')));
  await p.click('#tgx-dlg [data-go]'); ok('не открылось само — открывает кнопка', (await links()).length === 2);
  await p.evaluate(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); }); await p.waitForTimeout(3000); const early = await shut(); await p.waitForTimeout(1500);
  ok('ушли в браузер — через 4 секунды окошко закрывается само', !early && await shut());
  await p.close(); p = await open('?p=p1&task=t1', pc(frag)); await p.waitForTimeout(1200); await p.evaluate(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); }); await p.waitForTimeout(4400);
  ok('браузер не открылся, и человек позже щёлкнул в чат — окошко не закрывается', !await shut());
  await p.close(); p = await open('?p=p1&task=t1', pc(frag)); await p.click('#tgx-dlg [data-n]'); await p.evaluate(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); }); await p.waitForTimeout(4400);
  ok('«Остаться в Telegram» — окно остаётся и само не закрывается', !await shut() && await p.evaluate(() => !document.getElementById('tgx-dlg')));
  await p.evaluate(() => { __tg.length = 0; }); await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500); ok('обновили страницу в окошке — браузер заново не открывается', !(await links()).length); await p.close();
  p = await open('?tgk=012345', pc(frag)); ok('кнопка «Подтвердить вход» остаётся в Telegram: код в браузер не уходит', !(await links()).length); await p.close();
  p = await open('?p=p1&task=t1'); ok('с телефона — внутри Telegram, как раньше', !(await links()).length); await p.close();
  const c2 = await b.newContext({ viewport: { width: 1300, height: 900 } }), q = await c2.newPage(); await q.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await q.waitForTimeout(1500);
  ok('в обычном браузере ничего этого нет: ни подсказки, ни подмены ссылок', await q.evaluate(() => !TGX.on && document.getElementById('lg-tg').hidden && /native code/.test(String(window.open))));
  ok('ошибок в консоли нет', !errs.length, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
