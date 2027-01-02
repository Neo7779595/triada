/* probe_payonce — одна оплата проводится один раз: бот (tg-pay), мини-приложение (mini), приёмник SMS (bank-hook).

   Запускается настоящий код функций. Подменены только двери наружу: Telegram, provision-agency, распознавание чека и база.
   Правила базы (order_claim … order_receipt) здесь повторены коротко; сами SQL-функции проверяет
   tests/db/test_task_order_pay_once.sql на настоящем Postgres.

   На бумаге. Продление на 1 месяц = +30 дней. Сколько бы раз ни нажали — +30, один раз.
   Новый кабинет: два одновременных подтверждения — 1 вызов provision-agency, 1 сообщение с паролем. */
const fs = require('fs'), os = require('os'), path = require('path'); const { pathToFileURL } = require('url'); const { stripTypeScriptTypes } = require('module');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FN = path.join(__dirname, '..', 'supabase', 'functions'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'payonce-'));
const z = ms => new Promise(r => setTimeout(r, ms));

/* ── двери наружу ── */
const W = {};                                                  // мир: таблицы, отправленное, сбои
const reset = () => { Object.assign(W, { sent: [], edits: [], prov: 0, fail: {}, users: 0, slow: 0, t: {
  orders: [{ id: 'new1', status: 'receipt', tg_chat_id: 501, ag_name: 'DTR SYSTEM', ag_slug: 'dtr', owner_name: 'Шеф', tariff_key: 'core', tariff_name: 'DTR CORE', months: 1, tail: 13, amount: 249013, currency: 'UZS', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 36e5).toISOString() },
    { id: 'ren1', status: 'receipt', tg_chat_id: 502, renew_agency_id: 'a1', ag_name: 'DeTroyd Smart', ag_slug: 'smart', tariff_key: 'core', tariff_name: 'DTR CORE', months: 1, tail: 14, amount: 249014, currency: 'UZS', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 36e5).toISOString() }],
  agencies: [{ id: 'a1', name: 'DeTroyd Smart', slug: 'smart', plan: 'core', days: 0, tg_owner_chat: 502 }], profiles: [{ id: 'super', role: 'superadmin' }, { id: 'o1', role: 'agency_owner', agency_id: 'a1' }, { id: 'mem', role: 'member' }],
  platform_settings: [{ id: 1, data: { pay_admin_chat: 900 } }], payment_receipts: [], tg_sessions: [{ chat_id: 502, order_id: 'ren1', data: {} }], bank_events: [], pay_intents: [], agency_invites: [] } }); };
const ord = id => W.t.orders.find(o => o.id === id);
const settled = o => o.status === 'provisioned' ? 'done' : o.confirmed_at ? 'used' : null;
const RPC = {
  order_claim: a => { const o = ord(a.p_order); if (!o) return { state: 'missing' }; if (settled(o)) return { state: settled(o) }; if (o.work_at) return { state: 'busy' }; o.work_at = 1; o.work_token = 't' + Math.random(); return { state: 'ok', token: o.work_token, agency_id: o.agency_id || null }; },
  order_link: a => { const o = ord(a.p_order); if (o.work_token !== a.p_token) return false; o.agency_id = a.p_agency; return true; },
  order_release: a => { const o = ord(a.p_order); if (o.work_token === a.p_token) { o.work_at = o.work_token = null; } return true; },
  order_finish: a => { const o = ord(a.p_order); if (o.work_token !== a.p_token || o.status === 'provisioned') return false; Object.assign(o, { status: 'provisioned', confirmed_at: 'now', confirmed_by: a.p_by, work_at: null, work_token: null }); return true; },
  order_renew: a => { const o = ord(a.p_order); if (!o) return { state: 'missing' }; if (settled(o)) return { state: settled(o) }; const g = W.t.agencies.find(x => x.id === o.renew_agency_id); if (!g) return { state: 'no_agency' }; g.days += 30 * (o.months || 1); Object.assign(o, { status: 'provisioned', confirmed_at: 'now' }); return { state: 'ok', plan: g.plan, paid_until: '2027-01-22', plan_changed: false, days_dropped: 0 }; },
  order_reject: a => { const o = ord(a.p_order); if (settled(o)) return settled(o); if (!o.renew_agency_id && (o.agency_id || W.t.agencies.some(x => x.vertical === 'order:' + o.id))) return 'half'; if (o.status === 'rejected') return 'already'; if (o.work_at) return 'busy'; o.status = 'rejected'; return 'ok'; },
  order_receipt: a => { const o = ord(a.p_order); if (settled(o)) return false; o.status = 'receipt'; return true; } };
