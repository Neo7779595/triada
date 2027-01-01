/* probe_duplicate — «Дублировать» у задачи и брони: готовая копия в обычном окне создания, в базе до «Создать копию» ничего.

   Планёрка — база в памяти (op_fake), сейчас 14.12.2026 12:00. Окно задачи проекта — демо-кабинет, база в памяти. Бронь — часы на 28.12.2026.
   На бумаге: копируются название, проект, этап, описание, подзадачи без галочек, люди, проверяющий, приоритет, сложность, видимость,
   направление и файлы (вместе с задачей файл из хранилища не удаляется); с нуля — статус, время, повтор. Срок 18.12 остаётся, 13.12 — пустой,
   сегодня 15:00 — остаётся, сегодня 10:00 — уже прошёл. Человек в архиве или без доступа к проекту в копию не попадает.
   Бронь 31.01.2027: завтра — 29.12, через неделю — 07.02, через месяц — 28.02. Бронь 01.12.2026 прошла: неделя и месяц от сегодня — 04.01 и 28.01. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 900) : '')); } };
const URL = 'http://127.0.0.1:8897/index.html', SHOT = process.env.DUP_SHOTS, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* всё, что вылезло за окно, и надписи новых частей мельче 14 px */
const LOOK = sel => { const m = document.querySelector('#ov-pd2 .modal'), r = m.getBoundingClientRect(), W = innerWidth, out = [];
  if (r.left < -1 || r.right > W + 1) out.push('окно ' + Math.round(r.left) + '…' + Math.round(r.right));
  document.querySelectorAll(sel).forEach(e => { const q = e.getBoundingClientRect(); if (!q.width) return; if (q.right > r.right + 1 || q.left < r.left - 1) out.push('за краем: ' + e.textContent.trim().slice(0, 24));
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1) out.push('тесно: ' + e.textContent.trim()); if (e.tagName === 'BUTTON' && !e.closest('.op-tw-h') && q.height < 36) out.push('низко: ' + e.textContent.trim()); });
  document.querySelectorAll('.dup-n p,.dup-ask span,.dup-ask button,.bkf-dup span,.bkf-dup small,#op-tw-dup,#pd2-dup,.sev-f .sev-dup,.op-tw-cph').forEach(e => { if (parseFloat(getComputedStyle(e).fontSize) < 14) out.push('мелко: ' + e.textContent.trim().slice(0, 24) + ' ' + getComputedStyle(e).fontSize); });
  return out; };

