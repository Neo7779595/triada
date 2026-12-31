// Личные настройки уведомлений: что присылать, когда и в какие дни. Одни правила на всех отправителей бота; кабинет
// (index.html, PM_NT) показывает тот же список — совпадение сверяет tests/probe_tgnotify.js. Хранится в profiles.tg_settings:
//   <ключ>: true|false      — включено ли
//   at:   {<ключ>: 8}       — час по Ташкенту
//   days: {<ключ>: "work"}  — ежедневным: all | work (будни); еженедельным: 1–7, понедельник — 1
//   off:  {<ключ>: ["debt"]} — какие виды не присылать
//   alert_max: 1 | 3 | 5    — тревог в день
//   quiet: {from: 22, to: 8} — тихие часы: приходит, но без звука
// Чего нет или что испорчено — работает как по умолчанию: настройка не повод потерять уведомление.

export const ITEMS = [
  { k: "new_task", g: "event", h: "Новая задача" },
  { k: "review_request", g: "event", h: "Просят проверить" },
  { k: "review_verdict", g: "event", h: "Решение по вашей работе" },
  { k: "client_decision", g: "event", h: "Ответ клиента" },
  { k: "booking_assigned", g: "event", h: "Съёмка или встреча" },
  { k: "message", g: "event", h: "Сообщения от коллег" },
  { k: "deadline_reminder", g: "event", h: "Сроки задач и этапов", kinds: [["day_before", "За день"], ["morning", "Утром в день срока"], ["soon", "Незадолго до срока"], ["overdue", "Когда срок прошёл"]] },
  { k: "link_watch", g: "event", h: "Ссылка не открывается", need: "monitoring" },
  { k: "content_today", g: "plan", h: "Публикации на сегодня", at: 9, hours: [6, 14], need: "projects", all: true },
  { k: "owner_morning", g: "plan", h: "Утро владельца", at: 9, hours: [6, 14], need: "boss" },
  { k: "owner_content", g: "plan", h: "Контент на завтра", at: 18, hours: [12, 22], need: "boss" },
  { k: "owner_evening", g: "plan", h: "Итог дня", at: 19, hours: [16, 23], need: "boss" },
  { k: "owner_clients", g: "plan", h: "Неделя для клиентов", at: 17, hours: [9, 22], wday: 5, need: "boss" },
  { k: "owner_week", g: "plan", h: "Итог недели", at: 20, hours: [9, 23], wday: 5, need: "boss" },
  { k: "owner_alert", g: "alert", h: "Тревоги", need: "boss", max: 3, kinds: [["gap", "Не хватит денег", "fin"], ["debt", "Клиент не платит", "fin"], ["silent", "Клиент молчит"], ["contract", "Кончается договор"], ["stage", "Просрочен этап"]] },
];
export const MAXES = [1, 3, 5];
export const item = (k) => ITEMS.find((i) => i.k === k) || null;
const obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const int = (v, a, b, d) => Number.isInteger(v) && v >= a && v <= b ? v : d;
const st = (p) => obj(p && p.tg_settings);
const isBoss = (p) => !!p && (p.role === "agency_owner" || (p.role === "member" && !!p.is_director));

/* что из списка вообще положено этому человеку; can — право на раздел, fin — видит деньги */
export const itemsFor = (p, can, fin) => ITEMS.filter((i) => i.need === "boss" ? isBoss(p) : i.need ? can(i.need) : true).map((i) => i.kinds ? { ...i, kinds: i.kinds.filter((x) => x[2] !== "fin" || fin) } : i);
/* сводки руководителя владельцу включены сразу, директору — если включит сам; остальное включено всем */
export function on(p, k) { const i = item(k), v = st(p)[k]; return i && i.need === "boss" ? (p.role === "agency_owner" ? v !== false : v === true) : v !== false; }
export function hourOf(p, k) { const i = item(k); return i && i.at !== undefined ? int(obj(st(p).at)[k], i.hours[0], i.hours[1], i.at) : null; }
export function daysOf(p, k) { const i = item(k), v = obj(st(p).days)[k]; return i.wday ? int(v, 1, 7, i.wday) : v === "work" ? "work" : "all"; }
/* пора ли: час и день — по Ташкенту */
export function dueAt(p, k, hour, iso) {
  const w = new Date(iso + "T00:00:00Z").getUTCDay() || 7, d = daysOf(p, k);
  return on(p, k) && hourOf(p, k) === hour && (typeof d === "number" ? d === w : d === "all" || w <= 5);
}
export const kindOn = (p, k, kind) => { const o = obj(st(p).off)[k]; return !(Array.isArray(o) && o.includes(kind)); };
export const alertMax = (p) => MAXES.includes(st(p).alert_max) ? st(p).alert_max : 3;
export function quietOf(p) { const q = obj(st(p).quiet), f = int(q.from, 0, 23, -1), t = int(q.to, 0, 23, -1); return f < 0 || t < 0 || f === t ? null : { from: f, to: t }; }
/* сейчас тихие часы? через полночь тоже: 22 → 8 */
export function quietNow(p, hour) { const q = quietOf(p); return !!q && (q.from < q.to ? hour >= q.from && hour < q.to : hour >= q.from || hour < q.to); }
export const tkHour = (now = Date.now()) => new Date(now + 5 * 3600e3).getUTCHours();

/* одна правка настроек — новый объект; чужие ключи не трогаем. Возвращает null, если правка бессмысленна */
export function patch(settings, what, k, v) {
  const s = { ...obj(settings) }, i = item(k), sub = (n, val) => { const o = { ...obj(s[n]) }; if (val === undefined) delete o[k]; else o[k] = val; s[n] = o; };
  if (what === "quiet") { if (v === null) { delete s.quiet; return s; } return quietOf({ tg_settings: { quiet: v } }) ? { ...s, quiet: { from: v.from, to: v.to } } : null; }
  if (!i) return null;
  if (what === "on") { s[k] = !!v; return s; }
  if (what === "at" && i.hours && int(v, i.hours[0], i.hours[1], -1) >= 0) { sub("at", v); return s; }
  if (what === "days" && i.at !== undefined && (i.wday ? int(v, 1, 7, 0) : v === "all" || v === "work")) { sub("days", v); return s; }
  if (what === "kind" && i.kinds && i.kinds.some((x) => x[0] === v)) { const o = obj(s.off)[k], a = Array.isArray(o) ? o : []; sub("off", a.includes(v) ? a.filter((x) => x !== v) : [...a, v]); return s; }
  if (what === "max" && i.max && MAXES.includes(v)) { s.alert_max = v; return s; }
  return null;
}
