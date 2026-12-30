// Нижние кнопки бота и их ответы: какие кнопки у кого, что написано и какие кнопки под сообщением. Чистые функции —
// их гоняет tests/probe_tgmenu.js; база и отправка — в index.ts (deps в showScreen).
//
// Каждый ответ — с кнопками под сообщением: переключатели (callback «mn:экран:вид») меняют это же сообщение на месте,
// остальные открывают кабинет сразу на нужном месте, как у уведомлений (_shared/open.mjs).
import { accessOf } from "./access.mjs";
import { appBtn, bookingPlace } from "../_shared/open.mjs";
import { DOT, card, quote, section, title } from "../_shared/fmt.mjs";
import { cashGap, daysTo, money, morning, nd } from "../tg-cron/owner.mjs";
import { briefText } from "../tg-planner/card.mjs";
import { settingsStep } from "./settings.mjs";
import { addScreen } from "./create.mjs";
import { tsOpen } from "./status.mjs";
import { answerReports, contentScreen, findProjects, projectReports, readView, reportScreen, reportsScreen } from "./content.mjs";

export const L = { today: "Сегодня", tasks: "Мои задачи", sched: "Расписание", review: "Ждёт меня", team: "Команда", content: "Контент", reports: "Отчёты", money: "Деньги", grow: "Как расти", ask: "Спросить", add: "Создать", set: "Настройки" };
const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]));
const cut = (s, n = 70) => { const t = String(s ?? "").trim(); return esc(t.length > n ? t.slice(0, n - 1) + "…" : t); };
const B = (v) => "<b>" + v + "</b>";
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const WD = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const day = (iso) => Number(String(iso).slice(8, 10)) + " " + (MM[Number(String(iso).slice(5, 7)) - 1] || "");
const wday = (iso) => WD[new Date(iso + "T00:00:00Z").getUTCDay()];
const plus = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const cb = (text, data) => ({ text, callback_data: "mn:" + data }), go = (text, to) => appBtn({ text, to });
const on = (cur, k, text) => (cur === k ? "• " : "") + text;

/* ——— у кого что открыто. Одно правило на клавиатуру, ответы и кнопки под ними: спрятать кнопку мало, старая остаётся на
   телефоне. fin — раздел «Финансы» в агентстве включён ——— */
