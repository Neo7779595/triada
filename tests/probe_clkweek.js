/* probe_clkweek — окно часов у сотрудника: слева его неделя («Полоса к цели»), у дня — «+ Задача» и «+ Событие» прямо в окне.

   База — op_fake.js; часы страницы — вторник 15.12.2026 14:31 (Ташкент), вошёл Нур-Ислам u1. Мои задачи (OP_IO.mineWeek):
     сделаны: пн 14.12 — 6 (a…f), вт 15.12 — 3 (g, h, i) и ещё p (ответственные Мираншах и я) — итого сегодня 4;
     прошлая неделя до того же момента (с пн 07.12 до вт 08.12 14:31): q (07.12) и j (08.12 12:00) — 2; r (08.12 16:00) — позже, не считается;
       s (06.12, воскресенье позапрошлой) — не считается; o сделана сегодня, но на Мираншахе — не моя;
     открыты: k (срок 12.12) и l (срок 13.12) — просрочены; m (срок 20.12) — нет; n (архивный проект, срок 01.12) — не считается;
       t (срок сегодня 10:00, сейчас позже) — тоже просрочена: срок считается со временем, как на доске и в «Дедлайнах».
   Посчитано на бумаге: сегодня 4; за неделю 6 + 4 = 10 из цели 15; по дням «6 | 4 | — | — | — | — | —»;
     осталось 15 − 10 = 5, будних дней со вторника до пятницы — 4, по ⌈5 / 4⌉ = 2 в день; к прошлой 10 − 2 = +8; просрочено 3.
     Цель 8 — «10 / 8», «цель недели выполнена».
   Создание: выбран пт 18.12 — «+ Задача» открывает окно Планёрки в окне часов со сроком 2026-12-18; создали «Подготовить сторис DTR SYSTEM» —
     окно часов на месте, день 18 выбран, новая строка подсвечена. «+ Событие» — форма брони с датой 18.12 10:00–11:00 и мной в участниках;
     создали — та же картина. Клиент: ни недели, ни кнопок. Сотрудник без права на «Расписание» — только «+ Задача». */
