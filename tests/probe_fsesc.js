/* probe_fsesc — окна кабинета: фокус при открытии и Esc в полноэкранном режиме.

   1. Фокус. Общий код окон (_MODALS) через 45 мс ставит фокус на первый элемент окна. Окно может назвать поле,
      с которого начинают, атрибутом data-autofocus — тогда фокус идёт туда, без гонки таймеров.
      [Ф] «Новая операция» из закрытого состояния: через 200 мс фокус — в поле суммы, и он там остаётся.
      [Ф] «Новая операция» поверх уже открытого журнала («+ Операция»): фокус — в поле суммы.
      [Ф] окно без data-autofocus («Регулярные платежи») — как раньше: первый элемент окна.
      [Ф] через 50 мс после открытия (общий фокус уже прошёл, прежний таймер формы в 60 мс — ещё нет) фокус уже в сумме.
      [Ф] открыли кнопкой «Приход», закрыли Esc — фокус вернулся на кнопку.
   2. Esc в полном экране. Браузер сам забирает Esc и выходит из полного экрана — окно остаётся, нужен второй Esc.
      Где есть Keyboard Lock API, на время полного экрана Esc забираем себе (navigator.keyboard.lock(['Escape'])):
      [Э] вошли в полный экран — Esc заперт; открыто окно финансов — первый Esc закрывает окно, из полного экрана
          не выходим; второй Esc (закрывать нечего) — выходим; вышли — Esc отпущен (unlock).
      [Э] открыт выпадающий список — Esc закрывает список, из полного экрана не выходим.
      [Э] открыт центр уведомлений — Esc закрывает панель, из полного экрана не выходим.
      [Э] Esc открыл вопрос («закрыть без сохранения?») — из полного экрана не выходим.
      [Э] полный экран доски или таблицы (не всего кабинета) — Esc не запираем (там фокус бывает в чужом iframe).
      [Э] без Keyboard Lock (Safari, Firefox) сами из полного экрана не выходим — это делает браузер.
   Браузер в пробе — headless Chromium: настоящего полного экрана нет, поэтому подменены только двери наружу —
   document.fullscreenElement / exitFullscreen и navigator.keyboard. */