export const boss = (prof) => { const a = accessOf(prof); return a.isOwner || a.isDirector; };
export function mayOpen(prof, screen, fin = true) {
  const a = accessOf(prof);
  if (!prof || prof.role === "client") return false;
  return screen === "team" ? boss(prof) : screen === "money" ? a.isFin && fin : screen === "sched" ? a.can("calendar") : /^(content|reports|rproj|rsmm|rtab)$/.test(screen) ? a.can("projects") : true;
}
export function menuFor(prof, fin = true) {
  const list = (boss(prof) ? ["today", "review", "team", "content", "reports", "money", "tasks", "sched", "add", "ask", "set"] : ["today", "tasks", "sched", "content", "reports", "review", "grow", "add", "ask", "set"]).filter((k) => !prof || mayOpen(prof, k, fin)).map((k) => L[k]);
  /* по три в ряд; если одна лишняя — последние четыре по две: четыре в ряд на телефоне обрезались бы */
  const rows = []; for (let i = 0; i < list.length; i += 3) rows.push(list.slice(i, i + 3));
  if (rows.length > 1 && rows[rows.length - 1].length === 1) { const [x] = rows.pop(), r = rows.pop(); rows.push(r.slice(0, 2), [r[2], x]); }
  return { keyboard: rows, resize_keyboard: true, is_persistent: true, input_field_placeholder: "Спросите о работе" };
}
/* подпись набора кнопок: сменились права — сменилась подпись, бот пришлёт новую клавиатуру */
export const menuSig = (prof, fin = true) => "v1:" + menuFor(prof, fin).keyboard.flat().map((t) => Object.keys(L).find((k) => L[k] === t)).join(",");
/* кнопки под ответом: в закрытый раздел не ведём */
const NEED = { schedule: "calendar", team: "team" };
export function fit(kb, prof, fin = true) {
  const a = accessOf(prof), ok = (b) => { if (b.callback_data) { const m = parseMn(b.callback_data); return !m || mayOpen(prof, m.screen, fin); }
    const sec = b.web_app ? new URL(b.web_app.url).searchParams.get("section") : ""; return sec === "finance" || sec === "pay" ? a.isFin && fin : NEED[sec] ? a.can(NEED[sec]) : true; };
  return { inline_keyboard: ((kb && kb.inline_keyboard) || []).map((r) => r.filter(ok)).filter((r) => r.length) };
}
const closed = () => ({ text: card(title(DOT.gray, "Этот раздел вам не открыт"), "Доступ даёт владелец агентства: «Команда» в кабинете."), kb: { inline_keyboard: [[cb(L.today, "today"), cb(L.tasks, "tasks:all")]] } });
/* нажали кнопку? old — прежняя кнопка со значком: вместе с ответом меняем клавиатуру на новую */
const OLD = [[/^📋/, "tasks"], [/^⏰/, "tasks"], [/^📅/, "sched"], [/^🚀/, "grow"], [/^❓/, "ask"]];
export function pressed(text) {
  const t = String(text || "").trim(), k = Object.keys(L).find((x) => L[x].toLowerCase() === t.toLowerCase()); if (k) return { screen: k, old: false };
  const o = OLD.find(([re]) => re.test(t)); return o ? { screen: o[1], old: true } : null;
}
const SET = /^[a-z-]{0,24}$/, ANY = { set: SET, seton: SET, setat: SET, setday: SET, setkind: SET, setmax: SET, setq: SET, content: /^([dwm]\d{8})?$/, reports: /^$/, rproj: /^[0-9a-f-]{36}$/, rsmm: /^[0-9a-f-]{36}$/, rtab: /^[0-9a-f-]{36}$/ };
const VIEWS = { today: [""], tasks: ["all", "over", "today", "week"], sched: ["", "today", "tmr", "week", "all"], review: [""], team: ["busy", "load"], money: [""], ask: [""], add: [""], q: ["0", "1", "2", "3", "4", "5"] };
export function parseMn(data) {
  const m = /^mn:([a-z]+)(?::([a-z0-9-]*))?(?::(\d{1,8}))?$/.exec(String(data || "")); if (!m || !VIEWS[m[1]] && !ANY[m[1]]) return null;
  const v = m[2] || ""; if (ANY[m[1]]) return ANY[m[1]].test(v) ? { screen: m[1], view: v, page: Number(m[3] || 0) } : null; return { screen: m[1], view: VIEWS[m[1]].includes(v) ? v : VIEWS[m[1]][0], page: Number(m[3] || 0) };
}

/* номера под «Ждёт меня»: «1» открывает в кабинете файлы и решение первой */
const nums = (list) => list.map((t, i) => go(String(i + 1), t.project_id ? { p: t.project_id, task: t.id, t: "mat" } : { op: t.id }));
const PAGE = 8, ST = { active: "в работе", review: "на проверке" };

