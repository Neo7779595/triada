/* probe_pjq — быстрый просмотр проекта: одна лента, четыре линзы.

   Окно отвечает на «что с проектом» за три секунды, не открывая его. Раньше
   это были четыре вкладки, у каждой свои четыре счётчика и свои фильтры —
   а счётчики дословно повторяли фильтры под собой. Элементы во всех четырёх
   вкладках были одни и те же, просто разложенные иначе.

   Теперь это одна лента и четыре способа её разложить, а всё, что говорили
   счётчики, стоит справа отдельным столбцом и не зависит от линзы.

   Проверяем то, ради чего это делалось, и то, что нельзя сломать:

   Первое — лента и столбец считают по одним и тем же данным. Разойтись в
   цифрах им негде: как только разойдутся, доверия не будет ни к одному.

   Второе — линза меняет только группировку. Один и тот же элемент обязан
   найтись в любой линзе, где он вообще уместен.

   Третье — график ритма строится по датам закрытия. Если дат нет, честная
   подпись, а не ровная линия: выдуманный график хуже отсутствующего.

   Четвёртое — окно живое: данные пришли — оно догоняет, не выбрасывая
   ленту в начало под рукой у смотрящего.

   И пятое — из каждой строки есть переход в первоисточник. Это смысл окна,
   а не список сам по себе. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const D = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const W = w => { const d = new Date(); d.setDate(d.getDate() - w * 7 - 1); return d.toISOString(); };

const TEAM3 = [
  { _id: 't1', name: 'Худойберди', role: 'PM', role_title: 'Проджект', dept: 'Продакшн', color: '#8A8FFF', avatar: null },
  { _id: 't2', name: 'Мираншах', role: 'Менеджер', role_title: 'Менеджер', dept: 'Администрация', color: '#37E6C8', avatar: null },
  { _id: 't3', name: 'DTR HUNTER', role: 'Менеджер', role_title: 'Менеджер', dept: 'HoReCa', color: '#F0785C', avatar: null },
];
/* Четыре закрытых этапа с разными неделями, живые задачи в трёх корзинах
   сроков, часть без исполнителя — чтобы каждый счёт справа имел смысл. */
const FIX = (D, W) => ({
  st: [
    { id: 's1', name: 'Бриф и доступы', status: 'done', due_date: D(-14), idx: 0, completed_at: W(6) },
    { id: 's2', name: 'Аудит профиля', status: 'done', due_date: D(-10), idx: 1, completed_at: W(5) },
    { id: 's3', name: 'Контент стратегия', status: 'done', due_date: D(-7), idx: 2, completed_at: W(3) },
    { id: 's4', name: 'Анализ конкурентов', status: 'done', due_date: D(-3), idx: 3, completed_at: W(1) },
    { id: 's5', name: 'Контент план', status: 'active', due_date: D(0), idx: 4, completed_at: null },
    { id: 's6', name: 'Отчетность', status: 'wait', due_date: D(-1), idx: 5, completed_at: null },
    { id: 's7', name: 'Без срока', status: 'wait', due_date: null, idx: 6, completed_at: null },
    { id: 's8', name: 'jimochiuuu', status: 'wait', due_date: D(-1), idx: 7, completed_at: null },
  ],
  tk: [
    { id: 'k1', title: 'Задача один', status: 'done', stage_id: 's1', difficulty: 'hard', assignee_id: 't2', due_date: D(-12), completed_at: W(6) },
    { id: 'k2', title: 'Задача два', status: 'done', stage_id: 's1', difficulty: 'hard', assignee_id: 't2', due_date: D(-12), completed_at: W(5) },
    { id: 'k3', title: 'Задача три', status: 'done', stage_id: 's1', difficulty: 'hard', assignee_id: null, due_date: D(-12), completed_at: W(4) },
    { id: 'k4', title: 'Задача четыре', status: 'done', stage_id: 's1', difficulty: 'hard', assignee_id: null, due_date: D(-11), completed_at: W(2) },
    { id: 'k5', title: 'Задача пять', status: 'done', stage_id: 's1', difficulty: 'medium', assignee_id: 't3', due_date: D(-11), completed_at: W(1) },
    { id: 'k6', title: 'Съёмка контента', status: 'active', stage_id: 's5', difficulty: 'medium', assignee_id: 't2', due_date: D(0), completed_at: null },
    { id: 'k7', title: 'Согласовать план', status: 'wait', stage_id: 's5', difficulty: 'easy', assignee_id: null, due_date: D(-2), completed_at: null },
    { id: 'k8', title: 'Отчёт за месяц', status: 'wait', stage_id: 's6', difficulty: 'hard', assignee_id: null, due_date: D(3), completed_at: null },
  ],
});

