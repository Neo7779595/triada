/* probe_tgsend — кто вправе писать в Telegram-группу клиента (tg-send).

   Раньше tg-send принимала публичный ключ сайта: любой, кто знает id проекта,
   мог прислать клиенту «Материалы на согласование» со своими ссылками от имени
   бота агентства. Теперь (правила — supabase/functions/tg-send/auth.mjs):
     служба (ключ service_role) — любое известное событие;
     сотрудник (владелец, сотрудник, суперадмин) — по проекту своего агентства,
       который он видит (видимость решает база, RLS projects), кроме напоминаний
       о сроке (их шлёт только служба);
     клиент, уволенный, без роли, без входа — отказ; неизвестное событие — отказ всем.
   Кабинет зовёт tg-send токеном входа, а не публичным ключом: проверяем живьём —
   заголовок Authorization у запроса из tgNotify и tgTest. */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const A = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'tg-send', 'auth.mjs')).href);
  const svc = { kind: 'service' };
  const mem = { kind: 'user', id: 'm1', role: 'member', agency_id: 'AG1', archived_at: null };
  const own = { kind: 'user', id: 'o1', role: 'agency_owner', agency_id: 'AG1', archived_at: null };
  const cli = { kind: 'user', id: 'c1', role: 'client', agency_id: 'AG1', archived_at: null };
  const sup = { kind: 'user', id: 's1', role: 'superadmin', agency_id: null, archived_at: null };
  const p1 = { id: 'p1', agency_id: 'AG1' }, p2 = { id: 'p2', agency_id: 'AG2' };
  const az = (c, p, e, seen, works) => A.authorize(c, p, e, seen, works === undefined ? true : works);
  const CAB = ['stage_start', 'stage_done', 'project_done', 'brief_ready', 'content_ready', 'report_published', 'task_review', 'test'];

  console.log('[A] служба и вход');
  ok('служба — любое известное событие, в том числе напоминания о сроке', CAB.concat(['deadline_soon', 'deadline_overdue']).every(e => az(svc, p2, e, false).ok));
  ok('без входа — unauthorized', az(null, p1, 'task_review', true).why === 'unauthorized');
  ok('уволенный — unauthorized', az({ ...mem, archived_at: '2026-01-01' }, p1, 'task_review', true).why === 'unauthorized');
  ok('без роли — unauthorized', az({ ...mem, role: null }, p1, 'task_review', true).why === 'unauthorized');
  ok('неизвестное событие — отказ даже службе', az(svc, p1, 'spam', true).ok === false && az(own, p1, 'spam', true).ok === false);
  ok('проекта нет — отказ', az(own, null, 'task_review', true).why === 'forbidden');

  console.log('[B] сотрудник и владелец');
  ok('свой видимый проект — все 8 событий кабинета', CAB.every(e => az(mem, p1, e, true).ok && az(own, p1, e, true).ok));
  ok('свой, но не видит (вне области проектов) — отказ', az(mem, p1, 'task_review', false).why === 'forbidden');
  ok('видит проект, но с проектами не работает (только право на финансы) — отказ', az(mem, p1, 'task_review', true, false).why === 'forbidden');
  ok('проект чужого агентства — отказ, даже если видимость вернулась', az(own, p2, 'task_review', true).why === 'forbidden');
  ok('напоминание о сроке — только служба', az(own, p1, 'deadline_soon', true).why === 'forbidden' && az(own, p1, 'deadline_overdue', true).why === 'forbidden');
  ok('суперадмин — любое агентство', az(sup, p2, 'task_review', true).ok);

  console.log('[C] клиент');
  ok('клиент в группу своего проекта не пишет', az(cli, p1, 'task_review', true).why === 'forbidden' && az(cli, p1, 'test', true).why === 'forbidden');

  console.log('[D] кнопки ведут только в платформу');
  const cd = A.cleanData({ title: 'План', link: 'https://detroyd.com/?p=1', cab: 'https://evil.example/login', items: [{ name: 'Макет', url: 'https://www.figma.com/x' }] }, 'task_review');
  ok('материалы клиенту: link на detroyd.com остаётся, cab на чужой сайт — убран, материалы — как есть', cd.link === 'https://detroyd.com/?p=1' && !('cab' in cd) && cd.items[0].url === 'https://www.figma.com/x', cd);
  ok('«Материал готов», бриф, отчёт: кнопка на чужой сайт убрана', ['content_ready', 'brief_ready', 'report_published'].every(e => !('link' in A.cleanData({ link: 'https://evil.example/' }, e))));
  ok('этап: ссылка на материал в Drive остаётся (кнопка «Открыть материал»)',
    ['stage_start', 'stage_done'].every(e => A.cleanData({ link: 'https://drive.google.com/x' }, e).link === 'https://drive.google.com/x'));
  ok('свои адреса: detroyd.com, www, triada-phi.vercel.app, превью triada на Vercel; чужие — нет',
    ['https://www.detroyd.com/a', 'https://triada-phi.vercel.app/?p=1', 'https://triada-gycgg95l6-detroydprojects.vercel.app/?ap=1', 'https://triada-detroydprojects.vercel.app/']
      .every(A.ownLink) && !['http://detroyd.com/', 'https://detroyd.com.evil.example/', 'https://evil-detroydprojects.vercel.app/', 'https://x@detroyd.com/', 'javascript:alert(1)'].some(A.ownLink));
  ok('data не объект — null (запрос отклоняется)', A.cleanData(null) === null && A.cleanData(5) === null && A.cleanData([1]) === null && A.cleanData({}) !== null);
  ok('за час 29 сообщений — ещё можно, 30 — уже нет', A.overLimit(29, null) === false && A.overLimit(30, null) === true);
  ok('подсчёт не удался — не пускаем', A.overLimit(null, { message: 'x' }) === true && A.overLimit(undefined, null) === true);
  const fs = require('fs'), src = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'tg-send', 'index.ts'), 'utf8');
  ok('лимит считается по проекту, отправителю и последнему часу, только для пользователя',
    /if \(caller\.kind === "user"\) \{\s*const \{ count, error: cntErr \}[^;]*\.eq\("project_id", project_id\)\.eq\("payload->>sent_by", String\(caller\.id\)\)\.gte\("created_at", new Date\(Date\.now\(\) - 3600e3\)/.test(src));
  const fn = (f, n) => { const t = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', f, 'auth.mjs'), 'utf8'); const m = new RegExp('export function ' + n + '\\([^]*?\\n\\}').exec(t); return m && m[0]; };
  ok('sameStr и bearer — те же, что у tg-staff (копии не разошлись)', ['sameStr', 'bearer'].every(n => fn('tg-send', n) && fn('tg-send', n) === fn('tg-staff', n)));

  console.log('[E] разбор ключа');
  ok('Bearer — токен', A.bearer('Bearer abc.def') === 'abc.def' && A.bearer('Basic x') === '' && A.bearer('') === '');
  ok('сравнение ключа — только точное совпадение', A.sameStr('k1', 'k1') && !A.sameStr('k1', 'k2') && !A.sameStr('', '') && !A.sameStr('k1', 'k10'));

  console.log('[F] кабинет зовёт tg-send токеном входа');
  const b = await chromium.launch();
  const page = await (await b.newContext()).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  const seen = [];
  await page.route('**/functions/v1/tg-send', async r => { seen.push(r.request().headers()['authorization'] || ''); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}', headers: { 'access-control-allow-origin': '*' } }); });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  await page.evaluate(() => { window.__sess = { access_token: 'tok-nur' }; window.SB.auth.getSession = async () => ({ data: { session: window.__sess }, error: null }); });
  await page.evaluate(() => tgNotify('p1', 'task_review', { title: 'План на январь' }));
  ok('tgNotify — заголовок «Bearer tok-nur», не публичный ключ сайта', JSON.stringify(seen) === '["Bearer tok-nur"]', seen);
  await page.evaluate(() => { PROJECTS.length = 0; PROJECTS.push({ id: 'p1', name: 'DeTroyd Smart' }); pdIdx = 0;
    const d = document.createElement('div'); d.id = 'tg-test-res'; document.body.appendChild(d); return tgTest(); });
  ok('«Проверить» (tgTest) — тоже токеном входа', JSON.stringify(seen) === '["Bearer tok-nur","Bearer tok-nur"]', seen);
  await page.evaluate(() => { window.__sess = null; });
  await page.evaluate(() => tgNotify('p1', 'task_review', {}));
  await page.evaluate(() => tgTest());
  const res = await page.evaluate(() => document.getElementById('tg-test-res').textContent);
  ok('без входа — запроса нет, «Проверить» просит войти заново', seen.length === 2 && /войдите/i.test(res), { seen, res });
  ok('ошибок страницы нет', errs.length === 0, errs);
  await b.close();

  console.log('[G] «Напомнить» из «Циклов»');
  { const R = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'tg-send', 'remind_web.mjs')).href), T = '00000000-0000-4000-8000-0000000000a1', AP = '00000000-0000-4000-8000-0000000000b2', P = { id: 'p1', agency_id: 'ag', name: 'DeTroyd <Smart>', status: 'active', own: false }, who = o => Object.assign({ kind: 'user', id: 'u', role: 'member', agency_id: 'ag' }, o), az = o => A.authorize(who(o), P, 'remind_task', true, true).ok;
    ok('право — владелец и директор, как у кнопки в боте; сотруднику, ведущему и чужому агентству — отказ', az({ role: 'agency_owner' }) && az({ is_director: true }) && !az({}) && !az({ is_pm: true }) && !az({ role: 'agency_owner', agency_id: 'x' }) && !az({ role: 'client', is_director: true }) && !A.authorize(who({ role: 'agency_owner' }), P, 'client_remind', true, true).ok);
    const base = { task: { id: T, title: 'Ролик <1>', status: 'review', review_kind: 'client', review_started: '2027-01-18T20:00:00Z' }, approvals: [] }, marks = new Set(), deps = r => ({ load: async () => r, today: () => '2027-01-22', marked: async id => marks.has(id), mark: async id => marks.has(id) ? false : !!marks.add(id), unmark: async id => { marks.delete(id); } });
    let r = await R.remindWeb({ task_id: T, preview: true, title: 'Свой текст' }, P, deps(base)); ok('показ: текст из базы, день по Ташкенту, без разметки; клиенту ничего не ушло', r.reply.ok && /Ролик <1>/.test(r.reply.text) && /Отправили вам 19 января/.test(r.reply.text) && /Проект: DeTroyd <Smart>/.test(r.reply.text) && !/Свой текст|<b>|&lt;/.test(r.reply.text) && !r.data && !marks.size, r);
    r = await R.remindWeb({ task_id: T, title: 'Свой текст' }, P, deps(base)); ok('отправка: название и дата из базы, стоит отметка дня', r.data.title === 'Ролик <1>' && r.data.sent_at === base.task.review_started && marks.has(T), r);
    const again = [await R.remindWeb({ task_id: T }, P, deps(base)), await R.remindWeb({ task_id: T, preview: true }, P, deps(base))]; ok('второй раз за день — отказ, ещё до показа', again.every(x => x.reply && !x.reply.ok && x.reply.error === R.AGAIN), again); await r.undo(); ok('не ушло — отметку сняли, можно повторить', !marks.size);
    r = await R.remindWeb({ task_id: T }, P, deps({ task: base.task, approvals: [{ id: 'old', title: 'Старый', status: 'changes', sent_at: '2027-01-17' }, { id: AP, title: 'Обложка', status: 'pending', sent_at: '2027-01-19T05:00:00Z' }] })); ok('есть материал без ответа — напоминаем о нём, с кнопкой на него и общей с ботом отметкой', r.data.title === 'Обложка' && r.data.approval_id === AP && marks.has(AP), r);
    const n0 = marks.size, off = []; for (const q of [{ status: 'done' }, { own: true }, { tg_settings: { task_review: false } }, { tg_settings: { client_remind: false } }]) off.push(await R.remindWeb({ task_id: T }, { ...P, ...q }, deps(base))); ok('закрытый или свой проект, сообщения выключены — не отправляем', off.every(x => x.reply && !x.reply.ok && !x.data) && marks.size === n0, off);
    marks.clear(); r = await R.remindWeb({ task_id: T }, P, deps({ task: base.task, approvals: [{ id: AP, title: 'Круг 1', status: 'pending', sent_at: '2027-01-17' }, { id: 'n', title: 'Круг 2', status: 'changes', sent_at: '2027-01-20' }] })); ok('на последний круг уже ответили — прошлый не вспоминаем, напоминаем о самой задаче', r.data.title === 'Ролик <1>' && !r.data.approval_id, r);
    marks.clear(); const er = []; for (const k of ['load', 'mark']) er.push(await R.remindWeb({ task_id: T }, P, { ...deps(base), [k]: async () => { throw new Error('сеть'); } })); ok('база не ответила — так и говорим, клиенту не пишем', er.every(x => x.status === 502 && /попробуйте ещё раз/.test(x.reply.error)) && !marks.size, er);
    const no = [await R.remindWeb({ task_id: T }, P, deps({ task: { ...base.task, status: 'done' }, approvals: [] })), await R.remindWeb({ task_id: T }, P, deps({ task: { ...base.task, review_kind: 'pm' }, approvals: [] })), await R.remindWeb({ task_id: T }, P, deps(null)), await R.remindWeb({ task_id: '1 or 1' }, P, deps(base))]; ok('готово, проверяют свои, чужая задача, не номер — не отправляем', no.every(x => x.reply && !x.reply.ok && !x.data), no); }
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
