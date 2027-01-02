/* «Циклы»: сверка расчёта вторым способом. Факты — случайные задачи с журналами, как их пишет база. Первый способ — функции кабинета
   (блок «Циклы · расчёт» из index.html), второй — здесь: поминутный перебор, без общих с первым формул. Расхождение — красный.
   Плюс один пример, посчитанный на бумаге. Запуск: node tests/check_cycles_math.js */
const fs = require('fs'), path = require('path'); const src = fs.readFileSync(process.env.CYN_SRC || path.join(__dirname, '..', 'index.html'), 'utf8'), i = src.indexOf('/* ═══ Циклы · расчёт ═══'), j = src.indexOf('/* ═══ Циклы · экран ═══', i);
if (i < 0) { console.log('✗ блок «Циклы · расчёт» не найден'); process.exit(1); }
const M = new Function(src.slice(i, j < 0 ? undefined : j) + ';return {cynStats,cynSpan,cynBad,cynDue,cynMonth,cynNormK,cynAhead,cynWeek0,cynRoom,cynWhole}')();
let ok = 0, bad = 0; const t = (n, v, g) => { v ? ok++ : bad++; if (!v || !/^\d+:/.test(n)) console.log((v ? '  ✓ ' : '  ✗ ') + n + (v ? '' : ' → ' + JSON.stringify(g))); };
const T0 = Date.UTC(2026, 11, 1) / 1000 - 18000, T1 = Date.UTC(2027, 0, 1) / 1000 - 18000, H = 3600, D = 86400;

/* ── на бумаге ── */
t('декабрь по Ташкенту начинается в 19:00 UTC 30 ноября', M.cynMonth(2026, 11) === T0 && M.cynMonth(2026, 12) === T1);
{ const mk = (id, o) => Object.assign({ id, p: 'A', t: 'cut', q: 1, st: 'done', cr: T0, dn: T0 + 10 * D, due: '2026-12-10', dt: null, a: 'u1', s: [], w: [] }, o);
  const F = { tasks: [
    /* ждёт 1 день, работа 2 дня, мы 1 день, возврат, работа 1 день, клиент 3 дня → готово; работали 5 ч и ещё 2 ч после возврата; срок 10 декабря, закрыто 9-го в 00:00 */
    mk('x', { dn: T0 + 8 * D, s: [['wait', 'u1', T0, T0 + D, 'work', true], ['work', 'u1', T0 + D, T0 + 3 * D, 'us', false], ['us', 'pm', T0 + 3 * D, T0 + 4 * D, 'work', false], ['work', 'u1', T0 + 4 * D, T0 + 5 * D, 'client', false], ['client', null, T0 + 5 * D, T0 + 8 * D, 'done', false]], w: [[1, 'u1', T0 + D, 5 * H, false], [2, 'u1', T0 + 4 * D, 2 * H, false]] }),
    /* работали через границу месяца: 3 часа до полуночи 1 января и 1 час после; не закончена; забытый таймер 20 часов */
    mk('y', { p: 'B', st: 'active', dn: null, due: null, s: [['work', 'u2', T1 - 5 * D, null, null, true]], w: [[3, 'u2', T1 - 3 * H, 4 * H, false], [4, 'u2', T0 + 2 * D, 20 * H, false]] }),
    /* своя задача агентства, просрочена на минуту, без типа и без времени */
    mk('z', { p: null, t: null, due: '2026-12-05', dt: '14:00', dn: T0 + 4 * D + 14 * H + 60, s: [['wait', 'u2', T0, T0 + 4 * D + 14 * H + 60, 'done', true]], a: 'u2' })] };
  const r = M.cynStats(F, T0, T1, { usual: { cut: 4 * H } });
  t('часы: 7 у первого, 3 у второго (час ушёл в январь, забытые 20 не в счёт)', r.sec === 10 * H && r.people.u1.sec === 7 * H && r.people.u2.sec === 3 * H && r.clients.A.sec === 7 * H && r.clients.B.sec === 3 * H && r.types.cut.sec === 10 * H, r);
  t('январю достался 1 час', M.cynStats(F, T1, T1 + 31 * D, {}).sec === H);
  t('путь: две задачи, 1+4,58 дня ожидания, 3 работы, 1 у нас, 3 у клиента', r.path.n === 2 && r.path.wait === 5 * D + 14 * H + 60 && r.path.work === 3 * D && r.path.us === D && r.path.client === 3 * D, r.path);
  t('возврат один, правки стоили 2 часа, клиент отвечал 3 дня', r.people.u1.ret === 1 && r.clients.A.redo === 2 * H && r.clients.A.ans === 3 * D && r.clients.A.ansN === 1, r.clients);
  t('в срок: первая да, вторая опоздала на минуту', r.people.u1.dueOk === 1 && r.people.u2.dueN === 1 && r.people.u2.dueOk === 0, r.people);
  t('скорость: 7 часов вместо 4', r.people.u1.act === 7 * H && r.people.u1.exp === 4 * H);
  t('точность: из трёх задач две с вопросами — 33%', r.seen === 3 && r.bad.type.join() === 'z' && r.bad.forgot.join() === 'y' && r.bad.time.join() === 'z' && r.acc === 33, [r.seen, r.bad, r.acc]); }
