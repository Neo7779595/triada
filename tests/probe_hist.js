/* probe_hist — история проекта как камера наблюдения.

   Раздел показывал одни переходы статусов этапов: он отвечал на вопрос
   «на каком мы шаге», а не «что здесь происходило». Задачу могли создать,
   переименовать, передать другому, сдвинуть срок и удалить, отчёт
   опубликовать, документ открыть клиенту — и ни одно из этих действий не
   оставляло следа на экране.

   Проверяем ровно то, что делает ленту камерой, а не украшением:

   Первое — каждое действие названо своими словами, и рядом видно, что было
   и что стало. «Изменение в проекте» без подробностей не отвечает ни на
   один вопрос, ради которого в историю заходят.

   Второе — отбор считается в базе. По загруженной странице фильтр показал бы
   «за неделю Инженер ничего не делал» просто потому, что его записи не попали
   в первую сотню.

   Третье — правка раскладки расшифрована поимённо: кто, когда и какую
   вкладку у кого закрыл. Иначе самая чувствительная настройка в проекте
   оставалась бы записью «настройки изменены».

   И четвёртое — пустая лента не притворяется тишиной, когда на самом деле
   база отказала. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const T0 = '2026-08-09T14:20:00.000Z';
const ROWS = [
  { src:'event', entity:'task', action:'rename', title:'Снять рилс', actor_id:'t1', actor_name:'Инженер',
    details:{ from:'Снять сторис', to:'Снять рилс' }, created_at:T0 },
  { src:'task', entity:'task', action:'status', title:'Снять рилс', actor_id:'t1', actor_name:'Инженер',
    details:{ from:'wait', to:'active' }, created_at:'2026-08-09T14:10:00.000Z' },
  { src:'task', entity:'task', action:'create', title:'Снять рилс', actor_id:'t1', actor_name:'Инженер',
    details:{ from:null, to:'wait' }, created_at:'2026-08-09T14:00:00.000Z' },
  { src:'event', entity:'task', action:'assign', title:'Снять рилс', actor_id:'u1', actor_name:'detroyd',
    details:{ from:'t1', to:'t2' }, created_at:'2026-08-09T13:50:00.000Z' },
  { src:'event', entity:'task', action:'due', title:'Снять рилс', actor_id:'u1', actor_name:'detroyd',
    details:{ from:'2026-08-12', to:'2026-08-15' }, created_at:'2026-08-09T13:40:00.000Z' },
  { src:'event', entity:'task', action:'move', title:'Снять рилс', actor_id:'u1', actor_name:'detroyd',
    details:{ from:'Брифинг', to:'Продакшн' }, created_at:'2026-08-09T13:30:00.000Z' },
  { src:'event', entity:'task', action:'delete', title:'Старая задача', actor_id:'u1', actor_name:'detroyd',
    details:{ status:'wait' }, created_at:'2026-08-09T13:20:00.000Z' },
  { src:'event', entity:'stage', action:'delete', title:'АУДИТ', actor_id:'u1', actor_name:'detroyd',
    details:{ idx:2 }, created_at:'2026-08-09T13:10:00.000Z' },
  { src:'event', entity:'report', action:'publish', title:'SMM · Июль', actor_id:'t2', actor_name:'Маркетолог',
    details:{ kind:'SMM' }, created_at:'2026-08-09T13:00:00.000Z' },
  { src:'event', entity:'document', action:'share', title:'Договор №1', actor_id:'u1', actor_name:'detroyd',
    details:{ kind:'contract' }, created_at:'2026-08-09T12:50:00.000Z' },
  { src:'event', entity:'document', action:'create', title:'ДОГОВОР docx', actor_id:'u1', actor_name:'detroyd',
    details:{ kind:'upload', uploaded:true }, created_at:'2026-08-09T12:40:00.000Z' },
  { src:'event', entity:'content', action:'update', title:null, actor_id:'t2', actor_name:'Маркетолог',
    details:{ from:12, to:18 }, created_at:'2026-08-09T12:30:00.000Z' },
  { src:'event', entity:'approval', action:'decide', title:'Обложки', actor_id:null, actor_name:null,
    details:{ from:'sent', to:'rejected', comment:'поправьте шрифт' }, created_at:'2026-08-09T12:20:00.000Z' },
  { src:'event', entity:'board', action:'share', title:'Стратегия Q3', actor_id:'u1', actor_name:'detroyd',
    details:{}, created_at:'2026-08-09T12:10:00.000Z' },
  /* Ради этой записи всё и затевалось: кто и когда закрыл коллеге вкладку. */
  { src:'event', entity:'project', action:'settings', title:'APOLO COFFEE', actor_id:'u1', actor_name:'detroyd',
    details:{ field:'view',
      from:{ order:[], hidden:[], staff:{} },
      to:  { order:[], hidden:['ads'], staff:{ t1:{ hidden:['smm','content'] } } } },
    created_at:'2026-08-09T12:00:00.000Z' },
];
/* Хвост, чтобы страница была полной и появилась кнопка «Показать ещё». */
for (let i = 0; i < 55; i++) ROWS.push({ src:'task', entity:'task', action:'status', title:'Задача ' + i,
  actor_id:'t2', actor_name:'Маркетолог', details:{ from:'active', to:'done' },
  created_at:new Date(Date.parse('2026-08-09T11:00:00.000Z') - i * 60000).toISOString() });
