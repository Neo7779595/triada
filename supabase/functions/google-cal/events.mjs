// google-cal · что положить в Google Календарь. Чистые функции без сети и базы —
// их гоняет tests/probe_gcal.js (node), а index.ts только ходит в Google и в базу.
//
// Событие задачи приглашает её ответственных — гостями, по подтверждённой «Рабочей почте Google»
// из профиля (google_email_ok: адрес пришёл из Google или его вписал владелец агентства): Google сам кладёт
// событие в их личные календари. Письмо Google отправляет, только когда меняется состав гостей
// (назначили, сняли, передали); перенос срока, статус и название уходят молча.
// Сделанной или уже прошедшей задаче новых гостей не добавляем — иначе первый проход разослал бы
// приглашения по всему старому; кто уже приглашён — остаётся.
// Кого звали (gids), отпечаток их адресов (gh), «заморожена» (fz) и когда писали (sa) — в закрытой таблице
// gcal_event_state, не в google_links (её читают все в агентстве, включая клиентов).
// Письма по одной задаче — не чаще раза в 10 минут: смена гостей внутри этого окна откладывается до его конца.

export const APP_URL_DEFAULT = "https://detroyd.com";
const ST_RU = {
  done: "готово", active: "в работе", wait: "в очереди", review: "на проверке",
  changes: "на доработке", hold: "на паузе", todo: "в очереди", doing: "в работе",
};
/* Цвета календаря Google: 8 — серый, 9 — синий, 5 — жёлтый */
const COLOR = { done: "8", active: "9", review: "5", changes: "5", hold: "8", wait: "9" };
const PRIO_RU = { urgent_important: "срочно и важно", urgent: "срочно", important: "важно", normal: "обычный" };
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)/;
export const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_GUESTS = 20;              // больше гостей у задачи не бывает в жизни; предел — чтобы не упереться в лимиты Google
export const MAIL_GAP_MS = 10 * 60_000;   // письма гостям одной задачи — не чаще раза в 10 минут

export function fingerprint(o) {
  const s = JSON.stringify(o);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return String(h);
}

/* Свой номер события: «tk»/«st» + номер записи без дефисов — только символы base32hex, как требует Google.
   Повторная вставка того же события получает 409, а не второе событие с вторым приглашением. */
export function eventId(type, id) {
  const s = String(id || "");
  if (!UUID.test(s)) return null;
  return (type === "task" ? "tk" : "st") + s.replace(/-/g, "").toLowerCase();
}

/* «2026-12-11» + дни → «2026-12-12»: по календарю, без часового пояса функции */
function addDays(d, n) {
  const m = DAY.exec(d);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n)).toISOString().slice(0, 10);
}

/* Когда: со временем — час (23:30 → до 00:30 следующего дня), без времени — весь день. Плохая дата — null. */
export function whenOf(due, dueTime, tz) {
  const d = String(due || "").slice(0, 10);
  if (!DAY.test(d)) return null;
  const t = TIME.exec(String(dueTime || ""));
  if (t) {
    const h = +t[1], mi = t[2], endDay = h === 23 ? addDays(d, 1) : d, endH = String((h + 1) % 24).padStart(2, "0");
    return {
      start: { dateTime: d + "T" + t[1] + ":" + mi + ":00", timeZone: tz },
      end: { dateTime: endDay + "T" + endH + ":" + mi + ":00", timeZone: tz },
    };
  }
  return { start: { date: d }, end: { date: addDays(d, 1) } };
}

/* Сегодня в часовом поясе агентства — «2026-12-12» */
export function todayIn(tz, now = new Date()) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now); }
  catch (_) { return now.toISOString().slice(0, 10); }
}

/* Задача «заморожена» для приглашений: сделана или срок уже прошёл */
export const frozen = (t, today) => t.status === "done" || String(t.due_date || "").slice(0, 10) < today;

/* Кто ответственный: основной (assignee_id) первым, затем остальные — как в кабинете (asgOf) */
export function assigneeIds(t) {
  const out = [];
  const add = (v) => { const s = v == null ? "" : String(v).trim(); if (s && !out.includes(s)) out.push(s); };
  add(t && t.assignee_id);
  if (t && Array.isArray(t.assignees)) t.assignees.forEach(add);
  return out;
}