t('норма: полный месяц — 1, первые 10 дней — 10/31, с 16-го — 16/31, три месяца — 3', M.cynNormK(T0, T1, 0, T1 + D) === 1 && Math.abs(M.cynNormK(T0, T1, 0, T0 + 10 * D) - 10 / 31) < 1e-9 && Math.abs(M.cynNormK(T0, T1, T0 + 15 * D, T1) - 16 / 31) < 1e-9 && Math.abs(M.cynNormK(M.cynMonth(2026, 9), T1, 0, T1) - 3) < 1e-9);
t('неделя начинается в понедельник: 2 января 2027 (суббота) → 28 декабря', M.cynWeek0(Date.UTC(2027, 0, 2, 7) / 1000) === Date.UTC(2026, 11, 28) / 1000 - 18000);
{ const w0 = M.cynWeek0(Date.UTC(2027, 0, 2, 7) / 1000), x = (id, due, q, w, st) => ({ id, st: st || 'wait', due, dt: null, t: 'cut', q, a: 'u', w: w || [], s: [] });
  const A = M.cynAhead({ tasks: [x('1', '2027-01-06', 3, [[1, 'u', 0, 5 * H, false]]), x('2', '2026-12-20', 1), x('3', '2027-01-03', 1, [[1, 'u', 0, 9 * H, true]]), x('4', '2027-01-06', 1, [], 'review'), { id: '5', st: 'wait', due: '2027-01-06', t: 'нет', q: 1, a: 'u', w: [], s: [] }, x('6', '2027-03-06', 1)] }, w0, 5, { cut: 5 * H });
  t('вперёд: 3 ролика по 5 ч минус 5 ч сделанных = 10 ч на неделю 4 января; просрочка — на текущую; переработанная и на утверждении — 0; без замера — отдельно', A.W.u[1].sec === 10 * H && A.W.u[0].sec === 5 * H && A.W.u[0].t.length === 1 && A.no.join() === '5', A); }
t('ещё клиенты: 30 ч монтажа на двоих (20 и 45 свободно) — двое, третьему не хватит монтажа', JSON.stringify(M.cynRoom({ cut: 30, des: 5 }, { cut: ['a', 'b'], des: ['c'] }, { a: 20, b: 45, c: 50 }, 5)) === '{"n":2,"stop":"cut"}', M.cynRoom({ cut: 30, des: 5 }, { cut: ['a', 'b'], des: ['c'] }, { a: 20, b: 45, c: 50 }, 5));

