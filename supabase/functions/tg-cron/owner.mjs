// tg-cron · «Утро владельца» и «Тревоги». Чистые функции: что писать и кому. Сеть и база — ownerLoad и index.ts,
// проверка — tests/probe_ownerdigest.js. Деньги — finDigest (те же функции, что в кабинете и в ответах бота).
//
// Утро — раз в день в 09:00. Тревога — сразу, но не чаще трёх в день, с 10 до 20, и повторяется, только когда стало хуже:
// у каждой есть ступень (step), и одна ступень об одном деле приходит один раз. Давнее (старше месяца) — в утре одной строкой.
import { appBtn } from "../_shared/open.mjs";
import { DOT, card, quote, section, spaced, title } from "../_shared/fmt.mjs";
import { finDigest } from "../tg-webhook/fin_digest.mjs";

export const MAX_ALERTS = 3, OLD = 30, HOUR_MORNING = 9, HOUR_FROM = 10, HOUR_TO = 20;
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const WD = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const esc = (s) => String(s ?? "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
const cut = (s, n = 60) => { const t = String(s ?? "").trim(); return esc(t.length > n ? t.slice(0, n - 1) + "…" : t); };
export const money = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const day = (iso) => Number(String(iso).slice(8, 10)) + " " + (MM[Number(String(iso).slice(5, 7)) - 1] || "");
const ts = (iso) => Date.parse(String(iso).slice(0, 10) + "T00:00:00Z");
export const daysTo = (from, to) => Math.round((ts(to) - ts(from)) / 864e5);
const pl = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
export const nd = (n) => n + " " + pl(n, "день", "дня", "дней");
const tk = (iso) => new Date(Date.parse(iso) + 5 * 3600e3).toISOString();                 // время базы → ташкентское
const go = (text, to) => appBtn({ text, to });

/* Кому: владельцу — если не выключил, директору — только если включил сам. */
export function wants(p, key) {
  if (!p || p.archived_at || !/^[1-9]\d{0,15}$/.test(String(p.tg_user_id || ""))) return false;
  const v = (p.tg_settings && typeof p.tg_settings === "object" ? p.tg_settings : {})[key];
  return p.role === "agency_owner" ? v !== false : p.role === "member" && !!p.is_director && v === true;
}

/* Хватит ли денег: идём по дням без единой оплаты клиента. Провалились ниже нуля — смотрим, спасут ли ожидаемые оплаты. */
export function cashGap(g) {
  const m = g && g.деньги_сейчас; if (!m) return null;
  const ev = (g.ближайшие_платежи_30_дней || []).map((x) => ({ d: x.дата, out: x.поток === "уйдёт", sum: Number(x.сумма) || 0, name: x.что }));
  const days = [...new Set(ev.map((e) => e.d))].sort(), start = Number(m.оборотные_без_резерва_и_фонда) || 0;
  let solo = start, all = start, hit = null, worst = 0;
  for (const d of days) {
    const o = ev.filter((e) => e.d === d && e.out).reduce((s, e) => s + e.sum, 0), i = ev.filter((e) => e.d === d && !e.out).reduce((s, e) => s + e.sum, 0);
    solo -= o; all -= o; if (all < 0) worst = Math.min(worst, all);                        // в один день сначала уходит, потом приходит
    if (solo < 0 && !hit) hit = { date: d, need: o, have: start };
    all += i;
  }
  if (!hit) return null;
  return { ...hit, short: worst < 0 ? -worst : 0, on: ev.filter((e) => !e.out && e.d < hit.date) };
}
const payers = (g) => g.on.slice(0, 3).map((x) => cut(x.name, 40) + " " + money(x.sum)).join(", ") + (g.on.length > 3 ? " и ещё " + (g.on.length - 3) : "");

const B = (v) => "<b>" + v + "</b>";
const list = (a, n, f) => a.slice(0, n).map(f).join(", ") + (a.length > n ? " и ещё " + (a.length - n) : "");
const live = (x) => (x.stages || []).map((s) => ({ ...s, late: daysTo(s.due_date, x.today) })).filter((s) => s.late > 0).sort((a, b) => b.late - a.late);
const overdue = (x) => (x.tasks || []).filter((t) => t.status !== "done" && t.due_date && daysTo(t.due_date, x.today) > 0);

/* Порядок — по срочности: «Решить сегодня», «Под угрозой», «Сегодня по плану», внизу подробности списками.
   x — см. ownerLoad; x.money: null — раздел закрыт этому человеку, x.moneyHint — можно подсказать, как открыть */
export function morning(x) {
  const btn = [], name = (id) => cut((x.people || {})[id] || "без исполнителя", 40), wd = new Date(ts(x.today)).getUTCDay(), g = x.money, sum = (a) => a.reduce((s, i) => s + (Number(i.сумма) || 0), 0);
  const now = [], risk = [], more = [], N = 10, rows = (head, a, f) => a.length && more.push([B(head), ...a.slice(0, N).map(f), a.length > N && "и ещё " + (a.length - N)].filter(Boolean));
  let free = "";
  if (g) {
    const m = g.деньги_сейчас || {}, debt = (g.кто_должен || []).slice().sort((a, b) => b.долг - a.долг), pays = g.ближайшие_платежи_30_дней || [];
    const late = pays.filter((p) => p.просрочен), due = pays.filter((p) => p.дата === x.today && p.поток === "уйдёт"), gap = cashGap(g), what = (a) => list(a, 3, (p) => cut(p.что, 40));
    free = "Свободно: " + B(money(m.свободно_можно_тратить) + " сум");
    if (due.length) now.push("Оплатить сегодня " + B(money(sum(due))) + ": " + what(due));
    if (late.length) now.push("Вы не оплатили " + B(money(sum(late))) + ": " + what(late));
    if (gap) (daysTo(x.today, gap.date) <= 3 ? now : risk).push((gap.date === x.today ? "Сегодня" : day(gap.date)) + " уйдёт " + B(money(gap.need)),
      gap.short ? "Не хватит " + B(money(gap.short)) + ", даже если клиенты заплатят вовремя" : "Хватит, только если вовремя заплатят: " + payers(gap));
    if (debt.length) risk.push("Вам должны " + B(money(debt.reduce((s, d) => s + d.долг, 0))));
    rows("Должны вам", debt, (d) => cut(d.что, 40) + ": " + money(d.долг) + ", " + nd(d.дней_просрочки));
    if (debt.length) btn.push(go("Кто должен", { section: "finance" })); else if (gap || due.length || late.length) btn.push(go("Открыть платежи", { section: "pay" }));
  } else if (x.moneyHint && wd === 1) free = "Деньги не показываю: включите «Деньги в Telegram» в «Финансах».";

  const rv = (x.tasks || []).filter((t) => t.status === "review" && t.review_kind !== "client" && (!t.review_by || t.review_by === x.me));
  if (rv.length) now.push(rv.length === 1 ? "Проверить: «" + cut(rv[0].title, 50) + "»" : "Проверить " + B(rv.length + " " + pl(rv.length, "работу", "работы", "работ")));
  if (rv.length > 1) rows("Ждут вашей проверки", rv, (t) => cut(t.title, 60));

  const ct = (x.contracts || []).map((c) => ({ ...c, left: daysTo(x.today, c.end_date) })).filter((c) => c.left <= 14).sort((a, b) => a.left - b.left);
  const till = (c) => cut(c.project, 40) + ": договор " + (c.left < 0 ? "закончился " + day(c.end_date) + ", а работа идёт" : c.left ? "кончается через " + nd(c.left) : "кончается сегодня");
  for (const [to, a] of [[now, ct.filter((c) => c.left <= 3)], [risk, ct.filter((c) => c.left > 3)]]) { to.push(...a.slice(0, 3).map(till)); if (a.length > 3) to.push("Ещё договоров: " + (a.length - 3)); }

  const od = overdue(x), by = {}; od.forEach((t) => { const k = t.assignee_id || ""; by[k] = (by[k] || 0) + 1; });
  const who = Object.keys(by).sort((a, b) => by[b] - by[a]), st = live(x), fresh = st.filter((s) => s.late <= OLD), old = st.filter((s) => s.late > OLD), wait = x.silent || [];
  if (od.length) { risk.push(od.length === 1 ? "Просрочена " + B("1 задача") + ": " + name(who[0]) : "Просрочено " + B(od.length + " " + pl(od.length, "задача", "задачи", "задач"))); btn.push(go("Просроченные задачи", { section: "over" })); }
  if (fresh.length) risk.push(fresh.length === 1 ? "Просрочен этап: " + cut(fresh[0].project, 40) + ", «" + cut(fresh[0].name, 50) + "», " + nd(fresh[0].late) : "Просрочено " + B(fresh.length + " " + pl(fresh.length, "этап", "этапа", "этапов")));
  if (wait.length) risk.push(wait.length === 1 ? "Ждём ответа клиента: " + cut(wait[0].project, 40) + ", " + nd(wait[0].days) : "Ждём ответа " + B(wait.length + " " + pl(wait.length, "клиента", "клиентов", "клиентов")));
  if (od.length > 1) rows("Просроченные задачи", who, (k) => name(k) + ": " + by[k]);
  const stg = (s) => cut(s.project, 40) + ": " + cut(s.name, 50) + ", " + nd(s.late);
  if (fresh.length > 1) rows("Просроченные этапы", fresh, stg);
  rows("Просрочены больше месяца", old, stg);
  if (wait.length > 1) rows("Клиенты молчат", wait, (a) => cut(a.project, 40) + ", " + nd(a.days));
  if (rv.length) btn.push(rv.length === 1 && rv[0].project_id ? go("Проверить работу", { p: rv[0].project_id, task: rv[0].id, t: "mat" }) : go("Ждёт вас", { section: "review" }));

  const bk = (x.bookings || []).slice().sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at))), wday = WD[wd];
  const text = card(B(x.head || "Доброе утро") + "\n" + wday[0].toUpperCase() + wday.slice(1) + ", " + day(x.today) + "\n" + esc(x.agency || "") + (free ? "\n\n" + free : ""),
    section(DOT.red, "Решить сегодня", now, false), section(DOT.yellow, "Под угрозой", risk, false), !now.length && !risk.length && title(DOT.green, "Срочного нет"),
    bk.length ? section(DOT.green, "Расписание на сегодня", [...bk.slice(0, 6).map((b) => (b.all_day ? "Весь день" : B(tk(b.starts_at).slice(11, 16))) + "  " + cut(b.title || "без названия", 40)), bk.length > 6 && "и ещё " + (bk.length - 6)], false) : "Встреч и съёмок сегодня нет",
    more.length && title("", "Подробнее") + "\n" + quote(spaced(more), true));
  return { text, kb: { inline_keyboard: (btn.length ? btn : [go("Открыть кабинет", {})]).map((b) => [b]) } };
}

