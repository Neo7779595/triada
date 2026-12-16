// tg-client · клиент согласует материал прямо в Telegram-группе проекта.
//
// Карточка «Материалы на согласование» (её шлёт tg-send) несёт две кнопки:
//   ca:a:<approval> — «✓ Согласовать»: материал согласован, задача закрыта;
//   ca:r:<approval> — «✎ Есть правки»: бот спрашивает «Что поправить?», и
//                     следующее сообщение этого человека в группе — комментарий;
//   ca:c:<approval> — «Отмена» под вопросом: материал ждёт решения дальше.
// Решает база (client_approval_decide_tg) так же, как кабинет клиента: кто нажал —
// из подтверждённого апдейта Telegram; группа — та, что привязана к проекту;
// сотрудник агентства за клиента не решает; «Есть правки» — только с комментарием.
// Команде (кто отправил и кто отвечает за задачу) — «Клиент согласовал / просит
// правки», как после решения в кабинете.
//
// Модуль без сети и базы: всё внешнее приходит в deps — так его гоняет tests/probe_tgapprove.js.

export const CA_WAIT_MIN = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]));

export function parseCa(data) {
  const m = /^ca:([arc]):(.+)$/.exec(String(data || ""));
  if (!m || !UUID.test(m[2])) return null;
  return { op: m[1], id: m[2].toLowerCase() };
}

/* Кнопки карточки. callback_data ≤ 64 байт: "ca:a:" + uuid = 41. */
export function approvalKeyboard(id) {
  if (!UUID.test(String(id || ""))) return null;
  const a = String(id).toLowerCase();
  return { inline_keyboard: [[
    { text: "✓ Согласовать", callback_data: "ca:a:" + a },
    { text: "✎ Есть правки", callback_data: "ca:r:" + a },
  ]] };
}

/* Как подписан нажавший: имя из Telegram, иначе @ник, иначе «Клиент». */
export function nameOf(from) {
  const n = [from?.first_name, from?.last_name].filter(Boolean).join(" ").trim();
  return (n || (from?.username ? "@" + from.username : "Клиент")).slice(0, 120);
}

function title(t) { return t ? "\n" + esc("«" + String(t).slice(0, 120) + "»") : ""; }

/* Почему не вышло — во всплывающем окне у нажавшего, а не сообщением в группу. */
export function refuseText(r) {
  const why = String(r?.reason || "");
  if (why === "staff") return "Согласует клиент: у сотрудника агентства эта кнопка не работает";
  if (why === "decided") return r?.status === "approved" ? "Материал уже согласован" : "По материалу уже отправили правки";
  if (why === "wrong_chat") return "Эта кнопка работает только в группе проекта";
  if (why === "not_found") return "Материал не найден — откройте его в кабинете";
  if (why === "need_comment") return "Напишите, что поправить";
  return "Не получилось, попробуйте ещё раз";
}

async function dropButtons(deps, chatId, msgId) {
  if (!msgId) return;
  try { await deps.tg("editMessageReplyMarkup", { chat_id: chatId, message_id: Number(msgId), reply_markup: { inline_keyboard: [] } }); } catch (_) { /* уже сняты */ }
}

async function decide(deps, id, chatId, from, verdict, comment) {
  try {
    const { data, error } = await deps.rpc("client_approval_decide_tg", {
      p_approval: id, p_chat: String(chatId), p_tg_user: String(from?.id || ""), p_tg_name: nameOf(from),
      p_verdict: verdict, p_comment: comment });
    if (error) return { ok: false, reason: "error" };
    return data || { ok: false, reason: "error" };
  } catch (_) { return { ok: false, reason: "error" }; }
}

/* Команде — адресно, как кабинет клиента: тому, кто отправлял, и тому, кто отвечает за задачу. */
export async function tellTeam(deps, r) {
  const who = [];
  for (const p of [r?.sent_by, r?.task_assignee]) if (p && !who.includes(String(p))) who.push(String(p));
  const link = deps.platformUrl + "/?p=" + encodeURIComponent(String(r?.project_id || "")) + "&t=kanban"
    + (r?.task_id ? "&task=" + encodeURIComponent(String(r.task_id)) : "");
  for (const pid of who) {
    try {
      await deps.notify(pid, "client_decision", {
        project_name: r.project_name || "", project_id: r.project_id, title: r.title || "Материал",
        stage_name: r.stage_name || "", status: r.status, comment: r.comment || "", task_id: r.task_id || "",
        fallback_project: r.project_id, link,
      });
    } catch (_) { /* уведомление не повод отменять решение */ }
  }
}

function doneText(r) {
  if (r.status === "approved") return "<b>" + esc("Согласовано") + "</b>" + title(r.title) + "\n<i>" + esc(r.name || "Клиент") + "</i>";
  return "<b>" + esc("Правки переданы команде") + "</b>" + title(r.title)
    + (r.comment ? "\n<blockquote><i>" + esc(String(r.comment).slice(0, 700)) + "</i></blockquote>" : "")
    + "\n<i>" + esc(r.name || "Клиент") + "</i>";
}

