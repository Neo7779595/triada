// Бот: «Контент» (что выходит, вышло и не готово на любую дату) и «Отчёты» проектов. Чистые функции — tests/probe_tgcontent.js.
// Контент — из контент-плана каждого проекта (planPosts, tg-cron/digest.mjs) и из публикаций, попавших в SMM-отчёт.
// Отчёты: SMM (reports) и по таблицам (project_table_reports). Числа — готовые, как в самом отчёте: бот ничего не считает.
// Какие проекты человек видит, решает visibleProjects — то же правило, что RLS (rls_scope_all, rls_member_projects).
import { allRows, byIds, parts, topIds } from "../_shared/many.mjs";
import { accessOf } from "./access.mjs";
import { parseWhen, plusDay } from "./when.mjs";
import { planPosts } from "../tg-cron/digest.mjs";
import { appBtn } from "../_shared/open.mjs";
import { DOT, card, quote, section, spaced, title } from "../_shared/fmt.mjs";

const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]));
const one = (s) => String(s ?? "").replace(/\s+/g, " ").trim(), cut = (s, n = 60) => { const t = one(s); return esc(t.length > n ? t.slice(0, n - 1) + "…" : t); }, short = (s, n) => { const t = one(s); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
const B = (v) => "<b>" + v + "</b>";
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"], M1 = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const WD = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const day = (iso) => Number(iso.slice(8, 10)) + " " + MM[Number(iso.slice(5, 7)) - 1], wday = (iso) => WD[new Date(iso + "T00:00:00Z").getUTCDay()];
const full = (iso, today) => day(iso) + (iso.slice(0, 4) !== today.slice(0, 4) ? " " + iso.slice(0, 4) : "");
const cb = (text, data) => ({ text, callback_data: "mn:" + data }), go = (text, to) => appBtn({ text, to });
const num = (n) => String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " "), code = (w) => (w.kind === "day" ? "d" : w.kind === "month" ? "m" : "w") + w.from.replace(/-/g, "");
const top = (a, n) => a.length > n ? [...a.slice(0, n), "и ещё " + (a.length - n)] : a;

/* вид экрана: d20261210 — день, w20261223 — 7 дней, m20261101 — месяц; пусто — сегодня */
export function readView(v, today) {
  const m = /^([dwm])(\d{4})(\d{2})(\d{2})$/.exec(String(v || "")), from = m ? m[2] + "-" + m[3] + "-" + m[4] : today; if (Number.isNaN(Date.parse(from + "T00:00:00Z")) || new Date(from + "T00:00:00Z").toISOString().slice(0, 10) !== from) return { from: today, to: today, kind: "day" };
  if (m && m[1] === "w") return { from, to: plusDay(from, 6), kind: "week" };
  if (m && m[1] === "m") return { from: from.slice(0, 8) + "01", to: new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7), 0)).toISOString().slice(0, 10), kind: "month" };
  return { from, to: from, kind: "day" };
}

