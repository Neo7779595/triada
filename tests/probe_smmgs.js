/* probe_smmgs — SMM-отчёт из Google Таблицы.

   У агентства один вечный «Контент-план» на проект (шаблон один на всех).
   В окне «Отчёт» вставляют ссылку, выбирают даты «с» и «по» — кабинет читает
   лист «Контент-план», берёт строки за период и собирает отчёт в той же
   схеме, что и мастер. Значит, всё, что читает SMM-отчёты (карточки,
   презентация, рейтинг, KPI, контент-аналитика, клиент), видит его как
   обычный отчёт.

   Таблица отдаётся подменой адреса docs.google.com, база — подделкой SB.
   Ожидаемые числа посчитаны на бумаге по строкам CSV ниже. */
const { chromium } = require('playwright');
const fs = require('fs');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
try { fs.mkdirSync('/tmp/work', { recursive: true }); } catch (_) {}

const SHEET = '1TestSheetId_0000000000000000000000000000-x';   // вымышленный: таблицу отдаёт подмена адреса
const HEAD0 = 'Дата,Тема,Сценарий,Рубрика,Опора,Аудитория,Цель,Формат,Целевое действие,Выполнили действие,Охват,Лайки,Комментарии,Сохранения,Пересылки,Подписки,Переходы в профиль,Тип хука (Reels),"Длительность, сек","Ср. время просмотра, сек",Доля пропусков,"Удержание, %",ER (от подписчиков),ERR (от охвата),Сохраняемость,"Переходы, %",Индекс эффективности,Метка,Ссылка на публикацию';
const EMPTY0 = ',,,,,,,,,,,,,,,,,,,,,,,,,,,,Посмотреть';
/* Шаблон с колонкой «Просмотры» сразу после «Охвата» (так она стоит в
   таблице агентства). Строки ниже написаны без неё — вставляем поле. */
