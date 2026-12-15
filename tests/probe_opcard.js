/* probe_opcard — новая Планёрка: карточка доски, вариант A «Плашки» (артборд «Карточка задачи · сценарии»).
   База — op_fake.js: 14.12.2026 12:00 (Ташкент), вошёл Нур-Ислам (u1, владелец). Посчитано на бумаге:
   · «Обновить коммерческое предложение» (t7, агентство): подзадачи 2 из 5 — строка «Подзадачи 2/5», 5 делений, 2 закрашены;
     плашки «Важно» и «17 дек», аватарка ХУ; описания нет — строки описания нет;
   · «Запуск кампании» (t6): таймер с 10:35:50 — к 12:00 идёт 1:24:10, на плашке «1 ч 24 мин»;
   · акт с банком (t2) — 20 исполнителей: на карточке 4 аватарки и «+16», в подсказке «+16» — 16 имён;
   · отметили 3-ю подзадачу t7 — уходит весь список [✓ ✓ ✓ · ·], «Подзадачи 3/5»; добавили «Сверстать» — шестой, не отмечен;
   · подзадача задачи проекта (t3, 4 открытых) — записью проекта (projPatch); база отказала — отметка вернулась;
   · Мираншах (u2) не участник t3 — подзадачи видит, но не отмечает и не добавляет. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.removeItem('pl-ops-view:u1'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(500);
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const reset = () => page.evaluate(() => { __calls.length = 0; window.__toasts = []; });
  const reload = () => page.evaluate(() => { OP.loaded = false; return opLoad(true).then(opPaint); });
  const C = (id) => page.evaluate((id) => { const c = document.querySelector('.op-card[data-tid="' + id + '"]'); if (!c) return null; const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const sb = c.querySelector('.op-sb');
    return { subs: t(c.querySelector('.op-sb-t .num')), segs: Array.from(c.querySelectorAll('.op-sb-bar>i')).map(i => i.classList.contains('on') ? 1 : 0).join(''),
      open: !!(sb && sb.querySelector('.op-sb-l')), exp: c.querySelector('.op-sb-t') && c.querySelector('.op-sb-t').getAttribute('aria-expanded'),
      items: Array.from(c.querySelectorAll('.op-sb-i')).map(i => i.getAttribute('aria-checked') + (i.getAttribute('aria-disabled') === 'true' ? '-' : '')).join(','),
      chips: Array.from(c.querySelectorAll('.op-cf>.op-cc,.op-cf>.op-stale')).map(t), who: Array.from(c.querySelectorAll('.op-who>.op-av')).map(a => a.textContent),
      more: t(c.querySelector('.op-more')), moreT: c.querySelector('.op-more') && c.querySelector('.op-more').title, desc: t(c.querySelector('.op-cd')), foot: !!c.querySelector('.op-cf'),
      rep: t(c.querySelector('.op-rep')) }; }, id);

  console.log('[К] плашки и подзадачи');
  let c = await C('t7');
  ok('подзадачи своей строкой: «Подзадачи 2/5», 5 делений, закрашены 2, свёрнуто', c.subs === 'Подзадачи 2/5' && c.segs === '11000' && !c.open && c.exp === 'false', c);
  ok('плашки «Важно» и «17 дек», аватарка ХУ, строки описания нет', JSON.stringify(c.chips) === '["Важно","17 дек"]' && c.who.join() === 'ХУ' && !c.desc, c);
  c = await C('t6');
  ok('идущий таймер — часами и минутами: «1 ч 24 мин»', c.chips.includes('1 ч 24 мин'), c.chips);

  await page.evaluate(() => { const ids = []; for (let i = 0; i < 17; i++) { const id = 'm' + i; ids.push(id); __db.team.push({ id, full_name: ['Нур-Ислам', 'Мираншах', 'Худойберди'][i % 3] + ' ' + (i + 2), role: 'member' }); }
    Object.assign(__db.tasks.find(x => x.id === 't2'), { assignee_id: 'u1', assignees: ['u1', 'u2', 'u3'].concat(ids) }); });
  await reload(); c = await C('t2');
  ok('20 исполнителей — 4 аватарки и «+16», в подсказке 16 имён', c.who.length === 4 && c.more === '+16' && c.moreT.split(', ').length === 16, [c.who, c.more, c.moreT]);

  await reset(); await page.click('.op-card[data-tid="t7"] .op-sb-t'); await page.waitForTimeout(150); c = await C('t7');
  ok('нажали строку подзадач — раскрылись прямо на карточке (5 строк), окно задачи не открылось', c.open && c.exp === 'true' && c.items === 'true,true,false,false,false' && !(await page.$('#op-tw')), c);
  await page.click('.op-card[data-tid="t7"] .op-sb-i:nth-child(3)'); await page.waitForTimeout(150); c = await C('t7');
  const u = await calls('updAgency');
  ok('отметили третью — одна запись всего списка [✓ ✓ ✓ · ·], «Подзадачи 3/5», список открыт, фокус на ней', u.length === 1 && JSON.stringify(u[0][2].subtasks.map(x => x.done)) === '[true,true,true,false,false]'
    && c.subs === 'Подзадачи 3/5' && c.open && await page.evaluate(() => document.activeElement === document.querySelectorAll('.op-card[data-tid="t7"] .op-sb-i')[2]), [u, c]);
  await reset(); await page.click('.op-card[data-tid="t7"] .op-sb-add'); await page.keyboard.type('Сверстать'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  const u2 = await calls('updAgency'); c = await C('t7');
  ok('«+ Подзадача», ввели «Сверстать», Enter — шестая, не отмечена; поле осталось для следующей, пустое', u2.length === 1 && JSON.stringify(u2[0][2].subtasks.slice(-1)) === '[{"title":"Сверстать","done":false}]'
    && c.subs === 'Подзадачи 3/6' && await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('op-sb-in') && document.activeElement.value === ''), [u2, c]);
  await page.keyboard.type('Свер'); await page.evaluate(() => opPaint()); await page.waitForTimeout(50);   /* пришла правка по сети — доска перерисовалась */
  ok('пока набирали, доска перерисовалась — текст «Свер» и курсор в поле на месте', await page.evaluate(() => { const a = document.activeElement; return !!a && a.classList.contains('op-sb-in') && a.value === 'Свер' && a.selectionStart === 4; }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  ok('Esc — поле закрылось, вместо него «+ Подзадача» с фокусом, окно не открылось', !(await page.$('.op-card[data-tid="t7"] .op-sb-in')) && !(await page.$('#op-tw'))
    && await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('op-sb-add')));
  await page.evaluate(() => { window.__ioFail = 1; }); await page.keyboard.press('Enter'); await page.keyboard.type('Макет'); await page.keyboard.press('Enter'); await page.waitForTimeout(200); await page.evaluate(() => { window.__ioFail = 0; });
  ok('база отказала при добавлении — подзадачи нет, а «Макет» вернулся в поле', (await C('t7')).subs === 'Подзадачи 3/6' && await page.evaluate(() => document.activeElement && document.activeElement.value === 'Макет'));
  await page.keyboard.press('Escape');
  await reset(); await page.evaluate(() => { window.__ioWait = new Promise(r => { window.__go = r; }); });
  await page.click('.op-card[data-tid="t7"] .op-sb-i:nth-child(4)'); await page.click('.op-card[data-tid="t7"] .op-sb-i:nth-child(5)');
  await page.evaluate(() => { window.__ioWait = null; window.__go(); }); await page.waitForTimeout(300);
  const q = await page.evaluate(() => ({ db: __db.tasks.find(x => x.id === 't7').subtasks.map(x => x.done ? 1 : 0).join(''), n: __calls.filter(c => c[0] === 'updAgency').length }));
  ok('две отметки подряд, пока сеть думает: записи по очереди, в базе как на экране — [✓ ✓ ✓ ✓ ✓ ·]', q.db === '111110' && q.n === 2 && (await C('t7')).subs === 'Подзадачи 5/6', q);
  await page.focus('.op-card[data-tid="t7"] .op-sb-t'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  ok('Enter на строке — свернулось, фокус остался на ней', !(await C('t7')).open && await page.evaluate(() => document.activeElement && document.activeElement.dataset.act === 'sbt'));

  await reset(); await page.click('.op-card[data-tid="t3"] .op-sb-t'); await page.click('.op-card[data-tid="t3"] .op-sb-i:nth-child(1)'); await page.waitForTimeout(150);
  const pp = await calls('projPatch');
  ok('подзадача задачи проекта — записью проекта: [✓ · · ·]', pp.length === 1 && JSON.stringify(pp[0][2].subtasks.map(x => x.done)) === '[true,false,false,false]', pp);
  await page.evaluate(() => { window.__ioFail = 1; }); await reset(); await page.click('.op-card[data-tid="t7"] .op-sb-t');
  await page.click('.op-card[data-tid="t7"] .op-sb-i:nth-child(6)'); await page.waitForTimeout(200); await page.evaluate(() => { window.__ioFail = 0; }); c = await C('t7');
  ok('база отказала — отметка вернулась (5/6), сказано словами', c.subs === 'Подзадачи 5/6' && (await page.evaluate(() => (window.__toasts || []).length)) === 1, [c.subs, await page.evaluate(() => window.__toasts)]);

  console.log('[О] описание, повтор, пустое');
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't1'), { description: 'Первая строка описания\nвторая строка' });
    Object.assign(__db.tasks.find(x => x.id === 't5'), { recur: { freq: 'weekdays' } });
    __db.tasks.push(Object.assign({}, __db.tasks.find(x => x.id === 't1'), { id: 'tz', title: '<img src=x onerror="window.__xss=1">Пусто', description: '<img src=x onerror="window.__xss=2">описание', due_date: null, priority: null, assignee_id: null, assignees: [],
      direction_id: null, visibility: 'team', subtasks: [{ title: '<b>жирно</b>', done: false }] })); });
  await reload();
  ok('описание — только первая строка', (await C('t1')).desc === 'Первая строка описания');
  const rp = (await C('t5')).rep;
  ok('повторяющаяся по будням — значок повтора, для диктора «Повтор: по будням»', rp === 'Повтор: по будням', rp);
  c = await C('tz');
  ok('ни срока, ни приоритета, ни исполнителей — нижней строки нет совсем; описание с разметкой — текстом', !c.foot && c.desc === '<img src=x onerror="window.__xss=2">описание', c);
  await page.click('.op-card[data-tid="tz"] .op-sb-t');
  ok('название и подзадача с разметкой — просто текст', !(await page.evaluate(() => window.__xss)) && (await page.evaluate(() => document.querySelector('.op-card[data-tid="tz"] .op-sb-i span').textContent)) === '<b>жирно</b>');

  console.log('[С] сотрудник не участник');
  await page.evaluate(() => { window.__me = { id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' }; OP.csOpen.clear(); }); await reload();
  await reset(); await page.click('.op-card[data-tid="t3"] .op-sb-t'); await page.waitForTimeout(100); c = await C('t3');
  ok('Мираншах не участник задачи проекта — подзадачи видны, но только для чтения, «+ Подзадача» нет', c.open && c.items === 'true-,false-,false-,false-' && !(await page.$('.op-card[data-tid="t3"] .op-sb-add')), c);
  await page.evaluate(() => document.querySelectorAll('.op-card[data-tid="t3"] .op-sb-i')[1].click()); await page.waitForTimeout(150);   /* aria-disabled — playwright сам не жмёт, жмём как человек мышью */
  ok('нажатие — без записи', !(await calls('projPatch')).length);
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't7'), { status: 'review', review_by: 'u1', assignee_id: 'u2', assignees: ['u2'] }); OP.csOpen.add('t7'); }); await reload(); c = await C('t7');
  ok('задача на утверждении у Нур-Ислама: ответственный Мираншах подзадачи не меняет — только чтение (как в окне)', c.items.split(',').every(x => /-$/.test(x)) && !(await page.$('.op-card[data-tid="t7"] .op-sb-add')), c.items);

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