/* задачи старше журнала: часть времени есть только в самой задаче (sec) */
{ const L = o => Object.assign({ id: 'l', p: 'A', t: 'cut', q: 1, st: 'done', cr: T0 - 20 * D, dn: T0 + 5 * D, due: '2027-01-06', dt: null, a: 'u', s: [['work', 'u', T0 + 3 * D, T0 + 5 * D, 'done', false]], w: [[1, 'u', T0 + 4 * D, H, false]], sec: 10 * H }, o), w0 = M.cynWeek0(Date.UTC(2027, 0, 2, 7) / 1000);
  const r = M.cynStats({ tasks: [L({ id: 'a' }), L({ id: 'b' }), L({ id: 'c' }), L({ id: 'd', w: [], sec: 6 * H })] }, T0, T1, { usual: { cut: 5 * H } });
  t('начатые до журнала: в скорость не идут, «таймер не включали» про них не пишем, часы — только записанные', r.people.u.expN === 0 && r.bad.time.length === 0 && r.sec === 3 * H, [r.people.u, r.bad]);
  const A = M.cynAhead({ tasks: [L({ id: 'o', st: 'active', dn: null, sec: 4 * H, w: [[1, 'u', T0 + 4 * D, H / 2, false]] }), L({ id: 'f', a: 'v', st: 'active', dn: null, sec: 21 * H, w: [[1, 'v', T0 + 4 * D, 20 * H, false]] })] }, w0, 5, { cut: 5 * H });
  t('вперёд: 5 ч минус все 4 ч задачи = 1 ч; забытые 20 ч из 21 не считаем сделанными — 4 ч', A.W.u[1].sec === H && A.W.v[1].sec === 4 * H, A);
  const n = M.cynStats({ tasks: [L({ id: 'm', st: 'active', dn: null, sec: 2 * H, w: [[1, 'u', T0 + 4 * D, 2 * H, false], [2, 'u', T0 + 5 * D, 3 * H, false], [3, 'u', T1 + 5 * D, -3 * H, false]] })] }, T0, T1, {}), z = M.cynStats({ tasks: [L({ id: 'm', st: 'active', dn: null, sec: 2 * H, w: [[1, 'u', T0 + 4 * D, 2 * H, false], [2, 'u', T0 + 5 * D, 3 * H, false], [3, 'u', T1 + 5 * D, -3 * H, false]] })] }, T1, T1 + 31 * D, {});
  t('время задачи убавили в январе — часы сняты с декабрьской работы, минуса в январе нет', n.sec === 2 * H && z.sec === 0, [n.sec, z.sec]); }

