/* probe_hkcl — горячие клавиши агентства не заходят в клиентский кабинет.

   Шпаргалка по «?» собиралась одинаково во всех кабинетах. В клиентском она
   перечисляла проекты агентства поимённо — «TRIA SMART CORP», «Artel» — и
   действия, которых у клиента нет и о которых ему знать незачем: «Новый
   проект», «Новая задача», «Центр уведомлений», «Перейти к проекту».
   Клиент видел внутреннюю кухню агентства в окне, которое сам же и открыл
   случайным нажатием.

   Проверяем три вещи:

   Первое — в кабинете агентства всё осталось как было: «?» открывает
   шпаргалку, в ней есть проекты и агентские действия.

   Второе — в клиентском кабинете шпаргалка не открывается ни клавишей, ни
   прямым вызовом, палитра перехода молчит, центр уведомлений не всплывает,
   и ни одно название проекта агентства в разметку не попадает.

   Третье — то, что клиенту принадлежит, работает: цифры переключают его
   собственные разделы, «назад» ходит по его же истории. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* Кабинет поднимаем руками: сеть в пробе недоступна, а горячим клавишам
   нужен только видимый кабинет и список проектов. */
const SETUP = (cab) => {
  window.__me = { id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me; window.ME = window.__me;
  window.__toasts = []; window.toast = t => { window.__toasts.push(String(t)); };
  window.LIVE = false; window.SB = null;
  /* PROJECTS объявлен через let в самом файле — присвоение в window его не
     подменяет, поэтому правим содержимое того же массива. */
  PROJECTS.length = 0;
  PROJECTS.push(
    { id: 'p1', name: 'TRIA SMART CORP', logo: 'T', status: 'active' },
    { id: 'p2', name: 'Artel', logo: 'A', status: 'active' });
  try { localStorage.removeItem('hk_pkeys_AG'); } catch (e) {}
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById(cab === 'cl' ? 'app-cl' : 'app-ag').classList.add('on');
  if (typeof hkReset === 'function') hkReset();
  if (typeof hkSyncKeys === 'function') hkSyncKeys();
};

const SNAP = () => {
  const h = document.getElementById('hk-help');
  const g = document.getElementById('hk-go');
  const n = document.getElementById('ntf-panel');
  const текст = (h && h.classList.contains('on')) ? h.textContent.replace(/\s+/g, ' ') : '';
  return {
    шпаргалка: !!(h && h.classList.contains('on')),
    палитра: !!(g && g.classList.contains('on')),
    уведомления: !!(n && n.classList.contains('on')),
    текст,
    проектыВТексте: ['TRIA SMART CORP', 'Artel'].filter(x => текст.indexOf(x) >= 0),
    тосты: (window.__toasts || []).slice(),
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(s => { window.__SNAP = eval('(' + s + ')'); }, SNAP.toString());
  /* Слушатель на window срабатывает последним — по нему видно, съел ли слой
     горячих клавиш нажатие. В чужом кабинете он не имеет права его есть:
     клавиша принадлежит странице, а не нам. */
  await page.evaluate(() => { window.__dp = null;
    window.addEventListener('keydown', e => { if (e.key === '?') window.__dp = e.defaultPrevented; }); });
  const snap = () => page.evaluate(() => window.__SNAP());
  const open = async (cab) => { await page.evaluate(SETUP, cab); await page.waitForTimeout(200); };
  /* Клавишу шлём настоящим нажатием: важно, что её ловит боевой обработчик. */
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(220); };

  console.log('[A] в агентстве всё как было');
  await open('ag');
  await key('Shift+Slash');
  const A = await snap();
  ok('шпаргалка открылась по «?»', A.шпаргалка === true, A);
  ok('в ней перечислены проекты агентства', A.проектыВТексте.length === 2, A.проектыВТексте);
  ok('и агентские действия на месте',
    /Новый проект/.test(A.текст) && /Центр уведомлений/.test(A.текст), A.текст.slice(0, 200));
  const Adp = await page.evaluate(() => window.__dp);
  ok('здесь нажатие «?» слой клавиш забирает себе', Adp === true, Adp);
  await key('Escape');
  const A2 = await snap();
  ok('Esc её закрывает', A2.шпаргалка === false, A2);

  console.log('\n[B] в клиентском кабинете шпаргалки нет');
  await open('cl');
  await key('Shift+Slash');
  const B = await snap();
  ok('«?» ничего не открывает', B.шпаргалка === false, B);
  ok('и ни одного проекта агентства в разметке нет', B.проектыВТексте.length === 0, B.проектыВТексте);
  const Bdp = await page.evaluate(() => window.__dp);
  ok('и само нажатие остаётся странице, а не съедается', Bdp === false, Bdp);
  /* Вторая линия: прямой вызов должен упереться в ту же проверку. */
  const B2 = await page.evaluate(() => { hkHelpToggle(); const h = document.getElementById('hk-help');
    return { открыта: !!(h && h.classList.contains('on')),
      разметка: h ? h.textContent.replace(/\s+/g, ' ').slice(0, 120) : '' }; });
  ok('и прямой вызов шпаргалки тоже ничего не собирает',
    B2.открыта === false && !/TRIA SMART CORP/.test(B2.разметка), B2);

  console.log('\n[C] агентские действия молчат, а не подсказывают');
  await open('cl');
  await key('g');
  const C = await snap();
  ok('палитра перехода к проектам не открылась', C.палитра === false, C);
  await key('n'); await key('p');
  const C2 = await snap();
  ok('и ни один ответ не рассказал про кабинет агентства',
    !C2.тосты.some(t => /агентств/i.test(t)), C2.тосты);
  await key('a');
  const C3 = await snap();
  ok('центр уведомлений агентства не всплыл', C3.уведомления === false, C3);

  console.log('\n[D] своё у клиента работает');
  await open('cl');
  const D = await page.evaluate(() => {
    const было = [...document.querySelectorAll('#app-cl .nav-i')].map(n => (n.dataset.cm || ''));
    window.__nav = []; const orig = window.clNav;
    window.clNav = function (m) { window.__nav.push(m); return orig ? orig.apply(this, arguments) : undefined; };
    return { разделов: было.length, первые: было.slice(0, 3) };
  });
  ok('у клиента есть свои разделы', D.разделов >= 2, D);
  await key('2');
  const D2 = await page.evaluate(() => ({ клики: window.__nav.slice(), }));
  ok('цифра переключает раздел клиента, а не молчит', D2.клики.length >= 1, D2);

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
