/* probe_optask — новая Планёрка, этап 3: окно задачи и быстрый ввод @ # = (docs/design/planner-ops.md, разделы 2.4, 2.6, 3; артборды Task и Quick).

   Та же подмена базы, что у доски (op_fake.js): сегодня понедельник 14.12.2026 12:00 (Ташкент), вошёл владелец Нур-Ислам (u1);
   Мираншах (u2) — сотрудник, Стажёр (u3) — PM. Направления: Банк, Тендеры, Юридическое. Проекты, где можно ставить задачи:
   DeTroyd Smart (ведёт Стажёр), DeTroyd System, DTR SYSTEM (в ведущих Мираншах). Этапы DeTroyd Smart: «Бриф» (сдан), «Контент · январь».
   Посчитано на бумаге:
     «завтра» = вторник 15 дек; «Сверить акт с банком завтра 15:00 @Мираншах =Банк !!» → название «Сверить акт с банком», 15 дек 15:00,
       Мираншах, дело агентства · Банк, «Важно», колонка Inbox;
     в «Ожидании» у DeTroyd Smart 2 задачи (контент-план, съёмка), у DeTroyd System — 0; у Мираншаха на сегодня 1 открытая задача (съёмка);
       открытых дел в «Банке» — 1 (сверить акт);
     20 дек 2026 — воскресенье. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(300);
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const reset = () => page.evaluate(() => { __calls.length = 0; window.__toasts = []; });
  const toasts = () => page.evaluate(() => window.__toasts || []);
  const txt = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
  const parse = (s, lists) => page.evaluate(([s, lists]) => { const r = opParse(s, lists || undefined); return { title: r.title, due: r.due_date, time: r.due_time, pri: r.priority, who: r.who, proj: r.proj && r.proj.id, dir: r.dir && r.dir.id,
    miss: r.miss.map(m => m.raw + ':' + m.many.join('/')), notes: r.notes }; }, [s, lists || null]);
  const as = (me) => page.evaluate((me) => { window.__me = me; OP.loaded = false; return opLoad(true).then(opPaint); }, me);
  const pd = (id, v) => page.evaluate(([id, v]) => dpPick(id, v), [id, v]);          /* день в календаре кабинета */
  const pt = (id, v) => page.evaluate(([id, v]) => _tpSet(id, v), [id, v]);         /* время в часах кабинета */
  const tw = () => page.evaluate(() => { const m = document.getElementById('op-tw'); if (!m) return null; const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const pressed = g => t(m.querySelector('[aria-label="' + g + '"] .op-btn[aria-pressed="true"]'));
    return { label: m.getAttribute('aria-label'), h: t(m.querySelector('.op-tw-h h3')), kind: pressed('Чья задача'), vis: pressed('Кто видит'),
      who: Array.from(m.querySelectorAll('.op-tw-chip')).map(c => c.title), more: !!m.querySelector('.op-tw-more'), notes: Array.from(m.querySelectorAll('.op-tw-note,.op-tw-info')).map(t),
      col: (m.querySelector('#op-tw-col') || {}).value, colOpts: Array.from(m.querySelectorAll('#op-tw-col option')).map(t), colDis: !!(m.querySelector('#op-tw-col') || {}).disabled,
      proj: (m.querySelector('#op-tw-proj') || {}).value, projOpts: Array.from(m.querySelectorAll('#op-tw-proj option')).map(t), stageOpts: Array.from(m.querySelectorAll('#op-tw-stage option')).map(t),
      tg: m.querySelector('#op-tw-tg') ? m.querySelector('#op-tw-tg').getAttribute('aria-checked') === 'true' : null, ok: t(m.querySelector('.op-tw-ok')), btns: Array.from(m.querySelectorAll('.op-tw-foot .op-btn')).map(t),
      due: t(m.querySelector('#dpw-op-tw-due .dp-val')), rv: !!m.querySelector('#op-tw-rv'), rvbox: m.querySelector('.op-tw-rvbox') ? Array.from(m.querySelector('.op-tw-rvbox').querySelectorAll('b,span,.op-btn')).map(t).join(' ') : '',
      titleDis: !!(m.querySelector('#op-tw-title') || {}).disabled, atts: Array.from(m.querySelectorAll('.op-tw-att a')).map(a => t(a) + '→' + a.getAttribute('href')),
      subs: (Array.from(m.querySelectorAll('.op-tw-main .op-tw-lb')).map(t).find(x => /^Подзадачи/.test(x)) || '') }; });

  console.log('[Р] разбор строки');
  let r = await parse('Сверить акт с банком завтра 15:00 @Мираншах =Банк !!');
  ok('«Сверить акт с банком завтра 15:00 @Мираншах =Банк !!» → «Сверить акт с банком», 15 дек 15:00, Мираншах, Банк, «Важно»',
    r.title === 'Сверить акт с банком' && r.due === '2026-12-15' && r.time === '15:00' && r.who.join() === 'u2' && r.dir === 'd1' && !r.proj && r.pri === 'important' && !r.notes.length && !r.miss.length, r);
  r = await parse('Съёмка рилс @ми');
  ok('«@ми» — по началу имени: Мираншах', r.who.join() === 'u2' && r.title === 'Съёмка рилс', r);
  r = await parse('Контент-план #DeTroyd Smart на январь');
  ok('название с пробелом целиком: «#DeTroyd Smart» → проект DeTroyd Smart, в названии его нет', r.proj === 'p1' && r.title === 'Контент-план на январь', r);
  r = await parse('План #detr');
  ok('«#detr» подходит к двум проектам — не угадываем: остаётся в названии, просим уточнить', !r.proj && r.title === 'План #detr' && r.miss.join() === '#detr:DeTroyd Smart/DeTroyd System', r);
  r = await parse('Счёт #DTR SYSTEM =Банк');
  ok('и проект, и направление — задача уходит в проект, под полем: направление не применилось', r.proj === 'p3' && !r.dir && /Направление «Банк» не применилось/.test(r.notes.join()), r);
  r = await parse('Позвонить @Мираншах', { who: [{ id: 'u2', name: 'Мираншах' }, { id: 'u4', name: 'Мираншах' }], proj: [], dir: [] });
  ok('два сотрудника с одним именем — не угадываем: никого не ставим, просим уточнить, отметка остаётся в названии',
    !r.who.length && r.title === 'Позвонить @Мираншах' && r.miss.join() === '@Мираншах:Мираншах/Мираншах', r);
  r = await parse('Купить 2=3 ручки');
  ok('«=» внутри слова — не направление', !r.dir && r.title === 'Купить 2=3 ручки' && !r.miss.length, r);

  console.log('[П] подсказка в строке «Задача…»');
  await page.click('#op-q'); await page.keyboard.type('Контент-план на январь #detr');
  let qp = await page.evaluate(() => ({ g: (document.querySelector('#op-qp .op-qp-g') || {}).textContent, o: Array.from(document.querySelectorAll('#op-qp [role=option]')).map(o => o.textContent.replace(/\s+/g, ' ').trim() + (o.getAttribute('aria-selected') === 'true' ? '*' : '')),
    note: (document.querySelector('#op-qp .op-qp-note') || {}).textContent, exp: document.getElementById('op-q').getAttribute('aria-expanded') }));
  ok('«#detr» — подсказка «Проекты»: DeTroyd Smart (Ожидание · 2) и DeTroyd System (Ожидание · 0), первая выбрана',
    qp.g === 'Проекты' && qp.o.join('|') === 'DSDeTroyd SmartОжидание · 2*|DSDeTroyd SystemОжидание · 0' && qp.exp === 'true', qp);
  ok('под подсказкой: «Задача встанет в проекте в «Ожидание». Видны только проекты, где вам можно ставить задачи.»',
    qp.note === 'Задача встанет в проекте в «Ожидание». Видны только проекты, где вам можно ставить задачи.', qp.note);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  ok('↓ и Enter — вставлено название целиком: «…#DeTroyd System »', (await page.inputValue('#op-q')) === 'Контент-план на январь #DeTroyd System ', await page.inputValue('#op-q'));
  await page.fill('#op-q', ''); await page.keyboard.type('Съёмка рилс завтра 15:00 @ми');
  qp = await page.evaluate(() => Array.from(document.querySelectorAll('#op-qp [role=option]')).map(o => o.textContent.replace(/\s+/g, ' ').trim()));
  ok('«@ми» — «Сотрудники»: Мираншах, «1 задача сегодня»', qp.join('|') === 'МИМираншах1 задача сегодня', qp);
  await page.keyboard.press('Tab');
  ok('Tab вставляет «@Мираншах »', (await page.inputValue('#op-q')) === 'Съёмка рилс завтра 15:00 @Мираншах ', await page.inputValue('#op-q'));
  await page.fill('#op-q', ''); await page.keyboard.type('Сверить акт =ба');
  qp = await page.evaluate(() => Array.from(document.querySelectorAll('#op-qp [role=option]')).map(o => o.textContent.replace(/\s+/g, ' ').trim()));
  ok('«=ба» — «Направления»: Банк, «1 дело»', qp.join('|') === 'ББанк1 дело', qp);
  await page.keyboard.press('Escape');
  ok('Esc закрывает подсказку, строка на месте', !(await page.$('#op-qp [role=option]')) && (await page.inputValue('#op-q')).indexOf('Сверить акт =ба') === 0, await page.inputValue('#op-q'));
  await page.fill('#op-q', ''); await page.keyboard.type('Сверить акт с банком завтра 15:00 @Мираншах =Банк !!');
  qp = await page.evaluate(() => Array.from(document.querySelectorAll('#op-qp .op-qp-c')).map(o => o.textContent.replace(/\s+/g, ' ').trim()));
  ok('«что получится»: Название · Срок 15 дек, 15:00 · Мираншах · Дело агентства · Банк · Важно · Inbox · Ожидание',
    qp.join('|') === 'Название: Сверить акт с банком|Срок: 15 дек, 15:00|Ответственный: Мираншах|Дело агентства · Банк|Приоритет: Важно|Колонка: Inbox · Ожидание', qp);
  await reset(); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  let c = await calls('addAgency'), n = await calls('notify');
  ok('Enter — дело агентства: Мираншаху, 15 дек 15:00, «Важно», Банк, видят участники, в Inbox',
    c.length === 1 && ((x) => x.title === 'Сверить акт с банком' && x.assignee_id === 'u2' && x.assignees.join() === 'u2' && x.due_date === '2026-12-15' && x.due_time === '15:00'
      && x.priority === 'important' && x.direction_id === 'd1' && x.visibility === 'participants' && x.board_column_id === 'c1')(c[0][1]), c);
  ok('Мираншаху — «Новая задача» в Telegram: «Агентство · Банк», с номером дела (карточку бот соберёт из базы)', n.length === 1 && n[0][1] === 'u2' && n[0][2] === 'new_task'
    && n[0][3].project_name === 'Агентство · Банк' && n[0][3].title === 'Сверить акт с банком'
    && n[0][3].task_id === (await page.evaluate(() => __db.tasks.find(t => t.title === 'Сверить акт с банком' && t.id !== 't2').id)), n);
  ok('строка очищена, новое дело — в Inbox', (await page.inputValue('#op-q')) === '' && !!(await page.$('.op-lane[data-cid="c1"] .op-card:has-text("Сверить акт с банком"):not([data-tid="t2"])')));
  await reset(); await page.fill('#op-q', 'Контент-план #DeTroyd Smart'); await page.press('#op-q', 'Enter'); await page.waitForTimeout(200);
  c = await calls('addProject'); n = await calls('notify');
  ok('«#DeTroyd Smart» — задача проекта на себя, в «Ожидание»; себе в Telegram не пишем',
    c.length === 1 && c[0][1].project_id === 'p1' && c[0][1].status === 'wait' && c[0][1].assignee_id === 'u1' && c[0][1].title === 'Контент-план' && !n.length, [c, n]);
  ok('подсказка: «Задача создана в проекте «DeTroyd Smart»»', (await toasts()).indexOf('Задача создана в проекте «DeTroyd Smart»') >= 0, await toasts());

  console.log('[О] окно — новое дело агентства');
  await page.click('.op-bar .op-btn-big'); await page.waitForTimeout(100);
  let w = await tw();
  ok('«+ Задача» открывает окно «Новая задача»: дело агентства, видят участники, на мне, колонка Inbox', w && w.label === 'Новая задача' && w.h === 'Новая задача' && w.kind === 'Дело агентства'
    && w.vis === 'Только участники' && w.who.join() === 'Нур-Ислам' && w.col === 'c1' && w.tg === true && w.ok === 'Создать задачу', w);
  ok('при создании нет колонки «На проверке» — на проверку отправляют из окна задачи', w && w.colOpts.join('|') === 'Inbox|Сегодня|В работе|Готово', w && w.colOpts);
  ok('без пояснений и заголовка окна на экране (заголовок — для диктора), выбор «Чья задача» — в шапке', w && !w.notes.length && !!(await page.$('#op-tw .op-tw-h .op-tw-kind')), w && w.notes);
  await reset(); await page.click('#op-tw .op-tw-ok');
  ok('без названия не создаём — просим написать', !(await calls('addAgency')).length && (await toasts()).indexOf('Напишите название задачи') >= 0, await toasts());
  await page.fill('#op-tw-title', 'Сверить акт с банком за ноябрь'); await page.fill('#op-tw-desc', 'Запросить у банка акт сверки');
  await page.click('#op-tw .op-tw-add'); await page.keyboard.type('Запросить акт у менеджера банка'); await page.keyboard.press('Enter'); await page.keyboard.type('Сравнить с журналом за ноябрь'); await page.keyboard.press('Enter');
  await page.click('#op-tw .op-tw-attb'); await page.fill('#op-tw-link', 'docs.google.com/spreadsheets/d/x'); await page.press('#op-tw-link', 'Enter');
  await page.selectOption('#op-tw-dir', 'd1'); await page.click('#op-tw [aria-label="Кто видит"] .op-btn:has-text("Вся команда")');
  await page.click('#op-tw .op-tw-more'); await page.click('#op-tw .op-tw-pick .op-qp-o:has-text("Мираншах")');
  await pd('op-tw-due', '2026-12-20'); await pt('op-tw-time', '17:00');
  await page.selectOption('#op-tw-pri', 'important'); await page.selectOption('#op-tw-col', 'c2'); await page.selectOption('#op-tw-diff', 'medium'); await page.click('#op-tw-day');
  w = await tw();
  ok('заполнено: Нур-Ислам и Мираншах (аватарки стопкой, имена — в подсказке), 20.12.2026, ссылка «Google Таблица», подзадачи 0/2 (третья пустая — не в счёт)', w && w.who.join('|') === 'Нур-Ислам|Мираншах' && w.due === '20.12.2026'
    && w.atts.join() === 'Google Таблица→https://docs.google.com/spreadsheets/d/x' && w.subs === 'Подзадачи 0/2' && !w.notes.length, w);
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(200);
  c = await calls('addAgency'); n = await calls('notify'); let d = await calls('dayAdd');
  const want = { direction_id: 'd1', visibility: 'team', title: 'Сверить акт с банком за ноябрь', description: '<p>Запросить у банка акт сверки</p>',
    subtasks: [{ title: 'Запросить акт у менеджера банка', done: false }, { title: 'Сравнить с журналом за ноябрь', done: false }],
    attachments: [{ type: 'link', url: 'https://docs.google.com/spreadsheets/d/x', name: 'Google Таблица' }], assignee_id: 'u1', assignees: ['u1', 'u2'],
    due_date: '2026-12-20', due_time: '17:00', priority: 'important', difficulty: 'medium', board_column_id: 'c2' };
  ok('«Создать задачу» — одна запись со всеми полями, пустая подзадача не уходит, таймера нет («Ожидание»)', c.length === 1 && JSON.stringify(c[0][1]) === JSON.stringify(want), c[0] && c[0][1]);
  ok('в план дня — новое дело на сегодня; в Telegram — только Мираншаху', d.length === 1 && d[0][2] === '2026-12-14' && n.length === 1 && n[0][1] === 'u2'
    && n[0][3].subtasks.length === 2 && n[0][3].attachments.length === 1 && n[0][3].project_name === 'Агентство · Банк', [d, n]);
  ok('окно закрылось, дело — в колонке «Сегодня»', !(await tw()) && !!(await page.$('.op-lane[data-cid="c2"] .op-card:has-text("Сверить акт с банком за ноябрь")')));
  await page.click('.op-add'); await page.fill('#op-tw-title', 'Продлить домен'); await page.click('#op-tw-tg'); await page.click('#op-tw .op-tw-more'); await page.click('#op-tw .op-tw-pick .op-qp-o:has-text("Стажёр")');
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150);
  ok('«+ Новая задача» в Inbox — то же окно; «Сообщить в Telegram» снят — не пишем', (await calls('addAgency')).length === 1 && !(await calls('notify')).length, await calls('notify'));

  console.log('[О] окно — задача проекта');
  await page.click('.op-bar .op-btn-big'); await page.click('#op-tw [aria-label="Чья задача"] .op-btn:has-text("Задача проекта")'); await page.waitForTimeout(100);
  w = await tw();
  ok('«Задача проекта»: проекты DeTroyd Smart · DeTroyd System · DTR SYSTEM, выбран первый; этапы — без сданного «Брифа»',
    w && w.kind === 'Задача проекта' && w.projOpts.join('|') === 'DeTroyd Smart|DeTroyd System|DTR SYSTEM' && w.proj === 'p1' && w.stageOpts.join('|') === 'Без этапа|Контент · январь', w);
  ok('задача проекта — без пояснений под полями', w && !w.notes.length, w && w.notes);
  await page.fill('#op-tw-title', 'Контент-план на январь'); await page.selectOption('#op-tw-stage', 's1');
  await page.click('#op-tw .op-tw-more'); await page.click('#op-tw .op-tw-pick .op-qp-o:has-text("Стажёр")'); await page.click('#op-tw .op-tw-pick .op-qp-o:has-text("Нур-Ислам")');   /* в открытом списке — снять галочку */
  await page.selectOption('#op-tw-col', 'c3'); await page.evaluate(() => { window.__tgOff = ['u3']; });
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(200);
  c = await calls('addProject'); n = await calls('notify');
  ok('задача проекта: DeTroyd Smart, этап «Контент · январь», Стажёр, «В работе» — с таймером; переставлять не нужно (первая колонка статуса)',
    c.length === 1 && ((x) => x.project_id === 'p1' && x.stage_id === 's1' && x.status === 'active' && x.assignee_id === 'u3' && x.assignees.join() === 'u3' && !!x.timer_started)(c[0][1])
    && !(await calls('place')).length, c);
  ok('Стажёр — «Новая задача» с проектом и номером задачи', n.length === 1 && n[0][1] === 'u3' && n[0][3].project_id === 'p1' && !!n[0][3].task_id && n[0][3].project_name === 'DeTroyd Smart', n);
  ok('Telegram не подключён — говорим прямо', (await toasts()).some(t => t === 'Стажёр не подключил Telegram — задача видна в платформе'), await toasts());
  await page.evaluate(() => { window.__tgOff = []; });                           // дальше у всех Telegram подключён
  await page.click('.op-bar .op-btn-big'); await page.click('#op-tw [aria-label="Чья задача"] .op-btn:has-text("Задача проекта")'); await page.waitForTimeout(100);
  await page.fill('#op-tw-title', 'Сторис к акции'); await page.selectOption('#op-tw-col', 'c2');
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(200);
  c = await calls('place');
  ok('выбрана «Сегодня» (не первая колонка «Ожидания») — после создания карточка переставлена туда', c.length === 1 && c[0][2] === 'c2', c);
  await page.evaluate(() => { window.__addProjectFail = 'no_edit_permission'; });
  await page.click('.op-bar .op-btn-big'); await page.click('#op-tw [aria-label="Чья задача"] .op-btn:has-text("Задача проекта")'); await page.waitForTimeout(100);
  await page.fill('#op-tw-title', 'Отказ базы'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150);
  ok('база отказала — окно остаётся, понятная причина', !!(await tw()) && (await toasts()).indexOf('Нет прав на эту задачу') >= 0, await toasts());
  await page.evaluate(() => { window.__addProjectFail = null; pd2Close(); });

  console.log('[З] открыть задачу');
  await reset(); await page.click('.op-card[data-tid="t3"] .op-ct');
  w = await tw();
  ok('задача проекта открывается в окне Планёрки — «Задача проекта», с «Открыть в проекте»', w && w.h === 'Задача' && w.kind === 'Задача проекта' && w.btns.indexOf('Открыть в проекте') >= 0, w);
  await page.evaluate(() => opTwClose());
  await page.click('.op-card[data-tid="t2"]'); w = await tw();
  ok('дело агентства — окно «Задача»: поля заполнены, «Сохранить», без галки Telegram, «Удалить» есть (владелец)', w && w.h === 'Задача' && w.kind === 'Дело агентства' && w.ok === 'Сохранить'
    && w.tg === null && w.btns.indexOf('Удалить') >= 0 && w.col === 'c1' && w.colOpts.join('|') === 'Inbox|Сегодня|В работе|На проверке|Готово', w);
  await page.fill('#op-tw-title', 'Сверить акт с банком (октябрь)'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150);
  c = await calls('updAgency');
  ok('правка — уходит только изменённое: название', c.length === 1 && JSON.stringify(c[0][2]) === JSON.stringify({ title: 'Сверить акт с банком (октябрь)' }), c);
  await page.click('.op-card[data-tid="t2"]'); await page.selectOption('#op-tw-col', 'c4'); w = await tw();
  ok('выбрали «На проверке» — появился выбор проверяющего', w && w.rv, w);
  await page.click('#op-tw-rv'); await page.click('#op-tw .op-tw-pick [data-k="rv-u3"]'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150);
  c = await calls('updAgency');
  /* время дела агентства с этапа 4 считает база (project_tasks_time, tests/db/test_task_planner_ops_time.sql): кабинет шлёт только «остановить» */
  ok('на проверку: колонка «На проверке», проверяет Стажёр, рабочий таймер остановлен; время и старт утверждения кабинет не шлёт — их ставит база', c.length === 1 && ((p) => p.board_column_id === 'c4' && p.review_by === 'u3' && p.review_kind === 'pm'
    && p.timer_started === null && !('time_spent' in p) && !('review_started' in p) && Object.keys(p).length === 4)(c[0][2]), c);
  ok('подсказка: «Отправлено на проверку · Стажёр»', (await toasts()).indexOf('Отправлено на проверку · Стажёр') >= 0, await toasts());
  n = await calls('notify');
  ok('Стажёр — «Просят проверить» с номером дела', n.length === 1 && n[0][1] === 'u3' && n[0][2] === 'review_request' && n[0][3].task_id === 't2', n);
  ok('Telegram у проверяющего подключён — подсказка одна, без оговорок', JSON.stringify((await toasts()).filter(x => /проверку/.test(x))) === '["Отправлено на проверку · Стажёр"]', await toasts());

  console.log('[Ч] правка не теряет чужого');
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't1'), { description: 'Собрать учредительные документы',
    attachments: [{ type: 'link', url: 'https://docs.google.com/document/d/a', name: 'Google Документ' }] }); OP.loaded = false; return opLoad(true).then(opPaint); });
  await page.click('.op-card[data-tid="t1"]'); w = await tw();
  ok('окно показывает описание и материалы дела из базы', w && (await page.innerText('#op-tw-desc')).trim() === 'Собрать учредительные документы'
    && w.atts.join() === 'Google Документ→https://docs.google.com/document/d/a', [w && w.atts, await page.innerText('#op-tw-desc')]);
  await page.click('#op-tw .op-tw-attb'); await page.fill('#op-tw-link', 'https://drive.google.com/file/b'); await page.press('#op-tw-link', 'Enter');
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150); c = await calls('updAgency');
  ok('добавили вторую ссылку — уходят обе, описание не тронуто', c.length === 1 && JSON.stringify(c[0][2]) === JSON.stringify({ attachments: [
    { type: 'link', url: 'https://docs.google.com/document/d/a', name: 'Google Документ' }, { type: 'link', url: 'https://drive.google.com/file/b', name: 'Файл на Диске' }] }), c);
  await page.click('.op-card[data-tid="t1"]');
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't1'), { title: 'Пакет документов к тендеру — финал', status: 'active', board_column_id: 'c3', timer_started: '2026-12-14T11:00:00+05:00' });
    return opLoadTasks(); });                                                       // пока окно открыто, Мираншах переименовал дело и взял в работу — пришло в реальном времени
  await page.selectOption('#op-tw-pri', 'important'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150); c = await calls('updAgency');
  ok('сменили только приоритет — уходит только приоритет: название, колонка и таймер коллеги не откатываются', c.length === 1 && JSON.stringify(c[0][2]) === JSON.stringify({ priority: 'important' }), c);
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't7'), { timer_started: '2026-12-14T11:00:00+05:00', time_spent: 600 }); OP.loaded = false; return opLoad(true).then(opPaint); });
  await page.click('.op-card[data-tid="t7"] .op-ct'); await page.selectOption('#op-tw-col', 'c1'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150); c = await calls('updAgency');
  const srt = o => JSON.stringify(Object.keys(o).sort().reduce((a, k) => (a[k] = o[k], a), {}));
  ok('«В работе» → Inbox: одна запись «колонка + таймер остановлен», время (600 + 3600 = 4200 с) досчитает база, проверяющего не трогаем', c.length === 1
    && srt(c[0][2]) === srt({ board_column_id: 'c1', timer_started: null }), c);

  console.log('[У] утверждение');
  await page.click('.op-card[data-tid="t2"]'); w = await tw();
  ok('на утверждении: «Проверяет Стажёр», кнопки решения (владелец), колонки — только «На проверке»', w && /^На утверждении Проверяет Стажёр/.test(w.rvbox) && /Вернуть в работу/.test(w.rvbox)
    && w.colOpts.join() === 'На проверке', w);
  await page.evaluate(() => { window.__decideNo = 'forbidden'; });
  await reset(); await page.click('#op-tw .op-tw-rvbox .op-btn:has-text("Утвердить")'); await page.waitForTimeout(150);
  ok('база не дала решить — окно на месте, причина словами', !!(await tw()) && (await toasts()).indexOf('Пока задача на утверждении, решает проверяющий, владелец или директор') >= 0, await toasts());
  await page.evaluate(() => { window.__decideNo = null; });
  await page.fill('#op-tw-note', 'Нужен акт за ноябрь'); await reset(); await page.click('#op-tw .op-tw-rvbox .op-btn:has-text("Вернуть в работу")'); await page.waitForTimeout(200);
  c = await calls('decide'); n = await calls('notify');
  ok('«Вернуть в работу» — review_decide «changes» с комментарием; Мираншаху — вердикт в Telegram', c.length === 1 && c[0][1] === 't2' && c[0][2] === 'changes' && c[0][3] === 'Нужен акт за ноябрь'
    && n.length === 1 && n[0][1] === 'u2' && n[0][2] === 'review_verdict' && n[0][3].status === 'changes' && n[0][3].comment === 'Нужен акт за ноябрь', [c, n]);
  ok('окно закрыто, карточка — в «В работе»', !(await tw()) && !!(await page.$('.op-lane[data-cid="c3"] .op-card[data-tid="t2"]')));
  await page.evaluate(() => { const t = __db.tasks.find(x => x.id === 't7'); Object.assign(t, { status: 'review', review_by: 'u3', board_column_id: 'c4' }); });
  await as({ id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' });
  await page.click('.op-card[data-tid="t7"] .op-ct'); w = await tw();
  ok('Мираншах открывает чужое командное дело на утверждении — только смотрит: поля закрыты, «Закрыть», без «Сохранить» и «Удалить»',
    w && w.titleDis && !w.ok && w.btns.join('|') === 'Закрыть' && /Статус меняет проверяющий, владелец или директор/.test(w.rvbox) && w.colDis, w);
  await page.evaluate(() => pd2Close());
  await as({ id: 'u3', full_name: 'Стажёр', role: 'member', is_pm: true, agency_id: 'AG' });
  await page.click('.op-card[data-tid="t7"] .op-ct'); await reset(); await page.click('#op-tw .op-tw-rvbox .op-btn:has-text("Утвердить")'); await page.waitForTimeout(200);
  c = await calls('decide');
  ok('проверяющий Стажёр утверждает своё — review_decide «approve»; себе вердикт не шлём', c.length === 1 && c[0][2] === 'approve' && !(await calls('notify')).length, c);

  console.log('[С] сотрудник');
  await as({ id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' });
  await page.click('.op-bar .op-btn-big'); w = await tw();
  ok('сотрудник ставит дело себе: только он, без «+», без пояснений', w && w.who.join() === 'Мираншах' && !w.more && !w.notes.length, w);
  await page.click('#op-tw [aria-label="Чья задача"] .op-btn:has-text("Задача проекта")'); w = await tw();
  ok('в задачах проекта — только проекты, где ему можно ставить задачи: DTR SYSTEM (он в ведущих)', w && w.projOpts.join('|') === 'DTR SYSTEM', w && w.projOpts);
  ok('в задаче проекта можно поставить коллегу — права проверяет проект', w && w.more, w);
  await page.evaluate(() => pd2Close());
  r = await parse('Тендер завтра @Стажёр');
  ok('строкой: сотрудник отметил коллегу в деле агентства — дело на себя, с пояснением', r.who.join() === 'u2' && /дело будет на вас/.test(r.notes.join()), r);
  r = await parse('Пост #DeTroyd Smart');
  ok('строкой: проект, где ему нельзя ставить задачи, не подставляется', !r.proj && r.miss.join() === '#DeTroyd:', r);

  console.log('[Д] удаление');
  await as({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' });
  await page.click('.op-card[data-tid="t9"]'); await reset(); await page.click('#op-tw .op-tw-rm');
  ok('первое нажатие «Удалить» — только спрашивает', !(await calls('delAgency')).length && (await txt('#op-tw .op-tw-rm')) === 'Удалить насовсем?');
  await page.click('#op-tw .op-tw-rm'); await page.waitForTimeout(150);
  ok('второе — удаляет; карточки нет', (await calls('delAgency')).length === 1 && !(await page.$('.op-card[data-tid="t9"]')) && (await toasts()).indexOf('Дело удалено') >= 0);

  console.log('[В] повтор и файлы');
  r = await parse('Закрыть кассу каждый день 18:00');
  ok('«каждый день 18:00» — повтор, первый раз сегодня (14 дек), 18:00', r.title === 'Закрыть кассу' && r.due === '2026-12-14' && r.time === '18:00'
    && await page.evaluate(() => opParse('Закрыть кассу каждый день 18:00').recur.freq === 'daily'), r);
  r = await parse('Пост #DeTroyd Smart каждый день');
  ok('у задачи проекта повтора нет — под полем пояснение', r.proj === 'p1' && /Повтор — только у дел агентства/.test(r.notes.join()), r);
  await page.click('#op-q'); await page.fill('#op-q', ''); await page.keyboard.type('Закрыть кассу каждый день 18:00');
  qp = await page.evaluate(() => Array.from(document.querySelectorAll('#op-qp .op-qp-c')).map(o => o.textContent.replace(/\s+/g, ' ').trim()));
  ok('«что получится» — «Повтор: каждый день»', qp.indexOf('Повтор: каждый день') >= 0, qp);
  await reset(); await page.keyboard.press('Enter'); await page.waitForTimeout(150); c = await calls('addAgency');
  ok('строкой — дело с повтором «каждый день» по Ташкенту', c.length === 1 && JSON.stringify(c[0][1].recur) === '{"freq":"daily","tz":"Asia/Tashkent"}' && c[0][1].due_date === '2026-12-14', c[0] && c[0][1]);
  await page.click('.op-bar .op-btn-big'); await page.fill('#op-tw-title', 'Оплатить аренду офиса'); await page.selectOption('#op-tw-rec', 'weekly');
  await reset(); await page.click('#op-tw .op-tw-ok');
  ok('повтор без срока — не создаём, просим срок', !(await calls('addAgency')).length && (await toasts()).indexOf('Для повтора нужен срок — от него считается следующий раз') >= 0, await toasts());
  await pd('op-tw-due', '2026-12-20'); w = await tw();
  ok('срок 20 дек (вс) — коротко: «Повтор: вс»', w && w.notes.indexOf('Повтор: вс') >= 0, w && w.notes);
  await page.click('#op-tw .op-tw-attb'); await page.setInputFiles('#op-tw-up', { name: 'Договор.pdf', mimeType: 'application/pdf', buffer: Buffer.from('pdf') }); await page.waitForTimeout(100);
  await page.evaluate(() => { window.__opened = []; window.open = () => { const w = { location: {}, close() {} }; window.__opened.push(w); return w; }; });
  await page.click('#op-tw .op-tw-file'); await page.waitForTimeout(50);
  ok('файл загружен в хранилище задач и открывается подписанной ссылкой (окно — сразу по нажатию)', (await calls('upload')).length === 1
    && JSON.stringify(await page.evaluate(() => window.__opened.map(w => w.location.href))) === '["https://signed.example/AG/1_Договор.pdf"]', await page.evaluate(() => window.__opened));
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150); c = await calls('addAgency');
  ok('дело: каждую неделю по воскресеньям, с файлом', c.length === 1 && JSON.stringify(c[0][1].recur) === '{"freq":"weekly","days":[7],"tz":"Asia/Tashkent"}'
    && JSON.stringify(c[0][1].attachments) === JSON.stringify([{ type: 'file', path: 'AG/1_Договор.pdf', name: 'Договор.pdf', size: 3, mime: 'application/pdf' }]), c[0] && c[0][1]);
  await page.click('.op-bar .op-btn-big'); await page.fill('#op-tw-title', 'Планёрка команды'); await pd('op-tw-due', '2026-12-17');
  await page.selectOption('#op-tw-rec', 'weekly'); await page.click('#op-tw .op-tw-revery .op-tw-stp[aria-label="Реже"]');
  await page.click('#op-tw .op-tw-rdays .op-btn:has-text("пн")'); await pd('op-tw-until', '2027-01-31'); w = await tw();
  ok('«раз в 2 недели», пн и чт (чт — день срока), до 31 января — как в окне прежней Планёрки', w && w.notes.indexOf('Повтор: раз в 2 недели: пн, чт до 31 янв') >= 0, w && w.notes);
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150); c = await calls('addAgency');
  ok('правило: каждые 2 недели по пн и чт, до 31.01.2027, по Ташкенту', c.length === 1
    && JSON.stringify(c[0][1].recur) === '{"freq":"weekly","every":2,"days":[1,4],"until":"2027-01-31","tz":"Asia/Tashkent"}', c[0] && c[0][1].recur);
  await page.click('.op-card:has-text("Планёрка команды")'); w = await tw();
  ok('открыли снова — «раз в 2», пн и чт нажаты, «до 31.01.2027»', w && (await txt('#op-tw-revery')) === '2'
    && JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('#op-tw .op-tw-rdays .op-btn[aria-pressed="true"]')).map(b => b.textContent))) === '["пн","чт"]'
    && (await txt('#op-tw .op-tw-runtil .dp-val')) === '31.01.2027', [await txt('#op-tw-revery'), await txt('#op-tw .op-tw-runtil')]);
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150);
  ok('ничего не меняли в таком правиле — ничего не ушло', !(await calls('updAgency')).length, await calls('updAgency'));
  await page.click('.op-card[data-tid="t2"]'); await page.selectOption('#op-tw-rec', 'daily'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150); c = await calls('updAgency');
  ok('правка: поставили повтор «каждый день» — уходит только повтор', c.length === 1 && JSON.stringify(c[0][2]) === '{"recur":{"freq":"daily","tz":"Asia/Tashkent"}}', c);
  await page.click('.op-card[data-tid="t2"]'); w = await tw();
  ok('открыли снова — в окне «Каждый день»', w && (await page.inputValue('#op-tw-rec')) === 'daily', await page.inputValue('#op-tw-rec'));
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150);
  ok('ничего не меняли — ничего не ушло', !(await calls('updAgency')).length, await calls('updAgency'));

  await page.evaluate(() => { window.__tgOff = ['u2']; });
  await page.click('.op-card[data-tid="t5"]'); await page.selectOption('#op-tw-col', 'c4'); await page.click('#op-tw-rv'); await page.click('#op-tw .op-tw-pick [data-k="rv-u2"]');
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(150);
  ok('у проверяющего нет Telegram — одна подсказка: отправлено и почему не пришло', JSON.stringify(await toasts())
    === '["Отправлено на проверку · Мираншах — Telegram не подключён, задача видна в платформе"]', await toasts());
  await page.evaluate(() => { window.__tgOff = []; });

  console.log('[X] без исполнения чужого html');
  await page.evaluate(() => { __db.dirs.push({ id: 'dx', name: 'Офис <img src=x onerror="window.__xss=1">', idx: 9 }); OP.loaded = false; return opLoad(true).then(opPaint); });
  await page.click('.op-bar .op-btn-big'); await page.selectOption('#op-tw-dir', 'dx');
  const inWin = await page.evaluate(() => Array.from(document.querySelectorAll('#op-tw-dir option')).some(o => o.textContent === 'Офис <img src=x onerror="window.__xss=1">') && !document.querySelector('#op-tw img'));
  await page.evaluate(() => pd2Close());
  await page.click('#op-q'); await page.fill('#op-q', ''); await page.keyboard.type('Ключи =оф'); await page.waitForTimeout(100);
  const inQ = await page.evaluate(() => Array.from(document.querySelectorAll('#op-qp [role=option] .op-qp-n')).some(o => o.textContent === 'Офис <img src=x onerror="window.__xss=1">') && !document.querySelector('#op-qp img'));
  ok('название направления с html — в окне и в подсказке видно как текст и не исполняется', inWin && inQ && !(await page.evaluate(() => window.__xss)), [inWin, inQ]);

  console.log('[Вб] правило повтора: подписи и «31-е» в коротком месяце (перенесено из пробы прежней Планёрки)');
  const L = await page.evaluate(() => [
    { freq: 'daily' }, { freq: 'daily', every: 3 }, { freq: 'daily', every: 5 }, { freq: 'daily', every: 21 }, { freq: 'weekdays' },
    { freq: 'weekly', days: [1, 3] }, { freq: 'weekly', every: 2, days: [5] }, { freq: 'monthly', day: 31 }, { freq: 'monthly', every: 3, day: 15 },
    { freq: 'yearly', month: 2, day: 29 }].map(plRecurLabel));
  ok('подписи: каждый день · раз в 3 дня · раз в 5 дней · раз в 21 день · по будням · пн, ср · раз в 2 недели: пт · каждое 31-е · раз в 3 месяца: 15-е · каждый год: 29 фев',
    JSON.stringify(L) === JSON.stringify(['каждый день', 'раз в 3 дня', 'раз в 5 дней', 'раз в 21 день', 'по будням', 'пн, ср', 'раз в 2 недели: пт', 'каждое 31-е', 'раз в 3 месяца: 15-е', 'каждый год: 29 фев']), L);
  const R = await page.evaluate(() => [
    opRecurRule('monthly', '2027-02-28', { every: 1 }, { freq: 'monthly', day: 31, tz: 'Asia/Tashkent' }),
    opRecurRule('yearly', '2029-02-28', { every: 1 }, { freq: 'yearly', month: 2, day: 29, tz: 'Asia/Tashkent' }),
    opRecurRule('daily', '2026-12-11', { every: 1 }, { freq: 'daily', tz: 'Europe/Moscow' }),
    opRecurRule('monthly', '2027-02-28', { every: 1 }, null)].map(r => JSON.stringify(r)));
  ok('копия 28.02 правила «31-го» и копия 28.02.2029 правила «29.02» — правило прежнее; пояс правила не переписывается; новое правило — от срока (28-е)',
    JSON.stringify(R) === JSON.stringify(['{"freq":"monthly","day":31,"tz":"Asia/Tashkent"}', '{"freq":"yearly","month":2,"day":29,"tz":"Asia/Tashkent"}',
      '{"freq":"daily","tz":"Europe/Moscow"}', '{"freq":"monthly","day":28,"tz":"Asia/Tashkent"}']), R);

  console.log('[Э] окно — свои элементы, фиксированное');
  await as({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }); await page.waitForTimeout(200);
  await page.click('.op-bar .op-btn-big'); await page.waitForTimeout(150);
  let e = await page.evaluate(() => { const m = document.getElementById('op-tw'), r = m.getBoundingClientRect();
    return { fits: r.top >= 0 && r.bottom <= innerHeight, side: getComputedStyle(m.querySelector('.op-tw-side')).overflowY, main: getComputedStyle(m.querySelector('.op-tw-main')).overflowY,
      native: m.querySelectorAll('input[type=date],input[type=time],input[type=number],input[type=checkbox]').length }; });
  ok('окно целиком на экране 1440×1000, левая и правая колонки листаются внутри; системных полей даты, времени, чисел и галочек нет',
    e.fits && e.side === 'auto' && e.main === 'auto' && e.native === 0, e);
  await page.click('#dpw-op-tw-due .dp-trigger'); await page.waitForTimeout(100);
  await page.click('#dpw-op-tw-due .dp-pop button:text-is("18")'); await page.waitForTimeout(100);
  ok('календарь кабинета: открыли, выбрали 18 — срок 18.12.2026', (await page.evaluate(() => OP.tw.due)) === '2026-12-18' && (await txt('#dpw-op-tw-due .dp-val')) === '18.12.2026', await page.evaluate(() => OP.tw.due));
  await page.click('#tpw-op-tw-time .dp-trigger'); await page.waitForTimeout(100);
  await page.click('#tpw-op-tw-time .tp-preset:text-is("15:00")'); await page.waitForTimeout(100);
  ok('быстрый выбор «15:00» — время 15:00, часы закрылись', (await page.evaluate(() => OP.tw.time)) === '15:00' && !(await page.$('#tpw-op-tw-time .tp-pop')), await page.evaluate(() => OP.tw.time));
  await page.click('#tpw-op-tw-time .dp-trigger'); await page.waitForTimeout(100);
  await page.click('#tpw-op-tw-time .tp-stp:first-child .tp-arr:first-child'); await page.waitForTimeout(100);
  const tStep = await page.evaluate(() => ({ t: OP.tw.time, open: !!document.querySelector('#tpw-op-tw-time .tp-pop') }));
  ok('стрелка часа: 15:00 → 16:00 сразу, часы остаются открытыми (окно задачи их не перерисовывает)', tStep.t === '16:00' && tStep.open, tStep);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  ok('Esc при открытых часах закрывает часы, окно с введённым на месте', !(await page.$('#tpw-op-tw-time .tp-pop')) && !!(await page.$('#op-tw')));
  await page.click('#op-tw .op-tw-h'); const tg0 = await page.getAttribute('#op-tw-tg', 'aria-checked'); await page.click('#op-tw-tg');
  ok('«Сообщить в Telegram» — переключатель: щелчок меняет состояние', tg0 === 'true' && (await page.getAttribute('#op-tw-tg', 'aria-checked')) === 'false' && (await page.evaluate(() => OP.tw.tg)) === false);
  await page.click('#op-tw .op-tw-more'); await page.click('#op-tw .op-tw-pick .op-qp-o:has-text("Мираншах")'); await page.click('#op-tw .op-tw-pick .op-qp-o:has-text("Стажёр")');
  e = await page.evaluate(() => { const c = Array.from(document.querySelectorAll('#op-tw .op-tw-chip')); return { who: c.map(x => x.title), open: !!document.querySelector('#op-tw .op-tw-pick'),
    row: new Set(c.map(x => x.offsetTop)).size === 1 && c[1].offsetLeft >= c[0].offsetLeft + c[0].offsetWidth, more: !!document.querySelector('#op-tw .op-tw-more'), names: c.map(x => x.querySelector('.op-tw-pn').textContent).join('|'), n: document.querySelector('#op-tw [data-k="who-stack"]').textContent }; });
  ok('исполнители: двоих добавили подряд — список не закрывался; карточки с именами в одну строку, на подписи — сколько их; добавлять больше некого — «+» нет', e.who.join('|') === 'Нур-Ислам|Мираншах|Стажёр' && e.names === e.who.join('|') && e.open && e.row && e.n === 'Исполнители3' && !e.more, e);   /* добавлены все трое — «+» не нужен, список открывает сама стопка */
  await page.evaluate(() => Promise.all(Array.from(document.querySelectorAll('#op-tw .op-tw-chip')).flatMap(c => c.getAnimations()).map(a => a.finished)));   /* только что добавленная ещё появляется */
  const chip = await page.evaluate(async () => { const box = document.querySelector('.op-tw-ppl'), l = document.querySelector('.op-tw-who'), w = OP.tw, h0 = box.offsetHeight, was = w.who.slice(), team = OP.team.slice(); const c0 = l.clientWidth; w.who = [was[0]]; opTwPaint(); const x0 = document.querySelectorAll('.op-tw-cx').length;
    for (let i = 0; i < 9; i++) OP.team.push({ id: 'z' + i, full_name: 'Сотрудник ' + i, role: 'member' }); w.who = OP.team.slice(0, 9).map(p => String(p.id)); opTwPaint(); const L = document.querySelector('.op-tw-who'), o = { h: box.offsetHeight === h0 && L.clientWidth === c0, over: L.scrollWidth > L.clientWidth, edge: L.classList.contains('r') && !L.classList.contains('l'), n: document.querySelector('[data-k="who-stack"] b').textContent, x0 };
    L.dispatchEvent(new WheelEvent('wheel', { deltaY: 200, bubbles: true, cancelable: true })); o.sc = L.scrollLeft === 200; opTwPaint(); o.keep = document.querySelector('.op-tw-who').scrollLeft === 200; document.querySelector('.op-tw-cx[data-k="cx-z2"]').click(); o.cut = OP.tw.who.length === 8 && !OP.tw.who.includes('z2');
    const more = document.querySelector('.op-tw-more').getBoundingClientRect(), b = box.getBoundingClientRect(); o.plus = more.right <= b.right && more.bottom <= L.getBoundingClientRect().top + 1; OP.team = team; w.who = was; opTwPaint(); return o; });
  ok('девять исполнителей: блок той же высоты, что с тремя, карточки листаются вбок (и колесом), место переживает перерисовку, «+» на виду, крестик убирает; у единственного крестика нет', chip.h && chip.over && chip.edge && chip.n === '9' && chip.x0 === 0 && chip.sc && chip.keep && chip.cut && chip.plus, chip);
  await page.click('#op-tw .op-tw-pick .op-qp-o:has-text("Нур-Ислам")');
  ok('снять галочку в списке — убрать из ответственных; фокус остаётся в списке', (await page.evaluate(() => OP.tw.who.join())) === 'u2,u3'
    && await page.evaluate(() => !!document.activeElement.closest('#op-tw .op-tw-pick')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok('Esc закрыл список ответственных, окно и название на месте, фокус — на стопке', await page.evaluate(() => !document.querySelector('#op-tw .op-tw-pick') && !!document.getElementById('op-tw')
    && document.activeElement && document.activeElement.dataset.k === 'who-stack'));
  await page.click('#op-tw [data-k="who-stack"]'); await page.click('#op-tw-title'); await page.waitForTimeout(100);
  ok('список ответственных открыт — нажатие на название закрывает список, и название сразу в фокусе (одно нажатие)', await page.evaluate(() => !document.querySelector('#op-tw .op-tw-pick')
    && OP.tw.pick === false && document.activeElement && document.activeElement.id === 'op-tw-title'));
  await page.click('#op-tw [data-k="who-stack"]'); await page.mouse.click(6, 6); await page.waitForTimeout(150);
  ok('нажатие по фону за окном закрывает только список — окно с введённым на месте', await page.evaluate(() => !document.querySelector('#op-tw .op-tw-pick') && !!document.getElementById('op-tw')
    && OP.tw.who.join() === 'u2,u3'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  console.log('[Т] окно на телефоне 375 px');
  { const ctx2 = await b.newContext({ viewport: { width: 375, height: 760 }, timezoneId: 'Asia/Tashkent', isMobile: true, hasTouch: true }); const p2 = await ctx2.newPage();
    await p2.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(1200); await p2.evaluate(OP_FAKE, NOW); await p2.waitForTimeout(300);
    await p2.evaluate(() => opNewTask()); await p2.waitForTimeout(200);
    const hx = await p2.evaluate(() => { const m = document.getElementById('op-tw').getBoundingClientRect(), x = document.querySelector('#op-tw .op-tw-x').getBoundingClientRect(); return { in: x.right <= m.right && x.left >= m.left }; });
    ok('375 px: «Чья задача» ужалась, крестик «Закрыть» целиком в окне', hx.in, hx);
    const sc = await p2.evaluate(() => { const b = document.querySelector('#op-tw .op-tw-b'); b.scrollTop = 300; const y = b.scrollTop; document.getElementById('op-tw-tg').click(); return { y, after: document.querySelector('#op-tw .op-tw-b').scrollTop }; });
    ok('375 px: окно пролистали — переключатель Telegram (перерисовка окна) не бросает к шапке', sc.y > 0 && sc.after === sc.y, sc);
    await p2.evaluate(() => { OP.tw.pick = true; opTwPaint(); const b = document.querySelector('#op-tw .op-tw-b'); b.scrollTop = b.scrollHeight; }); await p2.waitForTimeout(150);
    await p2.tap('#dpw-op-tw-due .dp-trigger'); await p2.waitForTimeout(350);
    const pk = await p2.evaluate(() => ({ pick: !!document.querySelector('#op-tw .op-tw-pick'), dp: !!document.querySelector('.dp-pop'), y: document.querySelector('#op-tw .op-tw-b').scrollTop }));
    ok('375 px: список ответственных открыт, окно пролистано вниз — одно нажатие на «Срок» закрывает список и открывает календарь', !pk.pick && pk.dp, pk);
    const ps = await p2.evaluate(async () => { const b = document.querySelector('#op-tw .op-tw-b'), has = () => !!document.querySelector('.dp-pop'), w = () => new Promise(r => setTimeout(r, 120)), o = {}; if (!has()) dpOpen('op-tw-due'); await w(); const W = document.getElementById('dpw-op-tw-due'), y0 = W.getBoundingClientRect().top; opTwPaint(); await w(); o.re = has() && Math.abs(W.getBoundingClientRect().top - y0) < 3; b.dispatchEvent(new Event('scroll')); await w(); o.late = has(); b.scrollTop -= 60; await w(); o.moved = has(); return o; });
    ok('375 px: окно перерисовалось под открытым календарём — поле и календарь на месте', ps.re, ps); ok('375 px: запоздалый сигнал прокрутки календарь не закрывает, настоящая прокрутка — закрывает', ps.late && !ps.moved, ps);
    await ctx2.close(); }
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
