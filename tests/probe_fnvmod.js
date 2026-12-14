/* probe_fnvmod — новый вид «Финансов», этап 5: окна «Журнал операций», «Счета», «Ближайшие 30 дней»
   (docs/design/finance-redesign.md, раздел 4). Каркас окна — этап 1 (probe_fnvshell); здесь — содержимое.

   Стенд — общий с описью действий (_finactions_lib.js, вариант «full»), дата прогона 13.12.2026.
   Счета: Наличные, Операционная карта, Резервный счёт (резерв), Баланс NUR (благотворительность).
   Ноябрь и декабрь, всё 1-го: оплаты MATRAS 5 000 000 и Chaqqon 6 000 000 на карту, APOLO 4 000 000 и аванс
   1 000 000 наличными, вклад собственника 5 000 000 наличными, расходы 1 350 000 и 900 000 с карты;
   и в каждом месяце «Расход · Аренда» 2 000 000, отменён с причиной «тест».
   Посчитано на бумаге:
   ЖУРНАЛ
     [С] плитки за декабрь: Пришло 5 + 6 + 4 + 1 + 5 = 21 000 000 — «16 млн от клиентов · 5 млн вклад»;
         Ушло −2 250 000 — «2 расхода» (отменённая аренда не считается); Переводы 0 — «переводов нет»;
         Операций 7 — «и 1 отменена».
     [Д] операции по дням, новые сверху: «1 декабря» (+21 000 000 · −2 250 000), затем «1 ноября».
     [Р] «Расход · Аренда» — отменена: сумма зачёркнута, «Отменено: тест», вместо кнопки — «отменена»;
         «Расход · Софт и подписки» −1 350 000 со счёта «Операционная карта» — кнопка «Отменить».
     [Ф] «Пришло» — только поступления; «Отменённые» выключены — отменённых строк нет; счётчик «Отменённые 2»
         (аренда в ноябре и в декабре); поиск «аренд» — две строки; счёт «Наличные» — только операции наличными.
     [Ш] в шапке «Экспорт» и «+ Операция»; «Экспорт» отдаёт CSV из того, что сейчас в списке: 8 + 8 = 16 операций.
   СЧЕТА
     [С] Всего денег 37 500 000 «на 4 счетах»: наличные 10 + 10 = 20 000 000, карта (11 − 2,25) × 2 = 17 500 000;
         В обороте 37 500 000; Резерв 0 «не трогаем»; Фонд 0 «благотворительность».
     [Т] строки: Наличные (Наличка · в обороте, 20 000 000), Операционная карта (Карта · в обороте, 17 500 000),
         Резервный счёт «резерв» (не в обороте, 0), Баланс NUR «благотворительность» (не в обороте, 0);
         у каждой «Сверить» и «Изменить»; в шапке «Готово» и «+ Новый счёт».
   30 ДНЕЙ (13 декабря — 12 января)
     [С] сейчас в обороте 37 500 000; 1 января уйдёт 4 000 000 + 1 350 000 + 900 000 = 6 250 000 («3 платежа»),
         придёт 6 000 000 + 15 000 000 = 21 000 000 («2 оплаты»); минимум 37,5 − 6,25 = 31 250 000 «1 янв»;
         через 30 дней 37,5 − 6,25 + 21 = 52 250 000 «12 января».
     [Т] строки 1 января «через 19 дней»: Видео · Оператор Умар −4 000 000 → 33 500 000, Разработка · Claude
         −1 350 000 → 32 150 000, Разработка · Vercel −900 000 → 31 250 000, Chaqqon.agency +6 000 000 → 37 250 000,
         MATRAS PREMIER +15 000 000 → 52 250 000; «Оплатить» у расходов, «Получено» у поступлений;
         в шапке «Регулярные платежи».
   ОБЩЕЕ: только просмотр — ни «Отменить», ни «Сверить/Изменить», ни «Оплатить»; числа — Onest; кругов нет. */
