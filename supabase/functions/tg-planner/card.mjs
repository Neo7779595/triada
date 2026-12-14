// tg-planner · тексты сообщений Планёрки. Чистые функции без сети и базы —
// их гоняет tests/probe_pltg.js (node), а index.ts только отправляет.
// Разметка — HTML Telegram: всё, что пришло из базы, — через esc().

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
export const PLANNER_LINK = "https://detroyd.com/#planner";
export const TG_TEXT_LIMIT = 4096;     // обычное сообщение
export const TG_CAPTION_LIMIT = 1024;  // подпись под баннером

const FOOT = DIV + "<a href=\"" + PLANNER_LINK + "\">Открыть Планёрку</a>\n\n<i>DETROYD SMART</i>";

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
   миграция 20261214180000_planner_ops_tg), и личные дела прежней Планёрки (до 6г). Пустые разделы не печатаем.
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
      + DIV + "<i>Выключить сводку — кнопка «Telegram» в Планёрке.</i>" + FOOT;
    if (s.length <= TG_TEXT_LIMIT) return s;
  }
  return null;
}

/* Скоро срок личной задачи: сегодня (или сразу после полуночи — «завтра»), со временем.
   «Скоро» — только по личным делам прежней Планёрки (до 6г); сроки задач проектов и дел агентства напоминает tg-cron. */
export function soonText(d) {
  const t = d && d.task;
  if (!t || !tm(t.time)) return null;
  return "<b>Скоро срок</b> <i>— личная задача</i>" + DIV + "\n<b>" + esc(t.title || "Без названия") + "</b>\n\n"
    + "<blockquote>Срок — <b>" + (t.tomorrow === true ? "завтра" : "сегодня") + ", " + tm(t.time) + "</b></blockquote>" + FOOT;
}

export function buildText(d) {
  if (!d || typeof d !== "object") return null;
  if (d.kind === "digest") return digestText(d);
  if (d.kind === "soon") return soonText(d);
  return null;
}

/* Сколько пунктов ушло — для журнала. Названия задач и проектов в журнал не пишем:
   в журнале — только числа (раньше telegram_outbox читало всё агентство). */
export function logCounts(d) {
  if (!d) return {};
  if (d.kind === "digest") return { overdue: +d.overdue_n || 0, today: +d.today_n || 0, myday: +d.myday_n || 0, stale: +d.stale_n || 0 };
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

/* Повторять в следующий час — только то, что может пройти позже: сеть (status 0),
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
          const call = tgCall(it.chat_id, text, banner);
          res = await io.send(call.method, call.body);
          /* 400 на фото — битый баннер: само сообщение всё равно должно дойти */
          if (!res.ok && call.method === "sendPhoto" && res.status === 400) res = await io.send("sendMessage", tgCall(it.chat_id, text, null).body);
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
export function tgCall(chatId, text, banner) {
  const photo = !!banner && String(text || "").length <= TG_CAPTION_LIMIT;
  return photo
    ? { method: "sendPhoto", body: { chat_id: chatId, photo: banner, caption: text, parse_mode: "HTML" } }
    : { method: "sendMessage", body: { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true } };
}
