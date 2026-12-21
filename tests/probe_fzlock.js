/* probe_fzlock — в замороженном агентстве ничего нельзя делать, кроме как написать в поддержку.

   Настоящий запрет — в базе (tests/db/test_tariffs_agency_frozen.sql); здесь — что кабинет это показывает и не даёт
   нажать ничего, кроме «Написать в поддержку» и «Выйти». Подменяется только дверь наружу: клиент Supabase (window.SB)
   и открытие Telegram (_agSupportOpen).

   На бумаге:
   владелец агентства DeTroyd Smart, status = 'suspended' → экран «Кабинет заморожен» с названием агентства, фокус на
   «Написать в поддержку»; кнопка «+ Задача» в шапке кабинета закрыта экраном (сверху — экран), сам кабинет inert;
   «Написать в поддержку» → один вызов поддержки; «Выйти» → экран убран, вызван выход;
   status = 'active' → экрана нет; владелец платформы → экрана нет;
   заморозили, пока человек в кабинете: база ответила agency_frozen → подсказка «Кабинет заморожен — напишите в поддержку»
   и тот же экран; agGateWrite() в замороженном → false и экран. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyName: 'DeTroyd Smart', agencyStatus: 'suspended' };
    window.tMe = () => window.__me;
    window.__sup = 0; window._agSupportOpen = () => { window.__sup++; };
    window.__out = 0; window.logout = () => { window.__out++; };
    window.__toasts = []; const t0 = window.toast; window.__t0 = t0;
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app-ag').classList.add('on');
  });
  const state = () => page.evaluate(() => {
    const el = document.getElementById('fz-lock'), btn = document.querySelector('#app-ag .topbar2 button, #app-ag button');
    let covered = null; if (btn) { const r = btn.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); covered = !!(top && top.closest('#fz-lock')); }
    return { on: !!el, title: el ? el.querySelector('.fz-t').textContent : '', text: el ? el.querySelector('.fz-d').textContent : '',
      focus: document.activeElement ? document.activeElement.textContent : '', inert: document.getElementById('app-ag').hasAttribute('inert'), covered,
      toast: document.getElementById('toast-msg').textContent };
  });

  console.log('[З] замороженное агентство');
  await page.evaluate(() => fzSync());
  let S = await state();
  ok('экран «Кабинет заморожен» с названием «DeTroyd Smart», фокус на «Написать в поддержку»',
    S.on && S.title === 'Кабинет заморожен' && /«DeTroyd Smart»/.test(S.text) && S.focus === 'Написать в поддержку', S);
  ok('кабинет закрыт: кнопка кабинета под экраном, сам кабинет недоступен с клавиатуры (inert)', S.covered === true && S.inert, S);
  await page.click('#fz-lock .fz-go');
  ok('«Написать в поддержку» — один вызов поддержки', (await page.evaluate(() => __sup)) === 1);
  await page.click('#fz-lock .btn-ghost'); await page.waitForTimeout(100);
  S = await state();
  ok('«Выйти» — экран убран, кабинет снова доступен, вызван выход', !S.on && !S.inert && (await page.evaluate(() => __out)) === 1, S);

  console.log('\n[Р] работающее агентство и владелец платформы');
  await page.evaluate(() => { __me.agencyStatus = 'active'; fzSync(); });
  ok('status active — экрана нет', !(await state()).on);
  await page.evaluate(() => { window.__me = { id: 'u0', role: 'superadmin', agencyStatus: 'suspended' }; fzSync(); });
  ok('владелец платформы — экрана нет', !(await state()).on);

  console.log('\n[Б] заморозили, пока человек в кабинете');
  await page.evaluate(() => { window.__me = { id: 'u1', role: 'agency_owner', agencyName: 'DeTroyd Smart', agencyStatus: 'active' }; fzSync(); toast('Ошибка: agency_frozen'); });
  S = await state();
  ok('база ответила agency_frozen — подсказка «Кабинет заморожен — напишите в поддержку» и экран заморозки',
    S.on && S.toast === 'Кабинет заморожен — напишите в поддержку', S);
  await page.evaluate(() => fzOut());
  await page.evaluate(() => { __me.agencyStatus = 'suspended'; });
  const g = await page.evaluate(() => agGateWrite());
  ok('agGateWrite() в замороженном — false и экран заморозки', g === false && (await state()).on);
  await page.evaluate(() => toast('Сохранено'));
  await page.waitForTimeout(500);   /* у подсказки плавные переходы, в том числе слоя */
  ok('подсказка — над экраном заморозки', await page.evaluate(() => +getComputedStyle(document.getElementById('toast')).zIndex > +getComputedStyle(document.getElementById('fz-lock')).zIndex));
  ok('обычные подсказки не меняются', (await state()).toast === 'Сохранено');

  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
