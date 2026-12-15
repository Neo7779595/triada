/* Данные «Статистики» для проб: 13 задач и 6 отрезков времени вокруг понедельника 14.12.2026 (op_fake.js).
   Что из них считается и почему — посчитано на бумаге в шапках probe_opstats.js и probe_opperson.js.
   Выполняется в странице: page.evaluate(STATS_DATA) кладёт window.__st и подменяет OP_IO.statsLoad. */
const STATS_DATA = () => {
  const T = (id, o) => Object.assign({ id, title: id, status: 'done', project_id: null, assignee_id: null, assignees: [], due_date: null, due_time: null, completed_at: null, created_at: null, direction_id: null, projects: null }, o);
  const P1 = { project_id: 'p1', projects: { name: 'DeTroyd Smart' } }, P2 = { project_id: 'p2', projects: { name: 'DeTroyd System' } };
  window.__st = { tasks: [
    T('s1', Object.assign({ assignee_id: 'u2', due_date: '2026-12-14', completed_at: '2026-12-14T10:00:00+05:00', created_at: '2026-12-10T10:00:00+05:00' }, P1)),
    T('s2', Object.assign({ assignee_id: 'u2', due_date: '2026-12-11', completed_at: '2026-12-12T20:00:00+05:00', created_at: '2026-12-09T08:00:00+05:00' }, P1)),
    T('s3', { assignee_id: 'u1', direction_id: 'd1', due_date: '2026-12-13', due_time: '10:00', completed_at: '2026-12-13T09:00:00+05:00', created_at: '2026-12-12T09:00:00+05:00' }),
    T('s4', { assignee_id: 'u1', assignees: ['u1', 'u3'], direction_id: 'd2', completed_at: '2026-12-11T18:00:00+05:00', created_at: '2026-12-11T08:00:00+05:00' }),
    T('s5', Object.assign({ assignee_id: 'u3', due_date: '2026-12-04', completed_at: '2026-12-05T12:00:00+05:00', created_at: '2026-12-01T12:00:00+05:00' }, P2)),
    T('s6', Object.assign({ assignee_id: 'u3', due_date: '2026-12-03', completed_at: '2026-12-03T12:00:00+05:00', created_at: '2026-12-02T12:00:00+05:00' }, P2)),
    T('s7', { status: 'active', assignee_id: 'u2', due_date: '2026-12-10', created_at: '2026-12-09T12:00:00+05:00' }),
    T('s8', Object.assign({ status: 'wait', assignee_id: 'u1', due_date: '2026-12-20', created_at: '2026-12-13T12:00:00+05:00' }, P1)),
    T('s9', { status: 'wait', assignee_id: 'u3', due_date: '2026-12-12', created_at: '2026-11-20T12:00:00+05:00' }),
    T('s10', Object.assign({ assignee_id: 'u1', completed_at: '2026-12-07T23:00:00+05:00', created_at: '2026-12-07T10:00:00+05:00' }, P1)),
    T('s11', { assignee_id: 'u3', direction_id: 'd2', due_date: '2026-12-13', due_time: '10:00', completed_at: '2026-12-13T10:00:30+05:00', created_at: '2026-12-12T10:00:00+05:00' }),
    T('s12', { status: 'wait', project_id: 'p4', projects: { name: 'DTR SYSTEM', status: 'archived' }, assignee_id: 'u2', due_date: '2026-12-01', created_at: '2026-11-01T12:00:00+05:00' }),
    T('s13', Object.assign({ completed_at: '2026-12-14T08:00:00+05:00', created_at: '2026-12-13T12:00:00+05:00' }, P1))
  ], logs: [
    { id: 'l1', project_id: 'p1', task_id: 's1', member_id: 'u2', seconds: 3600, started_at: '2026-12-12T10:00:00+05:00', kind: 'work' },
    { id: 'l2', project_id: 'p1', task_id: 's2', member_id: 'u2', seconds: 1800, started_at: '2026-12-14T09:00:00+05:00', kind: 'work' },
    { id: 'l3', project_id: null, task_id: 's3', member_id: 'u1', seconds: 5400, started_at: '2026-12-13T07:00:00+05:00', kind: 'work' },
    { id: 'l4', project_id: null, task_id: 's4', member_id: 'u3', seconds: 1800, started_at: '2026-12-11T10:00:00+05:00', kind: 'work' },
    { id: 'l5', project_id: 'p2', task_id: 's5', member_id: 'u3', seconds: 7200, started_at: '2026-12-05T10:00:00+05:00', kind: 'work' },
    { id: 'l6', project_id: null, task_id: 's3', member_id: 'u1', seconds: 600, started_at: '2026-12-13T08:00:00+05:00', kind: 'break' }
  ] };
  OP_IO.statsLoad = async (from, since, mine) => { __calls.push(['statsLoad', from, since, mine]); const c = JSON.parse(JSON.stringify(window.__st));
    if (from) c.tasks = c.tasks.filter(t => t.status !== 'done' || new Date(t.completed_at) >= new Date(from) || new Date(t.created_at) >= new Date(from));
    if (since) c.logs = c.logs.filter(l => new Date(l.started_at) >= new Date(since)); if (mine) c.logs = c.logs.filter(l => l.member_id === mine); return c; };
};

module.exports = { STATS_DATA };