/* Тревоги по важности. id — о чём (для отметки «уже писали»), key — ступень и период: стало хуже — ключ другой. */
export function alerts(x) {
  const a = [], g = x.money, t = x.today, pid = (n) => (x.projects || []).find((p) => p.name === n)?.id || "";
  /* hot — красная точка: деньги и то, что кончилось или кончается на днях */
  const add = (hot, w, id, step, per, head, body, rows) => a.push({ w, id, step, per: String(per), text: section(hot ? DOT.red : DOT.yellow, head, body, false), kb: { inline_keyboard: rows.map((r) => [r]) } });
  if (g) {
    const gap = cashGap(g), left = gap ? daysTo(t, gap.date) : 99;
    if (gap && left <= 14) add(true, 100 - left, x.agency_id, "gap:" + (left <= 1 ? 1 : left <= 3 ? 3 : left <= 7 ? 7 : 14), gap.date, (left > 0 ? day(gap.date)[0].toUpperCase() + day(gap.date).slice(1) : "Сегодня") + " может не хватить денег",
      ["Нужно: " + B(money(gap.need)), "На счетах: " + B(money(gap.have)), gap.short ? "Не хватит " + B(money(gap.short)) + ", даже если клиенты заплатят вовремя" : "Всё держится на оплатах: " + payers(gap)], [go("Открыть платежи", { section: "pay" })]);
    for (const d of g.кто_должен || []) { const n = d.дней_просрочки; if (n < 1 || n > 60) continue;
      add(true, 60 + Math.min(20, d.долг / 1e6), pid(d.проект) || x.agency_id, "debt:" + (n < 3 ? 1 : n < 7 ? 3 : 7 * Math.floor(n / 7)), d.срок + ":" + String(d.что).slice(0, 40), cut(d.что, 60) + " не платит " + nd(n), ["Долг: " + B(money(d.долг)), "Срок был " + day(d.срок)], [go("Открыть оплату", { section: "finance" })]); }
  }
  for (const c of x.contracts || []) { const n = daysTo(t, c.end_date), to = go("Открыть проект", { p: c.project_id });
    if (n >= 0 && n <= 14) add(n <= 3, 55 - n, c.id, "contract:" + (n <= 3 ? 3 : n <= 7 ? 7 : 14), c.end_date, "Договор кончается " + (n ? "через " + nd(n) : "сегодня"), ["Клиент: " + B(cut(c.project, 60)), "Последний день: " + day(c.end_date)], [to]);
    else if (n < 0) add(true, 35, c.id, "contract:end" + Math.floor(-n / 30), c.end_date, "Договор закончился, а работа идёт", ["Клиент: " + B(cut(c.project, 60)), "Договор был до " + day(c.end_date)], [to]); }
  for (const s of x.silent || []) { if (s.days < 2) continue;
    add(false, 45, s.id, "silent:" + (s.days < 5 ? 2 : s.days < 10 ? 5 : 10), "", "Клиент молчит " + nd(s.days), ["Клиент: " + B(cut(s.project, 60)), "Ждём ответа: " + cut(s.title, 80)],
      [s.chat && { text: "Напомнить клиенту", callback_data: "nc:" + s.kind + ":" + s.id }, s.kind === "p" ? go("Открыть контент-план", { p: s.project_id, t: "content", sh: s.sheet_id }) : go("Открыть материал", s.task_id ? { p: s.project_id, task: s.task_id, t: "mat" } : { p: s.project_id, ap: s.id })].filter(Boolean)); }
  for (const s of live(x)) if (s.late <= OLD) add(false, 40 - s.late / 10, s.id, "stage:" + (s.late < 3 ? 1 : s.late < 7 ? 3 : 7), s.due_date, "Этап просрочен на " + nd(s.late), ["Проект: " + B(cut(s.project, 60)), "Этап: " + cut(s.name, 80), "Срок был " + day(s.due_date)], [go("Открыть этап", { p: s.project_id, t: "stages", st: s.id })]);
  return a.sort((p, q) => q.w - p.w);
}

