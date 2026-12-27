/* probe_anymeta — выгрузка Meta, загруженная как обычный отчёт. Числа придуманы.
   Охраняет цену результата: в дни без результата Meta оставляет «Индикатор результата» пустым, и расход этих дней терялся —
   покупка выглядела на 36 % дешевле. Ещё: цель без единого результата спрашиваем, коды показываем словами, номера не
   дублируют названия, главное стоит первым, у стрелок подписано, что с чем сравнивается.
   И выгрузка Google Ads: две строки «Итого» внизу утраивали суммы, «Стоимость/конв.» была серединой по строкам, а дневной
   бюджет складывался и стоял первым. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 900 } }), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    window.toast = () => { }; window.ADS_ON = true; window.LIVE = false; const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = []; window.agIsOwner = () => true; window.agCanEditProject = () => true;
    PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS; openProject(0);
    const o = {}, sp = x => String(x).replace(/[\u00a0\u202f]/g, ' '), load = async t => { utOpen(); await utFile(new File([t], 'Meta.csv')); }, v = h => { const c = UT.T.metrics.find(c => c.h === h); return c ? sp(_utVal(c, utAgg(UT.T.rows, c))) : null; }, H = () => UT.T.metrics.map(c => c.h);
    /* А: 28,30 + 15,90 = 44,20 на 5 покупок = 8,84 (без пустых дней вышло бы 5,66). Б: 22,60 + 2,40 = 25 на 10 заявок = 2,50 (а не 2,26). В: 5,60 на 10 переписок = 0,56 */
    const RU = 'День;Название кампании;ID кампании;Показ кампании;Потраченная сумма (USD);Охват;Показы;Клики по ссылке;Результаты;Индикатор результата;Цена за результат\n'
      + '01.12.2026;А;120210000000000111;active;28,30;100;200;9;5;actions:offsite_conversion.fb_pixel_purchase;5,66\n02.12.2026;А;120210000000000111;active;15,90;90;180;7;;;\n'
      + '01.12.2026;Б;120210000000000222;inactive;22,60;80;160;5;10;actions:onsite_conversion.lead_grouped;2,26\n02.12.2026;Б;120210000000000222;inactive;2,40;70;140;4;;;\n'
      + '01.12.2026;В;120210000000000333;active;2,80;60;120;3;5;actions:onsite_conversion.messaging_conversation_started_7d;0,56\n02.12.2026;В;120210000000000333;active;2,80;50;100;2;5;actions:onsite_conversion.messaging_conversation_started_7d;0,56\n';
    await load(RU); o.cost = [v('Цена покупки'), v('Цена заявки'), v('Цена переписки')]; o.count = [v('Покупки'), v('Заявки'), v('Переписки')]; o.first = H().slice(0, 7); o.gone = H().filter(h => /^Результаты|за результат/.test(h)); o.ask = UT.T.ask.length; o.note = UT.T.notes.map(n => n.t).join('|');
    o.dims = UT.T.dims.map(d => d.h + ':' + d.vals.join(',')); await new Promise(r => setTimeout(r, 900)); o.txt = document.getElementById('ut-b').innerText; o.tiles = [...document.querySelectorAll('.ut-tile .utd-th span')].map(e => e.textContent).slice(0, 7);
    const d = UT.T.dims.find(d => d.h === 'Результат'); utFilter(d.i, 'Покупки'); const pc = UT.T.metrics.find(c => c.h === 'Цена покупки'); o.flt = sp(_utVal(pc, utAgg(utPick(), pc))); utReset();
    const day = UT.T.rows.filter(r => r.v[UT.T.date.i] === '2026-12-02'); o.day = utAgg(day, pc);
    utRep(); const on = [...document.querySelectorAll('.utp-c')].map(l => l.innerText.split('\n')[0] + '=' + l.querySelector('input').checked); o.cl = on; utRepOff();
    /* английская выгрузка; цель — у группы объявлений: в одной кампании и покупки, и заявки. 30 / 3 = 10; 20 / 4 = 5 */
    await load('Day,Campaign name,Ad set name,Amount spent (USD),Impressions,Results,Result indicator,Cost per result\n2026-12-01,A,S1,10,100,3,actions:offsite_conversion.fb_pixel_purchase,3.3333\n2026-12-02,A,S1,20,100,,,\n2026-12-01,A,S2,8,100,4,actions:lead,2\n2026-12-02,A,S2,12,100,,,\n');
    o.en = [v('Цена покупки'), v('Цена заявки'), UT.T.ask.length];
    /* кампания без единого результата: 120 USD не прячем — спрашиваем цель. 140 / 2 = 70 */
    await load('День;Название кампании;Потраченная сумма (USD);Результаты;Индикатор результата\n01.12.2026;А;10;2;actions:lead\n02.12.2026;А;10;;\n01.12.2026;Б;90;;\n02.12.2026;Б;30;;\n');
    const q = UT.T.ask[0]; o.q = q && [q.t, sp(q.s)]; utRep(); o.stop = !UT.rep; utAnswer(q.id, 'Заявки'); o.yes = v('Цена заявки'); utAnswer(q.id, '-'); o.no = [v('Цена заявки'), UT.T.dims.find(d => d.h === 'Результат').vals.join()];
    /* своё событие и ROAS: 80 / (10 + 10) = 4, а не 8 */
    await load('Day,Campaign name,Amount spent (USD),Impressions,Results,Result indicator,Purchase ROAS (return on ad spend),Purchases conversion value\n2026-12-01,A,10,100,2,actions:offsite_conversion.custom.123456789,8,80\n2026-12-02,A,10,100,,,,\n2026-12-03,A,10,100,1,actions:offsite_conversion.custom.123456789,4,40\n2026-12-04,A,20,100,2,actions:offsite_conversion.custom.123456789,4,80\n2026-12-05,A,10,100,1,actions:offsite_conversion.custom.123456789,3,30\n2026-12-06,A,10,100,1,actions:offsite_conversion.custom.123456789,5,50\n');
    const ro = UT.T.metrics.find(c => /ROAS/.test(c.h)); o.own = H()[0]; o.roas = ro && [ro.agg, +utAgg(UT.T.rows, ro).toFixed(4)];
    /* обычная таблица, не реклама: пустая ячейка — это «не заполнено», строку не берём. (10+20+8+5+10) / 7 = 7,57 */
    await load('Дата;Канал;Расход;Заявки;Цена заявки\n01.12.2026;А;10;1;10\n02.12.2026;А;20;2;10\n03.12.2026;А;12;;\n04.12.2026;А;8;2;4\n05.12.2026;Б;5;1;5\n06.12.2026;Б;5;;\n07.12.2026;Б;10;1;10\n'); o.any = v('Цена заявки');
    /* реклама: в цену входят дни, когда она шла (10+20+12+8+6 = 56 на 7 лидов = 8). Строка без расхода и план без показов — нет */
    const val = (t, f) => load(t).then(() => UT.T.metrics.map(c => c.h + '=' + sp(_utVal(c, utAgg(UT.T.rows, c)))).join('|')); 
    o.cpl = await val('Day,Campaign name,Amount spent (USD),Impressions,Leads,Cost per lead\n2026-12-01,A,10,100,1,10\n2026-12-02,A,20,100,,\n2026-12-03,A,,100,5,\n2026-12-04,A,50,,,\n2026-12-05,A,12,100,3,4\n2026-12-06,A,8,100,1,8\n2026-12-07,A,6,100,2,3\n');
    /* (40+40+30+10) / (10+10+20+10+10) = 2; 500 без расхода в окупаемость не идут */
    o.ro2 = await val('Day,Campaign name,Amount spent (USD),Impressions,Purchases conversion value,Purchase ROAS (return on ad spend)\n2026-12-01,A,10,100,40,4\n2026-12-02,A,10,100,,\n2026-12-03,A,,100,500,\n2026-12-04,A,20,100,40,2\n2026-12-05,A,10,100,30,3\n2026-12-06,A,10,100,10,1\n');
    /* своя «Cost per purchase» без колонки покупок не делится на общие «Результаты»: 30 / 2 = 15 */
    o.own2 = await val('Day,Campaign name,Amount spent (USD),Impressions,Results,Result indicator,Cost per purchase\n2026-12-01,A,10,100,2,actions:offsite_conversion.fb_pixel_purchase,5\n2026-12-02,A,20,100,,,\n2026-12-01,B,10,100,5,actions:lead,\n2026-12-02,B,10,100,5,actions:lead,\n');
    /* Excel округлил номера: у А и Б один номер. 40 / 5 = 8 и 30 / 2 = 15 */
    o.round = await val('Day,Campaign ID,Campaign name,Amount spent (USD),Impressions,Results,Result indicator\n2026-12-01,120210000000000000,A,10,100,2,actions:lead\n2026-12-02,120210000000000000,A,20,100,,\n2026-12-01,120210000000000000,B,10,100,5,actions:offsite_conversion.fb_pixel_purchase\n2026-12-02,120210000000000000,B,30,100,,\n');
    /* девять кампаний без цели: шесть вопросов и один общий на остальные; кнопка отправки ждёт ответов */
    let nine = 'Day,Campaign name,Amount spent (USD),Impressions,Results,Result indicator\n2026-12-01,A,10,100,2,actions:lead\n2026-12-02,A,20,100,2,actions:lead\n'; for (let i = 1; i <= 9; i++) nine += '2026-12-01,K' + i + ',' + (100 - i) + ',100,,\n';
    await load(nine); const send = document.getElementById('ut-send'); o.nine = [UT.T.ask.length, UT.T.ask[6].t, send.textContent, send.classList.contains('wait')]; send.click(); o.nine.push(!!UT.rep); UT.T.ask.slice().forEach(a => utAnswer(a.id, 'Заявки')); o.nine.push(document.getElementById('ut-send').textContent, v('Цена заявки'));
    /* Google Ads. Стоимость 27, конверсии 5, ценность 175,5: 27/5 = 5,4; 175,5/27 = 6,5; CTR 90/4500 = 2 %; клик 27/90 = 0,3; 5/90 = 5,6 % */
    const D = [['01.12.2026', 'А', 26, 1000, 20, 5, 1, 40], ['02.12.2026', 'А', 26, 900, 18, 7, 0, 0], ['03.12.2026', 'А', 26, 1100, 22, 6.5, 2, 90], ['01.12.2026', 'Б', 10, 500, 10, 3, 1, 20], ['02.12.2026', 'Б', 10, 400, 8, 2.5, 0, 0], ['03.12.2026', 'Б', 10, 600, 12, 3, 1, 25.5]], n = x => String(+x.toFixed(2)).replace('.', ',');
    const gr = (d, st, k, b, i, c, s, q, w) => [d, st, k, b, 'USD', i, c, n(c / i * 100) + '%', n(s / c), n(s), n(q), q ? n(s / q) : '0', n(w), n(w / s), n(q / c * 100) + '%'].join(';'), T = [4500, 90, 27, 5, 175.5];
    const G = (t1, t2) => 'Отчет о кампаниях\n"1 декабря 2026 г. - 3 декабря 2026 г."\nДень;Статус кампании;Кампания;Бюджет;Код валюты;Показы;Клики;CTR;Сред. цена клика;Стоимость;Конверсии;Стоимость/конв.;Ценность конв.;Ценность конв./стоимость;Коэфф. конв.\n' + D.map(r => gr(r[0], 'Включена', ...r.slice(1))).join('\n') + '\n' + t1 + '\n' + t2 + '\n';
    o.goog = await val(G(gr(' --', 'Итого: кампании', ' --', ' --', ...T), gr(' --', 'Итого: аккаунт', ' --', '36', ...T))); o.gq = [UT.T.rows.length, UT.T.ask.length, UT.T.out.length];
    /* мелкие таблицы и другие кабинеты: план бюджета складываем, дневной — нет; прочерк в конверсиях — ноль, а не пропуск */
    const S = [
      ['Бюджет=6 000', 'Месяц;Бюджет;Расход;Показы;Клики;Продажи\nОктябрь;1000;900;1000;50;5\nНоябрь;2000;1800;2000;60;7\nДекабрь;3000;2700;500;20;3\nИтого;6000;5400;3500;130;15\n'],
      ['Бюджет=600', 'Канал;Бюджет;Расход;Показы;Клики\nИнста;100;90;1000;50\nГугл;200;190;1000;50\nТГ;300;280;1000;50\n'],
      ['Конверсия (%)=5,12', 'Кампания;Показы;Клики;Расход (руб.);Конверсии;Конверсия (%);Цена цели (руб.)\nА;1000;50;500;5;10;100\nБ;1000;60;300;-;-;-\nВ;900;40;400;4;10;100\nГ;900;60;600;-;-;-\nД;900;50;200;4;8;50\nЕ;900;50;300;3;6;100\nЖ;900;50;150;3;6;50\nЗ;900;50;200;2;4;100\n'],
      ['Цена цели (руб.)=500 RUB', 'Кампания;Показы;Клики;Расход (руб.);Конверсии;Цена цели (руб.)\nА;1000;50;500;2;250\nБ;1000;60;900;3;300\nВ;900;40;600;-;-\nГ;900;60;500;-;-\n'],
      ['CPL=25', 'Campaign,Impressions,Clicks,Spend,Leads,CPL\nA,100,10,25,5,5\nB,100,10,100,,\nC,100,10,20,,\nD,100,10,5,1,5\n'],
      ['CPA=100', 'Campaign,Impressions,Clicks,Spend,Conversions,CPA\nA,100,10,100,3,33.33\nB,100,10,200,,\nC,100,10,150,,\nD,100,10,50,2,25\n'],
      ['CPC (cost per link click) (USD)=1', 'Campaign name,Amount spent (USD),Impressions,Link clicks,CPC (cost per link click) (USD)\nA,10,100,20,0.5\nB,20,100,40,0.5\nC,30,100,30,1\nD,40,100,10,4\n'],
      ['Cost / conv.=52,5', 'Campaign,Impr.,Clicks,Cost,All conv.,Conversions,Cost / conv.,Cost / all conv.\nA,1000,50,100,10,2,50,10\nB,1000,50,200,20,0,0,10\nC,1000,50,50,5,5,10,10\nD,900,45,70,7,1,70,10\n'],
      ['Бюджет группы объявлений=10', 'День;Кампания;Бюджет группы объявлений;Расход;Показы;Клики\n01.12.2026;А;10;8;100;5\n02.12.2026;А;10;9;100;5\n03.12.2026;А;10;7;100;5\n'],
      ['Бюджет на день=10', 'День;Кампания;Бюджет на день;Расход;Показы;Клики\n01.12.2026;А;10;8;100;5\n02.12.2026;А;10;9;100;5\n03.12.2026;А;10;7;100;5\n'],
      ['Стоимость=25,5 USD', 'Кампания;Код валюты;Показы;Клики;Стоимость;Конверсии;Стоимость/конв.\nА;USD;1000;50;25,5;3;8,5\nИтого: кампании; --;1000;50;25,5;3;8,5\nИтого: аккаунт; --;1000;50;25,5;3;8,5\n']], few = []; for (const [w, t] of S) { const g = await val(t); if (!('|' + g + '|').includes('|' + w + '|') || UT.T.ask.length) few.push([w, g, UT.T.ask.map(a => a.t)]); } o.few = few; o.fewn = S.length;
    /* ROAS покупок: (100 + 90) ÷ (20 + 10 + 10) = 4,75, расход кампании на заявки (60) в него не входит; то же без колонки ценности */
    const RH = 'День;Название кампании;Название объявления;ID объявления;Показ объявления;Потраченная сумма (USD);Показы;Результаты;Индикатор результата;Ценность конверсий при покупке;ROAS (окупаемость инвестиций в рекламу) от покупок\n', RB = '01.12.2026;А;Ролик;120210000000011111;active;20;100;2;actions:offsite_conversion.fb_pixel_purchase;100;5\n02.12.2026;А;Ролик;120210000000022222;inactive;10;100;1;actions:offsite_conversion.fb_pixel_purchase;90;9\n03.12.2026;А;Ролик;120210000000022222;inactive;10;100;;;;\n01.12.2026;Б;Фото;120210000000033333;archived;60;100;6;actions:onsite_conversion.lead_grouped;;\n';
    o.r1 = await val(RH + RB); o.rd = UT.T.dims.map(d => d.h + ':' + d.vals.join(',')); o.rq = UT.T.ask.length; await new Promise(r => setTimeout(r, 900)); o.rc = [...document.querySelectorAll('.utd-c h4')].map(e => e.textContent); o.rt = document.getElementById('ut-b').innerText;
    o.r2 = await val(RH.replace(';Ценность конверсий при покупке', '') + RB.split('\n').map(x => x.split(';').filter((_, i) => i !== 9).join(';')).join('\n'));
    /* TikTok: 81 ÷ 12 = 6,75; 81 ÷ 210 = 0,39; 12 ÷ 210 = 5,7 %; строка «Total of 6 results» — итог */
    let tt = 'Campaign name,Ad group name,By Day,Primary status,Currency,Cost,Impressions,Clicks (destination),CTR (destination),CPC (destination),CPM,Conversions,Cost per conversion,Conversion rate (CVR),Results,Cost per result\n'; for (let i = 1; i <= 6; i++) { const c = 10 + i, im = 1000 * i, k = 10 * i, w = i % 3 ? i : 0; tt += ['K' + i % 2, 'G', '2026-12-0' + i, 'Active', 'USD', c, im, k, '1.00%', (c / k).toFixed(2), (c / im * 1000).toFixed(2), w, w ? (c / w).toFixed(2) : '0.00', (w / k * 100).toFixed(2) + '%', w, w ? (c / w).toFixed(2) : '0.00'].join(',') + '\n'; }
    o.tt = await val(tt + 'Total of 6 results,-,-,-,USD,81,21000,210,1.00%,0.39,3.86,12,6.75,5.71%,12,6.75\n'); o.tq = [UT.T.rows.length, UT.T.ask.length];
    /* «Итого», которое со строками не сходится, молча не выбрасываем */
    await load('Канал;Менеджер;Сумма\nА;Х;10\nБ;Х;20\nИтого: кампании;Х;25\nВ;Х;30\n'); o.odd = [UT.T.rows.length, UT.T.ask.map(a => a.id).join()];
    /* фильтр из старого отчёта хранит код — находим его под новым словом */
    await load(RU); _utApply({ f: { [UT.T.dims.find(d => /Показ/.test(d.h)).key]: ['active'] } }); o.old = JSON.stringify(Object.values(UT.f || {}).map(x => [].concat(x)));
    /* тёзки: одно название, два номера — номер оставляем, но клиенту сам не уходит */
    await load('Day,Campaign ID,Campaign name,Amount spent (USD),Leads\n2026-12-01,11,A,5,1\n2026-12-01,22,A,6,2\n2026-12-02,11,A,5,1\n2026-12-02,22,A,6,2\n2026-12-02,33,B,6,2\n2026-12-03,33,B,6,2\n'); o.twin = UT.T.dims.map(d => d.h + ':' + !!_utWhyD(d));
    o.half = [_utHalfT('2026-12-01', '2026-12-30'), _utHalfT('2026-11-20', '2026-12-09')]; return o;
  });
  ok('цена покупки 8,84, заявки 2,5, переписки 0,56 — расход дней без результата учтён', R.cost.join('|') === '8,84 USD|2,5 USD|0,56 USD' && R.count.join() === '5,10,10', R);
  ok('с фильтром «Покупки» цена та же; в день без покупок цены нет, а не ноль', R.flt === '8,84 USD' && R.day === null, [R.flt, R.day]);
  ok('общая смесь «Результаты» заменена цифрами по целям, вопросов нет, про учтённые дни сказано', !R.gone.length && R.ask === 0 && /Дни без результата учтены: 2 строки/.test(R.note), R.note);
  ok('первыми стоят покупки, заявки, переписки, их цены и расход', R.first.join('|') === 'Покупки|Цена покупки|Заявки|Цена заявки|Переписки|Цена переписки|Расход' && R.tiles.join('|') === R.first.join('|'), [R.first, R.tiles]);
  ok('вместо кодов — слова, номер кампании не дублирует название', R.dims.join('|') === 'Кампания:А,Б,В|Показ кампании:Активна,Неактивна|Результат:Покупки,Заявки,Переписки' && !/fb_pixel|actions:|\bactive\b/.test(R.txt), R.dims);
  ok('клиенту сами включаются покупки и заявки, а их цена и расход — нет', R.cl.includes('Покупки=true') && R.cl.includes('Заявки=true') && R.cl.some(x => /^Цена покупки.*=false/.test(x)) && !R.cl.some(x => /ID/.test(x)), R.cl);
  ok('английская выгрузка: цель берётся у группы объявлений — 10 и 5', R.en.join('|') === '10 USD|5 USD|0', R.en);
  ok('кампания потратила 120 и ничего не принесла — спрашиваем цель, без ответа клиенту не отправить', R.q && /«Б».*какая цель/.test(R.q[0]) && /120 USD/.test(R.q[1]) && R.stop, R.q);
  ok('ответ «Заявки» — цена 70; «цели нет» — 10, а деньги видны отдельно', R.yes === '70 USD' && R.no[0] === '10 USD' && /Без результата/.test(R.no[1]), [R.yes, R.no]);
  ok('своё событие названо по-человечески; окупаемость считает и дни без продаж: 280 ÷ 70 = 4', /^Своё событие 456789/.test(R.own) && R.roas && R.roas.join() === 'ratio,4', [R.own, R.roas]);
  ok('обычная таблица считается по-старому: незаполненный день в цену не входит — 7,57', R.any === '7,57', R.any);
  ok('цена лида 8: дни показов без лидов учтены, строка без расхода и будущий план — нет', /Cost per lead=8\|/.test(R.cpl), R.cpl);
  ok('окупаемость 2: продажи без расхода её не завышают', /(^|\|)ROAS=2\|/.test(R.ro2), R.ro2);
  ok('«Cost per purchase» не делится на чужие результаты: цена покупки 15', /^Покупки=2\|Цена покупки=15 USD\|/.test(R.own2) && !/Cost per/.test(R.own2), R.own2);
  ok('округлённые номера не смешивают цели двух кампаний: 8 и 15', /Цена покупки=8 USD/.test(R.round) && /Цена заявки=15 USD/.test(R.round), R.round);
  ok('девять кампаний без цели: 7 вопросов, кнопка отправки ждёт, после ответов цена (30 + 855) ÷ 4 = 221,25', R.nine[0] === 7 && /^Ещё 3 кампании/.test(R.nine[1]) && /^Сначала ответьте: 7 вопросов$/.test(R.nine[2]) && R.nine[3] && !R.nine[4] && R.nine[5] === 'Отправить клиенту' && R.nine[6] === '221,25 USD', R.nine);
  ok('Google Ads: «Итого: кампании» и «Итого: аккаунт» убраны сразу, вопросов нет', R.gq.join() === '6,0,2', R.gq);
  ok('Google Ads: цена конверсии и окупаемость посчитаны из сумм, бюджет не сложен и стоит последним', R.goog === 'Конверсии=5|Стоимость/конв.=5,4 USD|Ценность конв./стоимость=6,5|Стоимость=27 USD|Ценность конв.=175,5 USD|Показы=4 500|Клики=90|CTR=2 %|Сред. цена клика=0,3 USD|Коэфф. конв.=5,6 %|Бюджет=18 USD' || R.goog === 'Конверсии=5|Стоимость/конв.=5,4|Ценность конв./стоимость=6,5|Стоимость=27|Ценность конв.=175,5|Показы=4 500|Клики=90|CTR=2 %|Сред. цена клика=0,3|Коэфф. конв.=5,6 %|Бюджет=18', R.goog);
  ok('Директ, CPL, CPA, CPC, план бюджета и таблицы из одной-четырёх строк: ' + R.fewn + ' случаев посчитаны вручную и сошлись', R.fewn === 11 && !R.few.length, R.few);
  ok('ROAS покупок делится на расход кампаний на покупки: 4,75, а не 1,9 — и когда ценности колонкой нет', /\|ROAS=4,75\|/.test(R.r1) && /\|ROAS=4,75\|/.test(R.r2) && R.rq === 0, [R.r1, R.r2, R.rq]);
  ok('одинаковые названия с разными номерами различимы, статус словами', R.rd.includes('ID объявления:Ролик · …11111,Ролик · …22222,Фото · …33333') && R.rd.includes('Показ объявления:Активна,Неактивна,В архиве'), R.rd);
  ok('карточки названы по-человечески, блока «Результат» с одной строкой нет, «стр.» нет', !R.rc.includes('Результат') && !/Название/.test(R.rc.join()) && !/\d стр\./.test(R.rt), R.rc);
  ok('TikTok: итог убран, цена конверсии 6,75, цена клика 0,39, CVR 5,7 %', R.tq.join() === '6,0' && /Цена конверсии=6,75 USD\|/.test(R.tt) && /Расход=81 USD\|/.test(R.tt) && /Цена перехода на сайт=0,39 USD/.test(R.tt) && /Конверсии к кликам=5,7 %/.test(R.tt) && /Cost per result=6,75 USD/.test(R.tt), [R.tt, R.tq]);
  ok('«Итого», которое не сходится со строками, — вопрос, а не молчаливое удаление', R.odd.join() === '4,tot', R.odd);
  ok('фильтр старого отчёта «active» найден как «Активна»', /Активна/.test(R.old), R.old);
  ok('номера клиенту сами не уходят', R.twin.some(x => x === 'Campaign ID:true'), R.twin);
  ok('стрелки подписаны: «16–30 дек к 1–15 дек»', R.half.join('|') === '16–30 дек к 1–15 дек|30 ноя – 9 дек к 20–29 ноя', R.half);
  ok('ошибок на странице нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────'); process.exit(fail ? 1 : 0);
})();
