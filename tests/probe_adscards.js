/* probe_adscards — раздел «Отчёты»: карточки и список, имена таблиц, все столбцы файла. Числа придуманы.
   Охраняет: у рекламы на карточке стоят результат, цена, ROAS и расход, а не пять первых колонок; имя без дат из имени файла;
   стрелка у цены та же, что в отчёте; одинаковых имён в списке таблиц нет; в «Строках таблицы» видны все столбцы. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 900 }, reducedMotion: 'reduce' }), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    window.toast = () => { }; window.ADS_ON = true; window.LIVE = false; const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = []; window.agIsOwner = () => true; window.agCanEditProject = () => true;
    PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS; openProject(0);
    const o = {}, sp = x => String(x).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim(), z = i => ('0' + i).slice(-2), $ = q => document.querySelector(q), A = q => [...document.querySelectorAll(q)], load = async (t, n) => { utOpen(); await utFile(new File([t], n)); };
    /* 26 дней: покупок 2 → 4 в день (26 + 52 = 78), расход 10 → 14 (130 + 182 = 312), цена 5 → 3,5 (−30 %), итог 4; ценность 40 за покупку, ROAS 10.
       Заявки 3 в день по 6 USD = 78. Весь расход 312 + 156 = 468, по половинам 208 → 260 (+25 %). */
    const S = 'actions:offsite_conversion.fb_pixel_purchase', Q = 'actions:onsite_conversion.lead_grouped'; let t = 'День;Название кампании;Сумма затрат (USD);Показы;Клики по ссылке;Результаты;Индикатор результата;Ценность конверсии покупок;ROAS (окупаемость инвестиций в рекламу) для покупок\n';
    for (let i = 1; i <= 26; i++) { const n = i > 13 ? 4 : 2, s = i > 13 ? 14 : 10; t += ['2026-12-' + z(i), 'Каталог', s, 1000, 20, n, S, n * 40, n * 40 / s].join(';') + '\n' + ['2026-12-' + z(i), 'Форма', 6, 900, 15, 3, Q, '', ''].join(';') + '\n'; }
    await load(t, 'DTR-Кампании-1-дек-2026-26-дек-2026.csv'); const c = JSON.parse(JSON.stringify(_utCardCalc(UT.T, UT.title))), row = (id, title, card) => ({ id, project_id: 'p1', title, file_name: title, rows_total: 52, updated_at: '2026-12-27T10:00:00Z', look: {}, card }); pd2Close();
    const show = v => { UTL_V = v; PROJECTS[0]._uts = { rows: [row('a', 'DTR-Кампании-1-дек-2026-26-дек-2026', c), row('b', 'Мой отчёт', c)], sent: [{ id: 'r', table_id: 'a', published_at: '2026-12-27T10:00:00Z' }] }; pdTabCur = 'ads'; adsRerender(); };
    show('card'); await new Promise(r => setTimeout(r, 200)); const e = $('.utc'); o.name = A('.utc-n').map(x => x.textContent); o.full = $('.utc-n').title; o.nums = [...e.querySelectorAll('.utc-x')].map(x => sp(x.querySelector('.utc-xh span').textContent + ' ' + x.querySelector('.utc-v').textContent + ' ' + ((x.querySelector('.utc-d') || {}).textContent || '')));
    o.bars = [e.querySelectorAll('.big .utc-ar i').length, e.querySelectorAll('.big .utc-ar .hi').length]; o.sub = sp($('.utc-h p').textContent); o.over = A('.utc *').filter(x => { const r = x.getBoundingClientRect(), k = x.closest('.utc').getBoundingClientRect(); return r.width && (r.right > k.right + 1 || r.bottom > k.bottom + 1); }).length; show('row'); await new Promise(r => setTimeout(r, 100)); o.row = [A('.utc-l dd').slice(0, 3).map(x => sp(x.textContent)).join('|'), $('.utc').offsetHeight < 90];
    /* один лист, четыре таблицы: две с заголовком, у третьей заголовок не прочитан, четвёртая совсем без имени */
    const w = [['Топ недели (по охвату)'], ['Тема', 'Охват', 'Лайки'], ['А1', 100, 5], ['А2', 90, 4], ['А3', 80, 3], [], ['Итоги по рубрикам'], ['Рубрика', 'Публикаций', 'Сохранения'], ['Польза', 4, 10], ['Юмор', 3, 8], ['Кейсы', 2, 6]].map(r => r.concat(Array(3 - r.length).fill('')).join(';')).join('\n'); await load(w, 'Отчёт.csv'); o.tabs = UT.groups.map((g, i) => _utGn(i)); o.opts = A('.ut-tb select option').map(x => sp(x.textContent)); o.keep = UT.groups.map(g => g.name);
    /* двенадцать столбцов: числа, текст, ссылка, номер */
    t = 'Дата;Тема;Сценарий;Рубрика;Формат;Охват;Просмотры;Лайки;Сохранения;Репосты;Комментарии;Ссылка\n'; for (let i = 1; i <= 14; i++) t += [z(i) + '.12.2026', 'Тема ' + i, 'Длинный текст сценария номер ' + i + ' <b>x</b>', i % 2 ? 'Польза' : 'Юмор', i % 3 ? 'Reels' : 'Пост', i * 100, i * 150, i, i + 1, i + 2, i + 3, 'https://detroyd.com/p/' + i].join(';') + '\n'; await load(t, 'План.csv');
    o.cols = A('.ut-t thead th').map(x => x.innerText.trim()).join('|'); const L = A('.ut-t tbody tr')[1].children; o.cell = [...L].map(x => sp(x.textContent)); o.html = !!$('.ut-t td b'); const k = UT.T.cols.find(x => x.h === 'Сценарий').i; utSort(k); o.sort = sp($('.ut-t tbody tr').children[2].textContent); return o;
  });
  ok('имя без дат из имени файла, полное — в подсказке; своё имя не тронуто', R.name.join('|') === 'DTR Кампании|Мой отчёт' && /1-дек-2026/.test(R.full), [R.name, R.full]);
  ok('на карточке рекламы: покупки, цена, ROAS, расход, заявки; стрелки как в отчёте', R.nums.join('|') === 'Покупки 78 ↑ 100 %|Цена покупки 4 USD ↓ 30 %|ROAS 10 ↑ 43 %|Расход 468 USD ↑ 25 %|Заявки 78 0 %', R.nums);
  ok('дни столбиками, все лучшие отмечены; ничего не вылезает', R.bars.join() === '26,13' && !R.over, [R.bars, R.over]);
  ok('под именем — период и с чем сравнили', /1 дек — 26 дек 2026/.test(R.sub) && /14–26 дек к 1–13 дек/.test(R.sub), R.sub);
  ok('список: те же три главные цифры в одну строку', R.row[0] === '78|4 USD|10' && R.row[1], R.row);
  ok('таблицы одного листа названы по заголовку над ними, одинаковых имён нет', R.tabs.length === 2 && new Set(R.tabs).size === 2 && /: Топ недели$/.test(R.tabs[0]) && /: Итоги по рубрикам$/.test(R.tabs[1]) && /3 строки$/.test(R.opts.find(x => /Топ недели/.test(x)) || ''), [R.tabs, R.opts, R.keep]);
  ok('видны все двенадцать столбцов в порядке файла', R.cols === 'Дата|Тема|Сценарий|Рубрика|Формат|Охват|Просмотры|Лайки|Сохранения|Репосты|Комментарии|Ссылка', R.cols);
  ok('текст и ссылка показаны как записаны, разметка не исполняется, сортировка по тексту работает', /<b>x<\/b>/.test(R.cell[2]) && /detroyd\.com\/p\/2/.test(R.cell[11]) && !R.html && /номер 9/.test(R.sort), [R.cell, R.html, R.sort]);
  ok('ошибок на странице нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
