/* Демо-кабинет: база в памяти вкладки вместо сервера.

   Подключается только на /?demo (ранний скрипт в index.html), до кода кабинета. Подменяет три двери наружу:
   fetch, WebSocket и хранилища браузера. Запросы к Supabase разбирает сам и отвечает из window.DEMO_DB (demo/data.js);
   остальные адреса не пускает — их же режет правило connect-src в ранней вставке. Перезагрузка страницы собирает
   данные заново, поэтому каждый посетитель открывает нетронутый кабинет. */
(function () {
  'use strict';
  if (!window.DEMO) return;
  const realFetch = window.fetch.bind(window), clone = v => v === undefined ? null : JSON.parse(JSON.stringify(v));
  const DB = window.DEMO_DB, ME_ID = window.DEMO_ME, AG = window.DEMO_AG;
  const T = n => DB[n] || (DB[n] = []);
  const now = () => new Date().toISOString();
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
  let seq = 1e6;

  /* ── что база заполняет сама ── */
  const ARR = ['subtasks', 'attachments', 'assignees', 'leads', 'contacts', 'cl_hidden', 'links'], NUMID = /^(project_events|telegram_schedules|telegram_team_groups|stage_templates|fin_snapshots|planner_board_moves|kpi_snapshots)$/;
  const NOID = /^(content_plans|project_briefs|booking_members|planner_day_items|fin_settings|report_sources|agency_snapshots|platform_snapshots)$/;
  const FILL = {
    project_tasks: () => ({ stage_id: null, project_id: null, status: 'wait', assignee_id: null, due_date: null, due_time: null, idx: 0, time_spent: 0, timer_started: null, review_spent: 0, review_started: null, completed_at: null,
      difficulty: null, priority: null, created_by: ME_ID, review_by: null, review_kind: null, description: null, agency_id: AG, visibility: 'team', direction_id: null, board_column_id: null, board_pos: null, recur: null, timer_by: null, timer_plan_sec: null, type_id: null, qty: 1, type_auto: true }),
    project_stages: () => ({ status: 'wait', due_date: null, due_time: null, note: null, link: null, completed_at: null, assignee_id: null }),
    projects: () => ({ status: 'active', health: 'good', pct: 0, stages_done: 0, stages_total: 0, mrr: 0, cost: 0, finance: {}, tg_settings: {}, client_views: {}, ui_tabs: null, kanban: null, dossier: {} }),
    bookings: () => ({ status: 'planned', all_day: false, created_by: ME_ID }), content_shares: () => ({ shared_at: now(), shared_by: ME_ID }), reports: () => ({ published_at: now() }),
    fin_ops: () => ({ currency: 'UZS', voided_at: null, created_by: ME_ID }), staff_messages: () => ({ from_id: ME_ID, kind: 'msg', place: null, place_closed: false, reply_to: null, via: 'web', tg_state: 'new', read_at: null, ack_at: null }), project_events: () => ({ actor_id: ME_ID }), time_logs: () => ({ logged_at: now() })
  };
  function fill(t, r) {
    const o = Object.assign({}, (FILL[t] || (() => ({})))(), r), c = now();
    if (o.id == null && !NOID.test(t)) o.id = NUMID.test(t) ? ++seq : uuid();
    if (o.created_at == null) o.created_at = c;
    if (o.updated_at == null) o.updated_at = c;
    if (o.agency_id == null) o.agency_id = AG; if (t === 'kb_lesson_hits' && o.by_id == null) o.by_id = ME_ID;
    if (t === 'project_tasks' || t === 'project_stages' || t === 'projects') ARR.forEach(k => { if (o[k] == null && (t === 'projects' ? /leads|contacts|cl_hidden/ : /subtasks|attachments|assignees/).test(k)) o[k] = []; });
    return o;
  }
  /* прогресс проекта база считает по этапам */
  /* итог проекта база собирает сама: при завершении и при продлении, одна строка на период */
  function sumUp(pid, no, kind, a, b, snap, at) {
    const p = T('projects').find(x => x.id === pid); if (!p) return; const L = T('kb_summaries'), old = L.find(x => x.project_id === pid && x.cycle_no === no), dy = v => new Date(Date.parse(v) + 5 * 36e5).toISOString().slice(0, 10), day = dy(at);
    const prev = T('project_cycles').filter(c => c.project_id === pid && c.cycle_no < no).map(c => c.archived_at).sort().pop() || '', st = T('project_stages').filter(s => s.project_id === pid).map(s => ({ n: s.name, due: s.due_date, done: s.status === 'done' && s.completed_at ? dy(s.completed_at) : null, st: s.status }));
    const tk = snap ? snap.tasks || [] : T('project_tasks').filter(x => x.project_id === pid && (x.status !== 'done' || !(x.completed_at <= prev))), why = {}; T('kb_delays').filter(d => d.project_id === pid && d.created_at > prev).forEach(d => { why[d.why] = (why[d.why] || 0) + 1; });
    const names = T('project_members').filter(m => m.project_id === pid).map(m => (T('profiles').find(x => x.id === m.member_id) || {}).full_name).filter(Boolean), inP = v => v > prev && v <= at;
    const f = { name: p.name, service: p.service || '', sphere: p.category || '', services: T('project_services').filter(s => s.project_id === pid).map(s => s.service), stages: st, late: st.filter(s => s.due && (s.st !== 'done' || s.done) && (!prev || s.due >= dy(prev)) && (s.done || (old && old.kind === 'close' ? old.closed_on : day)) > s.due).length, tasks: tk.length, tasks_done: tk.filter(x => x.status === 'done').length,
      hours: Math.round(tk.reduce((q, x) => q + (x.moved ? 0 : x.time_spent || 0), 0) / 360) / 10, reports: T('reports').filter(r => r.project_id === pid && inP(r.published_at)).length + T('project_table_reports').filter(r => r.project_id === pid && inP(r.published_at)).length, dated: true, team: names, why };
    const row = old || { id: uuid(), agency_id: AG, project_id: pid, cycle_no: no, note: '', note_by: null, note_at: null, created_at: at, closed_on: day }; Object.assign(row, { kind, period_start: a || null, period_end: b || null, facts: f }); if (!old) L.push(row);
    const sv = T('project_services').filter(s => s.project_id === pid && (s.status || 'active') === 'active'), M = T('kb_summary_money'), m = M.find(x => x.summary_id === row.id) || M[M.push({ summary_id: row.id }) - 1]; m.mrr = sv.reduce((q, s) => q + s.mrr, 0) || p.mrr || 0; m.cost = sv.reduce((q, s) => q + s.cost, 0) || p.cost || 0;
  }
  window.DEMO_SUM = sumUp;
  function after(t, rows, was) {
    if (t === 'projects') rows.forEach((r, i) => { const o = was && was[i]; if (o && o.status !== 'done' && r.status === 'done') { const c = T('project_contracts').find(x => x.project_id === r.id) || {}; sumUp(r.id, Math.max(0, ...T('project_cycles').filter(x => x.project_id === r.id).map(x => x.cycle_no)) + 1, 'close', c.start_date, c.end_date, null, now()); } });
    if (t === 'project_cycles') rows.forEach((r, i) => { if (was && !was[i]) sumUp(r.project_id, r.cycle_no, 'cycle', r.period_start, r.period_end, r.snapshot, r.archived_at || now()); });
    if (t === 'project_tasks') rows.forEach((r, i) => { const o = was && was[i];
      if (r.project_id) { r.visibility = null; r.direction_id = null; if (!r.due_date || !(T('projects').find(p => p.id === r.project_id) || {}).own) r.recur = null; }   // как в базе: замок и направление — только у дел агентства, повтор — ещё и у нашего проекта
      /* колонка доски и статус ходят вместе, как в базе */
      const cs = T('planner_board_columns'), c = cs.find(x => x.id === r.board_column_id), moved = !o || o.board_column_id !== r.board_column_id;
      if (c && moved && o && o.status === r.status) r.status = c.status; else if (!c || c.status !== r.status) { const f = cs.slice().sort((x, y) => x.idx - y.idx).find(x => x.status === r.status); if (f) r.board_column_id = f.id; }
      /* срок поставили на сегодня — из Inbox в «Сегодня», как project_tasks_today */
      const at = cs.find(x => x.id === r.board_column_id), td = cs.find(x => x.sys === 'today');
      if (at && td && at.sys === 'inbox' && r.due_date === new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10) && (!o || o.due_date !== r.due_date)) r.board_column_id = td.id;
      if (!o || o.status === r.status) return;
      r.completed_at = r.status === 'done' ? (r.completed_at || now()) : null;
      T('task_history').push({ id: uuid(), task_id: r.id, project_id: r.project_id, task_title: r.title, old_status: o.status, new_status: r.status, changed_by: ME_ID, created_at: now() });
      if (r.project_id) T('project_events').push({ id: ++seq, project_id: r.project_id, actor_id: ME_ID, entity: 'task', entity_id: r.id, action: 'status', title: r.title, details: { from: o.status, to: r.status }, created_at: now() }); });
    if (t === 'project_stages') { rows.forEach((r, i) => { const o = was && was[i]; if (o && o.status !== r.status) { r.completed_at = r.status === 'done' ? now() : null;
        T('stage_history').push({ id: uuid(), stage_id: r.id, project_id: r.project_id, stage_name: r.name, old_status: o.status, new_status: r.status, changed_by: ME_ID, created_at: now() }); } });
      new Set(rows.map(r => r.project_id)).forEach(pid => { const s = T('project_stages').filter(x => x.project_id === pid), p = T('projects').find(x => x.id === pid); if (!p) return;
        p.stages_total = s.length; p.stages_done = s.filter(x => x.status === 'done').length; p.pct = s.length ? Math.round(p.stages_done / s.length * 100) : 0; }); }
  }

  /* ── разбор выборки: select=*,projects!inner(name),project:projects(name) ── */
  function split(s) { const out = []; let d = 0, q = false, cur = ''; for (const c of s) { if (c === '"') q = !q; if (!q && c === '(') d++; if (!q && c === ')') d--; if (c === ',' && !d && !q) { out.push(cur); cur = ''; } else cur += c; } if (cur) out.push(cur); return out; }
  function parseSel(s) { return split((s || '*').replace(/\s+/g, '')).map(x => { const m = /^(?:([\w]+):)?([\w]+)((?:!\w+)*)\((.*)\)$/.exec(x); if (m) return { emb: m[2], as: m[1] || m[2], inner: /!inner/.test(m[3]), sel: parseSel(m[4]) };
    const c = /^(?:(\w+):)?([\w>\-]+)/.exec(x) || []; return x === '*' ? { all: 1 } : { col: c[2] || x, as: c[1] || (c[2] || x).split(/->>?/).pop() }; }); }
  const REL = { projects: 'project_id', profiles: 'member_id', kpi_periods: 'period_id', planner_directions: 'direction_id' }, KID = { team_members: 'team_id', project_stages: 'project_id', project_tasks: 'project_id', booking_members: 'booking_id' };
  function get(r, col) { if (col.indexOf('->') < 0) return r[col]; const p = col.split(/->>?/); let v = r; for (const k of p) v = v == null ? undefined : v[k]; return v; }
  function related(t, r, e) { if (KID[e.emb] && !(REL[e.emb] in r)) return T(e.emb).filter(x => x[KID[e.emb]] === r.id); const k = REL[e.emb]; return T(e.emb).find(x => x.id === r[k]) || null; }
  function shape(t, r, sel) { const o = {}; for (const e of sel) { if (e.all) Object.assign(o, r); else if (e.emb) { const v = related(t, r, e); o[e.as] = Array.isArray(v) ? v.map(x => shape(e.emb, x, e.sel)) : v && shape(e.emb, v, e.sel); } else o[e.as] = get(r, e.col) === undefined ? null : get(r, e.col); } return o; }

  /* ── условия ── */
  const unq = v => v.replace(/^"(.*)"$/s, '$1').replace(/\\"/g, '"');
  const same = (a, b) => a == null ? false : typeof a === 'object' ? JSON.stringify(a) === b : String(a) === b;
  function cmp(a, b) { if (a == null) return NaN; if (typeof a === 'number') return a - Number(b); const da = /^\d{4}-\d\d-\d\d/.test(a) && /^\d{4}-\d\d-\d\d/.test(b);
    if (da && (a.length > 10 || b.length > 10)) return Date.parse(a.length > 10 ? a : a + 'T00:00:00Z') - Date.parse(b.length > 10 ? b.replace(' ', '+') : b + 'T00:00:00Z'); return a < b ? -1 : a > b ? 1 : 0; }
  function has(a, b) { if (Array.isArray(b)) return Array.isArray(a) && b.every(x => a.some(y => has(y, x))); if (b && typeof b === 'object') return !!a && typeof a === 'object' && Object.keys(b).every(k => has(a[k], b[k])); return a === b; }
  function test(v, expr) {
    if (expr.startsWith('not.')) return !test(v, expr.slice(4));
    const i = expr.indexOf('.'), op = expr.slice(0, i), a = expr.slice(i + 1);
    switch (op) {
      case 'eq': return same(v, unq(a)); case 'neq': return v != null && !same(v, unq(a));
      case 'gt': return cmp(v, a) > 0; case 'gte': return cmp(v, a) >= 0; case 'lt': return cmp(v, a) < 0; case 'lte': return cmp(v, a) <= 0;
      case 'is': return a === 'null' ? v == null : a === 'true' ? v === true : a === 'false' ? v === false : v == null;
      case 'in': return split(a.slice(1, -1)).some(x => same(v, unq(x)));
      case 'like': case 'ilike': return new RegExp('^' + a.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '.*') + '$', op === 'ilike' ? 'i' : '').test(v || '');
      case 'cs': { let b; try { b = JSON.parse(a); } catch (_) { b = split(a.slice(1, -1)).map(unq); } return has(v, b); }
      case 'ov': return split(a.slice(1, -1)).some(x => (v || []).map(String).includes(unq(x)));
    }
    console.warn('[демо] неизвестное условие', expr); return true;
  }
  function logic(r, s, any) { const xs = split(s.slice(1, -1)); return xs[any ? 'some' : 'every'](x => { const m = /^(not\.)?(and|or)(\(.*\))$/.exec(x); if (m) { const v = logic(r, m[3], m[2] === 'or'); return m[1] ? !v : v; } const i = x.indexOf('.'); return test(get(r, x.slice(0, i)), x.slice(i + 1)); }); }
  const SKIP = /^(select|order|limit|offset|on_conflict|columns)$/;
  function where(t, q, sel) {
    let rows = T(t);
    for (const [k, v] of q) { if (SKIP.test(k)) continue;
      if (k === 'or' || k === 'and') { rows = rows.filter(r => logic(r, v, k === 'or')); continue; }
      const m = /^(\w+)\.(\w+)$/.exec(k); const e = m && (sel || []).find(x => x.emb && (x.as === m[1] || x.emb === m[1]));
      if (e) { rows = rows.filter(r => { const x = related(t, r, e); return !e.inner || (x && test(get(x, m[2]), v)); }); continue; }
      rows = rows.filter(r => test(get(r, k), v)); }
    (sel || []).forEach(e => { if (e.inner) rows = rows.filter(r => related(t, r, e)); });
    return rows;
  }
  function order(rows, s) { if (!s) return rows; const ks = s.split(',').map(x => x.split('.')); return rows.map((r, i) => [r, i]).sort(([a, i], [b, j]) => { for (const [c, d, n] of ks) { const x = get(a, c), y = get(b, c), desc = d === 'desc'; if (x == null && y == null) continue;
      const nf = n ? n === 'nullsfirst' : desc; if (x == null) return nf ? -1 : 1; if (y == null) return nf ? 1 : -1; const z = typeof x === 'number' && typeof y === 'number' ? x - y : String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0; if (z) return desc ? -z : z; } return i - j; }).map(x => x[0]); }

  /* дело агентства: кто запустил таймер и сколько натикало — пишет база (project_tasks_time) */
  const agTimer = (r, o) => { if (r.timer_started && !o.timer_started) { r.timer_started = now(); r.timer_by = ME_ID; } else if (!r.timer_started && o.timer_started) { r.time_spent = (o.time_spent || 0) + Math.max(0, Math.round((Date.now() - Date.parse(o.timer_started)) / 1000)); r.timer_by = null; } };
  const J = (b, s, h) => new Response(s === 204 ? null : JSON.stringify(b), { status: s || 200, headers: Object.assign({ 'Content-Type': 'application/json' }, h) });
  /* представления */
  function view(t) { if (t === 'client_projects') DB.client_projects = T('projects').map(p => p); }

  function rest(t, m, q, h, body) {
    view(t);
    const sel = parseSel(q.get('select')), prefer = h.get('prefer') || '', one = /pgrst\.object/.test(h.get('accept') || '');
    const give = (rows, status, extra) => { const out = rows.map(r => clone(shape(t, r, sel)));
      if (one) return out.length === 1 ? J(out[0], status, extra) : J({ code: 'PGRST116', details: 'The result contains ' + out.length + ' rows', hint: null, message: 'JSON object requested, multiple (or no) rows returned' }, 406); return J(out, status, extra); };
    if (m === 'GET' || m === 'HEAD') {
      let rows = order(where(t, q, sel), q.get('order')); const n = rows.length, rg = /^(\d+)-(\d+)?$/.exec(h.get('range') || ''); let off = +(q.get('offset') || 0), lim = q.get('limit');
      if (rg) { off = +rg[1]; if (rg[2]) lim = rg[2] - off + 1; }
      rows = rows.slice(off, lim == null ? undefined : off + +lim); const cr = { 'Content-Range': (rows.length ? off + '-' + (off + rows.length - 1) : '*') + '/' + (/count=/.test(prefer) ? n : '*') };
      return m === 'HEAD' ? new Response(null, { status: 200, headers: cr }) : give(rows, 200, cr);
    }
    const back = /return=representation/.test(prefer);
    if (t === 'tools' && body && body.category != null && tlOld.get(tlCat(body.category)) > Date.now() && (m === 'POST' || where(t, q, sel).some(r => tlCat(r.category) !== tlCat(body.category)))) return J({ code: 'P0002', message: 'tools_cat_gone', details: null, hint: null }, 400);
    if (m === 'POST') {
      const list = Array.isArray(body) ? body : [body], up = /resolution=(merge|ignore)-duplicates/.exec(prefer), keys = (q.get('on_conflict') || 'id').split(','), out = [], was = [];
      for (const r of list) { const old = up && T(t).find(x => keys.every(k => r[k] !== undefined && String(x[k]) === String(r[k])));
        if (old) { if (up[1] === 'ignore') continue; was.push(clone(old)); Object.assign(old, clone(r)); if ('updated_at' in old && !r.updated_at) old.updated_at = now(); out.push(old); }
        else { const n = fill(t, clone(r)); if (t === 'project_tasks') typed(n); T(t).push(n); was.push(null); out.push(n); } }
      after(t, out, was); live(t, out.map((r, i) => ({ type: was[i] ? 'UPDATE' : 'INSERT', r, o: was[i] })));
      return back ? give(out, 201) : J(null, 201);
    }
    const rows = where(t, q, sel).slice();
    if (m === 'PATCH') { const was = rows.map(clone); rows.forEach(r => { Object.assign(r, clone(body)); if ('updated_at' in r && !body.updated_at) r.updated_at = now(); if (t === 'project_tasks' && !r.project_id && 'timer_started' in body) agTimer(r, was[rows.indexOf(r)]); }); after(t, rows, was); live(t, rows.map((r, i) => ({ type: 'UPDATE', r, o: was[i] }))); return back ? give(rows, 200) : J(null, 204); }
    if (m === 'DELETE') { DB[t] = T(t).filter(r => !rows.includes(r)); after(t, rows); cascade(t, rows); live(t, rows.map(o => ({ type: 'DELETE', r: {}, o }))); return back ? give(rows, 200) : J(null, 204); }
    return J({ message: 'method' }, 405);
  }
  function cascade(t, rows) { const ids = new Set(rows.map(r => r.id)), kill = (n, k) => { if (DB[n]) DB[n] = DB[n].filter(r => !ids.has(r[k])); };
    if (t === 'projects') Object.keys(DB).forEach(n => n !== 'projects' && n !== 'fin_ops' && DB[n][0] && 'project_id' in DB[n][0] && kill(n, 'project_id')); if (t === 'project_stages') T('project_tasks').forEach(r => { if (ids.has(r.stage_id)) r.stage_id = null; }); if (t === 'bookings') kill('booking_members', 'booking_id'); if (t === 'project_tasks') kill('planner_day_items', 'task_id'); }

  /* ── функции базы ── */
  const task = id => T('project_tasks').find(x => x.id === id), board = () => T('planner_board_columns').slice().sort((a, b) => a.idx - b.idx);
  /* тип и количество по названию — как project_tasks_type в базе */
  const typed = r => { if (r.type_id || r.type_auto === false) return; const s = ' ' + String(r.title || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9']+/g, ' ') + ' '; let b = null; T('task_types').forEach(y => { if (!y.archived_at) (y.words || []).concat(y.name.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9']+/g, ' ')).forEach(w => { if (w.length > 2 && s.includes(' ' + w) && (!b || w.length > b.n)) b = { n: w.length, y }; }); }); if (!b) return; r.type_id = b.y.id; const m = b.y.unit && /(?:^|\s)(\d{1,3})\s+(?:[а-яёa-z-]+\s+)?(ролик|рилс|видео|макет|баннер|сценар)/.exec(r.title.toLowerCase()); if (m && (r.qty || 1) === 1) r.qty = Math.max(1, +m[1]); };
  const patch = (t, p) => { const was = clone(t); Object.assign(t, clone(p)); after('project_tasks', [t], [was]); live('project_tasks', [{ type: 'UPDATE', r: t, o: was }]); return t; };
  /* ═══ «Циклы» в демо ═══ журналы трёх прошлых месяцев и текущего: часы по клиентам и видам работ, возвраты, сроки — как у живого агентства. Незаконченные задачи — настоящие задачи демо */
  const cyFacts = (() => { let F = null; return () => { if (F) return F; const Pj = T('projects').filter(p => !p.own && p.status === 'active'), who = n => (T('profiles').find(p => p.full_name.startsWith(n) && !p.archived_at) || {}).id || null, ty = n => (T('task_types').find(x => x.name === n) || {}).id || null, pm = [who('Навруза'), who('Одина')];
    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, sec = v => Math.round(v), D = 86400, TZ = 18000, nowS = sec(Date.now() / 1000), loc = new Date((nowS + TZ) * 1000), M = k => Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth() + k, 1) / 1000 - TZ;
    const H = { 'Stella Family': [24, 47, 25, 17, 12, 2, 4], BuildPro: [16, 31, 27, 13, 12, 2, 3], 'NUR Academy': [8, 19, 13, 9, 12, 2, 3], MedLife: [10, 22, 14, 13, 14, 2, 4], DentaLux: [8, 20, 11, 7, 12, 1, 3] }, Y = [['Съёмка', 8, 1, ['Мухаммад', 'Усман'], [.5, 2, .3, 0], ['Съёмка на объекте', 'Предметная съёмка', 'Съёмка отзывов']], ['Монтаж', 10, 2, ['Саидбойхон'], [1.5, .5, .5, 1.9], ['Монтаж 2 роликов', 'Черновой монтаж', 'Версии роликов']], ['Дизайн', 5, 2, ['Фатима'], [1, .5, .3, .9], ['2 макета для акции', 'Обложки для роликов', 'Баннеры']], ['Сценарий', 6, 2, ['Лейла'], [.8, .4, .2, .7], ['2 сценария роликов', 'Тексты к постам']], ['Контент-план', 12, 1, ['Марьям', 'Ева'], [1.6, .2, .3, 1.1], ['Темы и рубрики месяца']], ['Публикация', .4, 1, ['Марьям', 'Ева'], [.1, .3, 0, 0], ['Публикации недели', 'Сторис']], ['Отчёт', 4, 1, ['Одина'], [.6, .3, .3, .1], ['Отчёт за месяц']]];
    const out = [], real = T('project_tasks').filter(t => t.status === 'done').map(t => t.id); let n = 0, run = 1, o = 0;
    [-3, -2, -1, 0].forEach(k => { o = 0; const a = M(k), b = Math.min(M(k + 1), nowS), len = (M(k + 1) - a) / D; Pj.forEach((p, pi) => (H[p.name] || [8, 14, 8, 6, 10, 2, 3]).forEach((h0, yi) => { const y = Y[yi], h = h0 * (k === -1 ? 1 : k === 0 ? 1 : [.86, .93][k + 3]), cnt = Math.max(1, Math.round(h / y[1])), hard = p.name === 'Stella Family';
      for (let q = 0; q < cnt; q++) { const dn0 = a + (1.5 + rnd() * (len - 2)) * D, dn = sec(dn0 - ((dn0 + TZ) % D) + (11 + rnd() * 7) * 3600); if (dn >= b) continue; const A = y[3][(q + pi) % y[3].length], id = who(A), V = y[4].map((v, j) => v * (.7 + rnd() * .6) * (j === 3 ? hard ? 1.55 : p.name === 'DentaLux' ? .55 : .9 : 1)), back = rnd() < (yi === 2 && hard ? .8 : yi === 1 && hard ? .6 : yi > 4 || !yi ? 0 : .12), s = []; let at = dn - sec(V.reduce((x, v) => x + v, 0) * D); const cr = at, add = (st, w, v, nx) => { const e = Math.max(at + 60, Math.min(dn, at + sec(v * D))); s.push([st, w, at, e, nx, !s.length]); at = e; };
        add('wait', id, V[1], 'work'); if (back) { add('work', id, V[0] * .7, 'us'); add('us', pm[pi % 2], V[2] || .1, 'work'); add('work', id, V[0] * .3, V[3] ? 'client' : 'done'); } else { add('work', id, V[0], V[2] ? 'us' : V[3] ? 'client' : 'done'); if (V[2]) add('us', pm[pi % 2], V[2], V[3] ? 'client' : 'done'); } if (V[3]) add('client', null, V[3], 'done'); s[s.length - 1][3] = dn; s[s.length - 1][4] = 'done';
        let left = sec(h / cnt * (.9 + rnd() * .2) * 3600); const w = [], tot = left, W = s.filter(x => x[0] === 'work'); W.forEach((x, wi) => { let t = x[2] + 600, part = wi === W.length - 1 ? left : sec(tot * .7); while (part > 0) { const v = Math.min(part, 21600); w.push([run++, id, t, v, true]); part -= v; left -= v; t += v + 1800; } });
        const late = k === -1 && A === 'Фатима' ? .42 : k === -1 && A === 'Саидбойхон' ? .3 : A === 'Саидбойхон' ? .18 : .05, dy = new Date((dn + TZ + (rnd() < late ? -1 : rnd() < .5 ? 0 : 1) * D) * 1000).toISOString().slice(0, 10), odd = k === -1 && [6, 17, 33].includes(o); if (k === -1 && (o === 12 || o === 41)) { w.push([run++, id, W[0][2] + 300, 54000, false]); }
        out.push({ id: real[n] || 'demo-' + n, n: y[5][q % y[5].length], p: p.id, t: odd ? null : ty(y[0]), q: y[2], st: 'done', cr, dn, due: dy, dt: null, sec: tot, run: false, a: id, rk: null, rs: null, s, w }); n++; o++; } })); });
    const live = T('project_tasks').filter(t => t.status !== 'done'), cut = live.filter(t => t.project_id && t.type_id && t.status === 'wait'), e = x => x ? sec(Date.parse(x) / 1000) : null; live.forEach(t => { const st = { wait: 'wait', active: 'work', review: t.review_kind === 'client' ? 'client' : 'us' }[t.status], fr = e(t.review_started) || e(t.timer_started) || e(t.created_at); out.push({ id: t.id, n: t.title, p: t.project_id, t: t.type_id, q: t.qty || 1, st: t.status, cr: e(t.created_at), dn: null, due: t.due_date, dt: t.due_time, sec: t.time_spent, run: !!t.timer_started, a: t.assignee_id, rk: t.review_kind, rs: e(t.review_started), s: [[st, t.assignee_id, fr, null, null, false]], w: t.time_spent > 60 ? [[run++, t.assignee_id, fr - t.time_spent - 60, t.time_spent, true]] : [] }); });
    /* ближайшие недели: настоящие незаконченные задачи плюс запланированный монтаж */
    const w1 = new Date((nowS + TZ + 9 * D) * 1000).toISOString().slice(0, 10); Pj.slice(0, 4).forEach((p, i) => out.push({ id: 'demo-w' + i, n: ['Монтаж 2 роликов', 'Ролик о новой услуге', 'Отзывы клиентов', 'Итоги месяца'][i], p: p.id, t: ty('Монтаж'), q: 2, st: 'wait', cr: nowS - D, dn: null, due: w1, dt: null, sec: 0, run: false, a: who('Саидбойхон'), rk: null, rs: null, s: [['wait', who('Саидбойхон'), nowS - D, null, null, true]], w: [] }));
    return F = { mgr: true, since: M(-3), tasks: out, norms: Object.fromEntries(T('work_norms').map(x => [x.member_id, x.hours])) }; }; })();
  /* ═══ конец «Циклов» ═══ */
  const RPC = {
    cycles_facts: () => { const F = cyFacts(), P = T('projects'); F.tasks.forEach(f => { const t = T('project_tasks').find(x => x.id === f.id); if (t && f.st !== 'done') { f.a = t.assignee_id; f.t = t.type_id; f.q = t.qty || 1; } }); return Object.assign({ now: Math.floor(Date.now() / 1000) }, F, { norms: Object.fromEntries(T('work_norms').map(x => [x.member_id, x.hours])), people: T('profiles').filter(x => x.role !== 'client').map(x => ({ id: x.id, n: x.full_name, av: x.avatar_url, c: x.color, r: x.role_title, own: x.role === 'agency_owner', off: !!x.archived_at })), projects: P.map(p => ({ id: p.id, n: p.name, own: !!p.own, st: p.status })) }); },
    touch_last_seen: () => null, my_agency_active_projects: () => T('projects').filter(p => !/^(done|archived|closed)$/.test(p.status)).length, login_links: () => ({ demo_enabled: true }),
    agency_team_code: () => 'DEMO', billing_fx: () => null, billing_options: () => null,
    /* оплаты подписки: семь прошлых месяцев, последняя — до конца текущего срока */
    billing_history: () => { const end = T('agencies')[0].paid_until, D = n => new Date(Date.parse(end) - n * 864e5).toISOString().slice(0, 10); return [369, 368, 367, 366, 366, 365, 365].map((k, i) => ({ id: 'pay' + i, no: 1037 - i * 5, paid_at: D(30 * (i + 1)) + 'T09:20:00Z', amount: k * 1000, currency: 'UZS', until: D(30 * i), who: i % 3 === 1 ? 'Одина Ермакова' : 'Мираншах Рахимжанов', receipt: false, state: 'paid' })); }, billing_set_country: () => null, bot_fin_trust_state: () => null, bot_fin_trust_code: () => null, bot_fin_trust_off: () => null, fin_env_owner_share: () => null,
    planner_tg_state: () => ({ on: false, linked: false }), planner_tg_set: () => ({ on: false, linked: false }), planner_board_ensure: () => board(), prs_set_view: a => { const p = T('projects').find(x => x.id === a.pid); if (p) (p.client_views = p.client_views || {})[a.key] = a.val; return p ? p.client_views : null; },
    create_project_task: a => { const r = fill('project_tasks', clone(a.payload || {})); typed(r); T('project_tasks').push(r); if (r.project_id) T('project_events').push({ id: ++seq, project_id: r.project_id, actor_id: ME_ID, entity: 'task', entity_id: r.id, action: 'created', title: r.title, details: {}, created_at: now() }); live('project_tasks', [{ type: 'INSERT', r, o: {} }]); return r; },
    /* типы задач: список правят владелец и директор, «обычно» — середина замеров, от пяти готовых задач */
    task_type_add: a => { const nm = String(a.p_name || '').trim(), same = T('task_types').find(x => !x.archived_at && x.name.toLowerCase() === nm.toLowerCase()); if (same) return same; const r = fill('task_types', { name: nm, icon: a.p_icon || 'tag', color: a.p_color || '#8fb4ff', unit: a.p_unit || null, words: [], idx: 10 + Math.max(0, ...T('task_types').map(x => x.idx)), archived_at: null, merged_into: null, created_by: ME_ID }); T('task_types').push(r); return r; },
    task_type_save: a => { const r = T('task_types').find(x => x.id === a.p_id), p = a.p_patch || {}; if (!r) return null; ['name', 'icon', 'color', 'idx'].forEach(k => { if (p[k]) r[k] = p[k]; }); if ('unit' in p) r.unit = p.unit || null; if ('archived' in p) r.archived_at = p.archived ? now() : null; return r; },
    task_type_merge: a => { const f = T('task_types').find(x => x.id === a.p_from), b = T('task_types').find(x => x.id === a.p_to); if (!f || !b) return 0; const L = T('project_tasks').filter(t => t.type_id === f.id); L.forEach(t => { t.type_id = b.id; }); b.words = (b.words || []).concat(f.words || [], f.name.toLowerCase()); f.archived_at = now(); f.merged_into = b.id; return L.length; },
    task_type_stats: () => T('task_types').map(y => { const A = T('project_tasks').filter(t => t.type_id === y.id), D = cyFacts().tasks.filter(t => t.t === y.id && t.st === 'done').map(t => ({ time_spent: t.w.reduce((n, r) => n + r[3], 0), qty: t.q, completed_at: t.dn * 1000, created_at: t.cr * 1000 })), mid = l => { l.sort((p, q) => p - q); const n = l.length; return n % 2 ? l[(n - 1) / 2] : (l[n / 2 - 1] + l[n / 2]) / 2; };
      return { type_id: y.id, tasks: A.length, mine: A.filter(t => t.created_by === ME_ID).length, measured: D.length, usual_sec: D.length >= 5 ? Math.round(mid(D.map(t => t.time_spent / (t.qty || 1)))) : null, usual_days: D.length >= 5 ? Math.round(mid(D.map(t => (t.completed_at - t.created_at) / 864e5)) * 10) / 10 : null }; }).filter(x => x.tasks),
    task_time_fix: a => { const Q = cyFacts().tasks.find(x => x.w.some(r => (a.p_runs || []).includes(r[0]) && r[4] === false)); if (Q) { let cut = Q.w.filter(r => a.p_runs.includes(r[0])).reduce((n, r) => n + r[3], 0) - a.p_sec; Q.w.forEach(r => { if (!a.p_runs.includes(r[0])) return; const k = Math.min(cut, r[3]); cut -= k; r[3] -= k; r[4] = true; }); return Q.w.reduce((n, r) => n + r[3], 0); } const L = T('task_runs').filter(x => (a.p_runs || []).includes(x.id)), was = L.reduce((n, x) => n + x.sec, 0), t = L[0] && task(L[0].task_id); if (!t) return null; let cut = was - a.p_sec; L.sort((x, y) => y.sec - x.sec).forEach(x => { const k = Math.min(cut, x.sec); cut -= k; x.sec -= k; x.checked_at = now(); }); const n = t.time_spent - (was - a.p_sec); patch(t, { time_spent: n }); return n; }, work_norm_set: a => { const L = T('work_norms'), r = L.find(x => x.member_id === a.p_member); if (r) r.hours = a.p_hours; else L.push({ member_id: a.p_member, agency_id: AG, hours: a.p_hours }); return a.p_hours; },
    task_repeat: a => { const t = task(a.p_task); return t ? patch(t, { recur: a.p_recur || null }) : null; },
    update_project_task: a => { const t = task(a.task_id); return t ? patch(t, a.patch || {}) : null; },
    delete_project_task: a => { const t = task(a.task_id); if (t) { DB.project_tasks = T('project_tasks').filter(x => x !== t); live('project_tasks', [{ type: 'DELETE', r: {}, o: t }]); } return !!t; },
    review_decide: a => { const t = task(a.p_task); if (!t) return null; patch(t, a.p_verdict === 'approve' || a.p_verdict === 'approved' || a.p_verdict === 'done' ? { status: 'done', review_by: null } : { status: 'active', review_by: null }); return { state: 'ok', ok: true, task: t }; },
    planner_task_place: a => { const t = task(a.p_task), c = board().find(x => x.id === a.p_column); if (!t || !c) return null; return patch(t, { board_column_id: c.id, board_pos: a.p_pos, status: c.status }); },
    planner_review_drop: a => RPC.planner_task_place(a),
    reorder_project_stages: a => { (a.p_ids || []).forEach((id, i) => { const s = T('project_stages').find(x => x.id === id); if (s) s.idx = i; }); return null; },
    client_stage_progress: a => T('project_stages').filter(s => s.project_id === a.p_project).map(s => { const x = T('project_tasks').filter(t => t.stage_id === s.id); return { stage_id: s.id, total: x.length, done: x.filter(t => t.status === 'done').length }; }),
    project_feed: a => feed(a).slice(a.p_offset || 0, (a.p_offset || 0) + (a.p_limit || 40)), project_feed_count: a => feed(a).length,
    /* глобальный поиск: те же виды и условия, что у функции global_search в базе */
    global_search: a => { const n = v => String(v == null ? '' : v).toLowerCase().replace(/ё/g, 'е'), W = (a.p_words || []).filter(Boolean).map(w => n(w).split('|')), hit = (...v) => { const h = n(v.filter(Boolean).join(' ')); return W.every(o => o.some(x => x && h.includes(x))); };
      const K = a.p_kinds, L = Math.min(a.p_limit || 12, 40), F = !!(a.p_status || a.p_due || a.p_mine), out = [], P = id => T('projects').find(x => x.id === id), day = k => { const d = new Date(Date.now() + k * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
      const due = (d, st) => { d = d ? String(d).slice(0, 10) : ''; const t = day(0); return !a.p_due || (a.p_due === 'over' ? d && d < t && st !== 'done' : a.p_due === 'today' ? d === t : a.p_due === 'tomorrow' ? d === day(1) : a.p_due === 'week' ? d >= t && d <= day(7) : !d); };
      const add = (k, tbl, only, f) => { if (K && !K.includes(k) || F && !only) return; out.push(...T(tbl).filter(x => !x.project_id || P(x.project_id)).map(f).filter(Boolean).slice(0, L).map(r => Object.assign({ k, p: null, pn: null, s: null, st: null, d: null, who: null, x: null }, r))); };
      const pr = x => ({ p: x.project_id || null, pn: (P(x.project_id) || {}).name || null }), st = x => (!a.p_status || a.p_status.includes(x.status)) && (!F || x.status !== 'done' || (a.p_status || []).includes('done'));
      add('project', 'projects', 0, x => hit(x.name, x.category, x.service, x.note) && { id: x.id, p: x.id, pn: x.name, t: x.name, s: [x.category, x.service].filter(Boolean).join(', '), st: x.status });
      add('task', 'project_tasks', 1, x => hit(x.title, pr(x).pn, x.description, (T('profiles').find(m => m.id === x.assignee_id) || {}).full_name) && st(x) && due(x.due_date, x.status) && (!a.p_mine || (a.p_status && a.p_status[0] === 'review' ? x.review_by === ME_ID : x.assignee_id === ME_ID || (x.assignees || []).includes(ME_ID))) && { id: x.id, ...pr(x), t: x.title, st: x.status, who: x.assignees && x.assignees.length ? x.assignees : [x.assignee_id].filter(Boolean), x: { due: x.due_date, time: x.due_time, review_by: x.review_by } });
      add('stage', 'project_stages', !a.p_mine, x => hit(x.name, pr(x).pn) && st(x) && due(x.due_date, x.status) && { id: x.id, ...pr(x), t: x.name, st: x.status, x: { due: x.due_date } });
      add('person', 'profiles', 0, x => x.role !== 'client' && !x.archived_at && hit(x.full_name, x.role_title, x.dept) && { id: x.id, t: x.full_name, s: x.role_title, x: { phone: x.phone, tg: x.tg_username } });
      add('booking', 'bookings', !a.p_status && !a.p_mine, x => hit(x.title, x.location, x.note, pr(x).pn) && due(x.starts_at, 'wait') && { id: x.id, ...pr(x), t: x.title, s: x.location, st: x.status, d: x.starts_at, x: { kind: x.kind, all_day: x.all_day } });
      add('report', 'reports', 0, x => hit(x.title, pr(x).pn, 'отчет') && { id: x.id, ...pr(x), t: x.title || 'Отчёт', st: x.kind, d: x.published_at });
      add('doc', 'project_documents', 0, x => hit(x.title, x.number, pr(x).pn, 'документ') && { id: x.id, ...pr(x), t: x.title, s: x.number, d: x.created_at });
      add('pdf', 'project_presentations', 0, x => hit(x.title, pr(x).pn, 'презентация') && { id: x.id, ...pr(x), t: x.title, d: x.created_at });
      add('tool', 'tools', 0, x => hit(x.name, x.category, x.kind) && { id: x.id, t: x.name, s: x.category, x: { url: x.url } });
      add('kb', 'kb_materials', 0, x => hit(x.title, x.category, pr(x).pn) && { id: x.id, ...pr(x), t: x.title, s: x.category, d: x.created_at });
      add('msg', 'staff_messages', 0, x => W.length && (x.from_id === ME_ID || x.to_id === ME_ID) && hit(x.body) && { id: x.id, t: String(x.body).slice(0, 120), d: x.created_at, who: [x.from_id === ME_ID ? x.to_id : x.from_id], x: { mine: x.from_id === ME_ID } });
      add('finop', 'fin_ops', 0, x => !x.voided_at && hit(x.counterparty, x.category, x.note, pr(x).pn, x.amount) && { id: x.id, ...pr(x), t: x.counterparty || pr(x).pn || x.category || 'Операция', s: x.category, st: x.kind, d: x.op_date, x: { sum: x.amount } });
      add('plan', 'fin_plans', 0, x => !x.archived_at && hit(x.title, x.category, pr(x).pn, x.amount) && { id: x.id, ...pr(x), t: x.title, s: x.category, st: x.flow, x: { sum: x.amount } });
      return out; },
    /* сообщения коллегам: прочитал, принял, кто в команде; закрытых карточек в демо нет */
    dm_people: () => T('profiles').filter(p => p.id !== ME_ID && p.role === 'member' && !p.archived_at).map(p => ({ id: p.id, full_name: p.full_name, avatar_url: p.avatar_url, color: p.color, role_title: p.role_title, owner: false, tg: true })), dm_place: a => { const p = a.p || {}, by = (n, f) => T(n).find(x => x.id === (f || p.id)), pr = i => (by('projects', i) || {}).name, B = { task: ['project_tasks', 'title'], stage: ['project_stages', 'name'], report: ['reports', 'title'], booking: ['bookings', 'title'], tool: ['tools', 'name'], kb: ['kb_materials', 'title'], doc: ['project_documents', 'title'], pdf: ['project_presentations', 'title'], calc: ['mkt_calcs', 'name'], plan: ['fin_plans', 'title'], goal: ['kpi_targets', ''], cycle: ['project_cycles', ''], person: ['profiles', 'full_name'] }[p.k];
      if (B) { const r = by(B[0]) || (p.k === 'report' ? by('project_tables') : null); return r ? { k: p.k, id: r.id, p: r.project_id || p.p, t: B[1] ? r[B[1]] : p.k === 'cycle' ? 'Период ' + r.cycle_no : p.n || 'Цель KPI', s: pr(r.project_id) || r.role_title || undefined } : null; }
      if (p.k === 'page') return Object.assign({}, p, { t: typeof lnkWhat === 'function' ? lnkWhat(p) : 'Раздел' }); const n = pr(p.p || p.id); return n ? Object.assign({}, p, { p: p.p || p.id, t: p.k === 'project' ? n : p.n || (typeof lnkWhat === 'function' ? lnkWhat(p) : p.k), s: p.k === 'project' ? undefined : n }) : null; },
    dm_closed: () => [],
    dm_read: a => { T('staff_messages').forEach(m => { if (m.to_id === ME_ID && m.from_id === a.p_peer && !m.read_at) m.read_at = now(); }); return 0; }, dm_ack: a => { const m = T('staff_messages').find(x => x.id === a.p_id); if (m) m.ack_at = m.read_at = now(); return !!m; },
    kpi_ltv: a => T('projects').filter(p => (a.p_members || []).includes(p.lead_id)).map(p => { const l = T('fin_ops').filter(o => o.project_id === p.id && !o.voided_at && ['income', 'prepay', 'refund_out'].includes(o.kind) && o.op_date <= (a.p_to || '9999')); return { member_id: p.lead_id, project_id: p.id, project: p.name, got: l.reduce((s, o) => s + (o.kind === 'refund_out' ? -o.amount : o.amount), 0), paid: l.length > 0 }; }), kpi_ltv_all: () => true,
    /* продление: последний конец договора в сроке; правила те же, что у kpi_keep в базе, без журнала правок — его в демо нет */
    kpi_keep: a => { const iso = d => new Date(new Date(d).getTime() + 5 * 36e5).toISOString().slice(0, 10), today = iso(Date.now()); return T('projects').filter(p => (a.p_members || []).includes(p.lead_id)).map(p => { const cur = (T('project_contracts').find(c => c.project_id === p.id) || {}).end_date || '', done = p.status === 'done', closed = done ? p.closed_at ? iso(p.closed_at) : cur : null, wait = x => !x.r && x.d >= today ? 1 : 0; const e = T('project_cycles').filter(c => c.project_id === p.id && c.period_end).map(c => ({ d: c.period_end, r: cur > c.period_end })).concat(cur ? { d: cur, r: false } : []).filter(x => x.d >= a.p_from && x.d <= a.p_to).sort((x, y) => wait(x) - wait(y) || (x.d < y.d ? 1 : x.d > y.d ? -1 : x.r - y.r))[0]; return { member_id: p.lead_id, project_id: p.id, project: p.name, due: e ? e.d : null, closed, next: !done && cur >= today ? cur : null, state: done && (!closed || closed < a.p_from) ? null : done && closed <= a.p_to ? 'lost' : !e ? null : e.r ? 'kept' : e.d < today ? 'lost' : 'wait' }; }).filter(x => x.state); },
    project_since: () => T('projects').map(p => ({ project_id: p.id, since: [(T('project_contracts').find(c => c.project_id === p.id) || {}).start_date].concat(T('project_cycles').filter(c => c.project_id === p.id).map(c => c.period_start), T('fin_ops').filter(o => o.project_id === p.id && o.kind === 'income' && !o.voided_at).map(o => o.op_date)).filter(Boolean).sort()[0] || null })),   // первая оплата — работа уже шла
    /* доступ к инструментам: правила те же, что в 20261230120000_tools_access; пароль живёт в памяти вкладки и в ответах не бывает */
    tools_list: () => T('tools').map(t => [t, tlSee(t)]).filter(([, s]) => !s.hidden).map(([t, s]) => ({ id: t.id, category: t.category, name: t.name, kind: t.kind, created_at: t.created_at, url: s.guard ? null : t.url, banner: s.lock ? null : t.banner, guard: s.guard, lock: s.lock ? s.by : null, nolink: s.lock ? null : !t.url && !t.file_path, file: s.guard ? null : t.file_path || null, file_name: s.lock ? null : t.file_name || null, file_size: s.lock ? null : t.file_size || null })),
    /* файлы: правила те же, что в 20270101120000_tools_files */
    tool_files_room: () => ({ used: T('tools').reduce((n, t) => n + (t.file_size || 0), 0), cap: 314572800, drop: [] }),
    tools_add: a => { const c = a.p_card || {}, nid = uuid(); if (tlOld.get(tlCat(c.category)) > Date.now()) tlErr('tools_cat_gone'); if (c.file && !FILES.has('tool-files/' + c.file)) tlErr('tool_file_missing');
      T('tools').push(fill('tools', { id: nid, agency_id: (T('profiles').find(x => x.id === ME_ID) || {}).agency_id, category: c.category, name: c.name, kind: c.kind, url: c.url || null, banner: c.banner || null, file_path: c.file || null, file_name: c.file_name || null, file_size: c.file_size || null, created_at: new Date().toISOString() }));
      if ((a.p_mode || 'cat') !== 'cat' || (a.p_pass || 'cat') !== 'cat') RPC.tools_access_set({ p_tool: nid, p_category: null, p_mode: a.p_mode, p_people: a.p_people, p_pass: a.p_pass, p_password: a.p_password }); return nid; },
    tools_open: a => { const t = T('tools').find(x => x.id === a.p_id), s = t && tlSee(t); if (!t || s.hidden) return { state: 'gone' }; const good = { state: 'ok', url: t.url, ...(t.file_path ? { file: t.file_path, file_name: t.file_name, file_size: t.file_size } : {}) }; if (!s.lock) return good; if (a.p_pass == null) return { state: 'pass', by: s.by };
      const r = s.lock; r.bad = (r.bad || []).filter(x => x > Date.now() - 6e5); if (r.bad.length >= 5) return { state: 'wait', min: Math.max(1, Math.ceil((r.bad[0] + 6e5 - Date.now()) / 6e4)) };
      if (a.p_pass === r.secret) { r.bad = []; r.open = true; return good; } r.bad.push(Date.now()); return r.bad.length > 4 ? { state: 'wait', min: 10 } : { state: 'no', left: 5 - r.bad.length }; },
    tools_access_list: () => tlBoss() ? T('tools_access').map(r => ({ tool_id: r.tool_id, category: r.category, mode: r.mode, people: r.people, pass: r.pass })) : [],
    tools_access_set: a => { if (!tlBoss()) return null; const L = T('tools_access'), id = a.p_tool || null; let r = tlRule(a.p_category, id); if (!r && !id && !T('tools').some(t => tlCat(t.category) === tlCat(a.p_category))) tlErr('tools_cat_gone'); if (!r) L.push(r = { tool_id: id, category: id ? null : a.p_category, pass: id ? 'cat' : 'off' });
      r.mode = a.p_mode === 'cat' ? null : a.p_mode; r.people = /only|except/.test(a.p_mode) ? a.p_people || [] : []; if (a.p_pass !== 'keep') { r.pass = a.p_pass === 'set' ? 'own' : a.p_pass; r.secret = a.p_pass === 'set' ? a.p_password : null; r.open = false; r.bad = []; }
      if (id ? !r.mode && r.pass === 'cat' : r.mode === 'all' && r.pass === 'off') DB.tools_access = L.filter(x => x !== r); return null; },
    /* категории: описание, картинка, правка — правила те же, что в 20261230160000_tools_categories */
    tools_cats: () => { const m = Object.create(null); T('tools').forEach(t => { const s = tlSee(t), k = tlCat(t.category), c = m[k] || (m[k] = { seen: false, whole: true, names: [] }); if (!s.hidden) { c.seen = true; if (!c.names.includes(t.category)) c.names.push(t.category); } if (s.hidden || s.lock) c.whole = false; }); if (tlBoss()) T('tools_access').forEach(r => { if (!r.tool_id) m[tlCat(r.category)] = m[tlCat(r.category)] || { seen: true, whole: true, names: [r.category] }; });
      return Object.keys(m).filter(k => m[k].seen).map(k => { const c = T('tools_categories').find(x => x.cat === k) || {}; const r = T('tools_access').find(x => !x.tool_id && tlCat(x.category) === k), me = r && (r.people || []).includes(ME_ID), shut = !tlBoss() && r && (r.mode === 'none' || r.mode === 'only' && !me || r.mode === 'except' && me || r.pass === 'own' && !r.open); return { cat: k, names: m[k].names, guard: !!r, note: shut ? '' : c.note || '', pic: shut ? null : c.pic || null, can: tlBoss() || tlEdit() && m[k].whole }; }); },
    tools_cat_save: a => { const k = tlCat(a.p_cat), nm = String(a.p_name || '').replace(/\s+/g, ' ').trim(), nk = tlCat(nm), note = String(a.p_note || '').trim(); tlMine(k); if (!nk || nm.length > 60 || note.length > 160) tlErr('tools_cat_bad'); if (nk !== k && (T('tools').some(t => tlCat(t.category) === nk) || tlRule(nm))) tlErr('tools_cat_taken');
      const r = tlRule(a.p_cat); if (r) { if (nk !== k) tlOld.set(k, Date.now() + 864e5); r.category = nm; } tlOld.delete(nk); T('tools').forEach(t => { if (tlCat(t.category) === k) t.category = nm; }); DB.tools_categories = T('tools_categories').filter(x => x.cat !== k && x.cat !== nk); if (note || a.p_pic) DB.tools_categories.push({ cat: nk, note, pic: a.p_pic || null }); return null; },
    tools_cat_del: a => { const k = tlCat(a.p_cat); tlMine(k); const L = T('tools').filter(t => tlCat(t.category) === k), r = tlRule(a.p_cat); if (!a.p_ids || L.map(t => t.id).sort().join() !== [...new Set(a.p_ids)].sort().join()) tlErr('tools_cat_changed');
      if (a.p_to != null && L.length) { const to = T('tools').find(t => tlCat(t.category) === tlCat(a.p_to) && !tlSee(t).hidden); if (!to || tlCat(a.p_to) === k) tlErr('tools_cat_gone'); const nm = to.category; L.forEach(t => { if (r) { let o = tlRule('', t.id); if (!o) T('tools_access').push(o = { tool_id: t.id, category: null, mode: null, people: [], pass: 'cat' }); if (!o.mode && r.mode !== 'all') { o.mode = r.mode; o.people = r.people; } if (o.pass === 'cat' && r.pass === 'own') { o.pass = 'own'; o.secret = r.secret; o.open = r.open; } } t.category = nm; }); }
      else DB.tools = T('tools').filter(t => !L.includes(t)); DB.tools_categories = T('tools_categories').filter(x => x.cat !== k); if (tlBoss() && r) { tlOld.set(k, Date.now() + 864e5); DB.tools_access = T('tools_access').filter(x => x !== r); } return L.length; },
    can_edit: () => true, can_view: () => true, kitten_home: () => null, kitten_briefs_home: () => null
  };
  const tlBoss = () => { const p = T('profiles').find(x => x.id === ME_ID) || {}; return p.role === 'agency_owner' || !!p.is_director; }, tlCat = v => String(v || '').normalize('NFC').replace(/[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\u3164\uFE0F\uFEFF]/g,'').replace(/[\s\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]+/g,' ').trim().toLowerCase(), tlRule = (cat, id) => T('tools_access').find(r => id ? r.tool_id === id : !r.tool_id && tlCat(r.category) === tlCat(cat));
  const tlOld = new Map();      // прежние имена закрытых категорий: сутки под ними карточку не завести
  const tlErr = m => { const e = new Error(m); e.code = 'P0001'; throw e; }, tlEdit = () => { const p = T('profiles').find(x => x.id === ME_ID) || {}; return !!((p.permissions || {}).tools || {}).edit; };
  function tlMine(k) { const L = T('tools').filter(t => tlCat(t.category) === k).map(tlSee); if (!tlBoss() && !tlEdit()) tlErr('tools_cat_denied'); if (!L.some(s => !s.hidden) && !(tlBoss() && T('tools_access').some(r => !r.tool_id && tlCat(r.category) === k))) tlErr('tools_cat_gone'); if (L.some(s => s.hidden || s.lock)) tlErr('tools_cat_denied'); }
  function tlSee(t) { const c = tlRule(t.category) || {}, o = tlRule('', t.id) || {}, m = o.mode ? o : c, mode = m.mode || 'all', by = o.pass && o.pass !== 'cat' ? 'own' : 'cat', l = by === 'own' ? o : c, lock = l.pass === 'own' ? l : null, me = (m.people || []).includes(ME_ID), boss = tlBoss();
    return { hidden: !boss && (mode === 'none' || mode === 'only' && !me || mode === 'except' && me), lock: !boss && lock && !lock.open ? lock : null, by, guard: mode !== 'all' || !!lock }; }
  function feed(a) { return T('project_events').filter(e => e.project_id === a.p_project && (!a.p_entity || e.entity === a.p_entity) && (!a.p_actor || e.actor_id === a.p_actor) && (!a.p_from || e.created_at >= a.p_from) && (!a.p_to || e.created_at < a.p_to)).sort((x, y) => x.created_at < y.created_at ? 1 : -1)
    .map(e => { const p = T('profiles').find(x => x.id === e.actor_id) || {}; return Object.assign({ actor_name: p.full_name, actor_avatar: p.avatar_url, actor_color: p.color, actor_role: p.role }, e); }); }

  /* ── вход: один вымышленный владелец ── */
  const b64 = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), exp = Math.floor(Date.now() / 1000) + 864000;
  const user = { id: ME_ID, aud: 'authenticated', role: 'authenticated', email: 'demo@example.com', app_metadata: {}, user_metadata: {}, created_at: now() };
  const session = { access_token: b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: ME_ID, role: 'authenticated', exp, aud: 'authenticated', session_id: uuid() }) + '.demo', refresh_token: 'demo', token_type: 'bearer', expires_in: 864000, expires_at: exp, user };
  function auth(p) { if (/^\/(token|verify)/.test(p)) return J(session); if (/^\/user/.test(p)) return J(user); return J({}); }

  /* «Мониторинг» отвечает из demo/links.js: файл приходит с первым вопросом про ссылки */
  window.DEMO_RPC = RPC; window.DEMO_LIVE = (t, e) => live(t, e); let links; const linksLoad = () => links || (links = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'demo/links.js'; s.onload = ok; s.onerror = () => { links = null; s.remove(); no(new TypeError('Failed to fetch')); }; document.head.appendChild(s); }));

  /* ── файлы: загруженное живёт в памяти вкладки ── */
  const FILES = new Map(Object.entries(window.DEMO_FILES || {}));
  async function storage(p, m, req) { let x;
    if ((x = /^\/object\/(?:upload\/)?(?!sign|list|public|info|authenticated)([^/]+)\/(.+)$/.exec(p)) && (m === 'POST' || m === 'PUT')) { let f = null; const b = await req.clone().blob().catch(() => null); try { const fd = await req.formData(); for (const v of fd.values()) if (v instanceof Blob) f = v; } catch (_) { f = b; }
      if (f) FILES.set(x[1] + '/' + decodeURIComponent(x[2]), URL.createObjectURL(f)); return J({ Key: x[1] + '/' + x[2], Id: uuid(), path: decodeURIComponent(x[2]) }); }
    if ((x = /^\/object\/list\//.exec(p))) return J([]);
    if (m === 'DELETE') { const d = await req.json().catch(() => ({})); (d.prefixes || []).forEach(n => FILES.delete(p.split('/').pop() + '/' + n)); return J([]); }
    if ((x = /^\/object\/authenticated\/([^/]+)\/(.+)$/.exec(p)) && FILES.has(x[1] + '/' + decodeURIComponent(x[2]))) return realFetch(FILES.get(x[1] + '/' + decodeURIComponent(x[2])));
    return J({ statusCode: '404', error: 'not_found', message: 'В демо этого файла нет' }, 404); }
  const fileUrl = (b, p) => FILES.get(b + '/' + p);

  const BASE = 'https://frotqycnpnrsgncdylbq.supabase.co', OFF = 'Это демо-кабинет: наружу ничего не отправляется';
  window.fetch = async function (input, init) {
    const req = input instanceof Request ? input : null, url = new URL(req ? req.url : String(input), location.href);
    if (url.origin === location.origin || /^(blob|data):$/.test(url.protocol)) return realFetch(input, init);
    if (url.origin !== BASE) throw new TypeError(OFF);
    const r = new Request(req || url.href, init), m = r.method, p = url.pathname;
    let x;
    if ((x = /^\/rest\/v1\/rpc\/(\w+)/.exec(p))) { const a = m === 'GET' ? Object.fromEntries(url.searchParams) : JSON.parse(await r.text() || '{}'); if (!RPC[x[1]] && /^link_/.test(x[1])) await linksLoad(); if (!RPC[x[1]]) { console.warn('[демо] нет функции', x[1]); return J(null); }
      let v; try { v = clone(RPC[x[1]](a)); } catch (e) { if (e.code !== 'P0001') throw e; return J({ code: e.code, message: e.message, details: null, hint: null }, 400); }      // отказ функции базы
      return /pgrst\.object/.test(r.headers.get('accept') || '') && Array.isArray(v) ? J(v[0] || null) : J(v); }
    if ((x = /^\/rest\/v1\/(\w+)/.exec(p))) { const txt = m === 'GET' || m === 'HEAD' || m === 'DELETE' ? '' : await r.text(); try { return rest(x[1], m, url.searchParams, r.headers, txt ? JSON.parse(txt) : null); } catch (e) { console.error('[демо]', m, x[1], e); return J({ message: String(e) }, 500); } }
    if (p.startsWith('/auth/v1')) return auth(p.slice(8), m);
    if (p.startsWith('/storage/v1')) return storage(p.slice(11), m, r);
    /* «Напомнить» в «Циклах»: тот же текст, что собирает tg-send (_shared/remind.mjs) */
    if (p === '/functions/v1/tg-send') { const b = JSON.parse(await r.text() || '{}'), d = b.data || {}; if (b.event_type === 'remind_task' && d.preview) { const t = cyFacts().tasks.find(x => x.id === d.task_id) || {}, pr = T('projects').find(x => x.id === b.project_id) || {}, D = new Date(((t.rs || Date.now() / 1000) + 18000) * 1000), MM = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
      return J({ ok: true, preview: true, text: '◆ Ждём вашего ответа\n' + (t.n || 'Материал') + '\nПроект: ' + (pr.name || '') + '\nОтправили вам ' + D.getUTCDate() + ' ' + MM[D.getUTCMonth()] + '\n\nПосмотрите, пожалуйста: можно согласовать или написать, что поправить.' }); } return J({ ok: true, demo: true }); }
    if (p.startsWith('/functions/v1/tg-')) return J({ ok: true, demo: true });                                  /* «отправлено» — но в никуда */
    if (p === '/functions/v1/miro-board') { const a = Object.assign(Object.fromEntries(url.searchParams), JSON.parse(await r.text().catch(() => '') || '{}')), pr = T('projects').find(x => x.id === a.project); if (a.action === 'team') return J({ ok: true, team: 12, granted: 0 });
      if (a.action === 'ensure' && pr) { const b = fill('miro_boards', { project_id: pr.id, board_id: 'new-' + ++seq, name: pr.name + ' · доска', client_visible: false, view_link: '' }); T('miro_boards').push(b); return J({ ok: true, created: true, board: b }); } }
    if (p === '/functions/v1/google-sheets' && url.searchParams.get('action') === 'push') { const b = (JSON.parse(await r.text() || '{}').book || {}); return J({ ok: true, spreadsheet_id: 'demo-' + (b.id || ++seq), url: '', name: b.name || '', tabs: [] }); }
    if (p === '/functions/v1/google-sheets' && url.searchParams.get('action') === 'plan') { const b = JSON.parse(await r.text() || '{}'); return J({ ok: true, tpl: true, created: true, spreadsheet_id: 'demo-' + String(b.project_id || '').slice(-6), url: '', name: 'Контент-план', gid: null }); }
    if (p === '/functions/v1/google-sheets') return url.searchParams.get('action') === 'pull' ? J({ ok: false, message: 'В демо таблица и кабинет и так показывают одно и то же' }) : J({ ok: true, team: 12, granted: 0 });
    if (p.startsWith('/functions/v1')) return J({ ok: false, error: OFF, message: OFF }, 200);
    return J({ message: OFF }, 404);
  };
  if (navigator.sendBeacon) navigator.sendBeacon = () => true;

  /* ── живые обновления: свои правки приходят тем же путём, что и в настоящем кабинете ── */
  const SOCK = new Set();
  function live(t, ev) { SOCK.forEach(s => s._emit(t, ev)); }
  window.WebSocket = class extends EventTarget {
    constructor(u) { super(); this.url = u; this.readyState = 0; this.binaryType = 'blob'; this.bufferedAmount = 0; this._subs = []; SOCK.add(this); setTimeout(() => { this.readyState = 1; this._fire('open', {}); }, 0); }
    _fire(n, d) { const e = n === 'message' ? new MessageEvent('message', d) : new Event(n); if (this['on' + n]) this['on' + n](e); this.dispatchEvent(e); }
    _msg(topic, event, payload, ref, jref) { const o = this._arr ? [jref || null, ref || null, topic, event, payload] : { topic, event, payload, ref, join_ref: jref }; if (this.readyState === 1) this._fire('message', { data: JSON.stringify(o) }); }
    send(raw) { let m; try { m = JSON.parse(raw); } catch (_) { return; } if (Array.isArray(m)) { this._arr = true; m = { join_ref: m[0], ref: m[1], topic: m[2], event: m[3], payload: m[4] }; }
      let res = {}; if (m.event === 'phx_join') { const pc = ((m.payload || {}).config || {}).postgres_changes || []; const list = pc.map(x => Object.assign({ id: ++seq }, x)); this._subs = this._subs.filter(s => s.topic !== m.topic).concat({ topic: m.topic, list, ref: m.join_ref }); res = { postgres_changes: list }; }
      if (m.event === 'phx_leave') this._subs = this._subs.filter(s => s.topic !== m.topic);
      setTimeout(() => this._msg(m.topic, 'phx_reply', { status: 'ok', response: res }, m.ref, m.join_ref), 0); }
    _emit(t, ev) { this._subs.forEach(s => ev.forEach(e => { const ids = s.list.filter(x => (x.table === t || x.table === '*') && (x.event === '*' || x.event === e.type)).map(x => x.id); if (!ids.length) return;
      setTimeout(() => this._msg(s.topic, 'postgres_changes', { ids, data: { schema: 'public', table: t, commit_timestamp: now(), type: e.type, columns: [], record: clone(e.r), old_record: clone(e.o || {}), errors: null } }, null, s.ref), 30); })); }
    close() { this.readyState = 3; SOCK.delete(this); this._fire('close', {}); }
  };
  Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });

  /* человек должен видеть, что это демо, и знать, что бояться нечего */
  document.addEventListener('DOMContentLoaded', () => { const l = document.querySelector('#app-ag .rl'); if (l) l.textContent = 'Демо-кабинет'; const t = setInterval(() => { const a = document.getElementById('app-ag'); if (!a || !a.classList.contains('on') || typeof window.toast !== 'function') return; clearInterval(t); setTimeout(() => window.toast('Это демо: меняйте что угодно, при новом входе всё вернётся'), 900); }, 200); });

  localStorage.setItem('sb-frotqycnpnrsgncdylbq-auth-token', JSON.stringify(session));
  /* загруженные картинки показываем из памяти: адреса хранилища в демо никуда не ведут */
  let sb; Object.defineProperty(window, 'SB', { configurable: true, get: () => sb, set: v => { sb = v; if (!v) return; const from = v.storage.from.bind(v.storage);
    v.storage.from = b => { const s = from(b), pu = s.getPublicUrl.bind(s); s.getPublicUrl = (p, o) => { const f = fileUrl(b, p); return f ? { data: { publicUrl: f } } : pu(p, o); }; s.createSignedUrl = async p => { const f = fileUrl(b, p); return f ? { data: { signedUrl: f }, error: null } : { data: null, error: { message: 'В демо этого файла нет' } }; }; return s; };
    v.auth.signOut = async () => { location.href = '/'; return { error: null }; }; } });
})();
