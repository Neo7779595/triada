/* Мир для испытания оплаты (load_pay.js): настоящий код функций tg-pay, mini и bank-hook на настоящей базе.
   Подменены только двери наружу: Telegram, распознавание чека, provision-agency.

   База: PAY_PG="<папка сокета> <порт> <база>" — Postgres из run.sh, 20 параллельных соединений, как у PostgREST в бою;
         PAY_PGLITE=<путь к @electric-sql/pglite> — база в памяти для запуска без Postgres, соединение одно (одновременности нет).
   Код:  PAY_FN=<папка функций> — чтобы тем же испытанием проверить другую версию.

   Telegram — по правилам Bot API: в личный чат одно сообщение в секунду, в группу 20 в минуту, от бота 30 в секунду;
   лишнее — 429 с retry_after, и пока он идёт, чат закрыт. Вебхук: до 40 соединений сразу; ответ не 2xx — повтор. */
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), { pathToFileURL } = require('url'), M = require('module');
const ROOT = path.join(__dirname, '..', '..'), FN = process.env.PAY_FN || path.join(ROOT, 'supabase', 'functions');
const z = ms => new Promise(r => setTimeout(r, ms)), rnd = (a, b) => a + Math.random() * (b - a);

/* ── база: SQL напрямую, снаружи — как клиент Supabase ── */
function psqlDriver(dir, port, name, size = 20) {
  const pool = [], wait = [];
  for (let i = 0; i < size; i++) {
    const p = spawn('stdbuf', ['-oL', 'psql', '-h', dir, '-p', port, '-U', 'postgres', '-d', name, '-X', '-q', '-At'], { stdio: ['pipe', 'pipe', 'ignore'] }), c = { p, buf: '', n: 0 };
    p.stdout.setEncoding('utf8'); p.stdout.on('data', d => { c.buf += d; const m = c.buf.indexOf('@@' + c.n + '@@'); if (m >= 0 && c.buf.indexOf('\n', m) >= 0) { const out = c.buf.slice(0, m), end = c.buf.slice(m + 4 + String(c.n).length, c.buf.indexOf('\n', m)).trim(); c.buf = ''; const d2 = c.done; c.done = null; (wait.shift() || (x => pool.push(x)))(c); d2(out, end); } });
    p.stdin.write('set role service_role;\n'); pool.push(c);
  }
  const conn = () => pool.length ? Promise.resolve(pool.pop()) : new Promise(r => wait.push(r));
  return { parallel: size, close: () => { for (const c of pool) c.p.stdin.end('\\q\n'); },
    run: async (sql, su) => { const c = await conn(); return new Promise(r => { c.n++; c.buf = ''; c.done = (out, end) => { const [, code, msg] = /^(\S+) ?(.*)$/.exec(end) || []; r(code === '00000' ? { out: out.trim() } : { error: { code, message: msg } }); }; c.p.stdin.write((su ? 'reset role;\n' : '') + sql + ';\n\\echo @@' + c.n + '@@ :SQLSTATE :LAST_ERROR_MESSAGE\n' + (su ? 'set role service_role;\n' : '')); }); } };
}
async function pgliteDriver(dir) {
  const { PGlite } = await import(pathToFileURL(path.join(dir, 'dist', 'index.js')).href), { pgcrypto } = await import(pathToFileURL(path.join(dir, 'dist', 'contrib', 'pgcrypto.js')).href), db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(fs.readFileSync(path.join(ROOT, 'tests/db/stub.sql'), 'utf8'));
  for (const m of fs.readdirSync(path.join(ROOT, 'supabase/migrations')).filter(x => x.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(path.join(ROOT, 'supabase/migrations', m), 'utf8'));
  const run = async (sql, su) => { try { if (su) await db.exec('reset role'); const r = await db.exec(sql), L = r.filter(x => x.rows && x.rows.length).at(-1), v = L && L.rows && L.rows[0] ? Object.values(L.rows[0])[0] : ''; return { out: v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? '') }; } catch (e) { return { error: { code: e.code || 'XX000', message: e.message } }; } finally { if (su) await db.exec('set role service_role'); } };
  let tail = Promise.resolve(); await db.exec('set role service_role');                                   // соединение одно: смена роли не должна попасть в чужой запрос
  return { parallel: 1, run: (sql, su) => { const p = tail.then(() => run(sql, su)); tail = p.then(() => 0); return p; }, close: () => db.close() };
}
const lit = v => v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : "'" + String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''") + "'" + (typeof v === 'object' ? '::jsonb' : '');
const col = k => k.includes('->>') ? k.split('->>')[0] + "->>'" + k.split('->>')[1] + "'" : '"' + k + '"';

