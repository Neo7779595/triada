/* probe_mvmodal — окна Планёрки (колонка доски, задача) появляются, меняются и закрываются плавно.

   Было: окно возникало рывком и исчезало мгновенно, а каждое нажатие внутри перерисовывало окно целиком — переключатели
   и галочки «прыгали» без перехода, поле с курсором заменялось новым.
   База — память (op_fake), вошёл владелец Нур-Ислам (u1). Подменяется только дверь наружу.

   На бумаге:
   открыли «Сегодня» (c2) — у окна идёт появление (анимация mvIn);
   галочка «Есть срок» и вкладка «Лимит» — тот же узел окна и тот же узел галочки (не пересозданы), галочка отмечена;
   окно задачи: в поле названия набрали «Сторис», перерисовка — поле то же, курсор в нём, текст «Сторис»;
   закрыли — сразу: окно закрыто и убрано (#ov-pd2 без on и без окна), фокус вернулся, а гаснет его копия в теневом
   слое — непрозрачность 1 → 0 за 180 мс, в том же оформлении, нажать в ней нельзя; через 600 мс копии нет;
   закрыли и тут же открыли другое — в #ov-pd2 одно окно, новое;
   закрытие укладывается в 30 мс (без затухания было 8–15 мс): стили копии собраны заранее, пока окно открыто;
   pd2Open поверх открытого — смена содержимого (mv-swap), а не новый «выезд»;
   в окне iframe (просмотрщик) — без копии; слабое устройство (fx-lite) — без копии;
   человек попросил меньше движения (prefers-reduced-motion) — закрытие без гаснущей копии. */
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

  console.log('[О] окно колонки');
  await page.evaluate(() => { document.querySelector('#content-ag .op-lane[data-cid="c2"] .op-lh-m')?.focus(); opCsOpen('c2', 'auto'); });
  const anim = await page.evaluate(() => { const m = document.querySelector('#ov-pd2 .modal'); return m ? m.getAnimations().map(a => a.animationName || '') : null; });
  ok('открыли «Сегодня» — окно появляется (mvIn)', Array.isArray(anim) && anim.includes('mvIn'), anim);
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.__m0 = document.getElementById('op-cs'); window.__g0 = document.getElementById('op-cs-g-due'); });
  await page.click('#op-cs-g-due'); await page.click('#op-cs .op-cs-tab:has-text("Лимит")'); await page.waitForTimeout(100);
  const K = await page.evaluate(() => ({ same: document.getElementById('op-cs') === __m0, gate: document.getElementById('op-cs-g-due') === __g0,
    on: document.getElementById('op-cs-g-due').getAttribute('aria-checked') }));
  ok('галочка и вкладка — тот же узел окна и галочки (не пересозданы), галочка отмечена', K.same && K.gate && K.on === 'true', K);

  console.log('\n[З] закрытие');
  await page.evaluate(() => pd2Close());
  const Z0 = await page.evaluate(() => ({ on: document.getElementById('ov-pd2').classList.contains('on'), modal: !!document.querySelector('#ov-pd2 .modal'),
    cs: !!document.getElementById('op-cs'), focus: !!document.activeElement.closest('.op-lane[data-cid="c2"]') }));
  ok('сразу после закрытия окно закрыто и убрано (кода оно больше не видно), фокус вернулся на ⋯ колонки', !Z0.on && !Z0.modal && !Z0.cs && Z0.focus, Z0);
  /* время кадра в общем прогоне плавает — проверяем не долю непрозрачности в миг, а что затухание идёт: 1 → 0 за 180 мс */
  const G = await page.evaluate(() => { const g = document.querySelector('.mv-ghost'), m = g && g.shadowRoot && g.shadowRoot.querySelector('.modal');
    const a = m ? m.getAnimations().find(x => x.effect && x.effect.getKeyframes().some(k => k.opacity === '0' || k.opacity === 0)) : null;
    return { fade: !!a && a.playState !== 'idle', dur: a ? a.effect.getTiming().duration : null, inert: !!g && g.inert, hidden: !!g && g.getAttribute('aria-hidden') === 'true',
      styled: m ? getComputedStyle(m).borderTopStyle !== 'none' && getComputedStyle(m).backgroundColor !== 'rgba(0, 0, 0, 0)' : false }; });
  ok('гаснет копия окна (непрозрачность 1 → 0 за 180 мс), в своём оформлении, нажать в ней нельзя', G.fade && G.dur === 180 && G.inert && G.hidden && G.styled, G);
  await page.waitForTimeout(600);
  ok('через 600 мс копии нет', await page.evaluate(() => !document.querySelector('.mv-ghost')));

  console.log('\n[Ж] закрыли и сразу открыли другое');
  await page.evaluate(() => { opCsOpen('c1', 'wip'); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { pd2Close(); opCsOpen('c3', 'wip'); });
  const J = await page.evaluate(() => ({ title: document.querySelector('#ov-pd2 .pl-set-h h3')?.textContent, n: document.querySelectorAll('#ov-pd2 .modal').length,
    on: document.getElementById('ov-pd2').classList.contains('on') }));
  ok('в окне одно окно — новое «Колонка «В работе»»', J.title === 'Колонка «В работе»' && J.n === 1 && J.on, J);
  const top = await page.evaluate(() => { const r = document.querySelector('#ov-pd2 .modal').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + 30);
    return !!(e && e.closest('#ov-pd2')); });
  ok('новое окно — поверх гаснущей копии прежнего', top === true);
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(400);

  console.log('\n[Б] быстрое закрытие, смена содержимого, просмотрщик, слабое устройство');
  await page.evaluate(() => opTwOpen('t5')); await page.waitForTimeout(900);
  const ms = await page.evaluate(() => { const t0 = performance.now(); pd2Close(); return Math.round(performance.now() - t0); });
  ok('закрытие окна задачи — не дольше 30 мс', ms <= 30, ms);
  await page.waitForTimeout(400);
  await page.evaluate(() => { opCsOpen('c1', 'wip'); }); await page.waitForTimeout(400);
  const sw = await page.evaluate(() => { pd2Open('<div class="modal" id="mv-probe-2"><h3>Второе</h3></div>'); return document.getElementById('mv-probe-2').classList.contains('mv-swap'); });
  ok('pd2Open поверх открытого — смена содержимого (mv-swap)', sw === true);
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(400);
  await page.evaluate(() => pd2Open('<div class="modal"><iframe src="about:blank"></iframe></div>')); await page.waitForTimeout(800);
  ok('в окне просмотрщик (iframe) — закрытие без копии', await page.evaluate(() => { pd2Close(); return !document.querySelector('.mv-ghost'); }));
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.documentElement.classList.add('fx-lite', 'fx-still'); opCsOpen('c2', 'wip'); }); await page.waitForTimeout(800);
  ok('слабое устройство (fx-lite) — закрытие без копии', await page.evaluate(() => { pd2Close(); const r = !document.querySelector('.mv-ghost'); document.documentElement.classList.remove('fx-lite', 'fx-still'); return r; }));
  await page.waitForTimeout(300);

  console.log('\n[Т] окно задачи: поле с курсором переживает перерисовку');
  await page.evaluate(() => opTwOpen('t5')); await page.waitForTimeout(400);
  const fld = await page.evaluate(() => { const i = document.querySelector('#op-tw input[type="text"], #op-tw textarea, #op-tw input:not([type])'); if (!i) return null; i.id = i.id || 'mv-probe-fld'; return '#' + i.id; });
  await page.evaluate(s => { window.__f0 = document.querySelector(s); }, fld);
  await page.focus(fld); await page.keyboard.press('Control+A'); await page.keyboard.type('Сторис');
  await page.evaluate(() => opTwPaint()); await page.waitForTimeout(50);
  const T = await page.evaluate(s => { const i = document.querySelector(s); return { same: i === __f0, focus: document.activeElement === __f0, v: __f0.value }; }, fld);
  ok('поле то же, курсор в нём, текст «Сторис»', T.same && T.focus && T.v === 'Сторис', T);
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(400);

  console.log('\n[М] меньше движения');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => opCsOpen('c2', 'wip')); await page.waitForTimeout(100);
  await page.evaluate(() => pd2Close());
  ok('prefers-reduced-motion — окно закрыто сразу, гаснущей копии нет', await page.evaluate(() => !document.querySelector('#ov-pd2 .modal') && !document.querySelector('.mv-ghost')));

  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
