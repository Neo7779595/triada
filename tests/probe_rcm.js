/* probe_rcm — сравнение двух отчётов, поиск и месяц в «Отчётах» клиента.

   Что охраняет:
   — окно ничего не пересчитывает: стоят цифры самих отчётов, разница сходится с посчитанной на бумаге;
   — сравнивается только сравнимое: один вид отчёта, одно имя показателя, одни единицы;
   — дешевле — хорошо, дороже — плохо; расход не красим;
   — поиск и месяц отбирают и отчёты платформы, и PDF; ничего не нашлось — можно вернуть всё;
   — названия из базы — только текст; в проекте кнопка есть, когда есть что сравнить. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const prs = fs.readFileSync(path.join(__dirname, 'probe_prs.js'), 'utf8'), mob = fs.readFileSync(path.join(__dirname, 'probe_clmob.js'), 'utf8'), ads = fs.readFileSync(path.join(__dirname, 'probe_adstab.js'), 'utf8');
const FAKE_SRC = prs.slice(prs.indexOf('const FAKE = (seed) => {') + 'const FAKE = '.length, prs.indexOf('\n};\n\nconst AGENCY') + 2);
const SETUP = '(' + mob.slice(mob.indexOf('const SETUP = ') + 'const SETUP = '.length, mob.indexOf('\n};\n/* Что не так с видом') + 2) + ')';
const ADS = ads.slice(ads.indexOf('page.evaluate(() => {\n    window.__say') + 'page.evaluate('.length, ads.indexOf('\n  });\n  const vis = ()') + 4);
const SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });

const SEED = () => {
  const smm = (id, t, at, m) => ({ id, kind: 'SMM', title: t, published_at: at, payload: { metrics: m } });
  CLP.reports = [
    smm('s1', 'Отчёт за декабрь', '2026-12-27T07:00:00Z', { total_reach: 1134533, total_views: 2480116, er: 10.56, followers: 14583, content_total: 95 }),
    smm('s2', 'Отчёт за ноябрь', '2026-11-28T07:00:00Z', { total_reach: 962180, total_views: 2611904, er: 8.9, followers: 11204, content_total: 88, subscribers_current: 5000 })];
  const tab = (id, t, at, L, x) => ({ id, title: t, published_at: at, payload: { v: 1, m: L.map(q => ({ t: q[0] })), views: [{ p: '', kpi: L.map(q => q[1]) }], x } });
  CLP.tableReports = [
    tab('t1', 'Реклама <img src=x onerror="window.__x=1">', '2026-12-20T07:00:00Z', [['Покупки', '210'], ['Цена покупки', '8,84 USD'], ['Расход', '1 856 USD'], ['Выручка', '900 USD'], ['Клики', '0'], ['Заявки', '5']]),
    tab('t2', 'Реклама, ноябрь', '2026-11-20T07:00:00Z', [['Покупки', '52'], ['Цена покупки', '9,4 USD'], ['Расход', '1 600 USD'], ['Выручка', '900 сум'], ['Клики', '40'], ['Заявки', '0']]),
    tab('t3', 'Посещаемость', '2026-10-05T07:00:00Z', [['Гости', '300']])];
  clNav('reports');
};
const ROWS = () => [...document.querySelectorAll('.rcm-r')].map(e => [e.querySelector('b').textContent, ...[...e.querySelectorAll('small span')].map(x => x.textContent), e.querySelector('em').textContent, e.querySelector('em').className].join(' | ').replace(/[\u00a0\u202f]/g, ' '));
const BR = () => ({ h: document.querySelector('.rcm-m h3').textContent.replace(/[\u00a0\u202f]/g, ' '), k: [...document.querySelectorAll('.rcm-k')].map(e => e.querySelector(':scope>span').textContent + ' ' + e.querySelector('strong').textContent.replace(/[\u00a0\u202f]/g, ' ') + ' ' + e.className.replace('rcm-k ', '')) });
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async o => { const c = await b.newContext({ timezoneId: 'Asia/Tashkent', ...o }), p = await c.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '' })); await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000); return p; };
  const p = await open({ viewport: { width: 1440, height: 900 } }), wait = ms => p.waitForTimeout(ms);
  await p.evaluate(([s, a]) => { eval(s)(a); }, [SETUP, { FAKE_SRC, b64: '' }]); await wait(300); await p.evaluate(SEED); await wait(700);

  console.log('[A] числа');
  const N = await p.evaluate(() => [rcmNum('8,84 USD'), rcmNum('1 134 533'), rcmNum('+14 583'), rcmNum('−5,5 %'), rcmNum('10,56%'), rcmNum('—'), rcmNum('12–15'), rcmNum('нет')]);
  ok('число, единица и знаки после запятой читаются из показанного', JSON.stringify(N) === JSON.stringify([{ n: 8.84, u: 'USD', d: 2 }, { n: 1134533, u: '', d: 0 }, { n: 14583, u: '', d: 0 }, { n: -5.5, u: '%', d: 1 }, { n: 10.56, u: '%', d: 2 }, null, null, null]), N);

  console.log('[B] окно у клиента');
  await p.click('.clr-bar .rcm-go'); await wait(500); if (SHOT) await p.screenshot({ path: SHOT + '/win.png' });
  const A = await p.evaluate(ROWS);
  /* 1 134 533 ÷ 962 180 = 1,17913; 2 480 116 ÷ 2 611 904 = 0,94954; 10,56 − 8,9 = 1,66; 14 583 ÷ 11 204 = 1,30159; 95 ÷ 88 = 1,07955 */
  ok('открылись два последних отчёта одного вида, разница сходится', A.join('\n') === ['Охват | 1 134 533 | 962 180 | +17,9% | up', 'Просмотры | 2 480 116 | 2 611 904 | −5% | dn', 'Вовлечённость | 10,56% | 8,9% | +1,66 п.п. | up', 'Новые подписчики | +14 583 | +11 204 | +30,2% | up', 'Публикации | 95 | 88 | +8% | up'].join('\n'), A);
  ok('показатель, который есть только в одном, назван и не сравнивается', await p.evaluate(() => /Есть только в одном отчёте: Подписчики/.test(document.querySelector('.rcm-l p').textContent)));
  ok('во втором списке — только отчёты того же вида', await p.evaluate(() => [...document.querySelector('.rcm-p.b select').options].map(o => o.value).join()) === 's2');
  /* IG-отчёт: по группам цифр нет — два столбца и ответ словами. 1 134 533 − 962 180 = 172 353 */
  const I = await p.evaluate(BR); ok('IG-отчёт: два столбца, слева прошлый, справа новый', I.h === 'Охват: стало на 172 353 больше' && I.k.join() === 'Отчёт за ноябрь 962 180 b,Отчёт за декабрь 1 134 533 a', I);
  ok('названия на кнопках полные, дата под ними; в списке — с датой', await p.evaluate(() => { const b = document.querySelector('.rcm-p.a .ddx-lbl'), o = document.querySelector('.rcm-p.a option'); return b.textContent === 'Отчёт за декабрь' && b.scrollWidth <= b.clientWidth && o.textContent === 'Отчёт за декабрь · 27 дек 2026' && document.querySelector('.rcm-p.a small').textContent === '27 дек 2026'; }));
  ok('окно и список показателей помещаются без прокрутки, числа не обрезаны', await p.evaluate(() => { const w = document.querySelector('.rcm').getBoundingClientRect(), l = document.querySelector('.rcm-l'); return w.bottom <= innerHeight && l.scrollHeight <= l.clientHeight + 1 && [...document.querySelectorAll('.rcm-k strong')].every(e => { const r = e.getBoundingClientRect(); return r.top >= document.querySelector('.rcm-m h3').getBoundingClientRect().bottom - 1 && r.right < document.querySelector('.rcm-l').getBoundingClientRect().left; }); }));
  await p.evaluate(() => rcmPick('a', 't1')); await wait(100); const T = await p.evaluate(ROWS);
  /* 210 ÷ 52 = 4,038 → +304%; 8,84 − 9,4 = −0,56, это −5,96% ± 0,11 → −6%; 1 856 ÷ 1 600 = 1,16; доллары с сумами не сравниваем; 5 к нулю — без процента */
  ok('таблицы: дешевле — хорошо, расход без цвета, доллары с сумами не сравниваются, к нулю процента нет', T.join('\n') === ['Покупки | 210 | 52 | +304% | up', 'Цена покупки | 8,84 USD | 9,4 USD | −6% | up', 'Расход | 1 856 USD | 1 600 USD | +16% | eq', 'Клики | 0 | 40 | −100% | dn', 'Заявки | 5 | 0 | +5 | up'].join('\n'), T);
  ok('отчёт без общих показателей в списках не предлагается', await p.evaluate(() => ![...document.querySelectorAll('.rcm-p select option')].some(o => o.value === 't3')));
  ok('нажали на показатель — главный экран перестроился', await p.evaluate(() => { const a = document.querySelector('.rcm-m h3').textContent; document.querySelectorAll('.rcm-r')[1].click(); return /^Покупки/.test(a) && document.querySelector('.rcm-m h3').textContent === 'Цена покупки: стало на 0,56 USD меньше' && document.querySelector('.rcm-m h3 b').className === 'up' && document.querySelectorAll('.rcm-r')[1].getAttribute('aria-pressed') === 'true'; }), await p.evaluate(() => document.querySelector('.rcm-m h3').textContent));
  /* мост: было 100 = А 60 + Б 40; стало 130 = А 80 + В 30 + прочее 20. А +20, Б −40, В +30 → это +10, остальное +20 */
  ok('ступени сходятся с итогом: чего не видно в списках — в «Остальных»', JSON.stringify(await p.evaluate(() => { const I = (v, l, all) => Object.assign(rcmItem('Покупки', v), { sum: true, gr: rcmGroups([{ h: 'Кампания', l, all }]) }), y = I('100', [['А', '60'], ['Б', '40']], true), x = I('130', [['А', '80'], ['В', '30']], false), z = I('110', [['А', '80'], ['В', '30']], true); return [rcmSteps(x, y), rcmSteps(z, y), rcmSteps(Object.assign({}, x, { sum: false }), y)].map(L => L && L.map(s => s.t + s.d).join()); })) === JSON.stringify(['В30,Остальные20,А20,Б-40'].map(() => 'В30,А20,Остальные-20').concat(['В30,А20,Б-40', null])), await p.evaluate(() => 1));
  ok('поменяли первый на бывший второй — пара переворачивается', await p.evaluate(() => { rcmPick('a', 't2'); return RCM.a === 't2' && RCM.b === 't1'; }));
  ok('название из базы — только текст', await p.evaluate(() => !window.__x && !document.querySelector('.rcm img')));
  ok('точные числа отчёта важнее округлённых', await p.evaluate(() => { const x = rcmItem('Цена', '0,1 USD', 0.1049), y = rcmItem('Цена', '0,1 USD', 0.0951), z = rcmItem('Цена', '0,2 USD', 0.21); return rcmDiff(x, y).a === 'без изменений' && rcmDiff(z, y).a === '+121%' && rcmDiff(rcmItem('Цена', '0,2 USD'), rcmItem('Цена', '0,1 USD')).a === '+0,1 USD'; }));
  await p.keyboard.press('Escape'); await wait(500); ok('Esc закрывает окно', await p.evaluate(() => !document.querySelector('#ov-pd2.on .rcm')));

  console.log('[C] поиск и месяц');
  const list = () => p.evaluate(() => [...document.querySelectorAll('#content-cl .crep .crep-t')].map(e => e.textContent));
  ok('без отбора видны все пять', (await list()).length === 5, await list());
  await p.click('#clr-q'); await p.keyboard.type('отчет', { delay: 15 }); await wait(200);
  ok('поиск по названию, «ё» и «е» равны, курсор остаётся в поле', (await list()).join() === 'Отчёт за декабрь,Отчёт за ноябрь' && await p.evaluate(() => document.activeElement.id === 'clr-q' && document.activeElement.value === 'отчет'), await list());
  await p.evaluate(() => renderClReports()); ok('раздел обновился сам — набранное и курсор на месте', await p.evaluate(() => document.activeElement.id === 'clr-q' && document.activeElement.selectionStart === 5));
  ok('месяцы — только те, за которые есть отчёты, свежий сверху', await p.evaluate(() => [...document.querySelector('.clr-bar select').options].map(o => o.value).join()) === ',2026-12,2026-11,2026-10');
  await p.evaluate(() => { CLR.m = '2026-11'; clrPaint(); }); ok('месяц и поиск вместе', (await list()).join() === 'Отчёт за ноябрь', await list());
  ok('последний отчёт месяца убрали — список не пустой, фильтр снят', await p.evaluate(() => { CLR.q = ''; CLR.m = '2020-01'; clrPaint(); const r = CLR.m === '' && !document.querySelector('.clr-no'); CLR.m = '2026-11'; return r; }));
  await p.evaluate(() => { CLR.q = 'нет такого'; clrPaint(); }); ok('ничего не нашлось — так и сказано', await p.evaluate(() => /Ничего не нашлось/.test(document.querySelector('.clr-no').textContent)));
  await p.click('.clr-no button'); await wait(150); ok('«Показать все» возвращает список и чистит поле', (await list()).length === 5 && await p.evaluate(() => document.getElementById('clr-q').value === ''));
  ok('отбор меняет список сразу: цифры карточек не набегают заново', await p.evaluate(async () => { CLR.m = '2026-12'; clrPaint(); const o = []; for (let i = 0; i < 4; i++) { await new Promise(r => setTimeout(r, 60)); o.push(document.querySelector('.crep .v').textContent.replace(/\s/g, '')); } CLR.m = ''; clrPaint(); return o.every(x => x === '1134533') ? true : o; }) === true);
  if (SHOT) await p.screenshot({ path: SHOT + '/client.png' });
  await p.evaluate(() => { CLP.views = Object.assign({}, CLP.views, { smm: 'both' }); CLP.presentations = [{ id: 'd1', section: 'smm', title: 'Итоги осени', period: '2026-09-01', storage_path: 'x' }]; CLR.m = '2026-09'; PRS_VIEW.clSmm[prsClPid()] = 'pdf'; renderClReports(); }); await wait(150);
  ok('PDF отбираются тем же месяцем; в отчётах платформы за него пусто', (await list()).join() === 'Итоги осени' && await p.evaluate(() => { prsClSmmTab('report'); return !!document.querySelector('.clr-no'); }), await list());
  await p.evaluate(() => { CLP.presentations = []; CLP.tableReports = []; CLP.reports = CLP.reports.slice(0, 1); clrReset(); }); ok('отчёт один — ни поиска, ни сравнения', await p.evaluate(() => !document.querySelector('.clr-bar')));

  console.log('[D] телефон');
  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await m.evaluate(([s, a]) => { eval(s)(a); }, [SETUP, { FAKE_SRC, b64: '' }]); await m.waitForTimeout(300); await m.evaluate(SEED); await m.waitForTimeout(700); if (SHOT) await m.screenshot({ path: SHOT + '/ph1.png' });
  await m.tap('.clr-bar .rcm-go'); await m.waitForTimeout(600); if (SHOT) await m.screenshot({ path: SHOT + '/ph2.png' });
  const M = await m.evaluate(() => { const w = document.querySelector('.rcm').getBoundingClientRect(); return { out: [...document.querySelectorAll('.rcm *,.clr-bar *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length, h: w.bottom <= innerHeight + 1, x: document.querySelector('.rcm-x').getBoundingClientRect().top >= 0 }; }); ok('окно целиком на экране, ничего не вылезает', !M.out && M.h && M.x, M); await m.context().close();

  console.log('[E] в проекте');
  const a = await open({ viewport: { width: 1500, height: 900 } }); await a.evaluate('(' + ADS + ')()'); await a.waitForTimeout(300);
  ok('отчётов нет — кнопки сравнения нет', await a.evaluate(() => !document.querySelector('#ov-proj .rcm-go')));
  const save = (n, mon, k) => a.evaluate(async ([n, mon, k]) => { let c = 'Дата;Рубрика;Охват;Лайки\n'; for (let i = 1; i <= 28; i++) c += (i < 10 ? '0' : '') + i + '.' + mon + '.2026;' + ['Reels', 'Пост', 'Сторис'][i % 3] + ';' + i * 10 * k + ';' + i + '\n'; utOpen(); await wait(400); await utFile(new File([c], n + '.csv')); await wait(300); await utSave(); pd2Close(); await wait(250); await utList(PROJECTS[0]); adsRerender(); }, [n, mon, k]);
  await save('Ноябрь', '11', 1); ok('отчёт один — сравнивать не с чем', await a.evaluate(() => !document.querySelector('#ov-proj .rcm-go')));
  await save('Декабрь', '12', 2); await a.waitForTimeout(400); if (SHOT) await a.screenshot({ path: SHOT + '/proj.png' });
  await a.click('#ov-proj .rcm-go'); await a.waitForTimeout(500); if (SHOT) await a.screenshot({ path: SHOT + '/proj-win.png' }); const P = await a.evaluate(ROWS);
  /* охват 10+…+280 = 4 060, вдвое больше — 8 120; лайки 1+…+28 = 406 в обоих */
  ok('те же цифры, что на карточках: охват 8 120 к 4 060 — +100%, лайки без изменений', P.join('\n') === ['Охват | 8 120 | 4 060 | +100% | up', 'Лайки | 406 | 406 | без изменений | eq'].join('\n'), P);
  /* рубрики: Пост 1+4+…+28 = 145 → 1 450 и 2 900; Reels 135; Сторис 126. 1 450 + 1 350 + 1 260 = 4 060 */
  const G = await a.evaluate(BR); ok('мост по рубрикам: ступени от ноября к декабрю сходятся с итогом', G.h === 'Охват: за счёт чего стало на 4 060 больше' && G.k.join() === 'Ноябрь 4 060 b,Пост +1 450 up,Reels +1 350 up,Сторис +1 260 up,Декабрь 8 120 a', G);
  ok('высоты честные: 4 060 — ровно половина от 8 120, ступени встают одна на другую', await a.evaluate(() => { const H = [...document.querySelectorAll('.rcm-k i')].map(e => e.getBoundingClientRect()), z = H[0].bottom; return Math.abs(H[0].height * 2 - H[4].height) < 1.5 && Math.abs(H[1].bottom - H[0].top) < 1.5 && Math.abs(H[2].bottom - H[1].top) < 1.5 && Math.abs(H[3].top - H[4].top) < 1.5 && Math.abs(z - H[4].bottom) < 1; }));
  ok('лучшего дня нет — сумму узнаём по группам, долю в график не пускаем', await a.evaluate(() => { const q = n => rcmNum(String(n)); return rcmIsSum({ b: { n: 2, l: [['а', '60', 100], ['б', '40', 66]] } }, q(100)) && !rcmIsSum({ b: { n: 2, l: [['а', '6 %', 100], ['б', '4 %', 66]] } }, q('5 %')) && !rcmIsSum({ b: { n: 9, l: [['а', '60', 100], ['б', '40', 66]] } }, q(100)); }));
  ok('под названиями — период отчёта', await a.evaluate(() => [...document.querySelectorAll('.rcm-p small')].map(e => e.textContent).join('|')) === '1 декабря — 28 декабря|1 ноября — 28 ноября', await a.evaluate(() => [...document.querySelectorAll('.rcm-p small')].map(e => e.textContent)));
  ok('периоды разной длины — предупреждаем', await a.evaluate(() => { RCM.L[0].days = 28; RCM.L[1].days = 10; rcmPaint(); return /28 и 10 дн/.test(document.querySelector('.rcm-far').textContent); }));
  /* находки ревью 29.12.2026 */
  const RV = await a.evaluate(() => { const g = (t, x, y) => rcmDiff(rcmItem(t, x), rcmItem(t, y)).c, pay = (d, n, months) => ({ m: [{ t: 'Охват' }], views: months.map(p => ({ p, kpi: ['1'] })), x: d ? { d, t: [Array(n).fill(1)], k: [[1]] } : undefined }), L = 'Очень длинное название рекламной кампании, которое отличается только в самом конце: ';
    return { bad: [g('Возвраты', '40', '10'), g('Отписки', '6', '2'), g('Жалобы', '1', '4'), g('Возврат инвестиций', '40', '10')], days: [rcmDays(pay('2026-12-01', 28, [''])), rcmDays(pay('', 0, ['', '2026-11', '2026-12'])), rcmDays(pay('', 0, ['']))], keys: rcmItem(L + 'Видео 1', '5').k !== rcmItem(L + 'Видео 2', '5').k, show: rcmItem(L + 'Видео 1', '5').t.length }; });
  ok('рост возвратов, отписок и жалоб — это хуже; возврат инвестиций — лучше', RV.bad.join() === 'dn,dn,up,up', RV); ok('дни отчёта клиента: 28 по дням, ноябрь с декабрём — 61, неизвестно — 0', RV.days.join() === '28,61,0', RV); ok('кампании, разные только в конце длинного названия, не слипаются', RV.keys && RV.show === 60, RV);
  await a.evaluate(() => { const s = document.querySelector('.rcm-p.a select'); rcmPick('a', s.value); }); await a.waitForTimeout(250); ok('выбрали отчёт — клавиатура осталась на том же списке', await a.evaluate(() => !!document.activeElement.closest('.rcm-p.a')));
  await a.setViewportSize({ width: 860, height: 900 }); await a.waitForTimeout(300); if (SHOT) await a.screenshot({ path: SHOT + '/tab.png' }); const TB = await a.evaluate(() => { const r = [...document.querySelectorAll('.rcm-k')].map(e => e.getBoundingClientRect()), l = document.querySelector('.rcm-l').getBoundingClientRect(); return { rows: r.every((x, i) => !i || x.top >= r[i - 1].bottom - 1), off: r.every(x => x.right <= l.left), wide: [...document.querySelectorAll('.rcm-k')].every(e => e.scrollWidth <= e.clientWidth + 1) }; }); ok('планшет: ступени строками, числа не лезут друг на друга и на список', TB.rows && TB.off && TB.wide, TB);
  ok('ошибок на странице нет', !errs.length, errs);
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
