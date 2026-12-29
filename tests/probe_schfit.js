/* probe_schfit — неделя в расписании занимает экран, а не тянет страницу.

   Колонки росли вниз по самому занятому дню недели. Чтобы дочитать
   воскресенье с девятью бронями, приходилось везти всю рабочую область —
   и вместе с ней уезжали шапка недели и заголовки остальных дней, то есть
   ровно то, ради чего на неделю и смотрят.

   Проверяем четыре вещи, каждую из которых нельзя увидеть на снимке экрана:

   Первое — колонки одной высоты и заканчиваются у нижнего края окна, а не
   там, где кончились карточки самого занятого дня.

   Второе — прокрутка живёт внутри колонки. Список воскресенья должен ездить
   сам, и рабочая область при этом не должна сдвигаться ни на пиксель.

   Третье — сама страница больше никуда не едет: если она всё ещё длиннее
   окна, значит высота ничего не решила.

   И четвёртое — месяц и «Команда» так не умеют: там сетка растёт вниз и
   обязана прокручиваться целиком. Признак «неделя занимает экран» не должен
   оставаться на них и на других разделах. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const SETUP = () => {
  window.toast = () => {}; window.LIVE = false; window.tLoadBookings = null;
  window.tMe = () => ({ id:'u1', full_name:'DTR', role:'agency_owner', agency_id:'AG' });
  window.ME = window.tMe(); window.agIsOwner = () => true;
  window.agCanView = () => true; window.agModuleOff = () => false;
  TEAM = [{ _id:'m1', name:'Стажёр', color:'#37E6C8', avatar:null },
          { _id:'m2', name:'Агроном', color:'#8A8FFF', avatar:null }];
  window.TEAM = TEAM;
  PROJECTS = [{ id:'p1', name:'Qushbegi', logo:'Q', logoUrl:null, status:'active', _tasks:[], _stages:[] }];
  window.PROJECTS = PROJECTS;
  const M = TEAM.map(t => ({ id:t._id, name:t.name, color:t.color, avatar:null, role:'' }));
  const mon = (function(){ const x=new Date(); x.setDate(x.getDate()-((x.getDay()+6)%7)); x.setHours(0,0,0,0); return x.getTime(); })();
  const at = (d,h,m) => mon + d*86400000 + h*3600000 + (m||0)*60000;
  const B = (o) => Object.assign({ projId:'p1', projName:'Qushbegi', kind:'shoot', status:'planned',
    allDay:false, location:'Chimrobod 1', note:'', attachments:[], members:M }, o);
  /* Воскресенье забиваем: именно переполненный день и заставлял ехать всю
     страницу. Остальные дни оставляем полупустыми — так видно, что колонки
     держат высоту не за счёт содержимого. */
  window.BOOKINGS = [];
  for(let i=0;i<14;i++) window.BOOKINGS.push(B({ id:'s'+i, title:'Холодные звонки '+i,
    startsAt:at(6, 8+((i*1)%12), 0), endsAt:at(6, 9+((i*1)%12), 30) }));
  window.BOOKINGS.push(B({ id:'w1', title:'Переговоры', kind:'meeting', startsAt:at(2,13,20), endsAt:at(2,18,0) }));
  window.BOOKINGS.push(B({ id:'w2', title:'Съёмки', startsAt:at(0,10,0), endsAt:at(0,12,0) }));
  /* Экран входа остаётся в разметке и сам по себе выше окна — без этого
     «страница длиннее окна» показывала бы его, а не расписание. */
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  const st=document.createElement('style');
  st.textContent='#content-ag>*{animation:none!important}.sched-fade-in{animation:none!important}';
  document.head.appendChild(st);
  window.SCH_VIEW = 'week';
  { const _keep = window.BOOKINGS.slice(); window.__restore = () => { window.BOOKINGS = _keep.slice(); }; }
  renderSchedule();
};

const MEASURE = () => {
  const content = document.getElementById('content-ag');
  const g = document.querySelector('.sched-scr');
  return {
    признак: content.classList.contains('sched-fixed'),
    строк: document.querySelectorAll('.wkr-d').length,
    низ: g ? Math.round(g.getBoundingClientRect().bottom) : 0,
    окно: window.innerHeight,
    страницаЛишнее: Math.max(0, content.scrollHeight - content.clientHeight),
    докумЛишнее: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
  };
};

