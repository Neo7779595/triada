// _shared/dm.mjs · сообщения сотрудников: вид в Telegram, кнопки «Принял» и «Ответить», доставка и ответ. Общий для tg-staff (отправка),
// tg-webhook (нажатия и ответы) и tg-planner (досылка). Без сети и базы: внешнее приходит в deps — tests/probe_dm.js.
// Переписку видят двое, поэтому текст не пишется ни в журнал функций, ни в telegram_outbox.
import { messagePlace, appBtn } from "./open.mjs";
import { on, quietNow, tkHour } from "./notify.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const COLS = "id,agency_id,from_id,to_id,kind,body,place,place_closed,reply_to,via,tg_state,tg_tries,tg_msg_id,tg_ask_id,created_at,read_at,ack_at";
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), cut = (s, n) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
export const KIND = { msg: "Сообщение", note: "Замечание", idea: "Идея", insight: "Инсайт", remind: "Напоминание" };
const WHAT = { task: "Задача", stage: "Этап", project: "Проект", report: "Отчёт", sheet: "Контент-план", brief: "Бриф", board: "Доска", booking: "Расписание", tool: "Инструмент", doc: "Документ", pdf: "Презентация", kb: "Материал", goal: "Цель KPI", person: "Сотрудник", cycle: "Прошлый период", calc: "Расчёт", plan: "План платежей", event: "История", tab: "Раздел проекта", page: "Раздел" };
/* у этих мест вторая строка — проект */
const OF = new Set(["task", "stage", "report", "sheet", "doc", "pdf", "brief", "board", "cycle", "event", "tab"]);
/* «Принял» — на всё, что коллега написал сам; на ответ в переписке отвечать «принял» незачем */
export const wantsAck = (m) => !m.reply_to && m.via === "web";
const hhmm = (iso) => { const d = new Date(new Date(iso).getTime() + 5 * 3600e3); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };

export function textOf(m, from) {
  const p = m.place, head = m.reply_to || m.via === "tg" ? "Ответ" : KIND[m.kind] || KIND.msg, sub = p && p.s ? (p.k === "booking" ? "Когда: " : OF.has(p.k) ? "Проект: " : "") + esc(cut(p.s, 80)) : "";
  return "<b>" + head + "</b>" + (m.ack_at ? " · принято в " + hhmm(m.ack_at) : "") + "\nОт: " + esc(cut(from, 80) || "коллега") +
    (p ? "\n\n<blockquote>" + (WHAT[p.k] || "Карточка") + ": <b>" + esc(cut(p.t, 160)) + "</b>" + (sub && sub !== "Инструменты" && sub !== "База знаний" ? "\n" + sub : "") + "</blockquote>" : "\n") + "\n" + esc(m.body);
}
export function keysOf(m) {
  const pl = messagePlace(m.place), open = pl ? [appBtn(pl)] : [], ans = { text: "Ответить", callback_data: "dm:r:" + m.id };
  if (wantsAck(m) && !m.ack_at) return { inline_keyboard: [[{ text: "Принял", callback_data: "dm:a:" + m.id }, ans], ...(open.length ? [open] : [])] };
  return { inline_keyboard: [[ans, ...open]] };
}
export function parseDm(v) { const x = /^dm:([ar]):(.+)$/.exec(String(v || "")); return x && UUID.test(x[2]) ? { op: x[1], id: x[2].toLowerCase() } : null; }

/* ——— доставить. deps: claim(id) → строка, занятая нами, или null; person(id) → профиль; set(id, поля); tg(метод, тело); log(поля) ——— */
export async function deliver(id, deps, now = Date.now()) {
  const m = await deps.claim(id); if (!m) return { ok: true, state: "again" };                              // уже отправлено или отправляет другой
  let to, from; const tries = Number(m.tg_tries || 0) + 1;
  const end = async (state, err = null, extra = {}) => { await deps.set(m.id, { tg_state: state, ...extra }); await deps.log(m, state, err, to); return { ok: state === "sent", state }; };
  try { [to, from] = await Promise.all([deps.person(m.to_id), deps.person(m.from_id)]); } catch (e) { return await end(tries >= 3 ? "failed" : "new", "профиль не прочитан", { tg_tries: tries }); }   // сбой чтения — не «нет адресата»
  if (!to || to.archived_at || String(to.agency_id) !== String(m.agency_id) || !from) return await end("failed", "нет адресата");
  if (!to.tg_user_id) return await end("no_tg"); if (!on(to, "message")) return await end("off");
  const send = (text) => deps.tg("sendMessage", { chat_id: to.tg_user_id, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: keysOf(m), ...(quietNow(to, tkHour(now)) ? { disable_notification: true } : {}) });
  const r = await send(textOf(m, from.full_name)).catch(() => null);
  if (r && r.ok) return await end("sent", null, { tg_msg_id: r.result?.message_id ?? null, sent_at: new Date(now).toISOString() });
  /* Telegram сам сказал «позже» — дошлёт tg-planner. Ответа нет вовсе — письмо могло и дойти: второй раз не шлём, в чате платформы оно есть */
  const code = Number(r && r.error_code) || 0, later = code === 429 || code >= 500;
  return await end(later && tries < 3 ? "new" : "failed", String((r && r.description) || "Telegram не ответил").slice(0, 200), { tg_tries: tries });
}

