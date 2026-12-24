/* probe_ntfpanel — панель «События»: цифры по дням из базы, одна задача за день — одна строка, день и тип фильтруют список.

   База — заглушка; часы страницы — четверг 24.12.2026 14:00 (Ташкент), вошёл Нур-Ислам u1, проекты DeTroyd Smart p1 и DTR SYSTEM p2.
   На бумаге, события за 7 дней (пт 18 … чт 24):
     чт 24: «Контент-план» взята в работу 09:00, выполнена 10:00, возвращена 11:00, снова выполнена 12:00 (4); этап «Бриф» завершён 13:00 (1) — 5;
     ср 23: «Съёмка» создана 00:30 местного (в Гринвиче ещё 22-е) и отправлена на проверку 23:30 — 2;
     пн 21: отчёт опубликован — 1; пт 18: новый сотрудник 00:05 — 1; чт 17 23:55 — вне недели, не считается;
     итого 9; по дням «1 0 0 1 0 2 5». Проект p1: 4 + 2 = 6, p2: этап и отчёт — 2, сотрудник — без проекта.
   Лента браузера пуста — раньше в этом случае цифры были только за сегодня. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const p = await ctx.newPage(); p.setDefaultTimeout(4000); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
  await p.evaluate(() => {
    const R = Date, T = R.parse('2026-12-24T14:00:00+05:00'), t0 = R.now(), now = () => T + (R.now() - t0) * 0;
    window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };
    window.toast = t => (window.__t = String(t)); window.tMe = () => ({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }); window.ME = window.tMe(); window.LIVE = true;
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); document.getElementById('page-login').classList.add('hidden'); document.getElementById('app-ag').classList.add('on');
    TEAM = [{ _id: 'u2', name: 'Мираншах' }]; PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', status: 'active' }, { id: 'p2', name: 'DTR SYSTEM', status: 'active' }];
    const at = s => new R(R.parse(s + ':00+05:00')).toISOString();
    window.__db0 = null; window.__db = {
      project_tasks: [{ id: 't1', title: 'Контент-план', project_id: 'p1', status: 'done', assignee_id: 'u2', created_by: 'u1', created_at: at('2026-12-01T10:00') }, { id: 't2', title: 'Съёмка', project_id: 'p1', status: 'review', assignee_id: null, created_by: 'u1', created_at: at('2026-12-23T00:30') }],
      task_history: [['wait', 'active', '2026-12-24T09:00'], ['active', 'done', '2026-12-24T10:00'], ['done', 'wait', '2026-12-24T11:00'], ['wait', 'done', '2026-12-24T12:00']].map(([o, n, t]) => ({ task_id: 't1', task_title: 'Контент-план', project_id: 'p1', changed_by: 'u1', old_status: o, new_status: n, created_at: at(t) }))
        .concat([{ task_id: 't2', task_title: 'Съёмка', project_id: 'p1', changed_by: 'u1', old_status: null, new_status: 'wait', created_at: at('2026-12-23T00:30') }, { task_id: 't2', task_title: 'Съёмка', project_id: 'p1', changed_by: 'u2', old_status: 'active', new_status: 'review', created_at: at('2026-12-23T23:30') },
          { task_id: 't1', task_title: 'Контент-план', project_id: 'p1', changed_by: 'u1', old_status: 'done', new_status: 'wait', created_at: at('2026-12-17T23:55') }]),
      stage_history: [{ stage_id: 's1', project_id: 'p2', stage_name: 'Бриф', changed_by: 'u1', old_status: 'active', new_status: 'done', created_at: at('2026-12-24T13:00') }],
      reports: [{ id: 'r1', title: 'Отчёт за ноябрь', kind: 'SMM', project_id: 'p2', published_at: at('2026-12-21T15:00') }],
      profiles: [{ id: 'u2', full_name: 'Мираншах', role_title: 'SMM', dept: null, agency_id: 'AG', archived_at: null, created_at: at('2026-12-18T00:05') }],
      content_shares: [], project_events: [], project_briefs: [], project_stages: [], projects: [], task_approvals: [] };
    window.__db0 = JSON.stringify(window.__db); const from = t => { const f = []; let rg = null; const o = new Proxy({}, { get: (_, k) => k === 'then' ? (res, rej) => { if (window.__down) return res({ data: null, error: { message: 'Failed to fetch' } });
        let d = (__db[t] || []).filter(r => f.every(([op, c, v]) => op === 'gt' ? r[c] > v : op === 'gte' ? r[c] >= v : op === 'lt' ? r[c] < v : op === 'in' ? v.indexOf(r[c]) >= 0 : op === 'eq' ? r[c] === v : true)); if (rg) d = d.slice(rg[0], rg[1] + 1); res({ data: JSON.parse(JSON.stringify(d)), error: null }); }
      : (...a) => { if (k === 'range') rg = a; else f.push([k, ...a]); return o; } }); return o; };
    SB.from = from; SB.channel = () => ({ on() { return this; }, subscribe() { return this; } });
    ntfReset(); localStorage.clear(); _ntfSince = new Date().toISOString(); NTF_SND.on = false; ntfOpen(); });   /* лента браузера пуста и новее базы */
  await p.waitForTimeout(700);
  const step = async (n, f) => { try { await f(); } catch (e) { ok(n, false, String(e).slice(0, 200)); } };
  const P = () => p.waitForTimeout(60).then(() => p.evaluate(() => ({ days: [...document.querySelectorAll('.ntf-wk-d')].map(d => d.querySelector('b').textContent).join(' '), wd: [...document.querySelectorAll('.ntf-wk-d')].map(d => d.querySelector('span').textContent).join(' '),
    sum: (document.querySelector('.ntf-wk-h') || {}).textContent || '', heads: [...document.querySelectorAll('.ntf-day')].map(d => d.textContent.trim()), rows: [...document.querySelectorAll('.ntf-c')].map(c => c.querySelector('.o').textContent), txt: [...document.querySelectorAll('.ntf-c')].map(c => c.textContent.replace(/\s+/g, ' ').trim()),
    un: ntfUnread(), badge: (document.querySelector('.ntf-badge') || {}).textContent })));

  console.log('[Ц] цифры по дням');
  let s = await P();
  ok('семь дней с числами из базы: пт 1 · сб 0 · вс 0 · пн 1 · вт 0 · ср 2 · чт 5', s.days === '1 0 0 1 0 2 5', s.days);
  ok('порядок дней — от пятницы до сегодняшнего четверга', s.wd === 'пт сб вс пн вт ср чт', s.wd);
  ok('сумма — 9 событий, столько же в заголовках дней списка: 5 + 2 + 1 + 1', /9 событий/.test(s.sum) && s.heads.map(h => (h.match(/(\d+)$/) || [])[1]).join() === '5,2,1,1', [s.sum, s.heads]);
  ok('полночь — местная: 00:30 среды — среда, а не вторник', /^Вчера/.test(s.heads[1]) && s.txt.some(t => /Съёмка/.test(t)), s.heads);
  await step('живое', async () => { await p.evaluate(() => _ntfTaskNew({ eventType: 'INSERT', new: { id: 't3', title: 'Монтаж', project_id: 'p1', status: 'wait', assignee_id: 'u1', created_by: 'u2', created_at: '2026-12-24T08:59:00.000Z' } })); s = await P();
    ok('новое событие сразу прибавляет сегодняшний день: 6', / 6$/.test(s.days) && s.un === 1 && s.rows[0] === 'Монтаж', [s.days, s.un, s.rows]);
    await p.evaluate(() => { __db.project_tasks.push({ id: 't3', title: 'Монтаж', project_id: 'p1', status: 'wait', assignee_id: 'u1', created_by: 'u2', created_at: '2026-12-24T08:59:00.000Z' }); return ntfWeekLoad(true); }); s = await P();
    ok('то же событие, пришедшее потом из базы, не считается второй раз', / 6$/.test(s.days), s.days); });

  console.log('[С] список');
  await step('строка', async () => { ok('одна задача за день — одна строка: у «Контент-плана» последнее «выполнена» и «ещё 3»', s.rows.filter(r => r === 'Контент-план').length === 1 && /Задача выполнена/.test(s.txt.find(t => /Контент-план/.test(t))) && /ещё 3/.test(s.txt.find(t => /Контент-план/.test(t))), s.txt);
    ok('в строке — кто сделал, проект, ответственный и время', (t => /Вы/.test(t) && /DeTroyd Smart/.test(t) && /Мираншах/.test(t) && /12:00|2 ч/.test(t))(s.txt.find(t => /Контент-план/.test(t))), s.txt[2]);
    await p.click('.ntf-c:has-text("Контент-план") .ntf-more'); const h = await p.evaluate(() => [...document.querySelectorAll('.ntf-c .ntf-hist li')].map(x => x.textContent.replace(/\s+/g, ' ').trim()));
    ok('«ещё 3» раскрывает прошлые изменения по времени: 11:00, 10:00, 09:00', h.length === 3 && ['11:00', '10:00', '09:00'].every((t, i) => h[i].indexOf(t) === 0), h);
    ok('раскрыли — окно проекта не открылось, панель на месте', await p.evaluate(() => document.getElementById('ntf-panel').classList.contains('on') && !document.querySelector('#ov-proj.on'))); });
  ok('карточки не слипаются: между соседними 8 px, у каждой своя рамка', await p.evaluate(() => { const c = [...document.querySelectorAll('.ntf-c')], g = c.slice(1).map((x, i) => c[i].nextElementSibling === x ? Math.round(x.getBoundingClientRect().top - c[i].getBoundingClientRect().bottom) : 8); return g.length > 2 && g.every(v => v === 8) && c.every(x => getComputedStyle(x).borderTopWidth === '1px'); }));
  await step('день', async () => { await p.click('.ntf-wk-d:nth-child(6)'); s = await P();
    ok('нажали на среду — в списке только её события, цифры дней на месте', s.heads.length === 1 && s.rows.join() === 'Съёмка' && /^1 0 0 1 0 2 6$/.test(s.days), s);
    await p.click('.ntf-wk-d:nth-child(6)'); s = await P(); ok('нажали ещё раз — снова вся неделя', s.heads.length === 4, s.heads);
    ok('пустой день нажать нельзя', await p.evaluate(() => document.querySelector('.ntf-wk-d:nth-child(2)').disabled)); });
  await step('проект', async () => { await p.evaluate(() => ntfProjF('p2')); s = await P(); ok('выбрали DTR SYSTEM — и цифры дней, и список только по нему: 0 0 0 1 0 0 1', s.days === '0 0 0 1 0 0 1' && s.rows.join() === 'Бриф,Отчёт за ноябрь', s); await p.evaluate(() => ntfClearF()); });
  await step('тип', async () => { const n = await p.evaluate(() => [...document.querySelectorAll('.ntf-chip')].map(c => c.textContent.trim())); ok('числа типов сходятся с суммой: задачи 7, этапы 1, отчёты 1, сотрудники 1 — всего 10', n.join() === 'Задачи7,Этапы1,Отчёты1,Сотрудники1', n);
    await p.click('.ntf-chip:has-text("Отчёты")'); s = await P(); ok('выбрали «Отчёты» — один отчёт и 1 в понедельнике', s.rows.join() === 'Отчёт за ноябрь' && s.days === '0 0 0 1 0 0 0', s); await p.evaluate(() => ntfClearF()); });
  await step('новые', async () => { await p.click('.ntf-tabs button:nth-child(2)'); s = await P(); ok('«Новые» — только непрочитанное: «Монтаж»', s.rows.join() === 'Монтаж', s.rows);
    await p.click('.ntf-all'); s = await P(); ok('«Прочитать все» — новых нет, значок погас', s.un === 0 && await p.evaluate(() => document.querySelector('.ntf-badge').style.display === 'none' && !document.querySelector('.ntf-all')), s.un); await p.evaluate(() => ntfClearF()); });
  await step('поиск', async () => { await p.click('[data-ntf="q"]'); await p.keyboard.type('бриф'); await p.waitForTimeout(350); s = await P(); ok('поиск «бриф» — одна строка, курсор в поле', s.rows.join() === 'Бриф' && await p.evaluate(() => document.activeElement.id === 'ntf-q'), s.rows);
    for (let i = 0; i < 4; i++) await p.keyboard.press('Backspace'); await p.waitForTimeout(350); s = await P(); ok('стёрли до пустого — весь список, курсор остался в поле', s.rows.length === 6 && await p.evaluate(() => document.activeElement.id === 'ntf-q'), s.rows); });
  await step('открыть', async () => { await p.evaluate(() => { window.__op = []; window.openProject = i => __op.push(i); window.pdTab = t => __op.push(t); }); await p.click('.ntf-c:has-text("Съёмка") .ntf-c-main'); await p.waitForTimeout(150);
    ok('нажали на вчерашнее событие из базы — открылся его проект на доске задач', JSON.stringify(await p.evaluate(() => __op)) === '[0,"kanban"]', await p.evaluate(() => __op)); });
  await step('время', async () => { const v = await p.evaluate(() => [_ntfAgo(Date.parse('2026-12-24T13:58:00+05:00')), _ntfAgo(Date.parse('2026-12-23T20:00:00+05:00')), _ntfAgo(Date.parse('2026-12-22T18:00:00+05:00'))]);
    ok('«вчера» — по календарю: 18 часов назад — «вчера 20:00», 44 часа назад — уже не «вчера»', v.join('|') === '2 мин назад|вчера 20:00|22.12 18:00', v); });
  /* новая чистая панель: свои таблицы, пустая лента, часы те же */
  const again = (db, live) => p.evaluate(async ([db, live]) => { ntfReset(); localStorage.clear(); _ntfSince = new Date().toISOString(); Object.keys(__db).forEach(k => { __db[k] = db[k] || []; }); (live || []).forEach(e => { NTF.push(e); }); NTF_SND.on = false; ntfOpen(); await ntfWeekLoad(true); }, [db, live]).then(() => p.waitForTimeout(150));
  const T = (h, d) => new Date(Date.parse('2026-12-' + (d || 24) + 'T' + h + ':00+05:00')).toISOString(), H = (o, n, t, d) => ({ task_id: 't1', task_title: 'Ролик', project_id: 'p1', changed_by: 'u2', old_status: o, new_status: n, created_at: T(t, d) });
  await step('правки клиента', async () => { await again({ task_history: [H('review', 'active', '13:59')], task_approvals: [{ id: 'a1', title: 'Ролик', project_id: 'p1', task_id: 't1', stage_name: 'Съёмка', status: 'changes', comment: 'Поменяйте музыку', decided_at: T('13:59') }] }); s = await P();
    ok('просьба клиента о правках — отдельной строкой с комментарием, а не под «Взята в работу»', s.txt.some(t => /Клиент просит правки/.test(t) && /Поменяйте музыку/.test(t)) && await p.evaluate(() => !!document.querySelector('.ntf-c.s-crit')), s.txt); });
  await step('планы', async () => { await again({ content_shares: ['январь', 'февраль'].map((m, i) => ({ project_id: 'p1', sheet_id: 'sh' + i, name: 'План на ' + m, shared_by: 'u1', shared_at: T('1' + i + ':00') })) }); s = await P();
    ok('два контент-плана за день — две строки со своими названиями', s.rows.join() === 'План на февраль,План на январь', s.rows); });
  await step('старые', async () => { const e = (id, d) => ({ id, ts: Date.parse(T('10:00', d)), src: 'live', kind: 'task', sev: 'info', title: 'Новая задача', obj: id, ent: id, evt: 'create', projId: 'p1', proj: 'DeTroyd Smart', roles: [] });
    await again({}, [e('t.new.x', 24), e('t.new.y', 14)]); s = await P(); ok('запись старше недели в списке не висит: полоса, типы и список — один набор', /1 событие/.test(s.sum) && s.heads.length === 1 && s.rows.length === 1, s);
    ok('и в «новых» её нет: значок колокольчика и вкладка считают то, что видно в панели', s.un === 1, s.un); });
  await step('этап', async () => { await again({ stage_history: [{ stage_id: 's1', project_id: 'p1', stage_name: 'Бриф', changed_by: 'u1', old_status: 'active', new_status: 'done', created_at: T('10:00', 21) }] });
    await p.evaluate(() => _ntfStageRt({ eventType: 'UPDATE', new: { id: 's1', name: 'Бриф и цели', project_id: 'p1', status: 'done' } })); s = await P(); ok('переименовали давно завершённый этап — сегодня «Этап завершён» не появляется', s.days === '0 0 0 1 0 0 0' && s.un === 0, s.days);
    await p.evaluate(() => { _ntfStageRt({ eventType: 'UPDATE', new: { id: 's2', name: 'Съёмка', project_id: 'p1', status: 'active' } }); _ntfStageRt({ eventType: 'UPDATE', new: { id: 's2', name: 'Съёмка', project_id: 'p1', status: 'done' } }); }); s = await P(); ok('а настоящий переход в «готово» — событие', s.days === '0 0 0 1 0 0 1', s.days); });
  await step('повтор', async () => { await again({ project_tasks: [{ id: 't1', title: 'Ролик', project_id: 'p1', status: 'done', assignee_id: null, created_by: 'u1', created_at: T('10:00', '01') }] });
    await p.evaluate(rows => rows.forEach(r => _ntfTaskHist({ new: r })), [H('active', 'done', '13:01'), H('done', 'active', '13:05'), H('active', 'done', '13:09')]); s = await P();
    ok('выполнена → в работе → снова выполнена при открытой панели — три события, а не два', / 3$/.test(s.days) && /ещё 2/.test(s.txt[0]), [s.days, s.txt]);
    await p.evaluate(() => ntfTab(1)); await p.click('.ntf-more'); s = await P(); ok('«ещё 2» в «Новых» раскрывает строку, а не убирает её', s.rows.length === 1 && await p.evaluate(() => document.querySelectorAll('.ntf-hist li').length) === 2, s.rows);
    ok('после раскрытия фокус остался на этой кнопке', await p.evaluate(() => document.activeElement.classList.contains('ntf-more'))); await p.evaluate(() => ntfClearF()); });
  await step('клавиши', async () => { await again({ task_history: [H('wait', 'active', '10:00'), H('active', 'done', '15:00', 23)] }); await p.focus('.ntf-wk-d:nth-child(6)'); await p.keyboard.press('Enter'); s = await P(); ok('Enter на дне недели выбирает день', s.heads.length === 1 && /^Вчера/.test(s.heads[0]), s.heads); await p.evaluate(() => ntfClearF());
    await p.click('[data-ntf="q"]'); await p.keyboard.press('Escape'); ok('Esc закрывает поиск, фокус — на его кнопке', await p.evaluate(() => !document.getElementById('ntf-q') && document.activeElement.dataset.ntf === 'q')); });
  await step('мышь и клавиши', async () => { await again({ task_history: [H('wait', 'active', '10:00')], stage_history: [{ stage_id: 's1', project_id: 'p1', stage_name: 'Бриф', changed_by: 'u1', old_status: 'active', new_status: 'done', created_at: T('09:00') }] }); await p.evaluate(() => { __op.length = 0; });
    await p.click('.ntf-chip:has-text("Задачи")'); await p.click('.ntf-chip:has-text("Задачи")'); await p.keyboard.press('j'); await p.keyboard.press('j'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    ok('нажали на тип мышью, потом j, j, Enter — открылась строка, а фильтр не дёрнулся', JSON.stringify(await p.evaluate(() => __op)) === '[0,"stages"]', await p.evaluate(() => __op)); });
  await step('проверка', async () => { await again({ project_tasks: [{ id: 't5', title: 'Монтаж', project_id: 'p1', status: 'review', assignee_id: 'u2', created_by: 'u1', created_at: T('10:00', '01') }], task_history: [Object.assign(H('active', 'review', '13:50'), { task_id: 't5', task_title: 'Монтаж' })] }, [{ id: 't.rv.t5.x', ts: Date.parse(T('13:50')), src: 'live', kind: 'task', sev: 'crit', title: 'Вас просят проверить', obj: 'Монтаж', ent: 't5', evt: 'status', projId: 'p1', proj: 'DeTroyd Smart', roles: [] }]);
    s = await P(); const one = / 1$/.test(s.days); await p.evaluate(() => _ntfTaskUpd({ eventType: 'UPDATE', new: { id: 't5', title: 'Монтаж ролика', project_id: 'p1', status: 'review', review_by: 'u1', review_started: 'x', assignee_id: 'u2' } })); s = await P();
    ok('«Вас просят проверить» и сам переход — одно событие, и после правки названия тоже', one && / 1$/.test(s.days), s.days); });
  await step('вчера и сегодня', async () => { await again({ task_history: [H('active', 'done', '15:00', 23)], project_tasks: [{ id: 't1', title: 'Ролик', project_id: 'p1', status: 'active', assignee_id: null, created_by: 'u1', created_at: T('10:00', '01') }] }, [{ id: 't.st.t1.done', ts: Date.parse(T('15:00', 23)), h: Date.parse(T('15:00', 23)), src: 'live', kind: 'task', sev: 'info', title: 'Задача выполнена', obj: 'Ролик', ent: 't1', evt: 'done', projId: 'p1', proj: 'DeTroyd Smart', roles: [] }]);
    await p.evaluate(() => { _ntfStatus.t1 = 'active'; _ntfTaskUpd({ eventType: 'UPDATE', new: { id: 't1', title: 'Ролик', project_id: 'p1', status: 'done', assignee_id: null } }); }); s = await P(); ok('выполнили вчера и снова сегодня — по одному в каждый день, ещё до журнала', / 1 1$/.test(s.days), s.days); });
  await step('пачка', async () => { const n = await p.evaluate(async () => { let k = 0; const w = window.ntfRender || ntfRender, el = document.getElementById('ntf-panel'); const mo = new MutationObserver(() => k++); mo.observe(el, { childList: true }); for (let i = 0; i < 30; i++) _ntfTaskNew({ eventType: 'INSERT', new: { id: 'b' + i, title: 'Задача ' + i, project_id: 'p1', status: 'wait', assignee_id: null, created_by: 'u2', created_at: new Date().toISOString() } }); await new Promise(r => setTimeout(r, 300)); mo.disconnect(); return k; });
    ok('тридцать событий разом — панель перерисовалась один-два раза, а не тридцать', n >= 1 && n <= 3, n); });
  await step('рано', async () => { await again({ task_history: [H('wait', 'active', '10:00')] }); await p.evaluate(async () => { ntfReset(); window.__pj = PROJECTS.splice(0); ntfOpen(); await ntfWeekLoad(true); }); await p.waitForTimeout(150); const z = await p.evaluate(() => [...document.querySelectorAll('.ntf-wk-d b')].some(b => b.textContent === '0'));
    await p.evaluate(async () => { PROJECTS.push(...__pj); await ntfWeekLoad(); }); await p.waitForTimeout(150); s = await P(); ok('проекты ещё не пришли — нулей нет; пришли — цифры сразу, без минуты ожидания', !z && / 1$/.test(s.days), [z, s.days]); });
  await step('сбой', async () => { await p.evaluate(async () => { Object.assign(__db, JSON.parse(__db0)); ntfReset(); window.__down = 1; ntfOpen(); await ntfWeekLoad(true); }); await p.waitForTimeout(200);
    ok('база не ответила — вместо нулей «не загрузилось» и «Повторить»', await p.evaluate(() => { const w = document.querySelector('.ntf-wk'); return /не загрузил/i.test(w.textContent) && !!w.querySelector('[data-ntf="retry"]') && ![...w.querySelectorAll('.ntf-wk-d b')].some(x => x.textContent === '0'); }));
    const noQuiet = await p.evaluate(() => !/Пока тихо/.test(document.querySelector('.ntf-list').textContent));
    await p.evaluate(() => { window.__down = 0; }); await p.click('[data-ntf="retry"]'); await p.waitForTimeout(300); s = await P(); ok('«Повторить» — цифры на месте', s.days === '1 0 0 1 0 2 5', s.days);
    ok('пока не загрузилось — в списке не пишем «Пока тихо»', noQuiet); });
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})();