/* ——— мои задачи: по срокам, с переключателями и номерами ——— */
export function tasksScreen(tasks, today, view = "all", page = 0, empty = "") {
  const key = (t) => { if (!t.due_date) return "none"; const n = daysTo(today, t.due_date); return n < 0 ? "over" : n === 0 ? "today" : n <= 7 ? "week" : "later"; };
  const all = tasks.map((t) => ({ ...t, k: key(t) })).sort((a, b) => String(a.due_date || "9").localeCompare(String(b.due_date || "9")) || String(a.due_time || "9").localeCompare(String(b.due_time || "9")) || String(a.title).localeCompare(String(b.title)));
  const n = (k) => all.filter((t) => t.k === k).length, C = { all: all.length, over: n("over"), today: n("today"), week: n("today") + n("week") };
  if (!all.length) return { text: card(B(L.tasks), title(DOT.green, "Открытых задач нет"), empty), kb: { inline_keyboard: [[go("Открыть Планёрку", { section: "planner" })]] } };
  const list = view === "all" ? all : all.filter((t) => view === "week" ? t.k === "today" || t.k === "week" : t.k === view);
  const pages = Math.max(1, Math.ceil(list.length / PAGE)), p = Math.min(page, pages - 1), part = list.slice(p * PAGE, p * PAGE + PAGE);
  const line = (t) => { const tm = /^\d{1,2}:\d{2}/.test(t.due_time || "") ? String(t.due_time).slice(0, 5) : "", when = t.k === "today" ? tm : t.due_date ? day(t.due_date) + (tm ? ", " + tm : "") : "";
    return B(p * PAGE + part.indexOf(t) + 1 + ".") + " " + cut(t.title || "Без названия") + ([t.projects?.name, when, ST[t.status]].some(Boolean) ? " <i>(" + [t.projects?.name && cut(t.projects.name, 40), when, ST[t.status]].filter(Boolean).join(", ") + ")</i>" : ""); };
  const G = [["over", DOT.red, "Просрочено"], ["today", DOT.yellow, "Сегодня"], ["week", DOT.green, "Ближайшие 7 дней"], ["later", DOT.gray, "Позже"], ["none", DOT.gray, "Без срока"]];
  const text = card(B(L.tasks) + "\nОткрытых: " + all.length + (pages > 1 ? ", страница " + (p + 1) + " из " + pages : ""), G.map(([k, dot, h]) => section(dot, h, part.filter((t) => t.k === k).map(line), false)), part.length ? "Нажмите номер, чтобы открыть задачу и сменить статус." : "Здесь пусто.");
  const tabs = [["all", "Все"], ["over", "Просрочены"], ["today", "Сегодня"], ["week", "7 дней"]].filter(([k]) => k === "all" || k === view || C[k]).map(([k, h]) => cb(on(view, k, h + " " + C[k]), "tasks:" + k));
  const kb = [tabs.length > 1 && tabs.slice(0, 2), tabs.length > 2 && tabs.slice(2), part.length && part.map((t, i) => ({ text: String(p * PAGE + i + 1), callback_data: tsOpen(t.id, view, p) })), pages > 1 && [p > 0 && cb("← Назад", "tasks:" + view + ":" + (p - 1)), p < pages - 1 && cb("Дальше →", "tasks:" + view + ":" + (p + 1))].filter(Boolean), [go("Открыть Планёрку", { section: "planner" })]].filter(Boolean);
  return { text, kb: { inline_keyboard: kb } };
}

/* ——— расписание. b: {id, kind, title, name, date, time, all_day, hint, place, project, role, note, att} ——— */
export function schedScreen(list, today, view = "") {
  const tmr = plus(today, 1), G = { today: list.filter((b) => b.date <= today), tmr: list.filter((b) => b.date === tmr), week: list.filter((b) => b.date <= plus(today, 7)), all: list };
  if (!list.length) return { text: card(B(L.sched), title(DOT.green, "Событий на три недели нет"), "Назначат на съёмку или встречу, я напишу."), kb: { inline_keyboard: [[go("Открыть расписание", { section: "schedule" })]] } };
  const v = view || (G.today.length ? "today" : G.tmr.length ? "tmr" : G.week.length ? "week" : "all"), cur = G[v], full = v === "today" || v === "tmr";
  /* день — подробно, неделя и дальше — по строке на событие */
  const one = (b) => section(DOT[v === "today" ? "yellow" : "green"], (b.all_day ? "Весь день" : esc(b.time)) + "  " + cut(b.title || b.name), [esc(b.name) + (b.hint ? ", " + esc(b.hint) : ""),
    b.place && "Место: <a href=\"https://yandex.ru/maps/?text=" + encodeURIComponent(b.place) + "\">" + cut(b.place, 90) + "</a>", b.project && "Проект: " + B(cut(b.project)), b.role && "Роль: " + B(esc(b.role)), b.note && cut(b.note, 300), b.att], false);
  const days = [...new Set(cur.map((b) => (b.date < today ? today : b.date)))], rows = (d) => cur.filter((b) => (b.date < today ? today : b.date) === d).map((b) => B(b.all_day ? "Весь день" : esc(b.time)) + "  " + cut(b.title || b.name, 50));
  const cap = full ? 6 : 14, body = full ? cur.slice(0, cap).map(one) : days.slice(0, cap).map((d) => title("", day(d) + ", " + wday(d)) + "\n" + quote(rows(d).slice(0, 10), false)), more = (full ? cur.length : days.length) - cap;
  const head = { today: "Сегодня, " + day(today), tmr: "Завтра, " + day(tmr), week: "Ближайшие 7 дней", all: "Три недели" }[v];
  const tabs = [["today", "Сегодня"], ["tmr", "Завтра"], ["week", "7 дней"], ["all", "Всё"]].map(([k, h]) => cb(on(v, k, h + " " + G[k].length), "sched:" + k));
  return { text: card(B(L.sched) + "\n" + head, body, !cur.length && "Событий нет.", more > 0 && "И ещё " + more + ", все в кабинете."),
    kb: { inline_keyboard: [tabs.slice(0, 2), tabs.slice(2), ...(full ? cur.slice(0, 3).map((b) => [appBtn({ ...bookingPlace(b.kind, b.id), text: (b.all_day ? "" : b.time.slice(0, 5) + " ") + String(b.title || b.name).slice(0, 34) })]) : []), [go("Открыть расписание", { section: "schedule" })]] } };
}

