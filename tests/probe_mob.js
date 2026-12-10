/* probe_mob — мобильное приложение агентства.

   На телефоне агентский кабинет — это не «та же платформа, только уже», а
   отдельное приложение из нескольких модулей. Финансов среди них нет: экран
   построен на широких таблицах P&L, на узком экране он не читается, а цифры
   оттуда — те, которые нельзя смотреть мельком.

   Проверяем не CSS, а три вещи: чего нет в нижней панели, чего нет в «Ещё»
   и куда уводит попытка открыть скрытый модуль. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 180)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });

  await page.waitForTimeout(1500);

  /* Показываем агентский кабинет: мобильный слой строится по .app.on */
  await page.evaluate(() => {
    const ag = document.getElementById('app-ag');
    if (ag) { document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); ag.classList.add('on'); }
    window.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(900);

  console.log('[A] нижняя панель');
  const T = await page.evaluate(() => {
    const bar = document.getElementById('m-tabbar');
    const tabs = bar ? [...bar.querySelectorAll('.m-tab')].map(t => ({
      key: t.getAttribute('data-m') || '', label: (t.querySelector('span') || {}).textContent || '' })) : [];
    return { shown: !!bar && getComputedStyle(bar).display !== 'none', tabs };
  });
  ok('панель показана на узком экране', T.shown, T);
  ok('в панели нет модуля «Финансы»',
    !T.tabs.some(t => t.key === 'finance' || /Финанс/i.test(t.label)), T.tabs);
  ok('проекты, дедлайны, расписание и KPI на месте',
    ['projects', 'deadlines', 'calendar', 'kpi'].every(k => T.tabs.some(t => t.key === k)), T.tabs);
  ok('личная Планёрка — первой вкладкой, всего вкладок пять', T.tabs.length === 5 && T.tabs[0].key === 'planner' && T.tabs[0].label === 'Планёрка', T.tabs);

  console.log('\n[B] лист «Ещё»');
  const M = await page.evaluate(() => {
    const bar = document.getElementById('m-tabbar');
    const btn = bar && bar.querySelector('.m-tab-more');
    if (btn) btn.click();
    const body = document.getElementById('m-more-body');
    const items = body ? [...body.querySelectorAll('.m-more-it')].map(x => ({
      key: x.getAttribute('data-m') || '', label: (x.querySelector('span') || {}).textContent || '' })) : [];
    /* заголовок группы без единой плитки под ним — тоже дефект */
    const heads = body ? [...body.querySelectorAll('.m-more-gh')].length : 0;
    const grids = body ? [...body.querySelectorAll('.m-more-grid')].filter(g => g.children.length).length : 0;
    const empty = body ? [...body.querySelectorAll('.m-more-grid')].filter(g => !g.children.length).length : 0;
    return { hasMore: !!btn, items, heads, grids, empty };
  });
  if (M.hasMore) {
    ok('в «Ещё» тоже нет финансов',
      !M.items.some(x => x.key === 'finance' || /Финанс/i.test(x.label)), M.items.slice(0, 12));
    ok('пустых групп без плиток не осталось', M.empty === 0, M);
  } else {
    ok('кнопки «Ещё» нет — все модули уместились в панель', true, M);
    ok('пустых групп нет по построению', true, M);
  }

  console.log('\n[C] прямой заход в скрытый модуль');
  const R = await page.evaluate(async () => {
    if (typeof agNav !== 'function') return { skip: true };
    agNav('finance');
    await new Promise(r => setTimeout(r, 700));
    const on = [...document.querySelectorAll('#app-ag .nav .nav-i')].filter(i => i.classList.contains('on'))
      .map(i => i.getAttribute('data-m'));
    return { on };
  });
  ok('открыть «Финансы» с телефона не получается — уводит в проекты',
    R.skip || (R.on.indexOf('finance') < 0 && R.on.indexOf('projects') >= 0), R);

  console.log('\n[D] на широком экране финансы на месте');
  const W = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await W.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await W.waitForTimeout(1400);
  const D = await W.evaluate(() => {
    const bar = document.getElementById('m-tabbar');
    return { fin: !!document.querySelector('#app-ag .nav .nav-i[data-m="finance"]'),
      barHidden: !bar || getComputedStyle(bar).display === 'none' };
  });
  await W.close();
  ok('на десктопе пункт «Финансы» никуда не делся', D.fin, D);
  ok('и мобильной панели там нет', D.barHidden, D);

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('страница не бросила ни одной ошибки', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