const db = { from: t => { const f = []; let up = null, ins = null, del = false, one = false, lim = 1e9; const q = {};
  ['select', 'order', 'limit', 'is', 'not', 'gt', 'lt', 'or'].forEach(k => q[k] = (...a) => { if (k === 'limit') lim = a[0]; return q; });
  q.eq = (k, v) => { f.push(r => String(r[k]) === String(v)); return q; }; q.neq = (k, v) => { f.push(r => String(r[k]) !== String(v)); return q; }; q.gte = (k, v) => { f.push(r => String(r[k] || '') >= String(v)); return q; }; q.in = (k, v) => { f.push(r => v.includes(r[k])); return q; };
  q.update = p => { up = p; return q; }; q.insert = p => { ins = p; return q; }; q.upsert = p => { ins = p; return q; }; q.delete = () => { del = true; return q; }; q.single = q.maybeSingle = () => { one = true; return q; };
  q.then = (a, b) => (async () => { await z(1); const T = W.t[t] = W.t[t] || []; if (ins) { const row = { id: t + T.length, created_at: new Date().toISOString(), ...ins }; T.push(row); return { data: row, error: null }; } const L = T.filter(r => f.every(x => x(r))).slice(0, lim);
    if (up) { if (W.fail[t]) return { data: null, error: { message: W.fail[t] } }; L.forEach(r => Object.assign(r, up)); } return { data: one ? (L[0] ? { ...L[0] } : null) : L.map(r => ({ ...r })), error: null }; })().then(a, b); return q; },
  rpc: async (n, a) => { await z(1); if (W.fail[n]) return { data: null, error: { message: W.fail[n] } }; return RPC[n] ? { data: RPC[n](a), error: null } : { data: null, error: null }; },
  auth: { getUser: async t => ({ data: { user: { 'jwt-super': { id: 'super' }, 'jwt-mem': { id: 'mem' } }[t] || null } }), admin: { updateUserById: async () => { W.users++; return { error: null }; } } } };
globalThis.__db = db;
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (u, o = {}) => { u = String(u);
  if (u.includes('/provision-agency')) { W.prov++; const n = W.prov; await z(W.slow || 5); if (W.fail.prov) return J({ error: W.fail.prov }, 400); const id = 'n' + n; W.t.agencies.push({ id, slug: 'dtr', name: 'DTR SYSTEM', days: 0, vertical: JSON.parse(o.body).agency.vertical }); W.t.profiles.push({ id: 'own' + n, role: 'agency_owner', agency_id: id }); if (W.fail.lost) { delete W.fail.lost; throw new Error('соединение оборвалось'); } return J({ agency: { id } }, 201); }
  if (u.includes('/functions/v1/tg-pay')) return H.pay(new Request('https://x/tg-pay', { method: 'POST', headers: o.headers, body: o.body }));
  if (u.includes('api.anthropic.com')) { if (W.onVision) await W.onVision(); return J({ content: [{ type: 'text', text: JSON.stringify({ amount: 249014, currency: 'UZS', receipt_no: 'R1', paid_at: null, card_last4: null }) }] }); }
  if (u.includes('/getFile')) return J({ ok: true, result: { file_path: 'x.jpg' } }); if (u.includes('/file/bot')) return new Response(new Uint8Array([1, 2]));
  if (u.includes('api.telegram.org')) { const b = typeof o.body === 'string' ? JSON.parse(o.body) : {}; if (/send(Message|Photo|Document)/.test(u)) W.sent.push({ ...b, text: b.text ?? b.caption }); if (u.includes('editMessageReplyMarkup')) W.edits.push(b); return J({ ok: true, result: {} }); }
  return J({}); };