ROWS.push({ src:'event', entity:'stage', action:'rename', title:'ПРОДАКШН', actor_id:'t1', actor_name:'Инженер',
  details:{ from:'СЪЁМКИ', to:'ПРОДАКШН' }, created_at:'2026-08-09T09:00:00.000Z' });

const SETUP = (ROWS) => {
  window.__ROWS = ROWS;
  window.__me = { id:'u1', full_name:'detroyd', role:'agency_owner', agency_id:'AG' };
  window.tMe = () => window.__me;
  window.__toast=''; window.toast = t => { window.__toast=String(t); };
  window.agIsOwner = () => true; window.agCanEditProject = () => true; window.agCanDocs = () => true;
  window.giEnsureStatus = async () => ({ status:'inactive' });
  window.ctBadge = () => ''; window.tLoadProjectWork = null; window.tLoadProjectToday = null;
  TEAM = [
    { _id:'t1', name:'Инженер',   role:'Дизайнер', dept:'Продакшн', color:'#E3B567', avatar:null },
    { _id:'t2', name:'Маркетолог', role:'SMM',      dept:'Продакшн', color:'#37E6C8', avatar:null },
  ];
  PROJECTS = [{ id:'p1', name:'APOLO COFFEE', logo:'A', logoUrl:null, cat:'IT', svc:'SMM', pct:0,
    stages:'0 / 3', status:'active', mrr:0, cost:0, tg_chat_id:null, contacts:null, ui:null,
    _stages:[], _tasks:[], _reports:[], _team:TEAM }];
  /* Сеть подменяем целиком: проба про ленту, а не про базу. Записываем, с чем
     именно раздел пошёл за данными — отбор обязан уезжать на сервер. */
  window.__rpc = []; window.__fail = null;
  window.LIVE = true;
  window.SB = { rpc(fn, args){
    window.__rpc.push({ fn, args:Object.assign({}, args) });
    if(window.__fail) return Promise.resolve({ data:null, error:{ message:window.__fail } });
    const pick = window.__ROWS.filter(r => (!args.p_entity || r.entity === args.p_entity)
                               && (!args.p_actor  || r.actor_id === args.p_actor));
    if(fn === 'project_feed_count') return Promise.resolve({ data:pick.length, error:null });
    const off = args.p_offset || 0, lim = args.p_limit || 60;
    return Promise.resolve({ data:pick.slice(off, off + lim), error:null });
  } };
  openProject(0);
};

