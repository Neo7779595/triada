// Кнопка под уведомлением: как называется и куда ведёт. Одна карта на все функции бота, чистые функции — их гоняет
// tests/probe_tgbuttons.js (node). Кабинет понимает те же поля в адресе (tgoRead / tgoOpen в index.html).
//
// Личный чат — кнопка web_app: кабинет открывается прямо в Telegram.
// Группа (клиент, рабочая группа) — web_app там запрещён Telegram, поэтому ссылка t.me/<бот>?startapp=…: она открывает
// тот же кабинет внутри Telegram. Работает, когда у бота в @BotFather включено главное приложение; пока его нет —
// обычная ссылка на кабинет. Включили — кнопки перейдут сами, выкладывать заново не нужно (mainApp).
//
// Доступ кнопка не даёт: кабинет показывает только то, что положено вошедшему.

export const CABINET = "https://detroyd.com/";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (v) => UUID.test(String(v ?? "")) ? String(v).toLowerCase() : "";
const key = (v) => /^[A-Za-z0-9-]{1,80}$/.test(String(v ?? "")) ? String(v) : "";      // номера листов плана и брифов — не uuid
const word = (v) => /^[a-z]{1,20}$/.test(String(v ?? "")) ? String(v) : "";
const put = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
const HOME = { text: "Открыть кабинет", to: {} };

/* ——— сотруднику, личный чат. t — что нашлось в базе: {task_id, project_id, stage_id} его агентства или null ——— */
export function staffPlace(event, data, t) {
  const d = data || {}, task = id(t?.task_id), p = id(t?.project_id), st = id(t?.stage_id), fix = String(d.status || "") === "changes";
  if (event === "test") return HOME;
  if (event === "client_decision" && d.entity === "content_plan")
    return p ? { text: fix ? "Открыть правки клиента" : "Открыть контент-план", to: put({ p, t: "content", sh: key(d.sheet_id) }) } : HOME;
  if (task) {
    const text = event === "review_request" ? "Проверить работу" : event === "review_verdict" ? (fix ? "Доработать задачу" : "Посмотреть задачу")
      : event === "client_decision" ? (fix ? "Открыть правки клиента" : "Посмотреть задачу") : "Открыть задачу";
    /* проверяющему и после правок клиента — сразу файлы, слова клиента и решение (окно материалов); остальным — сама задача */
    const mat = event === "review_request" || (event === "client_decision" && fix) ? "mat" : "";
    return { text, to: p ? put({ p, task, t: mat }) : { op: task } };
  }
  if (st && p) return { text: "Открыть этап", to: { p, t: "stages", st } };
  return p ? { text: "Открыть проект", to: { p } } : HOME;
}
const BOOK = { shoot: "Открыть съёмку", meeting: "Открыть встречу", call: "Открыть звонок", montage: "Открыть монтаж", task: "Открыть работу" };
export const bookingPlace = (kind, b) => ({ text: BOOK[kind] || "Открыть в расписании", to: put({ section: "schedule", b: id(b) }) });
/* сообщение коллеги: карточка, с которой его отправили. place — из базы (dm_place): {k, id, p, sh, …}. Нет карточки — кнопки нет */
export function messagePlace(pl) {
  const k = pl && pl.k, i = id(pl?.id), p = id(pl?.p); if (!k) return null;
  switch (k) {
    case "task": return i ? { text: "Открыть задачу", to: p ? { p, task: i } : { op: i } } : null;
    case "stage": return p && i ? { text: "Открыть этап", to: { p, t: "stages", st: i } } : null;
    case "project": return p ? { text: "Открыть проект", to: { p } } : null;
    case "report": return p && i ? { text: "Открыть отчёт", to: { p, t: "reports", r: i } } : null;
    case "sheet": return p ? { text: "Открыть контент-план", to: put({ p, t: "content", sh: key(pl.sh), rw: key(pl.rw) }) } : null;
    case "brief": return p ? { text: "Открыть бриф", to: put({ p, t: "brief", br: key(pl.br) }) } : null;
    case "board": return p ? { text: "Открыть доску", to: { p, t: "board" } } : null;
    case "pdf": return p ? { text: "Открыть презентацию", to: put({ p, pz: i }) } : null;
    case "doc": return p ? { text: "Открыть документ", to: put({ p, t: "docs", d: i }) } : null;
    case "booking": return i ? { text: "Открыть в расписании", to: { section: "schedule", b: i } } : null;
    case "tool": return i ? { text: "Открыть инструменты", to: { section: "tools", x: i } } : null;
    case "kb": return i ? { text: "Открыть базу знаний", to: { section: "kb", x: i } } : null;
    /* ссылка на всё: те же адреса, что даёт «Скопировать ссылку» в кабинете (dmGoTo) */
    case "goal": return i ? { text: "Открыть цель KPI", to: { section: "kpi", g: i } } : null;
    case "person": return i ? { text: "Открыть карточку", to: put({ section: "staff", m: i, v: word(pl.v) }) } : null;
    case "cycle": return p && i ? { text: "Открыть прошлый период", to: { p, cy: i } } : null;
    case "calc": return i ? { text: "Открыть расчёт", to: { section: "calc", x: i } } : null;
    case "plan": return i ? { text: "Открыть план платежей", to: { section: "finance", x: i } } : null;
    case "event": return p && /^\d{14,20}$/.test(String(pl.x || "")) ? { text: "Открыть в истории", to: { p, t: "history", ev: pl.x } } : null;
    case "tab": return p && word(pl.x) ? { text: "Открыть", to: { p, t: word(pl.x) } } : null;
    case "page": return word(pl.x) ? { text: "Открыть", to: put({ section: word(pl.x), v: word(pl.v) }) } : null;
    default: return null;
  }
}
/* утренняя сводка Планёрки и сводки Нусайбы */
export function plannerPlace(d) {
  const b = d && d.kind === "brief" ? d.data || {} : null;
  if (b && b.kind === "load") return { text: "Открыть загрузку команды", to: { section: "team" } };
  if (b && b.kind === "busy") return { text: "Открыть задачи команды", to: { section: "planner" } };
  if (b && b.kind === "plan" && b.who === "me") return { text: "Открыть план на день", to: { section: "day" } };
  return { text: "Открыть Планёрку", to: { section: "planner" } };
}
/* ——— рабочая группа агентства ——— */
export function teamPlace(kind) {
  return kind === "load" ? { text: "Открыть загрузку команды", to: { section: "team" } }
    : kind === "done" ? { text: "Открыть статистику", to: { section: "stats" } } : HOME;
}
/* ——— группа клиента. proj: {id, client_id, cl_hidden}. Входа у клиента нет — кнопки нет: форма входа хуже, чем ничего ——— */
export function clientPlace(event, data, proj) {
  const p = id(proj?.id), d = data || {}; if (!p || !proj.client_id) return null;
  let hid = proj.cl_hidden; try { if (typeof hid === "string") hid = JSON.parse(hid); } catch { hid = null; }
  const off = (m) => Array.isArray(hid) && hid.includes(m), home = { text: HOME.text, to: { p } };
  const go = (mod, text, to) => off(mod) ? home : { text, to: put({ p, ...to }) };
  switch (event) {
    case "stage_start": return go("stages", "Посмотреть этап", { t: "stages", st: id(d.stage_id) });
    case "stage_done": return go("stages", "Посмотреть ход проекта", { t: "stages", st: id(d.stage_id) });
    case "deadline_soon": case "deadline_overdue": return go("stages", "Посмотреть сроки", { t: "stages", st: id(d.stage_id) });
    case "client_week": return { text: "Открыть проект", to: { p, t: "overview" } };
    case "project_done": return { text: "Открыть итоги проекта", to: { p, t: "overview" } };
    case "brief_ready": return go("passport", "Заполнить бриф", { t: "brief", br: key(d.brief_id) });
    case "content_ready": return go("content", "Посмотреть и согласовать", { t: "content", sh: key(d.sheet_id) });
    case "report_published": return go("reports", "Открыть отчёт", { t: "reports", r: id(d.report_id) });
    case "client_remind": if (key(d.sheet_id)) return go("content", "Посмотреть и согласовать", { t: "content", sh: key(d.sheet_id) });
    /* falls through — материал задачи */
    case "task_review": return id(d.approval_id) ? { text: "Посмотреть материалы", to: { p, ap: id(d.approval_id) } } : home;
    default: return home;
  }
}

