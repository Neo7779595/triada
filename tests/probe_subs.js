/* «Подписка» (владелец, 02.01.2027: одна цена — 30 $ в месяц).
   [П] панель владельца платформы «Подписки»: плитки, очередь чеков, «Подтвердить», «Напомнить», «Продлить», цена.
   [К] кабинет: «Подписка» в профиле, оплаты с прокруткой и на весь экран, плашка срока, «Продлить» ведёт в бота со счётом.
   [О] «Открыть агентство»: сразу в бота и окно с кодом для телефона.
   На бумаге [П]: клиентов четверо. Срок: +20 дней, +3, −5, без срока; свой кабинет (+30) не считаем.
   Оплатили 2 из 4, за месяц 2 × 30 = 60 $, кончается за неделю 1. Цена 40 $ по курсу 12 300 → 492 000 сум. */
const { chromium } = require('playwright');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || x === undefined ? '' : '  → ' + JSON.stringify(x))); };
const U = 'http://127.0.0.1:8897/index.html', D = n => new Date(Date.now() + 5 * 36e5 + n * 864e5).toISOString().slice(0, 10), SHOT = process.env.SHOT;

async function panel(b) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/\/rest\/v1\/tariffs/, async r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(await p.evaluate(() => window.__T || [])) }));
  await p.goto(U, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
  await p.evaluate(({ A, O, R }) => {
    window.__log = []; window.toast = m => { window.__toast = m; }; window.__T = [{ id: 't', key: 'smart', name: 'DETROYD SMART', price: 369000, price_usd: 30, per: 'мес', sort: 1, limits: { fx: true }, features: [] }];
    const from = t => { const st = { t, f: {} }, api = {}; ['select', 'in', 'is', 'not', 'gte', 'lte', 'order', 'limit', 'or', 'lt', 'gt', 'neq', 'single'].forEach(k => api[k] = () => api);
      api.maybeSingle = () => { st.one = 1; return api; }; api.eq = (k, v) => { st.f[k] = v; return api; }; api.update = r => { st.w = r; return api; };
      api.then = (a, z) => { let d = t === 'agencies' ? A : t === 'orders' ? O : t === 'payment_receipts' ? R : t === 'tariffs' ? window.__T : []; d = d.filter(x => Object.keys(st.f).every(k => x[k] === undefined || String(x[k]) === String(st.f[k])));
        if (st.w) { window.__log.push([t, st.w, st.f]); d.forEach(x => Object.assign(x, st.w)); if (t === 'tariffs') d.forEach(x => x.price = Math.floor(x.price_usd * 12300 / 1000) * 1000); } return Promise.resolve({ data: st.one ? d[0] || null : d, error: null }).then(a, z); }; return api; };
    const fake = { from, rpc: async (fn, a) => { window.__log.push([fn, a]); return { data: null, error: null }; }, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
      functions: { invoke: async (fn, o) => { window.__log.push([fn, o.body]); return window.__no ? { data: { ok: false, error: 'Владелец агентства не привязал Telegram' } } : { data: { ok: true } }; } }, auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    AGENCIES.length = 0; A.forEach(a => AGENCIES.push({ id: a.id, name: a.name, slug: a.id, plan: 'smart', status: a.status, isOwn: a.is_own, modules: {}, vertical: '—', accent: '#37E6C8', owner: 'Нур-Ислам', employees: 1, clients: 1, projects: 1 }));
    TARIFFS.length = 0; TARIFFS.push({ ...window.__T[0], feats: [], pop: false }); document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  }, { A: [['a1', 'DeTroyd System', 20], ['a2', 'DeTroyd Smart', 3], ['a3', 'DTR SYSTEM', -5], ['a4', '<img src=x onerror="window.__xss=1">', null], ['own', 'DeTroyd', 30]].map(([id, name, d]) => ({ id, name, status: 'active', is_own: id === 'own', paid_until: d == null ? null : D(d), billing_currency: 'UZS', billing_country: 'UZ' })),
    O: [{ id: 'o1', no: 1007, ag_name: 'Мираншах Медиа', status: 'receipt', amount: 369000, base_amount: 369000, currency: 'UZS', months: 1, owner_name: 'Мираншах', owner_phone: '+998', created_at: D(0) + 'T05:00:00Z' }], R: [{ id: 'r1', order_id: 'o1', amount: 369000, currency: 'UZS', receipt_no: '77', checks: { amount: true, receipt: true, duplicate: false } }] });
  let q0; const see = () => p.evaluate(() => ({ t: [...document.querySelectorAll('.sp-t>div')].map(e => e.innerText.replace(/\s+/g, ' ').trim()), r: [...document.querySelectorAll('.sp-l .sb-r:not(.h)')].map(e => e.innerText.replace(/\s+/g, ' ').trim()), xss: window.__xss, img: !!document.querySelector('.sp-l img'), nav: document.querySelector('#nav-general [data-gm=tariffs]').innerText.trim(), h: document.querySelector('#content h1').textContent, old: document.querySelector('.tt-old').open }));
  await p.evaluate(() => genNav('tariffs')); await p.waitForTimeout(700); let s = await see(); if (SHOT) await p.screenshot({ path: SHOT + '/subs-panel.jpg', type: 'jpeg', quality: 80 });
  console.log('[П] панель «Подписки»');
  ok('раздел и пункт меню — «Подписки»; прежние тарифы свёрнуты', s.h === 'Подписки' && s.nav === 'Подписки' && !s.old, s);
  ok('плитки: 30 $ · 2 из 4 · 60 $ · 1; свой кабинет не посчитан', s.t.join('|') === 'Цена в месяц 30 $ Изменить|Оплатили 2 из 4|За месяц 60 $|Кончается за неделю 1', s.t);
  ok('первой — новая заявка с чеком: «Чек сошёлся» и «Подтвердить»', /^Мираншах Медиа счёт № 1007 новое Чек сошёлся Подтвердить$/.test(s.r[0]), s.r[0]);
  ok('дальше — кто горит: закончилась, 3 дня, 20 дней, без срока, свой', /DTR SYSTEM .*Закончилась 5 дней назад Напомнить/.test(s.r[1]) && /DeTroyd Smart .*Осталось 3 дня Напомнить/.test(s.r[2]) && /DeTroyd System .*Осталось 20 дней Продлить/.test(s.r[3]) && /Без срока Продлить/.test(s.r[4]) && /свой кабинет .*Осталось 30 дней Продлить/.test(s.r[5]), s.r);
  q0 = await p.evaluate(() => { const e = document.querySelector('.sp-l .sb-b:not(.g)'); return [getComputedStyle(e).backgroundColor, e.getBoundingClientRect().height]; }); ok('«Подтвердить» — заметная залитая кнопка', !/rgba\(.*, 0\)|transparent/.test(q0[0]) && q0[1] >= 40, q0);
  ok('название агентства — только текст', !s.xss && !s.img && /<img src=x/.test(s.r[4]), s.r[4]);
  await p.click('.sp-l .sb-r:nth-child(3) .sb-b'); await p.waitForTimeout(300); let q = await p.evaluate(() => [window.__log.at(-1), document.querySelector('.sp-l .sb-r:nth-child(3) .sb-b').textContent, document.querySelector('.sp-l .sb-r:nth-child(3) .sb-b').disabled]);
  ok('«Напомнить» — письмо владельцу этого агентства, кнопка «Отправлено»', JSON.stringify(q) === JSON.stringify([['tg-pay', { task: 'remind', agency_id: 'a3' }], 'Отправлено', true]), q);
  await p.evaluate(() => { window.__no = 1; }); await p.click('.sp-l .sb-r:nth-child(4) .sb-b'); await p.waitForTimeout(300); q = await p.evaluate(() => [window.__toast, document.querySelector('.sp-l .sb-r:nth-child(4) .sb-b').disabled]);
  ok('не ушло — причина словами, кнопка снова живая', /не привязал Telegram/.test(q[0] || '') && q[1] === false, q);
  await p.click('.sp-l .sb-r:nth-child(5) .sb-b'); await p.waitForTimeout(400); q = await p.evaluate(() => { const m = document.querySelector('.ab-modal'); const x = m && m.innerText; abClose(); return x; });
  ok('«Продлить» — окно этого агентства', /DeTroyd System/.test(q || ''), q);
  await p.click('.sp-t button'); await p.waitForTimeout(200); await p.fill('#sp-usd', '40'); q = await p.evaluate(() => document.getElementById('sp-h').textContent.replace(/\s/g, ' '));
  ok('цена 40 $ — рядом сразу «≈ 492 000 сум»', /492 000 сум/.test(q), q);
  await p.fill('#sp-usd', '0'); await p.click('#sp-go'); ok('цена 0 не сохраняется', await p.evaluate(() => !!document.getElementById('sp-usd') && !window.__log.some(x => x[0] === 'tariffs')));
  await p.fill('#sp-usd', '40'); await p.click('#sp-go'); await p.waitForTimeout(700); s = await see(); q = await p.evaluate(() => window.__log.find(x => x[0] === 'tariffs'));
  ok('в базу — только цена в долларах, у одной подписки; плитки пересчитались: 40 $ и 80 $', JSON.stringify(q) === JSON.stringify(['tariffs', { price_usd: 40 }, { key: 'smart' }]) && /40 \$/.test(s.t[0]) && /80 \$/.test(s.t[2]), [q, s.t]);
  await p.click('.sp-l .sb-r:nth-child(2) .sb-b'); await p.waitForTimeout(300); q = await p.evaluate(() => (document.getElementById('ov-ask') || {}).innerText); ok('«Подтвердить» — сверка: агентство, сумма, номер счёта', /Мираншах Медиа/.test(q || '') && /369/.test(q) && /№ 1007/.test(q), q);
  ok('панель: страница без ошибок', !errs.length, errs); await p.close();
}
async function cabinet(b) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(U + '?demo', { waitUntil: 'load' }); await p.waitForFunction(() => typeof PROJECTS !== 'undefined' && PROJECTS.length > 3 && document.getElementById('app-ag').classList.contains('on'), null, { timeout: 45000 }); await p.waitForTimeout(600);
  console.log('[К] кабинет');
  await p.evaluate(() => myProfileOpen('pl')); await p.waitForTimeout(700); await p.waitForFunction(() => { const v = document.getElementById('pm3-view'); return v && document.querySelector('.sb-t.fx') && v.getAnimations({ subtree: true }).every(x => x.playState !== 'running') && v.scrollHeight <= v.clientHeight + 1; }, null, { timeout: 6000 }).catch(() => {});
  let s = await p.evaluate(() => { const t = document.querySelector('.sb-t'), v = document.getElementById('pm3-view'); return { x: v.innerText.replace(/\s+/g, ' '), scr: t.scrollHeight > t.clientHeight && t.clientHeight <= 240, fit: v.scrollHeight <= v.clientHeight + 1, menu: [...document.querySelectorAll('.pm3-i')].map(e => e.innerText.replace(/\s+/g, ' ').trim()) }; });
  ok('«Подписка»: оплачено до, осталось, 30 $ в месяц, «Продлить»', /Оплачено до .* 202\d .*Осталось \d+ (день|дня|дней) 30 \$ в месяц Продлить/.test(s.x), s.x.slice(0, 200));
  ok('оплаты прокручиваются внутри, окно не растёт', s.scr && s.fit, s); ok('в меню «Подписка … до …», «Тарифа» больше нет', s.menu.some(x => /^Подписка до \d/.test(x)) && !s.menu.some(x => /Тариф/.test(x)), s.menu);
  await p.click('.sb-h button'); await p.waitForTimeout(300); s = await p.evaluate(() => { const d = document.getElementById('sub-full'), r = d.getBoundingClientRect(); return { w: innerWidth - r.width, h: innerHeight - r.height, n: d.querySelectorAll('.sb-r:not(.h)').length, x: d.querySelector('.sb-r:not(.h)').innerText.replace(/\s+/g, ' ') }; });
  ok('на весь экран: все семь оплат, видно, кто оплатил и номер счёта', s.w <= 30 && s.h <= 30 && s.n === 7 && /Мираншах Рахимжанов № 1037/.test(s.x), s);
  await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.getElementById('sub-full'), null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(400); s = await p.evaluate(() => [!document.getElementById('sub-full'), !!document.querySelector('#ov-pd2.on #pm3-view')]); ok('Esc закрывает только таблицу, профиль остаётся', s[0] && s[1], s);
  await p.evaluate(() => pm3Go('ov')); await p.waitForTimeout(300); s = await p.evaluate(() => document.getElementById('pm3-view').innerText.replace(/\s+/g, ' ')); ok('«Обзор»: карточка подписки с «Продлить», про лимит проектов — ни слова', /Подписка Продлить до /i.test(s) && !/лимит|из \d+ проект/i.test(s), s.slice(0, 300));
  const strip = (d, pay = true) => p.evaluate(async ([d, pay]) => { const P = window.__P = window.__P || window.agIsPayViewer; window.agIsPayViewer = agIsPayViewer = pay ? P : () => false; pd2Close(); tMe().agencyPaidUntil = d; window._agExpH = ''; agNav('projects'); _agBannerRender(); await new Promise(r => setTimeout(r, 500)); const e = document.querySelector('.sb-strip'); return e && { x: e.innerText.replace(/\s+/g, ' ').trim(), hide: !!e.querySelector('.sb-x'), gap: Math.round(document.querySelector('#content-ag .px-ov').getBoundingClientRect().top - e.getBoundingClientRect().bottom) }; }, [d, pay]);
  s = [await strip(D(8)), await strip(D(3)), await strip(D(0)), await strip(D(-2)), await strip(D(-6))];
  ok('плашка: за 8 дней нет; 3 дня; последний день; работает ещё 2 дня; только просмотр', !s[0] && /Осталось 3 дня\. Продлить 30 \$/.test(s[1].x) && /последний день подписки\. Продлить/.test(s[2].x) && /работает ещё 2 дня\. Оплатить 30 \$/.test(s[3].x) && /менять ничего нельзя\. Оплатить 30 \$/.test(s[4].x), s);
  ok('плашка не прилипает к блокам; скрыть можно, пока кабинет работает', s.slice(1).every(x => x.gap >= 14) && s[1].hide && s[3].hide && !s[4].hide, s.map(x => x && [x.gap, x.hide]));
  s = [await strip(D(2), false), await strip(D(-6), false)]; ok('сотруднику: заранее не тревожим, при просмотре — объяснение без кнопки', !s[0] && /Продлить может владелец агентства/.test(s[1].x) && !/30 \$/.test(s[1].x), s);
  await strip(D(2)); await p.evaluate(() => { agIsPayViewer = window.agIsPayViewer = window.__P; });
  s = await p.evaluate(async () => { const out = [], keep = [window.DEMO, window.open, window.fetch, _agCreatePayIntent]; const run = async sent => { const w = { closed: false, location: {}, close() {} }; window.DEMO = null; window.open = () => w; _agCreatePayIntent = async () => ({ code: 'abcdefghij' });
      window.fetch = async (u, o) => { out.push([String(u).split('/v1/')[1], o.body]); return { json: async () => ({ ok: true, sent }) }; }; await agRenewFlow(); out.push(w.location.href); }; const S = SB.auth.getSession; SB.auth.getSession = async () => ({ data: { session: { access_token: 'x' } } }); await run(true); await run(false); SB.auth.getSession = S; [window.DEMO, window.open, window.fetch, _agCreatePayIntent] = keep; return out; });
  ok('«Продлить»: счёт отправлен — открываем чат; Telegram не привязан — бот с кодом', s[0][0] === 'tg-pay?task=invoice' && s[0][1] === '{"code":"abcdefghij"}' && s[1] === 'https://t.me/DeTroyd_system_bot' && s[3] === 'https://t.me/DeTroyd_system_bot?start=abcdefghij', s);
  s = await p.evaluate(() => { toast(new Error('agency_expired').message); return window.__x = [tMe().agencyStatus, document.querySelector('.toast, #toast').textContent]; }); ok('подписка закончилась — это не заморозка: говорим про подписку, статус не трогаем', s[0] !== 'suspended' && /Подписка закончилась/.test(s[1]), s);
  ok('кабинет: страница без ошибок', !errs.length, errs); await p.close();
}
async function open(b) {
  console.log('[О] «Открыть агентство»'); const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.goto(U, { waitUntil: 'load' }); await p.waitForTimeout(900);
  const s = await p.evaluate(async () => { const L = []; window.open = u => { L.push(u); return {}; }; [...document.querySelectorAll('#page-login a,#page-login button')].find(e => /Открыть агентство/.test(e.textContent)).click(); for (let i = 0; i < 60 && !document.querySelector('#sub-qr[open] .q svg'); i++) await new Promise(r => setTimeout(r, 100)); const d = document.getElementById('sub-qr'); return [L, !!(d && d.open && d.querySelector('.q svg')), d && d.querySelector('a').getAttribute('href')]; });
  ok('одно нажатие — бот и код для телефона, страницы тарифов нет', JSON.stringify(s) === JSON.stringify([['https://t.me/DeTroyd_system_bot?start=open'], true, 'https://t.me/DeTroyd_system_bot?start=open']), s);
  const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); let to = ''; await m.route(/t\.me/, r => { to = r.request().url(); r.fulfill({ status: 200, body: 'ok' }); }); await m.goto(U, { waitUntil: 'load' }); await m.waitForTimeout(900);
  await m.evaluate(() => { _regShowPublicTariffs(); }); await m.waitForTimeout(900); ok('на телефоне — сразу Telegram, без окна с кодом', to === 'https://t.me/DeTroyd_system_bot?start=open', to);
}
(async () => { const b = await chromium.launch(); await Promise.all([panel(b), cabinet(b), open(b)]); await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0); })().catch(e => { console.log('CRASH', e); process.exit(1); });
