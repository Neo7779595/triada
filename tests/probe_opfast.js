/* probe_opfast — Планёрка работает быстро: доска меняет только то, что изменилось.
   Считаем не миллисекунды (на чужой машине они дрожат), а работу: сколько карточек создано заново, сколько раз тронута страница.
   База — op_fake.js (14.12.2026 12:00, вошёл Нур-Ислам), задачи — 300 штук: №i в колонке i mod 5, то есть по 60 в каждой.
   Посчитано на бумаге (образцы — первые десять задач op_fake, по кругу):
   · перерисовали без изменений — 0 правок страницы; поменялось название одной задачи — создана 1 карточка, 299 прежних узлов на месте;
   · перенос из колонки в колонку — остальные 299 узлов те же; секунда таймера внутри минуты — 0 правок, новая минута — только текст;
   · «Проекты»: из каждых десяти задач проектные — третья, четвёртая, шестая, восьмая и десятая: 150 из 300; эти 150 узлов при переключении остаются;
   · сверка: после 60 случайных действий доска на странице слово в слово равна доске, собранной с нуля. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* сцена: n задач по образцам op_fake; таймер идёт у каждой сороковой (№2, 42, …) — у всех «В работе» */
const BIG = n => { const db = __db, base = db.tasks.slice(0, 10), cols = ['c1', 'c2', 'c3', 'c4', 'c5'], st = ['wait', 'wait', 'active', 'review', 'done'];
  db.tasks = Array.from({ length: n }, (_, i) => Object.assign({}, base[i % 10], { id: 'b' + i, title: base[i % 10].title + ' №' + i, board_column_id: cols[i % 5], status: st[i % 5], board_pos: (i + 1) * 1024,
    assignee_id: ['u1', 'u2', 'u3'][i % 3], description: i % 2 ? '<p>Согласовать с <b>клиентом</b>, строка ' + i + '</p>' : null,
    timer_started: i % 40 === 2 ? '2026-12-14T10:35:50+05:00' : null, completed_at: i % 5 === 4 ? '2026-12-12T10:00:00+05:00' : null }));
  OP.loaded = false; return opLoad(true).then(opPaint); };
/* W.watch() — следим за страницей; W.stop() → { made: создано карточек, muts: правок доски, kept: сколько меченых узлов осталось } */
const TOOLS = () => { const box = document.getElementById('content-ag');
  window.W = { cards: () => [...box.querySelectorAll('.op-card')], wait: ms => new Promise(r => setTimeout(r, ms)),
    watch() { W.cards().forEach(c => { c.__was = c.dataset.tid; }); W.r = []; W.o = new MutationObserver(l => W.r.push(...l)); W.o.observe(box, { childList: true, subtree: true, characterData: true, attributes: true }); },
    stop() { W.r.push(...W.o.takeRecords()); W.o.disconnect(); const mine = W.r.filter(m => !(m.target.nodeType === 1 ? m.target : m.target.parentElement || box).closest('.kt,.op-thumb') && m.attributeName !== 'data-cv');
      const c = W.cards(); return { made: c.filter(x => !x.__was).length, kept: c.filter(x => x.__was === x.dataset.tid).length, muts: mine.length, types: [...new Set(mine.map(m => m.type))] }; } }; };

