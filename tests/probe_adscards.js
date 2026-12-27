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
  /* ── случаи из ревью ── */
  const G = await page.evaluate(async () => {
    const o = {}, sp = x => String(x).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim(), A = q => [...document.querySelectorAll(q)], load = async (t, n) => { utOpen(); await utFile(new File([t], n)); }, pad = (R, n) => R.map(r => r.concat(Array(Math.max(0, n - r.length)).fill('')).join(';')).join('\n');
    /* два периода одной таблицы, безымянная таблица под чужой строкой, две безымянные с похожей шапкой */
    await load(pad([['Итоги: январь'], ['Рубрика', 'Охват', 'Лайки'], ['Польза', 10, 1], ['Юмор', 20, 2], ['Кейсы', 30, 3], [], ['Итоги: февраль'], ['Рубрика', 'Охват', 'Лайки'], ['Польза', 11, 1], ['Юмор', 21, 2], ['Кейсы', 31, 3], [], ['Другое'], ['Тема', 'Клики', 'Заказы'], ['А1', 1, 1], ['А2', 2, 2], ['А3', 3, 3]], 3), 'x.csv'); o.two = UT.groups.map((g, i) => _utGn(i));
    /* похожие шапки: имя говорит, чем они отличаются; совсем одинаковые — номером */
    const g = (sheet, heads) => ({ name: sheet, n: 1, heads, parts: [{ sheet, title: '', data: [{ n: 50, c: [] }] }] }), keep = UT.groups, ks = UT.sheets; UT.sheets = [{ name: 'Л', rows: [{ n: 40, c: [{ k: 's', v: 'Далёкая строка' }] }] }]; UT.groups = [g('Л', ['Дата', 'Тема', 'Охват', 'Лайки']), g('Л', ['Дата', 'Тема', 'Охват', 'Репосты']), g('Л', ['Дата', 'Тема', 'Охват', 'Репосты'])]; o.un = UT.groups.map((x, i) => _utGn(i)); UT.groups = keep; UT.sheets = ks;
    /* широкая таблица: сначала пятьдесят строк, остальные по кнопке */
    let t = 'Дата;Тема;' + Array.from({ length: 24 }, (_, i) => 'Показатель ' + (i + 1)).join(';') + '\n'; for (let i = 0; i < 120; i++) t += new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10) + ';Тема ' + i + ';' + Array.from({ length: 24 }, (_, k) => i + k + 1).join(';') + '\n'; await load(t, 'w.csv'); o.wide = [A('.ut-t tbody tr').length]; document.querySelector('.ut-tm').click(); o.wide.push(A('.ut-t tbody tr').length, !!document.querySelector('.ut-tm')); pd2Close();
    /* испорченные даты графика не роняют список; подсказка стрелки говорит, что с чем сравнили */
    const P = PROJECTS[0], r = JSON.parse(JSON.stringify(P._uts.rows[0])); o.tip = null; UTL_V = 'card'; adsRerender(); o.tip = sp(document.querySelector('.utc .utc-d').title); r.card.a[0].f = 'x'; r.card.a[0].t = null; P._uts.rows = [r]; try { adsRerender(); o.bad = A('.utc').length; } catch (e) { o.bad = String(e); }
    /* нет цены покупки — чужую цену рядом с покупками не ставим */
    o.pr = _utCardDef([{ k: 'цель покупки', h: 'Покупки' }, { k: 'цель заявки', h: 'Заявки' }, { k: 'цель цена заявки', h: 'Цена заявки' }, { k: 'расход', h: 'Расход' }]).slice(0, 3).map(x => x.h).join('|'); return o;
  });
  ok('одна таблица за два периода — оба названы полностью', G.two.some(x => /Итоги: январь и Итоги: февраль/.test(x)) && G.two.some(x => /Другое/.test(x)), G.two);
  ok('без заголовка имя говорит, чем таблицы отличаются; дальняя строка заголовком не считается', new Set(G.un).size === 3 && /Лайки/.test(G.un[0]) && /\(2\)$/.test(G.un[2]) && !G.un.some(x => /Далёкая/.test(x)), G.un);
  ok('широкая таблица: пятьдесят строк, по кнопке все', G.wide.join() === '50,120,false', G.wide);
  ok('подсказка стрелки — какие дни сравнили; испорченные даты не роняют список', G.tip === '14–26 дек к 1–13 дек' && G.bad === 1, [G.tip, G.bad]);
  ok('цена другой цели не выдаётся за цену результата', G.pr === 'Покупки|Расход|Заявки', G.pr);
  /* длинные суммы и ещё не посчитанный отчёт на разных ширинах */
  const out = []; for (const w of [340, 390, 1000, 1200, 1440]) { await page.setViewportSize({ width: w, height: 900 }); out.push(...await page.evaluate(async w => {
    const P = PROJECTS[0], o = [], s = Array.from({ length: 26 }, (_, i) => 20 + i * 3 % 70), a = (k, h, v, d) => ({ k, h, v, s, st: 1, f: '2026-12-01', t: '2026-12-26', d, g: 1, w: '14–26 дек к 1–13 дек' }), row = (id, card) => ({ id, project_id: 'p1', title: 'Декабрьский отчёт ' + id, file_name: 'x', rows_total: 40, updated_at: '2026-12-27T10:00:00Z', look: {}, card });
    P._uts = { rows: [row('a', { v: UT_CV, ic: 'mega', p: ['2026-12-01', '2026-12-26'], n: 5, a: [a('цель покупки', 'Покупки', '45 066 671', 12), a('цель цена покупки', 'Цена покупки', '4 938 268 сум', -12), a('roas', 'ROAS', '5,48', 3), a('расход', 'Расход', '145 066 671 сум', 40), Object.assign(a('ц', 'Ценность конверсии покупок', '938 268 100 сум', 4), { s: null, b: { h: 'Кампания', n: 2, l: [['Очень длинное имя кампании', '938 268 100 сум', 100], ['Б', '1', 1]] } })] }), row('b', null)], sent: [] }; P._utTr = {};
    for (const v of ['card', 'row']) { UTL_V = v; adsRerender(); await new Promise(r => setTimeout(r, 60)); document.querySelectorAll('.utc').forEach(c => { const q = c.getBoundingClientRect(); if (q.right > innerWidth + 1) o.push([w, v, 'шире экрана']); const n = c.querySelector('.utc-n').getBoundingClientRect(); if (n.width < 100) o.push([w, v, 'имя ' + Math.round(n.width)]); c.querySelectorAll('.utc-x').forEach(x => { const b = x.getBoundingClientRect(); x.querySelectorAll('span,b,i.utc-d,p').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && (r.bottom > b.bottom + 1 || r.right > b.right + 1)) o.push([w, v, e.className || e.tagName, e.textContent]); }); }); c.querySelectorAll('.utc-l dd').forEach(e => { if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1 && e.textContent.length < 13) o.push([w, 'обрезано', e.textContent]); }); }); } return o; }, w)); }
  ok('длинные суммы и ещё не посчитанный отчёт: ничего не обрезано на пяти ширинах', !out.length, out.slice(0, 8));
  ok('ошибок на странице нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
