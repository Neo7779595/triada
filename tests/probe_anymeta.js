/* probe_anymeta — выгрузка Meta, загруженная как обычный отчёт. Числа придуманы.
   Охраняет цену результата: в дни без результата Meta оставляет «Индикатор результата» пустым, и расход этих дней терялся —
   покупка выглядела на 36 % дешевле. Ещё: цель без единого результата спрашиваем, коды показываем словами, номера не
   дублируют названия, главное стоит первым, у стрелок подписано, что с чем сравнивается. */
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
    /* обычная таблица: расход есть, заявок в этот день нет. 70 / 7 = 10 */
    await load('Дата;Канал;Расход;Заявки;Цена заявки\n01.12.2026;А;10;1;10\n02.12.2026;А;20;2;10\n03.12.2026;А;12;;\n04.12.2026;А;8;2;4\n05.12.2026;Б;5;1;5\n06.12.2026;Б;5;;\n07.12.2026;Б;10;1;10\n'); o.any = v('Цена заявки');
    /* тёзки: одно название, два номера — номер оставляем, но клиенту сам не уходит */
    await load('Day,Campaign ID,Campaign name,Amount spent (USD),Leads\n2026-12-01,11,A,5,1\n2026-12-01,22,A,6,2\n2026-12-02,11,A,5,1\n2026-12-02,22,A,6,2\n2026-12-02,33,B,6,2\n2026-12-03,33,B,6,2\n'); o.twin = UT.T.dims.map(d => d.h + ':' + !!_utWhyD(d));
    o.half = [_utHalfT('2026-12-01', '2026-12-30'), _utHalfT('2026-11-20', '2026-12-09')]; return o;
  });
  ok('цена покупки 8,84, заявки 2,5, переписки 0,56 — расход дней без результата учтён', R.cost.join('|') === '8,84 USD|2,5 USD|0,56 USD' && R.count.join() === '5,10,10', R);
  ok('с фильтром «Покупки» цена та же; в день без покупок цены нет, а не ноль', R.flt === '8,84 USD' && R.day === null, [R.flt, R.day]);
  ok('общая смесь «Результаты» заменена цифрами по целям, вопросов нет, про учтённые дни сказано', !R.gone.length && R.ask === 0 && /Дни без результата учтены: 2 строки/.test(R.note), R.note);
  ok('первыми стоят покупки, заявки, переписки, их цены и расход', R.first.join('|') === 'Покупки|Цена покупки|Заявки|Цена заявки|Переписки|Цена переписки|Потраченная сумма (USD)' && R.tiles.join('|') === R.first.join('|'), [R.first, R.tiles]);
  ok('вместо кодов — слова, номер кампании не дублирует название', R.dims.join('|') === 'Название кампании:А,Б,В|Показ кампании:Активна,Не активна|Результат:Покупки,Заявки,Переписки' && !/fb_pixel|actions:|\bactive\b/.test(R.txt), R.dims);
  ok('клиенту сами включаются покупки и заявки, а их цена и расход — нет', R.cl.includes('Покупки=true') && R.cl.includes('Заявки=true') && R.cl.some(x => /^Цена покупки.*=false/.test(x)) && !R.cl.some(x => /ID/.test(x)), R.cl);
  ok('английская выгрузка: цель берётся у группы объявлений — 10 и 5', R.en.join('|') === '10 USD|5 USD|0', R.en);
  ok('кампания потратила 120 и ничего не принесла — спрашиваем цель, без ответа клиенту не отправить', R.q && /«Б».*какая цель/.test(R.q[0]) && /120 USD/.test(R.q[1]) && R.stop, R.q);
  ok('ответ «Заявки» — цена 70; «цели нет» — 10, а деньги видны отдельно', R.yes === '70 USD' && R.no[0] === '10 USD' && /Без результата/.test(R.no[1]), [R.yes, R.no]);
  ok('своё событие названо по-человечески; окупаемость считает и дни без продаж: 280 ÷ 70 = 4', /^Своё событие 456789/.test(R.own) && R.roas && R.roas.join() === 'ratio,4', [R.own, R.roas]);
  ok('в обычной таблице день с расходом и без заявок тоже входит в цену: 70 ÷ 7 = 10', R.any === '10', R.any);
  ok('номера клиенту сами не уходят', R.twin.some(x => x === 'Campaign ID:true'), R.twin);
  ok('стрелки подписаны: «16–30 дек к 1–15 дек»', R.half.join('|') === '16–30 дек к 1–15 дек|30 ноя – 9 дек к 20–29 ноя', R.half);
  ok('ошибок на странице нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────'); process.exit(fail ? 1 : 0);
})();
