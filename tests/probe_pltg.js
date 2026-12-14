/* probe_pltg — Планёрка в Telegram: текст сводки и «скоро срок» (функция tg-planner)
   и выключатель сводки в Планёрке (новая Планёрка, «План на сегодня»; база — op_fake).

   Тексты — supabase/functions/tg-planner/card.mjs, чистые функции, без сети.
   Сводка c1 (те же данные, что в tests/db/test_task_planner_tg.sql), посчитано на бумаге:
     шапка «Планёрка на сегодня», 11 декабря;
     Просрочено · 2: «Счёт — 9 декабря», «Отчёт <b> — 10 декабря, 10:00» (угловые скобки экранированы);
     Сегодня · 2: «10:30 Звонок», «Купить»;  Мой день · 1: «Спорт».
   12 просрочек при 8 в списке → «…и ещё 4».
   «Скоро срок» личного дела больше не шлём (личной Планёрки нет с этапа 6г).
   Подпись под баннером — до 1024 знаков, сообщение — до 4096. Огромная сводка: по 8 пунктов
   в трёх разделах, названия — 40 раз «Я&» (в разметке «Я&amp;» — 240 знаков). Строка
   просрочки 3+240+6+16+4 = 269, «сегодня» 3+14+240 = 257, «Мой день» 3+240 = 243;
   шапка 58, стыки 4, подвал 194, заголовки разделов 34+31+32, хвосты «…и ещё N» и
   </blockquote> по 29. При c пунктах в разделе: 437 + 772·c знаков → c = 4 (3525),
   c = 5 — уже 4297. Значит, по 4 пункта и «…и ещё 4» в каждом разделе.
   «Застряли» (раздел последний): «Прайс <i>» — «Входящие & Co», 9 дн.; «Отчёт» — «В работе», 4 дн.
   Огромная сводка с четырьмя разделами: строка «Застряли» с колонкой «Колонка» и 9 дн. — 3+240+6+9+7+4 = 269,
   заголовок 32, хвост 29, стык 2: ещё 62 знака на раздел и 270 на пункт → 499 + 1042·c; c = 3 — 3625, c = 4 — 4667.
   Значит, по 3 пункта и «…и ещё 5» в каждом из четырёх разделов.
   Отправка (processItems): дошло — отметка остаётся; сеть, 429, 5xx — отметку снимаем
   (повтор через час); 403 (бот заблокирован) — не снимаем; 400 на баннере — тот же
   текст обычным сообщением. Весь запуск (runAll): сбой у одного не останавливает
   остальных, отметки снимаются один раз в конце; время вышло — недоотправленные в повтор. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const { NOW: NOW_OP, OP_FAKE } = require('./op_fake');

(async () => {
  const C = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'tg-planner', 'card.mjs')).href);
  const DIV = '\n──────────────────\n';
  const FOOT = DIV + '<a href="https://detroyd.com/#planner">Открыть Планёрку</a>\n\n<i>DETROYD SMART</i>';

  console.log('[A] утренняя сводка');
  const d1 = { kind: 'digest', day: '2026-12-11', chat_id: '111', profile_id: 'c1',
    overdue: [{ title: 'Счёт', due: '2026-12-09', time: null }, { title: 'Отчёт <b>', due: '2026-12-10', time: '10:00' }], overdue_n: 2,
    today: [{ title: 'Звонок', due: '2026-12-11', time: '10:30' }, { title: 'Купить', due: '2026-12-11', time: null }], today_n: 2,
    myday: [{ title: 'Спорт', due: null, time: null }], myday_n: 1 };
  const want1 = '<b>Планёрка на сегодня</b>\n11 декабря' + DIV + '\n'
    + '<b>Просрочено · 2</b>\n<blockquote>•  Счёт — <i>9 декабря</i>\n•  Отчёт &lt;b&gt; — <i>10 декабря, 10:00</i></blockquote>\n\n'
    + '<b>Сегодня · 2</b>\n<blockquote>•  <b>10:30</b>  Звонок\n•  Купить</blockquote>\n\n'
    + '<b>Мой день · 1</b>\n<blockquote>•  Спорт</blockquote>'
    + DIV + '<i>Выключить сводку — кнопка «Утренняя сводка» в «Моём дне» Планёрки.</i>' + FOOT;
  const t1 = C.buildText(d1);
  ok('сводка: просрочено, сегодня (со временем — первым), «Мой день», ссылка на Планёрку и как выключить', t1 === want1, t1);
  ok('название из базы не становится разметкой: «Отчёт <b>» приходит текстом', t1.includes('Отчёт &lt;b&gt;') && !t1.includes('Отчёт <b>'));
  /* новая модель (20261214180000): у задачи проекта — проект после названия, у дела агентства — ничего; из базы — текстом */
  const dp = { kind: 'digest', day: '2026-12-11',
    overdue: [{ title: 'Счёт', due: '2026-12-09', time: null }, { title: 'Отчёт', due: '2026-12-10', time: '10:00', proj: 'DeTroyd <Smart>' }], overdue_n: 2,
    today: [{ title: 'Звонок', due: '2026-12-11', time: '10:30', proj: 'DTR SYSTEM' }], today_n: 1,
    myday: [{ title: 'Созвон', proj: 'DeTroyd System' }], myday_n: 1,
    stale: [{ title: 'Прайс', col: 'Inbox', days: 9, proj: '  ' }], stale_n: 1 };
  const tp = C.buildText(dp);
  ok('проект — после названия курсивом во всех разделах; у дела агентства и пустого проекта — без него; из базы — текстом',
    tp.includes('•  Счёт — <i>9 декабря</i>\n•  Отчёт <i>· DeTroyd &lt;Smart&gt;</i> — <i>10 декабря, 10:00</i>')
    && tp.includes('•  <b>10:30</b>  Звонок <i>· DTR SYSTEM</i>') && tp.includes('•  Созвон <i>· DeTroyd System</i>')
    && tp.includes('•  Прайс — <i>«Inbox», 9 дн.</i>'), tp);
  const d7 = { kind: 'digest', day: '2026-12-11',
    overdue: Array.from({ length: 8 }, (_, i) => ({ title: 'Долг ' + (i + 1), due: '2026-11-2' + (i + 1), time: null })), overdue_n: 12,
    today: [], today_n: 0, myday: [], myday_n: 0 };
  const t7 = C.buildText(d7);
  ok('12 просрочек, в списке 8 → «Просрочено · 12» и «…и ещё 4»; пустых разделов нет',
    t7.includes('<b>Просрочено · 12</b>') && (t7.match(/•  Долг/g) || []).length === 8 && t7.includes('<i>…и ещё 4</i></blockquote>')
    && !t7.includes('Сегодня ·') && !t7.includes('Мой день ·'), t7);
  ok('только «Мой день» — один раздел', (() => { const t = C.buildText({ kind: 'digest', day: '2026-12-11', myday: [{ title: 'Йога' }], myday_n: 1 });
    return t.includes('<b>Мой день · 1</b>\n<blockquote>•  Йога</blockquote>') && !t.includes('Просрочено'); })());
  ok('сказать нечего — сообщения нет', C.buildText({ kind: 'digest', day: '2026-12-11', overdue: [], overdue_n: 0, today: [], today_n: 0, myday: [], myday_n: 0 }) === null);
  const big = { kind: 'digest', day: '2026-12-11' };
  ['overdue', 'today', 'myday'].forEach(k => { big[k] = Array.from({ length: 8 }, () => ({ title: 'Я&'.repeat(40), due: '2026-12-01', time: '09:00' })); big[k + '_n'] = 8; });
  const tb = C.buildText(big);
  ok('огромная сводка влезает в 4096 знаков: 3525 знаков, по 4 пункта и «…и ещё 4» в каждом из трёх разделов, подпись на месте',
    !!tb && tb.length === 3525 && (tb.match(/•  /g) || []).length === 12 && (tb.match(/<i>…и ещё 4<\/i>/g) || []).length === 3
    && tb.includes('<b>Просрочено · 8</b>') && tb.includes('<b>Сегодня · 8</b>') && tb.includes('<b>Мой день · 8</b>') && tb.endsWith('<i>DETROYD SMART</i>'), tb && tb.length);

  console.log('[S] «Застряли» в сводке');
  const ds = { kind: 'digest', day: '2026-12-11', overdue: [{ title: 'Счёт', due: '2026-12-09', time: null }], overdue_n: 1, today: [], today_n: 0, myday: [], myday_n: 0,
    stale: [{ title: 'Прайс <i>', col: 'Входящие & Co', days: 9 }, { title: 'Отчёт', col: 'В работе', days: 4 }], stale_n: 2 };
  const tS = C.buildText(ds);
  ok('«Застряли · 2» — последним разделом: название, колонка в «ёлочках» и дни; из базы — текстом',
    tS === '<b>Планёрка на сегодня</b>\n11 декабря' + DIV + '\n'
      + '<b>Просрочено · 1</b>\n<blockquote>•  Счёт — <i>9 декабря</i></blockquote>\n\n'
      + '<b>Застряли · 2</b>\n<blockquote>•  Прайс &lt;i&gt; — <i>«Входящие &amp; Co», 9 дн.</i>\n•  Отчёт — <i>«В работе», 4 дн.</i></blockquote>'
      + DIV + '<i>Выключить сводку — кнопка «Утренняя сводка» в «Моём дне» Планёрки.</i>' + FOOT, tS);
  const tS1 = C.buildText({ kind: 'digest', day: '2026-12-11', stale: [{ title: 'Застряла', col: 'Входящие', days: 7 }], stale_n: 1 });
  ok('только застрявшие — сводка всё равно есть, один раздел', !!tS1 && tS1.includes('<b>Застряли · 1</b>\n<blockquote>•  Застряла — <i>«Входящие», 7 дн.</i></blockquote>') && !tS1.includes('Просрочено'), tS1);
  const tS2 = C.buildText({ kind: 'digest', day: '2026-12-11', stale_n: 11,
    stale: [{ title: 'Без дней', col: 'Входящие', days: 'x' }, { title: 'Без колонки', col: '', days: 3 }, { title: 'Ноль', col: 'А', days: 0 }].concat(Array.from({ length: 5 }, (_, i) => ({ title: 'Дело ' + i, col: 'Б', days: 2 }))) });
  ok('мусорные дни и пустая колонка — без них; 11 при 8 в списке → «…и ещё 3»',
    tS2.includes('•  Без дней — <i>«Входящие»</i>') && tS2.includes('•  Без колонки — <i>3 дн.</i>') && tS2.includes('•  Ноль — <i>«А»</i>')
    && tS2.includes('<b>Застряли · 11</b>') && tS2.includes('<i>…и ещё 3</i></blockquote>'), tS2);
  const big4 = { kind: 'digest', day: '2026-12-11' };
  ['overdue', 'today', 'myday'].forEach(k => { big4[k] = Array.from({ length: 8 }, () => ({ title: 'Я&'.repeat(40), due: '2026-12-01', time: '09:00' })); big4[k + '_n'] = 8; });
  big4.stale = Array.from({ length: 8 }, () => ({ title: 'Я&'.repeat(40), col: 'Колонка', days: 9 })); big4.stale_n = 8;
  const t4 = C.buildText(big4);
  ok('огромная сводка с «Застряли»: 3625 знаков, по 3 пункта и «…и ещё 5» в каждом из четырёх разделов',
    !!t4 && t4.length === 3625 && (t4.match(/•  /g) || []).length === 12 && (t4.match(/<i>…и ещё 5<\/i>/g) || []).length === 4 && t4.includes('<b>Застряли · 8</b>'), t4 && t4.length);
  ok('в журнал — число застрявших, без названий', JSON.stringify(C.logCounts(ds)) === '{"overdue":1,"today":0,"myday":0,"stale":2}', C.logCounts(ds));

  console.log('[B] «скоро срок» — больше нет');
  ok('«скоро срок» личного дела, неизвестный вид, пусто — ничего не шлём',
    C.buildText({ kind: 'soon', day: '2026-12-11', task: { title: 'Встреча', due: '2026-12-11', time: '15:00' } }) === null && C.buildText({ kind: 'spam' }) === null && C.buildText(null) === null
    && typeof C.soonText === 'undefined');

  console.log('[C] отправка и журнал');
  const ph = C.tgCall('111', t1, 'https://x.test/b.png'), pl = C.tgCall('111', t1, null), lg = C.tgCall('111', tb, 'https://x.test/b.png');
  ok('короткая сводка — под баннером агентства', ph.method === 'sendPhoto' && ph.body.caption === t1 && ph.body.parse_mode === 'HTML');
  ok('без баннера и длиннее 1024 знаков — обычным сообщением, без превью ссылок',
    pl.method === 'sendMessage' && lg.method === 'sendMessage' && lg.body.text === tb && lg.body.disable_web_page_preview === true);
  const lc = C.logCounts(d1);
  ok('в журнал — только числа, без названий задач; неизвестный вид — одним числом',
    JSON.stringify(lc) === '{"overdue":2,"today":2,"myday":1,"stale":0}' && JSON.stringify(C.logCounts({ kind: 'spam', task: { title: 'Встреча' } })) === '{"items":1}', lc);
  ok('даты: «1 января», мусор — пусто', C.fmtDay('2026-01-01') === '1 января' && C.fmtDay('2026-13-01') === '' && C.fmtDay(null) === '');

  console.log('[C2] отправка пачки');
  const mk = () => { const w = { sends: [], un: [], logs: [] };
    w.io = { banner: async () => 'https://x.test/b.png', send: async (m, b) => { w.sends.push([m, b.chat_id]); return w.answer(m, b); },
      unclaim: async c => { w.un.push(c.entity_id); }, log: async r => { w.logs.push(r); } }; return w; };
  const it = (id, chat) => Object.assign({}, d1, { profile_id: id, chat_id: chat, claim: { entity_type: 'planner_digest', entity_id: id, milestone: 'morning', due_key: '2026-12-11' } });
  const w1 = mk(); w1.answer = () => ({ ok: true, status: 200, err: null });
  const r1 = await C.processItems([it('p1', '111')], w1.io);
  ok('дошло: одно сообщение под баннером, отметка остаётся, в журнале «sent» без названий и без агентства',
    r1.sent === 1 && w1.sends.length === 1 && w1.sends[0][0] === 'sendPhoto' && w1.un.length === 0
    && w1.logs[0].status === 'sent' && w1.logs[0].agency_id === null && w1.logs[0].event_type === 'planner:digest' && !JSON.stringify(w1.logs).includes('Счёт'), { r1, w1: w1.logs });
  const w2 = mk(); w2.answer = (m, b) => b.chat_id === '111' ? { ok: false, status: 0, err: 'network error' } : b.chat_id === '222' ? { ok: false, status: 429, err: 'Too Many Requests' }
    : b.chat_id === '333' ? { ok: false, status: 502, err: 'Bad Gateway' } : { ok: false, status: 403, err: 'Forbidden: bot was blocked by the user' };
  const r2 = await C.processItems([it('p1', '111'), it('p2', '222'), it('p3', '333'), it('p4', '444')], w2.io);
  ok('сеть, 429 и 5xx — в повтор (p1, p2, p3); бот заблокирован (403) — нет; сама пачка отметки не снимает',
    JSON.stringify(r2.retry.map(c => c.entity_id)) === '["p1","p2","p3"]' && w2.un.length === 0 && r2.failed === 4 && w2.sends.length === 4
    && w2.logs.map(l => l.status).join() === 'failed,failed,failed,failed' && w2.logs[3].last_error === 'Forbidden: bot was blocked by the user', { r2, sends: w2.sends });
  const w3 = mk(); w3.answer = m => m === 'sendPhoto' ? { ok: false, status: 400, err: 'Bad Request: wrong file identifier/HTTP URL specified' } : { ok: true, status: 200, err: null };
  const r3 = await C.processItems([it('p1', '111')], w3.io);
  ok('битый баннер (400 на фото) — тот же текст обычным сообщением, дошло',
    r3.sent === 1 && JSON.stringify(w3.sends) === '[["sendPhoto","111"],["sendMessage","111"]]' && w3.un.length === 0, { r3, s: w3.sends });
  const w4 = mk(); w4.answer = () => ({ ok: false, status: 403, err: 'Forbidden' });
  await C.processItems([it('p1', '111')], w4.io);
  ok('403 на фото — второй попытки без баннера нет', JSON.stringify(w4.sends) === '[["sendPhoto","111"]]', w4.sends);
  const w5 = mk(); w5.answer = () => ({ ok: true, status: 200, err: null });
  const r5 = await C.processItems([{ kind: 'digest', day: '2026-12-11', chat_id: '111', claim: { entity_id: 'p9' }, overdue_n: 0, today_n: 0, myday_n: 0 }, { kind: 'soon', task: { title: 'X', time: '10:00' } }], w5.io);
  ok('пустая сводка и сообщение без чата — ничего не шлём и не повторяем', r5.sent === 0 && w5.sends.length === 0 && r5.retry.length === 0 && r5.failed === 2, { r5, w5 });

  const w6 = mk(); w6.answer = (m, b) => { if (b.chat_id === '111') throw new Error('boom'); return { ok: true, status: 200, err: null }; };
  w6.io.log = async r => { if (r.payload.profile_id === 'p2') throw new Error('log down'); w6.logs.push(r); };
  const r6 = await C.processItems([it('p1', '111'), it('p2', '222'), it('p3', '333')], w6.io);
  ok('исключение при отправке одному — в повтор, остальные уходят; упавший журнал никого не теряет',
    JSON.stringify(r6.retry.map(c => c.entity_id)) === '["p1"]' && r6.sent === 2 && r6.failed === 1 && w6.sends.length === 3, { r6, s: w6.sends });

  console.log('[C3] весь запуск');
  const run = (batches, answer, opt, tick) => { const ev = [], logs = []; let t = 0, k = 0;
    const io = { now: () => t, banner: async () => null, log: async r => { logs.push(r.status + ':' + (r.payload.profile_id || '')); },
      claim: async n => { ev.push('claim' + n); const b = batches[k++]; if (b instanceof Error) throw b; return b || []; },
      send: async (m, b) => { ev.push('send:' + b.chat_id); t += tick || 0; return answer(b.chat_id); },
      unclaim: async c => { ev.push('unclaim:' + c.entity_id); } };
    return { ev, logs, go: () => C.runAll(io, opt) }; };
  const okA = { ok: true, status: 200, err: null };
  const R1 = run([[it('a', '1'), it('b', '2')], [it('c', '3')]], ch => ch === '1' ? { ok: false, status: 429, err: 'Too Many Requests' } : okA, { batch: 2 });
  const T1 = await R1.go();
  ok('429 у первого не останавливает рассылку: вторая пачка забрана и ушла, отметка «a» снята один раз — в самом конце',
    R1.ev.join() === 'claim2,send:1,send:2,claim2,send:3,unclaim:a' && T1.sent === 2 && T1.failed === 1 && T1.retried === 1 && T1.claimed === 3, { ev: R1.ev, T1 });
  const R2 = run([[it('x', '1'), it('y', '2'), it('z', '3')]], () => okA, { batch: 3, budgetMs: 100000 }, 60000);
  const T2 = await R2.go();
  ok('время вышло посреди пачки (по 60 с на отправку при бюджете 100 с): x и y ушли, z не шлём — отметку снимаем, новой пачки не берём',
    R2.ev.join() === 'claim3,send:1,send:2,unclaim:z' && T2.sent === 2 && T2.retried === 1 && R2.logs.join() === 'sent:x,sent:y,failed:z', { ev: R2.ev, logs: R2.logs });
  const R3 = run([[it('a', '1'), it('b', '2')], new Error('db down')], ch => ch === '1' ? { ok: false, status: 0, err: 'network error' } : okA, { batch: 2 });
  let e3 = ''; try { await R3.go(); } catch (e) { e3 = String(e.message); }
  ok('база упала на второй пачке — ошибка наружу, но отметка «a» из первой всё равно снята',
    e3 === 'db down' && R3.ev.join() === 'claim2,send:1,send:2,claim2,unclaim:a', { e3, ev: R3.ev });

  console.log('[D] выключатель в Планёрке («План на сегодня» новой Планёрки)');
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.clear(); localStorage.setItem('pl-ops-view:u1', 'day'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW_OP);
  await page.evaluate(() => {
    /* профиль в памяти говорит «привязан и включено» — кнопка ему не верит, спрашивает базу */
    Object.assign(__me, { tg_user_id: '5550111', tg_username: 'boss', tg_settings: { planner: true } });
    window.__tg = { linked: true, on: false, tail: '111', reason: null };
    OP_IO.tgSet = async (on) => { __calls.push(['tgSet', on]); if (window.__tgWait) await window.__tgWait; if (window.__tgFail) throw new Error(window.__tgFail);
      window.__tg = Object.assign({}, window.__tg, window.__tgNext || { on: !!on }); window.__tgNext = null; return JSON.parse(JSON.stringify(window.__tg)); };
    window.myProfileOpen = k => { window.__prof = k; };
    OP.tg = null; opPaint();
  });
  await page.waitForTimeout(150);
  const btn = () => page.evaluate(() => { const e = document.querySelector('#content-ag .op-tgb');
    return e ? { txt: e.textContent.replace(/\s+/g, ' ').trim(), pressed: e.getAttribute('aria-pressed'), busy: e.getAttribute('aria-busy'), tip: e.title, focus: document.activeElement === e } : null; });
  const tg = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const reset = () => page.evaluate(() => { __calls.length = 0; window.__toasts = []; });
  let D = await btn();
  ok('сводка по умолчанию выключена: «Утренняя сводка · выкл» — по ответу базы, а не по профилю в памяти', D && D.txt === 'Утренняя сводка · выкл' && D.pressed === 'false', D);
  ok('куда придёт — последние цифры номера чата, а не @имя из профиля', /Telegram с номером чата на …111$/.test(D.tip) && !/@/.test(D.tip), D);
  await reset(); await page.click('#content-ag .op-tgb'); await page.waitForTimeout(100); D = await btn();
  ok('нажали — включено: в базу «включить», подсказка, в какой Telegram; фокус остался на кнопке',
    JSON.stringify(await tg('tgSet')) === '[["tgSet",true]]' && (await page.evaluate(() => __toasts[0])) === 'Сводка включена: придёт утром, если есть дела, — в Telegram с номером чата на …111'
    && D.pressed === 'true' && D.txt === 'Утренняя сводка · вкл' && D.focus, [await tg('tgSet'), D]);
  await reset(); await page.click('#content-ag .op-tgb'); await page.waitForTimeout(100); D = await btn();
  ok('нажали ещё раз — выключено', JSON.stringify(await tg('tgSet')) === '[["tgSet",false]]' && (await page.evaluate(() => __toasts[0])) === 'Сводка в Telegram выключена' && D.pressed === 'false', D);
  await reset(); await page.evaluate(() => { let go; window.__tgWait = new Promise(z => { go = z; }); window.__tgGo = go; });
  for (let i = 0; i < 3; i++) await page.evaluate(() => { opTgToggle(); });   /* не ждём ответа базы — его держит __tgWait */
  D = await btn(); await page.evaluate(() => { window.__tgWait = null; window.__tgGo(); }); await page.waitForTimeout(100);
  ok('пока база отвечает, кнопка занята: три нажатия — одна запись', (await tg('tgSet')).length === 1 && D.busy === 'true' && (await btn()).pressed === 'true', [await tg('tgSet'), D]);
  await reset(); await page.evaluate(() => { window.__tgFail = 'planner_no_access'; }); await page.click('#content-ag .op-tgb'); await page.waitForTimeout(100); D = await btn();
  ok('база отказала — состояние прежнее, человеку понятно почему', D.pressed === 'true' && (await page.evaluate(() => __toasts[0])) === 'Планёрка доступна только сотрудникам агентства', [D, await page.evaluate(() => __toasts)]);
  await page.evaluate(() => { window.__tgFail = null; });
  await reset(); await page.evaluate(async () => { let go; window.__tgWait = new Promise(z => { go = z; }); const p = opTgToggle(); window.__me = { id: 'u9', role: 'member', agency_id: 'AG' };
    window.__tgWait = null; go(); await p; });
  ok('ответ пришёл после выхода — ни подсказки, ни чужого состояния', (await page.evaluate(() => (window.__toasts || []).length)) === 0 && (await page.evaluate(() => !opTgCur())));
  await page.evaluate(() => { window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.__tg = { linked: false, on: false }; OP.tg = null; opPaint(); });
  await page.waitForTimeout(100); await reset(); await page.click('#content-ag .op-tgb'); await page.waitForTimeout(100); D = await btn();
  ok('Telegram не привязан — кнопка не переключатель, в базу ничего, открывается профиль на разделе Telegram',
    D.pressed === null && !(await tg('tgSet')).length && (await page.evaluate(() => window.__prof)) === 'tg' && (await page.evaluate(() => __toasts[0])) === 'Сначала подключите Telegram в профиле', D);
  await page.evaluate(() => { const st = OP_IO.tgState; OP_IO.tgState = async () => { __calls.push(['tgState']); throw new Error('Failed to fetch'); }; window.__st = st; OP.tg = null; opPaint(); });
  await page.waitForTimeout(100); await reset(); D = await btn();
  ok('не узнали состояние — кнопка так и говорит («?»)', D.txt === 'Утренняя сводка · ?' && /Не удалось узнать/.test(D.tip), D);
  await page.evaluate(() => { OP_IO.tgState = window.__st; window.__tg = { linked: true, on: false, tail: '111' }; });
  await page.click('#content-ag .op-tgb'); await page.waitForTimeout(150);
  ok('нажатие переспрашивает базу, а не переключает вслепую', (await tg('tgState')).length === 1 && !(await tg('tgSet')).length && (await btn()).txt === 'Утренняя сводка · выкл', await page.evaluate(() => __calls));
  await reset(); await page.evaluate(() => { window.__tgNext = { on: false, reason: 'shared' }; }); await page.click('#content-ag .op-tgb'); await page.waitForTimeout(100); D = await btn();
  ok('включил, а база не шлёт (Telegram общий с другим профилем) — выключено, и понятно почему',
    D.pressed === 'false' && (await page.evaluate(() => __toasts[0])) === 'Этот Telegram привязан ещё к одному профилю — сводка не уходит. Привяжите свой Telegram', D);

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