function client(W) {
  const exec = async sql => {
    await z(rnd(1, 6)); const bad = W.dbFail && Math.random() < W.dbFail, late = bad && Math.random() < 0.3;                      // сбой базы: обычно до запроса, иногда потерян ответ
    if (W.dbDown || (bad && !late)) return { error: { message: 'соединение с базой прервано', code: '' } };
    const r = await W.sql.run(sql); return late ? { error: { message: 'соединение с базой прервано', code: '' } } : r; };
  const rows = r => r.error ? { data: null, error: r.error } : { data: JSON.parse(r.out || '[]'), error: null };
  const from = t => { const w = []; let cols = '*', ord = [], lim = '', one = 0, op = 'select', body, opt = {}, ret = false; const q = {};
    q.select = (c = '*') => { cols = c; ret = true; return q; }; q.order = (k, o) => { ord.push(col(k) + (o && o.ascending === false ? ' desc' : '')); return q; }; q.limit = n => { lim = ' limit ' + n; return q; };
    for (const [k, s] of [['eq', '='], ['neq', '<>'], ['gt', '>'], ['gte', '>='], ['lt', '<'], ['lte', '<=']]) q[k] = (c, v) => { w.push(col(c) + ' ' + s + ' ' + lit(v)); return q; };
    q.is = (c, v) => { w.push(col(c) + ' is ' + lit(v)); return q; }; q.not = (c, o, v) => { w.push('not (' + col(c) + ' ' + o + ' ' + lit(v) + ')'); return q; }; q.in = (c, v) => { w.push(v.length ? col(c) + ' in (' + v.map(lit).join(',') + ')' : 'false'); return q; };
    q.insert = b => { op = 'insert'; body = b; return q; }; q.upsert = (b, o = {}) => { op = 'upsert'; body = b; opt = o; return q; }; q.update = b => { op = 'update'; body = b; return q; }; q.delete = () => { op = 'delete'; return q; };
    q.single = () => { one = 2; return q; }; q.maybeSingle = () => { one = 1; return q; };
    const sql = () => { const T = 'public.' + t, where = w.length ? ' where ' + w.join(' and ') : '', list = cols.split(',').map(c => c.trim()).map(c => c === '*' ? '*' : col(c)).join(','), tail = (ord.length ? ' order by ' + ord.join(',') : '') + lim;
      const pack = s => "select coalesce(json_agg(q), '[]')::text from (" + s + ') q', dml = s => 'with q as (' + s + " returning *) select coalesce(json_agg(q), '[]')::text from q";
      if (op === 'select') return pack('select ' + list + ' from ' + T + where + tail);
      if (op === 'delete') return dml('delete from ' + T + where);
      const b = JSON.parse(JSON.stringify(body)), keys = Object.keys(b), K = keys.map(k => '"' + k + '"').join(',');
      if (op === 'update') return dml('update ' + T + ' set (' + K + ') = (select ' + K + ' from jsonb_populate_record(null::' + T + ', ' + lit(b) + '))' + where);
      const ins = 'insert into ' + T + ' (' + K + ') select ' + K + ' from jsonb_populate_record(null::' + T + ', ' + lit(b) + ')'; if (op === 'insert') return dml(ins);
      const pk = opt.onConflict || { tg_sessions: 'chat_id' }[t]; return dml(ins + ' on conflict (' + pk + ') do ' + (opt.ignoreDuplicates ? 'nothing' : 'update set ' + keys.map(k => '"' + k + '" = excluded."' + k + '"').join(','))); };
    q.then = (a, b) => (async () => { const r = rows(await exec(sql())); if (r.error) return r; if (one === 2 && r.data.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'строк: ' + r.data.length } }; return { data: one ? r.data[0] ?? null : r.data, error: null }; })().then(a, b);
    return q; };
  const sets = {};
  const rpc = async (fn, a = {}) => {
    if (sets[fn] === undefined) sets[fn] = (await W.sql.run("select coalesce(bool_or(proretset)::text, 'нет') from pg_proc where pronamespace = 'public'::regnamespace and proname = " + lit(fn))).out;
    if (sets[fn] === 'нет') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } };
    const call = 'public.' + fn + '(' + Object.entries(a).filter(([, v]) => v !== undefined).map(([k, v]) => k + ' => ' + lit(v)).join(', ') + ')';
    const r = await exec(sets[fn] === 'true' || sets[fn] === 't' ? "select coalesce(json_agg(q), '[]')::text from " + call + ' q' : 'select to_json(' + call + ')::text');
    return r.error ? { data: null, error: r.error } : { data: r.out === '' ? null : JSON.parse(r.out), error: null }; };
  return { from, rpc, auth: { getUser: async () => ({ data: {} }), admin: { updateUserById: async () => ({ error: null }) } } };
}

