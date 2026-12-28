/* probe_ownerdigest — «Утро владельца» и «Тревоги» (supabase/functions/tg-cron/owner.mjs), «Напомнить клиенту» (tg-webhook/remind.mjs)
   и выключатели в профиле. На бумаге, вторник 29.12.2026, на карте 1 000 000:
     DeTroyd Smart должен 10 000 000 с 5 декабря — 24 дня; аренда 200 000 от 10 декабря не оплачена — свободно 1 000 000 − 200 000 = 800 000;
     10 января уйдёт зарплата 6 000 000 и аренда 200 000 = 6 200 000; без оплат не хватает, 5 января ждём 10 000 000 — тогда хватит;
     платит DeTroyd Smart 3 000 000 вместо 10 — даже с оплатой 1 000 000 − 200 000 + 3 000 000 − 6 200 000 = −2 400 000. */
const { chromium } = require('playwright'), path = require('path'), { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const ID = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), FN = path.join(__dirname, '..', 'supabase', 'functions'), mod = f => import(pathToFileURL(path.join(FN, ...f.split('/'))).href);
(async () => {
  const O = await mod('tg-cron/owner.mjs'), { finDigest } = await mod('tg-webhook/fin_digest.mjs'), T = '2026-12-29', flat = s => String(s).replace(/<[^>]+>/g, '');
  const fin = (pay, today = T) => finDigest({ accounts: [{ id: 'w', name: 'Карта', kind: 'card', opening_balance: 1000000 }], ops: [], months: [], envelopes: [], owners: [], settings: {}, projects: [{ id: ID(1), name: 'DeTroyd Smart', status: 'active' }], plans: [
    { id: 'c', flow: 'in', title: 'DeTroyd Smart', project_id: ID(1), amount: pay, every: 'month', day_of_month: 5, starts_on: '2026-12-01', ends_on: '2027-01-31' },
    { id: 'r', flow: 'out', title: 'Аренда', category: 'Аренда', amount: 200000, every: 'month', day_of_month: 10, starts_on: '2026-12-01', ends_on: '2027-01-31' }, { id: 's', flow: 'out', title: 'Зарплата', category: 'Зарплаты', amount: 6000000, every: 'once', due_date: '2027-01-10' }] }, { today });
  const base = { today: T, agency: 'DTR SYSTEM', agency_id: ID(8), me: 'u1', people: { u2: 'Мираншах' }, projects: [{ id: ID(1), name: 'DeTroyd Smart' }], stages: [], contracts: [], tasks: [], silent: [], bookings: [], money: null };
  const full = Object.assign({}, base, { money: fin(10000000), stages: [{ id: ID(4), name: 'Съёмка', due_date: '2026-12-27', project: 'DeTroyd Smart', project_id: ID(1) }, { id: ID(5), name: 'Отчётность', due_date: '2026-08-30', project: 'DeTroyd Smart', project_id: ID(1) }],
    contracts: [{ id: ID(6), project_id: ID(1), project: 'DeTroyd Smart', end_date: '2027-01-05' }], tasks: [{ id: ID(3), title: 'Ролик', status: 'wait', due_date: '2026-12-28', assignee_id: 'u2', project_id: ID(1) }, { id: ID(2), title: 'Макет <b>', status: 'review', review_by: 'u1', project_id: ID(1) }, { id: ID(9), title: 'Чужое', status: 'review', review_by: 'u9', project_id: ID(1) }],
    silent: [{ kind: 'a', id: ID(7), title: 'Ролик к празднику', project: 'DeTroyd Smart', project_id: ID(1), days: 2, chat: true }], bookings: [{ title: 'Съёмка меню', starts_at: '2026-12-29T05:30:00Z' }] });

  console.log('[A] утро');
  const m = O.morning(full), t = flat(m.text), has = (n, s) => ok(n, t.includes(s), t);
  has('дата и агентство', 'Доброе утро\nВторник, 29 декабря\nDTR SYSTEM'); has('свободно — без просроченной аренды', 'Свободно: 800 000 сум'); has('должник и срок', 'Должны вам\nDeTroyd Smart: 10 000 000, 24 дня'); has('всего должны', 'Вам должны 10 000 000\n');
  has('что не оплачено вами', '🔴 Решить сегодня\nВы не оплатили 200 000: Аренда\n'); has('деньги держатся на оплате клиента', '🟡 Под угрозой\n10 января уйдёт 6 200 000\nХватит, только если вовремя заплатят: DeTroyd Smart 10 000 000');
  has('свежая просрочка — в «Под угрозой»', 'Просрочен этап: DeTroyd Smart, «Съёмка», 2 дня'); has('давняя — внизу, в подробностях', 'Просрочены больше месяца\nDeTroyd Smart: Отчётность, 121 день'); has('договор кончается', 'DeTroyd Smart: договор кончается через 7 дней');
  has('просроченная задача и чья она', 'Просрочена 1 задача: Мираншах'); has('ждёт решения — своё, не чужое', 'Проверить: «Макет &lt;b&gt;»'); ok('чужая проверка не показана', !t.includes('Чужое'));
  has('клиент молчит', 'Ждём ответа клиента: DeTroyd Smart, 2 дня'); has('съёмка — по Ташкенту', '🟢 Расписание на сегодня\n10:30  Съёмка меню');
  ok('кнопки — в нужные места', m.kb.inline_keyboard.flat().map(b => b.text + b.web_app.url.replace('https://detroyd.com/', '')).join('|') === `Кто должен?section=finance|Просроченные задачи?section=over|Проверить работу?p=${ID(1)}&task=${ID(2)}&t=mat`, m.kb);
  const q = flat(O.morning(base).text); ok('сказать нечего — коротко, без пустых разделов', /🟢 Срочного нет\n\nВстреч и съёмок сегодня нет$/.test(q) && !/Свободно|Решить|Под угрозой|Подробнее/.test(q), q);
  ok('деньги закрыты — ни суммы; подсказка только по понедельникам', !/Деньги|Свободно|\d 000/.test(O.morning(Object.assign({}, full, { money: null, moneyHint: true })).text) && /включите «Деньги в Telegram»/.test(O.morning(Object.assign({}, base, { moneyHint: true, today: '2026-12-28' })).text));

  console.log('[B] тревоги');
  const A = O.alerts(full); ok('по важности: деньги, долг, договор, клиент молчит, этап; давний этап — не тревога', A.map(a => a.step).join() === 'gap:14,debt:21,contract:7,silent:2,stage:1', A.map(a => a.step + ' ' + a.w));
  ok('не хватит денег — на чём держится', /^🔴 10 января может не хватить денег/.test(flat(A[0].text)) && /Нужно: 6 200 000\nНа счетах: 1 000 000\nВсё держится на оплатах: DeTroyd Smart 10 000 000/.test(flat(A[0].text)), A[0].text);
  const bad = O.alerts(Object.assign({}, base, { money: fin(3000000) }))[0]; ok('не хватит даже с оплатой — 2 400 000', /Не хватит 2 400 000, даже если/.test(flat(bad.text)), bad.text);
  ok('клиент молчит — напомнить и открыть материал', A[3].kb.inline_keyboard[0][0].callback_data === 'nc:a:' + ID(7) && A[3].kb.inline_keyboard[1][0].text === 'Открыть материал' && Buffer.byteLength(A[3].kb.inline_keyboard[0][0].callback_data) <= 64);
  ok('группы у клиента нет — «Напомнить» не предлагаем', O.alerts(Object.assign({}, base, { silent: [Object.assign({}, full.silent[0], { chat: false })] }))[0].kb.inline_keyboard.length === 1);
  const steps = d => O.alerts(Object.assign({}, base, { today: d, money: fin(10000000, d) })).filter(a => /^debt/.test(a.step)).map(a => a.step + '|' + a.per)[0];
  const S = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-11', '2026-12-12', '2026-12-18', '2026-12-19'].map(steps);
  ok('повтор — только когда стало хуже: 1-й, 3-й, 7-й день, дальше раз в неделю', S[0] === S[1] && S[2] === S[3] && S[4] === S[5] && new Set(S).size === 4, S);
  ok('без денег тревоги о деньгах не приходят', !O.alerts(Object.assign({}, full, { money: null })).some(a => /gap|debt/.test(a.step)));
  const w = (p, k = 'owner_alert') => O.wants(Object.assign({ tg_user_id: '555' }, p), k);
  ok('кому: владельцу — пока не выключил, директору — если включил, остальным — нет', w({ role: 'agency_owner' }) && !w({ role: 'agency_owner', tg_settings: { owner_alert: false } }) && !w({ role: 'member', is_director: true }) && w({ role: 'member', is_director: true, tg_settings: { owner_alert: true } })
    && !w({ role: 'member', tg_settings: { owner_alert: true } }) && !w({ role: 'client' }) && !w({ role: 'agency_owner', archived_at: 'x' }) && !w({ role: 'agency_owner', tg_user_id: '-100' }));

  console.log('[C] напомнить клиенту');
  const R = await mod('tg-webhook/remind.mjs'), run = async (data, o = {}) => { const L = []; await R.handleRemind({ data, from: { id: 555 }, message: { chat: { id: 555 }, message_id: 9 } }, { tg: async (m, b) => L.push([m, flat(b.text), (b.reply_markup?.inline_keyboard || []).flat().map(x => x.callback_data)]), today: () => T,
    actor: async () => o.me || { id: 'u1', role: 'agency_owner', agency_id: ID(8) }, item: async () => ({ project: { id: ID(1), name: 'DeTroyd Smart', agency_id: ID(8), tg_chat_id: '-1' }, title: 'Ролик к празднику', sent_at: '2026-12-26T20:00:00Z', open: o.open !== false, data: { approval_id: ID(7) } }),
    mark: async () => !o.twice, unmark: async () => L.push(['unmark']), send: async (p, d) => { L.push(['send', p, d.approval_id]); return o.bad ? { ok: false, error: 'бот удалён из группы' } : { ok: true }; } }); return L; };
  let r = await run('nc:a:' + ID(7)); ok('сначала текст и вопрос, клиенту ничего не ушло', r.length === 1 && /^Отправить клиенту\?/.test(r[0][1]) && /Отправили вам 27 декабря/.test(r[0][1]) && r[0][2].join() === `nc:A:${ID(7)},nc:x:${ID(7)}`, r);
  r = await run('nc:A:' + ID(7)); ok('«Отправить» — уходит, кнопки сняты', r[0].join() === `send,${ID(1)},${ID(7)}` && r[1][0] === 'editMessageText' && /отправлено/.test(r[1][1]) && !r[1][2].length, r);
  ok('«Не отправлять», второй раз за день, клиент уже ответил — не уходит', !(await run('nc:x:' + ID(7))).concat(await run('nc:A:' + ID(7), { twice: 1 }), await run('nc:A:' + ID(7), { open: false })).some(x => x[0] === 'send'));
  ok('чужое агентство и рядовой сотрудник — нет права', !(await run('nc:A:' + ID(7), { me: { role: 'agency_owner', agency_id: ID(99) } })).concat(await run('nc:A:' + ID(7), { me: { role: 'member', agency_id: ID(8) } })).some(x => x[0] === 'send'));
  r = await run('nc:A:' + ID(7), { bad: 1 }); ok('не дошло — сказано почему, и сегодня можно повторить', r.some(x => x[0] === 'unmark') && /бот удалён из группы/.test(r[r.length - 1][1]), r);
  const SA = await mod('tg-send/auth.mjs'); ok('из кабинета такое сообщение не послать — только через бота', !SA.authorize({ kind: 'user', id: 'u1', role: 'agency_owner', agency_id: ID(8) }, { id: ID(1), agency_id: ID(8) }, 'client_remind', true, true).ok);

  console.log('[D] кабинет');
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.goto('http://127.0.0.1:8897/index.html?demo&section=over', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => !/section/.test(location.search) && OP.loaded, null, { timeout: 15000 }); await p.waitForTimeout(500);
  ok('«Просроченные задачи» — доска с этим фильтром', await p.evaluate(() => _agCurModule() === 'planner' && OP.flt === 'over' && OP.view === 'board'));
  await p.goto('http://127.0.0.1:8897/index.html?demo&section=pay', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => /Ближайшие 30 дней/.test((document.querySelector('#ov-fin') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
  ok('«Открыть платежи» — окно ближайших 30 дней', await p.evaluate(() => _agCurModule() === 'finance' && /Ближайшие 30 дней/.test(document.getElementById('ov-fin').innerText)));
  const D = await p.evaluate(async () => { const box = document.createElement('div'); document.body.appendChild(box); const me = window.tMe(), up = [], from = SB.from.bind(SB); me.tg_settings = { new_task: false }; let no = false;
    SB.from = t => t === 'profiles' ? { update: v => ({ eq: () => ({ select: async () => { up.push(v.tg_settings); return no ? { data: [], error: null } : { data: [{ id: me.id }], error: null }; } }) }) } : from(t);
    box.innerHTML = pmOwnHTML(me, true); const s = [...box.querySelectorAll('.tgl')], st = () => s.map(x => +x.classList.contains('on')).join(''); const a = st(); s[0].click(); await new Promise(r => setTimeout(r, 60)); const c = st(); no = true; s[1].click(); await new Promise(r => setTimeout(r, 60)); const d = st(); SB.from = from;
    const none = pmOwnHTML(Object.assign({}, me, { role: 'member', is_director: false }), true), dir = pmOwnHTML(Object.assign({}, me, { role: 'member', is_director: true, tg_settings: null }), true).match(/tgl on/g); box.remove(); return { a, c, d, up, none, dir }; });
  ok('владельцу включено сразу; выключил — сохранилось, прочие настройки целы', D.a === '1111111' && D.c === '0111111' && JSON.stringify(D.up[0]) === '{"new_task":false,"owner_morning":false}', D);
  ok('не сохранилось — выключатель вернулся; сотруднику без проектов раздела нет, директору включены только публикации', D.d === '0111111' && D.none === '' && D.dir.length === 1, D);
  ok('ошибок страницы нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
