/* probe_build — сборка для Vercel (tools/build.mjs) отдаёт тот же кабинет, только код — файлами.

   В бою кабинет идёт не из index.html репозитория, а из dist/, который Vercel
   собирает перед публикацией: большие встроенные <script> и <style> вынесены
   в /app-<хэш>.js|css рядом с index.html с кэшем на год. Повторный заход — без загрузки и
   без разбора кода. Остальные пробы гоняют index.html из репозитория, поэтому
   здесь — то, чем бой отличается:
   — содержимое вынесенных файлов байт в байт то же, что было в разметке
     (обратная вклейка даёт исходный index.html);
   — имя файла — отпечаток содержимого: изменился код — изменилось имя, и
     старый кэш не подсунет старый код;
   — в бой не попадают пробы, миграции, инструкции и сам сборщик;
   — собранный кабинет открывается без ошибок и рисует то же, что исходный
     (те же данные → те же строки «Дедлайнов»);
   — относительные адреса внутри вынесенного кода работают (модуль грузит
     './vendor/supabase-js…' от своего адреса — файлы лежат рядом с index.html);
   — страница из прежней сборки, чьих файлов уже нет (заход во время
     публикации), один раз перезагружается, без петли;
   — вид собранного кабинета пиксель в пиксель тот же;
   — vercel.json запускает сборку и ставит кэш на /app-…. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), crypto = require('crypto');
const { execFileSync } = require('child_process');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const ROOT = path.join(__dirname, '..');

/* Данные — как в probe_dlchunks.js: 700 сроков по корзинам 200 · 30 · 100 · 70 · 300. */
const setup = () => {
  window.toast = () => {}; window.LIVE = false;
  window.tMe = () => ({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' });
  window.ME = window.tMe(); window.agIsOwner = () => true;
  const D = n => new Date(Date.now() - n * 86400000).toISOString();
  const day = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const tasks = []; let x = 0;
  const add = (n, due, status) => { for (let i = 0; i < n; i++, x++) tasks.push({ id: 't' + x, project_id: 'p1', stage_id: 's1', title: 'Задача ' + x, status, due_date: due(i), due_time: null, assignee_id: 'm1', time_spent: 0, timer_started: null, completed_at: status === 'done' ? D(1 + i % 20) : null, created_at: D(40), difficulty: 1, priority: 1, review_by: null, review_kind: null }); };
  add(200, i => day(-1 - i % 10), 'active'); add(30, () => day(0), 'active'); add(100, i => day(2 + i % 5), 'wait'); add(70, i => day(10 + i % 30), 'active'); add(299, i => day(-20 - i % 30), 'done');
  const T = { projects: [{ id: 'p1', name: 'DeTroyd Smart', status: 'active', agency_id: 'AG', created_at: D(60), closed_at: null, mrr: 0, cost: 0, service: 'SMM', category: 'Ритейл', tariff: 'pro' }],
    profiles: [{ id: 'm1', role: 'member', full_name: 'Мираншах', agency_id: 'AG', created_at: D(90), permissions: {} }],
    project_stages: [{ id: 's1', project_id: 'p1', name: 'Съёмка', status: 'done', due_date: day(-30), due_time: null, completed_at: D(29) }],
    project_tasks: tasks, project_members: [{ project_id: 'p1', member_id: 'm1' }] };
  const chain = (t) => { let a = 0, b = Infinity, one = false, notNull = null; const q = {};
    q.select = () => q; ['order', 'eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'is', 'or', 'filter', 'match', 'contains'].forEach(k => { q[k] = () => q; });
    q.not = (col, op, v) => { if (op === 'is' && v === null) notNull = col; return q; };
    q.range = (x, y) => { a = x; b = y; return q; }; q.limit = (n) => { b = a + n - 1; return q; }; q.single = q.maybeSingle = () => { one = true; return q; };
    q.then = (res, rej) => Promise.resolve().then(() => { let rows = (T[t] || []).map(r => Object.assign({}, r)); if (notNull) rows = rows.filter(r => r[notNull] != null);
      rows = rows.slice(a, b === Infinity ? undefined : b + 1); return { data: one ? (rows[0] || null) : rows, error: null }; }).then(res, rej);
    return q; };
  window.SB.from = (t) => chain(t); window.SB.rpc = () => Promise.resolve({ data: null, error: null });
  PROJECTS.length = 0; TEAM.length = 0;
  document.querySelectorAll('.app').forEach(e => e.classList.remove('on')); document.getElementById('app-ag').classList.add('on');
};

(async () => {
  console.log('[A] сборка');
  const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'dtr-dist-'));
  let built = true;
  try { execFileSync(process.execPath, [path.join(ROOT, 'tools/build.mjs'), OUT], { stdio: 'pipe' }); } catch (e) { built = false; console.log(String(e.stderr || e.message).slice(0, 300)); }
  ok('node tools/build.mjs собирает без ошибок', built);
  if (!built) { console.log('\n' + pass + ' ok · ' + (fail) + ' fail'); process.exit(1); }
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), dist = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
  const refs = [...dist.matchAll(/<script( type="module")? src="\/(app-[0-9a-f]{12}\.js)" onerror="[^"]*"><\/script>|<link rel="stylesheet" href="\/(app-[0-9a-f]{12}\.css)" onerror="[^"]*">/g)];
  /* На бумаге: три больших <script> (два обычных и модуль) и главный <style>; короткие и с id — на месте. */
  ok('вынесено 4 блока: 3 скрипта (один — модуль) и главный стиль', refs.length === 4 && refs.filter(m => m[1]).length === 1 && refs.filter(m => m[3]).length === 1, refs.map(m => m[0].slice(0, 60)));
  const back = dist.replace(/'[0-9a-f]{12}'/g, "'@BUILD@'").replace(/<script( type="module")? src="\/(app-[0-9a-f]{12}\.js)" onerror="[^"]*"><\/script>/g, (a, mod, f) => '<script' + (mod || '') + '>' + fs.readFileSync(path.join(OUT, f), 'utf8') + '</script>')
    .replace(/<link rel="stylesheet" href="\/(app-[0-9a-f]{12}\.css)" onerror="[^"]*">/g, (a, f) => '<style>' + fs.readFileSync(path.join(OUT, f), 'utf8') + '</style>');
  ok('обратная вклейка файлов даёт исходный index.html байт в байт', back === src, { src: src.length, back: back.length });
  const badHash = refs.map(m => m[2] || m[3]).filter(f => { const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 12); return f.indexOf(h) < 0; });
  ok('имя каждого файла — отпечаток его содержимого (sha256)', badHash.length === 0, badHash);
  const leaked = ['tests', 'supabase', 'tools', 'api', 'CLAUDE.md', '.github', '.claude', 'dist'].filter(n => fs.existsSync(path.join(OUT, n)));
  ok('в бой не попали пробы, миграции, инструкции и сборщик', leaked.length === 0, leaked);
  const same = ['blog', 'guides', 'fonts/v1', 'vendor', 'shots', 'robots.txt', 'manifest.json'].filter(n => !fs.existsSync(path.join(OUT, n)));
  ok('остальной сайт на месте: блог, гайды, шрифты, vendor, картинки, robots, manifest', same.length === 0, same);
  ok('ранний скрипт (экран загрузки, облегчённый режим) остался в разметке', /classList\.add\('fx-lite'\)/.test(dist) && /bootld/.test(dist));

  console.log('\n[B] собранный кабинет работает как исходный');
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(OUT, p); if (!f.startsWith(OUT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(z => srv.listen(0, '127.0.0.1', z));
  const PORT = srv.address().port;
  const b = await chromium.launch();
  const errs = [];
  const look = async (base) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(base + ': ' + String(e).slice(0, 200)));
    await page.goto(base + '/index.html', { waitUntil: 'load' }); await page.waitForTimeout(1200);
    const sb = await page.evaluate(() => !!window.SB);
    if (!sb) { await ctx.close(); return { fn: ['SB'], login: false, dl: 'клиент Supabase не создан', font: false }; }
    const fn = await page.evaluate(() => ['agNav', 'renderDeadlines', 'pd2Open', 'tLoadAll', 'opQuickOpen', '_clk3Open', 'escH'].filter(n => { try { return typeof (0, eval)(n) !== 'function'; } catch (_) { return true; } }));
    const login = await page.evaluate(() => { const l = document.getElementById('page-login'); return !!l && getComputedStyle(l).display !== 'none'; });
    await page.evaluate(setup); await page.evaluate(() => window.tLoadAll('agency_owner'));
    await page.evaluate(() => { agDlFilter = 'all'; agDlGroup = 'urgency'; agNav('deadlines'); }); await page.waitForTimeout(300);
    const dl = await page.evaluate(() => [...document.querySelectorAll('#content-ag .dl-sec')].map(s => (s.querySelector('.ct') || {}).textContent + ':' + s.querySelectorAll('.dlx').length).join(' '));
    const font = await page.evaluate(() => performance.getEntriesByType('resource').some(e => /\/fonts\/v1\/geist-cyrillic-wght-normal\.woff2$/.test(e.name)));
    await ctx.close();
    return { fn, login, dl, font };
  };
  const S = await look('http://127.0.0.1:8897'), B = await look('http://127.0.0.1:' + PORT);
  ok('в собранном кабинете создан клиент Supabase (модуль нашёл ./vendor) и на месте все проверенные функции', B.fn.length === 0, B.fn);
  ok('экран входа показан', B.login === true, B);
  ok('«Дедлайны» на тех же данных — те же группы и строки, что в исходном: 200:60 30:30 100:60 70:70 300:60', B.dl === S.dl && S.dl === '200:60 30:30 100:60 70:70 300:60', { src: S.dl, dist: B.dl });
  ok('шрифт Geist (кириллица) загружен из /fonts/v1 и в собранном', B.font === true, B);
  /* Вид — пиксель в пиксель: стили теперь отдельным файлом, и порядок каскада
     (главный файл, потом встроенные #gen-glass и #css-mobile-app) должен быть
     прежним. Экран входа — на ноутбуке и на телефоне.
     Кадр — после полной перерисовки: шрифты приходят после первого кадра, и от
     этого зависит, какое сглаживание линий и углов застынет; ждать бесполезно.
     Спрятали страницу и показали — всё нарисовано заново по готовой раскладке. */
  const repaint = async () => { await document.fonts.ready;
    const frames = () => new Promise(z => requestAnimationFrame(() => requestAnimationFrame(z))), root = document.documentElement;
    root.style.setProperty('display', 'none', 'important'); await frames();
    root.style.removeProperty('display'); await frames(); };
  const shot = async (base, w, h) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
    await ctx.clock.setFixedTime(new Date('2026-12-30T09:30:00Z'));   // на входе идут часы с секундами: время в обоих кадрах одно
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    const page = await ctx.newPage(); await page.goto(base + '/index.html', { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(1500);
    await page.evaluate(repaint); await page.waitForTimeout(300);
    const png = (await page.screenshot()).toString('base64'); await ctx.close(); return png; };
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const a = await shot('http://127.0.0.1:8897', w, h), z = await shot('http://127.0.0.1:' + PORT, w, h);
    ok('экран входа ' + w + ' px — кадр собранного совпадает с исходным пиксель в пиксель', a === z, { len: [a.length, z.length] });
  }

  console.log('\n[C] заход во время публикации: файла прежней сборки уже нет');
  /* Страница пришла из прежней сборки, а /app-… с её отпечатком на сайте уже
     нет (404). Один раз перезагружаемся — и всё; второй раз из-за того же файла нет. */
  { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    const page = await ctx.newPage(); let navs = 0;
    page.on('framenavigated', f => { if (f === page.mainFrame()) navs++; });
    await page.route(/\/app-[0-9a-f]{12}\.js$/, r => r.fulfill({ status: 404, body: '' }));
    await page.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'load' }).catch(() => {});
    await page.waitForTimeout(3000);
    const flag = await page.evaluate(() => sessionStorage.getItem('dtr-asset-miss')).catch(() => null);
    ok('файла нет — ровно одна перезагрузка (2 загрузки страницы, не больше)', navs === 2, navs);
    ok('помнит, из-за какой сборки перезагружались (отпечаток из 12 знаков)', /^[0-9a-f]{12}$/.test(flag || ''), flag);
    await ctx.close(); }
  ok('ошибок страницы нет ни в исходном, ни в собранном', errs.length === 0, errs);
  await b.close(); srv.close();
  fs.rmSync(OUT, { recursive: true, force: true });

  console.log('\n[D] Vercel');
  const vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  ok('vercel.json: сборка node tools/build.mjs, результат — dist', vj.buildCommand === 'node tools/build.mjs' && vj.outputDirectory === 'dist', [vj.buildCommand, vj.outputDirectory]);
  const h = (vj.headers || []).find(x => x.source === '/app-(.*)'), cc = h && (h.headers.find(x => x.key === 'Cache-Control') || {}).value;
  ok('/app-… — public, max-age=31536000, immutable', cc === 'public, max-age=31536000, immutable', cc);
  const rw = Object.fromEntries((vj.rewrites || []).map(x => [x.source, x.destination])), fn = 'https://frotqycnpnrsgncdylbq.supabase.co/functions/v1/';
  ok('переадресации Google и Miro на месте', rw['/google/callback'] === fn + 'google-auth?action=callback' && rw['/miro/callback'] === fn + 'miro-auth?action=callback', vj.rewrites);
  ok('короткие ссылки /r/… ведёт функция сайта, других переадресаций нет', rw['/r/:code'] === '/api/r?p=1&c=:code' && Object.keys(rw).filter(k => !/^\/r(\/|$)/.test(k)).length === 2 && Object.keys(rw).filter(k => /^\/r(\/|$)/.test(k)).every(k => rw[k].startsWith('/api/r?p=1&')), vj.rewrites);

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
