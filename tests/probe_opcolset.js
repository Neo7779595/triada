/* probe_opcolset — новая Планёрка, этап 6в: меню колонки «⋯» и её настройки (docs/design/planner-ops.md, артборды ColMenu и ColSettings).

   База — память (op_fake), сегодня 14.12.2026 12:00 (Ташкент) = 07:00Z. Вошёл владелец Нур-Ислам (u1).
   Колонки как в probe_opboard, плюс настройки (посчитано на бумаге):
     Inbox (c1)     — лимит 5: задач 3 → в шапке «3 / 5», без предупреждения;
     Сегодня (c2)   — застряла через 3 дня; пускать, только если все подзадачи закрыты.
                      «Съёмка рилс» (t4) создана 10.12 10:00Z, но перенесена в «Сегодня» 13.12 09:00Z → 22 ч → не застряла;
                      «Созвон с юристом» (t5) создан 10.12 10:00Z, переносов в «Сегодня» нет (перенос 12.12 был в Inbox — не в счёт),
                      колонка создана 01.12 → в колонке с 10.12 10:00Z → 3 сут. 21 ч → «3 дн. здесь», «В колонке с 10 декабря»;
     В работе (c3)  — лимит 1: задач 2 → «2 / 1», красное, «Больше лимита: 2 из 1 — разгрузите колонку»;
     Готово (c5)    — показывать сделанные за 1 день (только сегодня): «Оплатить аренду» (12.12) и «Отчёт за ноябрь» (13.12) спрятаны,
                      «ещё 2» · «Показать» → догружаем все сделанные (since = null), обе карточки на месте, «Скрыть».
   Счётчик недели не меняется: всего 10, «Готово за неделю» 2.
   Перенос в «Сегодня» с клавиатуры: «Контент-план» (0 из 4 подзадач) — не пустили, карточка в Inbox, подсказка;
   «Сверить акт с банком» (подзадач нет) — пустили, и метки «застряла» у неё нет: счёт заново с переноса. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const { NOW, OP_FAKE } = require('./op_fake');

const SETUP = () => {
  const c = id => __db.cols.find(x => x.id === id);
  Object.assign(c('c1'), { wip_limit: 5, gates: [], stale_days: null, done_days: null });
  Object.assign(c('c2'), { wip_limit: null, gates: ['subs_done'], stale_days: 3, done_days: null });
  Object.assign(c('c3'), { wip_limit: 1, gates: [], stale_days: null, done_days: null });
  Object.assign(c('c4'), { wip_limit: null, gates: [], stale_days: null, done_days: null });
  Object.assign(c('c5'), { wip_limit: null, gates: [], stale_days: null, done_days: 1 });
  window.__mvRows = [{ id: 1, task_id: 't4', to_column: 'c2', at: '2026-12-13T09:00:00Z' }, { id: 2, task_id: 't5', to_column: 'c1', at: '2026-12-12T09:00:00Z' }];
  window.__since = [];
  const lt = OP_IO.loadTasks;
  OP_IO.loadTasks = async (since) => { __since.push(since === undefined ? 'default' : since === null ? 'all' : since.toISOString()); return lt(); };
  OP.loaded = false; OP.cols = []; return opLoad(true).then(opPaint);
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(300);
  await page.evaluate(SETUP);
  await page.waitForTimeout(200);

  const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
  const S = () => page.evaluate(() => {
    const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return Array.from(document.querySelectorAll('#content-ag .op-lane')).map(l => ({ id: l.dataset.cid, n: t(l.querySelector('.op-lh-n')), over: l.querySelector('.op-lh-n').classList.contains('over'),
      wip: t(l.querySelector('.op-wip')), cards: Array.from(l.querySelectorAll('.op-card')).map(c => c.dataset.tid), old: Array.from(l.querySelectorAll('.op-old>*')).map(t).join(' | '),
      stale: Array.from(l.querySelectorAll('.op-card')).filter(c => c.querySelector('.op-stale')).map(c => c.dataset.tid + ':' + t(c.querySelector('.op-stale')) + ':' + c.querySelector('.op-stale').title + (c.classList.contains('stale') ? ':рамка' : '')),
      menu: OP.cm === l.dataset.cid ? Array.from(document.querySelectorAll('#op-cm-layer .op-cm .op-cm-i')).map(i => Array.from(i.children).map(t).filter(Boolean).join(' ')) : [] }));
  });
  const L = (s, id) => s.find(x => x.id === id);

  console.log('[Л] лимит задач в шапке');
  let s = await S();
  ok('Inbox с лимитом 5: в шапке «3 / 5», не красное, строки «больше лимита» нет', L(s, 'c1').n === '3 / 5' && !L(s, 'c1').over && !L(s, 'c1').wip, L(s, 'c1'));
  ok('«В работе» с лимитом 1 и двумя задачами: «2 / 1» красным и строка «Больше лимита: 2 из 1 — разгрузите колонку»',
    L(s, 'c3').n === '2 / 1' && L(s, 'c3').over && L(s, 'c3').wip === 'Больше лимита: 2 из 1 — разгрузите колонку', L(s, 'c3'));
  ok('колонка без лимита — просто число: «На проверке» — 1', L(s, 'c4').n === '1' && !L(s, 'c4').wip, L(s, 'c4'));

  console.log('[З] застряла');
  ok('«Созвон с юристом» лежит в «Сегодня» 3 сут. — «3 дн. здесь», «В колонке с 10 декабря», жёлтая рамка; «Съёмку рилс» перенесли вчера — метки нет',
    L(s, 'c2').stale.join('|') === 't5:3 дн. здесь:В колонке с 10 декабря:рамка', L(s, 'c2').stale);
  ok('в колонках без порога меток нет', ['c1', 'c3', 'c4', 'c5'].every(id => !L(s, id).stale.length), s.map(x => x.stale));
  ok('журнал переносов спрошен только для открытых задач колонок с порогом — t4, t5', JSON.stringify(await page.evaluate(() => __mvCalls[__mvCalls.length - 1])) === '["t4","t5"]',
    await page.evaluate(() => __mvCalls));

  console.log('[Г] «Готово» показывает сделанные за 1 день');
  ok('обе вчерашние и позавчерашние сделанные спрятаны, внизу «Показаны сделанные за 1 день · ещё 2 | Показать»',
    L(s, 'c5').cards.length === 0 && L(s, 'c5').old === 'Показаны сделанные за 1 день · ещё 2 | Показать', L(s, 'c5'));
  ok('счётчик недели прежний: незакрытых 8, «Готово за неделю» — 2', await page.evaluate(() => { opIndToggle(); const p = document.querySelector('.op-pop[role=dialog]').textContent.replace(/\s+/g, '');
    opIndToggle(); return /^Незакрытыхзадач8/.test(p) && /Готовозанеделю2/.test(p); }));
  await page.click('.op-lane[data-cid="c5"] .op-old .op-btn'); await page.waitForTimeout(100); s = await S();
  ok('«Показать» — догрузили все сделанные (since = все) и показали: аренда и отчёт; строка «Показаны все сделанные · Скрыть»',
    L(s, 'c5').cards.join(',') === 't9,t10' && L(s, 'c5').old === 'Показаны все сделанные | Скрыть' && (await page.evaluate(() => __since[__since.length - 1])) === 'all', [L(s, 'c5'), await page.evaluate(() => __since)]);
  ok('фокус остался на кнопке строки', await page.evaluate(() => document.activeElement && document.activeElement.textContent === 'Скрыть'));
  await page.click('.op-lane[data-cid="c5"] .op-old .op-btn'); s = await S();
  ok('«Скрыть» — снова спрятаны, «ещё 2»', L(s, 'c5').cards.length === 0 && L(s, 'c5').old === 'Показаны сделанные за 1 день · ещё 2 | Показать', L(s, 'c5'));

  console.log('[У] пускать, только если…');
  await page.evaluate(() => { __toasts = []; __calls = []; });
  await page.focus('.op-card[data-tid="t3"]'); await page.keyboard.press('Alt+ArrowRight'); await page.waitForTimeout(100); s = await S();
  ok('«Контент-план» (0 из 4 подзадач) в «Сегодня» не пустили: карточка в Inbox, в базу ничего не ушло',
    L(s, 'c1').cards.includes('t3') && !L(s, 'c2').cards.includes('t3') && (await page.evaluate(() => __calls.length)) === 0, [L(s, 'c1').cards, await page.evaluate(() => __calls)]);
  ok('подсказка: «Контент-план на январь» не пустили в «Сегодня» — не хватает: закрыть подзадачи (0 из 4)',
    (await page.evaluate(() => __toasts[__toasts.length - 1])) === '«Контент-план на январь» не пустили в «Сегодня» — не хватает: закрыть подзадачи (0 из 4)', await page.evaluate(() => __toasts));
  await page.focus('.op-card[data-tid="t2"]'); await page.keyboard.press('Alt+ArrowRight'); await page.waitForTimeout(100); s = await S();
  ok('«Сверить акт с банком» (подзадач нет) пустили — перенос в «Сегодня» ушёл в базу', L(s, 'c2').cards.includes('t2')
    && JSON.stringify(await page.evaluate(() => __calls.map(c => c.slice(0, 3)))) === '[["place","t2","c2"]]', await page.evaluate(() => __calls));
  ok('у только что перенесённой метки «застряла» нет — счёт заново (создана 10.12, без переноса было бы «3 дн.»)', !L(s, 'c2').stale.some(x => x.startsWith('t2:')), L(s, 'c2').stale);
  ok('«проект или направление»: у дела без направления не хватает «проект или направление», у задачи проекта — всего хватает',
    await page.evaluate(() => { const c = { gates: ['scope'] }; return JSON.stringify([opGateMiss({ project_id: null, direction_id: null }, c), opGateMiss({ project_id: 'p1' }, c), opGateMiss({ direction_id: 'd1' }, c)]); })
    === '[["проект или направление"],[],[]]');

  console.log('[Ф] лимит при фильтре');
  await page.evaluate(() => { opSearch('Запуск'); }); await page.waitForTimeout(250); s = await S();
  ok('поиск оставил в «В работе» одну карточку, а в шапке с лимитом — все карточки колонки: «2 / 1» и «Больше лимита: 2 из 1»',
    L(s, 'c3').cards.join(',') === 't6' && L(s, 'c3').n === '2 / 1' && L(s, 'c3').wip === 'Больше лимита: 2 из 1 — разгрузите колонку', L(s, 'c3'));
  await page.evaluate(() => { opSearch(''); }); await page.waitForTimeout(250);

  console.log('[У2] условия при смене статуса и в окне задачи');
  await page.evaluate(() => { __db.cols.find(c => c.id === 'c5').gates = ['subs_done']; __db.cols.find(c => c.id === 'c3').gates = ['subs_done']; __db.cols.find(c => c.id === 'c1').gates = ['due'];
    return opLoad(true).then(opPaint); });
  await page.evaluate(() => { __calls = []; __toasts = []; return opDone('t4'); }); s = await S();
  ok('✓ «сделано» у «Съёмки рилс» (1 из 3 подзадач) при условии «Готово» — не пустили: в базу ничего, задача в «Сегодня»',
    (await page.evaluate(() => __calls.length)) === 0 && L(s, 'c2').cards.includes('t4')
    && (await page.evaluate(() => __toasts[0])) === '«Съёмка рилс — 3 ролика» не пустили в «Готово» — не хватает: закрыть подзадачи (1 из 3)', await page.evaluate(() => [__calls, __toasts]));
  await page.evaluate(() => { __calls = []; __toasts = []; return opTimer('t4'); }); s = await S();
  ok('таймер «в работу» у неё же — условия первой колонки «В работе»: не пустили, проект не трогали',
    (await page.evaluate(() => __calls.length)) === 0 && L(s, 'c2').cards.includes('t4') && /не пустили в «В работе» — не хватает: закрыть подзадачи \(1 из 3\)$/.test(await page.evaluate(() => __toasts[0])),
    await page.evaluate(() => [__calls, __toasts]));
  await page.evaluate(() => { __calls = []; __toasts = []; opTwOpen('t5'); OP.tw.due = ''; OP.tw.col = 'c1'; return opTwSave(); });
  ok('окно дела «Созвон»: срок стёрли и выбрали Inbox (там «есть срок») — не пустили, ничего не записали, окно открыто',
    (await page.evaluate(() => __calls.filter(c => c[0] === 'updAgency' || c[0] === 'place').length)) === 0 && !!(await page.evaluate(() => document.getElementById('op-tw')))
    && (await page.evaluate(() => __toasts[0])) === '«Созвон с юристом по договору аренды» не пустили в «Inbox» — не хватает: срок', await page.evaluate(() => [__calls, __toasts]));
  await page.evaluate(() => { __calls = []; OP.tw.due = '2026-12-20'; return opTwSave(); }); s = await S();
  const up = await page.evaluate(() => __calls.map(c => c.slice(0, 4)));
  ok('поставили срок 20.12 — пустили: срок записан, карточка переставлена в Inbox (тот же статус — место на доске), окно закрыто',
    JSON.stringify(up) === '[["updAgency","t5",{"due_date":"2026-12-20"}],["place","t5","c1",null]]' && L(s, 'c1').cards.includes('t5') && !(await page.evaluate(() => document.getElementById('op-tw'))), up);
  await page.evaluate(() => { ['c1', 'c3', 'c5'].forEach(id => { __db.cols.find(c => c.id === id).gates = []; });
    Object.assign(__db.tasks.find(t => t.id === 't5'), { board_column_id: 'c2', due_date: '2026-12-13' }); return opLoad(true).then(opPaint); });   /* «Созвон» — обратно в «Сегодня» */

  console.log('[М] меню «⋯»');
  await page.click('.op-lane[data-cid="c2"] .op-lh-m'); s = await S();
  ok('меню «Сегодня»: автоматизация — нет, лимит — нет, условие — «все подзадачи закрыты», застряла — 3 дня, «Колонки доски…»',
    L(s, 'c2').menu.join('|') === 'Автоматизация… нет|Лимит задач (WIP)… нет|Пускать сюда, только если… все подзадачи закрыты|Застряла через… 3 дня|Колонки доски…', L(s, 'c2').menu);
  ok('кнопка ⋯ — aria-expanded=true, фокус на первом пункте', await page.evaluate(() => document.querySelector('.op-lane[data-cid="c2"] .op-lh-m').getAttribute('aria-expanded') === 'true'
    && document.activeElement.classList.contains('op-cm-i') && document.activeElement.textContent.startsWith('Автоматизация')));
  await page.keyboard.press('ArrowDown');
  ok('стрелка вниз — следующий пункт', await page.evaluate(() => document.activeElement.textContent.startsWith('Лимит')));
  await page.keyboard.press('Escape'); s = await S();
  ok('Esc закрывает меню и возвращает фокус на ⋯', !L(s, 'c2').menu.length && await page.evaluate(() => document.activeElement.matches('.op-lane[data-cid="c2"] .op-lh-m')));
  await page.click('.op-lane[data-cid="c5"] .op-lh-m'); s = await S();
  ok('меню «Готово» — вместо «Застряла»: «Показывать сделанные за… 1 день»',
    L(s, 'c5').menu.join('|') === 'Автоматизация… нет|Лимит задач (WIP)… нет|Пускать сюда, только если… нет|Показывать сделанные за… 1 день|Колонки доски…', L(s, 'c5').menu);
  const box = await page.evaluate(() => { const m = document.querySelector('.op-cm').getBoundingClientRect(), b = document.querySelector('.op-lane[data-cid="c5"] .op-lh-m').getBoundingClientRect();
    return { right: Math.abs(m.right - b.right) <= 16, below: m.top >= b.bottom, inView: m.bottom <= innerHeight && m.left >= 0, m: [m.left, m.right], b: [b.left, b.right], vw: document.documentElement.clientWidth }; });
  ok('меню — под ⋯ по её правому краю, целиком на экране', box.right && box.below && box.inView, box);
  await page.click('.op-lane[data-cid="c1"] .op-lh-t'); s = await S();
  ok('щелчок мимо закрывает меню', !L(s, 'c5').menu.length, L(s, 'c5').menu);
  await page.setViewportSize({ width: 1440, height: 420 });
  await page.evaluate(() => { OP.q = 'нет такого'; OP.qRaw = OP.q; opPaint(); });
  await page.click('.op-lane[data-cid="c1"] .op-lh-m');
  const low = await page.evaluate(() => { const m = document.querySelector('.op-cm'), r = m.getBoundingClientRect(), last = Array.from(m.querySelectorAll('.op-cm-i')).pop().getBoundingClientRect();
    return { fixed: getComputedStyle(m.parentElement).position === 'fixed', inView: r.top >= 0 && r.bottom <= innerHeight, lastVisible: document.elementFromPoint(last.left + 10, last.top + 10) === m.querySelectorAll('.op-cm-i')[3] || m.contains(document.elementFromPoint(last.left + 10, last.top + 10)) }; });
  ok('колонки пустые и экран низкий — меню не обрезано доской: целиком на экране, «Колонки доски…» видно', low.fixed && low.inView && low.lastVisible, low);
  await page.evaluate(() => { const b = document.querySelector('.op-lane[data-cid="c1"] .op-lh-m'); __rt('planner_board_columns'); return new Promise(r => setTimeout(r, 600)); });
  ok('перерисовка доски (реальное время) — меню на месте, фокус не потерян', await page.evaluate(() => !!document.querySelector('.op-cm') && document.activeElement && document.activeElement.classList.contains('op-cm-i')));
  await page.click('.op-lane[data-cid="c1"] .op-lh-m');
  ok('повторное нажатие ⋯ закрывает меню, фокус на ⋯', await page.evaluate(() => !document.querySelector('.op-cm') && document.activeElement.matches('.op-lane[data-cid="c1"] .op-lh-m')));
  await page.click('.op-lane[data-cid="c1"] .op-lh-m'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(50);
  ok('ушли из меню по Tab — меню закрылось', await page.evaluate(() => !document.querySelector('.op-cm')));
  await page.evaluate(() => { OP.q = ''; OP.qRaw = ''; opPaint(); }); await page.setViewportSize({ width: 1440, height: 1000 });

  console.log('[О] окно настроек');
  await page.click('.op-lane[data-cid="c2"] .op-lh-m'); await page.click('#op-cm-layer .op-cm-i:has-text("Лимит")'); await page.waitForTimeout(150);
  const W = () => page.evaluate(() => { const m = document.getElementById('op-cs'); const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return m ? { h: t(m.querySelector('h3')), sub: t(m.querySelector('.op-cw-sub')), tabs: Array.from(m.querySelectorAll('.op-cs-tab')).map(t), secs: Array.from(m.querySelectorAll('.op-cs-sec')).map(x => x.id),
      wip: m.querySelector('#op-cs-wipn').value, gates: Array.from(m.querySelectorAll('.op-cs-g')).map(i => i.getAttribute('aria-checked') === 'true' ? 1 : 0).join(''),
      opts: Array.from(m.querySelectorAll('.op-cs-opts .op-btn')).map(x => t(x) + (x.getAttribute('aria-checked') === 'true' ? '*' : '')).join('|'),
      save: !!Array.from(m.querySelectorAll('.op-btn')).find(x => t(x) === 'Сохранить'), dis: m.querySelector('#op-cs-wipn').disabled, focus: document.activeElement && document.activeElement.id } : null; });
  let w = await W();
  ok('окно «Колонка «Сегодня»»: статус «Ожидание», вкладки Автоматизация · Лимит · Условия входа · Застряла, разделы в том же порядке',
    w && w.h === 'Колонка «Сегодня»' && w.sub === 'статус «Ожидание»'   /* без пояснений (6е): только статус */
    && w.tabs.join('|') === 'Автоматизация нет|Лимит нет|Условия входа 1|Застряла 3 дня' && w.secs.join(',') === 'op-cs-auto,op-cs-wip,op-cs-gates,op-cs-stale', w);
  ok('открыто из «Лимит» — фокус в поле лимита; условия: ☑ подзадачи ☐ срок ☐ проект; порог — «3 дня»', w && w.focus === 'op-cs-wipn' && w.gates === '100'
    && w.opts === 'Не отмечать|1 день|3 дня*|7 дней|14 дней|30 дней', w);
  for (let i = 0; i < 3; i++) await page.click('#op-cs .op-btn[aria-label="Больше"]');
  await page.click('#op-cs-g-due'); await page.click('#op-cs .op-cs-opts .op-btn:has-text("3 дня")'); await page.keyboard.press('ArrowRight'); w = await W();
  ok('«+» трижды — лимит 3; отметили «Есть срок»; порог — стрелкой вправо с «3 дня» на «7 дней»', w.wip === '3' && w.gates === '110' && /7 дней\*/.test(w.opts), w);
  await page.evaluate(() => { __calls = []; __toasts = []; });
  await page.click('#op-cs .op-btn:has-text("Сохранить")'); await page.waitForTimeout(150); s = await S();
  ok('«Сохранить» — в базу одной записью: лимит 3, условия [подзадачи, срок], порог 7',
    JSON.stringify(await page.evaluate(() => __calls)) === '[["colUpd","c2",{"wip_limit":3,"gates":["subs_done","due"],"stale_days":7}]]', await page.evaluate(() => __calls));
  ok('окно закрыто, подсказка «Сохранено», фокус на ⋯ колонки', !(await W()) && (await page.evaluate(() => __toasts.join('|'))) === 'Сохранено'
    && await page.evaluate(() => document.activeElement.matches('.op-lane[data-cid="c2"] .op-lh-m')));
  ok('на доске: «Сегодня» — «3 / 3»; «Созвон» (3 сут.) при пороге 7 больше не застрял', L(s, 'c2').n === '3 / 3' && !L(s, 'c2').stale.length, L(s, 'c2'));

  await page.evaluate(() => opCsOpen('c5', 'done')); await page.waitForTimeout(50); w = await W();
  ok('окно «Готово»: вместо «Застряла» — «Сделанные на доске 1 день», варианты Все · 1 · 7 · 14 · 30, выбран «1 день»',
    w.tabs[3] === 'Сделанные на доске 1 день' && w.secs[3] === 'op-cs-done' && w.opts === 'Все|1 день*|7 дней|14 дней|30 дней', w);
  await page.evaluate(() => { __calls = []; __since = []; });
  await page.click('#op-cs .op-cs-opts .op-btn:has-text("Все")'); await page.click('#op-cs .op-btn:has-text("Сохранить")'); await page.waitForTimeout(150); s = await S();
  ok('«Все» и «Сохранить»: done_days 0, догрузили все сделанные — аренда и отчёт на доске, строки «Показать» нет',
    JSON.stringify(await page.evaluate(() => __calls.filter(c => c[0] !== 'loadTasks'))) === '[["colUpd","c5",{"done_days":0}]]' && (await page.evaluate(() => __since.join(','))) === 'all'
    && L(s, 'c5').cards.join(',') === 't9,t10' && !L(s, 'c5').old, [await page.evaluate(() => [__calls, __since]), L(s, 'c5')]);

  await page.evaluate(() => opCsOpen('c3', 'wip')); w = await W();
  await page.fill('#op-cs-wipn', '12a'); w = await W();
  ok('в поле лимита — только цифры: «12a» → «12»', w.wip === '12', w);
  await page.click('#op-cs .op-btn:has-text("Без лимита")'); w = await W();
  ok('«Без лимита» — поле пустое', w.wip === '', w);
  await page.click('#op-cs .op-btn:has-text("Отмена")'); await page.waitForTimeout(100);
  ok('«Отмена» — окно закрыто, в базу ничего, фокус на ⋯ колонки', !(await W()) && (await page.evaluate(() => __calls.filter(c => c[0] === 'colUpd').length)) === 1
    && await page.evaluate(() => document.activeElement.matches('.op-lane[data-cid="c3"] .op-lh-m')));

  console.log('[П] права: сотрудник');
  await page.evaluate(() => { __me.role = 'member'; __me.is_director = false; opCsOpen('c2', 'gates'); }); w = await W();
  ok('сотрудник видит настройки, но не меняет: поля выключены, «Сохранить» нет, «Только просмотр»',
    w && w.dis && !w.save && /Только просмотр/.test(w.sub) && await page.evaluate(() => Array.from(document.querySelectorAll('#op-cs .op-cs-g')).every(i => i.disabled)), w);
  await page.evaluate(() => { opCsSet('wip', 9); opCsGate('scope', true); });
  ok('и вызовы мимо экрана ничего не меняют', await page.evaluate(() => OP.cs.wip === 3 && OP.cs.gates.join() === 'subs_done,due'));
  await page.evaluate(() => pd2Close());

  console.log('[Т] телефон');
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => { __me.role = 'agency_owner'; opCsOpen('c2', 'stale'); }); await page.waitForTimeout(50);
  const fit = await page.evaluate(() => { const m = document.getElementById('op-cs'), r = m.getBoundingClientRect(); return { w: Math.round(r.width), sw: m.scrollWidth <= m.clientWidth + 1, one: getComputedStyle(m.querySelector('.op-cs-grid')).gridTemplateColumns.split(' ').length }; });
  ok('на телефоне окно в ширину экрана, без прокрутки вбок, разделы в один столбец', fit.w <= 390 && fit.sw && fit.one === 1, fit);
  await page.waitForTimeout(400);
  const gs = await page.evaluate(() => { const m = document.getElementById('op-cs'), g = m.querySelector('.op-cs-grid'), b = m.querySelector('#op-cs-g-due');
    g.scrollTop = b.offsetTop - g.offsetTop - 40; const y0 = g.scrollTop, was = b.getAttribute('aria-checked'); b.click(); const g2 = document.querySelector('#op-cs .op-cs-grid'), b2 = document.getElementById('op-cs-g-due');
    const a = g2.getBoundingClientRect(), r = b2.getBoundingClientRect();
    return { y0: y0 > 0, same: g2.scrollTop === y0, seen: r.top >= a.top && r.bottom <= a.bottom, flip: b2.getAttribute('aria-checked') !== was, native: m.querySelectorAll('input[type=checkbox],select').length,
      bottom: Math.round(m.getBoundingClientRect().bottom) <= innerHeight }; });
  ok('на телефоне нажали галочку «срок» в прокрученном окне: место то же, галочка видна и переключилась; системных галочек и списков нет; окно целиком на экране',
    gs.y0 && gs.same && gs.seen && gs.flip && gs.native === 0 && gs.bottom, gs);
  await page.evaluate(() => pd2Close());

  console.log('[Д] дверь наружу: настоящие запросы OP_IO к клиенту Supabase');
  await page.setViewportSize({ width: 1440, height: 1000 });
  const door = await page.evaluate(async () => {
    const R = window.__REAL_IO, seen = [];
    const q = (table) => { const st = { table, ops: [] }; seen.push(st); const b = new Proxy({}, { get(_, k) {
      if (k === 'then') return (res) => res(st.ops.some(o => o[0] === 'select' && o[2] && o[2].head) ? { count: st.ops.some(o => o[0] === 'is') ? 2 : 3, error: null }
        : { data: st.table === 'planner_board_moves' && !st.ops.some(o => o[0] === 'gt') ? [{ id: 1, task_id: 't5', to_column: 'c2', at: '2026-12-13T09:00:00Z' }] : [], error: null });
      return (...a) => { st.ops.push([k].concat(a)); return b; }; } }); return b; };
    const sb = window.SB, save = sb.from; sb.from = q;
    const ids = Array.from({ length: 151 }, (_, i) => 'id' + i);
    let mv, old, all, week;
    try { mv = await R.moves(ids); old = await R.doneOld('c5', '2026-12-13T19:00:00.000Z'); all = await R.loadTasks(null); week = await R.loadTasks(); }
    finally { sb.from = save; }
    return { mv, old, seen: JSON.parse(JSON.stringify(seen)) };
  });
  const mvq = door.seen.filter(x => x.table === 'planner_board_moves' && !x.ops.some(o => o[0] === 'gt'));
  ok('журнал переносов — planner_board_moves по номерам задач кусками по 150 (151 → 150 + 1), страницами по id',
    mvq.length === 2 && mvq.map(x => x.ops.find(o => o[0] === 'in')[2].length).join(',') === '150,1' && mvq.every(x => JSON.stringify(x.ops.find(o => o[0] === 'select')) === '["select","id,task_id,to_column,at"]' && x.ops.some(o => o[0] === 'order' && o[1] === 'id')), mvq);
  const dq = door.seen.filter(x => x.ops.some(o => o[0] === 'select' && o[2] && o[2].head));
  ok('спрятанные сделанные — два счёта без строк: дела агентства (project_id is null) и задачи незакрытых проектов (projects!inner, не done/archived/closed); 2 + 3 = 5',
    door.old === 5 && dq.length === 2 && dq.every(x => x.ops.some(o => o[0] === 'eq' && o[1] === 'board_column_id' && o[2] === 'c5') && x.ops.some(o => o[0] === 'eq' && o[1] === 'status' && o[2] === 'done')
      && JSON.stringify(x.ops.find(o => o[0] === 'or')) === '["or","completed_at.lt.2026-12-13T19:00:00.000Z,completed_at.is.null"]')
    && dq.some(x => JSON.stringify(x.ops.find(o => o[0] === 'is')) === '["is","project_id",null]')
    && dq.some(x => x.ops.find(o => o[0] === 'select')[1] === 'id,projects!inner(status)' && JSON.stringify(x.ops.find(o => o[0] === 'not')) === '["not","projects.status","in","(done,archived,closed)"]'), dq);
  const tq = door.seen.filter(x => x.table === 'project_tasks' && !x.ops.some(o => o[0] === 'select' && o[2] && o[2].head));
  ok('«все сделанные» — выборка задач без условия на сделанные; по умолчанию — как было: открытые и сделанные с 8 декабря',
    tq.length === 2 && !tq[0].ops.some(o => o[0] === 'or') && JSON.stringify(tq[1].ops.find(o => o[0] === 'or')) === '["or","status.neq.done,completed_at.gte.2026-12-07T19:00:00.000Z"]', tq);

  console.log('[Б] безопасность');
  await page.evaluate(() => { __db.cols.find(c => c.id === 'c4').name = '<img src=x onerror="window.__xss=1">'; return opLoad(true).then(opPaint); });
  await page.click('.op-lane[data-cid="c4"] .op-lh-m'); await page.click('#op-cm-layer .op-cm-i:has-text("Лимит")'); await page.waitForTimeout(100);
  ok('название колонки с разметкой — текстом в шапке и в окне, не выполняется', await page.evaluate(() => document.querySelector('.op-lane[data-cid="c4"] .op-lh-t b').textContent === '<img src=x onerror="window.__xss=1">'
    && document.querySelector('#op-cs h3').textContent === 'Колонка «<img src=x onerror="window.__xss=1">»' && !window.__xss));
  await page.evaluate(() => pd2Close());

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
