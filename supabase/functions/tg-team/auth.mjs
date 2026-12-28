// tg-team · кто вправе писать в рабочую группу агентства. Чистые функции без сети
// и базы — их гоняет tests/probe_tgteam.js (node), а index.ts только достаёт вызывающего.
//
// Пишет только вошедший человек того же агентства, который ведёт команду (владелец или право «править команду»; то же правило
// у кода привязки группы, agency_team_code в базе), и суперадмин. Клиент, уволенный,
// без роли, без входа — отказ. Службе ключом service_role можно всё.

export const KINDS = new Set(["test", "load", "done", "summary"]);
export const LIMIT_HOUR = 20;      /* сообщений в час от одного человека */
export const TEXT_MAX = 4096;      /* предел сообщения Telegram */

/* Сравнение за постоянное время (для ключа службы). */
export function sameStr(a, b) {
  a = String(a ?? ""); b = String(b ?? "");
  if (!a || !b || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* Bearer-токен из заголовка Authorization. */
export function bearer(h) {
  const m = /^Bearer\s+(\S+)$/i.exec(String(h || "").trim());
  return m ? m[1] : "";
}

/* caller: {kind:"service"} | {kind:"user", id, role, agency_id, archived_at} | null
   leads — у вызывающего есть право «править команду» (can_edit('team') под его правами) */
export function authorize(caller, agencyId, kind, leads) {
  if (!KINDS.has(String(kind))) return { ok: false, why: "unknown event" };
  if (caller && caller.kind === "service") return { ok: true };
  if (!caller || caller.kind !== "user" || !caller.id) return { ok: false, why: "unauthorized" };
  if (caller.archived_at || !caller.role) return { ok: false, why: "unauthorized" };
  const role = String(caller.role);
  if (role === "superadmin") return { ok: true };
  if (role !== "agency_owner" && role !== "member") return { ok: false, why: "forbidden" };
  if (!caller.agency_id || String(caller.agency_id) !== String(agencyId || "")) return { ok: false, why: "forbidden" };
  return role === "agency_owner" || leads === true ? { ok: true } : { ok: false, why: "forbidden" };
}

/* за час уже count сообщений; не посчитали (ошибка) — отказ */
export function overLimit(count, error) {
  if (error || typeof count !== "number") return true;
  return count >= LIMIT_HOUR;
}

/* Текст отказа — по-русски: его видит человек в кабинете. */
export function denyText(why) {
  return why === "unauthorized" ? "войдите в кабинет заново — сообщение не ушло"
       : why === "unknown event" ? "неизвестное событие"
       : why === "too many" ? "слишком много сообщений за час — попробуйте позже" : "нет прав писать в рабочую группу";
}
