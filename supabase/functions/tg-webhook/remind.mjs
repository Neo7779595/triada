// tg-webhook · «Напомнить клиенту» под тревогой «Клиент молчит» (tg-cron/owner.mjs).
//   nc:a:<согласование> / nc:p:<лист плана> — показать текст и спросить; nc:A: / nc:P: — отправить; nc:x: — не отправлять.
// Без второго нажатия клиенту ничего не уходит. Кто нажал — из Telegram; право проверяем каждый раз: владелец или директор
// агентства этого проекта. Одному клиенту об одном материале — не чаще раза в день. Без сети и базы: внешнее — в deps.
import { remindText } from "../_shared/remind.mjs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseNc(v) { const m = /^nc:([apAPx]):(.+)$/.exec(String(v || "")); return m && UUID.test(m[2]) ? { op: m[1], id: m[2].toLowerCase() } : null; }
export const mayRemind = (me, p) => !!me && !me.archived_at && !!p && String(me.agency_id || "") === String(p.agency_id || "-") && (me.role === "agency_owner" || (me.role === "member" && !!me.is_director));

/* deps: actor(tg) → профиль; item(kind, id) → {project:{id,name,agency_id,tg_chat_id}, title, sent_at, open, data} | null;
   mark(id, day) → true, если сегодня ещё не напоминали; unmark; send(project_id, data) → {ok, error}; tg(method, body); today() */
export async function handleRemind(cq, deps) {
  const c = parseNc(cq?.data), chat = cq?.message?.chat?.id, msg = cq?.message?.message_id; if (!c || !chat) return;
  const edit = (text) => deps.tg("editMessageText", { chat_id: chat, message_id: msg, text, parse_mode: "HTML", reply_markup: { inline_keyboard: [] } });
  const say = (text, kb) => deps.tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML", ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) });
  if (c.op === "x") return await edit("Не отправил.");
  const sending = c.op === "A" || c.op === "P", fail = (t) => sending ? edit(t) : say(t);
  const [me, it] = await Promise.all([deps.actor(String(cq.from?.id || "")), deps.item(c.op.toLowerCase(), c.id)]);
  if (!it || !mayRemind(me, it.project)) return await fail("Не получилось: материал удалили или у вас нет права писать этому клиенту.");
  if (!it.open) return await fail("Клиент уже ответил. Напоминать не нужно.");
  if (!it.project.tg_chat_id) return await fail("Группа клиента не подключена к боту.");
  if (!sending) return await say("<b>Отправить клиенту?</b> Он увидит:\n\n" + remindText({ ...it, project: it.project?.name }),
    [[{ text: "Отправить", callback_data: "nc:" + c.op.toUpperCase() + ":" + c.id }, { text: "Не отправлять", callback_data: "nc:x:" + c.id }]]);
  if (!(await deps.mark(c.id, deps.today()))) return await edit("Сегодня уже напоминали. Следующее напоминание — завтра.");
  const r = await deps.send(it.project.id, { title: it.title, sent_at: it.sent_at, ...it.data });
  if (r && r.ok) return await edit("Напоминание отправлено клиенту.");
  await deps.unmark(c.id, deps.today());
  return await edit("Не ушло: " + String((r && (r.error || r.skipped)) || "нет связи").replace(/[<>&]/g, " ") + ". Попробуйте позже.");
}