(async () => {
  const b = await chromium.launch(), errs = [];
  const step = async (n, f) => { try { await f(); } catch (e) { ok(n, false, String(e).slice(0, 260)); } };
  const planner = async (o = {}) => { const c = await b.newContext({ viewport: { width: o.w || 1366, height: o.h || 768 }, timezoneId: 'Asia/Tashkent', isMobile: !!o.touch, hasTouch: !!o.touch }), p = await c.newPage(); p.setDefaultTimeout(4000); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    if (o.theme) await p.addInitScript(t => localStorage.setItem('dt-theme', t), o.theme);
    await p.goto(URL, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200); await p.evaluate(OP_FAKE, NOW); await p.waitForTimeout(400);
    await p.evaluate(() => { window.__set = (id, o) => { [OP.tasks, __db.tasks].forEach(L => Object.assign(L.find(t => t.id === id), JSON.parse(JSON.stringify(o)))); };
      window.__writes = () => __calls.filter(c => ['addAgency', 'addProject', 'updAgency', 'projPatch', 'place', 'notify', 'upload', 'delAgency'].indexOf(c[0]) >= 0).map(c => c[0]);
      window.__open = async id => { if (document.getElementById('op-tw')) opTwClose(); await new Promise(r => setTimeout(r, 250)); __calls.length = 0; window.__toasts = []; opTwOpen(id); await new Promise(r => setTimeout(r, 250)); };
      window.__win = () => { const w = OP.tw, n = document.querySelector('#op-tw .dup-n'); return w && { id: w.id, head: (document.querySelector('#op-tw .op-tw-h h3') || {}).textContent, ok: (document.querySelector('#op-tw .op-tw-ok') || {}).textContent, title: document.getElementById('op-tw-title').value, kind: w.kind, proj: w.proj, who: w.who, rv: w.rv, due: w.due, time: w.time, stage: w.stage, note: n ? n.innerText.replace(/\s+/g, ' ').trim() : '' }; }; });
    return p; };
  const dup = async (p, id) => { await p.evaluate(id => __open(id), id); await p.click('#op-tw-dup'); await p.waitForTimeout(300); return p.evaluate(() => __win()); };

  console.log('[1] Планёрка: дело агентства');
  const p = await planner();
  await step('дело агентства', async () => {
    await p.evaluate(() => __set('t1', { status: 'active', board_column_id: 'c3', assignees: ['u1', 'u2'], description: '<p>Собрать <strong>всё</strong></p>', subtasks: [{ id: 'a', title: 'Справка', done: true }, { id: 'b', title: 'Выписка', done: false }],
      attachments: [{ type: 'file', path: 'AG/1_akt.pdf', name: 'Акт', size: 10, mime: 'application/pdf' }, { type: 'link', url: 'https://example.com/a', name: 'Смета' }], difficulty: 'hard', visibility: 'team', review_by: 'u3', time_spent: 3600, timer_started: '2026-12-14T11:00:00+05:00', recur: { freq: 'weekly', every: 1, days: [5], tz: 'Asia/Tashkent' } }));
    const was = await p.evaluate(() => JSON.stringify(__db.tasks.find(t => t.id === 't1'))), w = await dup(p, 't1');
    ok('открылось окно создания с заголовком «Копия задачи» и кнопкой «Создать копию»', w && w.id === null && w.head === 'Копия задачи' && w.ok === 'Создать копию', w);
    ok('к названию ничего не дописано', w.title === 'Пакет документов к тендеру', w.title);
    ok('до «Создать копию» в базу не ушло ничего, задач по-прежнему 11', eq(await p.evaluate(() => [__writes().length, __db.tasks.length]), [0, 11]));
    ok('о повторе сказано, что он не переносится; о подзадачах и файлах лишних слов нет', w.note === 'Повтор в копию не переносится', w.note);
    if (SHOT) await p.screenshot({ path: SHOT + '/task-agency.png' });
    await p.click('.op-tw-ok'); await p.waitForTimeout(400);
    const r = await p.evaluate(() => (__calls.find(c => c[0] === 'addAgency') || [])[1]);
    ok('название, описание, приоритет, сложность, видимость, направление и срок — как у исходной', r && r.title === 'Пакет документов к тендеру' && r.description === '<p>Собрать <strong>всё</strong></p>' && r.priority === 'urgent_important' && r.difficulty === 'hard' && r.visibility === 'team' && r.direction_id === 'd2' && r.due_date === '2026-12-18', r);
    ok('исполнители и проверяющий — те же', r && eq(r.assignees, ['u1', 'u2']) && r.review_by === 'u3', r);
    ok('подзадачи с теми же названиями, галочки сняты', r && eq(r.subtasks, [{ title: 'Справка', done: false }, { title: 'Выписка', done: false }]), r && r.subtasks);
    ok('файл и ссылка перенесены: 2 вложения', r && r.attachments.length === 2 && r.attachments[0].path === 'AG/1_akt.pdf', r && r.attachments);
    ok('статус, время и повтор — с нуля: первая колонка, таймера и повтора нет', r && r.board_column_id === 'c1' && !('recur' in r) && !r.timer_started && !r.time_spent && !r.completed_at, r);
    ok('исходная задача не изменилась', await p.evaluate(() => JSON.stringify(__db.tasks.find(t => t.id === 't1'))) === was);
  });
  await step('срок', async () => {
    let w = await dup(p, 't5'); ok('прошедший срок (13.12) в копии пустой, и об этом сказано', w.due === '' && w.time === '' && /Срок уже прошёл, поставьте новый/.test(w.note), w);
    w = await dup(p, 't4'); ok('сегодня 15:00 ещё впереди — срок и время остались', w.due === '2026-12-14' && w.time === '15:00' && w.note === '', w);
    await p.evaluate(() => __set('t4', { due_time: '10:00' })); w = await dup(p, 't4'); ok('сегодня 10:00 уже прошло — срок пустой', w.due === '' && w.time === '', w); await p.evaluate(() => __set('t4', { due_time: '15:00' }));
    w = await dup(p, 't9'); ok('готовую задачу тоже можно дублировать: копия — новая, в первой колонке', w.id === null && await p.evaluate(() => OP.tw.col) === 'c1', w); });

  console.log('[2] Планёрка: задача проекта');
  await step('задача проекта', async () => {
    await p.evaluate(() => __set('t4', { stage_id: 's1', review_by: 'u3', review_kind: 'pm' })); let w = await dup(p, 't4');
    ok('проект и этап на месте', w.kind === 'pr' && w.proj === 'p1' && w.stage === 's1', w);
    await p.click('.op-tw-ok'); await p.waitForTimeout(400);
    const r = await p.evaluate(() => [(__calls.find(c => c[0] === 'addProject') || [])[1], (__calls.find(c => c[0] === 'projPatch') || [])[2]]);
    ok('создаётся в том же проекте и этапе, статус «Ожидание», люди и три подзадачи без галочек', r[0] && r[0].project_id === 'p1' && r[0].stage_id === 's1' && r[0].status === 'wait' && eq(r[0].assignees, ['u1', 'u2']) && r[0].subtasks.length === 3 && !r[0].subtasks.some(x => x.done), r[0]);
    ok('проверяющий перешёл в копию', r[1] && r[1].review_by === 'u3', r[1]);
    await p.evaluate(() => __set('t4', { stage_id: 's0' })); w = await dup(p, 't4'); ok('этап «Бриф» завершён — копия без этапа, и об этом сказано', w.stage === '' && /Этап завершён, копия без него: Бриф/.test(w.note), w); await p.evaluate(() => __set('t4', { stage_id: 's1' }));
    w = await dup(p, 't11'); ok('проект завершён — копия открывается без проекта, и об этом сказано', w.kind === 'ag' && w.proj === '' && /Проект завершён, копия без него: DTR SYSTEM/.test(w.note), w); });
  await step('люди', async () => {
    await p.evaluate(() => { TEAM.length = 0; TEAM.push({ _id: 'u2', name: 'Мираншах', perms: { projects: { view: true, edit: false, scope: 'assigned' } } }, { _id: 'u3', name: 'Стажёр', is_pm: true, perms: {} }); PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', status: 'active', _team: [{ _id: 'u3' }] }]; });
    let w = await dup(p, 't4'); ok('Мираншаху проект закрыт — в копии его нет, имя названо', eq(w.who, ['u1']) && /Не перенесли, в архиве или без доступа к проекту: Мираншах/.test(w.note), w);
    await p.evaluate(() => PROJECTS[0]._team.push({ _id: 'u2' })); w = await dup(p, 't4'); ok('добавили в состав проекта — в копии он есть', eq(w.who, ['u1', 'u2']) && w.note === '', w);
    await p.evaluate(() => { OP.team.find(x => x.id === 'u2').archived_at = '2026-12-01'; OP.team.find(x => x.id === 'u3').archived_at = '2026-12-01'; }); w = await dup(p, 't4'); ok('исполнитель и проверяющий в архиве — в копию не попали', eq(w.who, ['u1']) && w.rv === '' && /Мираншах, Стажёр/.test(w.note), w);
    await p.evaluate(() => OP.team.forEach(x => { x.archived_at = null; })); });

  console.log('[3] права');
  await step('права', async () => {
    const as = async (me, id) => { await p.evaluate(me => { window.__me = me; window.ME = me; }, me); await p.evaluate(id => __open(id), id); return p.evaluate(() => !!document.getElementById('op-tw-dup')); };
    const M = e => ({ id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG', permissions: { projects: { view: true, edit: e, scope: 'all' } } });
    ok('только смотреть проекты: у задачи проекта кнопки нет', await as(M(false), 't4') === false);
    await p.evaluate(() => opTwDup('raw')); ok('и в обход кнопки копия не открывается', await p.evaluate(() => OP.tw && OP.tw.id) === 't4');
    ok('с правом править проекты кнопка есть', await as(M(true), 't4') === true);
    ok('ведущий проекта без общего права — кнопка есть', await as(M(false), 't10') === true);
    ok('чужое командное дело человек только смотрит — кнопки нет', await as(M(false), 't7') === false);
    await p.evaluate(() => __set('t7', { assignees: ['u3', 'u2'], status: 'review', board_column_id: 'c4' })); ok('он один из исполнителей — кнопка есть, даже пока дело на проверке и поля закрыты', await as(M(false), 't7') === true && await p.evaluate(() => document.getElementById('op-tw-title').disabled));
    await p.click('#op-tw-dup'); await p.waitForTimeout(300); const w = await p.evaluate(() => __win()); ok('ставить дела коллегам он не может — исполнитель он сам, и об этом сказано', eq(w.who, ['u2']) && /Исполнителем стали вы/.test(w.note), w);
    await p.evaluate(() => { window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.ME = window.__me; });
    await p.evaluate(() => opTwOpen()); ok('в окне новой задачи дублировать нечего — кнопки нет', await p.evaluate(() => !document.getElementById('op-tw-dup') && !document.querySelector('.op-tw-cph'))); });

  console.log('[4] несохранённые правки');
  await step('правки в Планёрке', async () => {
    await p.evaluate(() => __open('t2')); await p.fill('#op-tw-title', 'Сверить акт с банком и кассой'); await p.click('#op-tw-dup'); await p.waitForTimeout(150);
    ok('окно не сменилось: спрашивает, что делать с правками', await p.evaluate(() => OP.tw.id === 't2' && /Есть несохранённые правки/.test(document.querySelector('#op-tw .dup-ask').innerText) && document.getElementById('op-tw-title').value) === 'Сверить акт с банком и кассой');
    ok('вопрос помещается в окно на 1366', eq(await p.evaluate(LOOK, '#op-tw .dup-ask *,#op-tw .op-tw-foot button'), []), await p.evaluate(LOOK, '#op-tw .dup-ask *,#op-tw .op-tw-foot button'));
    await p.click('text="Дублировать без правок"'); await p.waitForTimeout(250); let w = await p.evaluate(() => __win());
    ok('«без правок» — копия с прежним названием, исходная не записана', w.id === null && w.title === 'Сверить акт с банком' && await p.evaluate(() => __writes().length) === 0, w);
    await p.evaluate(() => __open('t2')); await p.fill('#op-tw-title', 'Сверить акт с банком и кассой'); await p.click('#op-tw-dup'); await p.evaluate(() => { window.__ioFail = true; }); await p.click('text="Сохранить и дублировать"'); await p.waitForTimeout(300);
    ok('не сохранилось — окно и правки на месте, копии нет', await p.evaluate(() => OP.tw && OP.tw.id === 't2' && document.getElementById('op-tw-title').value) === 'Сверить акт с банком и кассой');
    await p.evaluate(() => { window.__ioFail = false; }); await p.click('#op-tw-dup'); await p.click('text="Сохранить и дублировать"'); await p.waitForTimeout(400); w = await p.evaluate(() => __win());
    ok('«Сохранить и дублировать»: правка записана в исходную, копия — уже с ней', w && w.id === null && w.title === 'Сверить акт с банком и кассой' && await p.evaluate(() => __db.tasks.find(t => t.id === 't2').title) === 'Сверить акт с банком и кассой' && await p.evaluate(() => __writes().every(x => x === 'updAgency')), w); });
  await step('медленная связь', async () => {
    const slow = async after => { await p.evaluate(() => { __set('t2', { title: 'Сверить акт с банком' }); window.__ioWait = new Promise(r => { window.__go = r; }); return __open('t2'); }); await p.fill('#op-tw-title', 'Сверить акт и чеки'); await p.click('#op-tw-dup'); await p.click('text="Сохранить и дублировать"'); await p.waitForTimeout(80);
      await after(); await p.evaluate(() => { window.__go(); window.__ioWait = null; }); await p.waitForTimeout(400); return p.evaluate(() => ({ win: document.querySelector('#ov-pd2').classList.contains('on'), tw: OP.tw && { id: OP.tw.id, copy: !!OP.tw.copy } })); };
    const a = await slow(() => p.evaluate(() => opTwClose())); ok('пока сохраняли, окно закрыли — копия сама не всплывает', !a.win && !a.tw, a);
    const c = await slow(async () => { await p.evaluate(() => { opTwClose(); opTwOpen('t5'); }); }); ok('открыли другую задачу — она на месте, копия её не вытеснила', c.win && c.tw && c.tw.id === 't5' && !c.tw.copy, c);
    const d = await slow(async () => {}); ok('ничего не трогали — копия открылась после записи', d.win && d.tw && d.tw.id === null && d.tw.copy, d); });
  await step('мелочи окна', async () => {
    await p.evaluate(() => { __set('t2', { title: 'Сверить акт с банком' }); return __open('t2'); }); await p.fill('#op-tw-title', 'Другое'); await p.click('#op-tw-dup'); await p.click('#op-tw-dup'); ok('«Дублировать» нажали ещё раз — вопрос о правках не прячется', await p.evaluate(() => !!document.querySelector('#op-tw .dup-ask')));
    await p.evaluate(() => { __set('t7', { status: 'review', board_column_id: 'c4', review_by: 'u1', review_kind: 'pm' }); return __open('t7'); }); await p.fill('#op-tw-note', 'Поправить цены'); await p.click('#op-tw-dup'); await p.evaluate(() => { __calls.length = 0; }); await p.click('text="Сохранить и дублировать"'); await p.waitForTimeout(250);
    const n = await p.evaluate(() => ({ id: OP.tw && OP.tw.id, note: (document.getElementById('op-tw-note') || {}).value, t: __toasts.join('|'), w: __writes().length })); ok('в «Что поправить» есть текст — предупреждает и ничего не делает, текст цел', n.id === 't7' && n.note === 'Поправить цены' && /Что поправить/.test(n.t) && n.w === 0, n);
    await p.evaluate(() => { __set('t10', { status: 'wait', review_by: 'u2', review_kind: 'pm' }); window.__me = { id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG', permissions: { projects: { view: true, edit: false } } }; window.ME = window.__me; });
    const w = await dup(p, 't10'); ok('ведущий сам был проверяющим — снят, и об этом сказано', w.rv === '' && /Проверяющий снят: себя назначает только владелец или директор/.test(w.note), w); await p.evaluate(() => { window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.ME = window.__me; });
    /* этапы ещё не пришли, а «Бриф» (s0) завершён */
    await p.evaluate(() => { __set('t4', { stage_id: 's0', due_date: '2026-12-20' }); window.__st = OP_IO.stages; OP_IO.stages = () => new Promise(() => {}); }); await dup(p, 't4'); await p.evaluate(() => { OP_IO.stages = window.__st; __calls.length = 0; }); await p.click('.op-tw-ok'); await p.waitForTimeout(300);
    const s = await p.evaluate(() => [__writes().length, __win()]); ok('список этапов не успел прийти — перед созданием проверили: этап завершён, сказали, задачи ещё нет', s[0] === 0 && s[1] && s[1].stage === '' && /Этап завершён, копия без него: Бриф/.test(s[1].note), s);
    await p.click('.op-tw-ok'); await p.waitForTimeout(300); ok('нажали ещё раз — создана без этапа', await p.evaluate(() => { const c = __calls.find(x => x[0] === 'addProject'); return !!c && c[1].stage_id === null; })); });
  await step('ширина', async () => { await p.evaluate(() => __open('t4'));
    ok('подвал с «Дублировать» на 1366 — в одну строку и в пределах окна', await p.evaluate(() => new Set([...document.querySelectorAll('#op-tw .op-tw-foot>button')].map(x => Math.round(x.getBoundingClientRect().top + x.offsetHeight / 2))).size) === 1 && eq(await p.evaluate(LOOK, '#op-tw .op-tw-foot button'), []), await p.evaluate(LOOK, '#op-tw .op-tw-foot button')); });
  await p.context().close();

  console.log('[5] телефон');
  await step('телефон', async () => { const m = await planner({ w: 390, h: 844, touch: true }); await m.evaluate(() => { __set('t4', { review_by: 'u3', recur: null, due_date: '2026-12-10' }); });
    await m.evaluate(() => __open('t4')); ok('подвал задачи не шире экрана', eq(await m.evaluate(LOOK, '#op-tw .op-tw-foot button'), []), await m.evaluate(LOOK, '#op-tw .op-tw-foot button'));
    await m.locator('#op-tw-dup').tap(); await m.waitForTimeout(400); ok('окно копии не шире экрана, заголовок и переключатель целы', eq(await m.evaluate(LOOK, '#op-tw .op-tw-h>*,#op-tw .dup-n,#op-tw .op-tw-foot button'), []) && (await m.evaluate(() => __win())).head === 'Копия задачи', await m.evaluate(LOOK, '#op-tw .op-tw-h>*,#op-tw .dup-n,#op-tw .op-tw-foot button'));
    if (SHOT) await m.screenshot({ path: SHOT + '/phone.png' }); await m.context().close(); });

  console.log('[6] окно задачи в проекте');
  await step('проект', async () => { const c = await b.newContext({ viewport: { width: 1366, height: 768 }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' }), q = await c.newPage(); q.setDefaultTimeout(5000); q.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await q.goto(URL + '?demo=full', { waitUntil: 'domcontentloaded' }); await q.waitForFunction(() => document.getElementById('app-ag').classList.contains('on') && PROJECTS.length > 5 && TEAM.length > 1, null, { timeout: 25000 });
    const id = await q.evaluate(async () => { const row = DEMO_DB.project_tasks.find(t => t.project_id && t.status !== 'done' && PROJECTS.some(p => p.id === t.project_id && p.status === 'active')), st = DEMO_DB.project_stages.filter(s => s.project_id === row.project_id); st[0].status = 'active'; const m = TEAM.slice(0, 2).map(x => x._id);
      Object.assign(row, { title: 'Макет афиши', status: 'active', stage_id: st[0].id, description: '<p>Два варианта</p>', assignee_id: m[0], assignees: m, review_by: m[1], review_kind: 'pm', due_date: '2099-03-01', due_time: '12:00', priority: 'urgent', difficulty: 'easy', time_spent: 777, timer_started: null,
        subtasks: [{ id: 'a', title: 'Эскиз', done: true }, { id: 'b', title: 'Печать', done: false }], attachments: [{ type: 'link', url: 'https://example.com/a', name: 'Референс' }] });
      openProject(PROJECTS.findIndex(p => p.id === row.project_id)); await tLoadProjectWork(row.project_id); pdTab('kanban'); OP.team = []; OP.loaded = false; await pdTaskEdit(row.id); window.__n = () => DEMO_DB.project_tasks.length; window.__n0 = __n(); window.__m = m; window.__id = row.id; return row.id; });
    await q.waitForTimeout(400); ok('подвал окна на 1366 — в пределах окна', eq(await q.evaluate(LOOK, '#ov-pd2 .tskm-f button'), []), await q.evaluate(LOOK, '#ov-pd2 .tskm-f button'));
    await q.click('#pd2-dup'); await q.waitForTimeout(400);
    const w = await q.evaluate(() => ({ eb: document.querySelector('.tskm-eyebrow span').textContent, t: _v('pd2-ttl'), b: document.querySelector('.tskm-fb .btn-add').textContent, n: __n() - __n0, sub: _pdSub.map(x => x.title + (x.done ? '+' : '')).join(), note: document.querySelector('.dup-n').innerText.replace(/\s+/g, ' ') }));
    ok('«копия задачи», то же название, подзадачи без галочек, в базе ничего нового', w.eb === 'копия задачи' && w.t === 'Макет афиши' && w.b === 'Создать копию' && w.n === 0 && w.sub === 'Эскиз,Печать', w); ok('проверяющий назван: своего поля в этом окне у него нет', /Проверяющий в копии: \S+/.test(w.note), w.note);
    ok('строка о копии и подвал — в пределах окна', eq(await q.evaluate(LOOK, '.dup-n,.tskm-f button'), []), await q.evaluate(LOOK, '.dup-n,.tskm-f button')); await q.click('.tskm-fb .btn-add'); await q.waitForTimeout(900);
    const r = await q.evaluate(() => { const L = DEMO_DB.project_tasks.filter(t => t.title === 'Макет афиши' && t.id !== __id), o = DEMO_DB.project_tasks.find(t => t.id === __id), t = L[0]; return { k: L.length, t, same: t && t.project_id === o.project_id && t.stage_id === o.stage_id, who: t && t.assignees.join() === __m.join(), rv: t && t.review_by === __m[1], src: [o.status, o.time_spent, o.subtasks[0].done] }; });
    ok('создана одна задача в том же проекте и этапе, с теми же людьми и проверяющим', r.k === 1 && r.same && r.who && r.rv, r);
    ok('статус «Ожидание», время ноль, срок 01.03 12:00, описание, приоритет, сложность, подзадачи и ссылка на месте', r.t && r.t.status === 'wait' && !r.t.time_spent && r.t.due_date === '2099-03-01' && r.t.due_time === '12:00' && r.t.description === '<p>Два варианта</p>' && r.t.priority === 'urgent' && r.t.difficulty === 'easy' && r.t.subtasks.map(x => +x.done).join() === '0,0' && r.t.attachments.length === 1, r.t);
    ok('исходная: в работе, 777 секунд, галочка на месте', eq(r.src, ['active', 777, true]), r.src);
    await q.evaluate(id => pdTaskEdit(id), id); await q.waitForTimeout(300); await q.fill('#pd2-ttl', 'Макет афиши А2'); await q.fill('#pd2-subnew', 'Вёрстка'); await q.click('#pd2-dup'); await q.waitForTimeout(100);
    ok('правки не сохранены — окно спрашивает, а не меняется', await q.evaluate(() => !document.getElementById('pd2-dupask').hidden && _v('pd2-ttl')) === 'Макет афиши А2' && eq(await q.evaluate(LOOK, '#pd2-dupask *'), []), await q.evaluate(LOOK, '#pd2-dupask *'));
    await q.click('text="Сохранить и дублировать"'); await q.waitForTimeout(700); const s = await q.evaluate(() => { const o = DEMO_DB.project_tasks.find(t => t.id === __id); return [o.title, o.subtasks.length, _v('pd2-ttl'), _pdSub.length, document.querySelector('.tskm-eyebrow span').textContent]; });
    ok('сохранено вместе с недописанной подзадачей, копия открыта уже с правками', eq(s, ['Макет афиши А2', 3, 'Макет афиши А2', 3, 'копия задачи']), s);
    /* запись не прошла — копии нет; правки в исходной откатились, ошибка названа */
    const bad = await q.evaluate(async () => { pd2Close(); const zz = ms => new Promise(r => setTimeout(r, ms)), f = window.fetch, tt = []; const old = window.toast; window.toast = m => { tt.push(String(m)); return old(m); }; await pdTaskEdit(__id); await zz(250); document.getElementById('pd2-ttl').value = 'Не запишется';
      window.fetch = async (u, o) => /rpc\/update_project_task|project_tasks/.test(String(u.url || u)) && (o && o.method || u.method || 'GET') !== 'GET' ? new Response('{"message":"сбой"}', { status: 500, headers: { 'content-type': 'application/json' } }) : f(u, o);
      await pdTaskDup(__id, 'save'); await zz(500); window.fetch = f; window.toast = old; return { copy: !!document.querySelector('#ov-pd2.on .modal'), t: tt.join('|'), n: DEMO_DB.project_tasks.find(t => t.id === __id).title }; });
    ok('база не приняла правки — копия не открывается, об ошибке сказано', !bad.copy && /Ошибка/.test(bad.t) && bad.n === 'Макет афиши А2', bad);
    /* имена: я сам — из профиля; владелец, которого нет среди сотрудников, — из загруженной команды Планёрки */
    const nm = await q.evaluate(async () => { const zz = ms => new Promise(r => setTimeout(r, ms)), own = DEMO_DB.profiles.find(x => x.role === 'agency_owner'), mem = TEAM[0], row = DEMO_DB.project_tasks.find(t => t.id === __id), back = window.tMe, note = () => (document.querySelector('.dup-n') || {}).innerText || '', out = {};
      const go = async (me, by) => { window.tMe = () => me; OP.team = []; OP.loaded = false; row.review_by = by; row.review_kind = 'pm'; await tLoadProjectWork(row.project_id); await pdTaskEdit(__id); await zz(150); await pdTaskDup(__id, 'raw'); await zz(700); const r = note().replace(/\s+/g, ' '); pd2Close(); return r; };
      const M = { id: mem._id, full_name: mem.name, role: 'member', agency_id: own.agency_id, permissions: { projects: { view: true, edit: true, scope: 'all' } } };
      out.owner = await go(M, own.id); out.me = await go(Object.assign({}, own), own.id); window.tMe = back; return { out, own: own.full_name }; });
    ok('проверяющий — владелец, команда Планёрки ещё не загружена: назван по имени, а не «Сотрудник»', nm.out.owner.includes('Проверяющий в копии: ' + nm.own), nm); ok('проверяющий — я сам: своё имя', nm.out.me.includes('Проверяющий в копии: ' + nm.own), nm);

    console.log('[6а] бронь: одно окно — одна запись');
    const bk = await q.evaluate(async () => { const zz = ms => new Promise(r => setTimeout(r, ms)), f = window.fetch, B = () => DEMO_DB.bookings.filter(x => /^Проба/.test(x.title)), out = {}, mb = TEAM[0]._id, slow = ms => { window.fetch = async (u, o) => { if (/bookings|booking_members/.test(String(u.url || u))) await zz(ms); return f(u, o); }; };
      const form = t => { schNewBookingAt(new Date(2099, 0, 5).getTime()); document.getElementById('sch-title').value = t; schToggleMember(mb); }, press = () => document.querySelector('.sched-form-f .btn-add').click(), till = async c => { for (let i = 0; i < 80 && !c(); i++) await zz(50); };   /* ждём события, а не время: машина бывает медленной */
      slow(120); form('Проба 1'); press(); press(); out.dis = document.querySelector('.sched-form-f .btn-add').disabled; schSave(); await till(() => !document.querySelector('.bkf')); await zz(500); out.twice = B().filter(x => x.title === 'Проба 1').length;
      let k = 0; window.fetch = async (u, o) => /booking_members/.test(String(u.url || u)) && (o && o.method || 'GET') !== 'GET' && !k++ ? new Response('{"message":"обрыв"}', { status: 500, headers: { 'content-type': 'application/json' } }) : f(u, o);
      form('Проба 2'); press(); await till(() => !document.querySelector('.sched-form-f .btn-add').disabled); out.open = !!document.querySelector('.bkf'); out.dis2 = document.querySelector('.sched-form-f .btn-add').disabled; press(); await till(() => !document.querySelector('.bkf')); await zz(200); const two = B().filter(x => x.title === 'Проба 2'); out.half = two.length; out.who = two.length && DEMO_DB.booking_members.filter(m => m.booking_id === two[0].id).map(m => m.member_id).join() === mb; out.shut = !document.querySelector('#ov-pd2.on .bkf');
      slow(300); form('Проба 3'); press(); await zz(50); _schFormClose(); form('Проба 4'); await zz(1600); out.other = !!document.querySelector('#ov-pd2.on .bkf') && document.getElementById('sch-title').value; out.three = B().filter(x => x.title === 'Проба 3').length; window.fetch = f; pd2Close(); return out; });
    ok('кнопку нажали трижды — бронь одна, пока пишем, кнопка погашена', bk.twice === 1 && bk.dis === true, bk); ok('участники не записались — окно открыто, кнопка снова работает', bk.open && bk.dis2 === false, bk);
    ok('нажали ещё раз — дописана та же бронь, вместе с участником, окно закрылось', bk.half === 1 && bk.who === true && bk.shut, bk); ok('поздний ответ не закрыл другую форму, открытую следом', bk.other === 'Проба 4' && bk.three === 1, bk);
    await q.evaluate(async () => { pd2Close(); const me = Object.assign({}, tMe(), { id: 'zz', role: 'member', is_director: false, is_pm: false, permissions: { projects: { view: true, edit: false, scope: 'all' } } }); window.tMe = () => me; await pdTaskEdit(__id); }); await q.waitForTimeout(300);
    ok('право только смотреть — кнопки в окне задачи нет', await q.evaluate(() => !!document.getElementById('pd2-ttl') && !document.getElementById('pd2-dup'))); await c.close(); });

  console.log('[7] бронь');
  const sch = async (o = {}) => { const c = await b.newContext({ viewport: { width: o.w || 1366, height: o.h || 768 }, timezoneId: 'Asia/Tashkent', hasTouch: !!o.touch, isMobile: !!o.touch, reducedMotion: 'reduce' }), q = await c.newPage(); q.setDefaultTimeout(4000); q.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    if (o.theme) await q.addInitScript(t => localStorage.setItem('dt-theme', t), o.theme); await q.clock.install({ time: new Date('2026-12-28T04:20:00Z') }); await q.goto(URL, { waitUntil: 'domcontentloaded' }); await q.waitForTimeout(900);
    await q.evaluate(ph => { document.getElementById('page-login').classList.add('hidden'); document.querySelectorAll('.app').forEach(e => e.classList.remove('on')); document.getElementById('app-ag').classList.add('on'); if (ph) document.body.classList.add('m-app'); window.LIVE = false; window.__t = []; window.toast = t => __t.push(t); window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => __me; window.ME = __me;
      TEAM.length = 0; TEAM.push({ _id: 'u2', name: 'Мираншах', color: '#37E6C8', perms: {} }, { _id: 'u3', name: 'Стажёр', color: '#8A8FFF', perms: { projects: { scope: 'assigned' } } }); window.TEAM_ARCHIVED = [{ _id: 'u4', name: 'Ассистент', archived_at: '2026-01-01' }];
      PROJECTS = [{ id: 'p1', name: 'DeTroyd System', status: 'active', _stages: [], _tasks: [], _team: [{ _id: 'u2' }, { _id: 'u3' }] }, { id: 'p2', name: 'DTR SYSTEM', status: 'done', _stages: [], _tasks: [], _team: [] }]; const at = (y, m, d, h, i) => new Date(y, m, d, h, i || 0).getTime(), P = (...a) => a.map(x => ({ id: x[0], name: x[1], color: '#37E6C8' }));
      window.BOOKINGS = [{ id: 'b1', title: 'Съёмка каталога', kind: 'shoot', status: 'done', projId: 'p1', projName: 'DeTroyd System', location: 'Студия', note: 'Взять свет', attachments: [{ type: 'file', path: 'AG/2_plan.pdf', name: 'План', size: 5, expiry: 86400 }], startsAt: at(2027, 0, 31, 22, 30), endsAt: at(2027, 1, 1, 1, 0), members: P(['u2', 'Мираншах'], ['u3', 'Стажёр'], ['u4', 'Ассистент']), createdBy: 'u1' },
        { id: 'b2', title: 'Планёрка', kind: 'meeting', status: 'cancelled', projId: 'p2', projName: 'DTR SYSTEM', location: '', note: '', attachments: [], allDay: true, startsAt: Date.UTC(2026, 11, 1), endsAt: Date.UTC(2026, 11, 1, 23, 59), members: P(['u2', 'Мираншах']), createdBy: 'u2' }];
      window.__s = []; window.tBookingSave = (d, m, a) => { const z = x => { const q = new Date(x); return [q.getFullYear(), q.getMonth() + 1, q.getDate(), q.getHours(), q.getMinutes()].join('.'); }; __s.push({ id: d.id, t: d.title, k: d.kind, p: d.projId, st: d.status, a: z(d.startsAt), z: z(d.endsAt), utc: new Date(d.startsAt).toISOString(), all: d.allDay, l: d.location, n: d.note, m: m.join(), f: a }); }; }, !!o.touch); return q; };
  await step('бронь', async () => { const q = await sch(); await q.evaluate(() => schOpen('b1')); await q.waitForTimeout(300);
    ok('в карточке брони есть «Дублировать», подвал в пределах окна, автор читается', await q.evaluate(() => (document.querySelector('.sev-f .sev-dup') || {}).textContent) === 'Дублировать' && await q.evaluate(() => { const e = document.querySelector('.sev-f .by b'); return e.textContent === 'Нур-Ислам' && e.clientWidth > 40 && e.scrollWidth <= e.clientWidth; }) && eq(await q.evaluate(LOOK, '.sev-f>*'), []), await q.evaluate(LOOK, '.sev-f>*'));
    await q.click('.sev-f .sev-dup'); await q.waitForTimeout(400);
    const w = await q.evaluate(() => ({ h: document.querySelector('.sched-form-h').textContent, b: document.querySelector('.sched-form-f .btn-add').textContent, d: _schDate, t: [_schT1, _schT2].join('–'), days: [...document.querySelectorAll('#sch-dupd button')].map(x => x.dataset.d + ' ' + x.innerText.replace(/\s+/g, ' ')), s: __s.length, note: (document.querySelector('.dup-n') || {}).innerText }));
    ok('открыта «Копия брони» с той же датой и временем, до сохранения в базе ничего', w.h === 'Копия брони' && w.b === 'Создать копию' && w.d === '2027-01-31' && w.t === '22:30–01:00' && w.s === 0, w);
    ok('рядом «Завтра» 29.12, «Через неделю» 07.02, «Через месяц» 28.02', eq(w.days, ['2026-12-29 Завтра 29 дек', '2027-02-07 Через неделю 7 фев', '2027-02-28 Через месяц 28 фев']), w.days);
    ok('архивный участник не перенесён, имя названо', /Не перенесли[^:]*: *Ассистент/.test(String(w.note).replace(/\s+/g, ' ')), w.note);
    await q.click('#sch-dupd button >> nth=1'); ok('нажали «Через неделю» — дата 7 февраля, кнопка отмечена', await q.innerText('#sch-date-lbl') === '7 фев 2027' && await q.evaluate(() => document.querySelector('#sch-dupd .on').dataset.d) === '2027-02-07');
    ok('окно копии в пределах экрана, надписи от 14 px', eq(await q.evaluate(LOOK, '.bkf-dup button,.dup-n,.sched-form-f button'), []), await q.evaluate(LOOK, '.bkf-dup button,.dup-n,.sched-form-f button')); if (SHOT) await q.screenshot({ path: SHOT + '/booking.png' });
    await q.click('.sched-form-f .btn-add'); const s = await q.evaluate(() => __s.pop());
    ok('сохраняется новой записью: 07.02 22:30 – 08.02 01:00, те же 2 ч 30 мин', s && s.id === null && s.a === '2027.2.7.22.30' && s.z === '2027.2.8.1.0', s);
    ok('название, вид, проект, место, заметка, участники и файл — те же; статус «Подтверждено»', s && s.t === 'Съёмка каталога' && s.k === 'shoot' && s.p === 'p1' && s.l === 'Студия' && s.n === 'Взять свет' && s.m === 'u2,u3' && s.f.length === 1 && s.f[0].path === 'AG/2_plan.pdf' && s.st === 'busy', s);
    await q.evaluate(() => { PROJECTS[0]._team = [{ _id: 'u2' }]; schDup('b1'); }); ok('участнику закрыт проект — в копию он не попал', await q.evaluate(() => _schMembers.join()) === 'u2');
    await q.evaluate(() => schDup('b2')); await q.waitForTimeout(100); const y = await q.evaluate(() => ({ days: [...document.querySelectorAll('#sch-dupd button')].map(x => x.dataset.d), d: _schDate, p: document.getElementById('sch-proj').value, note: document.querySelector('.dup-n').innerText.replace(/\s+/g, ' ') }));
    ok('о прошедшей дате сказано', /Дата уже прошла, выберите новую/.test(y.note), y.note); ok('бронь прошла: дата та же (01.12), неделя и месяц — от сегодня, 04.01 и 28.01', y.d === '2026-12-01' && eq(y.days, ['2026-12-29', '2027-01-04', '2027-01-28']), y); ok('проект завершён — копия без проекта, и об этом сказано', y.p === '' && /Проект завершён, копия без него: DTR SYSTEM/.test(y.note), y);
    await q.click('#sch-dupd button >> nth=0'); ok('выбрали «Завтра» — пояснение о прошедшей дате ушло', await q.evaluate(() => document.querySelector('.dup-n [data-n="past"]').offsetParent === null)); await q.click('.sched-form-f .btn-add'); const a = await q.evaluate(() => __s.pop()); ok('«Весь день» остаётся «весь день», на 29.12', a && a.all && a.utc === '2026-12-29T00:00:00.000Z' && a.st === 'busy', a);
    await q.evaluate(() => { schNewBooking(); }); ok('у обычной новой брони быстрых дат копии нет', await q.evaluate(() => !document.getElementById('sch-dupd') && document.querySelector('.sched-form-h').textContent) === 'Новая бронь');
    await q.evaluate(() => { schEdit('b1'); }); ok('правка брони — прежняя: та же запись, статус «Проведено»', await q.evaluate(() => _schEditId === 'b1' && document.getElementById('sch-status-v').value === 'done' && document.querySelector('.sched-form-h').textContent) === 'Редактировать бронь');
    await q.evaluate(() => { window.__me = { id: 'u2', role: 'member', agency_id: 'AG', permissions: { calendar: { view: false, edit: false }, projects: { view: true, edit: false } } }; schOpen('b1'); }); ok('расписание закрыто — кнопки нет', await q.evaluate(() => !!document.querySelector('.sev') && !document.querySelector('.sev-f .sev-dup'))); await q.context().close(); });
  for (const w of [1366, 1024]) await step('подвал карточки ' + w, async () => { const q = await sch({ w, theme: 'glass' }); await q.evaluate(() => { document.body.classList.add('dm-able'); schOpen('b1'); }); await q.waitForTimeout(300);
    const r = await q.evaluate(() => [...document.querySelectorAll('.sev-f>button')].map(x => { const q = x.getBoundingClientRect(); return [Math.round(q.top), Math.round(q.height)].join(); })); ok('карточка брони на ' + w + ': пять кнопок в один ряд, одной высоты', r.length === 5 && new Set(r).size === 1 && eq(await q.evaluate(LOOK, '.sev-f>*'), []), [r, await q.evaluate(LOOK, '.sev-f>*')]); await q.context().close(); });
  await step('бронь на телефоне', async () => { const q = await sch({ w: 390, h: 844, touch: true }); await q.evaluate(() => schOpen('b1')); await q.waitForTimeout(300); ok('карточка брони на телефоне: кнопки в пределах экрана', eq(await q.evaluate(LOOK, '.sev-f>*'), []), await q.evaluate(LOOK, '.sev-f>*')); if (SHOT) { await q.evaluate(() => { document.querySelector('.modal.sev').scrollTop = 9999; }); await q.waitForTimeout(100); await q.screenshot({ path: SHOT + '/phone-card.png' }); }
    await q.evaluate(() => schDup('b1')); await q.waitForTimeout(300); ok('копия брони на телефоне: быстрые даты помещаются', eq(await q.evaluate(LOOK, '.bkf-dup button,.dup-n,.sched-form-f button'), []), await q.evaluate(LOOK, '.bkf-dup button,.dup-n,.sched-form-f button')); if (SHOT) await q.screenshot({ path: SHOT + '/phone-booking.png' }); await q.context().close(); });

  ok('ошибок страницы нет', !errs.length, errs.slice(0, 4));
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', String(e).slice(0, 600)); process.exit(2); });
