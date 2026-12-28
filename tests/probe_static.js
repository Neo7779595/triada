/* probe_static — окна стоят на месте, листаются только данные внутри.

   Окно выше экрана раньше прокручивалось целиком: шапка и кнопки уезжали. Проверяем на низком экране 1366×620:
   — ни одно окно не сдвигается колесом и помещается в экран целиком;
   — если данных больше, чем места, внутри есть что листать, и до конца данных можно дойти;
   — шапка и кнопки остаются на месте; данные выросли после открытия — окно всё равно не вылезло;
   — экран увеличили — ограничение снимается. На телефоне окна живут по своим правилам. */
const { chromium } = require('playwright');
const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1366, height: 620 }, timezoneId: 'Asia/Tashkent' })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
  await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000); await p.evaluate(setup, { projects: 0, tasks: 0, ops: 0 });
  await p.evaluate(async () => { window.wait = t => new Promise(r => setTimeout(r, t)); document.getElementById('page-login').classList.add('hidden'); for (const f of ['agCanEdit', 'agCanEditProject', 'agCanEditTasks', 'agCanView', '_schCanEdit', 'agIsOwner']) window[f] = () => true; window.tLoadProjectWork = async () => {};
    TEAM.length = 0; ['Мираншах', 'Нур-Ислам', 'Стажёр'].forEach((n, i) => TEAM.push({ _id: 'm' + i, name: n, role: 'Дизайнер', color: '#37E6C8', open: 2, hire_date: '2026-07-20' }));
    window.__b = { id: 'e1', kind: 'shoot', title: 'Съёмка', startsAt: Date.now(), endsAt: Date.now() + 72e5, allDay: false, members: TEAM.map(m => ({ id: m._id, name: m.name, color: m.color })), status: 'hold', note: 'Заметка '.repeat(160) + 'КОНЕЦ', location: 'Ташкент', attachments: [] };
    PROJECTS = [{ id: 'p1', client_id: 'p1', name: 'DTR SYSTEM', status: 'active', _stages: [{ id: 's1', name: 'Съёмка', status: 'active' }], _tasks: [], _team: [], _prs: [], _reports: [] }]; window.PROJECTS = PROJECTS; const S = PROJECTS[0]._stages; openProject(0); await wait(500); PROJECTS[0]._stages = S; });
  const look = js => p.evaluate(async js => { document.querySelectorAll('.ov.on').forEach(o => { if (o.id !== 'ov-proj') o.classList.remove('on'); }); window.BOOKINGS = [__b]; try { (0, eval)(js); } catch (e) { return { err: String(e).slice(0, 90) }; } await wait(600);
    const o = [...document.querySelectorAll('.ov.on')].filter(x => x.id !== 'ov-proj').pop(); if (!o) return { err: 'окна нет' }; const m = o.querySelector('.modal'), q = m.getBoundingClientRect(); o.scrollTop = 80; const y = o.scrollTop; o.scrollTop = 0;
    /* обрезано: не помещается, а листать внутри нечего */ const lost = m.scrollHeight - m.clientHeight > 60 && ![m, ...m.querySelectorAll('*')].some(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2); return { y, t: Math.round(q.top), b: Math.round(q.bottom), lost, whole: m.classList.contains('mx-a') }; }, js);
  const bad = {}, W = { 'новый этап': 'pdNewStage()', 'новая задача': "pdNewTask('s1')", 'задача операционки': 'opNewTask()', 'новая бронь': 'schNewBooking()', 'бронь': "schOpen('e1')", 'паспорт сотрудника': 'pmCardOpen(TEAM[0]._id)', 'контакты': 'contactsOpen()', 'правка контактов': 'contactsEdit()', 'телеграм': 'tgOpenModal()', 'база знаний': 'kbAddMat()', 'тариф': 'tariffEdit(null)', 'таблица': 'utOpen()', 'новый проект': 'openNewProject()', 'инструмент': 'toolAdd(0)', 'сотрудник': 'openEmp()', 'операция': 'finOpOpen()', 'план': "finPlanEdit('')" };
  for (const n in W) { const r = await look(W[n]); if (r.err || r.y || r.t < 0 || r.b > 620 || r.lost || r.whole) bad[n] = r; }
  ok(Object.keys(W).length + ' окон на низком экране: стоят на месте, целиком в экране, ничего не обрезано', !Object.keys(bad).length, bad);
  await look("pdNewTask('s1')"); ok('крестик окна задачи — внутри окна', await p.evaluate(() => { const m = document.querySelector('#ov-pd2 .tskm').getBoundingClientRect(), x = document.querySelector('#ov-pd2 .tskm .pm2-x').getBoundingClientRect(); return x.right <= m.right && x.top >= m.top && x.left > m.left; }));
  const D = await p.evaluate(async () => { document.querySelectorAll('.ov.on').forEach(o => { if (o.id !== 'ov-proj') o.classList.remove('on'); }); const o = {}, ov = document.getElementById('ov-pd2'), fits = () => { const q = ov.querySelector('.modal').getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight; };
    pd2Open('<div class="modal"><div class="modal-h"><h3>Окно</h3></div><div class="modal-b"><div id="zz" style="height:40px"></div><p id="zend">конец</p></div><div class="modal-f"><button id="zf">Готово</button></div></div>'); await wait(400); const m = ov.querySelector('.modal'), b = m.querySelector('.modal-b'), f = document.getElementById('zf'), h = m.querySelector('.modal-h');
    o.small = !b.classList.contains('mx-b') && fits(); document.getElementById('zz').style.height = '1500px'; await wait(200); o.grown = b.classList.contains('mx-b') && fits(); const a = [h.getBoundingClientRect().top, f.getBoundingClientRect().top]; b.scrollTop = 99999; await wait(60); const e = document.getElementById('zend').getBoundingClientRect(); o.end = e.bottom <= b.getBoundingClientRect().bottom + 1 && b.scrollTop > 900; o.pinned = a[0] === h.getBoundingClientRect().top && a[1] === f.getBoundingClientRect().top && a[1] < innerHeight;
    const y = b.scrollTop; document.getElementById('zend').textContent = 'конец данных'; await wait(120); o.keep = b.scrollTop === y; return o; });
  ok('данные выросли — окно не вылезло, шапка и кнопки на месте, до конца можно долистать, место прокрутки не сбрасывается', D.small && D.grown && D.end && D.pinned && D.keep, D);
  await look('schNewBooking()'); await p.setViewportSize({ width: 1300, height: 560 }); await p.waitForTimeout(250);
  const Bk = await p.evaluate(async () => { const q = x => document.querySelector('#ov-pd2 ' + x), m = q('.modal').getBoundingClientRect(), a = q('.bkf-l'), b = q('.bkf-r'); a.scrollTop = 9999; b.scrollTop = 9999; await wait(50); const y = [a.scrollTop, b.scrollTop], f = q('.sched-form-f').getBoundingClientRect(); window.dispatchEvent(new Event('resize')); await wait(80); return { in: m.top >= 0 && m.bottom <= innerHeight, y, keep: [a.scrollTop, b.scrollTop].join() === y.join(), foot: f.bottom <= innerHeight }; });
  ok('бронь на низком экране: обе половины листаются сами, окно и кнопки на месте', Bk.in && Bk.foot && Bk.y[0] > 20 && Bk.y[1] > 10 && Bk.keep, Bk); await p.setViewportSize({ width: 1366, height: 620 });
  await p.evaluate(async () => { pd2Open('<div class="modal"><div class="modal-h"><h3>Окно</h3></div><div class="modal-b"><div id="zz" style="height:1500px"></div></div><div class="modal-f"><button>Готово</button></div></div>'); await wait(300); });
  await p.evaluate(() => { document.getElementById('zz').style.height = '700px'; }); await p.setViewportSize({ width: 1366, height: 1200 }); await p.waitForTimeout(250);
  ok('экран стал больше — ограничение снято', await p.evaluate(() => { const b = document.querySelector('#ov-pd2 .modal-b'); return !b.classList.contains('mx-b') && !b.style.maxHeight; }));
  await p.setViewportSize({ width: 390, height: 700 }); await p.waitForTimeout(250); ok('на телефоне правило не действует', await p.evaluate(() => !document.querySelector('#ov-pd2 .mx-b,#ov-pd2 .mx-a')));
  ok('ошибок страницы нет', !errs.length, errs.slice(0, 3)); await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})();
