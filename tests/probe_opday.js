/* probe_opday — новая Планёрка, этап 4: «Мой день» (docs/design/planner-ops.md, раздел 2.2, артборд Day).

   База — op_fake.js: понедельник 14.12.2026 12:00 (Ташкент), вошёл Нур-Ислам (u1). Посчитано на бумаге:
     план на сегодня — только его задачи со сроком сегодня или просроченные, и то, что он положил в план сам:
       «Съёмка рилс — 3 ролика» (DeTroyd Smart, 15:00) и «Запуск кампании «Новогоднее меню»» (DeTroyd System, 18:00, таймер с 10:35:50);
       сделано 0 из 2 — 0%; идёт таймер 1:24:10 = 5050 с;
     «Можно взять»: «Пакет документов к тендеру» (18 дек); вчерашняя «Съёмка» уже в плане — во «Вчера не успели» её нет;
     «Поставил я — другим»: 7 задач, свежие сверху — «Отчёт за ноябрь» (сделан 13 дек — «вчера»), «Оплатить аренду офиса» (12 дек),
       дальше заведённые 10 дек — по алфавиту: контент-план, макеты сторис, коммерческое предложение, акт с банком, созвон с юристом. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
const PLAN_AFTER = 't4,n11,t6,tx,tb,tc,ta';   /* после ✓ у ta, без фильтров: открытые по сроку (tb уже без срока, как tc), сделанная ta — внизу */
const PLAN_ORDER = 'ta,t4,n11,t6,tx,tb,tc';   /* по сроку: 13.12 · 14.12 15:00 · 14.12 17:00 (n11 — завели в [+]) · 14.12 18:00 · 14.12 без времени · 16.12 · без срока */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.removeItem('pl-ops-view:u1'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW);
  /* путь проекта в подмене: «В работу» запускает таймер, как tTaskMove */
  await page.evaluate(() => { OP_IO.moveProject = async (t, status) => { __calls.push(['moveProject', t.id, status]); const x = __db.tasks.find(y => y.id === t.id);
    x.status = status; x.board_column_id = __db.cols.find(c => c.status === status).id; x.timer_started = status === 'active' ? new Date(OP.nowOverride).toISOString() : null; }; });
  await page.waitForTimeout(300);
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const reset = () => page.evaluate(() => { __calls.length = 0; window.__toasts = []; });
  const D = () => page.evaluate(() => { const w = document.querySelector('#content-ag .op-wrap'); if (!w) return null;
    /* текст по листьям, через пробел: соседние плашки не слипаются */
    const t = e => { if (!e) return ''; const w2 = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w2.nextNode())) { const x = n.textContent.trim(); if (x) out.push(x); }
      return out.join(' ').replace(/\s+/g, ' '); };
    const rows = sel => Array.from(w.querySelectorAll(sel)).map(r => ({ id: r.dataset.tid, title: t(r.querySelector('.op-prow-t')), tags: Array.from(r.querySelectorAll('.op-tag,.op-why')).map(t),
      cls: r.className, play: t(r.querySelector('.op-play')), chk: r.querySelector('.op-chk') && r.querySelector('.op-chk').getAttribute('aria-pressed') }));
    return { h1: t(document.querySelector('#content-ag h1')), prog: t(w.querySelector('.op-prog')), progLbl: w.querySelector('.op-prog') && w.querySelector('.op-prog').getAttribute('aria-label'),
      bars: Array.from(w.querySelectorAll('.op-prog-b i')).map(i => i.className === 'on' ? 1 : 0).join(''), tmr: t(w.querySelector('.op-tmr')),
      plan: rows('.op-day-plan .op-prow'), take: Array.from(w.querySelectorAll('.op-day-side .op-box:first-child .op-grp,.op-day-side .op-box:first-child .op-trow')).map(t),
      given: Array.from(w.querySelectorAll('.op-day-side .op-box:last-child .op-trow')).map(t), tg: t(w.querySelector('.op-tgb')),
      seg: Array.from(w.querySelectorAll('.op-vseg .op-btn')).map(x => t(x) + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')), board: !!w.querySelector('.op-board') }; });

  console.log('[Д] вид');
  ok('по умолчанию — доска; «Мой день 2» в переключателе', (await D()).board && (await D()).seg.join('|') === 'Мой день 2|Доска*|Статистика', (await D()).seg);
  const go = async v => { await page.click('.op-vseg .op-btn:has-text("' + (v === 'day' ? 'Мой день' : 'Доска') + '")'); await page.waitForFunction(v => document.querySelector('.op-wrap').dataset.opv === v, v); };   // сначала едет бегунок, потом меняется экран
  await go('day');
  let d = await D();
  ok('«Мой день» открывает свой вид: без доски, заголовок для диктора, выбор запомнен — у каждого свой (ключ pl-ops-view:u1)', d && !d.board && d.h1 === 'Планёрка — мой день'
    && (await page.evaluate(() => localStorage.getItem('pl-ops-view:u1'))) === 'day' && d.seg.join('|') === 'Мой день 2*|Доска|Статистика', d && [d.h1, d.seg]);

  console.log('[П] план на сегодня');
  ok('в плане — съёмка (15:00) и запуск кампании (18:00), только мои', d.plan.map(r => r.id).join() === 't4,t6', d.plan.map(r => r.id));
  ok('строка: проект, статус, срок, почему в плане', JSON.stringify(d.plan[0].tags) === JSON.stringify(['DeTroyd Smart', 'Ожидание', '15:00', 'срок сегодня — попала в план сама'])
    && JSON.stringify(d.plan[1].tags) === JSON.stringify(['DeTroyd System', 'В работе', '18:00', 'срок сегодня — попала в план сама']), d.plan.map(r => r.tags));
  ok('прогресс: 0%, «0 из 2 сделано», два деления', d.prog === '0% 0 из 2 сделано' && d.bars === '00' && d.progLbl === 'Сделано 0 из 2 задач, 0%', [d.prog, d.bars, d.progLbl]);
  ok('идёт таймер: в шапке только время 1:24:10 и задача (артборд Pomo), для диктора — «Таймер»; в строке — ❚❚', d.tmr === 'Таймер 1:24:10 Запуск кампании «Новогоднее меню» ❚❚' && d.plan[1].play === '❚❚' && d.plan[0].play === '▶', [d.tmr, d.plan.map(r => r.play)]);

  console.log('[В] можно взять и поставил другим');
  ok('«Можно взять»: срок позже — тендер, 18 дек; вчерашняя съёмка уже в плане', JSON.stringify(d.take) === JSON.stringify(['Срок позже · 1', 'Пакет документов к тендеру Агентство · Тендеры 18 дек +']), d.take);
  ok('«Поставил я — другим»: 7, свежие сверху', d.given.length === 7 && /^СТ Отчёт за ноябрь DTR SYSTEM Готово вчера$/.test(d.given[0]) && /^МИ Оплатить аренду офиса Агентство Готово 12 дек$/.test(d.given[1])
    && d.given.slice(2).map(x => x.split(' ').slice(1, 3).join(' ')).join('|') === 'Контент-план на|Макеты сторис|Обновить коммерческое|Сверить акт|Созвон с', d.given);

  console.log('[Т] таймер');
  await reset(); await page.click('.op-prow[data-tid="t4"] .op-play'); await page.waitForTimeout(150);
  let c = await page.evaluate(() => __calls.map(x => x[0] + ':' + (x[1] && x[1].id || x[1] || '')));
  ok('▶ у съёмки: сначала пауза идущего «Запуска» по свежей строке (1:24:10 = 5050 с в время задачи и журнал), потом съёмка — в работу', c.slice(0, 4).join() === 'taskTime:t6,projPatch:t6,logWork:[object Object],moveProject:t4'
    && JSON.stringify((await calls('projPatch'))[0][2]) === '{"time_spent":5050,"timer_started":null}'
    && ((o) => o.project_id === 'p2' && o.task_id === 't6' && o.member_id === 'u1' && o.sec === 5050)((await calls('logWork'))[0][1]), c);
  d = await D();
  ok('теперь идёт таймер съёмки, у «Запуска» — ▶', d.tmr === 'Таймер 0:00:00 Съёмка рилс — 3 ролика ❚❚' && d.plan.find(r => r.id === 't4').play === '❚❚' && d.plan.find(r => r.id === 't6').play === '▶', [d.tmr, d.plan.map(r => r.play)]);

  console.log('[+] в план, сделано');
  await reset(); await page.click('.op-trow:has-text("Пакет документов") .op-plus'); await page.waitForTimeout(100); d = await D();
  ok('«+» — тендер в плане на сегодня, «добавлена вами»', JSON.stringify((await calls('dayAdd'))[0].slice(1)) === '["t1","2026-12-14"]' && d.plan.map(r => r.id).join() === 't4,t6,t1'
    && d.plan[2].tags.slice(-1)[0] === 'добавлена вами' && d.take.length === 0
    && (await page.evaluate(() => document.querySelector('.op-day-side .op-box:first-child .op-empty').textContent)) === 'Больше взять нечего', [await calls('dayAdd'), d.plan.map(r => r.id), d.take]);
  await reset(); await page.click('.op-prow[data-tid="t1"] .op-chk'); await page.waitForTimeout(100); d = await D();
  ok('✓ у тендера — «Готово» (колонка «Готово», таймер не идёт), прогресс 33% · 1 из 3', JSON.stringify((await calls('updAgency'))[0].slice(1)) === '["t1",{"board_column_id":"c5","timer_started":null}]'
    && d.prog === '33% 1 из 3 сделано' && d.bars === '001' && /done/.test(d.plan[2].cls), [await calls('updAgency'), d.prog, d.bars]);
  await reset(); await page.click('.op-prow[data-tid="t1"] .op-chk'); await page.waitForTimeout(100);
  ok('сняли ✓ — переносов не было: обратно в «Ожидание» (Inbox)', JSON.stringify((await calls('updAgency'))[0].slice(1)) === '["t1",{"board_column_id":"c1","timer_started":null}]', await calls('updAgency'));
  await page.click('.op-prow[data-tid="t1"] .op-chk'); await page.waitForTimeout(100);
  ok('фокус с клавиатуры остался на ✓ той же задачи', await page.evaluate(() => { const a = document.activeElement; return !!a && a.dataset.tid === 't1' && a.dataset.act === 'chk'; }));
  await page.evaluate(() => { window.__moves = { t1: 'c2' }; }); await reset(); await page.click('.op-prow[data-tid="t1"] .op-chk'); await page.waitForTimeout(100);
  ok('сняли ✓, а в «Готово» пришла из «Сегодня» — обратно в «Сегодня» (журнал переносов)', JSON.stringify((await calls('updAgency'))[0].slice(1)) === '["t1",{"board_column_id":"c2","timer_started":null}]', await calls('updAgency'));
  await page.evaluate(() => { window.__moves = {}; });
  await reset(); await page.click('.op-prow[data-tid="t1"] .op-play'); await page.waitForTimeout(150);
  c = await page.evaluate(() => __calls.map(x => x[0] + ':' + (x[1] && x[1].id || x[1] || '')));
  ok('▶ у дела агентства: идущая съёмка — на паузу, дело — «В работу» с таймером (время считает база)', c.join().indexOf('taskTime:t4,projPatch:t4') === 0
    && ((u) => u && u[1] === 't1' && u[2].board_column_id === 'c3' && u[2].timer_started === '2026-12-14T07:00:00.000Z')((await calls('updAgency'))[0]), c);

  await reset(); await page.click('.op-tmr .op-tmr-b'); await page.waitForTimeout(150); d = await D();
  ok('❚❚ в плашке — пауза дела агентства одной записью {timer_started:null}, плашка пропала', JSON.stringify((await calls('updAgency')).map(x => x.slice(1))) === '[["t1",{"timer_started":null}]]' && !d.tmr, [await calls('updAgency'), d.tmr]);

  console.log('[О] соисполнитель');
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't6'), { assignee_id: 'u2', assignees: ['u2', 'u1'], status: 'active', timer_started: '2026-12-14T11:00:00+05:00', board_column_id: 'c3' });
    Object.assign(__db.tasks.find(x => x.id === 't4'), { status: 'active', timer_started: null, board_column_id: 'c3' }); OP.loaded = false; return opLoad(true).then(opPaint); });
  await reset(); await page.click('.op-prow[data-tid="t4"] .op-play'); await page.waitForTimeout(150);
  ok('▶ у съёмки не ставит на паузу запуск, где часы пишутся на Мираншаха (ответственный — он)', !(await calls('projPatch')).some(x => x[1] === 't6') && !(await calls('logWork')).length
    && JSON.stringify((await calls('projPatch')).map(x => [x[1], Object.keys(x[2])])) === '[["t4",["timer_started"]]]', await page.evaluate(() => __calls.map(x => x[0] + ':' + x[1])));
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't4'), { timer_started: '2026-12-14T11:30:00+05:00' }); });
  await reset(); await page.evaluate(() => { const t = OP.tasks.find(x => x.id === 't4'); t.timer_started = null; }); await page.click('.op-prow[data-tid="t4"] .op-play'); await page.waitForTimeout(150);
  ok('таймер уже запустили в проекте — ▶ по устаревшей копии его не сбрасывает', !(await calls('projPatch')).length && (await calls('taskTime')).length === 1, await page.evaluate(() => __calls.map(x => x[0] + ':' + x[1])));
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't6'), { assignee_id: 'u1', assignees: [], status: 'active', timer_started: '2026-12-14T10:35:50+05:00', board_column_id: 'c3' });
    Object.assign(__db.tasks.find(x => x.id === 't4'), { status: 'wait', timer_started: null, board_column_id: 'c2' }); OP.loaded = false; return opLoad(true).then(opPaint); });

  console.log('[Н] вчера не успели');
  await page.evaluate(() => { __db.day = __db.day.filter(x => x.task_id !== 't1').concat([{ task_id: 't1', day: '2026-12-13', pos: 2048 }]);
    Object.assign(__db.tasks.find(x => x.id === 't1'), { status: 'wait', board_column_id: 'c1', timer_started: null }); OP.loaded = false; return opLoad(true).then(opPaint); });
  d = await D();
  ok('тендер был в плане 13 дек — «Вчера не успели · 1», «Срок позже» пуст', JSON.stringify(d.take) === JSON.stringify(['Вчера не успели · 1', 'Пакет документов к тендеру Агентство · Тендеры была в плане 13 дек +']), d.take);
  await reset(); await page.click('.op-all'); await page.waitForTimeout(150); d = await D();
  ok('«Добавить всё» — тендер в плане, запись дня одна (прошлый день заменён)', JSON.stringify((await calls('dayAdd')).map(x => x.slice(1))) === '[["t1","2026-12-14"]]' && d.plan.map(r => r.id).join() === 't4,t6,t1'
    && (await page.evaluate(() => OP.day.filter(x => x.task_id === 't1').length)) === 1, [await calls('dayAdd'), d.plan.map(r => r.id)]);
  await page.evaluate(() => { __db.day = __db.day.filter(x => x.task_id !== 't1'); OP.loaded = false; return opLoad(true).then(opPaint); });
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't1'), { due_date: '2026-12-11' }); OP.loaded = false; return opLoad(true).then(opPaint); });
  d = await D();
  ok('просроченный тендер попал в план сам — «просрочена — попала в план сама», первым', d.plan[0].id === 't1' && d.plan[0].tags.slice(-1)[0] === 'просрочена — попала в план сама' && /over/.test(d.plan[0].cls), d.plan[0]);
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't1'), { due_date: '2026-12-18' }); OP.loaded = false; return opLoad(true).then(opPaint); });

  console.log('[С] строка «Добавить в план»');
  await page.click('#op-q'); await page.keyboard.type('Позвонить в банк @Мираншах 17:00');
  const chips = await page.evaluate(() => Array.from(document.querySelectorAll('#op-qp .op-qp-c')).map(o => o.textContent.replace(/\s+/g, ' ').trim()));
  ok('«что получится»: на меня, сегодня 17:00, в план на сегодня', chips.indexOf('Ответственный: Нур-Ислам') >= 0 && chips.indexOf('Срок: 14 дек, 17:00') >= 0 && chips.indexOf('Мой день: сегодня') >= 0, chips);
  ok('@Мираншах в «Моём дне» не пропадает молча — пояснение, что задача ставится на вас', await page.evaluate(() => Array.from(document.querySelectorAll('#op-qp .op-qp-note')).some(n => n.textContent === 'В «Моём дне» задача ставится на вас — поручить другому можно с доски')));
  await reset(); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  const ad = await calls('addAgency'); d = await D();
  ok('Enter — дело на себя, сегодня 17:00, без Telegram, и сразу в плане', ad.length === 1 && ad[0][1].assignee_id === 'u1' && ad[0][1].due_date === '2026-12-14' && ad[0][1].due_time === '17:00'
    && !(await calls('notify')).length && d.plan.some(r => r.title === 'Позвонить в банк'), [ad, d.plan.map(r => r.title)]);

  console.log('[Ч] утренняя сводка');
  d = await D();
  ok('кнопка «Утренняя сводка · выкл»', d.tg === 'Утренняя сводка · выкл', d.tg);
  await reset(); await page.click('.op-tgb'); await page.waitForTimeout(100); d = await D();
  ok('нажали — включили: «вкл»', JSON.stringify(await calls('tgSet')) === '[["tgSet",true]]' && d.tg === 'Утренняя сводка · вкл', [await calls('tgSet'), d.tg]);
  /* «скоро срок» с 6б шлёт tg-cron, выключатель им не управляет — подсказка о нём не обещает */
  const tip = await page.evaluate(() => document.querySelector('.op-tgb').title);
  ok('подсказка включённой сводки — только об утренней сводке, без «скоро срок»', /^Утренняя сводка приходит в /.test(tip) && !/скоро срок/.test(tip), tip);

  console.log('[У] на утверждении и чужой html');
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't4'), { status: 'review', timer_started: null, board_column_id: 'c4' });
    __db.tasks.push(Object.assign({}, __db.tasks.find(x => x.id === 't1'), { id: 'tx', title: '<img src=x onerror="window.__xss=1">Касса', due_date: '2026-12-14', status: 'wait', board_column_id: 'c1', completed_at: null }));
    OP.loaded = false; return opLoad(true).then(opPaint); });
  d = await D();
  const r4 = d.plan.find(r => r.id === 't4');
  ok('задача на утверждении: ни ✓, ни таймер не нажать', await page.evaluate(() => document.querySelector('.op-prow[data-tid="t4"] .op-chk').disabled && document.querySelector('.op-prow[data-tid="t4"] .op-play').disabled) && r4.tags[1] === 'На утверждении', r4);
  ok('название с html — текстом', d.plan.some(r => r.title === '<img src=x onerror="window.__xss=1">Касса') && !(await page.evaluate(() => window.__xss)));

  console.log('[Ф] фильтры и порядок по сроку');
  await page.evaluate(() => { const base = __db.tasks.find(x => x.id === 't1');
    __db.tasks.push(Object.assign({}, base, { id: 'ta', title: 'Отправить счёт', due_date: '2026-12-13', due_time: null, priority: 'urgent', status: 'wait', completed_at: null }),
      Object.assign({}, base, { id: 'tb', title: 'Бриф для DTR SYSTEM', due_date: '2026-12-16', due_time: null, priority: null, status: 'wait', completed_at: null }),
      Object.assign({}, base, { id: 'tc', title: 'Идеи для контента', due_date: null, due_time: null, priority: null, status: 'wait', completed_at: null }));
    __db.day.push({ task_id: 'tb', day: '2026-12-14', pos: 1 }, { task_id: 'tc', day: '2026-12-14', pos: 2 });
    OP.loaded = false; return opLoad(true).then(opPaint); });
  d = await D();
  ok('порядок по сроку: просроченное 13 дек → сегодня 15:00 → 17:00 → 18:00 → сегодня без времени → 16 дек → без срока', d.plan.map(r => r.id).join() === PLAN_ORDER, d.plan.map(r => r.id + ':' + r.tags.join('/')));
  const fl = () => page.evaluate(() => ({ seg: Array.from(document.querySelectorAll('.op-day-f .op-dseg .op-btn')).map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')).join('|'),
    pri: document.querySelector('.op-day-f .op-dd>.op-btn').textContent.trim() }));
  ok('над планом — «Все* | Не выполнено | Выполнено» и «Приоритет ▾»', JSON.stringify(await fl()) === JSON.stringify({ seg: 'Все*|Не выполнено|Выполнено', pri: 'Приоритет ▾' }), await fl());
  await page.click('.op-day-f .op-dseg .op-btn >> text="Выполнено"'); d = await D();
  ok('«Выполнено» — сделанных сегодня нет: «По фильтрам пусто» и «Показать всё»', !d.plan.length && (await page.evaluate(() => document.querySelector('.op-day-plan .op-empty').textContent)) === 'По фильтрам пусто Показать всё');
  await page.click('.op-day-f .op-dseg .op-btn >> text="Не выполнено"'); await page.click('.op-day-f .op-dd>.op-btn'); await page.click('.op-day-f .op-pop-r >> text="Срочно"'); d = await D();
  ok('«Не выполнено» + приоритет «Срочно» — один «Отправить счёт»; выбор запомнен у Нур-Ислама', d.plan.map(r => r.id).join() === 'ta'
    && (await page.evaluate(() => localStorage.getItem('pl-ops-dayf:u1'))) === '{"st":"open","pri":"urgent"}', [d.plan.map(r => r.id), await page.evaluate(() => localStorage.getItem('pl-ops-dayf:u1'))]);
  await page.evaluate(() => { OP.dfU = ''; opPaint(); }); d = await D();
  ok('после перезагрузки фильтры те же', d.plan.map(r => r.id).join() === 'ta' && (await fl()).pri === 'Приоритет: Срочно ▾', await fl());
  ok('⋮⋮ только там, где есть с кем поменяться: у «Отправить счёт» одного со своим сроком — нет', !(await page.$('.op-prow[data-tid="ta"] button.op-grip')));
  await page.click('.op-day-f .op-dd>.op-btn'); await page.click('.op-day-f .op-pop-r >> text="Все"'); await page.click('.op-day-f .op-dseg .op-btn >> text="Все"');
  ok('без фильтров: у всех задач плана разные сроки — ⋮⋮ нет ни у кого', (await page.evaluate(() => document.querySelectorAll('.op-day-plan button.op-grip').length)) === 0);
  await page.evaluate(() => { __db.tasks.find(x => x.id === 'tb').due_date = null; OP.loaded = false; return opLoad(true).then(opPaint); });
  ok('«Бриф» без срока, как «Идеи», — у обоих ⋮⋮', (await page.evaluate(() => Array.from(document.querySelectorAll('.op-day-plan button.op-grip')).map(b => b.dataset.tid).join())) === 'tb,tc');
  await page.click('.op-day-f .op-dd>.op-btn'); await page.click('.op-day-f .op-pop-r >> text="Срочно"');
  await page.evaluate(() => { __db.tasks.find(x => x.id === 'tc').priority = 'urgent'; __db.tasks.find(x => x.id === 'tb').priority = 'urgent'; OP.loaded = false; return opLoad(true).then(opPaint); });
  ok('фильтр по приоритету скрывает часть плана — ⋮⋮ нет ни у кого (порядок меняют без фильтра)', (await page.evaluate(() => document.querySelectorAll('.op-day-plan button.op-grip').length)) === 0
    && (await D()).plan.map(r => r.id).join() === 'ta,tb,tc', (await D()).plan.map(r => r.id));
  await page.focus('.op-day-f [data-act="dseg-open"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  ok('«Не выполнено» с клавиатуры — фокус остался на кнопке', await page.evaluate(() => document.activeElement && document.activeElement.dataset.act === 'dseg-open'));
  await page.focus('.op-prow[data-tid="ta"] .op-chk'); await page.keyboard.press('Enter'); await page.waitForTimeout(400); d = await D();
  ok('✓ у «Отправить счёт» при «Не выполнено» — строка ушла, фокус на ✓ следующей («Бриф»)', d.plan.map(r => r.id).join() === 'tb,tc'
    && await page.evaluate(() => { const a = document.activeElement; return !!a && a.dataset.act === 'chk' && a.dataset.tid === 'tb'; }), d.plan.map(r => r.id));
  await page.click('.op-day-f .op-dseg .op-btn >> text="Выполнено"'); d = await D();
  ok('«Выполнено» — сделанный сегодня «Отправить счёт», с ✓', d.plan.map(r => r.id + ':' + r.chk).join() === 'ta:true', d.plan.map(r => r.id + ':' + r.chk));
  await page.click('.op-day-f .op-dd>.op-btn'); await page.click('.op-day-f .op-pop-r >> text="Важно"'); d = await D();
  ok('«Выполнено» + «Важно» — пусто, в пустом плане кнопка «Показать всё»', !d.plan.length && !!(await page.$('.op-day-plan .op-day-rst')));
  await page.click('.op-day-plan .op-day-rst'); d = await D();
  ok('«Показать всё» сбросила оба фильтра: весь план, фокус на «Все»', JSON.stringify(await fl()) === JSON.stringify({ seg: 'Все*|Не выполнено|Выполнено', pri: 'Приоритет ▾' })
    && d.plan.map(r => r.id).join() === PLAN_AFTER && await page.evaluate(() => document.activeElement && document.activeElement.dataset.act === 'dseg-all'), [await fl(), d.plan.map(r => r.id)]);
  await page.evaluate(() => { __db.tasks = __db.tasks.filter(x => !['ta', 'tb', 'tc'].includes(x.id)); __db.day = __db.day.filter(x => !['tb', 'tc'].includes(x.task_id)); OP.loaded = false; return opLoad(true).then(opPaint); });

  await page.evaluate(() => { OP.view = null; opPaint(); }); d = await D();
  ok('после перезагрузки вид — «Мой день», как выбрали', d && !d.board && d.h1 === 'Планёрка — мой день');
  const row = await page.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(); return { h2: Math.round(R('.op-day-plan h2').bottom), r: Math.round(R('.op-day-plan .op-box-r').top), bar: [...document.querySelector('.op-day-bar').children].map(c => Math.round(c.getBoundingClientRect().top)) }; });
  ok('1440 px с боковой панелью: шапка «Моего дня» и заголовок «Плана на сегодня» — каждая одной строкой, как в макете', row.r < row.h2 && new Set(row.bar).size === 1, row);
  await page.setViewportSize({ width: 360, height: 900 }); await page.waitForTimeout(150);
  const fit = await page.evaluate(() => { const box = document.querySelector('.op-day-plan').getBoundingClientRect(), b = document.querySelector('.op-tgb').getBoundingClientRect(); return { box: Math.round(box.right), b: Math.round(b.right) }; });
  ok('на 360 px кнопка сводки не вылезает за карточку плана', fit.b <= fit.box, fit);
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.waitForTimeout(100);
  await go('board'); d = await D();
  ok('«Доска» — обратно к доске', d.board && (await page.evaluate(() => localStorage.getItem('pl-ops-view:u1'))) === 'board');

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
