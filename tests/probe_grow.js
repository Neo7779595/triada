/* probe_grow — генеральный кабинет: экран «Рост агентств».

   Подменяется только дверь наружу: клиент Supabase (window.SB). Функция базы admin_growth отдаёт данные
   как в тесте базы test_tariffs_admin_growth (период — последние 30 дней, по дням):
     новые 2, прошлый период 1, всего 4, до периода 2; продлили 1 из 2 (раньше 0 из 1); начали работать 1 из 2 (раньше 0 из 1);
     путь 3 → 2 → 1 → 1 → 0; тарифы DTR STARTER 1 (159 000) и DTR CORE 1 (249 000); страны UZ 1, KZ 1;
     «когда регистрируются»: ср·утро, ср·вечер, вс·утро, чт·день — по 1; последние — 10 агентств, у первого имя с тегами.
   На бумаге:
     плитки: «2 · ▲ 100% · было 1»; «4 · ▲ 100% · было 2»; «50% · ▲ 50 п. · было 0%»; «50% · ▲ 50 п. · было 0%»;
     путь: 3 (100%), 2 (67%, −1), 1 (33%, −1), 1 (33%, −0), 0 (0%, −1); дошли до продления 0%; больше всего теряем до оплаты: 1 из 3;
     тарифы: 159 000 + 249 000 = 408 000 сум в месяц; у каждого по 50% новых;
     «Недели» → период с понедельника 11 недель назад по сегодня, шаг week; «7 дней» в выборе периода → сегодня − 6 … сегодня;
     блоки среднего ряда — 420 px, нижнего — 560 px; 10 последних регистраций не помещаются — список листается внутри блока. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const tz = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const add = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = tz(new Date());
const mon = iso => { const d = new Date(iso + 'T00:00:00Z'); return add(iso, -((d.getUTCDay() + 6) % 7)); };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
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
        funnel: { started: 3, paid: 2, project: 1, team: 1, renew: 0, eligible: 0 },
        tariffs: [{ key: 'dtr_starter', name: 'DTR STARTER', price: 159000, n: 1 }, { key: 'dtr_core', name: 'DTR CORE', price: 249000, n: 1 }],
        countries: [{ cc: 'KZ', n: 1 }, { cc: 'UZ', n: 1 }],
        heat: [{ dow: 3, part: 1, n: 1 }, { dow: 3, part: 3, n: 1 }, { dow: 7, part: 1, n: 1 }, { dow: 4, part: 2, n: 1 }],
        recent: names.map((nm, i) => ({ id: 'a' + i, name: nm, owner: i % 2 ? 'Мираншах' : 'Нур-Ислам', cc: i % 2 ? 'KZ' : 'UZ', vertical: 'SMM и контент', logo_url: null, accent: i ? '#8A8FFF' : 'red;background:url(x)',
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
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  }, TODAY);

  console.log('[М] пункт меню и первый запрос');
  await page.evaluate(() => window.genNav('pulse')); await page.waitForTimeout(300);
  const nav = await page.evaluate(() => [...document.querySelectorAll('#nav-general .nav-i')].map(n => n.dataset.gm));
  ok('в меню «Рост» стоит сразу после «Обзора»', nav.indexOf('growth') === nav.indexOf('pulse') + 1, nav);
  await page.click('#nav-general [data-gm="growth"]'); await page.waitForTimeout(1500);
  let call = await page.evaluate(() => window.__rpc.filter(c => c[0] === 'admin_growth').pop());
  ok('открылось за последние 30 дней по дням: admin_growth(сегодня − 29, сегодня, day)', call && call[1].p_from === add(TODAY, -29) && call[1].p_to === TODAY && call[1].p_step === 'day', call);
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
  await page.click('.gr-btn.cmp'); await page.waitForTimeout(200);
  const G2 = await page.evaluate(() => ({ ghost: document.querySelectorAll('.gr-chart svg path[stroke-dasharray]').length, legend: /прошлый период/.test(document.querySelector('.gr-chart').textContent) }));
  ok('«Сравнить с прошлым» выключили — пунктирных столбиков и подписи нет', G2.ghost === 0 && !G2.legend, G2);
  await page.click('.gr-btn.cmp'); await page.waitForTimeout(200);

  console.log('[П] путь, тарифы, страны, «когда»');
  const F = await page.evaluate(() => ({ rows: [...document.querySelectorAll('.gr-fun-s > div')].map(d => d.querySelector('.n').textContent.replace(/\s+/g, ' ').trim()),
    tot: document.querySelector('.gr-fun').closest('.gr-card').querySelector('.gr-tot b').textContent, foot: document.querySelector('.gr-fun').closest('.gr-card').querySelector('.gr-foot').textContent }));
  ok('путь 3 · 2 · 1 · 1 · 0 с долями и потерями', JSON.stringify(F.rows) === JSON.stringify(['3100%', '267%−1', '133%−1', '133%−0', '00%−1']), F.rows);
  ok('«0% дошли до продления» и «больше всего теряем до оплаты: 1 из 3»', F.tot === '0%' && F.foot === 'Больше всего теряем до оплаты: 1 из 3', F);
  const P = await page.evaluate(() => { const c = document.querySelector('.gr-plans').closest('.gr-card');
    return { tot: c.querySelector('.gr-tot b').textContent, rows: [...c.querySelectorAll('.gr-plan')].map(r => r.querySelector('.nm b').textContent + '|' + r.querySelector('.nm span').textContent + '|' + r.querySelector('.q').textContent.replace(/\s+/g, '')) }; });
  ok('тарифы: 408 000 сум в месяц; DTR STARTER 159 000 · 1 · 50%, DTR CORE 249 000 · 1 · 50%', P.tot === '408 000'
    && P.rows[0] === 'DTR STARTER|159 000 сум в месяц|150%новых' && P.rows[1] === 'DTR CORE|249 000 сум в месяц|150%новых', P);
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
  ok('свежая (час назад) — «НОВОЕ», «Шаг 2 из 5 · оплатил тариф»', R.isNew && R.step === 'Шаг 2 из 5 · оплатил тариф', R);
  ok('список не помещается и листается внутри блока; внизу «Все агентства · 4 →»', R.scroll && R.all === 'Все агентства · 4 →', R);
  const SZ = await page.evaluate(() => ({ mid: [...document.querySelectorAll('.gr-mid > .gr-card')].map(c => Math.round(c.getBoundingClientRect().height)),
    low: [...document.querySelectorAll('.gr-low > .gr-card')].map(c => Math.round(c.getBoundingClientRect().height)) }));
  ok('блоки постоянной высоты: средний ряд 420, нижний 560', SZ.mid.length === 3 && SZ.mid.every(h => h === 420) && SZ.low.length === 2 && SZ.low.every(h => h === 560), SZ);

  console.log('[Ш] шаг и период');
  await page.click('.gr-seg [data-gr="step"][data-v="week"]'); await page.waitForTimeout(500);
  call = await page.evaluate(() => window.__rpc.filter(c => c[0] === 'admin_growth').pop());
  ok('«Недели» — 12 недель с понедельника, шаг week', call[1].p_step === 'week' && call[1].p_from === mon(add(TODAY, -77)) && call[1].p_to === TODAY, call[1]);
  await page.click('.gr-btn[data-gr="period"]'); await page.waitForTimeout(250);
  const pop = await page.evaluate(() => ({ open: !!document.querySelector('.gr-pop'), pres: [...document.querySelectorAll('.gr-pop nav button')].map(b => b.textContent), days: document.querySelectorAll('.gr-cal .g button').length }));
  ok('выбор периода: 8 быстрых вариантов и два месяца', pop.open && pop.pres.length === 8 && pop.days >= 56, pop);
  await page.click('.gr-pop nav button[data-v="7d"]'); await page.click('.gr-pop [data-gr="papply"]'); await page.waitForTimeout(500);
  call = await page.evaluate(() => window.__rpc.filter(c => c[0] === 'admin_growth').pop());
  ok('«7 дней» → сегодня − 6 … сегодня, по дням; окно закрылось', call[1].p_from === add(TODAY, -6) && call[1].p_to === TODAY && call[1].p_step === 'day' && !(await page.$('.gr-pop')), call[1]);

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
  await page.evaluate(() => window.genNav('agencies')); await page.waitForTimeout(300);
  ok('ушли в «Агентства» — «Рост» больше не рисуется поверх', await page.evaluate(() => !document.querySelector('#content .gr')));

  ok('без ошибок в консоли', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
