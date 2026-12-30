/* probe_fnvmod6 — новый вид «Финансов», этап 6: окна «Новая операция», «Регулярные платежи», «Следующий месяц»
   (docs/design/finance-redesign.md, раздел 4). Каркас окна — этап 1 (probe_fnvshell); здесь — содержимое.

   Стенд — общий с описью действий (_finactions_lib.js, вариант «full»), дата прогона 13.12.2026 (воскресенье).
   Счета: Наличные 20 000 000, Операционная карта 17 500 000, Резервный счёт 0, Баланс NUR 0 (см. probe_fnvmod).
   Регулярные платежи, все 1-го числа, с ноября: получаем MATRAS PREMIER 15 000 000 и Chaqqon.agency 6 000 000;
   платим Разработка · Claude 1 350 000, Разработка · Vercel 900 000 (Софт и подписки), Видео · Оператор Умар 4 000 000
   (Подрядчики) — все на проект MATRAS PREMIER. В декабре по отметке: Claude, Vercel и Chaqqon — полностью,
   MATRAS — 5 000 000 из 15 000 000 (частично), «Видео» — не оплачен.
   Посчитано на бумаге:
   НОВАЯ ОПЕРАЦИЯ (finOpOpen('income'))
     [В] крупные кнопки «Пришло · Ушло · Перевод · Сверка», нажата «Пришло»; подтипы «Оплата клиента · Аванс вперёд ·
         Вернули наш долг · Заём получен · Вклад собственника», выбрана «Оплата клиента».
     [П] счёт по умолчанию — «Наличные», под ним «на счёте 20 000 000»; проекта нет — «без проекта — не попадёт в P&L».
     [З] сумма 5 000 000 → «Что запишется»: «Оплата клиента» · «выручка декабря»; «Наличные 20 000 000 → 25 000 000»;
         «Прибыль декабря +5 000 000»; «P&L проекта — не меняется». С проектом MATRAS PREMIER — «+5 000 000».
         Аванс 5 000 000: «в прибыль войдёт по месяцам», пока месяцев нет — «укажите месяцы», счёт тот же 20 → 25 млн.
         Расход 1 000 000 с карты: «Операционная карта 17 500 000 → 16 500 000», «Прибыль декабря −1 000 000».
         Перевод 1 000 000 наличные → карта: «Наличные 20 000 000 → 19 000 000», «Операционная карта
         17 500 000 → 18 500 000», прибыль «не меняется», строки проекта нет (у перевода нет поля «Проект»).
         Расход 100 000 с «Баланс NUR» (фонд): прибыль — та же разница, что даёт finMath с этой записью и без неё. Дата 20.11.2026 — «Прибыль ноября».
     [$] курс ЦБ на 1 декабря 12 500: «$» · 400 → «$400 = 5 000 000 сум по курсу 12 500 на 1 дек», счёт 20 → 25 млн;
         записывается 5 000 000 сум, в комментарий — «$400 по курсу 12 500 на 01.12.2026». Центы не теряются:
         $10,50 × 12 500 = 131 250 сум, в комментарии «$10,50 по курсу 12 500 на 01.12.2026».
     [Н] внизу «Записать и ещё одну» и «Записать», подсказки «Enter записать · Esc закрыть»; Enter в поле суммы
         записывает; «Записать и ещё одну» записывает и открывает форму заново: тот же вид, дата и счёт, сумма пустая.
         Два Enter подряд, пока запись в пути, — одна строка в базе, не две. База молчит 20 с — форма снова доступна.
     [$] сумма, уже набранная в сумах (10 000 000), при «$» пересчитывается — 800 при курсе 12 500, обратно — 10 000 000;
         1 234 567 → 98,77 → снова ровно 1 234 567; проценты займа — тоже ($100); без курса на дату — «—» в счёте и прибыли;
         курса нет совсем — в $ не переключаем. Поздний ответ базы журнал не закрывает; повтор формы — тот же id, без дубля.
   РЕГУЛЯРНЫЕ ПЛАТЕЖИ
     [Г] «Платим · 3» «−6 250 000 в месяц»: Видео · Оператор Умар, Разработка · Claude, Разработка · Vercel;
         «Получаем · 2» «+21 000 000 в месяц»: Chaqqon.agency, MATRAS PREMIER. День — «1 · числа».
     [С] следующий — с хвостом долгов (как «Кто должен»): у Видео — «1 ноя · просрочен» (не оплачен ни ноябрь, ни декабрь),
         у MATRAS — «1 ноя · частично» (в ноябре 5 из 15 млн), у остальных — «1 янв · следующий». Разовый платёж со сроком
         20 ноября без оплаты — «20 ноя · просрочен». Месячное правило на 5-е, заведённое 13 декабря (без «с какого»),
         — «5 дек · просрочен» (действует с декабря; оплат нет). Разовый платёж 2021 года остальных строк не меняет.
     [М] «Каждый месяц»: Приходит +21 000 000, Уходит −6 250 000, Остаётся +14 750 000; календарь «Декабрь ·
         сегодня 13-е»: 1-е — и платим, и получаем, 13-е — сегодня.
     [Ш] в шапке «Собрать из своих данных» и «Новый платёж»; у строк «Изменить». Только просмотр — ничего из этого.
     [X] «flow» правила из базы в разметку не попадает: правило с flow 'out" onmouseover="…' — без обработчиков в окне.
   СЛЕДУЮЩИЙ МЕСЯЦ (январь 2027, 1 января — пятница)
     [Л] соседние дни на ленте — одна метка: платежи 1, 2 и 3 февраля… (стенд: правила на 1, 2, 3 и 20-е) — «1–3 янв»
         и отдельно «20 янв»; подписи меток не пересекаются.
     [С] квартальный налог 3 000 000 с 10 января (в декабре его нет): колонка «Декабрь» — «—», разница +3 000 000,
         Уйдёт −6 250 000 − 3 000 000 = −9 250 000 «на 3 000 000 больше, чем в декабре»; правки правил нет — «Ничего не изменено».
         Квартальный налог 3 000 000, бывший 10 декабря, в январе не повторяется: Уйдёт −6 250 000 «на 3 000 000 меньше».
     [Чт] только просмотр: поля сумм неактивны, «убрать» нет, внизу одна кнопка «Закрыть».
     [С] «План на январь 2027»; плитки Придёт в январе +21 000 000 «как в декабре», Уйдёт в январе −6 250 000
         «как в декабре», Останется +14 750 000 «как в декабре»; лента: 31 день, выходных 10 (2–3, 9–10, 16–17,
         23–24, 30–31); 1 янв — расход −6 250 000 и поступление +21 000 000.
     [Т] строки: «1 янв · пятница», декабрь = январь, разница «—», 5 правил; внизу «Ничего не изменено».
     [И] Видео → 3 500 000: Уйдёт −5 750 000 «на 500 000 меньше, чем в декабре», Останется +15 250 000
         «было +14 750 000»; строка в рамке, разница −500 000; «Изменено 1 из 5 · расход меньше на 500 000».
         Убрать Vercel: Уйдёт −4 850 000 «на 1 400 000 меньше»; «Изменено 2 из 5 · расход меньше на 1 400 000».
         «Сохранить план на январь» пишет два правила: Видео — прежняя сумма по 31 декабря и 3 500 000 с 1 января, Vercel — заканчивается 31 декабря.
         «Сбросить» возвращает всё как в декабре. Стёртое поле — «без изменений», правило не снимается.
   ОБЩЕЕ: названия из базы экранируются (<img onerror> не исполняется); на телефоне (390) и планшете (768, 1024) окна не шире экрана;
   числа — Onest; кругов нет; без ошибок. */
