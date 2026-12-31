/* probe_mob — нижняя панель телефона в кабинете агентства.

   С 24.12.2026 на телефоне доступны все разделы, как на компьютере (решение владельца): внизу «Сегодня», Задачи, Проекты
   и Календарь, остальные — в «Ещё», каждому по его правам. Раньше на телефоне было только пять разделов, без Финансов.
   Сам экран «Сегодня», доска и окно задачи — probe_mbday. */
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
    window.tMe = () => ({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } }); window.ME = window.tMe();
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
  ok('внизу Сегодня, Задачи, Проекты, Календарь и Ещё', T.tabs.map(t => t.label).join() === 'Сегодня,Задачи,Проекты,Календарь,Ещё', T.tabs);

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
  ok('в «Ещё» все остальные 13 разделов: вместе с нижней панелью доступны все 16',
    M.items.map(x => x.key).sort().join() === 'calc,content,cycles,deadlines,finance,integrations,kb,kpi,leaderboard,monitoring,overview,team,tools', M.items);

  /* с настоящим фото: оно лежит слоем поверх буквы и без привязки к кружку растягивалось на всё меню */
  const F = await page.evaluate(async () => {
    const o = window.tMe; mMoreToggle(false);
    window.tMe = () => Object.assign({}, o(), { avatar_url: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="teal"/></svg>') });
    document.querySelector('.m-tab-more').click(); await new Promise(r => setTimeout(r, 500));
    const i = document.querySelector('.mb-me i img').getBoundingClientRect(), c = document.querySelector('.mb-me i').getBoundingClientRect();
    window.tMe = o; mMoreToggle(false); return [i.width, i.height, i.left - c.left, i.top - c.top].map(Math.round).join(); });
  ok('своё фото в «Ещё» — в кружке 46×46, а не на весь экран', F === '46,46,0,0', F);

  console.log('\n[C] Финансы на телефоне');
  const R = await page.evaluate(async () => {
    if (typeof agNav !== 'function') return { skip: true };
    mMoreToggle(false); agNav('finance');
    await new Promise(r => setTimeout(r, 700));
    const on = [...document.querySelectorAll('#app-ag .nav .nav-i')].filter(i => i.classList.contains('on'))
      .map(i => i.getAttribute('data-m'));
    return { on, head: document.getElementById('m-head-ag').textContent };
  });
  ok('«Финансы» открываются и остаются открытыми, в шапке — название раздела', R.on.join() === 'finance' && R.head === 'Финансы', R);
  const N = await page.evaluate(async () => { const o = window.agCanViewRaw; window.agCanViewRaw = m => m !== 'finance' && o(m); window.dispatchEvent(new Event('resize')); document.querySelector('.m-tab-more').click(); await new Promise(r => setTimeout(r, 200)); const l = [...document.querySelectorAll('.m-more-it')].map(x => x.dataset.m); window.agCanViewRaw = o; mMoreToggle(false); return l; });
  ok('у кого нет доступа к финансам — плитки «Финансы» нет', N.length === 12 && N.indexOf('finance') < 0, N);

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
