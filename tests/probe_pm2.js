/* probe_pm2 — «Мой профиль»: обзор первым экраном.

   Профиль был лентой карточек: чтобы посмотреть тариф или Telegram, надо
   было прокрутить и личные поля, и доступы — всё подряд, одинакового веса.
   Теперь слева рельс разделов, справа один раздел, а первым идёт «Обзор»:
   состояние доступа и подписки целиком, без единого клика.

   Проверяем то, ради чего раскладку меняли:

   Первое — «Обзор» действительно показывает состояние сам, без нажатий:
   подписка со сроком, Telegram, почта для доступов, вход. Если хоть одна
   карточка уехала за клик, смысл раскладки потерян.

   Второе — переключение разделов ничего не отключает: поля остались с теми
   же идентификаторами и теми же обработчиками, подсветка едет за разделом.

   Третье — окно ростом по разделу. Одна константа на всех оставляла внизу
   полторы сотни пикселей пустоты, и это было первое, что бросалось в глаза.

   Четвёртое — права. Тариф видит только тот, кому положено; свой пароль
   меняют владелец, директор и суперадмин; клиент личные поля не правит.

   И отдельно — значок с размером в разметке. Одна не доехавшая строка CSS
   когда-то превратила список сотрудников в один шеврон во весь экран;
   теперь картинка не может стать больше строки, даже если стиля нет. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const ME = { agencyPaidUntil: new Date(Date.now() + 5 * 36e5 + 10 * 864e5).toISOString().slice(0, 10),
  id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG', dept: '',
  role_title: '', color: '#37E6C8', avatar_url: null, phone: '', tg_username: '',
  google_email: 'nurislam@gmail.com', birthday: '2024-09-01', tg_user_id: null,
  tg_link_code: 'EMP-1234', is_director: false, login: 'detroyd',
  created_at: '2025-06-01T10:00:00Z',
};

/* Роль и права задаются снаружи: одна и та же раскладка обязана вести себя
   по-разному у владельца, у рядового сотрудника и у клиента. */
const SETUP = (o) => {
  window.__me = Object.assign({}, o.me);
  window.tMe = () => window.__me; window.ME = window.__me;
  window.__toast = ''; window.toast = t => { window.__toast = String(t); };
  window.LIVE = false; window.SB = null;
  window.agIsOwner = () => !!o.owner; window.agIsPayViewer = () => !!o.pay;
  window.agPlanLimit = () => ({ name: 'DTR PRO', limit: 15 });
  window.agProjUsed = () => 2;
  window.TG_BOT_USERNAME = 'dtr_bot';
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  if (typeof pd2Close === 'function') pd2Close();
  myProfileOpen();
};

