// tg-cron · сводки руководителю: «Контент на завтра» (18:00), «Итог дня» (19:00), «Итог недели» (пятница, 20:00).
// Чистые функции: что писать. Данные — digestLoad ниже, кому — wants() из owner.mjs, проверка — tests/probe_tgdigest.js.
// Сказать нечего — null: пустых сообщений бот не шлёт.
import { appBtn } from "../_shared/open.mjs";
import { DOT, card, quote, section, spaced, title } from "../_shared/fmt.mjs";
import { finLoad, finMonthMath } from "../tg-webhook/fin_core.mjs";
import { daysTo, money, nd } from "./owner.mjs";

export const HOUR_CLIENTS = 17, HOUR_CONTENT = 18, HOUR_EVENING = 19, HOUR_WEEK = 20, FRIDAY = 5;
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
export function week(x) {
  const to = x.today, from = plus(to, -6), pTo = plus(from, -1), pFrom = plus(from, -7), inW = (ts, a, b) => { const d = tkDay(ts); return d >= a && d <= b; };
  const T = (a, b) => x.tasks.filter((t) => t.status === "done" && inW(t.completed_at, a, b)), S = (a, b) => x.stages.filter((s) => s.status === "done" && inW(s.completed_at, a, b));
  const t1 = T(from, to), t2 = T(pFrom, pTo), s1 = S(from, to), s2 = S(pFrom, pTo), late = x.stages.filter((s) => s.status !== "done" && s.due_date && s.due_date < to), od = x.tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < to);
  if (x.fin) finLoad(x.fin);                                                     // формула смотрит и на конверты: им нужны все операции, а не две недели
  const m = x.fin ? [finMonthMath(x.fin.ops, { from, to }, { today: to }), finMonthMath(x.fin.ops, { from: pFrom, to: pTo }, { today: to })] : null, mon = m && (m[0].ops || m[1].ops);
  if (!t1.length && !t2.length && !s1.length && !s2.length && !mon) return null;
  const by = {}; t1.forEach((t) => ppl(t).forEach((k) => { by[k] = (by[k] || 0) + 1; })); const nm = (id) => (x.people.find((p) => p.id === id) || {}).name;
  const best = Object.keys(by).filter(nm).sort((a, b) => by[b] - by[a] || String(nm(a)).localeCompare(String(nm(b)))).slice(0, 3), pr = {}; t1.forEach((t) => { if (t.project) pr[t.project] = (pr[t.project] || 0) + 1; });
  const row = (h, a, b) => h + ": " + B(money(a)) + ", " + diff(a, b, money);
  return { text: card(B("Итог недели") + "\n" + day(from) + " – " + day(to) + "\n" + esc(x.agency || ""),
    mon && section(DOT[m[0].rest >= 0 ? "green" : "red"], "Деньги, сум", [row("Пришло", m[0].income, m[1].income), row("Ушло", m[0].expense, m[1].expense), "Осталось: " + B((m[0].rest < 0 ? "−" : "") + money(Math.abs(m[0].rest)))], false),
    section(DOT.green, "Сделано", ["Задач: " + B(t1.length) + ", " + diff(t1.length, t2.length), "Этапов: " + B(s1.length) + ", " + diff(s1.length, s2.length), ...top(Object.keys(pr).sort((a, b) => pr[b] - pr[a]).map((k) => "▸ " + cut(k, 40) + ": " + pr[k]), 5)], false),
    section(DOT.yellow, "Лучшие по закрытым задачам", best.map((k, i) => (i + 1) + ". " + cut(nm(k), 40) + ": " + B(by[k])), false),
    (late.length || od.length) && section(DOT.red, "Переходит с просрочкой", [od.length && "Задач: " + B(od.length), late.length && "Этапов: " + B(late.length), ...top(late.map((s) => "▸ " + cut(s.project, 40) + ": " + cut(s.name) + ", " + nd(daysTo(s.due_date, to))), 5)], false)),
  kb: kb(mon ? go("Открыть финансы", { section: "finance" }) : null, go("Статистика команды", { section: "stats" }), od.length ? go("Просроченные задачи", { section: "over" }) : null) };
}