const H = {}, ENV = { TELEGRAM_BOT_TOKEN: 'bot', TG_BOT_TOKEN: 'bot', ANTHROPIC_API_KEY: 'ai', TG_WEBHOOK_SECRET: 'hook', SUPABASE_URL: 'https://sb', SUPABASE_SERVICE_ROLE_KEY: 'srk', BANK_HOOK_SECRET: '' };
const load = async (dir, as) => { const d = path.join(TMP, dir); fs.mkdirSync(d, { recursive: true });
  for (const f of fs.readdirSync(path.join(FN, dir))) { const s = fs.readFileSync(path.join(FN, dir, f), 'utf8'); if (f.endsWith('.mjs')) fs.writeFileSync(path.join(d, f), s);
    if (f === 'index.ts') fs.writeFileSync(path.join(d, 'index.mjs'), stripTypeScriptTypes(s, { mode: 'transform' }).replace(/import \{ createClient \} from ["'][^"']+["'];?/, 'const createClient = () => globalThis.__db;')); }
  globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { H[as] = h; } }; await import(pathToFileURL(path.join(d, 'index.mjs')).href + '?' + as); };
const task = async (t, id, jwt = 'jwt-super') => (await H.pay(new Request('https://x/tg-pay', { method: 'POST', headers: { authorization: 'Bearer ' + jwt }, body: JSON.stringify({ task: t, order_id: id }) }))).json();
const tg = b => H.pay(new Request('https://x/tg-pay', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': 'hook' }, body: JSON.stringify(b) }));
const btn = (a, id) => tg({ callback_query: { id: 'q', from: { id: 900 }, message: { message_id: 77, chat: { id: 900 } }, data: a + ':' + id } });
const to = c => W.sent.filter(m => Number(m.chat_id) === c).map(m => m.text), a1 = () => W.t.agencies[0].days;

(async () => {
  const warn = console.error, log = []; console.error = (...a) => log.push(a.join(' '));
  await load('tg-pay', 'pay'); await load('mini', 'mini');

  console.log('\n[П] продление');
  reset(); let r = await task('confirm', 'ren1'); const r2 = await task('confirm', 'ren1');
  ok('подтвердили дважды — срок вырос один раз, на 30 дней; клиенту одно сообщение', r.ok && r2.ok && r2.state === 'done' && a1() === 30 && to(502).length === 1, { r, r2, d: a1(), m: to(502).length });
  r = await task('reject', 'ren1'); ok('«Отклонить» на одобренном — отказа нет, заказ не тронут, клиенту ничего не ушло', !r.ok && r.state === 'done' && ord('ren1').status === 'provisioned' && to(502).length === 1, r);
  await btn('no', 'ren1'); await btn('ok', 'ren1');
  ok('старые кнопки в Telegram после одобрения: ничего не меняют, админу ответ «уже подтверждён», кнопки убраны', a1() === 30 && ord('ren1').status === 'provisioned' && to(502).length === 1 && to(900).every(t => /уже подтверждён/.test(t)) && W.edits.length === 2, { s: to(900), e: W.edits.length });
  reset(); ord('ren1').status = 'rejected'; ord('ren1').confirmed_at = 'раньше'; r = await task('confirm', 'ren1');
  ok('заказ, который когда-то провели и затёрли отказом, второй раз не продлевает', !r.ok && r.state === 'used' && a1() === 0, r);
  reset(); await task('reject', 'ren1'); const m1 = to(502).length; await task('reject', 'ren1'); r = await task('confirm', 'ren1');
  ok('настоящий отказ — одно сообщение клиенту; отклонили по ошибке — подтвердить можно, +30 дней', m1 === 1 && r.ok && a1() === 30 && to(502).filter(t => /не подтверждён/.test(t)).length === 1, { m1, r });
  reset(); const both = await Promise.all([task('confirm', 'ren1'), btn('ok', 'ren1'), task('confirm', 'ren1')]);
  ok('кабинет и Telegram одновременно — +30 дней, одно сообщение клиенту', a1() === 30 && to(502).length === 1 && both[0].ok, a1());
  reset(); W.t.agencies.length = 0; r = await task('confirm', 'ren1'); ok('агентства нет — «готово» не отвечаем', !r.ok && /не найдено/.test(r.error), r);
  reset(); W.fail.order_renew = 'сбой базы'; r = await task('confirm', 'ren1'); ok('база отказала — ok:false с причиной, заказ остаётся в очереди', !r.ok && /сбой базы/.test(r.error) && ord('ren1').status === 'receipt', r);

  console.log('\n[Н] новый кабинет');
  reset(); W.slow = 60; const two = await Promise.all([task('confirm', 'new1'), btn('ok', 'new1')]);
  ok('два одновременных подтверждения — один кабинет, один пароль клиенту, ложного «не создан» нет', W.prov === 1 && to(501).length === 1 && /открыт/.test(to(501)[0]) && !/ещё создаётся/.test(to(501)[0]) && ord('new1').status === 'provisioned' && two[0].ok, { p: W.prov, m: to(501), a: to(900) });
  reset(); W.slow = 60; const c = task('confirm', 'new1'); await z(20); r = await task('reject', 'new1'); await c;
  ok('«Отклонить», пока кабинет создаётся, — отказа нет', !r.ok && r.state === 'busy' && ord('new1').status === 'provisioned' && !to(501).some(t => /не подтверждён/.test(t)), r);
  reset(); W.fail.agencies = 'обрыв'; r = await task('confirm', 'new1'); const st = ord('new1').status, half = W.prov; delete W.fail.agencies; const again = await task('confirm', 'new1');
  ok('сорвалось после создания — ok:false; повтор доделывает тот же кабинет с новым паролем, второго не создаёт', !r.ok && st === 'receipt' && half === 1 && again.ok && W.prov === 1 && W.users === 1 && W.t.agencies.filter(a => a.slug === 'dtr').length === 1, { r, again, p: W.prov, u: W.users });
  reset(); W.fail.lost = 1; r = await task('confirm', 'new1');
  ok('ответ о создании потерялся — свой кабинет найден по метке заказа и доделан; метка стёрта', r.ok && W.prov === 1 && W.users === 1 && to(501).length === 1 && !W.t.agencies.some(a => a.vertical), { r, p: W.prov, a: W.t.agencies });
  reset(); W.t.agencies.push({ id: 'чужой', slug: 'dtr', name: 'DTR SYSTEM', days: 7, vertical: 'SMM' }); W.fail.prov = 'already been registered'; r = await task('confirm', 'new1');
  ok('адрес занят чужим кабинетом — его не трогаем: пароль и срок прежние', !r.ok && W.users === 0 && !W.t.agencies[1].access_pass && !W.t.agencies[1].paid_until, r);
  reset(); W.fail.order_claim = 'функции нет'; r = await task('confirm', 'new1'); ok('до создания не дошло — клиента не пугаем', !r.ok && to(501).length === 0, to(501));
  reset(); W.fail.prov = 'A user with this email address has already been registered'; r = await task('confirm', 'new1');
  ok('адрес занят — понятная причина, заказ не помечен выданным', !r.ok && /уже занят/.test(r.error) && ord('new1').status === 'receipt', r);

  console.log('\n[Ч] чек вдогонку');
  reset(); W.onVision = () => task('confirm', 'ren1'); await tg({ message: { chat: { id: 502, type: 'private' }, from: { id: 502 }, photo: [{ file_id: 'f' }] } }); W.onVision = null; const back = ord('ren1').status; await task('confirm', 'ren1');
  ok('подтвердили, пока распознавали чек, — заказ не возвращается «на проверку», срок не растёт второй раз', back === 'provisioned' && a1() === 30 && !to(900).some(t => /на проверку/.test(t)), { back, d: a1() });

  console.log('\n[К] кто может');
  reset(); const f1 = await task('confirm', 'ren1', 'jwt-mem'), f2 = await task('reject', 'ren1', 'nobody'); const sw = await H.pay(new Request('https://x/tg-pay?task=sweep', { method: 'POST', body: '{}' }));
  ok('сотрудник и посторонний не решают; ночную рассылку снаружи не запустить', f1.error === 'forbidden' && f2.error === 'forbidden' && sw.status === 403 && ord('ren1').status === 'receipt', { f1, f2, s: sw.status });
  await load('bank-hook', 'bank'); const sms = (s, t) => H.bank(new Request('https://x/bank', { method: 'POST', headers: s ? { 'x-hook-secret': s } : {}, body: JSON.stringify({ text: t }) }));
  const T = 'Popolnenie: 249 014 sum. Balans: 1 000'; ok('приёмник SMS без заданного секрета закрыт для всех', (await sms('', T)).status === 403 && a1() === 0);
  const M = await import(pathToFileURL(path.join(FN, 'bank-hook', 'sms.mjs')).href);
  ok('секрет: верный пускает, неверный, пустой и короткий — нет', M.hookAllowed('0123456789abcdef', '0123456789abcdef') && !M.hookAllowed('0123456789abcdef', '0123456789abcdeX') && !M.hookAllowed('', '') && !M.hookAllowed('abc', 'abc') && !M.hookAllowed('0123456789abcdef', null));
  const A = M.incomeAmount, yes = ['Popolnenie: 249 014 sum. Karta *1234. Balans: 1 900 000', 'Popolnenie 23.12.2026 14:05 249 014 sum', 'Пополнение 249 014.00 сум', 'Поступление 249.014,00 UZS Остаток 5 000 000', 'Kirim: 249014 som'], no = ['Списание: 249 014 сум', 'Oplata: 249 014 sum', 'Spisanie 249 014 sum. Tel +998901112233', 'Возврат: поступление 249 014', 'Balans: 249 014 sum', 'Popolnenie: Balans 249 014', '249 014'];
  ok('SMS: сумма берётся только из явного поступления, остаток, дата и копейки не путают; списание, оплата, возврат — мимо', yes.every(t => A(t) === 249014) && no.every(t => A(t) === null) && A('Popolnenie: 50 000 sum. Balans: 249 014 sum') === 50000, [yes.map(A), no.map(A)]);
  const S = 'probe-0123456789abc', load2 = async () => { ENV.BANK_HOOK_SECRET = S; await load('bank-hook', 'bank2'); }; await load2(); const sms2 = t => H.bank2(new Request('https://x/bank', { method: 'POST', headers: { 'x-hook-secret': S }, body: JSON.stringify({ text: t }) }));
  reset(); await sms2(T); await sms2(T); ok('SMS о поступлении проводит заказ; повтор того же SMS ничего не добавляет', a1() === 30 && W.t.bank_events.length === 1 && W.t.bank_events[0].matched, W.t.bank_events);
  reset(); await task('confirm', 'ren1'); await sms2(T); Object.assign(ord('new1'), { amount: 249014 }); const free = W.t.bank_events.some(e => !e.matched);
  ok('подтвердил человек, SMS пришла позже — поступление закреплено за тем же заказом, другой им не оплатить', a1() === 30 && !free, W.t.bank_events);
  reset(); W.fail.order_renew = 'сбой'; const bad = await sms2(T); ok('не провелось — форвардер получает 502 и повторит, администратору написали', bad.status === 502 && !W.t.bank_events[0].matched && to(900).some(t => /Продление не прошло/.test(t)), { s: bad.status, a: to(900) });
  delete W.fail.order_renew; await sms2(T); ok('повтор после сбоя — проведено, событие одно', a1() === 30 && W.t.bank_events.length === 1 && W.t.bank_events[0].matched, W.t.bank_events);
  reset(); W.t.bank_events.push({ id: 'old', amount: 249014, matched: false, order_id: null, created_at: '2026-01-01T00:00:00Z' }); await tg({ message: { chat: { id: 502, type: 'private' }, from: { id: 502 }, photo: [{ file_id: 'f' }] } });
  ok('старое ничьё поступление новый заказ не оплачивает — решает человек', a1() === 0 && to(900).some(t => /на проверку/.test(t)), a1());
  /* счета ровные: одну сумму ждут от разных людей, SMS никого не подтверждает — решает человек */
  reset(); W.t.orders.forEach(o => Object.assign(o, { tail: 0, amount: 249014 })); await sms2(T); ok('ровные счета: SMS не угадывает, чей платёж, — поступление записано, никто не подтверждён', a1() === 0 && W.prov === 0 && W.t.bank_events.length === 1 && !W.t.bank_events[0].matched && W.t.orders.every(o => o.status === 'receipt'), W.t.orders);
  await tg({ message: { chat: { id: 502, type: 'private' }, from: { id: 502 }, photo: [{ file_id: 'f' }] } }); ok('и квитанция к ровному счёту сама кабинет не продлевает, даже когда SMS уже пришла', a1() === 0 && to(900).some(t => /на проверку/.test(t)), a1());
  console.error = warn; fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
