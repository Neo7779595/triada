// tg-planner · тексты сообщений Планёрки. Чистые функции без сети и базы —
// их гоняет tests/probe_pltg.js (node), а index.ts только отправляет.
// Разметка — HTML Telegram: всё, что пришло из базы, — через esc().

import { appBtn, plannerPlace, withBtn } from "../_shared/open.mjs";
import { DOT, FOLD, card, quote, section, spaced, title } from "../_shared/fmt.mjs";

export const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]));
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
/* «2026-12-09» → «9 декабря»; дату считаем по строке, без Date: часовой пояс функции её не сдвинет */
export function fmtDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m && +m[2] >= 1 && +m[2] <= 12 ? (+m[3]) + " " + MM[+m[2] - 1] : "";
}
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const tm = (v) => (TIME.test(String(v || "")) ? String(v) : "");

export const TG_TEXT_LIMIT = 4096;     // обычное сообщение
export const TG_CAPTION_LIMIT = 1024;  // подпись под баннером

/* сводка уходит в личный чат — кнопка открывает кабинет прямо в Telegram, у каждой сводки своя (_shared/open.mjs) */
const openKb = (d) => withBtn(null, appBtn(plannerPlace(d)));
/* раздел списком: «Просрочено: 14», не больше cap строк, остальное — «…и ещё N» */
function part(mark, head, items, total, line, cap) {
  const list = Array.isArray(items) ? items.slice(0, cap) : [], n = Math.max(Number(total) || 0, list.length), more = n - list.length;
  return n ? section(mark, head + ": " + n, [...list.map(line), more > 0 && "…и ещё " + more]) : "";
}

/* строка: впереди время или дата, дальше название, в скобках — проект и прочее */
const row = (lead, name, tail) => { const t = tail.map((v) => String(v ?? "").trim()).filter(Boolean).map(esc).join(", "); return (lead ? "<b>" + esc(lead) + "</b>  " : "▸ ") + esc(name) + (t ? " <i>(" + t + ")</i>" : ""); };
const when = (iso, t) => fmtDay(iso) + (tm(t) ? ", " + tm(t) : "");

/* «Застряли»: «Прайс (Входящие, 9 дн.)»; колонку и дни — только если они есть и в порядке */
function staleLine(x) {
  const n = Number(x && x.days);
  return row("", x && x.title, [x && x.proj, String((x && x.col) ?? "").trim() && "«" + String(x.col).trim() + "»", Number.isInteger(n) && n >= 1 ? n + " дн." : ""]);
}

/* Утренняя сводка: просрочено, сегодня, «Мой день», застряли — задачи, где человек ответственный (проекты и дела агентства,
   миграции 20261214180000_planner_ops_tg и 20261215000000_planner_ops_retire). Пустые разделы не печатаем.
   Не влезает в 4096 знаков — сокращаем списки, а не обрезаем текст посередине тега. */
export function digestText(d) {
  for (let cap = 8; cap >= 0; cap--) {
    const parts = [
      part(DOT.red, "Просрочено", d.overdue, d.overdue_n, (x) => row(when(x.due, x.time), x.title, [x.proj]), cap),
      part(DOT.yellow, "Сегодня", d.today, d.today_n, (x) => row(tm(x.time), x.title, [x.proj]), cap),
      part(DOT.green, "Мой день", d.myday, d.myday_n, (x) => row("", x.title, [x.proj]), cap),
      part(DOT.gray, "Застряли", d.stale, d.stale_n, staleLine, cap),
    ].filter(Boolean);
    if (!parts.length) return null;                              // сказать нечего — не пишем
    const s = card("<b>Планёрка на сегодня</b>\n" + esc(fmtDay(d.day)), parts, "<i>Выключить сводку: «Мой день» в Планёрке, кнопка «Утренняя сводка»</i>");
    if (s.length <= TG_TEXT_LIMIT) return s;
  }
  return null;
}

/* ——— Сводки Нусайбы (миграция 20261228090000_kitten_briefs): план на день, кто чем занят, загрузка ——— */
const MARK = { over: DOT.red, urgent_important: DOT.red, important: DOT.yellow, urgent: DOT.yellow, today: DOT.green, soon: DOT.yellow };
const SEC = { over: "Просрочено", urgent_important: "Срочно и важно", important: "Важно", urgent: "Срочно", neither: "Остальное на сегодня",
  today: "На сегодня", soon: "Важно, срок скоро", stale: "Застряли" };
