/* probe_tgbuttons — у каждого уведомления бота своя кнопка, и она открывает то самое место.
   [A] карта «уведомление → название → место» (supabase/functions/_shared/open.mjs) и ссылка для групп;
   [B] телефон внутри Telegram: сотрудник попадает к делу, минуя «Сегодня» и другие экраны;
   [C] то же у клиента: раздел, отчёт, бриф, второй проект, закрытый раздел; кнопка из группы — t.me/<бот>?startapp=…
   База — заглушка; права на данные проверяет настоящая база, кнопка доступа не даёт. */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const ID = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), P = ID(1), P2 = ID(2), T = ID(3), S = ID(4), R = ID(5), A = ID(6), B = ID(7), AG = ID(8);
(async () => {
  console.log('[A] карта кнопок');
  const FN = path.join(__dirname, '..', 'supabase', 'functions'), M = await import(pathToFileURL(path.join(FN, '_shared', 'open.mjs')).href);
  const at = pl => pl && pl.text + ' → ' + M.link(pl.to).replace('https://detroyd.com/', '').replace(P, 'P').replace(T, 'T').replace(S, 'S').replace(R, 'R').replace(A, 'A').replace(B, 'B');
  const t = { task_id: T, project_id: P }, is = (n, got, want) => ok(n + ': ' + want, at(got) === want, at(got));
  is('новая задача', M.staffPlace('new_task', {}, t), 'Открыть задачу → ?p=P&task=T');
  is('дело агентства', M.staffPlace('new_task', {}, { task_id: T, project_id: null }), 'Открыть задачу → ?op=T');
  is('просят проверить', M.staffPlace('review_request', {}, t), 'Проверить работу → ?p=P&task=T&t=mat');
  is('проверили, вернули', M.staffPlace('review_verdict', { status: 'changes' }, t), 'Доработать задачу → ?p=P&task=T');
  is('проверили, приняли', M.staffPlace('review_verdict', { status: 'approved' }, t), 'Посмотреть задачу → ?p=P&task=T');
  is('клиент просит правки', M.staffPlace('client_decision', { status: 'changes' }, t), 'Открыть правки клиента → ?p=P&task=T&t=mat');
  is('клиент ответил по плану', M.staffPlace('client_decision', { status: 'approved', entity: 'content_plan', sheet_id: 'cab12' }, { project_id: P }), 'Открыть контент-план → ?p=P&t=content&sh=cab12');
  is('срок этапа', M.staffPlace('deadline_reminder', {}, { stage_id: S, project_id: P }), 'Открыть этап → ?p=P&t=stages&st=S');
  is('задача чужого агентства или удалена', M.staffPlace('new_task', { task_id: T }, null), 'Открыть кабинет → ');
  is('съёмка', M.bookingPlace('shoot', B), 'Открыть съёмку → ?section=schedule&b=B');
  is('утренняя сводка', M.plannerPlace({ kind: 'digest' }), 'Открыть Планёрку → ?section=planner');
  is('план на день', M.plannerPlace({ kind: 'brief', data: { kind: 'plan', who: 'me' } }), 'Открыть план на день → ?section=day');
  is('загрузка в личку', M.plannerPlace({ kind: 'brief', data: { kind: 'load' } }), 'Открыть загрузку команды → ?section=team');
  is('рабочая группа, сделано за неделю', M.teamPlace('done'), 'Открыть статистику → ?section=stats');
  const pr = { id: P, client_id: ID(9), cl_hidden: [] }, cl = (e, d, x) => M.clientPlace(e, d || {}, Object.assign({}, pr, x));
  is('клиенту: этап начат', cl('stage_start', { stage_id: S }), 'Посмотреть этап → ?p=P&t=stages&st=S');
  is('клиенту: бриф', cl('brief_ready', { brief_id: 'b1x' }), 'Заполнить бриф → ?p=P&t=brief&br=b1x');
  is('клиенту: контент-план', cl('content_ready', { sheet_id: 'cab12' }), 'Посмотреть и согласовать → ?p=P&t=content&sh=cab12');
  is('клиенту: отчёт', cl('report_published', { report_id: R }), 'Открыть отчёт → ?p=P&t=reports&r=R');
  is('клиенту: материалы', cl('task_review', { approval_id: A }), 'Посмотреть материалы → ?p=P&ap=A');
  is('клиенту: проект завершён', cl('project_done'), 'Открыть итоги проекта → ?p=P&t=overview');
  is('клиенту: раздел закрыт — просто кабинет', cl('report_published', { report_id: R }, { cl_hidden: ['reports'] }), 'Открыть кабинет → ?p=P');
  ok('у клиента нет входа — кнопки нет', cl('report_published', {}, { client_id: null }) === null && M.withBtn(null, null) === undefined);
  ok('мусор в номерах в адрес не попадает', at(cl('content_ready', { sheet_id: 'a&x=1__p-2' })) === 'Посмотреть и согласовать → ?p=P&t=content' && at(M.staffPlace('new_task', {}, { task_id: '1;2', project_id: P })) === 'Открыть проект → ?p=P');
  const kb = M.withBtn({ inline_keyboard: [[{ text: '✓ Согласовать' }]] }, M.groupBtn(cl('task_review', { approval_id: A }), 'my_test_bot'));
  ok('решения первыми, «Посмотреть материалы» — ниже', kb.inline_keyboard.length === 2 && kb.inline_keyboard[1][0].text === 'Посмотреть материалы', kb);
  const g = M.groupBtn(cl('report_published', { report_id: R }), 'my_test_bot'), sp = g.url.split('startapp=')[1];
  ok('в группе — ссылка t.me с startapp (web_app там запрещён), знаки только разрешённые, не длиннее 512', !g.web_app && /^https:\/\/t\.me\/my_test_bot\?startapp=/.test(g.url) && /^[\w-]{1,512}$/.test(sp), g);
  ok('приложения у бота ещё нет — обычная ссылка на то же место', M.groupBtn(cl('report_published', { report_id: R }), '').url === M.link({ p: P, t: 'reports', r: R }));
  let n = 0; const me = r => async () => { n++; return r; };
  const m1 = await M.mainApp(me({ ok: true, result: { username: 'my_test_bot', has_main_web_app: true } }), 1e6), m2 = await M.mainApp(me({}), 1e6 + 5e5), m3 = await M.mainApp(me({ ok: true, result: { username: 'my_test_bot', has_main_web_app: false } }), 1e6 + 7e5), m4 = await M.mainApp(async () => { throw new Error('сеть'); }, 1e6 + 2e6);
  ok('бота спрашиваем раз в 10 минут; приложение выключили или сбой — обычная ссылка', m1 === 'my_test_bot' && m2 === 'my_test_bot' && n === 2 && m3 === '' && m4 === '', [m1, m2, m3, m4, n]);
  const src = f => fs.readFileSync(path.join(FN, f), 'utf8');
  ok('все отправители берут кнопки из одной карты', ['tg-staff/index.ts', 'tg-send/index.ts', 'tg-team/index.ts', 'tg-cron/index.ts', 'tg-planner/card.mjs', 'booking-notify/index.ts'].every(f => /from "\.\.\/_shared\/open\.mjs"/.test(src(f))));

  const b = await chromium.launch(), errs = [], DB = {}, W = {};
  const U = { id: 'u1', email: 'o@t', aud: 'authenticated', role: 'authenticated' }, b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const ses = { access_token: [b64({ alg: 'HS256' }), b64({ sub: 'u1', exp: 4102444800, role: 'authenticated' }), 's'].join('.'), token_type: 'bearer', expires_in: 9e6, expires_at: 4102444800, refresh_token: 'r', user: U };
  const open = async (q, bridge = true) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tashkent' });
    await ctx.route('**/*.supabase.co/**', async rt => { const r = rt.request(), u = new URL(r.url()), J = x => rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(x) });
      if (r.method() === 'OPTIONS') return J({});
      if (u.pathname.startsWith('/auth/v1/')) return J(u.pathname.endsWith('/user') ? U : ses);
      if (u.pathname.endsWith('/rpc/planner_board_ensure')) return J(DB.planner_board_columns || []);   /* колонки доски отдаёт функция базы */
      const m = /\/rest\/v1\/(\w+)$/.exec(u.pathname), one = (r.headers().accept || '').includes('object'); if (!m) return J(one ? {} : []);
      const rows = (DB[m[1]] || []).filter(x => [...u.searchParams].every(([k, v]) => !/^eq\./.test(v) || x[k] === undefined || String(x[k]) === v.slice(3))); return J(one ? rows[0] || null : /^gt\./.test(u.searchParams.get('id') || '') ? [] : rows); });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.addInitScript(([s, br]) => { localStorage.setItem('sb-frotqycnpnrsgncdylbq-auth-token', s); if (br) { localStorage.setItem('tgx_uid', '777:u1:0'); window.TelegramWebviewProxy = { postEvent() {} }; }
      window.__seen = []; let last = ''; setInterval(() => { try { const l = document.getElementById('bootld'); if (l && l.classList.contains('on') && !l.classList.contains('out')) return; const cl = document.getElementById('app-cl').classList.contains('on'), ag = document.getElementById('app-ag').classList.contains('on'); if (!cl && !ag) return;
        const w = cl ? 'кл:' + window.CL_M : (mbOn() ? 'сегодня' : _agCurModule()) + (document.querySelector('#ov-proj.on') ? '/' + pdTabCur : ''); if (w !== last) __seen.push(last = w); } catch (_) {} }, 16); }, [JSON.stringify(ses), bridge]);
    const frag = bridge ? '#tgWebAppData=' + encodeURIComponent('user=' + encodeURIComponent('{"id":777,"first_name":"Нур-Ислам"}') + '&auth_date=1&hash=00') + '&tgWebAppVersion=8.0&tgWebAppPlatform=ios' : '';
    await p.goto('http://127.0.0.1:8897/index.html' + q + frag, { waitUntil: 'domcontentloaded' });
    /* с 29.12.2026 адрес идёт за экраном: ждём, что исходной ссылки в нём больше нет */ await p.waitForFunction(q => window.__seen.length && location.search !== q, q, { timeout: 12000 }).catch(() => {}); await p.waitForTimeout(700); return p; };
  const look = async (q, f, br) => { const p = await open(q, br), r = await p.evaluate(f).catch(e => ({ err: String(e).slice(0, 200) })), seen = await p.evaluate(() => __seen.slice()); await p.context().close(); return Object.assign({ seen: seen.join(' > ') }, r); };

  console.log('[B] сотрудник, телефон, Telegram');
  Object.assign(DB, { profiles: [{ id: 'u1', role: 'agency_owner', agency_id: AG, full_name: 'Нур-Ислам', permissions: {} }], agencies: [{ id: AG, name: 'DeTroyd Smart', slug: 'dt', status: 'active' }],
    projects: [{ id: P, agency_id: AG, name: 'DeTroyd Smart', status: 'active', created_at: '2026-12-01' }],
    planner_board_columns: [{ id: ID(20), agency_id: AG, name: 'В работе', status: 'active', idx: 0 }],
    project_tasks: [{ id: T, project_id: P, title: 'Ролик к празднику', status: 'active', board_column_id: ID(20), assignees: ['u1'], assignee_id: 'u1', subtasks: [], attachments: [{ type: 'link', url: 'https://drive.google.com/x', name: 'Черновик' }], created_at: '2026-12-20', projects: { name: 'DeTroyd Smart' } }],
    project_stages: [{ id: S, project_id: P, name: 'Съёмка', status: 'active', idx: 0 }] });
  let r = await look('?p=' + P + '&task=' + T, async () => { const C = () => document.querySelector('#content-ag .op-card.dl-hl'), c = C(), b = c && c.getBoundingClientRect(), o = { card: c ? c.dataset.tid : '', vis: !!b && b.top >= 0 && b.bottom <= innerHeight, win: !!document.querySelector('#ov-pd2.on'), q: location.search, chip: (document.querySelector('.mb-chip.on') || {}).textContent || '' };
    opPaint(); o.keep = !!C(); document.dispatchEvent(new Event('pointerdown')); await new Promise(r => setTimeout(r, 250)); o.off = !C(); if (o.card) document.querySelector('#content-ag .op-card[data-tid="' + o.card + '"]').click(); await new Promise(r => setTimeout(r, 300)); o.tap = (document.querySelector('#ov-pd2.on #op-tw-title') || {}).value || ''; return o; });
  ok('«Открыть задачу» — сама карточка в своей колонке, на экране и подсвечена; окна правки нет, адрес чист', r.card === T && r.vis && !r.win && (r.q === '' || r.q === '?section=planner') && /В работе/.test(r.chip), r);
  ok('доску перерисовали — подсветка на месте; коснулись экрана — погасла; нажали на карточку — окно задачи', r.keep && r.off && r.tap === 'Ролик к празднику', r);
  ok('до неё не мелькнули ни «Сегодня», ни другой раздел', r.seen === 'planner', r.seen);
  r = await look('?p=' + P + '&task=' + T + '&t=mat', () => ({ win: (document.querySelector('#ov-pd2.on .pkmat') || {}).innerText || '' }));
  ok('«Проверить работу» — файлы задачи', /Ролик к празднику/.test(r.win) && /Черновик/.test(r.win), r);
  r = await look('?p=' + P + '&t=stages&st=' + S, () => ({ hl: !!document.querySelector('.pd-st[data-stid].dl-hl') }));
  ok('«Открыть этап» — вкладка этапов, этап подсвечен', r.hl && /stages$/.test(r.seen), r);
  r = await look('?section=day', () => ({ mb: mbOn() })); ok('«Открыть план на день» — экран «Сегодня»', r.mb, r);
  r = await look('?section=team', () => ({ t: teamTab, m: _agCurModule() })); ok('«Открыть загрузку команды» — Команда, «Нагрузка»', r.m === 'team' && r.t === 'workload' && r.seen === 'team', r);
  r = await look('?p=' + ID(99) + '&t=stages', () => ({ t: document.body.innerText })); ok('проекта больше нет — так и сказано', /Проект из ссылки не найден/.test(r.t));
  r = await look('', () => ({ mb: mbOn() })); ok('без кнопки всё как прежде: первым — «Сегодня»', r.mb, r);

  console.log('[C] клиент');
  for (const k in DB) delete DB[k];
  const brief = { v: 2, briefs: ['b1x', 'b2x'].map((id, i) => ({ id, name: 'Бриф ' + (i + 1), visible: true, fields: [{ id: 'f' + i, type: 'short', label: 'Вопрос ' + (i + 1) }] })) };
  Object.assign(DB, { profiles: [{ id: 'u1', role: 'client', agency_id: AG, full_name: 'Мираншах' }], agencies: [{ id: AG, name: 'DeTroyd Smart', slug: 'dt', status: 'active' }],
    client_projects: [{ id: P2, name: 'DTR SYSTEM', client_id: 'u1', status: 'active', cl_hidden: ['documents'], created_at: '2026-01-01' }, { id: P, name: 'DeTroyd Smart', client_id: 'u1', status: 'active', cl_hidden: ['documents'], created_at: '2026-02-01' }],
    project_stages: [{ id: S, project_id: P, name: 'Съёмка', status: 'active', idx: 0 }, { id: ID(11), project_id: P2, name: 'Другой', status: 'active', idx: 0 }],
    reports: [{ id: R, project_id: P, kind: 'SMM', title: 'Отчёт за ноябрь', payload: {}, published_at: '2026-12-01T10:00:00Z' }],
    project_briefs: [{ project_id: P, fields: brief, answers: {} }],
    content_shares: [{ project_id: P, sheet_id: 'cab11', name: 'Октябрь', data: { cols: [], rows: [] }, shared_at: '2026-10-01' }, { project_id: P, sheet_id: 'cab12', name: 'Ноябрь', data: { cols: [], rows: [] }, shared_at: '2026-11-01' }],
    task_approvals: [{ id: A, project_id: P, title: 'Макет', status: 'pending', items: [], sent_at: '2026-12-20T10:00:00Z' }] });
  r = await look('?p=' + P + '&t=stages&st=' + S, () => ({ p: CLP.name, hl: !!document.querySelector('.cls-row.clap-hl') }));
  ok('«Посмотреть этап» — раздел этапов нужного проекта (их два), этап подсвечен', r.p === 'DeTroyd Smart' && r.hl && r.seen === 'кл:stages', r);
  r = await look('?tgWebAppStartParam=' + M.startParam({ p: P, t: 'reports', r: R }), () => ({ m: CL_M, q: location.search, t: document.body.innerText.includes('Отчёт за ноябрь'), win: [...document.querySelectorAll('.ov.on')].map(x => x.id) }));
  ok('кнопка из группы (startapp): «Открыть отчёт» — раздел и сам отчёт', r.m === 'reports' && r.q === '' && r.t && r.win.length > 0 && r.seen === 'кл:reports', r);
  r = await look('?p=' + P + '&t=brief&br=b2x', () => ({ m: CL_M, t: (document.getElementById('cl-pass-host') || {}).innerText || '' }));
  ok('«Заполнить бриф» — анкета, тот самый бриф', r.m === 'passport' && /Вопрос 2/.test(r.t) && !/Вопрос 1/.test(r.t), r);
  r = await look('?p=' + P + '&t=content&sh=cab11', () => ({ m: CL_M, sh: (CL_CP.cur || {}).sheet_id })); ok('«Посмотреть и согласовать» — тот лист плана', r.m === 'content' && r.sh === 'cab11', r);
  r = await look('?p=' + P + '&ap=' + A, () => ({ hl: !!document.querySelector('.clap-hl') })); ok('«Посмотреть материалы» — сам материал', r.hl, r);
  r = await look('?p=' + P + '&t=docs', () => ({ m: CL_M, t: document.body.innerText })); ok('раздел закрыт агентством — главная и объяснение', r.m === 'overview' && /сейчас закрыт/.test(r.t), r.m);
  r = await look('?p=' + P + '&t=reports&r=' + R, () => ({ m: CL_M }), false); ok('та же ссылка в обычном браузере', r.m === 'reports', r);
  ok('ошибок страницы нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
