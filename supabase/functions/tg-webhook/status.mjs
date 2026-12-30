// tg-webhook · статус задачи из Telegram: карточка одной задачи, кнопки статусов, выбор проверяющего и фразы «задача … готова».
// Чистые функции — tests/probe_botstatus.js; база и Telegram — в deps (index.ts). Что человеку можно, решает база: task_card_tg отдаёт
// карточку и доступные статусы, task_status_tg меняет от его имени (миграция 20261230100000_task_status_tg). Кнопка прав не даёт.
//
// Кнопки (до 64 байт), z — откуда пришли, чтобы «К списку» вернул на ту же страницу:
//   ts:o:<задача>[:z] — карточка в этом сообщении     ts:n:<задача> — новым сообщением (под уведомлением)
//   ts:s:<задача>:<было><стало>[:z] — сменить статус; «было» — что человек видел: уже другое — база откажет
//   ts:r:<задача>:<было><страница>[:z] — выбор проверяющего     ts:p:<задача>:<было><12 знаков id или 0>[:z] — выбрали
import { appBtn } from "../_shared/open.mjs";
import { DOT, card, quote, title as head } from "../_shared/fmt.mjs";
import { alike, keys, labeled, low, wantsCreate, wordsOf } from "./say.mjs";

export const ST = { wait: "Ожидание", active: "В работе", review: "На утверждении", done: "Готово" };                  // подписи — как в кабинете
const CODE = { w: "wait", a: "active", r: "review", d: "done" }, C1 = { wait: "w", active: "a", review: "r", done: "d" }, VIEW = { a: "all", o: "over", t: "today", w: "week" };
export const NO_REVIEWER = "00000000-0000-0000-0000-000000000000";
const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c])), cut = (s, n) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; }, B = (s) => "<b>" + s + "</b>";
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const pack = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

/* ——— кнопки ——— */
const U = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", Z = "(?::([aotw]\\d{1,4}))?";
const RE = [["o", new RegExp("^ts:o:" + U + Z + "$")], ["n", new RegExp("^ts:n:" + U + "()$")], ["s", new RegExp("^ts:s:" + U + ":([ward])([ward])" + Z + "$")], ["r", new RegExp("^ts:r:" + U + ":([ward])(\\d{1,3})" + Z + "$")], ["p", new RegExp("^ts:p:" + U + ":([ward])([0-9a-f]{12}|0)" + Z + "$")]];
export function parseTs(data) {
  for (const [op, re] of RE) { const m = re.exec(String(data || "")); if (!m) continue; if (op === "o" || op === "n") return { op, task: m[1], z: m[2] || "" };
    return { op, task: m[1], from: CODE[m[2]], v: op === "s" ? CODE[m[3]] : op === "r" ? Number(m[3]) : m[3], z: m[4] || "" }; }
  return null;
}
export const tsOpen = (id, view = "", page = 0) => "ts:o:" + id + (VIEW[view[0]] === view ? ":" + view[0] + Math.min(page, 9999) : "");
const tail = (z) => z ? ":" + z : "", short12 = (id) => String(id).replace(/-/g, "").slice(0, 12);
const toList = (z) => ({ text: "К списку", callback_data: "mn:tasks:" + (z ? VIEW[z[0]] + (Number(z.slice(1)) ? ":" + Number(z.slice(1)) : "") : "all") });
const openTo = (c) => appBtn({ text: "Открыть в кабинете", to: c.project_id ? { p: c.project_id, task: c.id } : { op: c.id } });

