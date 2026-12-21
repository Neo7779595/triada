/* probe_twclip — окно задачи Планёрки на ноутбуке: ничего не обрезается.

   Та же подмена базы, что у доски (op_fake.js). Экран 1666×820 — как у владельца на скриншоте.
   Два входа в одну форму: «Новая задача» с доски (+) и «+ Задача» в окне часов (форма встаёт справа от недели —
   правая колонка здесь ещё уже, именно тут владелец увидел «Без приор…» и обрезанные часы).
   Посчитано на бумаге:
     на доске внутри правой колонки 370 px; даже с обычной полосой прокрутки (~11 px) остаётся 359 px,
       а пара «Без приоритета» (~172 px) + «Inbox» (~100 px) или «Не повторять» + «Не указана» (~315 px с зазором) влезает —
       пары остаются парами; в окне часов колонка уже, и там поля встают по одному в ряд, подпись видна целиком;
     часы открываются у поля «Время» в правой колонке; в окне часов форма стоит в панели с transform, а окно
       режет всё за своей рамкой, — значит, часы должны лечь так, чтобы их не срезало: все углы и все кнопки видны. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1666, height: 820 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(300);

  const check = async (tag, modalSel) => {
  console.log(tag + ' [П] подписи в списках правой колонки');
  const sel = await page.evaluate(() => ['op-tw-pri', 'op-tw-col', 'op-tw-rec', 'op-tw-diff'].map(id => {
    const s = document.getElementById(id), btn = s && s.__btn, l = btn && btn.querySelector('.ddx-lbl');
    return { id, text: l ? l.textContent : null, cut: l ? l.scrollWidth > l.clientWidth + 1 : null };
  }));
  ok(tag + ': «Без приоритета», «Inbox», «Не повторять», «Не указана» видны целиком, без «…»',
    sel.length === 4 && sel.every(x => x.text && x.cut === false), sel);

  console.log(tag + ' [Ч] часы у поля «Время»');
  await page.click('#tpw-op-tw-time .dp-trigger');
  await page.waitForTimeout(400);
  const T = await page.evaluate((MSEL) => {
    const pop = document.querySelector('.tp-pop'), m = document.querySelector(MSEL);
    if (!pop || !m) return null;
    const r = pop.getBoundingClientRect(), M = m.getBoundingClientRect();
    /* целиком на экране и не срезана рамкой: в каждом углу всплывашки (на 4 px внутрь) — она сама */
    const corners = [[r.left + 4, r.top + 4], [r.right - 4, r.top + 4], [r.left + 4, r.bottom - 4], [r.right - 4, r.bottom - 4]];
    const inside = r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
      && corners.every(([x, y]) => { const h = document.elementFromPoint(x, y); return !!h && pop.contains(h); });
    /* видно ли, а не только где лежит: в каждой кнопке часов под её серединой — она сама */
    const seen = Array.from(pop.querySelectorAll('button,input')).filter(e => {
      const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, hit = document.elementFromPoint(x, y);
      return !(hit && (hit === e || e.contains(hit)));
    }).map(e => e.textContent.trim() || e.getAttribute('aria-label') || e.className);
    return { inside, hidden: seen, pop: [r.left, r.top, r.right, r.bottom].map(Math.round), modal: [M.left, M.top, M.right, M.bottom].map(Math.round) };
  }, modalSel);
  ok(tag + ': часы целиком на экране, рамка окна их не срезает', T && T.inside, T);
  ok(tag + ': видны все кнопки часов: стрелки, быстрый выбор, «Сбросить» и «Сохранить»', T && T.hidden.length === 0, T && T.hidden);
  await page.click('.tp-pop .tp-preset:has-text("15:00")');
  await page.waitForTimeout(200);
  const tv = await page.evaluate(() => ({ v: (document.getElementById('op-tw-time') || {}).value, open: !!document.querySelector('.tp-pop') }));
  ok(tag + ': выбор «15:00» ставит время и закрывает часы', tv.v === '15:00' && !tv.open, tv);

  };
  await page.click('.op-add');
  await page.waitForSelector('#op-tw .op-tw-side');
  await page.waitForTimeout(700);
  await check('доска', '#op-tw');
  console.log('доска [Р] пары полей с обычной полосой прокрутки (Windows, ~11 px)');
  const pairs = await page.evaluate(() => { const side = document.querySelector('#op-tw .op-tw-side'); side.style.paddingRight = 'calc(28px + 11px)';
    const top = id => { const s = document.getElementById(id); const f = s && s.closest('.op-tw-f'); return f ? Math.round(f.getBoundingClientRect().top) : null; };
    const r = { pri: top('op-tw-pri'), col: top('op-tw-col'), rec: top('op-tw-rec'), diff: top('op-tw-diff') };
    const cut = ['op-tw-pri', 'op-tw-rec'].some(id => { const l = document.getElementById(id).__btn.querySelector('.ddx-lbl'); return l.scrollWidth > l.clientWidth + 1; });
    side.style.paddingRight = ''; return Object.assign(r, { cut }); });
  ok('доска: «Приоритет | Колонка» и «Повтор | Сложность» остаются парами, подписи целиком', pairs.pri === pairs.col && pairs.rec === pairs.diff && !pairs.cut, pairs);
  await page.evaluate(() => opTwClose()); await page.waitForTimeout(500);
  await page.evaluate(() => agClockModal()); await page.waitForTimeout(900);
  await page.evaluate(() => clk3Mk('task')); await page.waitForSelector('.clk3-mk .op-tw-side'); await page.waitForTimeout(700);
  await check('окно часов', '#ov-pd2 .modal.clk3');
  console.log('[Ф] длинное имя файла в окне часов');
  const F = await page.evaluate(() => {
    OP.tw.atts.push({ type: 'file', path: 'x/doc.pdf', name: 'Performance и SMM для малого бизнеса SOSTAC и инструменты.pdf' }); opTwPaint();
    const b = document.querySelector('.op-tw-att .op-tw-file'); if (!b) return null;
    const cs = getComputedStyle(b), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
    return { lines: Math.round(b.getBoundingClientRect().height / lh), align: cs.textAlign, cut: b.scrollWidth > b.clientWidth, title: b.title };
  });
  ok('имя файла — одной строкой, от левого края, хвост «…», целиком — в подсказке', F && F.lines === 1 && /^(left|start)$/.test(F.align) && F.cut && F.title.indexOf('Performance и SMM для малого бизнеса SOSTAC и инструменты.pdf') >= 0, F);

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
