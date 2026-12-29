/* probe_lgfit — экран входа помещается целиком и стоит симметрично.

   Требование заказчика буквальное: «чтобы ничего вниз не ушло, чтобы всё на глазах». На восьми реальных высотах
   ни один пиксель не выходит за кадр, а имя и форма стоят на одной оси.

   30.12.2026 владелец выбрал минималистичный вход: имя, два поля, кнопка. Левой колонки с тремя пунктами и плёнкой
   экранов больше нет — вместо проверок её состава проверяется, что лишнего на экране не осталось, а всё нужное есть.
   Ось теперь вертикальная: свес имени и формы слева и справа одинаковый. */
const { chromium } = require('playwright');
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
        axis: Math.round(Math.abs((st.left + st.right) / 2 - (cd.left + cd.right) / 2) + Math.abs((cd.left + cd.right) / 2 - document.documentElement.clientWidth / 2)),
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

  console.log('\n[B] симметрия: имя и форма на одной оси, по центру окна');
  M.forEach(m => ok(`${m.w}×${m.h}: свес слева равен свесу справа`, m.axis <= 1,
    { ось: m.axis }));
  ok('имя не давит форму',
    M.every(m => m.stage <= m.card * 1.5),
    M.map(m => [m.w + 'x' + m.h, m.stage, m.card, +(m.stage / m.card).toFixed(2)]));

  console.log('\n[C] состав колонки');
  const page = await b.newPage({ viewport: { width: 1512, height: 870 } });
  page.on('pageerror', e => errs.push('1512x870: ' + String(e).slice(0, 160)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const C = await page.evaluate(() => {
    const vis = q => { const e = document.querySelector(q); return !!e && e.getClientRects().length > 0; };
    return { h1: document.querySelector('#page-login h1').textContent.replace(/\s+/g, ' ').trim(), text: document.getElementById('page-login').innerText,
      need: ['#lg-login', '#lg-pass', '#lg-btn', '#lg-lost', '#lg-demo-btn', '#lg-reg-btn', '#lg-consult-btn'].filter(q => !vis(q)),
      extra: ['.lg-facts', '.lg-strip', '.lg-win', '#page-login img'].filter(q => document.querySelector(q)),
      nav: [...document.querySelectorAll('.lg-nav a')].map(a => ({ t: a.textContent.trim(), href: a.getAttribute('href') })) };
  });
  ok('имя платформы — главный заголовок', C.h1 === 'Detroyd Smart System', C.h1);
  ok('все кнопки на месте: войти, забыли пароль, демо, открыть агентство, консультация', C.need.length === 0, C.need);
  ok('ничего лишнего: ни пунктов, ни плёнки, ни картинок', C.extra.length === 0, C.extra);
  ok('слова «деньги» на входе нет', !/деньги/i.test(C.text), (C.text.match(/.{0,30}деньг.{0,30}/i) || [])[0]);

  console.log('\n[D] ссылки живые');
  ok('внизу четыре раздела', C.nav.length === 4, C.nav);
  ok('и у каждого настоящий адрес', C.nav.every(a => a.href && a.href !== '#' && a.href.startsWith('/')), C.nav);
  ok('страница платформы — среди них', C.nav.some(a => a.href === '/platform/'), C.nav);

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
