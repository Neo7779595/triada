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
const ROWS = () => [...document.querySelectorAll('.rcm-r')].map(e => [e.querySelector('b').textContent, ...[...e.querySelectorAll('.v span')].map(x => x.textContent), e.querySelector('.d span').textContent, (e.querySelector('.d em') || { textContent: '' }).textContent, e.querySelector('.d').className.replace('d', '').trim()].join(' | ').replace(/[\u00a0\u202f]/g, ' '));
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
  ok('открылись два последних отчёта одного вида, разница сходится', A.join('\n') === ['Охват | 1 134 533 | 962 180 | +17,9% | +172 353 | up', 'Просмотры | 2 480 116 | 2 611 904 | −5% | −131 788 | dn', 'Вовлечённость | 10,56% | 8,9% | +1,66 п.п. |  | up', 'Новые подписчики | +14 583 | +11 204 | +30,2% | +3 379 | up', 'Публикации | 95 | 88 | +8% | +7 | up'].join('\n'), A);
  ok('показатель, который есть только в одном, назван и не сравнивается', await p.evaluate(() => /Только во втором: Подписчики/.test(document.querySelector('.rcm-n').textContent)));
  ok('во втором списке — только отчёты того же вида', await p.evaluate(() => [...document.querySelector('.rcm-p.b select').options].map(o => o.value).join()) === 's2');
  ok('на компьютере окно широкое, числа в одну строку', await p.evaluate(() => document.querySelector('.rcm').getBoundingClientRect().width === 1080 && [...document.querySelectorAll('.rcm-r .v span')].every(e => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().height < 34)));
  ok('на кнопке — полное название, дата под ним; в списке — с датой', await p.evaluate(() => { const b = document.querySelector('.rcm-p.a .ddx-lbl'), o = document.querySelector('.rcm-p.a option'); return b.textContent === 'Отчёт за декабрь' && b.scrollWidth <= b.clientWidth && o.textContent === 'Отчёт за декабрь · 27 дек 2026' && document.querySelector('.rcm-p.a>span').textContent === '27 дек 2026'; }));
  await p.evaluate(() => rcmPick('a', 't1')); await wait(100); const T = await p.evaluate(ROWS);
  /* 210 ÷ 52 = 4,038 → +304%; 8,84 − 9,4 = −0,56, это −5,96% ± 0,11 → −6%; 1 856 ÷ 1 600 = 1,16; доллары с сумами не сравниваем; 5 к нулю — без процента */
  ok('таблицы: дешевле — хорошо, расход без цвета, доллары с сумами не сравниваются, к нулю процента нет', T.join('\n') === ['Покупки | 210 | 52 | +304% | +158 | up', 'Цена покупки | 8,84 USD | 9,4 USD | −6% | −0,56 USD | up', 'Расход | 1 856 USD | 1 600 USD | +16% | +256 USD | ', 'Клики | 0 | 40 | −100% | −40 | dn', 'Заявки | 5 | 0 | +5 |  | up'].join('\n'), T);
  ok('отчёт без общих показателей в списках не предлагается', await p.evaluate(() => ![...document.querySelectorAll('.rcm-p select option')].some(o => o.value === 't3')));
  ok('главный показатель меняется нажатием на плитку, итог считает лучше и хуже', await p.evaluate(() => { const a = document.querySelector('.rcm-ht b').textContent; document.querySelectorAll('.rcm-r')[1].click(); return a === 'Покупки' && document.querySelector('.rcm-ht b').textContent === 'Цена покупки' && document.querySelector('.rcm-u').textContent === 'Лучше: 3Без оценки: 1Хуже: 1'; }), await p.evaluate(() => document.querySelector('.rcm-u').textContent));
  ok('кнопка меняет отчёты местами', await p.evaluate(() => { const w = [RCM.a, RCM.b]; rcmSwap(); const o = RCM.a === w[1] && RCM.b === w[0]; rcmSwap(); return o; }));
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
  ok('те же цифры, что на карточках: охват 8 120 к 4 060 — +100%, лайки без изменений', P.join('\n') === ['Охват | 8 120 | 4 060 | +100% | +4 060 | up', 'Лайки | 406 | 406 | без изменений |  | '].join('\n'), P);
  ok('две линии на одной шкале: вдвое больший охват вдвое выше', await a.evaluate(() => { const y = c => Math.min(...document.querySelector('.rcm-c .' + c).getAttribute('d').slice(1).split('L').map(q => +q.split(' ')[1])), base = 166; const k = (base - y('a')) / (base - y('b')); return Math.abs(k - 2) < .02 ? true : k; }) === true);
  /* рубрики: Пост 1+4+…+28 = 145 → 1 450 и 2 900; Reels 135; Сторис 126 */
  ok('рубрики рядом: у каждой обе цифры и разница', (await a.evaluate(() => [...document.querySelectorAll('.rcm-gr')].map(e => e.querySelector('b').textContent + ' ' + [...e.querySelectorAll('.vs span')].map(x => x.textContent.replace(/\s/g, '')).join('/') + ' ' + e.querySelector('.d span').textContent).join())) === 'Пост 2900/1450 +100%,Reels 2700/1350 +100%,Сторис 2520/1260 +100%', await a.evaluate(() => (document.querySelector('.rcm-g') || {}).innerText));
  ok('лучшего дня нет — сумму узнаём по группам, долю в график не пускаем', await a.evaluate(() => { const q = n => rcmNum(String(n)); return rcmIsSum({ b: { n: 2, l: [['а', '60', 100], ['б', '40', 66]] } }, q(100)) && !rcmIsSum({ b: { n: 2, l: [['а', '6 %', 100], ['б', '4 %', 66]] } }, q('5 %')) && !rcmIsSum({ b: { n: 9, l: [['а', '60', 100], ['б', '40', 66]] } }, q(100)); }));
  ok('под названиями — период отчёта', await a.evaluate(() => [...document.querySelectorAll('.rcm-p>span')].map(e => e.textContent).join('|')) === '1 декабря — 28 декабря|1 ноября — 28 ноября', await a.evaluate(() => [...document.querySelectorAll('.rcm-p>span')].map(e => e.textContent)));
  ok('периоды разной длины — предупреждаем', await a.evaluate(() => { RCM.L[0].days = 28; RCM.L[1].days = 10; rcmPaint(); return /28 и 10 дн/.test(document.querySelector('.rcm-far').textContent); }));
  ok('ошибок на странице нет', !errs.length, errs);
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
