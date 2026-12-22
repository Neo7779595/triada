/* probe_optwdir — окно задачи Планёрки: направление можно создать прямо здесь, переключатель «Кто видит» в своих границах.

   Было: направления создавались только в отдельном окне «Настроить направления» (из фильтра). Ставишь задачу,
   нужного направления нет — закрывай окно, иди в настройки, возвращайся. А кнопка «Вся команда» в «Кто видит»
   вылезала за границу блока: кнопки шириной по тексту не сжимались.
   Стало: в списке «Направление» у руководителя (владелец, директор — так разрешает база) есть «+ Новое направление…»:
   поле ввода на месте списка, Enter или «Добавить» — направление создано и выбрано у задачи. Сотруднику пункта нет.

   База — op_fake.js: направления Банк d1 (idx 0), Тендеры d2 (1), Юридическое d3 (2).
   На бумаге:
   · владелец: в списке «Без направления, Банк, Тендеры, Юридическое, + Новое направление…»;
   · «Маркетинг» → dirAdd {name «Маркетинг», color OP_DIR_C[3] = #F06292, idx 3} → у задачи выбрано новое (d4);
   · «банк» (уже есть, регистр не важен) → в базу ничего, выбран Банк d1, подсказка «уже есть»;
   · «Отмена» — снова список, у задачи прежнее направление;
   · сотрудник (Мираншах, не директор) — пункта «+ Новое направление…» нет;
   · «Кто видит»: правый край каждой кнопки не дальше правого края блока — на 1440 и на телефоне 390. */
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
  await page.waitForTimeout(500);
  const opts = () => page.evaluate(() => { const s = document.getElementById('op-tw-dir'); return s ? [...s.options].map(o => o.textContent) : null; });
  const seg = () => page.evaluate(() => { const g = document.querySelector('#ov-pd2 .op-tw-seg[aria-label="Кто видит"]'); if (!g) return null; const r = g.getBoundingClientRect();
    return { over: [...g.querySelectorAll('.op-btn')].map(x => Math.round(x.getBoundingClientRect().right - r.right)), cut: [...g.querySelectorAll('.op-btn')].map(x => x.scrollWidth > x.clientWidth + 1) }; });

  console.log('[Н] новое направление из окна задачи');
  await page.evaluate(() => opTwOpen()); await page.waitForTimeout(400);
  const O = await opts();
  ok('у владельца в списке «Направление» — все направления и «+ Новое направление…» в конце',
    O && O.join('|') === 'Без направления|Банк|Тендеры|Юридическое|+ Новое направление…', O);
  const S = await page.evaluate(async () => {
    const s = document.getElementById('op-tw-dir'); s.value = '__new'; s.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 100));
    const i = document.getElementById('op-tw-dirname'); const focus = document.activeElement === i;
    i.value = 'Маркетинг'; i.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('op-tw-diradd').click(); await new Promise(r => setTimeout(r, 300));
    const add = __calls.filter(c => c[0] === 'dirAdd').map(c => c[1]);
    const sel = document.getElementById('op-tw-dir');
    return { focus, add, dir: OP.tw.dir, shown: sel && sel.options[sel.selectedIndex].textContent, input: !!document.getElementById('op-tw-dirname') };
  });
  ok('«+ Новое направление…» открывает поле прямо в окне задачи, курсор в нём', S.focus === true, S);
  ok('«Маркетинг» записан в базу: цвет #F06292, четвёртый по порядку (idx 3)',
    S.add.length === 1 && S.add[0].name === 'Маркетинг' && S.add[0].color === '#F06292' && S.add[0].idx === 3, S.add);
  ok('новое направление сразу выбрано у задачи, поле ввода закрылось', S.dir === 'd4' && S.shown === 'Маркетинг' && !S.input, S);

  const D = await page.evaluate(async () => {
    __calls.length = 0; window.__toasts = [];
    const s = document.getElementById('op-tw-dir'); s.value = '__new'; s.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 80));
    const i = document.getElementById('op-tw-dirname'); i.value = 'банк';
    i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await new Promise(r => setTimeout(r, 200));
    return { add: __calls.filter(c => c[0] === 'dirAdd').length, dir: OP.tw.dir, t: (window.__toasts || []).join(' | ') };
  });
  ok('такое направление уже есть («банк» = «Банк») — новое не создаётся, выбрано существующее, сказано почему',
    D.add === 0 && D.dir === 'd1' && /уже есть/.test(D.t), D);

  const C = await page.evaluate(async () => {
    const s = document.getElementById('op-tw-dir'); s.value = '__new'; s.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 80));
    document.getElementById('op-tw-dircancel').click(); await new Promise(r => setTimeout(r, 80));
    return { dir: OP.tw.dir, sel: !!document.getElementById('op-tw-dir'), input: !!document.getElementById('op-tw-dirname') };
  });
  ok('«Отмена» — снова список, у задачи прежнее направление (Банк)', C.dir === 'd1' && C.sel && !C.input, C);
  await page.evaluate(() => { const s = document.getElementById('op-tw-dir'); s.value = '__new'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(80); await page.keyboard.press('Escape'); await page.waitForTimeout(120);
  const E = await page.evaluate(() => ({ open: !!document.getElementById('op-tw'), input: !!document.getElementById('op-tw-dirname'), dir: OP.tw && OP.tw.dir }));
  ok('Esc в поле — отменяет только ввод: окно задачи открыто, направление прежнее', E.open && !E.input && E.dir === 'd1', E);

  console.log('[З] задача уходит с новым направлением');
  /* закрыть окно без сохранения и начать новую задачу: название, «Склад», «Создать задачу» */
  const Z = await page.evaluate(async () => {
    pd2Close(); await new Promise(r => setTimeout(r, 100)); __calls.length = 0;
    opTwOpen(); await new Promise(r => setTimeout(r, 200));
    OP.tw.title = 'Сверить остатки';
    const s = document.getElementById('op-tw-dir'); s.value = '__new'; s.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 80));
    document.getElementById('op-tw-dirname').value = 'Склад';   /* «Добавить» не нажали — сразу «Создать задачу» */
    await opTwSave(); await new Promise(r => setTimeout(r, 200));
    const add = __calls.filter(c => c[0] === 'addAgency').map(c => c[1].direction_id), dir = __calls.filter(c => c[0] === 'dirAdd').map(c => c[1].name);
    return { add, dir };
  });
  ok('название введено, «Добавить» не нажали, сразу «Создать задачу» — направление «Склад» создано, и задача ушла с ним',
    Z.dir.join() === 'Склад' && Z.add.length === 1 && Z.add[0] === 'd5', Z);
  const R = await page.evaluate(async () => {
    __calls.length = 0; window.__toasts = [];
    opTwOpen(); await new Promise(r => setTimeout(r, 200)); OP.tw.title = 'Позвонить в банк';
    /* запись направления висит, пока не отпустим: подменяем дверь в базу на время проверки */
    let open; const gate = new Promise(r => { open = r; }), orig = OP_IO.dirAdd; OP_IO.dirAdd = async (p) => { await gate; return orig.call(OP_IO, p); };
    const s = document.getElementById('op-tw-dir'); s.value = '__new'; s.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 80));
    document.getElementById('op-tw-dirname').value = 'Логистика'; const p = opTwDirAdd();   /* запись идёт */
    await new Promise(r => setTimeout(r, 30)); await opTwSave();
    const during = __calls.filter(c => c[0] === 'addAgency').length, t = (window.__toasts || []).join(' | ');
    open(); await p; OP_IO.dirAdd = orig; await new Promise(r => setTimeout(r, 100));
    return { during, t, dir: OP.tw && OP.tw.dir };
  });
  ok('«Создать задачу», пока направление записывается, — задача ждёт и это сказано', R.during === 0 && /ещё записывается/.test(R.t), R);
  ok('и после записи у задачи выбрано новое направление', R.dir === 'd6', R);
  /* база отказала (имя только что занял кто-то другой), а в свежем списке оно уже есть — выбираем его */
  const F = await page.evaluate(async () => {
    pd2Close(); await new Promise(r => setTimeout(r, 100)); opTwOpen(); await new Promise(r => setTimeout(r, 200)); window.__toasts = [];
    const oa = OP_IO.dirAdd, od = OP_IO.dirs, list = await od.call(OP_IO);
    OP_IO.dirAdd = async () => { throw new Error('duplicate key value violates unique constraint "planner_directions_name_uq"'); };
    OP_IO.dirs = async () => list.concat([{ id: 'dX', name: 'Экспорт', color: '#888', idx: list.length, archived_at: null }]);
    const s = document.getElementById('op-tw-dir'); s.value = '__new'; s.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 80)); document.getElementById('op-tw-dirname').value = 'экспорт'; await opTwDirAdd();
    OP_IO.dirAdd = oa; OP_IO.dirs = od;
    return { dir: OP.tw && OP.tw.dir, input: !!document.getElementById('op-tw-dirname'), t: (window.__toasts || []).join(' | ') };
  });
  ok('база отказала, а такое имя уже есть в свежем списке — оно выбрано, поле закрыто, сказано «уже есть»', F.dir === 'dX' && !F.input && /уже есть/.test(F.t), F);
  await page.evaluate(async () => { pd2Close(); OP.dirs = await OP_IO.dirs(); await new Promise(r => setTimeout(r, 100)); opTwOpen(); }); await page.waitForTimeout(300);

  console.log('[В] «Кто видит» в своих границах');
  const G = await seg();
  ok('на 1440 кнопки «Только участники» и «Вся команда» не выходят за блок и не обрезаны', G && G.over.every(x => x <= 0) && G.cut.every(x => !x), G);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  const G2 = await seg();
  ok('на телефоне (390) — тоже в границах блока', G2 && G2.over.every(x => x <= 0), G2);
  const FW = await page.evaluate(async () => { const s = document.getElementById('op-tw-dir'); s.value = '__new'; s.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 80)); const w = Math.round(document.getElementById('op-tw-dirname').getBoundingClientRect().width); opTwDirCancel(); return w; });
  /* 10em при шрифте 14 px — не меньше 140 px: поле не сжимается в щёлку, кнопки уходят второй строкой */
  ok('на телефоне поле нового направления не сжато в щёлку: не уже 140 px', FW >= 140, FW);
  /* шрифт Windows шире нашего: блок 220 px — две подписи не помещаются; кнопки делят ширину и не выходят за край */
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(200);
  await page.evaluate(() => { const g = document.querySelector('#ov-pd2 .op-tw-seg[aria-label="Кто видит"]'); g.style.width = '220px'; g.style.alignSelf = 'flex-start'; });
  const G3 = await seg();
  ok('узкий блок (220 px, широкий шрифт): ни одна кнопка не выходит за край', G3 && G3.over.every(x => x <= 0), G3);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(200);

  console.log('[С] сотрудник');
  await page.evaluate(() => { window.__me = { id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' }; window.ME = window.__me; opTwOpen(); });
  await page.waitForTimeout(400);
  const M = await opts();
  ok('у сотрудника (не директора) пункта «+ Новое направление…» нет — база ему не разрешит', M && M.indexOf('+ Новое направление…') < 0, M);
  const role = async (me) => { await page.evaluate((me) => { pd2Close(); window.__me = me; window.ME = me; opTwOpen(); }, me); await page.waitForTimeout(300); return opts(); };
  const DIR = await role({ id: 'u2', full_name: 'Мираншах', role: 'member', is_director: true, agency_id: 'AG' });
  ok('у директора пункт есть', DIR && DIR.indexOf('+ Новое направление…') >= 0, DIR);
  /* лимит базы — 50 действующих; архивные не в счёт */
  const lim = async (n) => { await page.evaluate((n) => { pd2Close(); const a = [];
      for (let i = 0; i < n; i++) a.push({ id: 'L' + i, name: 'Отдел ' + i, color: '#888', idx: i, archived_at: null });
      a.push({ id: 'LA', name: 'Старый отдел', color: '#888', idx: n, archived_at: '2026-01-01' }); OP.dirs = a; opTwOpen(); }, n);
    await page.waitForTimeout(300); return opts(); };
  const L49 = await lim(49), L50 = await lim(50);
  ok('49 действующих + 1 в архиве — пункт есть (место ещё одно)', L49 && L49.indexOf('+ Новое направление…') >= 0, L49 && L49.length);
  ok('50 действующих + 1 в архиве — пункта нет: база больше не примет', L50 && L50.indexOf('+ Новое направление…') < 0, L50 && L50.length);
  await page.evaluate(async () => { pd2Close(); OP.dirs = await OP_IO.dirs(); });
  const PM = await role({ id: 'u3', full_name: 'Стажёр', role: 'member', is_pm: true, agency_id: 'AG' });
  ok('у PM пункта нет (база пускает только владельца и директора)', PM && PM.indexOf('+ Новое направление…') < 0, PM);

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
