// tg-cron · сводки руководителю: «Контент на завтра» (18:00), «Итог дня» (19:00), «Итог недели» (пятница, 20:00).
// Чистые функции: что писать. Данные — digestLoad ниже, кому — wants() из owner.mjs, проверка — tests/probe_tgdigest.js.
// Сказать нечего — null: пустых сообщений бот не шлёт.
import { allRows, byIds } from "../_shared/many.mjs";
import { appBtn } from "../_shared/open.mjs";
import { DOT, card, quote, section, spaced, title } from "../_shared/fmt.mjs";
import { finLoad, finMonthMath } from "../tg-webhook/fin_core.mjs";
import { daysTo, money, nd } from "./owner.mjs";

/* час и день у каждого свои (_shared/notify.mjs); по умолчанию — 17 и 20 по пятницам, 18 и 19 каждый день */
export const DIGESTS = ["owner_clients", "owner_content", "owner_evening", "owner_week"];
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const WD = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]));
const cut = (s, n = 60) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return esc(t.length > n ? t.slice(0, n - 1) + "…" : t); };
const B = (v) => "<b>" + v + "</b>";
const day = (iso) => Number(String(iso).slice(8, 10)) + " " + (MM[Number(String(iso).slice(5, 7)) - 1] || "");
const wday = (iso) => { const w = WD[new Date(iso + "T00:00:00Z").getUTCDay()]; return w[0].toUpperCase() + w.slice(1); };
export const plus = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const pl = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
const tasksN = (n) => n + " " + pl(n, "задача", "задачи", "задач"), stagesN = (n) => n + " " + pl(n, "этап", "этапа", "этапов");
const tkDay = (ts) => { const t = Date.parse(String(ts || "")); return Number.isNaN(t) ? "" : new Date(t + 5 * 3600e3).toISOString().slice(0, 10); };   // день по Ташкенту
const go = (text, to) => appBtn({ text, to }), kb = (...rows) => ({ inline_keyboard: rows.filter(Boolean).map((r) => (Array.isArray(r) ? r : [r])) });
const top = (rows, n) => rows.length > n ? [...rows.slice(0, n), "и ещё " + (rows.length - n)] : rows;
const ppl = (t) => { const ids = [t.assignee_id, ...(Array.isArray(t.assignees) ? t.assignees : [])].filter(Boolean).map(String); return [...new Set(ids)]; };

/* ——— Итог дня. x: {today, agency, tasks (открытые и закрытые за 14 дней), stages, people: [{id, name, work}]} ——— */
export function evening(x) {
  const name = (id) => !id ? "без исполнителя" : cut((x.people.find((p) => p.id === id) || {}).name || "бывший сотрудник", 40), t0 = x.today;
  const done = x.tasks.filter((t) => t.status === "done" && tkDay(t.completed_at) === t0), st = x.stages.filter((s) => s.status === "done" && tkDay(s.completed_at) === t0);
  const slip = x.tasks.filter((t) => t.status !== "done" && t.due_date === t0), slipSt = x.stages.filter((s) => s.status !== "done" && s.due_date === t0);
  if (!done.length && !st.length && !slip.length && !slipSt.length) return null;                                 // день прошёл без событий — не пишем
  const by = {}; done.forEach((t) => { const k = t.assignee_id || ""; by[k] = (by[k] || 0) + 1; });
  const busy = new Set(x.tasks.filter((t) => t.status !== "done").flatMap(ppl)), free = x.people.filter((p) => p.work && !busy.has(p.id));
  const line = (t) => cut(t.title || "Без названия") + ([t.project, t.assignee_id && (x.people.find((p) => p.id === t.assignee_id) || {}).name].some(Boolean) ? " <i>(" + [t.project && cut(t.project, 40), t.assignee_id && name(t.assignee_id)].filter(Boolean).join(", ") + ")</i>" : "");
  return { text: card(B("Итог дня") + "\n" + wday(t0) + ", " + day(t0) + "\n" + esc(x.agency || ""),
    section(DOT.green, "Закрыли: " + [done.length && tasksN(done.length), st.length && stagesN(st.length)].filter(Boolean).join(", "), [...Object.keys(by).sort((a, b) => by[b] - by[a]).map((k) => name(k) + ": " + B(by[k])), ...top(st.map((s) => "Этап: " + cut(s.project, 40) + ", " + cut(s.name)), 5)]),
    !done.length && !st.length && title(DOT.gray, "Сегодня ничего не закрыли"),
    section(DOT.red, "Не успели сегодня: " + (slip.length + slipSt.length), top([...slipSt.map((s) => "Этап: " + cut(s.project, 40) + ", " + cut(s.name)), ...slip.map(line)], 12)),
    !slip.length && !slipSt.length && title(DOT.green, "Всё, что было на сегодня, сделано"),
    section(DOT.gray, "Без задач: " + free.length, top(free.map((p) => cut(p.name, 40)), 10))),
  kb: kb(slip.length + slipSt.length ? go("Открыть Планёрку", { section: "planner" }) : null, free.length || done.length ? go("Загрузка команды", { section: "team" }) : null) };
}