/* ——— ждёт моей проверки ——— */
export function reviewScreen(list, names = {}) {
  const part = list.slice(0, PAGE);
  if (!part.length) return { text: card(B(L.review), title(DOT.green, "Проверять нечего"), "Когда работу сдадут, пришлю её с кнопками «Утвердить» и «На доработку»."), kb: { inline_keyboard: [[cb(L.tasks, "tasks:all"), cb(L.today, "today")]] } };
  return { text: card(B(L.review) + "\nРабот на проверке: " + list.length, quote(part.map((t, i) => B(i + 1 + ".") + " " + cut(t.title || "Без названия") + ([t.projects?.name, names[t.assignee_id]].some(Boolean) ? " <i>(" + [t.projects?.name, names[t.assignee_id]].filter(Boolean).map((x) => cut(x, 40)).join(", ") + ")</i>" : "")), false),
    list.length > PAGE && "И ещё " + (list.length - PAGE) + ".", "Нажмите номер, чтобы посмотреть работу и решить."), kb: { inline_keyboard: [nums(part), [go("Открыть все на проверке", { section: "review" })]] } };
}

/* ——— команда: те же данные, что в сводках Нусайбы (база сама проверяет, руководитель ли) ——— */
export function teamScreen(d, view = "busy") {
  const s = d ? briefText({ ...d, kind: view, quiet: true }) : null;
  return { text: s || card(B(L.team), "Показать нечего: у команды нет открытых задач или раздел вам закрыт."),
    kb: { inline_keyboard: [[cb(on(view, "busy", "Кто чем занят"), "team:busy"), cb(on(view, "load", "Загрузка"), "team:load")], [cb("Просрочено и сегодня", "today")], [go("Открыть команду", { section: "team" })]] } };
}

/* ——— деньги. g — finDigest; why — почему закрыто (finBotGate) ——— */
export function moneyScreen(g, today, why = "") {
  const fin = [go("Открыть финансы", { section: "finance" })];
  if (!g) return { text: card(B(L.money), why === "no_trust" ? "Подтвердите, что это ваш Telegram: в кабинете «Финансы», «Деньги в Telegram», «Включить», и пришлите мне код. Так деньги не увидит никто, кроме вас."
    : why === "no_right" ? "Деньги агентства видят владелец и директор с правом на финансы." : why === "empty" ? "В «Финансах» пока нет ни одного счёта. Добавьте счёт в кабинете, и здесь появятся суммы." : why === "module_off" ? "Раздел «Финансы» в агентстве выключен." : "Не получилось загрузить. Попробуйте ещё раз через минуту."),
    kb: { inline_keyboard: why === "no_trust" || why === "empty" ? [fin] : why ? [[cb(L.today, "today")]] : [[cb("Повторить", "money")]] } };
  const m = g.деньги_сейчас || {}, debt = (g.кто_должен || []).slice().sort((a, b) => b.долг - a.долг), pays = g.ближайшие_платежи_30_дней || [], gap = cashGap(g), N = 8, sum = (a) => a.reduce((s, x) => s + (Number(x) || 0), 0);
  const list = (a, f) => [...a.slice(0, N).map(f), a.length > N && "и ещё " + (a.length - N)];
  const pay = (p) => B(p.просрочен ? "Просрочен" : p.дата === today ? "Сегодня" : day(p.дата)) + "  " + cut(p.что, 40) + ": " + money(p.сумма);
  return { text: card(B(L.money) + "\n" + day(today) + ", сум",
    section(DOT.green, "Сейчас", ["Свободно: " + B(money(m.свободно_можно_тратить)), "Всего на счетах: " + B(money(m.всего_на_счетах)), m.в_резерве ? "В резерве: " + money(m.в_резерве) : "", m.отложено_в_конвертах ? "Отложено в конвертах: " + money(m.отложено_в_конвертах) : ""].filter(Boolean), false),
    gap && section(DOT.red, day(gap.date) + " может не хватить", ["Уйдёт: " + B(money(gap.need)), gap.short ? "Не хватит " + B(money(gap.short)) + ", даже если клиенты заплатят вовремя" : "Хватит, если клиенты заплатят вовремя"], false),
    section(DOT.yellow, "Вам должны: " + money(sum(debt.map((d) => d.долг))), list(debt, (d) => cut(d.что, 40) + ": " + B(money(d.долг)) + ", " + nd(d.дней_просрочки))),
    section(DOT.gray, "Уйдёт за 30 дней", list(pays.filter((p) => p.поток === "уйдёт"), pay)), section(DOT.gray, "Придёт за 30 дней", list(pays.filter((p) => p.поток !== "уйдёт"), pay))),
    kb: { inline_keyboard: [[...(debt.length ? [go("Кто должен", { section: "finance" })] : []), go("Платежи", { section: "pay" })], [cb("Обновить", "money"), cb("Спросить о деньгах", "ask")]] } };
}

