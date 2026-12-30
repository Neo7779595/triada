/* probe_daydrag — «Мой день»: строки носят между «Планом на сегодня», «Можно взять» и «Поставил я — другим» мышью, пальцем и с клавиатуры.

   База — op_fake.js: 14.12.2026 12:00, вошёл Нур-Ислам (u1). На бумаге:
     план — съёмка t4 (сегодня 15:00) и запуск t6 (сегодня 18:00, идёт таймер, в плане с местом 1024); «Можно взять» — тендер t1 (18 дек);
     «Поставил я — другим» — среди прочих акт с банком t2 (дело, Мираншах, 16 дек), контент-план t3 (проект, Стажёр), макеты t8 (на проверке), аренда t9 (готово).
     План стоит по сроку: тендер (18 дек) встаёт третьим, акт (16 дек) — третьим. Снятая руками съёмка — в «Можно взять» до 15.12, строка плана со вчерашним днём 13.12.
     Передал — исполнитель Стажёр (u3), проверяющий я; забрал себе — исполнитель и проверяющий я, «Вернуть» ставит как было. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 800) : '')); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), SHOT = process.env.DR_SHOTS;

(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (o = {}) => { const c = await b.newContext({ viewport: { width: o.w || 1366, height: o.h || 768 }, timezoneId: 'Asia/Tashkent', hasTouch: !!o.touch, isMobile: !!o.touch, reducedMotion: o.calm ? 'reduce' : 'no-preference' }), p = await c.newPage(); p.setDefaultTimeout(4000); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    if (o.theme) await p.addInitScript(t => localStorage.setItem('dt-theme', t), o.theme);
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded', timeout: 20000 }); await p.waitForTimeout(1200); await p.evaluate(OP_FAKE, NOW); await p.waitForTimeout(300);
    await p.evaluate(() => { __db.tasks.find(t => t.id === 't4').assignees = ['u1']; const real = Object.assign({}, OP_IO);
      ['dayAdd', 'dayPutMany', 'updAgency', 'projPatch'].forEach(k => { OP_IO[k] = async (...a) => { if (window.__no === k) { __calls.push([k + '!']); throw new Error('Failed to fetch'); } return real[k](...a); }; });
      OP_IO.dayAdd = async (id, day, pos) => { __calls.push(['dayAdd', id, day, pos]); if (window.__gate && window.__gate[id]) await window.__gate[id]; if (window.__no === 'dayAdd') throw new Error('Failed to fetch'); const d = { task_id: id, day, pos }; __db.day = __db.day.filter(x => x.task_id !== id).concat(d); return d; };
      window.__W = () => __calls.filter(c => /^(dayAdd|dayPutMany|dayDel|updAgency|projPatch|place|moveProject|notify)/.test(c[0]));
      window.__L = () => { const l = z => [...document.querySelectorAll('.op-day [data-dz="' + z + '"] [data-tid].op-prow,.op-day [data-dz="' + z + '"] [data-tid].op-trow')].map(r => r.dataset.tid).join(); return { plan: l('plan'), take: l('take'), given: l('given') }; };
      window.__reset = async () => { __calls.length = 0; window.__toasts = []; };
      window.__fresh = async () => { if (document.getElementById('op-tw')) opTwClose(); opAuToastHide(); await opLoad(true); opPaint(); __reset(); }; opSetView('day'); return __fresh(); });
    await p.waitForTimeout(400); return p; };
  const R = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, t: r.top, b: r.bottom, h: r.height }; }, sel);
  const row = id => '.op-day [data-tid="' + id + '"]:is(.op-prow,.op-trow)', Z = z => '.op-day [data-dz="' + z + '"]';
  const L = p => p.evaluate(() => __L()), W = p => p.evaluate(() => __W()), T = p => p.evaluate(() => (window.__toasts || []).join('|'));
  /* взяли за название и повели; mid — что на экране, пока держат */
  const drag = async (p, id, to, mid, at) => { await p.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'nearest' }), row(id)); await p.waitForTimeout(200); await p.waitForFunction(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return !document.querySelector('.op-scr') && e.contains(document.elementFromPoint(r.left + 12, r.top + r.height / 2)); }, row(id) + ' .op-prow-t');   /* пока список листается, строки не ловят мышь (.op-scr) */
    const a = await R(p, row(id) + ' .op-prow-t'), z = await R(p, to); await p.mouse.move(a.l + 12, a.y); await p.mouse.down(); await p.mouse.move(a.l + 20, a.y + 6, { steps: 2 }); await p.mouse.move(at ? at.x : z.x, at ? at.y : z.t + 60, { steps: 8 }); await p.waitForTimeout(230); const m = mid ? await mid() : null; await p.mouse.up(); return m; };
  const step = async (n, f) => { try { await f(); } catch (e) { ok(n, false, String(e).slice(0, 260)); } };
  let p = await open();

  console.log('[1] «Можно взять» → план');
  await step('взять', async () => { ok('на старте: план t4, t6; взять можно t1', eq([(await L(p)).plan, (await L(p)).take], ['t4,t6', 't1']), await L(p));
    const m = await drag(p, 't1', Z('plan'), () => p.evaluate(() => { const g = document.querySelector('.op-dd-ghost'), ph = [...document.querySelectorAll('.op-day .op-ph')], r = document.querySelector('.op-day [data-tid="t1"]'), z = k => document.querySelector('[data-dz="' + k + '"]').className;
      return { ghost: !!g && /px/.test(g.style.translate), src: r.offsetParent === null, ph: ph.length, at: ph[0] && ph[0].previousElementSibling && ph[0].previousElementSibling.dataset.tid, h: ph[0] && ph[0].offsetHeight > 40, on: / dz-on/.test(z('plan')), giv: / dz-ok/.test(z('given')) }; }));
    ok('пока несут: копия едет за курсором, сама строка убрана, в плане раздвинулось место после t6 (срок 18 дек — третьим), блок подсвечен', m.ghost && m.src && m.ph === 1 && m.at === 't6' && m.h && m.on && m.giv, m);
    const f = await p.evaluate(() => ({ l: __L(), fly: document.querySelectorAll('.op-dd-fly').length, op: document.querySelector('.op-day-plan [data-tid="t1"]').style.opacity })); ok('отпустили — строка уже в плане и доезжает до места', f.l.plan === 't4,t6,t1' && f.fly === 1 && f.op === '0', f);
    await p.waitForTimeout(450); ok('доехала: копий, гнёзд и подсветки не осталось, строка видна', await p.evaluate(() => !document.querySelector('.op-dd-fly,.op-ph,.op-td-ghost,.dz-on,.dz-ok,.dz-no') && getComputedStyle(document.querySelector('.op-day-plan [data-tid="t1"]')).opacity === '1' && !document.documentElement.classList.contains('op-td-on')));
    ok('в базу ушла одна запись — та же, что у «+»: план на 14.12, место 2048', eq(await W(p), [['dayAdd', 't1', '2026-12-14', 2048]]), await W(p)); ok('щелчок после переноса окно задачи не открыл', await p.evaluate(() => !document.getElementById('op-tw'))); });
  await step('размер в руке', async () => { const size = () => p.evaluate(() => { const g = document.querySelector('.op-dd-ghost'), r = g.getBoundingClientRect(), i = z => { const b = document.querySelector('.op-day [data-dz="' + z + '"] .op-box-b'), c = getComputedStyle(b); return b.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); }; return { w: g.offsetWidth, h: g.offsetHeight, plan: Math.round(i('plan')), take: Math.round(i('take')), giv: Math.round(i('given')), l: r.left, r: r.right, t: r.top, b: r.bottom, play: !!g.querySelector('.op-play'), plus: !!g.querySelector('.op-plus'), q: !!g.querySelector('.op-dd-q'), ph: (document.querySelector('.op-ph') || {}).offsetHeight, over: g.scrollWidth - g.clientWidth }; });
    await p.evaluate(() => __fresh()); await p.waitForTimeout(250); const s = await R(p, row('t4') + ' .op-prow-t'), take = await R(p, Z('take')), giv = await R(p, Z('given')), pl = await R(p, Z('plan')), inside = (q, x, y) => x >= q.l && x <= q.r && y >= q.t && y <= q.b;
    await p.mouse.move(s.l + 12, s.y); await p.mouse.down(); await p.mouse.move(s.l + 30, s.y + 8, { steps: 3 }); await p.waitForTimeout(80); const q0 = await size(); await p.mouse.move(take.x, take.t + 90, { steps: 8 }); await p.waitForTimeout(60); const mid = await size(); await p.waitForTimeout(350); const q1 = await size();
    ok('поднесли широкую строку плана к «Можно взять» — она стала шириной с этот блок и с кнопкой «+»', q0.w > q1.w + 60 && Math.abs(q1.w - q1.take) <= 2 && q1.plus && !q1.play && q1.over <= 1, [q0, q1]); ok('курсор остался на карточке, гнездо — её высоты', inside(q1, take.x, take.t + 90) && Math.abs(q1.ph - q1.h) <= 2, q1); ok('карточка стоит ровно по блоку и за экран не выходит', await p.evaluate(() => { const g = document.querySelector('.op-dd-ghost').getBoundingClientRect(), h = document.querySelector('.op-ph').getBoundingClientRect(); return Math.abs(g.left + g.width / 2 - h.left - h.width / 2) <= 16 && g.right <= innerWidth; })); ok('меняется плавно, а не скачком', mid.w > q1.w && mid.w < q0.w + 2, [q0.w, mid.w, q1.w]);
    await p.mouse.move(giv.x, giv.t + 80, { steps: 6 }); await p.waitForTimeout(400); const q2 = await size(); ok('над «Поставил я — другим» — по его ширине, со знаком вопроса вместо человека', Math.abs(q2.w - q2.giv) <= 2 && q2.q && inside(q2, giv.x, giv.t + 80), q2);
    await p.mouse.move(pl.x, s.y, { steps: 8 }); await p.waitForTimeout(400); const q3 = await size(); ok('вернули к плану — снова широкая, со своим таймером', Math.abs(q3.w - q0.w) <= 2 && q3.play && !q3.plus && inside(q3, pl.x, s.y), q3); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(350);
    const u = await R(p, row('t1') + ' .op-prow-t'); await p.mouse.move(u.l + 12, u.y); await p.mouse.down(); await p.mouse.move(u.l + 30, u.y + 6, { steps: 3 }); await p.mouse.move(pl.x, pl.t + 200, { steps: 8 }); await p.waitForTimeout(400); const q4 = await size(); ok('из «Можно взять» в план — расширилась под план', Math.abs(q4.w - q4.plan) <= 2 && q4.play && inside(q4, pl.x, pl.t + 200), q4); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(350); ok('отменили — копий не осталось, ничего не записано', await p.evaluate(() => !document.querySelector('.op-td-ghost,.op-ph,.op-dd-fly')) && eq(await W(p), []), await W(p)); });
  await step('место среди одного срока', async () => {
    await p.evaluate(() => { const mk = (id, title) => Object.assign(JSON.parse(JSON.stringify(__db.tasks.find(t => t.id === 't1'))), { id, title, due_date: null, board_pos: 9000 }); __db.tasks.push(mk('ta', 'Альбом'), mk('tb', 'Буклет'), mk('tc', 'Визитка')); __db.day.push({ task_id: 'ta', day: '2026-12-14', pos: 3072 }, { task_id: 'tb', day: '2026-12-14', pos: 4096 }, { task_id: 'tc', day: '2026-12-11', pos: 1024 }); return __fresh(); });
    ok('без срока: два в плане, «Визитка» с 11.12 — в «Можно взять»', (await L(p)).plan === 't4,t6,t1,ta,tb' && (await L(p)).take === 'tc', await L(p));
    await p.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'nearest' }), row('tb')); await p.waitForTimeout(200); const tb = await R(p, row('tb')); await drag(p, 'tc', Z('plan'), null, { x: tb.x, y: tb.t + 6 }); await p.waitForTimeout(400);
    ok('положили между «Альбомом» и «Буклетом» — там и стоит: 1024, 2048, 3072 одной записью', (await L(p)).plan === 't4,t6,t1,ta,tc,tb' && eq((await W(p)).map(c => [c[0], c[1]]), [['dayPutMany', [['ta', 1024], ['tc', 2048], ['tb', 3072]]]]), [await L(p), await W(p)]);
    await p.evaluate(() => { __db.tasks = __db.tasks.filter(t => !/^t[abc]$/.test(t.id)); __db.day = [{ task_id: 't6', day: '2026-12-14', pos: 1024 }]; return __fresh(); }); });

  console.log('[2] план → «Можно взять»');
  await step('убрать', async () => {
    await drag(p, 't4', Z('take')); await p.waitForTimeout(450); const w = await W(p), l = await L(p);
    ok('съёмка со сроком сегодня ушла из плана и стоит первой в «Можно взять»', l.plan === 't6' && l.take === 't4,t1' && /Убрали из плана · 1/i.test(await p.innerText(Z('take'))), l);
    ok('снятие запомнено: одна строка плана со вчерашним днём и отрицательным местом, сама задача не тронута', w.length === 1 && w[0][0] === 'dayAdd' && w[0][1] === 't4' && w[0][2] === '2026-12-13' && w[0][3] < 0, w); ok('сказано, что она там до завтра', /До завтра останется в «Можно взять»/.test(await T(p)), await T(p));
    await p.evaluate(() => __fresh()); ok('обновили страницу — в план сама не вернулась', eq(await L(p).then(x => [x.plan, x.take]), ['t6', 't4,t1']), await L(p));
    await p.evaluate(() => { OP.nowOverride = '2026-12-15T09:00:00+05:00'; return __fresh(); }); ok('наступило 15.12 — съёмка снова в плане (просрочена), «Убрали из плана» пусто', (await L(p)).plan.split(',').includes('t4') && !/Убрали из плана/i.test(await p.innerText(Z('take'))), await L(p));
    await p.evaluate(n => { OP.nowOverride = n; return __fresh(); }, NOW); await p.click(row('t4') + ' .op-plus'); await p.waitForTimeout(300); ok('«+» возвращает её в план', (await L(p)).plan === 't4,t6', await L(p));
    await p.evaluate(() => { __db.day = [{ task_id: 't6', day: '2026-12-14', pos: 1024 }]; return __fresh(); }); });

  console.log('[3] план → «Поставил я — другим»');
  await step('передать', async () => {
    const run = await p.evaluate(() => __db.tasks.find(t => t.id === 't6').timer_started);
    await drag(p, 't6', Z('given')); await p.waitForTimeout(500);
    const w = await p.evaluate(() => ({ h: document.querySelector('#op-tw .op-tw-h h3').textContent, who: OP.tw.who, rv: OP.tw.rv, pick: [...document.querySelectorAll('#op-tw .op-tw-pick .op-qp-o')].map(x => x.dataset.k), foc: !!document.activeElement.closest('.op-tw-pick'), btn: document.querySelector('.op-tw-ok').textContent, first: document.querySelector('[data-dz="given"] .op-trow').className, l: __L() }));
    ok('открылось окно «Передать задачу»: список людей раскрыт, я снят и в списке меня нет, проверяющий — я', w.h === 'Передать задачу' && w.btn === 'Передать' && eq(w.who, []) && w.rv === 'u1' && eq(w.pick.sort(), ['who-u2', 'who-u3']) && w.foc, w);
    ok('строка ждёт в «Поставил я — другим», в базе ничего не записано', /op-dd-wait/.test(w.first) && w.l.given.split(',')[0] === 't6' && w.l.plan === 't4' && !(await W(p)).length, [w, await W(p)]);
    if (SHOT) await p.screenshot({ path: SHOT + '/give-dark.png' });
    await p.click('.op-tw-ok'); ok('«Передать» без человека — просит выбрать, ничего не пишет', /Выберите, кому передать задачу/.test(await T(p)) && !(await W(p)).length && await p.evaluate(() => !!document.getElementById('op-tw')), await T(p));
    await p.evaluate(() => opTwClose()); await p.waitForTimeout(60); const back = await p.evaluate(() => [__L().plan, document.querySelectorAll('.op-dd-fly').length]); await p.waitForTimeout(400);
    ok('закрыли, никого не выбрав, — строка едет назад на своё место, записей нет', eq(back, ['t4,t6', 1]) && !(await W(p)).length && (await L(p)).plan === 't4,t6', [back, await W(p), await L(p)]);
    await drag(p, 't6', Z('given')); await p.waitForTimeout(500); await p.click('#op-tw [data-k="who-u3"]'); await p.click('.op-tw-ok'); await p.waitForTimeout(400);
    const c = await W(p), l = await L(p); ok('выбрали Стажёра — одна запись задачи: исполнитель u3, проверяющий u1, больше ничего', eq(c.filter(x => x[0] !== 'notify'), [['projPatch', 't6', { assignee_id: 'u3', assignees: ['u3'], review_by: 'u1', review_kind: 'pm' }]]), c);
    ok('новому исполнителю ушло «новая задача», как при обычной смене', eq(c.filter(x => x[0] === 'notify').map(x => [x[1], x[2]]), [['u3', 'new_task']]), c.length); ok('строка — первой в «Поставил я — другим», в плане её нет', l.given.split(',')[0] === 't6' && l.plan === 't4', l);
    const t6 = await p.evaluate(() => __db.tasks.find(t => t.id === 't6')); ok('таймер, срок, статус и проект не тронуты', t6.timer_started === run && t6.due_date === '2026-12-14' && t6.due_time === '18:00' && t6.status === 'active' && t6.project_id === 'p2', t6);
    await p.evaluate(run => { Object.assign(__db.tasks.find(t => t.id === 't6'), { assignee_id: 'u1', assignees: [], review_by: null, review_kind: null, timer_started: run }); return __fresh(); }, run); });

  await step('проверяющий в окне', async () => { await p.evaluate(() => { Object.assign(__db.tasks.find(t => t.id === 't6'), { review_by: null, review_kind: 'client' }); return __fresh(); }); await drag(p, 't6', Z('given')); await p.waitForTimeout(500); const rv = await p.innerText('#op-tw-rv'); await p.click('#op-tw [data-k="who-u3"]'); await p.click('.op-tw-ok'); await p.waitForTimeout(400);
    const c = (await W(p)).find(x => x[0] === 'projPatch'); ok('раньше задачу проверял клиент: в окне стоит тот, кого сохраним, — я', /Нур-Ислам/.test(rv) && c && c[2].review_by === 'u1' && c[2].review_kind === 'pm', [rv, c]);
    await p.evaluate(() => { Object.assign(__db.tasks.find(t => t.id === 't6'), { assignee_id: 'u1', assignees: [], review_by: null, review_kind: null }); return __fresh(); }); });

  console.log('[4] «Поставил я — другим» → план');
  await step('забрать', async () => {
    await drag(p, 't2', Z('plan')); await p.waitForTimeout(500); let c = await W(p), l = await L(p);
    ok('акт с банком в плане, по сроку третьим; исполнитель и проверяющий — я', l.plan === 't4,t6,t2' && eq(c[0], ['updAgency', 't2', { assignee_id: 'u1', assignees: ['u1'], review_by: 'u1', review_kind: 'pm' }]) && c[1][0] === 'dayAdd' && c[1][1] === 't2' && c[1][2] === '2026-12-14' && c.length === 2, [l, c]);
    ok('прежнему исполнителю ничего не шлём — как при обычной смене', !c.some(x => x[0] === 'notify')); const t = await p.evaluate(() => (document.getElementById('op-atoast') || {}).innerText || ''); ok('подсказка: чья была и «Вернуть»', /Задача теперь ваша:\s*Сверить акт с банком/.test(t) && /Раньше была у:\s*Мираншах/.test(t) && /Вернуть/.test(t), t);
    if (SHOT) await p.screenshot({ path: SHOT + '/undo-dark.png' });
    await p.evaluate(() => __reset()); await p.click('#op-atoast .op-at-u'); await p.waitForTimeout(450); c = await W(p); l = await L(p);
    ok('«Вернуть» — всё как было: исполнитель Мираншах, проверяющего нет, строка в «Поставил я — другим»', eq(c, [['updAgency', 't2', { assignee_id: 'u2', assignees: [], review_by: null, review_kind: null }]]) && l.plan === 't4,t6' && l.given.split(',').includes('t2'), [c, l]);
    await p.evaluate(() => __fresh()); });

  console.log('[5] куда нельзя');
  await step('запреты', async () => {
    const no = async (id, to, re, name) => { const m = await drag(p, id, Z(to), () => p.evaluate(z => ({ no: document.querySelector('[data-dz="' + z + '"]').classList.contains('dz-no'), say: (document.querySelector('.op-dd-say:not([hidden])') || {}).textContent || '' }), to)); await p.waitForTimeout(400); const l = await L(p);
      ok(name, m.no && re.test(m.say) && re.test(await T(p)) && !(await W(p)).length && l.plan === (id === 't4' ? l.plan : 't4,t6'), [m, await T(p), await W(p), l]); await p.evaluate(() => __reset()); };
    await no('t8', 'plan', /на утверждении/, 'задача на утверждении: план приглушён, причина видна, пока держат, и после; ничего не записано');
    await no('t9', 'plan', /Готовую задачу не переносим/, 'готовую задачу в план не взять'); await no('t2', 'take', /сначала возьмите в план/, 'чужую задачу в «Можно взять» не положить');
    await p.evaluate(() => { window.__me = { id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG', permissions: { projects: { view: true, edit: false } } }; window.ME = window.__me; __db.tasks.find(t => t.id === 't4').assignees = ['u1', 'u2']; __db.day = []; return __fresh(); });
    ok('у сотрудника без прав в плане своё: созвон (просрочен) и съёмка', (await L(p)).plan === 't5,t4', await L(p));
    await no('t4', 'given', /Исполнителя меняет ведущий проекта или руководитель/, 'сотрудник без права править проект передать задачу не может'); const m = await drag(p, 't5', Z('given'), () => p.evaluate(() => (document.querySelector('.op-dd-say:not([hidden])') || {}).textContent)); await p.waitForTimeout(300); ok('и дело агентства тоже: ставят владелец, директор и PM', /владелец, директор и PM/.test(m) && !(await W(p)).length, m);
    await p.evaluate(() => { window.__me = { id: 'u3', full_name: 'Стажёр', role: 'member', is_pm: true, agency_id: 'AG', permissions: { projects: { view: true, edit: false } } }; window.ME = window.__me; Object.assign(__db.tasks.find(t => t.id === 't7'), { due_date: '2026-12-14', created_by: 'u3' }); return __fresh(); });
    await drag(p, 't7', Z('given')); await p.waitForTimeout(500); const pm = await p.evaluate(() => ({ rv: OP.tw && OP.tw.rv, t: (document.querySelector('#op-tw .op-tw-side') || {}).innerText || '' })); ok('PM передаёт дело агентства, но проверяющим себя база ему не даёт — сказано в окне', pm.rv === '' && /Проверяющим дела агентства себя ставит только владелец или директор/.test(pm.t), pm);
    await p.evaluate(() => { opTwClose(); Object.assign(__db.tasks.find(t => t.id === 't7'), { created_by: 'u1' }); return __fresh(); }); await p.waitForTimeout(400);
    for (const vis of ['participants', 'team']) { await p.evaluate(v => { __db.tasks.find(t => t.id === 't7').visibility = v; return __fresh(); }, vis); const q = await drag(p, 't7', Z('given'), () => p.evaluate(() => [document.querySelector('[data-dz="given"]').classList.contains('dz-no'), (document.querySelector('.op-dd-say:not([hidden])') || {}).textContent])); await p.waitForTimeout(350);
      ok('PM не автор дела (' + (vis === 'team' ? 'видит вся команда' : 'видят участники') + ') — передать не может, причина сразу', q[0] && q[1] === 'Передать может автор, владелец или директор' && !(await W(p)).length && await p.evaluate(() => !document.getElementById('op-tw')) && (await L(p)).plan.includes('t7'), [q, await L(p)]); }
    await p.evaluate(() => { window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.ME = window.__me; __db.tasks.find(t => t.id === 't4').assignees = ['u1']; Object.assign(__db.tasks.find(t => t.id === 't7'), { due_date: '2026-12-17', created_by: 'u1' }); __db.day = [{ task_id: 't6', day: '2026-12-14', pos: 1024 }]; return __fresh(); }); });

  console.log('[6] база отказала');
  await step('ошибка', async () => { await p.waitForTimeout(500);
    await p.evaluate(() => { window.__no = 'dayAdd'; }); await drag(p, 't1', Z('plan')); await p.waitForTimeout(600); ok('план не записался — тендер вернулся в «Можно взять», причина названа', eq(await L(p).then(x => [x.plan, x.take]), ['t4,t6', 't1']) && /Не получилось/.test(await T(p)), [await L(p), await T(p)]);
    await p.evaluate(() => { window.__no = 'updAgency'; __reset(); }); await drag(p, 't2', Z('plan')); await p.waitForTimeout(600); const s = await p.evaluate(() => { const t = OP.tasks.find(x => x.id === 't2'); return [t.assignee_id, t.review_by, !!OP.busy.t2, !!document.getElementById('op-atoast')]; });
    ok('смена исполнителя не прошла — задача у Мираншаха, строка на месте, «Вернуть» не предлагаем', eq(s, ['u2', null, false, false]) && (await L(p)).given.split(',').includes('t2') && (await L(p)).plan === 't4,t6' && /Не получилось/.test(await T(p)), [s, await L(p), await T(p)]); await p.evaluate(() => { window.__no = ''; return __fresh(); }); });

  console.log('[6а] несколько записей сразу');
  await step('записи внахлёст', async () => {
    /* A — тендер t1 в план, B — съёмка t4 из плана; каждая ждёт своей отмашки */
    const go = (a, b, mid) => p.evaluate(async ([a, b, mid]) => { const zz = ms => new Promise(r => setTimeout(r, ms)), g = {}, mk = id => new Promise((ok, no) => { g[id] = { ok, no: () => no(new Error('Failed to fetch')) }; }); __db.day = [{ task_id: 't6', day: '2026-12-14', pos: 1024 }]; await __fresh(); window.__gate = { t1: mk('t1'), t4: mk('t4') }; Object.values(window.__gate).forEach(x => x.catch(() => {}));
      const r = document.querySelector('.op-day-plan').getBoundingClientRect(); opDdDrop('t1', 'take', 'plan', '', null, r); opDdDrop('t4', 'plan', 'take', '', null, r); await zz(300); const out = { at: __L(), mid: null };
      if (mid === 'load') { await opLoad(true); opPaint(); out.mid = __L(); }
      let late; if (mid === 'late') { const real = OP_IO.load, snap = await real(); OP_IO.load = async () => { OP_IO.load = real; await new Promise(r => { late = r; }); return snap; }; opLoad(true); await zz(20); }
      g.t1[a](); await zz(300); g.t4[b](); await zz(450); if (late) { late(); await zz(100); opPaint(); } out.end = __L(); out.t = __toasts.join('|'); window.__gate = null; await __fresh(); out.db = __L(); return out; }, [a, b, mid]);
    const pt = x => [x.plan, x.take]; let r = await go('no', 'ok'); ok('A отказала, B прошла: тендер вернулся, съёмка осталась в «Можно взять» — на экране то же, что в базе', eq(pt(r.at), ['t6,t1', 't4']) && eq(pt(r.end), ['t6', 't4,t1']) && eq(pt(r.db), ['t6', 't4,t1']), r);
    r = await go('ok', 'no'); ok('A прошла, B отказала: тендер в плане, съёмка вернулась', eq(pt(r.end), ['t4,t6,t1', '']) && eq(pt(r.db), ['t4,t6,t1', '']), r);
    r = await go('no', 'no'); ok('отказали обе — всё как было', eq(pt(r.end), ['t4,t6', 't1']) && eq(pt(r.db), ['t4,t6', 't1']), r);
    r = await go('ok', 'ok', 'load'); ok('список перечитали, пока шла запись, — строки не прыгнули назад', eq(pt(r.mid), ['t6,t1', 't4']) && eq(pt(r.end), ['t6,t1', 't4']), r);
    r = await go('no', 'ok', 'load'); ok('перечитали, а потом A отказала — вернулась только она', eq(pt(r.end), ['t6', 't4,t1']), r);
    r = await go('ok', 'ok', 'late'); ok('список начали читать до записи, а пришёл он после — записи целы', eq(pt(r.end), ['t6,t1', 't4']) && eq(pt(r.db), ['t6,t1', 't4']), r);
    r = await p.evaluate(async () => { const zz = ms => new Promise(r => setTimeout(r, ms)); __db.day = [{ task_id: 't6', day: '2026-12-14', pos: 1024 }]; await __fresh(); const real = OP_IO.updAgency; let go; const g = new Promise(r => { go = r; }); OP_IO.updAgency = async (...a) => { await g; return real(...a); };
      opDdDrop('t2', 'given', 'plan', '', null, document.querySelector('.op-day-plan').getBoundingClientRect()); await zz(300); await opLoad(true); opPaint(); const mid = __L(); go(); await zz(400); const end = __L(); OP_IO.updAgency = real; opAuToastHide(); Object.assign(__db.tasks.find(t => t.id === 't2'), { assignee_id: 'u2', assignees: [], review_by: null, review_kind: null }); __db.day = [{ task_id: 't6', day: '2026-12-14', pos: 1024 }]; await __fresh(); return { mid, end }; });
    ok('забираю себе, посреди записи список перечитали — строка остаётся в плане', r.mid.plan === 't4,t6,t2' && r.end.plan === 't4,t6,t2', r); });
  await step('пока несли, задача изменилась', async () => {
    await drag(p, 't6', Z('given'), () => p.evaluate(() => { [OP.tasks, __db.tasks].forEach(l => { const t = l.find(x => x.id === 't6'); t.status = 'review'; t.board_column_id = 'c4'; }); opPaint(); })); await p.waitForTimeout(500);
    ok('ушла на утверждение, пока несли, — окно не открылось, строка дома, причина названа', await p.evaluate(() => !document.getElementById('op-tw') && !OP.dayGive) && !(await W(p)).length && /Задача на утверждении/.test(await T(p)) && (await L(p)).plan === 't4,t6', [await T(p), await L(p)]);
    await p.evaluate(() => { const t = __db.tasks.find(x => x.id === 't6'); t.status = 'active'; t.board_column_id = 'c3'; return __fresh(); });
    await drag(p, 't4', Z('take'), () => p.evaluate(() => { [OP.tasks, __db.tasks].forEach(l => { const t = l.find(x => x.id === 't4'); t.assignee_id = 'u2'; t.assignees = ['u2']; }); opPaint(); })); await p.waitForTimeout(500);
    ok('отдали другому, пока несли, — в план и «Можно взять» не пишем, сказано почему', !(await W(p)).length && /Задачу уже передали другому/.test(await T(p)) && (await L(p)).plan === 't6' && (await L(p)).given.split(',').includes('t4'), [await T(p), await L(p)]);
    await p.evaluate(() => { const t = __db.tasks.find(x => x.id === 't4'); t.assignee_id = 'u1'; t.assignees = ['u1']; return __fresh(); }); });
  await step('то же место', async () => { await p.evaluate(() => { __db.tasks.find(x => x.id === 't6').due_time = '15:00'; __db.day = []; return __fresh(); }); const o = (await L(p)).plan.split(','), r = await R(p, row(o[0])); await drag(p, o[0], Z('plan'), null, { x: r.x + 60, y: r.t + 14 }); await p.waitForTimeout(400);
    ok('подняли и положили на то же место — записи нет', !(await W(p)).length && (await L(p)).plan === o.join(), [await W(p), await L(p)]); await p.evaluate(() => { __db.tasks.find(x => x.id === 't6').due_time = '18:00'; __db.day = [{ task_id: 't6', day: '2026-12-14', pos: 1024 }]; return __fresh(); }); });

  console.log('[7] рука и клавиатура');
  await step('мелочи', async () => {
    const g = await R(p, row('t4') + ' .op-play'); await p.mouse.move(g.x, g.y); await p.mouse.down(); await p.mouse.move(g.x + 60, g.y + 30, { steps: 4 }); ok('за кнопку строки её не берут', await p.evaluate(() => !document.querySelector('.op-td-ghost'))); await p.mouse.move(5, 5); await p.mouse.up();
    await p.click(row('t4') + ' .op-prow-t'); await p.waitForTimeout(250); ok('простое нажатие открывает задачу, как раньше', await p.evaluate(() => OP.tw && OP.tw.id) === 't4'); await p.evaluate(() => __fresh()); await p.waitForTimeout(300);
    const a = await R(p, row('t1') + ' .op-prow-t'), z = await R(p, Z('plan')); await p.mouse.move(a.l + 10, a.y); await p.mouse.down(); await p.mouse.move(z.x, z.t + 80, { steps: 6 }); await p.evaluate(() => opPaint()); await p.waitForTimeout(80);
    ok('экран перерисовался посреди переноса — строка по-прежнему в руке, гнездо в плане', await p.evaluate(() => document.querySelector('.op-day [data-tid="t1"]').offsetParent === null && !!document.querySelector('[data-dz="plan"] .op-ph') && !!document.querySelector('.op-td-ghost')));
    await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.mouse.up(); await p.waitForTimeout(100); ok('Esc — строка дома, ничего не записано', eq(await L(p).then(x => [x.plan, x.take]), ['t4,t6', 't1']) && !(await W(p)).length && await p.evaluate(() => !document.querySelector('.op-ph,.op-td-ghost')), await L(p));
    const K = async (id, k) => { await p.evaluate(() => __reset()); await p.focus(row(id) + ' .op-prow-t'); await p.keyboard.press(k); await p.waitForTimeout(450); return p.evaluate(() => ({ l: __L(), f: ((document.activeElement || {}).closest && document.activeElement.closest('[data-tid]') || {}).dataset, w: __W().map(c => c[0]) })); };
    let k = await K('t1', 'Alt+ArrowLeft'); ok('Alt+← — тендер в плане, фокус на нём', k.l.plan === 't4,t6,t1' && k.f && k.f.tid === 't1' && eq(k.w, ['dayAdd']), k);
    k = await K('t1', 'Alt+ArrowRight'); ok('Alt+→ — обратно в «Можно взять», фокус на нём', k.l.plan === 't4,t6' && k.l.take === 't1' && k.f && k.f.tid === 't1', k);
    k = await K('t2', 'Alt+ArrowLeft'); ok('Alt+← на задаче другого — забрал себе', k.l.plan === 't4,t6,t2' && k.w[0] === 'updAgency', k); await p.keyboard.press('Control+z'); await p.waitForTimeout(450); ok('Ctrl+Z — вернул', (await L(p)).plan === 't4,t6', await L(p));
    await p.focus(row('t4') + ' .op-prow-t'); await p.keyboard.press('Alt+Shift+ArrowRight'); await p.waitForTimeout(500); ok('Alt+Shift+→ — окно выбора человека', await p.evaluate(() => !!OP.tw && OP.tw.give === true)); await p.evaluate(() => opTwClose()); await p.waitForTimeout(400); ok('закрыли — фокус снова на съёмке', await p.evaluate(() => (document.activeElement.closest('[data-tid]') || { dataset: {} }).dataset.tid) === 't4'); });
  await p.context().close();

  console.log('[8] спокойный режим и «Стекло»');
  await step('спокойно', async () => { const q = await open({ calm: true }); await drag(q, 't1', Z('plan')); ok('просили меньше движения — строка сразу на месте, без полёта', await q.evaluate(() => __L().plan === 't4,t6,t1' && !document.querySelector('.op-dd-fly'))); await q.context().close(); });
  if (SHOT) for (const th of ['dark', 'glass']) await step('снимки', async () => { const q = await open({ theme: th }); await drag(q, 't1', Z('plan'), () => q.screenshot({ path: SHOT + '/drag-' + th + '.png' })); await q.waitForTimeout(400); await drag(q, 't8', Z('plan'), () => q.screenshot({ path: SHOT + '/no-' + th + '.png' })); await q.waitForTimeout(400);
    if (th === 'glass') { await drag(q, 't6', Z('given')); await q.waitForTimeout(700); await q.screenshot({ path: SHOT + '/give-glass.png' }); } await q.context().close(); });

  console.log('[9] телефон');
  await step('телефон', async () => { const q = await open({ w: 390, h: 844, touch: true }), P = (n, x, y) => q.evaluate(([n, x, y]) => (n === 'pointerdown' ? document.elementFromPoint(x, y) : document).dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', clientX: x, clientY: y })), [n, x, y]);
    await q.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), row('t1')); await q.waitForTimeout(400); let a = await R(q, row('t1') + ' .op-prow-t');
    await P('pointerdown', a.l + 12, a.y); await q.waitForTimeout(120); await P('pointermove', a.l + 12, a.y - 40); await q.waitForTimeout(400); ok('палец сдвинулся сразу — это прокрутка, строку не подняли', await q.evaluate(() => !document.querySelector('.op-td-ghost'))); await P('pointerup', a.l + 12, a.y - 40);
    a = await R(q, row('t1') + ' .op-prow-t'); await P('pointerdown', a.l + 12, a.y); await q.waitForTimeout(450); ok('подержали — строка поднялась', await q.evaluate(() => !!document.querySelector('.op-dd-ghost')));
    ok('пока несут, страница под пальцем не едет', await q.evaluate(() => { const e = new TouchEvent('touchmove', { bubbles: true, cancelable: true }); document.querySelector('#content-ag .op-day').dispatchEvent(e); return e.defaultPrevented; }));
    const z = await R(q, row('t6')); await P('pointermove', z.x, Math.max(80, z.y)); await q.waitForTimeout(250); if (SHOT) await q.screenshot({ path: SHOT + '/phone.png' }); const y = await R(q, row('t6')); await P('pointermove', y.x, y.y); await P('pointerup', y.x, y.y); await q.waitForTimeout(450);
    ok('отпустили над планом — тендер в плане', (await L(q)).plan === 't4,t6,t1' && eq((await W(q)).map(c => c[0]), ['dayAdd']), [await L(q), await W(q)]); ok('кнопки на месте: «+» и «убрать из плана»', await q.evaluate(() => !!document.querySelector('.op-day .op-unplan'))); ok('страница не шире экрана', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await q.context().close(); });

  console.log('[10] настоящие касания');
  /* касание целиком проходит через браузер: он сам решает, прокрутка это или перенос, и сам шлёт pointercancel */
  await step('касания', async () => { const q = await open({ w: 390, h: 844, touch: true }), cdp = await q.context().newCDPSession(q), ev = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await q.evaluate(() => { window.__pc = 0; document.addEventListener('pointercancel', () => { window.__pc++; }, true); opPaint(); opPaint(); });          /* экран уже перерисовывали: слушатели прежней обёртки пропали бы здесь */
    const carry = async (x, y, x1, y1, hold) => { await ev('touchStart', x, y); await q.waitForTimeout(hold); for (let i = 1; i <= 10; i++) { await ev('touchMove', x + (x1 - x) * i / 10, y + (y1 - y) * i / 10); await q.waitForTimeout(25); } await q.waitForTimeout(200); const g = await q.evaluate(() => !!document.querySelector('.op-td-ghost')); await ev('touchEnd'); await q.waitForTimeout(500); return g; };
    const top = async s => { await q.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), s); await q.waitForTimeout(300); };
    await top(row('t1')); let a = await R(q, row('t1') + ' .op-prow-t'), z = await R(q, row('t6')); const y0 = await q.evaluate(() => scrollY); let g = await carry(a.l + 20, a.y, 180, Math.max(150, z.y), 450);
    ok('подержали и повели — строка едет до конца, браузер перенос не оборвал, тендер в плане', g && await q.evaluate(() => __pc) === 0 && (await L(q)).plan === 't4,t6,t1' && eq((await W(q)).map(c => c[0]), ['dayAdd']), [g, await q.evaluate(() => __pc), await L(q), await W(q)]);
    await q.evaluate(() => { __reset(); scrollTo(0, 0); }); await q.waitForTimeout(700); await carry(180, 700, 180, 300, 0); const y1 = await q.evaluate(() => [scrollY, document.querySelector('#content-ag').scrollTop]); ok('провели пальцем сразу — обычная прокрутка, ничего не поднялось', y1[0] + y1[1] > 150 && !(await W(q)).length, [y0, y1]);
    await q.evaluate(() => { opSetView('board'); mbCol('c1'); __pc = 0; }); await q.waitForTimeout(600); await top('.op-card[data-tid="t1"]'); const C = s => '.op-card[data-tid="' + s + '"]', ord = () => q.evaluate(() => [...document.querySelectorAll('#content-ag .op-card')].map(x => x.dataset.tid).join()); a = await R(q, C('t1')); z = await R(q, C('t2'));
    ok('в Inbox три карточки', (await ord()) === 't1,t2,t3', await ord()); g = await carry(a.l + 40, a.t + 20, a.l + 40, z.b - 6, 450); ok('карточка доски под пальцем доехала: порядок t2, t1, t3', g && await q.evaluate(() => __pc) === 0 && (await ord()) === 't2,t1,t3', [g, await q.evaluate(() => __pc), await ord()]);
    const gone = await q.evaluate(() => { const f = () => { const e = new TouchEvent('touchmove', { bubbles: true, cancelable: true }); opTD = { on: true, kind: 'card' }; document.body.dispatchEvent(e); opTD = null; return e.defaultPrevented; }, on = f(); agNav('projects'); const off = f(); return [on, off]; }); ok('ушли из Планёрки — слушатель касаний снят', eq(gone, [true, false]), gone); await q.context().close(); });

  ok('ошибок страницы нет', !errs.length, errs.slice(0, 4));
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', String(e).slice(0, 600)); process.exit(2); });