const { chromium } = require('playwright');
const { seed } = require('./_finactions_lib');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const flat = s => String(s || '').replace(/\s/g, '');

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await page.clock.install({ time: new Date('2026-12-13T12:00:00+05:00') });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await seed(page, 'full');
  await page.evaluate(() => { finClose(); window._FINOFF = 0; window._FN2TAB = 'dash'; renderFinance(); });

  /* ═══ новая операция ═══ */
  const OW = () => { const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return { t: t(document.querySelector('#fnv-o-sum .fnv-ow-t')), s: t(document.querySelector('#fnv-o-sum .fnv-ow-s')),
      l: Array.from(document.querySelectorAll('#fnv-o-sum .fnv-ow-l')).map(x => t(x.children[0]) + '=' + t(x.children[1])) }; };
  const setAm = v => { const e = document.getElementById('fnx-o-am'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  const O1 = await page.evaluate(`(() => { finOpOpen('income'); const t = e => e ? e.textContent.replace(/\\s+/g, ' ').trim() : '';
    const out = { g: Array.from(document.querySelectorAll('#ov-fin .fnv-og')).map(t), gOn: t(document.querySelector('#ov-fin .fnv-og.on')),
      k: Array.from(document.querySelectorAll('#ov-fin .fnv-ok')).map(t), kOn: t(document.querySelector('#ov-fin .fnv-ok.on')),
      acb: t(document.getElementById('fnv-o-acb')), pjh: t(document.getElementById('fnv-o-pjh')),
      foot: t(document.querySelector('#ov-fin .modal-f .fnv-keys')),
      btn: Array.from(document.querySelectorAll('#ov-fin .modal-f button')).map(x => t(x) + '=' + (x.getAttribute('onclick') || '')) };
    (${setAm})('5 000 000'); out.w = (${OW})();
    _finFill('fnx-o-pj', 'MP'); out.wp = (${OW})();
    return out; })()`);
  ok('[В] крупные кнопки «Пришло · Ушло · Перевод · Сверка», нажата «Пришло»',
    O1.g.join('|') === 'Пришло|Ушло|Перевод|Сверка' && O1.gOn === 'Пришло', O1.g);
  ok('[В] подтипы «Оплата клиента · Аванс вперёд · Вернули наш долг · Заём получен · Вклад собственника», выбрана «Оплата клиента»',
    O1.k.join('|') === 'Оплата клиента|Аванс вперёд|Вернули наш долг|Заём получен|Вклад собственника' && O1.kOn === 'Оплата клиента', O1.k);
  ok('[П] «на счёте 20 000 000» под счётом «Наличные»; «без проекта — не попадёт в P&L»',
    O1.acb === 'на счёте 20 000 000' && O1.pjh === 'без проекта — не попадёт в P&L', [O1.acb, O1.pjh]);
  ok('[З] оплата 5 000 000: «Оплата клиента · выручка декабря»; Наличные 20 000 000 → 25 000 000; Прибыль декабря +5 000 000; P&L проекта не меняется',
    O1.w.t === 'Оплата клиента' && O1.w.s === 'выручка декабря'
      && O1.w.l.join('|') === 'Наличные=20 000 000 → 25 000 000|Прибыль декабря=+5 000 000|P&L проекта=не меняется', O1.w);
  ok('[З] с проектом MATRAS PREMIER: P&L проекта +5 000 000', O1.wp.l[2] === 'P&L проекта · MATRAS PREMIER=+5 000 000', O1.wp.l);
  ok('[Н] внизу «Enter записать · Esc закрыть», «Записать и ещё одну», «Записать»',
    O1.foot === 'Enter записать · Esc закрыть' && O1.btn.join('|') === 'Записать и ещё одну=finOpSave(1)|Записать=finOpSave()', [O1.foot, O1.btn]);

  const O2 = await page.evaluate(`(() => { const out = {};
    finOpOpen('prepay'); (${setAm})('5 000 000'); out.pre = (${OW})();
    finOpOpen('expense'); _finFill('fnx-o-ac', 'card'); (${setAm})('1 000 000'); out.exp = (${OW})();
    finOpOpen('transfer'); _finFill('fnx-o-ac', 'cash'); _finFill('fnx-o-a2', 'card'); (${setAm})('1 000 000'); out.tr = (${OW})();
    finOpOpen('income'); (${setAm})('5 000 000'); dpPick('fnx-o-dt', '2026-11-20'); out.nov = (${OW})();
    finClose(); return out; })()`);
  ok('[З] аванс 5 000 000: «в прибыль войдёт по месяцам», счёт 20 → 25 млн, без месяцев в прибыль не входит',
    O2.pre.s === 'аванс: в прибыль войдёт по месяцам' && O2.pre.l.join('|') === 'Наличные=20 000 000 → 25 000 000|В прибыль=укажите месяцы|P&L проекта=не меняется', O2.pre);
  ok('[З] расход 1 000 000 с карты: Операционная карта 17 500 000 → 16 500 000, Прибыль декабря −1 000 000',
    O2.exp.l.slice(0, 2).join('|') === 'Операционная карта=17 500 000 → 16 500 000|Прибыль декабря=−1 000 000', O2.exp);
  ok('[З] перевод 1 000 000: Наличные 20 → 19 млн, карта 17,5 → 18,5 млн, прибыль не меняется',
    O2.tr.l.join('|') === 'Наличные=20 000 000 → 19 000 000|Операционная карта=17 500 000 → 18 500 000|Прибыль декабря=не меняется', O2.tr);
  const EN = await page.evaluate(`(() => { finOpOpen('expense'); _finFill('fnx-o-ac', 'nur'); (${setAm})('100 000'); const w = (${OW})();
    const X = _FX(), o = X.ops, fm = (a) => finMath(X.accounts, a, { from: '2026-12-01', to: '2026-12-31' }).profit;
    const d = fm(o.concat([{ id: 't', kind: 'expense', amount: 100000, op_date: finToday(), account_id: 'nur', category: _finV('fnx-o-ct'), created_at: new Date().toISOString() }])) - fm(o);
    finClose(); return { w: w.l[1], d }; })()`);
  ok('[З] расход 100 000 с «Баланс NUR»: прибыль — как в finMath с этой записью и без неё',
    EN.w === 'Прибыль декабря=' + (EN.d ? (EN.d < 0 ? '−' : '+') + Math.abs(EN.d).toLocaleString('ru-RU').replace(/\u00a0/g, ' ') : 'не меняется'), EN);
  ok('[З] дата 20.11.2026 — «выручка ноября», «Прибыль ноября +5 000 000»',
    O2.nov.s === 'выручка ноября' && O2.nov.l[1] === 'Прибыль ноября=+5 000 000', O2.nov);

  const O3 = await page.evaluate(`(async () => { const out = {}, saved = [];
    window.tFinSaveOp = async r => { saved.push(r); return {}; };
    window.FINFX = [{ day: '2026-12-01', rate: 12500 }];
    finOpOpen('income'); document.querySelector('#ov-fin .fnv-ocur button[data-c="usd"]').click();
    out.unit = (document.querySelector('#ov-fin .fnv-oam-u') || {}).textContent;
    (${setAm})('400'); out.w = (${OW})();
    document.getElementById('fnx-o-nt').value = 'MATRAS';
    finOpSave(); await new Promise(r => setTimeout(r, 30)); out.usd = saved[0] ? { a: saved[0].amount, n: saved[0].note } : null;
    const c = []; window.tFinSaveOp = async r => { c.push(r); return {}; };
    finOpOpen('income'); document.querySelector('#ov-fin .fnv-ocur button[data-c="usd"]').click(); (${setAm})('10,50');
    finOpSave(); await new Promise(r => setTimeout(r, 30)); out.cent = c[0] ? { a: c[0].amount, n: c[0].note } : null;
    const d2 = []; window.tFinSaveOp = r => { d2.push(r); return new Promise(ok => setTimeout(() => ok({}), 60)); };
    finOpOpen('expense'); _finFill('fnx-o-ac', 'card'); dpPick('fnx-o-dt', '2026-12-09'); (${setAm})('123 000');
    const am = document.getElementById('fnx-o-am');
    am.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); am.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise(r => setTimeout(r, 120)); out.dbl = d2.length;
    window.tFinSaveOp = async r => { saved.push(r); return {}; };
    window.FINFX = [];
    finOpOpen('expense'); _finFill('fnx-o-ac', 'card'); dpPick('fnx-o-dt', '2026-12-10'); (${setAm})('700 000');
    document.getElementById('fnx-o-am').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise(r => setTimeout(r, 30)); out.enter = saved[1] ? saved[1].amount : null;
    finOpOpen('expense'); _finFill('fnx-o-ac', 'card'); dpPick('fnx-o-dt', '2026-12-11'); (${setAm})('300 000');
    finOpSave(1); await new Promise(r => setTimeout(r, 80));
    out.again = { saved: saved[2] ? saved[2].amount : null, open: !!document.getElementById('fnx-o-am'), am: (document.getElementById('fnx-o-am') || {}).value,
      kind: FIN_OP.kind, ac: _finV('fnx-o-ac'), dt: _finV('fnx-o-dt') };
    finClose(); return out; })()`);
  ok('[$] «$» · 400 при курсе 12 500: «$400 = 5 000 000 сум по курсу 12 500 на 1 дек», Наличные 20 → 25 млн',
    O3.unit === '$' && O3.w.l[0] === 'Наличные=20 000 000 → 25 000 000' && O3.w.l.indexOf('$400=5 000 000 сум по курсу 12 500 на 1 дек') >= 0, O3);
  ok('[$] записано 5 000 000 сум, в комментарии «MATRAS · $400 по курсу 12 500 на 01.12.2026»',
    !!O3.usd && O3.usd.a === 5000000 && O3.usd.n === 'MATRAS · $400 по курсу 12 500 на 01.12.2026', O3.usd);
  ok('[$] центы не теряются: $10,50 → 131 250 сум, «$10,50 по курсу 12 500 на 01.12.2026»',
    !!O3.cent && O3.cent.a === 131250 && O3.cent.n === '$10,50 по курсу 12 500 на 01.12.2026', O3.cent);
  ok('[Н] два Enter подряд, пока запись в пути, — одна строка', O3.dbl === 1, O3.dbl);
  const TH = await page.evaluate(async () => { let n = 0; window.tFinSaveOp = () => { n++; throw new Error('нет связи'); };
    finOpOpen('expense'); const e = document.getElementById('fnx-o-am'); e.value = '1 000'; e.dispatchEvent(new Event('input', { bubbles: true }));
    finOpSave(); await new Promise(r => setTimeout(r, 30));
    const dis = Array.from(document.querySelectorAll('#ov-fin .modal-f button')).some(b => b.disabled);
    finOpSave(); await new Promise(r => setTimeout(r, 30)); finClose(); window.tFinSaveOp = async () => ({}); return { n, dis }; });
  ok('[Н] запись упала сразу (ошибка вызова) — кнопки снова активны, следующая попытка уходит', TH.n === 2 && !TH.dis, TH);
  const CV = await page.evaluate(`(() => { const out = {}; window.FINFX = [{ day: '2026-12-01', rate: 12500 }];
    const cur = c => document.querySelector('#ov-fin .fnv-ocur button[data-c="' + c + '"]').click(), v = id => document.getElementById(id || 'fnx-o-am').value;
    finOpOpen('income'); (${setAm})('10 000 000'); cur('usd'); out.usd = v(); out.line = (${OW})().l.filter(x => x[0] === '$')[0]; cur('uzs'); out.back = v();
    (${setAm})('1 234 567'); cur('usd'); out.u2 = v(); cur('uzs'); out.b2 = v();
    finOpOpen('loan_repay'); (${setAm})('10 000 000'); const it = document.getElementById('fnx-o-it'); it.value = '1 250 000'; it.dispatchEvent(new Event('input', { bubbles: true }));
    cur('usd'); out.loan = v() + '/' + v('fnx-o-it');
    finOpOpen('income'); (${setAm})('5 000'); cur('usd'); dpPick('fnx-o-dt', '2026-11-20'); out.nr = (${OW})().l;
    window.FINFX = []; finOpOpen('income'); (${setAm})('7 000'); cur('usd'); out.norate = { v: v(), cur: document.querySelector('#ov-fin .fnv-ocur button.on').dataset.c };
    finClose(); return out; })()`);
  ok('[$] набранные 10 000 000 сум при «$» — 800 (курс 12 500), обратно — 10 000 000',
    CV.usd === '800' && CV.line === '$800=10 000 000 сум по курсу 12 500 на 1 дек' && CV.back === '10 000 000', CV);
  ok('[$] 1 234 567 сум → $98,77 (1 234 567 / 12 500 = 98,765…) → обратно ровно 1 234 567, без сдвига округлением', CV.u2 === '98,77' && CV.b2 === '1 234 567', CV);
  ok('[$] платёж по займу 10 000 000 с процентами 1 250 000 → $800 и $100', CV.loan === '800/100', CV.loan);
  ok('[$] 5 000 сум → $0,40; дата без курса (20 ноября): «нет курса ЦБ», счёт и прибыль — «—», а не «+0»',
    CV.nr.join('|') === 'Наличные=—|$0,40=нет курса ЦБ|Прибыль ноября=—|P&L проекта=не меняется', CV.nr);
  ok('[$] курса нет вовсе — в $ не переключаем, набранные 7 000 сум остаются', CV.norate.v === '7 000' && CV.norate.cur === 'uzs', CV.norate);
  const HG = await page.evaluate(() => { let res; window.tFinSaveOp = () => new Promise(r => { res = r; window.__late = r; }); window.__said = []; const t0 = window.toast; window.toast = m => window.__said.push(m);
    finOpOpen('expense'); const e = document.getElementById('fnx-o-am'); e.value = '2 000'; e.dispatchEvent(new Event('input', { bubbles: true })); finOpSave();
    window.__t0 = t0; return Array.from(document.querySelectorAll('#ov-fin .modal-f button')).every(b => b.disabled); });
  await page.clock.runFor(21000);
  const HG2 = await page.evaluate(async () => { const out = { free: Array.from(document.querySelectorAll('#ov-fin .modal-f button')).every(b => !b.disabled), said: window.__said.slice(-1)[0] };
    finClose(); finLogOpen(); window.__late({}); await new Promise(r => setTimeout(r, 20));
    out.journal = !!document.querySelector('#ov-fin.on .fnx-log'); out.lateSaid = window.__said.slice(-1)[0];
    const ids = new Set(); const sent = []; window.tFinSaveOp = async r => { sent.push(r.id); if (ids.has(r.id)) throw { code: '23505', message: 'duplicate key' }; ids.add(r.id); return {}; };
    finOpOpen('expense'); const e = document.getElementById('fnx-o-am'); e.value = '3 000'; e.dispatchEvent(new Event('input', { bubbles: true }));
    const id0 = _fnvOpCid; ids.add(id0);   // первая попытка уже записалась, ответ потерян
    finOpSave(); await new Promise(r => setTimeout(r, 20)); out.dup = window.__said.slice(-1)[0]; out.sameId = sent[0] === id0;
    window.toast = window.__t0; window.tFinSaveOp = async () => ({}); finClose(); return out; });
  ok('[Н] база не ответила за 20 с — кнопки снова активны и сказано проверить журнал', HG && HG2.free && /Проверьте журнал/.test(HG2.said || ''), [HG, HG2]);
  ok('[Н] поздний ответ базы, пока открыт журнал, — журнал не закрывается, сказано «с опозданием»', HG2.journal && /с опозданием/.test(HG2.lateSaid || ''), HG2);
  ok('[Н] повтор той же формы после потерянного ответа — тот же id, база отказала дублем, сказано «уже записана»', HG2.sameId && /уже записана/.test(HG2.dup || ''), HG2);
  ok('[Н] Enter в поле суммы записывает: 700 000', O3.enter === 700000, O3.enter);
  ok('[Н] «Записать и ещё одну»: записано 300 000, форма снова открыта — расход, карта, 11.12.2026, сумма пустая',
    O3.again.saved === 300000 && O3.again.open && O3.again.am === '' && O3.again.kind === 'expense' && O3.again.ac === 'card' && O3.again.dt === '2026-12-11', O3.again);

  /* ═══ регулярные платежи ═══ */
  const PL = await page.evaluate(() => { finPlanList(); const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const tj = e => e ? Array.from(e.querySelectorAll('.fnv-c2 > *, :scope > b, :scope > span')).map(x => x.textContent.trim()).filter(Boolean).join(' ') : '';
    return { g: Array.from(document.querySelectorAll('#ov-fin .fnv-pg')).map(x => t(x.querySelector('.fnv-pg-t')) + ' / ' + t(x.querySelector('.fnv-pg-s'))),
      rows: Array.from(document.querySelectorAll('#ov-fin .fnv-prow')).map(x => [tj(x.querySelector('.fnv-pr-d')), t(x.querySelector('.fnx-r-t')), tj(x.querySelector('.fnv-pr-n')),
        t(x.querySelector('.fnx-r-a')), Array.from(x.querySelectorAll('button')).map(t).join('+')]),
      mo: Array.from(document.querySelectorAll('#ov-fin .fnv-pmo .fnv-ow-l')).map(x => t(x.children[0]) + '=' + t(x.children[1])),
      cal: tj(document.querySelector('#ov-fin .fnv-cal-h')),
      d1: (document.querySelector('#ov-fin .fnv-cd[data-d="1"]') || {}).className, d13: (document.querySelector('#ov-fin .fnv-cd[data-d="13"]') || {}).className,
      marked: document.querySelectorAll('#ov-fin .fnv-cd.out,#ov-fin .fnv-cd.in,#ov-fin .fnv-cd.both').length,
      head: Array.from(document.querySelectorAll('#ov-fin .modal > .fnv-mh-a button')).map(x => t(x) + '=' + (x.getAttribute('onclick') || '')) }; });
  ok('[Г] «Платим · 3 / −6 250 000 в месяц», «Получаем · 2 / +21 000 000 в месяц»',
    PL.g.join('|') === 'Платим · 3 / −6 250 000 в месяц|Получаем · 2 / +21 000 000 в месяц', PL.g);
  ok('[Г] строки по порядку: Видео · Оператор Умар, Разработка · Claude, Разработка · Vercel, Chaqqon.agency, MATRAS PREMIER; день «1 числа»',
    PL.rows.map(r => r[1]).join('|') === 'Видео · Оператор Умар|Разработка · Claude|Разработка · Vercel|Chaqqon.agency|MATRAS PREMIER'
      && PL.rows.every(r => r[0] === '1 числа'), PL.rows);
  ok('[С] следующий: Видео «1 ноя просрочен», MATRAS «1 ноя частично», остальные «1 янв следующий»; суммы −4 000 000 · −1 350 000 · −900 000 · +6 000 000 · +15 000 000',
    PL.rows.map(r => r[2]).join('|') === '1 ноя просрочен|1 янв следующий|1 янв следующий|1 янв следующий|1 ноя частично'
      && PL.rows.map(r => flat(r[3])).join('|') === '−4000000|−1350000|−900000|+6000000|+15000000', PL.rows);
  ok('[М] «Каждый месяц»: Приходит +21 000 000, Уходит −6 250 000, Остаётся +14 750 000',
    PL.mo.join('|') === 'Приходит=+21 000 000|Уходит=−6 250 000|Остаётся=+14 750 000', PL.mo);
  ok('[М] календарь «Декабрь сегодня 13-е»: 1-е — и платим, и получаем; 13-е — сегодня; отмечен один день',
    PL.cal === 'Декабрь сегодня 13-е' && /\bboth\b/.test(PL.d1) && /\btoday\b/.test(PL.d13) && PL.marked === 1, PL);
  ok('[Ш] в шапке «Собрать из своих данных» и «Новый платёж»; у каждой строки «Изменить»',
    PL.head.join('|') === "Собрать из своих данных=finPlanQuick()|Новый платёж=finPlanEdit('')" && PL.rows.every(r => r[4] === 'Изменить'), [PL.head, PL.rows.map(r => r[4])]);

  const OV = await page.evaluate(() => { const p0 = window.FINP; const tj = e => e ? Array.from(e.querySelectorAll('.fnv-c2 > *')).map(x => x.textContent.trim()).filter(Boolean).join(' ') : '';
    window.FINP = p0.concat([{ id: 'po', flow: 'out', title: 'Разовый налог', amount: 700000, every: 'once', due_date: '2026-11-20' },
      { id: 'pz', flow: 'out', title: '<img src=x onerror="window.__x=1">', amount: 1, every: 'month', day_of_month: 7, starts_on: p0[0].starts_on }]);
    finPlanList(); const r = Array.from(document.querySelectorAll('#ov-fin .fnv-prow')).filter(x => /Разовый налог/.test(x.textContent))[0];
    const out = { n: tj(r && r.querySelector('.fnv-pr-n')), img: document.querySelectorAll('#ov-fin img[src="x"]').length };
    finClose(); window.FINP = p0; return out; });
  ok('[С] разовый платёж со сроком 20 ноября без оплаты — «20 ноя просрочен»', OV.n === '20 ноя просрочен', OV);
  const BN = await page.evaluate(() => { const p0 = window.FINP; const tj = e => e ? Array.from(e.querySelectorAll('.fnv-c2 > *')).map(x => x.textContent.trim()).filter(Boolean).join(' ') : '';
    const rows = () => Array.from(document.querySelectorAll('#ov-fin .fnv-prow')).map(x => x.querySelector('.fnx-r-t').textContent + ':' + tj(x.querySelector('.fnv-pr-n')));
    finPlanList(); const base = rows(); finClose();
    window.FINP = p0.concat([{ id: 'pn', flow: 'out', title: 'Новая аренда', amount: 500000, every: 'month', day_of_month: 5, created_at: '2026-12-13T08:00:00Z' },
      { id: 'pold', flow: 'out', title: 'Старый разовый', amount: 100, every: 'once', due_date: '2021-01-10' }]);
    finPlanList(); const r = rows(); finClose(); window.FINP = p0;
    return { nw: r.filter(x => /^Новая аренда/.test(x))[0], same: base.every(b => r.indexOf(b) >= 0), base, r }; });
  ok('[С] месячное правило, заведённое 13 декабря на 5-е, — «5 дек просрочен» (не сентябрь: правило действует с декабря, как в «Кто должен»)',
    BN.nw === 'Новая аренда:5 дек просрочен', BN.nw);
  ok('[С] разовый платёж 2021 года не меняет строки остальных правил', BN.same, BN);
  ok('название из базы не исполняется: <img onerror> — текстом', OV.img === 0 && !(await page.evaluate(() => window.__x)), OV);

  /* ═══ следующий месяц ═══ */
  const tiles = `Array.from(document.querySelectorAll('#ov-fin .fnv-mk .fnv-kc')).map(e => [((e.querySelector('.fn2-lb') || {}).textContent || '').trim(),
    ((e.querySelector('.fn2-big') || {}).textContent || '').replace(/\\s/g, ''), ((e.querySelector('.fnv-ks') || {}).textContent || '').replace(/\\s+/g, ' ').trim()])`;
  const NX = await page.evaluate(`(() => { finNextOpen(); const t = e => e ? e.textContent.replace(/\\s+/g, ' ').trim() : '';
    const tj = e => e ? Array.from(e.querySelectorAll('.fnv-c2 > *')).map(x => x.textContent.trim()).filter(Boolean).join(' ') : '';
    const rows = () => Array.from(document.querySelectorAll('#ov-fin .fnv-nrow')).map(x => [t(x.querySelector('.fnv-nr-n')), tj(x.querySelector('.fnv-nr-w')),
      t(x.querySelector('.fnv-nr-c')), (x.querySelector('input') || {}).value, t(x.querySelector('.fnv-nr-d')), x.className]);
    const st = () => t(document.getElementById('fnv-nx-st'));
    const out = { h: t(document.querySelector('#ov-fin .modal-h h3')), head: Array.from(document.querySelectorAll('#ov-fin .modal > .fnv-mh-a button')).map(x => t(x) + '=' + (x.getAttribute('onclick') || '')),
      t0: ${tiles}, days: document.querySelectorAll('#ov-fin .fnv-rd').length, wk: document.querySelectorAll('#ov-fin .fnv-rd.wk').length,
      mk: Array.from(document.querySelectorAll('#ov-fin .fnv-rm')).map(x => (x.classList.contains('out') ? 'out' : 'in') + ':' + t(x.querySelector('.fnv-rm-a')) + ':' + t(x.querySelector('.fnv-rm-l'))),
      r0: rows(), s0: st(), foot: Array.from(document.querySelectorAll('#ov-fin .modal-f button')).map(x => t(x) + '=' + (x.getAttribute('onclick') || '')) };
    const iV = out.r0.findIndex(r => /Видео/.test(r[0])), iL = out.r0.findIndex(r => /Vercel/.test(r[0]));
    const inp = Array.from(document.querySelectorAll('#ov-fin .fnv-nrow input'))[iV]; inp.value = '3 500 000'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    out.t1 = ${tiles}; out.r1 = rows()[iV]; out.s1 = st();
    Array.from(document.querySelectorAll('#ov-fin .fnv-nrow'))[iL].querySelector('.fnv-nr-x').click();
    out.t2 = ${tiles}; out.s2 = st(); out.off = document.querySelectorAll('#ov-fin .fnv-nrow.off').length;
    return out; })()`);
  ok('[С] «План на январь 2027», в шапке «Всё как в декабре»', NX.h === 'План на январь 2027' && NX.head.join('|') === 'Всё как в декабре=finNextAllSame()', [NX.h, NX.head]);
  ok('[С] плитки: Придёт в январе +21 000 000 · Уйдёт в январе −6 250 000 · Останется +14 750 000 — все «как в декабре»',
    NX.t0.map(x => x.join(':')).join('|') === 'Придёт в январе:+21000000:как в декабре|Уйдёт в январе:−6250000:как в декабре|Останется:+14750000:как в декабре', NX.t0);
  ok('[С] лента января: 31 день, выходных 10; 1 янв — расход −6 250 000 и поступление +21 000 000',
    NX.days === 31 && NX.wk === 10 && NX.mk.length === 2 && /^out:−6 250 000:1 янв/.test(NX.mk[0]) && /^in:\+21 000 000:1 янв/.test(NX.mk[1]), [NX.days, NX.wk, NX.mk]);
  ok('[Т] 5 правил, у всех «1 янв пятница», декабрь = январь, разница «—»; «Ничего не изменено»; внизу Сбросить · Отмена · Сохранить план на январь',
    NX.r0.length === 5 && NX.r0.every(r => r[1] === '1 янв пятница' && flat(r[2]) === flat(r[3]) && r[4] === '—') && /^Ничего не изменено/.test(NX.s0)
      && NX.foot.join('|') === 'Сбросить=finNextAllSame()|Отмена=finClose()|Сохранить план на январь=finNextSave()', [NX.r0, NX.s0, NX.foot]);
  ok('[И] Видео → 3 500 000: Уйдёт −5 750 000 «на 500 000 меньше, чем в декабре», Останется +15 250 000 «было +14 750 000»',
    NX.t1[1].join(':') === 'Уйдёт в январе:−5750000:на 500 000 меньше, чем в декабре' && NX.t1[2].join(':') === 'Останется:+15250000:было +14 750 000', NX.t1);
  ok('[И] строка Видео в рамке, разница −500 000; «Изменено 1 из 5 · расход меньше на 500 000»',
    /\bchg\b/.test(NX.r1[5]) && flat(NX.r1[4]) === '−500000' && NX.s1 === 'Изменено 1 из 5 · расход меньше на 500 000', [NX.r1, NX.s1]);
  ok('[И] убрали Vercel: Уйдёт −4 850 000 «на 1 400 000 меньше, чем в декабре»; «Изменено 2 из 5 · расход меньше на 1 400 000»',
    NX.t2[1].join(':') === 'Уйдёт в январе:−4850000:на 1 400 000 меньше, чем в декабре' && NX.s2 === 'Изменено 2 из 5 · расход меньше на 1 400 000' && NX.off === 1, [NX.t2, NX.s2]);
  const NS = await page.evaluate(async () => { const saved = []; window.tFinSavePlan = async r => { saved.push(r); return {}; };
    finNextSave(); await new Promise(r => setTimeout(r, 30));
    finNextOpen(); const i = Array.from(document.querySelectorAll('#ov-fin .fnv-nrow input')); i[0].value = '1'; i[0].dispatchEvent(new Event('input', { bubbles: true }));
    finNextAllSame(); const st = (document.getElementById('fnv-nx-st') || {}).textContent || ''; finClose();
    return { saved: saved.map(r => r.amount ? 'новая:' + r.amount + ':с ' + r.starts_on : r.id + ':по ' + (r.ends_on || '') + (r.archived_at ? 'архив' : '')).sort(), st }; });
  ok('[И] «Сохранить план на январь»: Видео — прежняя сумма по 31 декабря, 3 500 000 с 1 января; Vercel — по 31 декабря; «Сбросить» — снова «Ничего не изменено»',
    NS.saved.join('|') === 'pU:по 2026-12-31|pV:по 2026-12-31|новая:3500000:с 2027-01-01' && /^Ничего не изменено/.test(NS.st.trim()), NS);

  const XS = await page.evaluate(() => { const p0 = window.FINP;
    window.FINP = p0.concat([{ id: 'px', flow: 'out" onmouseover="window.__x=1" data-x="', title: 'Проверка', amount: 1, every: 'month', day_of_month: 5, starts_on: p0[0].starts_on }]);
    finPlanList(); const n = document.querySelectorAll('#ov-fin [onmouseover]').length, d5 = (document.querySelector('#ov-fin .fnv-cd[data-d="5"]') || {}).className;
    finClose(); window.FINP = p0; return { n, d5 }; });
  ok('[X] flow из базы в разметку не попадает: обработчиков нет, 5-е отмечено как «платим»', XS.n === 0 && /\bout\b/.test(XS.d5), XS);
  const NE = await page.evaluate(async () => { const saved = []; window.tFinSavePlan = async r => { saved.push(r); return {}; };
    finNextOpen(); const rows = Array.from(document.querySelectorAll('#ov-fin .fnv-nrow')), iV = rows.findIndex(r => /Видео/.test(r.textContent));
    const inp = rows[iV].querySelector('input'); inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const out = { chg: /\bchg\b/.test(rows[iV].className), st: (document.getElementById('fnv-nx-st') || {}).textContent || '' };
    finNextSave(); await new Promise(r => setTimeout(r, 30)); out.saved = saved.length; finClose(); return out; });
  ok('[И] стёртое поле — «без изменений»: строка не изменена, «Ничего не изменено», в базу ничего', !NE.chg && /^Ничего не изменено/.test(NE.st) && NE.saved === 0, NE);

  const RB = await page.evaluate(() => { const p0 = window.FINP, st = p0[0].starts_on;
    window.FINP = [1, 2, 3, 20].map((d, i) => ({ id: 'r' + d, flow: 'out', title: 'Платёж ' + d, counterparty: 'Подрядчик ' + d, amount: 1000000 * (i + 1), every: 'month', day_of_month: d, starts_on: st }));
    finNextOpen(); const m = Array.from(document.querySelectorAll('#ov-fin .fnv-rib-up .fnv-rm'));
    const lab = m.map(x => x.querySelector('.fnv-rm-a').textContent.replace(/\s+/g, ' ') + ' ' + x.querySelector('.fnv-rm-l').textContent.split(' · ')[0]);
    const rc = m.map(x => x.querySelector('.fnv-rm-l').getBoundingClientRect()), hit = rc.some((a, i) => rc.some((b, j) => i < j && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
    finClose(); window.FINP = p0; return { lab, hit }; });
  ok('[Л] 1, 2 и 3 января — одна метка «−6 000 000 1–3 янв», 20-е — своя «−4 000 000 20 янв»; подписи не пересекаются',
    RB.lab.join('|') === '−6 000 000 1–3 янв|−4 000 000 20 янв' && !RB.hit, RB);
  const QT = await page.evaluate(() => { const p0 = window.FINP;
    window.FINP = p0.concat([{ id: 'pq', flow: 'out', title: 'Налог за квартал', amount: 3000000, every: 'quarter', day_of_month: 10, starts_on: '2027-01-10' }]);
    finNextOpen(); const r = Array.from(document.querySelectorAll('#ov-fin .fnv-nrow')).filter(x => /Налог за квартал/.test(x.textContent))[0];
    const k = Array.from(document.querySelectorAll('#ov-fin .fnv-mk .fnv-kc'))[1];
    const out = { c: r.querySelector('.fnv-nr-c').textContent, d: r.querySelector('.fnv-nr-d').textContent.replace(/\s+/g, ' '), chg: /\bchg\b/.test(r.className),
      o: k.querySelector('.fn2-big').textContent.replace(/\s/g, ''), s: k.querySelector('.fnv-ks').textContent.replace(/\s+/g, ' ').trim(),
      st: (document.getElementById('fnv-nx-st') || {}).textContent || '' };
    finClose(); window.FINP = p0; return out; });
  ok('[С] квартальный налог 3 000 000 впервые в январе: в декабре «—», разница +3 000 000; Уйдёт −9 250 000 «на 3 000 000 больше, чем в декабре»; правила не менялись',
    QT.c === '—' && QT.d === '+3 000 000' && !QT.chg && QT.o === '−9250000' && QT.s === 'на 3 000 000 больше, чем в декабре' && /^Ничего не изменено/.test(QT.st), QT);
  const QD = await page.evaluate(() => { const p0 = window.FINP;
    window.FINP = p0.concat([{ id: 'pq2', flow: 'out', title: 'Налог декабрьский', amount: 3000000, every: 'quarter', day_of_month: 10, starts_on: '2026-12-10' }]);
    finNextOpen(); const k = Array.from(document.querySelectorAll('#ov-fin .fnv-mk .fnv-kc'))[1];
    const out = { o: k.querySelector('.fn2-big').textContent.replace(/\s/g, ''), s: k.querySelector('.fnv-ks').textContent.replace(/\s+/g, ' ').trim(),
      rows: document.querySelectorAll('#ov-fin .fnv-nrow').length };
    finClose(); window.FINP = p0; return out; });
  ok('[С] квартальный налог 3 000 000 был 10 декабря и в январе не повторяется: Уйдёт −6 250 000 «на 3 000 000 меньше, чем в декабре», строк 5',
    QD.o === '−6250000' && QD.s === 'на 3 000 000 меньше, чем в декабре' && QD.rows === 5, QD);
  const NR = await page.evaluate(() => { const me = window.__me;
    window.__me = { id: 'u4', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } };
    finNextOpen(); const out = { dis: Array.from(document.querySelectorAll('#ov-fin .fnv-nrow input')).every(i => i.disabled), x: document.querySelectorAll('#ov-fin .fnv-nr-x').length,
      foot: Array.from(document.querySelectorAll('#ov-fin .modal-f button')).map(b => b.textContent.trim()).join('|'), head: document.querySelectorAll('#ov-fin .modal > .fnv-mh-a button').length };
    finClose(); window.__me = me; return out; });
  ok('[Чт] «Следующий месяц» только просмотр: поля неактивны, «убрать» нет, внизу «Закрыть», в шапке пусто', NR.dis && NR.x === 0 && NR.foot === 'Закрыть' && NR.head === 0, NR);
  const PH = {};
  for (const W of [390, 768, 1024]) {
    await page.setViewportSize({ width: W, height: 844 });
    PH[W] = await page.evaluate(W => { const out = {}; for (const f of ['finOpOpen', 'finPlanList', 'finNextOpen']) { window[f](); const b = document.querySelector('#ov-fin .modal-b');
        out[f] = Math.max(...Array.from(document.querySelectorAll('#ov-fin .modal *')).filter(e => e.getClientRects().length && !e.closest('.dd-menu')).map(e => e.getBoundingClientRect().right)) <= W + 0.5 && b.scrollWidth <= b.clientWidth; }
      finClose(); return out; }, W);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  ok('телефон 390, планшет 768 и 1024: «Новая операция», «Регулярные платежи», «Следующий месяц» не шире экрана',
    Object.values(PH).every(x => Object.values(x).every(Boolean)), PH);

  /* ═══ общее ═══ */
  const RO = await page.evaluate(() => { const me = window.__me;
    window.__me = { id: 'u4', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } };
    finPlanList(); const out = { head: Array.from(document.querySelectorAll('#ov-fin .modal > .fnv-mh-a button')).length,
      btn: Array.from(document.querySelectorAll('#ov-fin .modal-b button')).map(x => x.textContent.trim()) };
    finClose(); window.__me = me; return out; });
  ok('[Ш] только просмотр: в «Регулярных платежах» нет «Собрать», «Новый платёж», «Изменить»', RO.head === 0 && RO.btn.indexOf('Изменить') < 0, RO);
  const G = await page.evaluate(() => { const out = {}; for (const f of ['finOpOpen', 'finPlanList', 'finNextOpen']) { window[f]();
      const r = document.querySelector('#ov-fin .modal'), n = r.querySelector('.fnv-n,.fn2-big');
      out[f] = { circ: Array.from(r.querySelectorAll('*')).filter(e => { const s = getComputedStyle(e), q = e.getBoundingClientRect(), w = q.width;
        return w >= 4 && w < 40 && Math.abs(w - q.height) <= 2 && parseFloat(s.borderTopLeftRadius) >= w / 2 - 0.5 && s.backgroundColor !== 'rgba(0, 0, 0, 0)' && !e.closest('.fnv-x'); }).length,
        font: n ? getComputedStyle(n).fontFamily : '' }; }
    finClose(); return out; });
  ok('кругов нет; числа — Onest', Object.values(G).every(x => x.circ === 0 && /Onest/.test(x.font)), G);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