/* ── Telegram, чеки и выдача кабинета ── */
const J = (b, s = 200, h = {}) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json', ...h } });
function telegram(W) {
  W.sent = []; W.edits = []; W.cb = []; W.tg429 = 0; W.chats = new Map(); W.botTimes = []; W.mid = 0;
  const limit = chat => { const now = Date.now(), c = W.chats.get(chat) || { times: [], until: 0, streak: 0 }; W.chats.set(chat, c);
    if (now < c.until) return Math.ceil((c.until - now) / 1000);
    W.botTimes = W.botTimes.filter(t => now - t < 1000); if (W.botTimes.length >= 30) return 1;
    const group = chat < 0, span = group ? 60e3 : 1000, max = group ? 20 : 1; c.times = c.times.filter(t => now - t < span);
    if (c.times.length >= max) { c.streak++; const s = group ? Math.ceil((c.times[0] + span - now) / 1000) : Math.min(8, 1 + c.streak); c.until = now + s * 1000; return s; }
    c.streak = 0; c.times.push(now); W.botTimes.push(now); return 0; };
  return async (u, o) => {
    await z(rnd(20, 120)); const p0 = typeof o?.body === 'string' ? JSON.parse(o.body) : {}, note = x => W.trace && W.trace.push([Date.now(), Number(p0.chat_id), x + ' ' + u.split('/').pop().slice(0, 20) + ' ' + String(p0.text || '').slice(0, 30)]);
    if (Math.random() < (W.netFail || 0)) { note('сеть'); throw new TypeError('fetch failed'); } note('отправка');
    if (u.includes('/getFile')) return J({ ok: true, result: { file_path: decodeURIComponent(u.split('file_id=')[1]) } });
    if (u.includes('/file/bot')) return new Response(new Uint8Array([0xff, 0xd8, 0xff, ...Buffer.from(u.split('/').pop())]));
    const m = u.split('/').pop(), b = typeof o.body === 'string' ? JSON.parse(o.body) : Object.fromEntries(o.body || []); if (typeof b.reply_markup === 'string') b.reply_markup = JSON.parse(b.reply_markup);
    if (m === 'answerCallbackQuery') { W.cb.push(b); return J({ ok: true, result: true }); }
    if (!/^(send|edit)/.test(m)) return J({ ok: true, result: true });
    const K = b.reply_markup && b.reply_markup.inline_keyboard; if (K && !(Array.isArray(K) && K.every(Array.isArray))) return J({ ok: false, error_code: 400, description: 'Bad Request: expected an Array of InlineKeyboardButton' }, 400);      // как в бою
    const chat = Number(b.chat_id); if (W.blocked && W.blocked.has(chat)) return J({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }, 403);
    const s = limit(chat); if (s) { W.tg429++; return J({ ok: false, error_code: 429, description: 'Too Many Requests: retry after ' + s, parameters: { retry_after: s } }, 429); }
    if (m === 'editMessageReplyMarkup') { W.edits.push(b); return J({ ok: true, result: {} }); }
    const msg = { m, chat, text: String(b.text ?? b.caption ?? ''), markup: b.reply_markup, file: b.photo ?? b.document ?? null, id: ++W.mid, at: Date.now() }; W.sent.push(msg); return J({ ok: true, result: { message_id: msg.id } }); };
}
async function vision(W, o) {
  await z(rnd(W.seeMin ?? 2000, W.seeMax ?? 12000)); const x = Math.random(); if (x < (W.seeFail || 0)) { W.seen429 = (W.seen429 || 0) + 1; return x < W.seeFail * 0.75 ? J({ error: { type: 'rate_limit_error' } }, 429, { 'retry-after': '3' }) : J({ error: { type: 'overloaded_error' } }, 529); }
  const body = JSON.parse(o.body), name = Buffer.from(body.messages[0].content[0].source.data, 'base64').subarray(3).toString(), p = W.paid[name] || {}; W.looks = (W.looks || 0) + 1;
  return J({ content: [{ type: 'text', text: JSON.stringify({ is_receipt: true, amount: null, currency: 'UZS', receipt_no: null, paid_at: null, card_last4: null, provider: 'payme', ...p }) }] });
}
async function provisionAgency(W, o) {
  await z(rnd(200, 900)); const a = JSON.parse(o.body).agency; W.prov.push({ mark: a.vertical, slug: a.slug });
  if (W.slugs.has(a.slug)) return J({ error: 'A user with this email address has already been registered' }, 400); W.slugs.add(a.slug);
  const r = await W.sql.run('with a as (insert into public.agencies (id, name, slug, status, plan, vertical) values (gen_random_uuid(), ' + [a.name, a.slug, 'active', a.plan, a.vertical].map(lit).join(',') + ") returning id), p as (insert into public.profiles (id, agency_id, role, full_name) select gen_random_uuid(), id, 'agency_owner', 'Владелец' from a) select id from a");
  if (r.error) return J({ error: r.error.message }, 400); return J({ agency: { id: r.out.trim() } }, 201);
}