/* слова самого вопроса — не название проекта */
const ASK = /^(kontent|otchet|publik|opublik|post|vishl|vihod|viid|smm|insta|reklam|target|kampan|zavtra|vchera|segodn|poza|nedel|mesiac|nazad|proshl|sledu|kakie|kakoi|chto|bilo|budet|ianvar|fevral|mart|aprel|iiun|iiul|avgust|sentiabr|oktiabr|noiabr|dekabr|proekt|statistik|pokazatel|rezultat)/;
/* ——— проект в вопросе: слово из его названия (от 4 букв), по-русски или латиницей, в любом падеже ——— */
const LAT = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
const lat = (s) => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[а-я]/g, (c) => LAT[c] ?? c).replace(/y/g, "i"), words = (s, n = 4) => lat(s).split(/[^a-z0-9]+/).filter((w) => w.length >= n), COMMON = new Set(["proekt", "project", "smart", "sistem", "group", "studio", "media", "agenci", "compani"]);
const same = (a, b) => { const n = Math.min(a.length, b.length), k = Math.max(4, n - (n > 6 ? 2 : 1)); return a === b || n >= 4 && a.slice(0, k) === b.slice(0, k) && Math.abs(a.length - b.length) <= 3; };
/* из похожих — названный точно: «проект 12» — не «Проект 1», «Дуб и линия» — не «Дуб». Слово с цифрой — только целиком */
function sharp(text, list, strict = false) {
  if (list.length < 2 && !strict) return list; const q = lat(text).split(/[^a-z0-9]+/).filter(Boolean), W = new Map(list.map((p) => [p, lat(p.name).split(/[^a-z0-9]+/).filter(Boolean)]));
  const said = list.filter((p) => W.get(p).length && W.get(p).every((w) => q.some((y) => y === w || !/\d/.test(w) && w.length > 3 && same(w, y)))), wide = said.filter((p) => !said.some((o) => o !== p && W.get(o).length > W.get(p).length && W.get(p).every((w) => W.get(o).includes(w))));
  return wide.length ? wide : strict ? [] : list;
}
export function findProjects(text, projects) {
  /* сначала — названное целиком, со всеми короткими словами («DTR SYSTEM»), потом — по приметному слову */
  const q = words(text, 2).filter((w) => !ASK.test(w)), hit = (p, all) => { const w = words(p.name, all ? 2 : 4), use = all ? w : w.filter((x) => !COMMON.has(x)); return use.length && (all ? use.every((x) => q.some((y) => same(x, y))) : use.some((x) => q.some((y) => same(x, y)))); };
  const exact = projects.filter((p) => hit(p, true)); const L = exact.length ? exact : projects.filter((p) => hit(p, false));
  /* «Проект 12»: слово «проект» само по себе ни о чём не говорит, узнаём по номеру */
  return L.length ? sharp(text, L) : sharp(text, projects.filter((p) => /\s\d+$/.test(String(p.name || ""))), true);
}