/* ——— карточка. c — ответ task_card_tg ——— */
const due = (c, today) => { if (!c.due_date) return "без срока"; const d = String(c.due_date).slice(0, 10), tm = /^\d{1,2}:\d{2}/.test(c.due_time || "") ? ", " + esc(String(c.due_time).slice(0, 5)) : ""; return B(Number(d.slice(8)) + " " + MM[Number(d.slice(5, 7)) - 1] + (d.slice(0, 4) !== today.slice(0, 4) ? " " + d.slice(0, 4) : "") + tm) + (c.status !== "done" && d < today ? ", просрочено" : d === today ? ", сегодня" : ""); };
const MISS = (x) => ({ subs: "закройте подзадачи (" + x.done + " из " + x.n + ")", due: "укажите срок", scope: "выберите направление" });
const stopText = (x) => "«" + ST[x.to] + "» пока нельзя: " + (x.why === "wip" ? "в этой колонке проекта лимит " + x.n + ", сначала закройте или передвиньте что-то из неё" : (x.miss || []).map((k) => MISS(x)[k]).filter(Boolean).join(", ")) + ".";
export function whyText(c) {
  return c.why === "project_closed" ? "Проект завершён, задачи в нём не меняются." : c.why === "client_review" ? "Задачу ждёт клиент. Статус сменится, когда он ответит."
    : c.why === "review_wait" ? "Работу проверяет " + (c.review_name || "руководитель") + ". Статус сменится после решения." : c.why === "forbidden" ? "Статус этой задачи меняют исполнители и руководители." : "";
}
/* o: z — откуда, note — строка сверху, want — статус, который назвали словами */
export function cardScreen(c, today, o = {}) {
  const to = c.to || [], z = o.z || "", inRv = c.status === "review", next = o.want && to.includes(o.want) ? [o.want, ...to.filter((x) => x !== o.want)] : to;
  const rows = [c.project_id ? "Проект: " + B(esc(cut(c.project_name || "Проект", 60))) : "Дело агентства", !c.mine && c.assignee_name && "Исполнитель: " + B(esc(cut(c.assignee_name, 40))), "Срок: " + due(c, today),
    "Статус: " + B(ST[c.status] || esc(c.status)) + (c.timer ? ", время идёт" : ""), (inRv || c.review_name) && c.status !== "done" && (inRv ? "Проверяет: " : "Проверит: ") + (c.client ? "клиент" : c.review_name ? B(esc(cut(c.review_name, 40))) : "не назначен")].filter(Boolean);
  const hint = o.want && o.want === c.status ? "Задача уже в этом статусе." : o.want && to.includes(o.want) ? "Нажмите «" + (inRv && o.want === "active" ? "На доработку" : c.status === "done" ? "Вернуть в работу" : ST[o.want]) + "», и статус сменится." : c.status === "done" && to.length ? "Нажали случайно? Верните задачу в работу." : to.length && !o.note ? "Выберите новый статус." : "";
  const btn = (s) => inRv && s === "active" ? { text: "На доработку", callback_data: "rv:r:" + c.id }                    // решение «вернуть» спрашивает, что поправить (review.ts)
    : s === "review" && c.ask_reviewer ? { text: ST.review, callback_data: "ts:r:" + c.id + ":" + C1[c.status] + "0" + tail(z) } : { text: c.status === "done" ? "Вернуть в работу" : ST[s], callback_data: "ts:s:" + c.id + ":" + C1[c.status] + C1[s] + tail(z) };
  return { text: card(o.top, o.note, head("◆", esc(cut(c.title, 200))) + "\n" + quote(rows, false), esc(whyText(c)), (c.stop || []).map(stopText).join("\n"), hint), kb: { inline_keyboard: [...pack(next.map(btn), 2), [openTo(c)], [toList(z)]] } };
}
const RV_PAGE = 8;
export function reviewerScreen(c, page = 0, z = "") {
  const P = labeled(c.reviewers || []), n = Math.max(1, Math.ceil(P.length / RV_PAGE)), p = Math.min(Math.max(0, page), n - 1), cb = "ts:p:" + c.id + ":" + C1[c.status], nav = (i, text) => ({ text, callback_data: "ts:r:" + c.id + ":" + C1[c.status] + i + tail(z) });
  return { text: card(head("◆", "Кто проверит работу?") + "\n" + quote([esc(cut(c.title, 200))], false), n > 1 && "Страница " + (p + 1) + " из " + n + "."),
    kb: { inline_keyboard: [...pack(P.slice(p * RV_PAGE, p * RV_PAGE + RV_PAGE).map((x) => ({ text: cut(x.label + (x.id === c.me ? " (вы)" : ""), 34), callback_data: cb + short12(x.id) + tail(z) })), 2),
      ...(n > 1 ? [[...(p ? [nav(p - 1, "← Назад")] : []), ...(p < n - 1 ? [nav(p + 1, "Дальше →")] : [])]] : []), [{ text: "Без проверяющего", callback_data: cb + "0" + tail(z) }], [{ text: "Отмена", callback_data: "ts:o:" + c.id + tail(z) }]] } };
}
export const gone = (z = "") => ({ text: card(head(DOT.gray, "Задача не найдена"), "Её удалили, либо она вам не открыта."), kb: { inline_keyboard: [[toList(z)]] } });
/* решил и больше не участник дела: карточки уже нет, но итог показать надо */
const parting = (r, z) => ({ text: card(head("◆", esc(cut(r.title, 200))) + "\n" + quote(["Статус: " + B(ST[r.status])], false), "Решение сохранено. Дальше эта задача вам не открыта."), kb: { inline_keyboard: [[toList(z)]] } });

