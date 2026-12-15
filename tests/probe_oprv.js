/* probe_oprv — в Планёрке задачу можно отправить на проверку перетаскиванием, как в проекте.

   Бросили карточку в «На проверке» — открывается то же окно «Кто проверит
   работу?», что в проекте: команда (ведущие проекта, PM, руководители,
   владелец), у задачи проекта — ещё клиент, и «Без проверяющего». Пока не
   выбрали — карточка на месте, записей нет. Дело агентства уходит одной
   записью колонки и проверяющего + «Просят проверить» в Telegram; задача
   проекта — путём проекта (tTaskMove с проверяющим, уведомление проекта),
   клиенту — окном «Что показать клиенту?». Потом карточка стоит в колонке
   «На проверке», а «открытый проект» (pdIdx) — как был.
   База — op_fake.js: понедельник 14.12.2026 12:00, вошёл Нур-Ислам (владелец, u1).
   Команда для окна: Мираншах (u2) — PM, Худойберди (u3) — руководитель. */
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
  /* Проект p1 с задачей t3 — как у открытого проекта; путь проекта и Telegram — подмена с записью вызовов. */
  await page.evaluate(() => {
    TEAM.length = 0; TEAM.push({ _id: 'u2', name: 'Мираншах', is_pm: true, color: '#37E6C8' }, { _id: 'u3', name: 'Худойберди', is_director: true, color: '#8A8FFF' });
    PROJECTS.length = 0; PROJECTS.push({ id: 'p1', name: 'DeTroyd Smart', leads: [], _stages: [], _tasks: [{ id: 't3', project_id: 'p1', title: 'Контент-план на январь', status: 'wait', stage_id: null, attachments: [] }] },
      { id: 'p2', name: 'DeTroyd System', leads: [], _stages: [], _tasks: [] });
    pdIdx = 1;   /* «открытый проект» до переноса — другой; после должен остаться им */
    window.__mv = []; window.__tg = [];
    window.tTaskMove = async (id, status, extra) => { __mv.push([id, status, extra.review_kind, extra.review_by]); const x = __db.tasks.find(y => y.id === id); x.status = status; x.board_column_id = 'c4';
      x.review_kind = extra.review_kind || null; x.review_by = extra.review_by || null; return true; };
    window.tgStaffNotify = async (to, ev, d) => { __tg.push([to, ev, d.task_id, d.project_id]); return { ok: true }; };
  });
  await page.evaluate(() => agNav('planner'));
  await page.waitForTimeout(400);
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const reset = () => page.evaluate(() => { __calls.length = 0; window.__toasts = []; __mv.length = 0; __tg.length = 0; });
  const modal = () => page.evaluate(() => { const m = document.querySelector('#ov-pd2.on .modal.pkrv'); if (!m) return null; const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return { title: t(m.querySelector('.pkrv-ttl')), sub: t(m.querySelector('.pkrv-sub')), client: !!m.querySelector('.pkrv-client'),
      people: [...m.querySelectorAll('.pkrv-row:not(.pkrv-client) .pkrv-nm')].map(t), none: !!m.querySelector('.pkrv-f .btn-ghost') }; });
  const col = (id) => page.evaluate((id) => { const c = document.querySelector('.op-card[data-tid="' + id + '"]'); return c ? c.closest('.op-lane').dataset.cid : null; }, id);
  const settle = () => page.waitForTimeout(250);

  console.log('[A] дело агентства: бросили в «На проверке»');
  await reset();
  await page.evaluate(() => opMove('t1', 'c4', null)); await settle();
  const A = await modal();
  ok('открылось «Кто проверит работу?» с названием задачи и «Агентство»', A && A.title === 'Кто проверит работу?' && A.sub === 'Пакет документов к тендеру · Агентство', A);
  ok('у дела агентства клиента нет; команда — Мираншах (PM), Худойберди (руководитель), Нур-Ислам · вы (владелец); есть «Без проверяющего»',
    A && !A.client && JSON.stringify(A.people) === '["Мираншах","Худойберди","Нур-Ислам · вы"]' && A.none, A);
  ok('пока не выбрали — записей нет, карточка в Inbox', (await calls('updAgency')).length === 0 && (await col('t1')) === 'c1');
  await page.click('#ov-pd2 .pkrv-row:has-text("Мираншах")'); await settle();
  const ua = await calls('updAgency'), nt = await calls('notify');
  /* место — в конец колонки: там «Макеты сторис» (t8) на 1024 → 1024 + 1024 = 2048 */
  ok('выбрали Мираншаха — одна запись: колонка c4, место 2048 (после t8), проверяющий u2 (pm)',
    ua.length === 1 && ua[0][1] === 't1' && ua[0][2].board_column_id === 'c4' && ua[0][2].board_pos === 2048 && ua[0][2].review_by === 'u2' && ua[0][2].review_kind === 'pm', ua);
  ok('Мираншаху — «Просят проверить» по задаче t1', nt.length === 1 && nt[0][1] === 'u2' && nt[0][2] === 'review_request' && nt[0][3].task_id === 't1', nt);
  ok('карточка в «На проверке», подсказка «Отправлено на проверку · Мираншах», окно закрыто',
    (await col('t1')) === 'c4' && (await page.evaluate(() => __toasts.join('|'))) === 'Отправлено на проверку · Мираншах' && !(await modal()), await page.evaluate(() => __toasts));

  console.log('\n[B] передумали — ничего не пишем');
  await reset();
  await page.evaluate(() => opMove('t2', 'c4', null)); await settle();
  await page.click('#ov-pd2 .modal.pkrv .pm2-x'); await settle();
  ok('закрыли окно — ни записей, ни уведомлений, карточка в Inbox', (await calls('updAgency')).length === 0 && (await calls('notify')).length === 0 && (await col('t2')) === 'c1');

  console.log('\n[C] без проверяющего');
  await reset();
  await page.evaluate(() => opMove('t2', 'c4', null)); await settle();
  await page.click('#ov-pd2 .pkrv-f .btn-ghost'); await settle();
  const uc = await calls('updAgency');
  ok('«Без проверяющего» — запись с пустым проверяющим (решает владелец или директор), уведомлений нет',
    uc.length === 1 && uc[0][2].review_by === null && uc[0][2].review_kind === null && (await calls('notify')).length === 0 && (await col('t2')) === 'c4', uc);

  console.log('\n[D] задача проекта: тем же окном, путём проекта');
  await reset();
  await page.evaluate(() => opMove('t3', 'c4', null)); await settle();
  const D = await modal();
  ok('окно проекта: «… · DeTroyd Smart», есть клиент и та же команда', D && D.sub === 'Контент-план на январь · DeTroyd Smart' && D.client && JSON.stringify(D.people) === '["Мираншах","Худойберди","Нур-Ислам · вы"]', D);
  ok('пока окно открыто — «открытый проект» на время сменён на проект задачи (0)', (await page.evaluate(() => pdIdx)) === 0);
  await page.click('#ov-pd2 .pkrv-row:has-text("Худойберди")'); await page.waitForTimeout(500);
  const mv = await page.evaluate(() => __mv), tg = await page.evaluate(() => __tg);
  ok('перенос путём проекта: t3 → review, проверяющий u3 (pm)', JSON.stringify(mv) === '[["t3","review","pm","u3"]]', mv);
  ok('Худойберди — «Просят проверить» из проекта p1', tg.length === 1 && tg[0][0] === 'u3' && tg[0][1] === 'review_request' && tg[0][2] === 't3' && tg[0][3] === 'p1', tg);
  ok('карточка в «На проверке», «открытый проект» вернулся (1)', (await col('t3')) === 'c4' && (await page.evaluate(() => pdIdx)) === 1, { col: await col('t3'), pd: await page.evaluate(() => pdIdx) });

  console.log('\n[E] клиенту — окно материалов, как в проекте');
  await page.evaluate(() => { const x = __db.tasks.find(y => y.id === 't3'); x.status = 'wait'; x.board_column_id = 'c1'; x.review_by = null; x.review_kind = null; return opLoad(true).then(opPaint); });
  await reset();
  await page.evaluate(() => opMove('t3', 'c4', null)); await settle();
  await page.click('#ov-pd2 .pkrv-client'); await settle();
  const cl = await page.evaluate(() => { const m = document.querySelector('#ov-pd2.on .modal.pkcl'); return m ? m.querySelector('.pkcl-ttl').textContent : null; });
  ok('«Клиент» — окно «Что показать клиенту?»', cl === 'Что показать клиенту?', cl);
  await page.click('#ov-pd2 .modal.pkcl .pm2-x'); await settle();
  ok('закрыли — без переноса, «открытый проект» вернулся (1), карточка в Inbox',
    (await page.evaluate(() => __mv.length)) === 0 && (await page.evaluate(() => pdIdx)) === 1 && (await col('t3')) === 'c1');

  console.log('\n[F] без права на задачу — окна нет');
  await page.evaluate(() => { window.__me = { id: 'u3', full_name: 'Худойберди', role: 'member', agency_id: 'AG' }; return opLoad(true).then(opPaint); });
  await reset();
  /* t5 — дело Мираншаха (Inbox → «Сегодня»): Худойберди не участник и не руководитель */
  await page.evaluate(() => opMove('t5', 'c4', null)); await settle();
  ok('чужое дело — подсказка, окна и записей нет', !(await modal()) && (await calls('updAgency')).length === 0 && /участник задачи или руководитель/.test(await page.evaluate(() => __toasts.join('|'))), await page.evaluate(() => __toasts));

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
