/* probe_intg — раздел интеграций и общий слой движения.

   Две вещи, которые нельзя проверить глазом и которые ломаются от любой
   правки CSS.

   Первая — раздел занимает экран. Он занимал 900 px на любом мониторе,
   и правая половина была пустой. Плитки при этом укладывались по три,
   четвёртая оставалась одна в ряду, а колонки заканчивались на разной
   высоте — три разных источника пустоты, каждый со своей причиной.

   Вторая — движение. Появление обязано рисоваться только прозрачностью и
   сдвигом: всё, что меняет высоту, дёргает текст. И обязано целиком
   выключаться при prefers-reduced-motion — для части людей это не вкус,
   а самочувствие. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* Раздел открываем без сети: сначала каркас, потом подставляем состояние.
   giLoad без Supabase обнуляет GI, поэтому порядок именно такой. */
const SETUP = `
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  window.__me = { id:'u1', role:'agency_owner', agency_id:'AG' };
  window.tMe = () => window.__me;
`;

async function open(page, { connected = true } = {}) {
  return page.evaluate(async (conn) => {
    await renderIntegrations();
    window.GI.google = conn ? {
      google_email:'detroyd@gmail.com', status:'active', connected_by_name:'detroyd',
      last_sync_at: new Date(Date.now() - 12*60000).toISOString(),
      scopes:['https://www.googleapis.com/auth/calendar.app.created',
              'https://www.googleapis.com/auth/calendar.acls',
              'https://www.googleapis.com/auth/drive.file'],
    } : null;
    window.GI.miro = { team_name:'DeTroyd laboratory 1.1', status:'active', connected_by_name:'detroyd' };
    window.GI.objects = { calendars:1, events:19, folders:8, sheets:4, boards:3 };
    giPaint(); miroPaint(); giSummary(); giStrip();
    await new Promise(r => setTimeout(r, 150));
  }, connected);
}

const measure = () => {
  const feats = [...document.querySelectorAll('#gi-google .intg-feat')].map(e => Math.round(e.getBoundingClientRect().top));
  const perRow = feats.filter(t => t === feats[0]).length;
  const cols = [...document.querySelectorAll('.intg-col')].map(c => Math.round(c.getBoundingClientRect().height));
  /* Коробку колонки растягивает сетка — по ней дыры не видно. Считаем низ
     последнего блока: пустота под ним и есть то, на что жалуются. */
  const ends = [...document.querySelectorAll('.intg-col')]
    .map(c => Math.round(c.lastElementChild.getBoundingClientRect().bottom));
  const sec = document.getElementById('content-ag');
  return {
    ширина: Math.round(document.querySelector('.intg').getBoundingClientRect().width),
    доступно: Math.round(sec.clientWidth),
    ячеек: document.querySelectorAll('.intg-sc').length,
    числа: [...document.querySelectorAll('.intg-sc .v')].map(e => e.textContent.trim()),
    плиток: feats.length, вРяду: perRow,
    колонки: cols, разрыв: Math.abs(cols[0] - cols[1]),
    низ: ends, хвост: Math.abs(ends[0] - ends[1]),
    панели: [...document.querySelectorAll('.intg-panel-h')].map(e => e.textContent.trim()),
    прав: document.querySelectorAll('#gi-scopes .intg-scope').length,
    аккордеонов: document.querySelectorAll('.intg-fold').length,
    вбок: sec.scrollWidth - sec.clientWidth,
  };
};