const { chromium } = require('playwright');
const { OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const T = '2026-12-15T14:31:00+05:00';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.clock.install({ time: new Date(T) }); await page.clock.resume();
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__realMine = OP_IO.mineWeek; });   /* настоящий запрос — проверим его фильтры ниже, через подменённый клиент */
  await page.evaluate(OP_FAKE, T);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    try { localStorage.removeItem('clk3-goal:u1'); } catch (_) {}
    window.tLoadBookings = async () => {}; window.tLoadDeadlines = async () => {}; window.BOOKINGS = []; window.DEADLINES = []; window.dlSyncBuckets = () => [];
    const D = (id, at, o) => Object.assign({ id, status: 'done', completed_at: at, assignee_id: 'u1', assignees: [] }, o || {});
    window.__mine = [D('a', '2026-12-14T10:00:00+05:00'), D('b', '2026-12-14T11:00:00+05:00'), D('c', '2026-12-14T12:00:00+05:00'), D('d', '2026-12-14T13:00:00+05:00'),
      D('e', '2026-12-14T14:00:00+05:00'), D('f', '2026-12-14T15:00:00+05:00'), D('g', '2026-12-15T09:00:00+05:00'), D('h', '2026-12-15T10:00:00+05:00'),
      D('i', '2026-12-15T11:00:00+05:00'), D('p', '2026-12-15T13:00:00+05:00', { assignee_id: 'u2', assignees: ['u2', 'u1'] }), D('o', '2026-12-15T12:00:00+05:00', { assignee_id: 'u2' }),
      D('q', '2026-12-07T10:00:00+05:00'), D('j', '2026-12-08T12:00:00+05:00'), D('r', '2026-12-08T16:00:00+05:00'), D('s', '2026-12-06T10:00:00+05:00'),
      D('k', null, { status: 'wait', due_date: '2026-12-12' }), D('l', null, { status: 'active', due_date: '2026-12-13' }), D('m', null, { status: 'wait', due_date: '2026-12-20' }),
      D('n', null, { status: 'wait', due_date: '2026-12-01', project_id: 'p4', projects: { status: 'archived' } }), D('t', null, { status: 'wait', due_date: '2026-12-15', due_time: '10:00' })];
    agClockModal(); });
  await page.waitForTimeout(1400);
  const W = () => page.evaluate(() => { const w = document.getElementById('clk3-wk'); if (!w) return null;
    const t = e => { if (!e) return ''; const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = tw.nextNode())) { const x = n.textContent.replace(/\s+/g, ' ').trim(); if (x) out.push(x); } return out.join(' '); };
    return { today: t(w.querySelector('.clk3-wt')), goal: t(w.querySelector('.clk3-wgoal')), days: Array.from(w.querySelectorAll('.clk3-wd7 span')).map(t).join('|'),
      seg: Array.from(w.querySelectorAll('.clk3-wbar i')).map(i => (i.className || 'd') + ':' + i.style.flexGrow).join(' '), foot: t(w.querySelector('.clk3-wf')), over: t(w.querySelector('.clk3-wo')) }; });

  console.log('[Н] неделя');
  let w = await W();
  ok('сегодня закрыто 4, к цели недели «10 / 15»', w && w.today === '4 закрыто сегодня' && w.goal === '10 / 15', w);
  ok('по дням: пн 6, вт 4 (сегодня), дальше — «—»', w && w.days === '6 пн|4 вт|— ср|— чт|— пт|— сб|— вс', w && w.days);
  ok('полоса: отрезки пн 6 и вт 4 (сегодня ярче), остаток до цели 5', w && w.seg === 'd:6 on:4 rest:5', w && w.seg);
  ok('«осталось 5 — по 2 в день» и «↑ 8 к прошлой»', w && w.foot === 'осталось 5 — по 2 в день ↑ 8 к прошлой', w && w.foot);
  ok('«3 просрочено · показать →»', w && w.over === '3 просрочено · показать →', w && w.over);
  ok('спросили один раз: мои задачи с понедельника прошлой недели (07.12 00:00 по Ташкенту)', await page.evaluate(() => JSON.stringify(__calls.filter(c => c[0] === 'mineWeek'))) === JSON.stringify([['mineWeek', 'u1', '2026-12-06T19:00:00.000Z']]),
    await page.evaluate(() => __calls.filter(c => c[0] === 'mineWeek')));
  const an = await page.evaluate(() => { const i = document.querySelector('#clk3-wk .clk3-wbar i'); const z = getComputedStyle(i); return { n: z.animationName, d: parseFloat(z.animationDuration) }; });
  ok('полоса вырастает анимацией (0,7 с), а не появляется готовой', an.n === 'clk3Grow' && an.d === 0.7, an);

  console.log('[Ц] цель недели');
  await page.click('#clk3-wk .clk3-wgoal'); await page.fill('#clk3-wk .clk3-wgin', '8'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  w = await W();
  ok('цель 8: «10 / 8», «цель недели выполнена», запомнено для меня; окно часов на месте, фокус — на цели', w.goal === '10 / 8' && /^цель недели выполнена/.test(w.foot)
    && await page.evaluate(() => localStorage.getItem('clk3-goal:u1') === '8' && !!document.querySelector('#ov-pd2 .modal.clk3') && document.activeElement && document.activeElement.dataset.k === 'wk-goal'), w);
  await page.click('#clk3-wk .clk3-wgoal'); await page.fill('#clk3-wk .clk3-wgin', '30'); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  w = await W();
  ok('Esc в поле цели — отмена: осталось «10 / 8», окно часов не закрылось', w && w.goal === '10 / 8' && await page.evaluate(() => !!document.querySelector('#ov-pd2 .modal.clk3')), w);
  await page.evaluate(() => { try { localStorage.removeItem('clk3-goal:u1'); } catch (_) {} clk3WkPaint(); });

  console.log('[З] «+ Задача» в окне');
  await page.evaluate(() => clk3Day('2026-12-18')); await page.waitForTimeout(200);
  await page.click('#clk3-next [data-k="mk-task"]'); await page.waitForTimeout(500);
  const z = await page.evaluate(() => ({ mk: !!document.querySelector('#ov-pd2 .modal.clk3.mk'), inClock: !!document.querySelector('#ov-pd2 .modal.clk3 .clk3-mk #op-tw'), due: OP.tw && OP.tw.due,
    day: (document.querySelector('.clk3-mk-d') || {}).textContent, wk: !!document.getElementById('clk3-wk'), focus: document.activeElement && document.activeElement.id }));
  ok('выбран пт 18.12: окно задачи Планёрки — внутри окна часов, срок 2026-12-18, неделя слева на месте, курсор в названии', z.mk && z.inClock && z.due === '2026-12-18' && z.day === 'пятница, 18 декабря' && z.wk && z.focus === 'op-tw-title', z);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok('Esc — назад к календарю, окно часов открыто', await page.evaluate(() => !!document.querySelector('#ov-pd2 .modal.clk3') && !document.querySelector('#ov-pd2 .modal.clk3.mk') && !document.getElementById('op-tw')));
  await page.click('#clk3-next [data-k="mk-task"]'); await page.waitForTimeout(400);
  await page.fill('#op-tw-title', 'Подготовить сторис DTR SYSTEM'); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(600);
  const zc = await page.evaluate(() => { const a = __calls.filter(c => c[0] === 'addAgency').map(c => c[1]); const rows = Array.from(document.querySelectorAll('#clk3-next .clk3-r'));
    return { n: a.length, due: a[0] && a[0].due_date, open: !!document.querySelector('#ov-pd2 .modal.clk3'), mk: !!document.querySelector('.clk3.mk'), sel: (window._CLK3 || {}).sel,
      row: rows.filter(r => /Подготовить сторис DTR SYSTEM/.test(r.textContent)).map(r => r.classList.contains('new')), onCell: (document.querySelector('.clk3-c.on') || {}).textContent }; });
  ok('создали: одно дело агентства со сроком 18.12, окно часов не закрылось, день 18 выбран, новая строка подсвечена', zc.n === 1 && zc.due === '2026-12-18' && zc.open && !zc.mk && zc.sel === '2026-12-18'
    && JSON.stringify(zc.row) === '[true]', zc);
  ok('после создания фокус — на «+ Задача»', await page.evaluate(() => document.activeElement && document.activeElement.dataset.k === 'mk-task'));

  console.log('[С] «+ Событие» в окне');
  await page.evaluate(() => { window.__bk = []; window.tBookingSave = async (data, members) => { window.__bk.push({ data, members });
    window.BOOKINGS.push({ id: 'bk9', title: data.title, projName: '', status: data.status, startsAt: data.startsAt, endsAt: data.endsAt, allDay: data.allDay, members: members.map(id => ({ id })), createdBy: 'u1' });
    _schFormClose('bk9'); }; });
  await page.click('#clk3-next [data-k="mk-ev"]'); await page.waitForTimeout(400);
  const e0 = await page.evaluate(() => ({ inClock: !!document.querySelector('#ov-pd2 .modal.clk3 .clk3-mk .sched-form-in'), focus: document.activeElement && document.activeElement.id }));
  ok('форма брони — внутри окна часов, курсор в названии', e0.inClock && e0.focus === 'sch-title', e0);
  await page.fill('#sch-title', 'Созвон по запуску DTR SYSTEM'); await page.click('.clk3-mk .sched-form-f .btn-add'); await page.waitForTimeout(500);
  const ec = await page.evaluate(() => { const x = window.__bk[0] || {}, d = x.data || {}, s = new Date(d.startsAt), e = new Date(d.endsAt), z = v => String(v).padStart(2, '0');
    const rows = Array.from(document.querySelectorAll('#clk3-next .clk3-r')).filter(r => /Созвон по запуску/.test(r.textContent));
    return { n: window.__bk.length, when: s.getDate() + '.' + (s.getMonth() + 1) + ' ' + z(s.getHours()) + ':' + z(s.getMinutes()) + '–' + z(e.getHours()) + ':' + z(e.getMinutes()), kind: d.kind, who: (x.members || []).join(),
      open: !!document.querySelector('#ov-pd2 .modal.clk3'), mk: !!document.querySelector('.clk3.mk'), row: rows.map(r => r.classList.contains('new')) }; });
  ok('бронь: 18.12 10:00–11:00, «Встреча», участник — я; окно часов на месте, новая строка подсвечена', ec.n === 1 && ec.when === '18.12 10:00–11:00' && ec.kind === 'meeting' && ec.who === 'u1'
    && ec.open && !ec.mk && JSON.stringify(ec.row) === '[true]', ec);

  console.log('[Е] Esc и поздние ответы');
  await page.click('#clk3-next [data-k="mk-task"]'); await page.waitForTimeout(400);
  await page.click('#op-tw .op-tw-attb'); await page.fill('#op-tw-link', 'docs.google.com/x'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok('Esc в поле ссылки окна задачи закрывает только поле — форма в окне часов на месте', await page.evaluate(() => !!document.querySelector('#ov-pd2 .modal.clk3.mk #op-tw')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok('второй Esc — назад к календарю', await page.evaluate(() => !!document.querySelector('#ov-pd2 .modal.clk3') && !document.querySelector('.clk3.mk')));
  await page.click('#clk3-next [data-k="mk-ev"]'); await page.waitForTimeout(300);
  await page.click('#sch-date-trig'); await page.waitForTimeout(150); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const pe = await page.evaluate(() => ({ pop: getComputedStyle(document.getElementById('sch-pop-cal')).display, mk: !!document.querySelector('.clk3.mk') }));
  await page.click('#sch-date-trig'); await page.waitForTimeout(150);
  const pe2 = await page.evaluate(() => getComputedStyle(document.getElementById('sch-pop-cal')).display);
  ok('Esc при открытом календаре брони закрывает календарь, форма остаётся; следующее нажатие на «Дату» снова открывает его', pe.pop === 'none' && pe.mk && pe2 !== 'none', [pe, pe2]);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok('поздний второй ответ «бронь сохранена» не закрывает окно часов', await page.evaluate(() => { _schFormClose('bk-late'); return !!document.querySelector('#ov-pd2 .modal.clk3'); }));
  await page.waitForTimeout(2600);
  ok('подсветка новой строки — один раз: через 2,4 с её нет', await page.evaluate(() => !document.querySelector('#clk3-next .clk3-r.new') && !(window._CLK3 || {}).flash));

  console.log('[П] просрочено → доска');
  await page.click('#clk3-wk [data-k="wk-over"]'); await page.waitForTimeout(400);
  ok('«показать» — окно закрыто, Планёрка: доска, «Просрочено» и ответственный — я', await page.evaluate(() => !document.querySelector('#ov-pd2 .modal.clk3') && _agCurModule() === 'planner'
    && OP.view === 'board' && OP.flt === 'over' && OP.fWho === 'u1'));

  console.log('[Ш] ширины и ошибки');
  await page.setViewportSize({ width: 950, height: 800 }); await page.evaluate(() => agClockModal()); await page.waitForTimeout(500);
  await page.evaluate(() => clk3Mk('task')); await page.waitForTimeout(400);
  const nw = await page.evaluate(() => { const m = document.querySelector('#ov-pd2 .modal.clk3').getBoundingClientRect(), f = document.querySelector('.clk3-mk').getBoundingClientRect(), c1 = document.querySelector('.clk3-col.c1');
    return { full: Math.abs(f.left - m.left) <= 1 && Math.abs(f.right - m.right) <= 1, c1: getComputedStyle(c1).display }; });
  ok('950 px: форма на всю ширину окна, неделя на время формы скрыта — ничего не наезжает', nw.full && nw.c1 === 'none', nw);
  await page.evaluate(() => { opTwClose(); pd2Close(); }); await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => { window.__mineFail = true; clk3WkCache = null; agClockModal(); }); await page.waitForTimeout(500);
  ok('неделю посчитать не удалось — «Не удалось посчитать — откройте окно ещё раз», без чисел', await page.evaluate(() => /Не удалось посчитать/.test(document.getElementById('clk3-wk').textContent)
    && document.querySelector('#clk3-wk .clk3-wt b').textContent === '—'));
  await page.evaluate(() => { window.__mineFail = false; pd2Close(); document.body.classList.add('m-app'); agClockModal(); }); await page.waitForTimeout(400);
  ok('в приложении на телефоне брони только смотрят — «+ Событие» нет, «+ Задача» есть', await page.evaluate(() => !document.querySelector('[data-k="mk-ev"]') && !!document.querySelector('[data-k="mk-task"]')));
  await page.evaluate(() => { pd2Close(); document.body.classList.remove('m-app'); });
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.evaluate(() => agClockModal()); await page.waitForTimeout(400);
  ok('«меньше движения»: полоса без анимации, окно без перехода высоты', await page.evaluate(() => getComputedStyle(document.querySelector('#clk3-wk .clk3-wbar i')).animationName === 'none'
    && parseFloat(getComputedStyle(document.querySelector('#ov-pd2 .modal.clk3 .clk3-grid')).transitionDuration) < 0.01), await page.evaluate(() => [getComputedStyle(document.querySelector('#clk3-wk .clk3-wbar i')).animationName, getComputedStyle(document.querySelector('#ov-pd2 .modal.clk3 .clk3-grid')).transitionDuration]));
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.evaluate(() => pd2Close());

  console.log('[К] клиент и права');
  await page.evaluate(() => { window.CLP = { stages: [] }; clClockModal(); }); await page.waitForTimeout(500);
  ok('клиент: ни недели, ни кнопок создания — шкалы как были', await page.evaluate(() => !document.getElementById('clk3-wk') && !document.querySelector('[data-k="mk-task"],[data-k="mk-ev"]') && !!document.getElementById('clk3-b-year')));
  await page.evaluate(() => { pd2Close(); window.__me = Object.assign({}, window.__me, { id: 'u2', full_name: 'Мираншах', role: 'member', permissions: { calendar: { view: false } } }); window.tMe = () => window.__me; agClockModal(); });
  await page.waitForTimeout(500);
  ok('сотрудник без доступа к «Расписанию» — только «+ Задача»', await page.evaluate(() => !!document.querySelector('[data-k="mk-task"]') && !document.querySelector('[data-k="mk-ev"]')));

  console.log('[Б] запрос в базу');
  const q = await page.evaluate(async () => { const log = []; const U = '6f1c0000-0000-4000-8000-000000000001', row = { id: 'x1', status: 'done' };
    const mk = () => { const ch = []; log.push(ch); const o = { then: (res, rej) => Promise.resolve({ data: ch.some(c => c[0] === 'gt') ? [] : [row], error: null }).then(res, rej) };
      ['select', 'eq', 'or', 'contains', 'limit', 'order', 'gt'].forEach(k => { o[k] = (...a) => { ch.push([k].concat(a)); return o; }; }); return o; };
    const sb = window.SB; window.SB = { from: t => { const o = mk(); log[log.length - 1].push(['from', t]); return o; } };
    let got, bad; try { got = await window.__realMine.call(OP_IO, U, '2026-12-06T19:00:00.000Z'); bad = await window.__realMine.call(OP_IO, 'u1,status.eq.x', '2026-12-06T19:00:00.000Z'); } finally { window.SB = sb; }
    return { log: log.filter(ch => !ch.some(c => c[0] === 'gt')).map(ch => ch.filter(c => ['select', 'order', 'limit'].indexOf(c[0]) < 0).map(c => c.join(' ')).join(' | ')), n: got.length, bad: bad.length, calls: log.length }; });
  ok('мои задачи — два запроса: где я главный и где я в списке ответственных (jsonb, JSON-массивом); оба — открытые или закрытые с 07.12; повторы склеены',
    JSON.stringify(q.log) === JSON.stringify(['from project_tasks | eq assignee_id 6f1c0000-0000-4000-8000-000000000001 | or status.neq.done,completed_at.gte.2026-12-06T19:00:00.000Z',
      'from project_tasks | contains assignees ["6f1c0000-0000-4000-8000-000000000001"] | or status.neq.done,completed_at.gte.2026-12-06T19:00:00.000Z']) && q.n === 1, q);
  ok('читаем постранично (каждый запрос — до пустой страницы), не uuid вместо id — в базу не ходим', q.bad === 0 && q.calls === 4, q);
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
