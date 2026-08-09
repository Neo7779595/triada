/* probe_pkstat — операционка и статистика проекта.

   Оба экрана показывают числа про одну и ту же доску, и оба до сих пор не
   проверялись ни разу. Проверяем не «сходится ли с базой», а то, что числа
   не противоречат друг другу и самим себе:

   · время цикла — часть времени выполнения, значит не может быть длиннее;
   · медиана лежит между самым быстрым и самым долгим, p85 — не ниже медианы;
   · окна выработки вложены друг в друга: за три дня не может быть сделано
     больше, чем за семь;
   · плитки «сейчас на доске» складываются в число незавершённых из заголовка;
   · полоса над доской описывает проект целиком — фильтр сужает доску, а не
     проект, и «выполнено 73 %» не имеет права падать от включения фильтра;
   · просрочка на доске считается тем же правилом, что и везде: по моменту,
     а не по дате. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const H = 3600000, D = 86400000;

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1050 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 180)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  console.log('[A] цикл — часть срока, а не отдельное число');
  const A = await page.evaluate(([H, D]) => {
    const iso = ms => new Date(ms).toISOString();
    const now = Date.now();
    const tasks = [
      /* обычная: создана, взята в работу, закрыта */
      { id: 't1', status: 'done', created_at: iso(now - 10 * D), completed_at: iso(now - 2 * D) },
      /* закрыта прямо из очереди — в работу не бралась */
      { id: 't2', status: 'done', created_at: iso(now - 5 * D), completed_at: iso(now - 5 * D + H) },
      /* журнал старше самой задачи: запись «в работу» датирована раньше,
         чем задача создана. Так цикл получался длиннее срока. */
      { id: 't3', status: 'done', created_at: iso(now - 3 * D), completed_at: iso(now - 1 * D) },
      /* отметка «в работе» позже готовности — журнал противоречит себе */
      { id: 't4', status: 'done', created_at: iso(now - 9 * D), completed_at: iso(now - 8 * D) },
      /* закрыли, вернули, снова закрыли: у неё по две отметки каждого рода */
      { id: 't5', status: 'done', created_at: iso(now - 20 * D), completed_at: iso(now - 4 * D) },
    ];
    const hist = [
      { task_id: 't1', old_status: 'wait',   new_status: 'active', created_at: iso(now - 8 * D) },
      { task_id: 't1', old_status: 'active', new_status: 'done',   created_at: iso(now - 2 * D) },
      { task_id: 't2', old_status: 'wait',   new_status: 'done',   created_at: iso(now - 5 * D + H) },
      { task_id: 't3', old_status: 'wait',   new_status: 'active', created_at: iso(now - 30 * D) },
      { task_id: 't3', old_status: 'active', new_status: 'done',   created_at: iso(now - 1 * D) },
      { task_id: 't4', old_status: 'wait',   new_status: 'done',   created_at: iso(now - 8 * D) },
      { task_id: 't4', old_status: 'done',   new_status: 'active', created_at: iso(now - 7 * D) },
      { task_id: 't5', old_status: 'wait',   new_status: 'active', created_at: iso(now - 18 * D) },
      { task_id: 't5', old_status: 'active', new_status: 'done',   created_at: iso(now - 16 * D) },
      { task_id: 't5', old_status: 'done',   new_status: 'active', created_at: iso(now - 9 * D) },
      { task_id: 't5', old_status: 'active', new_status: 'done',   created_at: iso(now - 4 * D) },
    ];
    const rows = pkStatsBuild(tasks, hist);
    const by = id => rows.find(r => r.id === id);
    return {
      строк: rows.length,
      нарушений: rows.filter(r => r.leadMs != null && r.cycleMs != null && r.cycleMs > r.leadMs)
                     .map(r => [r.id, Math.round(r.cycleMs / H), Math.round(r.leadMs / H)]),
      t2цикл: by('t2').cycleMs, t2срок: Math.round(by('t2').leadMs / H),
      t3цикл: Math.round(by('t3').cycleMs / H), t3срок: Math.round(by('t3').leadMs / H),
      t4цикл: by('t4').cycleMs,
      /* Цикл считаем от ПЕРВОГО взятия в работу (18 дн назад) до ПОСЛЕДНЕЙ
         готовности (4 дн назад) = 14 дней. Срок — от создания (20 дн) = 16. */
      t5цикл: Math.round(by('t5').cycleMs / (24 * H)),
      t5срок: Math.round(by('t5').leadMs / (24 * H)),
    };
  }, [H, D]);
  ok('все пять задач разобраны', A.строк === 5, A);
  ok('нет ни одной, где цикл длиннее срока', A.нарушений.length === 0, A.нарушений);
  ok('закрытая из очереди цикла не имеет вовсе', A.t2цикл === null, A);
  ok('но её срок посчитан — она не выпала из статистики', A.t2срок === 1, A);
  ok('запись из журнала старше задачи не удлиняет цикл сверх срока',
    A.t3цикл === A.t3срок && A.t3цикл === 48, A);
  ok('отметка «в работе» позже готовности цикла не даёт', A.t4цикл === null, A);
  ok('у возвращённой задачи цикл идёт от первой работы до последней готовности',
    A.t5цикл === 14, A);
  ok('а срок — от создания до той же последней готовности', A.t5срок === 16, A);

  console.log('\n[B] разброс: медиана между крайними, p85 не ниже медианы');
  const B = await page.evaluate(() => {
    const v = [1, 2, 3, 4, 10, 100];
    const чёт = { med: _pksMedian(v), p85: _pksP85(v), min: Math.min.apply(null, v), max: Math.max.apply(null, v) };
    const н = [5, 1, 3];
    const нечёт = { med: _pksMedian(н), p85: _pksP85(н) };
    return { чёт, нечёт, пусто: _pksMedian([]), одна: _pksMedian([7]), p85одна: _pksP85([7]) };
  });
  ok('на чётном числе значений медиана — среднее двух средних', B.чёт.med === 3.5, B.чёт);
  ok('на нечётном — само среднее значение', B.нечёт.med === 3, B.нечёт);
  ok('p85 не ниже медианы', B.чёт.p85 >= B.чёт.med && B.нечёт.p85 >= B.нечёт.med, B);
  ok('и не выше самого долгого', B.чёт.p85 <= B.чёт.max, B.чёт);
  ok('пустая выборка даёт «нет данных», а не ноль', B.пусто === null, B);
  ok('одно значение — оно же и медиана, и p85', B.одна === 7 && B.p85одна === 7, B);

  console.log('\n[C] «сейчас на доске»: плитки складываются в заголовок');
  const C = await page.evaluate(([H, D]) => {
    const iso = ms => new Date(ms).toISOString();
    const now = Date.now();
    /* Закрытая задача, о которой не осталось ни записи в журнале, ни
       completed_at: даты закрытия у неё нет. Раньше такая попадала в
       «незавершённые» и при этом ни в одну из трёх плиток. */
    const tasks = [
      { id: 'a', status: 'wait',   created_at: iso(now - 4 * D) },
      { id: 'b', status: 'active', created_at: iso(now - 4 * D) },
      { id: 'c', status: 'review', created_at: iso(now - 4 * D) },
      { id: 'd', status: 'hold',   created_at: iso(now - 4 * D) },
      { id: 'e', status: 'done',   created_at: iso(now - 4 * D), completed_at: null },
      { id: 'f', status: 'done',   created_at: iso(now - 4 * D), completed_at: iso(now - D) },
    ];
    window.__PKS_FIXTURE = { tasks, hist: [] };
    window.PKS = { pid: 'p1', name: 'T', period: '30', month: '', rows: pkStatsBuild(tasks, []), loading: false };
    const html = pkStatsHTML();
    window.__PKS_FIXTURE = null;
    const d = document.createElement('div'); d.innerHTML = html;
    const тайлы = [...d.querySelectorAll('.pks-g4 .pks-tile')].map(t => ({
      k: (t.querySelector('.pks-tk') || {}).textContent || '',
      v: Number((t.querySelector('.pks-tv') || {}).textContent || 0) }));
    const заг = [...d.querySelectorAll('.pks-sec-h')].map(h => h.textContent).join(' | ');
    const rows = window.PKS.rows;
    return { тайлы, заг, эпоха: rows.filter(r => r.doneAt === 0).length,
      безДаты: rows.filter(r => r.id === 'e')[0].doneAt };
  }, [H, D]);
  const t3 = C.тайлы.slice(0, 3).reduce((s, x) => s + x.v, 0);
  ok('плитки очереди, работы и утверждения складываются в четыре незавершённые',
    t3 === 4, C.тайлы);
  ok('«на паузе» не исчезает — она в очереди', C.тайлы[0] && C.тайлы[0].v === 2, C.тайлы);
  ok('закрытая без даты закрытия не числится незавершённой',
    /незавершённых задач — 4 из 6/.test(C.заг), C.заг.slice(0, 200));
  ok('всего задач — все шесть', C.тайлы[3] && C.тайлы[3].v === 6, C.тайлы);
  ok('пустая дата закрытия не превращается в 1970 год',
    C.эпоха === 0 && C.безДаты === null, C);

  console.log('\n[D] окна выработки вложены друг в друга');
  const Dw = await page.evaluate(([H, D]) => {
    const iso = ms => new Date(ms).toISOString();
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const midnight = d0.getTime();
    /* По одной закрытой задаче в каждое окно, считая от начала суток. */
    /* Пятая задача закрыта за минуту до начала позапрошлых суток. В окно
       «3 дня» она не попадает: три календарных дня — это позавчера, вчера и
       сегодня. А отсчёт «минус 72 часа от сейчас» её захватил бы. */
    const at = [midnight + H, midnight - 2 * D + H, midnight - 2 * D - 60000,
                midnight - 6 * D + H, midnight - 14 * D + H, midnight - 29 * D + H];
    const tasks = at.map((ms, i) => ({ id: 'w' + i, status: 'done',
      created_at: iso(ms - 3 * H), completed_at: iso(ms) }));
    window.PKS = { pid: 'p1', name: 'T', period: '30', month: '', rows: pkStatsBuild(tasks, []), loading: false };
    const d = document.createElement('div'); d.innerHTML = pkStatsHTML();
    const т = [...d.querySelectorAll('.pks-g5 .pks-tile')].map(x => ({
      k: (x.querySelector('.pks-tk') || {}).textContent.trim(),
      v: Number((x.querySelector('.pks-tv') || {}).textContent || 0) }));
    return { т };
  }, [H, D]);
  const w = Object.fromEntries(Dw.т.map(x => [x.k, x.v]));
  ok('за 3 дня — две задачи: сегодняшняя и позавчерашняя', w['3 дня'] === 2, w);
  ok('закрытая за минуту до начала позапрошлых суток в три дня не попала',
    w['7 дней'] === 4 && w['3 дня'] === 2, w);
  ok('окна не убывают: 3 ≤ 7 ≤ 15 ≤ 30',
    w['3 дня'] <= w['7 дней'] && w['7 дней'] <= w['15 дней'] && w['15 дней'] <= w['30 дней'], w);
  ok('в тридцатидневное окно попали все шесть', w['30 дней'] === 6, w);

  console.log('\n[E] полоса над доской не зависит от фильтров');
  const E = await page.evaluate(() => {
    const iso = ms => new Date(ms).toISOString();
    const now = Date.now();
    window.LIVE = false;
    window.agIsOwner = () => true; window.agCanEditProject = () => true;
    window.agCanEditTasks = () => true; window.agCanDocs = () => true;
    window.giEnsureStatus = async () => ({ status: 'inactive' });
    window.tLoadProjectWork = null; window.tLoadProjectToday = null;
    TEAM = [{ _id: 'm1', name: 'Первый', color: '#37E6C8', avatar: null },
            { _id: 'm2', name: 'Второй', color: '#8A8FFF', avatar: null }];
    /* Срок истёк сегодня в 00:01 — по дате задача «сегодняшняя», по моменту
       уже просрочена. Ровно на этом доска расходилась с «Дедлайнами». */
    const сегодня = new Date(); const p2 = n => (n < 10 ? '0' : '') + n;
    const dstr = сегодня.getFullYear() + '-' + p2(сегодня.getMonth() + 1) + '-' + p2(сегодня.getDate());
    PROJECTS = [{ id: 'p1', name: 'Artel', logo: 'A', logoUrl: null, cat: 'IT', svc: 'SMM', pct: 0,
      status: 'active', mrr: 0, cost: 0, leads: ['m1'], lead_id: 'm1', _appr: [], _stages: [], _reports: [],
      _tasks: [
        { id: 'x1', title: 'Готовая своя',  status: 'done',   assignee_id: 'm1', time_spent: 60 },
        { id: 'x2', title: 'Готовая чужая', status: 'done',   assignee_id: 'm2', time_spent: 60 },
        { id: 'x3', title: 'В работе',      status: 'active', assignee_id: 'm2', time_spent: 60 },
        { id: 'x4', title: 'Просрочена',    status: 'wait',   assignee_id: 'm2',
          due_date: dstr, due_time: '00:01', time_spent: 0 },
      ] }];
    window.PROJECTS = PROJECTS;
    openProject(0); pdTab('kanban');
    const снять = () => {
      const s = document.querySelector('.pk-strip');
      const v = [...s.querySelectorAll('.pk-mx')].map(m => ({
        l: m.querySelector('.l').textContent.trim(),
        v: m.querySelector('.v').textContent.trim() }));
      return Object.fromEntries(v.map(x => [x.l, x.v]));
    };
    const без = снять();
    /* Фильтр ставим тем же способом, что и интерфейс: переменная объявлена
       через let внутри модуля, и запись в window её не меняет — проба тогда
       проверяла бы несуществующее состояние. */
    pkSetResp('m2'); pdTab('kanban');
    const сФильтром = снять();
    const виднокарточек = document.querySelectorAll('.pk-col .pk-card').length;
    pkResetFilters(); pdTab('kanban');

    /* Отдельно — пустая доска: ноль задач не должен давать NaN. */
    PROJECTS[0]._tasks = [];
    renderPd(); pdTab('kanban');
    const пусто = снять();
    return { без, сФильтром, виднокарточек, пусто };
  });
  ok('без фильтра выполнено 50 % — две из четырёх', E.без['Выполнено'] === '50%', E.без);
  ok('просрочка считается по моменту: срок сегодня в 00:01 уже истёк',
    E.без['Просрочено'] === '1', E.без);
  ok('фильтр не меняет процент выполнения',
    E.сФильтром['Выполнено'] === E.без['Выполнено'], E);
  ok('и не меняет число задач в работе',
    E.сФильтром['В работе'] === E.без['В работе'], E);
  ok('и не меняет просрочку', E.сФильтром['Просрочено'] === E.без['Просрочено'], E);
  ok('при этом фильтр действительно применился — карточек на доске меньше',
    E.виднокарточек === 3, E);
  ok('пустая доска показывает 0 %, а не NaN', E.пусто['Выполнено'] === '0%', E.пусто);

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('страница не бросила ни одной ошибки', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
