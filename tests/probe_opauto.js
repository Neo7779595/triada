/* probe_opauto — новая Планёрка, этап 6в-2: автоматизация колонок (docs/design/planner-ops.md, артборд ColSettings, раздел «Автоматизация»).

   База — память (op_fake), сегодня 14.12.2026 12:00 (Ташкент). Вошёл владелец Нур-Ислам (u1).
   Колонки как в probe_opboard плюс «Делаю» (c6, статус «В работе», между «В работе» и «На проверке»). Правила (посчитано на бумаге):
     Сегодня (c2)  — пускать, только если есть срок; попадает сюда: срок «завтра» (15.12), приоритет «срочно», чек-лист «Бриф, Смета»;
     В работе (c3) — набор «В работе»: попадает — таймер и «Мой день», уходит — таймер стоп;
     Делаю (c6)    — попадает сюда: помодоро 25 мин;
     Готово (c5)   — попадает сюда: закрыть все подзадачи.
   1) «Пакет документов к тендеру» (t1, дело, моё, срок 18.12, «срочно и важно», подзадач нет) Inbox → Сегодня:
      одной записью срок 2026-12-15, приоритет urgent, подзадачи [Бриф, Смета]; подсказка «— срок — 15 декабря, приоритет — срочно, чек-лист: +2»,
      «Правило колонки «Сегодня»»; «Отменить» — одной записью обратно: 2026-12-18, urgent_important, [].
   2) «Сверить акт с банком» (t2) без срока → Сегодня: условие «есть срок» выполнит правило — пустили, срок 15.12;
      «Отменить» — срок снова пустой, без правила в «Сегодня» не пускают — задача вернулась в Inbox.
   3) «Запуск кампании» (t6, проект, моя, «В работе», таймер стоит) В работе → Делаю: уходит — таймер не идёт, стоп не нужен;
      попадает — помодоро: projPatch timer_started + timer_plan_sec 1500; «запущено помодоро»; Ctrl+Z — таймер на паузу (timer_started null).
   4) Задача проекта, где правка полей запрещена: правило поля — «не хватило прав на поля задачи», перенос остаётся. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const { NOW, OP_FAKE } = require('./op_fake');

const SETUP = () => {
  const c = id => __db.cols.find(x => x.id === id);
  __db.cols.push({ id: 'c6', agency_id: 'AG', name: 'Делаю', status: 'active', idx: 2.5, created_at: '2026-12-01T00:00:00Z' });
  __db.cols.forEach(x => Object.assign(x, { wip_limit: null, gates: [], stale_days: null, done_days: null, automations: [] }));
  c('c2').gates = ['due'];
  c('c2').automations = [{ id: 'r1', on: 'enter', enabled: true, acts: [{ k: 'due', days: 1 }, { k: 'prio', v: 'urgent' }, { k: 'check', items: ['Бриф', 'Смета'] }] }];
  c('c3').automations = [{ id: 'r2', on: 'enter', enabled: true, acts: [{ k: 'timer', mode: 'timer' }, { k: 'day_add' }] }, { id: 'r3', on: 'leave', enabled: true, acts: [{ k: 'timer_stop' }] }];
  c('c6').automations = [{ id: 'r4', on: 'enter', enabled: true, acts: [{ k: 'timer', mode: 'pomodoro' }] }];
  c('c5').automations = [{ id: 'r5', on: 'enter', enabled: true, acts: [{ k: 'subs_done' }] }];
  __db.tasks.find(t => t.id === 't2').due_date = null;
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

  const lane = id => page.evaluate(id => Array.from(document.querySelectorAll('.op-lane[data-cid="' + id + '"] .op-card')).map(c => c.dataset.tid), id);
  const toast = () => page.evaluate(() => { const t = document.getElementById('op-atoast'); return t ? Array.from(t.querySelectorAll('.op-at-t>*')).map(x => x.textContent).join(' | ') : ''; });
  /* правило сработало как задумано: на экране ничего не выскакивает, для экранного диктора — строка; отмена — Ctrl+Z */
  const said = () => page.evaluate(() => (document.getElementById('pl-tlive') || {}).textContent || '');
  const undo = async ms => { await page.mouse.click(5, 5); await page.keyboard.press('Control+z'); await page.waitForTimeout(ms); };
  const calls = () => page.evaluate(() => __calls.map(c => c.slice(0, 3)));
  const reset = () => page.evaluate(() => { __calls = []; __toasts = []; });
  const key = async (tid, k) => { await page.focus('.op-card[data-tid="' + tid + '"]'); await page.keyboard.press(k); await page.waitForTimeout(150); };

  console.log('[1] правила поля: срок, приоритет, чек-лист');
  await reset(); await key('t1', 'Alt+ArrowRight');
  let c = await calls();
  ok('перенос в «Сегодня», потом одна запись правила: срок 2026-12-15, приоритет urgent, подзадачи «Бриф», «Смета»',
    c.length === 2 && c[0][0] === 'place' && c[0][2] === 'c2' && c[1][0] === 'updAgency'
    && JSON.stringify(c[1][2]) === JSON.stringify({ due_date: '2026-12-15', priority: 'urgent', subtasks: [{ title: 'Бриф', done: false }, { title: 'Смета', done: false }] }), c);
  ok('обычная работа правила не показывает плашку поверх доски; что изменилось, слышит диктор: срок — 15 декабря, приоритет — срочно, чек-лист: +2',
    (await toast()) === '' && (await said()) === '«Пакет документов к тендеру» — срок — 15 декабря, приоритет — срочно, чек-лист: +2. Ctrl+Z — отменить', [await toast(), await said()]);
  await reset(); await undo(150); c = await calls();
  ok('Ctrl+Z — одной записью как было: срок 18.12, «срочно и важно», подзадач нет; задача осталась в «Сегодня» (срок есть)',
    c.length === 1 && c[0][0] === 'updAgency' && JSON.stringify(c[0][2]) === JSON.stringify({ due_date: '2026-12-18', priority: 'urgent_important', subtasks: [] })
    && !(await toast()) && (await lane('c2')).includes('t1'), c);

  console.log('[2] условие входа выполнит правило; отмена возвращает задачу');
  await reset(); await key('t2', 'Alt+ArrowRight');
  ok('«Сверить акт» без срока пустили в «Сегодня» («есть срок» поставит правило): срок 15.12', (await lane('c2')).includes('t2')
    && await page.evaluate(() => opTaskById('t2').due_date === '2026-12-15'), await calls());
  await reset(); await undo(200); c = await calls();
  ok('Ctrl+Z: срок снова пустой, без правила в «Сегодня» не пускают — задача вернулась в Inbox (правила Inbox не сработали)',
    c.length === 2 && c[0][0] === 'updAgency' && c[0][2].due_date === null && c[1][0] === 'place' && c[1][2] === 'c1' && (await lane('c1')).includes('t2') && !(await toast()), c);
  ok('условие с правилами колонки: чек-лист без «закрыть подзадачи» добавит открытые — не пустим; «снять срок» при уходе — тоже', await page.evaluate(() => {
    const to = { gates: ['subs_done', 'due'], automations: [{ id: 'x', on: 'enter', enabled: true, acts: [{ k: 'check', items: ['А'] }] }] }, from = { name: 'Inbox', automations: [{ id: 'y', on: 'leave', enabled: true, acts: [{ k: 'due_clear' }] }] };
    return JSON.stringify(opGateMiss({ subtasks: [], due_date: '2026-12-20' }, to, null, false, from)); })
    === JSON.stringify(['закрыть подзадачи — чек-лист этой колонки добавит открытые', 'срок — его снимет правило колонки «Inbox»']));

  console.log('[3] таймер: помодоро при входе, Ctrl+Z');
  await page.evaluate(() => { const t = __db.tasks.find(x => x.id === 't6'); t.timer_started = null; return opLoad(true).then(opPaint); });
  await reset(); await key('t6', 'Alt+ArrowRight'); await page.waitForTimeout(150);
  const pp = await page.evaluate(() => __calls.filter(c => c[0] === 'projPatch').map(c => c[2]));
  ok('«Запуск кампании» в «Делаю»: место на доске, потом помодоро — timer_started и план 1500 с', (await lane('c6')).includes('t6') && pp.length === 1 && !!pp[0].timer_started && pp[0].timer_plan_sec === 1500, [await calls(), pp]);
  ok('помодоро по правилу запустилось без плашки', (await toast()) === '' && (await said()) === '«Запуск кампании «Новогоднее меню»» — запущено помодоро. Ctrl+Z — отменить', [await toast(), await said()]);
  await reset(); await page.mouse.click(5, 5); await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  ok('Ctrl+Z — помодоро на паузу (timer_started null), подсказка ушла', JSON.stringify(await page.evaluate(() => __calls.filter(c => c[0] === 'projPatch').map(c => c[2]))) === '[{"timer_started":null}]' && !(await toast()), await calls());

  await reset(); await page.evaluate(() => { OP.auUndo = { id: 't1', before: {}, after: {} }; document.addEventListener('keydown', opAuToastKey, true); return opAuRun(opTaskById('t1'), 'c2', 'c1', new Set(['due_date', 'priority', 'subtasks'])); });
  ok('следующий перенос снимает отмену у прошлой карточки', await page.evaluate(() => !OP.auUndo));
  ok('Ctrl+Z вне Планёрки правило не трогает: там отмена своя', await page.evaluate(() => { const f = window._agCurModule, u = window.opAuUndo; let n = 0; window.opAuUndo = () => { n++; }; window._agCurModule = () => 'projects'; OP.auUndo = { id: 't1' };
    const e = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true }); opAuToastKey(e); const off = n === 0 && !e.defaultPrevented; window._agCurModule = f; opAuToastKey(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true })); const on = n; window.opAuUndo = u; OP.auUndo = null; return off && on === 1; }));

  console.log('[3б] помодоро при смене статуса');
  await page.evaluate(() => { __db.cols.find(c => c.id === 'c3').automations[0].acts[0].mode = 'pomodoro'; return opLoad(true).then(opPaint); });
  await reset(); await key('t1', 'Alt+ArrowRight'); await page.waitForTimeout(150);
  const up1 = await page.evaluate(() => __calls.filter(c => c[0] === 'updAgency').map(c => c[2]));
  ok('«Пакет документов» из «Сегодня» в «В работе»: перенос запустил обычный таймер, правило перевело его в помодоро 1500 с',
    up1.length === 3 && up1[0].board_column_id === 'c3' && !!up1[0].timer_started && up1[1].timer_started === null && up1[2].timer_plan_sec === 1500 && !!up1[2].timer_started, up1);
  ok('помодоро и «Мой день» по правилу — без плашки', (await toast()) === '' && (await said()) === '«Пакет документов к тендеру» — запущено помодоро, взята в «Мой день». Ctrl+Z — отменить', [await toast(), await said()]);
  await reset(); await undo(200);
  ok('Ctrl+Z: из «Моего дня» убрали, помодоро на паузу', JSON.stringify(await page.evaluate(() => __calls.map(c => c[0] === 'updAgency' ? ['updAgency', c[2]] : [c[0], c[1]]))) === '[["dayDel","t1"],["updAgency",{"timer_started":null}]]',
    await page.evaluate(() => __calls));

  console.log('[4] нет прав на поля задачи проекта');
  await page.evaluate(() => { __db.tasks.find(t => t.id === 't3').due_date = null; window.__pp = OP_IO.projPatch;
    OP_IO.projPatch = async (id, p) => { if ('due_date' in p || 'priority' in p) { __calls.push(['projPatch!', id, p]); throw new Error('no_edit_permission'); } return __pp(id, p); }; return opLoad(true).then(opPaint); });
  await reset(); await key('t3', 'Alt+ArrowRight'); await page.waitForTimeout(150);
  c = await calls();
  ok('«Контент-план» без срока: в «Сегодня» пустило правило «срок», но срок и приоритет записать нельзя — чек-лист (его можно) записан отдельно, задача вернулась в Inbox',
    JSON.stringify(c.map(x => x[0] + ':' + (x[2] && x[2].length < 5 ? x[2] : Object.keys(x[2] || {}).join('+')))) === JSON.stringify(['place:c2', 'projPatch!:due_date+priority', 'projPatch:subtasks', 'place:c1'])
    && (await lane('c1')).includes('t3'), c);
  ok('подсказка говорит, чего не хватило и куда задача вернулась; «Отменить» нет', (await toast()) === '«Контент-план на январь» — не хватило прав: срок, приоритет, чек-лист: +2, без правила в «Сегодня» не пускают — вернулась в «Inbox» | Правило колонки «Сегодня»'
    && !(await page.evaluate(() => document.querySelector('#op-atoast .op-at-u'))), await toast());
  await page.evaluate(() => { OP_IO.projPatch = __pp; opAuToastHide(); });

  console.log('[5] окно: раздел «Автоматизация»');
  await page.click('.op-lane[data-cid="c3"] .op-lh-m');
  ok('в меню «В работе» первым пунктом — «Автоматизация… 2 правила»', (await page.evaluate(() => Array.from(document.querySelector('#op-cm-layer .op-cm-i').children).map(x => x.textContent).filter(Boolean).join(' '))) === 'Автоматизация… 2 правила');
  await page.keyboard.press('Escape');
  await page.click('.op-lane[data-cid="c1"] .op-lh-m'); await page.click('#op-cm-layer .op-cm-i:has-text("Автоматизация")'); await page.waitForTimeout(150);
  const W = () => page.evaluate(() => { const m = document.getElementById('op-cs'); const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return m ? { tabs: Array.from(m.querySelectorAll('.op-cs-tab')).map(t), first: m.querySelector('.op-cs-sec').id, rules: Array.from(m.querySelectorAll('.op-au-rule')).map(r => t(r.querySelector('.op-au-rt')) + ': ' + Array.from(r.querySelectorAll('.op-au-at b')).map(t).join(', ')),
      pres: Array.from(m.querySelectorAll('.op-au-pre')).map(t), focus: document.activeElement && document.activeElement.dataset.au } : null; });
  let w = await W();
  ok('Inbox: первая вкладка «Автоматизация нет», первый раздел — автоматизация, правил нет, три набора', w.tabs[0] === 'Автоматизация нет' && w.first === 'op-cs-auto' && !w.rules.length
    && w.pres.join('|') === '«В работе»|«Готово»|«На проверке»', w);
  await page.click('#op-cs [data-au="pre-done"]'); w = await W();
  ok('набор «Готово» — правило «попадает сюда: стоп таймера, закрыть подзадачи», набор отмечен', w.rules.join('|') === 'Когда задача попадает сюда: Остановить таймер и записать время, Закрыть все подзадачи' && w.pres[1] === '✓ «Готово»', w);
  await page.click('#op-cs [data-au="pre-work"]'); w = await W();
  ok('другой набор поверх своих правил — сначала спрашиваем: «Заменить правила на «В работе»?», правила прежние', w.pres[0] === 'Заменить правила на «В работе»?' && w.rules.length === 1, w);
  await page.click('#op-cs [data-au="new"]'); await page.click('#op-cs .op-au-mi:has-text("уходит")'); await page.waitForTimeout(50);
  await page.click('#op-cs [data-au="add-1"]');
  const menu = await page.evaluate(() => ({ groups: Array.from(document.querySelectorAll('#op-cs .op-au-mgl')).map(x => x.textContent), timer: document.querySelector('#op-cs .op-au-mi.off small') && document.querySelector('#op-cs .op-au-mi.off small').textContent }));
  ok('меню действий правила «уходит отсюда»: без «Порядка в колонке»; таймер в колонке «Ожидания» — недоступен («только при входе в «В работе»»)',
    menu.groups.join('|') === 'Время|План|Поля задачи|Подзадачи' && menu.timer === 'только при входе в «В работе»', menu);
  await page.click('#op-cs .op-au-mi:has-text("Снять срок")'); w = await W();
  ok('добавили «Снять срок» во второе правило', w.rules[1] === 'Когда задача уходит отсюда: Снять срок', w);
  await reset(); await page.click('#op-cs .op-btn:has-text("Сохранить")'); await page.waitForTimeout(150);
  const saved = await page.evaluate(() => __calls.filter(c => c[0] === 'colUpd').map(c => [c[1], c[2].automations.map(r => ({ on: r.on, enabled: r.enabled, acts: r.acts }))]));
  ok('«Сохранить» — одной записью правила Inbox: попадает — стоп таймера и закрыть подзадачи; уходит — снять срок',
    JSON.stringify(saved) === JSON.stringify([['c1', [{ on: 'enter', enabled: true, acts: [{ k: 'timer_stop' }, { k: 'subs_done' }] }, { on: 'leave', enabled: true, acts: [{ k: 'due_clear' }] }]]]), saved);

  await page.evaluate(() => opCsOpen('c2', 'auto')); w = await W();
  ok('правило «Сегодня» в окне: срок, приоритет, чек-лист — с выбором «Завтра», «Срочно» и пунктами', w.rules[0] === 'Когда задача попадает сюда: Поставить срок, Поставить приоритет, Добавить чек-лист'
    && await page.evaluate(() => document.querySelector('#op-cs .op-au-seg[aria-label="Срок"] .on').textContent === 'Завтра' && document.querySelector('#op-cs .op-au-seg[aria-label="Приоритет"] .on').textContent === 'Срочно'
      && document.querySelector('#op-cs .op-au-in').value === 'Бриф, Смета'), w);
  await page.fill('#op-cs .op-au-in', 'Бриф, Смета, Счёт'); await page.click('#op-cs .op-btn:has-text("Сохранить")'); await page.waitForTimeout(150);
  const chk = await page.evaluate(() => __calls.filter(c => c[0] === 'colUpd').pop());
  ok('пункты чек-листа ввели и сразу «Сохранить» — первым же щелчком записано: Бриф, Смета, Счёт', chk && chk[1] === 'c2' && JSON.stringify(chk[2].automations[0].acts[2].items) === '["Бриф","Смета","Счёт"]' && !(await W()), chk);
  await page.evaluate(() => opCsOpen('c2', 'auto'));
  await page.click('#op-cs .op-au-seg[aria-label="Срок"] button:has-text("+N")'); await page.click('#op-cs [data-au="dp-0-0"]');
  ok('«+N дн.» — 3 дня, «+» — 4', await page.evaluate(() => document.querySelector('#op-cs .op-au-step span').textContent === '4' && OP.cs.rules[0].acts[0].days === 4));
  await page.click('#op-cs [data-au="sw-0"]');
  ok('выключатель правила — выкл.', await page.evaluate(() => OP.cs.rules[0].enabled === false && document.querySelector('#op-cs [data-au="sw-0"]').getAttribute('aria-checked') === 'false'));
  await page.click('#op-cs [data-au="del-0"]');
  ok('удаление — вторым нажатием: сначала «Удалить?»', await page.evaluate(() => OP.cs.rules.length === 1 && document.querySelector('#op-cs [data-au="del-0"]').textContent === 'Удалить?'));
  await page.click('#op-cs [data-au="del-0"]');
  ok('второе нажатие — правила нет', await page.evaluate(() => OP.cs.rules.length === 0));
  await page.click('#op-cs .op-btn:has-text("Отмена")');
  ok('«Отмена» — в колонке правило как было (с сохранённым чек-листом)', await page.evaluate(() => opAuRules(opCol('c2')).length === 1 && opAuRules(opCol('c2'))[0].acts[0].days === 1 && opAuRules(opCol('c2'))[0].acts[2].items.length === 3));

  console.log('[П] права и безопасность');
  await page.evaluate(() => { __me.role = 'member'; opCsOpen('c3', 'auto'); }); w = await W();
  ok('сотрудник видит правила «В работе», но без наборов, «+ Действие», «+ Правило» и ✕; выключатель недоступен', w.rules.length === 2 && !w.pres.length
    && await page.evaluate(() => !document.querySelector('#op-cs .op-au-add,#op-cs .op-au-new') && document.querySelector('#op-cs [data-au="sw-0"]').disabled && !document.querySelector('#op-cs [data-au^="x-"]')), w);
  await page.evaluate(() => { opAuToggle(0); opAuPreset('done'); });
  ok('и вызовы мимо экрана ничего не меняют', await page.evaluate(() => OP.cs.rules.length === 2 && OP.cs.rules[0].enabled));
  await page.evaluate(() => { pd2Close(); __me.role = 'agency_owner'; });
  ok('правило с неправильным действием из базы отброшено, не ломает окно', await page.evaluate(() => JSON.stringify(opAuRules({ automations: [{ id: 'a', on: 'enter', acts: [{ k: 'rm -rf' }, { k: 'top' }] }, { id: 'b', on: 'leave', acts: [{ k: 'top' }] }, 'x'] }).map(r => r.acts)) === '[[{"k":"top"}],[]]'));
  await page.evaluate(() => { __db.tasks.push(Object.assign({}, __db.tasks[0], { id: 'x1', title: '<img src=x onerror="window.__xss=1">', board_column_id: 'c1', board_pos: 9999, due_date: '2026-12-20' })); return opLoad(true).then(opPaint); });
  await key('x1', 'Alt+ArrowRight');
  await page.evaluate(() => opAuToast({ gone: true }, '<img src=x onerror="window.__xss=1">', ['не получилось записать: срок'], [OP.cols[0]])); await page.waitForTimeout(150);
  ok('название задачи с разметкой в плашке о сбое — текстом', (await toast()).startsWith('«<img src=x onerror="window.__xss=1">»') && !(await page.evaluate(() => window.__xss)), await toast());

  ok('ошибок на странице нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
