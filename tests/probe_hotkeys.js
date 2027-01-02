/* probe_hotkeys — верхняя панель без повторов и горячие клавиши (решение владельца от 29.12.2026).
   Имя сотрудника и настройки живут в одном месте — внизу слева; «Услуги» и справочник клавиш — внутри настроек.
   Справочник и сами нажатия берутся из одного списка: что написано, то и работает, чего нельзя — того нет ни там, ни там. */
const { chromium } = require('playwright');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const SETUP = role => {
  window.__toasts = []; window.toast = t => window.__toasts.push(String(t)); window.LIVE = false; window.SB = null; window.tLoadBookings = null;
  const me = { id: 'u1', full_name: 'Нур-Ислам', role: role || 'agency_owner', agency_id: 'AG', agencyName: 'DeTroyd Smart' }; window.tMe = () => me; window.ME = me;
  PROJECTS.length = 0; PROJECTS.push({ id: 'p1', name: 'DTR SYSTEM', logo: 'D', status: 'active', _tasks: [], _stages: [] }); window.BOOKINGS = [];
  document.getElementById('page-login').classList.add('hidden'); document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); document.getElementById('app-ag').classList.add('on');
  try { localStorage.removeItem('hk_off'); } catch (e) {} hkReset(); hkSyncKeys(); ntfMount(); dmMount(); agNav('calendar');
};
(async () => {
  const b = await chromium.launch(), errs = [], open = async role => { const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200); await p.evaluate(SETUP, role); await p.waitForTimeout(400); return p; };
  let p = await open(); const key = async k => { await p.keyboard.press(k); await p.waitForTimeout(260); };
  const st = () => p.evaluate(() => ({ m: _hkCurMod(), v: SCH_VIEW, d: new Date(SCH_ANCHOR).toDateString(), win: (document.querySelector('.ov.on .pm3-h b,.ov.on h3') || {}).textContent || '', ntf: NTF_OPEN, on: /Бронь|бронь/.test((document.querySelector('.ov.on') || {}).textContent || ''), tab: window.__pm3Sec })), today = await p.evaluate(() => new Date().toDateString()), shut = async () => { await p.evaluate(() => { pd2Close(); if (NTF_OPEN) ntfClose(); document.activeElement && document.activeElement.blur(); }); await p.waitForTimeout(350); };

  console.log('[1] верхняя панель');
  const T = await p.evaluate(() => { const v = [...document.querySelectorAll('#app-ag .topbar2 > button')].filter(e => e.getClientRects().length); return { txt: v.map(e => e.textContent.trim()), title: v.map(e => e.title), last: v[v.length - 1].id, prof: document.getElementById('side-profile-nm').textContent }; });
  ok('ни имени сотрудника, ни шестерёнки, ни «Услуг»', !T.txt.some(x => /Нур-Ислам|Менеджер|Услуги/.test(x)) && !T.title.some(x => /Настройки|Профиль/.test(x)), T);
  ok('колокольчик остался и стоит последним', T.last === 'ntf-bell', T);
  await p.click('#app-ag .sd-who'); await p.click('#sd-w .sd-mi:has-text("Настройки")'); await p.waitForTimeout(400); const S = await p.evaluate(() => [...document.querySelectorAll('.pm3-i .lb')].map(e => e.textContent));
  ok('профиль внизу слева открывает настройки, в них есть «Услуги» и «Горячие клавиши»', S[0] === 'Обзор' && S.includes('Услуги') && S.includes('Горячие клавиши'), S);
  await p.click('.pm3-i[data-s=sv]'); await p.waitForTimeout(400); await p.click('.pm3-sv button:nth-child(2)'); await p.waitForTimeout(500);
  ok('«Услуги» открывают окно услуг сразу на нужной вкладке', await p.evaluate(() => /Услуги агентства/.test(document.querySelector('#ov-pd2.on .npw').textContent) && _stplTab === 'tsvc')); await shut();
  const PL = await p.evaluate(async () => { const f = agPlanLimit, g = agProjUsed, v = window.agIsPayViewer; window.agIsPayViewer = () => true; window.agPlanLimit = () => ({ name: 'Старт', limit: 1 }); window.agProjUsed = () => 1; window.tMe().agencyPlan = 'x'; agRenderPlanChip(); const c = document.getElementById('side-profile').className; await _uchipClick(); const s = window.__pm3Sec; pd2Close(); window.agPlanLimit = f; window.agProjUsed = g; window.agIsPayViewer = v; delete window.tMe().agencyPlan; agRenderPlanChip(); return { c, s, after: document.getElementById('side-profile').className }; });
  ok('лимит тарифа: светится профиль внизу, а окно открывается на «Подписке»', /plan-warn/.test(PL.c) && PL.s === 'pl' && !/plan-/.test(PL.after), PL); await shut();

  console.log('[2] клавиши');
  await key('ArrowRight'); const a1 = await st(); await key('t'); const a2 = await st(); await key('v'); const a3 = await st(); await p.evaluate(() => schView('week'));
  ok('в «Расписании»: → листает, T возвращает к сегодня, V меняет вид', a1.d !== today && a2.d === today && a3.v === 'month', { a1, a2, a3 });
  await key('b'); const B = await st(); await shut(); await key(','); const C = await st(); await shut(); await key('a'); const A = await st(); await key('a'); const A2 = await st();
  ok('B — новая бронь, запятая — настройки, A — уведомления и обратно', B.on && C.win === 'Обзор' && A.ntf && !A2.ntf, { B, C, A, A2 });
  await key('q'); ok('Q ставит курсор в поиск раздела', await p.evaluate(() => /поиск/i.test(document.activeElement.placeholder || ''))); await p.keyboard.type('bn'); ok('пока печатаешь, клавиши молчат', await p.evaluate(() => document.activeElement.value === 'bn' && !document.querySelector('.ov.on'))); await p.evaluate(() => { schFiltClear(); document.activeElement.blur(); });
  const NAV = await p.evaluate(() => { const n = [...document.querySelectorAll('#app-ag .nav-i')]; n[1].style.display = 'none'; const r = hkMods().map(x => x.dataset.m); return { all: n.map(x => x.dataset.m), r }; });
  await key('2'); const N2 = await st(); ok('раздел закрыт правами — цифры считаются по видимому меню', !NAV.r.includes(NAV.all[1]) && N2.m === NAV.r[1], { NAV, N2 });
  await key('Shift+Digit1'); const N11 = await st(); ok('Shift и цифра — одиннадцатый раздел и дальше', N11.m === NAV.r[10], { N11, r: NAV.r });
  await p.evaluate(() => { document.querySelectorAll('#app-ag .nav-i')[1].style.display = ''; agNav('team'); }); await p.waitForTimeout(200); await key('v'); await key('t'); ok('клавиши «Расписания» в другом разделе ничего не делают', (await st()).v === 'week' && (await st()).m === 'team');
  await key('g'); await p.waitForTimeout(5400); ok('список проектов ждёт, сам через пять секунд не закрывается', await p.evaluate(() => document.getElementById('hk-go').classList.contains('on'))); await key('Escape');

  console.log('[3] справочник');
  await p.evaluate(() => agNav('calendar')); await p.waitForTimeout(200); await p.evaluate(() => myProfileOpen('hk')); await p.waitForTimeout(400);
  const R = await p.evaluate(() => ({ h: [...document.querySelectorAll('.hk-ref h4')].map(e => e.textContent), rows: [...document.querySelectorAll('.hk-ref .hk-r')].map(r => r.querySelector('.l').textContent + ':' + [...r.querySelectorAll('kbd')].map(k => k.textContent).join('+')), acts: hkActs().map(a => a.l) }));
  ok('сначала клавиши открытого раздела, потом общие, разделы и проекты', R.h.join() === 'В этом разделе,Создать,Открыть,Перейти,Разделы,Проекты', R.h);
  ok('в справочнике всё, что умеют клавиши, и клавиша проекта', R.acts.every(l => R.rows.some(x => x.startsWith(l + ':'))) && R.rows.includes('DTR SYSTEM:G+D') && R.rows.includes('Новая бронь:B'), R);
  await p.click('.hk-sw'); await shut(); await key('b'); const off = await st(); await key('Control+k'); const ck = await p.evaluate(() => document.getElementById('cmdk').classList.contains('on')); await p.evaluate(() => cmdkClose()); await key('Shift+Slash'); const q = await p.evaluate(() => document.getElementById('hk-help').classList.contains('on'));
  ok('выключил одиночные клавиши: B молчит, Ctrl K и ? работают', !off.on && ck && q, { off, ck, q });
  await p.click('#hk-help .hk-sw'); await key('Escape'); await key('b'); ok('включил обратно — работают', (await st()).on);

  await shut();
  console.log('[3а] клавиши проектов: одни на всю команду, архив их не занимает');
  const PK = await p.evaluate(() => { const was = PROJECTS.slice(), o = {}, set = L => { PROJECTS.length = 0; L.forEach(x => PROJECTS.push({ logo: 'D', status: 'active', _tasks: [], _stages: [], ...x })); hkReset(); hkSyncKeys(); return L.map(x => hkProjKey(x.id) || '·').join(''); };
    o.db = set([{ id: 'a', name: 'DTR SYSTEM', hk: 'K' }, { id: 'b', name: 'DeTroyd Smart', hk: 'Z' }, { id: 'c', name: 'Архив', hk: '', status: 'done' }, { id: 'd', name: 'Без клавиши', hk: '' }]); o.ls = localStorage.getItem(_hkPkKey());
    hkGoOpen(); o.go = [...document.querySelectorAll('#hk-go .hk-i')].map(e => e.querySelector('kbd').textContent + ' ' + e.querySelector('.nm').textContent).join('|'); hkGoClose(); o.part = set([{ id: 'b', name: 'DeTroyd Smart', hk: 'Z' }]);
    o.demo = set([{ id: 'a', name: 'DTR SYSTEM', status: 'done' }, { id: 'b', name: 'DeTroyd Smart' }, { id: 'c', name: 'Тест' }]); const x = document.createElement('div'); x.innerHTML = hkRef(); o.ref = [...x.querySelectorAll('.hk-r .l')].map(e => e.textContent).filter(t => /DTR|DeTroyd|Тест/.test(t)).join('|'); localStorage.removeItem(_hkPkKey()); PROJECTS.length = 0; was.forEach(x => PROJECTS.push(x)); hkReset(); hkSyncKeys(); return o; });
  ok('буквы берутся из базы: K и Z, у архива и лишнего их нет, в браузере ничего не хранится', PK.db === 'KZ··' && PK.ls === null && PK.go === 'K DTR SYSTEM|Z DeTroyd Smart', PK);
  ok('сотрудник видит один проект — буква та же, что у владельца', PK.part === 'Z', PK); ok('без базы (демо) архив буквы не занимает: D у действующего, в шпаргалке архива нет', PK.demo === '·DT' && PK.ref === 'DeTroyd Smart|Тест', PK);

  /* находки ревью: что под окном — не трогаем, повтор не дёргает, список проектов не остаётся поверх поиска */
  await shut(); await key('Shift+Slash'); await key('3'); await key('b'); const U = await p.evaluate(() => ({ m: _hkCurMod(), ov: !!document.querySelector('.ov.on'), h: document.getElementById('hk-help').classList.contains('on') })); await key('Escape'); ok('открыт справочник — клавиши под ним молчат', U.m === 'calendar' && !U.ov && U.h, U);
  await key('g'); await key('Control+k'); const GK = await p.evaluate(() => [document.getElementById('hk-go').classList.contains('on'), document.getElementById('cmdk').classList.contains('on')]); await p.evaluate(() => cmdkClose()); ok('G, потом Ctrl K — остаётся только поиск', !GK[0] && GK[1], GK);
  const seen = await p.evaluate(() => { window.__c = {}; for (const f of ['hkNewTask', 'hkNewProject', 'dmToggle', 'agFullscreen', 'hkSearch', 'hkBack', 'hkFwd', 'agOpenLearning']) { window[f] = () => { __c[f] = (__c[f] || 0) + 1; }; } window.dmOk = () => true; return 1; });
  for (const k of ['n', 'p', 'c', 'f', '/', 'z', '[', ']']) await key(k); await p.evaluate(() => { for (let i = 0; i < 5; i++) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', repeat: true, bubbles: true })); }); const CN = await p.evaluate(() => __c); ok('каждая клавиша делает своё, удержание не повторяет', seen && CN.hkNewTask === 1 && CN.hkNewProject === 1 && CN.dmToggle === 1 && CN.agFullscreen === 1 && CN.hkSearch === 2 && CN.hkBack === 1 && CN.hkFwd === 1, CN);
  const PY = await p.evaluate(() => { const f = agPlanLimit, g = window.agIsPayViewer; window.agPlanLimit = () => ({ name: 'Старт', limit: 0 }); window.agIsPayViewer = () => true; tMe().agencyPlan = 'x'; tMe().agencyPaidUntil = new Date(Date.now() + 2 * 864e5).toISOString(); myProfileOpen('pl'); const e = document.querySelector('.sb-m'), r = e && [e.getAttribute('style'), e.textContent]; pd2Close(); window.agPlanLimit = f; window.agIsPayViewer = g; delete tMe().agencyPlan; delete tMe().agencyPaidUntil; return r; }); ok('оплата кончается — на «Подписке» дата и «Продлить», и без лимита проектов', PY && /warn/.test(PY[0]) && /Оплачено до/.test(PY[1]) && /Продлить/.test(PY[1]), PY); await p.close();

  console.log('[4] сотрудник');
  p = await open('member'); const M = await p.evaluate(() => { myProfileOpen(); return { s: [...document.querySelectorAll('.pm3-i .lb')].map(e => e.textContent), st: getComputedStyle(document.getElementById('ag-stpl-btn')).display }; });
  ok('кто не может создать проект, клавиши P не видит', await p.evaluate(() => !hkActs().some(a => a.k === 'P') && hkActs().some(a => a.k === 'N')));
  ok('услуги видит только владелец, клавиши — каждый', !M.s.includes('Услуги') && M.s.includes('Горячие клавиши') && M.st === 'none', M);
  ok('ошибок на странице нет', errs.length === 0, errs.slice(0, 3)); await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