/* ——— контент. rows: [{project_id, project, posts: [...planPosts], facts: [{date, title, reach, link}]}] ——— */
const what = (p) => (p.type ? cut(p.type[0].toUpperCase() + p.type.slice(1).toLowerCase(), 24) + ": " : "") + cut(p.title, 70);
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-zа-яё0-9]+/g, "");
export function contentRows(plans, reports, w) {
  const F = {}; for (const r of reports || []) for (const p of ["posts", "reels"].flatMap((k) => (Array.isArray(r[k]) ? r[k] : []))) { const d = String((p && p.date) || "").slice(0, 10); if (d < w.from || d > w.to || !/^\d{4}-/.test(d)) continue; const L = (F[r.project_id] = F[r.project_id] || []); if (!L.some((x) => x.date === d && norm(x.title) === norm(p.title))) L.push({ date: d, title: p.title || "Без темы", reach: Number(p.reach) > 0 ? Number(p.reach) : 0 }); }
  return plans.map((p) => ({ project_id: p.project_id, project: p.project, posts: planPosts(p.data, w.from, w.to), facts: F[p.project_id] || [] })).filter((p) => p.posts.length || p.facts.length).sort((a, b) => String(a.project).localeCompare(String(b.project), "ru"));
}
export function contentScreen(rows, w, today, only = null) {
  const past = w.to < today, items = rows.flatMap((r) => { const used = new Set(), a = r.posts.map((p) => { const f = r.facts.find((x) => x.date === p.date && norm(x.title) === norm(p.title)); if (f) used.add(f); return { ...p, project: r.project, published: p.published || !!f, reach: f ? f.reach : 0 }; });
    return a.concat(r.facts.filter((f) => !used.has(f)).map((f) => ({ date: f.date, title: f.title, type: "", project: r.project, published: true, ready: true, reach: f.reach, extra: true }))); });
  const grp = (list, line) => spaced([...new Set(list.map((p) => p.project))].slice(0, 12).map((n) => [B(cut(n, 50)), ...top(list.filter((p) => p.project === n).sort((a, b) => a.date.localeCompare(b.date)).map(line), w.kind === "day" ? 8 : 10)]));
  const pre = (p) => w.kind === "day" ? "" : B(day(p.date)) + "  ", st = (p) => " <i>(" + (p.status ? cut(p.status.toLowerCase(), 40) : "статус не указан") + ")</i>";
  const out = items.filter((p) => p.published), soon = items.filter((p) => !p.published && p.date >= today), miss = items.filter((p) => !p.published && p.date < today), rdy = soon.filter((p) => p.ready), not = soon.filter((p) => !p.ready);
  const blk = (dot, h, list, line) => list.length ? title(dot, h + ": " + list.length) + "\n" + quote(grp(list, line), list.length > 8) : "";
  const head = w.kind === "day" ? { [today]: "Сегодня, ", [plusDay(today, -1)]: "Вчера, ", [plusDay(today, 1)]: "Завтра, " }[w.from] || "" : "", when = w.kind === "month" ? M1[Number(w.from.slice(5, 7)) - 1] + " " + w.from.slice(0, 4) : w.kind === "week" ? full(w.from, today) + " – " + full(w.to, today) : head + full(w.from, today) + ", " + wday(w.from);
  const text = card(B("Контент") + (only ? ": " + cut(only, 40) : "") + "\n" + when[0].toUpperCase() + when.slice(1),
    blk(DOT.red, "Ещё не готово", not, (p) => pre(p) + "▸ " + what(p) + st(p)), blk(DOT.yellow, "Готово, ждёт выхода", rdy, (p) => pre(p) + "▸ " + what(p)),
    blk(DOT.green, "Вышло", out, (p) => pre(p) + "✓ " + what(p) + (p.reach ? ", охват " + num(p.reach) : "")), blk(DOT.gray, "Не отмечено как вышедшее", miss, (p) => pre(p) + "▸ " + what(p) + st(p)),
    !items.length && (past ? "Публикаций с этой датой нет ни в контент-планах, ни в SMM-отчётах." : "По датам контент-планов ничего не запланировано."));
  const d = w.kind === "day", nav = d ? [cb("← " + day(plusDay(w.from, -1)), "content:d" + plusDay(w.from, -1).replace(/-/g, "")), cb(day(plusDay(w.from, 1)) + " →", "content:d" + plusDay(w.from, 1).replace(/-/g, ""))]
    : (() => { const a = w.kind === "month" ? plusDay(w.from, -1).slice(0, 8) + "01" : plusDay(w.from, -7), z = plusDay(w.to, 1), k = w.kind === "month" ? "m" : "w"; return [cb("← Раньше", "content:" + k + a.replace(/-/g, "")), cb("Позже →", "content:" + k + z.replace(/-/g, ""))]; })();
  const tab = (h, v) => cb((code(w) === v ? "• " : "") + h, "content:" + v), t = (n) => "d" + plusDay(today, n).replace(/-/g, "");
  return { text: text.length > 4000 ? card(B("Контент") + "\n" + when[0].toUpperCase() + when.slice(1), "Публикаций: " + items.length + ". Не помещаются в одно сообщение, выберите день или спросите о проекте.") : text,
    kb: { inline_keyboard: [[tab("Вчера", t(-1)), tab("Сегодня", t(0)), tab("Завтра", t(1))], nav, [tab("Прошлые 7 дней", "w" + plusDay(today, -7).replace(/-/g, "")), tab("Ближайшие 7 дней", "w" + today.replace(/-/g, ""))], ...rows.slice(0, 4).map((r) => [go("План: " + short(r.project, 40), { p: r.project_id, t: "content", ...(r.posts[0] && /^[\w-]{1,80}$/.test(String(r.posts[0].sheet_id || "")) ? { sh: String(r.posts[0].sheet_id) } : {}) })])] } };
}
/* напоминание в 09:00: что публиковать сегодня; ничего нет — null */
export function todayPosts(rows, missed, today, agency) {
  const P = rows.filter((r) => r.posts.length); if (!P.length) return null;
  const r = contentScreen(P, { from: today, to: today, kind: "day" }, today), n = missed.flatMap((m) => m.posts.filter((p) => !p.published)).length;
  return { text: r.text.replace("<b>Контент</b>\nСегодня, ", "<b>Публикации на сегодня</b>\n") + (n ? "\n\nВчера не отмечено как вышедшее: " + B(n) : ""), kb: { inline_keyboard: [...r.kb.inline_keyboard.slice(3), n ? [cb("Что не вышло вчера", "content:d" + plusDay(today, -1).replace(/-/g, ""))] : null, [cb("Завтра", "content:d" + plusDay(today, 1).replace(/-/g, "")), cb("7 дней", "content:w" + today.replace(/-/g, ""))]].filter(Boolean) } };
}

