/* probe_anytable — любая таблица без шаблона становится дашбордом.
   Данные придуманы, ловушки настоящие: шапка не в первой строке, итог без
   подписи и с ошибкой, пустые заготовки, доли, цены, разные цели в одной
   колонке, скрытый лист. Ожидаемое посчитано на бумаге. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* xlsx без сжатия: zip из заголовков и xml. Ячейка: число, строка, {d: серийная дата}, {p: доля}. */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const A1 = (c, r) => String.fromCharCode(65 + c) + r;
function sheetXml(rows, merges) {
  return '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + Object.keys(rows).map(r => '<row r="' + r + '">' + rows[r].map((v, c) => v == null ? ''
    : typeof v === 'number' ? '<c r="' + A1(c, r) + '"><v>' + v + '</v></c>' : typeof v === 'object' ? '<c r="' + A1(c, r) + '" s="' + (v.d ? 1 : 2) + '"><v>' + (v.d || v.p) + '</v></c>'
      : '<c r="' + A1(c, r) + '" t="inlineStr"><is><t>' + esc(v) + '</t></is></c>').join('') + '</row>').join('') + '</sheetData>'
    + (merges ? '<mergeCells>' + merges.map(m => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' : '') + '</worksheet>';
}
function book(sheets) {
  const f = { 'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => '<sheet name="' + esc(s.name) + '" sheetId="' + (i + 1) + '"' + (s.hidden ? ' state="hidden"' : '') + ' r:id="r' + i + '"/>').join('') + '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => '<Relationship Id="r' + i + '" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>',
    'xl/styles.xml': '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="10"/></cellXfs></styleSheet>' };
  sheets.forEach((s, i) => { f['xl/worksheets/sheet' + (i + 1) + '.xml'] = sheetXml(s.rows, s.merges); });
  const loc = [], cen = []; let at = 0;
  for (const k in f) {
    const n = Buffer.from(k), d = Buffer.from(f[k]), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    loc.push(h, n, d); cen.push(c, n); at += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(f).length, 8); e.writeUInt16LE(Object.keys(f).length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16);
  return [...Buffer.concat([...loc, cd, e])];
}
const HD = ['№', 'Период', 'Название', 'Город', 'Цель', 'Бюджет (USD)', 'KPI', 'Охват', 'Показы', 'Цена за KPI', 'Клики', 'Статус '];
const line = (n, p, t, g, b, k, o, i, cl, s) => [n, p, t, 'Ташкент', g, b, k, o, i, +(b / k).toFixed(2), cl, s];
const ADS = book([
  { name: 'Июнь', merges: ['A1:L1'], rows: { 1: ['Instagram'], 2: HD,
    3: line(1, '01.06.2024/05.06.2024', 'Дрель', 'Сообщение', 20, 40, 1000, 2000, 30, 'Завершён'), 4: line(2, '06.06.2024/10.06.2024', 'Пила', 'Трафик', 10, 100, 1500, 3000, 100, 'Завершён'),
    5: line(3, '11.06.2024/15.06.2024', 'Насос', 'Сообщение', 30, 60, 2000, 5000, 70, 'завершён '), 6: line(null, '16.06.2024/20.06.2024', 'Молоток', 'Трафик', 40, 200, 2500, 6000, 200, 'В процессе'),
    9: [null, null, null, null, null, 60, 200, 4500, 10000, 1.1, 200], 15: ['Facebook'], 16: HD, 17: [1], 18: [2], 19: ['Итого:', null, null, null, null, 0, 0, 0, 0, 0, 0] } },
  { name: 'Июль', rows: { 1: ['Instagram'], 2: HD, 3: line(1, '01.07.2024/05.07.2024', 'Сумка', 'Трафик', 5, 50, 500, 1000, 50, 'Завершён'), 4: line(2, '06.07.2024/08.07.2024', 'Лента', 'Сообщение', 15, 30, 700, 1500, 20, 'Завершён'), 5: line(3, '09.07.2024/11.07.2024', 'Диск', 'Сообщение', 25, 50, 900, 1500, 30, 'Завершён') } },
  { name: 'Черновик', hidden: true, rows: { 1: ['Дата', 'Сумма'], 2: [{ d: 45444 }, 999], 3: [{ d: 45445 }, 999], 4: [{ d: 45446 }, 999] } }]);
/* 46371 = 15.12.2026 */
const P = (d, t, f, o, l, c, s, x) => [{ d: 46371 + d }, t, f, o, l, c, s, o ? { p: (l + c + s) / o } : null, x || null];
const PLANR = { 1: ['Контент на декабрь'], 2: ['Дата', 'Тема', 'Формат', 'Охват', 'Лайки', 'Комментарии', 'Сохранения', 'ERR (от охвата)', 'Индекс'],
  3: P(0, 'Раз', 'Reels', 1000, 50, 10, 40, 60), 4: P(1, 'Два', 'Reels ', 3000, 100, 20, 30, 40), 5: P(2, 'Три', 'Пост', 500, 20, 5, 25, 90), 6: P(3, 'Четыре', 'Пост', 800, 30, 6, 4, 30), 7: P(4, 'Пять', 'Reels', 2000, 90, 5, 5, 20), 8: P(5, null, 'Пост'), 9: P(6, null, 'Reels') };
for (let r = 3; r < 40; r++) (PLANR[r] = PLANR[r] || Array(9).fill(null)).push('Посмотреть');
PLANR[2].push('Ссылка');
PLANR[45] = Array(8).fill(null).concat('проверить');
const PLAN = book([{ name: 'План', merges: ['A1:I1'], rows: PLANR }]);
const SIDE = book([{ name: 'Списки', merges: ['A1:B1', 'D1:E1'], rows: { 1: ['Рубрики', null, null, 'Опоры'], 2: ['Рубрика', 'Постов', null, 'Опора', 'Доля'], 3: ['Кейсы', 4, null, 'Польза', { p: .5 }], 4: ['Мифы', 6, null, 'Доверие', { p: .3 }], 5: ['Разбор', 5, null, 'Охват', { p: .2 }] } }]);
const TWO = book([{ name: 'KPI', merges: ['B1:C1', 'D1:E1'], rows: { 1: ['Неделя', 'Охват', null, 'Заявки'], 2: ['Название', 'План', 'Факт', 'План', 'Факт'], 3: ['Первая', 100, 90, 10, 12], 4: ['Вторая', 100, 110, 10, 8], 5: ['Третья', 200, 210, 20, 25] } }]);

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const R = await page.evaluate(async ({ ADS, PLAN, TWO, SIDE }) => {
    window.toast = t => { window.__t = String(t); }; window.LIVE = false; _utToday = () => '2026-12-26';
    const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => me; window.ME = me; window.agIsOwner = () => true;
    const file = (d, n) => new File([typeof d === 'string' ? d : new Uint8Array(d)], n), load = async (d, n) => { utOpen(); await utFile(file(d, n)); return UT && UT.T; };
    const col = h => UT.T.metrics.find(c => c.h === h), val = h => { const c = col(h); return c ? utAgg(utPick(), c) : 'нет'; }, notes = () => UT.T.notes.map(n => n.t + ' | ' + n.b), txt = () => document.getElementById('ut-b').innerText;
    const o = {};
    let T = await load(ADS, 'ads.xlsx');
    o.ads = { n: T.rows.length, bud: val('Бюджет (USD)'), clicks: val('Клики'), imp: val('Показы'), ctr: val('CTR'), price: col('Цена за KPI').agg, pv: val('Цена за KPI'), kpiLock: utLocked(col('KPI')), dims: T.dims.map(d => d.h + ':' + d.vals.length), notes: notes(), ask: T.ask.length, range: !!T.date.range, first: T.rows[0].v[1] + '…' + T.rows[0].e[1], foot: txt(), unit: _utVal(col('Бюджет (USD)'), 145) };
    const goal = T.dims.find(d => d.h === 'Цель'); utFilter(goal.i, 'Сообщение'); o.ads.msg = [val('KPI'), utLocked(col('KPI')), val('Бюджет (USD)')]; utReset();
    T = await load(PLAN, 'plan.xlsx');
    o.plan = { n: T.rows.length, full: T.rows.filter(r => r.full).length, reach: val('Охват'), err: val('ERR (от охвата)'), agg: col('ERR (от охвата)').agg, idx: [col('Индекс').agg, val('Индекс')], dims: T.dims.map(d => d.h + ':' + d.vals.join('/')), label: T.label && T.label.h, chart: document.querySelectorAll('.ut-plot span').length, d: T.rows[0].v[0], notes: notes(), ask: T.ask.length };
    const before = document.querySelectorAll('.ut-br.on').length; document.querySelector('.ut-grid .ut-br').click(); o.plan.click = [before, document.querySelectorAll('.ut-br.on').length, Object.values(UT.f)[0], val('Охват')];
    T = await load(TWO, 'kpi.xlsx'); o.two = { heads: UT.groups[0].heads, plan: val('Охват, План'), fact: val('Заявки, Факт') };
    await load(SIDE, 'side.xlsx'); o.side = UT.groups.map(g => g.name + '=' + g.heads.join('/')).sort();
    T = await load('Отчёт за июнь\nДата;Товар;Цена;Количество;Сумма\n01.06.2024;Дрель;1 200,50;2;2 401,00\n02.06.2024;Пила;300,00;3;900,00\n03.06.2024;Дрель;1 200,50;1;1 200,50\n04.06.2024;Пила;300,00;5;1 500,00\nИтого;;;11;6 001,50\n', 'sale.csv');
    o.sale = { n: T.rows.length, sum: val('Сумма'), qty: val('Количество'), price: col('Цена').agg, ask: T.ask.length, good: T.good };
    T = await load('Филиал,Стоимость\nА,100\nБ,200\nА,300\nБ,500\n', 'q.csv');
    o.q = { ask: T.ask.map(a => a.id), v: val('Стоимость'), t: /Нужен ваш ответ/i.test(txt()) }; utAnswer('sum:стоимость', 'sum'); o.q.after = [val('Стоимость'), /Ваши ответы/i.test(txt())];
    T = await load('Город;Сумма\nА;1.234\nБ;5.678\nА;2.000\n', 'sep.csv'); o.sep = { ask: T.ask.map(a => a.id), v: val('Сумма') }; utAnswer('sep', '.'); o.sep.after = val('Сумма');
    T = await load('День,Сумма\n01/02/2026,1\n02/03/2026,2\n03/04/2026,4\n', 'mdy.csv'); o.mdy = [T.ask.map(a => a.id).join(), T.rows[0].v[0]]; utAnswer('mdy', 'mdy'); o.mdy.push(UT.T.rows[0].v[0]);
    T = await load('Клиент;Сумма;Телефон;Код\nDTR SYSTEM;100 $;998901112233;007\nDeTroyd Smart;200 000 сум;998901112244;008\nDeTroyd System;300 $;998901112255;009\n', 'cur.csv'); o.cur = { agg: col('Сумма').agg, notes: notes().join(), nums: T.metrics.map(c => c.h) };
    T = await load('Имя,Сумма\n<img src=x onerror=window.__x=1>,5\n"<b>два</b>",6\nТри,7\n', '<i>f</i>.csv'); await new Promise(r => setTimeout(r, 150)); o.xss = [window.__x === undefined, document.querySelectorAll('#ut-b img, #ut-b td b, #ut-ttl i').length];
    await load('просто текст без таблицы\nещё строка\n', 'a.txt'); o.no = txt(); await load([0x25, 0x50, 0x44, 0x46, 0x2d], 'a.pdf'); o.pdf = txt();
    me.role = 'member'; me.permissions = { projects: { view: true, edit: false } }; window.agIsOwner = () => false; pd2Close(); document.getElementById('ov-pd2').innerHTML = ''; utOpen(); o.deny = [!!document.getElementById('ut-b'), window.__t];
    return o;
  }, { ADS, PLAN, TWO, SIDE });
  const a = R.ads, p = R.plan, has = (l, x) => l.some(n => n.indexOf(x) >= 0);
  ok('два листа с одинаковой шапкой — одна таблица из 7 строк; заготовки и итоги не строки', a.n === 7, a.n);
  ok('бюджет 145, клики 500, показы 20 000 — итог файла не посчитан второй раз', a.bud === 145 && a.clicks === 500 && a.imp === 20000, [a.bud, a.clicks, a.imp]);
  ok('CTR 2,5% посчитан из сумм', Math.abs(a.ctr - .025) < 1e-9, a.ctr);
  ok('цена за KPI не складывается, а делится заново: 145 ÷ 530', a.price === 'ratio' && Math.abs(a.pv - 145 / 530) < 1e-9, [a.price, a.pv]);
  ok('KPI с разными целями одним числом не показан, а по «Сообщению» — 180 при бюджете 90', a.kpiLock && a.msg[0] === 180 && a.msg[1] === false && a.msg[2] === 90, [a.kpiLock, a.msg]);
  ok('«Завершён» и «завершён » — один статус; город один на всех и фильтром не стал', a.dims.join() === 'Цель:2,Статус:2,Лист:2', a.dims);
  ok('найдена ошибка файла: итог июня не взял последнюю строку', has(a.notes, 'Итог в файле не сходится («Июнь»)') && has(a.notes, 'в файле 60 USD, по строкам 100 USD') && has(a.notes, 'последние 1 строку'), a.notes);
  ok('период «с/по» прочитан с обоих концов', a.range && a.first === '2024-06-01…2024-06-05', a.first);
  ok('скрытый лист не прочитан, и об этом сказано', /Скрытые листы не читала: «Черновик»/.test(a.foot), a.foot.slice(-200));
  ok('вопросов нет, когда всё понятно из файла', a.ask === 0, a.ask);
  ok('валюта взята из шапки', a.unit === '145 USD', a.unit);
  ok('контент-план: 7 строк, цифры есть у 5, охват 7 300', p.n === 7 && p.full === 5 && p.reach === 7300, [p.n, p.full, p.reach]);
  ok('ERR пересчитан из сумм: 440 ÷ 7 300, а не среднее от процентов', p.agg === 'ratio' && Math.abs(p.err - 440 / 7300) < 1e-9, [p.agg, p.err]);
  ok('пустые темы в конце плана — просто ещё не придуманы, вопроса о них нет', p.ask === 0, p.ask);
  ok('индекс не складывается: середина 40', p.idx[0] === 'med' && p.idx[1] === 40, p.idx);
  ok('«Reels » с пробелом — тот же Reels', p.dims.join() === 'Формат:Reels/Пост', p.dims);
  ok('дата из числа Excel: 15.12.2026; график на 5 дней', p.d === '2026-12-15' && p.chart === 5, [p.d, p.chart]);
  ok('нажатие на строку группы ставит фильтр: Reels, охват 6 000', p.click[0] === 0 && p.click[1] === 1 && p.click[2] === 'Reels' && p.click[3] === 6000, p.click);
  ok('шапка в две строки: «Охват, План» и «Заявки, Факт» — разные колонки, 400 и 45', R.two.plan === 400 && R.two.fact === 45, R.two);
  ok('две таблицы рядом — это две таблицы, каждая со своим заголовком', R.side.join() === 'Списки: Опоры=Опора/Доля,Списки: Рубрики=Рубрика/Постов', R.side);
  ok('название публикации взято из «Темы»; протянутая вниз «Посмотреть» строк не добавила', p.label === 'Тема' && p.n === 7, [p.label, p.n]);
  ok('одинокая пометка внизу листа — не строка данных, но о ней сказано', has(p.notes, '1 одинокая ячейка | строка 45: «проверить»'), p.notes);
  ok('CSV с названием над шапкой и запятой в дробях: 6 001,5 и 11 штук', R.sale.n === 4 && Math.abs(R.sale.sum - 6001.5) < 1e-9 && R.sale.qty === 11, R.sale);
  ok('что «Цена» — за штуку, видно из строк: вопроса нет, итоги файла сошлись', R.sale.price === 'med' && R.sale.ask === 0 && R.sale.good === 2, R.sale);
  ok('непонятную колонку спрашивает и до ответа не складывает: середина 250, после ответа 1 100', R.q.ask.join() === 'sum:стоимость' && R.q.t && R.q.v === 250 && R.q.after[0] === 1100 && R.q.after[1], R.q);
  ok('«1.234» — спрашивает, тысяча это или дробь', R.sep.ask.join() === 'sep' && R.sep.v === 8912 && Math.abs(R.sep.after - 8.912) < 1e-9, R.sep);
  ok('«01/02/2026» — спрашивает, где месяц', R.mdy[0] === 'mdy' && R.mdy[1] === '2026-02-01' && R.mdy[2] === '2026-01-02', R.mdy);
  ok('доллары с сумами не складывает; телефон и код — не показатели', R.cur.agg === 'med' && /Разные валюты/.test(R.cur.notes) && R.cur.nums.join() === 'Сумма', R.cur);
  ok('текст из файла не исполняется', R.xss[0] && R.xss[1] === 0, R.xss);
  ok('нет таблицы или принесли PDF — понятное объяснение', /Не нашла таблицу/.test(R.no) && /Это PDF/.test(R.pdf), [R.no, R.pdf]);
  ok('без права менять проект окно не открывается', R.deny[0] === false && /Нет права/.test(R.deny[1] || ''), R.deny);
  const bad = errs.filter(x => /SyntaxError|is not defined|Cannot read|Cannot set|is not a function/.test(x));
  ok('нет ошибок исполнения', bad.length === 0, bad.slice(0, 3));
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ✗ проба рухнула → ' + String(e).slice(0, 600)); process.exit(1); });
