/* Подменная база сводок Нусайбы для проб: отвечает как миграция 20261228090000_kitten_briefs, но без настоящих правил (их проверяет
   tests/db/test_task_kitten_briefs.sql). Вызывать в странице: KN_FAKE({ mgr, linked, off, runs }). Записывает вызовы в __kn. */
function KN_FAKE(o) {
  const B = (id, x) => Object.assign({ id, kind: 'plan', days: [1, 2, 3, 4, 5], at: '09:00', who: 'me', people: [], show: ['over', 'today', 'prio'], cab: true, tg: false, on: true, next: '2026-12-15T04:00:00Z' }, x);
  const PLAN = { kind: 'plan', day: '2026-12-14', who: 'me', n: 4, sec: [
    { k: 'over', n: 1, items: [{ id: 't5', t: 'Созвон с юристом по аренде', d: '2026-12-13' }] },
    { k: 'urgent_important', n: 1, items: [{ id: 't4', t: 'Съёмка рилс, 3 ролика', d: '2026-12-14', tm: '15:00', p: 'DeTroyd Smart', df: 'hard' }] },
    { k: 'neither', n: 1, items: [{ id: 't6', t: 'Сверить акт с банком', d: '2026-12-14' }] },
    { k: 'soon', n: 1, items: [{ id: 't1', t: 'Макеты сторис <b>', d: '2026-12-16', p: 'DeTroyd System' }] }] };
  const LOAD = { kind: 'load', day: '2026-12-14', who: 'team', n: 9, people: [{ id: 'u2', nm: 'Мираншах', n: 4, over: 1, today: 2, hard: 2, mid: 1, easy: 1, none: 0 }, { id: 'u1', nm: 'Нур-Ислам', n: 3, over: 0, today: 1, hard: 1, mid: 0, easy: 1, none: 1 }, { id: 'u3', nm: 'Стажёр', n: 2, over: 0, today: 0, hard: 0, mid: 0, easy: 2, none: 0 }, { id: 'u4', nm: 'Режиссёр', n: 0, over: 0, today: 0, hard: 0, mid: 0, easy: 0, none: 0 }] };
  const BUSY = { kind: 'busy', day: '2026-12-14', who: 'team', n: 9, people: [{ id: 'u2', nm: 'Мираншах', n: 4, over: 1, today: 2, now: [{ id: 't4', t: 'Съёмка рилс, 3 ролика', p: 'DeTroyd Smart', run: true }] }, { id: 'u1', nm: 'Нур-Ислам', n: 3, over: 0, today: 1, now: [] }, { id: 'u4', nm: 'Режиссёр', n: 0, over: 0, today: 0, now: [] }] };
  const S = window.__KS = { list: [B('b1', { tg: !!o.linked })].concat(o.mgr ? [B('b2', { kind: 'load', who: 'team', days: [1], at: '09:30' })] : []), runs: o.runs || [], n: 2 }; window.__kn = []; const old = SB.rpc;
  const cp = x => JSON.parse(JSON.stringify(x)), home = x => ({ data: cp(Object.assign({ mgr: !!o.mgr, tg: { linked: !!o.linked, on: !!o.linked && !o.off, tail: '111' }, list: S.list, runs: S.runs, staff: o.mgr ? LOAD.people.map(p => ({ id: p.id, nm: p.nm })) : null }, x)), error: null }), no = m => ({ data: null, error: { message: m } });
  const data = p => p.kind === 'load' ? LOAD : p.kind === 'busy' ? BUSY : Object.assign({}, PLAN, { who: p.who, sec: PLAN.sec.filter(s => s.k === 'over' ? p.show.includes('over') : p.show.includes('today')) });
  SB.rpc = async (f, a) => { if (!/^kitten_brief/.test(f)) return old.call(SB, f, a); __kn.push([f, cp(a || {})]); if (o.slow) await new Promise(r => setTimeout(r, o.slow)); if (S.fail) return no('function public.' + f + ' does not exist');
    if (f === 'kitten_briefs_home') return home(); if (f === 'kitten_brief_seen') { S.runs.forEach(r => { if (a.p_ids.includes(r.id)) r.seen = true; }); return { data: null, error: null }; }
    if (f === 'kitten_brief_del') { S.list = S.list.filter(b => b.id !== a.p_id); return home(); }
    const p = a.p; if (!p.days.length) return no('brief_days'); if (!p.cab && !p.tg) return no('brief_where');
    if (f === 'kitten_brief_try') { const d = p.kind === 'plan' && !p.show.includes('over') && !p.show.includes('today') ? null : data(p); if (!a.p_send || !d) return { data: { data: cp(d) }, error: null }; S.runs.unshift({ id: 'r' + ++S.n, brief: null, at: new Date().toISOString(), seen: true, data: d }); return home({ data: d, sent_tg: p.tg }); }
    if (a.p_id) S.list = S.list.map(b => b.id === a.p_id ? Object.assign({}, b, p, { id: b.id }) : b); else S.list.push(Object.assign({}, p, { id: 'b' + ++S.n, next: '2026-12-15T04:00:00Z' })); return home({ id: a.p_id || 'b' + S.n }); };
}
module.exports = { KN_FAKE };