const DIF = { hard: "сложная", medium: "средняя", easy: "простая" };
const plural = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
export const tasksN = (n) => n + " " + plural(n, "задача", "задачи", "задач");
const num = (v) => (Number.isInteger(+v) && +v > 0 ? +v : 0);
const who = (w) => (Array.isArray(w) && w.length ? w.slice(0, 3).join(", ") + (w.length > 3 ? " и ещё " + (w.length - 3) : "") : "");
const planLine = (k, x) => row(k === "over" || k === "soon" ? when(x.d, x.tm) : tm(x.tm), x.t, [x.p, k === "stale" && num(x.days) ? num(x.days) + " дн." : "", DIF[x.df] || "", who(x.w)]);
/* кто чем занят: у каждого имя, под ним — его задачи */
function busyRows(p) {
  const now = Array.isArray(p.now) ? p.now : [], act = Math.max(num(p.act), now.length);
  return ["<b>" + esc(p.nm) + "</b>" + (act > 1 ? ", в работе " + act : ""), ...now.map((x) => row("", x.t, [x.p, x.run ? "идёт таймер" : ""])), act > now.length && "и ещё " + (act - now.length)].filter(Boolean);
}
const loadRows = (p) => ["<b>" + esc(p.nm) + "</b>: " + tasksN(num(p.n)) + (num(p.over) ? ", просрочено " + num(p.over) : ""),
  [[p.hard, "сложных"], [p.mid, "средних"], [p.easy, "простых"], [p.none, "без сложности"]].filter((x) => num(x[0])).map((x) => x[1] + " " + num(x[0])).join(", ")].filter(Boolean);
/* группы людей: сколько всего — по всем, в списке — первые cap */
function people(groups, cap) {
  let left = cap;
  return groups.map(([mark, head, l, f, tight]) => { const a = l.slice(0, Math.max(left, 0)); left -= a.length; if (!l.length) return "";
    const g = a.map(f), more = l.length - a.length; if (more) g.push(["…и ещё " + more]); return title(mark, head + ": " + l.length) + "\n" + quote(tight ? g.flat() : spaced(g), g.length > FOLD); }).filter(Boolean);
}
export function briefText(d) {
  if (!d || typeof d !== "object") return null;
  const day = fmtDay(d.day);
  for (let cap = 12; cap >= 0; cap--) {
    let head = "", sub = "", parts = [];
    if (d.kind === "plan") {
      head = (d.who === "me" ? "План на " : "Задачи команды на ") + day;
      parts = (Array.isArray(d.sec) ? d.sec : []).filter((s) => s && SEC[s.k]).map((s) => part(MARK[s.k] || DOT.gray, SEC[s.k], s.items, s.n, (x) => planLine(s.k, x), cap)).filter(Boolean);
    } else if (d.kind === "busy" || d.kind === "load") {
      const l = Array.isArray(d.people) ? d.people : [];
      const c = Math.max(cap * 3, 1), idle = (p) => !(Array.isArray(p.now) && p.now.length), nm = (p) => esc(p.nm);
      if (l.length) { head = d.kind === "busy" ? "Кто чем занят" : "Загрузка команды"; sub = day;
        parts = d.kind === "busy" ? people([[DOT.green, "Работают", l.filter((p) => !idle(p)), busyRows], [DOT.yellow, "Ничего не начали", l.filter((p) => idle(p) && num(p.n)), (p) => [nm(p) + ": открыто " + tasksN(num(p.n))], 1], [DOT.gray, "Без задач", l.filter((p) => idle(p) && !num(p.n)), (p) => [nm(p)], 1]], c)
          : people([[DOT.red, "С просрочкой", l.filter((p) => num(p.n) && num(p.over)), loadRows], [DOT.green, "Без просрочки", l.filter((p) => num(p.n) && !num(p.over)), loadRows], [DOT.gray, "Свободны", l.filter((p) => !num(p.n)), (p) => [nm(p)], 1]], c); }
    }
    if (!parts.length) return null;
    const s = card("<b>" + head + "</b>" + (sub ? "\n" + sub : ""), parts, !d.quiet && "<i>Пишет Нусайба. Время и состав: кабинет, Нусайба, «Сводки»</i>");
    if (s.length <= TG_TEXT_LIMIT) return s;
  }
  return null;
}

/* «Скоро срок» личного дела больше не шлём (личной Планёрки нет с этапа 6г): сроки задач напоминает tg-cron. */
export function buildText(d) {
  if (!d || typeof d !== "object") return null;
  if (d.kind === "digest") return digestText(d);
  if (d.kind === "brief") return briefText(d.data);
  return null;
}

/* Сколько пунктов ушло — для журнала. Названия задач и проектов в журнал не пишем:
   в журнале — только числа (раньше telegram_outbox читало всё агентство). */
export function logCounts(d) {
  if (!d) return {};
  if (d.kind === "digest") return { overdue: +d.overdue_n || 0, today: +d.today_n || 0, myday: +d.myday_n || 0, stale: +d.stale_n || 0 };
  if (d.kind === "brief") return { brief: String((d.data && d.data.kind) || ""), tasks: +(d.data && d.data.n) || 0 };
  return { items: 1 };
}