/* ——— отчёты. r: {id, src: smm|tab, project_id, title, published_at, payload} ——— */
const SMM = [["total_reach", "Охват", num], ["total_views", "Просмотры", num], ["subscribers_current", "Подписчики", num], ["content_total", "Публикаций", num], ["er", "Вовлечённость", (v) => String(v).replace(".", ",") + "%"], ["reels_reach", "Охват Reels", num], ["posts_reach", "Охват постов", num], ["stories_reach", "Охват сторис", num]];
const has = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const tk = (ts) => { const t = Date.parse(String(ts || "")); return Number.isNaN(t) ? "" : new Date(t + 5 * 3600e3).toISOString().slice(0, 10); };
const KIND = { smm: "SMM", tab: "По таблице" };
/* дни отчёта: у таблицы — по её графикам, у SMM — месяц из названия или периода */
export function spanOf(r, today) {
  if (r.src === "tab") { const ch = (((r.payload || {}).views || [])[0] || {}).ch || [], ds = (Array.isArray(r.b0) ? [{ b: r.b0 }] : ch).flatMap((c) => (c && Array.isArray(c.b) ? c.b : []).map((x) => String(x && x[0]))).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort(); if (ds.length) return { from: ds[0], to: ds[ds.length - 1] }; }
  const p = String(r.period ?? (r.payload || {}).period ?? ""); const w = parseWhen(p, tk(r.published_at) || today) || parseWhen(r.title, tk(r.published_at) || today); return w && w.kind !== "day" ? { from: w.from, to: w.to } : null;
}
export function reportScreen(r, project, today, on = "") {
  const P = r.payload || {}, sp = spanOf(r, today), head = B(cut(r.title || "Отчёт", 80)) + "\n" + cut(project, 50) + "\n" + (sp ? "За " + full(sp.from, today) + " – " + full(sp.to, today) + ", опубликован " : "Опубликован ") + full(tk(r.published_at) || today, today);
  let body = [];
  if (r.src === "smm") {
    const m = P.metrics || {}, v = P.prev || {}, rows = SMM.filter(([k]) => has(m[k]) && Number(m[k]) !== 0).map(([k, h, f]) => h + ": " + B(f(m[k])) + (has(v[k]) && Number(v[k]) !== 0 && Number(v[k]) !== Number(m[k]) ? ", было " + f(v[k]) : ""));
    const best = ["posts", "reels"].flatMap((k) => (Array.isArray(P[k]) ? P[k] : [])).filter((x) => x && Number(x.reach) > 0).sort((a, b) => b.reach - a.reach).slice(0, 3);
    body = [section(DOT.green, "Показатели", rows, false), section(DOT.yellow, "Лучшие по охвату", best.map((x, i) => (i + 1) + ". " + cut(x.title || "Без темы", 60) + ": " + num(x.reach)), false)];
  } else {
    const V = (P.views || [])[0] || {}, M = Array.isArray(P.m) ? P.m : [], K = Array.isArray(V.kpi) ? V.kpi : [], ok = (x) => x !== null && x !== undefined && x !== "" && x !== "—", val = (x) => cut(typeof x === "object" && x ? x.v ?? x.t ?? "" : x, 40);
    const dayv = on ? M.map((m, i) => [m, (((V.ch || [])[i] || {}).b || []).find((x) => x && x[0] === on)]).filter(([, x]) => x && ok(x[1])).map(([m, x]) => cut(m.t, 40) + ": " + B(val(x[1]))) : [];
    body = [on && section(DOT.yellow, "За " + full(on, today), top(dayv, 12), false), on && !dayv.length && "По дню " + full(on, today) + " данных в отчёте нет.", section(DOT.green, on ? "За весь период" : "Показатели", top(M.map((m, i) => ok(K[i]) && val(K[i]) ? cut(m.t, 40) + ": " + B(val(K[i])) : "").filter(Boolean), 12), false)];
  }
  if (!body.some(Boolean)) body = ["Показателей в отчёте нет, откройте его в кабинете."];
  return { text: card(head, body, one(P.note) && "<b>Комментарий</b>\n" + quote([cut(P.note, 500)], true)), kb: { inline_keyboard: [[go("Открыть отчёт", { p: r.project_id, t: "reports", r: r.id })], [cb("Все отчёты проекта", "rproj:" + r.project_id), cb("Все проекты", "reports")]] } };
}
/* список: сначала проекты, у кого отчёты есть; у проекта — его отчёты, свежие сверху */
export function reportsScreen(list, projects, today) {
  const nm = Object.fromEntries(projects.map((p) => [p.id, p.name])), by = {}; list.forEach((r) => { (by[r.project_id] = by[r.project_id] || []).push(r); });
  const ids = Object.keys(by).sort((a, b) => String(by[b][0].published_at).localeCompare(String(by[a][0].published_at))), part = ids.slice(0, 10);
  return { text: card(B("Отчёты"), part.length ? quote(part.map((id) => B(cut(nm[id], 40)) + ": " + cut(by[id][0].title, 50) + ", " + full(tk(by[id][0].published_at) || today, today) + (by[id].length > 1 ? ", всего " + by[id].length : "")), false) : "Опубликованных отчётов пока нет.", ids.length > 10 && "И ещё проектов: " + (ids.length - 10) + ".", part.length && "Нажмите проект или спросите: «отчёт за ноябрь», «SMM-отчёт», «реклама 10 ноября»."),
    kb: { inline_keyboard: part.map((id) => [cb(short(nm[id], 46), "rproj:" + id)]).concat([[cb("Контент", "content")]]) } };
}
export function projectReports(list, name, today) {
  const part = list.slice(0, 10); return { text: card(B("Отчёты: " + cut(name, 50)), part.length ? quote(part.map((r, i) => B(i + 1 + ".") + " " + cut(r.title, 70) + " <i>(" + KIND[r.src] + ", " + full(tk(r.published_at) || today, today) + ")</i>"), false) : "Опубликованных отчётов пока нет.", list.length > 10 && "И ещё " + (list.length - 10) + ", все в кабинете."),
    kb: { inline_keyboard: [part.slice(0, 5).map((r, i) => cb(String(i + 1), (r.src === "smm" ? "rsmm:" : "rtab:") + r.id)), part.slice(5).map((r, i) => cb(String(i + 6), (r.src === "smm" ? "rsmm:" : "rtab:") + r.id)), [cb("Все проекты", "reports")]].filter((x) => x.length) } };
}