/* ——— сегодня: руководителю — картина дня, сотруднику — его план и события ——— */
export const todayBoss = (x) => { const r = morning({ ...x, head: L.today }); return { text: r.text, kb: { inline_keyboard: [...r.kb.inline_keyboard, [cb(L.team, "team:busy"), cb("Обновить", "today")]] } }; };
/* sched: null — расписание человеку закрыто, о нём молчим */
export function todayMine(plan, sched, today, reviews = 0) {
  const s = plan ? briefText({ ...plan, quiet: true }) : null, bk = (sched || []).filter((b) => b.date <= today);
  return { text: card(s || B("План на " + day(today)) + "\n\n" + title(DOT.green, "Срочных задач нет"), bk.length ? section(DOT.green, "Расписание", bk.slice(0, 6).map((b) => B(b.all_day ? "Весь день" : esc(b.time)) + "  " + cut(b.title || b.name, 50)), false) : sched && "Встреч и съёмок сегодня нет.", reviews > 0 && "Ждут вашей проверки: " + B(reviews)),
    kb: { inline_keyboard: [[cb(L.tasks, "tasks:all"), cb(L.sched, "sched")], reviews > 0 && [cb("Ждёт меня " + reviews, "review")], [go("Открыть план на день", { section: "day" })]].filter(Boolean) } };
}

/* ——— спросить: готовые вопросы, нажал — бот отвечает ——— */
export function questions(prof, fin = true) {
  const a = accessOf(prof);
  return [a.can("deadlines") && (boss(prof) || a.isPM) ? "Что сегодня горит у команды?" : "Какие мои задачи горят?", a.can("team") && "Кто перегружен?", a.can("projects") && (boss(prof) || a.isPM) && "По каким проектам риск сорвать срок?", a.isFin && fin && "Приход и расход за этот месяц",
    !boss(prof) && a.can("calendar") && "Когда ближайшая съёмка?", "С чего мне начать сегодня?", "Как мне повысить эффективность? Над какой метрикой поработать и какими техниками?"].filter(Boolean);
}
const SHORT = /^Как мне повысить эффективность/;
export const askScreen = (prof, fin = true) => ({ text: card(B("Спросите меня о работе"), quote(["Пишите или говорите голосом, своими словами", "Помню разговор, вижу ваши задачи, проекты и расписание", ...(accessOf(prof).can("projects") ? ["Спросите про любую дату: «что опубликовано 10 декабря», «контент неделю назад», «отчёт за ноябрь»"] : []), "Можно уточнять: «а завтра?», «а у Мираншаха?»", "Скажите «задача смета готова» или «начал ролик», и я покажу кнопки статуса"], false), "Или нажмите готовый вопрос:"),
  kb: { inline_keyboard: questions(prof, fin).map((q, i) => [cb(SHORT.test(q) ? L.grow : q, "q:" + i)]) } });