/* Гости события. people — { id: { name, email, ok, archived, client } } (только люди агентства).
   Гость — сотрудник (не клиент, не уволенный) с подтверждённой почтой. Почта — в нижнем регистре, без повторов.
   guests и gids — параллельные списки (адрес и номер профиля). */
export function guestsOf(t, people) {
  const seen = new Set(), guests = [], gids = [], names = [];
  for (const id of assigneeIds(t)) {
    const p = people && people[id];
    if (!p || p.archived || p.client) continue;
    names.push(String(p.name || "").trim() || "Сотрудник");
    const e = String(p.email || "").trim().toLowerCase();
    if (!p.ok || !EMAIL.test(e) || e.length > 254 || seen.has(e) || guests.length >= MAX_GUESTS) continue;
    seen.add(e);
    guests.push({ email: e, displayName: names[names.length - 1] });
    gids.push(id);
  }
  return { guests, gids, names };
}

export function stageEvent(s, proj, tz, appUrl = APP_URL_DEFAULT) {
  const when = whenOf(s.due_date, s.due_time, tz);
  if (!when) return null;
  const done = s.status === "done";
  return {
    status: "confirmed",
    summary: (done ? "✅ " : "🔵 ") + "Этап: " + s.name,
    description: [
      "Проект: " + proj.name,
      "Статус: " + (ST_RU[s.status] || s.status || "—"),
      s.link ? "Материалы: " + s.link : "",
      appUrl + "/?project=" + proj.id + "&stage=" + s.id,
    ].filter(Boolean).join("\n"),
    colorId: COLOR[s.status] || "9",
    ...when,
    reminders: { useDefault: false, overrides: done ? [] : [{ method: "popup", minutes: 24 * 60 }] },
    extendedProperties: { private: { triada_type: "stage", triada_id: String(s.id) } },
  };
}

export function taskEvent(t, proj, tz, people, appUrl = APP_URL_DEFAULT) {
  const when = whenOf(t.due_date, t.due_time, tz);
  if (!when) return null;
  const done = t.status === "done";
  const g = guestsOf(t, people);
  return {
    status: "confirmed",
    summary: (done ? "✅ " : "") + t.title,
    description: [
      "Проект: " + proj.name,
      g.names.length ? (g.names.length > 1 ? "Ответственные: " : "Ответственный: ") + g.names.join(", ") : "",
      "Статус: " + (ST_RU[t.status] || t.status || "—"),
      t.priority ? "Приоритет: " + (PRIO_RU[String(t.priority)] || t.priority) : "",
      appUrl + "/?project=" + proj.id + "&task=" + t.id,
    ].filter(Boolean).join("\n"),
    colorId: COLOR[t.status] || "9",
    ...when,
    attendees: g.guests,
    guestsCanModify: false, guestsCanInviteOthers: false, guestsCanSeeOtherGuests: true,
    reminders: { useDefault: false, overrides: done ? [] : [{ method: "popup", minutes: 120 }] },
    extendedProperties: { private: { triada_type: "task", triada_id: String(t.id) } },
  };
}

/* отпечаток адресов гостей — чтобы заметить и смену почты у того же человека */
export const guestHash = (guests) => fingerprint((guests || []).map((a) => a.email).sort());

/* Что сделать с календарём проекта.
   items — [{type, id, ev, gids, frozen}] (ev уже построен, gids — номера профилей гостей по порядку attendees);
   links — связи событий с состоянием в meta: gids, gh — кого уже звали; fz — была «заморожена»; sa — когда писали.
   Операции:
     {op:"insert", key, ev, hash, gids, gh, fz, send}
     {op:"patch",  key, link, ev, hash, gids, gh, fz, send}   (+ wait — до какого времени отложена смена гостей)
     {op:"skip",   key}
     {op:"delete", link, send}
   send — sendUpdates для Google: "all", когда меняется состав гостей у живой задачи (новым — приглашение,
   снятым — отмена), иначе "none". У «замороженной» задачи (сделана или срок прошёл) гостей не добавляем
   и писем не шлём — ни при правке, ни при удалении.
   Гостям этой задачи писали меньше 10 минут назад, а состав опять сменился — событие правим без поля
   attendees (Google оставляет прежних гостей), в состоянии остаются прежние gids/gh, wait = когда окно
   кончится: проход после этого увидит разницу и отправит смену гостей с письмами.
   Иначе добавленный через минуту второй ответственный попал бы в гости молча и приглашения не получил. */