/* ——— вопрос своими словами. null — не про контент и не про отчёты: ответит ассистент ——— */
export function askedAbout(text, today) {
  const t = String(text || "").toLowerCase().replace(/ё/g, "е"); if (t.length > 160 || !/отчет/.test(t) && /(сколько|потрат|расход|приход|ушло|денег|деньг|заплат|оплат|бюджет)/.test(t) || /(сделай|создай|напиши|составь|придумай|подготовь|помоги|посоветуй|как (лучше|сделать)|почему|зачем|иде[яию])/.test(t)) return null;
  const w = parseWhen(t, today);
  if (/отчет/.test(t) || /(показатели|статистика|результаты)/.test(t) && /(smm|смм|инстаграм|реклам|таргет|кампани)/.test(t) || w && /(реклам|таргет|кампани)/.test(t)) return { screen: "reports", when: w, src: /(smm|смм|инстаграм|рилс|reels)/.test(t) ? "smm" : /(реклам|таргет|кампани|таблиц)/.test(t) ? "tab" : "" };
  if (/(опубликова|публикова|публику|публикац|запощ|постил|контент|вышл[иоа]|выйдет|выйдут|выходит|выходят)/.test(t) || /(^|[^а-я])пост(ы|ов|а)?($|[^а-я])/.test(t)) return w || t.length <= 60 ? { screen: "content", when: w || { from: today, to: today, kind: "day" }, src: "" } : null;
  return null;
}
export function answerReports(q, list, projects, today) {
  const L = list.filter((r) => !q.src || r.src === q.src), nm = (id) => (projects.find((p) => p.id === id) || {}).name || "Проект", w = q.when;
  const hit = w ? L.filter((r) => { const s = spanOf(r, today), p = tk(r.published_at); return s ? s.from <= w.to && s.to >= w.from : p >= w.from && p <= w.to; }) : L, on = w && w.kind === "day" ? w.from : "";
  if (w && !hit.length) { const r = reportsScreen(L, projects, today); return { ...r, text: card("За " + (w.kind === "day" ? full(w.from, today) : full(w.from, today) + " – " + full(w.to, today)) + " отчётов нет.", r.text) }; }
  if (hit.length === 1) return { open: hit[0], on };                                // полный отчёт дочитает вызывающий
  const ids = [...new Set(hit.map((r) => r.project_id))]; if (ids.length === 1 && !w && !q.src) return projectReports(hit, nm(ids[0]), today);
  if (!w && !q.src) return reportsScreen(hit, projects, today);
  const part = hit.slice(0, 10); return { text: card(B("Отчёты: " + hit.length), quote(part.map((r, i) => B(i + 1 + ".") + " " + cut(nm(r.project_id), 40) + ": " + cut(r.title, 60) + " <i>(" + KIND[r.src] + ")</i>"), false), hit.length > 10 && "И ещё " + (hit.length - 10) + ". Уточните проект."), kb: { inline_keyboard: [part.slice(0, 5), part.slice(5)].map((a, k) => a.map((r, i) => cb(String(k * 5 + i + 1), (r.src === "smm" ? "rsmm:" : "rtab:") + r.id + (on && r.src === "tab" ? ":" + on.replace(/-/g, "") : "")))).filter((x) => x.length).concat([[cb("Все проекты", "reports")]]) } };
}

