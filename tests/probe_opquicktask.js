/* probe_opquicktask — «+ Задача» в шапке кабинета и клавиша N открывают окно задачи Планёрки (старое «Добавить задачу» убрано).

   База — op_fake.js (понедельник 14.12.2026 12:00, Ташкент; вошёл Нур-Ислам u1, владелец). Проекты в окне: DeTroyd Smart (p1, этапы
   «Контент · январь» — идёт, «Бриф» — сделан), DeTroyd System (p2, без этапов), DTR SYSTEM (p3).
   Посчитано на бумаге:
     вне Планёрки (раздел «Дедлайны») кнопка «+ Задача» и клавиша N открывают окно «Новая задача» Планёрки — дело агентства, на мне;
     Планёрку ещё не открывали (данных нет) — окно открывается после загрузки её данных (один вызов load);
       два нажатия подряд во время загрузки — одна загрузка и одно окно; загрузка не удалась — сообщение, окна нет,
       подписки на изменения нет, и при входе в Планёрку она грузится заново (без экрана ошибки);
     задача проекта DeTroyd System без этапов: этап — только «Без этапа», не обязателен; уходит addProject с project_id p2 и stage_id null, сообщение
       «Задача создана в проекте «DeTroyd System»», задача есть в данных доски; у проекта DeTroyd System обновляются
       свои данные (открытый проект и «Дедлайны» видят задачу сразу) — один вызов projReload('p2'). */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(300);
  const settle = () => page.waitForTimeout(250);
  const W = () => page.evaluate(() => { const m = document.getElementById('op-tw'); if (!m) return null;
    return { label: m.getAttribute('aria-label'), kind: OP.tw.kind, proj: OP.tw.proj, who: OP.tw.who.join(), old: /Быстрое создание/.test(document.getElementById('ov-pd2').textContent) }; });
  const close = () => page.evaluate(() => { if (typeof opTwClose === 'function') opTwClose(); });

  console.log('[К] вне Планёрки');
  await page.evaluate(() => { agNav('deadlines'); }); await settle();
  const here = await page.evaluate(() => _agCurModule());
  await page.click('#app-ag .tb-search[onclick="quickTaskOpen()"]'); await settle();
  let w = await W();
  ok('в «Дедлайнах» кнопка «+ Задача» открывает окно «Новая задача» Планёрки: дело агентства, на мне; старого «Быстрое создание» нет',
    here === 'deadlines' && w && w.label === 'Новая задача' && w.kind === 'ag' && w.who === 'u1' && !w.old, [here, w]);
  await close(); await settle();
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('KeyN'); await settle();
  w = await W();
  ok('клавиша N — то же окно', !!w && w.label === 'Новая задача' && !w.old, w);
  await close(); await settle();

  console.log('[З] Планёрку ещё не открывали');
  await page.evaluate(() => { opForget(); __calls.length = 0; });
  await page.evaluate(() => quickTaskOpen()); await settle();
  const ld = await page.evaluate(() => ({ loaded: OP.loaded, n: __calls.filter(c => c[0] === 'load').length }));
  w = await W();
  ok('сначала загружаются данные Планёрки (один раз), потом открывается окно', ld.loaded && ld.n === 1 && !!w, [ld, w]);
  await close(); await settle();
  const two = await page.evaluate(async () => { opForget(); __calls.length = 0; let n = 0; const o = window.pd2Open; window.pd2Open = function () { n++; return o.apply(this, arguments); };
    await Promise.all([quickTaskOpen(), quickTaskOpen()]); window.pd2Open = o; return { loads: __calls.filter(c => c[0] === 'load').length, opens: n, open: !!document.getElementById('op-tw') }; });
  ok('два нажатия подряд во время загрузки — одна загрузка и одно окно', two.loads === 1 && two.opens === 1 && two.open, two);
  await close(); await settle();
  const bad = await page.evaluate(async () => { opForget(); window.__loadFail = true; const t0 = (window.__toasts || []).length; await quickTaskOpen();
    const r = { toasts: (window.__toasts || []).length - t0, open: !!document.getElementById('op-tw'), err: OP.err, rt: !!OP.rt }; window.__loadFail = false; return r; });
  ok('загрузка не удалась — одно сообщение, окна нет, ошибка не запомнена, подписки на изменения нет', bad.toasts === 1 && !bad.open && bad.err === '' && !bad.rt, bad);
  await page.evaluate(() => agNav('planner')); await page.waitForTimeout(500);
  ok('потом вход в Планёрку грузит её заново — доска на экране, без «Не удалось загрузить»', await page.evaluate(() => OP.loaded && !!document.querySelector('#content-ag .op-board')
    && !/Не удалось загрузить Планёрку/.test(document.getElementById('content-ag').textContent)));
  await page.evaluate(() => agNav('deadlines')); await settle();
  await page.evaluate(() => quickTaskOpen()); await settle();

  console.log('[П] задача проекта без этапов — оттуда же');
  await page.evaluate(() => { __calls.length = 0; window.__toasts = []; });
  await page.click('#op-tw [aria-label="Чья задача"] .op-btn:has-text("Проект")').catch(() => page.evaluate(() => opTwKind('pr')));
  await page.evaluate(() => opTwProj('p2')); await settle();
  const ns = await page.evaluate(() => { const m = document.getElementById('op-tw'), sel = m.querySelector('#op-tw-stage'), lb = sel && sel.closest('.op-tw-f');
    return { opts: sel ? Array.from(sel.options).map(o => o.textContent.trim()).join('|') : '', val: sel ? sel.value : 'x', req: lb ? /\*/.test(lb.textContent) : false }; });
  ok('в проекте без этапов этап — сразу «Без этапа», не обязателен', ns.opts === 'Без этапа' && ns.val === '' && !ns.req, ns);
  await page.fill('#op-tw-title', 'Сверстать лендинг DeTroyd System');
  await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(500);
  const cr = await page.evaluate(() => { const a = __calls.filter(c => c[0] === 'addProject').map(c => c[1]);
    return { n: a.length, pid: a[0] && a[0].project_id, stage: a[0] ? a[0].stage_id : 'x', toast: (window.__toasts || []).slice(-1)[0], inBoard: OP.tasks.some(t => t.title === 'Сверстать лендинг DeTroyd System'), pw: __calls.filter(c => c[0] === 'projReload').map(c => c[1]), open: !!document.getElementById('op-tw') }; });
  ok('уходит одна задача проекта p2 без этапа, сообщение «Задача создана в проекте «DeTroyd System»», окно закрыто',
    cr.n === 1 && cr.pid === 'p2' && cr.stage === null && cr.toast === 'Задача создана в проекте «DeTroyd System»' && !cr.open, cr);
  ok('задача — в данных доски Планёрки, и данные проекта DeTroyd System перечитаны один раз (проект и «Дедлайны» видят её сразу)', cr.inBoard && JSON.stringify(cr.pw) === '["p2"]', cr);

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