/* отказ базы — человеческими словами */
export function reasonText(r) {
  const why = String((r && r.reason) || ""), has = (k) => why.includes(k), c = (r && r.card) || {};
  if (why === "stale") return "Статус уже сменили: «" + (ST[r.status] || r.status) + "»"; if (why === "same") return "Задача уже в статусе «" + ST[r.status] + "»";
  if (why === "wip" || why === "gate") { const x = (c.stop || [])[0]; return x ? stopText(x) : "Правила доски пока не пускают"; }
  if (["project_closed", "client_review", "review_wait"].includes(why)) return whyText({ ...c, why });
  if (why === "not_in_review") return "Задачу уже решили"; if (why === "bad_reviewer" || has("review_by_wrong") || has("planner_person")) return "Этого человека выбрать нельзя, выберите из списка";
  if (why === "ambiguous") return "К этому Telegram привязаны два профиля. Напишите владельцу агентства"; if (why === "no_actor") return "Этот Telegram не привязан к вашему профилю";
  if (why === "not_found") return "Задача не найдена или вам не открыта"; if (has("agency_frozen")) return "Кабинет агентства заморожен. Напишите в поддержку";
  if (["forbidden", "bad_status"].includes(why) || has("no_edit_permission") || has("planner_review") || has("assignee_can_only")) return "Этот статус вам сейчас недоступен"; return "Не получилось, попробуйте ещё раз";
}

/* ——— нажатия. D: {today, card(task), set(task, status, from, reviewer), show(screen, fresh), toast(text, alert), by(), settle(task), notify(id, event, data) → {ok, skipped}} ——— */
export async function pressedTs(D, p) {
  const c = await D.card(p.task), z = p.z;
  if (!c || !c.ok) { await D.toast(reasonText(c), true); if (c && c.reason === "not_found" && p.op !== "n") await D.show(gone(z)); return; }
  if (p.op === "o" || p.op === "n") { await D.toast(""); return void await D.show(cardScreen(c, D.today, { z }), p.op === "n"); }
  if (p.op === "r" || p.op === "p") {
    if (c.status !== p.from || !(c.to || []).includes("review")) { await D.toast(reasonText(c.status !== p.from ? { reason: "stale", status: c.status } : { reason: c.why || "forbidden", card: c }), true); return void await D.show(cardScreen(c, D.today, { z })); }
    if (p.op === "r") { await D.toast(""); return void await D.show(reviewerScreen(c, p.v, z)); }
    const who = p.v === "0" ? [{ id: NO_REVIEWER }] : (c.reviewers || []).filter((x) => short12(x.id) === p.v);              // только из списка этой задачи
    if (who.length !== 1) { await D.toast(reasonText({ reason: "bad_reviewer" }), true); return void await D.show(reviewerScreen(c, 0, z)); }
    return void await change(D, c, "review", p.from, who[0].id, z);
  }
  await change(D, c, p.v, p.from, null, z);
}
async function change(D, c, to, from, reviewer, z) {
  const r = await D.set(c.id, to, from, reviewer);
  if (!r || !r.ok) {
    if (r && r.reason === "need_reviewer") { await D.toast(""); return void await D.show(reviewerScreen(r.card || c, 0, z)); }
    await D.toast(reasonText(r), !(r && (r.reason === "stale" || r.reason === "same"))); if (r && r.card && r.card.ok) await D.show(cardScreen(r.card, D.today, { z })); return;
  }
  const now = r.card && r.card.ok ? r.card : null, draw = (note) => now ? cardScreen(now, D.today, { z, note }) : parting(r, z);
  await D.toast("Статус: «" + ST[r.status] + "»" + (now && now.timer ? ", время пошло" : ""));
  const done = head(DOT.green, "Статус изменён"); await D.show(draw(done));
  if (r.from === "review") await D.settle(r.task_id);                                            // решили — «Что поправить?» по этой задаче больше не ждём (review.ts)
  /* те же люди и те же сообщения, что из кабинета. Себе не пишем — это решает база (reviewer, tell) */
  const ag = !r.project_id, link = "https://detroyd.com/" + (ag ? "" : "?p=" + r.project_id + "&t=kanban&task=" + r.task_id), base = { by: await D.by(), title: r.title, project_name: ag ? "Агентство" : r.project_name || "", task_id: r.task_id, stage_name: r.stage_name || "", link, ...(ag ? {} : { project_id: r.project_id }) };
  if (r.reviewer) { const q = await D.notify(r.reviewer, "review_request", { ...base, due: r.due_date || "", due_time: r.due_time || "" }), nm = (now && now.review_name) || "Проверяющий";
    if (now && !(q && q.ok)) await D.show(draw(done + "\n" + esc(nm + (/Telegram/i.test(String((q && q.skipped) || "")) ? " не подключил Telegram, увидит задачу в кабинете." : ": уведомление в Telegram не ушло, задача видна в кабинете.")))); }
  for (const id of r.tell || []) await D.notify(id, "review_verdict", { ...base, status: r.status === "done" ? "approved" : "changes", ...(ag ? {} : { fallback_project: r.project_id }) });
}

