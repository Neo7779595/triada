// tg-webhook · решение по утверждению прямо из Telegram.
//
// Карточка «Просят проверить» (её шлёт tg-staff) несёт две кнопки:
//   rv:a:<task>  — «✓ Утвердить»: задача сразу закрыта;
//   rv:r:<task>  — «↩ На доработку»: бот спрашивает «Что поправить?», и
//                  следующее сообщение (текст или голос) — комментарий;
//   rv:n:<task>  — «Без комментария» под этим вопросом;
//   rv:c:<task>  — «Отмена»: задача остаётся на утверждении.
// Решает база (review_decide_tg): кто нажал — берётся из Telegram
// (callback_query.from.id), права, таймеры, история — как в платформе.
// Исполнитель получает итог через tg-staff (review_verdict) вместе с комментарием.
//
// Модуль без сети и базы: всё внешнее приходит в deps — так его гоняют тесты.
import { pressed } from "./menu.mjs";

export type RvDeps = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: any }>;
  waitGet: (chatId: string) => Promise<any | null>;
  waitSet: (row: { chat_id: string; task_id: string; profile_id: string; card_msg_id: number | null; prompt_msg_id: number | null }) => Promise<boolean>;
  waitDel: (chatId: string) => Promise<void>;
  /** Забрать ожидание атомарно (delete … returning): два быстрых ответа не решают дважды. */
  waitTake: (chatId: string) => Promise<any | null>;
  tg: (method: string, body: Record<string, unknown>) => Promise<any>;
  notify: (profileId: string, eventType: string, data: Record<string, unknown>) => Promise<void>;
  profileIdByTg: (tgUserId: string) => Promise<string | null>;
  now: () => number;
  /** Карточка со статусами (status.mjs): перерисовать на месте — с новым статусом, «К списку» и «Открыть в кабинете». */
  redraw?: (chatId: string | number, msgId: number, task: string, tgUser: string) => Promise<void>;
  platformUrl: string;
};

/* Сколько ждём комментарий. Коротко: всё, что человек напишет в это время,
   уйдёт исполнителю как причина возврата, — вопрос ассистенту через полчаса
   так попасть не должен. */
export const RV_WAIT_MIN = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (s: any) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]!));

export function parseRv(data: any): { op: "a" | "r" | "n" | "c"; task: string } | null {
  const m = /^rv:([arnc]):(.+)$/.exec(String(data || ""));
  if (!m || !UUID.test(m[2])) return null;
  return { op: m[1] as any, task: m[2].toLowerCase() };
}

/* Подпись к нажатию (всплывающая строка Telegram): коротко, что происходит. */
export function rvAckText(op: string): string {
  return op === "a" ? "Утверждаю…" : op === "r" ? "Минуту…" : op === "n" ? "Возвращаю…" : "Отменяю…";
}

function say(text: string, title?: string) {
  return "<b>" + esc(text) + "</b>" + (title ? "\n" + esc("«" + String(title).slice(0, 120) + "»") : "");
}

/* Почему не вышло — человеческими словами. */
export function reasonText(r: any): string {
  const why = String(r?.reason || "");
  if (why === "not_in_review") return say("Задачу уже решили", r?.title);
  if (why === "client_review") return say("Эту задачу ждёт клиент", r?.title);
  if (why === "forbidden")     return say("Нет права решать по этой задаче", r?.title);
  if (why === "no_actor")      return say("Аккаунт не привязан");
  if (why === "not_found")     return say("Задача не найдена");
  return say("Не получилось, попробуйте ещё раз");
}

async function dropButtons(deps: RvDeps, chatId: string | number, msgId: any) {
  if (!msgId) return;
  try { await deps.tg("editMessageReplyMarkup", { chat_id: chatId, message_id: Number(msgId), reply_markup: { inline_keyboard: [] } }); } catch (_) { /* кнопки уже сняты — не страшно */ }
}

/* Кнопку «На доработку» нажали на карточке со статусами, а не под «Просят проверить»: такой карточке кнопки нужны и после решения.
   В ожидании (tg_review_wait.card_msg_id) её номер помним со знаком минус: номера сообщений Telegram всегда больше нуля. */
