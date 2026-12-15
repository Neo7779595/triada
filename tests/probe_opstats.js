/* probe_opstats — новая Планёрка, этап 5а: вкладка «Статистика» (docs/design/planner-ops.md, 2.3; артборд Stats).

   База — op_fake.js (понедельник 14.12.2026 12:00, Ташкент; вошёл Нур-Ислам u1, владелец), данные статистики —
   своя подмена OP_IO.statsLoad. Период 7 дн: с 08.12 00:00, прошлый — 01.12–07.12. Посчитано на бумаге:
     сделано 6 (проекты 3 · агентство 3): s1 (Мираншах, срок 14.12 — вовремя), s2 (Мираншах, срок 11.12, сделана 12.12 —
       поздно), s3 (Нур-Ислам, «Банк», срок 13.12 10:00, сделана в 9:00 — вовремя), s4 (Нур-Ислам и Худойберди, «Тендеры», без срока),
       s11 (Худойберди, «Тендеры», срок 13.12 10:00, сделана в 10:00:30 — поздно), s13 (DeTroyd Smart, без ответственного, без срока);
     вовремя 2 из 4 = 50%, в прошлые 7 дней 1 из 2 = 50% — «как в прошлые 7 дн»;
     просрочено сейчас 2 (s7 до 10.12, s9 до 12.12; s12 архивного проекта не считается);
     время 1 ч 30 мин в проектах + 2 ч в агентстве = 3 ч 30 мин (перерыв и отрезок 05.12 не считаются);
     создано 8, из них сделано 6; медиана до выполнения (10 ч, 20 ч, 1 д, 1 д 30 с, 3 д 12 ч, 4 д) = 1 д;
     серия 4 дня (11–14.12), лучшая — 4; по дням недели: Пн 2, Пт 1, Сб 1, Вс 2;
     по людям: Мираншах 2 · 2 / 0, 50%, 1, 1 ч 30 мин · 1 ч 30 мин / —, 1 в работе; Нур-Ислам 2 · 0 / 2, 100%, 0, 1 ч 30 мин · — / 1 ч 30 мин;
       Худойберди 2 · 0 / 2, 0%, 1, 30 мин · — / 30 мин; команда 6 · 3 / 3, 50%, 2, 3 ч 30 мин · 1 ч 30 мин / 2 ч, 1 (s13 — только в команде);
     направления: Тендеры 2, Банк 1; проекты: DeTroyd Smart 3.
   Новый вид (артборд «Статистика · новый дизайн»):
     в прошлые 7 дней сделано 3 (s5, s6, s10) — «↑ 3 к прошлым 7 дн»; со сроком вовремя «2 из 4»;
     просрочено у Мираншаха 1 (s7) и Худойберди 1 (s9); на доске — фильтр «Просрочено»;
     по дням 08…14.12: сделано 0 0 0 1 1 2 2, создано 0 2 1 1 2 2 0 — итог «сделано 6, создано 8, разница −2»;
     по неделям — целые недели с понедельника: 07–13.12 сделано 5 (ещё s10, 07.12) и 14.12 — 2; создано 9 (ещё s10) и 0;
       итог над графиком — по-прежнему окно 7 дней: сделано 6, создано 8;
     открыто: проект DeTroyd Smart — s8 (s12 — архивный, не считается), агентство без направления — s7 и s9;
     за 14 дней (01–14.12) закрыли: Мираншах 2, Нур-Ислам 3 (s10 — 07.12), Худойберди 4 (s4, s5, s6, s11);
     «Вовремя» цветом (40% и ниже — цвет просрочки --op-over #FF9A80, 90% и выше — цвет сделанного --op-done-t #5BE39E):
       100% — rgb(91, 227, 158), 0% — rgb(255, 154, 128), 50% — смесь, не равна ни одному краю;
     полосы проектов: не больше 8, хвост — «ещё N»: добавим 10 проектов DTR SYSTEM с одной открытой задачей — видно 8, «ещё 3 · 0 / 3». */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const DATA = () => {
  const T = (id, o) => Object.assign({ id, title: id, status: 'done', project_id: null, assignee_id: null, assignees: [], due_date: null, due_time: null, completed_at: null, created_at: null, direction_id: null, projects: null }, o);
  const P1 = { project_id: 'p1', projects: { name: 'DeTroyd Smart' } }, P2 = { project_id: 'p2', projects: { name: 'DeTroyd System' } };
  window.__st = { tasks: [
    T('s1', Object.assign({ assignee_id: 'u2', due_date: '2026-12-14', completed_at: '2026-12-14T10:00:00+05:00', created_at: '2026-12-10T10:00:00+05:00' }, P1)),
    T('s2', Object.assign({ assignee_id: 'u2', due_date: '2026-12-11', completed_at: '2026-12-12T20:00:00+05:00', created_at: '2026-12-09T08:00:00+05:00' }, P1)),
    T('s3', { assignee_id: 'u1', direction_id: 'd1', due_date: '2026-12-13', due_time: '10:00', completed_at: '2026-12-13T09:00:00+05:00', created_at: '2026-12-12T09:00:00+05:00' }),
    T('s4', { assignee_id: 'u1', assignees: ['u1', 'u3'], direction_id: 'd2', completed_at: '2026-12-11T18:00:00+05:00', created_at: '2026-12-11T08:00:00+05:00' }),
    T('s5', Object.assign({ assignee_id: 'u3', due_date: '2026-12-04', completed_at: '2026-12-05T12:00:00+05:00', created_at: '2026-12-01T12:00:00+05:00' }, P2)),
    T('s6', Object.assign({ assignee_id: 'u3', due_date: '2026-12-03', completed_at: '2026-12-03T12:00:00+05:00', created_at: '2026-12-02T12:00:00+05:00' }, P2)),
    T('s7', { status: 'active', assignee_id: 'u2', due_date: '2026-12-10', created_at: '2026-12-09T12:00:00+05:00' }),
    T('s8', Object.assign({ status: 'wait', assignee_id: 'u1', due_date: '2026-12-20', created_at: '2026-12-13T12:00:00+05:00' }, P1)),
    T('s9', { status: 'wait', assignee_id: 'u3', due_date: '2026-12-12', created_at: '2026-11-20T12:00:00+05:00' }),
    T('s10', Object.assign({ assignee_id: 'u1', completed_at: '2026-12-07T23:00:00+05:00', created_at: '2026-12-07T10:00:00+05:00' }, P1)),
    T('s11', { assignee_id: 'u3', direction_id: 'd2', due_date: '2026-12-13', due_time: '10:00', completed_at: '2026-12-13T10:00:30+05:00', created_at: '2026-12-12T10:00:00+05:00' }),
    T('s12', { status: 'wait', project_id: 'p4', projects: { name: 'DTR SYSTEM', status: 'archived' }, assignee_id: 'u2', due_date: '2026-12-01', created_at: '2026-11-01T12:00:00+05:00' }),
    T('s13', Object.assign({ completed_at: '2026-12-14T08:00:00+05:00', created_at: '2026-12-13T12:00:00+05:00' }, P1))
  ], logs: [
    { id: 'l1', project_id: 'p1', task_id: 's1', member_id: 'u2', seconds: 3600, started_at: '2026-12-12T10:00:00+05:00', kind: 'work' },
    { id: 'l2', project_id: 'p1', task_id: 's2', member_id: 'u2', seconds: 1800, started_at: '2026-12-14T09:00:00+05:00', kind: 'work' },
    { id: 'l3', project_id: null, task_id: 's3', member_id: 'u1', seconds: 5400, started_at: '2026-12-13T07:00:00+05:00', kind: 'work' },
    { id: 'l4', project_id: null, task_id: 's4', member_id: 'u3', seconds: 1800, started_at: '2026-12-11T10:00:00+05:00', kind: 'work' },
    { id: 'l5', project_id: 'p2', task_id: 's5', member_id: 'u3', seconds: 7200, started_at: '2026-12-05T10:00:00+05:00', kind: 'work' },
    { id: 'l6', project_id: null, task_id: 's3', member_id: 'u1', seconds: 600, started_at: '2026-12-13T08:00:00+05:00', kind: 'break' }
  ] };
  OP_IO.statsLoad = async (from, since, mine) => { __calls.push(['statsLoad', from, since, mine]); const c = JSON.parse(JSON.stringify(window.__st));
    if (from) c.tasks = c.tasks.filter(t => t.status !== 'done' || new Date(t.completed_at) >= new Date(from) || new Date(t.created_at) >= new Date(from));
    if (since) c.logs = c.logs.filter(l => new Date(l.started_at) >= new Date(since)); if (mine) c.logs = c.logs.filter(l => l.member_id === mine); return c; };
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1100 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.removeItem('pl-ops-view:u1'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW);
  await page.evaluate(DATA);
  await page.waitForTimeout(300);
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const settle = () => page.waitForTimeout(200);
  const reset = () => page.evaluate(() => { __calls.length = 0; });
  const S = () => page.evaluate(() => { const w = document.querySelector('#content-ag .op-wrap'); const t = e => { if (!e) return ''; const w2 = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w2.nextNode())) { const x = n.textContent.trim(); if (x) out.push(x); } return out.join(' ').replace(/\s+/g, ' '); };
    return { h1: t(w.querySelector('h1')), tiles: Array.from(w.querySelectorAll('.op-st-tile')).map(t), rt: Array.from(w.querySelectorAll('.op-st-rt:not(.op-st-wd)')).map(t),
      wd: t(w.querySelector('.op-st-wdl')), wdOn: Array.from(w.querySelectorAll('.op-st-wdb i')).map(i => i.className === 'on' ? 1 : 0).join(''),
      rows: Array.from(w.querySelectorAll('.op-st-t tbody tr')).map(r => Array.from(r.children).slice(1).filter((c, i) => i !== 5).map(t)), foot: Array.from(w.querySelectorAll('.op-st-t tfoot tr > *')).slice(1).filter((c, i) => i !== 5).map(t),
      num: Array.from(w.querySelectorAll('.op-st-t tbody tr')).map(r => t(r.children[0])).join(), heat: Array.from(w.querySelectorAll('.op-st-t tbody .op-st-heat')).map(h => h.getAttribute('aria-label')),
      otc: Array.from(w.querySelectorAll('.op-st-t tbody tr')).map(r => { const x = r.children[3].querySelector('.num'); return x ? getComputedStyle(x).color : ''; }),
      sum: t(w.querySelector('.op-st-sum')), pts: (w.querySelector('.op-st-ch .d') ? (w.querySelector('.op-st-ch .d').getAttribute('d').match(/[MC]/g) || []).length : 0), labs: Array.from(w.querySelectorAll('.op-st-ch .op-st-xl span')).map(t).filter(x => !/^\d+$/.test(x)),
      bars: Array.from(w.querySelectorAll('.op-st-bars')).map(sc => t(sc.querySelector('h2')) + ': ' + Array.from(sc.querySelectorAll('.op-st-bar')).map(x => t(x)).join(', ')),
      seg: Array.from(w.querySelectorAll('.op-vseg .op-btn')).map(x => t(x) + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')),
      who: t(w.querySelector('.op-st-head .op-dd .op-btn, .op-st-head .op-st-mine')), board: !!w.querySelector('.op-board') }; });

  console.log('[В] вкладка');
  await page.click('.op-vseg .op-btn:has-text("Статистика")'); await settle();
  let d = await S();
  ok('«Статистика» открывает свой вид: заголовок, «Статистика» нажата, доски нет', d.h1 === 'Статистика' && !d.board && d.seg.join('|') === 'Мой день 2|Доска|Статистика*', [d.h1, d.seg]);
  await page.click('.op-st-per .op-btn:has-text("7 дн")'); await settle(); d = await S();
  ok('загрузка — задачи за год (с 14.12.2025), время за 90 дней (с 16.09), у владельца — всё время команды', JSON.stringify((await calls('statsLoad')).slice(-1)[0].slice(1)) === '["2025-12-13T19:00:00.000Z","2026-09-15T19:00:00.000Z",null]', await calls('statsLoad'));
  ok('смена периода 30 → 7 дн данные заново не грузит', (await calls('statsLoad')).length === 1, await calls('statsLoad'));
  ok('фокус с клавиатуры остался на «7 дн»', await page.evaluate(() => document.activeElement && document.activeElement.dataset.act === 'st-per-7'));

  console.log('[П] плитки и ритм');
  ok('«Сделано за 7 дней» — 6, на 3 больше прошлых 7 дней, проекты 3 · агентство 3', d.tiles[0] === 'Сделано за 7 дней 6 ↑ 3 к прошлым 7 дн проекты 3 · агентство 3', d.tiles[0]);
  ok('«Вовремя» — 50% кольцом (сделанная на 30 с позже срока 10:00 — поздно), как в прошлые 7 дней, 2 из 4 со сроком', d.tiles[1] === 'Вовремя 50% как в прошлые 7 дн 2 из 4 со сроком', d.tiles[1]);
  ok('«Просрочено сейчас» — 2 (архивный проект не считается): у кого — Мираншах 1 · Худойберди 1, и «Показать на доске»', d.tiles[2] === 'Просрочено сейчас 2 МИ ХУ Мираншах 1 · Худойберди 1 · Показать на доске →', d.tiles[2]);
  ok('«Время в работе» — 3 ч 30 мин: проекты 1 ч 30 мин, агентство 2 ч (перерыв не считается)', d.tiles[3] === 'Время в работе 3 ч 30 мин проекты 1 ч 30 мин агентство 2 ч', d.tiles[3]);
  const th = await page.evaluate(() => { const ts = Array.from(document.querySelectorAll('.op-st-tile')), v = document.querySelector('.op-st-tile:nth-child(4) .op-st-v');   /* плитка «Время в работе» */
    return { h: ts.map(t => Math.round(t.getBoundingClientRect().height)), one: Math.round(v.getBoundingClientRect().height) <= Math.round(parseFloat(getComputedStyle(v).fontSize) * 1.2) }; });
  ok('1440 px: «3 ч 30 мин» одной строкой, все четыре плитки одной высоты', th.one && new Set(th.h).size === 1, th);
  ok('создано 8, из них сделано 6; до выполнения — 1 д; серия 4 дня, лучшая 4', JSON.stringify(d.rt) === JSON.stringify(['Создано 8 из них уже сделано 6', 'До выполнения 1 д медиана', 'Серия 4 дня лучшая — 4']), d.rt);
  ok('по дням недели: Пн 2 · Пт 1 · Сб 1 · Вс 2, самые высокие — Пн и Вс', d.wd === 'Пн 2 Вт 0 Ср 0 Чт 0 Пт 1 Сб 1 Вс 2' && d.wdOn === '1000001', [d.wd, d.wdOn]);
  console.log('[Д] динамика');
  ok('«Динамика» за 7 дней: сделано 6, создано 8, разница −2; линия через 7 точек (08…14 дек)', d.sum === 'сделано 6 создано 8 разница −2' && d.pts === 7 && d.labs[0] === '8 дек' && d.labs.slice(-1)[0] === '14 дек', [d.sum, d.pts, d.labs]);
  ok('до наведения подсказки и линии не видно', await page.evaluate(() => getComputedStyle(document.querySelector('.op-st-tip')).display === 'none' && getComputedStyle(document.querySelector('.op-st-hv')).display === 'none'));
  const tip = await page.evaluate(() => { const ch = document.querySelector('.op-st-ch'), r = ch.getBoundingClientRect();
    ch.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.right - 2, clientY: r.top + 40 })); const t = ch.querySelector('.op-st-tip'); return t.hidden ? '' : t.textContent; });
  ok('навели на правый край — подсказка «14 дек: сделано 2, создано 0»', tip === '14 дексделано 2создано 0', tip);
  const tap = await page.evaluate(() => { const ch = document.querySelector('.op-st-ch'), p = ch.querySelector('.op-st-pl').getBoundingClientRect(); ch.dispatchEvent(new PointerEvent('pointerleave'));
    ch.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: p.left + 1, clientY: p.top + 40 })); const t = ch.querySelector('.op-st-tip'); return getComputedStyle(t).display === 'none' ? '' : t.textContent; });
  ok('тап пальцем у левого края — подсказка «8 дек: сделано 0, создано 0»', tap === '8 дексделано 0создано 0', tap);
  await page.click('.op-st-step .op-btn:has-text("Недели")'); await settle(); d = await S();
  ok('«Недели»: две точки — неделя с понедельника 7 дек и с 14 дек; итог над графиком тот же', d.pts === 2 && JSON.stringify(d.labs) === '["7 дек","14 дек"]' && d.sum === 'сделано 6 создано 8 разница −2', [d.pts, d.labs, d.sum]);
  const wk = await page.evaluate(() => { const c = JSON.parse(document.querySelector('.op-st-ch').dataset.ch); return [c.done.join(), c.made.join()]; });
  ok('по неделям: сделано 5 и 2, создано 9 и 0', JSON.stringify(wk) === '["5,2","9,0"]', wk);
  await page.click('.op-st-step .op-btn:has-text("Дни")'); await settle(); d = await S();

  console.log('[Л] по людям и полосы');
  ok('строки по людям — как посчитано, по «Сделано» (поровну — по имени), номера 1–3', JSON.stringify(d.rows) === JSON.stringify([
    ['МИ Мираншах', '2 · 2 / 0', '50%', '1', '1 ч 30 мин · 1 ч 30 мин / —', '1'],
    ['НИ Нур-Ислам', '2 · 0 / 2', '100%', '0', '1 ч 30 мин · — / 1 ч 30 мин', '0'],
    ['ХУ Худойберди', '2 · 0 / 2', '0%', '1', '30 мин · — / 30 мин', '0']]) && d.num === '1,2,3', d.rows);
  const rgb = await page.evaluate((cs) => { const c = document.createElement('canvas').getContext('2d'); return cs.map(x => { c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = x; c.fillRect(0, 0, 1, 1); return Array.from(c.getImageData(0, 0, 1, 1).data).slice(0, 3); }); }, d.otc);
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 1);
  ok('«Вовремя» цветом из токенов: 100% — цвет сделанного rgb(91, 227, 158), 0% — цвет просрочки rgb(255, 154, 128), 50% — между ними', near(rgb[1], [91, 227, 158]) && near(rgb[2], [255, 154, 128]) && !near(rgb[0], rgb[1]) && !near(rgb[0], rgb[2]), rgb);
  ok('«14 дней»: закрыли Мираншах 2, Нур-Ислам 3, Худойберди 4', d.heat.join('|') === 'За 14 дней закрыто 2|За 14 дней закрыто 3|За 14 дней закрыто 4', d.heat);
  ok('итог «Команда»: 6 · 3 / 3 (и задача без ответственного), 50%, 2, 3 ч 30 мин · 1 ч 30 мин / 2 ч, 1', JSON.stringify(d.foot) === JSON.stringify(['Команда', '6 · 3 / 3', '50%', '2', '3 ч 30 мин · 1 ч 30 мин / 2 ч', '1']), d.foot);
  ok('полосы «сделано / открыто»: проекты — DeTroyd Smart 3 / 1; направления — Тендеры 2 / 0, Банк 1 / 0, Без направления 0 / 2', JSON.stringify(d.bars) === JSON.stringify(['Проекты: DeTroyd Smart 3 / 1', 'Направления агентства: Тендеры 2 / 0, Банк 1 / 0, Без направления 0 / 2']), d.bars);
  await page.click('.op-st-sort .op-btn >> text="Вовремя"'); await settle(); d = await S();
  ok('порядок «Вовремя»: Нур-Ислам 100%, Мираншах 50%, Худойберди 0%', d.rows.map(r => r[0]).join() === 'НИ Нур-Ислам,МИ Мираншах,ХУ Худойберди', d.rows.map(r => r[0]));
  await page.click('.op-st-sort .op-btn >> text="Время"'); await settle(); d = await S();
  ok('порядок «Время»: Мираншах и Нур-Ислам по 1 ч 30 мин (по имени), Худойберди 30 мин', d.rows.map(r => r[0]).join() === 'МИ Мираншах,НИ Нур-Ислам,ХУ Худойберди', d.rows.map(r => r[0]));
  await page.click('.op-st-sort .op-btn >> text="Сделано"'); await settle();

  console.log('[Ф] фильтры');
  await page.click('.op-st-head .op-dd .op-btn:has-text("Проекты и агентство")'); await page.click('.op-pop-r:has-text("Только агентство")'); await settle(); d = await S();
  ok('«Только агентство»: сделано 3, время 2 ч, полос проектов нет', /^Сделано за 7 дней 3 ↑ 3 к прошлым 7 дн проекты 0 · агентство 3$/.test(d.tiles[0]) && /^Время в работе 2 ч/.test(d.tiles[3]) && d.bars.length === 1 && /^Направления агентства/.test(d.bars[0]), [d.tiles[0], d.tiles[3], d.bars]);
  await page.click('.op-st-head .op-dd .op-btn:has-text("Только агентство")'); await page.click('.op-pop-r:has-text("Только проекты")'); await settle(); d = await S();
  ok('«Только проекты»: сделано 3, как в прошлые 7 дней, время 1 ч 30 мин, полос направлений нет', /^Сделано за 7 дней 3 как в прошлые 7 дн проекты 3 · агентство 0$/.test(d.tiles[0]) && /^Время в работе 1 ч 30 мин/.test(d.tiles[3]) && d.bars.length === 1 && /^Проекты/.test(d.bars[0]), [d.tiles[0], d.bars]);
  await page.click('.op-st-head .op-dd .op-btn:has-text("Только проекты")'); await page.click('.op-pop-r:has-text("Проекты и агентство")'); await settle();
  await page.click('.op-st-head .op-dd .op-btn:has-text("Вся команда")'); await page.click('.op-pop-r:has-text("Мираншах")'); await settle(); d = await S();
  ok('владелец выбрал Мираншаха: одна его строка, без итога; сделано 2, просрочено 1, время 1 ч 30 мин', d.rows.length === 1 && d.rows[0][0] === 'МИ Мираншах' && !d.foot.length
    && /^Сделано за 7 дней 2 /.test(d.tiles[0]) && /^Просрочено сейчас 1 МИ Мираншах 1 · Показать на доске →$/.test(d.tiles[2]) && /^Время в работе 1 ч 30 мин/.test(d.tiles[3]), [d.rows, d.tiles]);
  await page.click('.op-st-go'); await settle();
  /* доска — из данных op_fake: просрочена у Мираншаха там t5 (срок 13.12) */
  ok('«Показать на доске» у Мираншаха — доска «Просрочено» с ответственным Мираншахом: только его t5', await page.evaluate(() => OP.flt === 'over' && OP.fWho === 'u2'
    && Array.from(document.querySelectorAll('#content-ag .op-card')).map(c => c.dataset.tid).join() === 't5'), await page.evaluate(() => [OP.flt, OP.fWho, Array.from(document.querySelectorAll('#content-ag .op-card')).map(c => c.dataset.tid)]));
  await page.evaluate(() => { Object.assign(OP, OP_FILTERS); opSetView('stats'); }); await settle();

  console.log('[Р] права');
  const as = (o) => page.evaluate((o) => { window.__me = Object.assign({}, window.__me, o); window.tMe = () => window.__me; OP.uid = o.id; OP.view = 'stats'; OP.st = null; OP.stWho = ''; opPaint(); }, o);
  await as({ id: 'u3', full_name: 'Худойберди', role: 'member', is_director: true, is_pm: false }); await settle(); d = await S();
  ok('директор видит всю команду: выбор людей, три строки и итог', /^Вся команда/.test(d.who) && d.rows.length === 3 && d.foot[0] === 'Команда', [d.who, d.rows.length]);
  await reset(); await as({ id: 'u3', full_name: 'Худойберди', role: 'member', is_director: false, is_pm: true }); await settle(); d = await S();
  ok('PM — только своя: «Моя статистика», строка Худойберди 2 · 0 / 2, время грузит только своё', /^Моя статистика/.test(d.who) && d.rows.length === 1 && d.rows[0][0] === 'ХУ Худойберди' && d.rows[0][1] === '2 · 0 / 2' && !d.foot.length
    && (await calls('statsLoad')).slice(-1)[0][3] === 'u3', [d.who, d.rows, await calls('statsLoad')]);
  await as({ id: 'u2', full_name: 'Мираншах', role: 'member', is_director: false, is_pm: false }); await settle(); d = await S();
  ok('сотрудник видит только свою статистику: одна своя строка, без итога', /^Моя статистика/.test(d.who) && d.rows.length === 1 && d.rows[0][0] === 'МИ Мираншах' && !d.foot.length, [d.who, d.rows]);
  ok('…и плитки — только по нему: сделано 2, время 1 ч 30 мин', /^Сделано за 7 дней 2 /.test(d.tiles[0]) && /^Время в работе 1 ч 30 мин/.test(d.tiles[3]), d.tiles);

  console.log('[В] «Всё» и ошибки');
  await page.click('.op-st-per .op-btn:has-text("Всё")'); await settle(); d = await S();
  ok('«Всё»: загрузка без границ, без сравнения с прошлым', JSON.stringify((await calls('statsLoad')).slice(-1)[0].slice(1, 3)) === '[null,null]' && /^Вовремя \d+% \d+ из \d+ со сроком$/.test(d.tiles[1]), [await calls('statsLoad'), d.tiles[1]]);
  ok('«Всё»: «Динамика» — 90 точек и подпись «за 90 дней», у «Сделано» — «полоска за 90 дней»', d.pts === 90 && /^за 90 дней сделано /.test(d.sum) && / · полоска за 90 дней$/.test(d.tiles[0]), [d.pts, d.sum, d.tiles[0]]);
  await page.evaluate(() => { OP_IO.statsLoad = async () => { throw new Error('Failed to fetch'); }; OP.st = null; opPaint(); }); await settle();
  ok('ошибка загрузки — сообщение и «Повторить», без повторов по кругу', (await page.evaluate(() => { let n = 0; const f = OP_IO.statsLoad; OP_IO.statsLoad = async () => { n++; return f(); }; opPaint(); opPaint(); return new Promise(r => setTimeout(() => r(n), 300)); })) === 0 && await page.evaluate(() => /Не удалось посчитать статистику/.test(document.querySelector('#content-ag .op-wrap').textContent) && !!document.querySelector('#content-ag .op-wrap .btn-ghost')));
  await page.evaluate(DATA);
  await page.evaluate(() => { window.__st.tasks[0].projects = { name: '<img src=x onerror="window.__xss=1">Проект' }; OP.st = null; opPaint(); }); await settle();
  ok('название проекта с html — текстом', !(await page.evaluate(() => window.__xss)) && (await page.evaluate(() => /<img/.test(document.querySelector('.op-st-bars').textContent))));

  await page.evaluate(() => { for (let i = 0; i < 10; i++) window.__st.tasks.push({ id: 'x' + i, title: 'x' + i, status: 'wait', project_id: 'px' + i, projects: { name: 'DTR SYSTEM' }, assignee_id: null, assignees: [], created_at: '2026-12-01T12:00:00+05:00' });
    OP.st = null; OP.stPer = '7'; }); await as({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', is_director: false, is_pm: false }); await settle(); d = await S();
  ok('полос проектов не больше 8, остальные — строкой «ещё 3 · 0 / 3»', /^Проекты: /.test(d.bars[0]) && d.bars[0].split(', ').length === 8 && await page.evaluate(() => (document.querySelector('.op-st-more') || {}).textContent) === 'ещё 3 · 0 / 3', [d.bars[0], await page.evaluate(() => (document.querySelector('.op-st-more') || {}).textContent)]);
  await page.click('.op-st-go'); await settle();
  ok('«Показать на доске» — доска с фильтром «Просрочено»', await page.evaluate(() => !!document.querySelector('#content-ag .op-board') && OP.flt === 'over' && /Просрочено/.test((document.querySelector('#content-ag .op-chip') || {}).textContent || '')));
  await page.evaluate(() => opSetView('stats')); await settle();
  await page.setViewportSize({ width: 360, height: 900 }); await page.evaluate(() => { OP.st = null; opPaint(); }); await settle();
  ok('360 px: график той же высоты, подписи осей не мельче шрифта страницы (--fs-1)', await page.evaluate(() => { const pl = document.querySelector('.op-st-pl'), sp = document.querySelector('.op-st-xl span'), t = document.createElement('span');
    t.style.font = 'var(--fs-1) var(--font)'; document.querySelector('.op-st-ch').appendChild(t); const f = getComputedStyle(t).fontSize; t.remove(); return Math.round(pl.getBoundingClientRect().height) === 220 && getComputedStyle(sp).fontSize === f; }));
  ok('360 px: страница не шире экрана, таблица «По людям» листается внутри', await page.evaluate(() => document.documentElement.scrollWidth <= 360 && (() => { const w = document.querySelector('.op-st-tw'); return getComputedStyle(w).overflowX === 'auto'; })()));
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
