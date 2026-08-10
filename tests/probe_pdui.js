/* probe_pdui — конструктор шапки проекта: порядок, скрытие, сохранение */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const setup = () => {
  window.__me = { id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me;
  window.__toast = ''; window.toast = t => { window.__toast = String(t); };
  window.LIVE = false;                       // без сети: раскладка живёт в объекте проекта
  window.agIsOwner = () => true;
  window.agCanEditProject = () => true;
  window.agCanDocs = () => true;
  window.giEnsureStatus = async () => ({ status: 'active' });
  window.ctBadge = () => '';
  window.tLoadProjectWork = null;
  /* Лицо с картинкой и лицо с инициалом: цветная подложка вылезала только
     под фотографией, на инициалах её не видно. */
  const face = c => 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="' + c + '"/></svg>');
  const TM = [
    { _id: 't1', name: 'Иван', color: '#E3B567', avatar: face('#6C5A3E') },
    { _id: 't2', name: 'Мадина', color: '#37E6C8', avatar: null },
    /* Директор в команде нужен, чтобы список «кому что видно» было от кого
       отсеивать: без него проверка «директоров тут нет» ничего не значит. */
    { _id: 'd1', name: 'Директор', color: '#8A8FFF', avatar: null, is_director: true },
  ];
  const P = (id, name) => ({ id, name, logo: name[0], logoUrl: null, cat: 'IT', svc: 'SMM', pct: 0,
    stages: '0 / 3', status: 'active', mrr: 0, cost: 0, tg_chat_id: null, contacts: null, ui: null,
    _stages: [], _tasks: [], _reports: [{ id: 'r1', kind: 'SMM' }, { id: 'r2', kind: 'PERF' }], _team: TM });
  PROJECTS = [P('p1', 'APOLO COFFEE'), P('p2', 'Artel')];
  TEAM = TM.map(t => ({ ...t, dept: 'Альфа - HoReCa' }));
  openProject(0);
};
const bar = () => ({
  tabs: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k),
  acts: [...document.querySelectorAll('#pd-tabbar .pd-tabact .pd-chip')].map(t => t.dataset.k || 'gear'),
  top: ['pd-hdr-cal', 'pd-hdr-drive', 'pd-hdr-time'].map(id => { const e = document.getElementById(id); return e && e.style.display !== 'none' ? id.replace('pd-hdr-', '') : null; }).filter(Boolean),
  cur: pdTabCur,
});

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup);
  await page.waitForTimeout(350);

  console.log('\n[A] по умолчанию — как было');
  const d = await page.evaluate(bar);
  console.log('    ' + JSON.stringify(d));
  ok('вкладки в исходном порядке', d.tabs.join(',') === 'stages,kanban,deadlines,board,content,smm,history', d.tabs);
  ok('кнопки панели на месте', d.acts.join(',') === 'brief,docs,contacts,telegram,gear', d.acts);
  ok('кнопки шапки на месте', d.top.join(',') === 'cal,drive,time', d.top);
  ok('раскладка не выдумана — в проекте по-прежнему null', await page.evaluate(() => PROJECTS[0].ui === null));

  console.log('\n[A2] панель вкладок — один ряд в одном стиле');
  const st = await page.evaluate(() => {
    const pick = x => { const c = getComputedStyle(x), r = x.getBoundingClientRect();
      return { k: x.dataset.k || 'gear', fs: c.fontSize, fw: c.fontWeight, ls: c.letterSpacing,
        tt: c.textTransform, col: c.color, bg: c.backgroundColor,
        bt: c.borderTopWidth, bl: c.borderLeftWidth, br: c.borderRadius,
        top: Math.round(r.top), h: Math.round(r.height),
        x1: Math.round(r.left), x2: Math.round(r.right) }; };
    const tabs = [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(pick);
    const acts = [...document.querySelectorAll('#pd-tabbar .pd-tabact > *')].map(pick);
    const sep = getComputedStyle(document.querySelector('#pd-tabbar .pd-tabact'), '::before');
    const docsLbl = getComputedStyle(document.querySelector('#pd-tabbar .pd-chip-docs .lbl')).display;
    const digits = [...document.querySelectorAll('#pd-tabbar .pd-tabact')]
      .map(x => x.textContent).join('').replace(/[^0-9]/g, '');
    return { tabs, acts, sepC: sep.content, docsLbl, digits };
  });
  const same = (a, b, f) => a.every(x => f(x) === f(b[0]));
  ok('вкладки и кнопки — одного кегля, начертания и разрядки',
    same(st.acts, st.tabs, x => x.fs) && same(st.acts, st.tabs, x => x.fw) && same(st.acts, st.tabs, x => x.ls)
    && same(st.acts, st.tabs, x => x.tt), { tab: st.tabs[1], act: st.acts[0] });
  ok('все стоят в одну строку и одной высоты',
    [...st.tabs, ...st.acts].every(x => x.top === st.tabs[0].top && x.h === st.tabs[0].h),
    [...st.tabs, ...st.acts].map(x => [x.k, x.top, x.h]));
  /* Кнопки идут сразу за «Историей» тем же шагом. Прижатые к правому краю,
     они читались как вторая, отдельная панель, а дыра посередине заставляла
     глаз прыгать через полэкрана. Шаг на окне 1500px — 16px (правило
     @media(max-width:1560px)), считано по разметке, а не снято с экрана. */
  {
    const row = [...st.tabs, ...st.acts];
    const gaps = row.slice(1).map((x, i) => [row[i].k + '→' + x.k, x.x1 - row[i].x2]);
    ok('шаг между подписями один на весь ряд — 16px на окне 1500px',
      gaps.every(g => g[1] === 16), gaps);
    ok('кнопки продолжают ряд вкладок, а не жмутся к правому краю',
      st.acts[0].x1 - st.tabs[st.tabs.length - 1].x2 === 16,
      { history: st.tabs[st.tabs.length - 1], brief: st.acts[0] });
  }
  ok('у кнопок нет ни плашки, ни рамки, ни скругления',
    st.acts.every(x => /rgba\(0, 0, 0, 0\)|transparent/.test(x.bg) && x.bl === '0px' && x.bt === '0px' && x.br === '0px'),
    st.acts.map(x => [x.k, x.bg, x.bl, x.br]));
  /* Группы в одной строке разводит цвет, а не линия: разделы проекта —
     фирменным бирюзовым, действия — белым. */
  ok('у разделов проекта один цвет на всех', same(st.tabs.slice(1), [st.tabs[1]], x => x.col), st.tabs.map(x => [x.k, x.col]));
  ok('у действий один цвет на всех', same(st.acts, [st.acts[0]], x => x.col), st.acts.map(x => [x.k, x.col]));
  ok('разделы и действия набраны разными цветами — это и разделяет группы',
    st.tabs[1].col !== st.acts[0].col, { tab: st.tabs[1].col, act: st.acts[0].col });
  ok('разделительной линии между группами больше нет', st.sepC === 'none', st.sepC);
  ok('в кнопках панели не осталось цифр', st.digits === '', st.digits);
  /* Счётчиков нет и у вкладок: в проекте два отчёта, но числа в ряду
     быть не должно — по нему всё равно не принимают решений, а пилюля
     растягивала ряд и ломала его шаг. */
  ok('у вкладок нет счётчиков — число отчётов ни на что не влияет',
    (await page.evaluate(() => document.getElementById('pd-tabbar').textContent.replace(/[^0-9]/g, ''))) === '',
    await page.evaluate(() => document.getElementById('pd-tabbar').textContent));
  ok('подпись «Документы» не прячется — иначе кнопка выглядит пропавшей', st.docsLbl !== 'none', st.docsLbl);

  const onSt = await page.evaluate(() => {
    /* Панель пересобираем перед замером: у только что вставленного узла нет
       перехода, и видно состояние покоя, а не первый кадр анимации цвета. */
    const paint = () => { document.getElementById('pd-tabbar').innerHTML = pdTabbar(PROJECTS[0]); };
    paint();
    const tab = document.querySelector('#pd-tabbar .pd-tab.on');
    const tabCol = getComputedStyle(tab).color, tabBb = getComputedStyle(tab).borderBottomColor;
    pdTabCur = 'brief'; paint();
    const el = document.querySelector('#pd-tabbar .pd-chip[data-k="brief"]');
    const c = getComputedStyle(el);
    return { col: c.color, bb: c.borderBottomWidth, bbc: c.borderBottomColor, tabCol, tabBb,
      noTabOn: !document.querySelector('#pd-tabbar .pd-tab.on') };
  });
  ok('выбранная кнопка подчёркивается так же, как вкладка',
    onSt.bb === '2px' && onSt.bbc === onSt.tabBb && onSt.col === onSt.tabCol, onSt);
  ok('пока открыт «Бриф», ни одна вкладка не подсвечена', onSt.noTabOn === true, onSt);
  await page.evaluate(() => { pdTabCur = 'stages'; pdTab('stages'); });

  console.log('\n[A3] шапка проекта стоит на одной линии');
  const hdr = await page.evaluate(() => {
    /* Въезд шапки анимирован с разной задержкой у каждого блока: без кадров
       он замирает на первом, и меряется не раскладка, а анимация. */
    const st = document.createElement('style');
    st.textContent = '.pd-top>*{animation:none!important}';
    document.head.appendChild(st);
    /* Срок договора считается от сегодня — берём дату впереди, чтобы плашка
       была в обычном состоянии, а не «просрочен». */
    const d = new Date(Date.now() + 51 * 86400000);
    PROJECTS[0]._contract = { end: d.toISOString().slice(0, 10) };
    openProject(0);
    ['pd-hdr-cal', 'pd-hdr-drive', 'pd-hdr-time'].forEach(id => {
      const e = document.getElementById(id); if (e) e.style.display = ''; });
    const r = sel => { const e = document.querySelector(sel); if (!e) return null;
      const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bot: Math.round(b.bottom), h: Math.round(b.height) }; };
    const av = document.querySelector('.pd-team .pt-av'), im = av && av.querySelector('img');
    const box = e => { const b = e.getBoundingClientRect();
      return { l: Math.round(b.left), t: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
    return { name: r('.pd-id .nm'), ct: r('.pd-ct .pt-blk-val'), tm: r('.pd-team .pt-blk-val'),
      cal: r('#pd-hdr-cal'), drive: r('#pd-hdr-drive'), time: r('#pd-hdr-time'),
      teamKids: [...document.querySelectorAll('.pd-team .pt-blk-val > *')].map(e => e.className),
      avBorder: av ? getComputedStyle(av).borderTopWidth : null,
      avBox: av ? box(av) : null, imgBox: im ? box(im) : null,
      barH: Math.round(document.querySelector('.pd-top').getBoundingClientRect().height) };
  });
  const line = [hdr.name, hdr.ct, hdr.tm, hdr.cal, hdr.drive, hdr.time].filter(Boolean);
  ok('название, состав, срок договора и кнопки шапки стоят на одной линии',
    line.length === 6 && line.every(x => x.bot === line[0].bot && x.top === line[0].top), hdr);
  ok('и одной высоты — 30 пикселей, как у самой строки значений',
    line.every(x => x.h === 30), line.map(x => x.h));
  /* В шапке важно, кто сидит на проекте, а не как называется отдел:
     названия занимали треть строки и ни одного решения не меняли. */
  ok('в составе — только стопка лиц, названий отделов рядом нет',
    hdr.teamKids.join(',') === 'pt-team2-av', hdr.teamKids);
  /* Рамка резала два пикселя внутрь плитки, и цветная подложка вылезала
     по скруглению — вокруг каждого лица висел свой цветной контур. */
  ok('фотография занимает плитку целиком — цветной подложке негде вылезти',
    hdr.avBorder === '0px' && !!hdr.imgBox && JSON.stringify(hdr.avBox) === JSON.stringify(hdr.imgBox),
    { border: hdr.avBorder, av: hdr.avBox, img: hdr.imgBox });

  console.log('\n[B] конструктор открывается');
  await page.evaluate(() => pdUiOpen());
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const m = document.querySelector('#ov-pd2 .modal.pdui-modal'); if (!m) return null;
    return { ttl: m.querySelector('.pdui-ttl').textContent, sub: m.querySelector('.pdui-sub').textContent,
      groups: [...m.querySelectorAll('.pdui-list')].map(l => ({ g: l.dataset.g, rows: [...l.querySelectorAll('.pdui-row')].map(r => r.dataset.k) })) };
  });
  console.log('    ' + JSON.stringify(panel));
  ok('панель открылась', !!panel);
  ok('четыре группы — включая «кому что видно»',
    panel.groups.map(g => g.g).join(',') === 'tab,act,top,staff', panel.groups.map(g => g.g));
  ok('вкладки, кнопки панели и кнопки шапки — все',
    panel.groups.slice(0, 3).map(g => g.rows.length).join(',') === '7,4,4', panel.groups);
  ok('в заголовке — имя проекта', /APOLO COFFEE/.test(panel.sub), panel.sub);

  console.log('\n[C] скрыть вкладку');
  await page.evaluate(() => pduiToggle('board'));
  await page.waitForTimeout(150);
  const hid = await page.evaluate(() => ({ bar: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k), ui: PROJECTS[0].ui }));
  console.log('    ' + JSON.stringify(hid));
  ok('вкладка исчезла из панели', hid.bar.indexOf('board') < 0 && hid.bar.length === 6, hid.bar);
  ok('и записана в скрытые', (hid.ui.hidden || []).join(',') === 'board', hid.ui);
  ok('порядок сохранён целиком', (hid.ui.order || []).length === 15, hid.ui.order);

  console.log('\n[D] скрыли ту вкладку, на которой стоим');
  await page.evaluate(() => { pdTab('kanban'); pduiToggle('kanban'); });
  await page.waitForTimeout(200);
  const moved = await page.evaluate(() => ({ cur: pdTabCur, bar: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k) }));
  console.log('    ' + JSON.stringify(moved));
  ok('перекинуло на первую видимую', moved.cur === 'stages', moved);
  ok('панель без скрытых', moved.bar.indexOf('kanban') < 0 && moved.bar.indexOf('board') < 0, moved.bar);

  console.log('\n[E] последнюю вкладку скрыть нельзя');
  const last = await page.evaluate(() => {
    ['deadlines', 'content', 'smm', 'history'].forEach(k => pduiToggle(k));
    const before = [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k);
    window.__toast = '';
    pduiToggle('stages');
    return { before, after: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k), toast: window.__toast };
  });
  console.log('    ' + JSON.stringify(last));
  ok('осталась одна вкладка', last.before.join(',') === 'stages', last.before);
  ok('скрыть её не дали', last.after.join(',') === 'stages', last.after);
  ok('объяснили почему', /Хотя бы одна вкладка/.test(last.toast), last.toast);

  console.log('\n[F] сброс');
  await page.evaluate(() => pduiReset());
  await page.waitForTimeout(200);
  const reset = await page.evaluate(() => ({ ui: PROJECTS[0].ui, bar: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k) }));
  ok('раскладка снова по умолчанию', reset.ui === null && reset.bar.length === 7, reset);

  console.log('\n[G] порядок стрелками');
  /* Индекс последней вкладки: «Реклама» пока скрыта, вкладок семь,
     «История» — шестая по счёту от нуля. */
  await page.evaluate(() => { pduiMove('tab', 6, 0); });
  await page.waitForTimeout(150);
  const ord = await page.evaluate(() => ({ bar: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k), order: PROJECTS[0].ui.order.slice(0, 7) }));
  console.log('    ' + JSON.stringify(ord));
  ok('история встала первой', ord.bar[0] === 'history' && ord.bar.length === 7, ord.bar);
  ok('порядок записан', ord.order[0] === 'history', ord.order);
  ok('группы не перемешались', await page.evaluate(() => { const o = PROJECTS[0].ui.order; return o.slice(0, 7).every(k => ['stages', 'kanban', 'deadlines', 'board', 'content', 'smm', 'history'].indexOf(k) >= 0); }));

  console.log('\n[H] перетаскивание мышью');
  await page.evaluate(() => { pduiReset(); pdUiOpen(); });
  await page.waitForTimeout(250);
  const box = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.pdui-list[data-g="tab"] .pdui-row')];
    const a = rows[0].querySelector('.pdui-grip').getBoundingClientRect(), z = rows[2].getBoundingClientRect();
    return { x: a.x + a.width / 2, y: a.y + a.height / 2, ty: z.y + z.height / 2 };
  });
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  await page.mouse.move(box.x, box.y + 12, { steps: 3 });
  await page.mouse.move(box.x, box.ty, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const drag = await page.evaluate(() => ({ bar: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k),
    rows: [...document.querySelectorAll('.pdui-list[data-g="tab"] .pdui-row')].map(r => r.dataset.k) }));
  console.log('    ' + JSON.stringify(drag));
  ok('перетащенная вкладка встала на третье место', drag.bar[2] === 'stages', drag.bar);
  ok('в панели тот же порядок, что в конструкторе', drag.bar.join(',') === drag.rows.join(','), drag);
  ok('ни одна вкладка не потерялась', drag.bar.length === 7 && new Set(drag.bar).size === 7, drag.bar);

  console.log('\n[I] кнопки шапки и панели');
  await page.evaluate(() => { pduiToggle('drive'); pduiToggle('telegram'); });
  await page.waitForTimeout(200);
  const btns = await page.evaluate(bar);
  console.log('    ' + JSON.stringify(btns));
  ok('кнопка «Диск» ушла из шапки', btns.top.join(',') === 'cal,time', btns.top);
  ok('Telegram ушёл из панели', btns.acts.join(',') === 'brief,docs,contacts,gear', btns.acts);
  const noG = await page.evaluate(() => { window._pdGoogleOn = false; pduiApplyTop(PROJECTS[0]);
    return ['pd-hdr-cal', 'pd-hdr-drive', 'pd-hdr-time'].map(id => document.getElementById(id).style.display); });
  ok('без Google кнопки Google скрыты, время остаётся', noG[0] === 'none' && noG[1] === 'none' && noG[2] === '', noG);
  await page.evaluate(() => { window._pdGoogleOn = true; pduiApplyTop(PROJECTS[0]); });
  const back = await page.evaluate(() => document.getElementById('pd-hdr-drive').style.display);
  ok('скрытая кнопка не всплывает после подключения Google', back === 'none', back);

  console.log('\n[J] применить ко всем проектам');
  await page.evaluate(async () => { await pduiApplyAll(); });
  await page.waitForTimeout(200);
  const all = await page.evaluate(() => ({ p1: PROJECTS[0].ui, p2: PROJECTS[1].ui, toast: window.__toast }));
  ok('второй проект получил ту же раскладку', JSON.stringify(all.p1) === JSON.stringify(all.p2), all);
  ok('это копия, а не общий объект', await page.evaluate(() => { PROJECTS[1].ui.hidden.push('smm'); return PROJECTS[0].ui.hidden.indexOf('smm') < 0; }));
  ok('сказали, скольким применили', /1 проекту/.test(all.toast), all.toast);

  console.log('\n[K] чужая раскладка из будущей версии');
  const fut = await page.evaluate(() => {
    PROJECTS[0].ui = { order: ['history', 'stages', 'выдуманный-ключ'], hidden: ['ещё-один'] };
    openProject(0);
    return { bar: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k),
      acts: [...document.querySelectorAll('#pd-tabbar .pd-tabact .pd-chip')].map(t => t.dataset.k || 'gear') };
  });
  console.log('    ' + JSON.stringify(fut));
  ok('незнакомые ключи не ломают панель', fut.bar.length === 7 && fut.acts.length === 5, fut);
  ok('сохранённый порядок соблюдён', fut.bar[0] === 'history' && fut.bar[1] === 'stages', fut.bar);
  ok('остальные вкладки не пропали', ['kanban', 'deadlines', 'board', 'content', 'smm'].every(k => fut.bar.indexOf(k) >= 0), fut.bar);

  console.log('\n[L] без права на правку');
  const ro = await page.evaluate(() => { pd2Close(); window.agCanEditProject = () => false; openProject(0); window.__toast = ''; pdUiOpen();
    return { gear: !!document.querySelector('#pd-tabbar .pd-ui-btn'), toast: window.__toast, panel: !!document.querySelector('#ov-pd2 .modal.pdui-modal') }; });
  ok('кнопки настройки нет', !ro.gear, ro);
  ok('и панель не открыть', !ro.panel && /может тот, кто ведёт проект/.test(ro.toast), ro);

  const bad = errs.filter(e => /SyntaxError|is not defined|Cannot read/.test(e));
  console.log('\n[M] база отказала — экран возвращается к сохранённому');
  const rej = await page.evaluate(async () => {
    pd2Close(); window.agCanEditProject = () => true; PROJECTS[0].ui = null; openProject(0);
    window.LIVE = true;
    window.SB = { from() { return { update() { return { eq: async () => ({ error: { message: 'нет прав' } }) }; } }; } };
    window.__toast = '';
    await pduiToggle('smm');
    await new Promise(r => setTimeout(r, 60));
    const out = { ui: PROJECTS[0].ui, bar: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k), toast: window.__toast };
    window.LIVE = false; window.SB = null;
    return out;
  });
  console.log('    ' + JSON.stringify(rej));
  ok('раскладка не осталась применённой', rej.ui === null, rej.ui);
  ok('вкладка вернулась в панель', rej.bar.indexOf('smm') >= 0 && rej.bar.length === 7, rej.bar);
  ok('о сбое сказали', /не сохранилась/.test(rej.toast), rej.toast);

  console.log('\n[O] вид настраивают только директор и владелец');
  const ROLE = await page.evaluate(async (r) => {
    pd2Close();
    window.agCanEditProject = () => true;
    window.__me = Object.assign({ id: 'u1', full_name: 'кто-то', agency_id: 'AG' }, r);
    PROJECTS[0].ui = null; openProject(0);
    window.__toast = ''; pdUiOpen();
    await new Promise(t => setTimeout(t, 60));
    const out = { gear: !!document.querySelector('#pd-tabbar .pd-ui-btn'),
      panel: !!document.querySelector('#ov-pd2 .modal.pdui-modal'), toast: window.__toast };
    pd2Close();
    return out;
  }, { role: 'member', is_director: false });
  ok('у обычного сотрудника кнопки «Вид» нет', ROLE.gear === false, ROLE);
  ok('и панель ему не открыть', ROLE.panel === false && /владелец агентства и директор/.test(ROLE.toast), ROLE);

  const DIR = await page.evaluate(async () => {
    window.__me = { id: 'd1', full_name: 'директор', role: 'member', is_director: true, agency_id: 'AG' };
    openProject(0); window.__toast = ''; pdUiOpen();
    await new Promise(t => setTimeout(t, 60));
    const out = { gear: !!document.querySelector('#pd-tabbar .pd-ui-btn'),
      panel: !!document.querySelector('#ov-pd2 .modal.pdui-modal') };
    pd2Close(); return out;
  });
  ok('директор кнопку видит и панель открывает', DIR.gear === true && DIR.panel === true, DIR);

  /* Кнопки нет — значит и сохранить нечего: проверяем не вид, а само действие. */
  const SILENT = await page.evaluate(async () => {
    window.__me = { id: 'm2', full_name: 'сотрудник', role: 'member', is_director: false, agency_id: 'AG' };
    PROJECTS[0].ui = null; openProject(0); window.__toast = '';
    await pduiToggle('smm');
    await new Promise(t => setTimeout(t, 40));
    return { ui: PROJECTS[0].ui, toast: window.__toast,
      bar: [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k) };
  });
  ok('сотрудник не может спрятать вкладку в обход кнопки',
    SILENT.ui === null && SILENT.bar.length === 7, SILENT);
  ok('и ему объяснили почему', /владелец агентства и директор/.test(SILENT.toast), SILENT.toast);

  console.log('\n[P] кому какие вкладки видно');
  const SET = await page.evaluate(async () => {
    window.__me = { id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG' };
    PROJECTS[0].ui = null; openProject(0); pdUiOpen();
    await new Promise(t => setTimeout(t, 80));
    const rows = [...document.querySelectorAll('.pdui-list[data-g="staff"] .pdui-staff')];
    const first = rows[0];
    return { людей: rows.length,
      имена: rows.map(r => r.querySelector('.nm').textContent),
      чипов: first ? first.querySelectorAll('.pdui-sc').length : 0,
      разделы: first ? [...first.querySelectorAll('.pdui-sc')].map(c => c.textContent) : [],
      всеОткрыты: first ? [...first.querySelectorAll('.pdui-sc')].every(c => !c.classList.contains('off')) : false,
      свёрнуты: rows.every(r => r.classList.contains('folded')),
      сводка: (document.querySelector('.pdui-list[data-g="staff"]')||{}).previousElementSibling
        ? document.querySelector('.pdui-grp:last-child .pdui-grp-h .s').textContent : '',
      сФото: !!(first && first.querySelector('.pdui-face img')),
      поиск: !!document.querySelector('.pdui-find'),
      кнопкаВидна: (function(){ const el=first&&first.querySelector('.pdui-clr');
        return !!el && getComputedStyle(el).display !== 'none'; })() };
  });
  ok('в панели перечислены сотрудники', SET.людей === 2, SET);
  ok('пока ничего не закрыто — кнопки «Открыть всё» не видно',
    SET.кнопкаВидна === false, SET);
  ok('директоров в списке нет — им закрывать нечего', SET.имена.indexOf('Директор') < 0, SET.имена);
  /* В списке должны быть все открытые разделы, а не одни вкладки: закрыть
     человеку документы, контакты или папку на Диске нужно ровно так же. */
  ok('у каждого — по чипу на каждый открытый раздел, а не только на вкладку',
    SET.чипов === 15, SET);
  ok('и в чипах есть кнопки панели и шапки, а не только вкладки',
    SET.разделы.indexOf('Документы') >= 0 && SET.разделы.indexOf('Статистика') >= 0
    && SET.разделы.indexOf('Диск') >= 0, SET.разделы);
  ok('по умолчанию открыто всё', SET.всеОткрыты === true, SET);
  /* Пятнадцать кнопок на человека и трое людей — сорок пять пилюль подряд.
     У кого ничего не закрыто, смотреть не на что: строка свёрнута. */
  ok('у кого ничего не закрыто — строка свёрнута', SET.свёрнуты === true, SET);
  ok('в подписи сказано, что ограничений нет ни у кого', /у всех открыто всё/.test(SET.сводка), SET.сводка);
  ok('лицо сотрудника показано фотографией, если она есть', SET.сФото === true, SET);
  ok('поиск не мозолит глаза, пока команда маленькая', SET.поиск === false, SET);

  const HIDE = await page.evaluate(async () => {
    pduiStaffToggle('t1', 'smm');
    pduiStaffToggle('t1', 'content');
    await new Promise(t => setTimeout(t, 60));
    return { записано: JSON.parse(JSON.stringify(PROJECTS[0].ui || {})),
      порядокЦел: (PROJECTS[0].ui.order || []).length > 0,
      общиеНеТронуты: (PROJECTS[0].ui.hidden || []).length === 0 };
  });
  const FOLD = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.pdui-list[data-g="staff"] .pdui-staff')];
    const r = rows[0];
    return { раскрыт: r.classList.contains('open'), помечен: r.classList.contains('lim'),
      статус: r.querySelector('.st').textContent,
      закрытых: r.querySelectorAll('.pdui-sc.off').length,
      кнопкаОткрыть: (function(){ const el=r.querySelector('.pdui-clr');
        return !!el && getComputedStyle(el).display !== 'none'; })(),
      частей: r.querySelector('.pdui-staff-h').children.length,
      рядов: (function(){ const h = r.querySelector('.pdui-staff-h');
        const c = [...h.children].map(e => { const b = e.getBoundingClientRect(); return Math.round(b.top + b.height / 2); });
        return c.length ? (Math.max(...c) - Math.min(...c) <= 4 ? 1 : 2) : 0; })(),
      второйСвёрнут: rows[1].classList.contains('folded'),
      сводка: document.querySelector('.pdui-grp:last-child .pdui-grp-h .s').textContent };
  });
  ok('у кого закрыли — строка раскрылась сама', FOLD.раскрыт === true && FOLD.помечен === true, FOLD);
  ok('и в статусе сказано, сколько закрыто', /закрыто 2 из 15/.test(FOLD.статус), FOLD.статус);
  ok('закрытые разделы помечены, а не спрятаны', FOLD.закрытых === 2, FOLD);
  ok('появилась кнопка «Открыть всё»', FOLD.кнопкаОткрыть === true, FOLD);
  /* Шапка строки была <button>, а «Открыть всё» — тоже кнопка. Кнопку в
     кнопку разметка не пускает: браузер закрывал внешнюю, и всё, что шло
     после неё, вываливалось наружу — стрелка уезжала на третью строку. */
  ok('вся шапка строки стоит одной строкой, и стрелка на месте',
    FOLD.частей === 6 && FOLD.рядов === 1, FOLD);
  ok('у остальных строки так и остались свёрнутыми', FOLD.второйСвёрнут === true, FOLD);
  ok('сводка наверху пересчиталась', /ограничения у 1 из 2/.test(FOLD.сводка), FOLD.сводка);

  ok('закрытое записано в раскладку по сотруднику',
    (((HIDE.записано.staff || {}).t1 || {}).hidden || []).sort().join(',') === 'content,smm', HIDE.записано);
  ok('общая раскладка при этом не изменилась', HIDE.общиеНеТронуты === true, HIDE.записано);

  /* Список перерисовывался целиком на каждый клик: чипы уезжали прямо
     из-под курсора, и следующий клик попадал в соседний раздел. Проверяем,
     что после переключения ни один чип не сдвинулся. */
  const STILL = await page.evaluate(async () => {
    const row = document.querySelector('.pdui-list[data-g="staff"] .pdui-staff');
    const снять = () => [...row.querySelectorAll('.pdui-sc')]
      .map(c => { const b = c.getBoundingClientRect();
        return c.getAttribute('data-k') + ':' + Math.round(b.left) + ',' + Math.round(b.top); });
    const до = снять();
    const цель = [...row.querySelectorAll('.pdui-sc')].find(c => c.getAttribute('data-k') === 'board');
    const короб = цель.getBoundingClientRect();
    цель.click();
    await new Promise(r => setTimeout(r, 80));
    const после = снять();
    /* Тот же самый узел, а не «такой же»: полная перерисовка заменяла кнопку
       новой — та же на вид, но уже другая, и повторный клик по ней приходил
       в пустоту либо в соседа. */
    const живой = document.contains(цель);
    const сдвиг = Math.abs(Math.round(цель.getBoundingClientRect().left - короб.left))
                + Math.abs(Math.round(цель.getBoundingClientRect().top - короб.top));
    return { до, после, сдвинулись: до.filter((v, i) => v !== после[i]), живой, сдвиг,
      помечен: цель.classList.contains('off'),
      закрыто: (((PROJECTS[0].ui || {}).staff || {}).t1 || {}).hidden || [] };
  });
  ok('после переключения ни один чип не сдвинулся', STILL.сдвинулись.length === 0, STILL.сдвинулись);
  ok('нажатая кнопка осталась тем же узлом и на том же месте',
    STILL.живой === true && STILL.сдвиг === 0, STILL);
  ok('и пометка «закрыто» встала именно на неё', STILL.помечен === true, STILL);
  ok('и закрылся именно этот раздел', STILL.закрыто.indexOf('board') >= 0, STILL.закрыто);
  await page.evaluate(async () => { pduiStaffClear('t1'); await new Promise(r => setTimeout(r, 40));
    pduiStaffToggle('t1', 'smm'); pduiStaffToggle('t1', 'content'); await new Promise(r => setTimeout(r, 40)); });

  const SEEN = await page.evaluate(async () => {
    pd2Close();
    const бар = () => [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k);
    const как = (me) => { window.__me = me; openProject(0); return бар(); };
    const закрытый = как({ id: 't1', full_name: 'Иван', role: 'member', is_director: false, agency_id: 'AG' });
    const другой   = как({ id: 't2', full_name: 'Мадина', role: 'member', is_director: false, agency_id: 'AG' });
    const директор = как({ id: 'd1', full_name: 'Директор', role: 'member', is_director: true, agency_id: 'AG' });
    const владелец = как({ id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG' });
    return { закрытый, другой, директор, владелец };
  });
  ok('у сотрудника закрытые вкладки исчезли из панели',
    SEEN.закрытый.indexOf('smm') < 0 && SEEN.закрытый.indexOf('content') < 0 && SEEN.закрытый.length === 5, SEEN.закрытый);
  ok('у второго сотрудника всё на месте', SEEN.другой.length === 7, SEEN.другой);
  ok('директор и владелец видят всё',
    SEEN.директор.length === 7 && SEEN.владелец.length === 7, SEEN);

  const BYPASS = await page.evaluate(async () => {
    window.__me = { id: 't1', full_name: 'Иван', role: 'member', is_director: false, agency_id: 'AG' };
    openProject(0); window.__toast = '';
    pdTab('smm');
    await new Promise(t => setTimeout(t, 60));
    return { вкладка: pdTabCur, toast: window.__toast };
  });
  ok('закрытый раздел не открыть и по ссылке', BYPASS.вкладка !== 'smm', BYPASS);
  ok('и человеку сказали, что раздел закрыт', /закрыт/.test(BYPASS.toast), BYPASS.toast);

  const KEEP = await page.evaluate(async () => {
    window.__me = { id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG' };
    openProject(0);
    pduiToggle('deadlines');                       // общая правка не должна стереть личные
    pduiMove('tab', 0, 2);                          // и перетаскивание тоже
    await new Promise(t => setTimeout(t, 60));
    return JSON.parse(JSON.stringify(PROJECTS[0].ui || {}));
  });
  ok('общая правка не стирает список по сотрудникам',
    (((KEEP.staff || {}).t1 || {}).hidden || []).length === 2, KEEP);
  ok('и перетаскивание тоже', (KEEP.order || []).length > 0 && (KEEP.hidden || []).indexOf('deadlines') >= 0, KEEP);

  const LAST = await page.evaluate(async () => {
    PROJECTS[0].ui = null; openProject(0); window.__toast = '';
    const tabs = ['stages', 'kanban', 'deadlines', 'board', 'content', 'smm', 'history'];
    tabs.forEach(k => pduiStaffToggle('t1', k));
    await new Promise(t => setTimeout(t, 60));
    return { закрыто: (((PROJECTS[0].ui || {}).staff || {}).t1 || {}).hidden || [], toast: window.__toast };
  });
  ok('последнюю вкладку сотруднику закрыть нельзя', LAST.закрыто.length === 6, LAST);
  ok('и об этом сказали', /Хотя бы одна вкладка/.test(LAST.toast), LAST.toast);

  const CLR = await page.evaluate(async () => {
    pduiStaffClear('t1');
    await new Promise(t => setTimeout(t, 40));
    const ui = PROJECTS[0].ui || {};
    window.__me = { id: 't1', full_name: 'Иван', role: 'member', is_director: false, agency_id: 'AG' };
    openProject(0);
    const бар = [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k);
    window.__me = { id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG' };
    return { staff: ui.staff || {}, бар };
  });
  ok('«Открыть всё» убирает человека из списка ограничений',
    !CLR.staff.t1 && CLR.бар.length === 7, CLR);

  console.log('\n[R] кнопки шапки закрываются так же, как вкладки');
  const TOPB = await page.evaluate(async () => {
    window.__me = { id:'u1', full_name:'detroyd', role:'agency_owner', agency_id:'AG' };
    window.giEnsureStatus = async () => ({ status:'active' });     // иначе Google-кнопок нет вовсе
    PROJECTS[0].ui = null; openProject(0);
    await new Promise(t => setTimeout(t, 120));
    pduiStaffToggle('t1', 'stats');
    pduiStaffToggle('t1', 'drive');
    pduiStaffToggle('t1', 'docs');
    await new Promise(t => setTimeout(t, 80));
    const шапка = () => ['pd-hdr-cal','pd-hdr-drive','pd-hdr-stat','pd-hdr-time']
      .filter(id => { const e = document.getElementById(id); return e && e.style.display !== 'none'; });
    const кнопки = () => [...document.querySelectorAll('#pd-tabbar .pd-tabact .pd-chip')].map(x => x.dataset.k || 'gear');
    window.__me = { id:'t1', full_name:'Иван', role:'member', is_director:false, agency_id:'AG' };
    openProject(0); await new Promise(t => setTimeout(t, 150));
    const закрытый = { шапка: шапка(), кнопки: кнопки() };
    window.__me = { id:'t2', full_name:'Мадина', role:'member', is_director:false, agency_id:'AG' };
    openProject(0); await new Promise(t => setTimeout(t, 150));
    const другой = { шапка: шапка(), кнопки: кнопки() };
    window.__me = { id:'u1', full_name:'detroyd', role:'agency_owner', agency_id:'AG' };
    openProject(0); await new Promise(t => setTimeout(t, 150));
    return { закрытый, другой, записано: PROJECTS[0].ui };
  });
  ok('закрытые кнопки шапки исчезли у сотрудника',
    TOPB.закрытый.шапка.indexOf('pd-hdr-stat') < 0 && TOPB.закрытый.шапка.indexOf('pd-hdr-drive') < 0,
    TOPB.закрытый.шапка);
  ok('а незакрытые остались', TOPB.закрытый.шапка.indexOf('pd-hdr-time') >= 0
    && TOPB.закрытый.шапка.indexOf('pd-hdr-cal') >= 0, TOPB.закрытый.шапка);
  ok('и кнопка «Документы» тоже пропала из панели',
    TOPB.закрытый.кнопки.indexOf('docs') < 0 && TOPB.закрытый.кнопки.indexOf('brief') >= 0,
    TOPB.закрытый.кнопки);
  ok('у другого сотрудника всё на месте',
    TOPB.другой.шапка.length === 4 && TOPB.другой.кнопки.indexOf('docs') >= 0, TOPB.другой);

  console.log('\n[Q] директору и владельцу закрыть нельзя');
  const IMMUNE = await page.evaluate(async () => {
    /* Записываем ограничение прямо в раскладку — как если бы оно туда попало
       из старой версии или чужой рукой. Владелец и директор обязаны видеть
       всё: иначе настройкой вида можно закрыть саму настройку вида. */
    window.__me = { id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG' };
    PROJECTS[0].ui = { order: [], hidden: [],
      staff: { u1: { hidden: ['smm', 'content'] }, d1: { hidden: ['smm', 'content'] },
               t2: { hidden: ['smm'] } } };
    const бар = () => [...document.querySelectorAll('#pd-tabbar .pd-tab')].map(t => t.dataset.k);
    openProject(0);
    const владелец = бар();
    pdUiOpen(); await new Promise(t => setTimeout(t, 80));
    const вРедакторе = [...document.querySelectorAll('.pdui-list[data-g="tab"] .pdui-row')]
      .filter(r => !r.classList.contains('off')).map(r => r.dataset.k);
    pd2Close();
    window.__me = { id: 'd1', full_name: 'Директор', role: 'member', is_director: true, agency_id: 'AG' };
    openProject(0);
    const директор = бар();
    window.__me = { id: 't2', full_name: 'Мадина', role: 'member', is_director: false, agency_id: 'AG' };
    openProject(0);
    const сотрудник = бар();
    window.__me = { id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG' };
    return { владелец, директор, сотрудник, вРедакторе };
  });
  ok('владелец видит все вкладки, что бы ни было записано', IMMUNE.владелец.length === 7, IMMUNE.владелец);
  ok('директор тоже', IMMUNE.директор.length === 7, IMMUNE.директор);
  ok('а обычному сотруднику запись действует', IMMUNE.сотрудник.length === 6, IMMUNE.сотрудник);
  ok('и в редакторе показана раскладка проекта, а не глазами открывшего',
    IMMUNE.вРедакторе.length === 7, IMMUNE.вРедакторе);

  console.log('\n[N] ошибки');
  ok('нет ошибок страницы', bad.length === 0, bad.slice(0, 3));

  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
