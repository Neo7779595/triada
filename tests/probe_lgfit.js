/* probe_lgfit — экран входа помещается целиком и стоит симметрично.

   Требование заказчика буквальное: «чтобы ничего вниз не ушло, чтобы всё на
   глазах». Проверять это на глаз нельзя — высота колонки зависит от кегля,
   переносов текста и высоты окна, и любая правка CSS может незаметно
   вернуть прокрутку на ноутбуке.

   Поэтому здесь измеряется не «красиво», а выполнимое: на восьми реальных
   высотах области просмотра ни один пиксель сцены не выходит за кадр, а
   левая колонка и карточка входа стоят на одной горизонтальной оси —
   свес сверху равен свесу снизу. Плюс состав колонки: три пункта, без
   «Денег», выделен ровно один. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* Реальные высоты области просмотра, а не круглые числа: 13" MacBook с
   открытой панелью вкладок даёт ~700, окно в половину экрана — ~600. */
const SIZES = [
  [1920, 1040], [1600, 900], [1512, 870], [1440, 790],
  [1366, 640], [1300, 700], [1280, 600], [1024, 700],
];

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const M = [];

  for (const [w, h] of SIZES) {
    const page = await b.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errs.push(w + 'x' + h + ': ' + String(e).slice(0, 160)));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    M.push(await page.evaluate(([w, h]) => {
      const sec = document.getElementById('page-login');
      const st = document.querySelector('.lg-stage').getBoundingClientRect();
      const cd = document.querySelector('.login-card').getBoundingClientRect();
      return {
        w, h,
        /* Секция объявлена через min-height, поэтому она растёт вместе с
           содержимым и сама никогда не прокручивается: sec.clientHeight тут
           бесполезен, сравнивать надо с высотой окна. */
        over: Math.max(sec.scrollHeight, document.documentElement.scrollHeight) - innerHeight,
        xover: Math.max(sec.scrollWidth - sec.clientWidth,
                        document.documentElement.scrollWidth - innerWidth),
        stage: Math.round(st.height), card: Math.round(cd.height),
        stTop: Math.round(st.top), stBot: Math.round(st.bottom),
        cdTop: Math.round(cd.top), cdBot: Math.round(cd.bottom),
        axis: Math.round(Math.abs((st.top + st.bottom) / 2 - (cd.top + cd.bottom) / 2)),
        /* верх колонки не должен упираться в кромку окна */
        headroom: Math.round(Math.min(st.top, cd.top)),
      };
    }, [w, h]));
    await page.close();
  }

  console.log('[A] ничего не уезжает за кадр');
  M.forEach(m => ok(`${m.w}×${m.h}: по вертикали всё в кадре`, m.over <= 0,
    { over: m.over, сцена: m.stage, карта: m.card }));
  /* Отдельно — буквальная формулировка требования: и низ колонки, и низ
     карточки видны без прокрутки, и оба не прижаты к кромке. */
  M.forEach(m => ok(`${m.w}×${m.h}: низ колонки и низ карточки в кадре`,
    m.stBot <= m.h - 12 && m.cdBot <= m.h - 12 && m.stTop >= 12 && m.cdTop >= 12,
    { окно: m.h, низСцены: m.stBot, низКарты: m.cdBot, верхСцены: m.stTop }));
  ok('и ни на одной высоте нет горизонтальной прокрутки',
    M.every(m => m.xover <= 0), M.map(m => [m.w + 'x' + m.h, m.xover]));
  ok('верх сцены не прилипает к кромке окна',
    M.every(m => m.headroom >= 12), M.map(m => [m.w + 'x' + m.h, m.headroom]));

  console.log('\n[B] симметрия: колонка и карточка на одной оси');
  M.forEach(m => ok(`${m.w}×${m.h}: свес сверху равен свесу снизу`, m.axis <= 1,
    { ось: m.axis, свесВерх: m.cdTop - m.stTop, свесНиз: m.stBot - m.cdBot }));
  /* Колонка выше карточки — это норма, она несёт содержание. Но если она
     выше вдвое, страница читается как «слева стена текста, справа окошко». */
  ok('колонка не превращается в стену рядом с карточкой',
    M.every(m => m.stage <= m.card * 1.5),
    M.map(m => [m.w + 'x' + m.h, m.stage, m.card, +(m.stage / m.card).toFixed(2)]));

  console.log('\n[C] состав колонки');
  const page = await b.newPage({ viewport: { width: 1512, height: 870 } });
  page.on('pageerror', e => errs.push('1512x870: ' + String(e).slice(0, 160)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const C = await page.evaluate(() => {
    const li = [...document.querySelectorAll('.lg-facts li')];
    const nav = [...document.querySelectorAll('.lg-nav a')];
    const cap = document.querySelector('.lg-strip-cap a');
    return {
      rows: li.map(x => ({
        n: (x.querySelector('.n') || {}).textContent || '',
        t: (x.querySelector('b') || {}).textContent || '',
        hero: x.classList.contains('hero'),
        tag: !!x.querySelector('.tag'),
        /* значков в реестре быть не должно — это была прошлая раскладка */
        svg: x.querySelectorAll('svg').length,
      })),
      text: document.querySelector('.lg-stage').textContent,
      nav: nav.map(a => ({ t: a.textContent.trim(), href: a.getAttribute('href') })),
      capHref: cap && cap.getAttribute('href'),
      stripHref: (document.querySelector('.lg-strip') || {}).getAttribute
        ? document.querySelector('.lg-strip').getAttribute('href') : null,
    };
  });
  ok('в реестре ровно три строки', C.rows.length === 3, C.rows);
  ok('нумерация 01 · 02 · 03', C.rows.map(r => r.n).join(' ') === '01 02 03', C.rows.map(r => r.n));
  ok('модуля «Деньги» в колонке больше нет', !/Деньги/i.test(C.text), C.rows.map(r => r.t));
  ok('и слова «деньги» нет даже в лиде', !/деньги/i.test(C.text), (C.text.match(/.{0,30}деньг.{0,30}/i) || [])[0]);
  ok('выделен ровно один пункт', C.rows.filter(r => r.hero).length === 1, C.rows);
  ok('выделен именно клиентский кабинет, и он последний',
    C.rows[2] && C.rows[2].hero && /Клиентский кабинет/i.test(C.rows[2].t), C.rows[2]);
  ok('метка «главное отличие» стоит только у него',
    C.rows.filter(r => r.tag).length === 1 && C.rows[2].tag, C.rows.map(r => r.tag));
  ok('значков в строках нет — это реестр, а не карточки',
    C.rows.every(r => r.svg === 0), C.rows.map(r => r.svg));

  console.log('\n[D] ссылки живые');
  ok('внизу четыре раздела', C.nav.length === 4, C.nav);
  ok('и у каждого настоящий адрес',
    C.nav.every(a => a.href && a.href !== '#' && a.href.startsWith('/')), C.nav);
  ok('подпись плёнки ведёт на страницу платформы', C.capHref === '/platform/', C.capHref);
  ok('и сама плёнка тоже', C.stripHref === '/platform/', C.stripHref);
  /* Кадры за краем плёнки помечены loading="lazy" и в момент замера пусты —
     это не дефект, а экономия трафика. Чтобы проверить именно наличие файлов,
     снимаем ленивость и дожидаемся ответа по каждому кадру. */
  const SH = await page.evaluate(async () => {
    const im = [...document.querySelectorAll('.lg-strip img')];
    im.forEach(i => { i.loading = 'eager'; if (!i.complete) i.src = i.src; });
    await Promise.all(im.map(i => i.complete ? null : new Promise(r => {
      i.addEventListener('load', r, { once: true });
      i.addEventListener('error', r, { once: true });
      setTimeout(r, 4000);
    })));
    return { всего: im.length, битых: im.filter(i => !i.naturalWidth).length };
  });
  ok('все кадры плёнки существуют и грузятся', SH.всего > 0 && SH.битых === 0, SH);

  console.log('\n[E] фон «Тишина»: декоративных слоёв не осталось');
  const BG = await page.evaluate(() => ({
    bg: !!document.querySelector('#page-login .lg-bg'),
    junk: ['.lg-grid', '.lg-aurora', '.lg-particles', '.lg-rain']
      .filter(s => document.querySelector(s)),
    /* фон рисуется двумя слоями псевдоэлементов, а не картинкой и не канвасом */
    layers: (() => { const e = document.querySelector('#page-login .lg-bg');
      if (!e) return null;
      const a = getComputedStyle(e, '::before').backgroundImage;
      const c = getComputedStyle(e, '::after').backgroundImage;
      return { light: /radial-gradient/.test(a), vignette: /radial-gradient/.test(c) }; })(),
  }));
  ok('подложка на месте', BG.bg, BG);
  ok('сетки, авроры, частиц и «дождя» больше нет', BG.junk.length === 0, BG.junk);
  ok('свет сверху рисуется', BG.layers && BG.layers.light, BG.layers);
  ok('виньетка по краям рисуется', BG.layers && BG.layers.vignette, BG.layers);
  await page.close();

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни одна высота не бросила ошибку в консоль', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
