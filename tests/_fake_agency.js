/* Агентство в памяти для замеров и аудитов всего кабинета (tests/perf, tests/theme).
   setup(N) выполняется в странице (page.evaluate): подменяет клиент Supabase таблицами
   в памяти и открывает кабинет владельца. N — размер: { projects, tasks, ops }. */
/* Большое агентство: 40 проектов, 20 человек, ~4000 задач, 3000 операций. */
const setup = (N) => {
  window.toast = () => {}; window.LIVE = false;
  window.tMe = () => ({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } });
  window.ME = window.tMe(); window.agIsOwner = () => true;
  const D = n => new Date(Date.now() - n * 86400000).toISOString();
  const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const names = ['Нур-Ислам', 'Мираншах', 'Стажёр'];
  const comp = ['DeTroyd Smart', 'DeTroyd System', 'DTR SYSTEM'];
  const T = { projects: [], profiles: [], stage_templates: [], project_stages: [], project_tasks: [], stage_history: [], task_history: [],
    project_members: [], project_contracts: [], project_cycles: [], fin_accounts: [{ id: 'a1', name: 'Касса', sort: 1 }, { id: 'a2', name: 'Банк', sort: 2 }],
    fin_ops: [], fin_plans: [{ id: 'pl1', day_of_month: 5, amount: 300000 }], fin_owners: [{ id: 'w1', name: 'Нур-Ислам', sort: 1 }],
    fin_settings: [{ id: 1, currency: 'UZS' }], fin_months: [], fin_snapshots: [], project_services: [],
    tariffs: [{ id: 'tr1', key: 'pro', name: 'Pro', price: 990000, per: 'мес', sort: 1, popular: true, limits: {}, features: [[1, 'Всё']] }],
    tariff_templates: [], project_tags: [], tools: [], kb_materials: [], task_approvals: [], time_logs: [], bookings: [], booking_members: [] };
  for (let m = 0; m < 20; m++) T.profiles.push({ id: 'm' + m, role: 'member', full_name: names[m % 3] + ' ' + (m + 1), agency_id: 'AG', created_at: D(200 - m), permissions: {} });
  const st = ['done', 'active', 'wait'], ts = ['done', 'active', 'wait', 'review'];
  let sid = 0, tid = 0;
  for (let p = 0; p < N.projects; p++) {
    const pid = 'p' + p;
    T.projects.push({ id: pid, name: comp[p % 3] + ' ' + (p + 1), status: 'active', agency_id: 'AG', created_at: D(300 - p), closed_at: null, mrr: 5000000 + p * 1000, cost: 1000000, service: 'SMM', category: 'Ритейл', tariff: 'pro' });
    T.project_services.push({ project_id: pid, service: 'SMM', tariff: 'pro', mrr: 5000000, cost: 1000000, status: 'active' });
    T.project_contracts.push({ project_id: pid, start_date: day(-100), end_date: day(200) });
    for (let k = 0; k < 4; k++) T.project_members.push({ project_id: pid, member_id: 'm' + ((p + k) % 20) });
    for (let s = 0; s < 10; s++) {
      const id = 's' + (sid++);
      T.project_stages.push({ id, project_id: pid, name: 'Этап ' + (s + 1), status: st[s % 3], due_date: day(s * 3 - 10), due_time: null, completed_at: s % 3 === 0 ? D(5) : null });
      for (let t = 0; t < N.tasks; t++) {
        const x = tid++, status = ts[x % 4];
        T.project_tasks.push({ id: 't' + x, project_id: pid, stage_id: id, title: 'Задача ' + x, status, due_date: day((x % 40) - 20), due_time: null, assignee_id: 'm' + (x % 20), assignees: ['m' + (x % 20)], time_spent: (x % 7) * 900, timer_started: null, completed_at: status === 'done' ? D(x % 30) : null, created_at: D(40 + x % 30), difficulty: 1 + x % 3, priority: x % 3, review_by: null, review_kind: null });
        if (x % 2 === 0) T.task_history.push({ task_id: 't' + x, project_id: pid, task_title: 'Задача ' + x, changed_by: 'm' + (x % 20), old_status: 'active', new_status: status, created_at: D(x % 60) });
      }
    }
  }
  for (let i = 0; i < N.ops; i++) { const inc = i % 5 !== 0;
    T.fin_ops.push({ id: 'o' + i, account_id: i % 2 ? 'a1' : 'a2', kind: inc ? 'income' : 'expense', category: inc ? 'Оплата проекта' : 'Зарплата', amount: (inc ? 1 : -1) * (100000 + i), op_date: day(-(i % 365)), project_id: 'p' + (i % N.projects), note: '', created_at: D(i % 365) }); }
  for (let i = 0; i < 300; i++) { T.bookings.push({ id: 'b' + i, agency_id: 'AG', project_id: 'p' + (i % N.projects), title: 'Съёмка ' + i, kind: 'shoot', status: 'planned', starts_at: D(30 - i % 60), ends_at: D(30 - i % 60), all_day: false, created_by: 'u1', created_at: D(2) });
    T.booking_members.push({ booking_id: 'b' + i, member_id: 'm' + (i % 20), role: 'operator' }); }
  window.__T = T;
  const chain = (t) => {
    let a = 0, b = Infinity, one = false;
    const q = {};
    q.select = () => q;
    ['order', 'eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'is', 'or', 'filter', 'match', 'contains', 'not', 'ilike', 'like', 'overlaps', 'textSearch'].forEach(k => { q[k] = () => q; });
    q.range = (x, y) => { a = x; b = y; return q; };
    q.limit = (n) => { b = a + n - 1; return q; };
    q.single = q.maybeSingle = () => { one = true; return q; };
    q.insert = q.update = q.upsert = q.delete = () => q;
    q.then = (res, rej) => Promise.resolve().then(() => {
      let rows = (T[t] || []).slice(a, b === Infinity ? undefined : b + 1).map(x => Object.assign({}, x));
      return { data: one ? (rows[0] || null) : rows, error: null, count: rows.length };
    }).then(res, rej);
    return q;
  };
  window.SB.from = (t) => chain(t);
  window.SB.rpc = () => Promise.resolve({ data: null, error: null });
  window.SB.channel = () => { const c = { on: () => c, subscribe: () => c, unsubscribe: () => {} }; return c; };
  window.SB.removeChannel = () => {};
  PROJECTS.length = 0; TEAM.length = 0;
  document.querySelectorAll('.app').forEach(x => x.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
};

module.exports = { setup };
