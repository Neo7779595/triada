// tg-planner · тексты сообщений Планёрки. Чистые функции без сети и базы —
// их гоняет tests/probe_pltg.js (node), а index.ts только отправляет.
// Разметка — HTML Telegram: всё, что пришло из базы, — через esc().

import { appBtn, plannerPlace, withBtn } from "../_shared/open.mjs";

export const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]));
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
/* «2026-12-09» → «9 декабря»; дату считаем по строке, без Date: часовой пояс функции её не сдвинет */
export function fmtDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m && +m[2] >= 1 && +m[2] <= 12 ? (+m[3]) + " " + MM[+m[2] - 1] : "";
}
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const tm = (v) => (TIME.test(String(v || "")) ? String(v) : "");

export const DIV = "\n──────────────────\n";
export const TG_TEXT_LIMIT = 4096;     // обычное сообщение
export const TG_CAPTION_LIMIT = 1024;  // подпись под баннером

/* сводка уходит в личный чат — кнопка открывает кабинет прямо в Telegram, у каждой сводки своя (_shared/open.mjs) */
const openKb = (d) => withBtn(null, appBtn(plannerPlace(d)));
const FOOT = DIV + "<i>DETROYD SMART</i>";

function section(head, items, total, line, cap) {
  const list = Array.isArray(items) ? items.slice(0, cap) : [];
  const n = Math.max(Number(total) || 0, list.length);
  if (!n) return "";
  const more = n - list.length;
  return "<b>" + head + " · " + n + "</b>\n<blockquote>" + list.map(line).join("\n")
    + (more > 0 ? (list.length ? "\n" : "") + "<i>…и ещё " + more + "</i>" : "") + "</blockquote>";
}

/* название пункта; у задачи проекта — ещё и проект: «Отчёт · DeTroyd Smart» (дело агентства — без него) */
const nm = (x) => esc(x && x.title) + (String((x && x.proj) ?? "").trim() ? " <i>· " + esc(String(x.proj).trim()) + "</i>" : "");

/* «Застряли»: «Прайс — «Входящие», 9 дн.»; колонку и дни — только если они есть и в порядке */
function staleLine(x) {
  const n = Number(x && x.days), days = Number.isInteger(n) && n >= 1 ? n + " дн." : "";
  const col = String((x && x.col) ?? "").trim() ? "«" + esc(String(x.col).trim()) + "»" : "";
  const tail = [col, days].filter(Boolean).join(", ");
  return "•  " + nm(x) + (tail ? " — <i>" + tail + "</i>" : "");
}

/* Утренняя сводка: просрочено, сегодня, «Мой день», застряли — задачи, где человек ответственный (проекты и дела агентства,
   миграции 20261214180000_planner_ops_tg и 20261215000000_planner_ops_retire). Пустые разделы не печатаем.
   Не влезает в 4096 знаков — сокращаем списки, а не обрезаем текст посередине тега. */
export function digestText(d) {
  for (let cap = 8; cap >= 0; cap--) {
    const parts = [
      section("Просрочено", d.overdue, d.overdue_n,
        (x) => "•  " + nm(x) + " — <i>" + esc(fmtDay(x.due) + (tm(x.time) ? ", " + tm(x.time) : "")) + "</i>", cap),
      section("Сегодня", d.today, d.today_n,
        (x) => "•  " + (tm(x.time) ? "<b>" + tm(x.time) + "</b>  " : "") + nm(x), cap),
      section("Мой день", d.myday, d.myday_n, (x) => "•  " + nm(x), cap),
      section("Застряли", d.stale, d.stale_n, staleLine, cap),
    ].filter(Boolean);
    if (!parts.length) return null;                              // сказать нечего — не пишем
    const s = "<b>Планёрка на сегодня</b>\n" + esc(fmtDay(d.day)) + DIV + "\n" + parts.join("\n\n")
      + DIV + "<i>Выключить сводку — кнопка «Утренняя сводка» в «Моём дне» Планёрки.</i>" + FOOT;
    if (s.length <= TG_TEXT_LIMIT) return s;
  }
  return null;
}

