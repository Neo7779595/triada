/* probe_plauto — Планёрка: автоматизация колонок (правила «попадает сюда» / «уходит отсюда»).

   «Сейчас» — четверг 10 декабря 2026, 12:00, Ташкент. Доска «классика»: Входящие, Сегодня, В работе, Готово.
   Сферы — шесть стандартных, первая «Семья».
   Задачи (посчитано на бумаге):
     a «Отчёт»   — Входящие, подзадачи «Текст» (не сделана) и «Черновик» (сделана)
     b «Звонок»  — Входящие
     c «Встреча» — Сегодня
   Срок «завтра» — 11.12.2026, «+4 дн.» — 14.12.2026.
   Чек-лист «Текст, Ссылки, Картинки» для «Отчёта»: «Текст» уже есть → +2 пункта, всего 4.
   «Готово» с «закрыть все подзадачи» → все 4 сделаны. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FAKE = fs.readFileSync(path.join(__dirname, 'planner_fake.js'), 'utf8');
const NOW = '2026-12-10T12:00:00+05:00';
const strip = rs => (rs || []).map(r => ({ on: r.on, enabled: r.enabled, acts: r.acts }));

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(FAKE);
  await page.evaluate(async (now) => {
    window.LIVE = false; window.__toasts = []; window.toast = m => window.__toasts.push(String(m));
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' }); window.ME = window.tMe();
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); document.getElementById('page-login').classList.add('hidden'); document.getElementById('app-ag').classList.add('on'); applyAgencyPerms();
    const io = __plFake(); await io.bootstrap('classic'); const db = __plDB, C = n => db.cols.find(c => c.name === n).id;
    const T = (id, o) => db.tasks.push(Object.assign({ id, subtasks: [], links: [], description: null, due_date: null, due_time: null, priority: null, difficulty: null, category_id: null, completed_at: null, my_day: null, my_day_pos: 0, created_at: '2026-12-01T10:00:00+05:00', column_since: '2026-12-01T10:00:00+05:00', pos: 0 }, o));
    T('a', { title: 'Отчёт', column_id: C('Входящие'), pos: 1, subtasks: [{ id: 's1', title: 'Текст', done: false }, { id: 's2', title: 'Черновик', done: true }] });
    T('b', { title: 'Звонок', column_id: C('Входящие'), pos: 2 });
    T('c', { title: 'Встреча', column_id: C('Сегодня'), pos: 1 });
    window.__plNow = now; PL.nowOverride = now; await plLoad(true); agNav('planner'); plSetView('board'); await new Promise(z => setTimeout(z, 600));
    window.__C = C; window.__w = ms => new Promise(z => setTimeout(z, ms));
    /* правила колонки и поля задачи — сразу и в кабинете, и в «базе»: перезагрузка (plLoad) их не потеряет */
    window.__rules = (cid, rs) => { PL.cols.find(x => x.id === cid).automations = rs; __plDB.cols.find(x => x.id === cid).automations = JSON.parse(JSON.stringify(rs)); };
    window.__gates = (cid, g) => { PL.cols.find(x => x.id === cid).gates = g.slice(); __plDB.cols.find(x => x.id === cid).gates = g.slice(); };
    window.__task = (id, p) => { Object.assign(__plDB.tasks.find(x => x.id === id), p); const t = PL.tasks.find(x => x.id === id); if (t) Object.assign(t, p); };
  }, NOW);
  const C = n => page.evaluate(n => __C(n), n);
  const WORK = await C('В работе'), TODAY = await C('Сегодня'), DONE = await C('Готово'), INBOX = await C('Входящие');

  console.log('\n[R] база без поля automations (миграция не применена) — автоматизации не видно');
  const R = await page.evaluate(async (w) => {
    const keep = PL.cols.map(c => c.automations); PL.cols.forEach(c => { delete c.automations; }); plPaint(); await __w(50);
    document.querySelector('.pl-col[data-col="' + w + '"] .pl-cmenu').click(); await __w(50);
    const items = [...document.querySelectorAll('#pl-amenu .pl-amenu-i')].map(e => e.textContent.trim());
    plColMenuClose(); plAuOpen(w); await __w(50); const modal = !!document.getElementById('pl-au');
    const r = { ready: plAuReady(), items, modal, bolt: document.querySelectorAll('.pl-cau').length };
    PL.cols.forEach((c, i) => { c.automations = keep[i]; }); plPaint(); await __w(50); r.readyAfter = plAuReady(); return r; }, WORK);
  ok('без поля: в меню колонки нет «Автоматизации» (4 пункта), окно не открывается, ⚡ на доске нет', !R.ready && JSON.stringify(R.items) === '["Переименовать","Цвет и знак","Лимит задач","Удалить колонку"]' && !R.modal && R.bolt === 0, R);
  ok('поле на месте — автоматизация доступна', R.readyAfter, R);

  console.log('\n[M] меню колонки ⋯');
  await page.click('.pl-col[data-col="' + INBOX + '"] .pl-cmenu');
  const M1 = await page.evaluate(() => ({ items: [...document.querySelectorAll('#pl-amenu .pl-amenu-i')].map(e => e.textContent.trim()), exp: document.querySelector('.pl-col .pl-cmenu').getAttribute('aria-expanded'), focus: document.activeElement.textContent.trim() }));
  ok('«Входящие»: без «Переименовать» и «Удалить» — 3 пункта; кнопка ⋯ раскрыта, фокус на первом пункте', JSON.stringify(M1.items) === '["Цвет и знак","Автоматизация","Лимит задач"]' && M1.exp === 'true' && M1.focus === 'Цвет и знак', M1);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  const M2 = await page.evaluate(() => document.activeElement.textContent.trim());
  await page.keyboard.press('Escape');
  const M3 = await page.evaluate(() => ({ open: !!document.getElementById('pl-amenu'), focus: document.activeElement.classList.contains('pl-cmenu'), exp: document.activeElement.getAttribute('aria-expanded') }));
  ok('стрелки ходят по кругу (3 вниз → снова «Цвет и знак»), Esc закрывает и возвращает фокус на ⋯', M2 === 'Цвет и знак' && !M3.open && M3.focus && M3.exp === 'false', { M2, M3 });
  const M4 = await page.evaluate(async (w) => { const r = {};
    document.querySelector('.pl-col[data-col="' + w + '"] .pl-cmenu').click(); await __w(30); r.items = [...document.querySelectorAll('#pl-amenu .pl-amenu-i')].map(e => e.textContent.trim());
    [...document.querySelectorAll('#pl-amenu .pl-amenu-i')].find(e => /Переименовать/.test(e.textContent)).click(); await __w(150);   // окно кабинета ставит фокус на первое поле через 45 мс — проверяем после
    const a = document.activeElement; r.rename = !!document.getElementById('pl-set') && a.classList.contains('pl-sname') && a.closest('.pl-srow').dataset.id === w && a.selectionEnd - a.selectionStart === a.value.length;
    pd2Close(); await __w(30); r.back = document.activeElement.classList.contains('pl-cmenu') && document.activeElement.closest('.pl-col').dataset.col === w;
    document.querySelector('.pl-col[data-col="' + w + '"] .pl-cmenu').click(); await __w(30);
    [...document.querySelectorAll('#pl-amenu .pl-amenu-i')].find(e => /Лимит/.test(e.textContent)).click(); await __w(150);
    r.lim = document.activeElement.closest('.pl-step') && document.activeElement.closest('.pl-srow').dataset.id === w && document.activeElement.textContent === '+';
    pd2Close(); document.querySelector('.pl-col[data-col="' + w + '"] .pl-cmenu').click(); await __w(30);
    [...document.querySelectorAll('#pl-amenu .pl-amenu-i')].find(e => /Удалить/.test(e.textContent)).click(); await __w(80);
    r.del = (document.getElementById('pl-delask') || {}).innerHTML.length > 0; r.delCalls = __plCalls.filter(c => c[0] === 'delCol').length; pd2Close(); return r; }, WORK);
  ok('«В работе»: 5 пунктов; «Переименовать» — окно колонок, название выделено, закрыли — фокус снова на ⋯; «Лимит» — фокус на «+»; «Удалить» — спрашивает, ничего не удаляет',
    JSON.stringify(M4.items) === '["Переименовать","Цвет и знак","Автоматизация","Лимит задач","Удалить колонку"]' && M4.rename && M4.back && M4.lim && M4.del && M4.delCalls === 0, M4);

  console.log('\n[W] окно «Автоматизация» и готовые наборы');
  await page.click('.pl-col[data-col="' + WORK + '"] .pl-cmenu');
  await page.evaluate(() => [...document.querySelectorAll('#pl-amenu .pl-amenu-i')].find(e => /Автоматизация/.test(e.textContent)).click());
  await page.waitForTimeout(100);
  const W1 = await page.evaluate(() => { const m = document.getElementById('pl-au'); return {
    h: m.querySelector('h3').textContent, chip: m.querySelector('.pl-au-chip').textContent, sub: m.querySelector('.pl-au-sub').textContent.replace(/\s+/g, ' ').trim(),
    pres: [...m.querySelectorAll('.pl-au-pre')].map(p => p.querySelector('.pl-au-pn').textContent + '|' + p.querySelector('button').textContent),
    rules: m.querySelectorAll('.pl-au-rule').length, gate: [...m.querySelectorAll('.pl-au-gate input')].map(i => i.disabled), gateTag: m.querySelector('.pl-au-gate .pl-au-gtag').textContent,
    modal: (m.getAttribute('role') || '-') + '|' + document.getElementById('ov-pd2').getAttribute('role') + '|' + document.getElementById('ov-pd2').getAttribute('aria-labelledby') + '|' + document.getElementById('pl-au-h').textContent, focus: document.activeElement.textContent }; });
  ok('окно (диалог кабинета назван «Автоматизация», без вложенного второго диалога): колонка «В работе», «правил пока нет»; три набора «Применить»; правил нет; «пускать, только если» — 3 флажка, условий нет («выключено»)',
    W1.h === 'Автоматизация' && W1.chip === 'В работе' && W1.sub === 'Колонка В работе · правил пока нет' && JSON.stringify(W1.pres) === '["«В работе»|Применить","«Готово»|Применить","«На проверке»|Применить"]'
    && W1.rules === 0 && JSON.stringify(W1.gate) === '[false,false,false]' && W1.gateTag === 'выключено' && W1.modal === '-|dialog|pl-au-h|Автоматизация' && W1.focus === 'Применить', W1);
  await page.click('#pl-au .pl-au-pre:nth-child(1) button'); await page.waitForTimeout(150);
  const W2 = await page.evaluate((w) => { const m = document.getElementById('pl-au'), last = __plCalls.filter(c => c[0] === 'updCol').pop();
    return { saved: last && last[1] === w ? last[2].automations : null, btn: m.querySelector('.pl-au-pre:nth-child(1) button').textContent, sub: m.querySelector('.pl-au-sub').textContent.replace(/\s+/g, ' ').trim(),
      rules: [...m.querySelectorAll('.pl-au-rule')].map(r => r.getAttribute('aria-label') + ':' + [...r.querySelectorAll('.pl-au-att')].map(x => x.textContent).join('+')),
      seg: [...m.querySelectorAll('.pl-au-seg button')].map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')),
      bolt: (document.querySelector('.pl-col[data-col="' + w + '"] .pl-cau') || {}).textContent }; }, WORK);
  ok('«В работе» применён: в базе ровно 2 правила — попадает: таймер (обычный) + «Мой день»; уходит: стоп таймера',
    JSON.stringify(strip(W2.saved)) === JSON.stringify([{ on: 'enter', enabled: true, acts: [{ k: 'timer', mode: 'timer' }, { k: 'day_add' }] }, { on: 'leave', enabled: true, acts: [{ k: 'timer_stop' }] }]), W2.saved);
  ok('на экране: «✓ Применён», «2 правила включены», правила и действия как в макете, «Обычный» выбран, на колонке ⚡ 2',
    W2.btn === '✓ Применён' && W2.sub === 'Колонка В работе · 2 правила включены'
    && JSON.stringify(W2.rules) === '["Когда задача попадает сюда:Запустить таймер+Взять в «Мой день»","Когда задача уходит отсюда:Остановить таймер и записать время"]'
    && JSON.stringify(W2.seg) === '["Обычный*","Помодоро 25 мин"]' && W2.bolt === '2', W2);
  const W3 = await page.evaluate(async () => { const n0 = __plCalls.filter(c => c[0] === 'updCol').length, btn = () => document.querySelector('#pl-au .pl-au-pre:nth-child(2) button');
    btn().click(); await __w(80); const armed = btn().textContent, n1 = __plCalls.filter(c => c[0] === 'updCol').length;
    btn().click(); await __w(120); const n2 = __plCalls.filter(c => c[0] === 'updCol').length, after = btn().textContent;
    const b1 = () => document.querySelector('#pl-au .pl-au-pre:nth-child(1) button'); b1().click(); await __w(60); b1().click(); await __w(120);
    return { armed, n1: n1 - n0, n2: n2 - n0, after, back: b1().textContent }; });
  ok('свои правила набором заменяются только со второго нажатия («Заменить мои правила?»), потом «✓ Применён»; вернули «В работе»',
    W3.armed === 'Заменить мои правила?' && W3.n1 === 0 && W3.n2 === 1 && W3.after === '✓ Применён' && W3.back === '✓ Применён', W3);
  await page.evaluate(() => pd2Close());

  console.log('\n[E] перенос в колонку — правила срабатывают, «Отменить» возвращает');
  await page.evaluate(async (w) => { __plCalls.length = 0; await plMoveTask('a', w, null, null); await __w(150); }, WORK);
  const E1 = await page.evaluate(() => { const t = __plDB.tasks.find(x => x.id === 'a'), ts = document.getElementById('pl-atoast');
    return { start: __plCalls.filter(c => c[0] === 'timerStart').map(c => c.slice(1, 3)), my: t.my_day, run: (__plDB.logs.find(l => !l.ended_at) || {}).task_id,
      toast: ts ? ts.querySelector('.pl-at-t b').textContent + ' / ' + ts.querySelector('.pl-at-t span').textContent : null, btns: ts ? [...ts.querySelectorAll('button')].map(x => x.textContent) : [], role: ts && ts.getAttribute('role') }; });
  ok('«Отчёт» → «В работе»: таймер запущен (обычный), задача в «Моём дне» 10.12', JSON.stringify(E1.start) === '[["a","timer"]]' && E1.my === '2026-12-10' && E1.run === 'a', E1);
  ok('подсказка: «Отчёт» — таймер запущен, задача в «Моём дне» / Правило колонки «В работе»; кнопки «Отменить», «Настроить»; role=status',
    E1.toast === '«Отчёт» — таймер запущен, задача в «Моём дне» / Правило колонки «В работе»' && JSON.stringify(E1.btns) === '["Отменить","Настроить"]' && E1.role === 'status', E1);
  await page.click('#pl-atoast .pl-at-u'); await page.waitForTimeout(250);
  const E2 = await page.evaluate(() => { const t = __plDB.tasks.find(x => x.id === 'a');
    return { my: t.my_day, logs: __plDB.logs.filter(l => l.task_id === 'a').length, del: __plCalls.filter(c => c[0] === 'delLog').length, stop: __plCalls.filter(c => c[0] === 'timerStop').length,
      running: !!plRunning(), toast: !!document.getElementById('pl-atoast'), col: t.column_id, live: (document.getElementById('pl-tlive') || {}).textContent }; });
  ok('«Отменить»: «Мой день» снят, таймер остановлен и запись времени удалена (0 записей), задача осталась в «В работе»',
    E2.my === null && E2.logs === 0 && E2.del === 1 && E2.stop === 1 && !E2.running && !E2.toast && E2.col === WORK && E2.live === 'Правило колонки отменено', E2);

  console.log('\n[L] уходит из колонки — таймер стоп; отмена — снова идёт');
  await page.evaluate(async (a) => { await plMoveTask('a', a.TODAY, null, null); await __w(80); await plMoveTask('a', a.WORK, null, null); await __w(150); plAuToastHide(); __plCalls.length = 0;
    await plMoveTask('a', a.TODAY, null, null); await __w(150); }, { TODAY, WORK });
  const L1 = await page.evaluate(() => ({ stop: __plCalls.filter(c => c[0] === 'timerStop').length, running: !!plRunning(), toast: (document.querySelector('#pl-atoast .pl-at-t') || {}).textContent }));
  ok('«Отчёт» ушёл из «В работе» в «Сегодня»: таймер остановлен; подсказка «таймер остановлен», правило колонки «В работе»',
    L1.stop === 1 && !L1.running && L1.toast === '«Отчёт» — таймер остановленПравило колонки «В работе»', L1);
  await page.click('#pl-atoast .pl-at-u'); await page.waitForTimeout(250);
  const L2 = await page.evaluate(() => ({ start: __plCalls.filter(c => c[0] === 'timerStart').map(c => c.slice(1, 3)), run: (plRunning() || {}).task_id }));
  ok('отмена остановки — таймер на «Отчёте» снова идёт', JSON.stringify(L2.start) === '[["a","timer"]]' && L2.run === 'a', L2);
  await page.evaluate(async () => { await plTimerStop(); __plCalls.length = 0; });

  console.log('\n[P] таймер шёл на другой задаче');
  await page.evaluate(async (w) => { await plTimerStart('b', 'timer'); __plCalls.length = 0; await plMoveTask('c', w, null, null); await __w(150); }, WORK);
  const P1 = await page.evaluate(() => ({ b: __plDB.logs.filter(l => l.task_id === 'b').map(l => !!l.ended_at), run: (plRunning() || {}).task_id, toast: (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent }));
  ok('«Встреча» → «В работе», когда шёл таймер «Звонка»: «Звонок» остановлен (база), идёт «Встреча»', JSON.stringify(P1.b) === '[true]' && P1.run === 'c' && P1.toast === '«Встреча» — таймер запущен, задача в «Моём дне»', P1);
  await page.click('#pl-atoast .pl-at-u'); await page.waitForTimeout(300);
  const P2 = await page.evaluate(() => ({ c: __plDB.logs.filter(l => l.task_id === 'c').length, run: (plRunning() || {}).task_id, my: __plDB.tasks.find(x => x.id === 'c').my_day }));
  ok('отмена: запись «Встречи» удалена, таймер «Звонка» снова идёт, «Встреча» не в «Моём дне»', P2.c === 0 && P2.run === 'b' && P2.my === null, P2);
  await page.evaluate(async () => { await plTimerStop(); });

  console.log('\n[A] «Добавить действие»: поиск, клавиатура, параметры');
  await page.evaluate((w) => plAuOpen(w), WORK); await page.waitForTimeout(80);
  await page.click('#pl-au .pl-au-rule:nth-of-type(1) .pl-au-add'); await page.waitForTimeout(80);
  const A0 = await page.evaluate(() => { const m = document.querySelector('#pl-au .pl-au-menu');
    return { focus: document.activeElement.id, groups: [...m.querySelectorAll('.pl-au-mgl')].map(x => x.textContent),
      inRule: [...m.querySelectorAll('.pl-au-mi.off')].map(x => x.querySelector('.pl-au-mt').textContent + '|' + (x.querySelector('.pl-au-mn') || {}).textContent),
      exp: document.querySelector('#pl-au .pl-au-rule .pl-au-add').getAttribute('aria-expanded') }; });
  ok('меню открыто, фокус в поиске; 5 групп; «Запустить таймер» и «Мой день» — «в правиле», стоп таймера и «убрать из дня» — «уже есть обратное»',
    A0.focus === 'pl-au-q' && JSON.stringify(A0.groups) === '["Время","План","Поля задачи","Подзадачи","Порядок в колонке"]'
    && JSON.stringify(A0.inRule) === '["Запустить таймер|в правиле","Остановить таймер и записать время|уже есть обратное","Взять в «Мой день»|в правиле","Убрать из «Моего дня»|уже есть обратное"]' && A0.exp === 'true', A0);
  await page.keyboard.type('срок');
  const A1 = await page.evaluate(() => [...document.querySelectorAll('#pl-au .pl-au-mi')].filter(x => !x.hidden && !x.closest('.pl-au-mg').hidden).map(x => x.querySelector('.pl-au-mt').textContent));
  await page.keyboard.press('ArrowDown'); const A2 = await page.evaluate(() => document.activeElement.querySelector('.pl-au-mt').textContent);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  const A3 = await page.evaluate((w) => { const last = __plCalls.filter(c => c[0] === 'updCol').pop(); return { acts: last[2].automations[0].acts, menu: !!document.querySelector('#pl-au .pl-au-menu'), focus: document.activeElement.classList.contains('pl-au-add') }; }, WORK);
  ok('поиск «срок» — «Поставить срок…» и «Снять срок»; ↓ и Enter — добавлен срок «сегодня» (days 0), меню закрыто, фокус на «Добавить действие»',
    JSON.stringify(A1) === '["Поставить срок…","Снять срок"]' && A2 === 'Поставить срок…' && JSON.stringify(A3.acts[2]) === '{"k":"due","days":0}' && !A3.menu && A3.focus, { A1, A2, A3 });
  const A4 = await page.evaluate(async () => { const seg = () => [...document.querySelectorAll('#pl-au .pl-au-rule:nth-of-type(1) .pl-au-act:nth-child(3) .pl-au-seg button')];
    seg()[1].click(); await __w(80); const d1 = __plCalls.filter(c => c[0] === 'updCol').pop()[2].automations[0].acts[2];
    seg()[2].click(); await __w(80); const d3 = __plCalls.filter(c => c[0] === 'updCol').pop()[2].automations[0].acts[2], lbl = seg()[2].textContent;
    const st = () => document.querySelectorAll('#pl-au .pl-au-rule:nth-of-type(1) .pl-au-act:nth-child(3) .pl-au-step button');
    const minusOff = st()[0].disabled; st()[1].click(); await __w(80); const d4 = __plCalls.filter(c => c[0] === 'updCol').pop()[2].automations[0].acts[2];
    seg()[1].click(); await __w(80); const back = __plCalls.filter(c => c[0] === 'updCol').pop()[2].automations[0].acts[2];
    return { d1, d3, lbl, minusOff: !minusOff, d4, lbl4: seg()[2].textContent, back, stepGone: st().length }; });
  ok('срок: «Завтра» → 1; «+N дн.» → 3 («+3 дн.»); «+» → 4 («+4 дн.»); снова «Завтра» → 1, шагов «−/+» нет',
    JSON.stringify([A4.d1, A4.d3, A4.d4, A4.back]) === '[{"k":"due","days":1},{"k":"due","days":3},{"k":"due","days":4},{"k":"due","days":1}]' && A4.lbl === '+3 дн.' && A4.lbl4 === '+N дн.' && A4.stepGone === 0, A4);
  await page.click('#pl-au .pl-au-rule:nth-of-type(1) .pl-au-add'); await page.keyboard.press('Escape'); await page.waitForTimeout(60);
  const A5 = await page.evaluate(() => ({ menu: !!document.querySelector('#pl-au .pl-au-menu'), focus: document.activeElement.classList.contains('pl-au-add'), modal: !!document.getElementById('pl-au') }));
  ok('Esc закрывает только меню, окно остаётся, фокус — на «Добавить действие»', !A5.menu && A5.focus && A5.modal, A5);
  await page.evaluate(() => pd2Close());
  await page.evaluate(async (w) => { plAuToastHide(); __plCalls.length = 0; await plMoveTask('b', w, null, null); await __w(150); }, WORK);
  const A6 = await page.evaluate(() => ({ due: __plDB.tasks.find(x => x.id === 'b').due_date, toast: (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent }));
  ok('«Звонок» → «В работе»: срок 11.12.2026 (завтра); подсказка в порядке действий: таймер, «Мой день», срок', A6.due === '2026-12-11' && A6.toast === '«Звонок» — таймер запущен, задача в «Моём дне», срок — завтра', A6);
  await page.click('#pl-atoast .pl-at-u'); await page.waitForTimeout(250);
  const A7 = await page.evaluate(() => ({ due: __plDB.tasks.find(x => x.id === 'b').due_date, my: __plDB.tasks.find(x => x.id === 'b').my_day, run: !!plRunning() }));
  ok('отмена: срок и «Мой день» «Звонка» — как были (пусто), таймер стоит', A7.due === null && A7.my === null && !A7.run, A7);

  console.log('\n[C] чек-лист и «закрыть подзадачи»');
  await page.evaluate(async (a) => { plAuOpen(a.TODAY); await __w(60); plAuPreset('review'); await __w(120); pd2Close();
    plAuOpen(a.DONE); await __w(60); plAuPreset('done'); await __w(120); pd2Close(); plAuToastHide(); __plCalls.length = 0;
    await plMoveTask('a', a.WORK, null, null); await __w(120); await plTimerStop(); plAuToastHide(); await plMoveTask('a', a.TODAY, null, null); await __w(150); }, { TODAY, DONE, WORK });
  const C1 = await page.evaluate(() => { const t = __plDB.tasks.find(x => x.id === 'a'); return { subs: t.subtasks.map(s => s.title + (s.done ? '+' : '-')), due: t.due_date, toast: (document.querySelector('#pl-atoast .pl-at-t') || {}).textContent }; });
  /* срок 11.12 «Отчёту» уже поставило правило «В работе» (в [A] к нему добавлен срок «завтра») — «Сегодня» его не меняет и про срок молчит;
     правило «уходит отсюда» «В работе» ничего не сделало (таймер не шёл) — в подсказке только «Сегодня» */
  ok('«Отчёт» → «Сегодня» («На проверке»): чек-лист без повтора «Текст» — 4 пункта; срок 11.12; подсказка «чек-лист: 2 пункта», правило колонки «Сегодня»',
    JSON.stringify(C1.subs) === '["Текст-","Черновик+","Ссылки-","Картинки-"]' && C1.due === '2026-12-11' && C1.toast === '«Отчёт» — чек-лист: 2 пунктаПравило колонки «Сегодня»', C1);
  await page.evaluate(async (d) => { plAuToastHide(); await plMoveTask('a', d, null, null); await __w(150); }, DONE);
  const C2 = await page.evaluate(() => { const t = __plDB.tasks.find(x => x.id === 'a'); return { subs: t.subtasks.map(s => s.done), toast: (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent, stop: __plCalls.filter(c => c[0] === 'timerStop').length }; });
  ok('«Отчёт» → «Готово»: все 4 подзадачи сделаны; таймер не шёл — про него ни слова', JSON.stringify(C2.subs) === '[true,true,true,true]' && C2.toast === '«Отчёт» — подзадачи закрыты', C2);

  console.log('\n[D] выключенное правило, удаление вторым нажатием, перенос внутри колонки, окно задачи');
  await page.evaluate(async (w) => { plAuToastHide(); plAuOpen(w); await __w(60); document.querySelector('#pl-au .pl-au-rule:nth-of-type(1) .pl-au-sw input').click(); await __w(120); }, WORK);
  const D1 = await page.evaluate((w) => { const last = __plCalls.filter(c => c[0] === 'updCol').pop(); const m = document.getElementById('pl-au');
    return { en: last[2].automations.map(r => r.enabled), sub: m.querySelector('.pl-au-sub').textContent.replace(/\s+/g, ' ').trim(), off: m.querySelector('.pl-au-rule').classList.contains('off'), lbl: m.querySelector('.pl-au-sw span:last-child').textContent,
      bolt: (document.querySelector('.pl-col[data-col="' + w + '"] .pl-cau') || {}).textContent, focus: document.activeElement.type === 'checkbox' }; }, WORK);
  ok('правило «попадает сюда» выключено: в базе enabled false/true, «1 правило включено», «выкл», ⚡ 1, фокус на переключателе',
    JSON.stringify(D1.en) === '[false,true]' && D1.sub === 'Колонка В работе · 1 правило включено' && D1.off && D1.lbl === 'выкл' && D1.bolt === '1' && D1.focus, D1);
  await page.evaluate(async (w) => { pd2Close(); __plCalls.length = 0; await plMoveTask('c', w, null, null); await __w(150); }, WORK);
  const D2 = await page.evaluate(() => ({ start: __plCalls.filter(c => c[0] === 'timerStart').length, toast: !!document.getElementById('pl-atoast') }));
  ok('выключенное правило не срабатывает: «Встреча» → «В работе» без таймера и подсказки', D2.start === 0 && !D2.toast, D2);
  await page.evaluate(async (w) => { plAuOpen(w); await __w(60); document.querySelector('#pl-au .pl-au-rule:nth-of-type(1) .pl-au-sw input').click(); await __w(120); pd2Close(); __plCalls.length = 0;
    const ids = plColTasks(w).map(t => t.id); await plMoveTask(ids[0], w, ids[ids.length - 1], null); await __w(150); }, WORK);
  const D3 = await page.evaluate(() => ({ start: __plCalls.filter(c => c[0] === 'timerStart').length, upd: __plCalls.filter(c => c[0] === 'updTask').length, toast: !!document.getElementById('pl-atoast') }));
  ok('перестановка внутри той же колонки правила не трогает', D3.start === 0 && D3.upd === 1 && !D3.toast, D3);
  await page.evaluate(async (i) => { __plCalls.length = 0; plTaskOpen('b'); await __w(120); document.getElementById('pl-col').value = i.TODAY; await plTaskSave(); await __w(60);
    plAuToastHide(); plTaskOpen('b'); await __w(120); document.getElementById('pl-col').value = i.WORK; await plTaskSave(); await __w(250); }, { TODAY, WORK });
  const D4 = await page.evaluate(() => ({ start: __plCalls.filter(c => c[0] === 'timerStart').map(c => c[1]), run: (plRunning() || {}).task_id, modal: !!document.querySelector('#ov-pd2.on'), toast: (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent }));
  ok('перенос в окне задачи: окно закрыто, правила «Сегодня» и «В работе» сработали — таймер на «Звонке»',
    JSON.stringify(D4.start) === '["b"]' && D4.run === 'b' && !D4.modal && /^«Звонок» — таймер запущен/.test(D4.toast || ''), D4);
  await page.evaluate(async () => { await plTimerStop(); plAuToastHide(); });
  const D5 = await page.evaluate(async (w) => { plAuOpen(w); await __w(60); const del = () => document.querySelectorAll('#pl-au .pl-au-rule .pl-sdel')[1];
    del().click(); await __w(60); const armed = del().getAttribute('aria-label'), n1 = PL.cols.find(c => c.id === w).automations.length;
    del().click(); await __w(120); const n2 = PL.cols.find(c => c.id === w).automations.length; pd2Close(); return { armed, n1, n2 }; }, WORK);
  ok('удаление правила — вторым нажатием («Нажмите ещё раз — правило удалится»): 2 → 2 → 1', D5.armed === 'Нажмите ещё раз — правило удалится' && D5.n1 === 2 && D5.n2 === 1, D5);

  console.log('\n[S] чужие данные — текстом; неизвестное в правилах — пропускается; база отказала — как было');
  const S = await page.evaluate(async (w) => { const c = PL.cols.find(x => x.id === w), was = c.name; c.name = '<b>Жир</b>';
    c.automations = [{ id: 'z1', on: 'leave', enabled: true, acts: [{ k: 'evil' }, { k: 'top' }, { k: 'day_add', extra: '<img src=x onerror=alert(1)>' }] }, { id: 'z2', on: 'fly', acts: [] }];
    const rules = plAuRules(c); plAuOpen(w); await __w(60); const chip = document.querySelector('#pl-au .pl-au-chip'); const r = { rules, chipB: !!chip.querySelector('b'), chip: chip.textContent };
    pd2Close(); c.name = was; c.automations = []; plPaint();
    const io = plIO(), upd = io.updCol; io.updCol = async () => { throw new Error('planner_auto_bad'); }; plAuOpen(w); await __w(60);
    document.querySelector('#pl-au .pl-au-pre:nth-child(3) button').click(); await __w(150); io.updCol = upd;
    r.after = PL.cols.find(x => x.id === w).automations; r.err = window.__toasts.slice(-1)[0]; r.btn = document.querySelector('#pl-au .pl-au-pre:nth-child(3) button').textContent; pd2Close(); return r; }, WORK);
  ok('из мусора остаётся одно правило «уходит отсюда» с «Мой день» (без «в начало» и неизвестного); имя колонки с тегами — текстом',
    JSON.stringify(strip(S.rules)) === '[{"on":"leave","enabled":true,"acts":[{"k":"day_add"}]}]' && !S.chipB && S.chip === '<b>Жир</b>', S);
  ok('база отказала — правила как были (пусто), ошибка показана, кнопка снова «Применить»', JSON.stringify(S.after) === '[]' && !!S.err && S.btn === 'Применить', S);

  console.log('\n[T] запуск таймера не удался — «Отменить» чужой (ручной) отрезок не трогает');
  /* «Встреча» в «Сегодня», на ней вручную идёт обычный таймер. Правило «В работе»: помодоро + «Мой день».
     База отказывает в запуске — на задаче остаётся ручной отрезок; подсказка — только про «Мой день»;
     «Отменить» возвращает «Мой день» и ручной отрезок не удаляет. */
  const T1 = await page.evaluate(async (a) => { await plMoveTask('c', a.TODAY, null, null); await __w(100); plAuToastHide();
    await plTimerStart('c', 'timer'); const manual = plRunning().id;
    const col = PL.cols.find(x => x.id === a.WORK); col.automations = [{ id: 'k1', on: 'enter', enabled: true, acts: [{ k: 'timer', mode: 'pomodoro' }, { k: 'day_add' }] }];
    const io = plIO(), ts = io.timerStart; io.timerStart = async () => { throw new Error('planner_timer_busy'); };
    __plCalls.length = 0; await plMoveTask('c', a.WORK, null, null); await __w(150); io.timerStart = ts;
    const r = { toast: (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent, my: __plDB.tasks.find(x => x.id === 'c').my_day };
    document.querySelector('#pl-atoast .pl-at-u').click(); await __w(250);
    r.del = __plCalls.filter(c => c[0] === 'delLog').length; r.manual = __plDB.logs.some(l => l.id === manual); r.run = (plRunning() || {}).id === manual;
    r.myAfter = __plDB.tasks.find(x => x.id === 'c').my_day; await plTimerStop(); col.automations = []; plPaint(); plAuToastHide(); return r; }, { TODAY, WORK });
  ok('запуск помодоро не удался: подсказка только «задача в «Моём дне»»; «Отменить» вернула «Мой день», ручной отрезок цел и идёт, delLog не звали',
    T1.toast === '«Встреча» — задача в «Моём дне»' && T1.my === '2026-12-10' && T1.myAfter === null && T1.del === 0 && T1.manual && T1.run, T1);

  console.log('\n[F] поля: приоритет, сфера, в конец / в начало колонки; повторяющаяся задача; поля из окна задачи');
  /* «В работе», попадает сюда: приоритет «Срочно», сфера «Карьера», в конец колонки. В «В работе» сейчас «Встреча» и «Звонок».
     «Встреча» → «Сегодня» → снова «В работе» (сверху) → встаёт последней. */
  const F1 = await page.evaluate(async (a) => { const car = PL.cats.find(x => x.name === 'Карьера');
    __rules(a.WORK, [{ id: 'f1', on: 'enter', enabled: true, acts: [{ k: 'prio', v: 'urgent' }, { k: 'cat', v: car.id }, { k: 'bottom' }] }]);
    await plMoveTask('c', a.TODAY, null, null); await __w(100); plAuToastHide(); __plCalls.length = 0; await plMoveTask('c', a.WORK, null, null); await __w(150);
    const t = __plDB.tasks.find(x => x.id === 'c'), order = plColTasks(a.WORK).map(x => x.id);
    const r = { prio: t.priority, cat: t.category_id === car.id, last: order[order.length - 1], toast: (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent };
    __rules(a.WORK, [{ id: 'f2', on: 'enter', enabled: true, acts: [{ k: 'top' }] }]); plAuToastHide();
    const ids = plColTasks(a.TODAY).map(x => x.id); await plMoveTask('b', a.TODAY, ids[ids.length - 1] || null, null); await __w(100); plAuToastHide();
    const w = plColTasks(a.WORK).map(x => x.id); await plMoveTask('b', a.WORK, w[w.length - 1], null); await __w(150);
    r.first = plColTasks(a.WORK)[0].id; r.toast2 = (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent; plAuToastHide(); return r; }, { TODAY, WORK });
  ok('«Встреча» → «В работе»: приоритет «Срочно», сфера «Карьера», последняя в колонке; подсказка в порядке действий',
    F1.prio === 'urgent' && F1.cat && F1.last === 'c' && F1.toast === '«Встреча» — приоритет — Срочно, сфера — Карьера, в конце колонки', F1);
  ok('«в начало колонки»: «Звонок», брошенный в конец, встал первым', F1.first === 'b' && F1.toast2 === '«Звонок» — в начале колонки', F1);
  const F2 = await page.evaluate(async (a) => {  __rules(a.WORK, [{ id: 'f3', on: 'enter', enabled: true, acts: [{ k: 'due_clear' }] }]);
    __plDB.tasks.push({ id: 'r1', title: 'Зарядка', column_id: a.TODAY, pos: 9, subtasks: [], links: [], due_date: '2026-12-10', due_time: null, recur: { freq: 'daily' }, my_day: null, completed_at: null, created_at: '2026-12-01T10:00:00+05:00' });
    await plLoad(true); plPaint(); __plCalls.length = 0; await plMoveTask('r1', a.WORK, null, null); await __w(150);
    const r = { due: __plDB.tasks.find(x => x.id === 'r1').due_date, toast: !!document.getElementById('pl-atoast'), upd: __plCalls.filter(c => c[0] === 'updTask').length };
    __rules(a.WORK, [{ id: 'f4', on: 'enter', enabled: true, acts: [{ k: 'due', days: 1 }, { k: 'prio', v: 'important' }] }]);
    await plMoveTask('c', a.TODAY, null, null); await __w(150); plAuToastHide(); __task('c', { due_date: null, priority: null });
    plTaskOpen('c'); await __w(120); plRecurSetDate('2026-12-18'); document.getElementById('pl-col').value = a.WORK; await plTaskSave(); await __w(250);   // одно сохранение: свой срок + другая колонка
    const t = __plDB.tasks.find(x => x.id === 'c'); r.dlgDue = t.due_date; r.dlgPrio = t.priority; r.dlgToast = (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent; plAuToastHide(); return r; }, { TODAY, WORK });
  ok('«снять срок» у повторяющейся задачи не трогает срок: правило молчит, лишней записи нет', F2.due === '2026-12-10' && !F2.toast && F2.upd === 1, F2);
  ok('в окне задачи поставили срок 18.12 и перенесли в «В работе» (срок «завтра» + «Важно»): срок остался 18.12, приоритет поставлен',
    F2.dlgDue === '2026-12-18' && F2.dlgPrio === 'important' && F2.dlgToast === '«Встреча» — приоритет — Важно', F2);

  console.log('\n[Q] очередь: быстрые переносы, «Мой день», выход посреди срабатывания, Ctrl+Z, отмена только своего');
  const Q1 = await page.evaluate(async (a) => { 
    __rules(a.WORK, [{ id: 'q1', on: 'enter', enabled: true, acts: [{ k: 'timer', mode: 'timer' }] }, { id: 'q2', on: 'leave', enabled: true, acts: [{ k: 'timer_stop' }] }]);
    await plMoveTask('b', a.TODAY, null, null); await __w(150); plAuToastHide(); __plCalls.length = 0;
    plMoveTask('b', a.WORK, null, null); plMoveTask('b', a.INBOX, null, null); await __w(700);
    const seq = __plCalls.filter(c => /^timer/.test(c[0])).map(c => c[0]); return { seq, run: !!plRunning(), col: __plDB.tasks.find(x => x.id === 'b').column_id === a.INBOX }; }, { TODAY, WORK, INBOX });
  ok('«Звонок» → «В работе» → «Входящие» без ожидания: сначала старт, потом стоп; в конце таймер стоит, задача во «Входящих»',
    JSON.stringify(Q1.seq) === '["timerStart","timerStop"]' && !Q1.run && Q1.col, Q1);
  const Q2 = await page.evaluate(async (a) => { plAuToastHide(); const t = PL.tasks.find(x => x.id === 'b'); await plMoveTask('b', a.WORK, null, null); await __w(150); await plTimerStop(); plAuToastHide();
    await plDaySet('b', true); await __w(60); __plCalls.length = 0; await plDayDone('b'); await __w(150); plAuToastHide(); const n1 = __plCalls.filter(c => c[0] === 'timerStart').length;
    await plDayDone('b'); await __w(200); return { n1, starts: __plCalls.filter(c => c[0] === 'timerStart').length, col: __plDB.tasks.find(x => x.id === 'b').column_id === a.WORK, toast: !!document.getElementById('pl-atoast') }; }, { WORK });
  ok('«Мой день»: «Звонок» отметили и сняли отметку — вернулся в «В работе», но правило «попадает сюда» не запустило таймер', Q2.n1 === 0 && Q2.starts === 0 && Q2.col && !Q2.toast, Q2);
  const Q3 = await page.evaluate(async (a) => {  __rules(a.WORK, [{ id: 'q3', on: 'enter', enabled: true, acts: [{ k: 'day_add' }, { k: 'timer', mode: 'timer' }] }]);
    await plMoveTask('c', a.TODAY, null, null); await __w(120); plAuToastHide(); __task('c', { my_day: null });   // чтобы правилу было что менять
    const io = plIO(), upd = io.updTask; io.updTask = async (i, p) => { if (p && 'my_day' in p) { await __w(250); } return upd.call(io, i, p); };
    __plCalls.length = 0; const run = plMoveTask('c', a.WORK, null, null); await __w(120); PL.gen = (PL.gen || 0) + 1;   // как выход: поколение сменилось
    await run; await __w(350); io.updTask = upd;
    const r = { starts: __plCalls.filter(c => c[0] === 'timerStart').length, toast: !!document.getElementById('pl-atoast') };
    await plLoad(true); plPaint(); await __w(100); return r; }, { TODAY, WORK });
  ok('сменился человек посреди срабатывания — таймер не запущен, подсказки нет', Q3.starts === 0 && !Q3.toast, Q3);
  const Q4 = await page.evaluate(async (a) => { if (plRunning()) await plTimerStop(); await plMoveTask('c', a.TODAY, null, null); await __w(120); plAuToastHide(); __task('c', { my_day: null }); __plCalls.length = 0;
    await plMoveTask('c', a.WORK, null, null); await __w(150); document.body.focus(); return { toast: !!document.getElementById('pl-atoast'), my: __plDB.tasks.find(x => x.id === 'c').my_day }; }, { TODAY, WORK });
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  const Q5 = await page.evaluate(() => ({ toast: !!document.getElementById('pl-atoast'), my: __plDB.tasks.find(x => x.id === 'c').my_day, logs: __plDB.logs.filter(l => l.task_id === 'c' && !l.ended_at).length, del: __plCalls.filter(c => c[0] === 'delLog').length }));
  ok('Ctrl+Z, пока видна подсказка, — то же, что «Отменить»: «Мой день» снят, запись таймера удалена', Q4.toast && Q4.my === '2026-12-10' && !Q5.toast && Q5.my !== '2026-12-10' && Q5.logs === 0 && Q5.del === 1, { Q4, Q5 });
  const Q6 = await page.evaluate(async (a) => { 
    const t = PL.tasks.find(x => x.id === 'c'); await plIO().updTask('c', { subtasks: [{ id: 'u1', title: 'Один', done: false }, { id: 'u2', title: 'Два', done: false }] }); await plLoad(true); plPaint();
    await plMoveTask('c', a.DONE, null, null); await __w(150);
    const mine = [{ id: 'u1', title: 'Один', done: false }, { id: 'u2', title: 'Два', done: true }]; plReplaceTask(await plIO().updTask('c', { subtasks: mine }));
    document.querySelector('#pl-atoast .pl-at-u').click(); await __w(250);
    return { subs: __plDB.tasks.find(x => x.id === 'c').subtasks.map(s => s.done) }; }, { DONE });
  ok('«Отменить» не затирает то, что человек поменял после правила: подзадачи «Встречи» — как он их отметил', JSON.stringify(Q6.subs) === '[false,true]', Q6);

  console.log('\n[J] база отдаёт подзадачи с ключами в своём порядке ({id,done,title})');
  /* «Отчёт» в «Готово» уже сделан; берём «Встречу» (подзадачи «Один», «Два»). Правило «Готово» — «закрыть подзадачи».
     Перенос окном задачи (подзадачи в окне не трогали) → обе закрыты. Потом правило «Сегодня» — чек-лист «Ссылки»; «Отменить» его убирает. */
  const J = await page.evaluate(async (a) => { plAuToastHide(); if (plRunning()) await plTimerStop();
    await plMoveTask('c', a.TODAY, null, null); await __w(150); plAuToastHide();
    __task('c', { subtasks: [{ id: 'j1', title: 'Один', done: false }, { id: 'j2', title: 'Два', done: false }] }); await plLoad(true); plPaint();
    const keys = Object.keys(PL.tasks.find(x => x.id === 'c').subtasks[0]).join(',');
    plTaskOpen('c'); await __w(120); document.getElementById('pl-col').value = a.DONE; await plTaskSave(); await __w(250);
    const r = { keys, done: __plDB.tasks.find(x => x.id === 'c').subtasks.map(s => s.done), toast: (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent }; plAuToastHide();
    __rules(a.TODAY, [{ id: 'j3', on: 'enter', enabled: true, acts: [{ k: 'check', items: ['Ссылки'] }] }]);
    await plDayDone('c'); await __w(150); plAuToastHide();                          // снять «сделано» — вернётся без правил
    await plMoveTask('c', a.INBOX, null, null); await __w(120); plAuToastHide(); await plMoveTask('c', a.TODAY, null, null); await __w(150);
    r.added = __plDB.tasks.find(x => x.id === 'c').subtasks.map(s => s.title); document.querySelector('#pl-atoast .pl-at-u').click(); await __w(250);
    r.after = __plDB.tasks.find(x => x.id === 'c').subtasks.map(s => s.title); return r; }, { TODAY, DONE, INBOX });
  ok('ключи подзадач из базы — {id,done,title}; перенос окном в «Готово»: обе подзадачи закрыты правилом', J.keys === 'id,done,title' && JSON.stringify(J.done) === '[true,true]' && J.toast === '«Встреча» — подзадачи закрыты', J);
  ok('чек-лист «Ссылки» добавлен правилом и убран «Отменить»', JSON.stringify(J.added) === '["Один","Два","Ссылки"]' && JSON.stringify(J.after) === '["Один","Два"]', J);

  console.log('\n[O] окно: фокус после закрытия, очередь сохранений, шапки колонок');
  const O1 = await page.evaluate(async (a) => {  __rules(a.WORK, [{ id: 'o1', on: 'enter', enabled: true, acts: [{ k: 'due', days: 2 }] }]); plPaint(); await __w(50);
    const bolt = document.querySelector('.pl-col[data-col="' + a.WORK + '"] .pl-cau'); bolt.focus(); bolt.click(); await __w(150);
    document.querySelector('#pl-au .pl-au-rule .pl-au-sw input').click(); await __w(150);
    document.querySelector('#pl-au .pl-au-rule .pl-au-sw input').click(); await __w(150);
    const stale = !bolt.isConnected; pd2Close(); await __w(80); const ae = document.activeElement;
    return { stale, back: !!ae && (ae.classList.contains('pl-cau') || ae.classList.contains('pl-cmenu')) && ae.closest('.pl-col').dataset.col === a.WORK }; }, { WORK });
  ok('открыли окно с ⚡, правило переключили (доска перерисована), закрыли — фокус снова на ⚡ этой колонки', O1.stale && O1.back, O1);
  const O2 = await page.evaluate(async (a) => { plAuOpen(a.WORK); await __w(120);
    const io = plIO(), upd = io.updCol; let first = true; io.updCol = async (i, p) => { if (first) { first = false; await __w(300); } return upd.call(io, i, p); };
    const plus = () => [...document.querySelectorAll('#pl-au .pl-au-step button')].pop();
    plus().click(); await __w(20); plus().click(); await __w(20); plus().click(); await __w(900); io.updCol = upd;
    const r = { db: __plDB.cols.find(x => x.id === a.WORK).automations[0].acts[0].days, ui: PL.cols.find(x => x.id === a.WORK).automations[0].acts[0].days, lbl: document.querySelector('#pl-au .pl-au-seg button:last-child').textContent };
    pd2Close(); return r; }, { WORK });
  ok('«+» три раза подряд, первый ответ базы задержан: в базе и на экране 5 дней («+5 дн.»), а не 3', O2.db === 5 && O2.ui === 5 && O2.lbl === '+5 дн.', O2);
  const O3 = await page.evaluate(() => { const h = [...document.querySelectorAll('.pl-colh')].map(e => Math.round(e.getBoundingClientRect().height)), n = [...document.querySelectorAll('.pl-col')].map(c => Math.round(c.querySelector('.pl-cname').getBoundingClientRect().top - c.querySelector('.pl-colh').getBoundingClientRect().top));
    document.getElementById('toast').classList.add('on'); plAuToast({ id: 'c', before: {}, after: {} }, 'Тест', ['таймер запущен'], [PL.cols[0]]); const b1 = getComputedStyle(document.getElementById('pl-atoast')).bottom;
    document.getElementById('toast').classList.remove('on'); const b0 = getComputedStyle(document.getElementById('pl-atoast')).bottom; plAuToastHide(); return { h, n, b0, b1 }; });
  ok('шапки всех колонок одной высоты, названия на одном уровне (подсказка «Входящих» не раздувает шапку)', new Set(O3.h).size === 1 && new Set(O3.n).size === 1, O3);
  ok('обычная подсказка кабинета на экране — подсказка правила поднимается над ней (32 → 96 px)', O3.b0 === '32px' && O3.b1 === '96px', O3);

  console.log('\n[G] «пускать сюда, только если…» — условия входа');
  /* новые задачи во «Входящих»: g1 «Без срока» (ни срока, ни сферы), g2 «С подзадачами» (срок 12.12, подзадачи 1 из 2 сделана),
     g3 «Три пункта» (срок, подзадачи 1 из 3). У «Готово» — правила набора «Готово» (стоп таймера + закрыть подзадачи). */
  const G0 = await page.evaluate(async (a) => { if (plRunning()) await plTimerStop(); plAuToastHide();
    const T = (id, o) => __plDB.tasks.push(Object.assign({ id, subtasks: [], links: [], description: null, due_date: null, due_time: null, priority: null, difficulty: null, category_id: null, completed_at: null, my_day: null, my_day_pos: 0, created_at: '2026-12-01T10:00:00+05:00', column_since: '2026-12-01T10:00:00+05:00', pos: 50, column_id: a.INBOX }, o));
    T('g1', { title: 'Без срока' }); T('g2', { title: 'С подзадачами', due_date: '2026-12-12', subtasks: [{ id: 'q1', title: 'А', done: true }, { id: 'q2', title: 'Б', done: false }] });
    T('g3', { title: 'Три пункта', due_date: '2026-12-12', subtasks: [{ id: 'w1', title: 'А', done: true }, { id: 'w2', title: 'Б', done: false }, { id: 'w3', title: 'В', done: false }] });
    __rules(a.WORK, []); __rules(a.TODAY, []); plAuOpen(a.DONE); await __w(120); plAuPreset('done'); await __w(60); plAuPreset('done'); await __w(150); pd2Close();
    await plLoad(true); plPaint(); await __w(80);
    const keep = PL.cols.map(c => c.gates); PL.cols.forEach(c => { delete c.gates; }); plAuOpen(a.DONE); await __w(120);
    const r = { dis: [...document.querySelectorAll('#pl-au .pl-au-gate input')].map(i => i.disabled), tag: document.querySelector('#pl-au .pl-au-gtag').textContent };
    pd2Close(); PL.cols.forEach((c, i) => { c.gates = keep[i]; }); plPaint(); return r; }, { INBOX, TODAY, WORK, DONE });
  ok('без поля gates в базе: блок «Пускать сюда…» неактивен, метка «скоро»', JSON.stringify(G0.dis) === '[true,true,true]' && G0.tag === 'скоро', G0);
  const G1 = await page.evaluate(async (a) => { plAuOpen(a.DONE); await __w(120); const m = () => document.getElementById('pl-au');
    const r = { dis: [...m().querySelectorAll('.pl-au-gate input')].map(i => i.disabled), tag: m().querySelector('.pl-au-gtag').textContent };
    __plCalls.length = 0; [...m().querySelectorAll('.pl-au-gk')].find(l => /срок/.test(l.textContent)).querySelector('input').click(); await __w(150);
    const last = __plCalls.filter(c => c[0] === 'updCol').pop(); r.saved = last && last[1] === a.DONE ? last[2] : null; r.tag2 = m().querySelector('.pl-au-gtag').textContent;
    r.sub = m().querySelector('.pl-au-sub').textContent.replace(/\s+/g, ' ').trim(); r.focus = document.activeElement.dataset.auf; pd2Close(); await __w(50);
    const b = document.querySelector('.pl-col[data-col="' + a.DONE + '"] .pl-cau'); r.badge = b ? { lock: !!b.querySelector('.pl-cau-l'), num: (b.querySelector('span') || {}).textContent, lbl: b.getAttribute('aria-label') } : null; return r; }, { DONE });
  ok('у «Готово» условий нет: флажки живые, «выключено»; «Есть срок» → в базе gates [due], «1 условие», фокус на флажке',
    JSON.stringify(G1.dis) === '[false,false,false]' && G1.tag === 'выключено' && JSON.stringify(G1.saved) === '{"gates":["due"]}' && G1.tag2 === '1 условие' && G1.focus === 'gate:due', G1);
  /* набор «Готово» — одно правило «попадает сюда» с двумя действиями */
  ok('подзаголовок «… · вход по условиям»; на колонке ⚡ 1 и замок, подпись для диктора', /1 правило включено · вход по условиям$/.test(G1.sub) && G1.badge && G1.badge.lock && G1.badge.num === '1' && G1.badge.lbl === 'Автоматизация колонки «Готово»: 1 правило, вход по условиям', G1);
  const G2 = await page.evaluate(async (a) => { __plCalls.length = 0; const r0 = await _plMoveTask('g1', a.DONE, null, null); await __w(50);
    const ts = document.getElementById('pl-atoast'), col = document.querySelector('.pl-col[data-col="' + a.DONE + '"]');
    return { r0, col: __plDB.tasks.find(x => x.id === 'g1').column_id === a.INBOX, upd: __plCalls.filter(c => c[0] === 'updTask').length,
      toast: ts ? ts.querySelector('.pl-at-t b').textContent + ' / ' + ts.querySelector('.pl-at-t span').textContent : null, btns: ts ? [...ts.querySelectorAll('button')].map(x => x.textContent) : [],
      flash: col.classList.contains('pl-gate-no'), cardHome: !!document.querySelector('.pl-col[data-col="' + a.INBOX + '"] .pl-card[data-tid="g1"]') }; }, { INBOX, DONE });
  ok('«Без срока» → «Готово» (нужен срок): переноса нет, в базу ничего, карточка во «Входящих», колонка подсвечена',
    G2.r0 === 'gate' && G2.col && G2.upd === 0 && G2.cardHome && G2.flash, G2);
  ok('подсказка: «Без срока» не пустили в «Готово» / Не хватает: срок; кнопки «Открыть задачу», «Настроить»',
    G2.toast === '«Без срока» не пустили в «Готово» / Не хватает: срок' && JSON.stringify(G2.btns) === '["Открыть задачу","Настроить"]', G2);
  await page.click('#pl-atoast .pl-at-u'); await page.waitForTimeout(150);
  const G3 = await page.evaluate(() => ({ open: typeof _plEdit !== 'undefined' && _plEdit === 'g1', toast: !!document.getElementById('pl-atoast') }));
  ok('«Открыть задачу» — окно этой задачи', G3.open && !G3.toast, G3);
  const G4 = await page.evaluate(async (a) => { pd2Close(); await __w(50); __gates(a.DONE, ['subs_done', 'due']); plAuOpen(a.DONE); await __w(120);
    const notes = [...document.querySelectorAll('#pl-au .pl-au-gate .pl-au-gn')].map(x => x.textContent); pd2Close();
    __plCalls.length = 0; await plMoveTask('g2', a.DONE, null, null); await __w(200);
    const t = __plDB.tasks.find(x => x.id === 'g2'); const r = { notes, col: t.column_id === a.DONE, subs: t.subtasks.map(s => s.done), toast: (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent }; plAuToastHide();
    __gates(a.TODAY, ['subs_done']); await plMoveTask('g3', a.TODAY, null, null); await __w(80);
    r.g3 = (document.querySelector('#pl-atoast .pl-at-t span') || {}).textContent; r.g3col = __plDB.tasks.find(x => x.id === 'g3').column_id === a.INBOX; plAuToastHide();
    __gates(a.WORK, ['cat']); await plMoveTask('g3', a.WORK, null, null); await __w(80); r.cat = (document.querySelector('#pl-atoast .pl-at-t span') || {}).textContent; plAuToastHide(); return r; }, { INBOX, TODAY, WORK, DONE });
  ok('«Готово»: подзадачи закроет правило колонки — в окне так и сказано; «С подзадачами» (1 из 2, срок есть) пущена, обе закрыты',
    G4.notes[0] === 'Правила этой колонки выполнят сами: все подзадачи закрыты — такие задачи пускаем.' && G4.col && JSON.stringify(G4.subs) === '[true,true]' && G4.toast === '«С подзадачами» — подзадачи закрыты', G4);
  ok('«Сегодня» с условием подзадач: «Три пункта» не пущена — «закрыть подзадачи (1 из 3)»; «В работе» с условием сферы — «сфера»',
    G4.g3 === 'Не хватает: закрыть подзадачи (1 из 3)' && G4.g3col && G4.cat === 'Не хватает: сфера', G4);
  const G5 = await page.evaluate(async (a) => { __plCalls.length = 0; window.__toasts.length = 0; plTaskOpen('g1'); await __w(120); document.getElementById('pl-col').value = a.DONE; await plTaskSave(); await __w(80);
    const r = { msg: window.__toasts.slice(-1)[0], open: !!document.querySelector('#ov-pd2.on') && _plEdit === 'g1', upd: __plCalls.filter(c => c[0] === 'updTask').length };
    plRecurSetDate('2026-12-20'); document.getElementById('pl-col').value = a.DONE; await plTaskSave(); await __w(200);
    const t = __plDB.tasks.find(x => x.id === 'g1'); r.col = t.column_id === a.DONE; r.due = t.due_date; r.closed = !document.querySelector('#ov-pd2.on'); plAuToastHide(); return r; }, { DONE });
  ok('окно задачи: «Готово» без срока — «В «Готово» не пустит: не хватает — срок», окно открыто, ничего не сохранено', G5.msg === 'В «Готово» не пустит: не хватает — срок' && G5.open && G5.upd === 0, G5);
  ok('дописали срок 20.12 в том же окне — сохранено, задача в «Готово», окно закрыто', G5.col && G5.due === '2026-12-20' && G5.closed, G5);
  const G6 = await page.evaluate(async (a) => { __gates(a.INBOX, ['cat']); await plDayDone('g1'); await __w(200);    // сняли «сделано»: возврат во «Входящие» — условия не проверяются
    const r = { back: __plDB.tasks.find(x => x.id === 'g1').column_id === a.INBOX, toast: !!document.getElementById('pl-atoast') };
    __gates(a.INBOX, []); __task('g1', { due_date: null }); await plDaySet('g1', true); await __w(60); const live0 = (document.getElementById('pl-tlive') || {}).textContent;
    await plDayDone('g1'); await __w(150);
    r.done = __plDB.tasks.find(x => x.id === 'g1').column_id === a.DONE; r.toast2 = (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent; r.live = (document.getElementById('pl-tlive') || {}).textContent; r.live0 = live0;
    plAuToastHide(); [a.INBOX, a.TODAY, a.WORK, a.DONE].forEach(c => __gates(c, [])); plPaint(); return r; }, { INBOX, TODAY, WORK, DONE });
  ok('снятие «сделано» возвращает во «Входящие», хоть там и условие «сфера» — возврат не проверяется', G6.back && !G6.toast, G6);
  ok('«Мой день»: «сделано» задачи без срока не пускают в «Готово» — подсказка и диктор «не пустили … не хватает — срок», «снова в работе» не звучит',
    !G6.done && G6.toast2 === '«Без срока» не пустили в «Готово»' && G6.live === '«Без срока» не пустили в «Готово»: не хватает — срок', G6);

  console.log('\n[G2] условия: «Отменить», поля из окна, архивная сфера, клавиатура, сохранение');
  /* «Готово»: набор «Готово» (закрыть подзадачи) + условие «подзадачи закрыты». «Три пункта» (1 из 3) во «Входящих» → пущена (правило закрыло);
     «Отменить» — подзадачи снова 1 из 3, и без правила в «Готово» нельзя — задача вернулась во «Входящие». */
  const H1 = await page.evaluate(async (a) => { __gates(a.DONE, ['subs_done']); await plMoveTask('g3', a.INBOX, null, null); await __w(100); plAuToastHide();
    await plMoveTask('g3', a.DONE, null, null); await __w(200); const r = { inDone: __plDB.tasks.find(x => x.id === 'g3').column_id === a.DONE };
    document.querySelector('#pl-atoast .pl-at-u').click(); await __w(300);
    const t = __plDB.tasks.find(x => x.id === 'g3'); r.back = t.column_id === a.INBOX; r.subs = t.subtasks.map(s => s.done); r.done = !!t.completed_at; r.live = (document.getElementById('pl-tlive') || {}).textContent; return r; }, { INBOX, DONE });
  ok('пустило правило («закрыть подзадачи»), «Отменить» — подзадачи как были (1 из 3) и задача вернулась во «Входящие»: без правила в «Готово» нельзя',
    H1.inDone && H1.back && JSON.stringify(H1.subs) === '[true,false,false]' && !H1.done && H1.live === 'Правило отменено — «Три пункта» вернулась в «Входящие»: без него в «Готово» не пускают', H1);
  const H2 = await page.evaluate(async (a) => { __plCalls.length = 0; window.__toasts.length = 0; plTaskOpen('g3'); await __w(120);
    window._pdSub = (window._pdSub || []).map(x => Object.assign({}, x, { done: false })); if (typeof pdSubRender === 'function') pdSubRender();   // в окне сняли все отметки подзадач
    document.getElementById('pl-col').value = a.DONE; await plTaskSave(); await __w(100);
    const r = { msg: window.__toasts.slice(-1)[0], open: !!document.querySelector('#ov-pd2.on'), upd: __plCalls.filter(c => c[0] === 'updTask').length, live: (document.getElementById('pl-tlive') || {}).textContent }; pd2Close(); return r; }, { DONE });
  ok('в окне сняли отметки подзадач и выбрали «Готово»: правило «закрыть подзадачи» не перебивает руку — «не пустит … (0 из 3)», окно открыто, диктор сказал',
    H2.msg === 'В «Готово» не пустит: не хватает — закрыть подзадачи (0 из 3)' && H2.open && H2.upd === 0 && H2.live === H2.msg, H2);
  const H3 = await page.evaluate(async (a) => { const fam = PL.cats[0]; __gates(a.WORK, ['cat']); __task('g3', { category_id: fam.id }); fam.archived_at = '2026-12-01T00:00:00Z';
    await plMoveTask('g3', a.WORK, null, null); await __w(80); const r = { gate: (document.querySelector('#pl-atoast .pl-at-t span') || {}).textContent }; plAuToastHide();
    __rules(a.WORK, [{ id: 'h3', on: 'enter', enabled: true, acts: [{ k: 'cat', v: fam.id }] }]); __task('g3', { category_id: null });
    await plMoveTask('g3', a.WORK, null, null); await __w(80); r.rule = (document.querySelector('#pl-atoast .pl-at-t span') || {}).textContent; plAuToastHide();
    fam.archived_at = null; __rules(a.WORK, []); __gates(a.WORK, []); return r; }, { WORK });
  ok('сфера в архиве не считается: ни у задачи, ни в правиле «поставить сферу» — «не хватает: сфера»', H3.gate === 'Не хватает: сфера' && H3.rule === 'Не хватает: сфера', H3);
  const H4 = await page.evaluate(async (a) => { __gates(a.TODAY, ['due']); __task('g1', { due_date: null }); await plMoveTask('g1', a.INBOX, null, null); await __w(80); plAuToastHide(); plSetView('board'); await __w(80);
    const card = document.querySelector('.pl-card[data-tid="g1"]'); card.focus(); return true; }, { INBOX, TODAY });
  await page.keyboard.press('Alt+ArrowRight'); await page.waitForTimeout(200);
  const H5 = await page.evaluate((a) => ({ col: __plDB.tasks.find(x => x.id === 'g1').column_id === a.INBOX, focus: (document.activeElement.dataset || {}).tid, toast: (document.querySelector('#pl-atoast .pl-at-t b') || {}).textContent }), { INBOX });
  ok('клавиатура Alt+→ «Без срока» в «Сегодня» (нужен срок): осталась во «Входящих», фокус на карточке, подсказка «не пустили»', H5.col && H5.focus === 'g1' && H5.toast === '«Без срока» не пустили в «Сегодня»', H5);
  const H6 = await page.evaluate(async (a) => { plAuToastHide(); __gates(a.TODAY, []); __rules(a.DONE, []); __gates(a.DONE, []); await plLoad(true); plPaint();
    plAuOpen(a.DONE); await __w(120); const io = plIO(), upd = io.updCol;
    io.updCol = async (i, p) => { const row = await upd.call(io, i, p); if ('automations' in p) await __w(300); return row; };   // база записала сразу, ответ (со старыми gates) — позже
    plAuPreset('done'); await __w(20); plGateSet('due', true); await __w(700); io.updCol = upd;
    const r = { gUi: PL.cols.find(x => x.id === a.DONE).gates, gDb: __plDB.cols.find(x => x.id === a.DONE).gates, rUi: PL.cols.find(x => x.id === a.DONE).automations.length, rDb: __plDB.cols.find(x => x.id === a.DONE).automations.length };
    window.__toasts.length = 0; io.updCol = async () => { throw new Error('planner_gate_bad'); }; plGateSet('cat', true); await __w(150); io.updCol = upd;
    r.after = PL.cols.find(x => x.id === a.DONE).gates; r.err = window.__toasts.slice(-1)[0]; r.box = [...document.querySelectorAll('#pl-au .pl-au-gate input')].map(i => i.checked); pd2Close(); return r; }, { TODAY, DONE });
  ok('правила и условия сохраняются разными запросами — ответ на правила (задержан) не затирает условия: на экране и в базе gates [due], 1 правило',
    JSON.stringify(H6.gUi) === '["due"]' && JSON.stringify(H6.gDb) === '["due"]' && H6.rUi === 1 && H6.rDb === 1, H6);
  ok('база отказала в условиях — как подтверждено ([due]), ошибка показана, флажки как в базе', JSON.stringify(H6.after) === '["due"]' && !!H6.err && JSON.stringify(H6.box) === '[false,true,false]', H6);
  await page.evaluate(async (a) => { __gates(a.DONE, []); __rules(a.DONE, []); plPaint(); }, { DONE });

  console.log('\n[Ph] телефон 390 px');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
  const Ph = await page.evaluate(async (w) => { plAuOpen(w); await __w(60); plAuPreset('work'); await __w(120); plAuAdd(0, 'due'); await __w(100); plAuPick(0, 2, 'days', 'n'); await __w(100);
    plAuAdd(0, 'prio'); await __w(100);
    const m = document.getElementById('pl-au'), r = { sw: m.scrollWidth, cw: m.clientWidth, doc: document.documentElement.scrollWidth };
    const acts = [...m.querySelectorAll('.pl-au-act')]; r.inside = acts.every(li => { const lb = li.getBoundingClientRect(); return [...li.children].every(ch => { const b = ch.getBoundingClientRect(); return b.left >= lb.left - 0.5 && b.right <= lb.right + 0.5; }); });
    pd2Close();
    const hs = [...document.querySelectorAll('.pl-colh')].map(e => Math.round(e.getBoundingClientRect().height)); r.hdr = new Set(hs).size;
    __plCalls.length = 0; await plMoveTask('c', __C('Входящие'), null, null); await __w(80); plAuToastHide(); await plMoveTask('c', w, null, null); await __w(150);
    const ts = document.getElementById('pl-atoast'), tb = ts.getBoundingClientRect(), tab = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mtab-h')) || 58;
    r.toastBottom = Math.round(innerHeight - tb.bottom); r.tab = tab; r.toastW = Math.round(tb.width); r.btnVis = [...ts.querySelectorAll('button')].every(x => { const bb = x.getBoundingClientRect(); return bb.bottom <= innerHeight - tab && bb.right <= innerWidth; });
    await plTimerStop(); plAuToastHide(); return r; }, WORK);
  ok('окно автоматизации не шире экрана; подсказка над нижним меню (≥ 58 px от низа), во всю ширину, кнопки видны',
    Ph.sw <= Ph.cw && Ph.doc <= 390 && Ph.toastBottom >= 58 && Ph.toastW === 366 && Ph.btnVis, Ph);
  ok('на телефоне всё внутри карточек действий (таймер, срок, приоритет); шапки колонок одной высоты', Ph.inside && Ph.hdr === 1, Ph);
  await page.setViewportSize({ width: 1600, height: 1000 });

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
