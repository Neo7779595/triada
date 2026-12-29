/* probe_prs — PDF-презентации в «Стратегии» и «SMM отчёте».

   Агентство кладёт в проект свои PDF: в стратегию и в SMM-отчёты, по месяцам,
   в одном месяце — сколько угодно файлов. И решает, что видит клиент: в
   стратегии — доску Miro, PDF или ничего; в SMM — отчёты платформы или PDF.

   Права решает база (tests/db/test_presentations.sql). Здесь — то, что
   ломается в интерфейсе: группировка по месяцам, проверки файла до загрузки,
   порядок «файл → строка» и откат, если строка не записалась, режим показа,
   который не затирает соседний раздел, и кабинет клиента, который показывает
   ровно выбранное и не разваливается, если в базе раздела ещё нет. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* Стратегия: две в ноябре (открыта и черновик), одна в октябре (открыта),
   одна с разметкой в названии. SMM: две в ноябре. Порядок в массиве нарочно
   перемешан — сортирует интерфейс, а не фикстура. */
const PRS = [
  { id: 's3', section: 'strategy', title: 'Стратегия v1', period: '2026-10-01', storage_path: 'AG/p1/strategy/3.pdf', size_bytes: 1048576, client_visible: true, created_at: '2026-10-05T09:00:00Z' },
  { id: 's2', section: 'strategy', title: 'Черновик', period: '2026-11-01', storage_path: 'AG/p1/strategy/2.pdf', size_bytes: 524288, client_visible: false, created_at: '2026-11-03T09:00:00Z' },
  { id: 'm1', section: 'smm', title: 'SMM ноябрь, часть 1', period: '2026-11-01', storage_path: 'AG/p1/smm/1.pdf', size_bytes: 2097152, client_visible: true, created_at: '2026-11-30T09:00:00Z' },
  { id: 's1', section: 'strategy', title: 'Стратегия v2', period: '2026-11-01', storage_path: 'AG/p1/strategy/1.pdf', size_bytes: 3355443, client_visible: true, created_at: '2026-11-20T09:00:00Z' },
  { id: 'm2', section: 'smm', title: 'SMM ноябрь, часть 2', period: '2026-11-01', storage_path: 'AG/p1/smm/2.pdf', size_bytes: 1048576, client_visible: true, created_at: '2026-11-30T10:00:00Z' },
  { id: 's4', section: 'strategy', title: '<img src=x onerror="window.__xss=1">Бриф', period: '2026-09-01', storage_path: 'AG/p1/strategy/4.pdf', size_bytes: 1000, client_visible: false, created_at: '2026-09-02T09:00:00Z' },
];

/* Поддельная база: те же цепочки, что у supabase-js, и журнал каждого вызова.
   __fail = { table, op, zero } — ответить ошибкой или «успехом с нулём строк»,
   как отвечает база, когда правила доступа запись отсекли. */
const FAKE = (seed) => {
  window.__db = JSON.parse(JSON.stringify(seed));
  window.__log = []; window.__fail = null;
  const match = (row, f) => f.every(([k, v, op]) => op === 'in' ? v.indexOf(row[k]) >= 0 : String(row[k]) === String(v));
  const run = (st) => {
    window.__log.push({ t: st.table, op: st.op, f: st.filters.map(x => x.slice(0, 2)), p: st.payload, cols: st.cols });
    const F = window.__fail;
    if (F && F.table === st.table && F.op === st.op) {
      return F.zero ? { data: [], error: null } : { data: null, error: { message: 'column "client_views" does not exist' } };
    }
    const T = window.__db[st.table] = window.__db[st.table] || [];
    if (st.op === 'select') { const d = T.filter(r => match(r, st.filters)); return { data: st.single ? (d[0] || null) : d, error: null }; }
    if (st.op === 'insert') { const add = st.payload.map((r, i) => Object.assign({ id: 'new' + (T.length + i), created_at: '2026-12-09T07:00:00Z' }, r)); T.push(...add); return { data: add, error: null }; }
    if (st.op === 'update') { const hit = T.filter(r => match(r, st.filters)); hit.forEach(r => Object.assign(r, st.payload)); return { data: hit, error: null }; }
    if (st.op === 'delete') { const gone = T.filter(r => match(r, st.filters)); window.__db[st.table] = T.filter(r => !match(r, st.filters)); return { data: gone, error: null }; }
  };
  const q = (table) => {
    const st = { table, op: 'select', filters: [], payload: null, cols: null };
    const api = {
      select(c) { if (st.op === 'select') st.cols = c; return api; },
      insert(r) { st.op = 'insert'; st.payload = Array.isArray(r) ? r : [r]; return api; },
      update(p) { st.op = 'update'; st.payload = p; return api; },
      delete() { st.op = 'delete'; return api; },
      eq(k, v) { st.filters.push([k, v]); return api; },
      in(k, v) { st.filters.push([k, v, 'in']); return api; },
      order() { return api; }, limit() { return api; },
      maybeSingle() { st.single = true; return api; }, single() { st.single = true; return api; },
      then(res, rej) { return Promise.resolve(run(st)).then(res, rej); },
    };
    return api;
  };
  window.__store = [];
  window.SB = {
    from: q,
    rpc(fn, args) {
      window.__log.push({ t: 'rpc', op: fn, p: args });
      const F = window.__fail;
      if (F && F.table === 'rpc' && F.op === fn) return Promise.resolve(F.zero ? { data: null, error: null } : { data: null, error: { message: 'boom' } });
      if (fn === 'prs_set_view') {
        const row = (window.__db.projects || []).find(r => r.id === args.pid);
        if (!row) return Promise.resolve({ data: null, error: null });
        row.client_views = Object.assign({}, row.client_views || {}, { [args.key]: args.val });
        return Promise.resolve({ data: JSON.parse(JSON.stringify(row.client_views)), error: null });
      }
      return Promise.resolve({ data: [], error: null });
    },
    storage: { from: (b) => ({
      upload(path, file, o) { window.__log.push({ t: 'storage', op: 'upload', b, path, type: o && o.contentType, size: file.size });
        if (window.__fail && window.__fail.table === 'storage') return Promise.resolve({ data: null, error: { message: 'Payload too large' } });
        window.__store.push(path);
        return new Promise(r => setTimeout(() => r({ data: { path }, error: null }), window.__slow || 0)); },
      remove(paths) { window.__log.push({ t: 'storage', op: 'remove', b, paths }); window.__store = window.__store.filter(p => paths.indexOf(p) < 0);
        /* Отказ правил корзина возвращает «успехом» с пустым списком. */
        if (window.__fail && window.__fail.table === 'storage' && window.__fail.op === 'remove') return Promise.resolve({ data: [], error: null });
        return Promise.resolve({ data: paths.map(name => ({ name })), error: null }); },
      createSignedUrl(path, ttl) { window.__log.push({ t: 'storage', op: 'sign', b, path, ttl }); return Promise.resolve({ data: { signedUrl: 'https://signed.example/' + path }, error: null }); },
    }) },
  };
  /* Файл — настоящий PDF из пяти слайдов 16:9 (проба собирает его сама): его
     рисует pdf.js, и листать надо настоящий документ, а не заглушку. */
  window.fetch = async (u) => { window.__fetched = (window.__fetched || []).concat([String(u)]);
    const bin = atob(window.__pdf || ''), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return { ok: true, status: 200, blob: async () => new Blob([arr], { type: 'application/pdf' }) }; };
};