const statusCard = (msg: any) => (msg?.reply_markup?.inline_keyboard || []).flat().some((b: any) => /^ts:s:/.test(String(b?.callback_data || "")));
async function closeCard(deps: RvDeps, chatId: string | number, id: any, task: string, tgUser: string) {
  if (!(Number(id) < 0)) return await dropButtons(deps, chatId, id);
  try { await deps.redraw?.(chatId, -Number(id), task, tgUser); } catch (e) { console.error("[rv] card", String((e as any)?.message || e).slice(0, 160)); }
}
/* Решили по этой задаче — комментарий к ней уже не ждём: иначе следующая фраза человека пропала бы или ушла исполнителю. */
export async function dropWait(deps: RvDeps, chatId: string | number, task: string) {
  const w = await deps.waitGet(String(chatId));
  if (w && String(w.task_id) === task) { await deps.waitDel(String(chatId)); await dropButtons(deps, chatId, w.prompt_msg_id); }
}

async function decide(deps: RvDeps, task: string, tgUser: string, verdict: string, comment: string | null) {
  try {
    const { data, error } = await deps.rpc("review_decide_tg", { p_task: task, p_tg_user: tgUser, p_verdict: verdict, p_comment: comment });
    if (error) return { ok: false, reason: "error" };
    return data || { ok: false, reason: "error" };
  } catch (_) { return { ok: false, reason: "error" }; }
}

/* Итог исполнителю. Себе не пишем: проверил собственную задачу — знает. */
async function tellAssignee(deps: RvDeps, r: any) {
  if (!r?.assignee_id || String(r.assignee_id) === String(r.actor_id || "")) return;
  const link = deps.platformUrl + "/?p=" + encodeURIComponent(String(r.project_id || "")) + "&t=kanban&task=" + encodeURIComponent(String(r.task_id || ""));
  try {
    await deps.notify(String(r.assignee_id), "review_verdict", {
      status: r.verdict === "approve" ? "approved" : "changes", comment: r.comment || "", by: r.actor_name || "",
      title: r.title || "Задача", project_name: r.project_name || "", project_id: r.project_id, task_id: r.task_id,
      stage_name: r.stage_name || "", fallback_project: r.project_id, link,
    });
  } catch (_) { /* уведомление не повод отменять решение */ }
}

function doneText(r: any): string {
  if (r.verdict === "approve") return say("Работу приняли", r.title);
  return say("Вернули на доработку", r.title)
    + (r.comment ? "\n<blockquote><i>" + esc(String(r.comment).slice(0, 700)) + "</i></blockquote>" : "");
}

/** Нажатие кнопки rv:*. Возвращает true, если это была наша кнопка. */
export async function handleReviewCallback(cq: any, deps: RvDeps): Promise<boolean> {
  const p = parseRv(cq?.data); if (!p) return false;
  const chatId = cq?.message?.chat?.id; const msgId = cq?.message?.message_id;
  const tgUser = String(cq?.from?.id || "");
  if (!chatId || !tgUser) return true;
  const chatKey = String(chatId);

  if (p.op === "a") {
    const r = await decide(deps, p.task, tgUser, "approve", null);
    if (r.ok) {
      await dropButtons(deps, chatId, msgId);
      await dropWait(deps, chatId, p.task);
      await deps.tg("sendMessage", { chat_id: chatId, text: doneText(r), parse_mode: "HTML" });
      await tellAssignee(deps, r);
    } else {
      if (r.reason === "not_in_review" || r.reason === "client_review" || r.reason === "not_found") await dropButtons(deps, chatId, msgId);
      await deps.tg("sendMessage", { chat_id: chatId, text: reasonText(r), parse_mode: "HTML" });
    }
    return true;
  }

  if (p.op === "r") {
    if (cq?.message?.chat?.type && cq.message.chat.type !== "private") {
      await deps.tg("sendMessage", { chat_id: chatId, text: say("Только в личном чате с ботом"), parse_mode: "HTML" });
      return true;
    }
    const cardId = msgId ? (statusCard(cq.message) ? -Number(msgId) : Number(msgId)) : null;
    const r = await decide(deps, p.task, tgUser, "check", null);
    if (!r.ok) {
      if (r.reason === "not_in_review" || r.reason === "client_review" || r.reason === "not_found") await closeCard(deps, chatId, cardId, p.task, tgUser);
      await deps.tg("sendMessage", { chat_id: chatId, text: reasonText(r), parse_mode: "HTML" });
      return true;
    }
    const pid = await deps.profileIdByTg(tgUser);
    if (!pid) { await deps.tg("sendMessage", { chat_id: chatId, text: reasonText({ reason: "no_actor" }), parse_mode: "HTML" }); return true; }
    const old = await deps.waitGet(chatKey);
    if (old && old.prompt_msg_id) await dropButtons(deps, chatId, old.prompt_msg_id);   // прежний вопрос больше не действует
    const sent = await deps.tg("sendMessage", {
      chat_id: chatId, parse_mode: "HTML",
      text: say("Что поправить?", r.title),
      reply_markup: { inline_keyboard: [[
        { text: "Без комментария", callback_data: "rv:n:" + p.task },
        { text: "Отмена", callback_data: "rv:c:" + p.task },
      ]] },
    });
    const saved = await deps.waitSet({ chat_id: chatKey, task_id: p.task, profile_id: pid,
      card_msg_id: cardId, prompt_msg_id: sent?.result?.message_id ?? null });
    if (!saved) {
      /* Не запомнили, что ждём комментарий, — иначе следующее сообщение ушло бы
         ассистенту, а человек думал бы, что вернул задачу. Говорим прямо. */
      await dropButtons(deps, chatId, sent?.result?.message_id);
      await deps.tg("sendMessage", { chat_id: chatId, text: say("Не получилось, попробуйте ещё раз"), parse_mode: "HTML" });
    }
    return true;
  }

  // n / c — ответ на вопрос «Что поправить?». Действуют, только пока вопрос жив.
  const w = await deps.waitGet(chatKey);
  const live = w && String(w.task_id) === p.task && (deps.now() - new Date(w.created_at).getTime()) < RV_WAIT_MIN * 60000;
  if (!live) {
    await dropButtons(deps, chatId, msgId);
    await deps.tg("sendMessage", { chat_id: chatId, text: say("Вопрос устарел"), parse_mode: "HTML" });
    return true;
  }
  if (p.op === "c") {
    const taken = await deps.waitTake(chatKey);
    if (!taken) return true;                               // уже обработано другим нажатием
    await dropButtons(deps, chatId, msgId);
    await deps.tg("sendMessage", { chat_id: chatId, text: say("Отменено"), parse_mode: "HTML" });
    return true;
  }
  await finishReturn(deps, chatId, tgUser, null);
  return true;
}