/* ——— Контент на завтра: из контент-плана каждого проекта ———
   Дата — колонка с типом «дата», в названии которой «публикац» (дата съёмок — не она). Тема, тип и статус — по названиям
   колонок. «Готовый пост» (системная колонка публикации) заполнен — вышло; статус «Готово»/«Опубликовано» — готово. */
const low = (s) => String(s || "").toLowerCase().replace(/ё/g, "е");
const val = (r, c) => { const v = c && r && r.c ? r.c[c.id] : null; return v === true ? "да" : v && typeof v === "object" ? String(v.v ?? v.t ?? v.url ?? "") : String(v ?? "").trim(); };
export function planPosts(data, from, to = from) {
  const out = [];
  for (const sh of (data && Array.isArray(data.sheets) ? data.sheets : [])) {
    if (!sh || sh.hidden === true || !Array.isArray(sh.cols) || !Array.isArray(sh.rows)) continue;
    const cols = sh.cols.filter((c) => c && c.id), C = (f) => cols.find(f), nm = (c) => low(c.name);
    const dt = C((c) => c.type === "date" && /публикац|выход/.test(nm(c))) || (cols.filter((c) => c.type === "date").length === 1 ? C((c) => c.type === "date" && !/съем|срок|дедлайн/.test(nm(c))) : null); if (!dt) continue;
    const tm = C((c) => /тема|назван|заголов/.test(nm(c))) || C((c) => c.type === "text" || c.type === "long"), tp = C((c) => c.type === "select" && /тип|формат/.test(nm(c))), stt = C((c) => c.type === "select" && /статус/.test(nm(c)));
    const pub = C((c) => c.sys === "pub") || C((c) => (c.type === "check" || c.type === "link") && /готов\S* пост|статус публикац/.test(nm(c)));
    for (const r of sh.rows) { const d = val(r, dt).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < from || d > to) continue;
      const s = val(r, stt), p = val(r, pub), done = (!!p && p !== "https://" && p !== "false") || /опубликован|вышл/.test(low(s));
      out.push({ date: d, sheet_id: sh.id, sheet: sh.name, title: val(r, tm) || "Без темы", type: val(r, tp), status: s, published: done, ready: done || /^готов/.test(low(s)) }); }
  }
  return out;
}
/* x: {today, agency, plans: [{project_id, project, data}]} */
export function content(x) {
  const t = plus(x.today, 1), P = x.plans.map((p) => ({ ...p, posts: planPosts(p.data, t) })).filter((p) => p.posts.length).sort((a, b) => String(a.project).localeCompare(String(b.project), "ru"));
  if (!P.length) return null;
  const all = P.flatMap((p) => p.posts), miss = all.filter((p) => !p.ready).length;
  const what = (p) => (p.type ? cut(p.type[0].toUpperCase() + p.type.slice(1).toLowerCase(), 24) + ": " : "") + cut(p.title, 70);
  const grp = (ready) => P.map((p) => ({ n: p.project, a: p.posts.filter((z) => z.ready === ready) })).filter((g) => g.a.length).map((g) => [B(cut(g.n, 50)), ...top(g.a.map((p) => "▸ " + what(p) + (ready ? "" : " <i>(" + (p.status ? cut(p.status.toLowerCase(), 40) : "статус не указан") + ")</i>")), 6)]);
  const two = P.filter((p) => p.posts.some((z) => !z.ready)).slice(0, 3);
  return { text: card(B("Контент на завтра") + "\n" + wday(t) + ", " + day(t) + "\n" + esc(x.agency || ""),
    miss ? title(DOT.red, "Ещё не готово: " + miss + " из " + all.length) + "\n" + quote(spaced(grp(false).slice(0, 12)), false) : title(DOT.green, "Всё готово, публикаций: " + all.length),
    all.length > miss && title(DOT.green, "Готово: " + (all.length - miss)) + "\n" + quote(spaced(grp(true).slice(0, 12)))),
  kb: kb(...(two.length ? two : P.slice(0, 3)).map((p) => go("План: " + String(p.project).slice(0, 40), { p: p.project_id, t: "content", sh: p.posts[0].sheet_id }))) };
}