const AGENCY = async (page, o) => page.evaluate(async ({ PRS, o, FAKE_SRC }) => {
  eval('(' + FAKE_SRC + ')')({ project_presentations: PRS.map(x => Object.assign({ project_id: 'p1' }, x)), projects: [{ id: 'p1', client_views: o.clv || {} }] });
  window.LIVE = true;
  window.__me = { id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me; window.ME = window.__me;
  window.__toasts = []; window.toast = t => window.__toasts.push(String(t));
  window.agCanEdit = () => o.canEdit !== false; window.agCanEditProject = () => o.canEdit !== false;
  window.giEnsureStatus = async () => ({ status: 'inactive' }); window.miroEnsureStatus = async () => ({});
  window.ctBadge = () => ''; window.tLoadProjectWork = null;
  window.__gi = []; window._giFetch = async (fn, body) => { window.__gi.push({ fn, body }); return { status: 200, data: { board: Object.assign({}, window.__board, { client_visible: body && body.on === '1' }) } }; };
  GI.miro = { team_name: 'DTR' };
  window.__board = { board_id: 'uXjVBOARD', name: 'Доска проекта', client_visible: !!o.boardVisible };
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  if (typeof pd2Close === 'function') pd2Close();
  PROJECTS = [{ id: 'p1', name: 'APOLO COFFEE', logo: 'A', logoUrl: null, cat: 'IT', svc: 'SMM', pct: 0, stages: '0 / 3',
    status: 'active', mrr: 0, cost: 0, agency_id: 'AG', _stages: [], _tasks: [], _reports: [], _team: [],
    _miro: window.__board, clv: o.clv || {} }];
  window.PROJECTS = PROJECTS;
  openProject(0);
  pdTab(o.tab || 'board');
  await new Promise(r => setTimeout(r, 150));
}, { PRS, o, FAKE_SRC: FAKE.toString() });

const SNAP = () => {
  const b = document.getElementById('pd-body');
  const txt = s => [...b.querySelectorAll(s)].map(e => e.textContent.replace(/\s+/g, ' ').trim());
  return {
    под: txt('.prs-sub button'), подOn: txt('.prs-sub button.on'),
    клиент: txt('.prs-cl button'), клиентOn: txt('.prs-cl button.on'),
    месяцы: txt('.prs-month-h .m'), вМесяце: [...b.querySelectorAll('.prs-month')].map(m => m.querySelectorAll('.prs-item').length),
    названия: txt('.prs-item .prs-t'), открыто: b.querySelectorAll('.prs-item .prs-vis.on').length,
    счётчик: (b.querySelector('.prs-sub button[data-k="pdf"] .ct') || {}).textContent || null,
    доска: !!b.querySelector('.pd-bdwrap iframe'), старыйТумблер: !!b.querySelector('#pd-board-vis'),
    смм: !!b.querySelector('.prs-list') ? 'pdf' : 'report', img: b.querySelectorAll('.prs-list img').length,
    загрузить: !!b.querySelector('.prs-up'),
  };
};

(async () => {
  const b = await chromium.launch();
  const gen = await b.newPage();
  await gen.setContent('<style>@page{size:1600px 900px;margin:0}body{margin:0}.s{width:1600px;height:900px;display:flex;align-items:center;justify-content:center;font:120px sans-serif;background:#121110;color:#C9A887;page-break-after:always}</style>'
    + '<style>a{color:#37E6C8;font-size:60px;margin:0 30px}</style>'
    + [1, 2, 3, 4, 5].map(i => '<div class="s" id="s' + i + '">Слайд ' + i
      + (i === 1 ? '<a href="https://miro.com/app/board/uXjVTEST/">Miro</a><a href="javascript:alert(1)">js</a><a href="#s4">к 4</a>' : '') + '</div>').join(''));
  const PDF5 = (await gen.pdf({ width: '1600px', height: '900px', printBackground: true })).toString('base64');
  await gen.close();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  const PDFSET = () => page.evaluate(b64 => { window.__pdf = b64; }, PDF5);

  console.log('[A] «Стратегия»: доска или PDF');
  await AGENCY(page, { clv: {}, boardVisible: true });
  const A = await page.evaluate(SNAP);
  ok('сверху два вида: доска Miro и PDF-презентации', A.под.length === 2 && A.под[0] === 'Доска Miro' && /^PDF-презентации/.test(A.под[1]), A.под);
  ok('пока клиенту показана доска, открыта доска', A.подOn[0] === 'Доска Miro' && A.доска, A);
  ok('клиенту можно показать доску, PDF, доску и PDF на выбор, или ничего', JSON.stringify(A.клиент) === JSON.stringify(['Доску Miro', 'PDF', 'Доску и PDF', 'Ничего']), A.клиент);
  ok('выбрано то, что клиент видит сейчас — доску', JSON.stringify(A.клиентOn) === '["Доску Miro"]', A.клиентOn);
  ok('у доски больше нет отдельного тумблера «Показывать клиенту»', !A.старыйТумблер);
  ok('рядом с PDF — сколько их в стратегии: 4, SMM не считаются', A.счётчик === '4', A.счётчик);

  await AGENCY(page, { clv: {}, boardVisible: false });
  const A0 = await page.evaluate(SNAP);
  ok('доска закрыта для клиента — так и показано: клиент не видит ничего', JSON.stringify(A0.клиентOn) === '["Ничего"]', A0.клиентOn);
  const A1 = await page.evaluate(async () => {
    window.__gi = []; window.__log = [];
    document.querySelector('#pd-body .prs-cl button[data-k="miro"]').click();
    await new Promise(r => setTimeout(r, 120));
    return { gi: window.__gi, rpc: window.__log.filter(l => l.t === 'rpc').length,
      on: [...document.querySelectorAll('#pd-body .prs-cl button.on')].map(e => e.textContent.trim()) };
  });
  ok('«Доску Miro» открывает доску клиенту', A1.gi.some(g => g.fn === 'miro-board' && g.body.on === '1'), A1.gi);
  ok('режим и так «доска» — лишней записи нет', A1.rpc === 0, A1.rpc);
  ok('теперь показано, что клиент видит доску', JSON.stringify(A1.on) === '["Доску Miro"]', A1.on);
  await AGENCY(page, { clv: {}, boardVisible: true });

  await page.evaluate(() => document.querySelector('#pd-body .prs-sub button[data-k="pdf"]').click());
  await page.waitForTimeout(120);
  const A2 = await page.evaluate(SNAP);
  ok('PDF сгруппированы по месяцам, новые сверху', JSON.stringify(A2.месяцы) === JSON.stringify(['Ноябрь 2026', 'Октябрь 2026', 'Сентябрь 2026']), A2.месяцы);
  ok('в ноябре два файла, в октябре и сентябре по одному', JSON.stringify(A2.вМесяце) === '[2,1,1]', A2.вМесяце);
  ok('внутри месяца новее — выше', A2.названия[0] === 'Стратегия v2' && A2.названия[1] === 'Черновик', A2.названия.slice(0, 2));
  ok('SMM-файлы в стратегию не попали', !A2.названия.some(t => /SMM/.test(t)), A2.названия);
  ok('отмечено для клиента два файла', A2.открыто === 2, A2.открыто);
  ok('разметка в названии — текст, а не картинка', A2.img === 0 && A2.названия.some(t => t.indexOf('<img') === 0), A2.названия[3]);
  ok('кнопка загрузки на месте', A2.загрузить);

  console.log('\n[B] загрузка: проверка до хранилища');
  const B1 = await page.evaluate(async () => {
    window.__log = []; window.__toasts = [];
    await prsAccept(PROJECTS[0], 'strategy', new File(['x'], 'logo.png', { type: 'image/png' }));
    return { up: window.__log.filter(l => l.op === 'upload').length, toast: window.__toasts.join(' | '), окно: !!document.querySelector('.prs-meta') };
  });
  ok('не-PDF не уходит в хранилище', B1.up === 0, B1);
  ok('и человеку сказано почему', /PDF/.test(B1.toast), B1.toast);
  const B2 = await page.evaluate(async () => {
    window.__log = []; window.__toasts = [];
    const big = new File([new Uint8Array(52428801)], 'big.pdf', { type: 'application/pdf' });
    await prsAccept(PROJECTS[0], 'strategy', big);
    return { up: window.__log.filter(l => l.op === 'upload').length, toast: window.__toasts.join(' | ') };
  });
  ok('файл больше 50 МБ не уходит в хранилище', B2.up === 0, B2);
  ok('и сказано про предел в 50 МБ', /50 МБ/.test(B2.toast), B2.toast);

  const B3 = await page.evaluate(async () => {
    window.__log = []; window.__toasts = [];
    await prsAccept(PROJECTS[0], 'strategy', new File(['%PDF-1.4'], 'Стратегия Q1.pdf', { type: 'application/pdf' }));
    const m = document.querySelector('.prs-meta');
    return { окно: !!m, название: m && m.querySelector('#prs-title').value, месяц: m && m.querySelector('#prs-month').value };
  });
  const z = n => String(n).padStart(2, '0'), now = new Date();
  const thisMonth = now.getFullYear() + '-' + z(now.getMonth() + 1);
  ok('для PDF открывается окно с названием и месяцем', B3.окно, B3);
  ok('название взято из имени файла без расширения', B3.название === 'Стратегия Q1', B3.название);
  ok('месяц по умолчанию — текущий', B3.месяц === thisMonth, [B3.месяц, thisMonth]);

  const B4 = await page.evaluate(async () => {
    document.querySelector('#prs-month').value = '2026-12';
    await prsMetaSave();
    await new Promise(r => setTimeout(r, 80));
    const up = window.__log.find(l => l.op === 'upload'), ins = window.__log.find(l => l.t === 'project_presentations' && l.op === 'insert');
    const iu = window.__log.indexOf(up), ii = window.__log.indexOf(ins);
    return { path: up && up.path, b: up && up.b, type: up && up.type, row: ins && ins.p[0], порядок: iu >= 0 && ii > iu,
      месяцы: [...document.querySelectorAll('#pd-body .prs-month-h .m')].map(e => e.textContent.trim()), toast: window.__toasts.join(' | ') };
  });
  ok('файл ложится в закрытую корзину презентаций', B4.b === 'project-presentations', B4.b);
  ok('путь: агентство / проект / раздел / уникальное имя .pdf', /^AG\/p1\/strategy\/\d+_[a-z0-9]{8}\.pdf$/.test(B4.path || ''), B4.path);
  ok('тип файла — application/pdf', B4.type === 'application/pdf', B4.type);
  ok('сначала файл, потом строка', B4.порядок, B4);
  ok('строка: раздел, месяц первым числом, название, автор', B4.row && B4.row.section === 'strategy' && B4.row.period === '2026-12-01'
    && B4.row.title === 'Стратегия Q1' && B4.row.created_by === 'u1' && B4.row.agency_id === 'AG' && B4.row.project_id === 'p1' && B4.row.storage_path === B4.path, B4.row);
  ok('новый файл клиенту не показан, пока его не отметили', B4.row && B4.row.client_visible === false, B4.row);
  ok('декабрь появился сверху списка', B4.месяцы[0] === 'Декабрь 2026', B4.месяцы);

  const B5 = await page.evaluate(async () => {
    window.__log = []; window.__toasts = [];
    window.__fail = { table: 'project_presentations', op: 'insert', zero: true };
    await prsAccept(PROJECTS[0], 'strategy', new File(['%PDF-1.4'], 'Без прав.pdf', { type: 'application/pdf' }));
    await prsMetaSave();
    await new Promise(r => setTimeout(r, 80));
    window.__fail = null;
    const up = window.__log.find(l => l.op === 'upload'), rm = window.__log.find(l => l.op === 'remove');
    return { убран: !!(up && rm && rm.paths.indexOf(up.path) >= 0), вСписке: PROJECTS[0]._prs.some(x => !x || x.title === 'Без прав'), toast: window.__toasts.join(' | ') };
  });
  ok('если база не записала строку, файл убирается из хранилища', B5.убран, B5);
  ok('и в списке его нет', !B5.вСписке);
  ok('и сказано, что прав нет', /прав/i.test(B5.toast), B5.toast);

  const B6 = await page.evaluate(async () => {
    window.__slow = 150; window.__toasts = [];
    await prsAccept(PROJECTS[0], 'strategy', new File(['%PDF-1.4'], 'Медленный.pdf', { type: 'application/pdf' }));
    const saving = prsMetaSave();
    pd2Close();
    prsEdit('s3');
    await saving; window.__slow = 0;
    const m = document.querySelector('.prs-meta');
    return { другоеОкно: !!m && m.querySelector('#prs-title').value === 'Стратегия v1', загружен: PROJECTS[0]._prs.some(x => x && x.title === 'Медленный') };
  });
  ok('закончившаяся загрузка не закрывает окно, открытое после неё', B6.другоеОкно, B6);
  ok('и сам файл при этом добавлен', B6.загружен, B6);
  await page.evaluate(() => { pd2Close(); });

  console.log('\n[C] что видит клиент');
  const C1 = await page.evaluate(async () => {
    window.__log = []; window.__gi = [];
    PROJECTS[0].clv = { smm: 'pdf' }; window.__db.projects[0].client_views = { smm: 'pdf' };
    renderPd();
    document.querySelector('#pd-body .prs-cl button[data-k="pdf"]').click();
    await new Promise(r => setTimeout(r, 80));
    const u = window.__log.find(l => l.t === 'rpc' && l.op === 'prs_set_view');
    return { args: u && u.p, clv: PROJECTS[0].clv, gi: window.__gi, write: window.__log.filter(l => l.t === 'projects' && l.op === 'update').length,
      on: [...document.querySelectorAll('#pd-body .prs-cl button.on')].map(e => e.textContent.trim()) };
  });
  ok('выбор PDF меняет только раздел стратегии этого проекта', JSON.stringify(C1.args) === '{"pid":"p1","key":"strategy","val":"pdf"}', C1.args);
  ok('целиком режим проекта не перезаписывается', C1.write === 0, C1.write);
  ok('режим SMM на месте', C1.clv.smm === 'pdf' && C1.clv.strategy === 'pdf', C1.clv);
  ok('уход с доски закрывает её клиенту', C1.gi.some(g => g.fn === 'miro-board' && g.body.on === '0'), C1.gi);
  ok('на экране выбран PDF', JSON.stringify(C1.on) === '["PDF"]', C1.on);

  const C2 = await page.evaluate(async () => {
    window.__toasts = [];
    window.__fail = { table: 'rpc', op: 'prs_set_view', zero: true };
    document.querySelector('#pd-body .prs-cl button[data-k="none"]').click();
    await new Promise(r => setTimeout(r, 80));
    window.__fail = null;
    return { clv: PROJECTS[0].clv, on: [...document.querySelectorAll('#pd-body .prs-cl button.on')].map(e => e.textContent.trim()), toast: window.__toasts.join(' | ') };
  });
  ok('если база не приняла режим, на экране остаётся прежний', JSON.stringify(C2.on) === '["PDF"]' && C2.clv.strategy === 'pdf', C2);
  ok('и сказано, что не сохранилось', /не удалось|прав/i.test(C2.toast), C2.toast);

  const C3 = await page.evaluate(async () => {
    window.__gi = []; window.__board.client_visible = false; PROJECTS[0]._miro.client_visible = false;
    document.querySelector('#pd-body .prs-cl button[data-k="miro"]').click();
    await new Promise(r => setTimeout(r, 120));
    return { gi: window.__gi, clv: PROJECTS[0].clv };
  });
  ok('выбор доски открывает её клиенту, если она была закрыта', C3.gi.some(g => g.fn === 'miro-board' && g.body.action === 'visible' && g.body.on === '1'), C3.gi);
  ok('режим стратегии — доска', C3.clv.strategy === 'miro', C3.clv);

  const C5 = await page.evaluate(async () => {
    window.__log = [];
    document.querySelector('#pd-body .prs-cl button[data-k="none"]').click();
    document.querySelector('#pd-body .prs-cl button[data-k="pdf"]').click();
    await new Promise(r => setTimeout(r, 150));
    return window.__log.filter(l => l.t === 'rpc').map(l => l.p.val);
  });
  ok('пока режим сохраняется, второй клик не уходит в базу', JSON.stringify(C5) === '["none"]', C5);

  const C6 = await page.evaluate(async () => {
    window.__log = []; window.__toasts = []; PROJECTS[0]._miro = null; renderPd();
    document.querySelector('#pd-body .prs-cl button[data-k="miro"]').click();
    await new Promise(r => setTimeout(r, 100));
    return { rpc: window.__log.filter(l => l.t === 'rpc').length, toast: window.__toasts.join(' | ') };
  });
  ok('без доски «Доску Miro» не выбрать — и сказано, где её создать', C6.rpc === 0 && /нет доски/i.test(C6.toast), C6);
  await page.evaluate(() => { PROJECTS[0]._miro = window.__board; });

  const C4 = await page.evaluate(async () => {
    window.__log = [];
    document.querySelector('#pd-body .prs-sub button[data-k="pdf"]').click();
    await new Promise(r => setTimeout(r, 60));
    const row = [...document.querySelectorAll('#pd-body .prs-item')].find(e => /Черновик/.test(e.textContent));
    row.querySelector('.prs-vis').click();
    await new Promise(r => setTimeout(r, 80));
    const u = window.__log.find(l => l.t === 'project_presentations' && l.op === 'update');
    return { patch: u && u.p, f: u && u.f, on: row.isConnected ? null : !!([...document.querySelectorAll('#pd-body .prs-item')].find(e => /Черновик/.test(e.textContent)).querySelector('.prs-vis.on')) };
  });
  ok('отметка «клиенту» пишет client_visible в нужную строку', C4.patch && C4.patch.client_visible === true && JSON.stringify(C4.f) === '[["id","s2"]]', C4);
  ok('и отметка видна на экране', C4.on === true, C4.on);

  console.log('\n[D] удаление: сначала файл, потом строка');
  const D = await page.evaluate(async () => {
    window.__log = [];
    await prsDel('s3', true);
    await new Promise(r => setTimeout(r, 60));
    const rm = window.__log.findIndex(l => l.op === 'remove'), del = window.__log.findIndex(l => l.t === 'project_presentations' && l.op === 'delete');
    return { rm, del, путь: rm >= 0 && window.__log[rm].paths[0], осталось: PROJECTS[0]._prs.some(x => x.id === 's3'),
      октябрь: [...document.querySelectorAll('#pd-body .prs-month-h .m')].map(e => e.textContent.trim()).indexOf('Октябрь 2026') >= 0 };
  });
  ok('файл удаляется первым — пока строка ещё даёт на него право', D.rm >= 0 && D.del > D.rm, D);
  ok('удалён именно его файл', D.путь === 'AG/p1/strategy/3.pdf', D.путь);
  ok('строки больше нет, и пустой октябрь исчез', !D.осталось && !D.октябрь, D);
  const D2 = await page.evaluate(async () => {
    window.__log = []; window.__toasts = [];
    window.__fail = { table: 'storage', op: 'remove' };
    await prsDel('s2', true);
    window.__fail = null;
    return { del: window.__log.filter(l => l.t === 'project_presentations' && l.op === 'delete').length, есть: PROJECTS[0]._prs.some(x => x.id === 's2'), toast: window.__toasts.join(' | ') };
  });
  ok('корзина не удалила файл — строку не трогаем, иначе файл останется навсегда', D2.del === 0 && D2.есть, D2);
  ok('и сказано, что прав нет', /прав/i.test(D2.toast), D2.toast);

  const D3 = await page.evaluate(async () => {
    const p = PROJECTS[0]; p._prs = undefined;
    window.__fail = { table: 'project_presentations', op: 'select' };
    await prsLoad(p);
    const err = !!document.querySelector('#pd-body .prs-list button[onclick^="prsRetry"]');
    window.__fail = null;
    prsRetry(); await new Promise(r => setTimeout(r, 100));
    return { err, после: document.querySelectorAll('#pd-body .prs-item').length };
  });
  ok('список не загрузился — есть «Повторить», а не вечный ноль', D3.err, D3);
  ok('и повтор загружает список', D3.после > 0, D3.после);

  console.log('\n[E] «SMM отчёт»');
  await AGENCY(page, { clv: { smm: 'pdf' }, tab: 'smm' });
  const E = await page.evaluate(SNAP);
  ok('два вида: отчёты платформы и PDF-отчёты', E.под[0] === 'Отчёты платформы' && /^PDF-отчёты/.test(E.под[1] || ''), E.под);
  ok('клиенту — отчёты платформы, PDF или то и другое', JSON.stringify(E.клиент) === '["Отчёты платформы","PDF","Отчёты и PDF"]', E.клиент);
  ok('раз клиент видит PDF, сразу открыт PDF', E.смм === 'pdf' && JSON.stringify(E.клиентOn) === '["PDF"]', E);
  ok('два SMM-файла в одном ноябре', JSON.stringify(E.месяцы) === '["Ноябрь 2026"]' && JSON.stringify(E.вМесяце) === '[2]', E);
  const E1 = await page.evaluate(async () => {
    window.__log = [];
    document.querySelector('#pd-body .prs-cl button[data-k="both"]').click();
    await new Promise(r => setTimeout(r, 120));
    const u = window.__log.find(l => l.t === 'rpc' && l.op === 'prs_set_view');
    const r = { args: u && u.p, clv: Object.assign({}, PROJECTS[0].clv), on: [...document.querySelectorAll('#pd-body .prs-cl button.on')].map(e => e.textContent.trim()) };
    PROJECTS[0]._prs.forEach(x => { if (x.section === 'smm') x.client_visible = false; }); renderPd();
    r.hint = (document.querySelector('#pd-body .prs-hint') || {}).textContent || '';
    PROJECTS[0]._prs.forEach(x => { if (x.section === 'smm') x.client_visible = true; }); renderPd();
    return r;
  });
  ok('«Отчёты и PDF» записывает режим both только в раздел SMM', JSON.stringify(E1.args) === '{"pid":"p1","key":"smm","val":"both"}' && E1.clv.smm === 'both', E1);
  ok('на экране выбрано «Отчёты и PDF»', JSON.stringify(E1.on) === '["Отчёты и PDF"]', E1.on);
  ok('ни один PDF не отмечен — подсказка: клиент увидит только отчёты платформы', /только отчёты платформы/.test(E1.hint), E1.hint);
  await AGENCY(page, { clv: {}, tab: 'smm', canEdit: false });
  const E2 = await page.evaluate(SNAP);
  ok('без права правки режим только показан, а не переключается', E2.клиент.length === 0 && !E2.загрузить, E2);

  console.log('\n[F] просмотр PDF у агентства');
  await PDFSET();
  const F = await page.evaluate(async () => {
    window.__log = [];
    prsOpenId('m1');
    for (let i = 0; i < 60 && !document.querySelector('.prs-viewer .prs-cv'); i++) await new Promise(r => setTimeout(r, 100));
    const s = window.__log.find(l => l.op === 'sign'), dl = document.querySelector('.prs-viewer a[download]');
    return { path: s && s.path, b: s && s.b, ttl: s && s.ttl, слайд: !!document.querySelector('.prs-viewer .prs-cv'),
      dl: dl && dl.getAttribute('href'), html: document.body.innerHTML.indexOf('signed.example'),
      всего: (document.querySelector('.prs-viewer .prs-pg span') || {}).textContent,
      файлы: [...document.querySelectorAll('.prs-viewer .prs-dsel option')].map(o => o.textContent) };
  });
  ok('ссылка подписывается на этот файл в корзине презентаций', F.path === 'AG/p1/smm/1.pdf' && F.b === 'project-presentations', F);
  ok('и живёт не дольше двух минут', F.ttl > 0 && F.ttl <= 120, F.ttl);
  ok('слайд нарисован плеером, а не рамкой браузера', F.слайд, F);
  ok('в разметке копия файла из вкладки, а не адрес хранилища', /^blob:/.test(F.dl || '') && F.html < 0, F);
  ok('сколько всего слайдов — видно: 5', F.всего === '/ 5', F.всего);
  ok('в окне можно переключиться на другой файл раздела', F.файлы.length === 2, F.файлы);
  await page.evaluate(() => { if (typeof pd2Close === 'function') pd2Close(); });

  console.log('\n[G] кабинет клиента: стратегия');
  const CLIENT = (P) => page.evaluate(async ({ P, FAKE_SRC }) => {
    const keep = window.__pdf;
    eval('(' + FAKE_SRC + ')')({});
    window.__pdf = keep;
    /* Кабинет клиента: окон агентства (карточки проекта и т.п.) в нём нет. */
    document.querySelectorAll('.ov.on').forEach(o => o.classList.remove('on'));
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('app-cl').classList.add('on');
    window.CLP = Object.assign({ id: 'p1', name: 'APOLO', reports: [], documents: [], approvals: [], cl_hidden: [], board: null, views: {}, presentations: [] }, P);
    window.__xss = 0;
    /* Новый вход — новая вкладка: копии файлов прежнего пользователя не в счёт. */
    PRS_VIEW.cache = {}; PRS_VIEW.parts = {};
  }, { P, FAKE_SRC: FAKE.toString() });
  const strat = PRS.filter(x => x.section === 'strategy' && x.client_visible);
  await CLIENT({ views: { strategy: 'pdf' }, presentations: strat });
  const G = await page.evaluate(async () => {
    const hidden = _clApplyVisibility();
    clNav('board');
    for (let i = 0; i < 60 && !document.querySelector('#content-cl .prs-cv'); i++) await new Promise(r => setTimeout(r, 100));
    const h = document.getElementById('content-cl'), cv = h.querySelector('.prs-cv'), st = h.querySelector('.prs-stage');
    const sel = h.querySelector('.prs-dsel');
    const cr = cv && cv.getBoundingClientRect(), sr = st && st.getBoundingClientRect(), hr = h.getBoundingClientRect();
    return { пункт: hidden.indexOf('board') < 0, слайд: !!cv, miro: !!h.querySelector('iframe[src*="miro.com"]'),
      файлы: sel ? [...sel.options].map(o => o.textContent) : [], on: sel && sel.options[sel.selectedIndex].textContent,
      полный: h.classList.contains('cl-bd-full'),
      надСлайдом: sr ? Math.round(sr.top - h.getBoundingClientRect().top) : -1,
      поШирине: cr && sr ? Math.round(cr.width / sr.width * 100) : 0, поВысоте: cr && sr ? Math.round(cr.height / sr.height * 100) : 0,
      области: sr ? Math.round(sr.width / hr.width * 100) : 0 };
  });
  ok('пункт «Стратегии» есть, хотя доски нет', G.пункт);
  ok('клиент видит слайд во весь раздел, а не доску', G.слайд && !G.miro && G.полный, G);
  ok('слайд вписан в область целиком: упирается в ширину или высоту', G.поШирине >= 95 || G.поВысоте >= 95, G);
  /* Решение владельца от 29.12.2026: слайд в рамке кабинета — минус поля 34 с двух сторон. */
  ok('область показа — вся ширина раздела за вычетом рамки', G.области >= 94, G.области);
  ok('выбор файла — в панели плеера, отдельной полосы над слайдом нет', G.файлы.length === 2 && G.надСлайдом === 80, G);   /* поле 16 и сама панель 64 — больше над слайдом ничего */
  ok('по умолчанию открыта самая свежая', G.on === 'Стратегия v2', G.on);

  console.log('\n[J] листание как в PDF-программах');
  const J = await page.evaluate(async () => {
    const h = document.getElementById('content-cl'), q = s => h.querySelector(s);
    const pg = () => +h.querySelector('.prs-deck').dataset.page || 0, inp = () => q('.prs-pgi').value;
    const wait = async (n) => { for (let i = 0; i < 40 && pg() !== n; i++) await new Promise(r => setTimeout(r, 50)); return pg(); };
    const key = k => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    const r = {};
    r.назадВНачале = q('.prs-dbar .prs-prev').disabled;
    q('.prs-dbar .prs-next').click(); r.кнопка = await wait(2);
    key('ArrowRight'); r.стрелка = await wait(3);
    key('ArrowLeft'); r.назад = await wait(2);
    key('End'); r.конец = await wait(5); r.вперёдВКонце = q('.prs-dbar .prs-next').disabled; r.поле = inp();
    key('Home'); r.начало = await wait(1);
    q('.prs-pgi').value = '4'; q('.prs-pgi').dispatchEvent(new Event('change')); r.номер = await wait(4);
    q('.prs-pgi').value = '99'; q('.prs-pgi').dispatchEvent(new Event('change')); r.заКраем = await wait(5);
    q('.prs-stage').dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true })); r.колесо = await wait(4);
    q('.prs-tg').click(); await new Promise(res => setTimeout(res, 100));
    r.миниатюр = h.querySelectorAll('.prs-th').length;
    h.querySelectorAll('.prs-th')[1].click(); r.миниатюра = await wait(2);
    r.подсвечена = (h.querySelector('.prs-th.on') || {}).dataset ? h.querySelector('.prs-th.on').dataset.p : null;
    return r;
  });
  ok('на первом слайде назад листать некуда — кнопка выключена', J.назадВНачале === true, J);
  ok('кнопка «вперёд» — следующий слайд', J.кнопка === 2, J);
  ok('стрелки клавиатуры листают вперёд и назад', J.стрелка === 3 && J.назад === 2, J);
  ok('End — последний слайд, Home — первый', J.конец === 5 && J.начало === 1, J);
  ok('на последнем вперёд некуда, номер в поле верный', J.вперёдВКонце === true && J.поле === '5', J);
  ok('номер слайда можно ввести', J.номер === 4, J);
  ok('номер за краем ведёт на последний, а не в пустоту', J.заКраем === 5, J);
  ok('колесо листает по слайду', J.колесо === 4, J);
  ok('миниатюры: по одной на слайд, клик ведёт к слайду', J.миниатюр === 5 && J.миниатюра === 2 && J.подсвечена === '2', J);

  const J2 = await page.evaluate(async () => {
    window.__log = [];
    const sel = document.querySelector('#content-cl .prs-dsel');
    sel.value = 's3'; sel.dispatchEvent(new Event('change'));
    for (let i = 0; i < 60 && !(document.querySelector('#content-cl .prs-dsel') && document.querySelector('#content-cl .prs-dsel').value === 's3' && document.querySelector('#content-cl .prs-cv')); i++) await new Promise(r => setTimeout(r, 100));
    const s = window.__log.find(l => l.op === 'sign');
    return { path: s && s.path, стр: document.querySelector('#content-cl .prs-deck').dataset.page, выбран: document.querySelector('#content-cl .prs-dsel').value };
  });
  ok('другой файл из списка открывается там же, с первого слайда', J2.path === 'AG/p1/strategy/3.pdf' && J2.выбран === 's3' && J2.стр === '1', J2);

  const J3 = await page.evaluate(async () => {
    _prsLib = Promise.reject(new Error('нет pdf.js')); _prsLib.catch(() => {});
    PRS_VIEW.cl = null; renderClBoard();
    for (let i = 0; i < 40 && !document.querySelector('#content-cl .prs-frame'); i++) await new Promise(r => setTimeout(r, 50));
    const fr = document.querySelector('#content-cl .prs-frame');
    _prsLib = null;
    return { рамка: !!fr, src: fr && fr.getAttribute('src') };
  });
  ok('если плеер не загрузился — PDF всё равно показан рамкой браузера', J3.рамка && /^blob:/.test(J3.src || ''), J3);

  console.log('\n[L] «Доску и PDF» — клиенту на выбор');
  await AGENCY(page, { clv: {}, boardVisible: true });
  const L1 = await page.evaluate(async () => {
    window.__log = []; window.__gi = [];
    const both = () => document.querySelector('#pd-body .prs-cl button[data-k="both"]');
    if (!both()) return { нет: true };
    both().click(); await new Promise(r => setTimeout(r, 150));
    return { rpc: window.__log.filter(l => l.t === 'rpc').map(l => l.p), gi: window.__gi.map(g => g.body.on),
      on: [...document.querySelectorAll('#pd-body .prs-cl button.on')].map(e => e.textContent.trim()) };
  });
  ok('выбор «Доску и PDF» пишет режим both', JSON.stringify(L1.rpc) === '[{"pid":"p1","key":"strategy","val":"both"}]', L1);
  ok('доска при этом остаётся открытой клиенту', !(L1.gi || []).includes('0'), L1);
  ok('на экране выбрано «Доску и PDF»', JSON.stringify(L1.on) === '["Доску и PDF"]', L1);
  const L2 = await page.evaluate(async () => {
    window.__gi = []; window.__log = [];
    document.querySelector('#pd-body .prs-cl button[data-k="pdf"]').click(); await new Promise(r => setTimeout(r, 150));
    const toPdf = window.__gi.map(g => g.body.on);
    PROJECTS[0]._miro.client_visible = false; renderPd();
    const eff = [...document.querySelectorAll('#pd-body .prs-cl button.on')].map(e => e.textContent.trim());
    window.__gi = [];
    document.querySelector('#pd-body .prs-cl button[data-k="both"]').click(); await new Promise(r => setTimeout(r, 150));
    return { toPdf, eff, back: window.__gi.map(g => g.body.on) };
  });
  ok('из «Доску и PDF» в «PDF» — доска закрывается клиенту', JSON.stringify(L2.toPdf) === '["0"]', L2);
  ok('в «Доску и PDF» из PDF с закрытой доской — доска открывается', JSON.stringify(L2.back) === '["1"]', L2);
  const L2b = await page.evaluate(async () => {
    /* режим both, а доску закрыли в обход платформы: на экране «PDF» */
    PROJECTS[0]._miro.client_visible = false; renderPd();
    const видно = [...document.querySelectorAll('#pd-body .prs-cl button.on')].map(e => e.textContent.trim());
    window.__log = [];
    document.querySelector('#pd-body .prs-cl button[data-k="pdf"]').click(); await new Promise(r => setTimeout(r, 150));
    return { видно, rpc: window.__log.filter(l => l.t === 'rpc').map(l => l.p.val), режим: PROJECTS[0].clv.strategy };
  });
  ok('режим both с закрытой доской показан как «PDF»', JSON.stringify(L2b.видно) === '["PDF"]', L2b);
  ok('и нажатие «PDF» действительно записывает pdf — режим не застревает', JSON.stringify(L2b.rpc) === '["pdf"]' && L2b.режим === 'pdf', L2b);

  await CLIENT({ views: { strategy: 'both' }, presentations: strat, board: { board_id: 'uXjVBOARD', name: 'Доска', client_visible: true } });
  const L3 = await page.evaluate(async () => {
    try { localStorage.removeItem('prs-cl-tab:p1'); } catch (_) {}
    PRS_VIEW.clTab = {}; PRS_VIEW.cl = null;
    clNav('board');
    for (let i = 0; i < 60 && !document.querySelector('#content-cl .prs-cv'); i++) await new Promise(r => setTimeout(r, 100));
    const h = document.getElementById('content-cl');
    const r = { вкладки: [...h.querySelectorAll('.prs-clseg button')].map(e => e.textContent.trim()), on: (h.querySelector('.prs-clseg button.on') || {}).textContent,
      слайд: !!h.querySelector('.prs-cv'), miro: !!h.querySelector('iframe[src*="miro.com"]') };
    h.querySelector('.prs-clseg button[data-k="miro"]').click(); await new Promise(res => setTimeout(res, 100));
    r.послеMiro = { miro: !!h.querySelector('iframe[src*="miro.com/app/live-embed/uXjVBOARD"]'), слайд: !!h.querySelector('.prs-cv'), плеер: PRS_VIEW.deck };
    /* выбор запоминается: снова зашли в раздел — открыта доска */
    PRS_VIEW.clTab = {}; clNav('overview'); clNav('board'); await new Promise(res => setTimeout(res, 100));
    r.запомнил = (h.querySelector('.prs-clseg button.on') || {}).textContent;
    h.querySelector('.prs-clseg button[data-k="pdf"]').click();
    for (let i = 0; i < 60 && !h.querySelector('.prs-cv'); i++) await new Promise(res => setTimeout(res, 100));
    r.обратно = !!h.querySelector('.prs-cv');
    return r;
  });
  ok('у клиента переключатель «Презентации | Доска Miro»', JSON.stringify(L3.вкладки) === '["Презентации","Доска Miro"]', L3);
  ok('первыми открыты презентации', L3.on === 'Презентации' && L3.слайд && !L3.miro, L3);
  ok('«Доска Miro» показывает доску, плеер освобождён', L3.послеMiro.miro && !L3.послеMiro.слайд && L3.послеMiro.плеер === null, L3);
  ok('выбор клиента запоминается', L3.запомнил === 'Доска Miro', L3);
  ok('и обратно на презентации', L3.обратно, L3);

  await CLIENT({ views: { strategy: 'both' }, presentations: [], board: { board_id: 'uXjVBOARD', name: 'Доска', client_visible: true } });
  const L4 = await page.evaluate(async () => { clNav('board'); await new Promise(r => setTimeout(r, 100)); const h = document.getElementById('content-cl');
    return { вкладок: h.querySelectorAll('.prs-clseg').length, miro: !!h.querySelector('iframe[src*="miro.com"]') }; });
  ok('открытых PDF нет — клиент просто видит доску, без переключателя', L4.вкладок === 0 && L4.miro, L4);
  await CLIENT({ views: { strategy: 'both' }, presentations: strat, board: null });
  const L5 = await page.evaluate(async () => { PRS_VIEW.cl = null; clNav('board');
    for (let i = 0; i < 60 && !document.querySelector('#content-cl .prs-cv'); i++) await new Promise(r => setTimeout(r, 100));
    const h = document.getElementById('content-cl'); return { вкладок: h.querySelectorAll('.prs-clseg').length, слайд: !!h.querySelector('.prs-cv') }; });
  ok('доски нет — клиент просто видит презентации, без переключателя', L5.вкладок === 0 && L5.слайд, L5);
  await CLIENT({ views: { strategy: 'pdf' }, presentations: strat });
  await page.evaluate(async () => { PRS_VIEW.cl = null; clNav('board'); for (let i = 0; i < 60 && !document.querySelector('#content-cl .prs-cv'); i++) await new Promise(r => setTimeout(r, 100)); });

  console.log('\n[K] устойчивость плеера');
  const OPEN = () => page.evaluate(async () => {
    PRS_VIEW.cl = null; renderClBoard();
    for (let i = 0; i < 60 && !document.querySelector('#content-cl .prs-cv'); i++) await new Promise(r => setTimeout(r, 100));
    return !!document.querySelector('#content-cl .prs-cv');
  });
  await OPEN();
  const K1 = await page.evaluate(async () => {
    const lns = [...document.querySelectorAll('#content-cl .prs-ln')];
    const ext = lns.find(a => /miro\.com/.test(a.getAttribute('href') || ''));
    const r = { всего: lns.length, внешняя: ext ? { t: ext.target, rel: ext.rel } : null, js: lns.some(a => /^javascript:/i.test(a.getAttribute('href') || '')) };
    const inner = lns.find(a => a.getAttribute('href') === '#');
    if (inner) { inner.click(); for (let i = 0; i < 40 && document.querySelector('#content-cl .prs-deck').dataset.page !== '4'; i++) await new Promise(res => setTimeout(res, 50)); }
    r.переход = document.querySelector('#content-cl .prs-deck').dataset.page;
    return r;
  });
  ok('ссылка на Miro в слайде кликается и открывается в новой вкладке', !!K1.внешняя && K1.внешняя.t === '_blank' && /noopener/.test(K1.внешняя.rel), K1);
  ok('ссылка javascript: из файла не становится ссылкой', !K1.js, K1);
  ok('ссылка «на слайд 4» внутри файла ведёт на слайд 4', K1.переход === '4', K1);

  const K2 = await page.evaluate(async () => {
    const h = document.getElementById('content-cl'), pg = () => h.querySelector('.prs-deck').dataset.page;
    /* Ждём, пока слайд действительно сменится (или не сменится за 400 мс). */
    const wait = async (want) => { for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 50)); if (want && pg() === want) return; if (!want && i >= 7) return; } };
    h.querySelector('.prs-deck').focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true })); await wait('1');
    const r = { старт: pg() };
    /* Кнопка вне плеера в фокусе (пункт меню, по которому только что перешли):
       пробел — её, а стрелки листают слайды — своих стрелок у кнопки нет. */
    const nav = document.querySelector('#app-cl .nav-i[data-cm="reports"]') || document.querySelector('#app-cl button');
    const btn = document.createElement('button'); btn.textContent = 'чужая'; document.getElementById('app-cl').appendChild(btn); btn.focus();
    const ev = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }); btn.dispatchEvent(ev);
    btn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait();
    r.чужаяКнопка = pg(); r.пробелНеОтнят = !ev.defaultPrevented; btn.remove();
    /* Поверх плеера открыто другое окно — клавиши его. */
    const ov = document.getElementById('ov-pd2'); ov.classList.add('on'); document.body.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait();
    r.подОкном = pg(); ov.classList.remove('on');
    /* Фокус в самом плеере — листает. */
    h.querySelector('.prs-deck').focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait('2');
    r.вПлеере = pg();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', shiftKey: true, bubbles: true, cancelable: true })); await wait('2');
    r.шифтПробел = pg();
    /* Вкладки и списки со своими стрелками клавиши не теряют. */
    const tl = document.createElement('div'); tl.setAttribute('role', 'tablist'); const tb = document.createElement('button'); tl.appendChild(tb);
    document.getElementById('app-cl').appendChild(tl); tb.focus();
    tb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait();
    r.вкладки = pg(); tl.remove();
    h.querySelector('.prs-deck').focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true })); await wait('1');
    return r;
  });
  ok('кнопка вне плеера в фокусе — пробел остаётся ей, а стрелка листает слайд', K2.старт === '1' && K2.чужаяКнопка === '2' && K2.пробелНеОтнят, K2);
  ok('поверх плеера открыто окно — клавиши не листают слайды под ним', K2.подОкном === '2', K2);
  ok('фокус в плеере — стрелка листает, Shift+пробел — назад', K2.вПлеере === '3' && K2.шифтПробел === '2', K2);
  ok('у вкладок и списков со своими стрелками клавиши не отнимаются', K2.вкладки === '2', K2);

  /* Одна пара кнопок, срабатывает по нажатию, слайд чёткий на обычном экране. */
  const K2b = await page.evaluate(async () => {
    const h = document.getElementById('content-cl'), D = PRS_VIEW.deck;
    const r = { наСлайде: h.querySelectorAll('.prs-stage button').length, назад: h.querySelectorAll('.prs-prev').length, вперёд: h.querySelectorAll('.prs-next').length };
    const nx = h.querySelector('.prs-dbar .prs-next');
    nx.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerType: 'mouse', bubbles: true, cancelable: true }));
    r.сразу = D.page; r.поле = h.querySelector('.prs-pgi').value;
    D.go(1);
    for (let i = 0; i < 60; i++) { const cv = h.querySelector('.prs-slide canvas'); if (cv && cv.width / parseFloat(cv.style.width) >= 2) break; await new Promise(res => setTimeout(res, 50)); }
    const cv = h.querySelector('.prs-slide canvas');
    r.плотность = Math.round(cv.width / parseFloat(cv.style.width) * 100) / 100;
    r.целые = Number.isInteger(parseFloat(cv.style.width)) && Number.isInteger(parseFloat(cv.style.height));
    r.точно = Math.abs(cv.width - parseFloat(cv.style.width) * r.плотность) <= 1;
    return r;
  });
  ok('кнопки листания — одна пара, в панели под слайдом', K2b.наСлайде === 0 && K2b.назад === 1 && K2b.вперёд === 1, K2b);
  ok('кнопка срабатывает в момент нажатия, не дожидаясь отпускания', K2b.сразу === 2 && K2b.поле === '2', K2b);
  ok('на обычном экране (1×) слайд рисуется с запасом чёткости — 2×', K2b.плотность === 2, K2b);
  ok('размер слайда — целые точки, холст ровно вдвое больше, без растяжения', K2b.целые && K2b.точно, K2b);
  await page.waitForTimeout(300);
  /* Настоящий щелчок мышью — ровно один слайд, а фокус остаётся на плеере. */
  await page.click('#content-cl .prs-dbar .prs-next'); await page.waitForTimeout(150);
  const K2c = await page.evaluate(() => ({ стр: PRS_VIEW.deck.page, фокус: document.activeElement === document.querySelector('#content-cl .prs-deck') }));
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
  const K2d = await page.evaluate(() => PRS_VIEW.deck.page);
  /* Перешли из меню кабинета (фокус остался на пункте меню) — стрелки листают. */
  await page.evaluate(() => { const b = document.querySelector('#app-cl .nav-i[data-cm]'); b.focus(); });
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150);
  const K2e = await page.evaluate(() => PRS_VIEW.deck.page);
  ok('щелчок мышью — ровно один слайд, фокус остаётся на плеере', K2c.стр === 2 && K2c.фокус, K2c);
  ok('после щелчка стрелка на клавиатуре листает дальше', K2d === 3, K2d);
  ok('фокус на пункте меню кабинета — стрелка всё равно листает', K2e === 2, K2e);
  await page.evaluate(async () => { PRS_VIEW.deck.go(1); await new Promise(r => setTimeout(r, 300)); });

  /* Касание пальцем: обычный щелчок — ровно один слайд; кнопка, ставшая
     недоступной посреди нажатия, не «залипает» для клавиатуры. */
  const K2f = await page.evaluate(async () => {
    const h = document.getElementById('content-cl'), D = PRS_VIEW.deck, nx = h.querySelector('.prs-dbar .prs-next'), pv = h.querySelector('.prs-dbar .prs-prev');
    nx.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerType: 'touch', bubbles: true, cancelable: true }));
    const послеКасания = D.page;
    nx.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    const r = { послеКасания, послеЩелчка: D.page };
    D.go(D.n - 1);
    nx.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerType: 'mouse', bubbles: true, cancelable: true }));   // мышью на последний — кнопка гаснет, click не придёт
    r.последний = D.page === D.n && nx.disabled;
    D.go(D.n - 1);                                                                                  // кнопка снова доступна
    nx.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));      // Enter на той же «вперёд»
    r.клавиатура = D.page === D.n;
    D.go(1); await new Promise(res => setTimeout(res, 300));
    return r;
  });
  ok('касание пальцем — слайд листается щелчком, ровно один', K2f.послеКасания === 1 && K2f.послеЩелчка === 2, K2f);
  ok('кнопка, погасшая посреди нажатия, не залипает: Enter на ней же потом срабатывает', K2f.последний && K2f.клавиатура, K2f);

  const K3 = await page.evaluate(async () => {
    const h = document.getElementById('content-cl'), st = h.querySelector('.prs-stage'), pg = () => h.querySelector('.prs-deck').dataset.page;
    const w = (o) => st.dispatchEvent(new WheelEvent('wheel', Object.assign({ bubbles: true, cancelable: true }, o)));
    await new Promise(r => setTimeout(r, 300));
    w({ deltaY: 40, ctrlKey: true }); await new Promise(r => setTimeout(r, 150));
    const щипок = pg();
    await new Promise(r => setTimeout(r, 300));
    for (let i = 0; i < 12; i++) { w({ deltaY: 30 }); await new Promise(r => setTimeout(r, 40)); }   // инерция тачпада
    await new Promise(r => setTimeout(r, 200));
    return { щипок, жест: pg() };
  });
  ok('щипок на тачпаде (Ctrl+колесо) не листает', K3.щипок === '1', K3);
  ok('один жест колесом с инерцией — ровно один слайд', K3.жест === '2', K3);

  const K4 = await page.evaluate(async () => {
    const view = document.getElementById('prs-clview');
    const list = prsClList('strategy'), A = list[0], B = list[1];
    prsOpen(A, view); prsOpen(B, view); prsOpen(A, view);
    for (let i = 0; i < 80 && !(view.querySelector('.prs-cv') && PRS_VIEW.deck); i++) await new Promise(r => setTimeout(r, 100));
    await new Promise(r => setTimeout(r, 400));
    const d = PRS_VIEW.deck;
    view.querySelector('.prs-dbar .prs-next').click();
    for (let i = 0; i < 40 && view.querySelector('.prs-deck').dataset.page !== '2'; i++) await new Promise(r => setTimeout(r, 50));
    return { плеер: !!d && !d.dead, плееров: view.querySelectorAll('.prs-deck').length, стр: view.querySelector('.prs-deck').dataset.page };
  });
  ok('быстрое A→B→A: один живой плеер, и он листается', K4.плеер && K4.плееров === 1 && K4.стр === '2', K4);

  const K5 = await page.evaluate(async () => {
    prsClOpen(prsClList('strategy')[0].id);
    for (let i = 0; i < 60 && !document.querySelector('.prs-viewer .prs-cv'); i++) await new Promise(r => setTimeout(r, 100));
    const d = PRS_VIEW.deck;
    document.querySelector('.prs-viewer .prs-x').click();
    await new Promise(r => setTimeout(r, 50));
    return { было: !!d, освобождён: !!d && d.dead && PRS_VIEW.deck === null };
  });
  ok('закрыли окно — документ освобождён сразу', K5.было && K5.освобождён, K5);

  const K6 = await page.evaluate(async () => {
    const keep = window.__pdf; window.__pdf = btoa('not a pdf file');
    PRS_VIEW.cache = {}; PRS_VIEW.parts = {}; PRS_VIEW.cl = null; renderClBoard();
    for (let i = 0; i < 60 && !document.querySelector('#content-cl .prs-frame, #content-cl .prs-note a'); i++) await new Promise(r => setTimeout(r, 100));
    const r = { рамка: !!document.querySelector('#content-cl .prs-frame'), текст: document.getElementById('content-cl').textContent.trim().slice(0, 80) };
    window.__pdf = keep; PRS_VIEW.cache = {}; PRS_VIEW.parts = {};
    return r;
  });
  ok('pdf.js не открыл файл — он всё равно показан рамкой браузера', K6.рамка, K6);

  /* Телефон: отдельная страница узкой ширины. */
  const ph = await b.newPage({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true });
  const perr = []; ph.on('pageerror', e => perr.push(String(e).slice(0, 200)));
  await ph.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await ph.waitForTimeout(1300);
  const PH = await ph.evaluate(async ({ FAKE_SRC, b64, strat }) => {
    eval('(' + FAKE_SRC + ')')({}); window.__pdf = b64;
    document.getElementById('page-login').classList.add('hidden');
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('app-cl').classList.add('on');
    window.CLP = { id: 'p1', name: 'APOLO', reports: [], documents: [], approvals: [], cl_hidden: [], board: null, views: { strategy: 'pdf', smm: 'pdf' },
      presentations: strat.concat([{ id: 'm1', section: 'smm', title: 'SMM', period: '2026-11-01', storage_path: 'AG/p1/smm/1.pdf' }]) };
    clNav('board');
    for (let i = 0; i < 60 && !document.querySelector('#content-cl .prs-cv'); i++) await new Promise(r => setTimeout(r, 100));
    /* Выбор файла — это сам select или кнопка, которой кабинет его заменяет. */
    const ctl = [...document.querySelectorAll('#content-cl .prs-dl select, #content-cl .prs-dl .ddx-btn')].map(e => e.getBoundingClientRect()).find(r => r.width > 100 && r.height > 20);
    const r = { слайд: !!document.querySelector('#content-cl .prs-cv'), выбор: !!ctl };
    prsClOpen('m1');
    for (let i = 0; i < 60 && !document.querySelector('.prs-viewer .prs-cv'); i++) await new Promise(res => setTimeout(res, 100));
    /* окно въезжает анимацией — меряем, когда она закончилась */
    let m = null; for (let i = 0; i < 30; i++) { m = document.querySelector('.prs-viewer').getBoundingClientRect(); if (Math.round(m.top) === 0) break; await new Promise(res => setTimeout(res, 50)); }
    r.окно = Math.round(m.height); r.экран = window.innerHeight; r.сверху = Math.round(m.top);
    /* pdf.js не справился — на телефоне кнопка, а не пустая рамка. */
    pd2Close(); window.__pdf = btoa('not a pdf'); PRS_VIEW.cache = {}; PRS_VIEW.parts = {}; PRS_VIEW.cl = null; renderClBoard();
    for (let i = 0; i < 60 && !document.querySelector('#content-cl .prs-note a, #content-cl .prs-frame'); i++) await new Promise(res => setTimeout(res, 100));
    r.кнопка = !!document.querySelector('#content-cl .prs-note a[href^="blob:"]'); r.рамка = !!document.querySelector('#content-cl .prs-frame');
    return r;
  }, { FAKE_SRC: FAKE.toString(), b64: PDF5, strat: strat });
  ok('на телефоне слайд нарисован', PH.слайд, PH);
  ok('на телефоне выбор файла виден и им можно пользоваться', PH.выбор, PH);
  ok('на телефоне окно просмотра — во весь экран', PH.окно === PH.экран && PH.сверху === 0, PH);
  ok('на телефоне при сбое pdf.js — кнопка «Открыть PDF», а не пустая рамка', PH.кнопка && !PH.рамка, PH);
  ok('на телефоне без ошибок на странице', perr.length === 0, perr);
  await ph.close();

  await CLIENT({ views: {}, board: { board_id: 'uXjVBOARD', name: 'Доска', client_visible: true } });
  const G2 = await page.evaluate(async () => { clNav('board'); await new Promise(r => setTimeout(r, 80));
    const h = document.getElementById('content-cl'); return { miro: !!h.querySelector('iframe[src*="miro.com/app/live-embed/uXjVBOARD"]'), pdf: !!h.querySelector('.prs-deck, .prs-frame') }; });
  ok('в режиме доски у клиента всё как раньше', G2.miro && !G2.pdf, G2);

  console.log('\n[H] кабинет клиента: отчёты');
  const smm = PRS.filter(x => x.section === 'smm');
  await CLIENT({ views: { smm: 'pdf' }, presentations: smm, reports: [{ id: 'r1', kind: 'FB', title: 'Ads ноябрь', payload: {}, published_at: '2026-12-01T10:00:00Z' }] });
  const H = await page.evaluate(() => { clNav('reports'); const h = document.getElementById('content-cl');
    const perf = h.querySelectorAll('.crep:not(.prs-crep)').length; prsClSmmTab('pdf');
    return { вкладки: [...h.querySelectorAll('.prs-smmsw button')].map(e => e.textContent.replace(/\s+/g, ' ').trim()), группы: [...h.querySelectorAll('.rep-group-h')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
      pdf: h.querySelectorAll('.prs-crep').length, perf,
      месяц: [...h.querySelectorAll('.prs-crep .crep-per')].map(e => e.textContent.trim()) }; });
  ok('есть и отчёт платформы, и PDF — переключатель, без групп по видам', H.группы.length === 0 && H.вкладки.join('|') === 'Отчёты платформы 1|PDF 2' && H.pdf === 2, H);
  ok('у каждого PDF подписан месяц', JSON.stringify(H.месяц) === '["Ноябрь 2026","Ноябрь 2026"]', H.месяц);
  ok('отчёт платформы на месте', H.perf === 1, H.perf);
  const Hm = await page.evaluate(async () => { clNav('overview'); await new Promise(r => setTimeout(r, 60));
    return [...document.querySelectorAll('#content-cl .cl-rep-row')].map(e => e.textContent.replace(/\s+/g, ' ').trim()); });
  ok('на главной в режиме «PDF» — Ads-отчёт и оба PDF: 3 строки', Hm.length === 3 && Hm.some(t => /Ads ноябрь/.test(t)) && Hm.filter(t => /SMM ноябрь, часть/.test(t)).length === 2, Hm);
  const Hn = await page.evaluate(() => { renderClShell(); return (document.querySelector('#app-cl .nav-i[data-cm="reports"] .ct') || {}).textContent; });
  ok('в меню отчётов то же число, что на странице: 3', Hn === '3', Hn);

  await CLIENT({ views: { smm: 'pdf' }, presentations: smm.slice(0, 1), reports: [] });
  const H2 = await page.evaluate(() => { clNav('reports'); const h = document.getElementById('content-cl');
    return { пусто: /скоро будут здесь/.test(h.textContent), pdf: h.querySelectorAll('.prs-crep').length }; });
  ok('одного PDF хватает, чтобы раздел не был пустым', !H2.пусто && H2.pdf === 1, H2);

  const H3 = await page.evaluate(async () => {
    window.__log = [];
    document.querySelector('#content-cl .prs-crep').click();
    await new Promise(r => setTimeout(r, 100));
    const s = window.__log.find(l => l.op === 'sign');
    for (let i = 0; i < 60 && !document.querySelector('.prs-viewer .prs-cv'); i++) await new Promise(r => setTimeout(r, 100));
    return { path: s && s.path, рамка: !!document.querySelector('.prs-viewer .prs-cv') };
  });
  ok('клик по карточке открывает PDF', H3.path === 'AG/p1/smm/1.pdf' && H3.рамка, H3);
  await page.evaluate(() => { if (typeof pd2Close === 'function') pd2Close(); });

  console.log('\n[H4] кабинет клиента: «Отчёты платформы и PDF»');
  const SMM_R = { id: 'rs1', kind: 'SMM', title: 'SMM · Декабрь 2026', published_at: '2026-12-10T01:00:00Z',
    payload: { period: 'Декабрь 2026', metrics: { reels_reach: 300000, reels_views: 600000, posts_reach: 53087, posts_views: 139481, er: 10.1, subscribers_current: 20200 } } };
  const FB_R = { id: 'r1', kind: 'FB', title: 'Ads ноябрь', payload: {}, published_at: '2026-12-01T10:00:00Z' };
  const BOTH = (k) => page.evaluate(async (k) => {
    if (k === 'reset') { try { localStorage.removeItem('prs-cl-smm:p1'); } catch (_) {} PRS_VIEW.clSmm = {}; }
    clNav('reports'); await new Promise(r => setTimeout(r, 60));
    const h = document.getElementById('content-cl'), pan = h.querySelector('#prs-smm-panel');
    return { kpi: /Ключевые показатели · последний отчёт/.test(h.textContent),
      вкладки: [...h.querySelectorAll('.prs-smmsw button')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
      on: (h.querySelector('.prs-smmsw button.on') || {}).textContent || '', sel: (h.querySelector('.prs-smmsw button[aria-selected="true"]') || {}).id || '',
      вПанели: pan ? { отчёты: pan.querySelectorAll('.crep:not(.prs-crep)').length, pdf: pan.querySelectorAll('.prs-crep').length, smmT: /Отчёт · Декабрь 2026/.test(pan.textContent) } : null,
      perf: [...h.querySelectorAll('.crep:not(.prs-crep)')].filter(e => /Ads ноябрь/.test(e.textContent)).length,
      шапка: [...h.querySelectorAll('.rep-group-h')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
      pdfВсего: h.querySelectorAll('.prs-crep').length, smmВсего: [...h.querySelectorAll('.crep:not(.prs-crep)')].filter(e => /Отчёт · Декабрь/.test(e.textContent)).length };
  }, k);
  await CLIENT({ views: { smm: 'both' }, presentations: smm, reports: [SMM_R, FB_R] });
  const SB1 = await BOTH('reset');
  ok('полосы «Ключевые показатели» в разделе нет — только сами отчёты (просьба владельца 28.12.2026)', !SB1.kpi, SB1);
  ok('переключатель «Отчёты платформы | PDF» с числом каждого', JSON.stringify(SB1.вкладки) === '["Отчёты платформы 2","PDF 2"]', SB1.вкладки);
  ok('первыми открыты отчёты платформы', /^Отчёты платформы/.test(SB1.on) && SB1.sel === 'prs-smm-t-report' && SB1.вПанели.отчёты === 2 && SB1.вПанели.pdf === 0 && SB1.вПанели.smmT, SB1);
  ok('групп «SMM» и «Performance» нет — только переключатель', SB1.шапка.length === 0, SB1.шапка);
  ok('все отчёты платформы вместе, вида никто не делит', SB1.perf === 1, SB1);
  await page.evaluate(() => document.querySelector('#content-cl .prs-smmsw button[data-k="pdf"]').click());
  await page.waitForTimeout(80);
  const SB2 = await BOTH();
  ok('«PDF» показывает оба PDF-отчёта, отчёт платформы скрыт', /^PDF/.test(SB2.on) && SB2.вПанели.pdf === 2 && SB2.вПанели.отчёты === 0 && SB2.sel === 'prs-smm-t-pdf', SB2);
  ok('и на PDF её нет', !SB2.kpi, SB2);
  await page.evaluate(() => { PRS_VIEW.clSmm = {}; clNav('overview'); });
  const SB3 = await BOTH();
  ok('выбор клиента запоминается', /^PDF/.test(SB3.on), SB3.on);
  const SB4 = await page.evaluate(async () => { clNav('overview'); await new Promise(r => setTimeout(r, 60));
    const rows = [...document.querySelectorAll('#content-cl .cl-rep-row')].map(e => e.textContent.replace(/\s+/g, ' ').trim());
    renderClShell(); return { rows, меню: (document.querySelector('#app-cl .nav-i[data-cm="reports"] .ct') || {}).textContent }; });
  ok('на главной — и отчёты платформы, и PDF', SB4.rows.length === 4 && SB4.rows.some(t => /Отчёт · Декабрь 2026/.test(t)) && SB4.rows.filter(t => /SMM ноябрь, часть/.test(t)).length === 2, SB4.rows);
  ok('в меню отчётов — 4', SB4.меню === '4', SB4.меню);
  await CLIENT({ views: { smm: 'both' }, presentations: [], reports: [SMM_R] });
  const SB5 = await BOTH('reset');
  ok('PDF ни одного — просто отчёты платформы, без переключателя', SB5.вкладки.length === 0 && SB5.smmВсего === 1, SB5);
  await CLIENT({ views: { smm: 'both' }, presentations: smm, reports: [] });
  const SB6 = await BOTH('reset');
  ok('отчётов платформы нет — просто PDF, без переключателя', SB6.вкладки.length === 0 && SB6.pdfВсего === 2, SB6);
  await CLIENT({ views: { smm: 'report' }, presentations: smm, reports: [SMM_R] });
  const SB7 = await BOTH('reset');
  ok('в режиме «Отчёты платформы» PDF клиенту не показываются', SB7.вкладки.length === 0 && SB7.pdfВсего === 0 && SB7.smmВсего === 1, SB7);

  console.log('\n[I] загрузка кабинета клиента');
  /* Сам загрузчик живёт в модуле со своим клиентом базы — снаружи до него не
     дотянуться. Поэтому разбор ответов проверяем функцией, а запросы — по коду. */
  const I = await page.evaluate(() => ({
    обычный: prsClFrom({ data: [{ id: 's1', section: 'strategy' }], error: null }, { data: { client_views: { strategy: 'pdf' } }, error: null }),
    безМиграции: prsClFrom({ data: null, error: { message: 'relation "project_presentations" does not exist' } }, { data: null, error: { message: 'column client_projects.client_views does not exist' } }),
    мусор: prsClFrom(null, { data: { client_views: ['pdf'] }, error: null }),
  }));
  ok('кабинет узнаёт режим показа', I.обычный.views.strategy === 'pdf' && I.обычный.presentations.length === 1, I.обычный);
  ok('без раздела в базе кабинет живёт как раньше: режим пустой, файлов нет', JSON.stringify(I.безМиграции) === '{"presentations":[],"views":{}}', I.безМиграции);
  ok('режим не объектом не принимается за режим', JSON.stringify(I.мусор.views) === '{}', I.мусор);
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  const loader = src.slice(src.indexOf('window.tLoadClient = async'), src.indexOf('window.CLP = { id:pid'));
  ok('загрузчик спрашивает презентации своего проекта', /from\('project_presentations'\)[^\n]*\.eq\('project_id', pid\)/.test(loader));
  ok('режим — отдельным запросом, а не в общем списке колонок проекта', /from\('client_projects'\)\.select\('client_views'\)/.test(loader)
    && !/select\('id,name[^']*client_views/.test(loader));
  ok('и каждый из них обёрнут: ошибка не роняет кабинет', /_safe\(SB\.from\('project_presentations'\)/.test(loader) && /_safe\(SB\.from\('client_projects'\)\.select\('client_views'\)/.test(loader));

  /* Два переключателя в шапке вкладки — разные вещи: слева «что смотрю я», справа «что видит клиент».
     Было: выбор справа перещёлкивал и левый (агентство смотрело доску — выбрали клиенту PDF — экран сам ушёл на PDF,
     бегунок левого переключателя ехал). Стало: каждый двигается только от своей кнопки. */
  console.log('\n[T] переключатели независимы');
  /* Смотрим то, что видит человек: положение левого бегунка на каждом кадре (вычисленный transform), пока
     правый переключатель сохраняет режим и раздел перерисовывается. Должно быть одно значение на всём окне. */
  const SW = async (tab, left, right, hide) => {
    await AGENCY(page, { clv: {}, boardVisible: true, tab });
    return page.evaluate(async ({ tab, left, right, hide }) => {
      const sec = tab === 'smm' ? 'smm' : 'strategy';
      if (hide) { (PROJECTS[0]._prs || []).forEach(x => { if (x.section === sec) x.client_visible = false; }); renderPd(); }
      if (!document.querySelector('#pd-body .prs-sub button[data-k="' + left + '"].on')) document.querySelector('#pd-body .prs-sub button[data-k="' + left + '"]').click();
      await new Promise(r => setTimeout(r, 700));
      const x = () => { const t = document.querySelector('#pd-body .prs-sub .segm-thumb'); return t ? Math.round(new DOMMatrix(getComputedStyle(t).transform).m41) : null; };
      const on = () => [...document.querySelectorAll('#pd-body .prs-sub button.on')].map(e => e.dataset.k).join();
      const x0 = x(), seen = new Set([x0]);
      document.querySelector('#pd-body .prs-cl button[data-k="' + right + '"]').click();
      const t0 = performance.now();
      while (performance.now() - t0 < 700) { await new Promise(r => requestAnimationFrame(r)); seen.add(x()); }
      return { x0, frames: [...seen], on: on(), cl: [...document.querySelectorAll('#pd-body .prs-cl button.on')].map(e => e.dataset.k).join(), toast: (window.__toasts || []).join(' | ') };
    }, { tab, left, right, hide: !!hide });
  };
  let T = await SW('board', 'miro', 'pdf');
  ok('«Стратегия»: смотрю доску, клиенту выбрал PDF — у меня по-прежнему доска, левый бегунок не шелохнулся', T.cl === 'pdf' && T.on === 'miro' && T.frames.length === 1, T);
  T = await SW('board', 'pdf', 'pdf');
  ok('«Стратегия»: смотрю PDF, клиенту выбрал PDF — левый бегунок стоит на месте все кадры', T.cl === 'pdf' && T.on === 'pdf' && T.frames.length === 1, T);
  T = await SW('board', 'pdf', 'both');
  ok('«Стратегия»: смотрю PDF, клиенту — «Доску и PDF» — левый бегунок стоит', T.cl === 'both' && T.on === 'pdf' && T.frames.length === 1, T);
  T = await SW('board', 'pdf', 'none');
  ok('«Стратегия»: смотрю PDF, клиенту — «Ничего» — левый бегунок стоит', T.cl === 'none' && T.on === 'pdf' && T.frames.length === 1, T);
  T = await SW('smm', 'report', 'pdf');
  ok('«SMM отчёт»: смотрю отчёты платформы, клиенту выбрал PDF — у меня по-прежнему отчёты, бегунок стоит', T.cl === 'pdf' && T.on === 'report' && T.frames.length === 1, T);
  T = await SW('smm', 'pdf', 'pdf');
  ok('«SMM отчёт»: смотрю PDF-отчёты, клиенту выбрал PDF — бегунок стоит', T.cl === 'pdf' && T.on === 'pdf' && T.frames.length === 1, T);
  T = await SW('smm', 'report', 'pdf', true);
  ok('клиенту выбрали PDF, а файлов «Клиенту» нет — подсказка говорит, где их отметить («PDF-отчёты»), вид не перещёлкнут',
    /«PDF-отчёты»/.test(T.toast) && /отметьте/.test(T.toast) && T.on === 'report' && T.frames.length === 1, T);

  ok('ни одна разметка из названий не исполнилась', await page.evaluate(() => !window.__xss));
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  process.exit(fail ? 1 : 0);
})();
