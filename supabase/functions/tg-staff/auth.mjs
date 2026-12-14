// tg-staff · кто вправе слать уведомление. Чистые функции без сети и базы —
// их гоняет tests/probe_tgstaff.js (node), а index.ts только достаёт вызывающего.
//
// Раньше tg-staff вызывали публичным ключом сайта: любой, кто знает id профиля,
// мог прислать сотруднику «Новую задачу» от имени бота. Теперь:
//   * служба (ключ service_role: tg-cron, tg-webhook) — любое событие;
//   * вошедший пользователь — только своему агентству, только свои виды событий:
//       сотрудник — новая задача, просьба проверить, вердикт, решение клиента, тест;
//       клиент    — только решение клиента;
//       тест      — только себе;
//       напоминание о сроке — только служба;
//   * адресат вошедшего пользователя — сотрудник (владелец или сотрудник), не клиент;
//   * уволенный, без роли, без профиля, без входа — отказ.

export const STAFF_EVENTS = new Set(["new_task", "review_request", "review_verdict", "client_decision", "test"]);
export const CLIENT_EVENTS = new Set(["client_decision"]);
export const STAFF_ROLES = new Set(["agency_owner", "member", "superadmin"]);
const KNOWN = new Set(["new_task", "review_request", "review_verdict", "client_decision", "deadline_reminder", "test"]);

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
   recipient: профиль адресата {id, agency_id} | null */
export function authorize(caller, recipient, eventType) {
  if (!KNOWN.has(String(eventType))) return { ok: false, why: "unknown event" };
  if (caller && caller.kind === "service") return { ok: true };
  if (!caller || caller.kind !== "user" || !caller.id) return { ok: false, why: "unauthorized" };
  if (caller.archived_at || !caller.role) return { ok: false, why: "unauthorized" };
  if (!recipient || !recipient.id) return { ok: false, why: "forbidden" };
  const role = String(caller.role);
  if (eventType === "test") return String(caller.id) === String(recipient.id) ? { ok: true } : { ok: false, why: "forbidden" };
  const allowed = role === "client" ? CLIENT_EVENTS : STAFF_EVENTS;
  if (!allowed.has(String(eventType))) return { ok: false, why: "forbidden" };
  const sameAgency = !!caller.agency_id && String(caller.agency_id) === String(recipient.agency_id || "");
  if (role !== "superadmin" && !sameAgency) return { ok: false, why: "forbidden" };
  /* адресат — сотрудник агентства: клиенту бот сотрудников задач и вердиктов не шлёт (у клиента свой бот, tg-client) */
  if (!STAFF_ROLES.has(String(recipient.role || ""))) return { ok: false, why: "forbidden" };
  return { ok: true };
}

/* «Поставил / Отправил / Проверил» — подпись считаем по профилю вызывающего, а не
   берём из запроса (иначе можно подписаться чужим именем). Правила — как у _tgBy в
   кабинете: сотрудник — «Имя · Директор / · Проект-менеджер», остальные —
   «Генеральный профиль · Агентство». Службе верим. */
export function byLine(caller, agencyName) {
  if (!caller || String(caller.role || "") !== "member")
    return ("Генеральный профиль · " + (String(agencyName || "").trim() || "Агентство")).slice(0, 120);
  let s = String(caller.full_name || "").trim() || "Коллега";
  if (caller.is_director) s += " · Директор"; else if (caller.is_pm) s += " · Проект-менеджер";
  return s.slice(0, 120);
}
export function signedBy(caller, data, agencyName) {
  if (!caller || caller.kind !== "user") return data;
  const out = { ...(data || {}) };
  if ("by" in out) out.by = byLine(caller, agencyName);
  return out;
}

/* Текст отказа — по-русски: его видит человек в кабинете. */
export function denyText(why) {
  return why === "unauthorized" ? "войдите в кабинет заново — уведомление не ушло"
       : why === "unknown event" ? "неизвестное событие" : "нет прав на это уведомление";
}
