/* probe_plday — Планёрка: «Мой день».

   «Сейчас» — четверг 10 декабря 2026, 12:00, часы — Ташкент. Доска «классика».
   Данные и что из них следует (посчитано на бумаге):
     d1  Входящие · Семья · в плане 10.12 (порядок 1024)                    план, открыта
     d2  Сегодня · в плане 10.12 (2048) · срок 10.12 18:00                  план, открыта
     d10 Входящие · в плане 10.12 (3072) · срок 10.12                       план, открыта
     d3  Готово · в плане 10.12 (512) · сделана 10.12 09:00                 план, сделана
     d4  Входящие · срок 10.12                                              подсказка «Срок сегодня»
     d5  Входящие · срок 09.12                                              подсказка «Просрочено»
     d6  Сегодня · срок 10.12 11:00                                         «Просрочено» (не «сегодня»)
     d7  Входящие · в плане 09.12 (1024)                                    «Не успели раньше»
     d8  Готово · в плане 09.12 · сделана 09.12                             нигде
     d9  Готово · сделана 10.12 10:00 · не в плане                          «ещё 1 сделано вне плана»
     d11 Входящие · без срока и плана                                       нигде
   План: открытые d1, d2, d10; сделано d3 → «1 из 4», 25%.
   Подсказки: просрочено d5 (срок 09.12 23:59), d6 (10.12 11:00); сегодня d4; не успели d7.
   Шаги: d4 в план → порядок 3072+1024 = 4096; «не успели» в план → d7: 5120;
   d1 сделана → «2 из 6»; вернули → во «Входящие» (откуда пришла) → «1 из 6»;
   d2 убрали из плана → снова в «Срок сегодня»;
   Alt+↓ на d1 в [d1 d10 d4 d7] → между d10 (3072) и d4 (4096) = 3584 → [d10 d1 d4 d7];
   d7 наверх → 3072 − 1024 = 2048 → [d7 d10 d1 d4];
   d4 убрали и вернули → max(3584) + 1024 = 4608; d11 из окна задачи → 4608 + 1024 = 5632;
   быстрая запись в план → 5632 + 1024 = 6656.
   После полуночи (11.12 00:05): открытые из плана 10.12 без срока — «не успели» (d7 d1 d11),
   со сроком 10.12 — уже «просрочено» (d10 d4): каждая задача — в одной группе.
   Рабочие задачи: w2 (08.12, просрочена) раньше w1 (сегодня 15:00); архивный проект, сделанная,
   чужая и будущая — не видны; w8 — человек в составе, а не основной исполнитель — видна.
   [G]: d6 в план → 6656 + 1024 = 7680; наверх мышью над d7 (2048) → 1024;
   ничья d1 = d10 = 3072 и Alt+↓ на d7 → перенумерация всего плана по порядку
   (d3 512→1024, d6 1024→2048, d7→3072, d1→4096, d10→5120, …), затем d7 между d1 и d10 → 4608;
   две быстрые записи подряд → max плана 8192 (8 строк × 1024) → 9216 и 10240. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FAKE = fs.readFileSync(path.join(__dirname, 'planner_fake.js'), 'utf8');
const NOW = '2026-12-10T12:00:00+05:00';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(FAKE);
  await page.evaluate(async (now) => {
    window.LIVE = false;
    window.toast = t => (window.__toasts = (window.__toasts || [])).push(String(t));
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    window.ME = window.tMe();
    try { localStorage.clear(); } catch (_) {}
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('page-login').classList.add('hidden');
    document.getElementById('app-ag').classList.add('on');
    applyAgencyPerms();
    window.__dl = []; window.dlGoto = (pid, type, id) => window.__dl.push([pid, type, id]);
    window.__plWork = [
      { id: 'w1', title: 'Макет баннера', status: 'in_progress', assignee_id: 'u1', due_date: '2026-12-10', due_time: '15:00', project_id: 'p1', projects: { name: 'Проект А', status: 'active' } },
      { id: 'w2', title: 'Отчёт клиенту', status: 'todo', assignee_id: 'u1', due_date: '2026-12-08', due_time: null, project_id: 'p2', projects: { name: 'Проект Б', status: 'active' } },
      { id: 'w3', title: 'Старый проект', status: 'todo', assignee_id: 'u1', due_date: '2026-12-09', project_id: 'p3', projects: { name: 'Архив', status: 'archived' } },
      { id: 'w4', title: 'Сделано', status: 'done', assignee_id: 'u1', due_date: '2026-12-10', project_id: 'p1', projects: { name: 'Проект А', status: 'active' } },
      { id: 'w5', title: 'Чужая', status: 'todo', assignee_id: 'u2', due_date: '2026-12-10', project_id: 'p1', projects: { name: 'Проект А', status: 'active' } },
      { id: 'w6', title: 'Завтра', status: 'todo', assignee_id: 'u1', due_date: '2026-12-11', project_id: 'p1', projects: { name: 'Проект А', status: 'active' } }];
    const io = __plFake(); await io.bootstrap('classic');
    const db = __plDB, C = n => db.cols.find(c => c.name === n).id, G = n => db.cats.find(c => c.name === n).id;
    const T = (id, o) => db.tasks.push(Object.assign({ id, subtasks: [], links: [], description: null, due_date: null, due_time: null, priority: null, difficulty: null,
      category_id: null, completed_at: null, my_day: null, my_day_pos: 0, created_at: '2026-12-01T10:00:00+05:00', column_since: '2026-12-01T10:00:00+05:00', pos: 0 }, o));
    T('d1', { title: 'Позвонить маме', column_id: C('Входящие'), category_id: G('Семья'), my_day: '2026-12-10', my_day_pos: 1024, pos: 0 });
    T('d2', { title: 'Отчёт', column_id: C('Сегодня'), my_day: '2026-12-10', my_day_pos: 2048, due_date: '2026-12-10', due_time: '18:00' });
    T('d10', { title: 'Купить подарок', column_id: C('Входящие'), my_day: '2026-12-10', my_day_pos: 3072, due_date: '2026-12-10', pos: 1024 });
    T('d3', { title: 'Зарядка', column_id: C('Готово'), my_day: '2026-12-10', my_day_pos: 512, completed_at: '2026-12-10T09:00:00+05:00' });
    T('d4', { title: 'Оплатить интернет', column_id: C('Входящие'), due_date: '2026-12-10', pos: 2048 });
    T('d5', { title: 'Сдать анализы', column_id: C('Входящие'), due_date: '2026-12-09', pos: 3072 });
    T('d6', { title: 'Созвон', column_id: C('Сегодня'), due_date: '2026-12-10', due_time: '11:00', pos: 1024 });
    T('d7', { title: 'Разобрать почту', column_id: C('Входящие'), my_day: '2026-12-09', my_day_pos: 1024, pos: 4096 });
    T('d8', { title: 'Тренировка', column_id: C('Готово'), my_day: '2026-12-09', completed_at: '2026-12-09T15:00:00+05:00', pos: 1024 });
    T('d9', { title: 'Ужин', column_id: C('Готово'), completed_at: '2026-12-10T10:00:00+05:00', pos: 2048 });
    T('d11', { title: 'Книга', column_id: C('Входящие'), pos: 5120 });
    PL.nowOverride = now; await plLoad(true); agNav('planner'); await new Promise(z => setTimeout(z, 150));
  }, NOW);

  const view = () => page.evaluate(() => {
    const ids = sel => [...document.querySelectorAll(sel)].map(e => e.dataset.tid);
    const txt = sel => ((document.querySelector(sel) || {}).textContent || '').trim();
    return { plan: ids('.pl-dplan .pl-drow:not(.done)'), done: ids('.pl-dplan .pl-drow.done'),
      over: ids('.pl-dsug[data-g="over"] .pl-drow'), today: ids('.pl-dsug[data-g="today"] .pl-drow'), missed: ids('.pl-dsug[data-g="missed"] .pl-drow'),
      prog: txt('.pl-dprog-n'), pct: txt('.pl-dprog-p'), extra: txt('.pl-dprog-x'), sum: txt('.pl-dsum'), hasHead: !!document.querySelector('.pl-head'), dctl: !!document.querySelector('.pl-dtop .pl-dctl .pl-vsegm'), h1vis: [...document.querySelectorAll('.pl-wrap h1')].some(h => h.offsetWidth > 1),
      segs: [...document.querySelectorAll('.pl-dsegs i')].map(i => i.classList.contains('on') ? 1 : 0).join(''),
      work: [...document.querySelectorAll('.pl-wrow')].map(e => e.dataset.wid), workErr: txt('.pl-werr') };
  });

  console.log('[A] вид «Мой день»');
  const A = await page.evaluate(async () => {
    const segs = [...document.querySelectorAll('.pl-vsegm button')].map(b => b.childNodes[0].textContent.trim());
    document.querySelector('.pl-vsegm button').click(); await new Promise(z => setTimeout(z, 200));
    const h = document.querySelector('.pl-dhead').getBoundingClientRect(), pl = document.querySelector('.pl-dplan').getBoundingClientRect();
    const lastOpen = [...document.querySelectorAll('.pl-dplan .pl-dlist .pl-drow')].pop(), dh = document.querySelector('.pl-dplan .pl-ddoneh');
    const doneGap = lastOpen && dh ? Math.round(dh.getBoundingClientRect().top - lastOpen.getBoundingClientRect().bottom) : null;
    const n = document.querySelector('.pl-vsegm button .pl-segn');
    return { segs, view: PL.view, shown: !!document.querySelector('.pl-myday'), head: Math.round(h.height), planBot: Math.round(pl.bottom), ih: innerHeight,
      over: n ? n.textContent.trim() : null, doneGap };
  });
  ok('«Сделано» — сразу под планом, а не внизу карточки', A.doneGap !== null && A.doneGap <= 40, A.doneGap);

  /* 30 дел в плане и 30 рабочих задач: экран стоит, листается каждый блок сам.
     Окно 1600×1000 — все три карточки кончаются не ниже 1000, у области прокрутки раздела запаса нет. */
  const FX = await page.evaluate(async () => {
    const inb = __plDB.cols.find(c => c.kind === 'inbox').id, w0 = window.__plWork.slice();
    for (let i = 0; i < 30; i++) {
      __plDB.tasks.push({ id: 'f' + i, title: 'Дело ' + i, column_id: inb, pos: 20000 + i, subtasks: [], links: [], description: null, due_date: null, due_time: null,
        priority: null, difficulty: null, category_id: null, completed_at: null, my_day: '2026-12-10', my_day_pos: 10000 + i * 1024,
        created_at: '2026-12-01T10:00:00+05:00', column_since: '2026-12-01T10:00:00+05:00' });
      window.__plWork.push({ id: 'wf' + i, title: 'Рабочая ' + i, status: 'todo', assignee_id: 'u1', due_date: '2026-12-10', due_time: null, project_id: 'p1', projects: { name: 'Проект А', status: 'active' } });
    }
    await plLoad(true); await plWorkLoad(true); plPaint(); await new Promise(z => setTimeout(z, 150));
    const c = document.getElementById('content-ag'), bot = s => Math.round(document.querySelector(s).getBoundingClientRect().bottom);
    const sc = s => { const e = document.querySelector(s + ' .pl-dscroll'); return !!e && e.scrollHeight > e.clientHeight; };
    const r = { page: c.scrollHeight - c.clientHeight, ih: innerHeight, plan: bot('.pl-dplan'), sug: bot('.pl-dsugs'), work: bot('.pl-dwork'),
      planScroll: sc('.pl-dplan'), workScroll: sc('.pl-dwork') };
    const pe = document.querySelector('.pl-dplan .pl-dscroll');
    if (pe) { pe.scrollTop = 200; await new Promise(z => setTimeout(z, 50));
      const top = pe.getBoundingClientRect().top, row = [...pe.querySelectorAll('.pl-dlist .pl-drow')].find(e => e.getBoundingClientRect().top > top + 10);
      r.marked = row ? row.dataset.tid : null; if (row) row.querySelector('.pl-dchk').click(); await new Promise(z => setTimeout(z, 300));
      r.markedDone = !!(__plDB.tasks.find(t => t.id === r.marked) || {}).completed_at;
      r.kept = document.querySelector('.pl-dplan .pl-dscroll').scrollTop; }
    __plDB.tasks = __plDB.tasks.filter(t => !/^f\d+$/.test(t.id)); window.__plWork = w0;
    await plLoad(true); await plWorkLoad(true); plPaint(); return r;
  });
  ok('30 дел в плане и 30 по работе — страница не прокручивается', FX.page === 0, FX);
  ok('все три блока помещаются в окно', FX.plan <= FX.ih && FX.sug <= FX.ih && FX.work <= FX.ih, FX);
  ok('план и «По работе» листаются внутри себя', FX.planScroll && FX.workScroll, FX);
  ok('отметили дело в пролистанном плане — список не прыгает наверх (прокрутка 200 осталась)', FX.markedDone && FX.kept === 200, FX);
  /* 880 px — блоки уже в один столбец: там листается страница, а у блоков есть высота */
  await page.setViewportSize({ width: 880, height: 900 }); await page.waitForTimeout(150);
  const NW = await page.evaluate(() => ['.pl-dsugs', '.pl-dwork'].map(s => Math.round(document.querySelector(s + ' .pl-dscroll').getBoundingClientRect().height)));
  /* телефон 360 px: шапка с процентом переносится, а не вылезает за экран */
  await page.setViewportSize({ width: 360, height: 800 }); await page.waitForTimeout(150);
  const PH = await page.evaluate(() => { const h = document.querySelector('.pl-dhead'), c = document.getElementById('content-ag'), sg = document.querySelector('.pl-dctl .pl-vsegm'), on = sg.querySelector('button.on');
    return { head: h.scrollWidth - h.clientWidth, page: c.scrollWidth - c.clientWidth, seg: Math.round(sg.getBoundingClientRect().bottom - on.getBoundingClientRect().bottom) }; });
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(150);
  ok('880 px (один столбец): у «Подсказок» и «По работе» видно содержимое', NW.every(h => h >= 30), NW);
  ok('телефон 360 px: шапка «Мой день» помещается в ширину, страница не едет вбок', PH.head === 0 && PH.page === 0, PH);
  ok('телефон 360 px: кнопка вида — внутри рамки переключателя, снизу есть отступ', PH.seg >= 3, PH);
  /* полный экран и ноутбук 125%: как в макете — процент слева, текст справа в той же строке; переключатель вида не растягивается в высоту */
  const FS = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200);
    return page.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), p = r('.pl-dprog-p'), t = r('.pl-dprog');
      return { side: t.left >= p.right && t.top < p.bottom, seg: Math.round(r('.pl-dctl .pl-vsegm').height), ibtn: Math.round(r('.pl-dctl .pl-ibtn').height),
        over: (e => e.scrollWidth - e.clientWidth)(document.querySelector('.pl-dhead')) }; }); };
  const FS1 = await FS(1536, 864), FS2 = await FS(1920, 1080), FS3 = await FS(1600, 1000), FS4 = await FS(1440, 900);
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(150);
  ok('«Мой день» 1440×900, 1536×864, 1920×1080, 1600: процент и текст итога — рядом, не друг под другом', [FS1, FS2, FS3, FS4].every(x => x.side && !x.over), { FS1, FS2, FS3, FS4 });
  ok('переключатель вида — не выше 64 px, значки под ним — не выше 64 px (не растягиваются по высоте итога)',
    [FS1, FS2, FS3, FS4].every(x => x.seg <= 64 && x.ibtn <= 64), { FS1, FS2, FS3, FS4 });
  const SUN = await page.evaluate(() => { const d = document.createElement('p'); d.className = 'pl-dsum'; d.innerHTML = 'нажмите ' + plIconSVG('sun', 'pl-ic pl-ic-t') + ' на карточке';
    document.querySelector('.pl-wrap').appendChild(d); const h = Math.round(d.getBoundingClientRect().height), lh = parseFloat(getComputedStyle(d).lineHeight); d.remove(); return { h, lh }; });
  ok('значок ☀ внутри фразы — в строке, фраза не рвётся на три строки', SUN.h <= SUN.lh * 1.2, SUN);
  /* Высоту ряда итога задаёт самая высокая из трёх карточек (они тянутся по ряду) — «Сводка в Telegram»:
     20 + подпись 16 + 10 + текст не больше двух строк 2 × 21,75 + 10 + переключатель 44 + 20 + рамка 2 ≈ 166 (итог: 24 + 90,5 + 24 + 2 ≈ 141).
     Потолок — 180 px: всё остальное окно — плану и подсказкам. */
  ok('итог «Мой день» — крупно, но не выше 180 px: план и подсказки остаются в окне', A.head <= 180, A.head);
  ok('«План на сегодня» тянется до низа окна', A.planBot >= A.ih - 40, A);
  ok('на «Мой день» — сколько просрочено: d5 и d6 → 2', /^,?\s*просрочено\s*2$/i.test(A.over || ''), A.over);
  ok('переключатель вида: «Мой день», «Доска», «Статистика»', JSON.stringify(A.segs) === JSON.stringify(['Мой день', 'Доска', 'Статистика']), A);
  ok('«Мой день» открывается', A.view === 'day' && A.shown, A);
  let V = await view();
  ok('в «Моём дне» нет шапки с датой и заголовком — переключатель вида в карточке рядом с итогом дня (решение владельца)', !V.hasHead && !V.h1vis && V.dctl, V);
  ok('прогресс — «1 из 4», 25%', V.prog === '1 из 4' && V.pct === '25%', V);
  ok('Ещё 1 сделано вне плана', V.extra === 'Ещё 1 сделано вне плана.', V);
  /* план 4 дела, сделано 1 (d3) → осталось 3; из открытых со сроком на сегодня и временем — только d2 «Отчёт» к 18:00 */
  ok('итог дня: «До конца дня — 3 дела, самое срочное — «Отчёт» к 18:00. Ещё 1 сделано вне плана.»',
    V.sum === 'До конца дня — 3 дела, самое срочное — «Отчёт» к 18:00. Ещё 1 сделано вне плана.', V.sum);
  /* в 19:00 срок d2 «Отчёт» (18:00) прошёл — в итоге он «просрочено», а не «к 18:00»; d10 (срок 10.12 без времени) ещё не просрочен */
  const LT = await page.evaluate(() => { PL.nowOverride = '2026-12-10T19:00:00+05:00'; plPaint();
    const t = (document.querySelector('.pl-dsum') || {}).textContent || ''; PL.nowOverride = '2026-12-10T12:00:00+05:00'; plPaint(); return t.trim(); });
  ok('в 19:00 итог называет просроченное: «… просрочено — «Отчёт». Ещё 1 сделано вне плана.»', LT === 'До конца дня — 3 дела, просрочено — «Отчёт». Ещё 1 сделано вне плана.', LT);
  ok('сегменты — по делу на сегмент: 4, закрашен 1', V.segs === '1000', V.segs);
  ok('план — d1, d2, d10 по порядку; сделано — d3', JSON.stringify(V.plan) === '["d1","d2","d10"]' && JSON.stringify(V.done) === '["d3"]', V);
  ok('подсказки: просрочено d5, d6 — по сроку; срок сегодня d4; не успели раньше d7',
    JSON.stringify(V.over) === '["d5","d6"]' && JSON.stringify(V.today) === '["d4"]' && JSON.stringify(V.missed) === '["d7"]', V);

  console.log('\n[B] план');
  await page.evaluate(async () => { document.querySelector('.pl-dsug[data-g="today"] .pl-drow[data-tid="d4"] .pl-dplus').click(); await new Promise(z => setTimeout(z, 150)); });
  V = await view(); const d4 = await page.evaluate(() => { const t = __plDB.tasks.find(x => x.id === 'd4'); return [t.my_day, t.my_day_pos]; });
  ok('d4 в план — порядок 4096, в конце плана, из подсказок ушла', d4[0] === '2026-12-10' && d4[1] === 4096 && JSON.stringify(V.plan) === '["d1","d2","d10","d4"]' && V.today.length === 0, { V, d4 });
  await page.evaluate(async () => { document.querySelector('.pl-dsug[data-g="missed"] .pl-dall').click(); await new Promise(z => setTimeout(z, 200)); });
  V = await view(); const d7 = await page.evaluate(() => { const t = __plDB.tasks.find(x => x.id === 'd7'); return [t.my_day, t.my_day_pos]; });
  ok('«не успели» — всё в план: d7 на сегодня, порядок 5120', d7[0] === '2026-12-10' && d7[1] === 5120 && V.missed.length === 0, { V, d7 });
  ok('прогресс — «1 из 6»', V.prog === '1 из 6', V);
  await page.evaluate(async () => { document.querySelector('.pl-dplan .pl-drow[data-tid="d1"] .pl-dchk').click(); await new Promise(z => setTimeout(z, 200)); });
  V = await view(); const s1 = await page.evaluate(() => { const t = __plDB.tasks.find(x => x.id === 'd1'); return { col: __plDB.cols.find(c => c.id === t.column_id).name, done: !!t.completed_at }; });
  ok('отметили d1 сделанной — она в «Готово», прогресс «2 из 6»', s1.col === 'Готово' && s1.done && V.prog === '2 из 6' && V.done.indexOf('d1') >= 0, { V, s1 });
  await page.evaluate(async () => { document.querySelector('.pl-dplan .pl-drow[data-tid="d1"] .pl-dchk').click(); await new Promise(z => setTimeout(z, 250)); });
  V = await view(); const s2 = await page.evaluate(() => { const t = __plDB.tasks.find(x => x.id === 'd1'); return { col: __plDB.cols.find(c => c.id === t.column_id).name, done: !!t.completed_at }; });
  ok('сняли отметку — d1 вернулась во «Входящие», откуда пришла; «1 из 6»', s2.col === 'Входящие' && !s2.done && V.prog === '1 из 6', { V, s2 });
  await page.evaluate(async () => { document.querySelector('.pl-dplan .pl-drow[data-tid="d2"] .pl-dx').click(); await new Promise(z => setTimeout(z, 150)); });
  V = await view();
  ok('убрали d2 из плана — она снова в «Срок сегодня»', V.plan.indexOf('d2') < 0 && JSON.stringify(V.today) === '["d2"]', V);
  await page.evaluate(async () => { const r = document.querySelector('.pl-dplan .pl-drow[data-tid="d1"]'); r.focus();
    r.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true })); await new Promise(z => setTimeout(z, 200)); });
  V = await view(); const pos1 = await page.evaluate(() => __plDB.tasks.find(x => x.id === 'd1').my_day_pos);
  ok('Alt+↓ — d1 ниже d10: порядок 3584, план [d10 d1 d4 d7]', pos1 === 3584 && JSON.stringify(V.plan) === '["d10","d1","d4","d7"]', { V, pos1 });
  const focusKept = await page.evaluate(() => (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.tid) || '');
  ok('фокус остаётся на передвинутой строке', focusKept === 'd1', focusKept);
  await page.evaluate(async () => { await plDayMove('d7', null, 'd10'); await new Promise(z => setTimeout(z, 100)); });
  V = await view(); const pos7 = await page.evaluate(() => __plDB.tasks.find(x => x.id === 'd7').my_day_pos);
  ok('d7 наверх — порядок 2048, план [d7 d10 d1 d4]', pos7 === 2048 && JSON.stringify(V.plan) === '["d7","d10","d1","d4"]', { V, pos7 });
  const K = await page.evaluate(async () => { const r = document.querySelector('.pl-dplan .pl-drow[data-tid="d4"]'); r.focus();
    r.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })); await new Promise(z => setTimeout(z, 150));
    const t = __plDB.tasks.find(x => x.id === 'd4'); const out = t.my_day; await plDaySet('d4', true); return out; });
  ok('Delete на строке — убрать из плана', K === null, K);

  console.log('\n[C] с доски и из окна задачи');
  const C1 = await page.evaluate(async () => {
    plSetView('board'); await new Promise(z => setTimeout(z, 100));
    const btn = () => document.querySelector('.pl-card[data-tid="d11"] .pl-sun');
    const r = { has: !!btn(), onBefore: btn() && btn().classList.contains('on') };
    __plCalls.length = 0; btn().click(); await new Promise(z => setTimeout(z, 150));
    r.my = __plDB.tasks.find(x => x.id === 'd11').my_day; r.on = btn().classList.contains('on'); r.opened = !!document.querySelector('.pl-tskm');
    btn().click(); await new Promise(z => setTimeout(z, 150)); r.my2 = __plDB.tasks.find(x => x.id === 'd11').my_day;
    r.doneHas = !!document.querySelector('.pl-card[data-tid="d9"] .pl-sun');
    return r;
  });
  ok('на карточке — кнопка «в мой день»; нажали — d11 в плане, окно задачи не открылось', C1.has && !C1.onBefore && C1.my === '2026-12-10' && C1.on && !C1.opened, C1);
  ok('нажали ещё раз — убрали из плана', C1.my2 === null, C1);
  ok('у сделанной не из плана кнопки нет', !C1.doneHas, C1);
  const C2 = await page.evaluate(async () => {
    plTaskOpen('d11'); await new Promise(z => setTimeout(z, 100));
    const b = document.getElementById('pl-myday'); const r = { pressed0: b.getAttribute('aria-pressed') }; b.click(); r.pressed1 = b.getAttribute('aria-pressed');
    await plTaskSave(); await new Promise(z => setTimeout(z, 100));
    const t = __plDB.tasks.find(x => x.id === 'd11'); r.my = t.my_day; r.pos = t.my_day_pos;
    plTaskOpen('d8'); await new Promise(z => setTimeout(z, 100));
    r.p8 = document.getElementById('pl-myday').getAttribute('aria-pressed');
    document.getElementById('pl-ttl').value = 'Тренировка в зале'; __plCalls.length = 0; await plTaskSave(); await new Promise(z => setTimeout(z, 100));
    const c = __plCalls.find(x => x[0] === 'updTask'); r.patch8 = c && c[2]; r.my8 = __plDB.tasks.find(x => x.id === 'd8').my_day;
    return r;
  });
  ok('в окне задачи — «В мой день»: включили и сохранили — в конце плана (4608 + 1024)', C2.pressed0 === 'false' && C2.pressed1 === 'true' && C2.my === '2026-12-10' && C2.pos === 5632, C2);
  ok('правка задачи из прошлого плана без нажатия не трогает её день', C2.p8 === 'false' && C2.patch8 && !('my_day' in C2.patch8) && C2.my8 === '2026-12-09', C2);

  console.log('\n[D] быстрая запись в план');
  const D1 = await page.evaluate(async () => {
    plSetView('day'); await new Promise(z => setTimeout(z, 100));
    const inp = document.getElementById('pl-dadd'); inp.focus(); inp.value = 'Купить цветы #семья'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const chips = [...document.querySelectorAll('#pl-dprev .pl-qchip-l')].map(e => e.textContent);
    __plCalls.length = 0; plQuickKey({ key: 'Enter', preventDefault() {}, target: inp }); await new Promise(z => setTimeout(z, 150));
    const row = (__plCalls.find(x => x[0] === 'addTask') || [])[1] || {};
    return { chips, row: { my: row.my_day, pos: row.my_day_pos, cat: row.category_id, col: row.column_id, title: row.title },
      fam: __plDB.cats.find(c => c.name === 'Семья').id, inbox: __plDB.cols.find(c => c.kind === 'inbox').id };
  });
  ok('в «Моём дне» своё поле с той же подсказкой', JSON.stringify(D1.chips) === JSON.stringify(['Семья']), D1);
  ok('запись сразу в план на сегодня, в конец (5632 + 1024), во «Входящие», со сферой', D1.row.my === '2026-12-10' && D1.row.pos === 6656
    && D1.row.cat === D1.fam && D1.row.col === D1.inbox && D1.row.title === 'Купить цветы', D1);

  console.log('\n[E] по работе — только просмотр');
  await page.evaluate(async () => { PL.work.at = 0; await plWorkLoad(true); plPaint(); });
  V = await view();
  const E1 = await page.evaluate(() => ({ call: __plCalls.filter(c => c[0] === 'work').pop(),
    lbl: [...document.querySelectorAll('.pl-wrow')].map(e => e.querySelector('.pl-wdue').textContent.trim()),
    proj: [...document.querySelectorAll('.pl-wrow .pl-wproj')].map(e => e.textContent.trim()), chk: !!document.querySelector('.pl-wrow .pl-dchk') }));
  ok('свои рабочие задачи по сроку сегодня и просроченные: w2, потом w1', JSON.stringify(V.work) === '["w2","w1"]', V);
  ok('запрос — за этого человека и сегодняшний день', E1.call && E1.call[1] === 'u1' && E1.call[2] === '2026-12-10', E1);
  ok('у просроченной — «просрочено · 8 дек», у сегодняшней — время «15:00» (решение владельца: карточка как в плане); проекты подписаны', JSON.stringify(E1.lbl) === JSON.stringify(['просрочено · 8 дек', '15:00'])
    && JSON.stringify(E1.proj) === JSON.stringify(['Проект Б', 'Проект А']), E1);
  ok('отметить рабочую здесь нельзя — только открыть', !E1.chk, E1);
  /* шапка блока — одно слово-заголовок в одну строку, без пояснения; карточка — как строка плана: проект, название, срок справа */
  const EH = await page.evaluate(() => { const h = document.querySelector('.pl-dwork .pl-dh'), sp = h.querySelector('span'), w = document.querySelector('.pl-wrow[data-wid="w2"]');
    const r = x => x.getBoundingClientRect(), d = w.querySelector('.pl-wdue');
    return { txt: h.textContent.trim(), em: !!h.querySelector('em'), oneLine: r(sp).height <= parseFloat(getComputedStyle(sp).lineHeight) * 1.3,
      dueRight: r(d).left > r(w.querySelector('.pl-wttl')).right, card: getComputedStyle(w).borderTopWidth !== '0px',
      overStripe: getComputedStyle(w).boxShadow.indexOf('inset') >= 0 }; });
  ok('«По работе» — одной строкой, без «только просмотр · отмечаются в операционке»', EH.txt === 'По работе' && !EH.em && EH.oneLine, EH);
  ok('рабочая задача — карточкой с рамкой, срок — справа от названия, у просроченной — полоска слева', EH.card && EH.dueRight && EH.overStripe, EH);
  const EW = await page.evaluate(async () => {
    window.__plWork.push({ id: 'w9', title: 'Созвон без времени', status: 'todo', assignee_id: 'u1', due_date: '2026-12-10', due_time: null, project_id: 'p1', projects: { name: 'Очень длинное название проекта для проверки обрезки', status: 'active' } });
    await plWorkLoad(true); plPaint(); const w = document.querySelector('.pl-wrow[data-wid="w9"]');
    const r = { lbl: w.querySelector('.pl-wdue').textContent.replace('срок: ', '').trim(), ell: getComputedStyle(w.querySelector('.pl-wproj>span')).textOverflow, name: w.textContent };
    window.__plWork.pop(); await plWorkLoad(true); plPaint(); return r; });
  ok('без времени — «сегодня»; длинный проект — с «…»; диктору — «срок» и «откроется в операционке»', EW.lbl === 'сегодня' && EW.ell === 'ellipsis' && /срок: сегодня/.test(EW.name.replace(/\s+/g, ' ')) && /Откроется в операционке/.test(EW.name), EW);
  await page.setViewportSize({ width: 360, height: 800 }); await page.waitForTimeout(150);
  const EP = await page.evaluate(() => Math.round(document.querySelector('.pl-wrow[data-wid="w2"] .pl-wttl').getBoundingClientRect().width));
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(150);
  ok('телефон 360: у просроченной название не съедено плашкой срока (шире 150 px)', EP > 150, EP);
  const E2 = await page.evaluate(async () => { document.querySelector('.pl-wrow[data-wid="w1"]').click(); return window.__dl.slice(-1)[0]; });
  ok('клик открывает задачу в операционке', JSON.stringify(E2) === JSON.stringify(['p1', 'task', 'w1']), E2);
  const E3 = await page.evaluate(async () => {
    window.__plWork.push({ id: 'w7', title: '<img src=x onerror=window.__w1=1>', status: 'todo', assignee_id: 'u1', due_date: '2026-12-10', project_id: 'p1', projects: { name: '<b>x</b>', status: 'active' } });
    await plWorkLoad(true); plPaint();
    const r = { x: !!window.__w1, tags: !!document.querySelector('.pl-wrows img, .pl-wrows b') };
    window.__plWorkErr = 'boom'; await plWorkLoad(true); plPaint();
    r.err = ((document.querySelector('.pl-werr') || {}).textContent || '').trim(); r.plan = document.querySelectorAll('.pl-dplan .pl-drow').length;
    window.__plWorkErr = null; window.__plWork.pop(); await plWorkLoad(true); plPaint();
    return r;
  });
  ok('название и проект рабочей задачи — только текстом', !E3.x && !E3.tags, E3);
  ok('рабочие не загрузились — сказано, а личный план на месте', E3.err.indexOf('Не удалось загрузить') === 0 && E3.plan > 0, E3);
  const E4 = await page.evaluate(async () => { const n = __plCalls.filter(c => c[0] === 'work').length; plPaint(); plPaint(); await new Promise(z => setTimeout(z, 100));
    return __plCalls.filter(c => c[0] === 'work').length - n; });
  ok('перерисовки не дёргают базу за рабочими задачами чаще раза в минуту', E4 === 0, E4);

  console.log('\n[G] после ревью: откуда пришла, гонки, перетаскивание, поиск, ничьи');
  const G1 = await page.evaluate(async () => {
    const col = () => __plDB.cols.find(c => c.id === __plDB.tasks.find(x => x.id === 'd6').column_id).name;
    await plDaySet('d6', true); await new Promise(z => setTimeout(z, 100));
    const r = { pos: __plDB.tasks.find(x => x.id === 'd6').my_day_pos };
    await plDayDone('d6'); r.c1 = col(); await plDayDone('d6'); r.c2 = col();
    /* d2 ни разу не переносилась: истории нет, пока перенос в «Готово» не дойдёт до базы */
    const col2 = () => __plDB.cols.find(c => c.id === __plDB.tasks.find(x => x.id === 'd2').column_id).name;
    const orig = PL_IO.updTask; PL_IO.updTask = async (i, p) => { await new Promise(z => setTimeout(z, 300)); return orig(i, p); };
    plDayDone('d2'); await new Promise(z => setTimeout(z, 30)); plDayDone('d2');            // двойной клик при медленной сети
    await new Promise(z => setTimeout(z, 1200)); PL_IO.updTask = orig; r.c3 = col2(); r.done3 = !!__plDB.tasks.find(x => x.id === 'd2').completed_at;
    return r;
  });
  ok('d6 в план — порядок 6656 + 1024 = 7680', G1.pos === 7680, G1);
  ok('d6 из «Сегодня»: сделано → «Готово», сняли → обратно в «Сегодня»', G1.c1 === 'Готово' && G1.c2 === 'Сегодня', G1);
  ok('двойной клик по d2 при медленной сети: сделано и снято — задача снова в «Сегодня», не во «Входящих»', G1.c3 === 'Сегодня' && !G1.done3, G1);
  const ord = () => page.evaluate(() => [...document.querySelectorAll('.pl-dplan .pl-dlist .pl-drow')].map(e => e.dataset.tid));
  let O = await ord();
  ok('план сейчас: d7 d10 d1 d4 d11, запись из поля, d6', O.length === 7 && JSON.stringify(O.slice(0, 5)) === '["d7","d10","d1","d4","d11"]' && O[6] === 'd6', O);
  /* перетаскивание событиями браузера с настоящими координатами: строка d6 → пустое место под ней */
  const dropped = await page.evaluate(async () => {
    __plCalls.length = 0; let drops = 0; document.addEventListener('drop', () => { drops++; }, { capture: true, once: true });
    const row = document.querySelector('.pl-dlist .pl-drow[data-tid="d6"]'), list = document.querySelector('.pl-dplan .pl-dlist');
    const rb = row.getBoundingClientRect(), lb = list.getBoundingClientRect(), dt = new DataTransfer();
    const ev = (el, type, y) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: rb.left + 40, clientY: y }));
    ev(row, 'dragstart', rb.top + 10); await new Promise(z => setTimeout(z, 20));
    ev(list, 'dragover', rb.bottom - 2); ev(list, 'dragover', lb.bottom - 3);
    ev(list, 'drop', lb.bottom - 3); ev(row, 'dragend', lb.bottom - 3);
    await new Promise(z => setTimeout(z, 200));
    return drops === 1 && !document.querySelector('.pl-dins') && !document.querySelector('.pl-drow.dragging');
  });
  const G4 = await page.evaluate(() => ({ writes: __plCalls.filter(c => c[0] === 'updTask').length, pos: __plDB.tasks.find(x => x.id === 'd6').my_day_pos }));
  ok('последнюю строку отпустили мышью на её же месте — порядок не изменился, записи нет', dropped && G4.writes === 0 && G4.pos === 7680, { G4, dropped });
  /* Итог дня теперь крупный (решение владельца): при окне 1000 px семь строк плана не видны разом,
     а перетаскивание мышью в пробе список не прокручивает — для этой проверки окно выше. Ожидания те же. */
  await page.setViewportSize({ width: 1600, height: 1200 }); await page.waitForTimeout(150);
  await page.dragAndDrop('.pl-dlist .pl-drow[data-tid="d6"]', '.pl-dlist .pl-drow[data-tid="d7"]', { sourcePosition: { x: 120, y: 10 }, targetPosition: { x: 120, y: 3 } });
  await page.waitForTimeout(250); O = await ord();
  const G5 = await page.evaluate(() => __plDB.tasks.find(x => x.id === 'd6').my_day_pos);
  ok('перетащили d6 мышью наверх — над d7: 2048 − 1024 = 1024', G5 === 1024 && O[0] === 'd6' && O[1] === 'd7', { G5, O });
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(150);
  const G3 = await page.evaluate(async () => { plSetQ('подар'); await new Promise(z => setTimeout(z, 300));
    const r = [...document.querySelectorAll('.pl-dplan .pl-dlist .pl-drow')].map(e => e.dataset.tid); plSetQ(''); await new Promise(z => setTimeout(z, 300)); return r; });
  ok('поиск в «Моём дне» сужает план сразу: «подар» — только d10', JSON.stringify(G3) === '["d10"]', G3);
  const G6 = await page.evaluate(async () => {
    __plDB.tasks.find(x => x.id === 'd1').my_day_pos = 3072; await plLoad(true); plPaint();       // ничья d1 и d10
    const r = { before: [...document.querySelectorAll('.pl-dlist .pl-drow')].map(e => e.dataset.tid) };
    const row = document.querySelector('.pl-dlist .pl-drow[data-tid="d7"]'); row.focus();
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true })); await new Promise(z => setTimeout(z, 300));
    const P = id => __plDB.tasks.find(x => x.id === id).my_day_pos;
    r.after = [...document.querySelectorAll('.pl-dlist .pl-drow')].map(e => e.dataset.tid); r.p7 = P('d7'); r.p1 = P('d1'); r.p10 = P('d10'); r.p3 = P('d3');
    return r;
  });
  ok('ничья d1 = d10 = 3072: Alt+↓ на d7 — план перенумерован (d3 1024 … d1 4096, d10 5120), d7 встал между ними: 4608',
    G6.p3 === 1024 && G6.p1 === 4096 && G6.p10 === 5120 && G6.p7 === 4608 && JSON.stringify(G6.after.slice(0, 4)) === '["d6","d1","d7","d10"]', G6);
  const G7 = await page.evaluate(async () => {
    const orig = PL_IO.addTask; PL_IO.addTask = async r => { await new Promise(z => setTimeout(z, 200)); return orig(r); };
    __plCalls.length = 0; let inp = document.getElementById('pl-dadd');
    inp.value = 'Первое'; plQuickKey({ key: 'Enter', preventDefault() {}, target: inp });
    inp = document.getElementById('pl-dadd'); inp.value = 'Второе'; plQuickKey({ key: 'Enter', preventDefault() {}, target: inp });
    await new Promise(z => setTimeout(z, 600)); PL_IO.addTask = orig;
    return __plCalls.filter(c => c[0] === 'addTask').map(c => c[1].my_day_pos);
  });
  ok('две быстрые записи в план подряд при медленной сети — разные места в конце: 9216 и 10240', JSON.stringify(G7) === '[9216,10240]', G7);
  const G8 = await page.evaluate(async () => {
    window.__plWork.push({ id: 'w8', title: 'Съёмка', status: 'todo', assignee_id: 'u2', assignees: ['u2', 'u1'], due_date: '2026-12-10', project_id: 'p1', projects: { name: 'Проект А', status: 'active' } });
    await plWorkLoad(true); plPaint();
    const r = { ids: [...document.querySelectorAll('.pl-wrow')].map(e => e.dataset.wid), role: document.querySelector('.pl-card') ? 1 : 0 };
    window.__plWork.pop(); await plWorkLoad(true); plPaint(); return r;
  });
  ok('по работе — и задачи, где человек в составе, а не основной исполнитель', G8.ids.indexOf('w8') >= 0, G8);
  const G9 = await page.evaluate(async () => { plSetView('board'); await new Promise(z => setTimeout(z, 100));
    const c = document.querySelector('.pl-card.has-sun'); const r = { role: c && c.getAttribute('role'), sun: !!(c && c.querySelector('button.pl-sun')) }; plSetView('day'); return r; });
  ok('карточка — не «кнопка в кнопке»: карточка — группа, а не кнопка; ☀ — отдельная кнопка', G9.role === 'group' && G9.sun, G9);

  console.log('\n[F] полночь, люди, без «готово»');
  const F1 = await page.evaluate(async () => { PL.nowOverride = '2026-12-11T00:05:00+05:00'; plPaint(); await new Promise(z => setTimeout(z, 100)); return 1; });
  V = await view();
  ok('после полуночи вчерашний план — в «Не успели раньше» (d7, d1, d11), а со сроком 10.12 — в «Просрочено» (d10, d4)',
    V.plan.length === 0 && ['d7', 'd1', 'd11'].every(x => V.missed.indexOf(x) >= 0)
    && ['d10', 'd4'].every(x => V.over.indexOf(x) >= 0) && V.missed.indexOf('d10') < 0 && V.prog === '0 из 0', V);
  await page.evaluate(async (now) => { PL.nowOverride = now; plPaint(); }, NOW);
  const F2 = await page.evaluate(async () => {
    const r = { saved: (() => { try { return localStorage.getItem('pl.view.u1'); } catch (_) { return 'x'; } })() };
    window.tMe = () => ({ id: 'u2', full_name: 'Б', role: 'member', agency_id: 'AG', permissions: {} });
    plForget(); await plLoad(true); agNav('planner'); await new Promise(z => setTimeout(z, 100));
    r.v2 = PL.view; r.work2 = PL.work.items.length; r.workUid = PL.work.uid;
    plSetView('day'); await new Promise(z => setTimeout(z, 200));
    r.w2 = [...document.querySelectorAll('.pl-wrow')].map(e => e.dataset.wid);
    plSetView('board');
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    plForget(); await plLoad(true); agNav('planner'); await new Promise(z => setTimeout(z, 100)); r.v1 = PL.view;
    return r;
  });
  ok('вид запоминается для каждого человека: у первого — «Мой день», у второго — доска', F2.saved === 'day' && F2.v2 === 'board' && F2.v1 === 'day', F2);
  ok('после смены человека рабочих задач прежнего нет, а в его «Моём дне» — только его: w5', F2.work2 === 0 && F2.workUid !== 'u1' && JSON.stringify(F2.w2) === '["w5"]', F2);
  const F3 = await page.evaluate(async () => {
    __plDB.cols.forEach(c => { c.is_done = false; }); await plLoad(true); plPaint(); window.__toasts = [];
    const r = document.querySelector('.pl-dplan .pl-drow:not(.done) .pl-dchk'); __plCalls.length = 0; r.click(); await new Promise(z => setTimeout(z, 100));
    return { toast: (window.__toasts || []).join(' | '), moves: __plCalls.filter(c => c[0] === 'updTask').length };
  });
  ok('нет колонки «готово» — отметить нельзя, сказано, что сделать', F3.toast.indexOf('Нет колонки «готово»') === 0 && F3.moves === 0, F3);
  const F4 = await page.evaluate(async () => {
    window.tMe = () => ({ id: 'u9', full_name: 'Клиент', role: 'client', agency_id: 'AG' }); plForget(); __plCalls.length = 0;
    PL.view = 'day'; renderPlanner(); await plWorkLoad(true); await new Promise(z => setTimeout(z, 100));
    const n = __plCalls.filter(c => c[0] === 'work').length;
    window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
    return n;
  });
  ok('клиенту рабочие задачи через Планёрку не запрашиваются', F4 === 0, F4);

  console.log('\n[H] из «Подсказок» в план — перетаскиванием');
  /* план пуст, кроме h1 (1024) и h2 (2048); h3 просрочена (срок 09.12), h4 — срок сегодня; обе — в подсказках.
     h3 над верхней половиной h2 → между h1 и h2: (1024 + 2048) / 2 = 1536, одной записью вместе с датой плана.
     h4 — в пустое место под планом → в конец: 2048 + 1024 = 3072. Пустой план: h3 → 1024. */
  await page.setViewportSize({ width: 1600, height: 1200 });
  await page.evaluate(async (now) => {
    PL.nowOverride = now; __plDB.cols.find(c => c.name === 'Готово').is_done = true;
    __plDB.tasks.forEach(t => { t.my_day = null; });
    const inbox = __plDB.cols.find(c => c.kind === 'inbox').id, T = (id, o) => __plDB.tasks.push(Object.assign({ id, subtasks: [], links: [], description: null, due_date: null, due_time: null, priority: null, difficulty: null,
      category_id: null, completed_at: null, my_day: null, my_day_pos: 0, created_at: '2026-12-01T10:00:00+05:00', column_since: '2026-12-01T10:00:00+05:00', pos: 0, column_id: inbox }, o));
    T('h1', { title: 'Первое', my_day: '2026-12-10', my_day_pos: 1024 }); T('h2', { title: 'Второе', my_day: '2026-12-10', my_day_pos: 2048 });
    T('h3', { title: 'Сдать уроки', due_date: '2026-12-09' }); T('h4', { title: 'Купить хлеб', due_date: '2026-12-10' });
    await plLoad(true); plSetView('day'); plPaint(); await new Promise(z => setTimeout(z, 150)); __plCalls.length = 0;
  }, NOW);
  const planIds = () => page.evaluate(() => [...document.querySelectorAll('.pl-dplan .pl-dlist .pl-drow')].map(e => e.dataset.tid));
  const H0 = await page.evaluate(() => ({ drag: document.querySelector('.pl-dsugs .pl-drow[data-tid="h3"]').getAttribute('draggable'), plus: !!document.querySelector('.pl-dsugs .pl-drow[data-tid="h3"] .pl-dplus') }));
  ok('карточку подсказки можно тащить, «+» остаётся', H0.drag === 'true' && H0.plus, H0);
  await page.dragAndDrop('.pl-dsugs .pl-drow[data-tid="h3"]', '.pl-dplan .pl-drow[data-tid="h2"]', { sourcePosition: { x: 60, y: 12 }, targetPosition: { x: 120, y: 3 } });
  await page.waitForTimeout(250);
  const H1 = await page.evaluate(() => ({ calls: __plCalls.filter(c => c[0] === 'updTask').map(c => [c[1], c[2]]), sug: !!document.querySelector('.pl-dsugs .pl-drow[data-tid="h3"]'), ins: !!document.querySelector('.pl-dins') }));
  ok('h3 из подсказок над h2 → в плане между h1 и h2: одна запись { my_day: 10.12, my_day_pos: 1536 }',
    JSON.stringify(await planIds()) === '["h1","h3","h2"]' && JSON.stringify(H1.calls) === JSON.stringify([['h3', { my_day: '2026-12-10', my_day_pos: 1536 }]]) && !H1.sug && !H1.ins, H1);
  const lb = await page.evaluate(() => { const b = document.querySelector('.pl-dplan').getBoundingClientRect(); return { x: 200, y: Math.round(b.height - 30) }; });
  await page.evaluate(() => { __plCalls.length = 0; });
  await page.dragAndDrop('.pl-dsugs .pl-drow[data-tid="h4"]', '.pl-dplan', { sourcePosition: { x: 60, y: 12 }, targetPosition: lb });
  await page.waitForTimeout(250);
  const H2 = await page.evaluate(() => __plCalls.filter(c => c[0] === 'updTask').map(c => [c[1], c[2]]));
  ok('h4 — в пустое место карточки плана под строками → в конец: 3072', JSON.stringify(await planIds()) === '["h1","h3","h2","h4"]' && JSON.stringify(H2) === JSON.stringify([['h4', { my_day: '2026-12-10', my_day_pos: 3072 }]]), H2);
  await page.evaluate(async () => { ['h1', 'h2', 'h3', 'h4'].forEach(id => { __plDB.tasks.find(t => t.id === id).my_day = null; }); await plLoad(true); plPaint(); await new Promise(z => setTimeout(z, 100)); __plCalls.length = 0; });
  await page.dragAndDrop('.pl-dsugs .pl-drow[data-tid="h3"]', '.pl-dplan', { sourcePosition: { x: 60, y: 12 }, targetPosition: lb });
  await page.waitForTimeout(250);
  const H3 = await page.evaluate(() => __plCalls.filter(c => c[0] === 'updTask').map(c => [c[1], c[2]]));
  ok('пустой план: h3 перетащили — первая в плане, 1024', JSON.stringify(await planIds()) === '["h3"]' && JSON.stringify(H3) === JSON.stringify([['h3', { my_day: '2026-12-10', my_day_pos: 1024 }]]), H3);
  /* над первой строкой → раньше самой ранней в плане: min(1024) − 1024 = 0; запись упала — задача вернулась в подсказки, сказано почему;
     «+» нажали, пока тащили, — второй записи нет; диктору сказано, что задача в плане */
  await page.evaluate(async () => { __plDB.tasks.find(t => t.id === 'h1').my_day = '2026-12-10'; __plDB.tasks.find(t => t.id === 'h1').my_day_pos = 1024;
    __plDB.tasks.find(t => t.id === 'h3').my_day = null; await plLoad(true); plPaint(); await new Promise(z => setTimeout(z, 100)); __plCalls.length = 0; });
  await page.dragAndDrop('.pl-dsugs .pl-drow[data-tid="h3"]', '.pl-dplan .pl-drow[data-tid="h1"]', { sourcePosition: { x: 60, y: 12 }, targetPosition: { x: 120, y: 3 } });
  await page.waitForTimeout(250);
  const H4 = await page.evaluate(async () => {
    const r = { first: __plCalls.filter(c => c[0] === 'updTask').map(c => [c[1], c[2]]), live: ((document.getElementById('pl-tlive') || {}).textContent || '') };
    __plDB.tasks.find(t => t.id === 'h3').my_day = null; await plLoad(true); plPaint(); __plCalls.length = 0; window.__toasts = [];
    const io = plIO(), orig = io.updTask; io.updTask = async () => { throw new Error('boom'); };
    await plDayTakeAt('h4', null, null); io.updTask = orig;
    r.back = !!document.querySelector('.pl-dsugs .pl-drow[data-tid="h4"]') && __plDB.tasks.find(t => t.id === 'h4').my_day === null; r.toast = window.__toasts.length;
    await plDaySet('h3', true); __plCalls.length = 0; await plDayTakeAt('h3', null, null); r.twice = __plCalls.filter(c => c[0] === 'updTask').length;
    return r; });
  ok('над первой строкой плана → позиция 0 (1024 − 1024); диктору сказано «… — в плане на сегодня»',
    JSON.stringify(H4.first) === JSON.stringify([['h3', { my_day: '2026-12-10', my_day_pos: 0 }]]) && /Сдать уроки» — в плане на сегодня/.test(H4.live), H4);
  ok('запись не прошла — задача снова в подсказках, показана ошибка; уже в плане — второй записи нет', H4.back && H4.toast === 1 && H4.twice === 0, H4);
  /* строку плана за пределы плана (в подсказки) — ничего не меняется */
  await page.evaluate(() => { __plCalls.length = 0; });
  await page.dragAndDrop('.pl-dplan .pl-drow[data-tid="h3"]', '.pl-dsugs', { sourcePosition: { x: 120, y: 12 }, targetPosition: { x: 100, y: 100 } });
  await page.waitForTimeout(200);
  ok('строку плана отпустили над подсказками — записи нет, она в плане', (await page.evaluate(() => __plCalls.filter(c => c[0] === 'updTask').length)) === 0 && (await planIds()).includes('h3'));
  await page.setViewportSize({ width: 1600, height: 1000 });
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