/* ── собрать мир ── */
async function makeWorld() {
  process.on('unhandledRejection', e => { W.stray = (W.stray || 0) + 1; W.strayText = String((e && e.stack) || e); });
  const W = { paid: {}, prov: [], slugs: new Set(), bg: new Set(), H: {}, upd: 1000, hooks: 0, redelivered: 0 };
  W.sql = process.env.PAY_PG ? psqlDriver(...process.env.PAY_PG.split(' ')) : await pgliteDriver(process.env.PAY_PGLITE);
  const hi = await Promise.race([W.sql.run('select 1'), z(20e3)]); if (!hi || hi.out !== '1') throw new Error('база не отвечает: ' + JSON.stringify(hi));
  const r = await W.sql.run(`create table if not exists public.bank_events (id uuid primary key default gen_random_uuid(), amount numeric, raw_text text, order_id uuid, matched boolean not null default false, created_at timestamptz not null default now());
    create schema if not exists net; create table if not exists net._q (id bigint generated always as identity, url text, headers jsonb, body jsonb);
    create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint language sql as 'insert into net._q (url, headers, body) values ($1, $4, $2) returning id';
    grant all on public.orders, public.agencies, public.profiles, public.tariffs, public.platform_settings, public.tg_sessions, public.payment_receipts, public.pay_intents, public.bank_events to service_role; grant usage on schema net to service_role; grant all on net._q to service_role;
    insert into public.tariffs (key, name, price, price_usd, quarterly_price_usd, sort) values ('pay_core', 'DTR CORE', 249000, 20, null, 0) on conflict (key) do update set price = 249000, price_usd = 20, quarterly_price_usd = null, sort = 0`, true);
  if (r.error) throw new Error('мир не собрался: ' + r.error.message);
  const ENV = { TELEGRAM_BOT_TOKEN: 'bot', TG_BOT_TOKEN: 'bot', ANTHROPIC_API_KEY: 'ai', TG_WEBHOOK_SECRET: 'hook', SUPABASE_URL: 'https://sb', SUPABASE_SERVICE_ROLE_KEY: 'srk', BANK_HOOK_SECRET: 'proba-proba-proba-proba' };
  globalThis.__db = client(W); const tg = telegram(W);
  globalThis.fetch = async (u, o = {}) => { u = String(u); const s = (async () => {
    if (u.includes('api.telegram.org')) return tg(u, o); if (u.includes('api.anthropic.com')) return vision(W, o); if (u.includes('/provision-agency')) return provisionAgency(W, o);
    if (u.includes('/functions/v1/tg-pay')) return W.H['tg-pay'](new Request(u.replace('https://sb', 'https://x'), { method: 'POST', headers: o.headers, body: o.body })); return J({}); })();
    if (!o.signal) return s; return Promise.race([s, new Promise((_, no) => o.signal.addEventListener('abort', () => no(Object.assign(new Error('timeout'), { name: 'TimeoutError' }))))]); };
  globalThis.EdgeRuntime = { waitUntil: p => { const q = Promise.resolve(p).catch(e => { W.bgError = e; }).finally(() => W.bg.delete(q)); W.bg.add(q); } };
  const TMP = W.tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'payload-'));
  for (const d of ['_shared', 'tg-pay', 'mini', 'bank-hook']) { fs.mkdirSync(path.join(TMP, d)); for (const f of fs.readdirSync(path.join(FN, d))) { const s = fs.readFileSync(path.join(FN, d, f), 'utf8'); if (/\.mjs$/.test(f)) fs.writeFileSync(path.join(TMP, d, f), s); if (f === 'index.ts') fs.writeFileSync(path.join(TMP, d, 'index.mjs'), M.stripTypeScriptTypes(s).replace(/import \{ createClient \} from ["'][^"']+["'];?/, 'const createClient = () => globalThis.__db;')); } }
  for (const d of ['tg-pay', 'mini', 'bank-hook']) { globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { W.H[d] = h; } }; await import(pathToFileURL(path.join(TMP, d, 'index.mjs')).href); }

  /* вебхук: как Telegram — не больше 40 соединений сразу, на отказ или тишину в минуту повторяет тот же update */
  let open = 0; const line = [];
  const pass = async u => { const M0 = u.message || u.callback_query.message; if (W.trace) W.trace.push([Date.now(), M0.chat.id, 'человек ' + JSON.stringify(u.message ? u.message.text || 'контакт или чек' : u.callback_query.data)]); for (let k = 0; k < 6; k++) { if (open >= 40) await new Promise(r => line.push(r)); open++; W.hooks++; let good = false;
    try { const r = await Promise.race([W.H['tg-pay'](new Request('https://x/tg-pay', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': 'hook' }, body: JSON.stringify(u) })), z(60e3).then(() => null)]); good = !!r && r.status < 300; } catch (_) { /* повторит */ } finally { open--; (line.shift() || (() => 0))(); }
    if (good) return true; W.redelivered++; await z(1000 * (k + 1)); } return false; };
  W.update = b => { const u = { update_id: ++W.upd, ...b }; return pass(u); }; W.again = u => pass(u);
  const who = c => ({ chat: { id: c, type: 'private' }, from: { id: c } });
  W.text = (c, t) => W.update({ message: { ...who(c), text: t } }); W.contact = (c, n) => W.update({ message: { ...who(c), contact: { user_id: c, first_name: n, phone_number: '+998 00 000 00 00' } } });
  W.photo = (c, f) => W.update({ message: { ...who(c), photo: [{ file_id: f, file_unique_id: 'u-' + f }] } }); W.btn = (c, d) => W.update({ callback_query: { id: 'q' + W.upd, from: { id: c }, message: { message_id: 7, chat: { id: c } }, data: d } });
  /* расписание: pg_cron раз в минуту зовёт pay_tick, pg_net доставляет запрос. Нет функции (прежний код) — ничего не происходит */
  W.cron = async () => { const t = await W.sql.run('select public.pay_tick()'); if (t.error) { if (t.error.code !== '42883') throw new Error(t.error.message); return; }
    const q = await W.sql.run("with d as (delete from net._q returning *) select coalesce(json_agg(d), '[]')::text from d"); for (const x of JSON.parse(q.out || '[]')) W.H['tg-pay'](new Request(x.url, { method: 'POST', headers: x.headers, body: JSON.stringify(x.body) })).catch(() => 0); };
  W.to = (c, re) => W.sent.filter(m => m.chat === c && (!re || re.test(m.text))); W.until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await z(50); } return null; };
  W.rows = async q => JSON.parse((await W.sql.run("select coalesce(json_agg(q), '[]')::text from (" + q + ') q')).out || '[]'); W.one = async q => (await W.rows(q))[0];
  /* в обход прав — очередь снаружи закрыта даже службе: ей оставлены только функции */
  W.su = async q => { const r = await W.sql.run(q, true); if (r.error) throw new Error(r.error.message + ' · ' + q.slice(0, 120)); return r.out; };
  W.peek = async q => JSON.parse(await W.su("select coalesce(json_agg(q), '[]')::text from (" + q + ') q'));
  W.order = async o => (JSON.parse((await W.sql.run('with q as (insert into public.orders (tg_chat_id, tg_user_id, tariff_key, tariff_name, base_amount, amount, tail, ag_name, ag_slug, owner_name, status, currency, country, months, expires_at, created_at) select ' +
    [o.chat, o.chat, 'pay_core', 'DTR CORE', 249000, o.amount, 1, 'DTR SYSTEM', o.slug || 'dtr-' + o.chat, 'Мираншах', o.status || 'pending', 'UZS', 'UZ', 1].map(lit).join(',') + `, now() + interval '${o.left ?? 50} minutes', now() - interval '${o.age ?? 10} minutes' returning *) select coalesce(json_agg(q), '[]')::text from q`)).out)[0]);
  W.initData = id => { const C = require('crypto'), p = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id, first_name: 'Мираншах' }) }, s = Object.keys(p).sort().map(k => k + '=' + p[k]).join('\n'), k = C.createHmac('sha256', 'WebAppData').update('bot').digest(); return new URLSearchParams({ ...p, hash: C.createHmac('sha256', k).update(s).digest('hex') }).toString(); };
  W.mini = async (id, b) => (await W.H.mini(new Request('https://x/mini', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...b, initData: W.initData(id) }) }))).json();
  W.jpg = name => 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, ...Buffer.from(name)]).toString('base64');
  W.sms = t => W.H['bank-hook'](new Request('https://x/bank', { method: 'POST', headers: { 'x-hook-secret': ENV.BANK_HOOK_SECRET }, body: JSON.stringify({ text: t }) }));
  W.settings = d => W.sql.run('update public.platform_settings set data = ' + lit(d)); W.idle = async () => { while (W.bg.size) await Promise.all([...W.bg]); };
  const empty = () => W.sql.run('do $$ begin delete from public.pay_notices; delete from public.pay_updates; delete from public.pay_gate where chat_id <> 0; update public.pay_gate set token = null; exception when undefined_table then null; end $$', true);
  W.clean = async () => { await empty(); await W.idle(); await W.sql.run('delete from public.orders; delete from public.payment_receipts; delete from public.tg_sessions; delete from public.bank_events'); await empty();
    Object.assign(W, { sent: [], edits: [], cb: [], prov: [], tg429: 0, looks: 0, seen429: 0, hooks: 0, redelivered: 0, netFail: 0, seeFail: 0, seeMin: 5, seeMax: 20, dbFail: 0, dbDown: false, blocked: null }); W.chats.clear(); };
  W.stop = () => { W.sql.close(); fs.rmSync(TMP, { recursive: true, force: true }); };
  return W;
}
module.exports = { makeWorld, psqlDriver, z, rnd };
