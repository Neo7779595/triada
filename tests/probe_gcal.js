/* probe_gcal — задачи проектов в Google Календаре ответственных (функция google-cal).

   Логика — supabase/functions/google-cal/events.mjs, чистые функции без сети. Посчитано на бумаге:
     время: 15:00 → 15:00–16:00; 23:30 → до 00:30 следующего дня (раньше конец совпадал с началом,
            и Google такое событие отклонял); 31.12 23:00 → до 01.01 00:00; без времени — весь день,
            28.02.2026 → конец 01.03 (2026 не високосный); плохая дата — события нет; время 25:00 — весь день.
     ответственные: основной первым, без повторов и пустых — a, b, c.
     гости: только сотрудник с подтверждённой почтой — Агроном (почта в нижнем регистре); Логист без почты, «Непод» с
            неподтверждённой, «Без собаки» с плохой — только в именах; уволенный и клиент — ни там, ни там;
            у двоих одна почта — один гость.
     описание задачи «Снять рилс»: Проект: Stella / Ответственные: Агроном, Логист / Статус: в работе /
            Приоритет: срочно / ссылка на задачу в кабинете.
     свой номер события: «tk» / «st» + номер записи без дефисов (только 0-9 и a-v).
     «заморожена» (новых гостей не звать): сделана или срок раньше сегодняшнего дня по Ташкенту;
            12.12 20:30 UTC — в Ташкенте уже 13.12.
     письма (sendUpdates): новое событие с гостями — all, без гостей — none; тот же отпечаток — пропуск;
            сменился срок, гости те же — none; сменились гости — all; событие до этой правки (без записи о гостях)
            и теперь с гостем — all, без гостей — none; сделанная задача без прежних гостей — гостей нет, none;
            сделанная, где Агроном уже был, — Агроном остаётся, none; новая сделанная — без гостей, none;
            удаление события с гостями — all, без — none; плохая дата у задачи — её событие удаляется.
            Всего 13 операций: 10 по задачам и 3 удаления.
     без лишних писем: удаление «замороженной» задачи (meta.fz) — none; гостям этой задачи писали 5 минут назад —
            смену гостей откладываем: правка без поля attendees (Google оставит прежних), в состоянии прежние
            gids ["a"], ждём до sa + 10 мин = 10:05; удаление в это окно — молча; писали 11 минут назад — all;
            два прохода: Агронома пригласили в 10:00, в 10:02 передали Логисту — правка без гостей и ожидание до 10:10;
            проход в 10:11 — patch с Логистом и письмами (all); отпечаток тот же, но задача стала «замороженной» —
            правка (запомнить fz), молча. Удаления переехавших в другой проект — пропускаем (d1 переехал: из
            3 удалений остаются 2).
     сколько писем (для дневного лимита): новое событие с 1 гостем — 1; передали от Агронома Логисту — 2 (приглашение
            и отмена); удаление события с 1 гостем — 1; молчаливая правка — 0.
     строка очереди: готово, проекта нет, проект закрыт — убрать; не успели по времени, не дошли, проект занят —
            оставить без штрафа; ошибка (в том числе часть событий не обновилась) или пустой ответ — попытка +1.
   Окно задачи (Google агентства подключён): у Шефа и Ассистента почты Google нет, у Стажёра и Режиссёра есть →
     «Шеф, Ассистент — нет почты Google в карточках сотрудников, в их Google Календарь задача не придёт.»;
     убрали обоих — подсказки нет; вернули Шефа — «Шеф — нет почты Google в карточке сотрудника, в Google
     Календарь задача не придёт.»; Google не подключён — подсказки нет; имя с разметкой — текстом;
     у Режиссёра почта есть, но не подтверждена — вторая фраза «Режиссёр — почта Google не подтверждена…»;
     окно открыто раньше, чем пришёл статус Google, — подсказка появляется сама, когда он придёт. */
