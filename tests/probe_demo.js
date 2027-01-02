/* probe_demo — демо-кабинет (/?demo) живёт без сервера и каждый раз открывается нетронутым.

   Кнопка «Демо» на входе доступна всем, поэтому главное здесь — отделённость от настоящей работы:
     — ни одного запроса наружу; правило страницы не пустит его, даже если код попробует;
     — хранилище браузера настоящего сайта не читается и не меняется, входа в нём не появляется;
     — правки видны сразу, но после обновления страницы всё на своих местах.
   И то, ради чего демо сделано: открываются все разделы, у людей и компаний есть картинки, доска и таблица работают. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const U = 'http://127.0.0.1:8897/index.html';
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' }), page = await c.newPage(), errs = [], ext = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200))); page.on('console', m => { if (m.type() === 'warning' && /\[демо\]/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  /* example.com ниже зовём сами, чтобы убедиться, что правило страницы его не пускает */
  let inDemo = false; page.on('request', r => { if (inDemo && !/example\.com/.test(r.url()) && !/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.url())) ext.push(r.url().slice(0, 100)); });
  await page.route('**/*.supabase.co/**', r => r.abort());
  await page.goto(U, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { localStorage.setItem('proba', '1'); }); const keys = () => page.evaluate(() => Object.keys(localStorage).sort().join()); const was = await keys();
  const open = async () => { inDemo = true; await page.goto(U + '?demo=full', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => document.getElementById('app-ag').classList.contains('on') && PROJECTS.length > 5, null, { timeout: 25000 }); await page.waitForTimeout(500); };
  await open();
  const count = () => page.evaluate(() => JSON.stringify(Object.keys(DEMO_DB).map(k => [k, DEMO_DB[k].length])) + DEMO_DB.projects[0].name), c0 = await count();

  console.log('[A] кабинет полон');
  const s = await page.evaluate(() => ({ p: PROJECTS.length, noLogo: PROJECTS.filter(x => !x.logoUrl).length, m: TEAM.length, noAva: TEAM.filter(x => !x.avatar).length, t: DEMO_DB.project_tasks.length, late: DEMO_DB.project_tasks.filter(x => x.due_date > '2000' && x.status === 'active').length }));
  ok('12 проектов со знаками, 12 сотрудников с портретами, сотни задач', s.p === 12 && s.m === 12 && !s.noLogo && !s.noAva && s.t > 250 && s.late > 15, s);
  const ppl = await page.evaluate(async () => { const P = DEMO_DB.profiles.map(x => [x.full_name, x.avatar_url]), sz = await Promise.all(P.map(p => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = p[1]; }))); return { n: P.length, bad: P.filter((p, i) => sz[i] < 200).map(p => p[0]), same: P.length - new Set(P.map(p => p[1])).size, names: ['Одина Ермакова', 'Навруза Султанова', 'Фатима Алиева', 'Нурислам Алиев', 'Усман Алиев', 'Мухаммад Султанов', 'Саидбойхон Султанов', 'Марьям Алиева', 'Умар Алиев'].filter(n => !P.some(p => p[0] === n)) }; });
  ok('команда: имена владельца на месте, у каждого свой портрет', ppl.n === 14 && !ppl.bad.length && !ppl.same && !ppl.names.length, ppl);
  /* новая панель: длинное имя видно целиком, в две строки. Прежний список (узкое окно): длинное имя едет до конца, короткое стоит на месте */
  const nw = await page.evaluate(() => { const e = document.querySelector('.sd-who b'); return [e.textContent, e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]; }); ok('длинное имя внизу новой панели видно целиком', nw[0] === 'Мираншах Рахимжанов' && nw[1] <= 1 && nw[2] <= 1, nw);
  await page.setViewportSize({ width: 1090, height: 900 }); await page.waitForTimeout(400);
  const mq = await page.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)), nm = document.getElementById('side-profile-nm'), me = DEMO_DB.profiles.find(x => x.id === DEMO_ME), out = () => { const e = nm.getBoundingClientRect(), i = nm.firstElementChild, d = parseFloat(nm.style.getPropertyValue('--mq-d')) || 0; return [nm.textContent, nm.classList.contains('mq'), i.offsetWidth + d <= nm.clientWidth, getComputedStyle(i).animationName]; };
    await w(300); const long = out(); _sideMq(nm, 'Нур-Ислам'); await w(100); const short = out(); _sideMq(nm, me.full_name); await w(100); return { long, short, back: out()[1] }; });
  ok('длинное имя внизу меню едет строкой до последней буквы, короткое стоит', mq.long.join() === 'Мираншах Рахимжанов,true,true,mqRun' && mq.short.join() === 'Нур-Ислам,false,true,none' && mq.back, mq);
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(400);
  const st = await page.evaluate(async () => { myProfileOpen(); await new Promise(r => setTimeout(r, 500)); const e = document.querySelector('.pm3-me-nm'), i = e.firstElementChild, d = parseFloat(e.style.getPropertyValue('--mq-d')) || 0, o = [e.textContent, i.offsetWidth <= e.clientWidth || (e.classList.contains('mq') && i.offsetWidth + d <= e.clientWidth && getComputedStyle(i).animationName === 'mqRun')]; pd2Close(); return o; }); await page.waitForTimeout(500);
  ok('в «Настройках» имя тоже видно целиком', st[0] === 'Мираншах Рахимжанов' && st[1], st);
  for (const m of ['planner', 'projects', 'deadlines', 'calendar', 'overview', 'cycles', 'finance', 'kpi', 'leaderboard', 'content', 'team', 'kb', 'tools', 'calc', 'integrations']) { await page.evaluate(x => agNav(x), m); await page.waitForTimeout(220); }
  ok('все разделы открываются без ошибок', errs.length === 0, errs.splice(0).slice(0, 5));

  console.log('[B] правки живут, наружу ничего');
  const e1 = await page.evaluate(async () => { const r = await SB.from('projects').update({ name: 'Другое имя' }).eq('id', DEMO_DB.projects[0].id).select().single(), i = await SB.rpc('create_project_task', { payload: { project_id: DEMO_DB.projects[0].id, title: 'Проба' } }), q = await SB.from('project_tasks').select('id,projects!inner(name)').eq('title', 'Проба').single(); return [r.data && r.data.name, !!(i.data && i.data.id), q.data && q.data.projects.name]; });
  ok('проект переименован, задача создана и видит новое имя', JSON.stringify(e1) === '["Другое имя",true,"Другое имя"]', e1);
  const col = await page.evaluate(async () => { const t = DEMO_DB.project_tasks.find(x => x.status === 'wait' && !x.project_id), to = DEMO_DB.planner_board_columns.find(x => x.status === 'active'); await SB.from('project_tasks').update({ board_column_id: to.id }).eq('id', t.id); return t.status; });
  ok('карточка в колонке «В работе» получает этот статус', col === 'active', col);
  const net = await page.evaluate(async () => { const a = await fetch('https://example.com/').then(() => 'ушло', () => 'нет'), i = await new Promise(r => { const x = new XMLHttpRequest(); x.onload = () => r('ушло'); x.onerror = () => r('нет'); try { x.open('GET', 'https://example.com/'); x.send(); } catch (_) { r('нет'); } }); return [a, i]; });
  ok('запрос наружу не уходит ни через fetch, ни в обход', net.join() === 'нет,нет', net);

  console.log('[C] таблица и доска');
  await page.evaluate(() => { openProject(PROJECTS.findIndex(x => x.name === 'Тёплый ужин')); pdTab('content'); });
  const frame = async re => { for (let i = 0; i < 40; i++) { const f = page.frames().find(x => re.test(x.url())); if (f && await f.evaluate(() => document.readyState === 'complete').catch(() => false)) return f; await page.waitForTimeout(100); } return null; };
  let f = await frame(/demo\/sheet\.html/); ok('контент-план открыт таблицей', !!f);
  if (f) { await f.click('td[data-r="2"][data-c="0"]'); await page.keyboard.type('Test'); await page.keyboard.press('Enter'); await page.waitForTimeout(150); const v = await f.textContent('td[data-r="2"][data-c="0"]'), own = await page.evaluate(() => cpP()._cp.sheets.find(x => x.gid === 101).rows[1].c.t); ok('ячейка правится, кабинет видит правку', v === 'Test' && own === 'Test', { v, own }); }
  await page.evaluate(() => pdTab('board')); f = await frame(/demo\/board\.html/); ok('стратегия открыта доской', !!f && await f.evaluate(() => document.querySelectorAll('.fr').length) === 9);
  if (f) { const n = await f.evaluate(() => document.querySelectorAll('.st').length); await f.click('#t-st'); await f.click('#sw button'); ok('стикер добавляется', await f.evaluate(() => document.querySelectorAll('.st').length) === n + 1); }
  ok('ошибок страницы нет', errs.length === 0, errs.slice(0, 5));

  console.log('[D] новый вход');
  await open(); const c2 = await count(); ok('всё снова на своих местах', c2 === c0);
  ok('за весь показ ни одного запроса наружу', !ext.length, ext.slice(0, 5));
  inDemo = false; await page.goto(U, { waitUntil: 'domcontentloaded' }); const now = await keys(); ok('хранилище настоящего сайта то же, входа в нём нет', now === was && !/auth-token/.test(now), { was, now });
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
