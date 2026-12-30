/* probe_sch — расписание без «маркерной» пестроты: карточка брони стоит на
   нейтральной поверхности, цвет вида работ остаётся ровно в одном месте —
   кант слева, — и ни один элемент модуля не светится цветным ореолом. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const BG2 = 'rgb(21, 25, 32)';        /* --bg-2  #151920 — поверхность карточки */
const BG3 = 'rgb(28, 33, 42)';        /* --bg-3  #1C212A — она же под курсором  */
const SHOOT = 'rgb(55, 230, 200)';    /* съёмка  #37E6C8 */
const MEET = 'rgb(138, 143, 255)';    /* встреча #8A8FFF */

/* Свечение узнаём по тени, которая ложится ЗА пределы элемента: у неё нет
   слова inset. Внутренний кант (inset) — не свечение, он ничего не размывает. */
const outerShadow = s => String(s || 'none').split(/,(?![^(]*\))/)
  .map(x => x.trim()).filter(x => x && x !== 'none' && !/inset/.test(x));

/* Нейтральный — это когда красный, зелёный и синий почти равны: любой
   «цвет вида работ» в тексте сразу разводит каналы. */
const neutral = c => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(String(c || '')); if (!m) return false;
  const v = [+m[1], +m[2], +m[3]]; return Math.max.apply(null, v) - Math.min.apply(null, v) <= 24; };
/* запас 24 берёт холодную серую палитру (#7A828D — разброс 19) и отсекает
   любой цвет вида работ (#37E6C8 — 175, #8A8FFF — 117, #E3B567 — 124) */

