/* probe_provision — кто может заводить сотрудников и проекты (функции provision-member и provision-client).

   Функции ходят в базу служебным ключом, правила базы их не останавливают — права проверяют они сами
   (supabase/functions/provision-{client,member}/rights.mjs, чистые функции). Модель — как в базе (can_edit):
     владелец и суперадмин — всё; сотрудник — только с правом «править» нужного раздела; клиент и уволенный — ничего.
   До 2026-12-13 обе функции пускали любого сотрудника агентства: без права на команду можно было завести себе
   второй вход с любыми правами, а к любому проекту — привязать нового клиента, отвязав прежнего.
   Ожидания (на бумаге):
     заводить сотрудников (team): владелец, суперадмин, сотрудник с team.edit — да; с team.view, без прав,
       с projects.edit, директор без team.edit, клиент, уволенный владелец, сотрудник без агентства — нет;
     заводить проекты (projects): владелец, суперадмин, сотрудник с projects.edit — да; без него, клиент — нет;
     создатель — в команду проекта: только сотрудник с областью «свои проекты» (не директор);
     привязать клиента к проекту: своё агентство, клиента нет, проект виден (область «все» или в команде) — да;
       чужое агентство, клиент уже есть, «свои проекты» не из команды, без права на проекты — нет.
   Кабинет (живьём, дверь наружу — клиент Supabase кабинета): созданный проект ищется по номеру из ответа функции
   (два проекта «Дубль» — правится новый np2), команда сохраняется upsert'ом с пропуском повторов; отказ функции
   заведения сотрудника — так и сказано, «Сотрудник создан» не показывается и чужой профиль не трогается; успех —
   директорская отметка ставится по номеру нового профиля (nm1), а не по логину; мастер нового проекта не
   открывается PM без права править проекты.
   Технические условия (не утверждения о продукте): файл правил одинаков в обеих функциях, исходники разбираются. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const fn = (...p) => path.join(__dirname, '..', 'supabase', 'functions', ...p);
const rd = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';

(async () => {
  const R = await import(pathToFileURL(fn('provision-member', 'rights.mjs')).href);
  const AG = 'ag1';
  const owner = { id: 'o', role: 'agency_owner', agency_id: AG, permissions: {} };
  const sup = { id: 's', role: 'superadmin', agency_id: null, permissions: {} };
  const teamEd = { id: 't', role: 'member', agency_id: AG, permissions: { team: { view: true, edit: true } } };
  const teamView = { id: 'tv', role: 'member', agency_id: AG, permissions: { team: { view: true } } };
  const projEd = { id: 'pe', role: 'member', agency_id: AG, permissions: { projects: { view: true, edit: true } } };
  const projEdScoped = { id: 'ps', role: 'member', agency_id: AG, permissions: { projects: { view: true, edit: true, scope: 'assigned' } } };
  const bare = { id: 'b', role: 'member', agency_id: AG, permissions: {} };
  const dirNoTeam = { id: 'd', role: 'member', agency_id: AG, is_director: true, permissions: { projects: { edit: true, scope: 'assigned' } } };
  const client = { id: 'c', role: 'client', agency_id: AG, permissions: { team: { edit: true }, projects: { edit: true } } };
  const firedOwner = Object.assign({}, owner, { archived_at: '2026-12-01T00:00:00Z' });
  const noAgency = { id: 'n', role: 'member', agency_id: null, permissions: { team: { edit: true }, projects: { edit: true } } };

  console.log('[A] заводить сотрудников');
  ok('могут: владелец, суперадмин, сотрудник с правом править команду',
    R.canEdit(owner, 'team') && R.canEdit(sup, 'team') && R.canEdit(teamEd, 'team'));
  const noTeam = { teamView, projEd, bare, dirNoTeam, client, firedOwner, noAgency };
  ok('не могут: только просмотр команды, без прав, право на проекты, директор без права на команду, клиент, уволенный, без агентства',
    Object.keys(noTeam).every(k => !R.canEdit(noTeam[k], 'team')), Object.keys(noTeam).filter(k => R.canEdit(noTeam[k], 'team')));
  ok('права «строкой», массивом или без раздела — не право', !R.canEdit({ role: 'member', agency_id: AG, permissions: 'team' }, 'team')
    && !R.canEdit({ role: 'member', agency_id: AG, permissions: [{ edit: true }] }, 'team') && !R.canEdit({ role: 'member', agency_id: AG, permissions: { team: { edit: 'true' } } }, 'team')
    && !R.canEdit(null, 'team'));

  console.log('[B] заводить проекты');
  ok('могут: владелец, суперадмин, сотрудник с правом править проекты (и «свои проекты» тоже)',
    R.canEdit(owner, 'projects') && R.canEdit(sup, 'projects') && R.canEdit(projEd, 'projects') && R.canEdit(projEdScoped, 'projects'));
  ok('не могут: без права на проекты (в том числе с правом на команду), клиент, уволенный',
    !R.canEdit(bare, 'projects') && !R.canEdit(teamEd, 'projects') && !R.canEdit(client, 'projects') && !R.canEdit(firedOwner, 'projects'));
  ok('создатель входит в команду нового проекта — только сотрудник «свои проекты» (не владелец, не директор, не «все»)',
    R.joinAsCreator(projEdScoped) && !R.joinAsCreator(projEd) && !R.joinAsCreator(owner) && !R.joinAsCreator(dirNoTeam) && !R.joinAsCreator(sup));

  console.log('[C] привязать клиента к существующему проекту');
  const pFree = { id: 'p1', agency_id: AG, client_id: null }, pTaken = { id: 'p2', agency_id: AG, client_id: 'cl' }, pAlien = { id: 'p3', agency_id: 'ag2', client_id: null };
  ok('владелец и сотрудник с областью «все» — к своему проекту без клиента', R.attachAllowed(owner, pFree, false) && R.attachAllowed(projEd, pFree, false));
  ok('«свои проекты» — только к проекту, в команде которого состоит', R.attachAllowed(projEdScoped, pFree, true) && !R.attachAllowed(projEdScoped, pFree, false));
  ok('нельзя: у проекта уже есть клиент (не отвязываем прежнего), чужое агентство, без права на проекты, проекта нет',
    !R.attachAllowed(owner, pTaken, true) && !R.attachAllowed(owner, pAlien, true) && !R.attachAllowed(bare, pFree, true) && !R.attachAllowed(owner, null, true));

  console.log('[D] функции пользуются правилами');
  const rc = rd(fn('provision-client', 'rights.mjs')), rm = rd(fn('provision-member', 'rights.mjs'));
  ok('обе функции решают по одним правилам (файл правил одинаков)', rc.length > 0 && rc === rm);
  const ic = rd(fn('provision-client', 'index.ts')), im = rd(fn('provision-member', 'index.ts'));
  const before = (src, a, b) => src.indexOf(a) >= 0 && src.indexOf(b) >= 0 && src.indexOf(a) < src.indexOf(b);
  ok('provision-member: проверка права на команду — до заведения учётной записи',
    /from '\.\/rights\.mjs'/.test(im) && before(im, "canEdit(cp, 'team')", 'createUser('));
  ok('provision-client: право на проекты и проверка привязки — до заведения учётной записи клиента',
    /from '\.\/rights\.mjs'/.test(ic) && before(ic, "canEdit(cp, 'projects')", 'createUser(') && before(ic, 'attachAllowed(', 'createUser('));
  ok('provision-client: привязка пишет клиента только туда, где его нет (client_id is null в самом запросе)',
    /\.update\(\{ client_id: uid \}\)[^;]*\.is\('client_id', null\)/.test(ic));
  ok('provision-client: клиент привязки — в агентстве проекта; без агентства (суперадмин без своего) не заводим',
    /const agencyId = target \? target\.agency_id : cp\.agency_id/.test(ic) && /if \(!agencyId\) return json/.test(ic) && /if \(!cp\.agency_id\) return json/.test(im));
  ok('не удался откат — функция говорит об этом, а не оставляет молча вход с известным паролем',
    /откат не удался/.test(ic) && /откат входа не удался/.test(im) && /, 500\)/.test(ic) && /, 500\)/.test(im));
  ok('provision-client: создатель «свои проекты» попадает в команду проекта',
    /joinAsCreator\(cp\)/.test(ic) && /from\('project_members'\)[\s\S]{0,80}upsert/.test(ic));
  ok('обе функции видят права и увольнение того, кто их зовёт', [ic, im].every(s => /select\('id, role, agency_id, permissions, is_director, archived_at'\)/.test(s)));
  const mod = require('node:module');
  const tsOk = f => { try { new Function(mod.stripTypeScriptTypes(rd(f)).replace(/^\s*import[^;]*;$/gm, '').replace(/\bDeno\.serve\b/, '(()=>0)')); return true; } catch (e) { return String(e.message); } };
  ok('функции разворачиваются без синтаксических ошибок', tsOk(fn('provision-client', 'index.ts')) === true && tsOk(fn('provision-member', 'index.ts')) === true,
    [tsOk(fn('provision-client', 'index.ts')), tsOk(fn('provision-member', 'index.ts'))]);

  console.log('[E] кабинет: создание проекта');
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const E = await page.evaluate(async () => {
    const calls = [], toasts = [];
    window.toast = m => toasts.push(String(m));
    window.__me = { id: 'u1', role: 'member', agency_id: 'ag1', is_pm: true, permissions: { projects: { view: true, edit: true }, team: { view: true, edit: true } } };
    window.tMe = () => window.__me;
    let reply = null;
    const builder = t => { const q = { t }; const b = {
      update: v => { q.op = 'update'; q.v = v; return b; }, delete: () => { q.op = 'delete'; return b; },
      select: () => { q.op = q.op || 'select'; return b; },
      insert: v => { q.op = 'insert'; q.v = v; calls.push(q); return Promise.resolve({ error: null }); },
      upsert: (v, o) => { q.op = 'upsert'; q.v = v; q.o = o; calls.push(q); return Promise.resolve({ error: null }); },
      eq: (c, v) => { q.eq = [c, v]; if (!q._p) { q._p = 1; calls.push(q); } const r = Promise.resolve({ data: [], error: null }); r.eq = b.eq; r.maybeSingle = () => Promise.resolve({ data: null, error: null }); return r; } }; return b; };
    SB.from = builder;
    Object.defineProperty(SB, 'functions', { configurable: true, value: { invoke: async () => reply } });
    window.tLoadAll = async () => { PROJECTS.length = 0; PROJECTS.push({ id: 'np2', name: 'Дубль' }, { id: 'np1', name: 'Дубль' }); };
    window.tStageSeed = async () => true; window.agReloadProjCount = async () => {}; window.renderProjects = () => {}; window.renderTeam = () => {};
    const out = {};
    // проект с клиентом
    reply = { data: { project: { id: 'np2', name: 'Дубль' } }, error: null };
    await window.tProvisionClient({ login: 'cl', pass: 'x', full_name: 'Дубль', slug: 'ag', team: ['m1', 'm2'], stages: [], contract: {},
      project: { name: 'Дубль', tariff: 'Base', mrr: 100 } });
    const up = calls.find(c => c.t === 'projects' && c.op === 'update') || {}, tm = calls.find(c => c.t === 'project_members') || {};
    out.client = { upId: up.eq && up.eq[1], tmOp: tm.op, tmOpt: tm.o, tmRows: (tm.v || []).map(r => r.project_id + ':' + r.member_id).join(','), toast: toasts.slice(-1)[0] };
    // сотрудник: отказ функции
    calls.length = 0; toasts.length = 0;
    reply = { data: null, error: { message: 'Edge Function returned a non-2xx status code',
      context: new Response(JSON.stringify({ error: 'Нет права заводить сотрудников: нужно право «править» в разделе «Команда»' }), { status: 403 }) } };
    await window.tProvisionMember({ login: 'nurislam', pass: 'x', full_name: 'Инженер', slug: 'ag', is_director: true, google_email: 'i@x.uz', permissions: {}, _projectIds: ['p1'] });
    out.denied = { toasts: toasts.slice(), writes: calls.filter(c => c.op !== 'select').map(c => c.t + ':' + c.op) };
    // сотрудник: успех
    calls.length = 0; toasts.length = 0;
    reply = { data: { member: { id: 'nm1' }, login_email: 'nurislam@ag.triada.app' }, error: null };
    await window.tProvisionMember({ login: 'nurislam', pass: 'x', full_name: 'Инженер', slug: 'ag', is_director: true, permissions: {} });
    const dir = calls.find(c => c.t === 'profiles' && c.op === 'update') || {};
    out.ok = { dirBy: dir.eq, dirV: dir.v, toast: toasts.slice(-1)[0] };
    // мастер нового проекта: PM без права править проекты
    toasts.length = 0; window.__me = { id: 'u2', role: 'member', agency_id: 'ag1', is_pm: true, permissions: { projects: { view: true } } };
    openNewProject(); out.wizard = { toast: toasts[0] || '', open: !!document.getElementById('np-name') };
    if (typeof pd2Close === 'function') pd2Close();
    return out;
  });
  ok('созданный проект — по номеру из ответа функции: из двух «Дубль» правится новый (np2), а не последний по имени', E.client.upId === 'np2', E.client);
  ok('команда нового проекта сохраняется с пропуском повторов: создатель уже в команде — остальные не теряются',
    E.client.tmOp === 'upsert' && E.client.tmOpt && E.client.tmOpt.onConflict === 'project_id,member_id' && E.client.tmOpt.ignoreDuplicates === true
    && E.client.tmRows === 'np2:m1,np2:m2', E.client);
  ok('отказ в заведении сотрудника — так и сказано («Нет права…»), «Сотрудник создан» не показан, никого не трогаем',
    E.denied.toasts.length === 1 && /Нет права заводить сотрудников/.test(E.denied.toasts[0]) && E.denied.writes.length === 0, E.denied);
  ok('новый сотрудник-директор отмечается по номеру нового профиля (nm1), а не по логину', E.ok.dirBy && E.ok.dirBy[0] === 'id' && E.ok.dirBy[1] === 'nm1'
    && E.ok.dirV && E.ok.dirV.is_director === true && E.ok.toast === 'Сотрудник создан', E.ok);
  ok('PM без права править проекты — мастер нового проекта не открывается, сказано почему', /право править проекты/.test(E.wizard.toast) && !E.wizard.open, E.wizard);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
