/* probe_admlive — кабинет администратора живёт сам: заявки, чеки и одобрения без обновления страницы; своё окно «Подтвердить?».

   Подменяется только дверь наружу: клиент Supabase (tests/_fake_admin.js). «Событие базы» — вызов обработчика, который
   кабинет сам повесил на таблицу orders.

   На бумаге. Заказы: 9; на проверке o8 «DeTroyd System» 249 013 сум (продление a3); ждёт оплаты o5; истёк o6; отклонён o7; оплачены 6 (o1–o4, o9; o8 — чек) = 5.
   Клиентские оплаты за всё время: o1, o2, o3, o4 = 4 (o9 — свой кабинет). */
const { chromium } = require('playwright');
const { ADMIN_FAKE } = require('./_fake_admin.js');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch();
  const open = async w => { const c = await b.newContext({ viewport: { width: w, height: w < 769 ? 844 : 900 }, isMobile: w < 769, hasTouch: w < 769, timezoneId: 'Asia/Tashkent', locale: 'ru-RU' }), p = await c.newPage(); p.errs = []; p.dlg = 0; p.on('pageerror', e => p.errs.push(String(e).slice(0, 200))); p.on('dialog', d => { p.dlg++; d.dismiss(); });
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000); await p.evaluate(ADMIN_FAKE);
    await p.evaluate(() => { window.__toast = []; const t = window.toast; window.toast = m => { __toast.push(m); return t(m); }; window.__fire = () => (window.__rt || []).filter(x => x.table === 'orders').forEach(x => x.fn({})); window.__loads = 0;
      window.tLoadAll = async () => { __loads++; AGENCIES.length = 0; __DB.agencies.forEach(a => AGENCIES.push({ id: a.id, name: a.name, slug: a.slug, plan: a.plan, status: a.status, isOwn: a.is_own, mrr: 0, vertical: 'SMM', accent: '#5fe6cb', owner: '', employees: 1, clients: 0, projects: 0, modules: {}, active: 'сегодня', lastSeenTs: Date.now() })); };
      window.__add = (id, x) => __DB.orders.unshift(Object.assign({ ...__DB.orders.find(o => o.id === 'o5') }, { id, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 36e5).toISOString() }, x)); });
    await p.evaluate(() => genNav('payments')); await p.waitForTimeout(400); return p; };
  const p = await open(1440), wait = ms => p.waitForTimeout(ms), txt = q => p.evaluate(q => document.querySelector(q).textContent.replace(/[\s\u00a0\u202f]+/g, ' ').trim(), q);

  console.log('\n[Ж] само появляется');
  ok('кабинет слушает таблицу заказов', await p.evaluate(() => (window.__rt || []).some(x => x.table === 'orders')));
  await p.evaluate(() => { const i = document.getElementById('pr-holder'); i.focus(); i.value = 'НАБИРАЮ'; window.__form = document.querySelector('.pay-req'); window.__toast.length = 0; __add('n1', { ag_name: 'DTR SYSTEM', status: 'pending', owner_name: 'Помощник', tg_chat_id: 3001, tg_username: 'pomoshnik_test' }); __fire(); }); await wait(900);
  const A = await p.evaluate(() => ({ rows: document.querySelectorAll('.row2 .card:first-child tbody tr').length, t: __toast.join('|'), form: document.querySelector('.pay-req') === __form && document.getElementById('pr-holder').value, foc: document.activeElement.id, hot: document.querySelectorAll('tr.adk-new').length }));
  ok('новая заявка появилась в «Истории» сама, с подсветкой и сообщением', A.rows === 10 && /Новая заявка: «DTR SYSTEM»/.test(A.t) && A.hot === 1, A);
  ok('набранное в «Реквизитах» и курсор на месте', A.form === 'НАБИРАЮ' && A.foc === 'pr-holder', A);
  await p.evaluate(() => { __DB.orders.find(o => o.id === 'n1').status = 'receipt'; __fire(); }); await wait(900);
  const R = await p.evaluate(() => ({ q: document.querySelectorAll('#pay-queue tbody tr').length, nav: document.getElementById('nav-pay-ct').textContent, t: __toast.slice(-1)[0] }));
  ok('клиент прислал чек — очередь 2, в меню 2, сообщение «Чек на проверку»', R.q === 2 && R.nav === '2' && /Чек на проверку: «DTR SYSTEM»/.test(R.t), R);
  await p.evaluate(() => { const o = __DB.orders.find(o => o.id === 'n1'); o.status = 'provisioned'; o.agency_id = 'a10'; __DB.agencies.push({ ...__DB.agencies[7], id: 'a10', name: 'DTR SYSTEM', slug: 'a10', created_at: new Date().toISOString() }); __fire(); }); await wait(1000);
  const G = await p.evaluate(() => ({ q: document.querySelectorAll('#pay-queue tbody tr').length, ag: document.getElementById('nav-ag-ct').textContent, loads: __loads, t: __toast.slice(-1)[0], cl: document.getElementById('nav-cb-ct').textContent }));
  ok('одобрили в Telegram — чек ушёл из очереди, новый кабинет виден: 10 агентств, 11 клиентов', G.q === 1 && G.loads === 1 && G.ag === '10' && /Оплата подтверждена/.test(G.t) && G.cl === '11', G);
  await p.evaluate(() => genNav('agencies')); await wait(300); ok('в «Агентствах» новый кабинет без обновления страницы', await p.evaluate(() => document.querySelectorAll('.gx-agt tbody tr').length) === 10);
  await p.evaluate(() => genNav('clients')); await wait(300); await p.evaluate(() => { __add('n2', { owner_name: 'Стилист', tg_chat_id: 5005, tg_username: 'stilist_test' }); __fire(); }); await wait(900);
  ok('открыты «Клиенты» — новая заявка появляется и там', await p.evaluate(() => [...document.querySelectorAll('.cb-row')].some(r => /Стилист/.test(r.textContent) && /Заявка/.test(r.textContent))));
  const poll = await p.evaluate(async () => { await genNav('payments'); const n = __Q.length; await new Promise(r => setTimeout(r, 50)); document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 300)); const idle = __Q.length - n; __add('n3', { ag_name: 'DeTroyd Smart' }); document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 800)); return { idle, has: /DeTroyd Smart/.test(document.querySelector('.row2 .card tbody tr').textContent) }; });
  ok('событие потерялось — сверка при возврате на вкладку находит заявку; ничего нового — один лёгкий запрос', poll.idle === 1 && poll.has, poll);
  const off = await p.evaluate(async () => { const n = document.querySelectorAll('.row2 .card:first-child tbody tr').length; window.__fail = 'orders'; __fire(); await new Promise(r => setTimeout(r, 800)); window.__fail = ''; return [n, document.querySelectorAll('.row2 .card:first-child tbody tr').length]; });
  ok('связь моргнула — прежний список не пропал', off[0] === off[1] && off[0] > 9, off);
  const set = await p.evaluate(async () => { await genNav('settings'); const i = document.getElementById('set-abouturl'); i.value = 'https://detroyd.com/x'; __add('n4', {}); __fire(); await new Promise(r => setTimeout(r, 900)); adkRefresh(); await new Promise(r => setTimeout(r, 300)); return document.getElementById('set-abouturl').value; });
  ok('несохранённое в «Настройках» живое обновление не стирает', set === 'https://detroyd.com/x', set);

  console.log('\n[О] окно «Подтвердить?»');
  await p.evaluate(() => genNav('payments')); await wait(300); await p.click('#pay-queue .cc-btn.up'); await wait(400);
  const D = await txt('#ov-ask');
  ok('своё окно, не системное: агентство, 249 013 сум, тариф, просьба сверить банк; это продление — так и сказано', !p.dlg && /Подтвердить продление/.test(D) && /DeTroyd System/.test(D) && /249 013 сум/.test(D) && /DTR CORE · 1 мес/.test(D) && /приложении банка/.test(D), D);
  ok('фокус в окне, Esc закрывает, платёж не тронут', await p.evaluate(() => !!document.activeElement.closest('#ov-ask')) && await (async () => { await p.keyboard.press('Escape'); await wait(250); return p.evaluate(() => !document.getElementById('ov-ask').classList.contains('on') && __DB.orders.find(o => o.id === 'o8').status === 'receipt'); })());
  await p.evaluate(() => { window.__calls = []; SB.functions.invoke = async (f, a) => { __calls.push(a.body.task + ':' + a.body.order_id); await new Promise(r => setTimeout(r, 300)); if (window.__bad) return { data: { ok: false, error: 'банк не отвечает' }, error: null }; __DB.orders.find(o => o.id === a.body.order_id).status = a.body.task === 'confirm' ? 'provisioned' : 'rejected'; return { data: { ok: true }, error: null }; }; window.__bad = 1; });
  await p.click('#pay-queue .cc-btn.up'); await wait(300); await p.dblclick('#ov-ask [data-adk="yes"]'); await wait(100); const busy = await p.evaluate(() => { const y = document.querySelector('#ov-ask [data-adk="yes"]'); return y.getAttribute('aria-disabled') === 'true' && y.textContent; }); await wait(700);
  const E = await p.evaluate(() => ({ calls: __calls.length, e: document.querySelector('.adk-e').textContent, on: document.getElementById('ov-ask').classList.contains('on'), y: document.querySelector('#ov-ask [data-adk="yes"]').textContent }));
  ok('двойное нажатие — один запрос, кнопка занята «Подтверждаем…»; ошибка показана в окне, можно «Повторить»', busy === 'Подтверждаем…' && E.calls === 1 && E.on && /банк не отвечает/.test(E.e) && E.y === 'Повторить', { busy, E });
  await p.evaluate(() => { window.__bad = 0; __toast.length = 0; }); await p.click('#ov-ask [data-adk="yes"]'); await wait(1300);
  const Y = await p.evaluate(() => ({ on: document.getElementById('ov-ask').classList.contains('on'), q: document.querySelectorAll('#pay-queue tbody tr').length, nav: document.getElementById('nav-pay-ct').textContent, t: __toast.join('|') }));
  ok('подтвердили — окно закрылось, очередь пуста, в меню 0, одно сообщение; обновлять страницу не нужно', !Y.on && Y.q === 0 && Y.nav === '0' && Y.t === 'Оплата подтверждена — срок продлён', Y);
  const lie = await p.evaluate(async () => { const z = t => new Promise(r => setTimeout(r, t)); __add('n8', { status: 'receipt' }); __fire(); await z(800); __toast.length = 0; SB.functions.invoke = async () => ({ data: { ok: true }, error: null }); payConfirm('n8'); document.querySelector('#ov-ask [data-adk="yes"]').click(); await z(500); const o = { on: document.getElementById('ov-ask').classList.contains('on'), e: document.querySelector('.adk-e').textContent, t: __toast.length }; adkClose(); return o; });
  ok('сервер ответил «готово», а заказ не проведён — об успехе не говорим, в окне ошибка', lie.on && /не проведён/.test(lie.e) && !lie.t, lie);
  await p.evaluate(() => { window.__calls = []; SB.functions.invoke = async (f, a) => { __calls.push(a.body.order_id); await new Promise(r => setTimeout(r, 900)); __DB.orders.find(o => o.id === a.body.order_id).status = 'provisioned'; return { data: { ok: true }, error: null }; }; payConfirm('n8'); }); await wait(250);
  await p.keyboard.press('Enter'); for (const k of ['Tab', 'Tab', 'Tab']) await p.keyboard.press(k); const inside = await p.evaluate(() => !!document.activeElement.closest('#ov-ask')); await p.keyboard.press('Enter'); await p.evaluate(() => { payConfirm('n8'); }); await wait(1800);
  ok('с клавиатуры второй раз не отправить: фокус остаётся в окне, запрос один', inside && await p.evaluate(() => __calls.length) === 1, { inside });
  const lost = await p.evaluate(async () => { __add('n5', { status: 'receipt', ag_name: 'DTR SYSTEM' }); __fire(); await new Promise(r => setTimeout(r, 800)); SB.functions.invoke = async (f, a) => { __DB.orders.find(o => o.id === a.body.order_id).status = 'rejected'; throw new Error('Failed to fetch'); }; const d = payReject('n5'); document.querySelector('#ov-ask [data-adk="yes"]').click(); const r = await d; return { r, on: document.getElementById('ov-ask').classList.contains('on') }; });
  ok('ответ потерялся, но дело сделано — повторить не просим', lost.r === true && !lost.on, lost);
  const taken = await p.evaluate(async () => { __add('n6', { status: 'receipt' }); __fire(); await new Promise(r => setTimeout(r, 800)); const d = payConfirm('n6'); __DB.orders.find(o => o.id === 'n6').status = 'provisioned'; __fire(); const r = await d; return { r, t: __toast.some(x => /уже разобрали/.test(x)) }; });
  ok('пока окно открыто, оплату разобрали в Telegram — окно закрывается само', taken.r === false && taken.t, taken);
  const xss = await p.evaluate(async () => { __add('n7', { status: 'receipt', ag_name: '<img src=x onerror="window.__xss=1">', owner_name: '<b>1</b>' }); __fire(); await new Promise(r => setTimeout(r, 800)); payConfirm('n7'); await new Promise(r => setTimeout(r, 300)); const o = { x: window.__xss || 0, i: document.querySelectorAll('#ov-ask img,#ov-ask dd b').length }; adkClose(); return o; });
  ok('название с кодом — просто текст', !xss.x && !xss.i, xss);
  const fr = await p.evaluate(async () => { const a = ccFreeze('a1'); const t = document.getElementById('ov-ask').textContent; adkClose(); await a; tariffDel(0); const u = document.getElementById('ov-ask').textContent; adkClose(); return { t, u }; });
  ok('заморозка и удаление тарифа спрашивают в том же окне; системных окон не было ни разу', /Заморозить «DeTroyd Smart»/.test(fr.t) && /Удалить тариф «DTR STARTER»/.test(fr.u) && !p.dlg, { ...fr, dlg: p.dlg });

  console.log('\n[Ц] цифры и выход');
  const f = await open(1440); await f.evaluate(async () => { const o = __DB.orders.find(o => o.id === 'o5'); o.expires_at = new Date(Date.now() - 6e4).toISOString(); __fire(); await new Promise(r => setTimeout(r, 900)); });
  const Z = await f.evaluate(() => ({ t: [...document.querySelectorAll('.cc-tile')].map(x => x.textContent.replace(/[\s\u00a0\u202f]+/g, ' ').trim()), h: document.querySelector('.row2 .card').textContent }));
  ok('счёт просрочен — он не «ждёт оплаты», а «Истёк»', /неоплаченных счетов нет/.test(Z.t[0]) && !/Ждёт оплаты/.test(Z.h), Z.t);
  ok('плитка заказов: 9 всего, 5 оплачено, 1 отклонено, 2 истекло; клиентских оплат за всё время 4', /9 5 оплачено 1 отклонено · 2 истекло/.test(Z.t[2]) && /за всё время — 4/.test(Z.t[1]), Z.t);
  const S = await f.evaluate(async () => { const z = t => new Promise(r => setTimeout(r, t)); await genNav('settings'); const t = document.getElementById('set-logindemo'); t.click(); const v = t.getAttribute('aria-checked'); __add('m1', {}); __fire(); await z(900); const same = document.getElementById('set-logindemo').getAttribute('aria-checked') === v;
    await genNav('pulse'); const txt = () => document.querySelector('.gv-tiles').textContent; const w = txt(); window.__fail = 'orders'; await gvLoad(true); await gvRender(true); const keep = txt() === w; window.__fail = ''; __DB.agencies.find(a => a.id === 'a1').status = 'suspended'; await adkRefresh(); await z(200); return { same, keep, fr: /2 заморожено/.test(txt()) }; });
  ok('переключатель в «Настройках» заявка не сбрасывает; сбой связи не обнуляет «Обзор»; заморозка в другом месте в нём видна', S.same && S.keep && S.fr, S);
  const en = await (async () => { const e = await open(1440); await e.evaluate(() => { logout(); window.__rt = []; document.getElementById('page-login').classList.add('hidden'); document.getElementById('app').classList.add('on'); goGeneral(); }); await e.waitForTimeout(900); const o = await e.evaluate(() => ({ rt: __rt.filter(x => x.table === 'orders').length, nav: document.getElementById('nav-pay-ct').textContent })); await e.context().close(); return o; })();
  ok('живые обновления включаются сразу после входа, на «Росте»: подписка одна, в меню «Платежи» 1', en.rt === 1 && en.nav === '1', en);
  const q = await f.evaluate(async () => { logout(); await new Promise(r => setTimeout(r, 100)); const n = __Q.length; __fire(); document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 700)); return { req: __Q.length - n, off: window.__rtOff || 0, dom: /Логист/.test(document.getElementById('content').textContent) }; });
  ok('вышли — канал закрыт, запросов нет, заказов на странице нет', q.req === 0 && q.off === 1 && !q.dom, q);
  const m = await open(390); await m.tap('#pay-queue .cc-btn.up'); await m.waitForTimeout(500);
  const MB = await m.evaluate(() => { const r = document.querySelector('.adk').getBoundingClientRect(), y = document.querySelector('[data-adk="yes"]').getBoundingClientRect(); return { l: r.left >= 0, r: r.right <= 390, b: y.bottom <= innerHeight, h: y.height, top: !!document.elementFromPoint(y.left + 20, y.top + 20).closest('[data-adk="yes"]') }; });
  ok('телефон: окно целиком на экране, кнопка от 44 px и нажимается', MB.l && MB.r && MB.b && MB.h >= 44 && MB.top, MB);
  ok('ошибок JavaScript нет', !p.errs.length && !f.errs.length && !m.errs.length, [p.errs, f.errs, m.errs]);
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