/* ——— Итог недели: последние 7 дней против 7 дней до них. Деньги — finMonthMath, та же формула, что у «Финансов» ——— */
const diff = (a, b, f = String) => a === b ? "как на прошлой" : (a > b ? "больше" : "меньше") + " на " + f(Math.abs(a - b));
/* Куда ушли часы — блок «Циклов» в итоге недели: владельцу и директору (x.hours есть только у них). Правила те же, что на экране: отрезок режем
   по полуночи Ташкента, длиннее 8 часов и не подтверждён — похож на забытый таймер и не считается, убавленное руками снимаем с последних
   отрезков задачи. Норма недели — месячная × 12 / 52. Прошлую неделю сравниваем, только если журнал в ней уже был полный (с 03.01.2027) */
const LOG_FROM = "2027-01-03", LONG = 28800, hrs = (s) => { const h = s / 3600; return h < .95 ? String(Math.round(h * 10) / 10).replace(".", ",") : String(Math.round(h)); };
export function hoursOf(runs, from, to) {
  const a = Date.parse(from + "T00:00:00Z") - 5 * 3600e3, b = Date.parse(plus(to, 1) + "T00:00:00Z") - 5 * 3600e3, by = {}, o = { sec: 0, type: {}, who: {} };
  for (const r of runs) (by[r.task_id] = by[r.task_id] || []).push({ ...r, t: Date.parse(r.started_at), sec: Number(r.sec) || 0 });
  for (const k of Object.keys(by)) { const L = []; by[k].sort((p, q) => p.t - q.t).forEach((r) => { if (r.sec >= 0) { L.push(r); return; } let v = -r.sec; for (let i = L.length - 1; i >= 0 && v > 0; i--) { const d = Math.min(v, L[i].sec); L[i].sec -= d; v -= d; } });
    for (const r of L) { if (r.sec > LONG && !r.checked_at) continue; const s = Math.max(0, Math.min(r.t + r.sec * 1000, b) - Math.max(r.t, a)) / 1000; if (!s) continue; o.sec += s; o.type[r.type_id || ""] = (o.type[r.type_id || ""] || 0) + s; if (r.who) o.who[r.who] = (o.who[r.who] || 0) + s; } }
  return o;
}
function hoursPart(x, from, to, pFrom, pTo) {
  const H = x.hours; if (!H) return [];
  const a = hoursOf(H.runs, from, to), p = pFrom >= LOG_FROM ? hoursOf(H.runs, pFrom, pTo) : null, N = (v) => Math.round(v / 3600), f = (n) => String(n) + " ч", nm = (id) => id ? H.types[id] || "Тип удалён" : "Без типа";
  const load = (id) => Math.round(a.who[id] / ((Number(H.norms[id]) || 120) * 3600 * 12 / 52) * 100), busy = x.people.filter((q) => a.who[q.id] > 0).sort((q, z) => load(z.id) - load(q.id))[0];
  const wait = {}; x.tasks.filter((t) => t.status === "review" && t.review_kind === "client" && t.review_started).forEach((t) => { const k = t.project || "Без проекта", d = Math.floor((Date.parse(x.now) - Date.parse(t.review_started)) / 864e5); wait[k] = wait[k] || { n: 0, d: 0 }; wait[k].n++; wait[k].d = Math.max(wait[k].d, d); });
  const W = Object.keys(wait).sort((q, z) => wait[z].d - wait[q].d), cnt = W.reduce((s, k) => s + wait[k].n, 0);
  return [a.sec >= 360 && section(DOT.green, "Куда ушли часы: " + hrs(a.sec), [...top(Object.keys(a.type).sort((q, z) => a.type[z] - a.type[q]).map((k) => cut(nm(k), 30) + ": " + B(hrs(a.type[k])) + (p ? ", " + diff(N(a.type[k]), N(p.type[k] || 0), f) : "")), 4), busy && "Больше всех занят " + cut(busy.name, 40) + ": " + B(load(busy.id) + "%") + " нормы"], false),
    cnt && section(DOT.yellow, "Ждут ответа клиента: " + cnt, top(W.map((k) => cut(k, 40) + ": " + (wait[k].d < 1 ? "с сегодняшнего дня" : wait[k].d + " " + pl(wait[k].d, "день", "дня", "дней"))), 5), false)];
}
export function week(x) {
  const to = x.today, from = plus(to, -6), pTo = plus(from, -1), pFrom = plus(from, -7), inW = (ts, a, b) => { const d = tkDay(ts); return d >= a && d <= b; };
  const T = (a, b) => x.tasks.filter((t) => t.status === "done" && inW(t.completed_at, a, b)), S = (a, b) => x.stages.filter((s) => s.status === "done" && inW(s.completed_at, a, b));
  const t1 = T(from, to), t2 = T(pFrom, pTo), s1 = S(from, to), s2 = S(pFrom, pTo), late = x.stages.filter((s) => s.status !== "done" && s.due_date && s.due_date < to), od = x.tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < to);
  if (x.fin) finLoad(x.fin);                                                     // формула смотрит и на конверты: им нужны все операции, а не две недели
  const m = x.fin ? [finMonthMath(x.fin.ops, { from, to }, { today: to }), finMonthMath(x.fin.ops, { from: pFrom, to: pTo }, { today: to })] : null, mon = m && (m[0].ops || m[1].ops);
  const hp = hoursPart(x, from, to, pFrom, pTo).filter(Boolean); if (!t1.length && !t2.length && !s1.length && !s2.length && !mon && !hp.length) return null;
  const by = {}; t1.forEach((t) => ppl(t).forEach((k) => { by[k] = (by[k] || 0) + 1; })); const nm = (id) => (x.people.find((p) => p.id === id) || {}).name;
  const best = Object.keys(by).filter(nm).sort((a, b) => by[b] - by[a] || String(nm(a)).localeCompare(String(nm(b)))).slice(0, 3), pr = {}; t1.forEach((t) => { if (t.project) pr[t.project] = (pr[t.project] || 0) + 1; });
  const row = (h, a, b) => h + ": " + B(money(a)) + ", " + diff(a, b, money);
  return { text: card(B("Итог недели") + "\n" + day(from) + " – " + day(to) + "\n" + esc(x.agency || ""),
    mon && section(DOT[m[0].rest >= 0 ? "green" : "red"], "Деньги, сум", [row("Пришло", m[0].income, m[1].income), row("Ушло", m[0].expense, m[1].expense), "Осталось: " + B((m[0].rest < 0 ? "−" : "") + money(Math.abs(m[0].rest)))], false),
    section(DOT.green, "Сделано", ["Задач: " + B(t1.length) + ", " + diff(t1.length, t2.length), "Этапов: " + B(s1.length) + ", " + diff(s1.length, s2.length), ...top(Object.keys(pr).sort((a, b) => pr[b] - pr[a]).map((k) => "▸ " + cut(k, 40) + ": " + pr[k]), 5)], false),
    ...hp,
    section(DOT.yellow, "Лучшие по закрытым задачам", best.map((k, i) => (i + 1) + ". " + cut(nm(k), 40) + ": " + B(by[k])), false),
    (late.length || od.length) && section(DOT.red, "Переходит с просрочкой", [od.length && "Задач: " + B(od.length), late.length && "Этапов: " + B(late.length), ...top(late.map((s) => "▸ " + cut(s.project, 40) + ": " + cut(s.name) + ", " + nd(daysTo(s.due_date, to))), 5)], false)),
  kb: kb(mon ? go("Открыть финансы", { section: "finance" }) : null, hp.length ? go("Открыть Циклы", { section: "cycles" }) : null, go("Статистика команды", { section: "stats" }), od.length ? go("Просроченные задачи", { section: "over" }) : null) };
}