/* ——— адреса ——— */
export function link(to) { const q = new URLSearchParams(to || {}).toString(); return CABINET + (q ? "?" + q : ""); }
/* startapp: только A-Z a-z 0-9 _ -, до 512 знаков. Пары «ключ-значение» через «__» */
export const startParam = (to) => Object.entries(to || {}).map(([k, v]) => k + "-" + v).join("__");
export const appBtn = (pl) => ({ text: pl.text, web_app: { url: link(pl.to) } });
export function groupBtn(pl, bot) {
  if (!pl) return null; const s = startParam(pl.to);
  return { text: pl.text, url: bot ? "https://t.me/" + bot + "?startapp" + (s ? "=" + s : "") : link(pl.to) };
}
/* кнопка — отдельной строкой под кнопками решения; ни того ни другого — разметки нет вовсе */
export function withBtn(kb, btn) {
  const rows = [...(kb?.inline_keyboard || []), ...(btn ? [[btn]] : [])];
  return rows.length ? { inline_keyboard: rows } : undefined;
}

/* Имя бота, если у него включено главное приложение; иначе "". Спрашиваем раз в 10 минут; ошибка — обычная ссылка, минуту не переспрашиваем. */
let seen = { at: 0, ttl: 0, bot: "" };
export async function mainApp(getMe, now = Date.now()) {
  if (now - seen.at < seen.ttl) return seen.bot;
  try {
    const r = await Promise.race([getMe(), new Promise((_, no) => setTimeout(() => no(new Error("долго")), 2500))]), me = r && r.ok ? r.result : null;
    if (!me) throw new Error("getMe");
    seen = { at: now, ttl: 600e3, bot: me.has_main_web_app && /^\w{4,64}$/.test(me.username || "") ? me.username : "" };
  } catch { seen = { at: now, ttl: 60e3, bot: "" }; }
  return seen.bot;
}