/* Строка журнала: без названий, без агентства (её видит только суперадмин). */
export function logRow(it, res) {
  return {
    project_id: null, agency_id: null, chat_id: (it && it.chat_id) ?? null,
    event_type: "planner:" + String((it && it.kind) || "unknown"),
    payload: { profile_id: (it && it.profile_id) ?? null, day: (it && it.day) ?? null, ...logCounts(it) },
    status: res.ok ? "sent" : "failed", attempts: 1,
    last_error: res.ok ? null : String(res.err || "error").slice(0, 300),
    sent_at: res.ok ? new Date().toISOString() : null,
  };
}

/* Кого спросить в этот заход: сводки Нусайбы — каждые 5 минут, прежнюю утреннюю — раз в час, как раньше
   (иначе её неудачи повторялись бы каждые 5 минут). */
export const briefFns = (min) => min >= 5 && min < 10 ? ["kitten_briefs_claim", "planner_tg_claim"] : ["kitten_briefs_claim"];

/* Повторять в следующий заход — только то, что может пройти позже: сеть (status 0),
   429 и 5xx. Закрытый чат (403: бот заблокирован), 400 — не повторяем: каждый час
   стучаться туда же бессмысленно. status -1 — отправлять было нечего. */
export const retryable = (r) => !r.ok && (r.status === 0 || r.status === 429 || r.status >= 500);

/* Отправка пачки. io — внешний мир: send(method, body) → {ok, status, err},
   banner(agencyId) → url|null, log(row). Подменяется в пробе. Отметки здесь не
   снимаем, а копим в retry: снятые раньше времени база отдала бы снова в этом же
   запуске. alive() → false — время вышло: оставшиеся не шлём, а тоже в retry. */
export async function processItems(items, io, alive = () => true) {
  let sent = 0, failed = 0;
  const retry = [];
  for (const it of Array.isArray(items) ? items : []) {
    const hasClaim = !!(it && it.claim && typeof it.claim === "object");
    let res = { ok: false, status: -1, err: "nothing to send" };
    if (!alive()) res = { ok: false, status: 0, err: "out of time" };            // не успели — в повтор
    else {
      try {
        const text = buildText(it);
        if (text && it && it.chat_id) {
          let banner = null;
          try { banner = await io.banner((it && it.agency_id) || null); } catch (_) { banner = null; }
          const call = tgCall(it.chat_id, text, banner, it);
          res = await io.send(call.method, call.body);
          /* 400 на фото — битый баннер: само сообщение всё равно должно дойти */
          if (!res.ok && call.method === "sendPhoto" && res.status === 400) res = await io.send("sendMessage", tgCall(it.chat_id, text, null, it).body);
        }
      } catch (_) { res = { ok: false, status: 0, err: "send failed" }; }   // неожиданный сбой — как сеть: повтор, остальные идут дальше
    }
    if (res.ok) sent++; else failed++;
    if (retryable(res) && hasClaim) retry.push(it.claim);
    try { await io.log(logRow(it, res)); } catch (_) { /* журнал не повод терять остальных */ }
  }
  return { sent, failed, retry };
}

/* Весь запуск: пачки у базы (claim(limit) → items), пока они полные и есть время;
   отметки неудач с временной причиной снимаем один раз, в самом конце, — тогда
   сбой у одного не останавливает рассылку остальным, а повтор будет через час.
   io.now() — часы (в пробе — подменные). */
export async function runAll(io, { batch = 50, budgetMs = 100000, maxBatches = 20 } = {}) {
  const t0 = io.now();
  const alive = () => io.now() - t0 < budgetMs;
  const total = { claimed: 0, sent: 0, failed: 0, retried: 0 };
  const retry = [];
  try {
    for (let i = 0; i < maxBatches && alive(); i++) {
      const items = await io.claim(batch);
      if (!items.length) break;
      const r = await processItems(items, io, alive);
      total.claimed += items.length; total.sent += r.sent; total.failed += r.failed;
      retry.push(...r.retry);
      if (items.length < batch) break;
    }
  } finally {
    for (const c of retry) await io.unclaim(c);
    total.retried = retry.length;
  }
  return total;
}

/* Баннер — только если текст влезает в подпись; длинная сводка уходит обычным сообщением. */
/* d.silent — тихие часы получателя: приходит без звука */
export function tgCall(chatId, text, banner, d) {
  const photo = !!banner && String(text || "").length <= TG_CAPTION_LIMIT;
  return photo
    ? { method: "sendPhoto", body: { chat_id: chatId, photo: banner, caption: text, parse_mode: "HTML", reply_markup: openKb(d), ...(d && d.silent ? { disable_notification: true } : {}) } }
    : { method: "sendMessage", body: { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: openKb(d), ...(d && d.silent ? { disable_notification: true } : {}) } };
}