/* ——— данные агентства. sb — ключ службы; деньги отдельно: их видят не все получатели ——— */
async function all(q) { const out = []; for (let i = 0; ; i += 1000) { const { data, error } = await q().range(i, i + 999); if (error) throw new Error(error.message); out.push(...(data || [])); if (!data || data.length < 1000) return out; } }
export async function ownerLoad(sb, ag, today) {
  const F = (t, c) => () => sb.from(t).select(c), projects = await all(() => F("projects", "id,name,client_id,tg_chat_id,cl_hidden")().eq("agency_id", ag.id).eq("status", "active").order("id"));
  const ids = projects.map((p) => p.id), pn = Object.fromEntries(projects.map((p) => [p.id, p])), inP = (t, c, f = (q) => q) => ids.length ? all(() => f(F(t, c)().in("project_id", ids)).order("id")) : Promise.resolve([]);
  const TC = "id,title,status,due_date,assignee_id,project_id,review_by,review_kind", d0 = new Date(ts(today) - 5 * 3600e3).toISOString(), d1 = new Date(ts(today) + 19 * 3600e3).toISOString();
  const [stages, contracts, t1, t2, appr, shares, dec, bookings, people] = await Promise.all([
    inP("project_stages", "id,name,due_date,project_id", (q) => q.neq("status", "done").lt("due_date", today)), inP("project_contracts", "id,project_id,end_date", (q) => q.not("end_date", "is", null)),
    inP("project_tasks", TC, (q) => q.neq("status", "done")), all(() => F("project_tasks", TC)().eq("agency_id", ag.id).is("project_id", null).neq("status", "done").order("id")),
    inP("task_approvals", "id,project_id,task_id,title,sent_at", (q) => q.eq("status", "pending")), inP("content_shares", "id,project_id,sheet_id,name,shared_at"),
    inP("content_approvals", "id,project_id,sheet_id,decided_at", (q) => q.in("status", ["approved", "changes"])),
    all(() => F("bookings", "id,title,starts_at,all_day,status")().eq("agency_id", ag.id).gte("starts_at", d0).lt("starts_at", d1).order("id")), all(() => F("profiles", "id,full_name")().eq("agency_id", ag.id).order("id"))]);
  const pnm = (r) => ({ ...r, project: pn[r.project_id]?.name || "Проект" }), last = {}, age = (iso) => daysTo(tk(iso).slice(0, 10), today);
  contracts.forEach((c) => { const o = last[c.project_id]; if (!o || String(c.end_date) > String(o.end_date)) last[c.project_id] = c; });   // договор продлили — считаем последний
  const hid = (p) => { try { return (typeof p.cl_hidden === "string" ? JSON.parse(p.cl_hidden) : p.cl_hidden) || []; } catch { return []; } };
  const silent = appr.filter((a) => pn[a.project_id]?.client_id || pn[a.project_id]?.tg_chat_id).map((a) => ({ kind: "a", id: a.id, title: a.title, at: a.sent_at, project_id: a.project_id, task_id: a.task_id }))
    .concat(shares.filter((s) => pn[s.project_id]?.client_id && !hid(pn[s.project_id]).includes("content") && !dec.some((d) => d.project_id === s.project_id && d.sheet_id === s.sheet_id && String(d.decided_at) >= String(s.shared_at)))
      .map((s) => ({ kind: "p", id: s.id, title: s.name, at: s.shared_at, project_id: s.project_id, sheet_id: s.sheet_id })))
    .map((s) => pnm({ ...s, days: age(s.at), chat: !!pn[s.project_id]?.tg_chat_id })).filter((s) => s.days >= 1 && s.days <= OLD).sort((a, b) => b.days - a.days);
  return { today, agency: ag.name, agency_id: ag.id, projects, stages: stages.map(pnm), contracts: Object.values(last).map(pnm), tasks: t1.concat(t2), silent,
    bookings: bookings.filter((b) => b.status !== "cancelled" && b.status !== "canceled"), people: Object.fromEntries(people.map((p) => [p.id, p.full_name])) };
}
/* все данные «Финансов» агентства; счетов нет — null */
export async function finData(sb, agId) {
  /* порядок — как у бота (finBotLoad) */
  const T = (t, by) => all(() => { let q = sb.from(t).select("*").eq("agency_id", agId); if (by) q = q.order(by); return q.order("id"); }), [accounts, ops, plans, months, envelopes, st, projects] = await Promise.all([T("fin_accounts", "sort"), T("fin_ops", "op_date"), T("fin_plans", "day_of_month"), T("fin_months", "period"), T("fin_envelopes", "sort"),
    sb.from("fin_settings").select("*").eq("agency_id", agId).limit(1), all(() => sb.from("projects").select("id,name,status,mrr").eq("agency_id", agId).order("id"))]);
  return accounts.length ? { accounts, ops, plans, months, envelopes, owners: [], projects, settings: (st.data || [])[0] || {} } : null;
}
export async function ownerMoney(sb, agId, today) { const d = await finData(sb, agId); return d ? finDigest(d, { today }) : null; }
