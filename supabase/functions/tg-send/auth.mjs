// tg-send · кто вправе писать в Telegram-группу клиента. Чистые функции без сети
// и базы — их гоняет tests/probe_tgsend.js (node), а index.ts только достаёт
// вызывающего, проект и видимость проекта под правами самого вызывающего.
//
// Раньше tg-send звали публичным ключом сайта: любой, кто знает id проекта, мог
// прислать клиенту «Материалы на согласование» со своими ссылками от имени бота
// агентства. Теперь:
//   * служба (ключ service_role) — любое известное событие;
//   * вошедший сотрудник (владелец, сотрудник, суперадмин) — по проекту своего
//     агентства, который он видит (видимость считает база, RLS projects) и с
//     которым работает (владелец, директор, право смотреть или править проекты:
//     одного права на финансы мало), кроме напоминаний о сроке — их шлёт служба;
//   * клиент, уволенный, без роли, без профиля, без входа — отказ;
//   * кнопки, которые кабинет строит из своего адреса («Откройте в платформе» у
//     материалов, брифа, отчёта; «Посмотреть и согласовать»), — только на адреса
//     самой платформы (cleanData): бот агентства не ведёт под видом платформы на
//     чужой сайт. Ссылка на материал этапа (Drive, Figma, Notion) — любая https;
//   * не больше LIMIT_HOUR сообщений в час от одного человека в группу проекта;
//     подсчёт не удался — отказ (overLimit). Гонку параллельных запросов
//     принимаем: лимит — от засыпания группы, а не точный счётчик.

export const KNOWN = new Set(["stage_start", "stage_done", "project_done", "brief_ready", "content_ready",
  "deadline_soon", "deadline_overdue", "report_published", "task_review", "client_remind", "client_week", "remind_task", "test"]);
export const SERVICE_ONLY = new Set(["deadline_soon", "deadline_overdue", "client_remind", "client_week"]);
export const STAFF_ROLES = new Set(["agency_owner", "member", "superadmin"]);
export const LIMIT_HOUR = 30;
/* адреса платформы: прод и превью этого проекта на Vercel */
const OWN_HOST = /^(?:www\.)?detroyd\.com$|^triada-phi\.vercel\.app$|^triada(?:-[a-z0-9-]+)?-detroydprojects\.vercel\.app$/i;   /* домены проекта в Vercel */
export function ownLink(u) {
  try { const x = new URL(String(u || "")); return x.protocol === "https:" && OWN_HOST.test(x.hostname) && !x.username && !x.password; } catch { return false; }
}
/* поля-кнопки, которые кабинет строит из location.origin, — по событиям */
export const OWN_LINK_FIELDS = { task_review: ["cab", "link"], content_ready: ["link"], brief_ready: ["link"], report_published: ["link"] };
/* data — объект; кнопки на платформу — только свои адреса, иначе без кнопки */
export function cleanData(d, eventType) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const out = { ...d };
  for (const k of OWN_LINK_FIELDS[String(eventType)] || []) if (k in out && !ownLink(out[k])) delete out[k];
  return out;
}
/* за час уже count сообщений; не посчитали (ошибка) — отказ */
export function overLimit(count, error) {
  if (error || typeof count !== "number") return true;
  return count >= LIMIT_HOUR;
}

/* Кнопки клиента под «Материалы на согласование» — те же, что ждёт tg-client (approve.mjs, копия сверяется пробой).
   callback_data ≤ 64 байт: "ca:a:" + uuid = 41. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function approvalKeyboard(id) {
  if (!UUID.test(String(id || ""))) return null;
  const a = String(id).toLowerCase();
  return { inline_keyboard: [[
    { text: "✓ Согласовать", callback_data: "ca:a:" + a },
    { text: "✎ Есть правки", callback_data: "ca:r:" + a },
  ]] };
}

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
   project: {id, agency_id} | null; seen — проект виден вызывающему под его правами;
   works — работает с проектами (владелец, директор, право projects.view/edit) */
export function authorize(caller, project, eventType, seen, works) {
  if (!KNOWN.has(String(eventType))) return { ok: false, why: "unknown event" };
  if (caller && caller.kind === "service") return { ok: true };
  if (!caller || caller.kind !== "user" || !caller.id) return { ok: false, why: "unauthorized" };
  if (caller.archived_at || !caller.role) return { ok: false, why: "unauthorized" };
  const role = String(caller.role);
  if (!STAFF_ROLES.has(role)) return { ok: false, why: "forbidden" };          /* клиент пишет агентству через своего бота, не в группу от его имени */
  if (SERVICE_ONLY.has(String(eventType))) return { ok: false, why: "forbidden" };
  if (!project || !project.id) return { ok: false, why: "forbidden" };
  const sameAgency = !!caller.agency_id && String(caller.agency_id) === String(project.agency_id || "");
  if (role !== "superadmin" && !sameAgency) return { ok: false, why: "forbidden" };
  if (!seen || !works) return { ok: false, why: "forbidden" };
  /* «Напомнить» в «Циклах»: то же право, что у кнопки в боте (tg-webhook/remind.mjs) — владелец и директор */
  if (String(eventType) === "remind_task" && role !== "agency_owner" && role !== "superadmin" && !caller.is_director) return { ok: false, why: "forbidden" };
  return { ok: true };
}

/* Текст отказа — по-русски: его видит человек в кабинете. */
export function denyText(why) {
  return why === "unauthorized" ? "войдите в кабинет заново — сообщение не ушло"
       : why === "unknown event" ? "неизвестное событие"
       : why === "too many" ? "слишком много сообщений в группу за час — попробуйте позже" : "нет прав писать в группу этого проекта";
}
