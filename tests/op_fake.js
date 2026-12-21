/* Подмена базы для проб новой Планёрки (операционка агентства): OP_IO — память в окне страницы.
   Данные и их подсчёт на бумаге — в шапке probe_opboard.js. Вызывать: await page.evaluate(OP_FAKE, NOW). */
const NOW = '2026-12-14T12:00:00+05:00';
function OP_FAKE(now) {
  try { localStorage.setItem('hk_hint_v1', '1'); } catch (_) {}   /* подсказка кабинета «Нажми ?» через 6 с — не Планёрка; в пробах её подсказки не ждём */
    window.LIVE = false;
    window.toast = t => (window.__toasts = (window.__toasts || [])).push(String(t));
    window.tMe = () => window.__me; window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.ME = window.tMe();
    document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
    document.getElementById('page-login').classList.add('hidden');
    document.getElementById('app-ag').classList.add('on');
    applyAgencyPerms();
    window.__dl = []; window.dlGoto = (pid, type, id) => window.__dl.push([pid, type, id]);
    OP.nowOverride = now;
    const C = (id, name, status, idx) => ({ id, agency_id: 'AG', name, status, idx, created_at: '2026-12-01T00:00:00Z' });
    const P = { p1: { name: 'DeTroyd Smart', status: 'active' }, p2: { name: 'DeTroyd System', status: 'active' }, p3: { name: 'DTR SYSTEM', status: 'active' }, p4: { name: 'DTR SYSTEM', status: 'archived' } };
    const T = (id, o) => Object.assign({ id, title: '', status: 'wait', project_id: null, agency_id: 'AG', assignee_id: null, assignees: [], created_by: 'u1', review_by: null,
      due_date: null, due_time: null, priority: null, subtasks: [], visibility: null, direction_id: null, board_column_id: 'c1', board_pos: 1024, timer_started: null, time_spent: 0,
      completed_at: null, created_at: '2026-12-10T10:00:00Z', projects: null }, o, o.project_id ? { projects: P[o.project_id] } : {});
    const sub = (n, d) => Array.from({ length: n }, (_, i) => ({ title: 'п' + i, done: i < d }));
    window.__db = {
      cols: [C('c1', 'Inbox', 'wait', 0), C('c2', 'Сегодня', 'wait', 1), C('c3', 'В работе', 'active', 2), C('c4', 'На проверке', 'review', 3), C('c5', 'Готово', 'done', 4)],
      dirs: [{ id: 'd1', name: 'Банк', idx: 0 }, { id: 'd2', name: 'Тендеры', idx: 1 }, { id: 'd3', name: 'Юридическое', idx: 2 }],
      team: [{ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner' }, { id: 'u2', full_name: 'Мираншах', role: 'member' }, { id: 'u3', full_name: 'Худойберди', role: 'member', is_pm: true }],
      day: [{ task_id: 't6', day: '2026-12-14', pos: 1024 }, { task_id: 't4', day: '2026-12-13', pos: 1024 }],   // t4 — во вчерашнем плане: сегодня ☀ не горит
      tasks: [
        T('t1', { title: 'Пакет документов к тендеру', assignee_id: 'u1', assignees: ['u1'], due_date: '2026-12-18', priority: 'urgent_important', visibility: 'participants', direction_id: 'd2', board_pos: 1024 }),
        T('t2', { title: 'Сверить акт с банком', assignee_id: 'u2', due_date: '2026-12-16', priority: 'urgent', visibility: 'participants', direction_id: 'd1', board_pos: 2048 }),
        T('t3', { title: 'Контент-план на январь', project_id: 'p1', assignee_id: 'u3', due_date: '2026-12-20', subtasks: sub(4, 0), board_pos: 3072 }),
        T('t4', { title: 'Съёмка рилс — 3 ролика', project_id: 'p1', assignee_id: 'u1', assignees: ['u1', 'u2'], due_date: '2026-12-14', due_time: '15:00', subtasks: sub(3, 1), board_column_id: 'c2', board_pos: 1024 }),
        T('t5', { title: 'Созвон с юристом по договору аренды', assignee_id: 'u2', due_date: '2026-12-13', visibility: 'team', direction_id: 'd3', board_column_id: 'c2', board_pos: 2048 }),
        T('t6', { title: 'Запуск кампании «Новогоднее меню»', project_id: 'p2', status: 'active', assignee_id: 'u1', due_date: '2026-12-14', due_time: '18:00', priority: 'urgent_important',
          timer_started: '2026-12-14T10:35:50+05:00', board_column_id: 'c3', board_pos: 1024 }),
        T('t7', { title: 'Обновить коммерческое предложение', status: 'active', assignee_id: 'u3', due_date: '2026-12-17', priority: 'important', subtasks: sub(5, 2), visibility: 'team', board_column_id: 'c3', board_pos: 2048 }),
        T('t8', { title: 'Макеты сторис ×6', project_id: 'p1', status: 'review', assignee_id: 'u2', due_date: '2026-12-15', board_column_id: 'c4' }),
        T('t9', { title: 'Оплатить аренду офиса', status: 'done', assignee_id: 'u2', visibility: 'team', completed_at: '2026-12-12T10:00:00+05:00', board_column_id: 'c5' }),
        T('t10', { title: 'Отчёт за ноябрь', project_id: 'p3', status: 'done', assignee_id: 'u3', completed_at: '2026-12-13T10:00:00+05:00', board_column_id: 'c5', board_pos: 2048 }),
        T('t11', { title: 'Задача архивного проекта', project_id: 'p4', assignee_id: 'u1', board_pos: 4096 })]
    };
    window.__calls = []; window.__REAL_IO = Object.assign({}, OP_IO); window.__rt = null;
    const db = window.__db, cp = x => JSON.parse(JSON.stringify(x)), colOf = id => db.cols.find(c => c.id === id);
    /* как jsonb: ключи объектов внутри (подзадачи) — по длине, потом по алфавиту, а не в порядке записи */
    const jsonb = p => JSON.parse(JSON.stringify(p, (k, x) => x && typeof x === 'object' && !Array.isArray(x) && k !== '' ? Object.keys(x).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).reduce((o, q) => (o[q] = x[q], o), {}) : x));
    /* строка задачи — только колонки выборки доски (OP_TASK_COLS), как отдала бы база */
    const COLS = OP_TASK_COLS.replace(/\([^)]*\)/g, '').split(',').map(x => x.trim()).filter(Boolean);
    const rowOf = t => { const o = {}; COLS.forEach(k => { if (k in t) o[k] = t[k]; }); return cp(o); };
    let dirN = 0;
    const dirGate = async () => { dirN++; const w = window.__dirWait; if (w && dirN === 1) await w;
      if (window.__dirFail) throw new Error(window.__dirFail); if (window.__dirFailAt === dirN) throw new Error('Failed to fetch'); };
    window.__dirReset = () => { dirN = 0; };
    const dirUq = d => { if (!d.archived_at && db.dirs.some(x => x.id !== d.id && !x.archived_at && String(x.name).toLowerCase() === String(d.name).toLowerCase()))
      throw new Error('duplicate key value violates unique constraint "planner_directions_name_uq"'); };
    Object.assign(OP_IO, {
      async load() { __calls.push(['load']); if (window.__loadFail) throw new Error('Failed to fetch'); return Object.assign(cp({ cols: db.cols, dirs: db.dirs, team: db.team, day: db.day }), { tasks: db.tasks.map(rowOf) }); },
      async loadTasks() { __calls.push(['loadTasks']); if (window.__loadFail) throw new Error('Failed to fetch'); return db.tasks.map(rowOf); },
      async addAgency(row) { __calls.push(['addAgency', row]); const t = T('n' + db.tasks.length, Object.assign({}, row, { visibility: row.visibility || 'participants' }));
        if (row.board_column_id) t.status = colOf(row.board_column_id).status; db.tasks.push(t); return rowOf(t); },
      async updAgency(id, patch) { __calls.push(['updAgency', id, patch]); if (window.__ioWait) await window.__ioWait; if (window.__ioFail) throw new Error('Failed to fetch'); const t = db.tasks.find(x => x.id === id), had = t.timer_started, hadPlan = t.timer_plan_sec || null; Object.assign(t, jsonb(patch));
        if (patch.board_column_id) { const was = t.status; t.status = colOf(patch.board_column_id).status;
          if (t.status === 'done' && was !== 'done') t.completed_at = new Date(OP.nowOverride).toISOString(); else if (t.status !== 'done') t.completed_at = null; }   /* как trg_task_completed */
        /* как project_tasks_time: таймер — только «В работе», запускает ответственный (timer_by), идущий не перезапускается */
        const me = String(opMe().id || ''), asg = t.assignee_id === me || (t.assignees || []).map(String).indexOf(me) >= 0;
        if (t.status !== 'active') t.timer_started = null;
        if (t.timer_started && had) { t.timer_started = had; t.timer_plan_sec = hadPlan; }
        else if (t.timer_started && !asg) t.timer_started = null;
        else if (t.timer_started) t.timer_by = me;
        if (!t.timer_started) { t.timer_by = null; t.timer_plan_sec = null; }
        return rowOf(t); },
      async place(id, col, pos) { __calls.push(['place', id, col, pos]); if (window.__placeWait) await window.__placeWait; if (window.__placeFail) throw new Error('planner_place_forbidden');
        const t = db.tasks.find(x => x.id === id); t.board_column_id = col; t.board_pos = pos; return { id, board_column_id: col, board_pos: pos }; },
      async dirs() { __calls.push(['dirs']); return cp(db.dirs); },
      /* как база: название уникально (без учёта регистра) среди действующих, действующих — не больше 50;
         __dirWait — промис: первая запись ждёт его; __dirFailAt — номер записи (с 1), на которой база откажет */
      async dirAdd(p) { __calls.push(['dirAdd', p]); await dirGate(); const d = Object.assign({ id: 'd' + (db.dirs.length + 1), archived_at: null }, p);
        dirUq(d); if (db.dirs.filter(x => !x.archived_at).length >= 50) throw new Error('planner_too_many_directions'); db.dirs.push(d); return cp(d); },
      async dirUpd(id, p) { __calls.push(['dirUpd', id, p]); await dirGate(); const d = db.dirs.find(x => x.id === id); const n = Object.assign({}, d, p); dirUq(n); Object.assign(d, p); return cp(d); },
      async moveProject(t, status) { __calls.push(['moveProject', t.id, status]); if (window.__ioWait) await window.__ioWait; const x = db.tasks.find(y => y.id === t.id); x.status = status;
        if (status === 'active' && !t.timer_started) { t.timer_started = x.timer_started = new Date(OP.nowOverride).toISOString(); }   /* как tTaskMove: таймер пишется в переданную задачу */
        x.board_column_id = db.cols.find(c => c.status === status).id; },
      async dayAdd(taskId, day, pos) { __calls.push(['dayAdd', taskId, day]); const d = { task_id: taskId, day, pos };   /* ключ (user_id, task_id) — upsert */
        db.day = db.day.filter(x => x.task_id !== taskId); db.day.push(d); return d; },
      async dayDel(taskId) { __calls.push(['dayDel', taskId]); db.day = db.day.filter(d => d.task_id !== taskId); },
      async colAdd(row) { __calls.push(['colAdd', row]); const c = C('c' + (db.cols.length + 1), row.name, row.status, row.idx); db.cols.push(c); return c; },
      async colUpd(id, patch) { __calls.push(['colUpd', id, patch]); Object.assign(colOf(id), patch); return colOf(id); },
      async colDel(id) { __calls.push(['colDel', id]); db.cols = db.cols.filter(c => c.id !== id); },
      watch(fn) { window.__rt = fn; return 'ch'; }, unwatch() {}
    });
    /* проекты, где можно ставить задачи (как отдаёт agActiveProjects), и этапы DeTroyd Smart: «Контент · январь» идёт, «Бриф» сдан */
    db.projects = [{ id: 'p1', name: 'DeTroyd Smart', lead_id: 'u3', leads: [] }, { id: 'p2', name: 'DeTroyd System', lead_id: null, leads: [] }, { id: 'p3', name: 'DTR SYSTEM', lead_id: null, leads: ['u2'] }];
    db.stages = [{ id: 's1', project_id: 'p1', name: 'Контент · январь', status: 'active', idx: 1 }, { id: 's0', project_id: 'p1', name: 'Бриф', status: 'done', idx: 0 }];
    Object.assign(OP_IO, {
      projects() { return cp(db.projects || []); },
      async stages(pid) { __calls.push(['stages', pid]); return cp((db.stages || []).filter(x => x.project_id === pid)); },
      async addProject(payload) { __calls.push(['addProject', payload]); if (window.__addProjectFail) throw new Error(window.__addProjectFail);
        const st = payload.status || 'wait', t = T('n' + db.tasks.length, Object.assign({}, payload, { board_column_id: db.cols.find(c => c.status === st).id, board_pos: 9000 })); db.tasks.push(t); return cp(t); },
      async delAgency(id) { __calls.push(['delAgency', id]); db.tasks = db.tasks.filter(x => x.id !== id); },
      /* planner_review_drop: права — как у решения (проверяющий, владелец, директор); решение, статус колонки и место — разом */
      async reviewDrop(id, col, pos) { __calls.push(['reviewDrop', id, col, pos]);
        if (window.__rdMissing) { const e = new Error('Could not find the function public.planner_review_drop(p_column, p_pos, p_task) in the schema cache'); e.code = 'PGRST202'; throw e; }
        const t = db.tasks.find(x => x.id === id), me = window.__me, c = colOf(col);
        if (!(me.role === 'agency_owner' || me.is_director || t.review_by === me.id)) return { ok: false, reason: 'forbidden' };
        t.status = c.status; t.board_column_id = c.id; t.board_pos = pos == null ? 9000 : pos; t.review_by = null; t.review_kind = null;
        return { ok: true, verdict: c.status === 'done' ? 'approve' : 'changes', status: c.status, board_column_id: c.id, board_pos: t.board_pos }; },
      async decide(id, verdict, comment) { __calls.push(['decide', id, verdict, comment]); const t = db.tasks.find(x => x.id === id);
        if (window.__decideNo) return { ok: false, reason: window.__decideNo };
        t.status = verdict === 'approve' ? 'done' : 'active'; t.board_column_id = db.cols.find(c => c.status === t.status).id; t.review_by = null; return { ok: true, status: t.status }; },
      async projPatch(id, patch) { __calls.push(['projPatch', id, patch]); const t = db.tasks.find(x => x.id === id); Object.assign(t, jsonb(patch)); if (!t.timer_started) t.timer_plan_sec = null; },
      logWork(o) { __calls.push(['logWork', o]); },
      async taskTime(id) { __calls.push(['taskTime', id]); const t = db.tasks.find(x => x.id === id); return cp({ id, status: t.status, time_spent: t.time_spent || 0, timer_started: t.timer_started || null, timer_plan_sec: t.timer_plan_sec || null }); },
      async stopIf(t, started) { __calls.push(['stopIf', t.id, started]); const x = db.tasks.find(y => y.id === t.id);
        if (window.__stopFail) throw new Error('Failed to fetch');
        if (!x.timer_started || new Date(x.timer_started).getTime() !== new Date(started).getTime()) return null;
        x.timer_started = null; x.timer_plan_sec = null; x.timer_by = null; return rowOf(x); },
      async dayPutMany(rows) { __calls.push(['dayPutMany', rows.map(r => [r.task_id, r.pos])]); rows.forEach(r => { db.day = db.day.filter(x => x.task_id !== r.task_id); db.day.push(Object.assign({}, r)); }); return rows; },
      async projReload(pid) { __calls.push(['projReload', pid]); },
      async mineWeek(uid, from) { __calls.push(['mineWeek', uid, from]); if (window.__mineFail) throw new Error('Failed to fetch');
        return cp((window.__mine || db.tasks).filter(t => (t.assignee_id === uid || (t.assignees || []).indexOf(uid) >= 0) && (t.status !== 'done' || (t.completed_at && new Date(t.completed_at) >= new Date(from))))); },
      async lastFrom(id) { __calls.push(['lastFrom', id]); return (window.__moves || {})[id] || null; },
      async tgState() { __calls.push(['tgState']); return cp(window.__tg || { linked: true, on: false }); },
      async tgSet(on) { __calls.push(['tgSet', on]); window.__tg = { linked: true, on: !!on }; return cp(window.__tg); },
      async upload(f) { __calls.push(['upload', f.name]); return { type: 'file', path: 'AG/1_' + f.name, name: f.name, size: f.size, mime: f.type }; },
      async fileUrl(path) { __calls.push(['fileUrl', path]); return 'https://signed.example/' + path; },
      /* журнал переносов (window.__mvRows) и сколько сделанных спрятано порогом колонки — в __calls не пишем: их зовёт каждая загрузка */
      async moves(ids) { (window.__mvCalls = window.__mvCalls || []).push(ids.slice().sort()); return cp((window.__mvRows || []).filter(r => ids.indexOf(r.task_id) >= 0)); },
      async doneOld(col, before) { return db.tasks.filter(t => t.board_column_id === col && t.status === 'done' && !(t.completed_at && new Date(t.completed_at) >= new Date(before))
        && !(t.project_id && ['done', 'archived', 'closed'].indexOf((P[t.project_id] || {}).status) >= 0)).length; },
      async notify(pid, ev, data) { __calls.push(['notify', pid, ev, data]); return (window.__tgOff || []).indexOf(pid) >= 0 ? { ok: false, skipped: 'сотрудник не подключил Telegram' } : { ok: true }; }
    });
    agNav('planner');
}
module.exports = { NOW, OP_FAKE };