export function planSync(items, links, now = Date.now()) {
  const byKey = {};
  (links || []).forEach((l) => { byKey[l.entity_type + ":" + l.entity_id] = l; });
  const ops = [], seen = new Set();
  const until = (meta) => (Number(meta && meta.sa) > 0 ? Number(meta.sa) + MAIL_GAP_MS : 0);
  for (const it of items || []) {
    if (!it || !it.ev) continue;
    const key = it.type + ":" + it.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const link = byKey[key], meta = link && link.meta && typeof link.meta === "object" ? link.meta : {};
    const had = Array.isArray(meta.gids) ? meta.gids.map(String) : [];
    let ev = it.ev, gids = Array.isArray(it.gids) ? it.gids.map(String) : [];
    const fz = !!it.frozen;
    if (fz && Array.isArray(ev.attendees)) {                       // сделана или прошла: только уже приглашённые
      const keep = gids.map((g) => had.includes(g));
      ev = { ...ev, attendees: ev.attendees.filter((_, i) => keep[i]) };
      gids = gids.filter((_, i) => keep[i]);
    }
    let gh = guestHash(ev.attendees), wait = 0;
    const changed = !!link && gh !== (meta.gh || guestHash([]));
    if (changed && !fz && until(meta) > now) {                      // писали недавно — смену гостей отложить
      wait = until(meta);
      ev = { ...ev };
      delete ev.attendees;                                          // правка без attendees — Google оставит прежних гостей
      gids = had; gh = meta.gh || guestHash([]);
    }
    const hash = fingerprint(ev);
    if (link && link.synced_hash === hash && !!meta.fz === fz && !changed) { ops.push({ op: "skip", key }); continue; }
    if (link) {
      const send = !fz && changed && !wait ? "all" : "none";
      const o = { op: "patch", key, link, ev, hash, gids, gh, fz, send };
      if (wait) o.wait = wait;
      ops.push(o);
    } else {
      ops.push({ op: "insert", key, ev, hash, gids, gh, fz, send: !fz && ev.attendees && ev.attendees.length ? "all" : "none" });
    }
  }
  for (const l of links || []) {
    const key = l.entity_type + ":" + l.entity_id;
    if (seen.has(key)) continue;
    const m = l.meta && typeof l.meta === "object" ? l.meta : {};
    const had = Array.isArray(m.gids) ? m.gids : [];
    ops.push({ op: "delete", link: l, send: had.length && !m.fz && !(until(m) > now) ? "all" : "none" });
  }
  return ops;
}

/* Удаления событий, чьи задачи и этапы со сроком переехали в другой проект, пропускаем: событие перенесёт
   (молча, с гостями) проход того проекта. moved — номера таких записей. */
export function withoutMoved(ops, moved) {
  const m = new Set([...(moved || [])].map(String));
  return (ops || []).filter((o) => !(o.op === "delete" && o.link && m.has(String(o.link.entity_id))));
}

/* Сколько гостей затронет письмо операции — для дневного лимита писем агентства */
export function mailCount(op) {
  if (!op || op.send !== "all") return 0;
  if (op.op === "delete") return (op.link && op.link.meta && Array.isArray(op.link.meta.gids)) ? op.link.meta.gids.length : 0;
  const before = op.link && op.link.meta && Array.isArray(op.link.meta.gids) ? op.link.meta.gids.length : 0;
  return Math.max(1, (op.gids || []).length + before);
}

/* Что делать со строкой очереди после попытки:
     "delete"    — готово (или проекта нет / закрыт) — убрать ровно взятую отметку;
     "retry_now" — не успели по времени или проект занят другим проходом — оставить, без штрафа;
     "backoff"   — ошибка Google или базы — попытка +1, повтор позже. */
export function queueOutcome(res) {
  if (!res) return "backoff";
  if (res.gone || res.skipped || (res.ok && res.done !== false)) return "delete";
  if (res.notTried || res.busy || res.timeout) return "retry_now";
  return "backoff";
}