const SNAP = () => {
  const host = document.getElementById('pd-body');
  const rows = [...host.querySelectorAll('.act-row-x')];
  return {
    строк: rows.length,
    заголовок: (host.querySelector('.pev-h .t')||{}).textContent,
    счётчик: (host.querySelector('.pev-h .s')||{}).textContent,
    чипов: host.querySelectorAll('.pev-chip').length,
    ещё: !!host.querySelector('.pev-more'),
    пусто: (host.querySelector('.pk-empty')||{}).textContent || '',
    тексты: rows.map(r => (r.querySelector('.act-x-t')||{}).textContent || ''),
    подписи: rows.map(r => (r.querySelector('.act-x-sub')||{}).textContent || ''),
    время:   rows.map(r => (r.querySelector('.act-x-time .ex')||{}).textContent || ''),
    переходы: rows.map(r => !!r.querySelector('.act-trans')),
    типы: rows.map(r => (r.querySelector('.act-type')||{}).textContent || ''),
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport:{ width:1500, height:1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0,200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil:'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(SETUP, ROWS);
  /* SNAP живёт на стороне пробы, а зовём мы его изнутри страницы. */
  await page.evaluate(s => { window.__SNAP = eval('(' + s + ')'); }, SNAP.toString());
  await page.evaluate(() => { pdTab('history'); });
  await page.waitForTimeout(350);

  console.log('[A] лента собралась и знает свой объём');
  const A = await page.evaluate(SNAP);
  ok('на экране полная страница событий', A.строк === 60, A.строк);
  ok('и сказано, сколько их всего', /71 событ/.test(A.счётчик), A.счётчик);
  ok('есть кнопка «показать ещё»', A.ещё === true, A);
  ok('заголовок про то, что происходило', /происходило/.test(A.заголовок||''), A.заголовок);

  console.log('\n[B] за данными сходили в базу, а не выдумали');
  const B = await page.evaluate(() => window.__rpc.slice());
  ok('спросили ленту', B.some(c => c.fn === 'project_feed'), B.map(c => c.fn));
  ok('и её объём', B.some(c => c.fn === 'project_feed_count'), B.map(c => c.fn));
  const F0 = B.find(c => c.fn === 'project_feed') || { args: {} };      // при открытии проекта спрашивают и другое — смотрим на сам вопрос о ленте
  ok('спросили именно этот проект', F0.args.p_project === 'p1', F0.args);
  ok('страницей, а не всё разом', F0.args.p_limit === 60 && F0.args.p_offset === 0, F0.args);

  console.log('\n[C] каждое действие названо своими словами');
  const say = (t) => A.тексты.some(x => x.indexOf(t) === 0);
  ok('задача создана', say('Задача создана'), A.тексты.slice(0,6));
  ok('задача переименована', say('Задача переименована'), A.тексты.slice(0,6));
  ok('исполнитель изменён', say('Исполнитель задачи изменён'), A.тексты.slice(0,8));
  ok('срок изменён', say('Срок задачи изменён'), A.тексты.slice(0,8));
  ok('задача перенесена в другой этап', say('Задача перенесена в другой этап'), A.тексты.slice(0,8));
  ok('задача удалена', say('Задача удалена'), A.тексты.slice(0,9));
  ok('этап удалён', say('Этап удалён'), A.тексты.slice(0,10));
  ok('этап переименован', A.тексты.some(x => x.indexOf('Этап переименован') === 0) === false, 'на первой странице его нет — он последний');
  ok('отчёт опубликован', say('Отчёт опубликован'), A.тексты.slice(6,12));
  ok('документ открыт клиенту', say('Документ открыт клиенту'), A.тексты.slice(6,13));
  ok('файл загружен', say('Файл загружен в документы'), A.тексты.slice(6,14));
  ok('контент-план изменён', say('Контент-план изменён'), A.тексты.slice(8,14));
  ok('клиент вернул материал с правками', say('Клиент вернул материал с правками'), A.тексты.slice(8,15));
  ok('доска открыта клиенту', say('Доска открыта клиенту'), A.тексты.slice(10,16));
  ok('ни одно событие не осталось безымянным',
    A.тексты.every(t => t.indexOf('Изменение в проекте') !== 0), A.тексты.filter(t => /Изменение в проекте/.test(t)));

  console.log('\n[D] видно, кто и что именно поменял');
  const sub = (n) => A.подписи[A.тексты.findIndex(t => t.indexOf(n) === 0)] || '';
  ok('у переименования показано прежнее имя', /было: Снять сторис/.test(sub('Задача переименована')), sub('Задача переименована'));
  ok('у смены исполнителя — имена людей, а не их номера',
    /Инженер → Маркетолог/.test(sub('Исполнитель задачи изменён')), sub('Исполнитель задачи изменён'));
  ok('у срока — даты, а не строка из базы',
    /12 авг/.test(sub('Срок задачи изменён')) && /15 авг/.test(sub('Срок задачи изменён')), sub('Срок задачи изменён'));
  ok('у переноса — названия этапов', /Брифинг → Продакшн/.test(sub('Задача перенесена')), sub('Задача перенесена'));
  ok('у контент-плана — сколько было публикаций и сколько стало',
    /12 → 18/.test(sub('Контент-план изменён')), sub('Контент-план изменён'));
  ok('у решения клиента — его комментарий', /поправьте шрифт/.test(sub('Клиент вернул')), sub('Клиент вернул'));
  ok('автор подписан именем', /Инженер/.test(sub('Задача переименована')), sub('Задача переименована'));
  ok('а событие без автора названо системой', /Система/.test(sub('Клиент вернул')), sub('Клиент вернул'));
  ok('у каждой записи есть точное время', A.время.every(t => /\d{1,2}:\d{2}/.test(t)), A.время.slice(0,4));

  console.log('\n[E] стрелка «было → стало» только там, где она про статус');
  const idxS = A.тексты.findIndex(t => t.indexOf('Задача перешла') === 0);
  const idxR = A.тексты.findIndex(t => t.indexOf('Задача переименована') === 0);
  ok('у смены статуса стрелка есть', A.переходы[idxS] === true, { idxS, было:A.переходы[idxS] });
  ok('у переименования второй пары чипов нет', A.переходы[idxR] === false, { idxR, было:A.переходы[idxR] });
  ok('тип объекта подписан у каждой строки', A.типы.every(t => t.length > 0), A.типы.slice(0,5));

  console.log('\n[F] правка вида расшифрована поимённо');
  const view = sub('Раскладка вкладок изменена');
  ok('видно, что закрыли для всех', /скрыл для всех: Отчёты/.test(view), view);
  ok('и кому именно закрыли разделы', /закрыл «Инженер»/.test(view), view);
  ok('с названиями вкладок, а не ключами', /IG Отчёт/.test(view) && /Контент план/.test(view), view);

  console.log('\n[G] отбор уезжает на сервер, а не режет загруженное');
  const F1 = await page.evaluate(async () => {
    window.__rpc.length = 0;
    pevFilter('report');
    await new Promise(r => setTimeout(r, 250));
    return { rpc:window.__rpc.slice(), снимок:window.__SNAP() };
  });
  ok('в базу ушёл тип события', F1.rpc.some(c => c.args.p_entity === 'report'), F1.rpc.map(c => c.args.p_entity));
  ok('и смещение сбросилось на начало', F1.rpc[0].args.p_offset === 0, F1.rpc[0].args);
  ok('на экране остались только отчёты', F1.снимок.строк === 1, F1.снимок.строк);
  ok('счётчик пересчитан под отбор', /1 событие/.test(F1.снимок.счётчик), F1.снимок.счётчик);

  const F2 = await page.evaluate(async () => {
    window.__rpc.length = 0;
    pevFilter(''); await new Promise(r => setTimeout(r, 200));
    pevActor('t1'); await new Promise(r => setTimeout(r, 250));
    return { rpc:window.__rpc.slice(), снимок:window.__SNAP() };
  });
  ok('отбор по человеку тоже уходит в базу', F2.rpc.some(c => c.args.p_actor === 't1'), F2.rpc.map(c => c.args.p_actor));
  ok('и показаны только его действия', F2.снимок.строк === 4, F2.снимок.строк);
  ok('в подписи отмечено, что стоит отбор', /с отбором/.test(F2.снимок.счётчик), F2.снимок.счётчик);

  console.log('\n[H] подгрузка добавляет, а не перерисовывает');
  const M = await page.evaluate(async () => {
    pevActor(''); await new Promise(r => setTimeout(r, 250));
    const было = window.__SNAP().строк;
    window.__rpc.length = 0;
    pevMore(); await new Promise(r => setTimeout(r, 250));
    return { было, rpc:window.__rpc.slice(), снимок:window.__SNAP() };
  });
  ok('вторая страница запрошена со смещением', M.rpc[0] && M.rpc[0].args.p_offset === 60, M.rpc[0]&&M.rpc[0].args);
  ok('объём заново не пересчитывали', M.rpc.every(c => c.fn !== 'project_feed_count'), M.rpc.map(c => c.fn));
  ok('строки добавились к прежним', M.снимок.строк === 71, { было:M.было, стало:M.снимок.строк });
  ok('и кнопка «ещё» пропала — это всё', M.снимок.ещё === false, M.снимок.ещё);
  ok('последнее событие — самое старое', /Этап переименован/.test(M.снимок.тексты[70] || ''), M.снимок.тексты[70]);

  console.log('\n[J] плавно и без перебоев');
  /* Сеть медленная, как в жизни: ответы идут 150 мс, а на первом запросе — дольше второго. */
  await page.evaluate(() => {
    const fast = window.SB.rpc.bind(window.SB);
    window.__slow = (fn, args) => { const ms = args.p_entity === 'task' ? 400 : 150; return new Promise(r => setTimeout(() => r(fast(fn, args)), ms)); };
    window.__fastRpc = fast; window.SB.rpc = window.__slow;
  });
  const J1 = await page.evaluate(async () => {
    const body = document.getElementById('pd-body'), head = document.querySelector('#pev-root .pev-h');
    head.dataset.mark = 'x'; body.scrollTop = 300; const top0 = body.scrollTop;
    pevFilter('task'); await new Promise(r => setTimeout(r, 40));            // медленный запрос
    const пока = { строк: document.querySelectorAll('#pev-root .act-row-x').length, приглушено: document.querySelector('#pev-list').classList.contains('busy'),
      полоса: document.querySelector('#pev-root .pev-bar').classList.contains('on'), скелет: !!document.querySelector('#pev-root .pev-skel'),
      прокрутка: Math.abs(body.scrollTop - top0) <= 1, шапка: document.querySelector('#pev-root .pev-h').dataset.mark === 'x', top0 };
    pevFilter('stage');                                  // нажали следующий, пока первый ещё грузится
    await new Promise(r => setTimeout(r, 700));
    const snap = window.__SNAP();
    return { пока, отбор: PROJECTS[0]._feed.kind, строк: snap.строк, тексты: snap.тексты,
      шапкаТаЖе: document.querySelector('#pev-root .pev-h').dataset.mark === 'x',
      бегунок: (document.querySelector('#pev-root .pev-seg .pev-chip.on') || {}).textContent };
  });
  ok('пока грузится новый отбор, прежние строки на месте — приглушены, а не пустота', J1.пока.строк > 0 && J1.пока.приглушено && J1.пока.полоса && !J1.пока.скелет, J1.пока);
  ok('и ни прокрутка, ни шапка не дёрнулись', J1.пока.прокрутка && J1.пока.шапка && J1.пока.top0 > 0, J1.пока);
  ok('нажатие во время загрузки не теряется: показан последний выбранный отбор', J1.отбор === 'stage' && J1.строк === 2 && J1.тексты.every(t => /^Этап/.test(t)), J1);
  ok('поздний ответ на прежний отбор не перекрыл новый', !J1.тексты.some(t => /^Задача/.test(t)), J1.тексты);
  ok('обновился только список: шапка та же', J1.шапкаТаЖе, J1);
  ok('выбранный отбор подсвечен', J1.бегунок === 'Этапы', J1.бегунок);
  const J2 = await page.evaluate(async () => {
    pevFilter(''); await new Promise(r => setTimeout(r, 10));
    const сразу = document.querySelectorAll('#pev-root .act-row-x').length;
    await new Promise(r => setTimeout(r, 300));
    return { сразу, потом: document.querySelectorAll('#pev-root .act-row-x').length };
  });
  ok('возврат к уже открытому отбору — строки сразу, без ожидания базы, и подгруженное не потеряно', J2.сразу === 71 && J2.потом === 71, J2);
  const J3 = await page.evaluate(async () => {
    PROJECTS[0]._feed = null; renderPd(); await new Promise(r => setTimeout(r, 400));   // свежая лента: первая страница из двух
    const r0 = document.querySelector('#pev-root .act-row-x');
    window.__rpc.length = 0;
    const body = document.getElementById('pd-body'); body.scrollTop = body.scrollHeight;   // долистали до конца
    await new Promise(r => setTimeout(r, 600));
    const rows = document.querySelectorAll('#pev-root .act-row-x');
    return { авто: window.__rpc.some(c => c.fn === 'project_feed' && c.args.p_offset > 0), строк: rows.length, тотЖеУзел: rows[0] === r0,
      дней: [...document.querySelectorAll('#pev-root .pev-day-h b')].map(e => e.textContent), разрывов: document.querySelectorAll('#pev-root .pev-cont').length };
  });
  ok('долистали до конца — следующая страница подгрузилась сама', J3.авто && J3.строк === 71, J3);
  ok('подгрузка дописала строки, а прежние не перерисовывала', J3.тотЖеУзел, J3);
  ok('события сгруппированы по дням, день не разорван подгрузкой', J3.дней.length === 1 && /9 августа/.test(J3.дней[0]) && J3.разрывов === 0, J3);
  const J4 = await page.evaluate(async (ROWS0) => {
    window.SB.rpc = window.__fastRpc;
    PROJECTS[0]._feed.at = Date.now() - 60000;
    const fresh = Object.assign({}, ROWS0, { title:'Свежая задача', action:'create', created_at:'2026-08-09T15:00:00.000Z' });
    window.__ROWS.unshift(fresh);
    const body = document.getElementById('pd-body'); body.scrollTop = 2000;
    const rows0 = [...document.querySelectorAll('#pev-root .act-row-x')], n0 = rows0.length;
    const watch = rows0.find(e => e.getBoundingClientRect().top > 200), y0 = watch.getBoundingClientRect().top;
    /* Тихая сверка — как при возврате во вкладку спустя время. */
    await pevLoad(PROJECTS[0], false, { force:true, keep:true, silent:true });
    const сдвигСразу = Math.round(watch.getBoundingClientRect().top - y0), st = document.getElementById('pd-body').scrollTop;
    await new Promise(r => setTimeout(r, 700));
    const нов = [...document.querySelectorAll('#pev-root .act-row-x.pev-new')].map(e => (e.querySelector('.act-x-sub') || {}).textContent || '');
    const r = { нов, первая: window.__SNAP().подписи[0], n0, n1: document.querySelectorAll('#pev-root .act-row-x').length,
      сдвиг: Math.round(watch.getBoundingClientRect().top - y0), сдвигСразу, st, st2: document.getElementById('pd-body').scrollTop, узел: watch.isConnected,
      групп: document.querySelectorAll('#pev-root .pev-day').length };
    renderPd(); await new Promise(res => setTimeout(res, 80));
    r.подсветкаСнова = document.querySelectorAll('#pev-root .act-row-x.pev-new').length;
    window.__ROWS.shift();
    return r;
  }, ROWS[0]);
  ok('новое событие добавилось сверху, подгруженные страницы остались', J4.n1 === J4.n0 + 1 && J4.n0 === 71, J4);
  ok('строка, которую читали, не уехала с места ни на миг и не перерисована', Math.abs(J4.сдвигСразу) <= 1 && Math.abs(J4.сдвиг) <= 1 && J4.узел, J4);
  ok('новое событие того же дня — в той же группе, без второго заголовка', J4.групп === 1, J4);
  ok('подсветка нового — один раз: при следующей перерисовке её нет', J4.подсветкаСнова === 0, J4);
  ok('после обновления новое событие сверху и подсвечено, остальные — нет', J4.нов.length === 1 && /Свежая задача/.test(J4.нов[0]) && /Свежая задача/.test(J4.первая || ''), J4);
  const J5 = await page.evaluate(async () => {
    document.querySelector('#pev-root .pev-whob').click(); await new Promise(r => setTimeout(r, 60));
    const items = [...document.querySelectorAll('.cp-pop .pev-whoi')].map(e => e.querySelector('span:not(.act-who-av)').textContent.trim());
    [...document.querySelectorAll('.cp-pop .pev-whoi')].find(e => /Инженер/.test(e.textContent)).click();
    await new Promise(r => setTimeout(r, 250));
    const r = { items, меню: !!document.querySelector('.cp-pop'), кто: PROJECTS[0]._feed.actor, кнопка: document.querySelector('#pev-root .pev-whob').textContent.trim(), строк: window.__SNAP().строк };
    pevActor(''); await new Promise(res => setTimeout(res, 250));
    return r;
  });
  const J6 = await page.evaluate(async () => {
    const b = document.querySelector('#pev-root .pev-whob'); b.focus();
    pevReload(); await new Promise(r => setTimeout(r, 300));
    const r = { фокус: document.activeElement === document.querySelector('#pev-root .pev-whob'), тотЖе: document.querySelector('#pev-root .pev-whob') === b };
    b.click(); await new Promise(res => setTimeout(res, 40)); r.открыто = b.getAttribute('aria-expanded');
    b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); b.click(); await new Promise(res => setTimeout(res, 40));
    r.закрыто = b.getAttribute('aria-expanded'); r.меню = !!document.querySelector('.cp-pop');
    return r;
  });
  ok('фокус на «Кто угодно» переживает обновление ленты — кнопка та же', J6.фокус && J6.тотЖе, J6);
  ok('меню «кто» открывается и закрывается той же кнопкой, aria-expanded честный', J6.открыто === 'true' && J6.закрыто === 'false' && !J6.меню, J6);
  ok('«Кто угодно» — своё меню со всей командой', JSON.stringify(J5.items) === '["Кто угодно","Инженер","Маркетолог"]', J5.items);
  ok('выбор человека закрывает меню, подписывает кнопку и отбирает его действия', !J5.меню && J5.кто === 't1' && /Инженер/.test(J5.кнопка) && J5.строк === 4, J5);

  const J7 = await page.evaluate(async () => {
    PROJECTS[0]._feed = null; renderPd(); await new Promise(r => setTimeout(r, 300));
    const прежний = window.SB.rpc;
    window.SB.rpc = (fn, args) => args.p_offset > 0 ? Promise.resolve({ data:null, error:{ message:'сеть пропала' } }) : прежний(fn, args);
    pevMore(); await new Promise(r => setTimeout(r, 120));
    const foot = document.querySelector('#pev-root .pev-foot'), btn = foot.querySelector('button');
    const r = { текст: foot.textContent, повтор: btn && btn.getAttribute('onclick'), строк: document.querySelectorAll('#pev-root .act-row-x').length };
    window.SB.rpc = прежний; btn.click(); await new Promise(res => setTimeout(res, 200));
    r.после = document.querySelectorAll('#pev-root .act-row-x').length;
    /* Сбой «ещё» и сразу смена отбора — предупреждение о прежнем отборе не остаётся. */
    PROJECTS[0]._feed = null; renderPd(); await new Promise(res => setTimeout(res, 300));
    window.SB.rpc = (fn, args) => args.p_offset > 0 ? Promise.resolve({ data:null, error:{ message:'сеть пропала' } }) : прежний(fn, args);
    pevMore(); await new Promise(res => setTimeout(res, 120));
    window.SB.rpc = прежний;
    pevFilter('stage'); await new Promise(res => setTimeout(res, 200));
    r.послеСмены = document.querySelector('#pev-root .pev-foot').textContent;
    pevFilter(''); await new Promise(res => setTimeout(res, 200));
    return r;
  });
  ok('сбой подгрузки «ещё» назван своими словами, лента на месте', /Не удалось загрузить следующие события/.test(J7.текст) && /сеть пропала/.test(J7.текст) && J7.строк === 60, J7);
  ok('и «Повторить» догружает следующую страницу, а не перечитывает всё', /pevMore/.test(J7.повтор || '') && J7.после === 71, J7);
  ok('после смены отбора предупреждение о прежнем сбое не висит', !/Не удалось/.test(J7.послеСмены), J7.послеСмены);
  const J8 = await page.evaluate(() => {
    const at = (d, h, m) => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - d); x.setHours(h, m); return x.toISOString(); };
    const F = { rows: [ { entity:'task', action:'create', title:'a', created_at: at(0, 0, 10) },
                        { entity:'task', action:'create', title:'b', created_at: at(1, 23, 50) },
                        { entity:'task', action:'create', title:'c', created_at: at(1, 0, 5) },
                        { entity:'task', action:'create', title:'d', created_at: at(3, 12, 0) } ] };
    const box = document.createElement('div'); box.innerHTML = _pevListHTML(F, 0, false);
    return [...box.querySelectorAll('.pev-day')].map(d => d.querySelector('.pev-day-h b').textContent + ':' + d.querySelectorAll('.act-row-x').length);
  });
  ok('дни делятся по полуночи: «Сегодня», «Вчера» (два события), дата', J8.length === 3 && J8[0] === 'Сегодня:1' && J8[1] === 'Вчера:2' && /^\d{1,2} [а-я]+( \d{4})?:1$/.test(J8[2]), J8);

  console.log('\n[I] пустая лента и сбой — это разные вещи');
  const EMPTY = await page.evaluate(async () => {
    PROJECTS[0]._feed = null;
    window.__saveRows = null;
    const прежний = window.SB.rpc;
    window.SB.rpc = (fn, args) => Promise.resolve({ data: fn === 'project_feed_count' ? 0 : [], error:null });
    pevReload(); await new Promise(r => setTimeout(r, 250));
    const пусто = window.__SNAP().пусто;
    pevFilter('board'); await new Promise(r => setTimeout(r, 250));
    const сОтбором = window.__SNAP().пусто;
    window.SB.rpc = прежний;
    return { пусто, сОтбором };
  });
  ok('без событий сказано, что здесь появится', /Событий пока нет/.test(EMPTY.пусто), EMPTY.пусто);
  ok('а с отбором — что дело в отборе', /снять фильтр/.test(EMPTY.сОтбором), EMPTY.сОтбором);

  const ERR = await page.evaluate(async () => {
    PROJECTS[0]._feed = null;
    window.__fail = 'база недоступна';
    pevFilter(''); pevReload();
    await new Promise(r => setTimeout(r, 250));
    const t = window.__SNAP().пусто;
    window.__fail = null;
    return t;
  });
  ok('сбой не выдаётся за тишину', /Не удалось прочитать историю/.test(ERR) && /база недоступна/.test(ERR), ERR);

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0,3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0,3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
