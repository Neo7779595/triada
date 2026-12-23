/* probe_grow — генеральный кабинет: экран «Рост агентств».

   Подменяется только дверь наружу: клиент Supabase (window.SB). Функция базы admin_growth отдаёт данные
   как в тесте базы test_tariffs_admin_growth (период — последние 30 дней, по дням):
     новые 2, прошлый период 1, всего 4, до периода 2; продлили 1 из 2 (раньше 0 из 1); начали работать 1 из 2 (раньше 0 из 1);
     путь 3 → 2 → 1 → 1 → 0; тарифы DTR STARTER 1 (159 000) и DTR CORE 1 (249 000); страны UZ 1, KZ 1;
     «когда регистрируются»: ср·утро, ср·вечер, вс·утро, чт·день — по 1; последние — 10 агентств, у первого имя с тегами.
   На бумаге:
     плитки: «2 · ▲ 100% · было 1»; «4 · ▲ 100% · было 2»; «50% · ▲ 50 п. · было 0%»; «50% · ▲ 50 п. · было 0%»;
     путь: 3 (100%), 2 (67%, −1), 1 (33%, −1), 1 (33%, потерь нет — «−0» не пишем), 0 (срок не кончился); дошли до продления 0%; больше всего теряем до оплаты: 1 из 3;
     тарифы: 159 000 + 249 000 = 408 000 сум в месяц; у каждого по 50% новых;
     «Недели» → период с понедельника 11 недель назад по сегодня, шаг week; «7 дней» в выборе периода → сегодня − 6 … сегодня;
     логотипы в последних регистрациях: своё хранилище — картинка, чужой сервер — буква;
     аватарки тарифов: своё хранилище — картинка, чужой сервер и пропавший файл — эмблема тарифа;
     шапка не перерисовывается: «Недели» — бегунок переезжает под кнопку; «Сравнить с прошлым» — тумблер (role=switch);
     окно периода: надписи в кнопках не вылезают, половинки «Сравнить с» и кнопки «Отмена»/«Показать» равные;
     быстрый выбор — бегунок, окно не перерисовано; клик мимо и Esc закрывают окно, сначала оно гаснет (out);
     Esc возвращает фокус на кнопку дат; Enter на 10-м числе оставляет фокус на нём; тихое обновление не мигает;
     блоки среднего ряда — 420 px, нижнего — 560 px; 10 последних регистраций не помещаются — список листается внутри блока.
   Часы закреплены: 2026-12-21 19:30 UTC — это уже 00:30 22 декабря по Ташкенту (по UTC ещё 21-е). Отсюда числами:
     30 дней — 2026-11-23 … 2026-12-22; 7 дней — 2026-12-16 … 2026-12-22;
     12 недель — 22.12 − 77 = вторник 06.10, с понедельника 2026-10-05; «Прошлый месяц» 10 января 2027 — 2026-12-01 … 2026-12-31.
   Последний шаг пути считается от тех, у кого кончился первый срок (eligible):
     путь 3 → 3 → 2 → 2 → 0, сроков не кончилось — «—», «срок не кончился», теряем «до первого проекта: 1 из 3» (не «до продления»);
     путь 3 → 3 → 3 → 3 → 1, срок кончился у 3 — «33%», строка «1 · 33% из 3 · −2», теряем «до продления: 2 из 3»;
     путь 2 → 0 → 0 → 0 → 0 (как в бою сейчас) — 4 пустых шага блёклые, пунктиром, «—» вместо «0%», одна потеря «−2», капли (52 − 10 = 42 px) только в первом шаге;
     2 → 2 → 0 → 0 → 1 (eligible 1) — капли только до первого пустого шага: 42 и 104 − 10 = 94 px;
     3 → 3 → 3 → 3 → 0 (eligible 3) — «0 · 0% из 3 · −3», шаг пустой, итог «0%», теряем «до продления: 3 из 3». */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const tz = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const add = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = '2026-12-22';

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  /* файлы хранилища: PNG 1×1, «missing» — 404 */
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route('**/storage/v1/object/public/**', route => /missing/.test(route.request().url()) ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await page.clock.install({ time: new Date('2026-12-21T19:30:00Z') });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate((TODAY) => {
    const add = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    window.__rpc = []; window.__fail = null; window.__x = 0;
    const payload = (from, to, step) => {
      const B = []; let d = from; while (d <= to) { B.push({ start: d, end: d, n: 0, prev: 0 }); d = add(d, 1); }
      if (B.length > 10) { B[3].n = 1; B[10].n = 1; B[7].prev = 1; } else if (B.length > 3) { B[3].n = 2; }
      const names = ['<img src=x onerror="window.__x=1">DeTroyd Smart', 'DTR SYSTEM', 'DeTroyd System', 'DeTroyd Smart', 'DTR SYSTEM', 'DeTroyd System', 'DeTroyd Smart', 'DTR SYSTEM', 'DeTroyd System', 'DeTroyd Smart'];
      return { from, to, step,
        buckets: step === 'day' ? B : [{ start: from, end: to, n: 2, prev: 1 }],
        kpi: { new: 2, prev: 1, total: 4, before: 2, renew: 1, eligible: 2, renew_prev: 0, eligible_prev: 1, act: 1, act_base: 2, act_prev: 0, act_base_prev: 1, best: { d: B[3] ? B[3].start : from, n: 1 } },
        monthly: Array.from({ length: 12 }, (_, i) => ({ m: '2026-' + String(i + 1).padStart(2, '0') + '-01', new: i === 11 ? 2 : i % 3, total: 2 + i, renew: i > 8 ? 1 : 0, eligible: i > 8 ? 2 : 0, act: 0, base: 0 })),
        funnel: window.__fun || { started: 3, paid: 2, project: 1, team: 1, renew: 0, eligible: 0 },
        tariffs: [{ key: 'dtr_starter', name: 'DTR STARTER', price: 159000, n: 1 }, { key: 'dtr_core', name: 'DTR CORE', price: 249000, n: 1 }],
        countries: [{ cc: 'KZ', n: 1 }, { cc: 'UZ', n: 1 }],
        heat: [{ dow: 3, part: 1, n: 1 }, { dow: 3, part: 3, n: 1 }, { dow: 7, part: 1, n: 1 }, { dow: 4, part: 2, n: 1 }],
        recent: names.map((nm, i) => ({ id: 'a' + i, name: nm, owner: i % 2 ? 'Мираншах' : 'Нур-Ислам', cc: i % 2 ? 'KZ' : 'UZ', vertical: 'SMM и контент', logo_url: i === 1 ? 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1/logo-1.png' : i === 2 ? 'https://evil.example/l.png' : null, accent: i ? '#8A8FFF' : 'red;background:url(x)',
          plan: 'dtr_starter', plan_name: 'DTR STARTER', at: new Date(Date.now() - (i * 26 + 1) * 3600e3).toISOString(), step: [2, 4, 5, 3, 2, 2, 3, 4, 5, 2][i] })) };
    };
    const q = () => { const api = { select() { return api; }, eq() { return api; }, in() { return api; }, gte() { return api; }, order() { return api; }, limit() { return api; }, or() { return api; }, lt() { return api; }, gt() { return api; }, not() { return api; }, is() { return api; },
      maybeSingle() { return api; }, single() { return api; }, then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return api; };
    const fake = { from: q,
      rpc: async (fn, a) => { window.__rpc.push([fn, a]); if (fn !== 'admin_growth') return { data: null };
        if (window.__fail) return { data: null, error: window.__fail }; return { data: payload(a.p_from, a.p_to, a.p_step), error: null }; },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, functions: { invoke: async () => ({}) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.gxDownload = (fn, text) => { window.__csv = [fn, text]; };
    AGENCIES.length = 0;
    TARIFFS.length = 0;
    TARIFFS.push({ key: 'dtr_starter', name: 'DTR STARTER', price: 159000, sort: 1, limits: {}, feats: [], avatar_url: 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/tariffs/dtr_starter-1.png' },
                 { key: 'dtr_core', name: 'DTR CORE', price: 249000, sort: 2, limits: {}, feats: [], avatar_url: 'https://evil.example/core.png' });
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  }, TODAY);

  console.log('[М] пункт меню и первый запрос');
  await page.evaluate(() => window.genNav('pulse')); await page.waitForTimeout(300);
  const nav = await page.evaluate(() => [...document.querySelectorAll('#nav-general .nav-i')].map(n => n.dataset.gm));
  ok('в меню «Рост» стоит сразу после «Обзора»', nav.indexOf('growth') === nav.indexOf('pulse') + 1, nav);
  await page.click('#nav-general [data-gm="growth"]'); await page.waitForTimeout(1500);
  let call = await page.evaluate(() => window.__rpc.filter(c => c[0] === 'admin_growth').pop());
  ok('в 00:30 по Ташкенту открылось за 30 дней по дням: admin_growth(2026-11-23, 2026-12-22, day)', call && call[1].p_from === '2026-11-23' && call[1].p_to === '2026-12-22' && call[1].p_step === 'day', call);
  const H = await page.evaluate(() => ({ title: document.getElementById('tb-title').textContent, on: document.querySelector('#nav-general [data-gm="growth"]').classList.contains('on'),
    badge: document.getElementById('nav-gr-ct').textContent }));
  ok('заголовок «Рост агентств», пункт подсвечен, рядом «+2»', H.title === 'Рост агентств' && H.on && H.badge === '+2', H);

  console.log('[К] четыре счётчика');
  const K = await page.evaluate(() => [...document.querySelectorAll('.gr-k')].map(k => [k.querySelector('.v').textContent, k.querySelector('.gr-d').textContent, k.querySelector('.was').textContent, k.querySelector('.gr-foot').textContent, k.querySelectorAll('.cols i').length]));
  ok('«Новые агентства» 2 · ▲ 100% · было 1', K[0] && K[0][0] === '2' && K[0][1] === '▲ 100%' && K[0][2] === 'было 1', K[0]);
  ok('«Всего агентств» 4 · ▲ 100% · было 2', K[1] && K[1][0] === '4' && K[1][1] === '▲ 100%' && K[1][2] === 'было 2', K[1]);
  ok('«Продлили» 50% · ▲ 50 п. · было 0% · «1 из 2, у кого кончился срок»', K[2] && K[2][0] === '50%' && K[2][1] === '▲ 50 п.' && K[2][2] === 'было 0%' && K[2][3] === '1 из 2, у кого кончился срок', K[2]);
  ok('«Начали работать» 50% · ▲ 50 п. · было 0%', K[3] && K[3][0] === '50%' && K[3][1] === '▲ 50 п.' && K[3][2] === 'было 0%', K[3]);
  ok('в каждой плитке 12 столбиков истории', K.length === 4 && K.every(k => k[4] === 12), K.map(k => k[4]));

  console.log('[Г] график');
  const G = await page.evaluate(() => ({ bars: document.querySelectorAll('.gr-chart [data-gr-bar]').length, ghost: document.querySelectorAll('.gr-chart svg path[stroke-dasharray]').length,
    chips: [...document.querySelectorAll('.gr-chip')].map(c => c.textContent.replace(/\s+/g, ' ').trim()), total: (document.querySelector('.gr-tag') || {}).textContent }));
  ok('30 столбиков, прошлый период — 1 пунктирный, на конце линии «4»', G.bars === 30 && G.ghost === 1 && G.total === '4', G);
  ok('плашки: новых 2 · без регистраций 28', G.chips[0] === 'новых2' && G.chips[2] === 'без регистраций28', G.chips);
  const box = await page.locator('.gr-area').boundingBox();
  await page.mouse.move(box.x + box.width * (3.5 / 30), box.y + box.height / 2); await page.waitForTimeout(150);
  const T = await page.evaluate(() => { const t = document.querySelector('.gr-tip'); return { hidden: t.hidden, txt: t.textContent.replace(/\s+/g, ' ').trim() }; });
  ok('наведение на 4-й день: «Новых 1 · Всего 3 · Прошлый 0»', !T.hidden && /Новых1Всего3Прошлый0/.test(T.txt.replace(/ /g, '')), T);
  await page.evaluate(() => { window.__head = document.querySelector('.gr-head'); });
  await page.click('.gr-btn.cmp'); await page.waitForTimeout(200);
  const SW = await page.evaluate(() => { const c = document.querySelector('.gr-btn.cmp'), k = c.querySelector('.gr-sw i');
    return { same: document.querySelector('.gr-head') === window.__head, role: c.getAttribute('role'), checked: c.getAttribute('aria-checked'), tr: getComputedStyle(k).transitionProperty }; });
  ok('«Сравнить с прошлым» — тумблер: выключился на месте (шапка та же), ручка едет плавно', SW.same && SW.role === 'switch' && SW.checked === 'false' && /transform/.test(SW.tr), SW);
  const G2 = await page.evaluate(() => ({ ghost: document.querySelectorAll('.gr-chart svg path[stroke-dasharray]').length, legend: /прошлый период/.test(document.querySelector('.gr-chart').textContent) }));
  ok('«Сравнить с прошлым» выключили — пунктирных столбиков и подписи нет', G2.ghost === 0 && !G2.legend, G2);
  await page.click('.gr-btn.cmp'); await page.waitForTimeout(200);

  console.log('[П] путь, тарифы, страны, «когда»');
  const F = await page.evaluate(() => ({ rows: [...document.querySelectorAll('.gr-fun-s > div')].map(d => d.querySelector('.n').textContent.replace(/\s+/g, ' ').trim()),
    tot: document.querySelector('.gr-fun').closest('.gr-card').querySelector('.gr-tot b').textContent, foot: document.querySelector('.gr-fun').closest('.gr-card').querySelector('.gr-foot').textContent }));
  ok('путь 3 · 2 · 1 · 1 · 0 с долями и потерями; у продления — «срок не кончился»', JSON.stringify(F.rows) === JSON.stringify(['3100%', '267%−1', '133%−1', '133%', '0срок не кончился']), F.rows);
  ok('сроков не кончилось — «—» вместо процента продлений; «больше всего теряем до оплаты: 1 из 3»', F.tot === '—' && F.foot === 'Больше всего теряем до оплаты: 1 из 3', F);
  const P = await page.evaluate(() => { const c = document.querySelector('.gr-plans').closest('.gr-card');
    return { tot: c.querySelector('.gr-tot b').textContent, rows: [...c.querySelectorAll('.gr-plan')].map(r => r.querySelector('.nm b').textContent + '|' + r.querySelector('.nm span').textContent + '|' + r.querySelector('.q').textContent.replace(/\s+/g, '')) }; });
  ok('тарифы: 408 000 сум в месяц; DTR STARTER 159 000 · 1 · 50%, DTR CORE 249 000 · 1 · 50%', P.tot === '408 000'
    && P.rows[0] === 'DTR STARTER|159 000 сум в месяц|150%новых' && P.rows[1] === 'DTR CORE|249 000 сум в месяц|150%новых', P);
  const AV = () => page.evaluate(() => [...document.querySelectorAll('.gr-plan .gr-ava')].map(a => { const i = a.querySelector('img'), g = a.querySelector('svg'); return [i ? i.getAttribute('src') : null, !!(g && !g.hasAttribute('hidden'))]; }));
  let av = await AV();
  ok('аватарки тарифов: у STARTER — файл своего хранилища, у CORE (чужой сервер) — эмблема, без картинки',
    av.length === 2 && av[0][0] === 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/tariffs/dtr_starter-1.png' && !av[0][1] && av[1][0] === null && av[1][1], av);
  await page.evaluate(() => { TARIFFS[0].avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/tariffs/missing.png'; });
  await page.evaluate(() => window.genNav('growth')); await page.waitForTimeout(800);
  av = await AV();
  ok('файл аватарки STARTER пропал (404) — вместо «битой картинки» эмблема тарифа', av[0][0] === null && av[0][1], av);
  await page.waitForTimeout(600);
  const C = await page.evaluate(() => { const c = document.querySelector('.gr-map').closest('.gr-card');
    return { leg: [...c.querySelectorAll('.gr-ctry > div')].map(d => d.textContent.replace(/\s+/g, '')), paths: c.querySelectorAll('.box svg path').length, foot: c.querySelector('.gr-foot').textContent }; });
  ok('страны: Казахстан 1, Узбекистан 1; карта нарисована по контурам; «вне Узбекистана — 50%»', C.leg.join() === 'Казахстан1,Узбекистан1' && C.paths > 8 && /50%/.test(C.foot), C);
  const W = await page.evaluate(() => { const c = document.querySelector('.gr-heat').closest('.gr-card');
    return { cells: [...c.querySelectorAll('.gr-heat .c')].map(x => +x.textContent), tot: c.querySelector('.gr-tot b').textContent, pk: c.querySelectorAll('.gr-heat .c.pk').length,
      facts: [...c.querySelectorAll('.gr-facts b')].map(b => b.textContent) }; });
  ok('«когда»: 28 клеток, в сумме 4, у ср·утро и ср·вечер по 1, один пик', W.cells.length === 28 && W.cells.reduce((a, b) => a + b, 0) === 4 && W.cells[2 * 4 + 1] === 1 && W.cells[2 * 4 + 3] === 1 && W.pk === 1 && W.tot === '4', W);
  ok('выводы: пик «ср, утро · 1», лучший день «среда · 2», выходные 25%', W.facts[0] === 'ср, утро · 1' && W.facts[1] === 'среда · 2' && W.facts[2] === '25% регистраций', W.facts);

  console.log('[Р] последние регистрации и безопасность');
  const R = await page.evaluate(() => { const c = document.querySelector('.gr-rec'); const first = c.querySelector('.gr-r');
    return { n: c.querySelectorAll('.gr-r').length, name: first.querySelector('.who b').childNodes[0].textContent, imgs: c.querySelectorAll('.who img').length, x: window.__x,
      logoBg: first.querySelector('.gr-logo .l').getAttribute('style'), isNew: !!first.querySelector('.gr-new'), step: first.querySelector('.gr-track span:last-child').textContent,
      scroll: c.scrollHeight > c.clientHeight + 10, all: document.querySelector('.gr-all').textContent }; });
  ok('10 строк; имя с тегами показано текстом, ничего не выполнилось', R.n === 10 && R.name === '<img src=x onerror="window.__x=1">DeTroyd Smart' && R.imgs === 0 && R.x === 0, R);
  ok('цвет агентства не из палитры (CSS) не попадает в стиль — берётся бирюзовый', /background:#37E6C8/.test(R.logoBg) && !/url\(/.test(R.logoBg), R.logoBg);
  const LG = await page.evaluate(() => [...document.querySelectorAll('.gr-rec .gr-r')].slice(1, 3).map(r => { const i = r.querySelector('.gr-logo img'); return i ? i.getAttribute('src') : r.querySelector('.gr-logo').textContent.trim(); }));
  ok('логотип второй строки — файл своего хранилища; у третьей (чужой сервер) — буква «D», картинки нет', LG[0] === 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1/logo-1.png' && LG[1] === 'D', LG);
  ok('свежая (час назад) — «НОВОЕ», «Шаг 2 из 5 · оплатил тариф»', R.isNew && R.step === 'Шаг 2 из 5 · оплатил тариф', R);
  ok('список не помещается и листается внутри блока; внизу «Все агентства · 4 →»', R.scroll && R.all === 'Все агентства · 4 →', R);
  const SZ = await page.evaluate(() => ({ mid: [...document.querySelectorAll('.gr-mid > .gr-card')].map(c => Math.round(c.getBoundingClientRect().height)),
    low: [...document.querySelectorAll('.gr-low > .gr-card')].map(c => Math.round(c.getBoundingClientRect().height)) }));
  ok('блоки постоянной высоты: средний ряд 420, нижний 560', SZ.mid.length === 3 && SZ.mid.every(h => h === 420) && SZ.low.length === 2 && SZ.low.every(h => h === 560), SZ);

  console.log('[Ш] шаг и период');
  await page.evaluate(() => { window.__head = document.querySelector('.gr-head'); });
  await page.click('.gr-seg [data-gr="step"][data-v="week"]'); await page.waitForTimeout(500);
  const HT = await page.evaluate(() => { const h = document.querySelector('.gr-head'), seg = h.querySelector('.gr-seg'), t = seg.querySelector(':scope > .gr-thumb'), on = seg.querySelector('button.on');
    return { same: h === window.__head, on: on && on.getAttribute('data-v'), t: t && t.style.transform, w: t && t.style.width, want: on && 'translate(' + on.offsetLeft + 'px, ' + on.offsetTop + 'px)', ww: on && on.offsetWidth + 'px', tr: t && getComputedStyle(t).transitionProperty }; });
  ok('«Недели»: шапка не перерисована, бегунок переехал под «Недели» и едет плавно (transform, width)', HT.same && HT.on === 'week' && HT.t === HT.want && HT.w === HT.ww && /transform/.test(HT.tr) && /width/.test(HT.tr), HT);
  call = await page.evaluate(() => window.__rpc.filter(c => c[0] === 'admin_growth').pop());
  ok('«Недели» — с понедельника 2026-10-05 по 2026-12-22, шаг week', call[1].p_step === 'week' && call[1].p_from === '2026-10-05' && call[1].p_to === '2026-12-22', call[1]);
  await page.click('.gr-btn[data-gr="period"]'); await page.waitForTimeout(250);
  const pop = await page.evaluate(() => ({ open: !!document.querySelector('.gr-pop'), pres: [...document.querySelectorAll('.gr-pop nav button')].map(b => b.textContent), days: document.querySelectorAll('.gr-cal .g button').length }));
  ok('выбор периода: 8 быстрых вариантов и два месяца', pop.open && pop.pres.length === 8 && pop.days >= 56, pop);
  const FIT = await page.evaluate(() => { const p = document.querySelector('.gr-pop');
    const over = [...p.querySelectorAll('button')].filter(b => b.offsetWidth && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)).map(b => b.textContent.trim());
    const half = [...p.querySelectorAll('.gr-cmp .gr-seg > button')].map(b => b.offsetWidth), ft = [...p.querySelectorAll('.ft .gr-btn')].map(b => b.offsetWidth);
    const lb = p.querySelector('.gr-cmp .lb'); return { over, half, ft, lbLines: Math.round(lb.getBoundingClientRect().height / parseFloat(getComputedStyle(lb).lineHeight || 18)) }; });
  ok('в окне периода надписи не вылезают за кнопки, «Сравнить с» в одну строку, половинки «Прошлым периодом | Без сравнения» равные, «Отмена» и «Показать» одной ширины',
    FIT.over.length === 0 && FIT.lbLines <= 1 && FIT.half.length === 2 && Math.abs(FIT.half[0] - FIT.half[1]) <= 1 && FIT.ft.length === 2 && FIT.ft[0] === FIT.ft[1], FIT);
  await page.evaluate(() => { window.__navEl = document.querySelector('.gr-pop nav'); });
  await page.click('.gr-pop nav button[data-v="quarter"]'); await page.waitForTimeout(450);
  const NT = await page.evaluate(() => { const n = document.querySelector('.gr-pop nav'), t = n.querySelector(':scope > .gr-thumb'), on = n.querySelector('button.on');
    return { same: n === window.__navEl, on: on && on.getAttribute('data-v'), t: t && t.style.transform, want: on && 'translate(' + on.offsetLeft + 'px, ' + on.offsetTop + 'px)' }; });
  ok('быстрый выбор: окно не перерисовано, подсветка переехала бегунком на «Квартал»', NT.same && NT.on === 'quarter' && NT.t === NT.want, NT);
  await page.click('#app .topbar2 .pg b'); await page.waitForTimeout(40);
  const OUT = await page.evaluate(() => { const p = document.querySelector('.gr-pop'); return p ? p.className : null; });
  await page.waitForTimeout(400);
  ok('клик мимо окна закрывает его плавно: сначала гаснет (out), потом исчезает', OUT && /\bout\b/.test(OUT) && !(await page.$('.gr-pop')), OUT);
  await page.click('.gr-btn[data-gr="period"]'); await page.waitForTimeout(300);
  const DAY = await page.evaluate(() => document.querySelector('.gr-cal .g button[data-v$="-10"]:not([disabled])').getAttribute('data-v'));
  await page.focus('.gr-cal .g button[data-v="' + DAY + '"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  const DF = await page.evaluate(() => { const a = document.activeElement; return a && [a.getAttribute('data-v'), a.classList.contains('end')]; });
  ok('Enter на 10-м числе: день выбран (начало периода), фокус остался на нём', DF && DF[0] === DAY && DF[1], [DAY, DF]);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  const EF = await page.evaluate(() => document.activeElement && document.activeElement.matches('.gr-btn[data-gr="period"]'));
  ok('Esc закрывает окно периода, фокус возвращается на кнопку дат', !(await page.$('.gr-pop')) && EF, EF);
  await page.click('.gr-btn[data-gr="period"]'); await page.waitForTimeout(300);
  await page.click('.gr-pop nav button[data-v="7d"]'); await page.click('.gr-pop [data-gr="papply"]'); await page.waitForTimeout(500);
  call = await page.evaluate(() => window.__rpc.filter(c => c[0] === 'admin_growth').pop());
  ok('«7 дней» → 2026-12-16 … 2026-12-22, по дням; окно закрылось', call[1].p_from === '2026-12-16' && call[1].p_to === '2026-12-22' && call[1].p_step === 'day' && !(await page.$('.gr-pop')), call[1]);

  console.log('[Ф] выгрузка и ошибки');
  await page.click('.gr-btn[data-gr="csv"]'); await page.waitForTimeout(100);
  const CSV = await page.evaluate(() => window.__csv);
  ok('CSV: строка заголовков и по строке на день, «всего» копится', CSV && /^\ufeff?Начало;Конец;Новых;Прошлый период;Всего агентств/.test(CSV[1]) && CSV[1].trim().split('\r\n').length === 8, CSV && CSV[1].slice(0, 120));
  await page.evaluate(() => { window.__fail = { code: 'PGRST202', message: 'Could not find the function public.admin_growth' }; });
  await page.click('.gr-seg [data-gr="step"][data-v="month"]'); await page.waitForTimeout(500);
  const ER = await page.evaluate(() => (document.querySelector('.gr-err') || {}).textContent || '');
  ok('функции в базе нет — сказано прямо и есть «Повторить»', /ещё не добавлена в базу/.test(ER) && /Повторить/.test(ER), ER);
  await page.evaluate(() => { window.__fail = null; }); await page.click('[data-gr="retry"]'); await page.waitForTimeout(500);
  ok('«Повторить» загрузил экран', await page.evaluate(() => document.querySelectorAll('.gr-k').length === 4));
  await page.click('.gr-btn.cmp'); await page.waitForTimeout(60);
  const AN = await page.evaluate(() => getComputedStyle(document.querySelector('.gr-chart')).animationName);
  await page.click('.gr-btn.cmp'); await page.waitForTimeout(400);
  ok('и после перезагрузок график по «Сравнить с прошлым» сменяется плавно (grSwap)', AN === 'grSwap', AN);
  console.log('[В] своё время, обновление, длинный период');
  const funnel = () => page.evaluate(() => { const c = document.querySelector('.gr-fun').closest('.gr-card');
    return { rows: [...c.querySelectorAll('.gr-fun-s > div')].map(d => d.querySelector('.n').textContent.replace(/\s+/g, ' ').trim()), tot: c.querySelector('.gr-tot b').textContent, foot: c.querySelector('.gr-foot').textContent }; });
  const growthCalls = () => page.evaluate(() => window.__rpc.filter(c => c[0] === 'admin_growth').length);
  await page.evaluate(() => { window.__fun = { started: 3, paid: 3, project: 2, team: 2, renew: 0, eligible: 0 }; });
  await page.evaluate(() => window.genNav('growth')); await page.waitForTimeout(400);
  let FN = await funnel();
  ok('путь 3 → 3 → 2 → 2 → 0 без кончившихся сроков: теряем «до первого проекта: 1 из 3», не «до продления»', FN.foot === 'Больше всего теряем до первого проекта: 1 из 3' && FN.tot === '—', FN);
  await page.evaluate(() => { window.__fun = { started: 3, paid: 3, project: 3, team: 3, renew: 1, eligible: 3 }; });
  await page.evaluate(() => window.genNav('growth')); await page.waitForTimeout(400);
  FN = await funnel();
  ok('путь 3 → 3 → 3 → 3 → 1, срок кончился у 3: «33%», «1 · 33% из 3 · −2», теряем «до продления: 2 из 3»',
    FN.tot === '33%' && FN.rows[4] === '133% из 3−2' && FN.foot === 'Больше всего теряем до продления: 2 из 3', FN);
  await page.evaluate(() => { window.__fun = { started: 2, paid: 0, project: 0, team: 0, renew: 0, eligible: 0 }; });
  await page.evaluate(() => window.genNav('growth')); await page.waitForTimeout(400);
  FN = await funnel();
  const EM = await page.evaluate(() => { const c = document.querySelector('.gr-fun').closest('.gr-card');
    return { emptyBands: c.querySelectorAll('.gr-fl.empty').length, emptyRows: c.querySelectorAll('.gr-fun-s > div.empty').length, ems: c.querySelectorAll('.gr-fun-s em').length,
      dash: c.querySelector('.gr-fl.empty') && c.querySelector('.gr-fl.empty').getAttribute('stroke-dasharray'), drops: [...c.querySelectorAll('.gr-drop')].map(x => x.style.getPropertyValue('--gr-dy')) }; });
  ok('2 начали в боте, никто не оплатил: 4 пустых шага блёклые и пунктиром, вместо «0%» — «—», красных «−0» нет; потеря одна: «−2» у оплаты',
    JSON.stringify(FN.rows) === JSON.stringify(['2100%', '0—−2', '0—', '0—', '0срок не кончился']) && EM.emptyBands === 4 && EM.emptyRows === 4 && EM.ems === 1 && EM.dash === '3 3', { FN, EM });
  ok('капли падают только по первому шагу (там 2 человека), не по пустым', EM.drops.length === 1 && EM.drops[0] === '42px', EM.drops);
  ok('пустой шаг блёклый: заливка .1 вместо .88', await page.evaluate(() => document.querySelector('.gr-fl.empty').getAttribute('fill-opacity') === '.1'));
  await page.evaluate(() => { window.__fun = { started: 2, paid: 2, project: 0, team: 0, renew: 1, eligible: 1 }; });
  await page.evaluate(() => window.genNav('growth')); await page.waitForTimeout(400);
  const D2 = await page.evaluate(() => [...document.querySelectorAll('.gr-drop')].map(x => x.style.getPropertyValue('--gr-dy')));
  ok('«рваные» данные 2 → 2 → 0 → 0 → 1: капли только до первого пустого шага — 42 и 94 px', JSON.stringify(D2) === JSON.stringify(['42px', '94px']), D2);
  await page.evaluate(() => { window.__fun = { started: 3, paid: 3, project: 3, team: 3, renew: 0, eligible: 3 }; });
  await page.evaluate(() => window.genNav('growth')); await page.waitForTimeout(400);
  FN = await funnel();
  const RW = await page.evaluate(() => document.querySelectorAll('.gr-fun-s > div')[4].classList.contains('empty'));
  ok('срок кончился у 3, никто не продлил: «0 · 0% из 3 · −3», шаг пустой, итог «0%», теряем «до продления: 3 из 3»',
    FN.rows[4] === '00% из 3−3' && RW && FN.tot === '0%' && FN.foot === 'Больше всего теряем до продления: 3 из 3', { FN, RW });
  await page.evaluate(() => { window.__fun = null; });
  await page.evaluate(() => { document.querySelector('.gr-rec').scrollTop = 200; });
  await page.click('.gr-btn[data-gr="period"]'); await page.waitForTimeout(200);
  let n0 = await growthCalls();
  await page.evaluate(() => window.genNav('growth')); await page.waitForTimeout(400);
  let ST = await page.evaluate(() => ({ pop: !!document.querySelector('.gr-pop'), top: document.querySelector('.gr-rec').scrollTop }));
  ok('повторный вход на открытый «Рост» (обновление из базы) не закрыл выбор периода и не сбросил прокрутку списка', ST.pop && ST.top === 200 && await growthCalls() === n0 + 1, ST);
  await page.click('.gr-pop [data-gr="pcancel"]'); await page.waitForTimeout(150);
  await page.clock.runFor(121000); await page.waitForTimeout(300);
  ST = await page.evaluate(() => ({ top: document.querySelector('.gr-rec').scrollTop }));
  ok('тихое обновление раз в 2 минуты сходило в базу и оставило список на месте', await growthCalls() === n0 + 2 && ST.top === 200, ST);
  ok('тихое обновление не мигает: экран без мягкой смены (swap)', await page.evaluate(() => !document.querySelector('.gr-body').classList.contains('swap')));
  await page.evaluate(() => document.getElementById('app').classList.remove('on'));
  n0 = await growthCalls(); await page.clock.runFor(121000); await page.waitForTimeout(200);
  ok('вышли из кабинета — таймер в базу не ходит', await growthCalls() === n0);
  await page.evaluate(() => document.getElementById('app').classList.add('on'));
  await page.evaluate(() => { window.__fail = { code: 'P0001', message: 'bad_period' }; }); await page.click('[data-gr="step"][data-v="day"]'); await page.waitForTimeout(400);
  const BP = await page.evaluate(() => (document.querySelector('.gr-err') || {}).textContent || '');
  ok('длинный период — по-человечески: «не больше 3 лет», без «bad_period»', /не больше 3 лет/.test(BP) && !/bad_period/.test(BP), BP);
  await page.evaluate(() => { window.__fail = { code: '42501', message: 'not_allowed' }; }); await page.click('[data-gr="retry"]'); await page.waitForTimeout(400);
  n0 = await growthCalls(); await page.clock.runFor(121000); await page.waitForTimeout(200);
  const NA = await page.evaluate(() => (document.querySelector('.gr-err') || {}).textContent || '');
  ok('нет прав — «только владелец платформы», и таймер больше не спрашивает', /только владелец платформы/.test(NA) && await growthCalls() === n0, NA);
  await page.evaluate(() => { window.__fail = null; }); await page.click('[data-gr="retry"]'); await page.waitForTimeout(400);
  await page.click('.gr-btn[data-gr="period"]'); await page.waitForTimeout(150);
  await page.click('.gr-cal .g button[data-v="2026-12-01"]'); await page.waitForTimeout(100);
  const DIS = await page.evaluate(() => { const b = v => document.querySelector('.gr-cal .g button[data-v="' + v + '"]'); return [b('2026-12-02') && b('2026-12-02').disabled, b('2026-12-23') && b('2026-12-23').disabled]; });
  await page.click('.gr-pop [data-gr="pcancel"]');
  ok('в календаре нельзя выбрать завтра (23.12), а 02.12 — можно', DIS[0] === false && DIS[1] === true, DIS);
  await page.clock.setFixedTime(new Date('2027-01-10T07:00:00Z'));
  await page.click('.gr-btn[data-gr="period"]'); await page.waitForTimeout(150);
  await page.click('.gr-pop nav button[data-v="pmonth"]'); await page.click('.gr-pop [data-gr="papply"]'); await page.waitForTimeout(400);
  call = await page.evaluate(() => window.__rpc.filter(c => c[0] === 'admin_growth').pop());
  ok('10 января «Прошлый месяц» — 2026-12-01 … 2026-12-31', call[1].p_from === '2026-12-01' && call[1].p_to === '2026-12-31', call[1]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('.gr-btn[data-gr="period"]'); await page.waitForTimeout(200);
  const MB = await page.evaluate(() => { const r = document.querySelector('.gr-pop').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), document.querySelectorAll('.gr-cal > div').length, [...document.querySelectorAll('.gr-cal > div')].filter(d => d.offsetParent).length]; });
  ok('на телефоне (390) выбор периода целиком на экране и показывает один месяц', MB[0] >= 0 && MB[1] <= 390 && MB[3] === 1, MB);
  await page.click('.gr-pop [data-gr="pcancel"]'); await page.setViewportSize({ width: 1440, height: 1000 });

  await page.evaluate(() => window.genNav('agencies')); await page.waitForTimeout(300);
  ok('ушли в «Агентства» — «Рост» больше не рисуется поверх', await page.evaluate(() => !document.querySelector('#content .gr-page')));
  const n1 = await growthCalls(); await page.clock.runFor(121000); await page.waitForTimeout(200);
  ok('после ухода с экрана таймер в базу не ходит', await growthCalls() === n1);

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