async function finishReturn(deps: RvDeps, chatId: string | number, tgUser: string, comment: string | null) {
  const w = await deps.waitTake(String(chatId));           // забрали — второй ответ сюда уже не попадёт
  if (!w) return;
  const r = await decide(deps, String(w.task_id), tgUser, "changes", comment);
  if (!r.ok && r.reason === "error") {
    /* Сбой связи с базой — вопрос оставляем, чтобы не набирать комментарий заново. */
    await deps.waitSet({ chat_id: String(chatId), task_id: String(w.task_id), profile_id: String(w.profile_id),
      card_msg_id: w.card_msg_id ?? null, prompt_msg_id: w.prompt_msg_id ?? null });
    await deps.tg("sendMessage", { chat_id: chatId, text: say("Не получилось, отправьте комментарий ещё раз"), parse_mode: "HTML" });
    return;
  }
  await dropButtons(deps, chatId, w.prompt_msg_id);
  if (r.ok) {
    await closeCard(deps, chatId, w.card_msg_id, String(w.task_id), tgUser);
    await deps.tg("sendMessage", { chat_id: chatId, text: doneText(r), parse_mode: "HTML" });
    await tellAssignee(deps, r);
  } else {
    if (r.reason === "not_in_review" || r.reason === "client_review" || r.reason === "not_found") await closeCard(deps, chatId, w.card_msg_id, String(w.task_id), tgUser);
    await deps.tg("sendMessage", { chat_id: chatId, text: reasonText(r), parse_mode: "HTML" });
  }
}

/** Ждём ли комментарий в этом личном чате. Просроченный вопрос убираем. */
export async function reviewWaiting(chatId: string | number, deps: RvDeps): Promise<any | null> {
  const w = await deps.waitGet(String(chatId));
  if (!w) return null;
  if ((deps.now() - new Date(w.created_at).getTime()) >= RV_WAIT_MIN * 60000) {
    await deps.waitDel(String(chatId));
    await dropButtons(deps, chatId, w.prompt_msg_id);
    return null;
  }
  return w;
}

/* Сообщения, которые не комментарий: команды и кнопки меню бота. */
export function isNotComment(text: string): boolean {
  const t = String(text || "").trim();
  return !t || t.startsWith("/") || !!pressed(t);
}

/** Комментарий к возврату (текст или распознанный голос). true — сообщение принято как комментарий. */
export async function handleReviewReply(chatId: string | number, fromId: string | number, text: string, w: any, deps: RvDeps): Promise<boolean> {
  const c = String(text || "").trim();
  if (!w || !c) return false;
  await finishReturn(deps, chatId, String(fromId), c.slice(0, 2000));
  return true;
}
