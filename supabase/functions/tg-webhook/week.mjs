// tg-webhook · «Итоги недели — клиенту» (пятничное сообщение руководителю, tg-cron/digest.mjs).
//   cw:p:<проект> — показать, что увидит клиент, и спросить; cw:S:<проект> — отправить; cw:x:<проект> — не отправлять.
// Сам бот клиенту не пишет: без второго нажатия ничего не уходит. Кто нажал — из Telegram; право то же, что у «Напомнить
// клиенту»: владелец или директор агентства этого проекта. Одному клиенту — раз в неделю. Внешнее — в deps.
import { weekText } from "../_shared/week.mjs";
import { mayRemind } from "./remind.mjs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseCw(v) { const m = /^cw:([pSx]):(.+)$/.exec(String(v || "")); return m && UUID.test(m[2]) ? { op: m[1], id: m[2].toLowerCase() } : null; }

/* deps: actor(tg) → профиль; project(id) → {id,name,agency_id,tg_chat_id,cl_hidden} | null; week(project, day) → данные недели;
   mark(id, key) → true, если этой неделе ещё не писали; unmark; send(project_id, data) → {ok, error}; tg(method, body); today() */
export async function handleWeek(cq, deps) {
  const c = parseCw(cq?.data), chat = cq?.message?.chat?.id, msg = cq?.message?.message_id; if (!c || !chat || cq.message.chat.type && cq.message.chat.type !== "private") return;
  const edit = (text) => deps.tg("editMessageText", { chat_id: chat, message_id: msg, text, parse_mode: "HTML", reply_markup: { inline_keyboard: [] } });
  const say = (text, kb) => deps.tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) });
  if (c.op === "x") return await edit("Не отправил.");
  const fail = (t) => c.op === "S" ? edit(t) : say(t);
  const [me, p] = await Promise.all([deps.actor(String(cq.from?.id || "")), deps.project(c.id)]);
  if (!p || !mayRemind(me, p)) return await fail("Не получилось: проект удалили или у вас нет права писать этому клиенту.");
  if (!p.tg_chat_id) return await fail("Группа клиента не подключена к боту.");
  let d = null; try { d = await deps.week(p, deps.today()); } catch (e) { console.error("week", String(e?.message || e).slice(0, 200)); return await fail("Не загрузилось. Попробуйте ещё раз через минуту."); }
  const text = weekText(d, p.name); if (!text) return await fail("За неделю клиенту рассказать пока нечего.");
  if (c.op === "p") return await say("<b>Отправить клиенту?</b> Он увидит:\n\n" + text, [[{ text: "Отправить", callback_data: "cw:S:" + c.id }, { text: "Не отправлять", callback_data: "cw:x:" + c.id }]]);
  if (!(await deps.mark(c.id, d.from.slice(0, 10) + ":" + d.to.slice(0, 10)))) return await edit("Итоги этой недели клиенту уже отправляли.");
  const r = await deps.send(p.id, d);
  if (r && r.ok) return await edit("Отправлено клиенту: " + String(p.name || "").replace(/[<>&]/g, " ") + ".");
  await deps.unmark(c.id, d.from.slice(0, 10) + ":" + d.to.slice(0, 10));
  return await edit("Не ушло: " + String((r && (r.error || r.skipped)) || "нет связи").replace(/[<>&]/g, " ") + ". Попробуйте позже.");
}