/* ——— Сводки Нусайбы (миграция 20261228090000_kitten_briefs): план на день, кто чем занят, загрузка ——— */
const SEC = { over: "Просрочено", urgent_important: "Срочно и важно", important: "Важно", urgent: "Срочно", neither: "Остальное на сегодня",
  today: "На сегодня", soon: "Важно, срок скоро", stale: "Застряли" };
const DIF = { hard: "сложная", medium: "средняя", easy: "простая" };
const plural = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
export const tasksN = (n) => n + " " + plural(n, "задача", "задачи", "задач");
const num = (v) => (Number.isInteger(+v) && +v > 0 ? +v : 0);
const who = (w) => (Array.isArray(w) && w.length ? w.slice(0, 3).map(esc).join(", ") + (w.length > 3 ? " и ещё " + (w.length - 3) : "") : "");
function planLine(k, x) {
  const t = tm(x.tm), date = k === "over" || k === "soon" ? fmtDay(x.d) + (t ? ", " + t : "") : "";
  const tail = [esc(date), k === "stale" && num(x.days) ? num(x.days) + " дн." : "", DIF[x.df] || "", who(x.w)].filter(Boolean).join(", ");
  return "•  " + (t && !date ? "<b>" + t + "</b>  " : "") + nm({ title: x.t, proj: x.p }) + (tail ? " — <i>" + tail + "</i>" : "");
}
function busyLine(p) {
  const now = Array.isArray(p.now) ? p.now : [];
  return "•  <b>" + esc(p.nm) + "</b>: " + (now.length ? now.map((x) => nm({ title: x.t, proj: x.p }) + (x.run ? " <i>(идёт таймер)</i>" : "")).join("; ") + (num(p.act) > now.length ? " и ещё " + (num(p.act) - now.length) : "")
    : num(p.n) ? "в работе ничего, открыто " + tasksN(num(p.n)) : "открытых задач нет");
}
function loadLine(p) {
  const n = num(p.n), d = [[p.hard, "сложных"], [p.mid, "средних"], [p.easy, "простых"], [p.none, "без сложности"]].filter((x) => num(x[0])).map((x) => x[1] + " " + num(x[0]));
  return "•  <b>" + esc(p.nm) + "</b>: " + (n ? tasksN(n) + (d.length ? " <i>(" + d.join(", ") + ")</i>" : "") + (num(p.over) ? ", просрочено " + num(p.over) : "") : "свободен");
}
export function briefText(d) {
  if (!d || typeof d !== "object") return null;
  const day = fmtDay(d.day);
  for (let cap = 12; cap >= 0; cap--) {
    let head = "", parts = [];
    if (d.kind === "plan") {
      head = (d.who === "me" ? "План на " : "Задачи команды на ") + day;
      parts = (Array.isArray(d.sec) ? d.sec : []).filter((s) => s && SEC[s.k]).map((s) => section(SEC[s.k], s.items, s.n, (x) => planLine(s.k, x), cap)).filter(Boolean);
    } else if (d.kind === "busy" || d.kind === "load") {
      const l = Array.isArray(d.people) ? d.people : [];
      if (l.length) { head = (d.kind === "busy" ? "Кто чем занят, " : "Загрузка команды, ") + day; const c = Math.max(cap * 3, 1);
        parts = ["<blockquote>" + l.slice(0, c).map(d.kind === "busy" ? busyLine : loadLine).join("\n") + (l.length > c ? "\n<i>…и ещё " + (l.length - c) + "</i>" : "") + "</blockquote>"]; }
    }
    if (!parts.length) return null;
    const s = "<b>" + head + "</b>" + DIV + "\n" + parts.join("\n\n") + DIV + "<i>Пишет Нусайба. Время и состав — в кабинете: Нусайба → Сводки.</i>" + FOOT;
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
export function tgCall(chatId, text, banner, d) {
  const photo = !!banner && String(text || "").length <= TG_CAPTION_LIMIT;
  return photo
    ? { method: "sendPhoto", body: { chat_id: chatId, photo: banner, caption: text, parse_mode: "HTML", reply_markup: openKb(d) } }
    : { method: "sendMessage", body: { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: openKb(d) } };
}