const path = require('path');
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const E = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'google-cal', 'events.mjs')).href);
  const TZ = 'Asia/Tashkent';

  console.log('[W] когда');
  const w1 = E.whenOf('2026-12-11', '15:00', TZ), w2 = E.whenOf('2026-12-11', '23:30', TZ), w3 = E.whenOf('2026-12-31', '23:00', TZ);
  ok('15:00 — событие на час, 15:00–16:00 по Ташкенту',
    JSON.stringify(w1) === JSON.stringify({ start: { dateTime: '2026-12-11T15:00:00', timeZone: TZ }, end: { dateTime: '2026-12-11T16:00:00', timeZone: TZ } }), w1);
  ok('23:30 — до 00:30 следующего дня (конец позже начала, Google примет)', w2.end.dateTime === '2026-12-12T00:30:00' && w2.start.dateTime === '2026-12-11T23:30:00', w2);
  ok('31.12 23:00 — до 01.01.2027 00:00', w3.end.dateTime === '2027-01-01T00:00:00', w3);
  const d1 = E.whenOf('2026-12-11', null, TZ), d2 = E.whenOf('2026-02-28', '', TZ);
  ok('без времени — весь день; 28.02.2026 заканчивается 01.03', JSON.stringify(d1) === '{"start":{"date":"2026-12-11"},"end":{"date":"2026-12-12"}}' && d2.end.date === '2026-03-01', { d1, d2 });
  ok('плохая дата — события нет; время 25:00 — весь день', E.whenOf('x', '10:00', TZ) === null && E.whenOf('', null, TZ) === null && !!E.whenOf('2026-12-11', '25:00', TZ).start.date);

  console.log('[G] ответственные и гости');
  ok('ответственные: основной первым, без повторов и пустых', JSON.stringify(E.assigneeIds({ assignee_id: 'a', assignees: ['b', 'a', 'c', null, ''] })) === '["a","b","c"]');
  const people = { a: { name: 'Агроном', email: 'Agronom@Gmail.com', ok: true }, b: { name: 'Логист', email: '', ok: true }, c: { name: 'Уволен', email: 'c@x.uz', ok: true, archived: true },
    e: { name: 'Двойник', email: 'agronom@gmail.com', ok: true }, f: { name: 'Без собаки', email: 'no-at', ok: true }, u: { name: 'Непод', email: 'u@x.uz', ok: false },
    k: { name: 'Клиент', email: 'k@x.uz', ok: true, client: true } };
  const g1 = E.guestsOf({ assignee_id: 'a', assignees: ['b', 'c', 'zz'] }, people);
  ok('гость — Агроном (почта в нижнем регистре); Логист без почты — только в именах; уволенный и неизвестный — нет',
    JSON.stringify(g1) === '{"guests":[{"email":"agronom@gmail.com","displayName":"Агроном"}],"gids":["a"],"names":["Агроном","Логист"]}', g1);
  const g2 = E.guestsOf({ assignees: ['a', 'e', 'f', 'u', 'k'] }, people);
  ok('одна почта у двоих — один гость; плохая и неподтверждённая почта — не гости; клиент — нигде',
    JSON.stringify(g2.gids) === '["a"]' && JSON.stringify(g2.names) === '["Агроном","Двойник","Без собаки","Непод"]', g2);
  const many = {}; const ids = []; for (let i = 0; i < 25; i++) { many['p' + i] = { name: 'P' + i, email: 'p' + i + '@x.uz', ok: true }; ids.push('p' + i); }
  ok('гостей не больше ' + E.MAX_GUESTS, E.guestsOf({ assignees: ids }, many).guests.length === 20);

  console.log('[T] событие задачи');
  const proj = { id: 'p1', name: 'Stella' };
  const t1 = { id: 't1', title: 'Снять рилс', status: 'active', due_date: '2026-12-18', due_time: '15:00', priority: 'urgent', assignee_id: 'a', assignees: ['a', 'b'] };
  const ev = E.taskEvent(t1, proj, TZ, people);
  ok('описание: проект, ответственные, статус, приоритет, ссылка на задачу',
    ev.description === 'Проект: Stella\nОтветственные: Агроном, Логист\nСтатус: в работе\nПриоритет: срочно\nhttps://detroyd.com/?project=p1&task=t1', ev.description);
  ok('гости: Агроном; менять событие и звать других гости не могут; событие «подтверждено» (вернётся, если его удалили руками)',
    JSON.stringify(ev.attendees) === '[{"email":"agronom@gmail.com","displayName":"Агроном"}]' && ev.status === 'confirmed'
    && ev.guestsCanModify === false && ev.guestsCanInviteOthers === false && ev.summary === 'Снять рилс' && ev.start.dateTime === '2026-12-18T15:00:00', ev);
  const evOne = E.taskEvent({ id: 't2', title: 'X', status: 'wait', due_date: '2026-12-18', assignee_id: 'a' }, proj, TZ, people);
  ok('один ответственный — «Ответственный: Агроном»', /\nОтветственный: Агроном\n/.test(evOne.description), evOne.description);
  const evNone = E.taskEvent({ id: 't3', title: 'Y', status: 'wait', due_date: '2026-12-18' }, proj, TZ, people);
  ok('без ответственных — без строки и без гостей', !/Ответствен/.test(evNone.description) && evNone.attendees.length === 0, evNone);
  const evDone = E.taskEvent({ ...t1, status: 'done' }, proj, TZ, people);
  ok('сделано — ✅, серый, без напоминаний', evDone.summary === '✅ Снять рилс' && evDone.colorId === '8' && evDone.reminders.overrides.length === 0, evDone);
  ok('плохая дата — события нет', E.taskEvent({ ...t1, due_date: '18.12.2026' }, proj, TZ, people) === null);

  console.log('[I] свой номер события и «заморозка»');
  const eid = E.eventId('task', '1b328c93-531c-4a17-9675-74f791f598eb');
  ok('номер: tk + номер задачи без дефисов, только 0-9 и a-v; этап — st; не номер — нет',
    eid === 'tk1b328c93531c4a17967574f791f598eb' && /^[0-9a-v]+$/.test(eid) && E.eventId('stage', '1B328C93-531C-4A17-9675-74F791F598EB') === 'st1b328c93531c4a17967574f791f598eb'
    && E.eventId('task', 'x') === null, eid);
  ok('сегодня по Ташкенту: 12.12 20:30 UTC — уже 13.12', E.todayIn(TZ, new Date('2026-12-12T20:30:00Z')) === '2026-12-13');
  ok('заморожена: сделана или срок вчера; срок сегодня — нет',
    E.frozen({ status: 'done', due_date: '2026-12-20' }, '2026-12-12') && E.frozen({ status: 'active', due_date: '2026-12-11' }, '2026-12-12')
    && !E.frozen({ status: 'active', due_date: '2026-12-12' }, '2026-12-12'));

  console.log('[P] что делать с календарём и когда писать письма');
  const gA = E.guestsOf(t1, people), evA = E.taskEvent(t1, proj, TZ, people), hA = E.fingerprint(evA), ghA = E.guestHash(evA.attendees);
  const evMoved = E.taskEvent({ ...t1, due_date: '2026-12-21' }, proj, TZ, people);
  const pL = { x: { name: 'Логист', email: 'logist@gmail.com', ok: true } }, tL = { ...t1, assignee_id: 'x', assignees: ['x'] };
  const evLola = E.taskEvent(tL, proj, TZ, pL), gL = E.guestsOf(tL, pL);
  const tN = { ...t1, assignee_id: null, assignees: [] }, evNoGuest = E.taskEvent(tN, proj, TZ, people);
  const evDoneA = E.taskEvent({ ...t1, status: 'done' }, proj, TZ, people);
  const link = (id, hash, meta) => ({ id: 'L' + id, entity_type: 'task', entity_id: id, google_id: 'g' + id, synced_hash: hash, meta: meta === undefined ? null : meta });
  const was = { gids: ['a'], gh: ghA };
  const ops = E.planSync([
    { type: 'task', id: 'n1', ev: evA, gids: gA.gids },                 // новая с гостем
    { type: 'task', id: 'n2', ev: evNoGuest, gids: [] },                // новая без гостей
    { type: 'task', id: 's1', ev: evA, gids: gA.gids },                 // не менялась
    { type: 'task', id: 'm1', ev: evMoved, gids: gA.gids },             // перенесли срок
    { type: 'task', id: 'r1', ev: evLola, gids: gL.gids },              // передали Логисту
    { type: 'task', id: 'o1', ev: evA, gids: gA.gids },                 // событие до правки — теперь с гостем
    { type: 'task', id: 'o2', ev: evNoGuest, gids: [] },                // событие до правки — без гостей
    { type: 'task', id: 'f1', ev: evDoneA, gids: gA.gids, frozen: true },   // сделана, раньше гостей не было
    { type: 'task', id: 'f2', ev: evDoneA, gids: gA.gids, frozen: true },   // сделана, Агроном уже был
    { type: 'task', id: 'f3', ev: evDoneA, gids: gA.gids, frozen: true },   // новая сделанная
    { type: 'task', id: 'b1', ev: null },                               // срок стал плохим — события нет
    { type: 'task', id: 'n1', ev: evNoGuest, gids: [] },                // повтор ключа — не считается
  ], [link('s1', hA, was), link('m1', hA, was), link('r1', hA, was), link('o1', 'old'), link('o2', 'old'), link('f1', 'old'), link('f2', 'h', was),
      link('b1', 'h', was), link('d1', 'h', was), link('d2', 'h', { gids: [], gh: E.guestHash([]) })]);
  const view = ops.map(o => (o.op === 'delete' ? 'delete:' + o.link.entity_id : o.op + ':' + o.key.split(':')[1]) + (o.send ? ':' + o.send : ''));
  const op = k => ops.find(o => o.key === 'task:' + k);
  ok('новая с гостем — приглашение (all), без гостей — молча; не менялась — пропуск',
    view.includes('insert:n1:all') && view.includes('insert:n2:none') && view.includes('skip:s1'), view);
  ok('перенесли срок — молча (none); передали Логисту — письма (all), в записи — номер Логиста', view.includes('patch:m1:none') && view.includes('patch:r1:all') && JSON.stringify(op('r1').gids) === '["x"]', view);
  ok('событие до правки: теперь с гостем — приглашение (all), без гостей — молча', view.includes('patch:o1:all') && view.includes('patch:o2:none'), view);
  ok('сделанная без прежних гостей — гостей нет, молча; где Агроном уже был — Агроном остаётся, молча; новая сделанная — без гостей, молча',
    view.includes('patch:f1:none') && op('f1').ev.attendees.length === 0 && view.includes('patch:f2:none') && op('f2').ev.attendees.length === 1
    && JSON.stringify(op('f2').gids) === '["a"]' && view.includes('insert:f3:none') && op('f3').ev.attendees.length === 0, view);
  ok('удаление: с гостями — all (у них событие исчезнет с объяснением), без — none; плохой срок — удаляется',
    view.includes('delete:d1:all') && view.includes('delete:d2:none') && view.includes('delete:b1:all'), view);
  ok('повтор ключа учтён один раз; всего 13 операций: 10 по задачам и 3 удаления', view.filter(v => v.startsWith('insert:n1')).length === 1 && ops.length === 13, view);

  console.log('[M] без лишних писем: заморозка, частота, лимит, очередь');
  const NOW = Date.parse('2026-12-12T10:00:00Z'), min = 60_000;
  const ops2 = E.planSync([
    { type: 'task', id: 'q1', ev: evLola, gids: gL.gids },                       // передали Логисту, писали 5 минут назад
    { type: 'task', id: 'q2', ev: evLola, gids: gL.gids },                       // передали Логисту, писали 11 минут назад
    { type: 'task', id: 'q3', ev: evA, gids: gA.gids, frozen: true },            // отпечаток тот же, но стала «замороженной»
  ], [link('q1', hA, { ...was, sa: NOW - 5 * min }), link('q2', hA, { ...was, sa: NOW - 11 * min }), link('q3', hA, was),
      link('z1', 'h', { ...was, fz: true }), link('z2', 'h', { ...was, sa: NOW - 5 * min })], NOW);
  const v2 = ops2.map(o => (o.op === 'delete' ? 'delete:' + o.link.entity_id : o.op + ':' + o.key.split(':')[1]) + ':' + o.send);
  const q1 = ops2.find(o => o.key === 'task:q1');
  ok('писали 5 минут назад — смена гостей отложена: правка без гостей, в состоянии прежние, ждём до 10:05; 11 минут назад — письма',
    v2.includes('patch:q1:none') && !('attendees' in q1.ev) && JSON.stringify(q1.gids) === '["a"]' && q1.gh === ghA
    && q1.wait === NOW + 5 * min && v2.includes('patch:q2:all') && !ops2.find(o => o.key === 'task:q2').wait, { v2, q1 });
  /* два прохода: 10:00 — Агроному ушло приглашение (sa), 10:02 — передали Логисту, 10:11 — повтор */
  const T0 = NOW - 10 * min;
  const p1 = E.planSync([{ type: 'task', id: 'w1', ev: evLola, gids: gL.gids }], [link('w1', hA, { gids: ['a'], gh: ghA, sa: T0 })], T0 + 2 * min)[0];
  const st1 = { gids: p1.gids, gh: p1.gh, fz: p1.fz, sa: T0 };                     // так его сохранит функция (письма не было)
  const p2 = E.planSync([{ type: 'task', id: 'w1', ev: evLola, gids: gL.gids }], [link('w1', p1.hash, st1)], T0 + 11 * min)[0];
  ok('два прохода: в 10:02 передали Логисту — правка молча, ждём 10:10; в 10:11 — смена гостей с письмами, гость Логист',
    p1.op === 'patch' && p1.send === 'none' && p1.wait === T0 + 10 * min
    && p2.op === 'patch' && p2.send === 'all' && JSON.stringify(p2.gids) === '["x"]' && p2.ev.attendees[0].email === 'logist@gmail.com', { p1, p2 });
  ok('стала «замороженной» при том же отпечатке — правка, молча, с отметкой fz',
    v2.includes('patch:q3:none') && ops2.find(o => o.key === 'task:q3').fz === true, v2);
  ok('удаление «замороженной» — молча; удаление через 5 минут после письма — молча', v2.includes('delete:z1:none') && v2.includes('delete:z2:none'), v2);
  const kept = E.withoutMoved(ops, ['d1']);
  ok('удаление события переехавшей задачи пропускаем: из 3 удалений остаются 2, остальное не тронуто',
    kept.filter(o => o.op === 'delete').length === 2 && !kept.some(o => o.op === 'delete' && o.link.entity_id === 'd1') && kept.length === ops.length - 1, kept.length);
  ok('писем в операции: новое с 1 гостем — 1; от Агронома к Логисту — 2; удаление с 1 гостем — 1; молча — 0',
    E.mailCount(op('n1')) === 1 && E.mailCount(op('r1')) === 2 && E.mailCount(ops.find(o => o.op === 'delete' && o.link.entity_id === 'd1')) === 1
    && E.mailCount(op('m1')) === 0, [E.mailCount(op('n1')), E.mailCount(op('r1')), E.mailCount(op('m1'))]);
  const qo = [{ ok: true, done: true }, { ok: false, gone: true }, { ok: true, skipped: 'closed' }, { ok: true, done: false, timeout: true },
    { notTried: true }, { ok: true, busy: true, done: false }, { ok: false, error: 'x' }, { ok: true, done: false, warning: 'w' }, null].map(E.queueOutcome);
  ok('очередь: готово / нет проекта / закрыт — убрать; время вышло / не дошли / занят — без штрафа; ошибка / часть не вышла / пусто — +1 попытка',
    qo.join(',') === 'delete,delete,delete,retry_now,retry_now,retry_now,backoff,backoff,backoff', qo);

  console.log('[A] google-auth: «Взять из Google» подтверждает адрес, отключать Google — только владелец');
  const GA = require('fs').readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'google-auth', 'index.ts'), 'utf8');
  ok('адрес из Google сохраняется с google_email_ok: true', /update\(\{ google_email: email\.toLowerCase\(\), google_email_ok: true \}\)/.test(GA));
  const rv = GA.slice(GA.indexOf('action === "revoke"'), GA.indexOf('google_accounts").delete()'));
  ok('revoke: до удаления токенов — проверка роли владельца, чужим 403', /OWNER_ROLES\.includes\(String\(prof\.role/.test(rv) && /403/.test(rv));

  console.log('[U] окно задачи: у кого нет почты Google');
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1050 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const open = async (google, team) => page.evaluate(async ([google, team]) => {
    window.__me = { id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' };
    window.tMe = () => window.__me; window.ME = window.__me; window.toast = () => {};
    window.LIVE = false; window.agIsOwner = () => true; window.agCanEditProject = () => true; window.agCanDocs = () => true; window.agIsPM = () => true;
    window.giEnsureStatus = async () => ({ status: google ? 'active' : 'inactive' }); window.ctBadge = () => '';
    window.tLoadProjectWork = null; window.tLoadProjectToday = null;
    TEAM = team;
    PROJECTS = [{ id: 'p1', name: 'Stella', logo: 'S', logoUrl: null, cat: 'IT', svc: 'SMM', pct: 0, stages: '0 / 1', status: 'active', mrr: 0, cost: 0,
      tg_chat_id: null, client_id: null, contacts: null, ui: null, kb: null, leads: ['m1'], lead_id: 'm1', _appr: [],
      _stages: [{ id: 's1', name: 'ПРОДАКШН', status: 'active' }],
      _tasks: [{ id: 't1', title: 'Снять рилс', status: 'active', assignee_id: 'm1', assignees: ['m1', 'm2', 'm3', 'm4'], stage_id: 's1', due_date: '2026-12-18',
        due_time: '15:00', time_spent: 0, review_spent: 0, subtasks: [], attachments: [] }], _reports: [] }];
    openProject(0); pdTab('kanban'); await new Promise(z => setTimeout(z, 300));
    await pdTaskEdit('t1'); await new Promise(z => setTimeout(z, 300));
    const h = document.getElementById('gca-hint'); return h ? { hidden: h.hidden, text: h.textContent, html: h.innerHTML } : null;
  }, [google, team]);
  const TEAM0 = [{ _id: 'm1', name: 'Стажёр', color: '#37E6C8', google_email: 'h@gmail.com' }, { _id: 'm2', name: 'Шеф', color: '#8A8FFF', google_email: '' },
    { _id: 'm3', name: 'Ассистент', color: '#FFC454' }, { _id: 'm4', name: 'Режиссёр', color: '#FF6B6B', google_email: 'r@gmail.com' }];
  const u1 = await open(true, TEAM0);
  ok('Google подключён: «Шеф, Ассистент — нет почты Google в карточках сотрудников…»',
    u1 && !u1.hidden && u1.text === 'Шеф, Ассистент — нет почты Google в карточках сотрудников, в их Google Календарь задача не придёт.', u1);
  const click = (v) => page.evaluate((v) => { _cddToggle('pd2-asg'); document.querySelector('#cdd-pd2-asg .cdd-opt[data-v="' + v + '"]').click(); }, v);
  await click('m2'); await click('m3'); await page.waitForTimeout(80);
  const u2 = await page.evaluate(() => { const h = document.getElementById('gca-hint'); return { hidden: h.hidden, val: document.getElementById('pd2-asg').value }; });
  ok('убрали Шефа и Ассистента — подсказки нет', u2.hidden && u2.val === 'm1,m4', u2);
  await click('m2'); await page.waitForTimeout(80);
  const u3 = await page.evaluate(() => { const h = document.getElementById('gca-hint'); return { hidden: h.hidden, text: h.textContent }; });
  ok('вернули Шефа — «Шеф — нет почты Google в карточке сотрудника, в Google Календарь задача не придёт.»',
    !u3.hidden && u3.text === 'Шеф — нет почты Google в карточке сотрудника, в Google Календарь задача не придёт.', u3);
  await page.evaluate(() => pd2Close());
  const u4 = await open(false, TEAM0);
  ok('Google агентства не подключён — подсказки нет', u4 && u4.hidden, u4);
  await page.evaluate(() => pd2Close());
  const u5 = await open(true, TEAM0.map(m => m._id === 'm2' ? { ...m, name: '<img src=x onerror="window.__x=1">' } : m));
  const x = await page.evaluate(() => ({ img: document.querySelectorAll('#gca-hint img').length, x: window.__x }));
  ok('имя с разметкой — текстом', u5 && x.img === 0 && x.x === undefined && u5.text.startsWith('<img src=x'), { u5, x });
  await page.evaluate(() => pd2Close());
  const u6 = await open(true, TEAM0.map(m => m._id === 'm4' ? { ...m, google_email_ok: false } : m));
  ok('у Режиссёра почта не подтверждена — вторая фраза: «…почта Google не подтверждена (кнопка «Взять из Google» в профиле)…»',
    u6 && u6.text === 'Шеф, Ассистент — нет почты Google в карточках сотрудников, в их Google Календарь задача не придёт. Режиссёр — почта Google не подтверждена (кнопка «Взять из Google» в профиле), в Google Календарь задача не придёт.', u6);
  await page.evaluate(() => pd2Close());
  /* статус Google пришёл позже, чем открыли окно: сначала подсказки нет, через ~0,5 с после прихода — есть */
  const u7 = await page.evaluate(async () => {
    window._pdGoogleOn = false; await pdTaskEdit('t1'); await new Promise(z => setTimeout(z, 100));
    const before = document.getElementById('gca-hint').hidden;
    window._pdGoogleOn = true; await new Promise(z => setTimeout(z, 1100));
    const h = document.getElementById('gca-hint'); return { before, hidden: h.hidden, text: h.textContent };
  });
  ok('статус Google пришёл после открытия окна — подсказка появляется сама',
    u7.before === true && !u7.hidden && u7.text.startsWith('Шеф, Ассистент — нет почты Google'), u7);
  await page.evaluate(() => pd2Close());
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