const SETUP = (o) => {
  window.__me = { id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG', is_director: false, is_pm: false };
  window.tMe = () => window.__me; window.ME = window.__me;
  window.__toast = ''; window.toast = t => { window.__toast = String(t); };
  window.LIVE = false; window.SB = null; window.tLoadProjectWork = null;
  window.__go = null; window.dlGoto = (pid, kind, id) => { window.__go = { pid, kind, id }; };
  window.__person = null; window.pmCardOpen = id => { window.__person = String(id); };
  window.__opened = null; window.openProject = i => { window.__opened = i; };
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  TEAM = JSON.parse(JSON.stringify(o.team));
  PROJECTS = [{ id: 'p1', name: 'APOLO COFFEE', logo: 'A', logoUrl: null, cat: 'HoReCa', svc: 'SMM', pct: 50,
    stages: '4 / 8', status: 'active', mrr: 0, cost: 0, lead_id: 't1', _team: TEAM,
    _stages: JSON.parse(JSON.stringify(o.st)), _tasks: JSON.parse(JSON.stringify(o.tk)) }];
  if (typeof pjqClose === 'function') pjqClose();
  pjqOpen('p1', o.view || 'due');
};

const SNAP = () => {
  const m = document.querySelector('#ov-pjq .pjq');
  if (!m) return { нет: true };
  const box = e => { const b = e.getBoundingClientRect();
    return { l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; };
  const list = m.querySelector('.pjq-list'), rail = m.querySelector('.pjq-rail');
  const heads = [...m.querySelectorAll('.pjq-list .pjq-gh')];
  return {
    линзы: [...m.querySelectorAll('.pjq-pill button')].map(b => b.getAttribute('data-v') + (b.classList.contains('on') ? '*' : '')),
    названия: [...m.querySelectorAll('.pjq-pill button')].map(b => b.textContent.trim()),
    заголовок: (m.querySelector('.pjq-ht h3') || {}).textContent,
    подпись: (m.querySelector('.pjq-ht p') || {}).textContent,
    группы: heads.map(h => h.textContent.replace(/\s+/g, ' ').trim()),
    строки: [...m.querySelectorAll('.pjq-list .pjq-r')].map(r => ({
      т: (r.querySelector('.pjq-rt b') || {}).textContent,
      п: (r.querySelector('.pjq-rt span') || { textContent: '' }).textContent,
      тонкая: r.classList.contains('slim'),
      цвет: (r.className.match(/st-(\w+)/) || [])[1] || '' })),
    свёрнуто: (() => { const f = m.querySelector('.pjq-fold'); return f ? f.textContent.replace(/\s+/g, ' ').trim() : null; })(),
    сноска: [...m.querySelectorAll('.pjq-list .pjq-note')].map(e => e.textContent.trim()),
    живое: [...m.querySelectorAll('.pjq-chip')].map(b => b.getAttribute('data-live') + (b.classList.contains('on') ? '*' : '')),
    готовность: (() => { const e = m.querySelector('.pjq-rb .v .pjq-cnt'); return e ? e.getAttribute('data-count') : null; })(),
    полоса: (() => { const e = m.querySelector('.pjq-bar i'); return e ? e.getAttribute('data-w') : null; })(),
    готовностьТекст: (() => { const b = m.querySelectorAll('.pjq-rb')[0]; return b ? (b.querySelector('.s') || {}).textContent : ''; })(),
    ритм: [...m.querySelectorAll('.pjq-spark i')].map(e => e.getAttribute('data-h')),
    ритмСумма: [...m.querySelectorAll('.pjq-spark i')]
      .reduce((a, e) => a + (parseInt(String(e.getAttribute('title') || '').split(':').pop(), 10) || 0), 0),
    ритмТекст: (() => { const b = m.querySelectorAll('.pjq-rb')[1]; return b ? (b.querySelector('.s') || {}).textContent : ''; })(),
    занят: [...m.querySelectorAll('.pjq-who button')].map(b => ({
      имя: (b.querySelector('.nm') || {}).textContent,
      n: (b.querySelector('.n') || {}).textContent,
      горит: !!(b.querySelector('.n') || {}).classList && b.querySelector('.n').classList.contains('hot') })),
    двеЧасти: (list && rail) ? (box(list).r <= box(rail).l + 1) : false,
    вбок: Math.max(0, m.scrollWidth - m.clientWidth),
    значки: [...m.querySelectorAll('svg')].map(e => Math.round(e.getBoundingClientRect().width)),
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(s => { window.__SNAP = eval('(' + s + ')'); }, SNAP.toString());
  const snap = () => page.evaluate(() => window.__SNAP());
  const F = FIX(D, W);
  const open = async (o) => { await page.evaluate(SETUP, Object.assign({ team: TEAM3 }, F, o || {})); await page.waitForTimeout(320); };
  const act = async (fn, arg) => { await page.evaluate(fn, arg); await page.waitForTimeout(260); };

  await open();

  console.log('[A] лента слева, столбец справа');
  const A = await snap();
  ok('окно открылось', !A.нет, A);
  ok('лента и столбец стоят рядом, а не друг под другом', A.двеЧасти === true, A);
  ok('четыре линзы, первая — сроки',
    JSON.stringify(A.линзы) === JSON.stringify(['due*', 'stage', 'diff', 'who']), A.линзы);
  ok('они названы как способ разложить, а не как разделы',
    /Срокам/.test(A.названия[0]) && /Этапам/.test(A.названия[1])
    && /Сложности/.test(A.названия[2]) && /Людям/.test(A.названия[3]), A.названия);
  ok('в шапке — из чего проект состоит',
    /8 этапов/.test(A.подпись || '') && /8 задач/.test(A.подпись || '') && /3 участника/.test(A.подпись || ''), A.подпись);
  ok('ничего не вылезает вбок', A.вбок <= 1, A.вбок);

  console.log('\n[B] лента разложена по срокам');
  ok('группы идут от горящего к спокойному',
    /^Просрочены/.test(A.группы[0]) && /^Сегодня/.test(A.группы[1])
    && /^На этой неделе/.test(A.группы[2]) && /^Без срока/.test(A.группы[3]), A.группы);
  ok('просрочены трое: два этапа и задача', /Просрочены\s*3$/.test(A.группы[0]), A.группы[0]);
  ok('и все три покрашены как просрочка',
    A.строки.slice(0, 3).every(r => r.цвет === 'neg'), A.строки.slice(0, 3));
  ok('сегодня — двое', /Сегодня\s*2$/.test(A.группы[1]), A.группы[1]);
  ok('у задачи в подписи виден её этап',
    A.строки.some(r => /этап «Контент план»/.test(r.п || '')), A.строки.map(r => r.п));
  ok('выполненного в ленте нет — оно свёрнуто',
    A.строки.every(r => !r.тонкая) && /9 выполненных/.test(A.свёрнуто || ''), A.свёрнуто);

  console.log('\n[C] «только живое» и «всё» — одна и та же лента');
  ok('по умолчанию показано живое',
    JSON.stringify(A.живое) === JSON.stringify(['1*', '0']), A.живое);
  await act(() => pjqLive(false));
  const C = await snap();
  ok('«всё» добавляет группу выполненного', /Готово\s*9$/.test((C.группы[C.группы.length - 1] || '')), C.группы);
  ok('и оно показано тонкой строкой, а не наравне с горящим',
    C.строки.filter(r => r.цвет === 'pos').length === 9
    && C.строки.filter(r => r.цвет === 'pos').every(r => r.тонкая), C.строки.filter(r => r.цвет === 'pos').length);
  ok('свёрнутой строки больше нет', C.свёрнуто === null, C.свёрнуто);
  ok('живого при этом не убыло',
    C.строки.filter(r => !r.тонкая).length === A.строки.length, [C.строки.length, A.строки.length]);
  await act(() => pjqLive(true));

  console.log('\n[D] линза меняет только группировку');
  await act(() => pjqLens('stage'));
  const Dg = await snap();
  ok('по этапам — группы названы этапами',
    Dg.группы.some(g => /Контент план/.test(g)) && Dg.группы.some(g => /Отчетность/.test(g)), Dg.группы);
  ok('у этапа видно, сколько его задач закрыто', /0\/2/.test(Dg.группы.join('|')), Dg.группы);
  ok('задача не повторяет этап в подписи — он уже в заголовке группы',
    Dg.строки.every(r => !/этап «/.test(r.п || '')), Dg.строки.map(r => r.п));
  await act(() => pjqLens('diff'));
  const Df = await snap();
  ok('по сложности — три группы', Df.группы.filter(g => /Лёгкие|Средние|Сложные/i.test(g)).length === 3, Df.группы);
  ok('и честно сказано, что этапов тут нет',
    Df.сноска.some(t => /Сложность есть только у задач/.test(t)), Df.сноска);
  await act(() => pjqLens('who'));
  const Dw = await snap();
  ok('по людям — группы названы людьми',
    Dw.группы.some(g => /Мираншах/.test(g)) && Dw.группы.some(g => /Не назначено/i.test(g)), Dw.группы);
  ok('в заголовке человека сказано, сколько у него в работе',
    Dw.группы.some(g => /Мираншах.*1 в работе/.test(g)), Dw.группы);
  /* Один и тот же элемент обязан найтись в любой линзе, где он уместен. */
  const всюду = ['Съёмка контента'];
  ok('живая задача есть во всех четырёх линзах',
    всюду.every(t => [A, Dg, Df, Dw].every(S => S.строки.some(r => r.т === t))), всюду);

  /* «Только живое» отсекает выполненное во всех линзах, а не только там,
     где корзины сроков сами по себе его отделяют. */
  const Dl = await page.evaluate(() => ({
    живое: [...document.querySelectorAll('#ov-pjq .pjq-list .pjq-r')].filter(r => r.classList.contains('slim')).length,
    всего: document.querySelectorAll('#ov-pjq .pjq-list .pjq-r').length }));
  ok('в разрезе по людям выполненного тоже не видно',
    Dl.живое === 0 && Dl.всего === 3, Dl);
  /* Точки входа с карточки проекта зовут разрезы старыми именами. */
  await open({ view: 'stages' });
  const Da = await snap();
  ok('старое имя разреза ведёт в свою линзу', Da.линзы[1] === 'stage*', Da.линзы);
  await open({ view: 'team' });
  const Da2 = await snap();
  ok('и «состав» — в линзу по людям', Da2.линзы[3] === 'who*', Da2.линзы);
  await open();

  console.log('\n[E] столбец справа считает то же, что лента');
  await act(() => pjqLens('due'));
  const E = await snap();
  ok('готовность — по закрытым этапам', E.готовность === '50' && E.полоса === '50%', E);
  ok('и расшифрована словами',
    /4 из 8 этап/.test(E.готовностьТекст || '') && /5 из 8 задач/.test(E.готовностьТекст || ''), E.готовностьТекст);
  ok('«кто чем занят» перечисляет команду и нераспределённое',
    E.занят.length === 4 && /без исполнителя/.test(E.занят[3].имя || ''), E.занят);
  ok('у Мираншаха одна задача в работе',
    (E.занят.filter(x => /Мираншах/.test(x.имя))[0] || {}).n === '1', E.занят);
  ok('нераспределённых двое и это горит красным',
    E.занят[3].n === '2' && E.занят[3].горит === true, E.занят[3]);
  /* Столбец не зависит от линзы: он про проект, а не про разрез. */
  await act(() => pjqLens('who'));
  const E2 = await snap();
  ok('и при смене линзы он не меняется',
    E2.готовность === E.готовность && JSON.stringify(E2.занят) === JSON.stringify(E.занят), [E.занят, E2.занят]);
  await act(() => pjqLens('due'));

  console.log('\n[F] ритм строится по датам закрытия, а не выдуман');
  const Fr = await snap();
  ok('восемь недель', Fr.ритм.length === 8, Fr.ритм);
  ok('в неделях, где закрывали, столбик выше нуля',
    Fr.ритм.filter(h => parseFloat(h) > 5).length >= 4, Fr.ритм);
  ok('на этой неделе не закрывали — и об этом сказано',
    parseFloat(Fr.ритм[7]) <= 5 && /На этой неделе пока ни одного/.test(Fr.ритмТекст || ''), Fr.ритмТекст);
  /* В графике должны быть учтены все девять закрытий — и этапы, и задачи.
     Потерять половину источника легко, а на глаз это незаметно. */
  ok('в графике учтены все девять закрытий — и этапы, и задачи',
    Fr.ритмСумма === 9, Fr.ритмСумма);
  /* Ровная линия вместо графика — это ложь. Если дат нет, надо сказать. */
  const noDates = JSON.parse(JSON.stringify(F));
  noDates.st.forEach(x => { x.completed_at = null; });
  noDates.tk.forEach(x => { x.completed_at = null; });
  await open(noDates);
  const F2 = await snap();
  ok('без дат закрытия график не выдумывается',
    F2.ритм.every(h => parseFloat(h) <= 5), F2.ритм);
  ok('и сказано, откуда возьмутся данные',
    /не записана дата/.test(F2.ритмТекст || ''), F2.ритмТекст);
  await open();

  console.log('\n[G] из строки — в первоисточник');
  const G = await page.evaluate(() => {
    const r = [...document.querySelectorAll('#ov-pjq .pjq-list .pjq-r')][0];
    const имя = (r.querySelector('.pjq-rt b') || {}).textContent;
    r.click();
    /* Окно уезжает анимацией — важно, что состояние снято сразу: следующий
       клик уже не попадёт в закрывающееся окно. */
    return { имя, go: window.__go, живо: window._pjqPid != null };
  });
  ok('клик по строке ведёт в первоисточник', G.go && G.go.pid === 'p1' && !!G.go.id, G);
  ok('и окно при этом закрывается — иначе оно накроет то, куда мы шли', G.живо === false, G);
  await open({ view: 'who' });
  const G2 = await page.evaluate(() => {
    document.querySelector('#ov-pjq .pjq-gh.rich button').click();
    return { person: window.__person };
  });
  ok('клик по человеку открывает его паспорт', G2.person === 't1', G2);
  await open();
  const G3 = await page.evaluate(() => {
    document.querySelector('#ov-pjq .pjq-who button').click();
    return { person: window.__person };
  });
  ok('и в правом столбце тоже', G3.person === 't1', G3);

  console.log('\n[H] окно живое: данные пришли — оно догоняет');
  await open();
  const H = await page.evaluate(async () => {
    /* Прокрутке нужна длина: на семи живых строках лента не прокручивается,
       и проверка прошла бы вхолостую. */
    pjqLive(false);
    await new Promise(r => setTimeout(r, 60));
    const el = document.querySelector('#ov-pjq .pjq-list');
    el.scrollTop = el.scrollHeight;
    await new Promise(r => setTimeout(r, 60));
    const тонк = () => [...document.querySelectorAll('#ov-pjq .pjq-list .pjq-r')]
      .filter(r => /Отчетность/.test((r.querySelector('.pjq-rt b') || {}).textContent || ''))
      .map(r => r.classList.contains('slim'))[0];
    const было = { sc: Math.round(el.scrollTop), n: el.querySelectorAll('.pjq-r').length,
      закрыт: тонк(), готовность: (document.querySelector('.pjq-rb .v .pjq-cnt') || {}).textContent };
    /* Пришло realtime-обновление: этап закрыли, задачу назначили. */
    PROJECTS[0]._stages[5].status = 'done';
    PROJECTS[0]._stages[5].completed_at = new Date().toISOString();
    PROJECTS[0]._tasks[6].assignee_id = 't3';
    pjqLiveRefresh();
    await new Promise(r => setTimeout(r, 200));
    const el2 = document.querySelector('#ov-pjq .pjq-list');
    return { было, стало: { sc: Math.round(el2.scrollTop), n: el2.querySelectorAll('.pjq-r').length,
      закрыт: тонк(), готовность: (document.querySelector('.pjq-rb .v .pjq-cnt') || {}).textContent },
      прокрутка: el2.scrollHeight > el2.clientHeight + 4 };
  });
  ok('лента правда прокручивается — проверка не вхолостую', H.прокрутка === true, H);
  ok('закрытый этап переехал в выполненное',
    H.было.закрыт === false && H.стало.закрыт === true, H);
  ok('готовность выросла: пять этапов из восьми', H.стало.готовность === '63', H);
  /* Список не должен прыгать в начало: человек смотрит именно туда, где стоял. */
  /* Строка стала тонкой, лента чуть укоротилась — браузер подожмёт прокрутку
     на эту разницу. Недопустимо другое: выбросить её в начало. */
  ok('и лента не выброшена в начало',
    H.стало.sc > 0 && (H.было.sc - H.стало.sc) <= 40, H);

  console.log('\n[I] пустой проект не выглядит поломкой');
  await open({ st: [], tk: [] });
  const I = await snap();
  ok('окно открывается и без этапов с задачами', !I.нет, I);
  ok('и объясняет, что тут пусто', I.группы.length === 0 && I.строки.length === 0, I);
  ok('готовность — ноль, а не пусто', I.готовность === '0', I);
  ok('и про ритм сказано «пока ничего не закрыто»', /Пока ничего не закрыто/.test(I.ритмТекст || ''), I.ритмТекст);

  console.log('\n[J] значки не раздуваются');
  await open();
  const J = await snap();
  ok('ни один значок в окне не больше строки', J.значки.every(w => w <= 48), J.значки.filter(w => w > 48));

  console.log('\n[K] движение: линза меняется переходом');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open();
  await page.waitForTimeout(500);
  const K = await page.evaluate(async () => {
    const el = document.querySelector('#ov-pjq .pjq-list');
    pjqLens('who');
    const вПути = el.classList.contains('is-out');
    await new Promise(r => setTimeout(r, 420));
    return { вПути, стало: !!document.querySelector('#ov-pjq .pjq-gh.rich') };
  });
  ok('старая раскладка сначала уходит', K.вПути === true, K);
  ok('а новая встаёт на место', K.стало === true, K);
  const K2 = await page.evaluate(() => ({
    полоса: getComputedStyle(document.querySelector('.pjq-bar i')).transitionDuration,
    ритм: getComputedStyle(document.querySelector('.pjq-spark i')).transitionDuration }));
  ok('полосы растут, а не появляются готовыми',
    parseFloat(K2.полоса) >= 0.4 && parseFloat(K2.ритм) >= 0.4, K2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open();
  const K3 = await page.evaluate(() => {
    const el = document.querySelector('#ov-pjq .pjq-list');
    pjqLens('who');
    return { вПути: el.classList.contains('is-out'),
      сразу: !!document.querySelector('#ov-pjq .pjq-gh.rich') };
  });
  ok('при выключенном движении линза меняется сразу',
    K3.вПути === false && K3.сразу === true, K3);

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
