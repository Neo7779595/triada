/* probe_opcolumns — Планёрка: колонки по умолчанию и переезд задач в «Сегодня» (миграция 20261230130000).

   База — память (op_fake), сегодня 14.12.2026 12:00 (Ташкент). Вошёл владелец Нур-Ислам (u1).
   Здесь база как после миграции: пять стартовых колонок помечены (sys), шестая «Ждём ответа» — своя, пустая.
   База сама ставит в «Сегодня» задачу из Inbox, когда ей поставили срок 14.12 (__today — то же, что триггер project_tasks_today).
   Посчитано на бумаге: в Inbox три карточки (t1 — 18.12, t2 — 16.12, t3 — 20.12), в «Сегодня» две (t4, t5).
   Что проверяем: пять колонок не удалить и статус им не сменить, свою — можно; срок «сегодня» — карточка в «Сегодня» с первой
   отрисовки, а не через Inbox; ночной переезд виден на открытой доске, карточка едет, а не прыгает. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const { NOW, OP_FAKE } = require('./op_fake');

const SETUP = () => {
  const db = __db, SYS = { c1: 'inbox', c2: 'today', c3: 'active', c4: 'review', c5: 'done' };
  db.cols.forEach(c => { c.sys = SYS[c.id]; });
  db.cols.push({ id: 'c6', agency_id: 'AG', name: 'Ждём ответа', status: 'wait', idx: 5, sys: null, created_at: '2026-12-01T00:00:00Z' });
  window.__today = t => { if (t && t.status === 'wait' && t.board_column_id === 'c1' && t.due_date === '2026-12-14') { t.board_column_id = 'c2'; t.board_pos = Math.max(0, ...db.tasks.filter(x => x.board_column_id === 'c2').map(x => x.board_pos)) + 1024; } return t; };
  const wrap = (k, find, when) => { const f = OP_IO[k]; OP_IO[k] = async (...a) => { const r = await f(...a); if (!when(...a)) return r; const t = __today(db.tasks.find(x => x.id === find(r, a))); return r ? Object.assign(r, { board_column_id: t.board_column_id, board_pos: t.board_pos }) : r; }; };
  wrap('addAgency', r => r.id, () => true); wrap('addProject', r => r.id, () => true);
  wrap('updAgency', (r, a) => a[0], (id, p) => 'due_date' in p); wrap('projPatch', (r, a) => a[0], (id, p) => 'due_date' in p);
  /* где карточка побывала на экране: колонка в каждой отрисовке */
  window.__seen = {};
  new MutationObserver(() => document.querySelectorAll('#content-ag .op-card').forEach(c => { const l = c.closest('.op-lane').dataset.cid, s = __seen[c.dataset.tid] = __seen[c.dataset.tid] || []; if (s[s.length - 1] !== l) s.push(l); }))
    .observe(document.getElementById('content-ag'), { childList: true, subtree: true });
  OP.loaded = false; OP.cols = []; return opLoad(true).then(opPaint);
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW); await page.waitForTimeout(300);
  await page.evaluate(SETUP); await page.waitForTimeout(500);
  const lanes = () => page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll('#content-ag .op-lane')).map(l => [l.dataset.cid, Array.from(l.querySelectorAll('.op-card')).map(c => c.dataset.tid).join(',')])));
  const seen = id => page.evaluate(i => (__seen[i] || []).join('>'), id);
  const calls = () => page.evaluate(() => { const c = __calls; __calls = []; return c; });

  console.log('[К] окно «Колонки доски»');
  await page.click('.op-cols-btn'); await page.waitForTimeout(100);
  const W = () => page.evaluate(() => Array.from(document.querySelectorAll('#op-cw .op-cw-row')).map(r => ({ name: r.querySelector('input').value, edit: !r.querySelector('input').disabled,
    del: !!r.querySelector('[aria-label="Удалить колонку"]'), lock: (r.querySelector('.op-cw-lk') || { title: '' }).title, st: r.querySelector('.op-cw-stb').disabled, tip: r.querySelector('.op-cw-stb').title })));
  let w = await W();
  ok('у пяти колонок по умолчанию кнопки «Удалить» нет, на её месте — замок с пояснением', w.length === 6 && w.slice(0, 5).every(r => !r.del && r.lock === 'Колонка по умолчанию — удалить нельзя'), w);
  ok('и статус им не сменить: «Колонка по умолчанию — статус не меняется»', w.slice(0, 5).every(r => r.st && r.tip === 'Колонка по умолчанию — статус не меняется'), w);
  ok('у своей «Ждём ответа» кнопка «Удалить» и выбор статуса на месте', !!w[5] && w[5].del && !w[5].lock && !w[5].st, w[5]);
  ok('имя можно менять у всех шести', w.every(r => r.edit));
  const box = await page.evaluate(() => { const R = Array.from(document.querySelectorAll('#op-cw .op-cw-row')), x = r => { const q = r.lastElementChild.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.width), Math.round(q.height)].join(); }; return R.map(x); });
  ok('замок стоит ровно там, где у своей колонки корзина', new Set(box).size === 1, box);
  await page.evaluate(() => opCwDel(1)); w = await W();
  ok('и мимо кнопки «Сегодня» из окна не убрать', w.length === 6, w.map(r => r.name));
  await calls();
  await page.evaluate(() => { opCwName(1, 'На сегодня'); }); await page.click('#op-cw [aria-label="Удалить колонку"]');
  await page.click('#op-cw button:has-text("Сохранить")'); await page.waitForTimeout(200);
  let cl = await calls();
  ok('сохранили: «Сегодня» переименована, своя колонка удалена, других удалений нет',
    cl.some(c => c[0] === 'colUpd' && c[1] === 'c2' && c[2].name === 'На сегодня') && JSON.stringify(cl.filter(c => c[0] === 'colDel')) === '[["colDel","c6"]]', cl);
  ok('отказ базы — понятными словами', (await page.evaluate(() => opErr(new Error('planner_column_sys')))) === 'Это колонка по умолчанию — её не удалить и не сменить ей статус');

  console.log('[С] срок «сегодня»');
  let l = await lanes();
  ok('до правок: в Inbox t1, t2, t3, в «Сегодня» t4, t5', l.c1 === 't1,t2,t3' && l.c2 === 't4,t5', l);
  await page.focus('#op-q'); await page.keyboard.type('Позвонить в банк сегодня'); await page.waitForTimeout(150);
  ok('строка «Задача…» заранее говорит, куда встанет: колонка «На сегодня»', await page.evaluate(() => /Колонка: На сегодня/.test(document.querySelector('.op-qp-r').textContent)), await page.evaluate(() => (document.querySelector('.op-qp-r') || {}).textContent));
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const q1 = await page.evaluate(() => { const t = __db.tasks.find(x => /Позвонить/.test(x.title)); return t && t.id; }); l = await lanes();
  ok('дело появилось сразу в «Сегодня», через Inbox не мелькало', !!q1 && l.c2 === 't4,t5,' + q1 && (await seen(q1)) === 'c2', [l, await seen(q1)]);
  const pr = await page.evaluate(() => opCreate({ kind: 'pr', title: 'Обложка', who: ['u1'], proj: 'p1', due_date: '2026-12-14', col: 'c1', tg: false }).then(id => { opPaint(); return id; })); await page.waitForTimeout(400); l = await lanes();
  ok('задача проекта, созданная в Inbox со сроком на сегодня, — тоже', l.c2.split(',').includes(pr) && (await seen(pr)) === 'c2', [l, await seen(pr)]);
  const pr2 = await page.evaluate(() => opCreate({ kind: 'pr', title: 'Обложка 2', who: ['u1'], proj: 'p1', due_date: '2026-12-15', col: 'c1', tg: false }).then(id => { opPaint(); return id; })); await page.waitForTimeout(200); l = await lanes();
  ok('со сроком на завтра — в Inbox', l.c1.split(',').includes(pr2), l);
  await page.evaluate(() => { __loads = 0; const f = OP_IO.loadTasks; OP_IO.loadTasks = async s => { __loads++; return f(s); }; });
  await page.evaluate(async () => { opTwOpen('t3'); await new Promise(r => setTimeout(r, 100)); OP.tw.due = '2026-12-14'; await opTwSave(); }); await page.waitForTimeout(300); l = await lanes();
  ok('в окне задачи проекта поставили сегодня — карточка сразу в «Сегодня», доску ради этого не перечитывали', l.c2.split(',').includes('t3') && !l.c1.split(',').includes('t3') && (await page.evaluate(() => __loads)) === 0, [l, await page.evaluate(() => __loads)]);
  await page.evaluate(async () => { opTwOpen('t2'); await new Promise(r => setTimeout(r, 100)); OP.tw.due = '2026-12-14'; await opTwSave(); }); await page.waitForTimeout(300); l = await lanes();
  ok('то же с делом агентства', l.c2.split(',').includes('t2'), l);
  await page.evaluate(() => opMove('t2', 'c1', null)); await page.waitForTimeout(300);
  await page.evaluate(() => opLoadTasks().then(opPaint)); await page.waitForTimeout(200); l = await lanes();
  ok('вернул в Inbox руками — карточка там и остаётся', l.c1.split(',').includes('t2'), l);

  console.log('[Н] наступил день, доска открыта');
  await page.waitForTimeout(500); await page.evaluate(() => { OP.nowOverride = '2026-12-18T00:00:30+05:00'; __toasts = []; const t = __db.tasks.find(x => x.id === 't1'); t.board_column_id = 'c2'; t.board_pos = 10; });   /* первой: видна без прокрутки колонки, а за краем карточки не едут и при обычном переносе */
  const fly = await page.evaluate(() => new Promise(done => { const t0 = performance.now(); __rt('project_tasks'); (function look() {
    const c = document.querySelector('.op-lane[data-cid="c2"] .op-card[data-tid="t1"]'); if (!c) return performance.now() - t0 > 3000 ? done(null) : requestAnimationFrame(look);
    const m = new DOMMatrix(getComputedStyle(c).transform); done({ ms: Math.round(performance.now() - t0), dx: Math.round(m.e), n: c.getAnimations().length }); })(); }));
  ok('ночной переезд виден без перезагрузки: событие базы — и карточка в «Сегодня»', !!fly && fly.ms < 2000, fly);
  ok('она едет от Inbox (левее своего места), а не прыгает', !!fly && fly.n > 0 && fly.dx < -100, fly);
  await page.waitForTimeout(600); l = await lanes();
  ok('доехала: в Inbox её нет, подсказок поверх доски не было', !l.c1.split(',').includes('t1') && l.c2.split(',')[0] === 't1' && (await page.evaluate(() => __toasts.length)) === 0, [l, await page.evaluate(() => __toasts)]);

  console.log('[Т] телефон и права');
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => opColsOpen()); await page.waitForTimeout(400);
  const ph = await page.evaluate(() => { const m = document.getElementById('op-cw'), r = m.getBoundingClientRect(), k = Array.from(m.querySelectorAll('.op-cw-lk')).map(x => x.getBoundingClientRect()); return { w: r.width, sw: m.scrollWidth <= m.clientWidth + 1, n: k.length, inside: k.every(q => q.left >= r.left && q.right <= r.right), del: m.querySelectorAll('[aria-label="Удалить колонку"]').length }; });
  ok('390 px: окно без прокрутки вбок, пять замков внутри него', ph.w <= 390 && ph.sw && ph.n === 5 && ph.inside && ph.del === 0, ph);
  await page.evaluate(() => { pd2Close(); __me.role = 'member'; opColsOpen(); }); await page.waitForTimeout(100); w = await W();
  ok('сотруднику — только просмотр: замки те же, имя не меняется', w.length === 5 && w.every(r => r.lock && !r.edit && r.st), w);
  await page.evaluate(() => { pd2Close(); __me.role = 'agency_owner'; OP.cols.forEach(c => { delete c.sys; }); opColsOpen(); }); await page.waitForTimeout(100); w = await W();
  ok('база ещё без меток (миграции нет) — окно работает как раньше: у пяти колонок корзина, замков нет', w.length === 5 && w.every(r => r.del && !r.lock), w);
  ok('ошибок на странице нет', errs.length === 0, errs.slice(0, 3));

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
