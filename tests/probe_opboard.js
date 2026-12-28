/* probe_opboard — новая Планёрка (операционка агентства), этап 2: доска (docs/design/planner-ops.md, раздел 2.1, артборд Main).

   С этапа 6г — у всех, без флажка. База подменена: OP_IO — память. Сегодня 14.12.2026 12:00 (Ташкент).
   Вошёл владелец Нур-Ислам (u1); в команде Мираншах (u2) и Стажёр (u3).
   Колонки: Inbox (Ожидание) · Сегодня (Ожидание) · В работе · На проверке (На утверждении) · Готово.
   Задачи (посчитано на бумаге), без задачи архивного проекта:
     Inbox: «Пакет документов к тендеру» (дело, Тендеры, участники, Нур-Ислам, срок 18 дек, срочно и важно),
            «Сверить акт с банком» (дело, Банк, участники, Мираншах, 16 дек, срочно), «Контент-план на январь» (DeTroyd Smart, Стажёр, 20 дек, 0/4);
     Сегодня: «Съёмка рилс — 3 ролика» (DeTroyd Smart, Нур-Ислам и Мираншах, сегодня 15:00, 1/3), «Созвон с юристом…» (дело, команда, Мираншах, срок 13 дек — просрочено);
     В работе: «Запуск кампании «Новогоднее меню»» (DeTroyd System, Нур-Ислам, сегодня 18:00, таймер с 10:35:50 → 1:24:10, срочно и важно),
               «Обновить коммерческое предложение» (дело, команда, Стажёр, 17 дек, важно, 2/5);
     На проверке: «Макеты сторис ×6» (DeTroyd Smart, Мираншах, 15 дек); Готово: «Оплатить аренду офиса» (дело), «Отчёт за ноябрь» (DTR SYSTEM).
   Счётчик: всего 10 · Ожидание 5 · В работе 2 · На утверждении 1 · Готово 2 · просрочено 1 · срок сегодня 2 · проекты 5 · агентство 5; открытых 8.
   Колонки: 3 · 2 · 2 · 1 · 2. «Мой день»: Нур-Ислам — исполнитель трёх задач (☀ у трёх), «Запуск кампании» уже в плане дня. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const { NOW, OP_FAKE } = require('./op_fake');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  /* в браузере остались ключи прежней Планёрки — при загрузке кабинет их убирает, свои ключи новой не трогает */
  await page.addInitScript(() => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    localStorage.setItem('pl-ops', '1'); localStorage.setItem('pl.pause.u1', '{"task_id":"old"}'); localStorage.setItem('pl.view.u1', 'day'); localStorage.setItem('pl-ops-view:u1', 'board'); });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(300);

  const S = () => page.evaluate(() => {
    const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const w = document.querySelector('#content-ag .op-wrap');
    if (!w) return null;
    const lanes = Array.from(w.querySelectorAll('.op-lane')).map(l => ({ name: t(l.querySelector('.op-lh-t b')), st: t(l.querySelector('.op-lh-t small')), n: t(l.querySelector('.op-lh-n')),
      cards: Array.from(l.querySelectorAll('.op-card')).map(c => c.dataset.tid), add: !!l.querySelector('.op-add') }));
    const ind = w.querySelector('.op-ind');
    return { lanes, ind: t(ind), indLbl: ind && ind.getAttribute('aria-label'), over: t(w.querySelector('.op-ind-o')), pop: t(w.querySelector('.op-pop[role=dialog]')),
      chip: t(w.querySelector('.op-chip')), seg: Array.from(w.querySelectorAll('.op-seg[aria-label="Чьи задачи"] .op-btn')).map(t),
      suns: Array.from(w.querySelectorAll('.op-sun')).map(s => s.closest('.op-card').dataset.tid + (s.classList.contains('on') ? '+' : '')),
      card: id => null, h1: t(document.querySelector('#content-ag h1')), colsBtn: t(w.querySelector('.op-cols-btn')) };
  });
  const card = (id) => page.evaluate((id) => { const c = document.querySelector('.op-card[data-tid="' + id + '"]'); const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const parts = e => e ? Array.from(e.children).map(t).filter(Boolean).join(' ') : '';
    return c ? { kind: parts(c.querySelector('.op-ck')), title: t(c.querySelector('.op-ct')), foot: parts(c.querySelector('.op-cf')), subs: t(c.querySelector('.op-sb-t .num')), who: Array.from(c.querySelectorAll('.op-av')).map(a => a.textContent + ':' + a.title), cls: c.className } : null; }, id);

  ok('ключи прежней Планёрки (флажок, вид, пауза с номером личного дела) убраны, вид новой — на месте', await page.evaluate(() =>
    localStorage.getItem('pl-ops') === null && localStorage.getItem('pl.pause.u1') === null && localStorage.getItem('pl.view.u1') === null && localStorage.getItem('pl-ops-view:u1') === 'board'));
  console.log('[Д] доска');
  let s = await S();
  ok('раздел «Планёрка» открывает доску агентства', !!s, s);
  ok('пять колонок: Inbox · Сегодня · В работе · На проверке · Готово, у каждой подпись статуса', s && s.lanes.map(l => l.name + '/' + l.st).join('|')
    === 'Inbox/статус «Ожидание»|Сегодня/статус «Ожидание»|В работе/статус «В работе»|На проверке/статус «На утверждении»|Готово/статус «Готово»', s && s.lanes);
  ok('в колонках 3 · 2 · 2 · 1 · 2 задачи; задача архивного проекта не показана', s && s.lanes.map(l => l.n).join('·') === '3·2·2·1·2' && s.lanes.map(l => l.cards.length).join('·') === '3·2·2·1·2'
    && !s.lanes.some(l => l.cards.includes('t11')), s && s.lanes.map(l => l.n));
  ok('порядок в колонке — по месту: Inbox — тендер, банк, контент-план', s && s.lanes[0].cards.join(',') === 't1,t2,t3', s && s.lanes[0].cards);
  ok('«+ Новая задача» — только в Inbox', s && s.lanes.map(l => l.add ? 1 : 0).join('') === '10000', s && s.lanes.map(l => l.add));
  ok('заголовок «Планёрка» — только для диктора, на месте — индикатор', s && s.h1 === 'Планёрка — доска' && !!s.ind, s && s.h1);
  ok('кнопка «Колонки доски» на месте', s && s.colsBtn === 'Колонки доски', s && s.colsBtn);

  console.log('[И] индикатор');
  ok('индикатор: «8 задач» (незакрытые; две сделанные не в счёт), красная метка просроченных — 1', s && /^8\s?задач/.test(s.ind) && s.over === '1', s && s.ind);
  ok('подпись для диктора: «Незакрытых задач: 8, просрочено: 1»', s && s.indLbl === 'Незакрытых задач: 8, просрочено: 1', s && s.indLbl);
  await page.click('.op-ind'); s = await S();
  ok('по нажатию — окошко: незакрытых 8; Ожидание 5 · В работе 2 · На утверждении 1; просрочено 1 · сегодня 2 · проекты 4 · агентство 4; Готово за неделю 2',
    s && s.pop.replace(/ /g, '').indexOf('Незакрытыхзадач8Ожидание5Вработе2Наутверждении1Просрочено1Сроксегодня2Задачипроектов4Делаагентства4Готовозанеделю2') === 0, s && s.pop);
  await page.click('.op-pop-r:has-text("Просрочено")'); s = await S();
  ok('строка «Просрочено» — на доске только «Созвон с юристом» (в «Сегодня»), рядом плашка «Просрочено ✕»',
    s && s.lanes.map(l => l.cards.join(',')).join('|') === '|t5|||' && s.chip === 'Просрочено ✕' && s.lanes[1].n === '1', s && s.lanes);
  await page.click('.op-chip'); s = await S();
  ok('нажали плашку — фильтр снят, снова 10 задач по колонкам', s && s.lanes.map(l => l.cards.length).join('·') === '3·2·2·1·2' && !s.chip, s && s.lanes.map(l => l.cards.length));
  await page.click('.op-ind'); await page.click('.op-pop-r:has-text("Дела агентства")'); s = await S();
  ok('строка «Дела агентства» — фильтр индикатора: тендер, банк | созвон | КП | — | аренда, плашка «Дела агентства ✕», переключатель «Все» не тронут',
    s && s.lanes.map(l => l.cards.join(',')).join('|') === 't1,t2|t5|t7||t9' && s.chip === 'Дела агентства ✕' && s.seg[0] === 'Все 8', s && [s.lanes.map(l => l.cards), s.chip, s.seg]);
  await page.click('.op-dd button:has-text("Ответственный")'); await page.click('.op-dd .op-pop-r:has-text("Мираншах")'); await page.click('.op-ind'); s = await S();
  ok('счётчик — по включённым фильтрам: у Мираншаха 4 незакрытых (банк, съёмка, созвон, сторис) — проекты 2, агентство 2',
    s && /^Незакрытыхзадач4/.test(s.pop.replace(/ /g, '')) && /Задачипроектов2Делаагентства2/.test(s.pop.replace(/ /g, '')), s && s.pop);
  await page.click('.op-lane[data-cid="c4"] .op-lh-t'); await page.click('.op-dd button:has-text("Ответственный")'); await page.click('.op-dd .op-pop-r:has-text("Все")');
  await page.click('.op-chip'); await page.click('.op-ind'); s = await S();
  await page.click('.op-lane[data-cid="c4"] .op-lh-t'); s = await S();
  ok('щелчок мимо закрывает окошко индикатора', s && !s.pop, s && s.pop);
  ok('плашку сняли — снова 3 · 2 · 2 · 1 · 2', s && s.lanes.map(l => l.cards.length).join('·') === '3·2·2·1·2', s && s.lanes.map(l => l.cards.length));
  await page.click('.op-ind'); await page.keyboard.press('Escape'); s = await S();
  ok('Esc закрывает окошко индикатора', s && !s.pop, s && s.pop);

  console.log('[К] карточки');
  ok('переключатель: Все 8 · Проекты 4 · Агентство 4', s && s.seg.join('|') === 'Все 8|Проекты 4|Агентство 4', s && s.seg);
  let c6 = await card('t6'), c1 = await card('t1'), c3 = await card('t3'), c5 = await card('t5'), c4 = await card('t4');
  ok('задача проекта: метка проекта, «сегодня · 18:00», идущий таймер «1 ч 24 мин» (часы и минуты), «Срочно и важно», аватар НИ — Нур-Ислам',
    c6 && c6.kind === 'DeTroyd System' && /^сегодня · 18:00 1 ч 24 мин Срочно и важно/.test(c6.foot) && c6.who.join() === 'НИ:Нур-Ислам', c6);
  ok('дело агентства: «Агентство · Тендеры · участники», срок «18 дек»', c1 && c1.kind === 'Агентство · Тендеры · участники' && /18 дек/.test(c1.foot), c1);
  ok('подзадачи — своей строкой «Подзадачи 0/4», срок «20 дек», без ☀ (не моя)', c3 && c3.subs === 'Подзадачи 0/4' && /^20 дек/.test(c3.foot) && c3.who.join() === 'СТ:Стажёр', c3);
  ok('просроченная: «просрочено · 13 дек», красноватая рамка; командное дело без «участники»',
    c5 && /просрочено · 13 дек/.test(c5.foot) && /over-d/.test(c5.cls) && c5.kind === 'Агентство · Юридическое', c5);
  ok('у задачи двух исполнителей — оба аватара', c4 && c4.who.join() === 'НИ:Нур-Ислам,МИ:Мираншах', c4);
  ok('☀ — только на моих задачах (3), «Запуск кампании» в плане на сегодня, «Съёмка» — только во вчерашнем (не горит)', s && s.suns.sort().join(',') === 't1,t4,t6+', s && s.suns);
  const dayN = () => page.evaluate(() => (document.querySelector('.op-vseg .op-n') || {}).textContent || '');
  ok('«Мой день 2»: мои на сегодня — съёмка и запуск кампании', (await dayN()) === '2', await dayN());
  await page.click('.op-card[data-tid="t1"] .op-sun'); s = await S();
  ok('положил тендер в план дня — «Мой день 3»', (await dayN()) === '3', await dayN());
  ok('☀ на тендере — в план дня на сегодня, кнопка подсвечена', s && s.suns.includes('t1+') && (await page.evaluate(() => JSON.stringify(__calls.filter(c => c[0] === 'dayAdd')))) === '[["dayAdd","t1","2026-12-14"]]', s && s.suns);
  /* запись со вчера: раньше первое нажатие молча стирало её, и кнопка казалась сломанной */
  const sun = async (id) => { await page.evaluate(() => { __calls.length = 0; window.__sunT = []; if (!window.__toast0) { window.__toast0 = toast; window.toast = (m, ...a) => { __sunT.push(String(m)); return __toast0(m, ...a); }; } });
    await page.click('.op-card[data-tid="' + id + '"] .op-sun'); const now = await page.evaluate(id => document.querySelector('.op-card[data-tid="' + id + '"] .op-sun').classList.contains('on'), id); await page.waitForTimeout(120);
    return page.evaluate(now => ({ now, calls: __calls.filter(c => /^day/.test(c[0])).map(c => c.slice(0, 2).join(':')).join(), say: __sunT.join('|') }), now); };
  const s1 = await sun('t4'), s2 = await sun('t4'), s3 = await sun('t1'), s4 = await sun('t1');
  ok('☀ на задаче из вчерашнего плана: первое нажатие берёт на сегодня, второе убирает; у срока «сегодня» сказано, почему она остаётся',
    s1.now && s1.calls === 'dayAdd:t4' && /^Уже в «Моём дне»/.test(s1.say) && !s2.now && s2.calls === 'dayDel:t4' && /^Останется в «Моём дне»/.test(s2.say), [s1, s2]);
  ok('☀ ещё раз — задача ушла из «Моего дня», третье нажатие вернуло', !s3.now && s3.calls === 'dayDel:t1' && s3.say === 'Убрано из «Моего дня»' && s4.now && s4.calls === 'dayAdd:t1' && s4.say === 'Добавлено в «Мой день»' && (await dayN()) === '3', [s3, s4]);
  await page.click('.op-card[data-tid="t3"] .op-ct');   /* по названию: строка подзадач у карточки — своя кнопка */
  ok('нажали задачу проекта — открывается окно задачи здесь же, в проект не уводит (подробно — probe_opprtask)',
    (await page.evaluate(() => JSON.stringify(__dl))) === '[]' && (await page.evaluate(() => { const m = document.getElementById('op-tw'); return !!m && m.querySelector('[aria-label="Чья задача"] .op-btn[aria-pressed="true"]').textContent.trim(); })) === 'Задача проекта', await page.evaluate(() => __dl));
  await page.evaluate(() => opTwClose());

  console.log('[Ф] фильтры');
  await page.click('.op-dd button:has-text("Ответственный")'); await page.click('.op-dd .op-pop-r:has-text("Стажёр")'); s = await S();
  ok('Ответственный: Стажёр — контент-план | — | КП | — | отчёт', s && s.lanes.map(l => l.cards.join(',')).join('|') === 't3||t7||t10', s && s.lanes.map(l => l.cards));
  await page.click('.op-dd button:has-text("Ответственный")'); await page.click('.op-dd .op-pop-r:has-text("Все")');
  await page.focus('#op-s'); await page.keyboard.type('б'); await page.keyboard.press('Backspace');
  await page.waitForFunction(() => document.getElementById('op-s').closest('.op-search').getAnimations().length === 0, null, { timeout: 2000 }).catch(() => {});   /* рамка проявляется плавно */
  const fr = await page.evaluate(() => { const i = document.getElementById('op-s'), l = i.closest('.op-search'), ci = getComputedStyle(i), cl = getComputedStyle(l);
    return { inner: ci.outlineStyle, innerRing: ci.boxShadow, innerEdge: ci.borderTopStyle === 'none' || ci.borderTopColor === 'rgba(0, 0, 0, 0)', ring: cl.boxShadow !== 'none', edge: (() => { const q = document.createElement('i'); q.style.color = 'var(--accent-line)'; l.appendChild(q); const v = getComputedStyle(q).color; q.remove(); return cl.borderTopColor === v && v !== 'rgba(0, 0, 0, 0)'; })() };   /* рамка — общим токеном --accent-line, как у быстрого ввода */ });
  ok('поиск в фокусе: у текста ни рамки, ни кольца, ни обводки — рамка и свечение только у всего поля', fr.inner === 'none' && fr.innerRing === 'none' && fr.innerEdge && fr.ring && fr.edge, fr);
  await page.fill('#op-s', 'банк'); await page.waitForTimeout(300); s = await S();
  ok('поиск «банк» — только «Сверить акт с банком», поле не теряет фокус', s && s.lanes.map(l => l.cards.join(',')).join('|') === 't2||||'
    && await page.evaluate(() => document.activeElement && document.activeElement.id === 'op-s'), s && s.lanes.map(l => l.cards));
  await page.fill('#op-s', ''); await page.waitForTimeout(300);
  await page.click('.op-dd button:has-text("Приоритет")'); await page.click('.op-dd .op-pop-r:has-text("Срочно и важно")'); s = await S();
  ok('Приоритет: срочно и важно — тендер и запуск кампании', s && s.lanes.map(l => l.cards.join(',')).join('|') === 't1||t6||', s && s.lanes.map(l => l.cards));
  await page.click('.op-dd button:has-text("Приоритет")'); await page.click('.op-dd .op-pop-r:has-text("Все")'); s = await S();

  console.log('[П] перенос');
  const calls = () => page.evaluate(() => { const c = __calls.filter(x => x[0] !== 'load' && x[0] !== 'loadTasks' && x[0] !== 'dayAdd'); __calls.length = 0; return c; });
  await calls();
  await page.evaluate(() => opMove('t2', 'c3', null));
  let cl = await calls();
  ok('дело «Сверить акт» в «В работе»: одна запись — колонка, место в конце (2048 + 1024), запущен рабочий таймер',
    cl.length === 1 && cl[0][0] === 'updAgency' && cl[0][2].board_column_id === 'c3' && cl[0][2].board_pos === 3072 && /^2026-12-14T07:00:00/.test(cl[0][2].timer_started || ''), cl);
  await page.evaluate(() => opMove('t3', 'c2', null));
  cl = await calls();
  ok('задача проекта из Inbox в «Сегодня» (тот же статус) — только место на доске: 2048 + 1024', cl.length === 1 && cl[0][0] === 'place' && cl[0][2] === 'c2' && cl[0][3] === 3072, cl);
  await page.evaluate(() => opMove('t3', 'c3', 't6'));
  cl = await calls();
  ok('задача проекта в «В работе» перед «Запуском кампании» — смена статуса путём проекта, затем место ((1024 − 2048) + 1024) / 2 = 0',
    cl.length === 2 && cl[0].join() === 'moveProject,t3,active' && cl[1][0] === 'place' && cl[1][2] === 'c3' && cl[1][3] === 0, cl);
  await page.evaluate(() => { window.__toasts = []; return opMove('t1', 'c4', null); });
  cl = await calls();
  /* Подробно — probe_oprv.js; здесь — что без выбора ничего не пишется. */
  ok('в «На проверке» перетаскиванием — сначала окно «Кто проверит работу?», записей до выбора нет',
    cl.length === 0 && (await page.evaluate(() => !!document.querySelector('#ov-pd2.on .modal.pkrv'))), await page.evaluate(() => __toasts));
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__placeFail = true; window.__toasts = []; return opMove('t4', 'c1', null); });
  cl = await calls();
  ok('база не пустила — понятная подсказка и доска перечитана из базы', (await page.evaluate(() => __toasts.join('|'))) === 'Эту карточку переставить нельзя — нет прав на задачу'
    && (await page.evaluate(() => OP.tasks.find(t => t.id === 't4').board_column_id)) === 'c2', await page.evaluate(() => __toasts));
  await page.evaluate(() => { window.__placeFail = false; window.__toasts = []; return opMove('t8', 'c5', null); });
  cl = await calls();
  ok('с утверждения перетаскиванием не снять — решение за проверяющим, записей нет', cl.length === 0
    && (await page.evaluate(() => __toasts.join('|'))).indexOf('С утверждения задачу снимает решение проверяющего') >= 0, await page.evaluate(() => __toasts));
  await page.evaluate(() => { window.__toasts = []; window.__mpSave = OP_IO.moveProject; OP_IO.moveProject = async () => { __calls.push(['moveProject-fail']); throw new Error('op_shown'); }; return opMove('t10', 'c3', null); });
  cl = await calls();
  ok('путь проекта отказал (сам показал причину) — доска своей второй подсказки не добавляет и перечитана', (await page.evaluate(() => __toasts.length)) === 0
    && cl.some(c => c[0] === 'moveProject-fail') && (await page.evaluate(() => OP.tasks.find(t => t.id === 't10').board_column_id)) === 'c5', [cl, await page.evaluate(() => __toasts)]);
  await page.evaluate(() => { OP_IO.moveProject = window.__mpSave; });
  await page.focus('.op-card[data-tid="t5"]'); await page.keyboard.press('Alt+ArrowLeft'); await page.waitForTimeout(150);
  cl = await calls();
  ok('с клавиатуры: Alt+← на «Созвоне» — в Inbox (тот же статус), фокус остался на карточке', cl.length === 1 && cl[0][0] === 'place' && cl[0][1] === 't5' && cl[0][2] === 'c1'
    && await page.evaluate(() => document.activeElement && document.activeElement.dataset.tid === 't5'), cl);
  await page.evaluate(() => { opMove('t5', 'c2', null); });
  await page.waitForTimeout(100); await calls();

  console.log('[Р] реальное время');
  await page.fill('#op-q', 'Черновик'); await page.focus('#op-q');
  await page.evaluate(() => { __db.tasks.find(t => t.id === 't7').title = 'КП обновлено'; __rt('project_tasks'); }); await page.waitForTimeout(600);
  ok('событие из базы — доска перечитала задачи, недописанная строка и фокус на месте',
    (await card('t7')).title === 'КП обновлено' && await page.evaluate(() => document.activeElement.id === 'op-q' && document.activeElement.value === 'Черновик')
    && (await page.evaluate(() => __calls.filter(c => c[0] === 'load').length)) === 0 && (await page.evaluate(() => __calls.filter(c => c[0] === 'loadTasks').length)) === 1, await page.evaluate(() => __calls));
  await page.fill('#op-q', '');
  await page.evaluate(() => { window.__curSave = window._agCurModule; window._agCurModule = () => 'projects'; __db.tasks.find(t => t.id === 't7').title = 'КП отправлено'; __rt('project_tasks'); });
  await page.waitForTimeout(600);
  const staleNow = await page.evaluate(() => OP.stale);
  await page.evaluate(() => { window._agCurModule = window.__curSave; renderPlanner(); }); await page.waitForTimeout(300);
  ok('событие, пока человек в другом разделе, — доска помечена устаревшей; вернулся — свежая', staleNow === true && (await card('t7')).title === 'КП отправлено' && (await page.evaluate(() => OP.stale)) === false, staleNow);

  console.log('[Б] быстрая строка');
  await page.fill('#op-q', 'Позвонить в банк'); await page.press('#op-q', 'Enter'); await page.waitForTimeout(150);
  cl = await calls();
  ok('«Позвонить в банк» + Enter — дело агентства себе в Inbox, видят участники', cl.length === 1 && cl[0][0] === 'addAgency'
    && ((r) => { const srt = o => JSON.stringify(Object.keys(o).sort().reduce((a, k) => (a[k] = o[k], a), {}));
      return srt(r) === srt({ title: 'Позвонить в банк', assignee_id: 'u1', assignees: ['u1'], visibility: 'participants', board_column_id: 'c1',
        description: null, subtasks: [], attachments: [], due_date: null, due_time: null, priority: null, difficulty: null, direction_id: null }); })(cl[0][1]), cl);
  s = await S();
  ok('новое дело сразу на доске (в Inbox: тендер и новое — остальное уже перенесли), поле пустое и в фокусе', s && s.lanes[0].cards.join(',') === 't1,n11' && await page.evaluate(() => document.activeElement.id === 'op-q' && document.activeElement.value === ''), s && s.lanes[0].cards);

  console.log('[О] окно «Колонки доски»');
  await page.click('.op-cols-btn');
  const W = () => page.evaluate(() => { const m = document.getElementById('op-cw'); const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return m ? { cov: Array.from(m.querySelectorAll('.op-cw-cov>div')).map(t), rows: Array.from(m.querySelectorAll('.op-cw-row')).map(r => ({ name: r.querySelector('input').value,
      sel: r.querySelector('.op-cw-stb').disabled, del: r.querySelector('[aria-label="Удалить колонку"]').disabled, n: t(r.querySelector('.op-cw-n')) })), save: !!Array.from(m.querySelectorAll('button')).find(x => /Сохранить/.test(x.textContent)) } : null; });
  let w = await W();
  ok('сверху — колонок у каждого статуса: Ожидание 2 · В работе 1 · На утверждении 1 · Готово 1', w && w.cov.join('|') === 'Ожидание2 колонки|В работе1 колонка|На утверждении1 колонка|Готово1 колонка', w && w.cov);
  ok('удалить можно только Inbox и «Сегодня»; статус не сменить ни у одной (все заняты или последние)',
    w && w.rows.map(r => r.del ? 0 : 1).join('') === '11000' && w.rows.every(r => r.sel), w && w.rows);
  await page.evaluate(() => { opCwName(1, 'Сегодня важное'); opCwAdd(); opCwKey({ altKey: true, key: 'ArrowDown', preventDefault() {} }, 0); });
  const cwx = await page.evaluate(() => { const m = document.getElementById('op-cw'), r = m.getBoundingClientRect();
    return { native: m.querySelectorAll('select,input[type=checkbox]').length, rules: !!m.querySelector('.op-cw-rules'), list: getComputedStyle(m.querySelector('.op-cw-list')).overflowY, fits: r.bottom <= innerHeight }; });
  ok('окно колонок: без системных списков и галочек, без правил под списком; список колонок листается внутри, окно — на экране', cwx.native === 0 && !cwx.rules && cwx.list === 'auto' && cwx.fits, cwx);
  await page.click('#op-cw .op-cw-stb[data-st="5"]'); await page.waitForTimeout(100);
  const stl = await page.evaluate(() => Array.from(document.querySelectorAll('#ov-pd2 .op-cw-stl .op-cw-sto')).map(x => x.textContent + (x.getAttribute('aria-selected') === 'true' ? '*' : '')).join('|'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  ok('у новой пустой колонки — свой список статусов (Ожидание выбрано); Esc закрыл список, окно на месте', stl === 'Ожидание*|В работе|На утверждении|Готово' && !(await page.$('#ov-pd2 .op-cw-stl')) && !!(await page.$('#op-cw')), stl);
  await page.click('#op-cw .op-cw-stb[data-st="5"]'); await page.click('#ov-pd2 .op-cw-sto[data-k="done"]'); await page.waitForTimeout(100);
  const st5 = await page.evaluate(() => OP.cw.rows[5].status + '|' + document.querySelector('#op-cw .op-cw-stb[data-st="5"] span').textContent.trim());
  ok('выбрали «Готово» — статус колонки «Готово»', st5 === 'done|Готово', st5);
  await page.click('#op-cw .op-cw-stb[data-st="5"]'); await page.click('#ov-pd2 .op-cw-sto[data-k="wait"]'); await page.waitForTimeout(100);
  await page.click('#op-cw button:has-text("Сохранить")'); await page.waitForTimeout(150);
  cl = await calls();
  ok('сохранили: сначала новая колонка (6-я), потом «Сегодня важное» наверх и Inbox второй', cl.map(c => c[0]).join(',').indexOf('colAdd') === 0
    && cl.some(c => c[0] === 'colAdd' && c[1].name === 'Новая колонка' && c[1].status === 'wait' && c[1].idx === 5)
    && cl.some(c => c[0] === 'colUpd' && c[1] === 'c2' && c[2].name === 'Сегодня важное' && c[2].idx === 0) && cl.some(c => c[0] === 'colUpd' && c[1] === 'c1' && c[2].idx === 1), cl);
  s = await S();
  ok('на доске шесть колонок; первая — «Сегодня важное», и «+ Новая задача» теперь в ней (первая колонка «Ожидания»)',
    s && s.lanes.length === 6 && s.lanes[0].name === 'Сегодня важное' && s.lanes[0].add && !s.lanes[1].add, s && s.lanes.map(l => l.name + (l.add ? '+' : '')));

  /* низкий экран и много колонок: окно целиком на экране, список листается, статус меняется и у дальней колонки */
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.click('.op-cols-btn'); await page.waitForTimeout(450);
  await page.evaluate(() => { for (let k = 0; k < 6; k++) opCwAdd(); const l = document.querySelector('#op-cw .op-cw-list'); l.scrollTop = l.scrollHeight; });
  await page.waitForTimeout(100);
  const lo = await page.evaluate(() => { const m = document.getElementById('op-cw'), l = m.querySelector('.op-cw-list');
    return { rows: m.querySelectorAll('.op-cw-row').length, over: l.scrollHeight > l.clientHeight, top: l.scrollTop > 0, bottom: Math.round(m.getBoundingClientRect().bottom), vh: innerHeight }; });
  ok('1280×600, 12 колонок: окно целиком на экране, список листается внутри', lo.rows === 12 && lo.over && lo.top && lo.bottom <= lo.vh, lo);
  await page.click('#op-cw .op-cw-stb[data-st="11"]'); await page.waitForTimeout(250);
  const far = await page.evaluate(() => { const l = document.querySelector('#ov-pd2 .op-cw-stl'), b = document.querySelector('#op-cw .op-cw-stb[data-st="11"]'); if (!l) return null;
    const a = l.getBoundingClientRect(), r = b.getBoundingClientRect();
    return { n: l.querySelectorAll('.op-cw-sto').length, focus: document.activeElement && document.activeElement.dataset.k, exp: b.getAttribute('aria-expanded'),
      near: Math.round(Math.min(Math.abs(a.top - r.bottom), Math.abs(r.top - a.bottom))), inside: a.top >= 0 && a.bottom <= innerHeight, right: Math.round(a.right - r.right) }; });
  const look = await page.evaluate(() => { const o = document.querySelector('#ov-pd2 .op-cw-sto[data-k="active"]'), i = o && o.querySelector('i');
    return o ? { h: Math.round(o.getBoundingClientRect().height), dot: Math.round(i.getBoundingClientRect().width), c: getComputedStyle(i).backgroundColor,
      font: getComputedStyle(o).fontFamily === getComputedStyle(document.querySelector('#op-cw .op-cw-stb')).fontFamily } : null; });
  ok('в списке — как на кнопке: пункт 36 px, квадратик статуса 9 px цвета «В работе» (#37E6C8), тот же шрифт',
    !!look && look.h === 36 && look.dot === 9 && look.c === 'rgb(55, 230, 200)' && look.font, look);
  ok('у последней колонки в прокрученном списке статус открывается и не закрывается сам: 4 варианта, фокус на «Ожидание», в 6 px от кнопки, правым краем по ней, на экране',
    !!far && far.n === 4 && far.focus === 'wait' && far.exp === 'true' && far.near === 6 && far.right === 0 && far.inside, far);
  await page.keyboard.press('End'); const fe = await page.evaluate(() => document.activeElement.dataset.k);
  await page.keyboard.press('Home'); const fh = await page.evaluate(() => document.activeElement.dataset.k);
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  const kb = await page.evaluate(() => ({ st: OP.cw.rows[11].status, open: !!document.querySelector('#ov-pd2 .op-cw-stl'), focus: document.activeElement && document.activeElement.dataset.st }));
  ok('клавиши: End — «Готово», Home — «Ожидание», ↑ по кругу и Enter — «Готово» выбрано, список закрыт, фокус на кнопке', fe === 'done' && fh === 'wait' && kb.st === 'done' && !kb.open && kb.focus === '11', { fe, fh, kb });
  await page.click('#op-cw .op-cw-stb[data-st="11"]'); await page.waitForTimeout(100);
  await page.evaluate(() => document.querySelector('#op-cw .op-cw-stb[data-st="11"]').focus()); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  const esc2 = await page.evaluate(() => ({ open: !!document.querySelector('#ov-pd2 .op-cw-stl'), win: !!document.getElementById('op-cw'), focus: document.activeElement && document.activeElement.dataset.st }));
  ok('фокус вернули на кнопку — Esc всё равно закрывает список, а не окно', !esc2.open && esc2.win && esc2.focus === '11', esc2);
  await page.click('#op-cw .op-cw-stb[data-st="11"]'); await page.waitForTimeout(100);
  await page.click('#op-cw .op-cw-row[data-i="11"] input'); await page.waitForTimeout(100);
  const oc = await page.evaluate(() => ({ open: !!document.querySelector('#ov-pd2 .op-cw-stl'), focus: document.activeElement && document.activeElement.tagName + ':' + document.activeElement.value, n: OP.cw.rows.length }));
  ok('клик в название мимо списка: список закрыт, курсор в поле, правки на месте', !oc.open && oc.focus === 'INPUT:Новая колонка' && oc.n === 12, oc);
  await page.click('#op-cw .op-cw-stb[data-st="11"]'); await page.waitForTimeout(100);
  await page.evaluate(() => { document.querySelector('#op-cw .op-cw-list').scrollTop = 0; });
  ok('прокрутили список колонок — список статуса закрылся',
    await page.waitForFunction(() => !document.querySelector('#ov-pd2 .op-cw-stl'), null, { timeout: 2000 }).then(() => true, () => false));
  await page.evaluate(() => pd2Close()); await page.setViewportSize({ width: 1440, height: 1000 }); await page.waitForTimeout(100);

  await page.evaluate(() => { window.__me = { id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' }; OP.loaded = false; return opLoad(true).then(opPaint); });
  await page.click('.op-cols-btn'); w = await W();
  ok('у сотрудника окно колонок — только просмотр: без «Сохранить», поля закрыты', w && !w.save && w.rows.every(r => r.del), w);
  await page.evaluate(() => pd2Close());

  console.log('[Д] дверь наружу: настоящие запросы OP_IO к клиенту Supabase');
  const door = await page.evaluate(async () => {
    const R = window.__REAL_IO, seen = [];
    const q = (table) => { const st = { table, ops: [] }; seen.push(st); const b = new Proxy({}, { get(_, k) {
      if (k === 'then') return (res) => res({ data: st.table === 'project_tasks' && !st.ops.some(o => o[0] === 'gt') ? [{ id: 'a1', title: 'x' }] : [], error: null });
      return (...a) => { st.ops.push([k].concat(a)); return b; }; } }); return b; };
    const sb = window.SB, save = { from: sb.from, rpc: sb.rpc };          /* подменяем только дверь наружу — методы клиента Supabase */
    sb.from = q; sb.rpc = async (n, args) => { seen.push({ rpc: n, args }); return { data: n === 'update_project_task' ? [{ id: args.task_id }] : { id: args.p_task, board_column_id: args.p_column, board_pos: args.p_pos }, error: null }; };
    let tasks, placed, moved;
    try { tasks = await R.loadTasks(); placed = await R.place('t3', 'c2', 512);
      const t = { id: 'p9', project_id: 'p1', status: 'wait', time_spent: 0, timer_started: null, review_spent: 0, review_started: null, assignee_id: 'u2' };
      moved = await R.moveProject(t, 'active').then(() => 'ok', e => String(e.message)); }
    finally { sb.from = save.from; sb.rpc = save.rpc; }
    return { tasks, placed, moved, seen: JSON.parse(JSON.stringify(seen)) };
  });
  const tq = door.seen.find(x => x.table === 'project_tasks');
  ok('задачи читаются одной выборкой: открытые и сделанные с 8 декабря (7 дней с сегодня), по номеру страницами',
    tq && JSON.stringify(tq.ops.find(o => o[0] === 'or')) === JSON.stringify(['or', 'status.neq.done,completed_at.gte.2026-12-07T19:00:00.000Z']) && tq.ops.some(o => o[0] === 'order' && o[1] === 'id'), tq);
  ok('место на доске — planner_task_place(p_task, p_column, p_pos)', JSON.stringify(door.seen.find(x => x.rpc === 'planner_task_place')) === JSON.stringify({ rpc: 'planner_task_place', args: { p_task: 't3', p_column: 'c2', p_pos: 512 } }), door.seen);
  const up = door.seen.find(x => x.rpc === 'update_project_task');
  ok('смена статуса задачи проекта — общим путём проекта (update_project_task): статус «В работе» и старт рабочего таймера',
    door.moved === 'ok' && up && up.args.task_id === 'p9' && up.args.patch.status === 'active' && !!up.args.patch.timer_started && up.args.patch.time_spent === 0, [door.moved, up]);

  console.log('[Б] безопасность и флажок');
  await page.evaluate(() => { __db.tasks.push(Object.assign({}, __db.tasks[0], { id: 'x1', title: '<img src=x onerror="window.__xss=1">', board_pos: 9999 })); return opLoad(true).then(opPaint); });
  ok('название с разметкой показано текстом и не выполняется', (await card('x1')).title === '<img src=x onerror="window.__xss=1">' && !(await page.evaluate(() => window.__xss)), await card('x1'));
  await page.evaluate(() => { renderPlanner(); });
  ok('прежней личной Планёрки нет: доска агентства, функций и состояния личной нет', await page.evaluate(() => !!document.querySelector('#content-ag .op-wrap .op-board') && typeof plTaskOpen === 'undefined' && typeof PL === 'undefined'));
  console.log('[З] загрузка страницами (перенесено из пробы прежней Планёрки)');
  const pg = await page.evaluate(async () => {
    /* настоящий OP_IO.loadTasks против выдачи «не больше N строк за запрос», как у Supabase; между страницами задачи переставляют */
    const rows = Array.from({ length: 2500 }, (_, i) => ({ id: 't' + String(i).padStart(4, '0'), title: 'T' + i, board_pos: i }));
    let max = 1000; const pages = [];
    const q = () => { let lim = 1e9, gt = null, ord = null; const api = { select() { return api; }, or() { return api; }, order(f) { ord = f; return api; }, limit(n) { lim = n; return api; },
      gt(f, v) { gt = v; return api; },
      then(res, rej) { pages.push(gt); let all = rows.slice(); if (ord === 'id') all.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        if (gt != null) all = all.filter(x => x.id > gt);
        if (gt != null) rows.forEach(t => { t.board_pos = -t.board_pos; });                    /* «другое устройство» переставило карточки */
        return Promise.resolve({ data: all.slice(0, Math.min(lim, max)), error: null }).then(res, rej); } }; return api; };
    const sb = window.SB, save = sb.from; sb.from = q; let a, b2;
    try { a = await __REAL_IO.loadTasks(); max = 300; b2 = await __REAL_IO.loadTasks(); } finally { sb.from = save; }
    return { n: a.length, uniq: new Set(a.map(t => t.id)).size, n300: b2.length, uniq300: new Set(b2.map(t => t.id)).size };
  });
  ok('2500 задач приходят все, без повторов, хотя между страницами карточки переставляют; при выдаче по 300 строк — тоже', pg.n === 2500 && pg.uniq === 2500 && pg.n300 === 2500 && pg.uniq300 === 2500, pg);

  console.log('[В] выход из кабинета');
  const out = await page.evaluate(() => { window.tLogout = () => {}; OP.flt = 'over'; OP.q = 'x'; logout(); return { loaded: OP.loaded, tasks: OP.tasks.length, flt: OP.flt, q: OP.q, rt: OP.rt,
    board: !!document.querySelector('#content-ag .op-wrap') }; });
  ok('после выхода задачи, фильтры, подписка и доска прежнего человека не остаются', !out.loaded && out.tasks === 0 && !out.flt && !out.q && !out.rt && !out.board, out);
  ok('ошибок на странице нет', errs.length === 0, errs.slice(0, 3));

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