/* ── случайные задачи, второй способ — по минутам ── */
let seed = 20270102; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[int(0, a.length - 1)];
const near = (x, y) => Math.abs(x - y) < 1e-6, N = +process.env.CYN_N || 40;
for (let k = 0; k < N; k++) {
  const tasks = []; for (let n = 0; n < 30; n++) { let at = T0 + int(-20, 28) * 1440 * 60 + int(0, 1439) * 60; const cr = at, s = [], w = [], a = pick(['u1', 'u2', 'u3']); let st = pick(['wait', 'wait', 'work']), id = 1; const steps = int(1, 7);
    for (let g = 0; g < steps; g++) { const len = int(1, 3000) * 60, nx = g === steps - 1 ? pick(['done', 'done', null]) : pick({ wait: ['work'], work: ['us', 'client', 'wait'], us: ['work', 'client'], client: ['work', 'us'] }[st]), to = nx ? at + len : null;
      if (st === 'work' && rnd() < .85) { let q = at + int(0, 5) * 60; for (let z = int(1, 3); z--;) { const sec = Math.min(int(1, 700) * 60, 57600); if (to && q + sec > to) break; w.push([id++, pick([a, a, 'u2']), q, sec, rnd() < .2]); q += sec + int(1, 90) * 60; } }
      s.push([st, st === 'us' ? pick(['pm', 'dir']) : st === 'client' ? null : a, at, to, nx, g === 0 && rnd() < .9]); if (!nx || nx === 'done') { st = nx === 'done' ? 'done' : st; at = to; break; } at = to; st = nx; }
    const last = s[s.length - 1], dn = last[4] === 'done' ? last[3] : null; tasks.push({ id: 't' + n, p: pick(['A', 'B', 'C', 'own1', null]), t: pick(['cut', 'des', 'scr', null]), q: int(1, 4), st: dn ? 'done' : 'active', cr, dn, due: rnd() < .8 ? new Date((cr + int(0, 12) * D + 18000) * 1000).toISOString().slice(0, 10) : null, dt: rnd() < .3 ? '1' + int(0, 9) + ':30' : null, a, s, w }); }
  const own = new Set(['own1']), us = { cut: 5 * H, des: 2 * H }, R = M.cynStats({ tasks }, T0, T1, { own, usual: us });
  /* по минутам */
  const B = { sec: 0, pe: {}, cl: {}, ty: {}, st: { wait: 0, work: 0, us: 0, client: 0 }, n: 0, done: 0, due: 0, dueOk: 0, ret: 0, redo: 0 }, inc = (o, x) => { o[x] = (o[x] || 0) + 60; };
  tasks.forEach(q => { const g = q.p && q.p !== 'own1' ? q.p : 'own'; let back = Infinity; for (const s of q.s) if ((s[0] === 'us' || s[0] === 'client') && s[4] === 'work' && s[3] && back === Infinity) back = s[3];
    const fin = q.st === 'done' && q.dn >= T0 && q.dn < T1;
    for (const r of q.w) { if (r[3] > 8 * H && r[4] !== true) continue; for (let m = r[2]; m < r[2] + r[3]; m += 60) if (m >= T0 && m < T1) { B.sec += 60; inc(B.pe, r[1]); inc(B.cl, g); inc(B.ty, q.t || ''); if (fin && m >= back) B.redo += 60; } }
    if (!fin) return; B.done++; if (q.due) { B.due++; const z = Date.parse(q.due + 'T' + (q.dt || '23:59:59').padEnd(8, ':00').slice(0, 8) + '+05:00') / 1000; if (q.dn <= z) B.dueOk++; } if (back !== Infinity) B.ret++;
    if (q.s[0][5]) { B.n++; for (let m = q.cr; m < q.dn; m += 60) for (const s of q.s) if (m >= s[2] && m < s[3]) B.st[s[0]] += 60; } });
  const S = (o, f) => Object.values(o).reduce((a, x) => a + x[f], 0), eq = (o, m) => Object.keys(Object.assign({}, m, o)).every(x => near((o[x] || { sec: 0 }).sec, m[x] || 0));
  t(k + ': часы всего, по людям, клиентам и видам работ', near(R.sec, B.sec) && eq(R.people, B.pe) && eq(R.clients, B.cl) && eq(R.types, B.ty), [R.sec, B.sec]);
  t(k + ': путь задачи', R.path.n === B.n && ['wait', 'work', 'us', 'client'].every(x => near(R.path[x], B.st[x])), [R.path.n, B.n, B.st]);
  t(k + ': готово, в срок, возвраты, цена правок', R.done === B.done && S(R.people, 'dueN') === B.due && S(R.people, 'dueOk') === B.dueOk && S(R.clients, 'ret') === B.ret && near(S(R.clients, 'redo'), B.redo), [R.done, B.done, S(R.people, 'dueOk'), B.dueOk]);
  t(k + ': разбивки сходятся с итогом', near(R.tr.reduce((a, x) => a + x[3], 0), R.sec) && near(R.path.tr.reduce((a, x) => a + x[3], 0), R.path.wait + R.path.work + R.path.us + R.path.client) && near(S(R.types, 'sec'), R.sec));
}
console.log('  ✓ случайных наборов ' + N + ' по 30 задач, каждый посчитан двумя способами'); console.log('\n' + ok + ' ok · ' + bad + ' fail'); process.exit(bad ? 1 : 0);