/* ═══ Словами: «задача смета готова», «начал ролик», «сдал обложки на проверку», «верни смету в работу».
   Статус по фразе не меняем: находим задачу и показываем её кнопки. sure — сказано прямо о задаче: такая фраза важнее черновика, и если
   задачи нет, так и говорим. Остальные («отчёт готов», «клиент готов») бывают не о задаче: не нашли — фраза идёт прежним путём ═══ */
const J = "(?:задач[ауеи]|дел[оа]|работ[ауы])", OPT = "(?:" + J + "\\s+)?", ME = "(?:я\\s+)?", ADV = "(?:\\s+(?:уже|наконец|полностью|вроде))?", RV = "(?:проверк[уе]|утверждени[ею]|согласовани[ею])";
const OK1 = "(?:готов[аоы]?|сделан[аоы]?|выполнен[аоы]?|закончен[аоы]?|завершен[аоы]?|закрыт[аоы]?|доделан[аоы]?)", P = (s, to, how = 0) => [new RegExp("^" + s + "$"), to, how];       // how: 1 — сказано раньше «создай», 2 — всегда о задаче
const FORMS = [
  P(OPT + "(.+?)" + ADV + "\\s+готов[аоы]?\\s+к\\s+" + RV, "review"), P("(?:моя\\s+|наша\\s+)?" + J + "\\s+(.+?)" + ADV + "\\s+" + OK1, "done", 1), P("(?:моя\\s+)?задача()" + ADV + "\\s+" + OK1, "done", 1), P(OK1 + "\\s+" + J + "\\s+(.+)", "done", 1), P(J + "\\s+(.+?)\\s+в\\s+работе", "active", 1),
  P("верн(?:и|ите|уть)\\s+" + OPT + "(.+?)\\s+(?:обратно\\s+)?(?:в\\s+работу|на\\s+доработку)", "active", 2), P("верн(?:и|ите|уть)\\s+(?:в\\s+работу|на\\s+доработку)\\s+" + OPT + "(.+)", "active", 2), P("верн(?:и|ите|уть)\\s+" + OPT + "(.+?)\\s+в\\s+ожидание", "wait", 2),
  P(ME + "(?:сдал[аи]?|сдаю|отправил[аи]?|отправляю)()\\s+на\\s+" + RV, "review", 2),
  P(ME + "(?:сдал[аи]?|сдаю|отправил[аи]?|отправь(?:те)?|отправляю|передал[аи]?|передай(?:те)?|передаю|отдал[аи]?|отдаю)\\s+" + OPT + "(.+?)\\s+на\\s+" + RV, "review"), P(ME + "(?:сдал[аи]?|сдаю|отправил[аи]?|отправь(?:те)?|отправляю|передал[аи]?|отдал[аи]?)\\s+на\\s+" + RV + "\\s+" + OPT + "(.+)", "review"), P(ME + "(?:сдал[аи]?|сдаю)\\s+" + OPT + "(.+)", "review"),
  ...[["(?:в\\s+)?работу", "active"], ["(?:на\\s+)?" + RV, "review"], ["(?:в\\s+)?готово", "done"], ["(?:в\\s+)?ожидание", "wait"]].map(([w, to]) => P("(?:переведи(?:те)?|перенеси(?:те)?|перемести(?:те)?)\\s+" + OPT + "(.+?)\\s+(?:(?:в|на)\\s+)?(?:статус\\s+)?" + w, to)),
  P("отметь(?:те)?\\s+" + OPT + "(.+?)\\s+(?:как\\s+)?(?:готов|выполнен|сделан|закончен|завершен)[а-я]*", "done"), P(ME + "(?:взял[аи]?|беру)\\s+" + OPT + "(.+?)\\s+в\\s+работу", "active"), P(ME + "(?:взял[аи]?|беру)\\s+в\\s+работу\\s+" + OPT + "(.+)", "active"),
  P(ME + "(?:начал[аи]?|начинаю|приступил[аи]?\\s+к|приступаю\\s+к|взял(?:ся|ась|ись)\\s+за|берусь\\s+за)\\s+" + OPT + "(.+)", "active"), P(ME + "(?:сделал[аи]?|закончил[аи]?|завершил[аи]?|выполнил[аи]?|доделал[аи]?|закрыл[аи]?)\\s+" + OPT + "(.+)", "done"),
  P("(?:закрой(?:те)?|заверши(?:те)?|утверди(?:те)?|прими(?:те)?)\\s+" + OPT + "(.+)", "done"), P("готово\\s*[:—-]\\s*(.+)", "done"), P("(.+?)" + ADV + "\\s+" + OK1, "done"), P(OPT + "(.+?)\\s+на\\s+(?:проверку|утверждение)", "review"),
];
const NOISE = new Set("задача задачу задачи задаче дело работу работа работы по для над с со в во на и из от к у за мой моя мое мою наш наша нашу эту эта это этот проект проекту проекта проекте уже".split(" "));
/* о себе, о людях, о жизни — если во фразе больше ничего нет, она не о задаче */
const LIFE = new Set("я мы он она они ты вы все всё ничего никто да ок спасибо клиент клиента клиенты заказчик команда ребята обед чай кофе ум ошибка ошибку ошибки вывод выводы выбор перерыв паузу отпуск выходной день смену дела дело глаза деньги болеть работать съемке съемкам".split(" "));
/* просьба что-то передать или сделать — не отчёт о своей задаче */
const TELL = /^(?:напиши|скажи|сообщи|попроси|спроси|ответь|расскажи|напомни|покажи|подготовь|проверь|сделай|найди|помоги|придумай|составь|посчитай)(?:те)?(?![а-я])/, PASS = /^(?:передай|отправь|скинь|пришли|перешли|дай)(?:те)?(?![а-я])/;
const wordsQ = (q) => wordsOf(low(q)).filter((x) => !NOISE.has(x.w));
/* {to, q, sure} или null — это не о статусе */
export function wantsStatus(text) {
  const src = String(text || "").trim(); if (!src || src.length > 200 || /[?\n]/.test(src)) return null;
  const t = low(src).replace(/^(?:(?:слушай|привет|бот|так|ну|а|и|пожалуйста|все|всё|кстати)[\s,!.-]+)+/, "").replace(/[\s,.!)]*(?:пожалуйста|спасибо)?[\s,.!)]*$/, "").replace(/[«»"]/g, "");
  if (/^(?:как|какая|какие|какой|кто|что|чем|где|когда|сколько|почему|зачем|покажи|скажи|расскажи|напомни)(?![а-я])/.test(t) || /(?<![а-я])(?:не|нет|если|что|чтобы|чтоб|когда|будет|должн[аоы]|должен|почти|скоро)(?![а-я])/.test(t) || TELL.test(t) || PASS.test(t) && !new RegExp("на\\s+" + RV).test(t)) return null;
  const task = /(?<![а-я])задач[ауеи](?![а-я])/.test(t);
  for (const [re, to, how] of FORMS) { const m = re.exec(t); if (!m) continue; const q = String(m[1] || "").replace(/^[\s:,—-]+|[\s:,—-]+$/g, ""), Q = wordsQ(q), n = Q.length, sure = how === 2 || task;
    if (n > 10 || !n && !sure || !sure && Q.every((x) => LIFE.has(x.w)) || !how && wantsCreate(src)) return null; return { to, q: n ? q : "", sure }; }
  return null;
}
/* похожие по словам названия (и проекта): падежи, одна опечатка. Точное название — одно, иначе — все одинаково похожие */
const same = (a, b) => a === b || alike(keys(a), keys(b));
export function matchTasks(q, rows) {
  const Q = [...new Set(wordsQ(q).map((x) => x.w))]; if (!Q.length) return rows.map((t) => ({ t, score: 0, full: false }));
  return rows.map((t) => { const T = wordsOf(low(t.title)).map((x) => x.w), N = wordsOf(low((t.projects && t.projects.name) || "")).map((x) => x.w), a = Q.filter((x) => T.some((y) => same(x, y))), b = Q.filter((x) => !a.includes(x) && N.some((y) => same(x, y))), own = T.filter((y) => !NOISE.has(y));
    return { t, score: a.length ? (a.length + b.length) / Q.length : 0, full: own.length > 0 && own.every((y) => Q.some((x) => same(x, y))) }; }).filter((x) => x.score >= 0.5).sort((x, y) => y.score - x.score || y.full - x.full || String(x.t.due_date || "9").localeCompare(String(y.t.due_date || "9")));
}
export const bestOf = (list) => { const top = list.filter((x) => x.score === (list[0] || {}).score), full = top.filter((x) => x.full); return (full.length ? full : top).map((x) => x.t); };
/* начала слов — чтобы базу просить не обо всех задачах. Только буквы и цифры; «е» — любая буква: в названии может быть «ё» */
export const stems = (q) => [...new Set(wordsQ(q).filter((x) => x.w.length > 1).map((x) => x.w.slice(0, x.w.length > 5 ? 4 : x.w.length > 3 ? 3 : x.w.length).replace(/[^а-яa-z0-9]|е/g, "_")))].filter((x) => /[а-яa-z0-9]/.test(x)).slice(0, 8);
const PICK = 5;
/* true — ответили. D ещё: {find(q, to) → похожие строки, которые человек видит и вправе менять; prefix} */
export async function statusHeard(D, text, sureOnly) {
  const w = wantsStatus(text); if (!w || sureOnly && !w.sure) return false;
  const hit = matchTasks(w.q, await D.find(w.q, w.to)).filter((x) => w.sure || x.score > 0.5), now = w.q || w.to === "active" ? [] : hit.filter((x) => x.t.status === "active"), all = bestOf(now.length ? now : hit), top = D.prefix || "";   // без названия — сначала то, что в работе
  if (!all.length) { if (!w.sure) return false; await D.show({ text: card(top, head(DOT.gray, w.q ? "Не нашёл такую задачу" : "Открытых задач нет"), w.q && "Среди задач, которые вы можете менять, нет похожей на «" + esc(cut(w.q, 80)) + "». Скажите название точнее или выберите из списка."), kb: { inline_keyboard: [[toList("")]] } }, true); return true; }
  if (all.length === 1) { const c = await D.card(all[0].id); await D.show(c && c.ok ? { ...cardScreen(c, D.today, { want: w.to, top }) } : gone(""), true); return true; }
  const part = all.slice(0, PICK); await D.show({ text: card(top, head("◆", "Какая из них?"), quote(part.map((t, i) => B(i + 1 + ".") + " " + esc(cut(t.title || "Без названия", 80)) + " <i>(" + [t.projects && t.projects.name && esc(cut(t.projects.name, 40)), ST[t.status]].filter(Boolean).join(", ") + ")</i>"), false), all.length > PICK && "Похожих больше: " + all.length + ". Скажите название точнее, если нужной здесь нет."),
    kb: { inline_keyboard: [...part.map((t, i) => [{ text: i + 1 + ". " + cut(t.title || "Без названия", 40), callback_data: tsOpen(t.id) }]), [toList("")]] } }, true); return true;
}
