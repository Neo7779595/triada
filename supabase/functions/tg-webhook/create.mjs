// tg-webhook · черновик задачи или записи в расписание: карточка «проверьте перед созданием», кнопки правки, что уйдёт в базу.
// Чистые функции — tests/probe_botcreate.js; база и Telegram — в deps (index.ts). Права решает база: bot_draft_commit
// создаёт запись от имени человека (миграция 20261229120000_bot_drafts).
import { appBtn, bookingPlace } from "../_shared/open.mjs";
import { DOT, card, quote, title as head } from "../_shared/fmt.mjs";
import { draftOf, editOf, joinLinks, likeEdit, plus, saysNo, saysYes, wantsCreate } from "./say.mjs";

const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c])), cut = (s, n) => { const t = String(s ?? "").trim(); return esc(t.length > n ? t.slice(0, n - 1) + "…" : t); }, B = (s) => "<b>" + s + "</b>";
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"], WD = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const dayRu = (d, today) => { const n = Number(d.slice(8)) + " " + MM[Number(d.slice(5, 7)) - 1] + (d.slice(0, 4) !== today.slice(0, 4) ? " " + d.slice(0, 4) : ""); return (d === today ? "сегодня, " : d === plus(today, 1) ? "завтра, " : "") + n + ", " + WD[new Date(d + "T00:00:00Z").getUTCDay()]; };
const hm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"), mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3), lenRu = (n) => (n >= 60 ? Math.floor(n / 60) + " ч" : "") + (n % 60 ? (n >= 60 ? " " : "") + n % 60 + " мин" : "");
export const DIFF = { easy: "лёгкая", medium: "средняя", hard: "сложная" };
export const PRI = { urgent_important: "срочно и важно", important: "важно, не срочно", urgent: "срочно, не важно", neither: "не срочно, не важно" }, BK = { shoot: "Съёмка", meeting: "Встреча", call: "Звонок", montage: "Монтаж", task: "Работа", other: "Событие" };
const many = (n, a, b, c) => n + " " + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
const who1 = (C, id) => (C.people.find((p) => String(p.id) === String(id)) || {}), nameOf = (p) => p.label || p.full_name || "бывший сотрудник", name = (C, id) => nameOf(who1(C, id)), proj = (C, id) => (C.projects.find((p) => String(p.id) === String(id)) || {}).name || "Проект";
export const whoOf = (d, C) => { const w = d.who && d.who.length ? d.who : [C.me]; return [...new Set([...w, ...(d.plusMe ? [C.me] : [])])]; };

