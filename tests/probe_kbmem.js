/* «База знаний» как память агентства: считает по всем источникам, не выдумывает риски без данных, не теряет введённое и историю.
   Демо-кабинет: база в памяти вкладки (window.DEMO_DB), её и меняем; ожидаемое посчитано на бумаге и вписано числами. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, got) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + '  → ' + JSON.stringify(got)); } };
/* помощники внутри страницы */
const HELP = () => {
  window._cntPause = true;   /* числа без докрутки: читаем готовые */
  window.W = ms => new Promise(r => setTimeout(r, ms)); window.D = window.DEMO_DB; window.TS = [];
  window.until = async f => { for (let i = 0; i < 120; i++) { if (f()) return true; await W(50); } return false; };
  window.T = s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; };
  window.day = n => { const d = new Date(); d.setDate(d.getDate() + n); return _kbIso(d); };
  window.obs = P => { _KB_OBS_MEMO = {}; _KB_PORTL = null; _KB_REPAGE = {}; return kbObs(P); };
  window.txt = x => _obPlain(x.text); window.pr = id => PROJECTS.find(x => x.id === id);
  window.load = async P => { kbAutoInvalidate(P.id); kbPortInvalidate(); KB_BLOCK = ''; KB_VIEW = ''; setKbProj(P.id); await until(() => KB_PORT._loaded && KB_AUTO[P.id] && KB_AUTO[P.id]._loaded && !KB_AUTO[P.id]._loading); await W(60); renderKB(); };
  const t0 = toast; toast = window.toast = m => { TS.push(String(m)); t0(m); };
  window.SB0 = SB.from.bind(SB);
  window.ACT = PROJECTS.filter(x => x.status === 'active').map(x => x.id);
  window.WITH = ACT.filter(i => D.reports.some(r => r.project_id === i)); window.NOREP = ACT.filter(i => !D.reports.some(r => r.project_id === i));
};
(async () => {
  const b = await chromium.launch(), errs = [];
  const p = await (await b.newContext({ viewport: { width: 1500, height: 850 }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' })).newPage();
  p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.goto('http://127.0.0.1:8897/index.html?demo=full&theme=glass', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof PROJECTS !== 'undefined' && PROJECTS.length > 5 && window._aggLoaded && window._kbRaw, null, { timeout: 40000 });
  await p.waitForTimeout(700);
  await p.evaluate(HELP);

  console.log('[1] нет данных — нет и риска');
  const a = await p.evaluate(async () => { const o = {}; const oldL = kbPortLoad; kbPortInvalidate(); KB_AUTO = {}; _KB_OBS_MEMO = {}; _KB_PORTL = null; _KB_REPAGE = {};
    const rep = () => ACT.map(i => obs(pr(i)).filter(x => x.k === 'rep').length).join(''); o.wait = rep(); kbPortLoad = async () => { throw new Error('Failed to fetch'); }; kbAutoEnsure = (f => () => {})(kbAutoEnsure); agNav('kb'); await W(400);
    o.marks = rep(); o.err = T('.kb-perr'); kbPortLoad = oldL; return o; });
  ok('пока сводка грузится, про отчёты молчим у всех одиннадцати', a.wait === '00000000000', a.wait);
  ok('и при обрыве связи тоже', a.marks === '00000000000', a.marks);
  ok('и на экране сказано, что сводка не загрузилась', /Сводка по проектам не загрузилась/.test(a.err || ''), a.err);
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof PROJECTS !== 'undefined' && PROJECTS.length > 5 && window._aggLoaded && window._kbRaw, null, { timeout: 40000 }); await p.waitForTimeout(700);
  await p.evaluate(HELP);

  console.log('[2] отчёт из таблицы и SMM в PDF — тоже отчёты');
  const c = await p.evaluate(async () => { const o = {}; const id = NOREP.find(i => !D.project_tables.some(t => t.project_id === i)), q = pr(id);
    agNav('kb'); await load(q); o.none = obs(q).filter(x => x.k === 'rep').map(x => x.kind + ' ' + txt(x))[0];
    D.project_tables.push({ id: 't1', project_id: id, title: 'Реклама', data: [], state: {}, updated_at: new Date().toISOString() }); await load(q); o.tab = obs(q).filter(x => x.k === 'rep').map(x => x.kind + ' ' + txt(x))[0];
    (D.project_table_reports = D.project_table_reports || []).push({ id: 'r1', project_id: id, table_id: 't1', title: 'Реклама за месяц', payload: {}, published_at: new Date(Date.now() - 2 * 864e5).toISOString() });
    await load(q); o.sent = obs(q).some(x => x.k === 'rep'); o.tile = T('.kb-tile[data-k=rep]'); kbOpenBlock('rep'); o.card = T('.kb-body .kb-card'); KB_BLOCK = '';
    D.project_table_reports.length = 0; D.project_presentations.push({ id: 'p1', project_id: id, section: 'smm', title: 'SMM за ноябрь', client_visible: true, created_at: new Date().toISOString() }); await load(q); o.pdf = obs(q).some(x => x.k === 'rep'); o.smm = T('.kb-tile[data-k=smm]');
    D.project_presentations.pop(); D.project_tables.pop(); return o; });
  ok('отчётов правда не было — риск остаётся', /^risk .*нет ни одного отчёта/.test(c.none || ''), c.none);
  ok('есть только рабочая таблица — не риск, а подсказка отправить', /^note Таблицы по проекту есть \(1\), но клиенту отчёт ни разу не отправляли/.test(c.tab || ''), c.tab);
  ok('отчёт из таблицы отправили — наблюдения нет, на плитке «1 отчёт»', c.sent === false && /1 ?отчёт/.test(c.tile), c);
  ok('в блоке он подписан «Таблица»', /Реклама за месяц.*Таблица/.test(c.card || ''), c.card);
  ok('SMM в PDF тоже снимает риск и виден в «SMM»', c.pdf === false && /1 ?отчёт/.test(c.smm), c);

  console.log('[3] договор: продлили — риск гаснет сразу, деньги только с правом');
  const d = await p.evaluate(async () => { const o = {}; const id = ACT[0], q = () => pr(id), C = D.project_contracts.find(x => x.project_id === id); C.end_date = day(-3); await tLoadAll('agency_owner'); await load(q()); o.over = obs(q()).filter(x => x.k === 'ct').map(txt)[0];
    C.end_date = day(60); await tLoadAll('agency_owner'); renderKB(); await W(50); o.after = obs(q()).some(x => x.k === 'ct'); o.cell = T('.kb-hero .cell[data-k=ct]');
    C.end_date = day(0); await tLoadAll('agency_owner'); await load(q()); o.today = obs(q()).filter(x => x.k === 'ct').map(txt)[0];
    C.end_date = day(5); const sv = D.project_services.filter(x => x.project_id === id); sv.forEach(x => { x.mrr = 10000000 / sv.length; x.cost = 9000000 / sv.length; }); await tLoadAll('agency_owner'); await load(q()); o.own = obs(q()).filter(x => /^(ct|svc)$/.test(x.k)).map(txt);
    const raw = agCanViewRaw; agCanViewRaw = window.agCanViewRaw = m => m === 'finance' ? false : raw(m); await load(q()); o.no = obs(q()).filter(x => /^(ct|svc|cpl)$/.test(x.k)).map(txt); const seen = []; ['', 'pass', 'ct'].forEach(k => { KB_BLOCK = k; renderKB(); seen.push(T('.kb-body')); }); o.money = seen.filter(x => /сум|MRR|маржа/i.test(x)).length;
    const L = { id: 'x', rule_key: 'svc', kind: 'risk', title: 'Маржа', body: 'Доход 10 000 000 сум, маржа 10%, потратили $500', math: [{ k: 'a', l: [['доход ', { n: '10 000 000 сум' }]] }], facts: {}, status: 'confirmed', created_at: new Date().toISOString() }; o.les = _kbLessCard(L).replace(/<[^>]+>/g, ' ');
    agCanViewRaw = window.agCanViewRaw = raw; KB_BLOCK = ''; o.lesOwn = _kbLessCard(L).replace(/<[^>]+>/g, ' '); return o; });
  ok('закончился 3 дня назад', /закончился 3 дня назад/.test(d.over || ''), d.over);
  ok('срок передвинули на 60 дней — риска нет, в шапке 60 дней', d.after === false && /60 ?дней/.test(d.cell), d);
  ok('последний день: «заканчивается сегодня»', /заканчивается сегодня/.test(d.today || ''), d.today);
  ok('владелец видит 10 000 000 в месяц и маржу 10%', d.own.length === 2 && d.own.some(x => /10\s000\s000 сум в месяц/.test(x)) && d.own.some(x => /маржа 10%/.test(x)), d.own);
  ok('без права на «Финансы» срок виден, суммы и маржа — нет', d.no.length === 1 && !/сум/.test(d.no[0]) && d.money === 0, d);
  ok('и в уроке суммы, маржа и расчёт скрыты', !/10 000 000|10%|500/.test(d.les) && /сумма скрыта/.test(d.les) && /«Финансы»/.test(d.les), d.les);
  ok('владельцу урок показан целиком', /10 000 000 сум/.test(d.lesOwn) && /10%/.test(d.lesOwn), d.lesOwn);

  console.log('[4] этапы, услуги, бриф, команда, планы');
  const e = await p.evaluate(async () => { const o = {}; const id = ACT[3], q = () => pr(id); D.project_contracts.find(x => x.project_id === id).end_date = day(20);
    const st = D.project_stages.filter(x => x.project_id === id).sort((a, b) => a.idx - b.idx), tk = D.project_tasks.filter(x => x.project_id === id); D.stage_history = D.stage_history.filter(h => h.project_id !== id);
    /* шесть этапов: два закрыты 5 и 6 ноября, третий закрыт 7 ноября и возвращён, остальные впереди */
    const H = (s, f, t, at) => D.stage_history.push({ id: 'h' + D.stage_history.length, stage_id: s.id, project_id: id, stage_name: s.name, old_status: f, new_status: t, created_at: at });
    st.forEach((s, i) => { s.status = i < 2 ? 'done' : i === 2 ? 'active' : 'wait'; s.completed_at = i < 2 ? '2026-11-0' + (5 + i) + 'T09:00:00Z' : null; }); st.slice(0, 3).forEach((s, i) => { H(s, 'wait', 'active', '2026-11-02T09:00:00Z'); H(s, 'active', 'done', '2026-11-0' + (5 + i) + 'T09:00:00Z'); }); H(st[2], 'done', 'active', '2026-11-08T09:00:00Z');
    tk.forEach((t, i) => { t.status = i < 5 ? 'done' : 'active'; t.completed_at = i < 5 ? '2026-11-10T09:00:00Z' : null; t.time_spent = 3600; });
    await load(q()); o.n = [st.length, tk.length]; o.all = T('.kb-tile[data-k=ops]'); KB_PERIOD = { mode: 'month', v: '2026-11' }; renderKB(); o.nov = T('.kb-tile[data-k=ops]');
    await tProjectRenew(id, day(0), day(30), q().name); await W(100); await load(q()); o.novAfter = T('.kb-tile[data-k=ops]'); KB_PERIOD = { mode: 'all', v: '' }; renderKB(); o.allAfter = T('.kb-tile[data-k=ops]'); kbOpenBlock('ops'); o.cyc = T('.kb-cycs'); KB_BLOCK = '';
    const sv = D.project_services.filter(x => x.project_id === id); D.project_services = D.project_services.filter(x => x.project_id !== id); D.project_services.push(Object.assign({}, sv[0], { id: 's1', mrr: 9000000, status: 'active' }), Object.assign({}, sv[0], { id: 's2', mrr: 6000000, status: 'closed' })); await load(q()); o.hero = T('.kb-hero .cell:nth-child(3)'); kbOpenBlock('ct'); o.sum = T('.kb-body .kb-subh-row'); o.svc = [...document.querySelectorAll('.kb-svc .st')].map(x => x.textContent.trim()).join(); KB_BLOCK = '';
    const B = D.project_briefs.find(x => x.project_id === id), keep = B.answers; const age = _obDaysAgo(q().createdAt); o.age = age >= 14; o.bFull = obs(q()).some(x => x.k === 'brief'); B.answers = {}; delete window._BRIEFDOC[id]; await load(q()); o.bEmpty = obs(q()).some(x => x.k === 'brief'); B.answers = keep; delete window._BRIEFDOC[id];
    const M = D.project_members.filter(x => x.project_id === id); D.project_members = D.project_members.filter(x => x.project_id !== id).concat(M.slice(0, 4)); const g = M.slice(0, 4).find(x => x.member_id !== q().lead_id); await load(q()); const lead = M.slice(0, 4).some(x => x.member_id === q().lead_id) ? 0 : 1; o.t0 = _kbPeopleN(q(), KB_AUTO[id]) - lead; D.profiles.find(x => x.id === g.member_id).archived_at = new Date().toISOString(); await load(q()); o.t1 = _kbPeopleN(q(), KB_AUTO[id]) - lead; kbOpenBlock('cont'); o.gone = !!document.querySelector('.kb-gone'); KB_BLOCK = '';
    const cp = D.content_plans[0], cq = pr(cp.project_id); const s0 = cp.data.sheets.slice(0, 1)[0]; cp.data.sheets = ['2026-10', '2026-11', '2026-12'].map((m, i) => Object.assign({}, s0, { id: 'z' + i, month: m, name: m, hidden: false })); cp.updated_at = '2026-12-28T09:00:00Z'; await load(cq); o.plan = T('.kb-tile[data-k=plan]'); KB_PERIOD = { mode: 'month', v: '2026-11' }; renderKB(); o.planNov = T('.kb-tile[data-k=plan]'); KB_PERIOD = { mode: 'all', v: '' }; return o; });
  const [sn, tn] = e.n;
  ok('закрыто 2 этапа и 5 задач, а не все', new RegExp('5 ?задач закрыто.*всего задач: ' + tn + '.*закрыто этапов: 2 из ' + sn).test(e.all), [e.n, e.all]);
  ok('за ноябрь: 5 задач и 2 этапа, возвращённый не в счёт', /5 ?задач закрыто.*закрыто этапов: 2(?!\d)/.test(e.nov), e.nov);
  ok('после продления ноябрь не опустел: те же 5 и 2', e.novAfter === e.nov, [e.nov, e.novAfter]);
  ok('в новом периоде закрытых этапов 0', new RegExp('закрыто этапов: 0 из ' + sn).test(e.allAfter), e.allAfter);
  ok('прошлый период лежит в «Оперативке»: 2 этапа, 5 задач, часы', new RegExp('Период 1.*этапы 2 из ' + sn + '.*задачи 5 из ' + tn + '5 ч').test(e.cyc || ''), e.cyc);
  ok('закрытая услуга не в сумме: 9 млн и в шапке, и в договоре', /9,0 млн/.test(e.hero) && /9\s000\s000 сум/.test(e.sum) && e.svc === 'действует,закрыта', [e.hero, e.sum, e.svc]);
  ok('бриф с ответами молчит, пустой бланк — наблюдение', e.age && e.bFull === false && e.bEmpty === true, e);
  ok('уволенный не в счёте команды, но виден в «Раньше работали»', e.t0 - e.t1 === 1 && e.gone, [e.t0, e.t1, e.gone]);
  ok('контент-план: 3 листа, за ноябрь 1 — хотя правили в декабре', /3 ?листа/.test(e.plan) && /1 ?лист(?!а)/.test(e.planNov), [e.plan, e.planNov]);

  console.log('[5] сохранность: категории, обрыв связи, дубли, «Обновить»');
  const g = await p.evaluate(async () => { const o = {}; const id = ACT[4], q = pr(id); await load(q); const val = (i, v) => { document.getElementById(i).value = v; };
    localStorage.setItem(kbCatsKey(), JSON.stringify({ cats: ['Контент-стратегия', 'Старая моя'], col: {} })); localStorage.removeItem('kb_cats_moved_' + tMe().agency_id); D.kb_categories = []; await tLoadKB(); o.moved = D.kb_categories.map(x => x.name).join(); await tLoadKB(); o.once = D.kb_categories.length;
    kbAddCat(); val('kb-newcat', 'Брендбук'); await kbSaveCat(); o.db = D.kb_categories.map(x => x.name).sort().join(); localStorage.clear(); kbCatsReset(); await kbCatsPull(); o.other = KB_CATS.includes('Брендбук'); kbOpenBlock('mat'); o.empty = /Брендбук/.test(T('.kb-cat-e') || '');
    const n0 = D.kb_materials.length; SB.from = t => t === 'kb_materials' ? { insert: async () => ({ error: { message: 'Failed to fetch' } }) } : SB0(t); kbAddMat('Брендбук'); val('kb-title', 'Гайд по логотипу'); val('kb-url', 'https://a.uz/logo/'); await kbSaveMat(); o.kept = document.getElementById('ov-pd2').classList.contains('on') && document.getElementById('kb-title').value; SB.from = SB0;
    await kbSaveMat(); await W(50); o.added = D.kb_materials.length - n0; o.cat = D.kb_materials[D.kb_materials.length - 1].category; o.closed = !document.getElementById('ov-pd2').classList.contains('on');
    kbAddMat(); val('kb-title', 'Другое имя'); val('kb-url', 'http://www.a.uz/logo'); await kbSaveMat(); o.warn = T('#kb-twin'); o.still = D.kb_materials.length - n0; await kbSaveMat(); o.force = D.kb_materials.length - n0;
    D.kb_materials.push({ id: 'k9', agency_id: tMe().agency_id, project_id: id, category: 'Брендбук', title: 'Положил коллега', kind: 'Miro', url: '', created_at: new Date().toISOString() }); kbAutoRefresh(); await W(500); o.ref = Object.values(KB_DATA[id]).flat().some(m => m.t === 'Положил коллега');
    D.project_contracts.find(x => x.project_id === id).end_date = day(4); await tLoadAll('agency_owner'); await load(pr(id)); const l0 = D.kb_lessons.length; kbLessPin('ct'); val('kb-lsn-body', 'Напоминать о продлении за месяц'); SB.from = t => t === 'kb_lessons' ? { insert: () => ({ select: () => ({ single: async () => ({ error: { message: 'Failed to fetch' } }) }) }) } : SB0(t); kbLessSave('ct'); await W(80); o.lkept = document.getElementById('ov-pd2').classList.contains('on') && document.getElementById('kb-lsn-body').value; SB.from = SB0; kbLessSave('ct'); await W(120); kbLessPin('ct'); val('kb-lsn-body', 'Напоминать о продлении за месяц'); kbLessSave('ct'); await W(120); o.les = D.kb_lessons.length - l0;
    const L = D.kb_lessons.find(x => x.rule_key === 'ct'); D.project_contracts.forEach(x => { x.end_date = '2027-12-01'; }); await tLoadAll('agency_owner'); await load(pr(id)); kbOpenLessons(); await W(60); o.active = L.status; o.card = T('.kb-lsn[data-id="' + L.id + '"] .m'); return o; });
  ok('категория из браузера переехала в общую базу один раз', g.moved === 'Старая моя' && g.once === 1, g);
  ok('новая категория видна другому браузеру', g.db === 'Брендбук,Старая моя' && g.other, g);
  ok('пустая категория видна строкой «Пока пусто»', g.empty, g);
  ok('обрыв связи: окно открыто, название на месте', g.kept === 'Гайд по логотипу', g.kept);
  ok('повтор сохранил материал в выбранной категории и закрыл окно', g.added === 1 && g.cat === 'Брендбук' && g.closed, g);
  ok('та же ссылка в другом написании — предупреждение, не запись', /уже есть: Гайд по логотипу/.test(g.warn || '') && g.still === 1, g);
  ok('второе нажатие всё равно добавляет', g.force === 2, g.force);
  ok('«Обновить» приносит то, что положил коллега', g.ref === true, g.ref);
  ok('обрыв при закреплении урока не теряет текст', g.lkept === 'Напоминать о продлении за месяц', g.lkept);
  ok('тот же урок дважды — одна запись', g.les === 1, g.les);
  ok('проблему решили везде — урок действует, «сейчас не встречается»', g.active === 'confirmed' && /действует/.test(g.card) && /сейчас не встречается/.test(g.card), g);

  console.log('[6] доступ к части проектов, выход, мелочи');
  const h = await p.evaluate(async () => { const o = {}; const me = tMe(), u = D.profiles.find(x => x.role === 'member' && !x.archived_at && !D.projects.some(z => z.lead_id === x.id)); D.project_members = D.project_members.filter(m => m.member_id !== u.id); D.project_members.push({ id: 'z', project_id: ACT[2], member_id: u.id, role_in_project: '' });
    const was = { id: me.id, role: me.role, permissions: me.permissions }; Object.assign(me, { id: u.id, role: 'member', permissions: { projects: { view: true, edit: true, scope: 'assigned' }, kb: { view: true, edit: true } } }); window._aggLoaded = 0; window._pmVisIds = null; KB_VIEW = '';
    const slow = q => new Proxy(q, { get: (t, k) => { const v = t[k]; if (k === 'then') return (x, y) => W(500).then(() => t).then(x, y); return typeof v === 'function' ? (...z) => slow(v.apply(t, z)) : v; } }); SB.from = t => t === 'project_members' ? slow(SB0(t)) : SB0(t);
    await tLoadAll('member'); await until(() => window._aggLoaded); SB.from = SB0; D.kb_lessons.push({ id: 'q1', agency_id: me.agency_id, project_id: ACT[0], rule_key: 'rep', kind: 'risk', title: 'x', body: 'y', math: [], facts: {}, status: 'confirmed', status_note: '', created_at: new Date().toISOString() }); kbLessInvalidate(); agNav('kb'); await W(400); o.n = KB_PROJECTS.length; o.mats = kbCount(ACT[2]); o.db = D.kb_materials.filter(x => x.project_id === ACT[2]).length; kbOpenLessons(); await W(100); o.st = D.kb_lessons.find(x => x.id === 'q1').status; Object.assign(me, was);
    o.money = _kbMoney(1234567.5).replace(/\s/g, ' '); const RD = Date, fix = new RD('2026-12-30T02:00:00+05:00').getTime(); class FD extends RD { constructor(...x) { x.length ? super(...x) : super(fix); } static now() { return fix; } } window.Date = FD; o.bar = (/class="n"[^>]*>([^<]+)/.exec(_kbContractBar({ start_date: '2026-11-29', end_date: '2026-12-29' })) || [])[1]; window.Date = RD;
    KB_CATS.push('Чужая'); window.tLogout = () => {}; /* демо по выходу уводит на сайт */ logout(); o.out = [KB_LESS.rows.length, Object.keys(KB_PORT.rows).length, KB_CATS.includes('Чужая')].join(); return o; });
  ok('состав команд пришёл позже материалов — раздел всё равно полон: 1 проект', h.n === 1 && h.mats === h.db && h.db > 0, h);
  ok('сотрудник с одним проектом не меняет статус общего урока', h.st === 'confirmed', h.st);
  ok('дробная сумма округляется: 1 234 568 сум', h.money === '1 234 568 сум', h.money);
  ok('ночью 30-го договор до 29-го истёк 1 день назад', h.bar === 'договор истёк 1 день назад', h.bar);
  ok('после выхода чужих уроков, сводки и категорий нет', h.out === '0,0,false', h.out);
  ok('страница не бросила ошибок', errs.length === 0, errs.slice(0, 3));
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH ' + String(e).slice(0, 600)); process.exit(1); });
