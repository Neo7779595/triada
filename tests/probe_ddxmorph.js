/* probe_ddxmorph — списки в окнах Планёрки остаются нашими и после перерисовки окна.

   Было: кабинет заменяет каждый <select> своей кнопкой со списком (ddx). Плавная перерисовка окна (mvMorph) снимала с
   <select> метку ddx-native и убирала кнопку — после первого же нажатия в окне задачи «Колонка доски», «Сложность»,
   «Повтор» снова раскрывались системным белым списком. База — память (op_fake), вошёл владелец Нур-Ислам (u1).

   На бумаге (окно дела t5, колонка «Сегодня» c2):
   сразу и после перерисовки — у каждого <select> окна метка ddx-native и ровно одна кнопка рядом; у «Колонка доски» —
   кнопка «Сегодня»; кнопка открывает наш список (#ddx-menu), «В работе» — OP.tw.col = c3, кнопка «В работе»;
   значение поменяли в состоянии (c5) и перерисовали — кнопка «Готово»; переключили «Задача проекта» и обратно
   (поля пересоздаются) — у каждого <select> по одной кнопке, лишних кнопок нет;
   окно колонки «Сегодня» (правила с выпадающими списками) после перерисовки — то же. */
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
  await page.waitForTimeout(400);
  /* у каждого видимого места: <select> скрыт меткой и за ним ровно одна наша кнопка; лишних кнопок нет */
  const state = (root) => page.evaluate((root) => { const m = document.querySelector(root); if (!m) return null;
    const sels = [...m.querySelectorAll('select')], btns = [...m.querySelectorAll('.ddx-btn')];
    return { n: sels.length, marked: sels.filter(s => s.classList.contains('ddx-native')).length,
      paired: sels.filter(s => s.nextElementSibling && s.nextElementSibling.classList.contains('ddx-btn') && s.nextElementSibling.__sel === s).length,
      btns: btns.length, col: (() => { const s = m.querySelector('#op-tw-col'); return s && s.nextElementSibling ? s.nextElementSibling.textContent.trim() : null; })() }; }, root);
  const good = s => !!s && s.n > 0 && s.marked === s.n && s.paired === s.n && s.btns === s.n;

  console.log('[З] окно задачи');
  await page.evaluate(() => opTwOpen('t5')); await page.waitForTimeout(400);
  let S = await state('#op-tw');
  ok('сразу: у каждого списка метка и одна наша кнопка, «Колонка доски» — «Сегодня»', good(S) && S.col === 'Сегодня', S);
  await page.evaluate(() => opTwPaint()); await page.waitForTimeout(150);
  S = await state('#op-tw');
  ok('после перерисовки — то же (списки не стали системными)', good(S) && S.col === 'Сегодня', S);
  await page.click('#op-tw-col + .ddx-btn'); await page.waitForTimeout(150);
  ok('кнопка открывает наш список', await page.evaluate(() => !!document.getElementById('ddx-menu')));
  await page.click('#ddx-menu .ddx-o:has-text("В работе")'); await page.waitForTimeout(250);
  S = await state('#op-tw');
  ok('«В работе» — OP.tw.col = c3, кнопка «В работе», списки наши', (await page.evaluate(() => OP.tw.col)) === 'c3' && good(S) && S.col === 'В работе', S);
  await page.evaluate(() => { OP.tw.col = 'c5'; opTwPaint(); }); await page.waitForTimeout(150);
  S = await state('#op-tw');
  ok('значение c5 в состоянии и перерисовка — кнопка «Готово»', good(S) && S.col === 'Готово', S);
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(400);
  await page.evaluate(() => opTwOpen()); await page.waitForTimeout(400);
  await page.evaluate(() => { opTwKind('pr'); }); await page.waitForTimeout(250);
  await page.evaluate(() => { opTwKind('ag'); }); await page.waitForTimeout(250);
  S = await state('#op-tw');
  ok('новое дело: «Задача проекта» и обратно — у каждого списка одна кнопка, лишних нет', good(S), S);
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(400);

  console.log('\n[К] окно колонки');
  /* правило с действием «направление» — в нём выпадающий список (id направления — uuid, иначе действие отбрасывается) */
  await page.evaluate(() => { opCsOpen('c2', 'auto'); OP.cs.rules = [{ id: 'r1', on: 'enter', enabled: true, acts: [{ k: 'cat', v: '0d000000-0000-4000-8000-000000000001' }] }]; opCsPaint(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => opCsPaint()); await page.waitForTimeout(150);
  S = await state('#op-cs');
  ok('окно колонки «Сегодня»: правило «направление» — его список (1) после перерисовки наш', good(S) && S.n === 1, S);
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(300);

  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