/* Что мешает создать. Первая строка — ответ на нажатие «Создать» */
export function blocks(d, C) {
  const o = []; if (!String(d.title || "").trim()) o.push(d.kind === "task" ? "Напишите или скажите, что нужно сделать" : "Напишите, что добавить в расписание");
  const one = (ask, a, b) => ask && o.push(ask.length > 1 ? a : b);
  one(d.whoAsk, d.kind === "task" ? "Выберите исполнителя: подходят несколько человек" : "Выберите участника: подходят несколько человек", d.kind === "task" ? "Выберите исполнителя" : "Выберите участников"); one(d.rvAsk, "Выберите проверяющего: подходят несколько человек", "Выберите проверяющего или «Без проверки»"); one(d.projAsk, "Выберите проект: подходят несколько", "Выберите проект или «Дело агентства»");
  if (d.kind === "task" && !d.proj && !C.canAssign && whoOf(d, C).some((x) => x !== C.me)) o.push("Дела агентства коллегам ставят владелец, директор и проект-менеджер. Поставьте себе или выберите проект");
  if (d.kind === "task" && d.proj && !C.projects.some((p) => String(p.id) === String(d.proj))) o.push("В этом проекте вам нельзя создавать задачи");
  if (d.kind === "booking" && C.sched === false) o.push("Расписание вам не открыто. Доступ даёт владелец агентства");
  if (d.kind === "booking" && !d.date) o.push("Укажите дату"); if (d.kind === "booking" && !d.time && !d.all) o.push("Укажите время");
  return o;
}
const when = (d, C) => d.kind === "booking" ? (d.date ? dayRu(d.date, C.today) + (d.all ? ", весь день" : d.time ? ", " + d.time + " – " + hm((mins(d.time) + (d.len || 60)) % 1440) + " (" + lenRu(d.len || 60) + ")" : "") : "") : d.date ? dayRu(d.date, C.today) + (d.time ? ", " + d.time : "") : "без срока";
const dirs = (C) => C.dirs || [];
export function rows(d, C) {
  const T = d.kind === "task", ask = (x, v) => x ? "<i>уточните</i>" : v, mat = [d.links.length && many(d.links.length, "ссылка", "ссылки", "ссылок"), d.files.length && many(d.files.length, "файл", "файла", "файлов")].filter(Boolean).join(", ");
  return [T ? "Где: " + ask(d.projAsk, B(d.proj ? cut(proj(C, d.proj), 50) : "дело агентства")) : "Тип: " + B(BK[d.bk] || BK.other),
    T ? "Исполнитель: " + ask(d.whoAsk, B(whoOf(d, C).map((x) => cut(name(C, x), 40)).join(", "))) : "Когда: " + (when(d, C) ? B(when(d, C)) : "<i>укажите</i>"), T ? "Проверяет: " + ask(d.rvAsk, d.rv ? B(cut(name(C, d.rv), 40)) : "без проверки") : "Участники: " + ask(d.whoAsk, B(whoOf(d, C).map((x) => cut(name(C, x), 40)).join(", "))),
    T ? "Срок: " + B(when(d, C)) : d.loc && "Место: " + B(cut(d.loc, 80)), T ? "Приоритет: " + (d.pri ? B(PRI[d.pri]) : "не указан") : (d.proj || d.projAsk) && "Проект: " + ask(d.projAsk, B(cut(proj(C, d.proj), 50))),
    T && "Сложность: " + (d.diff ? B(DIFF[d.diff]) : "не указана"), T && !d.proj && dirs(C).length && "Направление: " + (d.dir ? B(cut((dirs(C).find((x) => String(x.id) === String(d.dir)) || {}).name || "—", 40)) : "не указано"),
    d.subs.length && "Подзадачи: " + d.subs.slice(0, 5).map((x) => cut(x, 40)).join("; ") + (d.subs.length > 5 ? " и ещё " + (d.subs.length - 5) : ""), d.desc && "Описание: " + cut(d.desc, 200), mat && "Материалы: " + mat].filter(Boolean);
}
const bt = (id, text, op, v) => ({ text, callback_data: "dr:" + id + ":" + op + (v === undefined || v === "" ? "" : ":" + v) }), pack = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
/* карточка. clash — кто занят в это время; heard — распознанная фраза */
export function cardOf(id, d, C, clash = []) {
  const T = d.kind === "task", b = blocks(d, C), skip = d.date && d.date > plus(C.today, 300) ? "Этот день в " + C.today.slice(0, 4) + " году уже прошёл, поставил " + d.date.slice(0, 4) + "-й" : "", past = d.date && d.date < C.today ? "Эта дата уже прошла" : "", warn = [...(d.warn || []), ...b, skip, past, ...clash].filter((x, i, a) => x && a.indexOf(x) === i);
  const text = card(B(T ? "Новая задача" : "Новая запись в расписание") + "\nПроверьте перед созданием", d.title ? quote([B(cut(d.title, 200))], false) : "", quote(rows(d, C), false), warn.length ? head(DOT.yellow, "Обратите внимание") + "\n" + quote(warn.map(esc), false) : "",
    d.heard && "<i>Распознал:</i> «" + cut(d.heard, 300) + "»", d.title ? "Поправить можно словами: " + (T ? "«срок 15 января», «проверяет …»" : "«15 января в 16:30», «участники …»") + ". Ссылки, фото и файлы пришлите следующим сообщением, прикреплю." : "Напишите или скажите голосом, своими словами.");
  const k = b.length ? [] : [[bt(id, T ? "Создать задачу" : "Добавить в расписание", "ok")]];
  k.push(...(T ? [[bt(id, "Исполнитель", "who"), bt(id, "Проверяющий", "rv")], [bt(id, "Срок", "date"), bt(id, "Время", "time")], [bt(id, "Где", "proj"), ...(!d.proj && dirs(C).length ? [bt(id, "Направление", "dir")] : [])], [bt(id, "Приоритет", "pri"), bt(id, "Сложность", "diff")], [bt(id, "Описание и подзадачи", "more")]] : [[bt(id, "Дата", "date"), bt(id, "Время", "time")], [bt(id, "Длительность", "len"), bt(id, "Участники", "who")], [bt(id, "Тип", "bk"), bt(id, "Проект", "proj")]]));
  k.push([...(d.links.length + d.files.length ? [bt(id, "Убрать материалы", "x")] : []), bt(id, "Отмена", "no")]); return { text, kb: { inline_keyboard: k } };
}
/* у тёзок отличие стоит в скобках в конце — при обрезке его сохраняем */
const short30 = (s) => { if (s.length <= 32) return s; const m = /\s\([^()]*\)$/.exec(s), t = m ? m[0].slice(0, 20) : ""; return s.slice(0, 31 - t.length) + "…" + t; };
const PAGE = 8;
/* выбор: люди, день, час, проект … — на месте карточки */
export function chooser(id, d, C, view, page = 0) {
  const T = d.kind === "task", back = [bt(id, "‹ Назад", "home")], on = (x, t) => (x ? "✓ " : "") + t, S = (h, r) => ({ text: card(B(h), d.title ? quote([cut(d.title, 120)], false) : ""), kb: { inline_keyboard: [...r, back] } });
  const paged = (list, op, mark, nm, nav) => { const p = Math.min(Math.max(0, page), Math.max(0, Math.ceil(list.length / PAGE) - 1)), part = list.slice(p * PAGE, p * PAGE + PAGE); return [...pack(part.map((x) => bt(id, on(mark(x), short30(String(nm(x)))), op, x.id)), 2), ...(list.length > PAGE ? [[...(p ? [bt(id, "‹", nav, p - 1)] : []), ...((p + 1) * PAGE < list.length ? [bt(id, "›", nav, p + 1)] : [])]] : [])]; };
  const find = (r) => { if (C.people.length > 16) r.text += "\n\nИли напишите имя: «" + (view === "rv" ? "проверяет" : T ? "исполнитель" : "участник") + " …»."; return r; };
  const cand = (ask) => ask && ask.length ? C.people.filter((p) => ask.includes(String(p.id))) : C.people;
  if (view === "who") return find(S(T ? "Кто делает?" : "Кто участвует?", [...paged(cand(d.whoAsk), "w", (p) => !d.whoAsk && whoOf(d, C).includes(String(p.id)), nameOf, "who"), ...(d.whoAsk ? [] : [[bt(id, "Готово", "home")]])]));
  if (view === "rv") return find(S("Кто проверяет?", [...paged(cand(d.rvAsk), "r", (p) => d.rv === String(p.id), nameOf, "rv"), [bt(id, on(!d.rv && !d.rvAsk, "Без проверки"), "r", "0")]]));
  if (view === "proj") return S("Где?", [[bt(id, on(!d.proj && !d.projAsk, T ? "Дело агентства" : "Без проекта"), "p", "0")], ...paged(d.projAsk && d.projAsk.length ? C.projects.filter((p) => d.projAsk.includes(String(p.id))) : C.projects, "p", (p) => d.proj === String(p.id), (p) => p.name, "proj")]);
  if (view === "date") { const L = [0, 1, 2, 3, 4, 5, 6, 7, 14].map((n) => plus(C.today, n)), nm = (x, i) => i === 0 ? "Сегодня" : i === 1 ? "Завтра" : Number(x.slice(8)) + " " + MM[+x.slice(5, 7) - 1].slice(0, 3) + ", " + ["вс", "пн", "вт", "ср", "чт", "пт", "сб"][new Date(x + "T00:00:00Z").getUTCDay()]; const r = S("Какой день?", [...pack(L.map((x, i) => bt(id, on(d.date === x, nm(x, i)), "d", x.replace(/-/g, ""))), 3), ...(T ? [[bt(id, on(!d.date, "Без срока"), "d", "0")]] : [])]); r.text += "\n\nДругой день напишите: «15 января»."; return r; }
  if (view === "time") { const L = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"], r = S("Во сколько?", [...pack(L.map((x) => bt(id, on(d.time === x && !d.all, x), "t", x.replace(":", ""))), 4), [bt(id, on(T ? !d.time : !!d.all, T ? "Без времени" : "Весь день"), "t", "0")]]); r.text += "\n\nДругое время напишите: «в 16:30»" + (T ? "." : " или «с 15 до 17»."); return r; }
  if (view === "len") return S("Сколько продлится?", pack([30, 60, 90, 120, 180, 240, 360, 480].map((x) => bt(id, on(d.len === x, lenRu(x)), "l", x)), 4));
  if (view === "pri") return S("Приоритет", [...Object.entries(PRI).map(([k, v]) => [bt(id, on(d.pri === k, v[0].toUpperCase() + v.slice(1)), "i", k)]), [bt(id, on(!d.pri, "Не указан"), "i", "0")]]);
  if (view === "diff") return S("Сложность", [Object.entries(DIFF).map(([k, v]) => bt(id, on(d.diff === k, v[0].toUpperCase() + v.slice(1)), "f", k)), [bt(id, on(!d.diff, "Не указана"), "f", "0")]]);
  if (view === "dir") return S("Направление", [...paged(dirs(C), "g", (x) => String(d.dir) === String(x.id), (x) => x.name, "dir"), [bt(id, on(!d.dir, "Без направления"), "g", "0")]]);
  if (view === "more") { const r = S("Описание и подзадачи", []); r.text += "\n\n" + quote(["«Описание: что сделать и какой нужен результат»", "«Подзадачи: собрать документы, посчитать смету, отправить»"], false) + "\n\nНапишите так же или скажите голосом, добавлю в задачу."; return r; }
  if (view === "bk") return S("Что это?", pack(Object.entries(BK).map(([k, v]) => bt(id, on(d.bk === k, v), "k", k)), 3));
  return null;
}
const VIEW = /^(who|rv|proj|date|time|len|pri|bk|diff|dir|more)$/, UID = /^[0-9a-f-]{36}$/;
export function parseDr(data) { const n = /^dr:new:(task|booking)$/.exec(String(data || "")); if (n) return { fresh: n[1] }; const m = /^dr:([0-9a-f]{8}):([a-z]{1,4})(?::([0-9a-z_-]{1,36}))?$/.exec(String(data || "")); return m ? { id: m[1], op: m[2], v: m[3] || "" } : null; }
/* нажатие → {d, view}. Значения — только из списков человека: чужой id из подделанной кнопки не пройдёт */
export function tap(d0, op, v, C) {
  const d = JSON.parse(JSON.stringify(d0)), person = UID.test(v) && C.people.some((p) => String(p.id) === v); d.warn = [];
  if (VIEW.test(op)) return { d: d0, view: op, page: Number(v) || 0, same: true }; if (op === "home") return { d: d0, view: "", same: true };
  if (op === "w") { if (!person) return null; if (d.whoAsk) { delete d.whoAsk; d.who = [...new Set([...(d.who || []), v])]; return { d, view: "" }; } const w = whoOf(d, C); delete d.plusMe; d.who = w.includes(v) ? w.filter((x) => x !== v) : [...w.filter((x) => (d0.who || []).length || x !== C.me), v]; if (!d.who.length) d.who = [v]; return { d, view: "who" }; }
  if (op === "r") { if (v !== "0" && !person) return null; d.rv = v === "0" ? "" : v; delete d.rvAsk; } else if (op === "p") { if (v !== "0" && !C.projects.some((p) => String(p.id) === v)) return null; d.proj = v === "0" ? "" : v; delete d.projAsk; }
  else if (op === "d") { if (v === "0") { d.date = ""; d.time = d.kind === "task" ? "" : d.time; } else { const x = v.slice(0, 4) + "-" + v.slice(4, 6) + "-" + v.slice(6, 8); if (!/^\d{8}$/.test(v) || isNaN(Date.parse(x))) return null; d.date = x; } }
  else if (op === "t") { if (v === "0") { d.time = ""; d.all = d.kind === "booking"; } else { if (!/^([01]\d|2[0-3])[0-5]\d$/.test(v)) return null; d.time = v.slice(0, 2) + ":" + v.slice(2); d.all = false; if (!d.date) d.date = C.now && d.time <= C.now ? plus(C.today, 1) : C.today; } }
  else if (op === "l") { const n = Number(v); if (!(n >= 5 && n <= 1440)) return null; d.len = n; d.all = false; } else if (op === "i") { if (v !== "0" && !PRI[v]) return null; d.pri = v === "0" ? "" : v; } else if (op === "f") { if (v !== "0" && !DIFF[v]) return null; d.diff = v === "0" ? "" : v; } else if (op === "g") { if (v !== "0" && !dirs(C).some((x) => String(x.id) === v)) return null; d.dir = v === "0" ? "" : v; } else if (op === "k") { if (!BK[v]) return null; d.bk = v; } else if (op === "x") { d.links = []; d.files = []; } else return null;
  return { d, view: "" };
}
/* что уйдёт в базу. «Весь день» хранится полночью UTC — как пишет форма кабинета */
export function rowOf(d, C) {
  const base = { title: d.title.trim(), description: d.desc || "", project_id: d.proj || "", assignees: whoOf(d, C), attachments: d.links };
  if (d.kind === "task") return { ...base, assignee_id: base.assignees[0], review_by: d.rv || "", due_date: d.date || "", due_time: d.date && d.time || "", priority: d.pri || "", difficulty: d.diff || "", direction_id: d.proj ? "" : d.dir || "", subtasks: d.subs.map((x) => ({ title: x, done: false })) };
  const s = d.all ? d.date + "T00:00:00Z" : new Date(d.date + "T" + d.time + ":00+05:00").toISOString(), e = d.all ? d.date + "T23:59:00Z" : new Date(Date.parse(s) + (d.len || 60) * 6e4).toISOString(); return { ...base, kind: d.bk || "other", starts_at: s, ends_at: e, all_day: !!d.all, location: d.loc || "" };
}
export function doneOf(d, C, id, told = []) {
  const T = d.kind === "task"; return { text: card(head(DOT.green, T ? "Задача создана" : "Добавлено в расписание"), quote([B(cut(d.title, 200)), "", ...rows(d, C)], false), told.length ? told.map(esc).join("\n") : ""),
    kb: { inline_keyboard: [[appBtn(T ? { text: "Открыть задачу", to: d.proj ? { p: d.proj, task: id } : { op: id } } : bookingPlace(d.bk, id))], [{ text: "Создать ещё", callback_data: "dr:new:" + d.kind }]] } };
}
const WHY = { planner_assign_others_forbidden: "Ставить дела коллегам могут владелец, директор и проект-менеджер.", planner_review_self: "Себя проверяющим поставить нельзя.", no_edit_permission: "У вас нет права создавать задачи в этом проекте.", project_out_of_scope: "Этот проект вам не открыт.", project_not_found: "Проект не найден или вам не открыт.", assignee_wrong_agency: "Этот человек больше не работает в агентстве. Выберите другого.", planner_direction_wrong: "Этого направления больше нет. Выберите другое.", planner_person_not_staff: "Этот человек больше не работает в агентстве. Выберите другого.", review_by_wrong_agency: "Проверяющий больше не работает в агентстве. Выберите другого.", agency_frozen: "Кабинет агентства заморожен. Напишите в поддержку.", no_actor: "Этот Telegram не привязан к вашему профилю.", closed: "Этот черновик уже закрыт.", gone: "Этот черновик уже закрыт." };
export const whyOf = (r) => { const k = Object.keys(WHY).find((x) => String(r || "").includes(x)); return k ? WHY[k] : "Не получилось сохранить. Черновик цел, попробуйте ещё раз через минуту."; };
export const addScreen = () => ({ text: card(B("Создать"), "Скажите голосом или напишите, своими словами:", quote(["«Создай задачу Мираншаху подготовить смету до пятницы, проверяет Нур-Ислам»", "«Запиши съёмку завтра с 15 до 17, участники Мираншах и Нур-Ислам, место студия»"], false), "Сначала покажу, что получилось. Создам, только когда вы подтвердите."), kb: { inline_keyboard: [[{ text: "Задача", callback_data: "dr:new:task" }, { text: "В расписание", callback_data: "dr:new:booking" }]] } });

/* ——— шаги. D: {prof, ctx(), open(), byShort(id), fresh(kind, data, src), save(row, data), cancel(row), commit(row), clash(d, C), show(row, screen, below), toast(text), told(d, C, id)} ——— */
const LIVE = 2 * 3600e3;                                                               // правки словами — два часа; кнопки живут, пока черновик открыт
async function draw(D, row, C, below) { await D.show(row, cardOf(short(row), row.data, C, row.data.kind === "booking" ? await D.clash(row.data, C) : []), below); return true; }
export const short = (row) => String(row.id).replace(/-/g, "").slice(0, 8);
/* задача агентства встаёт в наш проект, как и в кабинете (решение владельца 02.01.2027): свой один — сразу в него, несколько — спросим, в какой.
   Назвали проект или направление — как сказали; «Дело агентства» остаётся кнопкой «Где» */
export function toOwn(d, C) { if (d.kind !== "task" || d.proj || d.projAsk || d.dir) return d; const O = C.projects.filter((p) => p.own).map((p) => String(p.id)); if (O.length === 1) d.proj = O[0]; else if (O.length) d.projAsk = O; return d; }
/* сообщение человека. true — это было про создание, дальше не передаём */
export async function heard(D, text, o = {}) {
  const w = wantsCreate(text), files = o.files || [], row0 = await D.open();
  if (w) { const C = await D.ctx(), d = toOwn(draftOf(text, C, w), C); d.links = joinLinks(d.links, o.links); d.files = files; if (o.voice) d.heard = text; const row = await D.fresh(d.kind, d, o.src); if (row.again) return true; return draw(D, row, C, true); }
  if (!row0 || Date.now() - Date.parse(row0.updated_at) > LIVE) return false;
  if (saysNo(text) && !files.length) { await D.cancel(row0); await D.show(row0, { text: "Черновик удалён.", kb: { inline_keyboard: [] } }); return true; }
  if (saysYes(text) && !files.length) return create(D, row0, await D.ctx());
  const C = await D.ctx(), done = await change(D, row0, C, (d) => { if (files.length) return { ...(text && editOf(d, text, C) || d), files: [...d.files, ...files].slice(0, 20) };
    if (!d.title && !/\?\s*$/.test(text)) { const n = toOwn(draftOf(text, C, { kind: d.kind, at: 0 }), C); n.links = joinLinks(joinLinks(d.links, n.links), o.links); n.files = d.files; if (o.voice) n.heard = text; return n; }
    const e = editOf(d, text, C); if (e && o.links) e.links = joinLinks(e.links, o.links); return e; });
  if (done || Date.now() - Date.parse(row0.updated_at) > 15 * 60e3 || !likeEdit(text)) return done;
  await D.toast("Не понял, что поправить" + (o.voice ? " (услышал: «" + String(text).slice(0, 120) + "»)" : "") + ". Скажите, например: " + (row0.data.kind === "task" ? "«срок 15 января», «исполнитель …», «проверяет …»" : "«время с 18 до 22», «участники …», «на 15 января»") + ". Или нажмите кнопку под черновиком."); return true;
}
/* правка с проверкой версии: два сообщения подряд (альбом, ссылки) не затирают друг друга */
async function change(D, row, C, fn) { for (let i = 0; i < 4 && row; i++) { const next = fn(row.data); if (!next) return false; const saved = await D.save(row, next); if (saved) return draw(D, saved, C, true); row = await D.open(); } return true; }
async function create(D, row, C) {
  const b = blocks(row.data, C); if (b.length) { await D.toast(b[0]); return draw(D, row, C, true); }
  const ready = await D.save(row, { ...row.data, row: rowOf(row.data, C) }); if (!ready) { await D.toast("Черновик изменился, проверьте ещё раз"); return true; }
  const r = await D.commit(ready); if (!r || !r.ok) { await D.toast(whyOf(r && r.reason)); const d = { ...ready.data, warn: [whyOf(r && r.reason)] }; return draw(D, { ...ready, data: d }, C); }
  await D.show(ready, doneOf(ready.data, C, r.id, r.again ? [] : await D.told(ready.data, C, r.id))); return true;
}
export async function pressedDr(D, q) {
  if (q.fresh) { const C = await D.ctx(), d = toOwn(draftOf("", C, { kind: q.fresh, at: 0 }), C); if (q.fresh === "booking") d.title = ""; return draw(D, await D.fresh(q.fresh, d, q.src), C, true); }
  const row = await D.byShort(q.id); if (!row || row.state !== "open") { await D.toast("Этот черновик уже закрыт"); return true; }
  if (q.op === "no") { await D.cancel(row); await D.show(row, { text: "Черновик удалён.", kb: { inline_keyboard: [] } }); return true; }
  const C = await D.ctx(); if (q.op === "ok") return create(D, row, C);
  const t = tap(row.data, q.op, q.v, C); if (!t) return true; const now = t.same ? row : await D.save(row, t.d); if (!now) { await D.toast("Черновик изменился, нажмите ещё раз"); return true; }
  if (t.view) { await D.show(now, chooser(short(now), now.data, C, t.view, t.page || 0)); return true; } return draw(D, now, C);
}
