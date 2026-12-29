/* probe_clpick — выбор таблицы и листа в контент-плане клиента.

   Что охраняет:
   — таблиц и листов может быть сколько угодно: они в выпадающих списках, а не в ряд;
   — в списке видно решение по каждой таблице, есть поиск и клавиатура;
   — выбор держится за сам лист: пока список открыт, агентство прислало ещё один — открывается то, что нажали;
   — названия из базы — только текст. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '\n      → ' + JSON.stringify(x) : '')); } };
const prs = fs.readFileSync(path.join(__dirname, 'probe_prs.js'), 'utf8'), mob = fs.readFileSync(path.join(__dirname, 'probe_clmob.js'), 'utf8');
const FAKE_SRC = prs.slice(prs.indexOf('const FAKE = (seed) => {') + 'const FAKE = '.length, prs.indexOf('\n};\n\nconst AGENCY') + 2);
const SETUP = '(' + mob.slice(mob.indexOf('const SETUP = ') + 'const SETUP = '.length, mob.indexOf('\n};\n/* Что не так с видом') + 2) + ')';

/* 12 таблиц: в первой два листа, одна одобрена, одна на правках. Итого 13 листов, ждут решения 11. */
const SEED = () => {
  const S = __T.content_shares[0], L = __T.content_shares; L.length = 0;
  const add = (id, name, book, g, month, at) => L.push({ ...S, sheet_id: id, name, shared_at: at, data: { name, month, cols: [], rows: [], gs: { id: g.padEnd(30, 'A'), gid: 1, book } } });
  add('a1', 'Январь', 'Контент-план', 'g0', '2027-01', '2026-12-28T10:00:00Z'); add('a2', 'Декабрь', 'Контент-план', 'g0', '2026-12', '2026-12-27T10:00:00Z');
  ['Креативы', 'Сценарии', 'Анализ', 'Рубрикатор', 'Съёмки', 'Идеи', 'Архив', 'Сторис', 'Карусели', 'Ролики', '<img src=x onerror="window.__xss=1">'].forEach((n, i) => add('b' + i, 'Лист 1', n, 'h' + i + 'x', '2026-11', '2026-12-' + (26 - i) + 'T10:00:00Z'));
  __T.content_approvals = [{ sheet_id: 'b0', row_id: '__sheet__', status: 'approved', comment: '' }, { sheet_id: 'b1', row_id: '__sheet__', status: 'changes', comment: '' }];
  clNav('content');
};
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<body>SHEET</body>' }));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1000);
  await page.evaluate(([src, arg]) => { eval(src)(arg); }, [SETUP, { FAKE_SRC, b64: '' }]); await page.waitForTimeout(300);
  await page.evaluate(SEED); await page.waitForSelector('.clcp-pick[data-p="book"]');
  const bar = () => page.evaluate(() => ({ book: document.querySelector('.clcp-pick[data-p="book"]').innerText.replace(/\s+/g, ' ').trim(), sheet: (document.querySelector('.clcp-pick[data-p="sheet"]') || { innerText: '' }).innerText.replace(/\s+/g, ' ').trim(), src: document.querySelector('.clcp-gscard iframe').src.replace(/.*\/d\/(..).*/, '$1'), left: (document.querySelector('.clcp-left') || {}).textContent, h: Math.round(document.querySelector('.clcp-gsbar').getBoundingClientRect().height) }));
  const menu = () => page.evaluate(() => [...document.querySelectorAll('.clcp-mi:not([hidden])')].map(e => e.querySelector('.nm').textContent + '|' + e.querySelector('.st').textContent));
  const open = w => page.click('.clcp-pick[data-p="' + w + '"]');

  const A = await bar();
  ok('12 таблиц и 2 листа — два списка, панель в одну строку', A.book === 'Контент-план 12' && A.sheet === 'Январь 2' && A.h === 64, A);
  ok('видно, сколько листов ждут решения: 13 без одобренного и без правок — 11', A.left === 'Ждут решения: 11', A.left);
  await open('book'); const M = await menu();
  ok('в списке все таблицы и решение по каждой', M.length === 12 && M[0] === 'Контент-план|Ждёт решения' && M[1] === 'Креативы|Одобрено' && M[2] === 'Сценарии|Правки', M);
  ok('таблицы разложены по годам, свежий сверху', (await page.evaluate(() => [...document.querySelectorAll('.clcp-my')].map(e => e.textContent).join())) === '2027,2026');
  ok('название из базы — только текст', await page.evaluate(() => !window.__xss && !document.querySelector('.clcp-menu img')) && M[11].startsWith('<img'), M[11]);
  await page.keyboard.type('съем'); ok('поиск находит «Съёмки» и без «ё»', (await menu()).join() === 'Съёмки|Ждёт решения', await menu());
  await page.keyboard.press('Enter'); await page.waitForTimeout(400); const B = await bar();
  ok('Enter открывает найденную; у неё один лист — второго списка нет', B.book === 'Съёмки 12' && B.sheet === '' && B.src === 'h4' && !(await menu()).length, B);
  await open('book'); await page.keyboard.type('нет такой'); ok('ничего не нашлось — так и сказано', await page.evaluate(() => !document.querySelector('.clcp-mno').hidden) && !(await menu()).length);
  await page.keyboard.press('Escape'); ok('Escape закрывает и возвращает на кнопку', await page.evaluate(() => !document.querySelector('.clcp-menu') && document.activeElement.dataset.p === 'book' && document.activeElement.getAttribute('aria-expanded') === 'false'));
  /* Список открыт, а агентство прислало новую таблицу — места сдвинулись на одно. */
  await open('book'); await page.evaluate(() => { const L = __T.content_shares, n = JSON.parse(JSON.stringify(L[2])); n.sheet_id = 'new'; n.shared_at = '2026-12-29T01:00:00Z'; n.data.gs = { id: 'n0'.padEnd(30, 'A'), gid: 1, book: 'Новая' }; L.push(n); return renderClContent(true); }); await page.waitForTimeout(500);
  await page.evaluate(() => [...document.querySelectorAll('.clcp-mi')].find(e => e.textContent.startsWith('Контент-план')).click()); await page.waitForTimeout(400); const C = await bar();
  ok('пока выбирали, список изменился — открылась та таблица, на которую нажали', C.book === 'Контент-план 13' && C.src === 'g0', C);
  await open('sheet'); await page.evaluate(() => [...document.querySelectorAll('.clcp-mi')].find(e => e.textContent.startsWith('Декабрь')).click()); await page.waitForTimeout(400);
  ok('лист той же таблицы — из второго списка', (await bar()).sheet === 'Декабрь 2');
  await open('book'); await page.evaluate(() => new Promise(r => setTimeout(r, 0)));   /* список слушает щелчки со следующего тика — ждём его, а не миллисекунды */
  await page.mouse.click(900, 40); ok('щелчок мимо закрывает список', !(await menu()).length);
  await open('book'); await page.evaluate(() => [...document.querySelectorAll('.clcp-mi')].find(e => e.textContent.startsWith('Контент-план')).click()); await page.waitForTimeout(300);
  ok('нажали на уже открытую таблицу — лист не сменился', (await bar()).sheet === 'Декабрь 2');
  const L0 = (await bar()).left; await page.evaluate(() => clCpSet('__sheet__', 'approved')); await page.waitForTimeout(500);
  ok('одобрили лист — счётчик ожидающих сразу меньше на один', L0 === 'Ждут решения: 12' && (await bar()).left === 'Ждут решения: 11', [L0, (await bar()).left]);
  /* Список целиком на экране и под своей кнопкой: низкий ноутбук и телефон 375. */
  const place = w => page.evaluate(w => { const b = document.querySelector('.clcp-pick[data-p="' + w + '"]').getBoundingClientRect(), m = document.querySelector('.clcp-menu').getBoundingClientRect(); return m.left >= 8 && m.right <= innerWidth - 8 && m.top >= b.bottom && m.bottom <= innerHeight - 7; }, w);
  await page.setViewportSize({ width: 1366, height: 650 }); await page.waitForTimeout(250); await open('book'); ok('1366×650: список под кнопкой и целиком на экране', await place('book')); await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 375, height: 812 }); await page.waitForTimeout(500); await open('sheet'); ok('телефон 375: список листов целиком на экране', await place('sheet')); await page.keyboard.press('Escape');
  /* Одна таблица на месяц, у всех имя «Контент-план» — различаем по листу. */
  await page.setViewportSize({ width: 1440, height: 900 }); await page.evaluate(() => { const L = __T.content_shares, a = L[0]; L.length = 0; ['Январь', 'Февраль'].forEach((n, i) => { const c = JSON.parse(JSON.stringify(a)); c.sheet_id = 'm' + i; c.name = n; c.shared_at = '2026-12-2' + i + 'T10:00:00Z'; c.data.gs = { id: ('k' + i).padEnd(30, 'A'), gid: 1, book: 'Контент-план' }; L.push(c); }); __T.content_approvals = []; return renderClContent(true); }); await page.waitForTimeout(700);
  await open('book'); ok('таблицы с одинаковым именем подписаны листом — и в списке, и на кнопке', (await menu()).map(x => x.split('|')[0]).join() === 'Контент-план · Февраль,Контент-план · Январь' && / · /.test((await bar()).book), [await menu(), await bar()]); await page.keyboard.press('Escape');
  const Nt = await page.evaluate(() => { const S = { sheet_id: 'n', data: { rows: [{ id: 'r1' }, { id: 'r2' }] } }, A = CL_CP.appr, set = (a, b) => { A['n/r1'] = a && { status: a }; A['n/r2'] = b && { status: b }; return clCpMark([S]); }; return [set('approved'), set('approved', 'changes'), set('approved', 'approved')]; });
  ok('план в платформе: решили не всё — ждёт; всё решено, но есть правки — «Правки»; всё одобрено — «Одобрено»', Nt.join() === 'wait,changes,approved', Nt);
  await page.evaluate(SEED); await page.waitForTimeout(700);
  for (const w of [1024, 1280]) { await page.setViewportSize({ width: w, height: 768 }); await page.waitForTimeout(250); const o = await page.evaluate(() => { const f = document.querySelector('.clcp-frame').getBoundingClientRect(); return [...document.querySelectorAll('.clcp-gsbar *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > f.right + 1; }).length; }); ok(w + ': панель в одну строку, ничего не вылезает', !o && (await bar()).h === 64, [o, await bar()]); }
  ok('ошибок на странице нет', !errs.length, errs);
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