const DAY = n => new Date(Date.now() + 5 * 36e5 + n * 864e5).toISOString().slice(0, 10);
const SNAP = () => {
  const m = document.querySelector('#ov-pd2 .modal.pm3-modal');
  if (!m) return { нет: true };
  const box = e => { const b = e.getBoundingClientRect();
    return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top),
      b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  const rail = m.querySelector('.pm3-rail'), pane = m.querySelector('.pm3-pane');
  const view = document.getElementById('pm3-view');
  const items = [...m.querySelectorAll('.pm3-i')];
  const cards = [...m.querySelectorAll('.pm3-c')];
  const act = m.querySelector('.pm3-i.on'), ind = m.querySelector('.pm3-ind');
  const last = view && view.lastElementChild
    ? (view.lastElementChild.querySelector('.pm3-c:last-child') || view.lastElementChild) : null;
  return {
    разделы: items.map(i => i.getAttribute('data-s')),
    названия: items.map(i => (i.querySelector('.lb') || {}).textContent),
    активный: act ? act.getAttribute('data-s') : null,
    заголовок: (m.querySelector('#pm3-h b') || {}).textContent,
    рельсСлева: rail && pane ? (box(rail).r <= box(pane).l + 1) : false,
    подсветка: (act && ind) ? { i: box(ind), a: box(act) } : null,
    ярлыки: cards.map(c => (c.querySelector('.k .lbl') || { textContent: '—' }).textContent),
    значения: cards.map(c => (c.querySelector('.v') || { textContent: '' }).textContent),
    действия: cards.map(c => (c.querySelector('.k .go') || { textContent: '' }).textContent),
    текст: m.innerText.replace(/\s+/g, ' '),
    личность: (m.querySelector('.pm3-idt .rl') || { textContent: '' }).textContent,
    имяВРельсе: (m.querySelector('.pm3-me-nm') || {}).textContent,
    рольВРельсе: (m.querySelector('.pm3-me-rl') || {}).textContent,
    аватары: m.querySelectorAll('.pm2-avpv').length,
    свотчей: m.querySelectorAll('.pm2-sw').length,
    подсказка: !!document.getElementById('pm2-save-hint'),
    сборка: (m.querySelector('.pm3-build') || { textContent: '' }).textContent,
    вбок: Math.max(0, m.scrollWidth - m.clientWidth),
    /* Насколько последний пункт рельса вылез за нижний край окна. Считаем
       именно его, а не scrollHeight рельса: рельс растянут сеткой, и при
       нехватке высоты «переполнения» у него формально не возникает. */
    последнийПункт: (() => { const it = [...m.querySelectorAll('.pm3-i')];
      return it.length ? Math.round(box(it[it.length - 1]).b - box(m).b) : 1; })(),
    прокруткаВнутри: view ? Math.max(0, view.scrollHeight - view.clientHeight) : -1,
    хвостПусто: (last && view) ? Math.round(box(view).b - box(last).b) : -1,
    модалка: box(m),
    значки: [...m.querySelectorAll('svg')].map(sv => Math.round(sv.getBoundingClientRect().width)),
    метки: {
      почта: (() => { const e = m.querySelector('.pm3-i[data-s="ac"] .n');
        return e ? { txt: e.textContent, vis: getComputedStyle(e).visibility } : null; })(),
      тариф: (() => { const e = m.querySelector('.pm3-i[data-s="pl"] .n'); return e ? e.textContent : null; })(),
      цветРельса: (() => { const e = m.querySelector('.pm3-i[data-s="pl"] .n'); return e ? e.style.color : null; })(),
      телега: (() => { const e = m.querySelector('.pm3-i[data-s="tg"] .pm3-dot');
        return e ? e.classList.contains('on') : null; })(),
    },
    поля: ['pm2-nm', 'pm2-bday-btn', 'pm2-ph', 'pm2-tg', 'pm2-gm'].map(id => !!document.getElementById(id)),
    обработчики: ['pm2-nm', 'pm2-ph', 'pm2-tg', 'pm2-gm']
      .map(id => { const e = document.getElementById(id); return e ? e.getAttribute('onblur') : null; }),
    сменаПароля: [...m.querySelectorAll('button')].some(b => /Сменить пароль/.test(b.textContent)),
    google: !!document.getElementById('pm2-gm-btn'),
    тарифБлок: !!m.querySelector('.sb-m'),
    телегаБлок: !!m.querySelector('.pm2-tg'),
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  /* Меряем координаты только при выключенном движении: иначе снимок попадает
     в середину въезда карточек, и числа пляшут от прогона к прогону. */
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(s => { window.__SNAP = eval('(' + s + ')'); }, SNAP.toString());
  const snap = () => page.evaluate(() => window.__SNAP());
  const open = async (o) => { await page.evaluate(SETUP, o); await page.waitForTimeout(260); };
  const go = async (k) => { await page.evaluate(k => pm3Go(k), k); await page.waitForTimeout(260); };

  await open({ me: ME, owner: true, pay: true });

  console.log('[A] рельс разделов и панель');
  const A = await snap();
  ok('окно открылось', !A.нет, A);
  ok('разделы в понятном порядке: «Язык и тема» — сразу после «Обзора», в конце «Услуги» и «Горячие клавиши»',
    JSON.stringify(A.разделы) === JSON.stringify(['ov', 'th', 'hb', 'me', 'ac', 'pl', 'tg', 'sv', 'hk']), A.разделы);
  ok('первым идёт «Обзор», он же открыт', A.разделы[0] === 'ov' && A.активный === 'ov', A.активный);
  ok('рельс слева от содержимого', A.рельсСлева === true, A);
  ok('кто открыл — видно в рельсе',
    /detroyd/.test(A.имяВРельсе || '') && /Владелец/.test(A.рольВРельсе || ''), A);
  ok('подсветка стоит ровно на активном разделе',
    A.подсветка && Math.abs(A.подсветка.i.t - A.подсветка.a.t) <= 2
      && Math.abs(A.подсветка.i.h - A.подсветка.a.h) <= 2, A.подсветка);
  ok('ничего не вылезает вбок', A.вбок <= 1, A.вбок);

  console.log('\n[B] «Обзор» показывает состояние без единого нажатия');
  ok('карточки: кто я, подписка, Telegram, почта, вход', A.ярлыки.length === 5, A.ярлыки);
  ok('и каждая тема названа своим именем',
    /Подписка/.test(A.ярлыки.join('|')) && /TELEGRAM|Telegram/i.test(A.ярлыки.join('|'))
    && /Почта/i.test(A.ярлыки.join('|')) && /Вход/i.test(A.ярлыки.join('|')), A.ярлыки);
  /* тарифов с лимитом проектов больше нет (владелец, 02.01.2027): вместо дроби и полосы — срок */
  ok('подписка показана со сроком: до какого числа и сколько осталось', A.значения.some(v => /^до \d+ [а-я]+ 20\d\d$/.test(v)) && /Осталось 10 дней · 30 \$ в месяц/.test(A.текст), { знач: A.значения, текст: A.текст });
  ok('почта для доступов показана целиком',
    A.значения.some(v => v === 'nurislam@gmail.com'), A.значения);
  ok('логин для входа показан', A.значения.some(v => v === 'detroyd'), A.значения);
  ok('видно, сколько человек в системе', /в системе/.test(A.личность || ''), A.личность);
  ok('цвет выбирается прямо здесь', A.свотчей >= 4, A.свотчей);
  ok('в каждую тему есть переход', A.действия.filter(t => t && t.length).length >= 4, A.действия);

  console.log('\n[C] окно одного размера: разделы меняются внутри него');
  const hOv = A.модалка.h;
  ok('«Обзор» помещается без прокрутки', A.прокруткаВнутри <= 1, A.прокруткаВнутри);
  await go('me');
  const C = await snap();
  ok('короткий раздел — окно той же высоты', C.модалка.h === hOv, { обзор: hOv, личные: C.модалка.h });
  ok('разделы слева не обрезаются',
    C.модалка.h >= 300 && C.последнийПункт <= -6 && A.последнийПункт <= -6,
    { h: C.модалка.h, обзор: A.последнийПункт, личные: C.последнийПункт });
  ok('и в экран помещается', hOv <= Math.round(1000 * 0.86) + 2, hOv);

  console.log('\n[D] переключение ничего не отключило');
  ok('заголовок сменился', C.заголовок === 'Личные данные', C.заголовок);
  ok('подсветка переехала на новый раздел',
    C.подсветка && Math.abs(C.подсветка.i.t - C.подсветка.a.t) <= 2, C.подсветка);
  ok('поля личных данных на месте', C.поля.slice(0, 4).every(Boolean), C.поля);
  ok('и каждое по-прежнему сохраняется само',
    C.обработчики.slice(0, 3).every(h => h && /pm2Save\(/.test(h)), C.обработчики);
  await go('ac');
  const D = await snap();
  ok('в «Доступе» — почта и кнопка Google', D.поля[4] === true && D.google === true, D.поля);
  ok('и смена пароля рядом с ней', D.сменаПароля === true, D);
  ok('обработчик почты жив', /pm2Save\('google_email'/.test(D.обработчики[3] || ''), D.обработчики);
  await go('pl');
  const P = await snap();
  ok('подписка раскрывается в свою карточку', P.тарифБлок === true, P);
  await go('tg');
  const T = await snap();
  ok('Telegram — своим разделом', T.телегаБлок === true, T);
  ok('строка состояния сохранения не потерялась ни в одном разделе',
    A.подсказка && C.подсказка && D.подсказка && T.подсказка, [A.подсказка, C.подсказка, D.подсказка, T.подсказка]);
  /* Самый короткий раздел — самая низкая планка: если высоту считать по одному
     содержимому, именно на нём рельс уедет под нижний край. */
  ok('и рельс целиком помещается в окно в любом разделе',
    [A, C, D, P, T].every(x => x.последнийПункт <= -6),
    [A, C, D, P, T].map(x => x.последнийПункт));

  console.log('\n[E] метки в рельсе говорят то же, что и карточки');
  ok('срок подписки стоит рядом с разделом', /^до \d+ [а-я]+/.test(A.метки.тариф || ''), A.метки);
  await open({ me: Object.assign({}, ME, { agencyPaidUntil: DAY(2) }), owner: true, pay: true }); const W = await snap();
  ok('за два дня до конца срок в меню жёлтый, а пока времени много — обычный', /warn/.test(W.метки.цветРельса) && !A.метки.цветРельса, [A.метки, W.метки]);
  ok('Telegram не подключён — точка погашена', A.метки.телега === false, A.метки);
  ok('почта указана — предупреждения нет', A.метки.почта && A.метки.почта.vis === 'hidden', A.метки);
  await open({ me: Object.assign({}, ME, { google_email: '', tg_user_id: '55' }), owner: true, pay: true });
  const M = await snap();
  ok('почты нет — рельс предупреждает',
    M.метки.почта && M.метки.почта.vis === 'visible' && /почт/.test(M.метки.почта.txt), M.метки);
  ok('Telegram подключён — точка горит', M.метки.телега === true, M.метки);
  ok('и «Обзор» говорит то же самое', M.значения.some(v => /^Подключено/.test(v)), M.значения);

  console.log('\n[F] сохранение живо');
  await open({ me: ME, owner: true, pay: true });
  await go('me');
  const E = await page.evaluate(async () => {
    const calls = []; const прежний = window.pm2Save;
    window.pm2Save = (f, v) => { calls.push({ f, v }); return Promise.resolve(); };
    const el = document.getElementById('pm2-nm');
    el.value = 'Новое имя'; el.dispatchEvent(new Event('blur'));
    pm3Go('ov');
    await new Promise(r => setTimeout(r, 200));
    document.querySelectorAll('.pm2-sw')[1].click();
    window.pm2Save = прежний;
    return calls;
  });
  ok('правка имени уходит в сохранение', E.some(c => c.f === 'full_name' && c.v === 'Новое имя'), E);
  ok('и выбор цвета тоже', E.some(c => c.f === 'color'), E);
  const CL = await page.evaluate(() => {
    const было = [...document.querySelectorAll('.pm2-avpv')].map(a => a.style.background);
    pm2SaveColor('#F0785C');
    return { было, стало: [...document.querySelectorAll('.pm2-avpv')].map(a => a.style.background) };
  });
  /* Лиц теперь два — в рельсе и в «Обзоре». Перекрасить одно и забыть второе
     заметно сразу: в одном углу окна человек одного цвета, в другом — другого. */
  ok('цвет меняется у всех лиц сразу',
    CL.стало.length >= 2 && CL.стало.every(c => /240, 120, 92|#F0785C/i.test(c)), CL);

  console.log('\n[G] права соблюдаются');
  /* Рядовой сотрудник: тариф ему не показывают, пароль меняет руководитель. */
  await open({ me: Object.assign({}, ME, { role: 'member', is_director: false }), owner: false, pay: false });
  const S = await snap();
  ok('сотруднику без доступа к оплате раздела «Подписка» нет',
    S.разделы.indexOf('pl') < 0, S.разделы);
  ok('и карточки подписки в «Обзоре» тоже', !/Подписка/i.test(S.текст), S.значения);
  ok('свой пароль он не меняет', S.сменаПароля === false, S);
  ok('но личные данные и почту правит', S.разделы.indexOf('me') > 0 && S.разделы.indexOf('ac') > 0, S.разделы);
  /* Директор — те же права, что у владельца, кроме владения. */
  await open({ me: Object.assign({}, ME, { role: 'member', is_director: true }), owner: false, pay: true });
  const DIR = await snap();
  ok('директор пароль сменить может', DIR.сменаПароля === true, DIR);
  /* Клиент личные поля не правит — их назначает агентство. */
  await open({ me: Object.assign({}, ME, { role: 'client' }), owner: false, pay: false });
  const CLI = await snap();
  ok('у клиента личных полей нет', CLI.разделы.indexOf('me') < 0, CLI.разделы);
  ok('и почты для доступов тоже', CLI.поля[4] === false, CLI.поля);
  ok('но «Обзор» и Telegram остаются',
    CLI.разделы.indexOf('ov') === 0 && CLI.разделы.indexOf('tg') >= 0, CLI.разделы);

  console.log('\n[H] видно, какая сборка открыта');
  await open({ me: ME, owner: true, pay: true });
  const V = await page.evaluate(() => ({
    текст: (document.querySelector('#ov-pd2 .pm3-build') || { textContent: '' }).textContent,
    вОкне: String(window.APP_BUILD || ''),
  }));
  /* Без отметки «не работает» и «загружен старый файл» выглядят одинаково. */
  ok('отметка сборки показана в профиле', /Сборка/.test(V.текст), V);
  ok('и совпадает с тем, что записано в самом файле',
    V.вОкне.length > 4 && V.текст.indexOf(V.вОкне) >= 0, V);

  console.log('\n[I] движение включено — подсветка едет, а не прыгает');
  /* Замерять координаты на лету бесполезно: переход по transform живёт на
     композиторе, и getBoundingClientRect отдаёт значение с прошлой синхронизации
     стилей — числа скачут. Спрашиваем у самого браузера, что он проигрывает:
     getAnimations() возвращает запущенные переходы с их свойством и временем. */
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open({ me: ME, owner: true, pay: true });
  await page.waitForTimeout(700);
  const MOV = await page.evaluate(async () => {
    const ind = document.querySelector('.pm3-ind');
    const было = Math.round(ind.getBoundingClientRect().top);
    document.querySelector('.pm3-i[data-s="tg"]').click();
    const идут = ind.getAnimations().map(a => ({
      что: a.transitionProperty || '', мс: Math.round(a.effect.getTiming().duration) }));
    await new Promise(r => setTimeout(r, 800));
    const стало = Math.round(ind.getBoundingClientRect().top);
    return { было, идут, стало, цель: Math.round(document.querySelector('.pm3-i.on').getBoundingClientRect().top) };
  });
  ok('подсветка не телепортируется: браузер ведёт её переходом',
    MOV.идут.some(a => a.что === 'transform' && a.мс >= 300), MOV.идут);
  ok('и она действительно переезжает', MOV.стало > MOV.было + 40, MOV);
  ok('доезжая ровно до нового раздела', Math.abs(MOV.стало - MOV.цель) <= 2, MOV);
  /* Просьба владельца: окно стоит, прокручиваются данные внутри. Раскрываем «Бот пишет вам сам» и листаем до конца */
  const HGT = await page.evaluate(async () => {
    const m = document.querySelector('#ov-pd2 .pm3-modal'), v = document.getElementById('pm3-view'), wait = ms => new Promise(r => setTimeout(r, ms));
    const R = () => { const q = m.getBoundingClientRect(); return [q.top, q.height, document.getElementById('pm3-h').offsetTop, m.querySelector('.pm3-foot').offsetTop].map(Math.round).join(); };   /* offsetTop — без анимации появления */
    const box = []; for (const k of ['ov', 'th', 'me', 'ac', 'tg']) { pm3Go(k); await wait(700); box.push(R()); }
    const d = v.querySelector('details'); if (d) d.open = true; const long = document.createElement('div'); long.style.cssText = 'flex:none;height:900px'; v.appendChild(long); await wait(100); box.push(R());
    v.scrollTop = 400; await wait(60); const st = v.scrollTop; box.push(R()); pm3Go('me'); await wait(700); return { box, st, top: v.scrollTop };
  });
  ok('пять разделов, раскрытый список и прокрутка — окно, шапка и низ не сдвинулись', new Set(HGT.box).size === 1, HGT.box);
  ok('листаются данные внутри; новый раздел — с начала', HGT.st === 400 && HGT.top === 0, HGT);
  /* Кому движение мешает — тот не должен его получить вовсе. */
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open({ me: ME, owner: true, pay: true });
  const CALM = await page.evaluate(async () => {
    const ind = document.querySelector('.pm3-ind'), box = document.querySelector('#ov-pd2 .pm3');
    const h0 = Math.round(box.getBoundingClientRect().height);
    const дли = [getComputedStyle(ind).transitionDuration, getComputedStyle(box).transitionDuration,
      getComputedStyle(document.getElementById('pm3-view')).transitionDuration];
    document.querySelector('.pm3-i[data-s="me"]').click();
    const идут = ind.getAnimations().length + box.getAnimations().length;
    await new Promise(r => setTimeout(r, 60));
    return { дли, идут, раздел: document.querySelector('#pm3-h b').textContent, было: h0, стало: Math.round(box.getBoundingClientRect().height) };
  });
  /* Chromium в режиме эмуляции сам ужимает длительности до микросекунды,
     поэтому здесь проверяется результат («движения нет»), а не чьё именно
     правило его убрало: наше в @media или страховка браузера. */
  ok('при выключенном движении переходов нет вовсе',
    CALM.идут === 0 && CALM.дли.every(d => parseFloat(d) < 0.05), CALM);
  ok('но раздел всё равно меняется — сразу, окно на месте', CALM.раздел === 'Личные данные' && CALM.стало === CALM.было, CALM);

  console.log('\n[J] значки не раздуваются');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open({ me: ME, owner: true, pay: true });
  const Z = await snap();
  ok('ни один значок в профиле не больше строки',
    Z.значки.every(w => w <= 72), Z.значки.filter(w => w > 72));
  /* «Язык и тема» длиннее окна: последняя тема должна доезжать до видимой части, а не обрезаться */
  for (const [w, h] of [[1400, 820], [1400, 620], [390, 740]]) { await page.setViewportSize({ width: w, height: h });
    const S = await page.evaluate(async () => { pm3Go('ov'); await new Promise(r => setTimeout(r, 700)); pm3Go('th'); await new Promise(r => setTimeout(r, 1100)); const v = document.getElementById('pm3-view'), m = document.querySelector('#ov-pd2 .pm3-modal').getBoundingClientRect(); v.scrollTop = 99999; const l = [...document.querySelectorAll('#ov-pd2 .th-opt')].pop().getBoundingClientRect(); return { низ: Math.round(l.bottom), окно: Math.round(m.bottom), лента: Math.round(v.getBoundingClientRect().bottom) }; });
    ok('«Язык и тема» прокручивается до последней темы, ' + w + '×' + h, S.низ <= S.окно && S.лента <= S.окно + 1, S); }
  /* Проверка «значок не раздувается» для панели «Шапка проекта» переехала
     в probe_pdui: там эта панель и живёт, и там же её разметка. Дублировать
     её здесь значило бы ронять пробу профиля каждый раз, когда переставляют
     соседний экран, — что и случилось. */
  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