const { chromium } = require('playwright');
const { seed } = require('./_finactions_lib');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const flat = s => String(s || '').replace(/\s/g, '');

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await page.clock.install({ time: new Date('2026-12-13T12:00:00+05:00') });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await seed(page, 'full');
  const open = f => page.evaluate(f => { finClose(); window._FINOFF = 0; window._FN2TAB = 'dash'; renderFinance(); (new Function(f))(); }, f);
  const tiles = () => page.evaluate(() => Array.from(document.querySelectorAll('#ov-fin .fnv-mk .fnv-kc')).map(e => [((e.querySelector('.fn2-lb') || {}).textContent || '').trim(),
    ((e.querySelector('.fn2-big') || {}).textContent || '').replace(/\s/g, ''), ((e.querySelector('.fnv-ks') || {}).textContent || '').replace(/\s+/g, ' ').trim()]));
  const head = () => page.evaluate(() => Array.from(document.querySelectorAll('#ov-fin .modal > .fnv-mh-a button')).map(x => [x.textContent.replace(/\s+/g, ' ').trim(), x.getAttribute('onclick') || '']));

  /* ═══ журнал ═══ */
  await open('finLogOpen()'); await page.waitForTimeout(150);
  const JT = await tiles();
  ok('[С] журнал: Пришло за декабрь +21 000 000 · Ушло −2 250 000 · Переводы 0 · Операций 7',
    JT.map(x => x[0] + ':' + x[1]).join('|') === 'Пришло за декабрь:+21000000|Ушло:−2250000|Переводы:0|Операций:7', JT);
  ok('[С] подписи: «16 млн от клиентов · 5 млн вклад», «2 расхода», «переводов нет», «и 1 отменена»',
    JT.map(x => x[2]).join('|') === '16 млн от клиентов · 5 млн вклад|2 расхода|переводов нет|и 1 отменена', JT.map(x => x[2]));
  const J = await page.evaluate(() => { const r = document.querySelector('#ov-fin .modal-b'), t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return { days: Array.from(r.querySelectorAll('.fnv-lday')).map(d => [t(d.querySelector('.fnv-lday-t')), t(d.querySelector('.fnv-lday-s'))]),
      rows: Array.from(r.querySelectorAll('.fnv-lrow')).map(x => ({ t: t(x.querySelector('.fnv-lr-t')), s: t(x.querySelector('.fnv-lr-s')), acc: t(x.querySelector('.fnv-lr-ac')),
        a: t(x.querySelector('.fnv-lr-a')), void: x.classList.contains('void'), strike: !!x.querySelector('.fnv-lr-a s'), x: t(x.querySelector('.fnv-lr-x')),
        on: ((x.querySelector('.fnv-lr-x button') || { getAttribute: () => '' }).getAttribute('onclick')) || '' })),
      seg: Array.from(r.querySelectorAll('.fnv-lf .fnv-seg2 button')).map(t), vt: t(r.querySelector('.fnv-ltg')) }; });
  ok('[Д] дни: «1 декабря» (+21 000 000 · −2 250 000), затем «1 ноября»',
    J.days.length === 2 && J.days[0][0] === '1 декабря' && J.days[0][1] === '+21 000 000 · −2 250 000' && J.days[1][0] === '1 ноября', J.days);
  const ar = J.rows.filter(x => x.t === 'Расход · Аренда')[0] || {}, sw = J.rows.filter(x => x.t === 'Расход · Софт и подписки' && flat(x.a) === '−1350000')[0] || {};
  ok('[Р] «Расход · Аренда» отменена: зачёркнуто, «Отменено: тест», «отменена»', ar.void && ar.strike && /Отменено: тест/.test(ar.s) && ar.x === 'отменена', ar);
  ok('[Р] «Расход · Софт и подписки» −1 350 000, «Операционная карта», кнопка «Отменить»', sw.acc === 'Операционная карта' && sw.x === 'Отменить' && /^finOpVoid\('/.test(sw.on), sw);
  ok('[Ф] фильтр: Всё · Пришло · Ушло · Переводы · Сверка; «Отменённые 2»', J.seg.join('|') === 'Всё|Пришло|Ушло|Переводы|Сверка' && J.vt === 'Отменённые 2', [J.seg, J.vt]);
  const F = await page.evaluate(async () => { const rows = () => Array.from(document.querySelectorAll('#ov-fin .fnv-lrow'));
    const seg = t => { const b = Array.from(document.querySelectorAll('#ov-fin .fnv-lf .fnv-seg2 button')).filter(x => x.textContent.trim() === t)[0]; if (b) b.click(); };
    const out = {};
    seg('Пришло'); await new Promise(z => setTimeout(z, 30)); out.inn = rows().every(x => /^\+/.test(x.querySelector('.fnv-lr-a').textContent.trim())) && rows().length > 0;
    seg('Всё'); await new Promise(z => setTimeout(z, 30));
    const tg = document.querySelector('#ov-fin .fnv-ltg input'); if (!tg) return out; tg.click(); await new Promise(z => setTimeout(z, 30)); out.noVoid = rows().length > 0 && !rows().some(x => x.classList.contains('void'));
    document.querySelector('#ov-fin .fnv-ltg input').click(); await new Promise(z => setTimeout(z, 30));
    const q = document.getElementById('fnx-lf-q'); q.focus(); q.value = 'аренд'; q.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(z => setTimeout(z, 30));
    out.q = rows().length; out.focus = document.activeElement && document.activeElement.id === 'fnx-lf-q';
    finLogSet('q', ''); finLogSet('acc', 'cash'); await new Promise(z => setTimeout(z, 30));
    out.cash = rows().map(x => x.querySelector('.fnv-lr-ac').textContent.trim()).every(t => t === 'Наличные') && rows().length > 0;
    finLogSet('acc', ''); return out; });
  ok('[Ф] «Пришло» — только плюс; «Отменённые» выкл — без отменённых; поиск «аренд» — 2 строки, фокус в поле; «Наличные» — только наличные',
    F.inn && F.noVoid && F.q === 2 && F.focus && F.cash, F);
  const JH = await head();
  ok('[Ш] в шапке «Экспорт» и «+ Операция»', JH.map(x => x[0]).join('|') === 'Экспорт|+ Операция' && JH[1][1] === 'finOpOpen()', JH);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 4000 }).catch(() => null), page.evaluate(() => typeof fnvLogCsv === 'function' && fnvLogCsv())]);
  let csv = ''; if (dl) { const fs = require('fs'); csv = fs.readFileSync(await dl.path(), 'utf8'); }
  ok('[Ш] «Экспорт» — CSV списка: заголовок, 16 операций, «Аренда» с причиной отмены', /^\uFEFF?Дата;Операция;Счёт;Сумма/.test(csv) && csv.trim().split('\n').length === 17 && /Аренда.*тест/.test(csv), csv.slice(0, 200));

  /* ═══ счета ═══ */
  await open('finAccOpen()'); await page.waitForTimeout(150);
  const AT = await tiles();
  ok('[С] счета: Всего денег 37 500 000 · В обороте 37 500 000 · Резерв 0 · Фонд 0',
    AT.map(x => x[0] + ':' + x[1]).join('|') === 'Всего денег:37500000|В обороте:37500000|Резерв:0|Фонд:0', AT);
  ok('[С] подписи: «на 4 счетах», «Наличные, Операционная карта», «не трогаем», «благотворительность»',
    AT.map(x => x[2]).join('|') === 'на 4 счетах|Наличные, Операционная карта|не трогаем|благотворительность', AT.map(x => x[2]));
  const A = await page.evaluate(() => Array.from(document.querySelectorAll('#ov-fin .fnv-arow')).map(x => { const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return { n: t(x.querySelector('.fnv-ar-n')), tag: t(x.querySelector('.fnv-ar-n + .fnv-tag, .fnv-ar-t .fnv-tag')), ty: t(x.querySelector('.fnv-ar-k')), b: t(x.querySelector('.fnv-ar-b')),
      btn: Array.from(x.querySelectorAll('button')).map(y => y.textContent.trim() + '=' + y.getAttribute('onclick')).join('|') }; }));
  ok('[Т] строки: Наличные · Операционная карта · Резервный счёт · Баланс NUR', A.map(x => x.n).join('|') === 'Наличные|Операционная карта|Резервный счёт|Баланс NUR', A.map(x => x.n));
  ok('[Т] тип и оборот: «Наличка в обороте», «Карта в обороте», «Карта не в обороте» ×2',
    A.map(x => x.ty).join('|') === 'Наличка в обороте|Карта в обороте|Карта не в обороте|Карта не в обороте', A.map(x => x.ty));
  ok('[Т] остатки 20 000 000 · 17 500 000 · 0 · 0; метки «резерв», «благотворительность»',
    A.map(x => flat(x.b)).join('|') === '20000000|17500000|0|0' && A[2].tag === 'резерв' && A[3].tag === 'благотворительность', A);
  ok('[Т] у каждого «Сверить» и «Изменить»', A.length === 4 && A.every(x => /^Сверить=finRecOpen\('[a-z]+'\)\|Изменить=finAccEdit\('[a-z]+'\)$/.test(x.btn)), A.map(x => x.btn));
  const AH = await head();
  ok('[Т] в шапке «Готово» и «+ Новый счёт»', AH.map(x => x[0] + '=' + x[1]).join('|') === "Готово=finAccDone()|+ Новый счёт=finAccEdit('')", AH);

  /* ═══ 30 дней ═══ */
  await open('fn2Upcoming()'); await page.waitForTimeout(150);
  const UT = await tiles();
  ok('[С] 30 дней: Сейчас в обороте 37 500 000 · Уйдёт −6 250 000 · Придёт +21 000 000 · Через 30 дней 52 250 000',
    UT.map(x => x[0] + ':' + x[1]).join('|') === 'Сейчас в обороте:37500000|Уйдёт:−6250000|Придёт:+21000000|Через 30 дней:52250000', UT);
  ok('[С] подписи: «минимум 31 250 000 · 1 янв», «3 платежа», «2 оплаты», «12 января»',
    UT.map(x => x[2]).join('|') === 'минимум 31 250 000 · 1 янв|3 платежа|2 оплаты|12 января', UT.map(x => x[2]));
  const U = await page.evaluate(() => Array.from(document.querySelectorAll('#ov-fin .fnv-urow')).map(x => { const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return { d: t(x.querySelector('.fnv-ur-d')), w: t(x.querySelector('.fnv-ur-w')), t: t(x.querySelector('.fnv-ur-t')), a: t(x.querySelector('.fnv-ur-a')), r: t(x.querySelector('.fnv-ur-r')),
      x: t(x.querySelector('.fnv-ur-x')) }; }));
  ok('[Т] пять строк 1 января «через 19 дней»', U.length === 5 && U.every(x => x.d === '1 янв' && x.w === 'через 19 дней'), U.map(x => x.d + '/' + x.w));
  ok('[Т] порядок и остаток: Видео −4 000 000 → 33 500 000 … MATRAS +15 000 000 → 52 250 000',
    U.map(x => x.t + ':' + flat(x.a) + ':' + flat(x.r)).join('|') === 'Видео · Оператор Умар:−4000000:33500000|Разработка · Claude:−1350000:32150000|Разработка · Vercel:−900000:31250000|Chaqqon.agency:+6000000:37250000|MATRAS PREMIER:+15000000:52250000', U);
  ok('[Т] «Оплатить» у расходов, «Получено» у поступлений', U.map(x => x.x).join('|') === 'Оплатить|Оплатить|Оплатить|Получено|Получено', U.map(x => x.x));
  const UH = await head();
  ok('[Т] в шапке «Регулярные платежи»', UH.map(x => x[0] + '=' + x[1]).join('|') === 'Регулярные платежи=finPlanList()', UH);

  /* ═══ общее ═══ */
  const RO = await page.evaluate(() => { const me = window.__me;
    window.__me = { id: 'u4', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } };
    const out = {}; const bs = () => Array.from(document.querySelectorAll('#ov-fin .modal-b button')).map(x => x.textContent.trim());
    finLogOpen(); out.log = bs().filter(x => x === 'Отменить'); finAccOpen(); out.acc = bs().filter(x => /Сверить|Изменить/.test(x)); out.accH = Array.from(document.querySelectorAll('#ov-fin .fnv-mh-a button')).map(x => x.textContent.trim());
    fn2Upcoming(); out.up = bs().filter(x => /Оплатить|Получено/.test(x)); finClose(); window.__me = me; return out; });
  ok('[Чт] только просмотр: нет «Отменить», «Сверить/Изменить», «+ Новый счёт», «Оплатить/Получено»',
    RO.log.length === 0 && RO.acc.length === 0 && RO.accH.indexOf('+ Новый счёт') < 0 && RO.up.length === 0, RO);
  const G = await page.evaluate(() => { const out = {}; for (const f of ['finLogOpen', 'finAccOpen', 'fn2Upcoming']) { window[f]();
      const r = document.querySelector('#ov-fin .modal');
      out[f] = { circ: Array.from(r.querySelectorAll('*')).filter(e => { const s = getComputedStyle(e), q = e.getBoundingClientRect(), w = q.width;
        return w >= 4 && w < 40 && Math.abs(w - q.height) <= 2 && parseFloat(s.borderTopLeftRadius) >= w / 2 - 0.5 && s.backgroundColor !== 'rgba(0, 0, 0, 0)' && !e.closest('.fnv-x'); }).length,
        font: (r.querySelector('.fnv-mk .fn2-big') ? getComputedStyle(r.querySelector('.fnv-mk .fn2-big')).fontFamily : '') }; }
    finClose(); return out; });
  ok('кругов нет; числа — Onest', Object.values(G).every(x => x.circ === 0 && /Onest/.test(x.font)), G);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