/* ——— база. Проекты — только открытые человеку: право «Проекты», а при доступе «свои» — где он в команде ——— */
const newer = (x, y) => String(y.published_at).localeCompare(String(x.published_at));
export async function visibleProjects(sb, prof, live = true) {
  const a = accessOf(prof); if (!a.can("projects")) return [];
  const q = () => { const x = sb.from("projects").select("id,name,status").eq("agency_id", prof.agency_id); return live ? x.eq("status", "active") : x; };
  const data = await allRows(() => q().order("name").order("id")); if (a.projectScope === "all") return data;
  const mine = new Set((await allRows(() => sb.from("project_members").select("project_id").eq("member_id", prof.id).order("project_id"))).map((x) => x.project_id)); return data.filter((p) => mine.has(p.id));
}
export async function loadContent(sb, projects, w) {
  const ids = projects.map((p) => p.id); if (!ids.length) return []; const nm = Object.fromEntries(projects.map((p) => [p.id, p.name]));
  const [a, b] = await Promise.all([byIds(ids, (part) => sb.from("content_plans").select("project_id,data").in("project_id", part).order("project_id")), topIds(ids, (part) => sb.from("reports").select("project_id,published_at,posts:payload->posts,reels:payload->reels").in("project_id", part).gte("published_at", w.from).order("published_at", { ascending: false }).limit(60), 60 * parts(ids).length, newer)]);
  const have = new Set(a.map((x) => x.project_id)), plans = a.concat(ids.filter((i) => !have.has(i)).map((project_id) => ({ project_id, data: null })));
  return contentRows(plans.map((p) => ({ ...p, project: nm[p.project_id] || "Проект" })), b, w);
}
export async function loadReports(sb, projects) {
  const ids = projects.map((p) => p.id); if (!ids.length) return [];
  const [a, b] = await Promise.all([topIds(ids, (part) => sb.from("reports").select("id,project_id,title,published_at,period:payload->>period").in("project_id", part).order("published_at", { ascending: false }).limit(200), 200 * parts(ids).length, newer), topIds(ids, (part) => sb.from("project_table_reports").select("id,project_id,title,published_at,b0:payload->views->0->ch->0->b").in("project_id", part).order("published_at", { ascending: false }).limit(60), 60 * parts(ids).length, newer)]);
  return a.map((r) => ({ ...r, src: "smm" })).concat(b.map((r) => ({ ...r, src: "tab" }))).sort((x, y) => String(y.published_at).localeCompare(String(x.published_at)));
}
export async function loadReport(sb, src, id) { const { data, error } = await sb.from(src === "smm" ? "reports" : "project_table_reports").select("id,project_id,title,published_at,payload").eq("id", id).maybeSingle(); if (error) throw new Error("report " + error.message); return data ? { ...data, src } : null; }