/* ——— нажатие. deps: me(tg) → профиль; get(id); ack(id, кому) → строка после отметки или null; person; ask(id, номер); tg; toast(текст) ——— */
export async function pressed(cq, deps) {
  const c = parseDm(cq?.data), chat = cq?.message?.chat?.id; if (!c || !chat) return;
  const [me, m] = await Promise.all([deps.me(String(cq.from?.id || "")), deps.get(c.id)]);
  if (!me || !m || String(m.to_id) !== String(me.id) || String(m.agency_id) !== String(me.agency_id)) return await deps.toast("Сообщение недоступно");
  const from = await deps.person(m.from_id);
  if (c.op === "a") {
    const done = await deps.ack(m.id, me.id), row = done || { ...m, ack_at: m.ack_at || new Date().toISOString() };
    await deps.toast(done ? "Отмечено: принято" : "Уже принято");
    if (cq.message?.message_id) await deps.tg("editMessageText", { chat_id: chat, message_id: cq.message.message_id, text: textOf(row, from?.full_name), parse_mode: "HTML", disable_web_page_preview: true, reply_markup: keysOf(row) });
    return;
  }
  await deps.toast("");
  const r = await deps.tg("sendMessage", { chat_id: chat, text: "Ваш ответ, " + esc(cut(from?.full_name, 60) || "коллеге") + " получит сразу. Напишите или скажите голосом.", parse_mode: "HTML", reply_markup: { force_reply: true, input_field_placeholder: "Ответ" } });
  if (r && r.ok && r.result?.message_id) await deps.ask(m.id, [...(m.tg_ask_id || []), r.result.message_id].slice(-20));   // подсказок бывает несколько — ответ на любую наш
}

/* ——— ответ: человек ответил на наше сообщение (свайпом или после «Ответить»). null — это не ответ коллеге, пусть решает бот дальше.
   deps: me; find(кому, номер сообщения); add(строка) → id или null, если это повтор вебхука; seen(id); person; send(id, кому); say(чат, текст) ——— */
export async function answerTo(msg, deps) {
  const n = msg?.reply_to_message?.message_id, tg = String(msg?.from?.id || ""); if (!n || !tg || msg.chat?.type !== "private" || /^\//.test(String(msg.text || ""))) return null;
  const me = await deps.me(tg); if (!me || me.role === "client") return null;
  const m = await deps.find(me.id, n); return m && String(m.agency_id) === String(me.agency_id) ? { me, m } : null;
}
export async function reply(msg, hit, text, deps) {
  const { me, m } = hit, body = String(text || "").trim(), chat = msg.chat.id;
  if (!body) { await deps.say(chat, "В ответ пока передаю только текст и голос. Напишите словами или пришлите ссылку."); return true; }
  const from = await deps.person(m.from_id);
  if (!from || from.archived_at) { await deps.say(chat, "Этот сотрудник больше не работает в агентстве, ответ не ушёл."); return true; }
  const id = await deps.add({ agency_id: m.agency_id, from_id: me.id, to_id: m.from_id, kind: "msg", body: body.slice(0, 2000), reply_to: m.id, via: "tg", src: chat + ":" + msg.message_id });
  if (!id) return true;                                                                                       // Telegram прислал то же второй раз
  await deps.seen(m.id); const r = await deps.send(id, m.from_id).catch(() => null), name = esc(cut(from.full_name, 60) || "Коллега");
  const file = msg.photo || msg.document || msg.video || msg.animation || msg.video_note;
  await deps.say(chat, "Ответ отправлен: " + name + (r && r.state === "sent" ? "." : ". Увидит в чате платформы.") + (body.length > 2000 ? " Длинный текст передал не целиком, до 2000 знаков." : "") + (file ? " Файл не передал, только подпись к нему." : "")); return true;
}
