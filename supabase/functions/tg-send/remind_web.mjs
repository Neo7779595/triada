// tg-send · «Напомнить» из кабинета («Циклы» → «Ответ клиентов»). Кабинет называет только задачу: название, дату и материал
// берём из базы, поэтому своим текстом клиенту отсюда не написать. Сначала показ (preview), отправка — вторым нажатием.
// Об одном материале — не чаще раза в день, отметка общая с кнопкой в боте (tg-webhook/remind.mjs). Без сети и базы: внешнее — в deps.
import { remindText } from "../_shared/remind.mjs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const AGAIN = "Сегодня уже напоминали. Следующее напоминание завтра.";
const plain = (h) => String(h).replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&amp;/g, "&");
/* задача ждёт клиента — она сейчас на утверждении у него. Последний отправленный материал ещё без ответа — напоминаем о нём, с кнопкой на него;
   на последний уже ответили, а задача всё ждёт — о самой задаче. Прошлые круги согласования не вспоминаем */
export function remindItem(task, approvals) {
  if (!task || task.status !== "review" || task.review_kind !== "client") return null;
  const a = [...(approvals || [])].sort((x, y) => String(y.sent_at).localeCompare(String(x.sent_at)))[0];
  if (a && a.status === "pending") return { id: a.id, title: a.title || task.title, sent_at: a.sent_at, data: { approval_id: a.id } };
  return { id: task.id, title: task.title, sent_at: task.review_started, data: {} };
}
/* клиенту этого проекта напоминания не шлём: проект закрыт, он наш или сообщения о согласовании выключены. null — можно */
export function remindOff(project, settings) {
  if (!project || project.own || project.status !== "active") return "Проект не активен, напоминание не отправляем.";
  const s = settings || {}; return s.client_remind === false || s.task_review === false ? "Сообщения о согласовании для этого клиента выключены в настройках проекта." : null;
}
/* deps: load(task_id) → {task, approvals} этого проекта | null; marked(id, day); mark(id, day) → true, если сегодня ещё не было; unmark; today()
   → {reply, status} — ответить и закончить; {data, undo} — отправить клиенту, не ушло — undo() */
export async function remindWeb(d, project, deps) {
  const no = (error, status = 200) => ({ reply: { ok: false, error }, status });
  if (!d || !UUID.test(String(d.task_id || ""))) return no("Задача не указана.", 400);
  const off = remindOff(project, project && project.tg_settings); if (off) return no(off);
  try {
  const r = await deps.load(String(d.task_id).toLowerCase()), it = r && remindItem(r.task, r.approvals); if (!it) return no("Клиент уже ответил. Напоминать не нужно.");
  const day = deps.today();
  if (d.preview) return (await deps.marked(it.id, day)) ? no(AGAIN) : { reply: { ok: true, preview: true, text: plain(remindText({ ...it, project: project.name })) }, status: 200 };
  if (!(await deps.mark(it.id, day))) return no(AGAIN);
  return { data: { title: it.title, sent_at: it.sent_at, ...it.data }, undo: () => deps.unmark(it.id, day) };
  } catch (e) { console.error("[remind]", String((e && e.message) || e).slice(0, 160)); return no("Не получилось, попробуйте ещё раз.", 502); }   // база не ответила — не «клиент ответил» и не «уже напоминали»
}
