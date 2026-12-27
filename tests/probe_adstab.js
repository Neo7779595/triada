/* probe_adstab — вкладка «Реклама» проекта: карточки отчётов, их имя и значок, и чтобы экран не мигал.
   Окно: содержимое дашборда приходит после открытия окна — гаснущая копия всё равно оформлена как само окно
   (плитки сеткой с отступом 15px 17px), а страница под ней не пропадает (в «Стекле» обои слоя её закрывали). */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  await page.evaluate(() => {
    window.__say = []; window.toast = t => __say.push(String(t)); window.ADS_ON = true; window.LIVE = false; document.getElementById('page-login').classList.add('hidden');
    window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => __me; window.ME = __me; window.TEAM = [];
    window.agIsOwner = () => __me.role === 'agency_owner'; window.agCanEditProject = () => true; window.giEnsureStatus = async () => ({ status: 'inactive' }); window.tLoadProjectWork = null; window.tLoadProjectToday = null;
    window.__db = []; window.__rp = []; window.__sel = []; window.wait = ms => new Promise(r => setTimeout(r, ms));
    /* база в памяти; look:state->look отдаём, как PostgREST */
    window.SB = { from: t => { const q = { op: 'select', f: [] }, copy = x => JSON.parse(JSON.stringify(x)); const run = async () => { const D = t === 'project_tables' ? __db : t === 'project_table_reports' ? __rp : [], hit = r => q.f.every(([k, v]) => r[k] === v);
      if (q.op === 'upsert') { if (!D.some(r => r.id === q.v.id)) D.push(copy(q.v)); return { data: null, error: null }; }
      if (q.op === 'update') { const l = D.filter(hit); l.forEach(r => Object.assign(r, copy(q.v))); return { data: copy(l), error: null }; }
      if (q.op === 'delete') { const l = D.filter(hit); l.forEach(r => D.splice(D.indexOf(r), 1)); return { data: l, error: null }; }
      if (window.__slow) await wait(__slow); const l = copy(D.filter(hit)); if (/look:state->look/.test(q.s || '')) l.forEach(r => { const s = r.state || {}; r.look = s.look || null; r.card = s.card || null; delete r.state; delete r.data; }); return { data: q.one ? l[0] || null : l, error: null }; };
      const o = { select: s => (q.s = s, o), order: () => o, limit: () => o, in: () => o, range: () => o, eq: (k, v) => (q.f.push([k, v]), o), maybeSingle: () => (q.one = 1, o), upsert: v => (q.op = 'upsert', q.v = v, o), update: v => (q.op = 'update', q.v = v, o), delete: () => (q.op = 'delete', o), then: (a, z) => run().then(a, z) }; return o; } };
    PROJECTS = [{ id: 'p1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _appr: [], _reports: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS;
    document.body.classList.add('ag-cl'); pdTabCur = 'ads'; openProject(0); pdTab('ads');
    let csv = 'Дата;Рубрика;Охват;Лайки\n'; for (let i = 1; i <= 28; i++) csv += (i < 10 ? '0' : '') + i + '.12.2026;' + ['Reels', 'Пост', 'Сторис'][i % 3] + ';' + i * 10 + ';' + i + '\n'; window.__csv = csv;
  });
  const vis = () => page.evaluate(() => { const T = document.getElementById('pd-body') || document.getElementById('ov-proj'); return T.innerText; });

  console.log('[А] пусто');
  ok('отчётов нет — приглашение с одной кнопкой «Новый отчёт», списка нет', await page.evaluate(() => [...document.querySelectorAll('#ov-proj .ads-empty button')].map(e => e.textContent).join() === 'Новый отчёт' && !document.querySelector('.ut-list')));

  console.log('[Б] закрытие окна');
  await page.evaluate(async () => { utOpen(); await wait(900); await utFile(new File([__csv], 'Контент-план (1).csv')); await wait(1200); });
  const G = await page.evaluate(() => { const want = getComputedStyle(document.querySelector('#ov-pd2 .ut-tile')).padding, n = document.querySelectorAll('#ov-pd2 .ut-tile').length; pd2Close(); const g = document.querySelector('.mv-ghost'); if (!g) return null;
    const S = g.shadowRoot, a = S.querySelector('.ut-tile'), s = S.querySelector('select'); S.getAnimations().forEach(x => { x.onfinish = null; x.pause(); x.currentTime = 178; }); g.remove = () => {};
    return { n, want, got: getComputedStyle(a).padding, grid: getComputedStyle(S.querySelector('.ut-tiles')).display, bg: getComputedStyle(a).backgroundColor, sel: s && getComputedStyle(s).borderTopLeftRadius }; });
  ok('дашборд пришёл в уже открытое окно — гаснет оформленным: плитки рядами, отступ 15px 17px', G && G.n === 2 && G.want === '15px 17px 0px' && G.got === G.want && G.grid === 'flex', G);
  /* у самого конца затухания копия почти прозрачна: страница под ней обязана быть видна */
  const px = async () => { const s = (await page.screenshot({ clip: { x: 0, y: 0, width: 1500, height: 160 } })).toString('base64'); return page.evaluate(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = 1500; c.height = 160; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, 1500, 160).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 170 && d[k + 1] > 170 && d[k + 2] > 170) n++; return n; }, s); };
  const during = await px(); await page.evaluate(() => { document.querySelector('.mv-ghost').style.display = 'none'; }); const after = await px();
  ok('пока окно гаснет, шапка проекта под ним на месте', after > 300 && during > after * .5, { during, after });
  await page.evaluate(() => { delete document.querySelector('.mv-ghost').remove; document.querySelector('.mv-ghost').remove(); });
  await page.evaluate(async () => { utOpen(); await utFile(new File([__csv], 'x.csv')); pd2Close(); });
  ok('закрыли раньше, чем собрались стили, — окно исчезает без голой копии', await page.evaluate(() => { const g = document.querySelector('.mv-ghost'); return !g || getComputedStyle(g.shadowRoot.querySelector('.ut-tile')).padding === '15px 17px 0px'; }));

  console.log('[В] карточка');
  await page.evaluate(async () => { utOpen(); await utFile(new File([__csv], 'Контент-план (1).csv')); await utSave(); pd2Close(); await wait(200); });
  const C = await page.evaluate(() => { const c = document.querySelectorAll('.ut-list .utc'), e = c[0]; return { n: c.length, name: e && e.querySelector('.utc-n').textContent, ic: !!(e && e.querySelector('.utc-av svg')), txt: e && e.innerText, empty: !!document.querySelector('#ov-proj .ads-empty'), add: [...document.querySelectorAll('.utl-h button')].map(x => x.textContent.trim()), bars: e && e.querySelectorAll('.utc-ar').length, area: !!(e && e.querySelector('.big .utc-ar i.hi')), br: e && [...e.querySelectorAll('.utc-q li span')].map(x => x.innerText.replace(/\s+/g, ' ')).join('|'), best: e && (e.querySelector('.utc-xh em') || {}).innerText, d: e && [...e.querySelectorAll('.utc-d')].map(x => x.textContent).join() }; });
  /* Охват: 10+20+…+280 = 4060; Лайки: 1+…+28 = 406 */
  ok('отчёт — карточка с именем без «(1)», значком, периодом, графиком и главными цифрами: охват 4 060, лайки 406', C.n === 1 && C.name === 'Контент-план' && C.ic && /4\s060/.test(C.txt) && /406/.test(C.txt) && C.bars === 2 && C.area && /1 дек — 28 дек 2026/.test(C.txt) && /28 строк/.test(C.txt), C);
  /* i % 3: Reels — 3,6,…,27 → 10 × 135 = 1350; Пост — 1,4,…,28 → 10 × 145 = 1450; Сторис — 2,5,…,26 → 10 × 126 = 1260. Лучший день — 28-е, 280 */
  ok('кто впереди и лучший день — из строк: Пост 1 450, Reels 1 350, Сторис 1 260; 28 дек, 280', C.br === '1 Пост 1 450|2 Reels 1 350|3 Сторис 1 260' && /28 дек, 280/.test(C.best), C);
  /* 28 дней: первые 14 — 10+…+140 = 1050, вторые 150+…+280 = 3010; 3010 ÷ 1050 = 2,867 → +187 % */
  ok('стрелка — вторая половина периода к первой: +187 %', C.d === '↑ 187 %,↑ 187 %', C.d);
  ok('большого приглашения «данных нет» под отчётами больше нет; добавить можно кнопкой сверху', !C.empty && C.add.join() === 'Новый отчёт', C);
  const K = await page.evaluate(async () => { const c = document.querySelector('.utc'); c.__same = 1; const inn = document.querySelector('#ov-proj .pd-inner'); inn.__same = 1; await utList(PROJECTS[0]); adsRerender(); await wait(30); return [!!document.querySelector('.utc').__same, !!document.querySelector('#ov-proj .pd-inner').__same]; });
  ok('список обновился — карточка и вкладка те же, вступительная анимация не играет заново', K.every(Boolean), K);

  console.log('[Г] имя и значок');
  const E = await page.evaluate(async PX => { const id = __db[0].id; utLook(id); const o = {}; o.ics = document.querySelectorAll('#ov-pd2 .utk-i button').length; o.cols = document.querySelectorAll('#ov-pd2 .utk-c button').length;
    const n = document.getElementById('utk-n'); n.value = 'Контент <img src=x onerror=window.__x=1> декабрь'; n.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#ov-pd2 [data-ic="play"]').click(); document.querySelector('#ov-pd2 [data-c="3"]').click();
    o.keepName = document.getElementById('utk-n').value; const upd = __db[0].updated_at, gi = JSON.stringify(__db[0].state.card); await wait(5); await utLookSave(); await wait(60);
    o.look = __db[0].state.look; o.title = __db[0].title; o.card = JSON.stringify(__db[0].state.card) === gi; o.closed = !document.querySelector('#ov-pd2.on'); o.name = document.querySelector('.utc-n').textContent; o.x = window.__x; o.bump = __db[0].updated_at !== upd;
    /* открыли дашборд, поменяли, сохранили — значок и имя остаются */
    await utOpenSaved(id); utSet('avg', 1); await utSave(); o.after = [__db[0].state.look.ic, __db[0].title, __db[0].state.avg]; pd2Close();
    /* своя картинка: только картинка, сжатая до 128 px */
    const cv = document.createElement('canvas'); cv.width = 900; cv.height = 500; const g = cv.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 900, 500); const bl = await new Promise(r => cv.toBlob(r, 'image/png'));
    utLook(id); await utLookPic(new File([bl], 'a.png', { type: 'image/png' })); await utLookSave(); await wait(60); const im = document.querySelector('.utc-av img'); o.img = !!im && im.src.length; if (im) { await im.decode(); o.size = [im.naturalWidth, im.naturalHeight]; }
    __say.length = 0; utLook(id); await utLookPic(new File(['<svg onload=1>'], 'a.svg', { type: 'image/svg+xml' })); o.bad = __say.join(); utLookSet('img', ''); await utLookSave(); await wait(60); o.off = !document.querySelector('.utc-av img') && !!document.querySelector('.utc-av svg');
    /* чужая разметка вместо картинки в базе не рисуется */
    __db[0].state.look = { ic: '"><b>', c: 'x', img: 'javascript:alert(1)' }; await utList(PROJECTS[0]); await wait(30); o.evil = !document.querySelector('.utc-av img') && !!document.querySelector('.utc-av svg') && !document.querySelector('.utc-av b');
    utLook(id); document.getElementById('utk-n').value = '   '; utLookSet('n', '   '); o.noName = document.getElementById('utk-go').disabled; pd2Close(); return o; }, PX);
  ok('есть 12 значков и 6 цветов; выбор значка не стирает набранное имя', E.ics === 12 && E.cols === 6 && /декабрь$/.test(E.keepName), E);
  ok('имя, значок и цвет сохранены и сразу видны, имя не исполняется, цифры карточки целы', E.closed && E.look.ic === 'play' && E.look.c === 3 && E.title === E.name && /<img/.test(E.name) && !E.x && E.card, E);
  ok('работа с дашбордом после этого имя и значок не сбрасывает', E.after[0] === 'play' && /декабрь$/.test(E.after[1]) && E.after[2] === 1, E.after);
  ok('своя картинка сжимается до 128×128 и до 40 тысяч знаков; не картинка — отказ; можно вернуть значок', E.img > 100 && E.img < 40000 && E.size.join() === '128,128' && /картинк/i.test(E.bad) && E.off, E);
  ok('испорченный значок из базы не ломает карточку; без имени сохранить нельзя', E.evil && E.noName, E);

  console.log('[Д] меню карточки');
  const M = await page.evaluate(async () => { const o = {}, b = document.querySelector('.utc-m'); b.click(); const m = document.querySelector('.utc-pop'); o.items = m && [...m.querySelectorAll('button')].map(x => x.textContent.trim()); const r = m.getBoundingClientRect(); o.in = r.right <= innerWidth && r.bottom <= innerHeight && r.width > 100; const t = document.elementFromPoint(r.left + 20, r.top + 20); o.top = !!(t && t.closest('.utc-pop')); document.body.click(); o.gone = !document.querySelector('.utc-pop');
    __rp.push({ id: 'r1', project_id: 'p1', table_id: __db[0].id, title: 'К', published_at: '2026-12-26T10:00:00Z' }); await utList(PROJECTS[0]); await wait(30); o.chip = /У клиента с 26 декабря/.test(document.querySelector('.utc').innerText); document.querySelector('.utc-m').click(); o.items2 = [...document.querySelectorAll('.utc-pop button')].map(x => x.textContent.trim());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); o.esc = !document.querySelector('.utc-pop') && document.getElementById('ov-proj').classList.contains('on');
    __me.role = 'member'; __me.permissions = { projects: { view: true, edit: false } }; adsRerender(); await wait(30); o.view = [document.querySelectorAll('.utl-h button').length, !!document.querySelector('.utc-o')]; const mm = document.querySelector('.utc-m'); if (mm) { mm.click(); o.vitems = [...document.querySelectorAll('.utc-pop button')].map(x => x.textContent.trim()); document.body.click(); } __me.role = 'agency_owner'; delete __me.permissions; adsRerender(); return o; });
  ok('меню: настроить карточку, удалить; видно целиком, закрывается щелчком мимо', M.items.join() === 'Настроить карточку,Удалить' && M.in && M.top && M.gone, M);
  ok('отчёт у клиента — отметка на карточке, в меню «Как видит клиент» и «Убрать у клиента»; Esc закрывает только меню', M.chip && M.items2.join() === 'Настроить карточку,Как видит клиент,Убрать у клиента,Удалить' && M.esc, M);
  ok('кто только смотрит — открывает отчёт, но не переименует, не загрузит и не удалит', M.view[0] === 0 && M.view[1] && (M.vitems || []).join() === 'Как видит клиент', M);

  console.log('[Е] загрузка и старые отчёты');
  const L = await page.evaluate(async () => { const o = {}; window.LIVE = true; window.__slow = 300; delete PROJECTS[0]._uts; delete PROJECTS[0]._utsLoad; adsRerender(); await wait(30); o.wait = [!!document.querySelector('#ov-proj .ads-empty'), !!document.querySelector('.utl-w')]; await wait(500); o.done = document.querySelectorAll('.utc').length; window.LIVE = false; window.__slow = 0;
    const st = __db[0].state; delete st.card; delete st.look; const upd = __db[0].updated_at; PROJECTS[0]._utTr = {}; await utList(PROJECTS[0]); await wait(120); o.old = !!document.querySelector('.utc-av svg'); o.fill = [!!__db[0].state.card, __db[0].updated_at === upd]; o.now = document.querySelectorAll('.utc-v').length;
    await utOpenSaved(__db[0].id); o.btn = document.getElementById('ut-save').textContent; pd2Close(); return o; });
  ok('пока список грузится — заготовка, а не «данных нет»', !L.wait[0] && L.wait[1] && L.done === 1, L);
  ok('старый отчёт без цифр: они досчитываются сами, дата не меняется, открытый отчёт — «Сохранено»', L.old && L.fill.every(Boolean) && L.now === 2 && L.btn === 'Сохранено', L);

  console.log('[Ж] какие цифры показать');
  /* суммы: заявки 1+2+3 = 6, клики 60, охват 600, лайки 6 000, показы 60 000; шестой показатель — CTR 60 ÷ 60 000 = 0,1 %.
     Порядок — как в отчёте: первыми охват и показы */
  const N = await page.evaluate(async () => { const o = {}, names = () => [...document.querySelectorAll('.utc')].find(c => /Пять/.test(c.innerText)).querySelectorAll('.utc-3 .utc-x'), txt = () => [...names()].map(d => (d.querySelector('.utc-xh span').textContent + ' ' + d.querySelector('.utc-v').textContent).replace(/\s+/g, ' ').replace(/ (?=\d{3}\b)/g, '')).join('|');
    utOpen(); await utFile(new File(['Дата;Заявки;Клики;Охват;Лайки;Показы\n' + [1, 2, 3].map(i => `0${i}.12.2026;${i};${i * 10};${i * 100};${i * 1000};${i * 10000}`).join('\n') + '\n'], 'Пять.csv')); await utSave(); pd2Close(); await wait(80); const row = __db.find(r => r.title === 'Пять'); o.def = txt();
    utLook(row.id); const B = () => [...document.querySelectorAll('#utk-m button')]; o.all = B().length; o.on = B().filter(b => b.getAttribute('aria-pressed') === 'true').length; o.sum = B().map(b => b.innerText.replace(/^\d\n/, '').replace(/\s/g, '')).sort().join(); const by = t => B().find(b => b.innerText.includes(t)); { const B2 = document.getElementById('utk-b').getBoundingClientRect(), q = document.querySelector('.utk-p label').getBoundingClientRect(); o.foot = document.getElementById('utk-go').getBoundingClientRect().bottom <= innerHeight && q.height > 30 && q.bottom <= B2.bottom; }
    B().filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.m).forEach(utLookM); by('Показы').click(); by('Лайки').click(); by('Заявки').click(); await utLookSave(); await wait(80); o.pick = txt(); o.saved = row.state.look.m.length;
    utLook(row.id); by('Охват').click(); by('CTR').click(); __say.length = 0; by('Клики').click(); o.max = [__say.join(), B().filter(b => b.getAttribute('aria-pressed') === 'true').length]; B().filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.m).forEach(utLookM); await utLookSave(); await wait(80); o.none = names().length;
    /* поработали с отчётом и сохранили — выбор цел; показатель исчез — показываем обычные два */
    await utOpenSaved(row.id); utSet('avg', 1); await utSave(); pd2Close(); await wait(80); o.keep = JSON.stringify(row.state.look.m); row.state.look.m = ['нет такого']; await utList(PROJECTS[0]); await wait(30); o.gone = names().length; await utDel(row.id); await wait(50); return o; });
  ok('по умолчанию первые пять, главная — охват 600, за ним показы 60 000', /^Охват ?600\|Показы 60000\|/.test(N.def) && N.def.split('|').length === 5, N);
  ok('в окне все шесть показателей со значениями, отмечены пять, «Сохранить» и «Своя картинка» на экране', N.all === 6 && N.on === 5 && /Заявки6,Клики60,Лайки6000,Охват600,Показы60000/.test(N.sum) && /0,1%/.test(N.sum) && N.foot, N);
  ok('выбрали показы, лайки и заявки — на карточке ровно они, в порядке выбора', N.pick === 'Показы 60000|Лайки 6000|Заявки 6' && N.saved === 3, N);
  ok('шестую цифру не добавить — подсказка; можно не показывать ни одной', /не больше 5/.test(N.max[0]) && N.max[1] === 5 && N.none === 0, N);
  ok('после работы с отчётом выбор цел; выбранного показателя больше нет — снова первые пять', N.keep === '[]' && N.gone === 5, N);
  console.log('[И] графики — из строк таблицы');
  const Y = await page.evaluate(() => { const rd = t => { const g = utGroups(utCsv(t, 'x')); return _utCardCalc(utRead(g[0], {}), 'x'); }, get = (c, h) => c.a.find(x => x.h === h) || {};
    /* охват: 1-го 100, 2-го строки нет, 3-го 50+150 = 200, 4-го 0, 5-го 50, 6–9-го запланировано без цифр. Наибольший 200 → 50, 0, 100, 0, 25 % */
    const a = rd('Дата;Тема;Охват;Лайки\n01.12.2026;А;100;10\n03.12.2026;Б;50;5\n03.12.2026;В;150;1\n04.12.2026;Г;0;0\n05.12.2026;Д;50;2\n06.12.2026;Е;;\n09.12.2026;Ж;;\n'), o = get(a, 'Охват');
    /* 65 дней по 10 подряд: отрезки по 3 дня, последний — 2 дня; ровная линия 100 % без падения в конце */
    let t = 'Дата;Тема;Охват\n'; for (let i = 0; i < 65; i++) { const d = new Date(Date.UTC(2026, 9, 1 + i)); t += d.toISOString().slice(0, 10).split('-').reverse().join('.') + ';т' + i + ';10\n'; } const b = get(rd(t), 'Охват');
    /* заполнены дни 1–10 и один 28-й: сравнивать половины нельзя */
    let h = 'Дата;Тема;Охват\n'; for (let i = 1; i <= 28; i++) h += (i < 10 ? '0' : '') + i + '.12.2026;т' + i + ';' + (i <= 10 || i === 28 ? 10 : '') + '\n'; const hv = get(rd(h), 'Охват').d;
    /* период кампании — не день: графика по дням нет, вместо него лидеры по названиям: Б 300, А 100 + 50 = 150 */
    const pr = get(rd('Кампания;Период;Цель;Охват\nА;01.12.2026 - 05.12.2026;Трафик;100\nБ;03.12.2026 - 09.12.2026;Охват;300\nА;06.12.2026 - 12.12.2026;Трафик;50\nВ;07.12.2026 - 14.12.2026;Охват;20\n'), 'Охват');
    return { pr: [pr.s === undefined, pr.d === undefined, pr.t && pr.t.l.map(x => x[0] + x[1] + '/' + x[2]).join()], half: hv === undefined, s: o.s, f: o.f, t: o.t, st: o.st, d: o.d, ls: b.s, lst: b.st, ld: b.d }; });
  ok('пропущенный день — ноль на своём месте, будущие дни без цифр не рисуются: 50, 0, 100, 0, 25 %', (Y.s || []).join() === '50,0,100,0,25' && Y.f === '2026-12-01' && Y.t === '2026-12-05' && Y.st === 1 && Y.d === undefined, Y);
  ok('дата-период на дни не раскладывается; лидеры по названиям Б 300, А 150, В 20', Y.pr[0] && Y.pr[1] && Y.pr[2] === 'Б300/100,А150/50,В20/6.7', Y.pr);
  ok('65 дней по 10 — ровная линия из 22 отрезков по 3 дня, неполный последний не выглядит падением; рост 0 %; вторая половина почти не заполнена — стрелки нет', Y.half && Y.ls.length === 22 && Y.ls.every(x => x === 100) && Y.lst === 3 && Y.ld === 0, Y);

  console.log('[З] находки проверки');
  const F = await page.evaluate(async () => { const o = {}, P = PROJECTS[0], card = t => [...document.querySelectorAll('.utc')].find(c => c.querySelector('.utc-n').textContent === t), keep = __db.splice(0);
    /* 6 строк по 100 USD и 6 по 1 000 000 UZS: складывать нельзя, даже когда стоит фильтр по валюте; клики 12 × 5 = 60 */
    let cur = 'Дата;Валюта;Расход;Клики\n'; for (let i = 1; i <= 12; i++) cur += (i < 10 ? '0' : '') + i + '.12.2026;' + (i % 2 ? 'USD;100' : 'UZS;1000000') + ';5\n'; utOpen(); await utFile(new File([cur], 'Валюты.csv')); const d = UT.T.dims.find(x => x.h === 'Валюта'); o.dim = !!d; if (d) utFilter(d.i, 'USD'); await utSave(); pd2Close(); await wait(60); o.cur = card('Валюты').innerText.replace(/\s/g, ''); o.clicks = card('Валюты').querySelector('.utc-v').textContent;
    /* девять старых отчётов без цифр; посередине ушли со вкладки и вернулись */
    const base = JSON.parse(JSON.stringify(__db[0])); __db.length = 0; for (let i = 0; i < 9; i++) { const q = JSON.parse(JSON.stringify(base)); q.id = 'o' + i; q.title = 'Старый ' + i; delete q.state.card; __db.push(q); } window.__slow = 25; P._utTr = {}; await utList(P); await wait(90); pdTab('kanban'); await wait(200); o.mid = __db.filter(x => x.state.card).length; pdTab('ads'); await wait(1500); window.__slow = 0; o.fill = [__db.filter(x => x.state.card).length, /Считаю/.test(document.getElementById('ads-tab').innerText)];
    __db.length = 1; __db[0].data = []; delete __db[0].state.card; P._utTr = {}; await utList(P); await wait(80); o.bad = document.querySelector('.utc-e').textContent; __db[0].data = base.data; P._utTr = {}; await utList(P); await wait(80);
    /* коллега сменил значок, здесь поменяли только имя */
    utLook('o0'); __db[0].state.look = { ic: 'star', c: 5 }; utLookSet('n', 'Новое'); await utLookSave(); await wait(60); o.own = [__db[0].state.look.ic, __db[0].state.look.c, __db[0].title];
    /* медленный старый ответ не возвращает прежнее имя */
    window.__slow = 200; const a = utList(P); window.__slow = 0; __db[0].title = 'Свежее'; await utList(P); await a; await wait(30); o.race = P._utSq > 1 && document.querySelector('.utc-n').textContent;
    /* щелчок мимо меню не открывает отчёт; после меню фокус возвращается на «…» */
    document.querySelector('.utc-m').click(); document.querySelector('.utc-o').click(); await wait(30); o.out = [!document.querySelector('.utc-pop'), !document.querySelector('#ov-pd2.on')]; document.querySelector('.utc-m').click(); document.querySelector('.utc-pop button').click(); await wait(30); pd2Close(); await wait(30); o.focus = document.activeElement.className;
    /* список не загрузился — файл всё равно можно загрузить */
    const was = P._uts; P._uts = { rows: [], err: 1 }; adsRerender(); o.err = [/Не удалось загрузить/.test(document.getElementById('ads-tab').innerText), document.querySelectorAll('.ads-empty button').length]; P._uts = was; __db.splice(0, 9, ...keep); P._utTr = {}; await utList(P); await wait(60); return o; });
  ok('разные валюты на карточке не складываются, даже если стоит фильтр', F.dim && !/6000600|600USD|Расход/.test(F.cur) && F.clicks === '60', F.cur);
  ok('девять старых отчётов досчитались все, хотя со вкладки уходили; не вышло — так и сказано', F.mid < 9 && F.fill[0] === 9 && !F.fill[1] && /когда откроете/.test(F.bad), F);
  ok('меняли только имя — значок, который поставил коллега, цел', F.own.join() === 'star,5,Новое', F.own);
  ok('запоздавший ответ не возвращает старое имя', F.race === 'Свежее', F.race);
  ok('щелчок мимо меню отчёт не открывает, фокус возвращается на «…»', F.out.every(Boolean) && /utc-m/.test(F.focus), F);
  ok('список не загрузился — кнопка загрузки на месте', F.err[0] && F.err[1] === 1, F.err);
  /* старое окно «Выгрузка Meta» убрано, но кабинеты, загруженные через него, видны вместе с цифрами: 3 дня по 10 — 30 USD */
  const OA = await page.evaluate(async () => { const P = PROJECTS[0], was = P._ads, wu = P._uts, bt = () => [...document.querySelectorAll('#ads-tab button')].map(e => e.textContent.trim()).filter(t => /отч|выгруз|таблица/i.test(t)).join(); P._ads = { accounts: [{ id: 'a1', name: 'Meta · DTR SYSTEM', provider: 'meta', currency: 'USD', last_fact_at: '2026-12-03' }], facts: [1, 2, 3].map(i => ({ account_id: 'a1', level: 'campaign', entity_key: 'k', entity_name: 'К', date: '2026-12-0' + i, spend: 10, impressions: 100, clicks: 5, reach: null, results: 1, result_type: 'lead', revenue: null, source: 'csv' })), imports: [], err: null }; const o = {}; P._uts = { rows: [], sent: [] }; adsRerender(); o.no = [bt(), !!document.querySelector('.ads-tiles'), document.querySelector('.ads-tile-v').textContent.replace(/[\u00a0\u202f]/g, ' ')]; P._uts = wu; adsRerender(); o.yes = [bt(), !!document.querySelector('.ads-tiles')]; o.old = document.querySelectorAll('[onclick*="adsImportOpen"]').length; P._ads = was; adsRerender(); return o; });
  ok('старые кабинеты на месте с цифрами, кнопка везде одна — «Новый отчёт»', OA.no[0] === 'Новый отчёт' && OA.no[1] && /^30,00 USD/.test(OA.no[2]) && OA.yes[0] === 'Новый отчёт' && OA.yes[1] && OA.old === 0, OA);
  console.log('[К] отчёт во весь экран');
  const W = await page.evaluate(async () => { const o = {}, $ = q => document.querySelector(q), B = q => [...document.querySelectorAll(q)], reach = () => utAgg(utPick(), UT.T.metrics.find(c => c.h === 'Охват'));
    /* Охват: Reels (3,6,…,27) 1350, Пост (1,4,…,28) 1450, Сторис 1260, всего 4060 */
    utOpen(); await utFile(new File([__csv], 'Во весь экран.csv')); await wait(60); const m = $('#ov-pd2 .ut-modal'), r = m.getBoundingClientRect(); o.full = [r.left, r.top, r.width - innerWidth, r.height - innerHeight].join(); o.bg = [getComputedStyle(m).backgroundImage, getComputedStyle(m).boxShadow].join(); o.sel = B('#ut-b .utd-c select').length;
    const op = t => B('.utd-o').find(b => b.querySelector('span').textContent === t); o.cnt = B('.utd-o').map(b => b.querySelector('span').textContent + b.querySelector('b').textContent).sort().join();
    op('Reels').click(); o.one = [UT.f[1], reach()]; const keep = $('.utd-c'); op('Пост').click(); o.two = [[].concat(UT.f[1]).join('+'), reach(), B('.utd-o[aria-checked=true]').length, B('.utd-ch').length, $('.utd-n').textContent.replace(/\s/g, ' ')]; o.same = keep === $('.utd-c');
    await utSave(); const id = UT.id; pd2Close(); await utOpenSaved(id); await wait(40); o.back = [[].concat(UT.f[1]).join('+'), reach()]; B('.utd-ch')[0].click(); o.chip = [].concat(UT.f[1]).join('+'); op('Пост').click(); o.none = UT.f[1] === undefined && reach() === 4060; op('Пост').click(); op('Reels').click(); op('Сторис').click(); o.all = UT.f[1] === undefined; 
    utSort(UT.T.metrics.find(c => c.h === 'Охват').i); o.srt = JSON.stringify(UT.st); o.sort = B('.ut-t tbody tr').slice(0, 3).map(t => [...t.cells].map(c => c.textContent).find(x => /^2[678]0$/.test(x))).join(); utPanel(false); for (let i = 0; i < 20 && getComputedStyle($('.utd-f')).visibility !== 'hidden'; i++) await wait(100); o.pn = getComputedStyle($('.utd-f')).visibility; UT_PN = true;
    /* два значения колонки, от которой зависит смысл цифры, — снова «по группам» */
    pd2Close(); let cur = 'Дата;Валюта;Расход;Клики\n'; for (let i = 1; i <= 12; i++) cur += (i < 10 ? '0' : '') + i + '.12.2026;' + ['USD;100', 'UZS;1000000', 'EUR;50'][i % 3] + ';5\n'; utOpen(); await utFile(new File([cur], 'в.csv')); const c = UT.T.metrics.find(x => x.h === 'Расход'), g = UT.T.dims.findIndex(x => x.h === 'Валюта'), gi = UT.T.dims[g] && UT.T.dims[g].i; o.lock = [utLocked(c)]; utTick(gi, UT.T.dims[g].vals.indexOf('USD')); o.lock.push(utLocked(c)); utTick(gi, UT.T.dims[g].vals.indexOf('UZS')); o.lock.push(utLocked(c)); pd2Close(); await utDel(id); return o; });
  ok('отчёт занимает весь экран, фон ровный; фильтры — панель, выпадающих списков среди блоков нет', W.full === '0,0,0,0' && W.bg === 'none,none' && W.sel === 0, W);
  ok('у значения видно число строк; галочкой берём одно (Reels — 1350) или два (с Постом — 2800)', W.cnt === 'Reels9,Пост10,Сторис9' && W.one.join() === 'Reels,1350' && W.two.join('|') === 'Reels+Пост|2800|2|2|19 из 28 строк', W);
  ok('фильтр меняет только цифры: дашборд не пересобирается; два значения сохраняются в проекте', W.same && W.back.join() === 'Reels+Пост,2800', W);
  ok('нажатие на выбранное сверху снимает его; сняли всё или отметили всё — фильтра нет', W.chip === 'Пост' && W.none && W.all, W);
  ok('таблица сортируется по столбцу: 280, 270, 260; панель сворачивается', W.sort === '280,270,260' && W.pn === 'hidden', W);
  ok('две валюты сразу — суммы снова не складываем', W.lock.join() === 'true,false,true', W.lock);
  await page.setViewportSize({ width: 1500, height: 620 });
  const S2 = await page.evaluate(async () => { const o = {}, $ = q => document.querySelector(q), B = q => [...document.querySelectorAll(q)], lab = t => B('.utp-c').find(l => l.querySelector('span').firstChild.textContent === t);
    utOpen(); let t = 'Дата;Формат;Менеджер;Охват;Лайки;Расход\n'; for (let i = 1; i <= 28; i++) t += (i < 10 ? '0' : '') + i + '.12.2026;' + ['Reels', 'Пост', 'Сторис'][i % 3] + ';' + ['Мираншах', 'Нур-Ислам'][i % 2] + ';' + i * 10 + ';' + i + ';' + i * 1000 + '\n'; await utFile(new File([t], 'Декабрь.csv')); UT.T.ask.forEach(q => { if (!q.val) utAnswer(q.id, q.o[0][0]); }); utRep(); await wait(60);
    const L = $('.utp-ls'), R = $('.utp-r'), F = $('.utp-foot'); o.two = [getComputedStyle(L).overflowY, getComputedStyle(R).overflowY]; L.scrollTop = 200; o.ind = [L.scrollTop > 0, R.scrollTop]; R.scrollTop = 150; o.ind.push(R.scrollTop > 0, L.scrollTop === 200 || L.scrollTop > 0);
    const f = F.getBoundingClientRect(), bg = getComputedStyle(F).backgroundColor; o.foot = [Math.abs(f.bottom - innerHeight) < 2, !/rgba\(.*, 0?\.\d+\)|transparent/.test(bg), document.elementFromPoint(f.left + 30, f.bottom - 6).closest('.utp-foot') === F];
    o.on = B('.utp-c input:checked').map(i => i.closest('label').querySelector('span').firstChild.textContent).join(); o.safe = B('[data-ps]').map(b => b.getAttribute('aria-pressed')).join(); o.val = lab('Охват').querySelector('em').textContent.replace(/\s/g, ''); o.chk = !!lab('Расход').previousElementSibling;
    $('#utp-tx').click(); o.txt = $('#utp-n').value; $('#utp-tx').click(); o.once = $('#utp-n').value === o.txt; lab('Лайки').click(); o.drop = [/лайки/.test($('#utp-n').value), /лайки/i.test(UTR.p.note), /охват/.test($('#utp-n').value)]; lab('Лайки').click(); o.txt = $('#utp-n').value; $('#utp-n').value = 'Правлено: ' + o.txt.replace('охват —', 'охват наш —'); $('#utp-n').oninput(); lab('Лайки').click(); o.stale = /Перечитайте/.test($('#utp-w').innerText); lab('Лайки').click(); $('#utp-n').value = ''; $('#utp-n').oninput(); $('#utp-tx').click(); $('[data-ps=none]').click(); o.none = [B('.utp-c input[data-g=m]:checked,.utp-c input[data-g=d]:checked').length, $('#utp-go').disabled, $('#utp-n').value === '', $('#utp-i').textContent]; $('[data-ps=main]').click(); o.main = [$('#utp-go').disabled, $('#utp-i').textContent, $('#utp-nm').textContent];
    $('.utd-back').click(); await wait(30); o.home = !!$('.utd') && !UT.rep && $('#ov-pd2').classList.contains('on'); pd2Close(); return o; });
  await page.setViewportSize({ width: 1500, height: 900 });
  ok('половины прокручиваются отдельно; низ с кнопкой на месте и непрозрачный', S2.two.join() === 'auto,auto' && S2.ind.join() === 'true,0,true,true' && S2.foot.every(Boolean), S2);
  ok('само включено только безопасное: без расхода и менеджера; рядом видно значение — охват 4060', /Охват/.test(S2.on) && !/Расход|Менеджер/.test(S2.on) && S2.safe.split(',')[0] === 'true' && S2.val === '4060', S2);
  ok('черновик комментария — из видимых клиенту цифр: охват 4 060, 28 декабря 280, впереди «Пост»; скрытого в нём нет, второй раз не дописывается', /охват — 4\s060/.test(S2.txt) && /28 декабря, охват: 280/.test(S2.txt) && /впереди «Пост» \(1\s450\)/.test(S2.txt) && !/асход|Мираншах|Нур-Ислам|енеджер/.test(S2.txt) && S2.once, S2.txt);
  ok('сняли цифру после черновика — из текста она пропала; текст правили руками — просим перечитать', S2.drop.join() === 'false,false,true' && S2.stale, S2);
  ok('«Снять всё» — отправить нельзя, и черновик опустел; «Главное» — можно; стрелка назад ведёт к дашборду', S2.none[0] === 0 && S2.none[1] && S2.none[2] && !S2.main[0] && S2.home, S2);

  console.log('[Н] без пустот');
  /* семь форм таблиц × четыре ширины, экран агентства и отчёт клиента. Пустота — ряд не дотянут до правого края,
     колонки разной высоты, просвет между строками больше строки, блоки впритык */
  const GP = []; for (const [w, h] of [[1900, 1000], [1500, 900], [1100, 900], [390, 844]]) { await page.setViewportSize({ width: w, height: h });
    GP.push(...await page.evaluate(async w => { const d2 = i => ('0' + i).slice(-2), $ = q => document.querySelector(q), out = [], gen = (D, n, o = {}) => { let t = (o.nd ? '' : 'Дата;') + (o.lab ? 'Тема;' : '') + D.map(d => d[0]).join(';') + (o.nm ? '' : ';Охват;Лайки' + (o.five ? ';Клики;Показы;Репосты' : '')) + '\n'; for (let i = 0; i < n; i++) t += (o.nd ? '' : d2(i % 28 + 1) + '.12.2026;') + (o.lab ? 'Тема ' + (i % o.lab + 1) + ';' : '') + D.map(([x, k]) => x + ' ' + 'АБВГДЕЖЗИКЛМ'[(i * 7 + i * i % 5) % k]).join(';') + (o.nm ? '' : ';' + (100 + i * 37 % 900) + ';' + (5 + i * 3 % 40) + (o.five ? ';' + (i % 9 + 1) + ';' + (i % 31 + 50) + ';' + (i % 5 + 1) : '')) + '\n'; return t; };
      const T = { 'одна группа': gen([['Опора', 3]], 40, { nd: 1, lab: 30, five: 1 }), 'без цифр': gen([['Опора', 4], ['Формат', 3]], 60, { nd: 1, nm: 1, lab: 50 }), 'две': gen([['Хук', 3], ['Раздел', 2]], 60, { lab: 50 }), '12 и 2': gen([['Город', 12], ['Формат', 2]], 120, { nd: 1, lab: 90 }), 'четыре': gen([['Город', 9], ['Формат', 3], ['Цель', 4], ['Опора', 4]], 120, { lab: 90 }), 'пять': gen([['А1', 2], ['Б1', 3], ['В1', 5], ['Г1', 7], ['Д1', 4]], 200, { lab: 90, five: 1 }), 'одна длинная': gen([['Опора', 11]], 80, { nd: 1 }) };
      const gap = (root, sel) => { const o = [], R = e => e.getBoundingClientRect(); root.querySelectorAll(sel).forEach(g => { const by = {}; [...g.children].map(R).filter(r => r.width).forEach(r => (by[Math.round(r.top)] = by[Math.round(r.top)] || []).push(r)); Object.values(by).forEach(L => { const b = L.map(r => r.bottom); if (R(g).right - Math.max(...L.map(r => r.right)) > 3) o.push('справа'); if (Math.max(...b) - Math.min(...b) > 3) o.push('низ'); }); });
        root.querySelectorAll('.utg-l,.ut-two,.utr-2').forEach(l => { const k = [...l.children].map(R).filter(r => r.width); for (let i = 1; i < k.length; i++) if (k[i].top - k[i - 1].bottom > 52) o.push('просвет'); }); const a = [...root.querySelectorAll('.ut-card,.ur-r>*')].map(R); a.forEach((r, i) => a.slice(i + 1).forEach(q => { if (q.left < r.right && q.right > r.left && Math.abs(q.top - r.bottom) < 9) o.push('впритык'); })); return o; };
      for (const k in T) { pd2Close(); utOpen(); await utFile(new File([T[k]], k + '.csv')); UT.T.ask.forEach(q => { if (!q.val) utAnswer(q.id, q.o[0][0]); }); await wait(250); const e = $('.utd-c'); e.getAnimations({ subtree: true }).forEach(a => a.finish()); if (!e.querySelector('.utg,.utw')) out.push([w, k, 'нет групп']); gap(e, '.ut-tiles,.utg,.utw,.utd-row,.utg-l,.ut-two').forEach(x => out.push([w, k, x])); if (e.scrollWidth > e.clientWidth) out.push([w, k, 'шире']);
        if (UT.T.metrics.length) { utRep(); UT.T.dims.forEach(d => { UT.rep.d[d.key] = true; }); UT.rep.best = !!UT.T.label; utRepView(); await wait(40); if (!$('#utr-box .ur-r')) out.push([w, k, 'клиент: нет плиток']); gap($('#utr-box'), '.ur-r').forEach(x => out.push([w, k, 'клиент: ' + x])); } } pd2Close(); return out; }, w)); }
  await page.setViewportSize({ width: 1500, height: 900 });
  ok('блоки и плитки заполняют ширину и заканчиваются ровно: 7 видов таблиц × 4 ширины, у агентства и у клиента', !GP.length, GP.slice(0, 12));
  const SP = await page.evaluate(() => [1, 5, 6, 7, 8].map(n => _utSpans(n, 4).map(x => 60 / x).join('')).join() + '|' + _utSpans(14, 5).map(x => 60 / x).join(''));
  ok('плитки делятся на ровные ряды: 5 = 3 + 2, 7 = 4 + 3, 14 = 5 + 5 + 4', SP === '1,33322,333333,4444333,44444444|55555555554444', SP);

  const F2 = await page.evaluate(async () => { const o = { lost: 0, moved: 0, wrong: 0, n: 0, hole: 0 }, $ = q => document.querySelector(q), B = q => [...document.querySelectorAll(q)], d2 = i => ('0' + i).slice(-2);
    /* 20 таблиц, по 6 нажатий на полоски: фокус остаётся на том же значении */
    let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n; for (let t = 0; t < 20; t++) { const D = Array.from({ length: 2 + rnd(4) }, (_, i) => ['Г' + i, 2 + rnd(9)]); let c = 'Дата;' + D.map(x => x[0]).join(';') + ';Охват\n'; for (let i = 0; i < 90; i++) c += d2(i % 28 + 1) + '.12.2026;' + D.map(x => x[0] + '-' + 'АБВГДЕЖЗИКЛ'[rnd(x[1])]).join(';') + ';' + (1 + rnd(900)) + '\n'; pd2Close(); utOpen(); await utFile(new File([c], 't.csv')); UT.T.ask.forEach(q => { if (!q.val) utAnswer(q.id, q.o[0][0]); });
      for (let k = 0; k < 6; k++) { const L = B('.utd-c .ut-br[onclick]'), e = L[rnd(L.length)], on = e.getAttribute('onclick'), nm = e.querySelector('.ut-br-t span').textContent, y = e.getBoundingClientRect().top + $('.utd-c').scrollTop; e.focus(); e.click(); const f = document.activeElement; o.n++; if (f.getAttribute('onclick') !== on) o.lost++; else { if (f.querySelector('.ut-br-t span').textContent !== nm) o.wrong++; } } } pd2Close();
    /* отчёт клиента: 60 случайных наборов групп — просвет между строками не больше строки */
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:1080px'; document.body.appendChild(box); for (let t = 0; t < 60; t++) { const g = Array.from({ length: 1 + rnd(6) }, (_, i) => { const n = 2 + rnd(11); return { t: 'Г' + i, n, no: '', it: Array.from({ length: n }, (_, j) => ['З' + j, String(99 - j), 99 - j]) }; }); box.innerHTML = utrHTML({ m: [{ t: 'Охват' }], views: [{ p: '', kpi: ['1'], ch: [null], gr: [g], best: [null] }] }, 0, 0); box.querySelectorAll('.utg-l').forEach(l => { const k = [...l.children].map(e => e.getBoundingClientRect()); for (let i = 1; i < k.length; i++) o.hole = Math.max(o.hole, Math.round(k[i].top - k[i - 1].bottom)); }); } box.remove(); return o; });
  ok('нажали на полоску — фокус остался на том же значении: 120 нажатий; у клиента ни в одном из 60 наборов нет дыр между строками', F2.n === 120 && !F2.lost && !F2.wrong && F2.hole <= 52, F2);

  console.log('[М] поиск, фильтры и порядок отчётов');
  await page.setViewportSize({ width: 1500, height: 900 });
  const N1 = await page.evaluate(async () => { const o = {}, P = PROJECTS[0], $ = q => document.querySelector(q), B = q => [...document.querySelectorAll(q)], was = P._uts, fl = P._uf; pd2Close(); try { localStorage.removeItem('utl_v'); } catch (e) { } UTL_V = 'card'; P._uf = null;
    const mk = (id, title, ic, p, up, h) => ({ id, project_id: 'p1', title, file_name: title + '.xlsx', rows_total: 10, updated_at: up, look: { ic, c: 1 }, card: { v: 10, ic, p, n: 1, a: [{ k: 'a', h, v: '100' }] } });
    /* данные: А — дек 26…мар 27, Б — ноя 26, В — янв 27, Г — без дат */
    const R = [mk('a', 'Контент-план', 'play', ['2026-12-15', '2027-03-10'], '2026-12-26T10:00:00Z', 'Охват'), mk('b', 'Реклама 10', 'mega', ['2026-11-01', '2026-11-30'], '2026-12-25T10:00:00Z', 'Расход'), mk('c', 'Реклама 2', 'mega', ['2027-01-01', '2027-01-31'], '2026-12-24T10:00:00Z', 'Расход'), mk('d', 'Остатки', 'box', null, '2026-12-23T10:00:00Z', 'Штук')];
    const nm = () => B('.utc-n').map(e => e.textContent).join('|'), sg = () => B('.utl-sg:not(.utl-vw) button').map(b => b.textContent).join('|'), cl = t => B('.utl-sg button').find(b => b.textContent.startsWith(t)).click(), S = t => $('.utl-f select[aria-label="' + t + '"]'), pick = (t, v) => { const s = S(t); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); };
    P._uts = { rows: [R[0]], sent: [] }; adsRerender(); o.one = !$('.utl-f'); P._uts = { rows: R, sent: [{ id: 'r', table_id: 'b', published_at: R[0].updated_at }] }; adsRerender(); await wait(50);
    o.all = [nm(), sg(), $('.utl-n').textContent]; o.bg = getComputedStyle($('#utl-q')).backgroundColor; o.mon = [...S('За какой месяц данные').options].map(x => x.value).join(); o.kd = [...S('Тип отчёта').options].map(x => x.textContent).join();
    cl('У клиента'); o.on = [nm(), $('.utl-n').textContent]; cl('Клиент не видит'); o.off = nm(); cl('Все'); pick('За какой месяц данные', '2027-01'); o.jan = [nm(), sg()]; pick('Тип отчёта', 'mega'); o.both = nm(); cl('У клиента'); o.none = [nm(), !!$('.utl-no')]; $('.utl-no button').click(); o.reset = nm();
    pick('Порядок', 'n'); o.byName = nm(); pick('Порядок', 'p'); o.byData = nm(); utlReset(); o.keepOrder = nm() === o.byData; pick('Порядок', '');
    /* поиск: по названию, показателю; фокус и набранное остаются */
    const q = $('#utl-q'); q.focus(); q.value = 'реклама 2'; q.dispatchEvent(new Event('input', { bubbles: true })); o.q = [nm(), document.activeElement === q, q.value]; q.value = 'охват'; q.dispatchEvent(new Event('input', { bubbles: true })); o.qm = nm(); q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); o.esc = [q.value, nm() === o.all[0], !!$('#pd-body')];
    /* отчёт с выбранным месяцем удалили — фильтр не прячет остальные */
    pick('За какой месяц данные', '2026-11'); P._uts.rows = R.filter(r => r.id !== 'b'); adsRerender(); o.gone = nm(); P._uts.rows = R; P._uf = null;
    /* список: одна невысокая строка на отчёт; вид запоминается */
    const h0 = $('.utc').offsetHeight; B('.utl-vw button')[1].click(); o.row = [h0, Math.max(...B('.utc').map(c => c.offsetHeight)), $('.utc-l dd').textContent, B('.utc-3').length]; try { o.ls = localStorage.getItem('utl_v'); } catch (e) { o.ls = 'row'; } o.open = !!$('.utc .utc-o');
    /* название от человека — не разметка */
    document.activeElement.blur(); P._uf = { q: '"><img src=x onerror=window.__x=1>' }; adsRerender(); await wait(50); o.xss = [window.__x === undefined, $('#utl-q').value]; P._uf = null;
    /* имя файла с Мака (й — из двух знаков); длинная сумма целиком; у несчитанного — пояснение, и по месяцу его честно не отобрать */
    P._uts = { rows: [Object.assign({}, R[0], { title: 'Рейтинг'.normalize('NFD') }), mk('e', 'Сумма', 'coin', ['2026-01-01', '2026-02-28'], R[0].updated_at, 'Выручка'), Object.assign({}, R[3], { card: null })], sent: [] }; P._uts.rows[1].card.a[0].v = '1 234 567 890 сум'; P._utTr = { d: 2 }; P._uf = { q: 'рейтинг' }; adsRerender(); o.nfd = B('.utc').length; P._uf = null; adsRerender(); const dd = B('.utc-l dd')[1]; o.long = [dd.scrollWidth <= dd.clientWidth, dd.title]; o.why = (($('.utc-e') || {}).textContent || ''); P._uf = { m: '2026-01' }; adsRerender(); o.wait = ($('.utl-lim') || {}).textContent || ''; P._uf = null; P._uts = { rows: R, sent: [] };
    /* новый отчёт виден, даже если стоял фильтр */
    P._uts = was; P._uf = { s: 'on', q: 'нет такого', o: 'n' }; utOpen(); await utFile(new File([__csv], 'Свежий.csv')); await utSave(); pd2Close(); await wait(100); o.fresh = [B('.utc-n').some(e => e.textContent === 'Свежий'), JSON.stringify(P._uf)]; const x = __db.findIndex(r => r.title === 'Свежий'); __db.splice(x, 1); await utList(P);
    B('.utl-vw button')[0] && B('.utl-vw button')[0].click(); UTL_V = 'card'; P._uf = fl; adsRerender(); await wait(400); return o; });
  ok('один отчёт — фильтры не нужны; четыре — поиск, «Все 4 / У клиента 1 / Клиент не видит 3», месяцы и типы только те, что есть', N1.one && N1.all[0] === 'Контент-план|Реклама 10|Реклама 2|Остатки' && N1.all[1] === 'Все4|У клиента1|Клиент не видит3' && N1.mon === ',2027-03,2027-02,2027-01,2026-12,2026-11' && N1.kd === 'Все типы,Контент,Реклама,Склад и товары', N1);
  ok('статус, месяц и тип отбирают вместе; январь: контент-план (дек — мар) и реклама 2', N1.on.join() === 'Реклама 10,1 из 4' && N1.off === 'Контент-план|Реклама 2|Остатки' && N1.jan.join() === 'Контент-план|Реклама 2,Все2|У клиента0|Клиент не видит2' && N1.both === 'Реклама 2', N1);
  ok('ничего не подошло — так и сказано, одна кнопка возвращает всё', N1.none[0] === '' && N1.none[1] && N1.reset.split('|').length === 4, N1);
  ok('порядок: по названию «2» раньше «10»; по дате данных — свежие сверху, без дат в конце; сброс порядок не трогает', N1.byName === 'Контент-план|Остатки|Реклама 2|Реклама 10' && N1.byData === 'Контент-план|Реклама 2|Реклама 10|Остатки' && N1.keepOrder, N1);
  ok('поиск по названию и по показателю, курсор остаётся в поле; Esc очищает', N1.q.join() === 'Реклама 2,true,реклама 2' && N1.qm === 'Контент-план' && N1.esc[0] === '' && N1.esc[1], N1);
  ok('месяца больше нет — фильтр не прячет остальные отчёты; новый отчёт виден всегда', N1.gone === 'Контент-план|Реклама 2|Остатки' && N1.fresh[0] && N1.fresh[1] === '{"o":"n"}', N1);
  ok('«Список» — строка ниже 90px вместо карточки, с цифрой и кнопкой открыть; вид запомнен', N1.row[0] > 150 && N1.row[1] < 90 && N1.row[2] === '100' && N1.row[3] === 0 && N1.ls === 'row' && N1.open, N1);
  ok('имя файла с Мака находится; длинная сумма в списке видна целиком; у несчитанного отчёта — пояснение', N1.nfd === 1 && N1.long[0] && N1.long[1] === '1 234 567 890 сум' && /посчитаются/.test(N1.why) && /Ещё 1 отчёт без/.test(N1.wait), N1);
  /* списки с клавиатуры: короткий и длинный с поиском */
  await page.evaluate(async () => { const P = PROJECTS[0]; window.__was = P._uts; const w = JSON.parse(JSON.stringify(P._uts.rows[0])); P._uts = { sent: [], rows: ['2026-01', '2025-03'].map((m, i) => Object.assign(JSON.parse(JSON.stringify(w)), { id: 'k' + i, title: 'К' + i, card: { v: 10, ic: 'bars', p: [m + '-01', i ? '2026-01-05' : m + '-05'], n: 0, a: [] } })) }; P._uf = null; adsRerender(); await wait(200); });
  const kb = q => page.focus('.utl-s:nth-of-type(' + q + ') .ddx-btn'), F9 = () => page.evaluate(() => [JSON.stringify(PROJECTS[0]._uf || {}), !!document.getElementById('ddx-menu'), document.activeElement.className.includes('ddx-btn')].join());
  await kb(3); for (const k of ['Enter', 'ArrowDown', 'ArrowDown', 'Enter']) await page.keyboard.press(k); await page.waitForTimeout(60); const K1 = await F9();
  await kb(1); await page.keyboard.press('Enter'); await page.keyboard.type('март'); await page.evaluate(() => adsRerender()); await page.keyboard.type(' 2025'); await page.keyboard.press('Enter'); await page.waitForTimeout(60); const K2 = await F9(), K3 = await page.getAttribute('.utl-s:nth-of-type(1) .ddx-btn', 'aria-label');
  await page.evaluate(() => { PROJECTS[0]._uf = null; adsRerender(); }); await page.click('.utl-s:nth-of-type(1) .ddx-btn'); const mb = await page.locator('#ddx-menu .ddx-o').nth(3).boundingBox(); await page.mouse.move(mb.x + 20, mb.y + 8); await page.keyboard.type('март 2025'); await page.keyboard.press('Enter'); await page.waitForTimeout(60); const K4 = await F9(); await page.mouse.move(2, 2);
  await page.evaluate(() => { const P = PROJECTS[0]; P._uf = null; P._uts = __was; adsRerender(); });
  ok('списки работают с клавиатуры: стрелки и Enter выбирают порядок; в месяцах поиск «март 2025» и Enter берут найденное, даже если страница обновилась или мышь стоит над списком', K1 === '{"o":"n"},false,true' && K2 === '{"o":"n","m":"2025-03"},false,true' && K3 === 'За какой месяц данные: Март 2025' && K4 === '{"m":"2025-03"},false,true', [K1, K2, K3, K4]);
  ok('поле поиска в цвете кабинета, не белое системное', N1.bg !== 'rgb(255, 255, 255)', N1.bg);
  ok('текст поиска не становится разметкой', N1.xss[0] && /onerror/.test(N1.xss[1]), N1.xss);

  console.log('[Л] находки проверки отправки');
  await page.setViewportSize({ width: 1500, height: 900 });
  const L1 = await page.evaluate(async () => { const o = {}, $ = q => document.querySelector(q), B = q => [...document.querySelectorAll(q)], sp = x => String(x).replace(/\s/g, ' '), lab = t => B('.utp-c').find(l => l.querySelector('span').firstChild.textContent === t), note = v => { $('#utp-n').value = v; $('#utp-n').oninput(); },
      load = async t => { pd2Close(); utOpen(); await utFile(new File([t], 'x.csv')); UT.T.ask.forEach(q => { if (!q.val) utAnswer(q.id, q.o[0][0]); }); }, tick = (h, v) => { const d = UT.T.dims.find(x => x.h === h); utTick(d.i, d.vals.indexOf(v)); }, d2 = i => ('0' + i).slice(-2);
    let t = 'Дата;Формат;Менеджер;Охват;Лайки;Расход\n'; for (let i = 1; i <= 28; i++) t += d2(i) + '.12.2026;' + ['Reels', 'Пост', 'Сторис'][i % 3] + ';' + ['Мираншах', 'Нур-Ислам'][i % 2] + ';' + i * 10 + ';' + i + ';' + i * 1000 + '\n';
    /* расход и менеджер отметили, составили черновик, вернули «Безопасное» — в тексте их больше нет */
    __rp.length = 0; await load(t); utRep(); lab('Расход').click(); lab('Менеджер').click(); utRepText(); o.had = /расход/.test($('#utp-n').value) && /Мираншах/.test($('#utp-n').value); $('[data-ps=safe]').click(); o.clean = !/асход|Мираншах|Нур-Ислам/.test($('#utp-n').value);
    /* то же, но словами агентства: отправить нельзя, пока не уберут или не подтвердят */
    note('Мираншаха похвалите'); utRepView(); o.name = [$('#utp-go').disabled, /Мираншах/.test($('#utp-w').innerText)]; await utRepSend(); o.held = __rp.length; note('Без расходов'); utRepView(); o.metric = $('#utp-go').disabled; $('.utp-ok').click(); o.okn = $('#utp-go').disabled; note('Хороший месяц'); utRepView(); o.free = $('#utp-go').disabled;
    /* отправили с черновиком, поставили фильтр, открыли снова: текст по новым цифрам, повторное нажатие второго абзаца не добавляет. Reels: 1350 и 135 */
    note(''); utRepText(); await utRepSend(); await wait(60); if (UT.rep) utRepOff(); tick('Формат', 'Reels'); utRep(); utRepText(); o.again = sp($('#utp-n').value); note('х'.repeat(1460)); __say.length = 0; utRepText(); o.cut = [$('#utp-n').value.length, __say.length]; utRepOff();
    /* внутренние названия: «Безопасное» и «Снять всё» снимают и «Самые заметные» */
    let q = 'Дата;Название;Формат;Охват\n'; for (let i = 1; i <= 12; i++) q += d2(i) + '.12.2026;Сотрудник ' + i + ' внутренний;' + ['Reels', 'Пост'][i % 2] + ';' + i * 10 + '\n'; await load(q); utRep(); UT.rep.best = true; utRepView(); o.pr = [_utRepIs('safe')]; $('[data-ps=safe]').click(); o.pr.push(UT.rep.best, /внутренний/.test(JSON.stringify(utSnap()))); $('[data-ps=none]').click(); o.pr.push(UT.rep.ch, UT.rep.best);
    /* 3-го 999 800, 9-го 1 000 000: сильнее 9-е */
    let w = 'Дата;Формат;Охват\n'; for (let i = 1; i <= 12; i++) w += d2(i) + '.12.2026;' + ['Reels', 'Пост'][i % 2] + ';' + (i === 3 ? 999800 : i === 9 ? 1000000 : 500) + '\n'; await load(w); utRep(); utRepText(); o.day = sp($('#utp-n').value).match(/день — ([^,]+), охват: ([\d ]+)/).slice(1).join('|');
    /* доли по валюте: кольца и полосы нет ни без фильтра, ни с одной валютой */
    let c = 'Дата;Валюта;Расход;Клики\n'; for (let i = 1; i <= 12; i++) c += d2(i) + '.12.2026;' + ['USD;100', 'UZS;1000000', 'EUR;50'][i % 3] + ';5\n'; await load(c); utSet('m', UT.T.metrics.findIndex(x => x.h === 'Расход')); o.ring = [!!$('.utd-rg,.utd-st')]; tick('Валюта', 'USD'); o.ring.push(!!$('.utd-rg,.utd-st'));
    /* 700 + 600 + 700 без формата = 2000, как на плитке; с фильтром в центре только выбранное */
    let z = 'Дата;Формат;Охват\n'; for (let i = 0; i < 20; i++) z += d2(i + 1) + '.12.2026;' + (i < 7 ? 'Пост' : i < 13 ? 'Reels' : '') + ';100\n'; await load(z); const ce = () => sp(($('.utd-rg') || { innerText: '' }).innerText); o.tot = ce(); tick('Формат', 'Reels'); o.sel = ce();
    /* 35 городов, отмечено 9 и 30 */
    let g = 'Дата;Город;Охват\n'; for (let i = 0; i < 400; i++) g += d2(i % 28 + 1) + '.12.2026;Город номер ' + i % 35 + ';' + (i + 1) + '\n'; await load(g); const D = UT.T.dims[0]; for (let i = 0; i < 9; i++) utTick(D.i, i); o.chip = [$('.utd-pb b').textContent, /выбрано 9 из 35/.test($('.utd-bar').innerText)]; for (let i = 9; i < 30; i++) utTick(D.i, i); utRep(); UT.rep.d[D.key] = true; o.sub = /выбрано 30 из 35/.test(utSnap().sub); utRepOff(); utReset();
    /* поиск из одной таблицы не прячет значения другой */
    const mk = (h, k) => { let x = h + ';Дата;Охват\n'; for (let i = 0; i < 60; i++) x += h + ' ' + i % k + ';' + d2(i % 28 + 1) + '.12.2026;' + (i + 1) + '\n'; return x; }; await load(mk('Город', 12) + '\n\n' + mk('Канал', 3)); o.g = UT.groups.length; utFind(UT.T.dims[0].i, 'Город 1'); utTable(1); o.other = B('.utd-o').length;
    /* закрыли прокрученный дашборд — копия не прыгает наверх */
    await load(t); await wait(1500); $('.utd-c').scrollTop = 300; const sc = $('.utd-c').scrollTop; pd2Close(); const gh = $('.mv-ghost'); o.gh = [sc > 0, gh ? gh.shadowRoot.querySelector('.utd-c').scrollTop === sc : 'нет']; await wait(500);
    /* 60 000 строк: поиск по фильтру не вешает страницу */
    let big = 'Дата;Город;Охват\n'; for (let i = 0; i < 60000; i++) big += d2(i % 28 + 1) + '.' + d2(i % 12 + 1) + '.2025;Город ' + i % 35 + ';' + (i % 900 + 1) + '\n'; await load(big); const t0 = performance.now(); utFind(UT.T.dims[0].i, '1'); o.ms = Math.round(performance.now() - t0); await load(t); utRep(); return o; });
  ok('сняли расход и менеджера — из черновика ушли и цифры, и имена', L1.had && L1.clean, L1);
  ok('имя или скрытая цифра в своём тексте, даже в падеже, — отправка стоит, пока не уберут или не подтвердят', L1.name.every(Boolean) && L1.held === 0 && L1.metric && !L1.okn && !L1.free, L1);
  ok('повторная отправка с фильтром — текст по новым цифрам и один: 1 350, а не 4 060', /охват — 1 350, лайки — 135\./.test(L1.again) && !/4 060/.test(L1.again) && L1.again.split('охват — ').length === 2, L1.again);
  ok('черновик не помещается — не режем число пополам, а говорим', L1.cut.join() === '1460,1', L1.cut);
  ok('«Безопасное» убирает и внутренние названия; «Снять всё» — график и лидеров', L1.pr.join() === 'false,false,false,false,false', L1.pr);
  ok('самый сильный день — 9 декабря, 1 000 000, а не 999 800', L1.day === '9 декабря|1 000 000', L1.day);
  ok('разные валюты в доли не складываются', L1.ring.join() === 'false,false', L1.ring);
  ok('доли сходятся с плиткой: 2 000 всего вместе со строками без формата; с фильтром — 600 выбрано', /2 000 всего/.test(L1.tot) && /600 выбрано/.test(L1.sel), L1);
  ok('отмечено 9 из 35 — так и написано; клиент видит «выбрано 30 из 35», а не обрезанный список', L1.chip[0] === '9' && L1.chip[1] && L1.sub, L1);
  ok('поиск из одной таблицы не прячет значения другой', L1.g === 2 && L1.other === 3, L1);
  ok('закрытие прокрученного отчёта не прыгает наверх; поиск в 60 000 строк — быстрее 300 мс', L1.gh.join() === 'true,true' && L1.ms < 300, L1);
  const E1 = []; const st = () => page.evaluate(() => [document.getElementById('ov-pd2').classList.contains('on'), !!(UT && UT.rep)].join()); E1.push(await st()); await page.focus('#utp-n'); await page.keyboard.press('Escape'); await page.waitForTimeout(80); E1.push(await st()); await page.keyboard.press('Escape'); await page.waitForTimeout(80); E1.push(await st());
  ok('Esc: из отправки — назад к дашборду, и только второй закрывает отчёт', E1.join('|') === 'true,true|true,false|false,false', E1);
  await page.setViewportSize({ width: 390, height: 844 });
  const M1 = await page.evaluate(async csv => { utOpen(); await utFile(new File([csv], 'x.csv')); utRep(); await wait(80); const $ = q => document.querySelector(q), S = $('.utp'), r = $('#utr-box').getBoundingClientRect(); S.scrollTop = 200; const y = S.scrollTop; $('[data-ps=main]').click(); const o = { gap: innerHeight - Math.round($('.utp-foot').getBoundingClientRect().bottom), w: r.width, l: r.left, y, keep: $('.utp').scrollTop, wide: document.documentElement.scrollWidth }; pd2Close(); await wait(300); return o; }, await page.evaluate(() => __csv));
  ok('на телефоне отчёт клиента виден под настройками во всю ширину; галочка не сбрасывает прокрутку; под кнопками нет пустой полосы', M1.gap === 0 && M1.w > 330 && M1.l >= 0 && M1.y === 200 && M1.keep === 200 && M1.wide <= 390, M1);
  await page.setViewportSize({ width: 1500, height: 900 });

  const Z = await page.evaluate(async () => { const r = PROJECTS[0]._uts.rows[0]; r.card = { ic: 'food', v: 10, a: [{ k: 'a', h: 'Выручка', v: '184 320 000 000 сум' }, { k: 'b', h: 'Себестоимость со скидкой', v: '99 999 999 999 сум' }] }; r.look = null; r.rows_total = 1240; adsRerender(); await wait(30); return { cut: [...document.querySelectorAll('.utc-v')].filter(b => { const g = document.createRange(); g.selectNodeContents(b); return g.getBoundingClientRect().right > b.parentElement.getBoundingClientRect().right - 8 || b.getBoundingClientRect().bottom > b.parentElement.getBoundingClientRect().bottom; }).length, t: document.querySelector('.utc-h p').textContent }; });
  ok('две длинные суммы на карточке видны целиком; «1 240 строк»', Z.cut === 0 && /1\s240 строк/.test(Z.t), Z);
  const GL = await page.evaluate(() => [...document.querySelectorAll('.utc, .utc *')].filter(e => ['', '::before', '::after'].some(q => { const c = getComputedStyle(e, q || null); return c.boxShadow !== 'none' || c.textShadow !== 'none' || /drop-shadow|blur/.test(c.filter) || /radial-gradient/.test(c.backgroundImage); })).map(e => e.className).slice(0, 5));
  ok('на карточках нет свечений: ни теней, ни ореолов, ни бликов', GL.length === 0, GL);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  ok('на телефоне карточка не шире экрана', await page.evaluate(() => { const r = document.querySelector('.utc').getBoundingClientRect(), a = document.querySelector('.utc-h p').getBoundingClientRect(), g = document.querySelector('.utc-g').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && a.right <= g.left + 1; }));
  ok('ошибок на странице нет', !errs.length, errs);
  await b.close(); console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────'); process.exit(fail ? 1 : 0);
})();
