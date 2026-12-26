/* probe_anyclient — отчёт клиенту из дашборда.
   Охраняет: клиенту уходит только отмеченное, скрытых цифр и строк таблицы в
   отчёте нет даже внутри данных; числа те же, что у агентства; у клиента он в
   общем разделе «Отчёты», на телефоне ничего не вылезает, на узбекском нет
   русских подписей; чужой код из файла не исполняется. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const CSV = 'Дата;Товар;Категория;Менеджер;Количество;Выручка, сум;Себестоимость, сум;Прибыль, сум\n'
  + '10.11.2026;Дрель <img src=x onerror=window.__x=1>;Инструменты;Стажёр;2;1 000 000;611 111;388 889\n12.11.2026;Лампа;Свет;Мираншах;10;500 000;222 222;277 778\n'
  + '03.12.2026;Дрель;Инструменты;Стажёр;4;2 000 000;1 222 222;777 778\n05.12.2026;Пила;Инструменты;Мираншах;3;900 000;444 444;455 556\n09.12.2026;Лампа;Свет;Стажёр;20;1 000 000;333 333;666 667\n';
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const R = await page.evaluate(async CSV => {
    const say = [], tg = []; window.toast = t => say.push(String(t)); window.tgNotify = async (p, e, d) => { tg.push([p, e, d.title]); return { ok: true }; }; window.ADS_ON = true; window.LIVE = false;
    const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = [];
    window.agIsOwner = () => me.role === 'agency_owner'; window.agCanEditProject = () => true; window.giEnsureStatus = async () => ({ status: 'inactive' }); window.tLoadProjectWork = null; window.tLoadProjectToday = null;
    const DB = { project_tables: [], project_table_reports: [] }; let broken = null;
    const from = t => { const q = { op: 'select', f: [] }, copy = x => JSON.parse(JSON.stringify(x)); const run = async () => {
      const T = DB[t]; if (!T) return { data: [], error: null }; if (broken && broken.t === t) return { data: null, error: broken.e };
      const hit = r => q.f.every(([k, v]) => r[k] === v);
      if (q.op === 'upsert') { if (!T.some(r => r.id === q.v.id)) T.push(copy(q.v)); return { data: null, error: null }; }
      if (q.op === 'insert') { if (T.some(r => r.table_id === q.v.table_id)) return { data: null, error: { code: '23505' } }; T.push(Object.assign({ id: 'r' + (T.length + 1), published_at: '2026-12-26T10:00:00Z' }, copy(q.v))); return { data: null, error: null }; }
      if (q.op === 'update') { const l = T.filter(hit); l.forEach(r => Object.assign(r, copy(q.v))); return { data: copy(l), error: null }; }
      if (q.op === 'delete') { const l = T.filter(hit); l.forEach(r => T.splice(T.indexOf(r), 1)); return { data: l, error: null }; }
      const l = copy(T.filter(hit)); return { data: q.one ? l[0] || null : l, error: null }; };
      const o = { select: () => o, order: () => o, limit: () => o, in: () => o, range: () => o, eq: (k, v) => (q.f.push([k, v]), o), maybeSingle: () => (q.one = 1, o), upsert: v => (q.op = 'upsert', q.v = v, o), insert: v => (q.op = 'insert', q.v = v, o),
        update: v => (q.op = 'update', q.v = v, o), delete: () => (q.op = 'delete', o), then: (a, z) => run().then(a, z) }; return o; };
    window.SB = { from }; PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', cl_hidden: [], _stages: [], _tasks: [], _appr: [], _reports: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS;
    pdTabCur = 'ads'; openProject(0); pdTab('ads');
    const o = {}, wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id), txt = id => $(id).innerText, RP = DB.project_table_reports, ck = t => { const l = [...document.querySelectorAll('.utp-c')].find(l => l.innerText.startsWith(t)); if (!l) throw new Error('нет галочки «' + t + '»: ' + say.slice(-2).join() + ' | ' + $('ut-b').innerText.slice(0, 300)); return l.querySelector('input'); };
    const load = async (t, n) => { utOpen(); await utFile(new File([t], n)); };
    // вопрос без ответа — не отправить
    await load('Филиал,Стоимость\nА,100\nБ,200\nА,300\nБ,500\n', 'q.csv'); utRep(); o.ask = [!!UT.rep, say.join()];
    await load(CSV, 'Продажи.csv'); o.askN = UT.T.ask.filter(q => !q.val).length; if (o.askN) { UT.T.ask.forEach(q => { if (!q.val) utAnswer(q.id, 'sum'); }); }
    utRep(); o.on = [...document.querySelectorAll('.utp-c')].map(l => l.innerText.split('\n')[0] + '=' + l.querySelector('input').checked); o.pre = txt('utr-box'); o.two = [...document.querySelectorAll('#ov-pd2 button')].filter(x => x.getClientRects().length && /Отправить клиенту/.test(x.innerText)).length;
    $('utp-t').value = 'Продажи за ноябрь и декабрь'; $('utp-t').oninput(); $('utp-n').value = 'Декабрь сильнее <b>вдвое</b>'; $('utp-n').oninput();
    utRepSend(); utRepSend(); await wait(80); o.sent = [RP.length, RP[0] && RP[0].project_id, RP[0] && RP[0].table_id === DB.project_tables[0].id, tg.length, tg[0] && tg[0].join('|')];
    const raw = JSON.stringify(RP[0].payload); o.leak = ['Себестоимость', 'Прибыль', 'Менеджер', 'Стажёр', 'Мираншах', '611', '388', '222 222', '2 833 332'].filter(x => raw.replace(/\u00a0|\u202f/g, ' ').includes(x)); o.raw = raw.length;
    const V = RP[0].payload.views; o.kpi = V.map(v => (v.p || 'всё') + ':' + v.kpi.join('/')).map(x => x.replace(/[\u00a0\u202f]/g, ' '));
    // правка: открыли прибыль, показали только «Свет», обновили тот же отчёт
    const d = UT.T.dims.find(x => x.h === 'Категория'); utFilter(d.i, 'Свет'); utRep(); o.btn = $('utp-go').textContent; ck('Прибыль').click(); await utRepSend(); await wait(60);
    o.upd = [RP.length, tg.length, RP[0].payload.sub, /Прибыль/.test(JSON.stringify(RP[0].payload)), JSON.stringify(RP[0].payload).includes('Инструменты'), DB.project_tables.length]; utReset();
    // закрыли, открыли сохранённое, отправляем снова: прошлый выбор на месте
    utRep(); ck('Количество').click(); $('utp-t').value = 'Своё имя'; $('utp-t').oninput(); $('utp-n').value = 'Мой текст'; $('utp-n').oninput(); await utRepSend(); await wait(40); pd2Close(); await utOpenSaved(DB.project_tables[0].id); utRep();
    o.mem = [ck('Количество').checked, ck('Себестоимость').checked, $('utp-t').value, $('utp-n').value, JSON.stringify(RP[0].payload).includes('Количество')];
    // коллега отправил раньше из своего окна — чужое не затираем
    DB.project_tables[0].updated_at = 'другое'; const was = JSON.stringify(RP[0]); say.length = 0; await utRepSend(); o.clash = [say.join(), JSON.stringify(RP[0]) === was]; utRepOff(); pd2Close(); await utOpenSaved(DB.project_tables[0].id);
    // фильтр по скрытой группе: имени в отчёте нет, пометка есть
    const mg = UT.T.dims.find(x => x.h === 'Менеджер'); utFilter(mg.i, 'Стажёр'); utRep(); const ps = utSnap(); o.part = [JSON.stringify(ps).includes('Стажёр'), JSON.stringify(ps).includes('Менеджер'), ps.part, /часть данных/.test(txt('utr-box')), /клиент не увидит/.test(txt('utp-w'))]; utRepOff(); utReset();
    // что включено само на разных таблицах
    const defs = async t => { await load(t, 'd.csv'); UT.T.ask.forEach(q => { if (!q.val) utAnswer(q.id, q.o[0][0]); }); utRep(); if (!UT.rep) return 'нет: ' + say.slice(-1); const r = [...document.querySelectorAll('.utp-c')].filter(l => l.querySelector('input').checked).map(l => l.innerText.split('\n')[0]).join('|'); utRepOff(); return r; };
    const money = ['Потрачено, $', 'ЗП', 'З/п', 'Бонусы', 'Агентское вознаграждение', 'Наша доля', 'Себест.', 'Fee', 'Budget', 'Salary', 'Tannarx', 'Oylik', 'Фойда', 'Непонятное', 'Стоимость заявок', 'Ставка за клик', 'Процент от выручки', '% с продаж', 'Выручка партнёра', 'Выручка (наша)', 'Revenue share', 'Net revenue', 'Оплата за лиды', 'Накрутка просмотров', 'Потери выручки', 'Savdo ulushi', 'Лид нархи'], ppl = ['Кто оплатил', 'Директор магазина', 'Channel owner', 'Статус оплаты', 'Продавец', 'Курьер', 'Блогер', 'Client', 'Xodim', 'Контрагент', 'Тел.'];
    o.money = []; for (const h of money) { const r = await defs('Город;Заявки;' + h + '\nА;5;100\nБ;6;200\nА;7;300\nБ;8;400\n'); if (r.includes(h) || !r.includes('Заявки') || !r.includes('Город')) o.money.push(h + ': ' + r); }
    o.ppl = []; for (const h of ppl) { const r = await defs(h + ';Заявки\nАлфа;5\nБета;6\nАлфа;7\nБета;8\n'); if (r.includes(h)) o.ppl.push(h + ': ' + r); }
    o.vals = [await defs('Месяц;Показатель;Значение\nНоябрь;Выручка;10000000\nНоябрь;Себестоимость;4500000\nНоябрь;Прибыль;6500000\nДекабрь;Выручка;10000000\nДекабрь;Себестоимость;4500000\nДекабрь;Прибыль;6500000\n'), await defs('Дата;Комментарий;Заявки\n01.12.2026;должен 5 млн, не говорить клиенту;5\n02.12.2026;ок;6\n03.12.2026;перезвонить;7\n')];
    const safe = ['Выручка, сум', 'Сумма со скидкой, р.', 'Количество заказов', 'Средний чек', 'Охват', 'ERR (от охвата)', 'Регистрации', 'Публикации', 'Вовлечённость', 'Clicks', 'Orders', 'Qamrov', 'Ko‘rishlar', 'Аризалар'], sd = ['Платформа', 'Услуга', 'Country', 'Shahar', 'Шаҳар', 'Способ оплаты', 'День недели'];
    o.safe = []; for (const h of safe) { const r = await defs('Город;' + h + '\nА;5\nБ;6\nА;7\nБ;8\n'); if (!r.includes(h)) o.safe.push(h + ': ' + r); } for (const h of sd) { const r = await defs(h + ';Заявки\nАлфа;5\nБета;6\nАлфа;7\nБета;8\n'); if (!r.includes(h)) o.safe.push(h + ': ' + r); }
    o.pv = []; for (const [a, b] of [['Менеджер Мираншах', 'Блогер Нур-Ислам'], ['+998 90 123 45 67', '+998 90 765 43 21'], ['Стажёр Первый', 'Стажёр Второй'], ['Должник', 'Активный']]) { const r = await defs('Источник;Заявки\n' + a + ';5\n' + b + ';6\n' + a + ';7\n' + b + ';8\n'); if (/Источник/.test(r)) o.pv.push(a); }
    // вторая таблица в файле не стирает выбор первой
    await load('Товар;Заявки;Охват\nА;1;10\nБ;2;20\nВ;3;30\n\nГород;Клики\nА;5\nБ;6\nВ;7\n', 'two.csv'); utRep(); ck('Охват').click(); $('utp-n').value = 'помню'; $('utp-n').oninput(); await utRepSend(); await wait(30); const tid = UT.id, rn = RP.length; utTable(1); utTable(0); await utSave(); await wait(20); pd2Close(); await utOpenSaved(tid); utRep(); o.mem2 = [ck('Охват').checked, ck('Заявки').checked, $('utp-n').value, UT.groups.length]; utRepOff(); RP.pop(); DB.project_tables.pop();
    // смешанный показатель: в месяце одна группа; группа снята — показателя нет
    await load('Дата;Канал;Тип;Продажи, шт\n01.11.2026;А;Продажа;300\n02.11.2026;Б;Продажа;100\n01.12.2026;А;Продажа;500\n02.12.2026;Б;Возврат;50\n', 'm.csv'); utRep(); if (!ck('Тип').checked) ck('Тип').click(); if (!ck('Продажи').checked) ck('Продажи').click(); let s = utSnap(); const nov = s.views.find(v => v.p === '2026-11'); o.lock = [nov.kpi[0], JSON.stringify(nov.gr[0].map(g => g.it.map(x => x.slice(0, 2)))).replace(/[\u00a0\u202f]/g, ' ')]; ck('Тип').click(); s = utSnap(); o.lock.push(s.m.length, /пока не отмечена группа/.test(txt('utp-w')), $('utp-go').disabled); utRepOff();
    // без группы, без даты, больше года
    let y = 'Дата;Канал;Заявки\n'; for (let i = 0; i < 14; i++) y += '05.' + ('0' + (i % 12 + 1)).slice(-2) + '.' + (2025 + Math.floor(i / 12)) + ';' + (i % 3 ? 'Сайт' : i ? '' : 'Бот') + ';' + (10 + i) + '\n'; y += ';Бот;7\n'; await load(y, 'y.csv'); UT.T.ask.forEach(q => { if (!q.val) utAnswer(q.id, q.id === 'tot' ? 'row' : q.o[q.o.length - 1][0]); }); utRep(); s = utSnap(); o.rest = [s.views.length, s.nd, s.cut, s.views[0].kpi[0], (s.views[0].gr[0][0] || {}).no, /Без значения/.test(txt('utr-box')), /без даты/.test(txt('utr-box')), /последних двенадцати/.test(txt('utr-box')), /по месяцам|по неделям/i.test(txt('utr-box'))]; utRepOff();
    pd2Close(); await utOpenSaved(DB.project_tables[0].id);
    // ничего не выбрано; пустое название
    utRep(); [...document.querySelectorAll('.utp-c input[data-g=m]')].forEach(i => i.checked && i.click()); o.none = [$('utp-go').disabled, txt('utr-box')]; utRepOff(); utRep(); $('utp-t').value = ' '; $('utp-t').oninput(); o.noTitle = $('utp-go').disabled; utRepOff(); o.back = !!document.querySelector('.ut-tiles');
    // список у агентства, взгляд клиента, убрать
    pd2Close(); await utList(PROJECTS[0]); o.list = document.querySelector('.ut-list').innerText; await utRepPeek(RP[0].id); o.peek = txt('ov-pd2').includes('Своё имя'); pd2Close(); utRepBackAsk(RP[0].id); o.backAsk = /Убрать отчёт у клиента/.test(txt('ov-pd2')) && RP.length === 1; await utRepBack(RP[0].id); await wait(30); o.gone = [RP.length, DB.project_tables.length, /у клиента с/.test(document.querySelector('.ut-list').innerText)];
    // файл не сходится сам с собой — нужна отметка
    await load('Товар;Сумма\nА;100\nБ;200\nВ;300\nГ;400\nИтого;750\n', 'bad.csv'); utRep(); ck('Сумма').click(); o.doubt = [$('utp-go').disabled]; ck('Я сверил').click(); o.doubt.push($('utp-go').disabled); utRepOff();
    // скрытый раздел, нет клиента
    PROJECTS[0].cl_hidden = ['reports']; PROJECTS[0].client_id = null; utRep(); { const n = tg.length; ck('Я сверил').click(); if (!ck('Сумма').checked) ck('Сумма').click(); say.length = 0; await utRepSend(); await wait(30); o.quiet = [tg.length === n, say.join()]; RP.length = 0; utRep(); } o.warn = txt('ut-b').includes('скрыт от клиента') && txt('ut-b').includes('нет клиента с доступом'); utRepOff();
    // таблицы ещё нет, сеть упала
    say.length = 0; broken = { t: 'project_table_reports', e: { code: 'PGRST205', message: 'x' } }; utRep(); ck('Я сверил').click(); await utRepSend(); o.off = say.join(); say.length = 0; broken.e = { code: '', message: 'Failed to fetch' }; await utRepSend(); o.net = [say.join(), !!UT.rep, $('utp-go').disabled, RP.length]; broken = null;
    // только смотрит
    me.role = 'member'; me.permissions = { projects: { view: true, edit: false } }; utRepOff(); say.length = 0; utRep(); o.deny = [!!UT.rep, say.join(), $('ut-send').hidden];
    o.x = window.__x === undefined; return o;
  }, CSV);
  ok('пока есть вопрос без ответа, отчёт не готовится', R.ask[0] === false && /Сначала ответьте/.test(R.ask[1]), R.ask);
  const on = k => R.on.find(x => x.startsWith(k));
  ok('деньги агентства и имена людей по умолчанию выключены, остальное включено', /false$/.test(on('Себестоимость')) && /false$/.test(on('Прибыль')) && /false$/.test(on('Менеджер')) && /true$/.test(on('Выручка')) && /true$/.test(on('Количество')) && /true$/.test(on('Категория')), R.on);
  ok('кнопка «Отправить клиенту» на экране одна', R.two === 1, R.two);
  ok('в предпросмотре скрытого тоже нет', !/Себестоимость|Прибыль|Стажёр/.test(R.pre) && /Выручка/.test(R.pre), R.pre.slice(0, 200));
  ok('двойное нажатие отправляет один отчёт, в свой проект, с одним сообщением в Telegram', R.sent.join() === '1,p1,true,1,p1|report_published|Продажи за ноябрь и декабрь', R.sent);
  ok('скрытых цифр, имён и строк нет даже внутри данных отчёта', R.leak.length === 0, R.leak);
  ok('числа верные: всего 5 400 000 и 39 штук, по месяцам отдельно', R.kpi.length === 3 && /^всё:.*5 400 000/.test(R.kpi[0]) && /39/.test(R.kpi[0]) && /^2026-11:.*1 500 000/.test(R.kpi[1]) && /^2026-12:.*3 900 000/.test(R.kpi[2]), R.kpi);
  ok('повторная отправка обновляет тот же отчёт: фильтр виден, чужая категория ушла, второго сообщения нет', R.btn === 'Обновить отчёт у клиента' && R.upd[0] === 1 && R.upd[1] === 1 && R.upd[2] === 'Категория: Свет' && R.upd[3] && !R.upd[4] && R.upd[5] === 1, [R.btn, R.upd]);
  ok('повторная отправка помнит прошлый выбор, название и комментарий', R.mem.join('|') === 'false|false|Своё имя|Мой текст|false', R.mem);
  ok('коллега успел раньше — его отчёт не затираем, а говорим', /в другом окне/.test(R.clash[0]) && R.clash[1], R.clash);
  ok('фильтр по скрытой группе: имени нет, есть пометка «Показана часть данных»', !R.part[0] && !R.part[1] && R.part[2] === 1 && R.part[3] && R.part[4], R.part);
  ok('обычные цифры и группы включаются сами, в том числе на узбекском', R.safe.length === 0, R.safe);
  ok('имена, телефоны и «должник» внутри «Источника» сами не уходят', R.pv.length === 0, R.pv);
  ok('вторая таблица файла не стирает выбор первой', R.mem2.join('|') === 'false|true|помню|2', R.mem2);
  ok('27 видов внутренних цифр сами не включаются, заявки и город включаются', R.money.length === 0, R.money);
  ok('11 видов имён и служебных групп сами не включаются', R.ppl.length === 0, R.ppl);
  ok('статьи «Прибыль» внутри колонки и служебный комментарий сами не уходят', !/Показатель|Значение/.test(R.vals[0]) && !/Самые заметные/.test(R.vals[1]) && /Заявки/.test(R.vals[1]), R.vals);
  ok('продажи с возвратами: месяц с одной группой показан, без группы показатель не уходит', R.lock[0] === null && /Продажа","400/.test(R.lock[1]) && R.lock[2] === 0 && R.lock[3] && R.lock[4], R.lock);
  ok('пустая группа, строки без даты и старые месяцы не пропадают молча', R.rest[0] === 13 && R.rest[1] === 1 && R.rest[2] === 1 && R.rest[3] === '238' && R.rest[4] && R.rest.slice(5).every(Boolean), R.rest);
  ok('раздел скрыт или клиента нет — сообщение в Telegram не уходит', R.quiet[0] && /когда получит доступ/.test(R.quiet[1]), R.quiet);
  ok('без цифр или названия отправить нельзя, «Назад» возвращает дашборд', R.none[0] && /хотя бы одну/.test(R.none[1]) && R.noTitle && R.back, [R.none, R.noTitle, R.back]);
  ok('в списке видно, что отчёт у клиента; можно посмотреть его глазами', /У клиента с 26 декабря/.test(R.list) && R.peek, R.list);
  ok('убирается после вопроса, дашборд остаётся', R.backAsk && R.gone[0] === 0 && R.gone[1] >= 1 && R.gone[2] === false, [R.backAsk, R.gone]);
  ok('итог файла не сходится — отправка только после отметки «сверил»', R.doubt[0] === true && R.doubt[1] === false, R.doubt);
  ok('предупреждает, если раздел скрыт или клиента ещё нет', R.warn === true);
  ok('таблицы в базе ещё нет или связь пропала — отчёт на месте, причина названа', R.off === 'Отправка клиенту ещё не включена' && /Проверьте интернет/.test(R.net[0]) && R.net[1] && !R.net[2] && R.net[3] === 0, [R.off, R.net]);
  ok('кто может только смотреть — не отправляет', R.deny[0] === false && /Нет права/.test(R.deny[1]) && R.deny[2], R.deny);

  // ── кабинет клиента ──
  const mob = fs.readFileSync(path.join(__dirname, 'probe_clmob.js'), 'utf8'), prs = fs.readFileSync(path.join(__dirname, 'probe_prs.js'), 'utf8');
  const FAKE_SRC = prs.slice(prs.indexOf('const FAKE = (seed) => {') + 'const FAKE = '.length, prs.indexOf('\n};\n\nconst AGENCY') + 2);
  const SETUP = '(' + mob.slice(mob.indexOf('const SETUP = ') + 'const SETUP = '.length, mob.indexOf('\n};\n/* Что не так с видом') + 2) + ')';
  const PAY = await page.evaluate(async CSV => { tMe().role = 'agency_owner'; utOpen(); await utFile(new File([CSV], 'a.csv')); UT.T.ask.forEach(q => { if (!q.val) utAnswer(q.id, 'sum'); }); utRep(); UT.rep.note = 'Декабрь сильнее <b>вдвое</b>'; return utSnap(); }, CSV);
  const look = async (w, h, uz) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800 }); p.on('pageerror', e => errs.push(w + ': ' + e));
    if (uz) await p.addInitScript(() => localStorage.setItem('triada-cl-lang', 'uz')); else await p.addInitScript(() => localStorage.setItem('triada-cl-lang', 'ru'));
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000);
    await p.evaluate(({ S, FAKE_SRC }) => { eval(S)({ FAKE_SRC, b64: '' }); }, { S: SETUP, FAKE_SRC }); await p.waitForTimeout(500);
    const r = await p.evaluate(async PAY => { const o = {}, wait = ms => new Promise(r => setTimeout(r, ms));
      window.CLP.tableReports = [{ id: 't1', title: 'Продажи за декабрь <i>', published_at: new Date().toISOString(), payload: PAY }]; window.CL_FX = 0;
      renderClShell(); clNav('overview'); await wait(500); o.cuth = [...document.querySelectorAll('#content-cl .utr-s')].filter(e => { const p = e.parentElement, q = e.getBoundingClientRect(); return p.scrollWidth > p.clientWidth + 1 && getComputedStyle(p).overflow !== 'visible' || q.right > innerWidth; }).map(e => e.innerText); o.home = document.getElementById('content-cl').innerText;
      clNav('reports'); await wait(500); o.list = document.getElementById('content-cl').innerText; o.cutc = [...document.querySelectorAll('#content-cl .crep .utr-s')].filter(e => { const p = e.parentElement.getBoundingClientRect(), q = e.getBoundingClientRect(); return q.right > p.right + 1 || q.right > innerWidth || e.getClientRects().length > 1; }).map(e => e.innerText); o.cards = document.querySelectorAll('#content-cl .crep').length; o.first = (document.querySelector('#content-cl .crep-t') || {}).innerText;
      clOpenReport('t1'); await wait(500); const ov = document.getElementById('ov-pd2'), W = innerWidth; o.text = ov.innerText; o.html = [ov.querySelectorAll('#utr-box img,#utr-box p b:not(.ur-top b),#utr-ttl i').length, window.__x];
      o.wide = [...ov.querySelectorAll('*')].filter(e => { const q = e.getBoundingClientRect(); return q.width && !e.closest('.utr-per') && (q.right > W + 1 || q.left < -1); }).map(e => e.className).slice(0, 4); o.sw = document.documentElement.scrollWidth <= W;
      o.small = [...ov.querySelectorAll('button')].filter(e => { const q = e.getBoundingClientRect(); return q.height && q.height < 40; }).map(e => e.innerText);
      /* Число не рвётся посередине строки. */
      o.cutnum = [...ov.querySelectorAll('.utr-n')].filter(e => e.getClientRects().length > 1).map(e => e.innerText);
      o.lap = [...ov.querySelectorAll('.utr-t')].filter(e => { const n = e.querySelector('.utr-n'); return n && n.getBoundingClientRect().right > e.getBoundingClientRect().right - 4; }).length;
      const per = ov.querySelectorAll('.utr-per button'); o.per = [...per].map(x => x.innerText); per[per.length - 1].click(); await wait(900); o.dec = ov.innerText.replace(/[\u00a0\u202f]/g, ' ').includes('3 900 000') && !ov.innerText.replace(/[\u00a0\u202f]/g, ' ').includes('5 400 000');
      const R = /[А-Яа-яЁё]/, left = new Set(); [ov, ...ov.querySelectorAll('*')].forEach(e => { if (e.closest('[data-nt]')) return; e.childNodes.forEach(n => n.nodeType === 3 && R.test(n.data) && left.add(n.data.trim())); }); o.left = [...left];
      pd2Close(); return o; }, PAY);
    r.bad = await p.evaluate(() => { const o = []; for (const x of [null, {}, { m: 1, views: 2 }, { m: [null], views: [null] }, { m: [{ t: {} }], views: [{ kpi: 'x', ch: [{ b: [null, [1, 2, '"><img src=x onerror=window.__x=2>']] }], gr: [[{ it: [null, ['<img src=x onerror=window.__x=2>', 1, 'abc']] }]], best: 5 }] }]) { try { utrOpen('x', '', x); o.push(document.getElementById('utr-box').innerText.length > 3); } catch (e) { o.push(String(e)); } } pd2Close(); return [o.every(x => x === true), window.__x, o]; });
    await p.close(); return r;
  };
  const D = await look(1440, 950), M = await look(390, 844), U = await look(390, 844, 1);
  ok('у клиента отчёт в общем разделе «Отчёты», первым как самый свежий, и на главной', D.cards === 3 && /Продажи за декабрь <i>/.test(D.first) && /Продажи за декабрь/.test(D.home), [D.cards, D.first]);
  ok('открывается целиком: комментарий, цифры, график, группы', /Декабрь сильнее <b>вдвое<\/b>/.test(D.text) && /Категория/.test(D.text) && /Самые заметные/.test(D.text) && !/Себестоимость|Менеджер/.test(D.text), D.text.slice(0, 300));
  ok('переключение на декабрь меняет цифры', D.per.length === 3 && D.dec && M.dec, D.per);
  ok('код из файла и названия не исполняется', D.html[0] === 0 && D.html[1] === undefined && M.html[1] === undefined, D.html);
  ok('на телефоне 390 ничего не вылезает, кнопки под палец', !M.wide.length && M.sw && !M.small.length, [M.wide, M.small]);
  const BIG = JSON.parse(JSON.stringify(PAY)); BIG.views.forEach(v => { v.kpi = v.kpi.map(() => '137\u00a0038\u00a0281\u00a0700 сум'); }); const keep = JSON.stringify(PAY); Object.assign(PAY, BIG); const B3 = await look(320, 640); Object.assign(PAY, JSON.parse(keep));
  ok('сотни миллиардов на экране 320 не рвутся и не вылезают', !B3.cutnum.length && !B3.wide.length && B3.sw && !B3.lap && !B3.cutc.length && !B3.cuth.length, [B3.cutnum, B3.wide, B3.lap, B3.cutc, B3.cuth]);
  const lap = []; for (const v of ['1\u00a0234\u00a0567\u00a0890', '12\u00a0345\u00a0678 сум', '1\u00a0234\u00a0567,89 $', '1\u00a0234\u00a0567']) for (const w of [320, 390]) { PAY.views.forEach(x => { x.kpi = x.kpi.map(() => v); }); const r = await look(w, 700); if (r.lap || r.wide.length || r.cutc.length || r.cuth.length) lap.push([w, v, r.lap, r.cutc, r.cuth]); } Object.assign(PAY, JSON.parse(keep));
  ok('суммы на телефоне не налезают друг на друга и не обрезаны ни в отчёте, ни в карточках', !lap.length, lap);
  ok('на узбекском в отчёте нет русских подписей', U.left.length === 0, U.left);
  ok('испорченные данные отчёта не роняют кабинет', D.bad[0] && D.bad[1] === undefined, D.bad);
  const bad = errs.filter(x => /SyntaxError|is not defined|Cannot read|Cannot set|is not a function/.test(x));
  ok('нет ошибок исполнения', bad.length === 0 && R.x, bad.slice(0, 3));
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ✗ проба рухнула → ' + String(e).slice(0, 700)); process.exit(1); });
