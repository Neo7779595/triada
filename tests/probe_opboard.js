/* probe_opboard — новая Планёрка (операционка агентства), этап 2: доска (docs/design/planner-ops.md, раздел 2.1, артборд Main).

   Включена флажком ?ops=1 (localStorage pl-ops). База подменена: OP_IO — память. Сегодня 14.12.2026 12:00 (Ташкент).
   Вошёл владелец Нур-Ислам (u1); в команде Мираншах (u2) и Худойберди (u3).
   Колонки: Inbox (Ожидание) · Сегодня (Ожидание) · В работе · На проверке (На утверждении) · Готово.
   Задачи (посчитано на бумаге), без задачи архивного проекта:
     Inbox: «Пакет документов к тендеру» (дело, Тендеры, участники, Нур-Ислам, срок 18 дек, срочно и важно),
            «Сверить акт с банком» (дело, Банк, участники, Мираншах, 16 дек, срочно), «Контент-план на январь» (DeTroyd Smart, Худойберди, 20 дек, 0/4);
     Сегодня: «Съёмка рилс — 3 ролика» (DeTroyd Smart, Нур-Ислам и Мираншах, сегодня 15:00, 1/3), «Созвон с юристом…» (дело, команда, Мираншах, срок 13 дек — просрочено);
     В работе: «Запуск кампании «Новогоднее меню»» (DeTroyd System, Нур-Ислам, сегодня 18:00, таймер с 10:35:50 → 1:24:10, срочно и важно),
               «Обновить коммерческое предложение» (дело, команда, Худойберди, 17 дек, важно, 2/5);
     На проверке: «Макеты сторис ×6» (DeTroyd Smart, Мираншах, 15 дек); Готово: «Оплатить аренду офиса» (дело), «Отчёт за ноябрь» (DTR SYSTEM).
   Счётчик: всего 10 · Ожидание 5 · В работе 2 · На утверждении 1 · Готово 2 · просрочено 1 · срок сегодня 2 · проекты 5 · агентство 5; открытых 8.
   Колонки: 3 · 2 · 2 · 1 · 2. «Мой день»: Нур-Ислам — исполнитель трёх задач (☀ у трёх), «Запуск кампании» уже в плане дня. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const NOW = '2026-12-14T12:00:00+05:00';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html?ops=1', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate((now) => {
    window.LIVE = false;
    window.toast = t => (window.__toasts = (window.__toasts || [])).push(String(t));
    window.tMe = () => window.__me; window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.ME = window.tMe();
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('page-login').classList.add('hidden');
    document.getElementById('app-ag').classList.add('on');
    applyAgencyPerms();
    window.__dl = []; window.dlGoto = (pid, type, id) => window.__dl.push([pid, type, id]);
    OP.nowOverride = now;
    const C = (id, name, status, idx) => ({ id, agency_id: 'AG', name, status, idx, created_at: '2026-12-01T00:00:00Z' });
    const P = { p1: { name: 'DeTroyd Smart', status: 'active' }, p2: { name: 'DeTroyd System', status: 'active' }, p3: { name: 'DTR SYSTEM', status: 'active' }, p4: { name: 'DTR SYSTEM', status: 'archived' } };
    const T = (id, o) => Object.assign({ id, title: '', status: 'wait', project_id: null, agency_id: 'AG', assignee_id: null, assignees: [], created_by: 'u1', review_by: null,
      due_date: null, due_time: null, priority: null, subtasks: [], visibility: null, direction_id: null, board_column_id: 'c1', board_pos: 1024, timer_started: null, time_spent: 0,
      completed_at: null, created_at: '2026-12-10T10:00:00Z', projects: null }, o, o.project_id ? { projects: P[o.project_id] } : {});
    const sub = (n, d) => Array.from({ length: n }, (_, i) => ({ title: 'п' + i, done: i < d }));
    window.__db = {
      cols: [C('c1', 'Inbox', 'wait', 0), C('c2', 'Сегодня', 'wait', 1), C('c3', 'В работе', 'active', 2), C('c4', 'На проверке', 'review', 3), C('c5', 'Готово', 'done', 4)],
      dirs: [{ id: 'd1', name: 'Банк', idx: 0 }, { id: 'd2', name: 'Тендеры', idx: 1 }, { id: 'd3', name: 'Юридическое', idx: 2 }],
      team: [{ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner' }, { id: 'u2', full_name: 'Мираншах', role: 'member' }, { id: 'u3', full_name: 'Худойберди', role: 'member', is_pm: true }],
      day: [{ task_id: 't6', day: '2026-12-14', pos: 1024 }, { task_id: 't4', day: '2026-12-13', pos: 1024 }],   // t4 — во вчерашнем плане: сегодня ☀ не горит
      tasks: [
        T('t1', { title: 'Пакет документов к тендеру', assignee_id: 'u1', assignees: ['u1'], due_date: '2026-12-18', priority: 'urgent_important', visibility: 'participants', direction_id: 'd2', board_pos: 1024 }),
        T('t2', { title: 'Сверить акт с банком', assignee_id: 'u2', due_date: '2026-12-16', priority: 'urgent', visibility: 'participants', direction_id: 'd1', board_pos: 2048 }),
        T('t3', { title: 'Контент-план на январь', project_id: 'p1', assignee_id: 'u3', due_date: '2026-12-20', subtasks: sub(4, 0), board_pos: 3072 }),
        T('t4', { title: 'Съёмка рилс — 3 ролика', project_id: 'p1', assignee_id: 'u1', assignees: ['u1', 'u2'], due_date: '2026-12-14', due_time: '15:00', subtasks: sub(3, 1), board_column_id: 'c2', board_pos: 1024 }),
        T('t5', { title: 'Созвон с юристом по договору аренды', assignee_id: 'u2', due_date: '2026-12-13', visibility: 'team', direction_id: 'd3', board_column_id: 'c2', board_pos: 2048 }),
        T('t6', { title: 'Запуск кампании «Новогоднее меню»', project_id: 'p2', status: 'active', assignee_id: 'u1', due_date: '2026-12-14', due_time: '18:00', priority: 'urgent_important',
          timer_started: '2026-12-14T10:35:50+05:00', board_column_id: 'c3', board_pos: 1024 }),
        T('t7', { title: 'Обновить коммерческое предложение', status: 'active', assignee_id: 'u3', due_date: '2026-12-17', priority: 'important', subtasks: sub(5, 2), visibility: 'team', board_column_id: 'c3', board_pos: 2048 }),
        T('t8', { title: 'Макеты сторис ×6', project_id: 'p1', status: 'review', assignee_id: 'u2', due_date: '2026-12-15', board_column_id: 'c4' }),
        T('t9', { title: 'Оплатить аренду офиса', status: 'done', assignee_id: 'u2', visibility: 'team', completed_at: '2026-12-12T10:00:00+05:00', board_column_id: 'c5' }),
        T('t10', { title: 'Отчёт за ноябрь', project_id: 'p3', status: 'done', assignee_id: 'u3', completed_at: '2026-12-13T10:00:00+05:00', board_column_id: 'c5', board_pos: 2048 }),
        T('t11', { title: 'Задача архивного проекта', project_id: 'p4', assignee_id: 'u1', board_pos: 4096 })]
    };
    window.__calls = []; window.__REAL_IO = Object.assign({}, OP_IO); window.__rt = null;
    const db = window.__db, cp = x => JSON.parse(JSON.stringify(x)), colOf = id => db.cols.find(c => c.id === id);
    Object.assign(OP_IO, {
      async load() { __calls.push(['load']); return cp({ cols: db.cols, dirs: db.dirs, tasks: db.tasks, team: db.team, day: db.day }); },
      async loadTasks() { __calls.push(['loadTasks']); return cp(db.tasks); },
      async addAgency(row) { __calls.push(['addAgency', row]); const t = T('n' + db.tasks.length, Object.assign({}, row, { visibility: row.visibility || 'participants' }));
        if (row.board_column_id) t.status = colOf(row.board_column_id).status; db.tasks.push(t); return cp(t); },
      async updAgency(id, patch) { __calls.push(['updAgency', id, patch]); const t = db.tasks.find(x => x.id === id); Object.assign(t, patch);
        if (patch.board_column_id) t.status = colOf(patch.board_column_id).status; return cp(t); },
      async place(id, col, pos) { __calls.push(['place', id, col, pos]); if (window.__placeFail) throw new Error('planner_place_forbidden');
        const t = db.tasks.find(x => x.id === id); t.board_column_id = col; t.board_pos = pos; return { id, board_column_id: col, board_pos: pos }; },
      async moveProject(t, status) { __calls.push(['moveProject', t.id, status]); const x = db.tasks.find(y => y.id === t.id); x.status = status;
        x.board_column_id = db.cols.find(c => c.status === status).id; },
      async dayAdd(taskId, day, pos) { __calls.push(['dayAdd', taskId, day]); const d = { task_id: taskId, day, pos }; db.day.push(d); return d; },
      async dayDel(taskId) { __calls.push(['dayDel', taskId]); db.day = db.day.filter(d => d.task_id !== taskId); },
      async colAdd(row) { __calls.push(['colAdd', row]); const c = C('c' + (db.cols.length + 1), row.name, row.status, row.idx); db.cols.push(c); return c; },
      async colUpd(id, patch) { __calls.push(['colUpd', id, patch]); Object.assign(colOf(id), patch); return colOf(id); },
      async colDel(id) { __calls.push(['colDel', id]); db.cols = db.cols.filter(c => c.id !== id); },
      watch(fn) { window.__rt = fn; return 'ch'; }, unwatch() {}
    });
    agNav('planner');
  }, NOW);
  await page.waitForTimeout(300);

  const S = () => page.evaluate(() => {
    const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const w = document.querySelector('#content-ag .op-wrap');
    if (!w) return null;
    const lanes = Array.from(w.querySelectorAll('.op-lane')).map(l => ({ name: t(l.querySelector('.op-lh-t b')), st: t(l.querySelector('.op-lh-t small')), n: t(l.querySelector('.op-lh-n')),
      cards: Array.from(l.querySelectorAll('.op-card')).map(c => c.dataset.tid), add: !!l.querySelector('.op-add') }));
    const ind = w.querySelector('.op-ind');
    return { lanes, ind: t(ind), indLbl: ind && ind.getAttribute('aria-label'), over: t(w.querySelector('.op-ind-o')), pop: t(w.querySelector('.op-pop[role=dialog]')),
      chip: t(w.querySelector('.op-chip')), seg: Array.from(w.querySelectorAll('.op-seg[aria-label="Чьи задачи"] .op-btn')).map(t),
      suns: Array.from(w.querySelectorAll('.op-sun')).map(s => s.closest('.op-card').dataset.tid + (s.classList.contains('on') ? '+' : '')),
      card: id => null, h1: t(document.querySelector('#content-ag h1')), colsBtn: t(w.querySelector('.op-cols-btn')) };
  });
  const card = (id) => page.evaluate((id) => { const c = document.querySelector('.op-card[data-tid="' + id + '"]'); const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const parts = e => e ? Array.from(e.children).map(t).filter(Boolean).join(' ') : '';
    return c ? { kind: parts(c.querySelector('.op-ck')), title: t(c.querySelector('.op-ct')), foot: parts(c.querySelector('.op-cf')), who: Array.from(c.querySelectorAll('.op-av')).map(a => a.textContent + ':' + a.title), cls: c.className } : null; }, id);

  console.log('[Д] доска');
  let s = await S();
  ok('с флажком ?ops=1 открывается новая доска Планёрки', !!s, s);
  ok('пять колонок: Inbox · Сегодня · В работе · На проверке · Готово, у каждой подпись статуса', s && s.lanes.map(l => l.name + '/' + l.st).join('|')
    === 'Inbox/статус «Ожидание»|Сегодня/статус «Ожидание»|В работе/статус «В работе»|На проверке/статус «На утверждении»|Готово/статус «Готово»', s && s.lanes);
  ok('в колонках 3 · 2 · 2 · 1 · 2 задачи; задача архивного проекта не показана', s && s.lanes.map(l => l.n).join('·') === '3·2·2·1·2' && s.lanes.map(l => l.cards.length).join('·') === '3·2·2·1·2'
    && !s.lanes.some(l => l.cards.includes('t11')), s && s.lanes.map(l => l.n));
  ok('порядок в колонке — по месту: Inbox — тендер, банк, контент-план', s && s.lanes[0].cards.join(',') === 't1,t2,t3', s && s.lanes[0].cards);
  ok('«+ Новая задача» — только в Inbox', s && s.lanes.map(l => l.add ? 1 : 0).join('') === '10000', s && s.lanes.map(l => l.add));
  ok('заголовок «Планёрка» — только для диктора, на месте — индикатор', s && s.h1 === 'Планёрка — доска' && !!s.ind, s && s.h1);
  ok('кнопка «Колонки доски» на месте', s && s.colsBtn === 'Колонки доски', s && s.colsBtn);

  console.log('[И] индикатор');
  ok('индикатор: «10 задач», красная метка просроченных — 1', s && /^10\s?задач/.test(s.ind) && s.over === '1', s && s.ind);
  ok('подпись для диктора: «Всего 10 задач, 8 открытых, 1 просрочено»', s && s.indLbl === 'Всего 10 задач, 8 открытых, 1 просрочено', s && s.indLbl);
  await page.click('.op-ind'); s = await S();
  ok('по нажатию — окошко: всего 10; Ожидание 5 · В работе 2 · На утверждении 1 · Готово за неделю 2; просрочено 1 · сегодня 2 · проекты 5 · агентство 5',
    s && s.pop.replace(/ /g, '').indexOf('Всегозадач10Ожидание5Вработе2Наутверждении1Готовозанеделю2Просрочено1Сроксегодня2Задачипроектов5Делаагентства5') === 0, s && s.pop);
  await page.click('.op-pop-r:has-text("Просрочено")'); s = await S();
  ok('строка «Просрочено» — на доске только «Созвон с юристом» (в «Сегодня»), рядом плашка «Просрочено ✕»',
    s && s.lanes.map(l => l.cards.join(',')).join('|') === '|t5|||' && s.chip === 'Просрочено ✕' && s.lanes[1].n === '1', s && s.lanes);
  await page.click('.op-chip'); s = await S();
  ok('нажали плашку — фильтр снят, снова 10 задач по колонкам', s && s.lanes.map(l => l.cards.length).join('·') === '3·2·2·1·2' && !s.chip, s && s.lanes.map(l => l.cards.length));
  await page.click('.op-ind'); await page.click('.op-pop-r:has-text("Дела агентства")'); s = await S();
  ok('строка «Дела агентства» — фильтр индикатора: тендер, банк | созвон | КП | — | аренда, плашка «Дела агентства ✕», переключатель «Все» не тронут',
    s && s.lanes.map(l => l.cards.join(',')).join('|') === 't1,t2|t5|t7||t9' && s.chip === 'Дела агентства ✕' && s.seg[0] === 'Все 10', s && [s.lanes.map(l => l.cards), s.chip, s.seg]);
  await page.click('.op-dd button:has-text("Ответственный")'); await page.click('.op-dd .op-pop-r:has-text("Мираншах")'); await page.click('.op-ind'); s = await S();
  ok('счётчик — по включённым фильтрам: у Мираншаха 5 (банк, съёмка, созвон, сторис, аренда) — проекты 2, агентство 3',
    s && /^Всегозадач5/.test(s.pop.replace(/ /g, '')) && /Задачипроектов2Делаагентства3/.test(s.pop.replace(/ /g, '')), s && s.pop);
  await page.click('.op-foot'); await page.click('.op-dd button:has-text("Ответственный")'); await page.click('.op-dd .op-pop-r:has-text("Все")');
  await page.click('.op-chip'); await page.click('.op-ind'); s = await S();
  await page.click('.op-foot'); s = await S();
  ok('щелчок мимо закрывает окошко индикатора', s && !s.pop, s && s.pop);
  ok('плашку сняли — снова 3 · 2 · 2 · 1 · 2', s && s.lanes.map(l => l.cards.length).join('·') === '3·2·2·1·2', s && s.lanes.map(l => l.cards.length));
  await page.click('.op-ind'); await page.keyboard.press('Escape'); s = await S();
  ok('Esc закрывает окошко индикатора', s && !s.pop, s && s.pop);

  console.log('[К] карточки');
  ok('переключатель: Все 10 · Проекты 5 · Агентство 5', s && s.seg.join('|') === 'Все 10|Проекты 5|Агентство 5', s && s.seg);
  let c6 = await card('t6'), c1 = await card('t1'), c3 = await card('t3'), c5 = await card('t5'), c4 = await card('t4');
  ok('задача проекта: метка проекта, «Срочно и важно», «сегодня · 18:00», идущий таймер «1:24:10», аватар НИ — Нур-Ислам',
    c6 && c6.kind === 'DeTroyd System' && /^Срочно и важно сегодня · 18:00 ▶ 1:24:10/.test(c6.foot) && c6.who.join() === 'НИ:Нур-Ислам', c6);
  ok('дело агентства: «Агентство · Тендеры · участники», срок «18 дек»', c1 && c1.kind === 'Агентство · Тендеры · участники' && /18 дек/.test(c1.foot), c1);
  ok('подзадачи «☑ 0/4», срок «20 дек», без ☀ (не моя)', c3 && /20 дек ☑ 0\/4/.test(c3.foot) && c3.who.join() === 'ХУ:Худойберди', c3);
  ok('просроченная: «просрочено · 13 дек», красноватая рамка; командное дело без «участники»',
    c5 && /просрочено · 13 дек/.test(c5.foot) && /over-d/.test(c5.cls) && c5.kind === 'Агентство · Юридическое', c5);
  ok('у задачи двух исполнителей — оба аватара', c4 && c4.who.join() === 'НИ:Нур-Ислам,МИ:Мираншах', c4);
  ok('☀ — только на моих задачах (3), «Запуск кампании» в плане на сегодня, «Съёмка» — только во вчерашнем (не горит)', s && s.suns.sort().join(',') === 't1,t4,t6+', s && s.suns);
  const dayN = () => page.evaluate(() => (document.querySelector('.op-vseg .op-n') || {}).textContent || '');
  ok('«Мой день 2»: мои на сегодня — съёмка и запуск кампании', (await dayN()) === '2', await dayN());
  await page.click('.op-card[data-tid="t1"] .op-sun'); s = await S();
  ok('положил тендер в план дня — «Мой день 3»', (await dayN()) === '3', await dayN());
  ok('☀ на тендере — в план дня на сегодня, кнопка подсвечена', s && s.suns.includes('t1+') && (await page.evaluate(() => JSON.stringify(__calls.filter(c => c[0] === 'dayAdd')))) === '[["dayAdd","t1","2026-12-14"]]', s && s.suns);
  await page.click('.op-card[data-tid="t3"]');
  ok('нажали задачу проекта — открывается она в проекте', (await page.evaluate(() => JSON.stringify(__dl))) === '[["p1","task","t3"]]', await page.evaluate(() => __dl));

  console.log('[Ф] фильтры');
  await page.click('.op-dd button:has-text("Ответственный")'); await page.click('.op-dd .op-pop-r:has-text("Худойберди")'); s = await S();
  ok('Ответственный: Худойберди — контент-план | — | КП | — | отчёт', s && s.lanes.map(l => l.cards.join(',')).join('|') === 't3||t7||t10', s && s.lanes.map(l => l.cards));
  await page.click('.op-dd button:has-text("Ответственный")'); await page.click('.op-dd .op-pop-r:has-text("Все")');
  await page.fill('#op-s', 'банк'); await page.waitForTimeout(300); s = await S();
  ok('поиск «банк» — только «Сверить акт с банком», поле не теряет фокус', s && s.lanes.map(l => l.cards.join(',')).join('|') === 't2||||'
    && await page.evaluate(() => document.activeElement && document.activeElement.id === 'op-s'), s && s.lanes.map(l => l.cards));
  await page.fill('#op-s', ''); await page.waitForTimeout(300);
  await page.click('.op-dd button:has-text("Приоритет")'); await page.click('.op-dd .op-pop-r:has-text("Срочно и важно")'); s = await S();
  ok('Приоритет: срочно и важно — тендер и запуск кампании', s && s.lanes.map(l => l.cards.join(',')).join('|') === 't1||t6||', s && s.lanes.map(l => l.cards));
  await page.click('.op-dd button:has-text("Приоритет")'); await page.click('.op-dd .op-pop-r:has-text("Все")'); s = await S();

  console.log('[П] перенос');
  const calls = () => page.evaluate(() => { const c = __calls.filter(x => x[0] !== 'load' && x[0] !== 'loadTasks' && x[0] !== 'dayAdd'); __calls.length = 0; return c; });
  await calls();
  await page.evaluate(() => opMove('t2', 'c3', null));
  let cl = await calls();
  ok('дело «Сверить акт» в «В работе»: одна запись — колонка, место в конце (2048 + 1024), запущен рабочий таймер',
    cl.length === 1 && cl[0][0] === 'updAgency' && cl[0][2].board_column_id === 'c3' && cl[0][2].board_pos === 3072 && /^2026-12-14T07:00:00/.test(cl[0][2].timer_started || ''), cl);
  await page.evaluate(() => opMove('t3', 'c2', null));
  cl = await calls();
  ok('задача проекта из Inbox в «Сегодня» (тот же статус) — только место на доске: 2048 + 1024', cl.length === 1 && cl[0][0] === 'place' && cl[0][2] === 'c2' && cl[0][3] === 3072, cl);
  await page.evaluate(() => opMove('t3', 'c3', 't6'));
  cl = await calls();
  ok('задача проекта в «В работе» перед «Запуском кампании» — смена статуса путём проекта, затем место ((1024 − 2048) + 1024) / 2 = 0',
    cl.length === 2 && cl[0].join() === 'moveProject,t3,active' && cl[1][0] === 'place' && cl[1][2] === 'c3' && cl[1][3] === 0, cl);
  await page.evaluate(() => { window.__toasts = []; return opMove('t1', 'c4', null); });
  cl = await calls();
  ok('в «На проверке» перетаскиванием нельзя — подсказка про окно задачи, записей нет',
    cl.length === 0 && (await page.evaluate(() => __toasts.join('|'))).indexOf('На проверку задача уходит из её окна') >= 0, await page.evaluate(() => __toasts));
  await page.evaluate(() => { window.__placeFail = true; window.__toasts = []; return opMove('t4', 'c1', null); });
  cl = await calls();
  ok('база не пустила — понятная подсказка и доска перечитана из базы', (await page.evaluate(() => __toasts.join('|'))) === 'Эту карточку переставить нельзя — нет прав на задачу'
    && (await page.evaluate(() => OP.tasks.find(t => t.id === 't4').board_column_id)) === 'c2', await page.evaluate(() => __toasts));
  await page.evaluate(() => { window.__placeFail = false; window.__toasts = []; return opMove('t8', 'c5', null); });
  cl = await calls();
  ok('с утверждения перетаскиванием не снять — решение за проверяющим, записей нет', cl.length === 0
    && (await page.evaluate(() => __toasts.join('|'))).indexOf('С утверждения задачу снимает решение проверяющего') >= 0, await page.evaluate(() => __toasts));
  await page.evaluate(() => { window.__toasts = []; window.__mpSave = OP_IO.moveProject; OP_IO.moveProject = async () => { __calls.push(['moveProject-fail']); throw new Error('op_shown'); }; return opMove('t10', 'c3', null); });
  cl = await calls();
  ok('путь проекта отказал (сам показал причину) — доска своей второй подсказки не добавляет и перечитана', (await page.evaluate(() => __toasts.length)) === 0
    && cl.some(c => c[0] === 'moveProject-fail') && (await page.evaluate(() => OP.tasks.find(t => t.id === 't10').board_column_id)) === 'c5', [cl, await page.evaluate(() => __toasts)]);
  await page.evaluate(() => { OP_IO.moveProject = window.__mpSave; });
  await page.focus('.op-card[data-tid="t5"]'); await page.keyboard.press('Alt+ArrowLeft'); await page.waitForTimeout(150);
  cl = await calls();
  ok('с клавиатуры: Alt+← на «Созвоне» — в Inbox (тот же статус), фокус остался на карточке', cl.length === 1 && cl[0][0] === 'place' && cl[0][1] === 't5' && cl[0][2] === 'c1'
    && await page.evaluate(() => document.activeElement && document.activeElement.dataset.tid === 't5'), cl);
  await page.evaluate(() => { opMove('t5', 'c2', null); });
  await page.waitForTimeout(100); await calls();

  console.log('[Р] реальное время');
  await page.fill('#op-q', 'Черновик'); await page.focus('#op-q');
  await page.evaluate(() => { __db.tasks.find(t => t.id === 't7').title = 'КП обновлено'; __rt('project_tasks'); }); await page.waitForTimeout(600);
  ok('событие из базы — доска перечитала задачи, недописанная строка и фокус на месте',
    (await card('t7')).title === 'КП обновлено' && await page.evaluate(() => document.activeElement.id === 'op-q' && document.activeElement.value === 'Черновик')
    && (await page.evaluate(() => __calls.filter(c => c[0] === 'load').length)) === 0 && (await page.evaluate(() => __calls.filter(c => c[0] === 'loadTasks').length)) === 1, await page.evaluate(() => __calls));
  await page.fill('#op-q', '');
  await page.evaluate(() => { window.__curSave = window._agCurModule; window._agCurModule = () => 'projects'; __db.tasks.find(t => t.id === 't7').title = 'КП отправлено'; __rt('project_tasks'); });
  await page.waitForTimeout(600);
  const staleNow = await page.evaluate(() => OP.stale);
  await page.evaluate(() => { window._agCurModule = window.__curSave; renderPlanner(); }); await page.waitForTimeout(300);
  ok('событие, пока человек в другом разделе, — доска помечена устаревшей; вернулся — свежая', staleNow === true && (await card('t7')).title === 'КП отправлено' && (await page.evaluate(() => OP.stale)) === false, staleNow);

  console.log('[Б] быстрая строка');
  await page.fill('#op-q', 'Позвонить в банк'); await page.press('#op-q', 'Enter'); await page.waitForTimeout(150);
  cl = await calls();
  ok('«Позвонить в банк» + Enter — дело агентства себе в Inbox, видят участники', cl.length === 1 && cl[0][0] === 'addAgency'
    && JSON.stringify(cl[0][1]) === JSON.stringify({ title: 'Позвонить в банк', assignee_id: 'u1', assignees: ['u1'], visibility: 'participants', board_column_id: 'c1' }), cl);
  s = await S();
  ok('новое дело сразу на доске (в Inbox: тендер и новое — остальное уже перенесли), поле пустое и в фокусе', s && s.lanes[0].cards.join(',') === 't1,n11' && await page.evaluate(() => document.activeElement.id === 'op-q' && document.activeElement.value === ''), s && s.lanes[0].cards);

  console.log('[О] окно «Колонки доски»');
  await page.click('.op-cols-btn');
  const W = () => page.evaluate(() => { const m = document.getElementById('op-cw'); const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return m ? { cov: Array.from(m.querySelectorAll('.op-cw-cov>div')).map(t), rows: Array.from(m.querySelectorAll('.op-cw-row')).map(r => ({ name: r.querySelector('input').value,
      sel: r.querySelector('select').disabled, del: r.querySelector('[aria-label="Удалить колонку"]').disabled, n: t(r.querySelector('.op-cw-n')) })), save: !!Array.from(m.querySelectorAll('button')).find(x => /Сохранить/.test(x.textContent)) } : null; });
  let w = await W();
  ok('сверху — колонок у каждого статуса: Ожидание 2 · В работе 1 · На утверждении 1 · Готово 1', w && w.cov.join('|') === 'Ожидание2 колонки|В работе1 колонка|На утверждении1 колонка|Готово1 колонка', w && w.cov);
  ok('удалить можно только Inbox и «Сегодня»; статус не сменить ни у одной (все заняты или последние)',
    w && w.rows.map(r => r.del ? 0 : 1).join('') === '11000' && w.rows.every(r => r.sel), w && w.rows);
  await page.evaluate(() => { opCwName(1, 'Сегодня важное'); opCwAdd(); opCwKey({ altKey: true, key: 'ArrowDown', preventDefault() {} }, 0); });
  await page.click('#op-cw button:has-text("Сохранить")'); await page.waitForTimeout(150);
  cl = await calls();
  ok('сохранили: сначала новая колонка (6-я), потом «Сегодня важное» наверх и Inbox второй', cl.map(c => c[0]).join(',').indexOf('colAdd') === 0
    && cl.some(c => c[0] === 'colAdd' && c[1].name === 'Новая колонка' && c[1].status === 'wait' && c[1].idx === 5)
    && cl.some(c => c[0] === 'colUpd' && c[1] === 'c2' && c[2].name === 'Сегодня важное' && c[2].idx === 0) && cl.some(c => c[0] === 'colUpd' && c[1] === 'c1' && c[2].idx === 1), cl);
  s = await S();
  ok('на доске шесть колонок; первая — «Сегодня важное», и «+ Новая задача» теперь в ней (первая колонка «Ожидания»)',
    s && s.lanes.length === 6 && s.lanes[0].name === 'Сегодня важное' && s.lanes[0].add && !s.lanes[1].add, s && s.lanes.map(l => l.name + (l.add ? '+' : '')));
  await page.evaluate(() => { window.__me = { id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' }; OP.loaded = false; return opLoad(true).then(opPaint); });
  await page.click('.op-cols-btn'); w = await W();
  ok('у сотрудника окно колонок — только просмотр: без «Сохранить», поля закрыты', w && !w.save && w.rows.every(r => r.del), w);
  await page.evaluate(() => pd2Close());

  console.log('[Д] дверь наружу: настоящие запросы OP_IO к клиенту Supabase');
  const door = await page.evaluate(async () => {
    const R = window.__REAL_IO, seen = [];
    const q = (table) => { const st = { table, ops: [] }; seen.push(st); const b = new Proxy({}, { get(_, k) {
      if (k === 'then') return (res) => res({ data: st.table === 'project_tasks' && !st.ops.some(o => o[0] === 'gt') ? [{ id: 'a1', title: 'x' }] : [], error: null });
      return (...a) => { st.ops.push([k].concat(a)); return b; }; } }); return b; };
    const sb = window.SB, save = { from: sb.from, rpc: sb.rpc };          /* подменяем только дверь наружу — методы клиента Supabase */
    sb.from = q; sb.rpc = async (n, args) => { seen.push({ rpc: n, args }); return { data: n === 'update_project_task' ? [{ id: args.task_id }] : { id: args.p_task, board_column_id: args.p_column, board_pos: args.p_pos }, error: null }; };
    let tasks, placed, moved;
    try { tasks = await R.loadTasks(); placed = await R.place('t3', 'c2', 512);
      const t = { id: 'p9', project_id: 'p1', status: 'wait', time_spent: 0, timer_started: null, review_spent: 0, review_started: null, assignee_id: 'u2' };
      moved = await R.moveProject(t, 'active').then(() => 'ok', e => String(e.message)); }
    finally { sb.from = save.from; sb.rpc = save.rpc; }
    return { tasks, placed, moved, seen: JSON.parse(JSON.stringify(seen)) };
  });
  const tq = door.seen.find(x => x.table === 'project_tasks');
  ok('задачи читаются одной выборкой: открытые и сделанные с 8 декабря (7 дней с сегодня), по номеру страницами',
    tq && JSON.stringify(tq.ops.find(o => o[0] === 'or')) === JSON.stringify(['or', 'status.neq.done,completed_at.gte.2026-12-07T19:00:00.000Z']) && tq.ops.some(o => o[0] === 'order' && o[1] === 'id'), tq);
  ok('место на доске — planner_task_place(p_task, p_column, p_pos)', JSON.stringify(door.seen.find(x => x.rpc === 'planner_task_place')) === JSON.stringify({ rpc: 'planner_task_place', args: { p_task: 't3', p_column: 'c2', p_pos: 512 } }), door.seen);
  const up = door.seen.find(x => x.rpc === 'update_project_task');
  ok('смена статуса задачи проекта — общим путём проекта (update_project_task): статус «В работе» и старт рабочего таймера',
    door.moved === 'ok' && up && up.args.task_id === 'p9' && up.args.patch.status === 'active' && !!up.args.patch.timer_started && up.args.patch.time_spent === 0, [door.moved, up]);

  console.log('[Б] безопасность и флажок');
  await page.evaluate(() => { __db.tasks.push(Object.assign({}, __db.tasks[0], { id: 'x1', title: '<img src=x onerror="window.__xss=1">', board_pos: 9999 })); return opLoad(true).then(opPaint); });
  ok('название с разметкой показано текстом и не выполняется', (await card('x1')).title === '<img src=x onerror="window.__xss=1">' && !(await page.evaluate(() => window.__xss)), await card('x1'));
  await page.evaluate(() => { history.replaceState(null, '', location.pathname); localStorage.removeItem('pl-ops'); renderPlanner(); });
  ok('без флажка — прежняя Планёрка (новой доски нет)', await page.evaluate(() => !document.querySelector('#content-ag .op-wrap') && !!document.querySelector('#content-ag .pl-wrap')));
  ok('ошибок на странице нет', errs.length === 0, errs.slice(0, 3));

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
