/* probe_plparse — Планёрка: быстрый ввод одной строкой.

   «Сейчас» — четверг 10 декабря 2026, 12:00, часы — Ташкент.
   Сферы: шесть из шаблона (Семья, Карьера, Здоровье, Финансы, Учёба, Отдых)
   + «Личное развитие», «Ремонт», «Ремесло» и «Старое» (в архиве).

   Ожидания посчитаны на бумаге:
     день недели — ближайший ПОСЛЕ сегодня: «в четверг» в четверг = 17.12;
     дата без года, что уже прошла, — в следующем году: 05.01 → 2027-01-05;
     время без даты — сегодня, если ещё не наступило, иначе завтра: в 12:00 «в 12 дня» → завтра;
     день недели — только с предлогом: «в среду», «к пятнице», «до пятницы»; «СБ», «ПТ-100» — не дни;
     «в N» без «утра/вечера» — в конце, перед запятой, #, ! или датой; 1–7 — днём: «в 3» = 15:00;
     «дд.мм» перед «евро/кг/ГГц» — число; без предлога день двумя цифрами («3.10» — версия);
     год не указан — ближайший, где дата есть и не прошла (29.02 в 2027 → 2028); указан — от текущего до +10;
     «!!!» — Важно·Срочно, «!!» — Важно·Несрочно, «!» — Неважно·Срочно;
     #сфера — точное имя без пробелов или однозначное начало; архивная не находится;
     в кавычках ничего не распознаётся; от каждого вида берётся первое;
     если от названия ничего не осталось — ничего не распознаём. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FAKE = fs.readFileSync(path.join(__dirname, 'planner_fake.js'), 'utf8');
const NOW = '2026-12-10T12:00:00+05:00';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(FAKE);
  await page.evaluate(async (now) => {
    window.LIVE = false;
    window.toast = t => (window.__toasts = (window.__toasts || [])).push(String(t));
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    window.ME = window.tMe();
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('page-login').classList.add('hidden');
    document.getElementById('app-ag').classList.add('on');
    applyAgencyPerms();
    const io = __plFake(); await io.bootstrap('classic');
    const add = (name, extra) => __plDB.cats.push(Object.assign({ id: 'c-' + name, owner_id: 'u1', name, color: null, emoji: null, idx: __plDB.cats.length, archived_at: null, created_at: now }, extra || {}));
    add('Личное развитие'); add('Ремонт'); add('Ремесло'); add('Старое', { archived_at: '2026-12-01T10:00:00+05:00' });
    PL.nowOverride = now; await plLoad(true); agNav('planner'); await new Promise(z => setTimeout(z, 200));
  }, NOW);

  const P = (s, at) => page.evaluate(([s, at]) => { const r = plParse(s, at ? new Date(at) : plNow(), PL.cats);
    const cat = r.category_id ? (PL.cats.find(c => c.id === r.category_id) || {}).name : null;
    return { t: r.title, d: r.due_date, h: r.due_time, c: cat, p: r.priority, miss: r.miss.map(m => m.raw) }; }, [s, at || null]);
  const eq = (name, got, exp) => {
    const bad = Object.keys(exp).filter(k => JSON.stringify(got[k]) !== JSON.stringify(exp[k]));
    ok(name, bad.length === 0, { got, exp });
  };

  console.log('[A] даты');
  eq('«Позвонить маме завтра 18:00 #семья !!» — всё распознано, название чистое', await P('Позвонить маме завтра 18:00 #семья !!'),
    { t: 'Позвонить маме', d: '2026-12-11', h: '18:00', c: 'Семья', p: 'important' });
  eq('«сегодня» — 10 декабря', await P('Сдать отчёт сегодня'), { t: 'Сдать отчёт', d: '2026-12-10', h: null });
  eq('«послезавтра» — 12 декабря, а не «после» + «завтра»', await P('Купить билеты послезавтра'), { t: 'Купить билеты', d: '2026-12-12' });
  eq('«к пятнице» в четверг — завтра, 11 декабря; «к» уходит из названия', await P('Отчёт к пятнице'), { t: 'Отчёт', d: '2026-12-11' });
  eq('«в четверг» в четверг — следующий, 17 декабря; «в 15» в конце — 15:00', await P('Встреча в четверг в 15'), { t: 'Встреча', d: '2026-12-17', h: '15:00' });
  eq('«во вторник» — 15 декабря', await P('Стрижка во вторник'), { t: 'Стрижка', d: '2026-12-15' });
  eq('«до пятницы» — 11 декабря', await P('Сдать проект до пятницы'), { t: 'Сдать проект', d: '2026-12-11' });
  eq('«до 25.12» — 25 декабря этого года', await P('Записаться до 25.12'), { t: 'Записаться', d: '2026-12-25' });
  eq('«05.01» уже прошло в этом году — 5 января 2027', await P('Продлить визу 05.01'), { t: 'Продлить визу', d: '2027-01-05' });
  eq('«12.12.2027» — с годом как написано', await P('Юбилей 12.12.2027'), { t: 'Юбилей', d: '2027-12-12' });
  eq('«31.02» — такой даты нет, текст остаётся', await P('Оплата 31.02'), { t: 'Оплата 31.02', d: null });
  eq('«1 января» — 1 января 2027', await P('Новый год 1 января'), { t: 'Новый год', d: '2027-01-01' });
  eq('«12 дек 2027» — 12 декабря 2027', await P('Отпуск 12 дек 2027'), { t: 'Отпуск', d: '2027-12-12' });
  eq('«31 апр» — такой даты нет', await P('Сдать 31 апр'), { t: 'Сдать 31 апр', d: null });
  eq('«2.5 кг» — не дата', await P('Купить 2.5 кг яблок'), { t: 'Купить 2.5 кг яблок', d: null });
  eq('«через 3 дня» — 13 декабря', await P('через 3 дня тест'), { t: 'тест', d: '2026-12-13' });
  eq('«через неделю» — 17 декабря', await P('Проверить через неделю'), { t: 'Проверить', d: '2026-12-17' });
  eq('«через месяц» — 10 января 2027', await P('Сверка через месяц'), { t: 'Сверка', d: '2027-01-10' });
  eq('«на завтра» — 11 декабря, «на» уходит', await P('Дела на завтра'), { t: 'Дела', d: '2026-12-11' });
  eq('заглавными — тоже', await P('ЗАВТРА отчёт'), { t: 'отчёт', d: '2026-12-11' });
  eq('«в среде» — не среда (только «в среду»)', await P('Настроить в среде'), { t: 'Настроить в среде', d: null });
  eq('две даты — берётся первая, вторая остаётся в тексте', await P('завтра или сегодня'), { t: 'или сегодня', d: '2026-12-11' });
  eq('запятая перед датой не висит в конце', await P('Позвонить, завтра'), { t: 'Позвонить', d: '2026-12-11' });


  console.log('\n[A2] обычные слова — не даты');
  eq('«Настроить среду разработки» — среда без предлога не дата', await P('Настроить среду разработки'), { t: 'Настроить среду разработки', d: null });
  eq('«Подготовить тестовую среду»', await P('Подготовить тестовую среду'), { t: 'Подготовить тестовую среду', d: null });
  eq('«Чёрная пятница — скидки»', await P('Чёрная пятница — скидки'), { t: 'Чёрная пятница — скидки', d: null });
  eq('«договор с СБ» — служба, не суббота', await P('Согласовать договор с СБ'), { t: 'Согласовать договор с СБ', d: null });
  eq('«Отчёт ВС РФ»', await P('Отчёт ВС РФ'), { t: 'Отчёт ВС РФ', d: null });
  eq('«Взять ПТ-100 со склада»', await P('Взять ПТ-100 со склада'), { t: 'Взять ПТ-100 со склада', d: null });
  eq('«Дежурство в пн-пт» — диапазон, не день', await P('Дежурство в пн-пт'), { t: 'Дежурство в пн-пт', d: null });
  eq('«Созвон в пн» — понедельник 14 декабря', await P('Созвон в пн'), { t: 'Созвон', d: '2026-12-14' });
  eq('«Отчёт на среду» — 16 декабря', await P('Отчёт на среду'), { t: 'Отчёт', d: '2026-12-16' });
  eq('«Оплатить 10.12 евро» — сумма, не дата', await P('Оплатить 10.12 евро'), { t: 'Оплатить 10.12 евро', d: null });
  eq('«Курс 1.05 рубля»', await P('Курс 1.05 рубля'), { t: 'Курс 1.05 рубля', d: null });
  eq('«Версия 3.10 релиз» — день одной цифрой без предлога не дата', await P('Версия 3.10 релиз'), { t: 'Версия 3.10 релиз', d: null });
  eq('«ноутбук на 12.10 ГГц»', await P('Купить ноутбук на 12.10 ГГц'), { t: 'Купить ноутбук на 12.10 ГГц', d: null });
  eq('«до 5.01» — с предлогом дата: 5 января 2027', await P('Сдать до 5.01'), { t: 'Сдать', d: '2027-01-05' });
  eq('«Встреча в 10.12» — сегодня, «в» не висит', await P('Встреча в 10.12'), { t: 'Встреча', d: '2026-12-10' });

  console.log('\n[A3] переходы через месяц и год');
  eq('в 2027 «29.02» — 29 февраля 2028 (високосный)', await P('Подать 29.02', '2027-12-10T12:00:00+05:00'), { t: 'Подать', d: '2028-02-29' });
  eq('в 2027 «29 февраля» — тоже 2028', await P('Подать 29 февраля', '2027-12-10T12:00:00+05:00'), { t: 'Подать', d: '2028-02-29' });
  eq('31 января «через месяц» — 28 февраля', await P('Сверка через месяц', '2027-01-31T12:00:00+05:00'), { d: '2027-02-28' });
  eq('29 февраля 2028 «через год» — 28 февраля 2029', await P('Сверка через год', '2028-02-29T12:00:00+05:00'), { d: '2029-02-28' });
  eq('пн 28.12.2026 «в пн» — 4 января 2027', await P('Созвон в пн', '2026-12-28T12:00:00+05:00'), { d: '2027-01-04' });
  eq('«12.12.27» — двузначный год: 2027', await P('Юбилей 12.12.27'), { t: 'Юбилей', d: '2027-12-12' });
  eq('«12.12.0050» — не дата', await P('Код 12.12.0050'), { t: 'Код 12.12.0050', d: null });
  eq('«15.09.25» — прошлый год, не дата', await P('Счёт 15.09.25'), { t: 'Счёт 15.09.25', d: null });

  console.log('\n[B] время');
  eq('«в 9» без даты — 9:00 уже прошло, значит завтра', await P('Созвон в 9'), { t: 'Созвон', d: '2026-12-11', h: '09:00' });
  eq('«в 18» без даты — сегодня', await P('Созвон в 18'), { t: 'Созвон', d: '2026-12-10', h: '18:00' });
  eq('«в 12 дня» ровно в 12:00 — уже наступило, значит завтра', await P('Обед в 12 дня'), { t: 'Обед', d: '2026-12-11', h: '12:00' });
  eq('«в 7 вечера» — 19:00 сегодня', await P('Ужин в 7 вечера'), { t: 'Ужин', d: '2026-12-10', h: '19:00' });
  eq('«в 2 ночи» — 02:00, уже прошло — завтра', await P('Сервер в 2 ночи'), { t: 'Сервер', d: '2026-12-11', h: '02:00' });
  eq('«в 5 офисов» — не время', await P('Позвонить в 5 офисов'), { t: 'Позвонить в 5 офисов', d: null, h: null });
  eq('«23:59 сегодня»', await P('Звонок 23:59 сегодня'), { t: 'Звонок', d: '2026-12-10', h: '23:59' });
  eq('«25:00» — не время', await P('Код 25:00'), { t: 'Код 25:00', h: null });
  eq('«в 3» — днём: 15:00 сегодня', await P('Позвонить в 3'), { t: 'Позвонить', d: '2026-12-10', h: '15:00' });
  eq('«в 3 часа» — тоже 15:00', await P('Доклад в 3 часа'), { t: 'Доклад', h: '15:00' });
  eq('«в 8» — утро, 08:00 прошло — завтра', await P('Встреча в 8'), { t: 'Встреча', d: '2026-12-11', h: '08:00' });
  eq('«в 7 утра» — 07:00', await P('Пробежка в 7 утра'), { t: 'Пробежка', h: '07:00' });
  eq('«в 9 ч утра» — 09:00, «утра» не висит', await P('Задача в 9 ч утра'), { t: 'Задача', h: '09:00' });
  eq('«до 18:00» — «до» уходит', await P('Сдать до 18:00'), { t: 'Сдать', d: '2026-12-10', h: '18:00' });
  eq('«к 10:00» — уже прошло, завтра', await P('Прийти к 10:00'), { t: 'Прийти', d: '2026-12-11', h: '10:00' });
  eq('«8:00-9:00» — диапазон не время', await P('Встреча 8:00-9:00'), { t: 'Встреча 8:00-9:00', h: null });
  eq('«в 15 в четверг созвон»', await P('в 15 в четверг созвон'), { t: 'созвон', d: '2026-12-17', h: '15:00' });
  eq('«в 10 25.12»', await P('Созвон в 10 25.12'), { t: 'Созвон', d: '2026-12-25', h: '10:00' });
  eq('«Ивану, в 9, завтра» — запятые не висят', await P('Позвонить Ивану, в 9, завтра'), { t: 'Позвонить Ивану', d: '2026-12-11', h: '09:00' });
  eq('«в 5 в офис» — не время', await P('Отвезти в 5 в офис'), { t: 'Отвезти в 5 в офис', h: null });
  eq('«в 9 #семья» — время перед сферой', await P('Позвонить в 9 #семья'), { t: 'Позвонить', d: '2026-12-11', h: '09:00', c: 'Семья' });

  console.log('\n[C] сфера и приоритет');
  eq('«#Семья» — регистр неважен', await P('Подарок #Семья'), { t: 'Подарок', c: 'Семья' });
  eq('«#личноеразвитие» — имя из двух слов без пробела', await P('Книга #личноеразвитие'), { t: 'Книга', c: 'Личное развитие' });
  eq('«#учеба» — ё и е не различаем', await P('Курс #учеба'), { t: 'Курс', c: 'Учёба' });
  eq('«#ремо» — однозначное начало: Ремонт', await P('#ремо покрасить'), { t: 'покрасить', c: 'Ремонт' });
  eq('«#рем» — неоднозначно (Ремонт, Ремесло): не выбираем, текст остаётся, есть подсказка', await P('#рем покрасить'), { t: '#рем покрасить', c: null, miss: ['#рем'] });
  eq('архивная сфера не находится', await P('Разобрать #старое'), { t: 'Разобрать #старое', c: null, miss: ['#старое'] });
  eq('«!!!» — Важно · Срочно', await P('Пожар !!!'), { t: 'Пожар', p: 'urgent_important' });
  eq('«!» отдельно — Неважно · Срочно', await P('Важное ! дело'), { t: 'Важное дело', p: 'urgent' });
  eq('«Срочно!» — восклицание в слове, не приоритет', await P('Срочно!'), { t: 'Срочно!', p: null });
  eq('«!!!!» — не приоритет', await P('Ура !!!!'), { t: 'Ура !!!!', p: null });

  console.log('\n[D] защита текста');
  eq('в кавычках «…» ничего не распознаётся', await P('Купить «завтра» книгу'), { t: 'Купить «завтра» книгу', d: null });
  eq('в кавычках "…" — тоже', await P('Фильм "Сегодня" #отдых'), { t: 'Фильм "Сегодня"', d: null, c: 'Отдых' });
  eq('от названия ничего не осталось — ничего не распознаём', await P('завтра'), { t: 'завтра', d: null });
  eq('«ср» внутри слова — не среда', await P('Срочный срез'), { t: 'Срочный срез', d: null });

  console.log('\n[D2] название после разреза');
  eq('«(завтра)» — пустые скобки уходят', await P('Встреча (завтра) важно'), { t: 'Встреча важно', d: '2026-12-11' });
  eq('«— 25.12 —» — одно тире', await P('Срок — 25.12 — сдать'), { t: 'Срок — сдать', d: '2026-12-25' });
  eq('минус в начале не съеден', await P('-5 кг к лету завтра'), { t: '-5 кг к лету', d: '2026-12-11' });
  eq('текст вне разреза не правится', await P('молоко ; хлеб завтра'), { t: 'молоко ; хлеб', d: '2026-12-11' });

  console.log('\n[E] на экране');
  const E1 = await page.evaluate(async () => {
    const inp = document.getElementById('pl-qadd'); inp.focus(); inp.value = 'Позвонить маме завтра 18:00 #семья !!';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    const chips = [...document.querySelectorAll('#pl-qprev .pl-qchip')].map(c => c.querySelector('.pl-qchip-l').textContent);
    plPaint();                                                              // перерисовка во время набора
    const after = [...document.querySelectorAll('#pl-qprev .pl-qchip')].length;
    return { chips, after, val: document.getElementById('pl-qadd').value };
  });
  ok('под полем — что распознано: «Завтра», «18:00», сфера, приоритет', JSON.stringify(E1.chips) === JSON.stringify(['Завтра', '18:00', '👨‍👩‍👧 Семья', 'Важно · Несрочно']), E1);
  ok('перерисовка доски во время набора не теряет ни текст, ни подсказку', E1.after === 4 && E1.val.indexOf('#семья') > 0, E1);
  const E2 = await page.evaluate(async () => {
    __plCalls.length = 0; const inp = document.getElementById('pl-qadd');
    plQuickKey({ key: 'Enter', preventDefault() {}, target: inp }); await new Promise(z => setTimeout(z, 100));
    const c = __plCalls.find(x => x[0] === 'addTask'); const row = c && c[1];
    return { row: row && { title: row.title, due_date: row.due_date, due_time: row.due_time, cat: row.category_id, pr: row.priority },
      fam: (PL.cats.find(x => x.name === 'Семья') || {}).id, prev: document.querySelectorAll('#pl-qprev .pl-qchip').length, val: document.getElementById('pl-qadd').value };
  });
  ok('Enter записывает задачу с датой, временем, сферой и приоритетом', E2.row && E2.row.title === 'Позвонить маме' && E2.row.due_date === '2026-12-11'
    && E2.row.due_time === '18:00' && E2.row.cat === E2.fam && E2.row.pr === 'important', E2);
  ok('после записи поле и подсказка пустые', E2.prev === 0 && E2.val === '', E2);
  const E3 = await page.evaluate(async () => {
    const inp = document.getElementById('pl-qadd'); inp.focus(); inp.value = 'Купить молоко завтра';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#pl-qprev .pl-qchip').click();                   // «не распознавать»
    const left = document.querySelectorAll('#pl-qprev .pl-qchip').length, focus = document.activeElement && document.activeElement.id;
    __plCalls.length = 0; plQuickKey({ key: 'Enter', preventDefault() {}, target: document.getElementById('pl-qadd') });
    await new Promise(z => setTimeout(z, 100));
    const row = (__plCalls.find(x => x[0] === 'addTask') || [])[1];
    const inp2 = document.getElementById('pl-qadd');                         // доска перерисована — поле новое
    inp2.value = 'Купить хлеб завтра'; inp2.dispatchEvent(new Event('input', { bubbles: true }));
    return { left, focus, title: row && row.title, due: row && row.due_date, again: document.querySelectorAll('#pl-qprev .pl-qchip').length };
  });
  ok('нажали на подсказку — «завтра» больше не дата, остаётся в названии', E3.left === 0 && E3.title === 'Купить молоко завтра' && E3.due == null, E3);
  ok('после нажатия фокус остаётся в поле', E3.focus === 'pl-qadd', E3);
  ok('отказ действует только на эту запись: в следующей «завтра» снова дата', E3.again === 1, E3);
  const E5 = await page.evaluate(async () => {
    const r = {};
    let inp = document.getElementById('pl-qadd'); inp.focus(); inp.value = 'Купить молоко завтра'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#pl-qprev .pl-qchip').click();
    agNav('deadlines'); agNav('planner'); await new Promise(z => setTimeout(z, 100));
    inp = document.getElementById('pl-qadd'); inp.value = 'Купить хлеб завтра'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    r.afterNav = document.querySelectorAll('#pl-qprev .pl-qchip').length;
    inp.value = 'Купить сыр завтра'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#pl-qprev .pl-qchip').click();
    inp.blur(); plPaint();                                                    // фоновая перерисовка без фокуса
    const el = document.getElementById('pl-qadd'); r.kept = el.value; r.chipsKept = document.querySelectorAll('#pl-qprev .pl-qchip').length;
    PL.q = ''; plSetQ('мол'); await new Promise(z => setTimeout(z, 250));        // поиск перерисовывает доску
    r.afterSearch = (document.getElementById('pl-qadd') || {}).value; plSetQ(''); await new Promise(z => setTimeout(z, 250));
    document.getElementById('pl-qadd').value = ''; plQPrev();
    return r;
  });
  ok('ушли из раздела и вернулись — отказ от подсказки забыт, «завтра» снова дата', E5.afterNav === 1, E5);
  ok('перерисовка без фокуса не стирает недописанную запись и отказ', E5.kept === 'Купить сыр завтра' && E5.chipsKept === 0, E5);
  ok('поиск по доске не стирает недописанную запись', E5.afterSearch === 'Купить сыр завтра', E5);
  const E6 = await page.evaluate(async () => {
    let fail; const orig = PL_IO.addTask; PL_IO.addTask = () => new Promise((_, rej) => { fail = rej; });
    const inp = document.getElementById('pl-qadd'); inp.focus(); inp.value = 'Секрет первого завтра'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#pl-qprev .pl-qchip').click();
    plQuickKey({ key: 'Enter', preventDefault() {}, target: inp });
    window.tMe = () => ({ id: 'u2', full_name: 'Другой', role: 'member', agency_id: 'AG', permissions: {} });
    plForget(); agNav('planner'); await new Promise(z => setTimeout(z, 200));
    fail(new Error('network')); await new Promise(z => setTimeout(z, 50)); PL_IO.addTask = orig;
    const r = { val: (document.getElementById('pl-qadd') || {}).value || '', ign: (PL.qIgnore || []).length };
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' }); plForget(); await plLoad(true); agNav('planner');
    await new Promise(z => setTimeout(z, 100));
    return r;
  });
  ok('отказ сети после выхода не отдаёт текст прежнего человека следующему', E6.val === '' && E6.ign === 0, E6);
  const E7 = await page.evaluate(async () => {
    const r = {}, me1 = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    let inp = document.getElementById('pl-qadd'); inp.value = 'Секрет А завтра'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#pl-qprev .pl-qchip').click(); inp.blur();
    window.tMe = () => ({ id: 'u2', full_name: 'Б', role: 'member', agency_id: 'AG', permissions: {} });
    plPaint(); r.ignAfterSwitch = (PL.qIgnore || []).length; r.valAfterSwitch = (document.getElementById('pl-qadd') || {}).value || '';
    window.tMe = me1; await plLoad(true); agNav('planner'); await new Promise(z => setTimeout(z, 100));
    /* вставка падает уже у другого человека, без выхода */
    let fail; const orig = PL_IO.addTask; PL_IO.addTask = () => new Promise((_, rej) => { fail = rej; });
    inp = document.getElementById('pl-qadd'); inp.focus(); inp.value = 'Секрет А второй';
    plQuickKey({ key: 'Enter', preventDefault() {}, target: inp });
    window.tMe = () => ({ id: 'u2', full_name: 'Б', role: 'member', agency_id: 'AG', permissions: {} });
    window.__toasts = []; fail(new Error('network')); await new Promise(z => setTimeout(z, 50)); PL_IO.addTask = orig;
    r.toast = (window.__toasts || []).join(' | '); r.val2 = (document.getElementById('pl-qadd') || {}).value || '';
    /* выход: набранное не остаётся в скрытом разделе */
    window.tMe = me1; plForget(); await plLoad(true); agNav('planner'); await new Promise(z => setTimeout(z, 100));
    inp = document.getElementById('pl-qadd'); inp.value = 'Секрет А третий завтра'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    plForget(); r.domAfterForget = (document.getElementById('pl-qadd') || {}).value || ''; r.prevAfterForget = !!document.querySelector('#pl-qprev .pl-qchip');
    await plLoad(true); agNav('planner'); await new Promise(z => setTimeout(z, 100));
    /* одни метки разреза — названия нет, записывать нечего */
    __plCalls.length = 0; inp = document.getElementById('pl-qadd'); inp.value = '\uE000\uE000';
    plQuickKey({ key: 'Enter', preventDefault() {}, target: inp }); await new Promise(z => setTimeout(z, 50));
    r.emptyAdd = __plCalls.filter(c => c[0] === 'addTask').length;
    document.getElementById('pl-qadd').value = ''; plQPrev();
    return r;
  });
  ok('сменился человек — набранное и отказы прежнего не остаются ни в поле, ни в памяти', E7.ignAfterSwitch === 0 && E7.valAfterSwitch === '', E7);
  ok('вставка упала после смены человека — его текст не показывается ни тостом, ни в поле', E7.toast.indexOf('Секрет') < 0 && E7.val2.indexOf('Секрет') < 0, E7);
  ok('после выхода в скрытом разделе нет набранного текста и подсказок', E7.domAfterForget === '' && !E7.prevAfterForget, E7);
  ok('от названия ничего не осталось — в базу ничего не уходит', E7.emptyAdd === 0, E7);
  const E4 = await page.evaluate(async () => {
    __plDB.cats.push({ id: 'c-x', owner_id: 'u1', name: '<img src=x onerror=window.__x1=1>', emoji: '<b>', color: null, idx: 99, archived_at: null, created_at: '2026-12-01' });
    await plLoad(true); plPaint();
    const inp = document.getElementById('pl-qadd'); inp.focus(); inp.value = 'тест #imgsrc';      // имя сферы без знаков: imgsrcxonerror…
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    const chip = (document.querySelector('#pl-qprev .pl-qchip-l') || {}).textContent || '';
    inp.value = 'тест #неттакой'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const miss = (document.querySelector('#pl-qprev .pl-qmiss') || {}).textContent || '';
    await new Promise(z => setTimeout(z, 100));
    const r = { x1: !!window.__x1, chip, miss, img: !!document.querySelector('#pl-qprev img, #pl-qprev b') };
    inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true }));
    return r;
  });
  ok('имя сферы в подсказке — только текстом', !E4.x1 && !E4.img && E4.chip === '<b> <img src=x onerror=window.__x1=1>', E4);
  ok('незнакомая сфера — подсказка, что такой сферы нет', E4.miss.indexOf('#неттакой') >= 0, E4);
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
