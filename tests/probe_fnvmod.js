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
     Видео · Оператор Умар за 1 ноября и 1 декабря не оплачен — 2 × 4 000 000 = 8 000 000 просрочено, уходит сегодня
     (решение владельца 28.12.2026: просроченный платёж вычитается из «Свободно»).
     [С] сейчас в обороте 37 500 000; уйдёт 8 000 000 + 1 января 4 000 000 + 1 350 000 + 900 000 = 14 250 000 («5 платежей»),
         придёт 6 000 000 + 15 000 000 = 21 000 000 («2 оплаты»); минимум 37,5 − 14,25 = 23 250 000 «1 янв»;
         через 30 дней 37,5 − 14,25 + 21 = 44 250 000 «12 января».
     [Т] первые две — «просрочено»: 1 ноября (42 дня) −4 000 000 → 33 500 000, 1 декабря (12 дней) −4 000 000 → 29 500 000;
         строки 1 января «через 19 дней»: Видео · Оператор Умар −4 000 000 → 25 500 000, Разработка · Claude
         −1 350 000 → 24 150 000, Разработка · Vercel −900 000 → 23 250 000, Chaqqon.agency +6 000 000 → 29 250 000,
         MATRAS PREMIER +15 000 000 → 44 250 000; «Оплатить» у расходов, «Получено» у поступлений;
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
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 4000 }).catch(() => null), page.evaluate(() => { const o0 = FINX.ops;
    FINX.ops = o0.concat([{ id: 'z1', op_date: '2026-12-10', kind: 'expense', amount: 1000, account_id: 'card', category: 'Тест', note: '=1+1', created_at: '2026-12-10T05:00:00Z' },
      { id: 'z2', op_date: '2026-12-10', kind: 'expense', amount: 1000, account_id: 'card', category: 'Тест', note: 'x,=1+1', created_at: '2026-12-10T05:01:00Z' },
      { id: 'z3', op_date: '2026-12-10', kind: 'expense', amount: 1000, account_id: 'card', category: 'Тест', note: 'скидка 10%, -500', created_at: '2026-12-10T05:02:00Z' }]);
    fnvLogCsv(); FINX.ops = o0; })]);
  let csv2 = ''; if (dl2) { const fs = require('fs'); csv2 = fs.readFileSync(await dl2.path(), 'utf8'); }
  ok("[Ш] формулы в CSV не исполняются: «=1+1» → «'=1+1», «x,=1+1» → «x,'=1+1», а «скидка 10%, -500» — как есть", /;'=1\+1;/.test(csv2) && /;x,'=1\+1;/.test(csv2) && !/[;,]=1\+1/.test(csv2) && /;скидка 10%, -500;/.test(csv2), csv2.split('\n').filter(l => /1\+1/.test(l)));
  ok('[Ш] «Экспорт» — CSV списка: заголовок, 16 операций, «Аренда» с причиной отмены', /^\uFEFFДата;Операция;Счёт;Сумма/.test(csv) && csv.trim().split('\n').length === 17 && /Аренда.*тест/.test(csv), csv.slice(0, 200));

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
  const A2 = await page.evaluate(() => { const a0 = FINX.accounts, o0 = FINX.ops;
    FINX.accounts = a0.map(a => a.is_reserve ? Object.assign({}, a, { opening_balance: 4000000 }) : a).concat([{ id: 'old', name: 'Старая карта', kind: 'card', opening_balance: 3000000, archived_at: '2026-11-20T00:00:00Z', sort: 9 },
      { id: 'dev', name: 'Развитие', kind: 'card', purpose: 'active', opening_balance: 2000000, sort: 10 }]);
    finAccOpen(); const t = Array.from(document.querySelectorAll('#ov-fin .fnv-mk .fn2-big')).map(e => e.textContent.replace(/\s/g, ''));
    const k = Array.from(document.querySelectorAll('#ov-fin .fnv-arow')).filter(x => /Развитие|Старая/.test(x.textContent)).map(x => x.querySelector('.fnv-ar-k').textContent.replace(/\s+/g, ' ').trim());
    finClose(); FINX.accounts = a0; FINX.ops = o0; return { t, k }; });
  ok('[Т] закрытый счёт 3 000 000, «активный баланс» 2 000 000, резерв 4 000 000: всего 37,5 + 3 + 2 + 4 = 46 500 000 (как «Деньги» дашборда), в обороте 46,5 − 4 − 0 = 42 500 000, резерв 4 000 000, фонд 0',
    A2.t.join('|') === '46500000|42500000|4000000|0' && A2.k.join('|') === 'Карта закрыт|Карта в обороте · на развитие', A2);
  const AU = await page.evaluate(() => { window.FINFX = [{ day: '2026-12-13', rate: 12500 }]; window._FN2CUR = 'usd'; finAccOpen();
    const t = Array.from(document.querySelectorAll('#ov-fin .fnv-mk .fn2-big')).map(e => e.textContent.replace(/\s/g, ''))[0];
    fn2Upcoming(); const u = Array.from(document.querySelectorAll('#ov-fin .fnv-mk .fn2-big')).map(e => e.textContent.replace(/\s/g, ''))[0];
    finClose(); window._FN2CUR = 'uzs'; window.FINFX = []; return { t, u }; });
  ok('[$] в долларах по сегодняшнему курсу 12 500: «Всего денег» $3 000, «Сейчас в обороте» $3 000', AU.t === '$3000' && AU.u === '$3000', AU);
  const JU = await page.evaluate(() => { window.FINFX = [{ day: '2026-12-01', rate: 10000 }, { day: '2026-12-13', rate: 12500 }]; window._FN2CUR = 'usd';
    FIN_LOG.acc = ''; FIN_LOG.grp = ''; FIN_LOG.q = ''; FIN_LOG.v = true; finLogOpen(); const f = e => e ? e.textContent.replace(/\s/g, '') : '';
    const t = Array.from(document.querySelectorAll('#ov-fin .fnv-mk .fn2-big')).slice(0, 2).map(f), d = f(document.querySelector('#ov-fin .fnv-lday-s'));
    const r = Array.from(document.querySelectorAll('#ov-fin .fnv-lrow:not(.void) .fnv-lr-a')).map(f);
    finClose(); window._FN2CUR = 'uzs'; window.FINFX = []; return { t, d, r }; });
  ok('[$] журнал: плитки декабря по курсу месяца 12 500 (+21 000 000 → +$1 680, −2 250 000 → −$180), день 1 декабря и его строки по курсу дня 10 000 (+$2 100 · −$225; 1 000 000 → +$100 … 5 000 000 → +$500), ноябрьские — курса за ноябрь нет, по курсу экрана 12 500',
    JU.t.join('|') === '+$1680|−$180' && JU.d === '+$2100·−$225'
      && JU.r.join('|') === '+$100|+$500|−$90|−$135|+$400|+$600|+$500|+$80|+$400|−$72|−$108|+$320|+$480|+$400', JU);

  /* ═══ 30 дней ═══ */
  await open('fn2Upcoming()'); await page.waitForTimeout(150);
  const UT = await tiles();
  ok('[С] 30 дней: Сейчас в обороте 37 500 000 · Уйдёт −14 250 000 · Придёт +21 000 000 · Через 30 дней 44 250 000',
    UT.map(x => x[0] + ':' + x[1]).join('|') === 'Сейчас в обороте:37500000|Уйдёт:−14250000|Придёт:+21000000|Через 30 дней:44250000', UT);
  ok('[С] подписи: «минимум 23 250 000 · 1 янв», «5 платежей», «2 оплаты», «12 января»',
    UT.map(x => x[2]).join('|') === 'минимум 23 250 000 · 1 янв|5 платежей|2 оплаты|12 января', UT.map(x => x[2]));
  const U = await page.evaluate(() => Array.from(document.querySelectorAll('#ov-fin .fnv-urow')).map(x => { const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return { d: t(x.querySelector('.fnv-ur-d')), w: t(x.querySelector('.fnv-ur-w')), t: t(x.querySelector('.fnv-ur-t')), a: t(x.querySelector('.fnv-ur-a')), r: t(x.querySelector('.fnv-ur-r')),
      x: t(x.querySelector('.fnv-ur-x')) }; }));
  ok('[Т] две просроченные строки, за ними пять строк 1 января «через 19 дней»', U.length === 7 && U.slice(0, 2).map(x => x.d + '/' + x.w).join('|') === '1 ноя/просрочено 42 дн.|1 дек/просрочено 12 дн.' && U.slice(2).every(x => x.d === '1 янв' && x.w === 'через 19 дней'), U.map(x => x.d + '/' + x.w));
  ok('[Т] порядок и остаток: Видео −4 000 000 → 33 500 000 … MATRAS +15 000 000 → 44 250 000',
    U.map(x => x.t + ':' + flat(x.a) + ':' + flat(x.r)).join('|') === 'Видео · Оператор Умар:−4000000:33500000|Видео · Оператор Умар:−4000000:29500000|Видео · Оператор Умар:−4000000:25500000|Разработка · Claude:−1350000:24150000|Разработка · Vercel:−900000:23250000|Chaqqon.agency:+6000000:29250000|MATRAS PREMIER:+15000000:44250000', U);
  ok('[Т] «Оплатить» у расходов, «Получено» у поступлений', U.map(x => x.x).join('|') === 'Оплатить|Оплатить|Оплатить|Оплатить|Оплатить|Получено|Получено', U.map(x => x.x));
  const UH = await head();
  ok('[Т] в шапке «Регулярные платежи»', UH.map(x => x[0] + '=' + x[1]).join('|') === 'Регулярные платежи=finPlanList()', UH);

  const LV = await page.evaluate(() => { finLogOpen(); finLogSet('v', false); finClose(); finLogOpen(); const c = document.querySelector('#ov-fin .fnv-ltg input');
    const out = { v: FIN_LOG.v, checked: !!c && c.checked }; finClose(); return out; });
  ok('[Ф] «Отменённые» сняли и закрыли журнал — при следующем открытии они снова видны', LV.v === true && LV.checked, LV);
  /* ═══ общее ═══ */
  const RO = await page.evaluate(() => { const me = window.__me;
    window.__me = { id: 'u4', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } };
    const out = {}; const bs = () => Array.from(document.querySelectorAll('#ov-fin .modal-b button')).map(x => x.textContent.trim());
    finLogOpen(); out.log = bs().filter(x => x === 'Отменить'); out.logH = Array.from(document.querySelectorAll('#ov-fin .fnv-mh-a button')).map(x => x.textContent.trim()); finAccOpen(); out.acc = bs().filter(x => /Сверить|Изменить/.test(x)); out.accH = Array.from(document.querySelectorAll('#ov-fin .fnv-mh-a button')).map(x => x.textContent.trim());
    fn2Upcoming(); out.up = bs().filter(x => /Оплатить|Получено/.test(x)); out.upH = Array.from(document.querySelectorAll('#ov-fin .fnv-mh-a button')).map(x => x.textContent.trim()); finClose(); window.__me = me; return out; });
  ok('[Чт] только просмотр: нет «Отменить», «+ Операция», «Сверить/Изменить», «+ Новый счёт», «Оплатить/Получено»; «Регулярные платежи» — посмотреть — есть',
    RO.log.length === 0 && RO.logH.indexOf('+ Операция') < 0 && RO.acc.length === 0 && RO.accH.indexOf('+ Новый счёт') < 0 && RO.up.length === 0 && RO.upH.join('|') === 'Регулярные платежи', RO);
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