/* ——— Неделя клиентам: руководитель выбирает, кому отправить; сам бот клиенту не пишет (tg-webhook/week.mjs).
   list: [{id, project, done, next, wait}] — проекты с группой, где есть что рассказать ——— */
export function clients(x) {
  if (!x.list.length) return null;
  return { text: card(B("Итоги недели для клиентов") + "\n" + esc(x.agency || ""), quote(top(x.list.map((p) => B(cut(p.project, 40)) + ": сделано " + p.done + ", дальше " + p.next + (p.wait ? ", ждём ответа " + p.wait : "")), 12), false),
    "Нажмите проект: покажу текст, и вы решите, отправлять ли."), kb: { inline_keyboard: x.list.slice(0, 12).map((p) => [{ text: String(p.project).slice(0, 50), callback_data: "cw:p:" + p.id }]) } };
}
/* журнал работы за две недели, названия типов и нормы — для блока «Куда ушли часы» */
export async function hoursLoad(sb, ag, today) {
  const since = new Date(Date.parse(plus(today, -14) + "T00:00:00Z") - 21 * 3600e3).toISOString();
  const [runs, types, norms] = await Promise.all([all(() => sb.from("task_runs").select("id,task_id,who,started_at,sec,checked_at,project_tasks!inner(agency_id,type_id)").eq("project_tasks.agency_id", ag.id).gte("started_at", since).order("id")),
    all(() => sb.from("task_types").select("id,name").eq("agency_id", ag.id).order("id")), all(() => sb.from("work_norms").select("member_id,hours").eq("agency_id", ag.id).order("member_id"))]);
  return { runs: runs.map((r) => ({ task_id: r.task_id, who: r.who, started_at: r.started_at, sec: r.sec, checked_at: r.checked_at, type_id: r.project_tasks?.type_id || "" })), types: Object.fromEntries(types.map((t) => [t.id, t.name])), norms: Object.fromEntries(norms.map((n) => [n.member_id, n.hours])) };
}
/* ——— данные агентства. what: content — только планы; иначе — задачи и этапы за две недели ——— */
const all = allRows;
export async function digestLoad(sb, ag, today, what) {
  const projects = await all(() => sb.from("projects").select("id,name,status,own").eq("agency_id", ag.id).order("id")), live = projects.filter((p) => p.status === "active"), nm = Object.fromEntries(projects.map((p) => [p.id, p.name])), base = { today, now: new Date().toISOString(), agency: ag.name };
  if (what === "content") { const plans = await byIds(live.map((p) => p.id), (part) => sb.from("content_plans").select("project_id,data").in("project_id", part).order("project_id")); return { ...base, plans: plans.map((p) => ({ ...p, project: nm[p.project_id] || "Проект" })) }; }
  const since = new Date(Date.parse(plus(today, -14) + "T00:00:00Z") - 5 * 3600e3).toISOString(), ids = projects.filter((p) => !p.own).map((p) => p.id), mine = new Set(projects.filter((p) => p.own).map((p) => p.id)), on = new Set(live.filter((p) => !p.own).map((p) => p.id)), TC = "id,title,status,due_date,completed_at,assignee_id,assignees,project_id,review_kind,review_started", SC = "id,name,status,due_date,completed_at,project_id";
  const [open, done, s1, s2, people] = await Promise.all([
    all(() => sb.from("project_tasks").select(TC).eq("agency_id", ag.id).neq("status", "done").order("id")), all(() => sb.from("project_tasks").select(TC).eq("agency_id", ag.id).eq("status", "done").gte("completed_at", since).order("id")),
    byIds(ids, (part) => sb.from("project_stages").select(SC).in("project_id", part).neq("status", "done").not("due_date", "is", null).order("id")), byIds(ids, (part) => sb.from("project_stages").select(SC).in("project_id", part).eq("status", "done").gte("completed_at", since).order("id")),
    all(() => sb.from("profiles").select("id,full_name,role,is_director").eq("agency_id", ag.id).in("role", ["agency_owner", "member"]).is("archived_at", null).order("id"))]);
  /* открытое — только в живых проектах и дела агентства: закрытый проект никого не ждёт. Свой проект агентства в общие цифры не входит */
  const alive = (r) => !r.project_id || on.has(r.project_id), P = (r) => ({ ...r, project: r.project_id ? nm[r.project_id] || "" : "" });
  return { ...base, tasks: open.filter(alive).concat(done.filter((r) => !mine.has(r.project_id))).map(P), stages: s1.filter(alive).concat(s2).map(P), people: people.map((p) => ({ id: p.id, name: p.full_name || "Без имени", work: p.role === "member" && !p.is_director })) };
}