/** Нажатие ca:*. Вернёт {ack, alert} для answerCallbackQuery или null, если кнопка не наша. */
export async function handleApproveCallback(cq, deps) {
  const p = parseCa(cq?.data); if (!p) return null;
  const chatId = cq?.message?.chat?.id; const msgId = cq?.message?.message_id; const from = cq?.from;
  if (!chatId || !from?.id) return { ack: "Не получилось, попробуйте ещё раз", alert: true };
  const user = String(from.id), chatKey = String(chatId);

  if (p.op === "a") {
    const r = await decide(deps, p.id, chatId, from, "approved", null);
    if (!r.ok) {
      if (r.reason === "decided" || r.reason === "not_found") await dropButtons(deps, chatId, msgId);
      return { ack: refuseText(r), alert: true };
    }
    await dropButtons(deps, chatId, msgId);
    const w = await deps.waitGet(chatKey, user);              // ждали правки этого же человека — уже не ждём
    if (w && String(w.approval_id) === p.id) { await deps.waitDel(chatKey, user); await dropButtons(deps, chatId, w.prompt_msg_id); }
    await deps.tg("sendMessage", { chat_id: chatId, text: doneText(r), parse_mode: "HTML" });
    await tellTeam(deps, r);
    return { ack: "Согласовано", alert: false };
  }

  if (p.op === "r") {
    const r = await decide(deps, p.id, chatId, from, "check", null);
    if (!r.ok) {
      if (r.reason === "decided" || r.reason === "not_found") await dropButtons(deps, chatId, msgId);
      return { ack: refuseText(r), alert: true };
    }
    const old = await deps.waitGet(chatKey, user);
    if (old && old.prompt_msg_id) await dropButtons(deps, chatId, old.prompt_msg_id);   // прежний вопрос этого человека больше не действует
    const sent = await deps.tg("sendMessage", {
      chat_id: chatId, parse_mode: "HTML",
      text: "<b>" + esc("Что поправить?") + "</b>" + title(r.title) + "\n"
        + esc(nameOf(from) + ", напишите одним сообщением — передадим команде.") ,
      reply_to_message_id: msgId ? Number(msgId) : undefined,
      reply_markup: { inline_keyboard: [[{ text: "Отмена", callback_data: "ca:c:" + p.id }]] },
    });
    const saved = await deps.waitSet({ chat_id: chatKey, tg_user_id: user, approval_id: p.id,
      card_msg_id: msgId ? Number(msgId) : null, prompt_msg_id: sent?.result?.message_id ?? null });
    if (!saved) {
      /* Не запомнили, что ждём правки, — иначе человек напишет их, а они никуда не уйдут. Говорим прямо. */
      await dropButtons(deps, chatId, sent?.result?.message_id);
      return { ack: "Не получилось, попробуйте ещё раз", alert: true };
    }
    return { ack: "Напишите, что поправить", alert: false };
  }

  // c — «Отмена» под вопросом: только тот, кого спросили, и только пока вопрос жив
  const w = await deps.waitGet(chatKey, user);
  if (!w || String(w.approval_id) !== p.id) return { ack: "Отменить может тот, кто начал писать правки", alert: true };
  const taken = await deps.waitTake(chatKey, user);
  if (taken) await dropButtons(deps, chatId, taken.prompt_msg_id || msgId);
  return { ack: "Отменено", alert: false };
}

/* Сообщения, которые не комментарий: команды и кнопки меню клиента. */
export function isNotComment(text) {
  const t = String(text || "").trim();
  return !t || t.startsWith("/") || /^(📊|🗺|📅|📈|🎯|🙋|❓)/u.test(t);
}

/** Сообщение в группе — ответ на «Что поправить?»? true — принято (или отвечено), дальше не передавать. */
export async function handleApproveReply(msg, deps) {
  const chatId = msg?.chat?.id; const from = msg?.from;
  if (!chatId || !from?.id || from.is_bot) return false;
  const chatKey = String(chatId), user = String(from.id);
  const w = await deps.waitGet(chatKey, user);
  if (!w) return false;
  if ((deps.now() - new Date(w.created_at).getTime()) >= CA_WAIT_MIN * 60000) {
    await deps.waitDel(chatKey, user);
    await dropButtons(deps, chatId, w.prompt_msg_id);
    return false;
  }
  const text = String(msg?.text || "").trim();
  if (!text && (msg?.voice || msg?.audio || msg?.photo || msg?.document)) {
    await deps.tg("sendMessage", { chat_id: chatId, text: esc("Напишите правки текстом — голос и файлы сюда не дойдут."), reply_to_message_id: msg.message_id });
    return true;
  }
  if (isNotComment(text)) return false;
  const taken = await deps.waitTake(chatKey, user);        // забрали — второе сообщение сюда уже не попадёт
  if (!taken) return false;
  const r = await decide(deps, String(taken.approval_id), chatId, from, "changes", text.slice(0, 2000));
  if (!r.ok && r.reason === "error") {
    /* Сбой связи с базой — вопрос оставляем, чтобы не писать правки заново. */
    await deps.waitSet({ chat_id: chatKey, tg_user_id: user, approval_id: String(taken.approval_id),
      card_msg_id: taken.card_msg_id ?? null, prompt_msg_id: taken.prompt_msg_id ?? null });
    await deps.tg("sendMessage", { chat_id: chatId, text: esc("Не получилось, отправьте правки ещё раз"), reply_to_message_id: msg.message_id });
    return true;
  }
  await dropButtons(deps, chatId, taken.prompt_msg_id);
  if (r.ok) {
    await dropButtons(deps, chatId, taken.card_msg_id);
    await deps.tg("sendMessage", { chat_id: chatId, text: doneText(r), parse_mode: "HTML" });
    await tellTeam(deps, r);
  } else {
    if (r.reason === "decided" || r.reason === "not_found") await dropButtons(deps, chatId, taken.card_msg_id);
    await deps.tg("sendMessage", { chat_id: chatId, text: esc(refuseText(r)), reply_to_message_id: msg.message_id });
  }
  return true;
}