(async () => {
  const b = await chromium.launch();
  const errs = [];

  console.log('[A] колонки держат высоту экрана');
  const M = [];
  /* Низкое окно — отдельный случай: там места меньше, чем любая разумная
     минимальная высота колонки, и колонка обязана уступить, а не выдавить
     страницу за экран. */
  for (const vp of [{ width:1440, height:900 }, { width:1920, height:1080 },
                    { width:1500, height:760 }, { width:1400, height:430 }]) {
    const page = await b.newPage({ viewport: vp });
    page.on('pageerror', e => errs.push(vp.height + ': ' + String(e).slice(0,150)));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil:'domcontentloaded' });
    await page.waitForTimeout(1300);
    await page.evaluate(SETUP);
    await page.waitForTimeout(400);
    M.push(Object.assign({ vp:vp.width + '×' + vp.height }, await page.evaluate(MEASURE)));
    if (vp.width === 1440) { global.__page = page; } else { await page.close(); }
  }
  M.forEach(m => ok(`${m.vp}: признак «неделя занимает экран» поставлен`, m.признак === true, m));
  /* решение владельца от 29.12.2026: неделя — лентой, дни строками. Смысл прежний: неделя занимает экран,
     страница не едет, переполненный день не выталкивает остальное. Листаются дни под стоящими часами. */
  M.forEach(m => ok(`${m.vp}: семь дней — семь строк`, m.строк === 7, m));
  const рослый = m => m.окно >= 700;
  M.filter(рослый).forEach(m => ok(`${m.vp}: лента доходит до низа окна`, m.окно - m.низ <= 32 && m.окно - m.низ >= 0, { окно: m.окно, низ: m.низ }));
  M.filter(рослый).forEach(m => ok(`${m.vp}: рабочая область больше не длиннее окна`, m.страницаЛишнее <= 1, m.страницаЛишнее));
  M.filter(m => !рослый(m)).forEach(m => ok(`${m.vp}: на низком окне лента уступает, а не выдавливает страницу`, m.страницаЛишнее <= 80, m.страницаЛишнее));
  M.forEach(m => ok(`${m.vp}: и сама страница никуда не едет`, m.докумЛишнее <= 1, m.докумЛишнее));

  const page = global.__page;
  const EMPTY = await page.evaluate(async () => {
    window.BOOKINGS = []; renderSchedule(); await new Promise(r => setTimeout(r, 250));
    const s = document.querySelector('.sched-scr'), g = document.querySelector('.wkr-g'), content = document.getElementById('content-ag');
    return { окно: window.innerHeight, низ: Math.round(g.getBoundingClientRect().bottom), листать: s.scrollHeight - s.clientHeight, лишнее: Math.max(0, content.scrollHeight - content.clientHeight) };
  });
  ok('пустая неделя тоже занимает экран, а не схлопывается', EMPTY.окно - EMPTY.низ <= 32 && EMPTY.окно - EMPTY.низ >= 0, EMPTY);
  ok('и листать в ней нечего', EMPTY.лишнее <= 1 && EMPTY.листать <= 1, EMPTY);
  /* воскресенье забито так, что полосы на экран не влезают */
  await page.evaluate(async () => { window.__restore(); const s = window.BOOKINGS.filter(b => b.id[0] === 's'); for (let k = 0; k < 4; k++) s.forEach(b => window.BOOKINGS.push(Object.assign({}, b, { id: b.id + '-' + k }))); renderSchedule(); await new Promise(r => setTimeout(r, 250)); });

  console.log('\n[B] едут дни, а не страница');
  const SCROLL = await page.evaluate(async () => {
    const content = document.getElementById('content-ag'), s = document.querySelector('.sched-scr'), y = q => Math.round(document.querySelector(q).getBoundingClientRect().top), было = [y('.sched-tb-region'), y('.wkr-ax')], стр = content.scrollTop;
    s.scrollTop = 400; await new Promise(r => setTimeout(r, 60));
    const уехало = s.scrollTop > 40; s.scrollTop = s.scrollHeight; await new Promise(r => setTimeout(r, 60));
    return { уехало, страница: content.scrollTop === стр, стоят: String([y('.sched-tb-region'), y('.wkr-ax')]) === String(было), виден: (e => e.getBoundingClientRect().bottom <= innerHeight + 2)([...document.querySelectorAll('.wkr-d')].pop()) };
  });
  ok('дни уехали', SCROLL.уехало === true, SCROLL); ok('рабочая область при этом не сдвинулась', SCROLL.страница === true, SCROLL); ok('часы и фильтры остались на месте', SCROLL.стоят === true, SCROLL); ok('переполненное воскресенье долистывается до конца', SCROLL.виден === true, SCROLL);

  console.log('\n[C] месяц и «Команда»: верх стоит, листается только сетка под ним');
  /* решение владельца от 29.12.2026: раньше эти два вида листались всей страницей вместе с фильтрами */
  const OTHER = await page.evaluate(async () => {
    const content = document.getElementById('content-ag'), ждём = ms => new Promise(r => setTimeout(r, ms)), низко = document.createElement('style'), y = q => Math.round(document.querySelector(q).getBoundingClientRect().top), o = {};
    for (const [вид, шапка] of [['month', '.sched-mhead'], ['team', '.sav-tbl-head']]) {
      schView(вид); await ждём(500); const scr = document.querySelector('.sched-scr'); низко.textContent = '.sched-scr{max-height:70px!important}'; document.head.appendChild(низко); await ждём(80);   // чтобы было что листать при любых данных
      const было = [y('.sched-tb-region'), y(шапка)], край = scr.style.getPropertyValue('--ft'); scr.scrollTop = 64; await ждём(120);
      const стало = [y('.sched-tb-region'), y(шапка)], тает = scr.style.getPropertyValue('--ft'), место = scr.scrollTop; _schPaint(); const после = document.querySelector('.sched-scr');
      o[вид] = { признак: content.classList.contains('sched-fixed'), страница: Math.max(0, content.scrollHeight - content.clientHeight), уехало: место, стоят: String(было) === String(стало), край, тает, маска: getComputedStyle(scr).maskImage !== 'none', сохранило: после.scrollTop === место };
    }
    schNav(1); await ждём(120); o.другой = document.querySelector('.sched-scr').scrollTop; schNav(-1); низко.remove(); schView('week'); await ждём(200); o.неделя = content.classList.contains('sched-fixed'); return o;
  });
  for (const [k, n] of [['month', 'месяц'], ['team', '«Команда»']]) { const x = OTHER[k];
    ok(n + ': сетка листается, страница нет, фильтры и шапка на месте', x.признак && x.страница === 0 && x.уехало === 64 && x.стоят, x);
    ok(n + ': у края строки видны целиком, дальше тают под шапкой', x.край === '0px' && x.тает === '44px' && x.маска, x);
    ok(n + ': пришли свежие брони — место, до которого долистали, сохранилось', x.сохранило, x); }
  ok('другой день — с начала; возврат на неделю прежний', OTHER.другой === 0 && OTHER.неделя === true, OTHER);

  console.log('\n[D] признак не остаётся на других разделах');
  const LEAVE = await page.evaluate(async () => {
    const content = document.getElementById('content-ag');
    agNav('projects'); await new Promise(r => setTimeout(r, 200));
    const ушли = content.classList.contains('sched-fixed');
    agNav('calendar'); await new Promise(r => setTimeout(r, 250));
    const вернулись = content.classList.contains('sched-fixed');
    return { ушли, вернулись };
  });
  ok('уходя в другой раздел, признак снимается', LEAVE.ушли === false, LEAVE);
  ok('а вернувшись в расписание — ставится снова', LEAVE.вернулись === true, LEAVE);

  console.log('\n[E] на узком экране всё как было');
  const nar = await b.newPage({ viewport:{ width:700, height:900 } });
  nar.on('pageerror', e => errs.push('narrow: ' + String(e).slice(0,150)));
  await nar.goto('http://127.0.0.1:8897/index.html', { waitUntil:'domcontentloaded' });
  await nar.waitForTimeout(1300);
  await nar.evaluate(SETUP);
  await nar.waitForTimeout(400);
  const N = await nar.evaluate(() => {
    const content = document.getElementById('content-ag');
    const body = [...document.querySelectorAll('.sched-col-b')][6];
    return { высотаЗадана: getComputedStyle(content).display,
      колонкаЕдет: body ? getComputedStyle(body).overflowY : 'нет' };
  });
  ok('на мобильной ширине колонки не получают свою прокрутку',
    N.колонкаЕдет === 'visible', N);
  await nar.close();
  await page.close();

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0,3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0,3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
