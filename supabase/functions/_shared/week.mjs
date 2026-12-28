// «Неделя проекта» клиенту: что сделали, что дальше, чего ждём от него. Один текст — в примере руководителю
// (tg-webhook/week.mjs) и в сообщении клиенту (tg-send). Только то, что клиент и так видит в кабинете: этапы, отчёты,
// его согласования. Закрытые ему разделы (cl_hidden) не упоминаем. Ни задач, ни денег.
import { card, quote, title } from "./fmt.mjs";
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]));
const cut = (s, n = 80) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return esc(t.length > n ? t.slice(0, n - 1) + "…" : t); };
const day = (iso) => Number(String(iso).slice(8, 10)) + " " + (MM[Number(String(iso).slice(5, 7)) - 1] || "");
export const plus = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const tkDay = (ts) => { const t = Date.parse(String(ts || "")); return Number.isNaN(t) ? "" : new Date(t + 5 * 3600e3).toISOString().slice(0, 10); };
const top = (a, n) => a.length > n ? [...a.slice(0, n), "и ещё " + (a.length - n)] : a;

/* d: {from, to, done: [..], next: [{name, due}], wait: [..]} — строки, как их увидит клиент; null — рассказать нечего */
export function weekText(d, project) {
  if (!d || !(d.done || []).length && !(d.next || []).length && !(d.wait || []).length) return null;
  const sec = (h, rows) => rows.length ? "<b>" + h + "</b>\n" + quote(rows, false) : "";
  return card(title("◆", "Неделя проекта") + "\n" + esc(project || "") + "\n" + day(d.from) + " – " + day(d.to),
    sec("Что сделали", top((d.done || []).map((s) => "✓ " + cut(s)), 10)), sec("Что дальше", top((d.next || []).map((s) => "▸ " + cut(s.name) + (s.due ? ", до " + day(s.due) : "")), 6)), sec("Ждём от вас", top((d.wait || []).map((s) => "○ " + cut(s)), 6)));
}
export const hiddenOf = (p) => { try { const h = typeof p?.cl_hidden === "string" ? JSON.parse(p.cl_hidden) : p?.cl_hidden; return Array.isArray(h) ? h : []; } catch { return []; } };
/* собрать из строк базы; p: {cl_hidden}, r: {stages, reports, approvals, shares, decisions} */
export function weekBuild(p, r, today) {
  const to = today, from = plus(to, -6), inW = (ts) => { const d = tkDay(ts); return d >= from && d <= to; }, hid = hiddenOf(p), on = (m) => !hid.includes(m);
  const st = on("stages") ? r.stages || [] : [], late = (a, s) => String(a.decided_at) >= String(s.shared_at);
  const open = on("content") ? (r.shares || []).filter((s) => !(r.decisions || []).some((a) => a.sheet_id === s.sheet_id && ["approved", "changes"].includes(a.status) && late(a, s))) : [];
  return { from, to,
    done: [...st.filter((s) => s.status === "done" && inW(s.completed_at)).map((s) => "Этап завершён: " + s.name), ...(on("reports") ? (r.reports || []).filter((x) => inW(x.published_at)).map((x) => "Отчёт опубликован: " + (x.title || "Отчёт")) : []),
      ...(r.approvals || []).filter((a) => a.status === "approved" && inW(a.decided_at)).map((a) => "Согласовано с вами: " + (a.title || "Материал"))],
    next: st.filter((s) => s.status === "active").sort((a, b) => String(a.due_date || "9").localeCompare(String(b.due_date || "9"))).map((s) => ({ name: s.name, due: s.due_date && s.due_date >= to ? s.due_date : "" })),
    wait: [...(r.approvals || []).filter((a) => a.status === "pending").map((a) => "Согласовать: " + (a.title || "Материал")), ...open.map((s) => "Согласовать: " + (s.name || "Контент-план"))] };
}
export async function weekLoad(sb, p, today) {
  const since = new Date(Date.parse(plus(today, -6) + "T00:00:00Z") - 5 * 3600e3).toISOString(), Q = (t, c) => sb.from(t).select(c).eq("project_id", p.id).limit(1000);
  const R = await Promise.all([Q("project_stages", "id,name,status,due_date,completed_at"), Q("reports", "id,title,published_at").gte("published_at", since), Q("task_approvals", "id,title,status,sent_at,decided_at"), Q("content_shares", "id,sheet_id,name,shared_at"), Q("content_approvals", "sheet_id,status,decided_at")]);
  const e = R.find((x) => x.error); if (e) throw new Error("week " + e.error.message);
  const [stages, reports, approvals, shares, decisions] = R.map((x) => x.data || []); return weekBuild(p, { stages, reports, approvals, shares, decisions }, today);
}
