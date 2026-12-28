/* probe_tgteam — кто вправе писать в рабочую группу агентства (tg-team), и ключ бота не попадает в журнал.

   Правила — в шапке supabase/functions/tg-team/auth.mjs: владелец или тот, кто ведёт команду своего
   агентства; суперадмин; служба.
   При сбое сети в журнал и в ответ функции идёт «network error», а не сам текст ошибки. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FN = path.join(__dirname, '..', 'supabase', 'functions');

(async () => {
  const A = await import(pathToFileURL(path.join(FN, 'tg-team', 'auth.mjs')).href);
  const own = { kind: 'user', id: 'o1', role: 'agency_owner', agency_id: 'AG1', archived_at: null };
  const mem = { ...own, id: 'm1', role: 'member' }, cli = { ...own, id: 'c1', role: 'client' }, sup = { ...own, id: 's1', role: 'superadmin', agency_id: null };
  const az = (c, ag, k, l) => A.authorize(c, ag, k, l);

  console.log('[A] кто пишет в группу');
  ok('владелец — в своё агентство', ['test', 'load', 'done', 'summary'].every(k => az(own, 'AG1', k, false).ok));
  ok('владелец — не в чужое', az(own, 'AG2', 'test', true).why === 'forbidden');
  ok('сотрудник — только если ведёт команду', az(mem, 'AG1', 'load', true).ok && az(mem, 'AG1', 'load', false).why === 'forbidden' && az(mem, 'AG1', 'load').why === 'forbidden');
  ok('сотрудник, который ведёт команду, — не в чужое агентство', az(mem, 'AG2', 'load', true).why === 'forbidden');
  ok('клиент — нет, даже если база ответила «может»', az(cli, 'AG1', 'load', true).why === 'forbidden');
  ok('публичный ключ сайта (входа нет) — unauthorized', az(null, 'AG1', 'test', true).why === 'unauthorized');
  ok('уволенный и без роли — unauthorized', az({ ...own, archived_at: '2026-01-01' }, 'AG1', 'test', true).why === 'unauthorized' && az({ ...own, role: null }, 'AG1', 'test', true).why === 'unauthorized');
  ok('без агентства — нет', az({ ...own, agency_id: null }, null, 'test', true).why === 'forbidden');
  ok('суперадмин и служба — да', az(sup, 'AG2', 'test').ok && az({ kind: 'service' }, 'AG2', 'done').ok);
  ok('неизвестный вид — отказ всем', !az({ kind: 'service' }, 'AG1', 'spam').ok && !az(own, 'AG1', 'spam').ok);
  ok('за час 19 сообщений — можно, 20 — нет; не посчитали — нет', !A.overLimit(19, null) && A.overLimit(20, null) && A.overLimit(null, { message: 'x' }) && A.overLimit(undefined, null));
  const fn = (f, n) => { const t = fs.readFileSync(path.join(FN, f, 'auth.mjs'), 'utf8'); const m = new RegExp('export function ' + n + '\\([^]*?\\n\\}').exec(t); return m && m[0]; };
  ok('sameStr и bearer — те же, что у tg-staff (копии не разошлись)', ['sameStr', 'bearer'].every(n => fn('tg-team', n) && fn('tg-team', n) === fn('tg-staff', n)));

  console.log('[B] порядок в функции');
  const src = fs.readFileSync(path.join(FN, 'tg-team', 'index.ts'), 'utf8');
  ok('права и лимит — до чтения групп и до отправки', src.indexOf('authorize(caller') > 0 && src.indexOf('authorize(caller') < src.indexOf('overLimit(count') && src.indexOf('overLimit(count') < src.indexOf('from("telegram_team_groups")'));
  ok('право «править команду» спрашивает у базы токеном самого человека', /Authorization: "Bearer " \+ token[^]{0,120}rpc\("can_edit", \{ mod: "team" \}\)/.test(src));

  console.log('[C] ключ бота не попадает в журнал и в ответ');
  for (const f of ['tg-team', 'tg-send', 'tg-staff', 'tg-cron', 'tg-planner', 'booking-notify']) {
    const t = fs.readFileSync(path.join(FN, f, 'index.ts'), 'utf8');
    ok(f + ': при сбое сети — «network error», текста ошибки нет', /"network error"/.test(t) && !/(?:errText|err|lastErr|last_error)\s*[:=]\s*(?:String\(\s*_?e|_?e\b|_?e\.message|`)/.test(t));
  }

  console.log('[D] кабинет зовёт tg-team токеном входа');
  const b = await chromium.launch();
  const page = await (await b.newContext()).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  const seen = [];
  await page.route('**/functions/v1/tg-team', async r => { seen.push(r.request().headers()['authorization'] || ''); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"sent":1}', headers: { 'access-control-allow-origin': '*' } }); });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  await page.evaluate(() => { window.__sess = { access_token: 'tok-nur' }; window.SB.auth.getSession = async () => ({ data: { session: window.__sess }, error: null });
    window.tMe = () => ({ id: 'o1', agency_id: 'AG1', role: 'agency_owner' }); window._sbPageAll = async () => [];
    /* база — пустая: иначе клиент Supabase пойдёт в сеть с токеном из проверки */
    const q = new Proxy(function () {}, { get: (_, k) => k === 'then' ? (r => r({ data: [], error: null })) : () => q }); window.SB.from = () => q;
    const d = document.createElement('div'); d.innerHTML = '<i id="tgt-test-res"></i><i id="tgt-sum-res"></i><i id="tgt-done-res"></i>'; document.body.appendChild(d); });
  const go = () => page.evaluate(async () => { await tgTeamTest(); await tgTeamSummary(); await tgTeamDone(); return ['test', 'sum', 'done'].map(k => document.getElementById('tgt-' + k + '-res').textContent); });
  const t1 = await go();
  ok('проверка, загрузка и сделанное — «Bearer tok-nur»', JSON.stringify(seen) === '["Bearer tok-nur","Bearer tok-nur","Bearer tok-nur"]', { seen, t1 });
  await page.evaluate(() => { window.__sess = null; });
  const t2 = await go();
  ok('без входа — запроса нет, кабинет просит войти заново', seen.length === 3 && t2.every(x => /войдите/i.test(x)), { n: seen.length, t2 });
  ok('ошибок страницы нет', errs.length === 0, errs);
  await b.close();

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