const csvSplit = l => { const out = []; let f = '', q = false; for (let i = 0; i < l.length; i++) { const c = l[i];
  if (q) { if (c === '"') { if (l[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
  else if (c === '"' && f === '') q = true; else if (c === ',') { out.push(f); f = ''; } else f += c; } out.push(f); return out; };
const csvJoin = a => a.map(x => /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x).join(',');
const V = (line, v) => { const a = csvSplit(line); a.splice(11, 0, v == null ? '' : String(v)); return csvJoin(a); };
const HEAD = V(HEAD0, 'Просмотры');
const EMPTY = V(EMPTY0, '');
const NB = ' ';
/* Строки за ноябрь: рилс, карусель, пост, рилс с разметкой в названии.
   Вне периода — октябрь и декабрь; без цифр — запланированный; без даты — «скоро». */
const R_OCT  = '28.10.2026,Октябрьский,Сценарий 0,Миф или факт,B · Польза бизнесу,Бизнесмены,Подписка,Reels,Переход на канал,5,3 275,124,50,12,0,9,90,Остановка,60,"900,0",43%,1500%,"1,9%","5,7%","0,4%","2,7%",26,,Посмотреть';
const R_REEL = '01.11.2026,Первый рилс,Сценарий 1,Миф или факт,B · Польза бизнесу,Бизнесмены,Подписка,Reels,Переход на канал,52,10' + NB + '559,518,17,749,469,52,294,Остановка,60,"16,4",43%,52%,"18,0%","16,6%","7,1%","2,8%",86,★ Хит,Посмотреть';
const R_CAR  = '15.11.2026,,Сценарий 7,Кейс в цифрах,D · Доверие,Клиенты,Пересылка,Карусель,Переход в директ,15,7 826,163,51,249,177,26,186,,,,,,"6,6%","8,2%","3,2%","2,4%",29,,Посмотреть';
const R_POST = '30.11.2026,"Пост, с запятой",Сценарий 9,Кейс в цифрах,D · Доверие,Бизнесмены,Подписка,Пост,Переход на канал,17,2 364,64,10,33,6,4,40,,,,,,"1,2%","4,8%","1,4%","0,2%",12,,https://www.instagram.com/p/abc/';
const R_XSS  = '10.11.2026,<img src=x onerror="window.__xss=1">XSS,Сценарий 5,<b>r</b>,A · Охват,Клиенты,Подписка,Reels,Переход на канал,1,1 000,10,0,0,0,,,,,,,,,,,,,,Посмотреть';
const R_PLAN = '20.11.2026,Запланировано,Сценарий 8,Слово клиента,D · Доверие,Клиенты,Пересылка,Reels,Переход на канал,,,,,,,,,,,,,,,,,,,,Посмотреть';
const R_DEC  = '01.12.2026,Декабрьский,Сценарий 96,Профи-полка,C · Специалистам,Клиенты,Сохранение,Reels,Переход на канал,245,22 656,1 000,139,907,1 070,57,55,,,,,,,,,,,,Посмотреть';
const R_NODATE = 'скоро,Без даты,Сценарий 99,Профи-полка,C · Специалистам,Клиенты,Сохранение,Reels,Переход на канал,1,500,5,0,0,0,,,,,,,,,,,,,,Посмотреть';
const CSV1 = [HEAD, V(R_OCT, 5000), V(R_REEL, '20 000'), V(R_XSS, 1500), V(R_CAR, 15000), V(R_PLAN, ''), V(R_POST, 3000), V(R_DEC, 30000), V(R_NODATE, 800), EMPTY, EMPTY, EMPTY].join('\r\n') + '\r\n';
/* Через неделю: у рилса подрос охват, рилс с разметкой удалили, вышел новый. */
const R_REEL2 = R_REEL.replace('10' + NB + '559', '11 000');
const R_NEW  = '25.11.2026,Новый рилс,Сценарий 10,Слово клиента,D · Доверие,Клиенты,Пересылка,Reels,Переход на канал,3,500,20,1,2,3,1,,,,,,,,,,,,,Посмотреть';
const CSV2 = [HEAD, V(R_OCT, 5000), V(R_REEL2, 22000), V(R_CAR, 15000), V(R_NEW, 800), V(R_PLAN, ''), V(R_POST, 3000), V(R_DEC, 30000), EMPTY].join('\n');
/* Лист «Справочник»: «Подписчики сейчас» → строка «Instagram · число». */
const SPR = subs => 'Рубрики и опоры,,,,,,Опоры\nОказывается иначе,A · Охват,Reels,,,,A · Охват\n,,,,,,Подписчики сейчас\n,,,,,,Instagram,"' + subs + '",Обновляйте раз в неделю\n';

const OCT_REPORT = { id: 'r-oct', project_id: 'p1', kind: 'SMM', title: 'SMM · Октябрь 2026', published_at: '2026-11-02T09:00:00.000Z',
  payload: { period: 'Октябрь 2026', note: '', source: { type: 'gsheet', from: '2026-10-01', to: '2026-10-31' },
    metrics: { er: 9, followers: 40, reels_count: 1, reels_reach: 3275 }, prev: {}, goals: {}, reels: [], posts: [], rubrics: [] } };

const SETUP = ({ seed }) => {
  window.LIVE = true;
  window.__me = { id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me; window.ME = window.__me;
  window.__toasts = []; window.toast = t => window.__toasts.push(String(t));
  window.agCanEdit = () => true; window.agCanEditProject = () => true;
  window.giEnsureStatus = async () => ({ status: 'inactive' }); window.miroEnsureStatus = async () => ({});
  window.ctBadge = () => ''; window.tLoadProjectWork = null;
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  PROJECTS = [{ id: 'p1', name: 'CHAQQON', logo: 'C', status: 'active', agency_id: 'AG', _stages: [], _tasks: [], _reports: JSON.parse(JSON.stringify(seed)), _team: [], clv: {} }];
  window.PROJECTS = PROJECTS;
  openProject(0); pdTab('smm');
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  let MODE = 'ok', CSV = CSV1, SUBS = '9 740'; const hits = [];
  const planHits = () => hits.filter(u => decodeURIComponent(u).indexOf('sheet=Справочник') < 0);
  await page.route('https://docs.google.com/**', async route => {
    const u = route.request().url(); hits.push(u);
    const H = { 'access-control-allow-origin': '*', 'content-type': 'text/csv; charset=utf-8' };
    if (MODE === 'deny') return route.abort('failed');                       // закрытая таблица: Google уводит на вход, CORS режет ответ
    if (MODE === 'gvizdown' && /\/gviz\//.test(u)) return route.fulfill({ status: 500, headers: H, body: 'oops' });
    if (MODE === 'wrong') return route.fulfill({ status: 200, headers: H, body: 'Неделя,План\n1,2\n' });
    if (decodeURIComponent(u).indexOf('sheet=Справочник') >= 0) return route.fulfill({ status: 200, headers: H, body: SPR(SUBS) });
    return route.fulfill({ status: 200, headers: H, body: CSV });
  });
  await page.route('**/tg-send', r => r.fulfill({ status: 200, body: '{}', headers: { 'access-control-allow-origin': '*' } }));
  /* База — настоящий клиент Supabase, ответы PostgREST подменены на сети:
     так проверяется сам tReportAdd / tReportUpdate, а не их заглушки. */
  /* Ссылка на таблицу — в report_sources (её база отдаёт только агентству). */
  const DB = { reports: [JSON.parse(JSON.stringify(OCT_REPORT))],
    report_sources: [{ report_id: 'r-oct', project_id: 'p1', sheet_id: SHEET, gid: null, updated_at: '2026-11-02T09:00:00.000Z' }] }, LOG = []; let seqId = 0;
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': '*' };
  await page.exposeFunction('__dbGet', () => JSON.parse(JSON.stringify(DB)));
  await page.exposeFunction('__dbLog', () => LOG.slice());
  await page.exposeFunction('__dbSet', (t, rows) => { DB[t] = rows; });
  await page.route('**/rest/v1/**', async route => {
    const req = route.request(), m = req.method(), u = new URL(req.url());
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const table = u.pathname.split('/rest/v1/')[1];
    const f = []; u.searchParams.forEach((v, k) => { if (/^eq\./.test(v)) f.push([k, v.slice(3)]); });
    const conflict = u.searchParams.get('on_conflict'), order = u.searchParams.get('order') || '', limit = +u.searchParams.get('limit') || 0;
    LOG.push({ t: table, op: m === 'POST' ? 'insert' : m === 'PATCH' ? 'update' : m === 'DELETE' ? 'delete' : 'select', f });
    const one = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '');
    const T = DB[table] = DB[table] || [], hit = r => f.every(([k, v]) => String(r[k]) === String(v));
    const send = (status, data) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: data === undefined ? '' : JSON.stringify(data) });
    if (m === 'POST') {
      const body = JSON.parse(req.postData() || '{}');
      const rows = (Array.isArray(body) ? body : [body]).map(r => conflict ? Object.assign({}, r) : Object.assign({ id: 'rep' + (++seqId), published_at: new Date().toISOString() }, r));
      rows.forEach(r => { const i = conflict ? T.findIndex(x => String(x[conflict]) === String(r[conflict])) : -1; if (i >= 0) T[i] = Object.assign(T[i], r); else T.push(r); });
      await new Promise(r => setTimeout(r, 150));                       // сервер отвечает не мгновенно
      return send(201, one ? rows[0] : rows);
    }
    if (m === 'PATCH') { const p = JSON.parse(req.postData() || '{}'); T.filter(hit).forEach(r => Object.assign(r, p)); return send(204); }
    if (m === 'DELETE') { return send(204); }
    let d = T.filter(hit);
    if (/^updated_at\.desc/.test(order)) d = d.slice().sort((a, b) => a.updated_at < b.updated_at ? 1 : -1);
    if (limit) d = d.slice(0, limit);
    return send(200, one ? (d[0] || null) : d);
  });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(SETUP, { seed: [OCT_REPORT] });
  if (!(await page.evaluate(() => !!(window.SB && window.SB.auth)))) { console.log('нет клиента Supabase — проба не про то'); process.exit(1); }
  await page.waitForTimeout(200);

  const modal = () => page.evaluate(() => {
    const m = document.getElementById('ov-pd2'); const q = s => m && m.querySelector(s);
    const vis = el => !!el && el.offsetParent !== null;
    return { on: !!m && m.classList.contains('on'),
      modes: [...((m && m.querySelectorAll('[data-smg-mode]')) || [])].map(x => x.getAttribute('data-smg-mode') + (x.classList.contains('on') ? '*' : '')),
      url: (q('#smg-url') || {}).value, from: (q('#smg-from') || {}).value, to: (q('#smg-to') || {}).value,
      period: (q('#pd2-period') || {}).value, boxVis: vis(q('#smg-box')),
      prev: ((q('#smg-prev') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
      go: ((q('#pd2-go') || {}).textContent || '').trim(), goOff: !!(q('#pd2-go') || {}).disabled };
  });
  const goClick = async () => { await page.evaluate(() => document.querySelector('#ov-pd2 #pd2-go').click()); };
  const waitPrev = async () => { await page.waitForFunction(() => { const el = document.querySelector('#ov-pd2 #smg-prev'); return el && !el.classList.contains('busy') && el.textContent.trim(); }, null, { timeout: 5000 }).catch(() => {}); };

  console.log('[A0] окно Facebook Ads — как раньше');
  const A0 = await page.evaluate(() => { pdNewReport('PERF'); const w = document.getElementById('smg-wrap');
    const r = { wrap: !!w && w.offsetParent !== null, period: document.getElementById('pd2-period').value, go: document.getElementById('pd2-go').textContent.trim(),
      width: getComputedStyle(document.querySelector('#ov-pd2 .modal')).maxWidth }; pd2Close(); return r; });
  ok('у Facebook Ads нет блока таблицы, период пустой, кнопка «Опубликовать»', !A0.wrap && A0.period === '' && A0.go === 'Опубликовать', A0);
  ok('окно Facebook Ads прежней ширины — 620 px', A0.width === '620px', A0.width);
  const A1 = await page.evaluate(() => { const was = PROJECTS[0].name; PROJECTS[0].name = '<b id="pjx">X</b>'; pdNewReport('SMM');
    const p = document.querySelector('#ov-pd2 .modal-h p'), r = { txt: p.textContent, tag: !!document.getElementById('pjx') }; pd2Close(); PROJECTS[0].name = was; return r; });
  ok('имя проекта с разметкой показывается в шапке окна текстом', /<b id="pjx">X<\/b>/.test(A1.txt) && !A1.tag, A1);

  console.log('\n[A] окно «Отчёт»: таблица — главный путь, ссылка и прошлый месяц подставлены');
  await page.evaluate(() => pdNewReport('SMM'));
  await page.waitForFunction(() => (document.getElementById('smg-url') || {}).value, null, { timeout: 3000 }).catch(() => {});
  const A = await modal();
  const exp = await page.evaluate(() => { const d = new Date(), y = d.getFullYear(), m = d.getMonth();
    const p = n => String(n).padStart(2, '0'), a = new Date(y, m - 1, 1), z = new Date(y, m, 0);
    const MON = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
    return { from: a.getFullYear() + '-' + p(a.getMonth() + 1) + '-01', to: z.getFullYear() + '-' + p(z.getMonth() + 1) + '-' + p(z.getDate()), period: MON[a.getMonth()] + ' ' + a.getFullYear() }; });
  console.log('    ' + JSON.stringify(A));
  ok('два способа: из таблицы (выбран) и вручную', A.modes.join() === 'gs*,manual', A.modes);
  ok('ссылка подставлена из прошлого отчёта проекта (из хранилища ссылок агентства)', A.url === 'https://docs.google.com/spreadsheets/d/' + SHEET + '/edit', A.url);
  ok('по умолчанию — прошлый месяц целиком', A.from === exp.from && A.to === exp.to, [A.from, A.to, exp]);
  ok('период назван месяцем', A.period === exp.period, [A.period, exp.period]);
  ok('кнопка сначала загружает таблицу', /Загрузить/.test(A.go), A.go);
  const A2 = await page.evaluate(() => ({ checked: [...document.querySelectorAll('#ov-pd2 [data-smg-mode]')].map(b => b.getAttribute('role') + ':' + b.getAttribute('aria-checked')),
    pill: !document.getElementById('smg-saved').hidden, label: (document.querySelector('label[for="smg-url"]') || {}).textContent,
    dates: [...document.querySelectorAll('#ov-pd2 .smg-range .dp-trigger')].map(t => t.getAttribute('aria-label')),
    quick: [...document.querySelectorAll('#smg-quick [data-q]')].map(b => b.getAttribute('aria-pressed')) }));
  ok('способы — радиогруппа, выбрана таблица', A2.checked.join() === 'radio:true,radio:false', A2.checked);
  ok('ссылка подставлена — так и подписано «из прошлого отчёта»', A2.pill, A2);
  ok('у поля ссылки и дат есть подписи для экранного диктора', A2.label === 'Контент-план' && A2.dates.join() === 'Дата с,Дата по', A2);
  ok('«Прошлый месяц» отмечен как выбранный', A2.quick.join() === 'true,false', A2.quick);
  ok('таблицу ещё не читали', hits.length === 0, hits);

  console.log('\n[B] загрузка: ноябрь 2026');
  await page.evaluate(() => { dpPick('smg-from', '2026-11-01'); dpPick('smg-to', '2026-11-30'); });
  const B0 = await modal();
  ok('ссылку не трогали — подпись «из прошлого отчёта» на месте', await page.evaluate(() => !document.getElementById('smg-saved').hidden));
  ok('сменили даты — период переименовался сам', B0.period === 'Ноябрь 2026', B0.period);
  await goClick(); await waitPrev();
  const B = await modal();
  console.log('    ' + B.prev);
  ok('прочитан лист «Контент-план» по имени', planHits().length === 1 && planHits()[0].indexOf('/spreadsheets/d/' + SHEET + '/gviz/tq?tqx=out:csv&sheet=' + encodeURIComponent('Контент-план')) > 0, hits);
  ok('найдено 4 публикации за период', /4 публикации/.test(B.prev), B.prev);
  ok('разбивка по форматам', /Reels 2/.test(B.prev) && /Карусели 1/.test(B.prev) && /Публикации 1/.test(B.prev), B.prev);
  ok('охват — сумма по публикациям: 21 749', /21[\s ]749/.test(B.prev), B.prev);
  ok('строка без цифр названа пропущенной', /1 без цифр/.test(B.prev), B.prev);
  ok('в сводке просмотры: 20 000 + 1 500 + 15 000 + 3 000 = 39 500', /39[\s ]500 просмотры/.test(B.prev), B.prev);
  ok('и подписчики из «Справочника»: 9 740', /9[\s ]740 подписчиков/.test(B.prev), B.prev);
  ok('кнопка стала «Опубликовать»', /Опубликовать/.test(B.go) && !B.goOff, B.go);
  await page.screenshot({ path: '/tmp/work/shot_smmgs_modal.png', clip: await page.evaluate(() => { const r = document.querySelector('#ov-pd2 .modal').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });

  await page.evaluate(() => dpPick('smg-from', '2026-11-10'));
  await page.waitForTimeout(100);
  const B2 = await modal();
  ok('сдвинули начало — пересчёт без повторной загрузки', /3 публикации/.test(B2.prev) && planHits().length === 1, [B2.prev, planHits().length]);
  ok('неполный месяц назван датами', B2.period === '10.11–30.11.2026', B2.period);
  const per = v => page.evaluate(v => { const el = document.getElementById('pd2-period'); el.value = v; el.dispatchEvent(new Event('input')); }, v);
  await per('Ноябрь · итоги'); await page.evaluate(() => dpPick('smg-from', '2026-11-01'));
  const B3 = await modal();
  ok('период, вписанный руками, датами не перетирается', B3.period === 'Ноябрь · итоги' && /4 публикации/.test(B3.prev), [B3.period, B3.prev]);
  await per(''); await page.evaluate(() => dpPick('smg-to', '2026-11-30'));
  const B4 = await modal();
  ok('стёрли — период снова по датам', B4.period === 'Ноябрь 2026', B4.period);

  console.log('\n[C] публикация: отчёт в обычной схеме, редактор — на настоящей записи');
  await goClick();
  await page.waitForFunction(() => document.getElementById('ov-smm').classList.contains('on') && _smmMeta, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(1300);   // автосейв через 800 мс
  const C = await page.evaluate(async () => {
    const rows = (await window.__dbGet()).reports.filter(r => r.id !== 'r-oct');
    const r = rows[0] || null, p = r && r.payload;
    const reels = (p && p.reels) || [], posts = (p && p.posts) || [];
    const by = t => reels.concat(posts).find(x => x.title === t) || null;
    return { n: rows.length, kind: r && r.kind, title: r && r.title, id: r && r.id, period: p && p.period, source: p && p.source,
      reels: reels.map(x => x.title), posts: posts.map(x => [x.title, x.format]),
      reel: by('Первый рилс'), car: by('Сценарий 7'), post: by('Пост, с запятой'),
      m: p && p.metrics, prev: p && p.prev, rubrics: ((p && p.rubrics) || []).map(x => x.name + ':' + x.posts),
      meta: _smmMeta && _smmMeta.id, tab: _smmTab, step: _smmStep,
      steps: (window._smmSteps || []).map(s => s.t),
      link: (await window.__dbGet()).report_sources.find(x => r && x.report_id === r.id) || null,
      updates: (await window.__dbLog()).filter(l => l.op === 'update').map(l => l.f.map(f => f.join('=')).join()),
      toasts: window.__toasts.slice(),
      cards: (PROJECTS[0]._reports || []).filter(x => x.kind === 'SMM').map(x => String(x.id)) };
  });
  console.log('    ' + JSON.stringify({ n: C.n, title: C.title, period: C.period, source: C.source, reels: C.reels, posts: C.posts, meta: C.meta, steps: C.steps, updates: C.updates }));
  ok('создан один SMM-отчёт', C.n === 1 && C.kind === 'SMM', C);
  ok('заголовок и период', C.title === 'SMM · Ноябрь 2026' && C.period === 'Ноябрь 2026', [C.title, C.period]);
  ok('в отчёте — только лист и даты, ссылки на таблицу нет (отчёт читает клиент)', C.source && C.source.type === 'gsheet' && C.source.from === '2026-11-01' && C.source.to === '2026-11-30' && C.source.n === 4 && !('id' in C.source) && !('gid' in C.source) && !('url' in C.source) && JSON.stringify(C.source).indexOf(SHEET) < 0, C.source);
  ok('ссылка сохранена отдельно — в хранилище агентства', C.link && C.link.sheet_id === SHEET && C.link.project_id === 'p1', C.link);
  ok('Reels лежат в reels, карусель и пост — в posts с форматом', C.reels.length === 2 && C.posts.length === 2 && C.posts.some(x => x[0] === 'Сценарий 7' && x[1] === 'carousel') && C.posts.some(x => x[0] === 'Пост, с запятой' && x[1] === 'post'), [C.reels, C.posts]);
  const R = C.reel || {};
  ok('числа разобраны: «10 559» → 10559, «518» → 518', R.reach === 10559 && R.likes === 518 && R.comments === 17 && R.saves === 749 && R.shares === 469 && R.gain === 52, R);
  ok('ER публикации посчитан: 1753 / 10559 = 16,60 %', R.er === 16.6, R.er);
  ok('просмотры из таблицы: «20 000» → 20000', R.views === 20000, R.views);
  ok('дата публикации — ISO', R.date === '2026-11-01', R.date);
  ok('рубрика из таблицы', R.rubric === 'Миф или факт', R.rubric);
  ok('опора, аудитория, хук, удержание сохранены рядом', R.sheet && R.sheet.pillar === 'B · Польза бизнесу' && R.sheet.audience === 'Бизнесмены' && R.sheet.goal === 'Подписка' && R.sheet.cta === 'Переход на канал' && R.sheet.actions === 52 && R.sheet.profile_visits === 294 && R.sheet.hook === 'Остановка' && R.sheet.avg_watch === 16.4 && R.sheet.retention === 52 && R.sheet.label === '★ Хит', R.sheet);
  ok('«Посмотреть» — не ссылка', R.link === '', R.link);
  ok('настоящая ссылка взята', (C.post || {}).link === 'https://www.instagram.com/p/abc/', C.post);
  ok('без темы — название из сценария', !!C.car && C.car.reach === 7826, C.car);
  const M = C.m || {};
  ok('итоги: Reels 2 / охват 11 559, посты 2 / охват 10 190', M.reels_count === 2 && M.reels_reach === 11559 && M.posts_count === 2 && M.posts_reach === 10190, M);
  ok('охват отчёта — сумма по публикациям, записан итогом: 21 749', M.total_reach === 21749, M.total_reach);
  ok('просмотры: Reels 21 500, лента 18 000, всего 39 500', M.reels_views === 21500 && M.posts_views === 18000 && M.total_views === 39500, [M.reels_views, M.posts_views, M.total_views]);
  ok('сторис нет: ни количества, ни охвата, ни просмотров, ни частоты', M.stories_count === null && M.stories_reach === null && M.stories_views === null && M.frequency === null, M);
  ok('«всего контента» = число публикаций: 4', M.content_total === 4, M.content_total);
  ok('подписчики сейчас — из «Справочника»: 9 740', M.subscribers_current === 9740 && C.source.subs === 9740, [M.subscribers_current, C.source.subs]);
  ok('прирост — сумма «Подписки»: 82', M.followers === 82, M.followers);
  ok('ER аккаунта: 2516 / 21749 = 11,57 %', M.er === 11.57, M.er);
  ok('охват аккаунта без ручного итога = сумма: 21 749', await page.evaluate(m => smmTotalReach(m), M) === 21749);
  ok('рубрики собраны', C.rubrics.length === 3 && C.rubrics.indexOf('Кейс в цифрах:2') >= 0, C.rubrics);
  ok('прошлый период подтянут из октябрьского отчёта', C.prev && C.prev.er === 9 && M.followers_prev === 40, [C.prev, M.followers_prev]);
  ok('редактор открыт на настоящей записи, не на временной', C.meta === C.id && !/^tmp_/.test(String(C.meta)), [C.meta, C.id]);
  ok('автосейв ушёл в эту запись', C.updates.some(u => u === 'id=' + C.id), C.updates);
  ok('без «Секунду — отчёт ещё сохраняется»', !C.toasts.some(t => /Секунду/.test(t)), C.toasts);
  ok('открыто на данных, шаг «Из таблицы»', C.tab === 'data' && C.step === 0, [C.tab, C.step]);
  ok('мастер короткий: Из таблицы · Итоги · Метрики и цели · Рубрики', C.steps.join(' · ') === 'Из таблицы · Итоги · Метрики и цели · Рубрики', C.steps);
  ok('в списке проекта — новый и старый отчёт', C.cards.length === 2 && C.cards.indexOf(String(C.id)) >= 0, C.cards);

  const S0 = await page.evaluate(() => { const b = document.querySelector('#ov-smm .smm-body'); return { txt: b.textContent.replace(/\s+/g, ' '), refresh: !!b.querySelector('[onclick^="smgRefresh"]'), img: b.querySelectorAll('.smm-rlist img, .smm-reels img').length, xss: window.__xss || null }; });
  ok('шаг показывает таблицу, период и кнопку «Обновить из таблицы»', /01\.11\.2026/.test(S0.txt) && /30\.11\.2026/.test(S0.txt) && S0.refresh, S0.txt.slice(0, 300));
  ok('в списке у публикаций — просмотры из таблицы', /20 000 просм/.test(S0.txt.replace(/ /g, ' ')), S0.txt.slice(0, 600));
  ok('разметка из таблицы не исполняется', S0.img === 0 && !S0.xss, S0);
  await page.screenshot({ path: '/tmp/work/shot_smmgs_step0.png' });

  console.log('\n[D] «Итоги»: всё из таблицы, руками — только сторис по желанию');
  await page.evaluate(() => smmWzSet(1));
  const D = await page.evaluate(async () => {
    const b = document.querySelector('#ov-smm .smm-body'), txt0 = b.textContent.replace(/\s+/g, ' ');
    const inp = [...b.querySelectorAll('input[oninput*="smmSetGen"]')].map(i => /'(\w+)'/.exec(i.getAttribute('oninput'))[1]);
    const cards = [...b.querySelectorAll('.smg-tc')].map(c => c.textContent.replace(/\s+/g, ' ').trim());
    const sv = b.querySelector('input[oninput*="stories_views_extra"]'); sv.value = '5 000'; sv.dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 1200));
    const r = (await window.__dbGet()).reports.find(x => x.id === _smmMeta.id), m = r.payload.metrics;
    await smmTab('preview'); await new Promise(r => setTimeout(r, 200));
    const pres = document.querySelector('#ov-smm .smm-rep01'), ptxt = pres ? pres.textContent.replace(/\s+/g, ' ') : '';
    await smmTab('data'); smmWzSet(1);
    return { inp, cards, txt0, sv: m.stories_views_extra, leak: m.stories_views, tv: m.total_views, hint: (document.querySelector('.smm-wz-head p') || {}).textContent, ptxt };
  });
  console.log('    ' + JSON.stringify(D.cards));
  await page.waitForTimeout(300); await page.screenshot({ path: '/tmp/work/shot_smmgs_totals.png', fullPage: false });
  await page.evaluate(() => smmTab('preview')); await page.waitForTimeout(1600);
  await page.screenshot({ path: '/tmp/work/shot_smmgs_pres01.png', clip: await page.evaluate(() => { const b = document.querySelector('#ov-smm .smm-rep01').getBoundingClientRect(); return { x: b.x, y: Math.max(0, b.y), width: b.width, height: Math.min(b.height, 1400) }; }) });
  await page.evaluate(() => { smmTab('data'); smmWzSet(1); });
  ok('руками — только сторис, подписчики и прирост; охвата, просмотров, кол-ва сторис нет', D.inp.sort().join() === 'followers_manual,stories_views_extra,subscribers_current', D.inp);
  ok('охват по форматам: всего 21 749 · Reels 11 559 · Карусели 7 826 · Посты 2 364', D.cards.some(c => /Всего охват.*21[\s ]749/.test(c)) && D.cards.some(c => /^Reels.*11[\s ]559/.test(c)) && D.cards.some(c => /^Карусели.*7[\s ]826/.test(c)) && D.cards.some(c => /^Посты.*2[\s ]364/.test(c)), D.cards);
  ok('просмотры по форматам: всего 39 500 · Reels 21 500 · Карусели 15 000 · Посты 3 000', D.cards.some(c => /Всего просмотров.*39[\s ]500/.test(c)) && D.cards.some(c => /^Reels.*21[\s ]500/.test(c)) && D.cards.some(c => /^Карусели.*15[\s ]000/.test(c)) && D.cards.some(c => /^Посты.*3[\s ]000/.test(c)), D.cards);
  ok('частоты нет, публикаций за период — 4', !/Частота/.test(D.txt0) && /Публикаций за период\s*авто\s*4/i.test(D.txt0), D.txt0.slice(0, 900));
  ok('просмотры сторис сохранились отдельно и в итог не вошли', D.sv === 5000 && D.tv === 39500 && D.leak === null, [D.sv, D.tv, D.leak]);
  ok('подсказка: всё из таблицы', /из таблицы/.test(D.hint || ''), D.hint);
  ok('презентация: Reels / Карусели / Посты, просмотры сторис отдельно, без частоты и Stories', /Карусели/.test(D.ptxt) && /Просмотры сторис/.test(D.ptxt) && !/Частота/.test(D.ptxt) && !/Stories/.test(D.ptxt) && /Охват и просмотры по форматам/.test(D.ptxt), D.ptxt.slice(0, 700));

  console.log('\n[E] «Обновить из таблицы»: свежие цифры, ручное — на месте');
  CSV = CSV2; SUBS = '9 800';
  const E = await page.evaluate(async () => {
    const rid = _smmMeta.id;
    _smmCur.reels.push({ title: 'Ручной', link: '', cover: '', rubric: '', format: 'reel', views: 900, reach: 800, likes: 8, comments: 0, saves: 0, shares: 0, gain: null });
    const r1 = _smmCur.reels.find(x => x.title === 'Первый рилс'); r1.cover = 'https://cdn.example/c.webp'; r1.views = 30000;
    const c7 = _smmCur.posts.find(x => x.title === 'Сценарий 7'); c7.title = 'Карусель про кейс'; c7.rubric = 'Своя рубрика';
    smmMark(); smmWzSet(0);
    document.querySelector('#ov-smm .smm-body [onclick^="smgRefresh"]').click();
    await new Promise(r => setTimeout(r, 1700));
    const p = (await window.__dbGet()).reports.find(x => x.id === rid).payload;
    const all = p.reels.concat(p.posts);
    return { titles: all.map(x => x.title).sort(), reel: all.find(x => x.title === 'Первый рилс'), manual: all.find(x => x.title === 'Ручной'), car: all.find(x => x.title === 'Карусель про кейс'),
      n: p.source.n, at: p.source.at, tv: p.metrics.total_views, sv: p.metrics.stories_views_extra, subs: p.metrics.subscribers_current, reach: p.metrics.reels_reach, toasts: window.__toasts.slice(-2) };
  });
  console.log('    ' + JSON.stringify({ titles: E.titles, n: E.n, toasts: E.toasts }));
  ok('публикации из таблицы заменены свежими', E.titles.join('|') === ['Карусель про кейс', 'Новый рилс', 'Первый рилс', 'Пост, с запятой', 'Ручной'].sort().join('|'), E.titles);
  ok('переименование и рубрика, заданные руками, не откатились', E.car && E.car.rubric === 'Своя рубрика' && E.car.reach === 7826, E.car);
  ok('просмотры рилса — свежие из таблицы: 22 000', E.reel && E.reel.views === 22000, E.reel);
  ok('охват рилса обновился: 11 000', E.reel && E.reel.reach === 11000, E.reel);
  ok('обложка, добавленная руками, осталась', E.reel && E.reel.cover === 'https://cdn.example/c.webp', E.reel);
  ok('ручная публикация не тронута', E.manual && E.manual.reach === 800, E.manual);
  ok('просмотры пересчитаны: 22 000 + 800 + ручной 900 + 15 000 + 3 000', E.tv === 22000 + 800 + 900 + 15000 + 3000, E.tv);
  ok('просмотры сторис, вписанные руками, не тронуты', E.sv === 5000, E.sv);
  ok('подписчики обновились из «Справочника»: 9 800', E.subs === 9800, E.subs);
  ok('Reels пересчитаны: 11 000 + 500 + 800', E.reach === 12300, E.reach);
  ok('в источнике — 4 строки из таблицы и время обновления', E.n === 4 && !!E.at, [E.n, E.at]);
  ok('сказали, что изменилось', E.toasts.some(t => /Обновлено/.test(t)), E.toasts);
  await page.evaluate(async () => { await smmClose(); });

  console.log('\n[L] ссылка не сохранилась — «Обновить» берёт её из поля и запоминает');
  const L = await page.evaluate(async ({ SHEET }) => {
    const rid = (await window.__dbGet()).reports.find(r => r.payload && r.payload.source && r.payload.period === 'Ноябрь 2026').id;
    await window.__dbSet('report_sources', []); smgForget();
    const row = (await window.__dbGet()).reports.find(r => r.id === rid);
    openSMM(row); smmTab('data'); smmWzSet(0);
    await new Promise(r => setTimeout(r, 400));
    const inp = document.getElementById('smg-rlink'), open = !!document.querySelector('#smg-src a[href*="docs.google.com"]');
    document.querySelector('#smg-src [onclick^="smgRefresh"]').click();
    await new Promise(r => setTimeout(r, 200));
    const t1 = window.__toasts.slice(-1)[0];
    document.getElementById('smg-rlink').value = 'https://docs.google.com/spreadsheets/d/' + SHEET + '/edit';
    document.querySelector('#smg-src [onclick^="smgRefresh"]').click();
    await new Promise(r => setTimeout(r, 1500));
    const saved = (await window.__dbGet()).report_sources.find(x => x.report_id === rid) || null;
    const openAfter = !!document.querySelector('#smg-src a[href*="docs.google.com"]');
    await smmClose();
    return { input: !!inp, open, t1, saved, openAfter, toast: window.__toasts.slice(-1)[0] };
  }, { SHEET });
  console.log('    ' + JSON.stringify(L));
  ok('без ссылки — поле для неё вместо «Открыть таблицу»', L.input && !L.open, L);
  ok('пустое поле: подсказали вставить ссылку', /Вставьте ссылку/.test(L.t1 || ''), L.t1);
  ok('вставили — обновилось и ссылка запомнилась', /Обновлено/.test(L.toast || '') && L.saved && L.saved.sheet_id === SHEET && L.openAfter, L);

  console.log('\n[F] ошибки — понятным языком, отчёт не создаётся');
  const before = await page.evaluate(async () => (await window.__dbGet()).reports.length);
  const tryLoad = async (url, from, to) => {
    await page.evaluate(({ url, from, to }) => { pdNewReport('SMM'); const u = document.getElementById('smg-url'); u.value = url; u.dispatchEvent(new Event('input')); dpPick('smg-from', from); dpPick('smg-to', to); }, { url, from, to });
    await goClick(); await waitPrev(); return modal();
  };
  const F1 = await tryLoad('https://example.com/sheet', '2026-11-01', '2026-11-30');
  ok('чужая ссылка: «не похоже на ссылку»', /Google Таблиц/.test(F1.prev) && /Загрузить/.test(F1.go), F1);
  MODE = 'deny'; const nh = hits.length;
  const F2 = await tryLoad('https://docs.google.com/spreadsheets/d/' + SHEET + '/edit#gid=0', '2026-11-01', '2026-11-30');
  ok('закрытая таблица: подсказали включить доступ по ссылке', /Все, у кого есть ссылка/.test(F2.prev), F2.prev);
  ok('пробовали оба адреса: лист по имени и выгрузку', hits.slice(nh).some(u => /\/gviz\//.test(u)) && hits.slice(nh).some(u => /\/export\?format=csv&gid=0$/.test(u)), hits.slice(nh));
  MODE = 'wrong';
  const F3 = await tryLoad('https://docs.google.com/spreadsheets/d/' + SHEET + '/edit', '2026-11-01', '2026-11-30');
  ok('не тот лист: назвали «Контент-план» и колонки', /Контент-план/.test(F3.prev) && /Дата/.test(F3.prev) && /Охват/.test(F3.prev), F3.prev);
  MODE = 'ok'; CSV = CSV1;
  const F4 = await tryLoad('https://docs.google.com/spreadsheets/d/' + SHEET + '/edit', '2025-01-01', '2025-01-31');
  ok('пустой период: так и сказали', /нет публикаций/.test(F4.prev), F4.prev);
  await goClick(); await page.waitForTimeout(400);
  const F5 = await tryLoad('https://docs.google.com/spreadsheets/d/' + SHEET + '/edit', '2026-11-30', '2026-11-01');
  ok('«с» позже «по»: так и сказали', /раньше/.test(F5.prev), F5.prev);
  const after = await page.evaluate(async () => { const n = (await window.__dbGet()).reports.length; pd2Close(); return n; });
  ok('ни одна ошибка не создала отчёт', after === before, [before, after]);

  console.log('\n[G] лист по имени не отдался — читаем выгрузку');
  MODE = 'gvizdown'; const ng = hits.length;
  const G = await tryLoad('https://docs.google.com/spreadsheets/d/' + SHEET + '/edit', '2026-11-01', '2026-11-30');
  ok('выгрузка таблицы подхватила', /4 публикации/.test(G.prev) && hits.slice(ng).some(u => /\/export\?format=csv$/.test(u)), [G.prev, hits.slice(ng)]);
  MODE = 'ok';
  await page.evaluate(() => pd2Close());

  console.log('\n[H] «Вручную» — как раньше, но редактор пишет в настоящую запись');
  const H = await page.evaluate(async () => {
    pdNewReport('SMM');
    document.querySelector('#ov-pd2 [data-smg-mode="manual"]').click();
    const box = document.getElementById('smg-box'), go = document.getElementById('pd2-go');
    const hidden = !box || box.offsetParent === null, label = go.textContent.trim();
    document.getElementById('pd2-period').value = 'Декабрь 2026';
    go.click();
    await new Promise(r => setTimeout(r, 1200));
    const r = (await window.__dbGet()).reports[(await window.__dbGet()).reports.length - 1];
    _smmCur.metrics.total_reach = 1234; smmMark();
    await new Promise(r => setTimeout(r, 1100));
    return { hidden, label, period: r.payload.period, reels: r.payload.reels.length, src: r.payload.source || null, meta: _smmMeta.id, id: r.id,
      steps: (window._smmSteps || []).length, tab: _smmTab, saved: (await window.__dbGet()).reports.find(x => x.id === r.id).payload.metrics.total_reach,
      toasts: window.__toasts.filter(t => /Секунду/.test(t)) };
  });
  console.log('    ' + JSON.stringify(H));
  ok('блок таблицы скрыт, кнопка «Опубликовать»', H.hidden && /Опубликовать/.test(H.label), H);
  ok('пустой отчёт с периодом, без источника', H.period === 'Декабрь 2026' && H.reels === 0 && H.src === null, H);
  ok('мастер — прежние 6 шагов', H.steps === 6 && H.tab === 'data', H);
  ok('редактор на настоящей записи — введённое сохраняется', H.meta === H.id && H.saved === 1234 && !H.toasts.length, H);
  await page.evaluate(async () => { await smmClose(); });

  console.log('\n[I] потребители видят обычный отчёт');
  const I = await page.evaluate(async () => {
    const row = (await window.__dbGet()).reports.find(r => r.payload && r.payload.source && r.payload.period === 'Ноябрь 2026');
    const u = ctUnits(row, { name: 'CHAQQON' });
    const reel = u.find(x => x.title === 'Первый рилс') || {};
    const norm = smmNormalize(Object.assign({}, row.payload, { source: Object.assign({ id: 'x'.repeat(30), gid: 1 }, row.payload.source) }));
    const logN = (await window.__dbLog()).length; smgForget();
    openSMM(row, true);
    await new Promise(r => setTimeout(r, 300));
    const pres = document.querySelector('#ov-smm .smm-body');
    const res = { snap: reel.snapshotAt === row.payload.source.at, units: u.length, kinds: u.map(x => x.kind).sort().join(), reelAt: reel.publishedAt, mature: reel.mature, okAll: u.every(x => x.ok),
      keep: !!norm.source && norm.source.from === row.payload.source.from && !('id' in norm.source) && !('gid' in norm.source), has: smmHasData(row), tab: _smmTab,
      clientAsked: (await window.__dbLog()).slice(logN).some(l => l.t === 'report_sources'),
      presTxt: pres ? pres.textContent.length : 0, xss: window.__xss || null, img: pres ? pres.querySelectorAll('img[src="x"]').length : -1 };
    return res;
  });
  console.log('    ' + JSON.stringify(I));
  ok('контент-аналитика: 5 публикаций с форматами', I.units === 5 && I.kinds === 'carousel,post,reel,reel,reel', I);
  ok('контент-аналитика получила дату публикации — ноябрьский пост зрелый', I.reelAt === '2026-11-01' && I.mature === 'mature', I);
  ok('зрелость — на момент последнего чтения таблицы', I.snap, I);
  ok('ни одна публикация не отбракована правилами', I.okAll, I);
  ok('источник переживает открытие и сохранение, а ссылку нормализатор в отчёт не пропускает', I.keep, I);
  ok('режим клиента ссылку на таблицу даже не запрашивает', !I.clientAsked, I);
  ok('клиент: отчёт открывается презентацией', I.has && I.tab === 'preview' && I.presTxt > 200, I);
  ok('клиент: разметка из таблицы не исполняется', !I.xss && I.img === 0, I);
  await page.evaluate(async () => { await smmClose(); });

  console.log('\n[P] большая презентация видна: секции не вкладываются друг в друга');
  /* 31 публикация за месяц, как у агентства: презентация длинная. Каждая
     секция — отдельный блок верхнего уровня, первая проявляется сразу. */
  const BIG = [HEAD].concat(Array.from({ length: 31 }, (_, i) => {
    const d = String(i + 1).padStart(2, '0') + '.12.2026', src = [R_REEL, R_CAR, R_POST][i % 3];
    const a = csvSplit(V(src, 1000 + i)); a[0] = d; a[2] = 'Сценарий ' + (100 + i); return csvJoin(a);
  })).join('\n');
  await page.setViewportSize({ width: 1440, height: 300 });   /* список публикаций стал компактнее — экран ниже, чтобы доля секции осталась меньше 8% */
  const P = await page.evaluate(async (BIG) => {
    const pl = smmEmptyPayload(); pl.period = 'Декабрь 2026';
    smgParse(BIG, '2026-12-01', '2026-12-31').items.forEach(it => smgPut(pl, it));
    pl.source = { type: 'gsheet', from: '2026-12-01', to: '2026-12-31' }; pl.metrics.subscribers_current = 20200; smgCompute(pl);
    const look = async (payload) => {
      openSMM({ id: 'r-big', project_id: 'p1', kind: 'SMM', title: 'SMM · Декабрь 2026', published_at: '2026-12-10T01:00:00.000Z', payload }, true);
      await new Promise(r => setTimeout(r, 1600));
      const pres = document.querySelector('#ov-smm .smm-pres'), secs = [...pres.querySelectorAll('.smm-rsec')];
      const first = secs[0], out = { n: secs.length, top: secs.filter(x => x.parentElement === pres).length,
        nested: secs.filter(x => x.parentElement.closest('.smm-rsec')).length, h: Math.round(first.getBoundingClientRect().height),
        firstIn: first.classList.contains('in'), op: +getComputedStyle(first).opacity, items: (payload.reels || []).length + (payload.posts || []).length };
      /* Низкий экран и длинная секция публикаций: на экран влезает малая доля её
         высоты — секция всё равно должна проявиться, как только в него вошла. */
      const tall = secs.reduce((a, b) => b.getBoundingClientRect().height > a.getBoundingClientRect().height ? b : a);
      out.tallH = Math.round(tall.getBoundingClientRect().height);
      const body = document.querySelector('#ov-smm .smm-body');
      body.scrollTop += tall.getBoundingClientRect().top - body.getBoundingClientRect().top - 40;
      await new Promise(r => setTimeout(r, 900));
      out.tallIn = tall.classList.contains('in'); out.tallShare = Math.round(body.clientHeight / out.tallH * 100);
      await smmClose(); return out;
    };
    const legacy = JSON.parse(JSON.stringify(pl)); delete legacy.source;
    return { gs: await look(pl), legacy: await look(legacy) };
  }, BIG);
  console.log('    ' + JSON.stringify(P));
  ok('в отчёте из таблицы 31 публикация', P.gs.items === 31, P.gs);
  ok('отчёт из таблицы: все секции презентации — верхнего уровня, ни одна не внутри другой', P.gs.n >= 5 && P.gs.top === P.gs.n && P.gs.nested === 0, P.gs);
  ok('обычный отчёт: секции тоже не вкладываются', P.legacy.n >= 5 && P.legacy.top === P.legacy.n && P.legacy.nested === 0, P.legacy);
  ok('отчёт из таблицы: первая секция проявилась на экране', P.gs.firstIn && P.gs.op > 0.9, P.gs);
  ok('обычный отчёт: первая секция проявилась на экране', P.legacy.firstIn && P.legacy.op > 0.9, P.legacy);
  ok('длинная секция проявляется, даже когда на экране меньше 8% её высоты', P.gs.tallShare < 8 && P.gs.tallIn, P.gs);

  console.log('\n[M] телефон 390 px');
  await page.setViewportSize({ width: 390, height: 844 });
  const MB = await page.evaluate(async () => {
    pdNewReport('SMM'); await new Promise(r => setTimeout(r, 300));   // ссылка подставляется ответом базы
    dpPick('smg-from', '2026-11-01'); dpPick('smg-to', '2026-11-30'); document.getElementById('pd2-go').click();
    await new Promise(r => setTimeout(r, 900));
    const m = document.querySelector('#ov-pd2 .modal').getBoundingClientRect();
    const bs = [...document.querySelectorAll('#ov-pd2 .modal-f button')].map(b => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), l: Math.round(r.left - m.left), r: Math.round(m.right - r.right) }; });
    pd2Close(); return { bs };
  });
  await page.setViewportSize({ width: 1500, height: 1000 });
  ok('на телефоне обе кнопки окна видны целиком', MB.bs.length === 2 && MB.bs.every(b => b.l >= 0 && b.r >= 0) && /Опубликовать/.test(MB.bs.map(b => b.t).join()), MB.bs);

  console.log('\n[K] данные из таблицы не ломают остальное');
  const K = await page.evaluate(({ HEAD, HEAD0 }) => {
    const csv = HEAD + '\n01.11.2026,Тема,С1,__proto__,,,,Reels,,,1 000,10,1,1,1,1\n02.11.2026,Тема2,С2,constructor,,,,Reels,,,2 000,10,1,1,1,1\n03.11.2026,Тема3,С3,,,,,Reels,,,-5,10,1,1,1,1\n04.11.2026,Тема4,С4,,,,,Reels,,,9999999999999999999999,1,1,1,1,1';
    const r = smgParse(csv, '2026-11-01', '2026-11-30');
    const pl = smmEmptyPayload(); r.items.forEach(it => smgPut(pl, it)); aggregateRubricsFromReels(pl);
    let crash = null; try { ctRubricRaw(r.items.map(x => ({ rubric: x.rubric, reach: x.reach, views: 0, likes: 1, comments: 1, saves: 1, shares: 1, gain: null }))); } catch (e) { crash = String(e); }
    const many = HEAD + '\n' + Array.from({ length: 1001 }, (_, i) => '05.11.2026,T' + i + ',S' + i + ',,,,,Reels,,,10,1,0,0,0,0').join('\n');
    const big = smgParse(many, '2026-11-01', '2026-11-30');
    const nums = ['10,559', '1,234,567', '1.234,5', '34,0', '16,4', '10 559', '78%', '-3', 'abc'].map(smgNum);
    const st = smgParse(HEAD + '\n06.11.2026,Сторис дня,С9,,,,,Сторис,,,900,1,0,0,0,0', '2026-11-01', '2026-11-30');
    const nv = smgParse(HEAD0 + '\n07.11.2026,Без просмотров,С7,,,,,Reels,,,1 200,10,1,1,1,1', '2026-11-01', '2026-11-30');
    const pl0 = smmEmptyPayload(); pl0.source = { type: 'gsheet' }; nv.items.forEach(it => smgPut(pl0, it)); smgComputeTotals(pl0);
    pl0.metrics.stories_views_extra = 5000; smgComputeTotals(pl0);
    const lbViews = SMM_LB_METRICS.find(x => x.k === 'views').get(pl0.metrics);
    const leak = { total: smmTotalViews(pl0.metrics), lb: lbViews, pjh: pjhMetVal('views', pl0.metrics) };
    const subs = ['9 740', '9.740', '9,740', '12'].map(smgSubsNum).concat([
      smgSubsOf(',Подписчики сейчас:\n,Instagram · 9 740\n'), smgSubsOf('a,b\n,Подписчики сейчас\n,Instagram,"9,74"\n')]);
    const part = smmEmptyPayload(); part.source = { type: 'gsheet' };
    part.reels.push({ title: 'a', reach: 100, views: 900 }, { title: 'b', reach: 100, views: null });
    _smmCur = part; const partHTML = smgTotalsHTML((n, t, note, body) => body); _smmCur = null;
    return { leak, subs, part: /по 1 из 2 публикаций/.test(partHTML), noV: [pl0.metrics.total_reach, pl0.metrics.total_views, pl0.metrics.reels_views], nums, stN: st.items.length, stSkip: st.skip.fmt, n: r.items.length, rubrics: pl.rubrics.map(x => x.name + ':' + x.posts).sort(), proto: ({}).n === undefined && ({}).reach === undefined, crash, big: big.err || null };
  }, { HEAD: HEAD0, HEAD0 });
  ok('рубрики «__proto__» и «constructor» — обычные рубрики', K.rubrics.join() === '__proto__:1,constructor:1', K.rubrics);
  ok('прототип объектов не тронут, аналитика не падает', K.proto && !K.crash, K);
  ok('отрицательный и астрономический охват — не публикация', K.n === 2, K.n);
  ok('числа в разных локалях: «10,559» и «1,234,567» — тысячи, «1.234,5» — тысячи с дробью, «34,0» — дробь', JSON.stringify(K.nums) === JSON.stringify([10559, 1234567, 1234.5, 34, 16.4, 10559, 78, null, null]), K.nums);
  ok('сторис вне итога и без колонки «Просмотры»: ни итог, ни рейтинг, ни история не показывают 5000', !K.leak.total && !K.leak.lb && !K.leak.pjh, K.leak);
  ok('подписчики — целое: «9 740», «9.740», «9,740» → 9740; одной ячейкой и с двоеточием находятся; «9,74» — не число подписчиков', JSON.stringify(K.subs) === '[9740,9740,9740,12,9740,null]', K.subs);
  ok('просмотры есть не у всех публикаций — так и подписано «по 1 из 2»', K.part, K.part);
  ok('таблица без колонки «Просмотры»: охват есть, просмотров нет (не ноль)', JSON.stringify(K.noV) === '[1200,null,null]', K.noV);
  ok('формат не из шаблона («Сторис») не попадает в посты, а считается пропущенным', K.stN === 0 && K.stSkip === 1, K);
  ok('больше 1000 публикаций за период — просим сузить даты', /сузьте даты/.test(K.big || ''), K.big);

  const bad = errs.filter(e => /SyntaxError|is not defined|Cannot read|TypeError/.test(e));
  console.log('\n[J] ошибки страницы');
  ok('нет ошибок страницы', bad.length === 0, bad.slice(0, 3));

  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
