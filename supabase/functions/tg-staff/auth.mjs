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
//   * уволенный, без роли, без профиля, без входа — отказ.

export const STAFF_EVENTS = new Set(["new_task", "review_request", "review_verdict", "client_decision", "test"]);
export const CLIENT_EVENTS = new Set(["client_decision"]);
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
  return { ok: true };
}

/* «Поставил / Отправил / Проверил» — имя берём у вызывающего, а не из запроса:
   иначе можно подписать сообщение чужим именем. Службе верим. */
export function signedBy(caller, data) {
  if (!caller || caller.kind !== "user") return data;
  const out = { ...(data || {}) };
  if ("by" in out) out.by = String(caller.full_name || "").slice(0, 80) || undefined;
  return out;
}
