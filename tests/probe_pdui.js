/* probe_pdui — «Шапка проекта»: две колонки, переворот оси, правило на должность.

   Панель была четырьмя списками подряд: шестнадцать строк по три кнопки в
   каждой, а под ними список людей. Окно прокручивалось вчетверо длиннее
   экрана, а на вопрос «кому закрыты Стратегии» ответа в нём не было вовсе —
   приходилось раскрывать каждого человека по очереди и складывать в уме.

   Теперь слева опись, справа деталь, а переключатель переворачивает ось.
   Проверяем то, ради чего это делалось, и то, что при этом нельзя сломать:

   Первое — обе стороны отвечают на свои вопросы: «кто видит этот раздел» и
   «что видит этот человек», и отвечают одно и то же.

   Второе — правило пишется на должность, а не на человека. Иначе новый
   сотрудник приходит в проект с полным доступом, хотя его роли всё закрыли.

   Третье — личное исключение сильнее правила и помечено как исключение.

   Четвёртое — права. Настраивает владелец и директор; закрыть всё до
   единой вкладки нельзя; закрытый раздел не открывается и по прямой ссылке.

   И отдельно — значок с размером в разметке. Одна не доехавшая строка CSS
   когда-то превратила список сотрудников в один шеврон во весь экран. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const TEAM5 = [
  { _id: 't1', name: 'nurislam', role: 'Сотрудник', color: '#8A8FFF', avatar: null, is_pm: false, is_director: false },
  { _id: 't2', name: 'Мираншах', role: 'Менеджер', color: '#37E6C8',
    avatar: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    is_pm: true, is_director: false },
  { _id: 't3', name: 'DTR HUNTER', role: 'Менеджер', color: '#F0785C', avatar: null, is_pm: true, is_director: false },
  { _id: 't4', name: 'Шеф', role: 'Сотрудник', color: '#E3B567', avatar: null, is_pm: false, is_director: false },
  { _id: 't5', name: 'Декоратор', role: 'Директор', color: '#43D88C', avatar: null, is_pm: false, is_director: true },
];

const SETUP = async (o) => {
  window.__me = Object.assign({ id: 'u1', full_name: 'detroyd', role: 'agency_owner',
    agency_id: 'AG', is_director: false, is_pm: false, color: '#37E6C8' }, o.me || {});
  window.tMe = () => window.__me; window.ME = window.__me;
  window.__toast = ''; window.toast = t => { window.__toast = String(t); };
  window.LIVE = false; window.SB = null;
  window.agCanEditProject = () => o.canEdit !== false;
  window.agCanDocs = () => true; window._pdGoogleOn = true;
  window.giEnsureStatus = async () => ({ status: 'inactive' });
  window.ctBadge = () => ''; window.tLoadProjectWork = null;
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  TEAM = JSON.parse(JSON.stringify(o.team));
  PROJECTS = [{ id: 'p1', name: 'APOLO COFFEE', logo: 'A', logoUrl: null, cat: 'IT', svc: 'SMM', pct: 0,
    stages: '0 / 3', status: 'active', mrr: 0, cost: 0, tg_chat_id: null, contacts: null,
    _stages: [], _tasks: [], _reports: [], _team: TEAM, ui: o.ui || null }];
  if (typeof pd2Close === 'function') pd2Close();
  openProject(0);
  await new Promise(r => setTimeout(r, 200));
  if (o.open !== false) pdUiOpen();
};

const SNAP = () => {
  const m = document.querySelector('#ov-pd2 .modal.pdu2-modal');
  if (!m) return { нет: true };
  const box = e => { const b = e.getBoundingClientRect();
    return { l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; };
  const left = m.querySelector('.pdu2-left'), right = m.querySelector('#pdu2-right');
  const items = [...m.querySelectorAll('.pdu2-ls .pdu2-li')];
  return {
    ось: [...m.querySelectorAll('.pdu2-axis button')].map(b => b.getAttribute('data-a') + (b.classList.contains('on') ? '*' : '')),
    слева: items.map(b => (b.querySelector('.l') || {}).textContent),
    выбран: (() => { const e = m.querySelector('.pdu2-ls .pdu2-li.on'); return e ? (e.getAttribute('data-k') || e.getAttribute('data-uid')) : null; })(),
    отмечено: [...m.querySelectorAll('.pdu2-li.pick')].map(b => b.getAttribute('data-k')),
    стопки: items.map(b => [...b.querySelectorAll('.pdu2-stack .pdu2-face')].length),
    ярлыки: items.map(b => (b.querySelector('.tag') || { textContent: '' }).textContent.trim()),
    ручек: m.querySelectorAll('.pdu2-grip').length,
    фото: m.querySelectorAll('.pdu2-face img').length,
    заголовок: (m.querySelector('.pdu2-rh b') || {}).textContent,
    подзаголовок: (m.querySelector('.pdu2-rh span') || {}).textContent,
    полосы: [...m.querySelectorAll('.pdu2-band')].map(b => ({
      имя: (b.querySelector('.nm') || {}).textContent,
      статус: (b.querySelector('.st') || {}).textContent,
      вкл: b.querySelector('.pdu2-sw').classList.contains('on'),
      микс: b.querySelector('.pdu2-sw').classList.contains('mix') })),
    люди: [...m.querySelectorAll('.pdu2-pr')].map(r => ({
      имя: (r.querySelector('.nm') || {}).textContent,
      статус: (r.querySelector('.st') || {}).textContent,
      вкл: r.querySelector('.pdu2-sw').classList.contains('on') })),
    предпросмотр: (() => { const pv = m.querySelector('.pdu2-pv'); if (!pv) return null;
      return [...pv.querySelectorAll('.pdu2-tab,.pdu2-chip')].map(e => ({
        л: e.textContent.trim(), призрак: e.classList.contains('ghost') })); })(),
    сводка: (m.querySelector('.pdu2-foot') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(),
    массово: !!m.querySelector('.pdu2-bulk'),
    двеКолонки: (left && right) ? (box(left).r <= box(right).l + 1) : false,
    вбок: Math.max(0, m.scrollWidth - m.clientWidth),
    значки: [...m.querySelectorAll('svg')].map(s => Math.round(s.getBoundingClientRect().width)),
    модалка: box(m),
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(s => { window.__SNAP = eval('(' + s + ')'); }, SNAP.toString());
  const snap = () => page.evaluate(() => window.__SNAP());
  const open = async (o) => { await page.evaluate(SETUP, o); await page.waitForTimeout(300); };
  const act = async (fn, arg) => { await page.evaluate(fn, arg); await page.waitForTimeout(240); };
  const ui = () => page.evaluate(() => JSON.parse(JSON.stringify(PROJECTS[0].ui || {})));

  await open({ team: TEAM5 });

  console.log('[A] две колонки вместо четырёх списков подряд');
  const A = await snap();
  ok('окно открылось', !A.нет, A);
  ok('опись слева, деталь справа', A.двеКолонки === true, A);
  ok('ось переключается и начинается с разделов',
    JSON.stringify(A.ось) === JSON.stringify(['sec*', 'ppl']), A.ось);
  ok('в описи вкладки, кнопки панели и кнопки шапки',
    A.слева.indexOf('Этапы') >= 0 && A.слева.indexOf('Документы') >= 0 && A.слева.indexOf('Календарь') >= 0,
    A.слева);
  ok('первый раздел выбран сразу — правая половина не пустует', !!A.выбран, A.выбран);
  ok('ничего не вылезает вбок', A.вбок <= 1, A.вбок);
  ok('порядок можно тянуть: у каждой строки ручка', A.ручек === A.слева.length, [A.ручек, A.слева.length]);

  console.log('\n[B] правило на должность, а не десять нажатий подряд');
  await act(() => pdu2Sel('board'));
  const B0 = await snap();
  ok('справа сказано, кто видит выбранный раздел', /Кто видит «Стратегии»/.test(B0.заголовок || ''), B0.заголовок);
  ok('люди сгруппированы по должностям',
    B0.полосы.length === 2 && /МЕНЕДЖЕРЫ/i.test(B0.полосы[0].имя) && /СОТРУДНИКИ/i.test(B0.полосы[1].имя),
    B0.полосы.map(x => x.имя));
  ok('пока никому ничего не закрыто — обе должности видят раздел',
    B0.полосы.every(x => x.вкл === true), B0.полосы);
  await act(() => pdu2Role('member', false));
  const B = await snap(); const uiB = await ui();
  ok('одно нажатие закрыло раздел всей должности',
    B.полосы[1].вкл === false && B.люди.filter(x => !x.вкл).length === 2, B.полосы);
  /* Если правило не записать, новый сотрудник придёт в проект с полным
     доступом — а его должности всё закрыли неделю назад. */
  ok('и записалось именно правилом должности, а не каждому лично',
    (uiB.roles && uiB.roles.member && uiB.roles.member.hidden.indexOf('board') >= 0) && !uiB.staff,
    uiB);
  ok('менеджеров это не тронуло', B.полосы[0].вкл === true, B.полосы);

  console.log('\n[C] новый сотрудник подпадает под правило сам');
  const NEW = await page.evaluate(() => {
    TEAM.push({ _id: 't9', name: 'Новенький', role: 'Сотрудник', color: '#8A8FFF', avatar: null, is_pm: false, is_director: false });
    return { закрыто: pduiStaffHidden(PROJECTS[0], 't9') };
  });
  ok('ему уже закрыто то же, что и его должности', NEW.закрыто.indexOf('board') >= 0, NEW);
  await page.evaluate(() => { TEAM = TEAM.filter(m => m._id !== 't9'); });

  console.log('\n[D] личное исключение сильнее правила и подписано');
  await act(() => pdu2Person('t1', 'board'));
  const D = await snap(); const uiD = await ui();
  const nurislam = D.люди.filter(x => x.имя === 'nurislam')[0];
  ok('одному из должности можно открыть вопреки правилу', nurislam && nurislam.вкл === true, D.люди);
  ok('и это подписано исключением', /лично/.test((nurislam || {}).статус || ''), nurislam);
  ok('в раскладке это исключение, а не переписанное правило',
    uiD.roles.member.hidden.indexOf('board') >= 0 && uiD.staff.t1.open.indexOf('board') >= 0, uiD);
  ok('у второго сотрудника раздел так и закрыт',
    D.люди.filter(x => /Шеф/.test(x.имя))[0].вкл === false, D.люди);
  ok('должность помечена как «с исключениями»', D.полосы[1].микс === true, D.полосы);
  /* Личное «закрыть» поверх открытого правила — вторая половина того же
     механизма, и ломается она отдельно от первой. */
  await act(() => pdu2Person('t4', 'content'));
  const D2 = await page.evaluate(() => ({
    шеф: pduiStaffHidden(PROJECTS[0], 't4'), нур_ислам: pduiStaffHidden(PROJECTS[0], 't1') }));
  ok('закрыть можно и одному вопреки открытому правилу',
    D2.шеф.indexOf('content') >= 0 && D2.нур_ислам.indexOf('content') < 0, D2);
  /* Переключатель должности должен быть решающим: если он оставляет чужие
     личные исключения, на глаз он «не сработал» у половины людей. */
  await act(() => { pdu2Sel('board'); pdu2Role('member', false); });
  const D3 = await page.evaluate(() => ({
    нур_ислам: pduiStaffHidden(PROJECTS[0], 't1'),
    остаток: (PROJECTS[0].ui.staff && PROJECTS[0].ui.staff.t1) || null }));
  ok('правило должности снимает личное исключение по тому же разделу',
    D3.нур_ислам.indexOf('board') >= 0 && !(D3.остаток && (D3.остаток.open || []).indexOf('board') >= 0), D3);

  console.log('\n[D2] лицо сотрудника — фотографией, если она есть');
  const F0 = await snap();
  ok('фотография показана, а не одна буква', F0.фото >= 1, F0.фото);

  console.log('\n[E] «Применить правило роли» снимает исключения');
  await act(() => pdu2Axis('ppl'));
  await act(() => pdu2Sel('t1'));
  const E0 = await snap();
  ok('ось перевернулась: слева люди', /Что видит nurislam/.test(E0.заголовок || ''), E0.заголовок);
  ok('видно, что правило должности что-то закрывает',
    /правило должности: закрыто/.test(E0.подзаголовок || ''), E0.подзаголовок);
  await act(() => pdu2ApplyRole('t1'));
  const uiE = await ui();
  ok('личные исключения убраны', !uiE.staff || !uiE.staff.t1, uiE.staff);
  ok('а правило должности осталось', uiE.roles.member.hidden.indexOf('board') >= 0, uiE.roles);

  console.log('\n[F] предпросмотр показывает ровно то, что закрыто');
  const F = await snap();
  ok('шапка проекта показана его глазами', Array.isArray(F.предпросмотр) && F.предпросмотр.length > 4, F.предпросмотр);
  const призрак = (F.предпросмотр || []).filter(x => x.призрак).map(x => x.л);
  const видно = (F.предпросмотр || []).filter(x => !x.призрак).map(x => x.л);
  ok('закрытый раздел стоит призраком', призрак.indexOf('Стратегии') >= 0, призрак);
  ok('а открытый — обычным', видно.indexOf('Этапы') >= 0, видно);

  console.log('\n[G] массовый выбор: три раздела одним нажатием');
  await act(() => pdu2Axis('sec'));
  await act(() => { pdu2Check('board'); pdu2Check('smm'); pdu2Check('history'); });
  const G0 = await snap();
  ok('отмечено три раздела', G0.отмечено.length === 3, G0.отмечено);
  ok('справа спрашивают про все три сразу', /выбранные 3/.test(G0.заголовок || ''), G0.заголовок);
  ok('и об этом сказано прямо', G0.массово === true, G0);
  await act(() => pdu2Role('pm', false));
  const uiG = await ui();
  ok('одно нажатие закрыло все три всей должности',
    ['board', 'smm', 'history'].every(k => uiG.roles.pm.hidden.indexOf(k) >= 0), uiG.roles);

  console.log('\n[H] закрыть всё до единой вкладки нельзя');
  await open({ team: TEAM5 });
  const H = await page.evaluate(async () => {
    const keys = pduiGroup(PROJECTS[0], 'tab', true).map(x => x.k);
    keys.forEach(k => { window._PDU2.pick = [k]; pdu2Role('member', false); });
    window._PDU2.pick = [];
    return { toast: window.__toast, закрыто: pduiStaffHidden(PROJECTS[0], 't1'),
      вкладок: keys.length,
      осталось: keys.filter(k => pduiStaffHidden(PROJECTS[0], 't1').indexOf(k) < 0).length };
  });
  ok('последнюю вкладку закрыть не дали', H.осталось >= 1, H);
  ok('и сказали почему', /Хотя бы одна вкладка/.test(H.toast || ''), H.toast);

  console.log('\n[I] что панель показала — то проект и применит');
  const I = await page.evaluate(() => {
    /* Смотрим глазами обычного сотрудника: у него нет права настраивать,
       поэтому скрытия действуют — на них и держится весь смысл. */
    window.__me = { id: 't1', full_name: 'nurislam', role: 'member', agency_id: 'AG', is_director: false, is_pm: false };
    const p = PROJECTS[0];
    const закрыт = pduiStaffHidden(p, 't1');
    const кОткрыт = закрыт.map(k => pduiIsOn(p, k));
    const вПанели = pduiVisible(p, 'tab').map(x => x.k);
    return { закрыт: закрыт, ктоОткрыт: кОткрыт, вПанели: вПанели };
  });
  ok('закрытый раздел закрыт и в проекте, а не только в списке',
    I.ктоОткрыт.every(v => v === false), I);
  ok('и в панель вкладок он не попадает',
    I.закрыт.every(k => I.вПанели.indexOf(k) < 0), I);
  const BYPASS = await page.evaluate(() => {
    const k = pduiStaffHidden(PROJECTS[0], 't1').filter(x => ['board', 'smm', 'history'].indexOf(x) >= 0)[0];
    window.__toast = ''; pdTabCur = 'stages';
    try { pdTab(k); } catch (_) {}
    return { просили: k, стало: pdTabCur, toast: window.__toast };
  });
  ok('закрытый раздел не открыть и по прямой ссылке', BYPASS.стало !== BYPASS.просили, BYPASS);
  ok('и человеку сказали, что раздел закрыт', /закрыт/.test(BYPASS.toast || ''), BYPASS.toast);

  console.log('\n[J] директор и владелец не настраиваются');
  await open({ team: TEAM5 });
  await act(() => pdu2Axis('ppl'));
  const J = await snap();
  ok('директор в списке есть, но помечен', J.слева.indexOf('Декоратор') >= 0, J.слева);
  ok('и закрыть ему нечего',
    /видит всё/.test(J.ярлыки[J.слева.indexOf('Декоратор')] || ''), J.ярлыки);
  const J2 = await page.evaluate(() => {
    window.__me = { id: 't5', full_name: 'Декоратор', role: 'member', agency_id: 'AG', is_director: true, is_pm: false };
    PROJECTS[0].ui = { order: [], hidden: [], roles: { member: { hidden: ['board'] } }, staff: { t5: { hidden: ['smm'] } } };
    return { видит: pduiVisible(PROJECTS[0], 'tab').map(x => x.k) };
  });
  ok('директору не действуют ни правило, ни личный список',
    J2.видит.indexOf('board') >= 0 && J2.видит.indexOf('smm') >= 0, J2);

  console.log('\n[K] кто вправе открыть панель');
  await open({ team: TEAM5, me: { role: 'member', is_director: false }, open: false });
  const K = await page.evaluate(() => { window.__toast = ''; pdUiOpen();
    return { окно: !!document.querySelector('#ov-pd2 .modal.pdu2-modal'), toast: window.__toast }; });
  ok('обычному сотруднику панель не открыть', K.окно === false, K);
  ok('и сказано, кто настраивает', /владелец агентства и директор/.test(K.toast || ''), K.toast);
  await open({ team: TEAM5, me: { role: 'member', is_director: true } });
  const K2 = await snap();
  ok('директор панель открывает', !K2.нет, K2);
  const K3 = await page.evaluate(() => {
    window.__me = { id: 'u9', role: 'member', agency_id: 'AG', is_director: false, is_pm: false };
    const было = JSON.stringify(PROJECTS[0].ui || null);
    window.__toast = ''; pdu2Role('member', false); pdu2All(false); pduiToggle('board');
    return { тронули: JSON.stringify(PROJECTS[0].ui || null) !== было, toast: window.__toast };
  });
  ok('и правку сотрудник не проведёт, даже позвав действие напрямую',
    K3.тронули === false && /владелец агентства и директор/.test(K3.toast || ''), K3);

  console.log('\n[L] поиск, фильтр и порядок');
  await open({ team: TEAM5 });
  await act(() => pdu2Find('док'));
  const L = await snap();
  ok('поиск оставляет только нужное', L.слева.length === 1 && /Документы/.test(L.слева[0]), L.слева);
  ok('и ручки прячет: в отфильтрованном списке порядок не тот', L.ручек === 0, L.ручек);
  await act(() => pdu2Find(''));
  await act(() => { pdu2Sel('board'); pdu2Role('member', false); });
  await act(() => pdu2Lim());
  const L2 = await snap();
  ok('фильтр «с ограничениями» оставляет только их',
    L2.слева.length >= 1 && L2.слева.every(x => /Стратегии/.test(x)), L2.слева);
  await act(() => pdu2Lim());
  const L3 = await page.evaluate(() => {
    const до = JSON.parse(JSON.stringify(PROJECTS[0].ui));
    pduiMove('tab', 0, 2);
    return { до: до, после: JSON.parse(JSON.stringify(PROJECTS[0].ui)) };
  });
  ok('перетаскивание меняет порядок', L3.до.order.join() !== L3.после.order.join(), L3);
  /* Порядок и «кому что видно» — разные вещи. Одна правка не должна стирать
     другую: раньше именно так и терялись списки по сотрудникам. */
  ok('и не стирает правило должности',
    JSON.stringify(L3.после.roles) === JSON.stringify(L3.до.roles), L3);

  console.log('\n[M] стопка лиц отвечает «у кого закрыто», не открывая раздел');
  await open({ team: TEAM5, ui: { order: [], hidden: [], roles: { member: { hidden: ['board'] } }, staff: {} } });
  const M = await snap();
  const iB = M.слева.indexOf('Стратегии');
  ok('у закрытого раздела в описи стоят лица тех, кто его не видит',
    iB >= 0 && M.стопки[iB] === 2, { i: iB, стопки: M.стопки });
  ok('у открытого — ничего', M.стопки[M.слева.indexOf('Этапы')] === 0, M.стопки);

  console.log('\n[P] нажатие не выбрасывает список в начало');
  /* Правая половина сама не прокручивается — прокручивается список внутри
     неё. Перерисовка пересоздавала его вместе с положением, список прыгал в
     начало, человек спускался обратно, нажимал второй раз — и попадал уже в
     другую строку. Со стороны это и есть «сработала не та кнопка». */
  await open({ team: TEAM5 });
  await act(() => pdu2Axis('ppl'));
  await act(() => pdu2Sel('t1'));
  const P = await page.evaluate(async () => {
    const rl = document.querySelector('#pdu2-right .pdu2-rl');
    rl.scrollTop = rl.scrollHeight;
    await new Promise(r => setTimeout(r, 80));
    const было = rl.scrollTop;
    const rows = [...rl.querySelectorAll('.pdu2-pr')];
    const row = rows[rows.length - 1];
    const имя = (row.querySelector('.nm') || {}).textContent;
    const b = row.getBoundingClientRect();
    const x = b.left + 30, y = b.top + b.height / 2;
    row.querySelector('.pdu2-sw').click();
    await new Promise(r => setTimeout(r, 150));
    const rl2 = document.querySelector('#pdu2-right .pdu2-rl');
    const под = document.elementFromPoint(x, y);
    const ряд = под && под.closest ? под.closest('.pdu2-pr') : null;
    return { было: Math.round(было), стало: Math.round(rl2.scrollTop), прокрутка: rl2.scrollHeight > rl2.clientHeight,
      имя: имя, подКурсором: ряд ? (ряд.querySelector('.nm') || {}).textContent : null };
  });
  ok('список вообще прокручивается — проверка не вхолостую', P.прокрутка === true, P);
  ok('после нажатия список остался там же, где был', Math.abs(P.стало - P.было) <= 2, P);
  ok('и под курсором осталась та же строка', P.подКурсором === P.имя, P);
  /* А вот при смене раздела начинать сверху правильно: содержимое другое. */
  const P2 = await page.evaluate(async () => {
    const rl = document.querySelector('#pdu2-right .pdu2-rl');
    rl.scrollTop = rl.scrollHeight;
    await new Promise(r => setTimeout(r, 80));
    pdu2Sel('t4');
    await new Promise(r => setTimeout(r, 320));
    return { стало: Math.round(document.querySelector('#pdu2-right .pdu2-rl').scrollTop) };
  });
  ok('а при смене человека — начинается сверху', P2.стало === 0, P2);

  console.log('\n[N] значки не раздуваются');
  ok('ни один значок в панели не больше строки', M.значки.every(w => w <= 40), M.значки.filter(w => w > 40));
  const N = await page.evaluate(async () => {
    const row = document.querySelector('.pdu2-li');
    const st = document.createElement('style');
    /* Снимаем страховку со стороны стилей: остаётся только размер, записанный
       в самой картинке. Именно так это когда-то и сломалось. */
    st.textContent = '.pdu2-mark svg,.pdu2-face svg{max-width:none!important;max-height:none!important;width:auto!important;height:auto!important}';
    document.head.appendChild(st);
    await new Promise(r => setTimeout(r, 60));
    const w = [...row.querySelectorAll('svg')].map(s => Math.round(s.getBoundingClientRect().width));
    const h = Math.round(row.getBoundingClientRect().height);
    st.remove();
    return { значки: w, высота: h };
  });
  ok('и без своего правила они тоже не раздуваются', N.значки.every(w => w <= 24), N.значки);
  ok('строка остаётся строкой, а не экраном', N.высота <= 60, N);

  console.log('\n[O] движение: раздел меняется переходом, а не подменой');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open({ team: TEAM5 });
  await page.waitForTimeout(600);
  const O = await page.evaluate(async () => {
    const el = document.getElementById('pdu2-right');
    pdu2Sel('smm');
    const вПути = el.classList.contains('is-out');
    await new Promise(r => setTimeout(r, 500));
    return { вПути, послеДом: /IG Отчёт/.test((el.querySelector('.pdu2-rh b') || {}).textContent || '') };
  });
  ok('старое содержимое сначала уходит', O.вПути === true, O);
  ok('а новое встаёт на место', O.послеДом === true, O);
  const CALM = await page.evaluate(async () => {
    const sw = document.querySelector('.pdu2-sw');
    return { длит: getComputedStyle(sw, '::after').transitionDuration };
  });
  ok('переключатель едет, а не прыгает', parseFloat(CALM.длит) >= 0.15, CALM);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open({ team: TEAM5 });
  const CALM2 = await page.evaluate(() => {
    const el = document.getElementById('pdu2-right');
    pdu2Sel('smm');
    return { вПути: el.classList.contains('is-out'),
      сразу: /IG Отчёт/.test((el.querySelector('.pdu2-rh b') || {}).textContent || '') };
  });
  ok('при выключенном движении раздел меняется сразу',
    CALM2.вПути === false && CALM2.сразу === true, CALM2);

  console.log('\n[порядок] «Отчёты» сразу после «IG Отчёт»');
  const ORD = await page.evaluate(() => { const was = window.ADS_ON, on = window.adsOn; window.ADS_ON = true; adsOn = () => true; const p = PROJECTS[0], ui = p.ui, tab = u => { p.ui = u; return pduiGroup(p, 'tab', true).map(x => x.k).join(); };
    const o = { def: tab(null), old: tab({ order: ['history', 'stages', 'smm', 'kanban', 'ads'], hidden: [] }), no: tab({ order: ['stages', 'smm', 'history'], hidden: [] }), own: tab({ tv: 1, order: ['ads', 'stages', 'smm', 'history'], hidden: [] }), nm: PD_TABS.filter(t => /smm|ads/.test(t[0])).map(t => t[1]).join(), pack: _pduiPack(pduiLayout(p, true)).tv }; p.ui = ui; adsOn = on; window.ADS_ON = was; return o; });
  ok('по умолчанию: IG Отчёт, Отчёты, История', /smm,ads,history$/.test(ORD.def) && ORD.nm === 'IG Отчёт,Отчёты', ORD);
  ok('порядок сохранили раньше — «Отчёты» всё равно после «IG Отчёт», остальное на своих местах', /^history,stages,smm,ads,kanban/.test(ORD.old) && /^stages,smm,ads,history/.test(ORD.no), ORD);
  ok('переставили и сохранили сами — порядок ваш', /^ads,stages,smm,history/.test(ORD.own) && ORD.pack === 1, ORD);
  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