const setup = () => {
  window.toast = () => {}; window.LIVE = false; window.tLoadBookings = null;
  window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  window.ME = window.tMe(); window.agIsOwner = () => true;
  TEAM = [{ _id: 'm1', name: 'Стажёр', color: '#37E6C8', avatar: null },
          { _id: 'm2', name: 'Агроном', color: '#8A8FFF', avatar: null },
          { _id: 'm3', name: 'Маркетолог', color: '#E3B567', avatar: null },
          { _id: 'm4', name: 'Оформитель', color: '#43D88C', avatar: null }];
  window.TEAM = TEAM;
  PROJECTS = [{ id: 'p1', name: 'Qushbegi', logo: 'Q', logoUrl: null, status: 'active', _tasks: [], _stages: [] }];
  window.PROJECTS = PROJECTS;
  const M = TEAM.map(t => ({ id: t._id, name: t.name, color: t.color, avatar: null, role: '' }));
  const mon = (function () { const x = new Date(); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); x.setHours(0, 0, 0, 0); return x.getTime(); })();
  const at = (d, h, m) => mon + d * 86400000 + h * 3600000 + (m || 0) * 60000;
  const TODAY = (function () { const x = new Date(); x.setHours(0, 0, 0, 0); return x.getTime(); })();
  /* Утренний слот, если сейчас день, и дневной, если сейчас утро: смена
     обязана быть сегодня, но не «прямо сейчас». */
  const B7_H = (function () { const h = (Date.now() - TODAY) / 3600000; return (h >= 8.5 && h < 13.5) ? 14 : 9; })();
  const B = (o) => Object.assign({ projId: 'p1', projName: 'Qushbegi', kind: 'shoot', status: 'planned',
    allDay: false, location: '', note: '', attachments: [], members: [] }, o);
  window.BOOKINGS = [
    /* четыре участника — на них подпись вида работ раньше обрезалась */
    B({ id: 'b1', title: 'Съёмки', startsAt: at(0, 23, 30), endsAt: at(0, 23, 59), location: 'Chimrobod 1', members: M }),
    B({ id: 'b2', title: 'Переговоры', kind: 'meeting', allDay: true, startsAt: at(1, 0, 0), endsAt: at(2, 0, 0), location: 'Chimrobod 1', members: M }),
    B({ id: 'b3', title: 'Снимаем 3 рилса', startsAt: at(2, 16, 0), endsAt: at(2, 19, 20), location: 'Ташкент сити', members: M.slice(0, 1) }),
    B({ id: 'b4', title: 'Отменённая встреча', kind: 'meeting', status: 'cancelled', startsAt: at(3, 10, 0), endsAt: at(3, 11, 0), members: M.slice(0, 2) }),
    B({ id: 'b5', title: 'Резерв под досъём', status: 'hold', startsAt: at(3, 12, 0), endsAt: at(3, 15, 30), members: M.slice(0, 3) }),
    B({ id: 'b6', title: 'Очень длинное название брони, которое не влезает в клетку месяца', kind: 'task', startsAt: at(4, 9, 0), endsAt: at(4, 13, 0), members: M.slice(0, 2) }),
    /* лента команды показывает СЕГОДНЯ — нужна бронь именно на сегодня,
       иначе в какой день недели ни запусти, лента окажется пустой.
       Час выбирается так, чтобы смена не накрыла текущий момент: иначе
       «идущих сейчас» броней оказывалось две, и проверка ниже брала первую
       по разметке. Тест падал не всегда, а только если запустить его
       с девяти утра до часу дня. */
    B({ id: 'b7', title: 'Смена на объекте', startsAt: TODAY + B7_H * 3600000, endsAt: TODAY + (B7_H + 4) * 3600000, members: M.slice(0, 2) }),
    /* идёт прямо сейчас — карточка должна сама об этом сказать */
    B({ id: 'b8', title: 'Съёмка в студии', startsAt: Date.now() - 30 * 60000, endsAt: Date.now() + 30 * 60000, members: M.slice(0, 2) }),
  ];
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  const st = document.createElement('style');
  st.textContent = '#content-ag>*{animation:none!important}.sched-fade-in{animation:none!important}';
  document.head.appendChild(st);
  renderSchedule();
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 980, height: 900 } });   /* карточки недели — в узком окне; в широком стоит лента (probe_schribbon) */
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup);
  await page.waitForTimeout(500);

  /* Меряем обычную карточку — ту, что не идёт прямо сейчас: у идущей кант
     акцентный по замыслу, и на неё есть отдельная проверка ниже. Раньше брали
     просто первую в разметке, а порядок зависит от часов: в понедельник ночью
     первой оказывалась как раз «идущая», и падал не продукт, а секундомер. */
  console.log('\n[A] карточка брони: поверхность нейтральная, цвет — только кант');
  const card = await page.evaluate(() => {
    const el = document.querySelector('.sched-chip:not(.live)');
    const s = getComputedStyle(el), r = getComputedStyle(el, '::before');
    return { bg: s.backgroundColor, top: s.borderTopColor, left: s.borderLeftColor, topW: s.borderTopWidth,
      shadow: s.boxShadow, radius: s.borderTopLeftRadius,
      railBg: r.backgroundColor, railW: r.width, railTop: r.top, railH: r.height, cardH: el.clientHeight };
  });
  ok('фон карточки — обычная поверхность, а не заливка цветом вида работ', card.bg === BG2, card.bg);
  ok('цвет вида работ вынесен в капсулу слева', card.railBg === SHOOT && card.railW === '3px', card);
  ok('капсула не доходит до углов — цвет не размазан по скруглению',
    parseFloat(card.railTop) >= 6 && parseFloat(card.railH) < card.cardH, card);
  ok('все четыре грани — обычная линия интерфейса',
    card.top === 'rgba(255, 255, 255, 0.07)' && card.left === 'rgba(255, 255, 255, 0.07)' && card.topW === '1px', card);
  ok('карточка не светится: наружных теней нет', outerShadow(card.shadow).length === 0, card.shadow);

  const hov = await page.evaluate(async () => {
    const el = document.querySelector('.sched-chip:not(.live)');
    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    /* :hover через событие не включить — читаем правило из таблицы стилей */
    let rule = null;
    for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch (e) { continue; }
      for (const r of rs) if (r.selectorText === '.sched-chip:hover') rule = r.style; }
    /* background задан сокращённой записью с var() — в CSSOM отдельные
       свойства такой записи пустые, читаем сокращение целиком */
    /* в тени цвета идут через токены темы (var(--sh-rgb)) — цвет читаем вычисленным, как его видит браузер */
    let shadow = rule && rule.boxShadow; if (shadow) { const t = document.createElement('div'); t.style.boxShadow = shadow; document.body.appendChild(t); shadow = getComputedStyle(t).boxShadow; t.remove(); }
    return rule ? { bg: rule.backgroundColor || rule.background, shadow, transform: rule.transform } : null;
  });
  ok('под курсором карточка просто светлеет', hov && /var\(--bg-3\)/.test(hov.bg || ''), hov);
  ok('подъём под курсором — ровно один пиксель, без прыжка',
    hov && /translateY\(-1px\)/.test(hov.transform || ''), hov && hov.transform);
  ok('тень под курсором чёрная, а не цветная', hov && !/230|143|255,/.test(String(hov.shadow).replace(/rgba?\(255, 255, 255[^)]*\)/g, '')), hov && hov.shadow);

  console.log('\n[B] порядок чтения: время → название → место → вид и люди');
  const hier = await page.evaluate(() => {
    const el = document.querySelector('.sched-chip:not(.live)');
    const g = q => { const x = el.querySelector(q); return x ? getComputedStyle(x) : null; };
    const tm = g('.sched-chip-tm'), tt = g('.sched-chip-tt'), btm = g('.sched-chip-btm'), kind = g('.sched-chip-kind');
    const k = el.querySelector('.sched-chip-kind');
    return { tmSize: parseFloat(tm.fontSize), ttSize: parseFloat(tt.fontSize), tmColor: tm.color,
      ttColor: tt.color, kindColor: kind.color, sep: btm.borderTopWidth,
      kindFits: k.scrollWidth <= k.clientWidth + 1, kindTxt: k.textContent,
      durAlign: getComputedStyle(el.querySelector('.sched-chip-dur')).textAlign };
  });
  ok('название крупнее времени', hier.ttSize > hier.tmSize, hier);
  ok('время — самый заметный текст после названия', neutral(hier.tmColor) && hier.tmColor === 'rgb(234, 236, 239)', hier.tmColor);
  ok('вид работ приглушён и тоже нейтрален — цвет за него отвечает кант',
    neutral(hier.kindColor) && hier.kindColor === 'rgb(122, 130, 141)', hier.kindColor);
  ok('низ карточки отделён волосяной линией', hier.sep === '1px', hier.sep);
  ok('подпись вида работ не обрезается даже при четырёх участниках', hier.kindFits, hier);

  console.log('\n[C] статусы читаются, но не кричат');
  const st = await page.evaluate(() => {
    const all = [...document.querySelectorAll('.sched-chip')];
    const c = all.find(x => x.classList.contains('cancel')), h = all.find(x => x.classList.contains('hold'));
    const ad = all.find(x => x.classList.contains('allday'));
    return { cancelStrike: c ? getComputedStyle(c.querySelector('.sched-chip-tt')).textDecorationLine : null,
      cancelWhole: c ? getComputedStyle(c).textDecorationLine : null,
      cancelOp: c ? getComputedStyle(c).opacity : null,
      holdDash: h ? getComputedStyle(h, '::before').backgroundImage : null,
      adBg: ad ? getComputedStyle(ad).backgroundColor : null,
      adLeft: ad ? getComputedStyle(ad, '::before').backgroundColor : null,
      adCase: ad ? getComputedStyle(ad.querySelector('.sched-chip-tm')).textTransform : null };
  });
  ok('у отменённой перечёркнуто название, а не вся карточка целиком',
    st.cancelStrike === 'line-through' && st.cancelWhole === 'none', st);
  ok('отменённая приглушена', parseFloat(st.cancelOp) < .7, st.cancelOp);
  ok('резерв помечен пунктирным кантом', /repeating-linear-gradient/.test(st.holdDash || ''), st.holdDash);
  ok('«весь день» — та же карточка, без градиента во всю ширину', st.adBg === BG2, st.adBg);
  ok('и со своим кантом', st.adLeft === MEET, st.adLeft);
  ok('«весь день» набрано меткой', st.adCase === 'uppercase', st.adCase);

  console.log('\n[D] идёт сейчас — карточка говорит об этом сама');
  /* Идущих сейчас броней может быть больше одной: сцена ставит смену на среду
     с 16:00 до 19:20, и один день в неделю прогон попадает внутрь этого окна.
     Правило звучит как «идущая помечена», а не «идущая ровно одна» — так и
     проверяем, иначе тест краснеет по средам после четырёх. */
  const live = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.sched-chip.live')];
    if (!els.length) return { none: true };
    const el = els[0], chip = el.querySelector('.sched-chip-now');
    const others = [...document.querySelectorAll('.sched-chip')].filter(x => !x.classList.contains('live'));
    return { txt: chip ? chip.textContent.trim() : null,
      titles: els.map(x => x.querySelector('.sched-chip-tt').textContent),
      безМетки: els.filter(x => !x.querySelector('.sched-chip-now')).length,
      border: getComputedStyle(el).borderTopColor, anim: chip ? getComputedStyle(chip).animationName : null,
      shadow: chip ? getComputedStyle(chip).boxShadow : null,
      othersMarked: others.filter(x => x.querySelector('.sched-chip-now')).length };
  });
  ok('у идущей сейчас брони стоит метка «сейчас»',
    live.txt === 'сейчас' && live.безМетки === 0, live);
  ok('и помечена именно та бронь, которая идёт',
    (live.titles || []).some(t => /Съёмка в студии/.test(t)), live.titles);
  ok('метка не мигает', live.anim === 'none', live.anim);
  ok('и не светится — только кант', outerShadow(live.shadow).length === 0, live.shadow);
  ok('остальные брони меткой не помечены', live.othersMarked === 0, live.othersMarked);
  ok('рамка живой карточки чуть подсвечена акцентом', live.border !== 'rgba(255, 255, 255, 0.07)', live.border);

  console.log('\n[D2] шапка колонки показывает загрузку дня');
  const load = await page.evaluate(() => {
    const cols = [...document.querySelectorAll('.sched-col')];
    const bars = cols.map(c => { const b = c.querySelector('.sched-col-load'); const i = b ? b.querySelector('i') : null;
      return { has: !!b, w: i ? i.style.width : null, empty: b ? b.classList.contains('is-empty') : null,
        title: b ? b.getAttribute('title') : null }; });
    return { bars, filled: bars.filter(b => b.w).length, peak: bars.filter(b => b.w === '100%').length };
  });
  ok('полоска загрузки есть у каждого дня', load.bars.every(b => b.has), load.bars);
  /* «Пустой день» нельзя брать из недельной раскладки: живая бронь идёт от
     текущей минуты, и сразу после полуночи её хвост подкрашивает вчерашний
     столбец — проверка падала ночью независимо от кода. Спрашиваем прямо:
     неделя без броней — все семь полосок пустые. */
  const emptyWeek = await page.evaluate(() => {
    const keep = window.BOOKINGS;
    window.BOOKINGS = []; renderSchedule();
    const out = [...document.querySelectorAll('.sched-col')].map(c => {
      const b = c.querySelector('.sched-col-load'), i = b && b.querySelector('i');
      return { empty: b ? b.classList.contains('is-empty') : null, w: i ? i.style.width : null };
    });
    window.BOOKINGS = keep; renderSchedule();
    return out;
  });
  ok('у дней без броней полоска пустая', emptyWeek.length === 7 && emptyWeek.every(b => b.empty && !b.w), emptyWeek);
  ok('пустая полоска и нулевая ширина — всегда вместе', load.bars.every(b => b.empty === !b.w), load.bars);
  ok('самый занятый день недели заполнен целиком', load.peak === 1, load.bars);
  ok('подсказка объясняет, что показывает полоска', /от самого занятого дня/.test((load.bars.find(b => b.title) || {}).title || ''), load.bars);

  console.log('\n[E] сегодняшняя колонка отмечена кантом, а не ореолом');
  const today = await page.evaluate(() => {
    const col = document.querySelector('.sched-col.today');
    const lb = col ? col.querySelector('.today-lb') : null;
    return { shadow: col ? getComputedStyle(col).boxShadow : null,
      border: col ? getComputedStyle(col).borderTopColor : null,
      lbAnim: lb ? getComputedStyle(lb).animationName : null,
      lbShadow: lb ? getComputedStyle(lb).boxShadow : null,
      lbBg: lb ? getComputedStyle(lb).backgroundColor : null };
  });
  ok('вокруг колонки нет цветного облака', outerShadow(today.shadow).length === 0, today.shadow);
  ok('метка «сегодня» не пульсирует', today.lbAnim === 'none', today.lbAnim);
  ok('и не светится', outerShadow(today.lbShadow).length === 0, today.lbShadow);

  console.log('\n[F] месяц: вид дня зависит от загрузки (выбор владельца 28.12.2026: цвет и значок вида работ, внизу занятые часы)');
  const mo = await page.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)), keep = window.BOOKINGS, d0 = new Date(SCH_ANCHOR || Date.now()), y = d0.getFullYear(), m = d0.getMonth(), at = (d, h) => new Date(y, m, d, h).getTime(); let n = 0;
    const B = (d, kind, title, a, z, x) => Object.assign({ id: 'mb' + (n++), kind, title, startsAt: at(d, a), endsAt: at(d, z), allDay: false, status: 'hold', members: [], projName: '', location: '', note: '', attachments: [] }, x);
    window.BOOKINGS = [B(5, 'shoot', 'Очень длинное название съёмки про меню и интерьер <img src=x onerror=window.__x=1>', 10, 13, { projName: 'DTR SYSTEM', members: [1, 2, 3, 4].map(i => ({ id: 'p' + i, name: 'Мираншах', color: '#37E6C8' })) }), B(6, 'call', 'Созвон', 10, 11), B(6, 'montage', 'Монтаж', 14, 16),
      ...[9, 10, 12, 14, 16].map((h, i) => B(8, i % 2 ? 'shoot' : 'meeting', 'Дело ' + i, h, h + 1)), B(8, 'call', 'Отменили', 20, 21, { status: 'cancelled' }), B(12, 'shoot', 'Весь день', 0, 24, { allDay: true }), B(14, 'montage', 'Ночь', 20, 27), B(18, 'task', 'Готово', 9, 10, { status: 'done' }), B(21, 'shoot', 'Поездка', 10, 48), ...[9, 11, 13, 15].map(h => B(25, 'shoot', 'Нет', h, h + 1, { status: 'cancelled' })), B(26, 'meeting', 'Живая', 10, 12, { projName: 'DTR SYSTEM' }), ...[13, 15, 17].map(h => B(26, 'shoot', 'Нет', h, h + 1, { status: 'cancelled' }))];
    schView('month'); await w(500); const C = d => [...document.querySelectorAll('.sched-cell:not(.out)')].find(c => c.querySelector('.sched-cell-d').textContent === String(d)), tx = (e, q) => (e.querySelector(q) || {}).textContent, big = C(5).querySelector('.sched-mev'), t = big.querySelector('.t'), o = {};
    o.big = big.classList.contains('big') && tx(big, 'em') === '10:00–13:00' && tx(big, '.b .t') === 'DTR SYSTEM' && big.querySelectorAll('.av>*').length === 4 && tx(big, '.av .m') === '+1'; o.x = window.__x === undefined && !big.querySelector('.x img');
    o.fill = getComputedStyle(big).backgroundColor !== 'rgba(0, 0, 0, 0)'; o.inside = big.getBoundingClientRect().right <= C(5).getBoundingClientRect().right + 1; o.cut = getComputedStyle(t).textOverflow === 'ellipsis' && (t.scrollWidth > t.clientWidth || t.scrollHeight > t.clientHeight);
    o.two = [...C(6).querySelectorAll('.sched-mev:not(.big)')].map(e => tx(e, 'em') + ' ' + tx(e, '.t')).join('|'); o.sum = tx(C(8), '.sched-sum .n') + '|' + tx(C(8), '.sched-sum .h') + '|' + [...C(8).querySelectorAll('.sched-sum .kd span')].map(e => e.textContent).join() + '|' + C(8).querySelectorAll('.sched-mev').length;
    const pos = d => [...C(d).querySelectorAll('.sched-ln i')].map(e => [Math.round(parseFloat(e.style.left)), Math.round(parseFloat(e.style.width))]); o.ln = [pos(6).length, pos(8).length, C(12).querySelector('.sched-ln.all') ? 1 : 0, C(14).querySelectorAll('.sched-ln i').length, C(15).querySelectorAll('.sched-ln i').length]; o.gap = pos(6)[1][0] > pos(6)[0][0] + pos(6)[0][1]; o.night = [tx(C(14), 'em'), tx(C(15), 'em')].join('|'); o.done = tx(C(18), '.b .s'); o.full = tx(C(22), 'em') === 'Весь день'; o.off = C(25).querySelector('.sched-sum.cancel') ? tx(C(25), '.sched-sum .h') : ''; o.one = C(26).querySelectorAll('.sched-mev').length + tx(C(26), '.big .x .t'); o.empty = !C(19).querySelector('.sched-ln,.sched-mev');
    o.over = [...document.querySelectorAll('.sched-cell')].filter(c => c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1).length; const f = window.schOpen, g = window.schDay; let k = []; window.schOpen = (id, e) => { e.stopPropagation(); k.push(id); }; window.schDay = (ts, e) => { if (e) e.stopPropagation(); k.push('день'); }; big.click(); C(8).querySelector('.sched-sum').click(); window.schOpen = f; window.schDay = g; o.click = k.join(); window.BOOKINGS = keep; schView('week'); await w(200); schView('month'); await w(300); return o; });
  ok('одна бронь — карточка: время от и до, проект, люди; название не исполняется', mo.big && mo.x, mo);
  ok('карточка залита цветом вида работ, длинное название не вылезает и обрывается многоточием', mo.fill && mo.inside && mo.cut, mo);
  ok('две брони — плашки: время и название', mo.two === '10:00 Созвон|14:00 Монтаж', mo.two);
  ok('загруженный день — сводка без отменённых: сколько, со скольких, каких', mo.sum === '5 броней|09:00–17:00|3,2|0', mo.sum);
  ok('полоска занятых часов: отменённая бронь не занимает время, между бронями виден просвет, весь день закрашен', mo.ln.join() === '2,5,1,1,1' && mo.gap && mo.empty, mo);
  ok('бронь через полночь: стрелка в первый день и во второй; проведённая так и подписана', mo.night === '20:00 →|→ 03:00' && mo.done === 'Состоялось', mo);
  ok('день внутри долгой брони — «Весь день»; отменённые не выдают себя за загрузку и не прячут живую', mo.full && mo.off === 'Отменено' && mo.one === '1Живая', mo);
  ok('щелчок по карточке открывает бронь, по сводке — день; клетки ничего не прячут', mo.click === 'mb0,день' && mo.over === 0, mo);

  console.log('\n[G] лента команды: те же правила');
  /* перевод на узбекский меняет подписи уже после отрисовки: «Месяц» → «Oy» — кнопки сдвигаются */
  const TH = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), s = document.querySelector('.sched-seg'), at = () => { const t = s.querySelector('.sched-seg-thumb').getBoundingClientRect(), b = s.querySelector('button.on').getBoundingClientRect(); return [Math.round(t.left - b.left), Math.round(t.width - b.width)]; };
    await w(450); const a = at(), x0 = s.querySelector('button.on').offsetLeft; s.querySelectorAll('button').forEach((b, i) => { b.dataset.t = b.textContent; b.textContent = ['Hafta davomida', 'Oy', 'Jamoa'][i]; }); await w(500); const z = at(), moved = Math.abs(s.querySelector('button.on').offsetLeft - x0) > 5; s.querySelectorAll('button').forEach(b => { b.textContent = b.dataset.t; }); return { a, z, moved }; });
  ok('подписи переключателя сменились (другой язык) — подсветка стоит ровно под выбранной кнопкой', TH.moved && TH.a.concat(TH.z).every(v => Math.abs(v) <= 1), TH);
  await page.evaluate(() => { schView('team'); });
  await page.waitForTimeout(600);
  const tm = await page.evaluate(() => {
    const blk = document.querySelector('.sav-blk');
    const now = document.querySelector('.sav-track-now');
    return { bg: blk ? getComputedStyle(blk).backgroundColor : null,
      left: blk ? getComputedStyle(blk).borderLeftColor : null,
      shadow: blk ? getComputedStyle(blk).boxShadow : null,
      nowShadow: now ? getComputedStyle(now).boxShadow : null,
      nowW: now ? getComputedStyle(now).width : null };
  });
  ok('бронь на ленте — та же нейтральная карточка', tm.bg === BG2, tm.bg);
  ok('с кантом вида работ', /rgb\(/.test(tm.left || ''), tm.left);
  ok('без наружных теней', outerShadow(tm.shadow).length === 0, tm.shadow);
  /* Линия «сейчас» рисуется, только когда текущий час попадает в окно дня
     (SCH_W0..SCH_W1 = 7..23). Ночью её нет по замыслу, поэтому саму отрисовку
     проверяем по условию, а оформление — по правилу в таблице стилей: оно от
     времени суток не зависит. */
  const nowRule = await page.evaluate(() => {
    for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch (e) { continue; }
      for (const r of rs) if (r.selectorText === '.sav-track-now') return { w: r.style.width, shadow: r.style.boxShadow }; }
    return null;
  });
  ok('линия «сейчас» — ровные два пикселя без размытия',
    !!nowRule && nowRule.w === '2px' && !(nowRule.shadow || '').trim(), nowRule);
  if (tm.nowW != null) ok('и на ленте она такой и отрисована',
    tm.nowW === '2px' && outerShadow(tm.nowShadow).length === 0, tm);

  console.log('\n[H] список дня: вид работ — метка, а не цветная плашка');
  const day = await page.evaluate(() => {
    const mon = (function () { const x = new Date(); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); x.setHours(0, 0, 0, 0); return x.getTime(); })();
    schDay(mon + 3 * 86400000);
    return new Promise(r => setTimeout(() => {
      const row = document.querySelector('.sched-drow');
      const kd = row ? row.querySelector('.kd') : null;
      r({ bg: row ? getComputedStyle(row).backgroundColor : null,
        left: row ? getComputedStyle(row).borderLeftColor : null,
        tm: row ? getComputedStyle(row.querySelector('.tm')).color : null,
        kdBg: kd ? getComputedStyle(kd).backgroundColor : null,
        kdColor: kd ? getComputedStyle(kd).color : null,
        kdDot: kd && kd.querySelector('i') ? getComputedStyle(kd.querySelector('i')).backgroundColor : null });
    }, 350));
  });
  ok('строка дня стоит на нейтральной поверхности', day.bg === BG2, day.bg);
  ok('и помечена кантом вида работ', /rgb\(/.test(day.left || ''), day.left);
  ok('время в строке серое', day.tm === 'rgb(154, 161, 172)', day.tm);
  ok('плашка вида работ больше не залита цветом', day.kdBg === 'rgb(15, 17, 22)', day.kdBg);
  ok('цвет ушёл в квадратную метку', /rgb\(/.test(day.kdDot || '') && day.kdDot !== day.kdBg, day.kdDot);

  console.log('\n[H2] окно дня — шкала часов, окно брони — когда, кто и накладки');
  const wn = await page.evaluate(async () => {
    const w = t => new Promise(r => setTimeout(r, t)), D = new Date(); D.setDate(D.getDate() + 40); D.setHours(0, 0, 0, 0); const ts = D.getTime(), at = h => { const x = new Date(ts); x.setHours(h); return x.getTime(); }, keep = window.BOOKINGS, o = {};
    const M = [{ id: 'm1', name: 'Мираншах <i>' }, { id: 'm2', name: 'Нур-Ислам' }], B = (id, a, z, who, x) => Object.assign({ id, kind: 'shoot', title: 'Дело <b>' + id, startsAt: at(a), endsAt: at(z), allDay: false, members: who, status: 'hold', attachments: [] }, x);
    window.BOOKINGS = [B('w1', 10, 13, M), B('w2', 12, 14, [M[1]]), B('w3', 20, 21, [], { status: 'cancelled' })]; schDay(ts); await w(400);
    const q = s => [...document.querySelectorAll('#ov-pd2 ' + s)], bx = e => e.getBoundingClientRect(), tr = bx(q('.sched-drow .trk')[0]), br = bx(q('.sched-drow s')[0]);
    o.rows = q('.sched-drow').length; o.a = (br.left - tr.left) / tr.width * 13 + 8; o.z = (br.right - tr.left) / tr.width * 13 + 8; o.html = q('.sched-drow b,.sched-drow i i').filter(e => /Дело/.test(e.textContent)).length;
    o.free = q('.sdw-free button').map(e => +/(\d\d):00/.exec(e.getAttribute('aria-label'))[1]); q('.sdw-free button')[1].click(); await w(300); o.t = [_schT1, _schT2, new Date(_schDate + 'T00:00').getTime() === ts];
    window.BOOKINGS = [B('w1', 10, 13, M), B('w2', 12, 14, [M[1]]), B('w3', 20, 21, [], { status: 'cancelled' })]; schOpen('w1'); await w(300); o.pp = q('.ps .p').map(e => e.innerText.replace(/\s+/g, ' ').trim()); o.day = q('.sev-l .d b')[0].textContent === String(D.getDate()); o.tm = q('.sev-l .t')[0].innerText.replace(/\s+/g, ' ').trim(); o.over = q('.sev *').filter(e => bx(e).width && bx(e).right > bx(q('.sev')[0]).right + 1).length;
    q('.sev-l .go')[0].click(); await w(300); o.back = q('.sdw .sched-drow').length; schDayStep(ts, 1); await w(200); o.none = q('.sched-drow').length + '|' + /День свободен/.test(q('.sdw')[0].innerText); pd2Close(); window.BOOKINGS = keep; return o; });
  ok('брони стоят на своих часах: 10–13', wn.rows === 3 && Math.abs(wn.a - 10) < .15 && Math.abs(wn.z - 13) < .15 && wn.html === 0, wn);
  ok('свободные часы: занятые закрыты, отменённая бронь час не занимает', wn.free.join() === '8,9,14,15,16,17,18,19,20', wn.free);
  ok('нажатие на свободный час открывает бронь на это время и день', wn.t.join() === '09:00,10:00,true', wn.t);
  ok('окно брони: дата, время с длительностью, люди и накладка по времени', wn.day && wn.tm === '10:00 3 ч 13:00' && wn.pp.join('|') === 'М Мираншах <i>|Н Нур-Ислам Накладка: 12:00–14:00' && wn.over === 0, wn);
  ok('из брони — в расписание дня, оттуда — в соседний день', wn.back === 3 && wn.none === '0|true', wn);

  ok('страница без ошибок', errs.length === 0, errs.slice(0, 2));
  console.log('\n[Z] «весь день» — это дата, а не отрезок времени');
  const AD = await page.evaluate(() => {
    const z = n => String(n).padStart(2, '0');
    const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(0,0,0,0);
    const y = d.getFullYear(), mo = d.getMonth(), da = d.getDate();
    const iso = y + '-' + z(mo + 1) + '-' + z(da);
    /* так пишет форма сейчас: носитель даты — полночь по UTC */
    const asUtc  = { allDay: true, startsAt: Date.UTC(y, mo, da, 0, 0, 0), endsAt: Date.UTC(y, mo, da, 23, 59, 0) };
    /* так лежат старые записи: местная полночь автора */
    const asLocal = { allDay: true, startsAt: new Date(y, mo, da, 0, 0, 0).getTime(), endsAt: new Date(y, mo, da, 23, 59, 0).getTime() };
    const want = new Date(y, mo, da, 0, 0, 0).getTime();
    /* обычная встреча остаётся обычной встречей */
    const timed = { allDay: false, startsAt: new Date(y, mo, da, 22, 0, 0).getTime(), endsAt: new Date(y, mo, da + 1, 2, 0, 0).getTime() };
    _schDate = iso; _schAllDay = true;
    const wroteAD = _schReadRange();
    _schAllDay = false; _schT1 = '22:00'; _schT2 = '02:00';
    const wroteCross = _schReadRange();
    _schT1 = '10:00'; _schT2 = '11:00';
    const wroteNormal = _schReadRange();
    return {
      utcDay:   schDayStart(asUtc)   === want,
      localDay: schDayStart(asLocal) === want,
      utcEnd:   schDayEnd(asUtc) - schDayStart(asUtc) === 86400000,
      timedDay: schDayStart(timed)   === want,
      wroteADisUtcMidnight: wroteAD.s === Date.UTC(y, mo, da, 0, 0, 0),
      crossHours: Math.round((wroteCross.e - wroteCross.s) / 3600000),
      normalHours: Math.round((wroteNormal.e - wroteNormal.s) / 3600000),
      iso,
    };
  });
  ok('запись «весь день» ложится на нужный день', AD.utcDay, AD);
  ok('старая запись местной полуночью читается тем же днём', AD.localDay, AD);
  ok('день занимает ровно сутки', AD.utcEnd, AD);
  ok('обычная встреча по-прежнему считается по местному времени', AD.timedDay, AD);
  ok('форма пишет «весь день» полночью по UTC', AD.wroteADisUtcMidnight, AD);
  ok('встреча 22:00–02:00 длится четыре часа, а не минус двадцать', AD.crossHours === 4, AD);
  ok('обычная встреча не растянулась на сутки', AD.normalHours === 1, AD);

  /* Главная проверка: два человека в разных поясах видят одну и ту же дату.
     В UTC-контейнере местное время и UTC совпадают, и подмену правила заметить
     нечем — поэтому открываем две вкладки с разными поясами. */
  const TZ = {};
  for (const tz of ['Asia/Tashkent', 'America/Los_Angeles']) {
    const pg = await b.newPage({ viewport: { width: 900, height: 600 }, timezoneId: tz });
    await pg.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(1200);
    TZ[tz] = await pg.evaluate(() => {
      /* одно и то же событие «весь день 12 августа 2026», записанное формой */
      const ev = { allDay: true, startsAt: Date.UTC(2026, 7, 12, 0, 0, 0), endsAt: Date.UTC(2026, 7, 12, 23, 59, 0) };
      const d = new Date(schDayStart(ev));
      /* И что пишет сама форма в этом поясе: в UTC-контейнере местная полночь
         и полночь по UTC совпадают, поэтому проверять запись надо здесь. */
      _schDate = '2026-08-12'; _schAllDay = true;
      const wrote = _schReadRange();
      _schAllDay = false;
      return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(),
        offsetMin: new Date().getTimezoneOffset(),
        wroteUtcMidnight: wrote.s === Date.UTC(2026, 7, 12, 0, 0, 0),
        roundTrip: (function(){ const back = new Date(schDayStart({ allDay: true, startsAt: wrote.s, endsAt: wrote.e }));
          return back.getFullYear() === 2026 && back.getMonth() === 7 && back.getDate() === 12; })() };
    });
    await pg.close();
  }
  const tash = TZ['Asia/Tashkent'], la = TZ['America/Los_Angeles'];
  ok('пояса в пробе действительно разные', tash.offsetMin !== la.offsetMin, [tash.offsetMin, la.offsetMin]);
  ok('в Ташкенте это 12 августа', tash.y === 2026 && tash.m === 8 && tash.d === 12, tash);
  ok('и в Лос-Анджелесе это тоже 12 августа', la.y === 2026 && la.m === 8 && la.d === 12, la);
  ok('форма в Ташкенте пишет полночь по UTC, а не местную', tash.wroteUtcMidnight, tash);
  ok('форма в Лос-Анджелесе — тоже', la.wroteUtcMidnight, la);
  ok('записал в Ташкенте — прочитал тем же днём', tash.roundTrip, tash);
  ok('записал в Лос-Анджелесе — прочитал тем же днём', la.roundTrip, la);

  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