(async () => {
  const b = await chromium.launch();
  try {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW); await page.evaluate(TOOLS); await page.evaluate(BIG, 300); await page.waitForTimeout(2800);   /* вступление раздела — 2,2 с */

  console.log('[П] перерисовка');
  let r = await page.evaluate(async () => { const n = W.cards().length; W.watch(); for (let i = 0; i < 5; i++) opPaint(); await W.wait(50); return Object.assign({ n }, W.stop()); });
  ok('300 карточек; пять перерисовок без изменений — страница не тронута ни разу', r.n === 300 && r.muts === 0 && r.kept === 300, r);
  r = await page.evaluate(async () => { const f = document.implementation.createHTMLDocument; let k = 0; document.implementation.createHTMLDocument = function () { k++; return f.apply(document.implementation, arguments); }; opPaint(); delete document.implementation.createHTMLDocument; return k; });
  ok('описания карточек при этом заново не разбираются (0 разборов, было бы 150 и больше)', r === 0, r);
  r = await page.evaluate(async () => { __db.tasks.find(t => t.id === 'b7').title = 'Название поменял коллега'; W.watch(); __rt('project_tasks'); await W.wait(900); const s = W.stop(); s.t = document.querySelector('.op-card[data-tid="b7"] .op-ct').textContent; return s; });
  ok('коллега поменял одну задачу — заново создана одна карточка, 299 прежних на месте', r.made === 1 && r.kept === 299 && r.t === 'Название поменял коллега', r);
  r = await page.evaluate(async () => { W.watch(); __rt('project_tasks'); await W.wait(900); return W.stop(); });
  ok('событие из базы, а на доске ничего не поменялось — страница не тронута', r.muts === 0, r);

  console.log('[Т] таймер');
  r = await page.evaluate(async () => { const t0 = OP.nowOverride, n = document.querySelectorAll('.run[data-run]').length; opTick(); W.watch(); for (let s = 1; s <= 5; s++) { OP.nowOverride = new Date(+new Date(t0) + s * 1000).toISOString(); opTick(); } await W.wait(20); const a = W.stop();
    W.watch(); OP.nowOverride = new Date(+new Date(t0) + 60000).toISOString(); opTick(); await W.wait(20); const m = W.stop(); m.txt = document.querySelector('.run[data-run]').textContent; OP.nowOverride = t0; opTick(); return { n, a, m }; });
  ok('идут 8 таймеров; пять секунд внутри минуты — 0 правок', r.n === 8 && r.a.muts === 0, r);
  ok('минута сменилась (1 ч 24 мин → 1 ч 25 мин) — поменялись только буквы, узлы не вставлялись', r.m.txt === '1 ч 25 мин' && r.m.types.join() === 'characterData' && r.m.muts === 8, r.m);

  console.log('[Д] действия');
  r = await page.evaluate(async () => { W.watch(); await opMove('b0', 'c2', 'b1'); await W.wait(400); const s = W.stop(), l = [...document.querySelectorAll('.op-lane')]; s.first = l[1].querySelector('.op-card').dataset.tid; s.n = l.map(x => x.querySelector('.op-lh-n').textContent).join('·'); return s; });
  ok('перенос «Inbox» → «Сегодня», первой: 299 остальных узлов на месте, в шапках 59·61·60·60·60', r.kept >= 299 && r.made <= 1 && r.first === 'b0' && r.n === '59·61·60·60·60', r);
  r = await page.evaluate(async () => { opScope('proj'); await W.wait(400); const n = W.cards().length; W.watch(); opScope('all'); await W.wait(400); const s = W.stop(); s.n = n; return s; });
  ok('«Проекты» — 150 карточек; вернулись ко «Всем» — эти 150 узлов прежние', r.n === 150 && r.kept === 150 && r.made === 150, r);
  r = await page.evaluate(async () => { const card = document.querySelector('.op-card[data-tid="b6"]'), other = document.querySelector('.op-card[data-tid="b2"]'); opCardSubs('b6'); await W.wait(300); opCardSubs('b3'); await W.wait(300); W.watch();
    document.querySelector('.op-card[data-tid="b6"] .op-sb-i').click(); await W.wait(400); const s = W.stop(); s.open = ['b6', 'b3'].map(i => !!document.querySelector('.op-card[data-tid="' + i + '"] .op-sb-l')).join(); return s; });
  ok('отметили подзадачу — заново создана одна карточка, раскрытые списки обеих остались раскрытыми', r.made === 1 && r.kept === 299 && r.open === 'true,true', r);
  r = await page.evaluate(async () => { const s = document.getElementById('op-s'); s.focus(); s.value = 'макеты'; s.setSelectionRange(3, 3); s.dispatchEvent(new Event('input', { bubbles: true })); await W.wait(400); const n = document.getElementById('op-s');
    const o = { same: n === s, focus: document.activeElement === s, pos: s.selectionStart, n: W.cards().length }; s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); await W.wait(400); o.all = W.cards().length; return o; });
  ok('поиск «макеты»: 29 карточек (№7 переименовал коллега); поле то же самое, курсор там, где стоял (после третьей буквы)', r.same && r.focus && r.pos === 3 && r.n === 29 && r.all === 300, r);

  console.log('[С] человек занят, а доска обновилась');
  r = await page.evaluate(async () => { opCardSubNew('b6'); const f = document.querySelector('.op-sb-in'); f.value = 'Сверс'; f.dispatchEvent(new Event('input', { bubbles: true })); f.setSelectionRange(2, 2); const l = document.querySelectorAll('.op-lane-b')[2]; l.scrollTop = 700;
    __db.tasks.find(t => t.id === 'b9').title = 'Обновили в базе'; __rt('project_tasks'); await W.wait(900); const n = document.querySelector('.op-sb-in'); const o = { same: n === f, foc: document.activeElement === f, v: n.value, pos: n.selectionStart, top: l.scrollTop, same2: document.querySelectorAll('.op-lane-b')[2] === l }; OP.csAdd = ''; OP.csDraft = ''; opPaint(); return o; });
  ok('набирают подзадачу «Сверс» — поле, буквы, курсор и прокрутка соседней колонки (700) на месте', r.same && r.foc && r.v === 'Сверс' && r.pos === 2 && r.top === 700 && r.same2, r);
  r = await page.evaluate(async () => { const pop = () => document.querySelectorAll('.op-dd .op-pop').length, q = []; opDd('fPri'); q.push(pop()); document.querySelector('.op-lh').click(); q.push(pop()); opDd('fPri'); q.push(pop()); opDd('fPri'); q.push(pop());
    opIndToggle(); q.push(document.querySelectorAll('.op-ind-w .op-pop').length); document.querySelector('.op-lh').click(); opIndToggle(); q.push(document.querySelectorAll('.op-ind-w .op-pop').length); opIndToggle();
    opCmToggle('c1'); opCmClose(); opPaint(); const m = document.querySelector('.op-lh-m'); q.push(m.getAttribute('aria-expanded')); opCmToggle('c1'); q.push(document.querySelector('.op-lh-m').getAttribute('aria-expanded')); opCmClose(); return q.join(); });
  ok('список фильтра, счётчик и меню колонки: закрыли щелчком мимо, открыли снова — открываются каждый раз', r === '1,0,1,0,1,1,false,true', r);

  console.log('[Н] перенос мышью');
  r = await page.evaluate(async () => { const l = document.querySelectorAll('.op-lane'), c = l[0].querySelector('.op-card'), id = c.dataset.tid, ev = (t, el, x) => el.dispatchEvent(Object.assign(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: x, clientY: el.getBoundingClientRect().top + 120 })));
    const dt = new DataTransfer(); ev('dragstart', c, dt); await W.wait(60); const hid = getComputedStyle(c).display; ev('dragover', l[1], dt); const ph = l[1].querySelectorAll('.op-ph').length; let go; window.__placeWait = new Promise(r => { go = r; }); W.watch(); ev('drop', l[1], dt); await W.wait(400);
    const n = document.querySelector('.op-card[data-tid="' + id + '"]'), o = { hid, ph, lane: n.closest('.op-lane').dataset.cid, disp: getComputedStyle(n).display, cls: /drag/.test(n.className), ph2: document.querySelectorAll('.op-ph').length }; go(); window.__placeWait = null; await W.wait(300); Object.assign(o, { kept: W.stop().kept }); return o; });
  ok('бросили в «Сегодня», база ещё думает: карточка уже видна на новом месте, гнезда нет, остальные узлы прежние', r.hid === 'none' && r.ph === 1 && r.lane === 'c2' && r.disp !== 'none' && !r.cls && r.ph2 === 0 && r.kept >= 299, r);

  console.log('[Ш] сверка с доской, собранной с нуля');
  r = await page.evaluate(async () => { let s = 7; const rnd = n => (s = (s * 1103515245 + 12345) % 2147483648) % n, pick = a => a[rnd(a.length)];
    const norm = w => { const c = w.cloneNode(true); c.querySelectorAll('.kt,[class*="kt-"],.op-thumb,.dm-b,.op-qp>*').forEach(e => e.remove()); c.querySelectorAll('*').forEach(e => { ['data-cv', 'data-pan', 'style', 'draggable', 'value', 'autocomplete'].forEach(a => { if (a !== 'style' || !e.closest('.op-sbar,.op-av,.op-sb-f,.op-sq')) e.removeAttribute(a); }); if (e.tagName === 'ARTICLE') e.removeAttribute('role'); e.classList.remove('op-nohv', 'op-thumbing', 'op-scr', 'kt-hot'); if (!e.getAttribute('class')) e.removeAttribute('class'); }); return c.innerHTML; };
    const acts = { scope: () => opScope(pick(['all', 'proj', 'ag'])), pri: () => opSet('fPri', pick(['', 'important', 'urgent'])), who: () => opSet('fWho', pick(['', 'u1', 'u2'])), clear: () => { Object.assign(OP, OP_FILTERS); opPaint(); },
      move: () => opMove('b' + rnd(300), pick(['c1', 'c2']), pick([null, 'b' + rnd(300)]), { noGate: true, noAuto: true }), sun: () => opDayToggle('b' + rnd(300)), subs: () => opCardSubs('b' + rnd(300)), dd: () => opDd(pick(['fPri', 'fDue', 'fDir'])), ind: () => opIndToggle(),
      add: async () => { const t = Object.assign({}, __db.tasks[rnd(300)], { id: 'x' + rnd(1e6), title: 'Новая ' + rnd(99), board_pos: rnd(300000) }); __db.tasks.push(t); await opLoadTasks(); opPaint(); },
      del: async () => { __db.tasks.splice(rnd(__db.tasks.length), 1); await opLoadTasks(); opPaint(); }, edit: async () => { const t = pick(__db.tasks); t.due_date = pick([null, '2026-12-13', '2026-12-14', '2026-12-30']); t.priority = pick([null, 'important', 'urgent_important']); await opLoadTasks(); opPaint(); },
      col: async () => { const c = pick(__db.cols); c.name = 'Колонка ' + rnd(9); c.wip_limit = pick([null, 5, 90]); await opLoad(true); opPaint(); } };
    const names = Object.keys(acts), bad = []; for (let i = 0; i < 60; i++) { const k = names[i < names.length ? i : rnd(names.length)]; await acts[k](); if (i % 3 === 0) await W.wait(5); opPaint();
      const live = document.querySelector('#content-ag>.op-wrap'), d = document.createElement('div'); opRenderInto(d); const a = norm(live), z = norm(d.firstElementChild); if (a !== z) { let j = 0; while (a[j] === z[j]) j++; bad.push([i, k, a.slice(Math.max(0, j - 60), j + 80), z.slice(Math.max(0, j - 60), j + 80)]); break; } }
    Object.assign(OP, OP_FILTERS); opPaint(); return bad; });
  ok('60 случайных действий (фильтры, переносы, ☀, подзадачи, правки и новые задачи из базы, колонки): расхождений 0', r.length === 0, r);

  console.log('[К] что замедляло страницу');
  r = await page.evaluate(() => { const top = s => { const o = []; let d = 0, c = ''; for (const ch of s) { if (ch === '(' || ch === '[') d++; if (ch === ')' || ch === ']') d--; if (ch === ',' && !d) { o.push(c.trim()); c = ''; } else c += ch; } o.push(c.trim()); return o; }, bad = [];
    const walk = l => { for (const x of l) { if (x.selectorText && x.selectorText.includes(':has(')) top(x.selectorText).forEach(s => { if (!s.includes(':has(')) return; let d = 0, k = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(' || s[i] === '[') d++; else if (s[i] === ')' || s[i] === ']') d--; else if (!d && /[\s>+~]/.test(s[i])) k = i + 1; }
      if (/^(svg|div|i|button|span|article|section|p|a)(:|$)/.test(s.slice(k)) && !s.slice(k).includes(':has(') && !/[.#[]/.test(s.slice(k))) bad.push(s); }); if (x.cssRules && x.cssRules.length) walk(x.cssRules); } }; for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (_) {} } return bad; });
  ok('нет правил «:has(…) svg», «:has(…) > div», «:has(…) i», «:has(…) button»: из-за них любой вставленный узел пересчитывал стили всей доски', r.length === 0, r);
  r = await page.evaluate(async () => { const l = document.querySelectorAll('.op-lane-b')[0]; let max = 0; const on = []; for (let i = 0; i < 6; i++) { l.scrollTop += 40; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); on.push(document.querySelector('.op-wrap').classList.contains('op-scr')); max = Math.max(max, document.querySelectorAll('.op-nohv').length); } await W.wait(400); return { on: on.every(Boolean), max, left: document.querySelectorAll('.op-nohv,.op-scr').length, pe: W.cards().filter(c => getComputedStyle(c).pointerEvents === 'none').length }; });
  ok('прокрутка метит не всю доску, а только карточку под курсором (не больше 3 за жест), потом метка снята', r.on && r.max <= 3 && r.left === 0 && r.pe === 0, r);
  r = await page.evaluate(() => [...document.querySelectorAll('.op-lane-b')].map(l => [...l.querySelectorAll('.op-card')].map((c, i) => (i < 8) !== c.hasAttribute('data-cv')).every(Boolean)));
  ok('первые 8 карточек колонки рисуются всегда, остальные — когда до них долистали', r.length === 5 && r.every(Boolean), r);
  r = await page.evaluate(async () => { opOpen(W.cards()[0].dataset.tid); await W.wait(1500); let body = 0; const o = new MutationObserver(l => { body += l.filter(m => m.target === document.body).length; }); o.observe(document.body, { childList: true }); pd2Close(); await W.wait(20); const gh = !!document.querySelector('.mv-ghost'); await W.wait(500); o.disconnect(); return { body, gh, left: !!document.querySelector('.mv-ghost') }; });
  ok('окно задачи закрывается плавно, как раньше, но прямо в body ничего не вставляет', r.body === 0 && r.gh && !r.left, r);
  r = await page.evaluate(async () => { const m = OP_IO.moves, d = OP_IO.doneOld, q = []; let go; __db.cols[0].stale_days = 1; OP.cols[0].stale_days = 1; OP_IO.moves = () => { q.push('moves'); return new Promise(r => { go = () => { q.push('ответ'); r([]); }; }); }; OP_IO.doneOld = async () => { q.push('old'); return 3; };
    const p = opExtrasLoad(true); await W.wait(20); const before = q.join(); go(); await p; OP_IO.moves = m; OP_IO.doneOld = d; __db.cols[0].stale_days = OP.cols[0].stale_days = null; return { before, n: OP.oldN.c5 }; });
  ok('журнал переносов и «ещё N» спрашиваем одновременно, а не друг за другом', /old/.test(r.before) && /moves/.test(r.before) && !/ответ/.test(r.before) && r.n === 3, r);

  console.log('[Ф] телефон 390 px');
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tashkent' }), p2 = await c2.newPage(); p2.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p2.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(1200);
  await p2.evaluate(OP_FAKE, NOW); await p2.evaluate(TOOLS); await p2.evaluate(BIG, 300); await p2.evaluate(() => { OP.view = 'board'; mbCol('c1'); }); await p2.waitForTimeout(2800);
  r = await p2.evaluate(async () => { const n = W.cards().length; W.watch(); for (let i = 0; i < 3; i++) opPaint(); await W.wait(50); const a = W.stop(); __db.tasks.find(t => t.id === 'b5').title = 'Поменяли'; W.watch(); __rt('project_tasks'); await W.wait(900); const s = W.stop(); return { n, a: a.muts, made: s.made, kept: s.kept }; });
  ok('колонка из 60: перерисовка без изменений — 0 правок; поменялась одна задача — создана одна карточка', r.n === 60 && r.a === 0 && r.made === 1 && r.kept === 59, r);
  r = await p2.evaluate(async () => { mbCol('c2'); await W.wait(400); const a = W.cards().every(c => +c.dataset.tid.slice(1) % 5 === 1), n = W.cards().length; mbCol('*'); await W.wait(400); return { a, n, all: W.cards().length }; });
  ok('другая колонка — её 60 задач; «Все» — 240 незакрытых', r.a && r.n === 60 && r.all === 240, r);
  r = await p2.evaluate(async () => { mbCol('c1'); mbSheet('f'); await W.wait(400); const bar = document.querySelector('#mb-fs .op-fbar'), pops = () => document.querySelectorAll('#mb-fs .op-dd .op-pop').length, q = []; __rt('project_tasks'); await W.wait(900); const same = document.querySelector('#mb-fs .op-fbar') === bar;
    opDd('fPri'); await W.wait(60); q.push(pops()); document.querySelector('#mb-fs h2').click(); q.push(pops()); opDd('fPri'); await W.wait(60); q.push(pops()); opSet('fPri', 'important'); await W.wait(60); q.push(document.querySelectorAll('.op-fbar').length, document.querySelector('#content-ag .op-empty')?.textContent); mbSheetClose(true); await W.wait(60); q.push(document.querySelectorAll('#content-ag .op-fbar').length); return { same, q: q.join() }; });
  ok('лист фильтров открыт: обновление из базы его не трогает; список открывается, закрывается и открывается снова; ряд фильтров всегда один (в Inbox только «Срочно и важно», поэтому по «Важно» пусто)', r.same && r.q === '1,0,1,1,По фильтрам здесь пусто,1', r);
  ok('ошибок на странице нет', errs.length === 0, errs);
  } finally { await b.close(); }
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})();
