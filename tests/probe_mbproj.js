/* probe_mbproj — кабинет агентства на телефоне: окно проекта, календарь со встречами и сроками, «+».

   На бумаге (14.12, 12:00, владелец u1 — Нур-Ислам, дела агентства из op_fake):
   • 14.12: встречи b1 (13:00, u1) и b2 (10:00, u2), отменённая b3 не показывается; сроки — этап s1 (без времени; у этапа нет исполнителя) и задача
     t4 (15:00, u1). Порядок: 10:00, 13:00, 15:00, «—». «2 встречи, 2 срока»; «Мои» — b1 и t4: «1 встреча, 1 срок».
   • сроки недели 14–20: 14 (s1, t4), 16 (t2), 17 (t7), 18 (t1) — четыре дня с отметкой; просрочены этап s9 (10.12) и дело t5 (13.12); на кнопке — то же число, что в «Дедлайнах»; здесь их список подменён и дел агентства в нём нет: «Просрочено 1».
   • декабрь 2026 начинается со вторника: 1 + 31 = 32 клетки → 5 строк → 35 дней.
   • «Снять рилс завтра 15:00 @Мираншах #DTR SYSTEM» → «Снять рилс», 15.12, 15:00, u2, проект p3.
   • проект: образец отдаёт 2 × 10 этапов × 4 задачи = 80 задач (проект он не отбирает), статусы по кругу — по 20 в колонке; на экране одна.
   Подменяется только дверь наружу: клиент базы, OP_IO, список встреч и сроков. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch(), errs = [];
  const page = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 700, hasTouch: w < 700, timezoneId: 'Asia/Tashkent' }), p = await c.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.clock.setFixedTime(new Date(NOW)); await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000); return p; };
  const open = async (me, w = 390, h = 844) => { const p = await page(w, h);
    await p.evaluate(setup, { projects: 2, tasks: 2, ops: 10 }); await p.evaluate(OP_FAKE, NOW);
    await p.evaluate(me => { localStorage.clear(); OP.loaded = false; if (me) { window.__me = Object.assign({}, window.__me, me); window.ME = window.__me; } window._aggLoaded = true;
      PROJECTS = [['p1', 'DeTroyd Smart'], ['p2', 'DeTroyd System'], ['p3', 'DTR SYSTEM']].map(x => ({ id: x[0], name: x[1], status: 'active' }));
      const T = (h, m) => +new Date(2026, 11, 14, h, m || 0), B = (id, title, h, who, o) => Object.assign({ id, title, kind: 'meeting', status: 'planned', startsAt: T(h), endsAt: T(h, 45), members: who.map(i => ({ id: i, name: i === 'u1' ? 'Нур-Ислам' : 'Мираншах' })) }, o);
      window.tLoadBookings = async () => { await new Promise(r => setTimeout(r, 300)); window.BOOKINGS = [B('b1', 'Созвон <b>по январю</b>', 13, ['u1']), B('b2', 'Съёмка', 10, ['u2'], { projId: 'p1' }), B('b3', 'Отменённая', 16, ['u1'], { status: 'cancelled' })].concat(window.__bkMore || []); window.onBookingsLoaded(); };
      window.tLoadDeadlines = async () => { DEADLINES = [{ _id: 's1', type: 'stage', status: 'active', pid: 'p1', project: 'DeTroyd Smart', stage: 'Монтаж', due: '2026-12-14', assignee: null }, { _id: 't4', type: 'task', status: 'wait', pid: 'p1', project: 'DeTroyd Smart', stage: 'Съёмка рилс — 3 ролика', due: '2026-12-14', dueTime: '15:00', assignee: 'u1' }, { _id: 's0', type: 'stage', status: 'done', pid: 'p1', project: 'DeTroyd Smart', stage: 'Готовый', due: '2026-12-15', assignee: null }, { _id: 's9', type: 'stage', status: 'active', pid: 'p2', project: 'DeTroyd System', stage: 'Просроченный', due: '2026-12-10', assignee: null }].concat(window.__dlMore || []); };
      window.BOOKINGS = []; DEADLINES = []; window.dispatchEvent(new Event('resize')); agNav('calendar'); }, me);
    await p.waitForTimeout(1200); return p; };
  const cal = p => p.evaluate(() => { const q = s => [...document.querySelectorAll('#content-ag ' + s)]; return { h: (q('.mb-sh span')[0] || {}).textContent, rows: q('.mb-ev').map(x => x.querySelector('time').textContent + ' ' + x.querySelector('b').textContent), days: q('.mb-cd').length, due: q('.mb-cd').filter(x => x.querySelector('u:not(.m)')).map(x => +x.querySelector('b').textContent), over: (q('.mb-chip.neg')[0] || {}).textContent }; });
  const tap = (p, t, s = '#content-ag button') => p.evaluate(([t, s]) => { const e = [...document.querySelectorAll(s)].find(x => x.textContent.trim() === t); if (!e) return false; e.click(); return true; }, [t, s]);

  console.log('[1] календарь');
  let p = await open({ agencyModules: { finance: true } }), C = await cal(p);
  ok('день показывает встречи и сроки вместе, по времени; отменённая встреча и готовый этап не видны', C.rows.join('|') === '10:00 Съёмка|13:00 Созвон <b>по январю</b>|15:00 Съёмка рилс — 3 ролика|— Монтаж' && C.h === '2 встречи, 2 срока', C);
  ok('в неделе 7 дней, сроки отмечены у 14, 16, 17 и 18; «Просрочено 1»', C.days === 7 && C.due.join() === '14,16,17,18' && C.over === 'Просрочено 1', C);
  await tap(p, 'Мои'); C = await cal(p);
  ok('«Мои»: одна встреча и одна задача', C.rows.join('|') === '13:00 Созвон <b>по январю</b>|15:00 Съёмка рилс — 3 ролика' && C.h === '1 встреча, 1 срок', C);
  await tap(p, 'Все'); await tap(p, 'Месяц'); C = await cal(p);
  ok('месяц: декабрь 2026 — 5 строк, 35 дней', C.days === 35, C.days);
  await p.evaluate(() => [...document.querySelectorAll('.mb-cd:not(.dim)')].find(x => x.querySelector('b').textContent === '16').click()); C = await cal(p);
  ok('нажали на 16-е — под месяцем дело t2 «Сверить акт с банком»', C.rows.join('|') === '— Сверить акт с банком', C.rows);
  await p.evaluate(() => document.querySelector('.mb-ev').click()); await p.waitForTimeout(500);
  ok('дело агентства открывается своим окном задачи', await p.evaluate(() => { const r = OP.tw && OP.tw.id; opTwClose(); return r === 't2'; }));
  await p.evaluate(() => { opOpen('t2'); const i = document.getElementById('op-tw-title'); i.value = 'Акт сверен'; i.dispatchEvent(new Event('input', { bubbles: true })); return opTwSave(); }); await p.waitForTimeout(600);
  ok('переименовали дело — в календаре сразу новое название', (await cal(p)).rows.join('|') === '— Акт сверен', (await cal(p)).rows);
  await p.evaluate(() => { opTwClose(); }); await tap(p, 'К сегодня'); await p.evaluate(() => [...document.querySelectorAll('.mb-ev')].slice(-1)[0].click());
  ok('этап ведёт в свой проект', await p.evaluate(() => __dl.join()) === 'p1,stage,s1');
  await p.evaluate(() => document.querySelector('.mb-ev').click()); await p.waitForTimeout(400);
  ok('встреча открывается карточкой', await p.evaluate(() => /Съёмка/.test((document.querySelector('#ov-pd2.on') || {}).textContent || '')));
  await p.evaluate(() => pd2Close()); await p.waitForTimeout(400); await tap(p, 'Все сроки'); await p.waitForTimeout(700);
  ok('«Все сроки» открывает Дедлайны; внизу подсвечен «Календарь», период — в листе фильтров', await p.evaluate(() => mbMod() === 'deadlines' && document.querySelector('.mb-seg .on').textContent === 'Все сроки' && document.querySelector('#m-tabbar .on').dataset.m === 'calendar' && !!document.querySelector('.tb-adv .dl-range')));
  await tap(p, 'Неделя'); await p.waitForTimeout(500);
  ok('и обратно в календарь', (await cal(p)).days === 7);

  await p.evaluate(() => { window.__bkMore = [{ id: 'b9', title: 'Новая', kind: 'meeting', status: 'planned', startsAt: +new Date(2026, 11, 14, 20), endsAt: +new Date(2026, 11, 14, 21), members: [] }]; return tLoadBookings(); });
  ok('добавили встречу — она в списке без перезахода', (await cal(p)).rows.some(x => x === '20:00 Новая'), (await cal(p)).rows);

  console.log('[2] «+»');
  await p.click('#mb-fab'); await p.waitForTimeout(400);
  ok('владельцу «+» предлагает: подробно, встреча, проект, приход, расход', await p.evaluate(() => [...document.querySelectorAll('.mb-nt b')].map(x => x.textContent).join()) === 'Подробно,Встреча,Проект,Приход,Расход');
  ok('пустую задачу создать нельзя', await p.evaluate(() => document.querySelector('#mb-fs [data-n=task]').disabled));
  await p.fill('#mb-q', 'Черновик'); await p.click('.mb-fsx'); await p.waitForTimeout(400); await p.click('#mb-fab'); await p.waitForTimeout(300);
  ok('закрыли лист, не дописав, — текст ждёт', await p.inputValue('#mb-q') === 'Черновик');
  await p.fill('#mb-q', 'Позвонить завтра @Мираншах #DTR SYSTEM'); await p.click('.mb-nt [data-n=full]'); await p.waitForTimeout(600);
  ok('«Подробно» переносит набранное в окно: название, срок, исполнитель, проект', await p.evaluate(() => { const w = OP.tw, r = [document.getElementById('op-tw-title').value, w.due, w.who.join(), w.proj].join('|'); opTwClose(); return r; }) === 'Позвонить|2026-12-15|u2|p3');
  await p.waitForTimeout(400); await p.evaluate(() => { OP.view = 'day'; }); await p.click('#mb-fab'); await p.waitForTimeout(300);
  await p.fill('#mb-q', 'Снять рилс'); await tap(p, 'Сегодня', '#mb-fs .mb-chip'); await tap(p, 'Завтра', '#mb-fs .mb-chip'); await tap(p, 'Мираншах', '#mb-fs .mb-chip'); await tap(p, 'DeTroyd Smart', '#mb-fs .mb-chip'); await tap(p, 'DTR SYSTEM', '#mb-fs .mb-chip');
  ok('кнопки дописывают строку; день и проект — один, новый заменяет прежний', (await p.inputValue('#mb-q')).trim() === 'Снять рилс завтра @Мираншах #DTR SYSTEM', await p.inputValue('#mb-q'));
  await p.fill('#mb-q', 'Снять рилс завтра 15:00 @Мираншах #DTR SYSTEM');
  ok('под строкой видно, что поняли: срок, кому, проект', await p.evaluate(() => [...document.querySelectorAll('#mb-qp span')].map(x => x.textContent).join('|')) === 'Срок 15 дек, 15:00|Кому Мираншах|Проект DTR SYSTEM', await p.evaluate(() => document.getElementById('mb-qp').textContent));
  await p.evaluate(() => { window.__add = {}; ['addAgency', 'addProject'].forEach(k => { __add[k] = OP_IO[k]; OP_IO[k] = async () => { throw new Error('Failed to fetch'); }; }); }); await p.click('#mb-fs [data-n=task]'); await p.waitForTimeout(600);
  ok('база не ответила — лист открыт, текст на месте', await p.evaluate(() => (document.getElementById('mb-q') || {}).value) === 'Снять рилс завтра 15:00 @Мираншах #DTR SYSTEM');
  await p.evaluate(() => Object.assign(OP_IO, __add)); await p.click('#mb-fs [data-n=task]'); await p.waitForTimeout(700);
  ok('создалась задача: «Снять рилс», 15.12 15:00, Мираншах, DTR SYSTEM; лист закрылся', await p.evaluate(() => { const t = OP.tasks.find(t => t.title === 'Снять рилс') || {}; return [t.due_date, String(t.due_time).slice(0, 5), opWho(t).join(), t.project_id, !!document.getElementById('mb-fs')].join('|'); }) === '2026-12-15|15:00|u2|p3|false');
  await p.click('#mb-fab'); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('.mb-nt [data-n=meet]').click()); await p.waitForTimeout(500);
  ok('«Встреча» открывает форму на выбранный день', await p.evaluate(() => !!document.querySelector('#ov-pd2.on .sched-form') && _schDate === '2026-12-14'));
  p = await open({ id: 'u2', role: 'member', permissions: { projects: { access: 'edit', scope: 'assigned' } } }); C = await cal(p);
  ok('сотрудник с доступом «только свои проекты» не видит сроков чужих проектов ни в дне, ни в «Просрочено»', C.rows.join('|') === '10:00 Съёмка|13:00 Созвон <b>по январю</b>' && !C.over, C);
  p = await open({ id: 'u2', role: 'member' }); await p.click('#mb-fab'); await p.waitForTimeout(400);
  ok('сотруднику без прав на проекты и финансы — только «Подробно» и «Встреча», ставить другим не предлагают', await p.evaluate(() => [...document.querySelectorAll('.mb-nt b')].map(x => x.textContent).join() + document.getElementById('mb-qw').childElementCount) === 'Подробно,Встреча0', await p.evaluate(() => document.querySelector('.mb-nt').textContent));

  p = await open(); const out = await p.evaluate(async () => { window.FINX = { ready: true, accounts: [{ id: 'a1' }], ops: [] }; MB.q = 'Черновик'; const had = BOOKINGS.length + DEADLINES.length; window.__me = null; window.ME = null; logout(); await new Promise(r => setTimeout(r, 500)); return [had > 0, BOOKINGS.length, DEADLINES.length, _FX().ready, _FX().accounts.length, MB.q].join(); });
  ok('после выхода в памяти нет встреч, сроков, счетов и недописанной строки', out === 'true,0,0,false,0,', out);

  console.log('[3] окно проекта');
  p = await page(390, 844); await p.evaluate(setup, { projects: 2, tasks: 4, ops: 10 }); await p.evaluate(async () => { localStorage.clear(); document.getElementById('page-login').classList.add('hidden'); PK_DONE = 'all'; __T.projects.forEach((x, i) => x.name = ['DeTroyd Smart', 'DTR SYSTEM'][i]); await window.tLoadAll('agency_owner'); window.dispatchEvent(new Event('resize')); agNav('projects'); }); await p.waitForTimeout(800);
  const cells = await p.evaluate(() => [...document.querySelectorAll('.px-ov>*')].filter(x => x.getClientRects().length).length);
  ok('в «Проектах» три числа одной строкой, карточка открывает проект', cells === 3, cells);
  await p.evaluate(() => document.querySelector('.pjm').click()); await p.waitForTimeout(1300);
  const W = await p.evaluate(() => { const m = document.querySelector('#ov-proj .modal').getBoundingClientRect(), v = s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }; return { size: [m.width, m.height].join(), name: v('#pd-name'), team: v('#pd-team'), tab: document.querySelector('#pd-tabbar .pd-tab.on').dataset.k, note: /веб-версии/.test(document.body.innerText) }; });
  ok('проект открыт целиком, на весь экран: название видно, команда и договор — в листе «⋯»', W.size === '390,844' && W.name && !W.team && W.tab === 'stages' && !W.note, W);
  await p.click('#ov-proj .mb-fb'); await p.waitForTimeout(400);
  ok('в листе: команда, договор, бриф, документы, контакты, Telegram', await p.evaluate(() => { const t = document.querySelector('#mb-fs').innerText; return ['Команда', 'договора', 'Бриф', 'Документы', 'Контакты', 'Telegram'].every(x => t.includes(x)); }), await p.evaluate(() => document.querySelector('#mb-fs').innerText));
  const full = await p.evaluate(async () => { let n = 0; const o = window.mbSheetFill; window.mbSheetFill = function () { if (++n > 50) throw new Error('цикл'); return o.apply(this, arguments); }; const q = PROJECTS.find(q => q.id === window._pdProj); document.getElementById('pd-tabbar').innerHTML = pdTabbar(q); await new Promise(r => setTimeout(r, 300)); const f = document.querySelector('#mb-fs'); return [n, ['#pd-team', '#pd-ct', '.pd-right', '.pd-tabact'].map(s => f.querySelectorAll(s).length).join()]; });
  ok('вкладки перерисовались при открытом листе — лист остаётся полным, страница не зависает', full[0] <= 3 && full[1] === '1,1,1,1', full);
  await p.evaluate(() => document.querySelector('#mb-fs [data-k=brief]').click()); await p.waitForTimeout(500);
  ok('выбрали «Бриф» — лист закрылся, открыта вкладка брифа, кнопки вернулись в шапку', await p.evaluate(() => !document.querySelector('#mb-fs') && pdTabCur === 'brief' && !!document.querySelector('#pd-tabbar .pd-tabact')));
  await p.evaluate(() => pdTab('kanban')); await p.waitForTimeout(600);
  const K = () => p.evaluate(() => ({ col: [...document.querySelectorAll('#pd-body .pk-col')].filter(x => x.getClientRects().length).map(x => x.dataset.st).join(), chips: [...document.querySelectorAll('.mb-pkc .mb-chip')].map(x => x.textContent.trim()).join('|'), n: [...document.querySelectorAll('#pd-body .pk-card')].filter(x => x.getClientRects().length).length, by: ['wait', 'active', 'review', 'done'].map(s => PROJECTS.find(q => q.id === window._pdProj)._tasks.filter(t => t.status === s).length) }));
  let k = await K();
  ok('Операционка: одна колонка «В работе», числа на кнопках — по 20', k.col === 'active' && k.chips === 'Ожидание 20|В работе 20|Проверка 20|Готово 20' && k.n === 20, k);
  await tap(p, 'Готово 20', '.mb-pkc .mb-chip'); await p.evaluate(() => renderPd()); await p.waitForTimeout(500); k = await K();
  ok('выбрали «Готово» — колонка остаётся после обновления данных, кнопки не раздвоились', k.col === 'done' && k.chips.split('|').length === 4, k);
  const drag = await p.evaluate(async () => { const e = document.querySelector('#pd-body .pk-card'), f = (n, y) => { const t = new Touch({ identifier: 1, target: e, clientX: 100, clientY: y }); e.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: n === 'touchend' ? [] : [t], changedTouches: [t] })); }; f('touchstart', 300); f('touchmove', 480); f('touchend', 480); await new Promise(r => setTimeout(r, 300)); return document.getElementById('ov-proj').classList.contains('on'); });
  ok('листаем вниз внутри проекта — окно не закрывается', drag);
  for (const w of [390, 360]) { await p.setViewportSize({ width: w, height: 800 }); const bad = [];
    for (const t of ['stages', 'kanban', 'deadlines', 'content', 'history']) { await p.evaluate(t => pdTab(t), t); await p.waitForTimeout(400); bad.push(...await p.evaluate(t => { const o = [], n = document.getElementById('pd-name'), m = document.querySelector('#ov-proj .modal'); if (document.documentElement.scrollWidth > innerWidth || m.scrollWidth > innerWidth) o.push(t + ': вбок'); if (n.getBoundingClientRect().width < 60) o.push(t + ': название'); document.querySelectorAll('.mb-pkc .mb-chip,.pk-strip .l').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) o.push(t + ': ' + e.textContent); }); return o; }, t)); }
    ok(`ширина ${w}: вкладки проекта не ездят вбок, ничего не обрезано`, !bad.length, bad); }
  await p.evaluate(() => pdTab('kanban')); await p.setViewportSize({ width: 1300, height: 900 }); await p.waitForTimeout(700); k = await K();
  ok('повернули или открыли на компьютере — все четыре колонки, кнопок нет, команда в шапке', k.col === 'wait,active,review,done' && !k.chips && await p.evaluate(() => document.getElementById('pd-team').getClientRects().length > 0), k);
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(700); k = await K();
  ok('повернули обратно — снова одна колонка с кнопками', k.col === 'done' && k.chips.split('|').length === 4, k);
  ok('ошибок в консоли нет', !errs.length, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
