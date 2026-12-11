// Шлюз апдейтов бота — общий для tg-client и tg-webhook (файлы одинаковые,
// это проверяет tests/probe_tggate.js). Чистые функции, без сети и базы.

/* Секрет вебхука в заголовке X-Telegram-Bot-Api-Secret-Token:
   "ok" — верный, "bad" — чужой, "none" — заголовка нет. */
export function secretVerdict(header, expected) {
  const h = String(header || "");
  if (!h) return "none";
  const e = String(expected || "");
  if (!e || h.length !== e.length) return "bad";
  let d = 0; for (let i = 0; i < h.length; i++) d |= h.charCodeAt(i) ^ e.charCodeAt(i);
  return d === 0 ? "ok" : "bad";
}

/* Принимать ли апдейт. requireSecret — отказывать и без заголовка (включается,
   когда журнал показал, что Telegram присылает секрет). */
export function acceptUpdate(verdict, requireSecret) {
  if (verdict === "ok") return true;
  if (verdict === "bad") return false;
  return !requireSecret;
}

/* В личном чате Telegram номер чата всегда равен номеру отправителя. Если нет —
   апдейт подделан: чужой from.id, а ответ ушёл бы в чат того, кто подделал. */
export function privateMismatch(update) {
  if (!update) return false;
  /* пост канала не бывает в личном чате: такой апдейт — подделка */
  for (const k of ["channel_post", "edited_channel_post"]) {
    const c = update[k] && update[k].chat;
    if (c && c.type === "private") return true;
  }
  for (const k of ["message", "edited_message"]) {
    const m = update[k];
    if (m && m.chat && m.chat.type === "private" && String(m.chat.id) !== String(m.from && m.from.id)) return true;
  }
  const cq = update.callback_query;
  const cm = cq && cq.message && cq.message.chat;
  if (cm && cm.type === "private") return String(cm.id) !== String(cq.from && cq.from.id);
  return false;
}

/* Перенос группы (стала супергруппой) переписывает привязку проекта к чату —
   только из подтверждённого Telegram, иначе поддельный апдейт увёл бы группу. */
export function acceptMigration(update, trusted) {
  const m = update && update.message;
  if (!m || !m.migrate_to_chat_id || !m.chat || !m.chat.id) return false;
  return trusted === true;
}