const { chromium } = require('playwright');
const { seed } = require('./_finactions_lib');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await page.clock.install({ time: new Date('2026-12-13T12:00:00+05:00') });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await seed(page, 'full');
  await page.evaluate(() => { finClose(); window._FN2TAB = 'dash'; renderFinance(); });
  await page.waitForTimeout(100);

  /* ═══ фокус ═══ */
  await page.evaluate(() => finOpOpen('income')); await page.waitForTimeout(200);
  const F1 = await page.evaluate(() => (document.activeElement || {}).id || (document.activeElement || {}).className);
  ok('[Ф] «Новая операция»: через 200 мс фокус — в поле суммы', F1 === 'fnx-o-am', F1);
  await page.evaluate(() => { finClose(); }); await page.waitForTimeout(80);
  await page.evaluate(() => { finLogOpen(); }); await page.waitForTimeout(120);
  await page.evaluate(() => { finOpOpen(); }); await page.waitForTimeout(200);
  const F2 = await page.evaluate(() => (document.activeElement || {}).id || (document.activeElement || {}).className);
  ok('[Ф] «Новая операция» поверх журнала: фокус — в поле суммы', F2 === 'fnx-o-am', F2);
  await page.evaluate(() => { finClose(); }); await page.waitForTimeout(80);
  await page.evaluate(() => { finPlanList(); }); await page.waitForTimeout(200);
  const F3 = await page.evaluate(() => { const m = document.querySelector('#ov-fin'), f = _focusables(m)[0]; return { first: !!f && document.activeElement === f }; });
  ok('[Ф] окно без data-autofocus — фокус на первом элементе, как раньше', F3.first, F3);
  await page.evaluate(() => { finClose(); }); await page.waitForTimeout(80);
  /* в момент 50 мс: общий фокус окон (45 мс) уже сработал, прежний таймер формы (60 мс) — ещё нет */
  await page.clock.pauseAt(new Date('2026-12-13T12:10:00+05:00'));
  await page.evaluate(() => finOpOpen('income')); await page.clock.runFor(50);
  const F4 = await page.evaluate(() => (document.activeElement || {}).id || (document.activeElement || {}).className);
  await page.clock.runFor(200); await page.clock.resume();
  ok('[Ф] через 50 мс после открытия фокус уже в сумме (не на первой кнопке)', F4 === 'fnx-o-am', F4);
  await page.evaluate(() => { finClose(); window._FN2TAB = 'dash'; renderFinance(); }); await page.waitForTimeout(120);
  await page.click('.fn2 .fnv-in'); await page.waitForTimeout(200);
  const F5a = await page.evaluate(() => (document.activeElement || {}).id);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const F5 = await page.evaluate(() => { const a = document.activeElement; return { on: document.getElementById('ov-fin').classList.contains('on'), btn: !!a && a.classList.contains('fnv-in') }; });
  ok('[Ф] открыли кнопкой «Приход», закрыли Esc — фокус снова на кнопке', F5a === 'fnx-o-am' && !F5.on && F5.btn, [F5a, F5]);

  /* ═══ Esc в полном экране ═══ */
  await page.evaluate(() => {
    window.__fs = null; window.__exits = 0; window.__locks = []; window.__unlocks = 0;
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => window.__fs });
    document.exitFullscreen = () => { window.__exits++; window.__fs = null; document.dispatchEvent(new Event('fullscreenchange')); return Promise.resolve(); };
    Object.defineProperty(navigator, 'keyboard', { configurable: true, value: { lock: async k => { window.__locks.push(k.join(',')); }, unlock: () => { window.__unlocks++; } } });
  });
  const esc = () => page.evaluate(() => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
  await page.evaluate(() => { window.__fs = document.documentElement; document.dispatchEvent(new Event('fullscreenchange')); });
  await page.waitForTimeout(50);
  const L = await page.evaluate(() => window.__locks.join('|'));
  ok('[Э] вошли в полный экран — Esc заперт за страницей', L === 'Escape', L);
  await page.evaluate(() => finAccOpen()); await page.waitForTimeout(120);
  await esc(); await page.waitForTimeout(60);
  const E1 = await page.evaluate(() => ({ open: document.getElementById('ov-fin').classList.contains('on'), fs: !!window.__fs, exits: window.__exits }));
  ok('[Э] первый Esc закрывает окно «Счета», полный экран остаётся', !E1.open && E1.fs && E1.exits === 0, E1);
  await esc(); await page.waitForTimeout(60);
  const E2 = await page.evaluate(() => ({ fs: !!window.__fs, exits: window.__exits, unlocks: window.__unlocks }));
  ok('[Э] второй Esc — закрывать нечего — выходим из полного экрана, Esc отпущен', !E2.fs && E2.exits === 1 && E2.unlocks === 1, E2);

  await page.evaluate(() => { window.__fs = document.documentElement; document.dispatchEvent(new Event('fullscreenchange')); });
  await page.waitForTimeout(50);
  await page.evaluate(() => { finOpOpen('expense'); }); await page.waitForTimeout(150);
  await page.evaluate(() => { const b = document.querySelector('#seldd-fnx-o-ac .dd-btn'); b.focus(); b.click(); });
  await page.waitForTimeout(60);
  const D0 = await page.evaluate(() => !!document.querySelector('#ov-fin .dd.open'));
  await esc(); await page.waitForTimeout(60);
  const D1 = await page.evaluate(() => ({ list: !!document.querySelector('#ov-fin .dd.open'), fs: !!window.__fs, exits: window.__exits }));
  ok('[Э] открыт список счетов — Esc закрывает список, из полного экрана не выходим', D0 && !D1.list && D1.fs && D1.exits === 1, [D0, D1]);
  await page.evaluate(() => finClose()); await page.waitForTimeout(60);
  const ex0 = await page.evaluate(() => window.__exits);
  await page.evaluate(() => ntfOpen()); await page.waitForTimeout(80);
  const N0 = await page.evaluate(() => !!document.querySelector('#ntf-panel.on'));
  await esc(); await page.waitForTimeout(60);
  const N2 = await page.evaluate(() => ({ ntf: !!document.querySelector('#ntf-panel.on'), fs: !!window.__fs, exits: window.__exits }));
  ok('[Э] центр уведомлений — Esc закрывает панель, полный экран остаётся', N0 && !N2.ntf && N2.fs && N2.exits === ex0, [N0, N2]);
  await page.evaluate(() => { window.__ask = e => { if (e.key === 'Escape' && !document.getElementById('probe-ask')) { const d = document.createElement('div'); d.id = 'probe-ask'; document.body.appendChild(d); } };
    document.addEventListener('keydown', window.__ask); });
  await esc(); await page.waitForTimeout(60);
  const Q = await page.evaluate(() => { document.removeEventListener('keydown', window.__ask); const q = !!document.getElementById('probe-ask'); const d = document.getElementById('probe-ask'); if (d) d.remove();
    return { q, fs: !!window.__fs, exits: window.__exits }; });
  ok('[Э] Esc открыл вопрос — из полного экрана не выходим', Q.q && Q.fs && Q.exits === ex0, Q);
  const BD = await page.evaluate(async () => { document.exitFullscreen(); const l0 = window.__locks.length, u0 = window.__unlocks;
    const d = document.createElement('div'); d.className = 'pd-bdwrap'; document.body.appendChild(d);
    window.__fs = d; document.dispatchEvent(new Event('fullscreenchange')); await new Promise(r => setTimeout(r, 30));
    const out = { locks: window.__locks.length - l0, unlock: window.__unlocks > u0 };
    window.__fs = null; d.remove(); document.dispatchEvent(new Event('fullscreenchange')); return out; });
  ok('[Э] полный экран доски (не всего кабинета) — Esc не запираем', BD.locks === 0 && BD.unlock, BD);

  await page.evaluate(() => { Object.defineProperty(navigator, 'keyboard', { configurable: true, value: undefined });
    window.__fs = document.documentElement; document.dispatchEvent(new Event('fullscreenchange')); });
  await page.waitForTimeout(50);
  const n0 = await page.evaluate(() => window.__exits);
  await esc(); await page.waitForTimeout(60);
  const N1 = await page.evaluate(() => window.__exits);
  ok('[Э] без Keyboard Lock сами из полного экрана не выходим (это делает браузер)', N1 === n0, [n0, N1]);

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
