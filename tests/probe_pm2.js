/* probe_pm2 — «Мой профиль»: карточки вместо простыни, и значки, которые
   не могут раздуться.

   Профиль был одной колонкой, разделённой волосяными линиями: личные поля,
   цвет, пароль, тариф и Telegram шли подряд и весили одинаково. Связанные
   вещи лежали в разных концах — почта для доступов вверху, пароль под ней
   через цвет, — а глазу не за что было зацепиться.

   Проверяем то, что делает раскладку раскладкой, а не набором отступов:

   Первое — каждая тема живёт в своей карточке, у карточки есть заголовок,
   и левые края у всех карточек совпадают. Съехавшая на пару пикселей
   карточка — первое, что видно, и последнее, что замечают в коде.

   Второе — цвет стоит рядом с лицом: он про то, как человека видят, ровно
   как фотография.

   Третье — ни одно поле не потеряло ни свой идентификатор, ни обработчик:
   переоформление не имеет права молча отключить сохранение.

   И отдельно — значок с размером в разметке. Одна не доехавшая строка CSS
   когда-то превратила список сотрудников в один шеврон во весь экран;
   теперь картинка не может стать больше строки, даже если стиля нет. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const ME = {
  id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG', dept: '',
  role_title: '', color: '#37E6C8', avatar_url: null, phone: '', tg_username: '',
  google_email: 'nurislam@gmail.com', birthday: '2024-09-01', tg_user_id: null,
  tg_link_code: 'EMP-1234', is_director: false,
};

const SETUP = (ME) => {
  window.__me = Object.assign({}, ME);
  window.tMe = () => window.__me; window.ME = window.__me;
  window.__toast = ''; window.toast = t => { window.__toast = String(t); };
  window.LIVE = false; window.SB = null;
  window.agIsOwner = () => true; window.agIsPayViewer = () => true;
  window.agPlanLimit = () => ({ name: 'DTR PRO', limit: 15 });
  window.agProjUsed = () => 2;
  window.TG_BOT_USERNAME = 'dtr_bot';
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  myProfileOpen();
};

const SNAP = () => {
  const m = document.querySelector('#ov-pd2 .modal.pm2-modal');
  if (!m) return { нет: true };
  const box = e => { const b = e.getBoundingClientRect();
    return { l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; };
  const cards = [...m.querySelectorAll('.pm2-card')];
  return {
    карточек: cards.length,
    заголовки: cards.map(c => { const h = c.querySelector('.pm2-card-h .tx b'); return h ? h.textContent : '—'; }),
    левые: cards.map(c => box(c).l),
    ширины: cards.map(c => box(c).w),
    свотчиВШапке: !!m.querySelector('.pm2-top .pm2-me-swatches'),
    свотчейВсего: m.querySelectorAll('.pm2-sw').length,
    имя: (m.querySelector('.pm2-id-nm') || {}).textContent,
    роль: (m.querySelector('.pm2-id-rl') || {}).textContent,
    аватар: !!m.querySelector('.pm2-avpv'),
    инпуты: ['pm2-nm', 'pm2-bday-btn', 'pm2-ph', 'pm2-tg', 'pm2-gm'].map(id => !!document.getElementById(id)),
    обработчики: ['pm2-nm', 'pm2-ph', 'pm2-tg', 'pm2-gm']
      .map(id => (document.getElementById(id) || {}).getAttribute
        ? document.getElementById(id).getAttribute('onblur') : null),
    подсказка: !!document.getElementById('pm2-save-hint'),
    google: !!document.getElementById('pm2-gm-btn'),
    пароль: [...m.querySelectorAll('button')].some(b => /Сменить пароль/.test(b.textContent)),
    тариф: !!m.querySelector('.pm2-plan'),
    телега: !!m.querySelector('.pm2-tg'),
    старыеЛинии: m.querySelectorAll('.pm2-hr').length,
    вбок: Math.max(0, m.scrollWidth - m.clientWidth),
    модалка: box(m),
    значки: [...m.querySelectorAll('svg')].map(sv => Math.round(sv.getBoundingClientRect().width)),
    /* Карточка должна читаться карточкой: рамка и поля внутри. Без них
       «четыре секции» остаются в разметке, а на экране — прежняя простыня. */
    рамка: cards.length ? getComputedStyle(cards[0]).borderTopWidth : '0px',
    поля: cards.length ? getComputedStyle(cards[0]).paddingLeft : '0px',
    радиус: cards.length ? getComputedStyle(cards[0]).borderTopLeftRadius : '0px',
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(SETUP, ME);
  await page.waitForTimeout(300);
  await page.evaluate(s => { window.__SNAP = eval('(' + s + ')'); }, SNAP.toString());

  console.log('[A] темы разложены по карточкам');
  const A = await page.evaluate(() => window.__SNAP());
  ok('модалка открылась', !A.нет, A);
  ok('карточек четыре: данные, доступ, тариф, Telegram', A.карточек === 4, A.заголовки);
  ok('у первых двух — свои заголовки',
    A.заголовки[0] === 'Личные данные' && A.заголовки[1] === 'Доступ', A.заголовки);
  ok('левые края карточек совпадают', new Set(A.левые).size === 1, A.левые);
  ok('и ширины тоже', new Set(A.ширины).size === 1, A.ширины);
  ok('волосяных линий прежней простыни не осталось', A.старыеЛинии === 0, A.старыеЛинии);
  ok('и ничего не вылезает вбок', A.вбок <= 1, A.вбок);
  ok('карточка выглядит карточкой: рамка, поля, скругление',
    parseFloat(A.рамка) >= 1 && parseFloat(A.поля) >= 10 && parseFloat(A.радиус) >= 8,
    { рамка:A.рамка, поля:A.поля, радиус:A.радиус });

  console.log('\n[B] кто я — в шапке, вместе с цветом');
  ok('имя на месте', /detroyd/.test(A.имя || ''), A.имя);
  ok('роль на месте', /Владелец/.test(A.роль || ''), A.роль);
  ok('фотография на месте', A.аватар === true, A);
  /* Цвет — про то, как человека видят другие, ровно как фотография.
     В конце формы, между почтой и паролем, его никто не искал. */
  ok('цвет стоит рядом с лицом, а не в конце формы', A.свотчиВШапке === true, A);
  ok('и выбор цветов не потерялся', A.свотчейВсего >= 4, A.свотчейВсего);

  console.log('\n[C] переоформление ничего не отключило');
  ok('все поля на месте', A.инпуты.every(Boolean), A.инпуты);
  ok('и каждое по-прежнему сохраняется само',
    A.обработчики.every(h => h && /pm2Save\(/.test(h)), A.обработчики);
  ok('строка состояния сохранения не потерялась', A.подсказка === true, A);
  ok('кнопка «Взять из Google» на месте', A.google === true, A);
  ok('кнопка смены пароля на месте', A.пароль === true, A);
  ok('тариф показан', A.тариф === true, A);
  ok('Telegram показан', A.телега === true, A);

  console.log('\n[D] почта и пароль лежат рядом — это одна тема');
  const D = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#ov-pd2 .pm2-card')];
    const acc = cards[1];
    return { почта: !!acc.querySelector('#pm2-gm'),
      пароль: [...acc.querySelectorAll('button')].some(b => /Сменить пароль/.test(b.textContent)),
      вДанных: !!cards[0].querySelector('#pm2-gm') };
  });
  ok('оба в карточке «Доступ»', D.почта === true && D.пароль === true, D);
  ok('и почты больше нет среди личных полей', D.вДанных === false, D);

  console.log('\n[E] сохранение живо');
  const E = await page.evaluate(async () => {
    const calls = [];
    const прежний = window.pm2Save;
    window.pm2Save = (f, v) => { calls.push({ f, v }); return Promise.resolve(); };
    const el = document.getElementById('pm2-nm');
    el.value = 'Новое имя'; el.dispatchEvent(new Event('blur'));
    document.querySelectorAll('.pm2-sw')[1].click();
    window.pm2Save = прежний;
    return calls;
  });
  ok('правка имени уходит в сохранение', E.some(c => c.f === 'full_name' && c.v === 'Новое имя'), E);
  ok('и выбор цвета тоже', E.some(c => c.f === 'color'), E);

  console.log('\n[F] значки не раздуваются');
  ok('ни один значок в профиле не больше строки',
    A.значки.every(w => w <= 72), A.значки.filter(w => w > 72));
  const G = await page.evaluate(async () => {
    pd2Close();
    window.agCanEditProject = () => true; window.agCanDocs = () => true;
    window.giEnsureStatus = async () => ({ status: 'inactive' });
    window.ctBadge = () => ''; window.tLoadProjectWork = null;
    TEAM = [{ _id: 't1', name: 'ivan', role: 'Сотрудник', color: '#F0785C', avatar: null }];
    PROJECTS = [{ id: 'p1', name: 'Artel', logo: 'A', logoUrl: null, cat: 'IT', svc: 'SMM', pct: 0,
      stages: '0 / 3', status: 'active', mrr: 0, cost: 0, tg_chat_id: null, contacts: null, ui: null,
      _stages: [], _tasks: [], _reports: [], _team: TEAM }];
    openProject(0); pdUiOpen();
    await new Promise(r => setTimeout(r, 200));
    const row = document.querySelector('.pdui-staff');
    const svgs = [...row.querySelectorAll('svg')].map(s => Math.round(s.getBoundingClientRect().width));
    /* Снимаем стили строки целиком: именно так это и сломалось — правило
       до неё не доехало, и картинка растянулась на весь экран. */
    /* Снимаем ВСЕ страховки со стороны стилей: и класс, по которому значку
       задан размер, и общий потолок. Остаётся только размер, записанный в
       самой картинке, — он и обязан удержать. Именно так это и сломалось:
       правило до строки не доехало, и картинка растянулась на весь экран. */
    const st = document.createElement('style');
    st.textContent = '.pdui-staff-h svg{max-width:none!important;max-height:none!important}';
    document.head.appendChild(st);
    const chev = row.querySelector('.chev'); chev.classList.remove('chev');
    await new Promise(r => setTimeout(r, 60));
    const без = [...row.querySelectorAll('svg')].map(s => Math.round(s.getBoundingClientRect().width));
    const строкаБез = Math.round(row.getBoundingClientRect().height);
    chev.classList.add('chev'); st.remove();
    return { сСтилем: svgs, безСтиля: без, высота: Math.round(row.getBoundingClientRect().height),
      высотаБез: строкаБез };
  });
  /* Свёрнутая строка держит чипы нулевого размера — их значки в счёт не
     идут. Важно, что ни один не перерос строку и хотя бы один виден. */
  ok('в строке сотрудника значки нормального размера',
    G.сСтилем.every(w => w <= 20) && G.сСтилем.some(w => w > 0), G.сСтилем);
  ok('и даже без своего правила они не раздуваются',
    G.безСтиля.every(w => w <= 24), G.безСтиля);
  ok('строка остаётся строкой, а не экраном',
    G.высота <= 90 && G.высотаБез <= 90, G);

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
