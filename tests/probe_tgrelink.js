/* probe_tgrelink — ключ бота сменили: бот сам возвращается на связь, сообщения не теряются, ключ нигде не виден.
   Настоящие tg-planner и tg-client на поддельном Telegram: он, как настоящий, помнит вебхук и подпись, а старый ключ не принимает. */
const path = require('path'), fs = require('fs'), os = require('os'), { pathToFileURL } = require('url'), { stripTypeScriptTypes } = require('module');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 1200) : '')); } };
const FN = path.join(__dirname, '..', 'supabase', 'functions'), OLD = '111:old-test-value', NEW = '111:new-test-value', BASE = 'https://db.test', SELF = BASE + '/functions/v1/tg-client';
const wipe = d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) {} };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tgrelink-')); fs.cpSync(FN, tmp, { recursive: true });
  for (const f of ['tg-planner/index', 'tg-client/index', 'tg-client/client', 'tg-client/secret', 'tg-webhook/secret']) { const p = path.join(tmp, f + '.ts'); fs.writeFileSync(path.join(tmp, f + '.run.mjs'), stripTypeScriptTypes(fs.readFileSync(p, 'utf8')).replace(/import \{ createClient[^}]*\} from "[^"]+";/g, 'const createClient = globalThis.__rl.createClient;').replace(/from "(\.[^"]+)\.ts"/g, 'from "$1.run.mjs"')); }
  const at = f => pathToFileURL(path.join(tmp, ...f.split('/'))).href, R = await import(at('_shared/relink.mjs')), S1 = await import(at('tg-client/secret.run.mjs')), S2 = await import(at('tg-webhook/secret.run.mjs'));

  console.log('[A] правила');
  ok('подпись та же, что проверяют tg-client и tg-webhook', await R.hookSecret(NEW) === await S1.tgWebhookSecret(NEW) && await R.hookSecret(NEW) === await S2.tgWebhookSecret(NEW));
  const fp = await R.fingerprint(OLD); ok('отпечаток: у каждого ключа свой; ни ключа, ни подписи в нём нет', fp !== await R.fingerprint(NEW) && fp.length === 22 && !OLD.includes(fp) && !(await R.hookSecret(OLD)).includes(fp));
  const W = (i, k = true) => R.whyRelink({ url: SELF, ...i }, SELF, k, 10000);
  ok('когда подключать заново: новый ключ, пустой или чужой адрес, свежий отказ 401', !W({}) && W({}, false) === 'key' && W({ url: '' }) === 'empty' && W({ url: 'https://x.test' }) === 'address' && W({ last_error_message: 'Wrong response from the webhook: 401 Unauthorized', last_error_date: 9700 }) === 'refused');
  ok('старый отказ и другие сбои — не повод', !W({ last_error_message: 'Wrong response from the webhook: 401 Unauthorized', last_error_date: 9000 }) && !W({ last_error_message: 'Connection timed out', last_error_date: 9990 }));
  ok('второй ключ: забыли сменить — видно; нет его, такой же или другой бот — молчим', R.secondStale(NEW, OLD) && !R.secondStale(NEW, '') && !R.secondStale(NEW, NEW) && !R.secondStale(NEW, '222:x'));

  console.log('[B] смена ключа целиком');
  const env = { TG_BOT_TOKEN: OLD, TELEGRAM_BOT_TOKEN: OLD, CRON_SECRET: 'cron', SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: 'svc' }, printed = [], C0 = { log: console.log, error: console.error }, F0 = globalThis.fetch;
  const T = { key: OLD, hook: { url: SELF, allowed_updates: ['message', 'callback_query'], max_connections: 20 }, secret: await R.hookSecret(OLD), sets: [], down: false }, up = []; let rows = [], dbDown = false, H = null, seq = 1;
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
  globalThis.fetch = async (u, i = {}) => { u = String(u);
    if (u.startsWith(BASE)) { up.push([u, new Headers(i.headers).get('x-telegram-bot-api-secret-token')]); return json({ ok: true }); }
    if (T.down) throw new Error('fetch failed: ' + u);
    const [, key, m] = u.match(/bot([^/]+)\/(\w+)/); if (key !== T.key) return json({ ok: false, error_code: 401, description: 'Unauthorized' }, 401);
    if (m === 'getWebhookInfo') return json({ ok: true, result: { ...T.hook } });
    if (m === 'setWebhook') { const b = JSON.parse(i.body); T.sets.push(b); T.hook = { url: b.url, allowed_updates: b.allowed_updates, max_connections: b.max_connections }; T.secret = b.secret_token; return json({ ok: true, result: true }); }
    return json({ ok: true, result: {} }); };
  const from = tb => { const F = []; let op = '', rw; const o = new Proxy({}, { get: (_, k) => k === 'then' ? res => { if (tb !== 'deadline_reminders') return res({ data: [], error: null }); if (dbDown) return res({ data: null, error: { message: 'нет связи' } }); const hit = x => F.every(([m, c, v]) => m === 'eq' ? x[c] === v : x[c] !== v);
    if (op === 'upsert') { if (!rows.some(x => x.entity_type === rw.entity_type && x.milestone === rw.milestone)) rows.push({ ...rw, id: seq++ }); return res({ data: null, error: null }); } if (op === 'delete') { rows = rows.filter(x => !hit(x)); return res({ data: null, error: null }); } res({ data: rows.filter(hit), error: null }); } : (...a) => { if (k === 'eq' || k === 'neq') F.push([k, ...a]); if (k === 'upsert' || k === 'delete') { op = k; rw = a[0]; } return o; } }); return o; };
  let claims = 0; globalThis.__rl = { createClient: () => ({ from, rpc: async () => { claims++; return { data: [], error: null }; } }) }; globalThis.Deno = { env: { get: k => env[k] }, serve: h => { H = h; } };
  for (const k of ['log', 'error']) console[k] = (...a) => printed.push(a.map(String).join(' '));
  let v = 0; const load = async f => { await import(at(f + '/index.run.mjs') + '?v=' + (++v)); const h = H; H = null; return h; };
  const res = {}; try {
    const tick = async h => (await h(new Request('https://x', { method: 'POST', headers: { 'x-cron-secret': 'cron' } }))).json();
    const msg = async h => (await h(new Request('https://x', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': T.secret }, body: JSON.stringify({ update_id: 1, message: { message_id: 1, text: '/start', chat: { id: 5, type: 'private' }, from: { id: 5 } } }) }))).status;
    let P = await load('tg-planner'), C = await load('tg-client');
    res.first = [(await tick(P)).link, T.sets.length, await msg(C)]; res.calm = [(await tick(P)).link, (await tick(P)).link, T.sets.length];
    T.key = NEW; res.revoked = [(await tick(P)).link, T.sets.length];                                                       // отозвали, в Supabase ещё старый
    Object.assign(env, { TG_BOT_TOKEN: NEW }); P = await load('tg-planner'); C = await load('tg-client'); up.length = 0;
    res.mute = [await msg(C), up.length]; res.healed = [(await tick(P)).link, T.sets.length, await msg(C), up.length, up[0]]; res.set = T.sets.at(-1); res.rows = rows.slice();
    env.TELEGRAM_BOT_TOKEN = NEW; res.both = [(await tick(P)).link, T.sets.length];
    T.hook.url = ''; res.empty = (await tick(P)).link; T.hook.url = 'https://evil.test/x'; res.foreign = [(await tick(P)).link, T.hook.url]; Object.assign(T.hook, { last_error_message: 'Wrong response from the webhook: 401 Unauthorized', last_error_date: Math.floor(Date.now() / 1000) - 30 }); res.refused = (await tick(P)).link;
    const n = T.sets.length; rows = []; dbDown = true; res.db = [(await tick(P)).link, T.sets.length - n]; dbDown = false; T.down = true; claims = 0; const j = await tick(P); res.net = [j.link, j.ok, claims > 0]; T.down = false;
    res.closed = (await P(new Request('https://x', { method: 'POST' }))).status;
  } catch (e) { res.crash = String(e.stack || e); } finally { Object.assign(console, C0); globalThis.fetch = F0; wipe(tmp); }
  const is = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok('первый раз запоминает ключ и дальше бота не трогает', is(res.first, ['relinked:key', 1, 200]) && is(res.calm, ['ok', 'ok', 1]), res);
  ok('ключ отозван, новый ещё не вписан — ничего не ломает, говорит «ключ не подошёл»', is(res.revoked, ['bad_key', 1]), res.revoked);
  ok('новый ключ без переподключения — сообщения отклоняются, поэтому и нужна эта проверка', is(res.mute, [401, 0]), res.mute);
  ok('следующий заход — бот снова принимает сообщения и передаёт дальше с новой подписью', is(res.healed?.slice(0, 4), ['relinked:key,second_key_old', 2, 200, 1]) && res.healed[4][0].endsWith('/tg-webhook') && res.healed[4][1] === await R.hookSecret(NEW), res.healed);
  ok('адрес и виды сообщений прежние, непрочитанное не выбрасываем', res.set?.url === SELF && res.set.drop_pending_updates === false && is(res.set.allowed_updates, ['message', 'callback_query']) && res.set.max_connections === 20, res.set && { ...res.set, secret_token: '…' });
  ok('хранится одна отметка — отпечаток нового ключа', res.rows?.length === 1 && res.rows[0].milestone === await R.fingerprint(NEW), res.rows);
  ok('сменили и второй ключ — напоминание ушло', is(res.both, ['ok', 2]), res.both);
  ok('пустой адрес, чужой адрес, свежий отказ — чинит сам', res.empty === 'relinked:empty' && is(res.foreign, ['relinked:address', SELF]) && res.refused === 'relinked:refused', res);
  ok('сбой базы — вебхук не дёргаем; нет связи с Telegram — сводки всё равно идут', is(res.db, ['ok', 0]) && is(res.net, ['no_answer', true, true]), [res.db, res.net]);
  ok('снаружи не вызвать; ошибок нет', res.closed === 403 && !res.crash, res.crash);
  const all = printed.join('\n'), leak = [OLD, NEW, await R.hookSecret(OLD), await R.hookSecret(NEW)].filter(x => all.includes(x)); ok('в журнале нет ни ключа, ни подписи', /\[bot-link\] relinked:key/.test(all) && !leak.length, printed);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