(async () => {
  const b = await chromium.launch();
  const errs = [];

  console.log('[A] раздел занимает экран, а не колонку посреди него');
  const M = [];
  for (const w of [1920, 1600, 1440]) {
    const page = await b.newPage({ viewport: { width: w, height: 1000 } });
    page.on('pageerror', e => errs.push(w + ': ' + String(e).slice(0, 150)));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1300);
    await page.evaluate(SETUP);
    await open(page);
    M.push(Object.assign({ w }, await page.evaluate(measure)));
    await page.close();
  }
  M.forEach(m => ok(`${m.w}: раздел шире прежних 900 px`, m.ширина > 1000, m));
  M.forEach(m => ok(`${m.w}: колонка не уже трёх четвертей доступного места`,
    m.ширина >= Math.min(1560, m.доступно) * 0.75, { ширина: m.ширина, доступно: m.доступно }));
  ok('и нигде не вылезает вбок', M.every(m => m.вбок <= 0), M.map(m => [m.w, m.вбок]));

  console.log('\n[B] пустоты, каждая со своей причиной');
  M.forEach(m => ok(`${m.w}: плитки не оставляют сироту в ряду`,
    m.плиток > 0 && m.плиток % m.вРяду === 0, { плиток: m.плиток, вРяду: m.вРяду }));
  M.forEach(m => ok(`${m.w}: колонки кончаются на одной высоте`, m.разрыв <= 1, m.колонки));
  M.forEach(m => ok(`${m.w}: и содержимое колонок доходит до этой линии`, m.хвост <= 1, m.низ));

  console.log('\n[C] состояние показано числами, а не только словом «подключён»');
  const one = M[0];
  ok('в полосе шесть показателей', one.ячеек === 6, one.ячеек);
  ok('и это настоящие числа из базы, а не заглушки',
    one.числа[1] === '1' && one.числа[2] === '19' && one.числа[3] === '8' && one.числа[4] === '3', one.числа);

  const page = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('pageerror', e => errs.push('1600: ' + String(e).slice(0, 150)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(SETUP);

  /* Google не подключён — считать нечего. Ноль здесь был бы утверждением
     «объектов нет», а мы просто не можем их посчитать: это прочерк. */
  await open(page, { connected: false });
  const off = await page.evaluate(measure);
  ok('без подключения вместо чисел стоит прочерк, а не ноль',
    off.числа.slice(1, 4).every(v => v === '—'), off.числа);
  ok('досок Miro это не касается — Miro подключён', off.числа[4] === '3', off.числа);
  ok('и колонки всё равно одной высоты', off.разрыв <= 1 && off.хвост <= 1, [off.колонки, off.низ]);

  console.log('\n[D] объяснения вынесены из-под клика');
  await open(page);
  const on = await page.evaluate(measure);
  ok('права и условия тарифа видны сразу, двумя панелями', on.панели.length === 2, on.панели);
  ok('свёрнутых аккордеонов не осталось', on.аккордеонов === 0, on.аккордеонов);
  ok('в списке прав четыре строки — включая доступ к календарю для команды',
    on.прав === 4, on.прав);
  const acl = await page.evaluate(() => document.getElementById('gi-scopes').textContent);
  ok('и это право названо прямо', /календарю проекта для участников/i.test(acl), acl.slice(0, 120));

  console.log('\n[F] числа приходят из базы, а не подставляются');
  /* Раньше проба сама клала данные в GI и потому не заметила бы, если бы
     загрузка перестала их спрашивать. Подставляем поддельный SB и смотрим,
     какие таблицы раздел действительно читает. */
  const LOAD = await page.evaluate(async () => {
    const спрошено = [];
    const ответ = { google_status: [{ google_email:'a@b.c', status:'active', scopes:[],
                      last_sync_at: new Date(Date.now()-6e4).toISOString() }],
                    miro_status:   [{ team_name:'T', status:'active' }],
                    integration_objects: [{ calendars:7, events:77, folders:5, sheets:2, boards:9 }] };
    const прежний = { LIVE: window.LIVE, SB: window.SB };
    window.LIVE = 1;
    window.SB = { from(t){ спрошено.push(t);
      const q = { select(){ return q; }, limit(){ return Promise.resolve({ data: ответ[t] || [] }); } };
      return q; } };
    await giLoad();
    window.LIVE = прежний.LIVE; window.SB = прежний.SB;
    return { спрошено, объекты: window.GI.objects,
      наЭкране: [...document.querySelectorAll('.intg-sc .v')].map(e => e.textContent.trim()) };
  });
  ok('раздел спрашивает представление с числами объектов',
    LOAD.спрошено.indexOf('integration_objects') >= 0, LOAD.спрошено);
  ok('и не забывает про два статуса',
    ['google_status','miro_status'].every(t => LOAD.спрошено.indexOf(t) >= 0), LOAD.спрошено);
  ok('пришедшие числа доходят до экрана без потерь',
    LOAD.наЭкране[1] === '7' && LOAD.наЭкране[2] === '77' && LOAD.наЭкране[3] === '5'
    && LOAD.наЭкране[4] === '9', LOAD.наЭкране);

  /* Возвращаем экран в исходное состояние: дальше проверяется движение. */
  await open(page);

  console.log('\n[E] движение: появление ничего не двигает и выключается');
  const MO = await page.evaluate(async () => {
    const el = document.querySelector('.intg');
    moArm('integrations'); moIn(el, 'integrations');
    const было = el.classList.contains('mo-in');
    /* Анимация обязана трогать только прозрачность и сдвиг: всё остальное
       заставляет браузер пересчитывать раскладку. */
    const kid = el.children[1];
    const cs = getComputedStyle(kid);
    const свойства = [];
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch (_) { continue; }
      for (const r of rules || []) {
        if (r.type === CSSRule.KEYFRAMES_RULE && r.name === 'moRise')
          for (const k of r.cssRules) for (const p of k.style) свойства.push(p);
      }
    }
    /* Повторный вызов без «взвода» не должен ничего запускать: перерисовка
       после подгрузки данных не имеет права мигать. */
    el.classList.remove('mo-in');
    moIn(el, 'integrations');
    const повтор = el.classList.contains('mo-in');
    return { было, повтор, свойства: [...new Set(свойства)], анимация: cs.animationName };
  });
  ok('каскад включается на входе в раздел', MO.было === true, MO);
  ok('и не повторяется при фоновой перерисовке', MO.повтор === false, MO);
  ok('появление рисуется только прозрачностью и сдвигом',
    MO.свойства.length > 0 && MO.свойства.every(p => p === 'opacity' || p === 'transform'), MO.свойства);
  await page.close();

  const rm = await b.newPage({ viewport: { width: 1600, height: 1000 }, reducedMotion: 'reduce' });
  rm.on('pageerror', e => errs.push('rm: ' + String(e).slice(0, 150)));
  await rm.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await rm.waitForTimeout(1300);
  await rm.evaluate(SETUP);
  await open(rm);
  const R = await rm.evaluate(() => {
    const el = document.querySelector('.intg');
    moArm('integrations'); moIn(el, 'integrations');
    const kid = el.children[1];
    return { класс: el.classList.contains('mo-in'),
      анимация: getComputedStyle(kid).animationName,
      прозрачность: getComputedStyle(kid).opacity };
  });
  ok('при просьбе убрать анимацию каскад не навешивается', R.класс === false, R);
  ok('и блоки видны сразу, а не проявляются', R.прозрачность === '1' && R.анимация === 'none', R);
  await rm.close();

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни одна ширина не бросила ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