export const TASKS_DOWN = { text: card(title(DOT.yellow, "Список сейчас не загрузился"), "Попробуйте ещё раз через минуту."), kb: null };

/* Один экран — только из открытых человеку. D — база: {prof, today, fin(), mine(), reviews(), sched(), brief(kind), money() → {g, why}, day()}; ничего не вышло — «не загрузился» с повтором */
export async function showScreen(screen, view, page, D) {
  const down = () => ({ text: TASKS_DOWN.text, kb: { inline_keyboard: [[cb("Повторить", screen + (view ? ":" + view : ""))]] } });
  let fin = true;
  try { fin = await D.fin(); if (!mayOpen(D.prof, screen, fin)) return closed(); const r = await build(screen, view, page, D, fin, down); return r && { text: r.text, kb: fit(r.kb, D.prof, fin) }; }
  catch (e) { console.error("menu", screen, String((e && e.message) || e).slice(0, 200)); return down(); }
}
async function build(screen, view, page, D, fin, down) {
  if (screen === "tasks") { const t = await D.mine(); return t === null ? down() : tasksScreen(t, D.today, view || "all", page, D.empty || ""); }
  if (screen === "sched") return schedScreen(await D.sched(), D.today, view);
  if (screen === "review") { const r = await D.reviews(); return r === null ? down() : reviewScreen(r.list, r.names); }
  if (screen === "team") return teamScreen(await D.brief(view || "busy"), view || "busy");
  if (screen === "money") { const m = await D.money(); return moneyScreen(m.g, D.today, m.why); }
  if (screen === "ask") return askScreen(D.prof, fin);
  if (screen === "add") return addScreen();
  if (/^set/.test(screen)) { const a = accessOf(D.prof); return await settingsStep(screen, view, page, D.prof, D.settings, a.can, a.isFin && fin); }
  if (screen === "content") { const w = readView(view, D.today), P = await D.projects(true); return contentScreen(await D.content(P, w), w, D.today); }
  if (screen === "reports" || screen === "rproj") { const P = await D.projects(false), p = view && P.find((x) => x.id === view); if (view && !p) return gone(); return p ? projectReports(await D.reports([p]), p.name, D.today) : reportsScreen(await D.reports(P), P, D.today); }
  if (screen === "rsmm" || screen === "rtab") { const [P, r] = await Promise.all([D.projects(false), D.report(screen === "rsmm" ? "smm" : "tab", view)]), p = r && P.find((x) => x.id === r.project_id); if (!p) return gone(); const d = String(page || ""); return reportScreen(r, p.name, D.today, d.length === 8 ? d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6) : ""); }
  if (screen === "today") { if (boss(D.prof)) return todayBoss(await D.day()); const [p, s, r] = await Promise.all([D.brief("plan"), mayOpen(D.prof, "sched") ? D.sched() : null, D.reviews()]); return todayMine(p, s, D.today, r ? r.list.length : 0); }
  return null;
}
const gone = () => ({ text: card(title(DOT.gray, "Не нашёл"), "Отчёт или проект удалили, либо он вам не открыт."), kb: { inline_keyboard: [[cb(L.reports, "reports"), cb(L.content, "content")]] } });
/* вопрос своими словами: q — askedAbout(). Проекты — только открытые человеку, поэтому чужой по названию не найдётся */
export async function answerAsked(q, text, D) {
  const down = () => ({ text: TASKS_DOWN.text, kb: { inline_keyboard: [[cb("Повторить", q.screen)]] } });
  try {
    if (!mayOpen(D.prof, q.screen)) return closed();
    const P = await D.projects(q.screen === "content"), hit = findProjects(text, P), use = hit.length ? hit : P; let r;
    if (q.screen === "content") r = contentScreen(await D.content(use, q.when), q.when, D.today, hit.length === 1 ? hit[0].name : null);
    else { r = answerReports(q, await D.reports(use), P, D.today); if (r.open) { const x = await D.report(r.open.src, r.open.id); r = x ? reportScreen(x, (P.find((p) => p.id === x.project_id) || {}).name, D.today, r.on) : gone(); } }
    return { text: r.text, kb: fit(r.kb, D.prof) };
  } catch (e) { console.error("asked", q.screen, String((e && e.message) || e).slice(0, 200)); return down(); }
}