/* ——— Неделя клиентам: руководитель выбирает, кому отправить; сам бот клиенту не пишет (tg-webhook/week.mjs).
   list: [{id, project, done, next, wait}] — проекты с группой, где есть что рассказать ——— */
export function clients(x) {
  if (!x.list.length) return null;
  return { text: card(B("Итоги недели для клиентов") + "\n" + esc(x.agency || ""), quote(top(x.list.map((p) => B(cut(p.project, 40)) + ": сделано " + p.done + ", дальше " + p.next + (p.wait ? ", ждём ответа " + p.wait : "")), 12), false),
    "Нажмите проект: покажу текст, и вы решите, отправлять ли."), kb: { inline_keyboard: x.list.slice(0, 12).map((p) => [{ text: String(p.project).slice(0, 50), callback_data: "cw:p:" + p.id }]) } };
}
/* что и когда: ключ — он же выключатель в профиле и отметка «уже писали» */
export function dueDigests(hour, iso) {
  const fri = new Date(iso + "T00:00:00Z").getUTCDay() === FRIDAY;
  return [hour === HOUR_CLIENTS && fri && "owner_clients", hour === HOUR_CONTENT && "owner_content", hour === HOUR_EVENING && "owner_evening", hour === HOUR_WEEK && fri && "owner_week"].filter(Boolean);
}

/* ——— данные агентства. what: content — только планы; иначе — задачи и этапы за две недели ——— */
async function all(q) { const out = []; for (let i = 0; ; i += 1000) { const { data, error } = await q().range(i, i + 999); if (error) throw new Error(error.message); out.push(...(data || [])); if (!data || data.length < 1000) return out; } }
export async function digestLoad(sb, ag, today, what) {
  const projects = await all(() => sb.from("projects").select("id,name,status").eq("agency_id", ag.id).order("id")), live = projects.filter((p) => p.status === "active"), nm = Object.fromEntries(projects.map((p) => [p.id, p.name])), base = { today, agency: ag.name };
  if (what === "content") { const ids = live.map((p) => p.id), plans = ids.length ? await all(() => sb.from("content_plans").select("project_id,data").in("project_id", ids).order("project_id")) : []; return { ...base, plans: plans.map((p) => ({ ...p, project: nm[p.project_id] || "Проект" })) }; }
  const since = new Date(Date.parse(plus(today, -14) + "T00:00:00Z") - 5 * 3600e3).toISOString(), ids = projects.map((p) => p.id), on = new Set(live.map((p) => p.id)), TC = "id,title,status,due_date,completed_at,assignee_id,assignees,project_id", SC = "id,name,status,due_date,completed_at,project_id";
  const [open, done, s1, s2, people] = await Promise.all([
    all(() => sb.from("project_tasks").select(TC).eq("agency_id", ag.id).neq("status", "done").order("id")), all(() => sb.from("project_tasks").select(TC).eq("agency_id", ag.id).eq("status", "done").gte("completed_at", since).order("id")),
    ids.length ? all(() => sb.from("project_stages").select(SC).in("project_id", ids).neq("status", "done").not("due_date", "is", null).order("id")) : [], ids.length ? all(() => sb.from("project_stages").select(SC).in("project_id", ids).eq("status", "done").gte("completed_at", since).order("id")) : [],
    all(() => sb.from("profiles").select("id,full_name,role,is_director").eq("agency_id", ag.id).in("role", ["agency_owner", "member"]).is("archived_at", null).order("id"))]);
  /* открытое — только в живых проектах и дела агентства: закрытый проект никого не ждёт */
  const alive = (r) => !r.project_id || on.has(r.project_id), P = (r) => ({ ...r, project: r.project_id ? nm[r.project_id] || "" : "" });
  return { ...base, tasks: open.filter(alive).concat(done).map(P), stages: s1.filter(alive).concat(s2).map(P), people: people.map((p) => ({ id: p.id, name: p.full_name || "Без имени", work: p.role === "member" && !p.is_director })) };
}
