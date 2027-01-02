// tg-pay/receipt.mjs · чек: прочитать, честно сказать, что сошлось, что нет и чего не видно, и решить, кому он идёт.
// Общий для бота (tg-pay) и мини-приложения (mini). Цены, курс и допуск — в money.mjs; здесь их только спрашивают.
// Кабинет сам выдаётся по прежнему правилу: чек сошёлся (allOk) И пришла SMS банка. Проверяет tests/probe_paycheck.js.
import { amountCheck, receiptAmountText, fmtMoney, approxLocal, countryOf, COUNTRIES } from "./money.mjs";

export const MAX_AGE_H = 48;                                                       // чек старше — подозрителен
const esc = (x) => String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), cut = (x, n) => { const s = String(x ?? "").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
const quote = (rows) => "<blockquote>" + rows.filter(Boolean).join("\n") + "</blockquote>";

/* ——— прочитать картинку ——— */
/* Вид файла — по первым байтам: чек, присланный файлом, часто PNG, а с неверным видом модель его не принимает */
export function mimeOf(bytes, said = "image/jpeg") {
  const b = bytes, h = (i, ...x) => x.every((v, k) => b[i + k] === v);
  return h(0, 0x89, 0x50, 0x4e, 0x47) ? "image/png" : h(0, 0xff, 0xd8) ? "image/jpeg" : h(0, 0x47, 0x49, 0x46) ? "image/gif" : h(0, 0x52, 0x49, 0x46, 0x46) && h(8, 0x57, 0x45, 0x42, 0x50) ? "image/webp" : said;
}
export async function shotHash(bytes) { const d = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)); return Array.from(d, (x) => x.toString(16).padStart(2, "0")).join(""); }

const FIELDS = ["amount", "currency", "credited", "credited_currency", "receipt_no", "paid_at", "card_last4", "provider"];
function parse(txt) { const m = /\{[\s\S]*\}/.exec(String(txt || "")); if (!m) return null; try { const j = JSON.parse(m[0]); return j && typeof j === "object" ? clean(j) : null; } catch (_) { return null; } }
function clean(j) {
  const o = {}, num = (x) => { if (x == null || x === "") return null; const v = Number(String(x).replace(/[\s\u00a0]/g, "")); return Number.isFinite(v) && v > 0 ? v : null; }, str = (x, n) => { const s = String(x ?? "").trim(); return s && !/^(null|none|нет|—|-)$/i.test(s) ? s.slice(0, n) : null; };
  o.is_receipt = j.is_receipt === false || String(j.is_receipt).toLowerCase() === "false" ? false : true;
  for (const k of FIELDS) o[k] = /^(amount|credited)$/.test(k) ? num(j[k]) : str(j[k], 80);
  if (o.card_last4) { const d = o.card_last4.replace(/\D/g, ""); o.card_last4 = d.length >= 4 ? d.slice(-4) : null; }
  if (o.paid_at && Number.isNaN(Date.parse(o.paid_at))) o.paid_at = null;
  return o;
}
/* Один вопрос модели. Она рассуждает в том же лимите ответа: при 400 знаках ответ обрывался и чек выглядел пустым — лимит с запасом, усилие низкое */
/* until — до какого времени есть смысл ждать: сервис занят (429, 529) — повторяем, а не сдаёмся сразу; сто чеков разом для него обычное дело */
async function ask({ key, model, b64, mime, prompt, fetchFn, log, plain = false, until = 0, turn = 1 }) {
  if (until && Date.now() > until - 3000) return null;
  try {
    const r = await fetchFn("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(until ? Math.min(25000, until - Date.now()) : 25000), headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: 3000, ...(plain ? {} : { output_config: { effort: "low" } }), messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: mime, data: b64 } }, { type: "text", text: prompt }] }] }) });
    if ((r.status === 429 || r.status === 503 || r.status === 529) && until && turn < 5) { const ms = Math.min(15, Number(r.headers.get("retry-after")) || turn * 2) * 1000 * (1 + Math.random() * 0.5); if (Date.now() + ms < until - 15000) { await new Promise((z) => setTimeout(z, ms)); return ask({ key, model, b64, mime, prompt, fetchFn, log, plain, until, turn: turn + 1 }); } }
    const j = await r.json().catch(() => ({})), v = r.ok ? parse((j?.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("")) : null;
    if (!v) log("[чек] не прочитан:", model, r.status, j?.error?.type || j?.stop_reason || "");                 // без содержимого чека
    return v;
  } catch (e) { log("[чек] не прочитан:", model, String((e && e.name) || e)); return null; }
}
const AGAIN = "\n\nПосмотри внимательно ещё раз: сумма, номер и время могут быть мелкими или на другом языке. Чего на картинке нет — ставь null, не угадывай.";
const same = (k, a, b) => /^(amount|credited)$/.test(k) ? Math.abs(a - b) < 0.005 : k === "receipt_no" ? a.replace(/\W/g, "").toLowerCase() === b.replace(/\W/g, "").toLowerCase() : k === "paid_at" ? Math.abs(Date.parse(a) - Date.parse(b)) < 60e3 : String(a).toLowerCase() === String(b).toLowerCase();
/* два прочтения: пустое берём из другого; спорное — «не видно», а не наугад */
export function merge(a, b) {
  if (!a || !b) return a || b; const o = { ...a, is_receipt: a.is_receipt || b.is_receipt }, split = {};
  for (const k of FIELDS) { if (o[k] == null) o[k] = b[k] ?? null; else if (b[k] != null && !same(k, a[k], b[k])) { if (/^(amount|paid_at|card_last4)$/.test(k)) { split[k] = k === "amount" ? [receiptAmountText(a), receiptAmountText(b)] : [a[k], b[k]]; o[k] = null; if (k === "amount") { o.credited = null; } } } }
  if (Object.keys(split).length) o.split = split; return o;
}
/* doubt(v) — «что-то не так», тогда читаем второй раз. Обе модели молчат — _error: это сбой, а не плохой чек */
export async function readShot({ key, models, b64, mime, prompt, doubt = () => false, fetchFn = fetch, log = console.log, until = 0 }) {
  let v = null, model = "", plain = false; for (const m of [...new Set(models.filter(Boolean))]) { model = m; v = await ask({ key, model: m, b64, mime, prompt, fetchFn, log, plain, until }); if (v) break; plain = true; }   // запасная — без настроек: одна ошибка в запросе не свалит обе
  if (!v) return { is_receipt: null, amount: null, receipt_no: null, paid_at: null, card_last4: null, provider: null, _error: true };
  if (v.is_receipt === false || v.amount == null || !v.receipt_no || doubt(v)) { const w = await ask({ key, model, b64, mime, prompt: prompt + AGAIN, fetchFn, log, plain, until }); if (w) v = { ...merge(v, w), looks: 2 }; }
  return v;
}

/* ——— сверить ——— */
const ZONE = { KG: 6 }, zoneOf = (order) => ZONE[countryOf(order.country || (order.currency === "USD" ? "XX" : "UZ"))] || 5;
/* время в чеке — местное, пояс банк не пишет */
export function paidMs(s, zone = 5) { if (!s) return NaN; const t = String(s).trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return NaN; return /(?:z|[+-]\d{2}:?\d{2})$/i.test(t) ? Date.parse(t) : Date.parse(t.replace(" ", "T") + "Z") - zone * 3600e3; }
const two = (n) => String(n).padStart(2, "0");
export function when(ms, zone = 5) { const d = new Date(ms + zone * 3600e3); return two(d.getUTCDate()) + "." + two(d.getUTCMonth() + 1) + " " + two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()); }

/* Прежние пять проверок — по ним решает автоматическая выдача, правило не менялось. Не видно карты или времени — не помеха */
export function autoChecks(order, v, am, last4, now = Date.now()) {
  return { amount: am.ok && am.how === "exact", receipt: !!v.receipt_no, card: !last4 || !v.card_last4 || v.card_last4 === last4,
    fresh: !v.paid_at || (now - new Date(v.paid_at).getTime()) < MAX_AGE_H * 3600e3, after: !v.paid_at || new Date(v.paid_at) >= new Date(new Date(order.created_at).getTime() - 3600e3) };
}
/* Человеку — честно: ok сошлось · bad не сошлось · none не видно */
export function facts(order, v, am, last4, now = Date.now()) {
  const F = [], add = (k, s, t) => F.push({ k, s, t }), sp = v.split || {}, z = zoneOf(order);
  if (sp.amount) add("amount", "none", "Сумму прочитал по-разному: " + sp.amount.join(" и ")); else if (v.amount == null && v.credited == null) add("amount", "none", "Суммы не видно"); else if (am.how === "none") add("amount", v.amount == null ? "none" : "bad", v.amount == null ? "Суммы не видно" : "Сумму не с чем сверить: " + receiptAmountText(v));
  else add("amount", am.ok ? "ok" : "bad", (am.ok ? "Сумма сошлась" : "Сумма не сошлась") + (am.how === "approx" ? " по курсу: ≈ " + fmtMoney(am.usd, "USD") : ""));
  add("receipt", v.receipt_no ? "ok" : "none", v.receipt_no ? "Номер чека: " + cut(v.receipt_no, 40) : "Номера чека не видно");
  if (!last4) add("card", "none", "Карта для оплаты не задана в настройках"); else if (!v.card_last4) add("card", "none", "Карты получателя не видно"); else add("card", v.card_last4 === last4 ? "ok" : "bad", v.card_last4 === last4 ? "Карта получателя: •" + last4 : "Карта получателя чужая: •" + v.card_last4 + ", наша •" + last4);
  const p = paidMs(v.paid_at, z), day = !Number.isFinite(p) && /^\d{4}-\d{2}-\d{2}$/.test(String(v.paid_at || "")) ? String(v.paid_at) : "", made = new Date(order.created_at).getTime(), madeDay = new Date(made + z * 3600e3).toISOString().slice(0, 10);
  if (day) add("time", day >= madeDay ? "none" : "bad", day >= madeDay ? "В чеке только дата: " + day.slice(8) + "." + day.slice(5, 7) : "Чек раньше заказа: " + day.slice(8) + "." + day.slice(5, 7));
  else if (!Number.isFinite(p)) add("time", "none", "Времени платежа не видно"); else if (p > now + 2 * 3600e3) add("time", "bad", "Время в чеке из будущего: " + when(p, z)); else if (now - p >= MAX_AGE_H * 3600e3) add("time", "bad", "Чек старше двух суток: " + when(p, z)); else if (p < made - 3600e3) add("time", "bad", "Чек раньше заказа: " + when(p, z)); else add("time", "ok", "Время: " + when(p, z) + ", после заказа");
  return F;
}
/* Повторы. rows — прошлые чеки с тем же номером, картинкой или данными; orders — их заказы.
   used — чек чужой или по нему уже выдали; old — прошлый неоплаченный счёт того же человека; again — эту картинку по этому заказу уже смотрят */
export function repeat(order, rows, orders, me) {
  const R = (rows || []).filter((r) => r.verdict !== "retry"), O = Object.fromEntries((orders || []).map((o) => [String(o.id), o])), other = R.filter((r) => String(r.order_id) !== String(order.id));
  if (other.some((r) => { const o = O[String(r.order_id)]; return !o || Number(o.tg_chat_id) !== Number(order.tg_chat_id) || o.status === "provisioned" || o.confirmed_at; })) return "used";
  if (other.length) return "old";
  return order.status === "receipt" && R.some((r) => String(r.order_id) === String(order.id) && r.raw && (me.hash && r.raw.hash === me.hash || me.uid && r.raw.uid === me.uid)) ? "again" : "";
}
/* те же сумма, минута и банк — тот же платёж, даже если номера не видно и снимок другой */
export const printOf = (v) => v && v.amount != null && Number.isFinite(paidMs(v.paid_at)) ? [v.amount, v.currency || "", String(v.paid_at).slice(0, 16), v.provider || ""].join("|") : null;

/* Решение: to — кому ("client": просим другую картинку · "human": администратору · "used" · "again"); head — вывод первой строкой; safe — подтверждать можно без вопроса */
export function judge(order, v, { fx = {}, last4 = "", tries = 0, rep = "", now = Date.now() } = {}) {
  const am = amountCheck(order, v, fx), checks = autoChecks(order, v, am, last4, now), F = facts(order, v, am, last4, now), of = (k) => F.find((x) => x.k === k), want = fmtMoney(order.amount, order.currency === "USD" ? "USD" : "UZS");
  const allOk = Object.values(checks).every(Boolean) && v.is_receipt !== false && !rep, miss = [of("amount").s === "none" && "сумма", of("receipt").s === "none" && "номер"].filter(Boolean), none = F.filter((x) => x.s === "none"), bad = F.filter((x) => x.s === "bad");
  const base = { am, checks, facts: F, allOk, rep, miss, bad: bad.map((x) => x.k) }, out = (level, head, why = "") => ({ ...base, level, head, why, safe: level !== "red" && of("amount").s === "ok" });
  const to = rep === "used" || rep === "again" ? rep : v._error ? "human" : !tries && (v.is_receipt === false || miss.length && !bad.length) ? "client" : "human";
  const NOT = "Не подтверждайте: ", CHECK = "Проверьте, что " + want + " пришли на карту";
  const r = v._error ? out("yellow", "Проверьте чек сами: бот не смог его прочитать", CHECK) : v.is_receipt === false ? out("red", NOT + "это не похоже на чек", "Клиент прислал картинку повторно и считает её чеком.")
    : bad.some((x) => x.k === "amount") ? out("red", NOT + "сумма не сошлась") : bad.some((x) => x.k === "card") ? out("red", NOT + "перевод на чужую карту") : bad.length ? out("red", NOT + "время чека не подходит")
    : of("amount").s === "none" ? out("red", NOT + (v.split && v.split.amount ? "сумма читается по-разному" : "суммы в чеке не видно")) : rep === "old" ? out("yellow", "Сверьте внимательно: этот чек уже присылали", "Он был в прошлом неоплаченном заказе этого клиента. " + CHECK)
    : rep === "blind" ? out("yellow", "Сверьте внимательно: база не ответила", "Не удалось узнать, присылали ли этот чек раньше. " + CHECK)
    : none.length ? out("yellow", "Сумма сходится, но видно не всё", CHECK) : out("green", "Чек сходится", CHECK);
  return { ...r, to, ask: to === "client" ? (v.is_receipt === false ? "not_receipt" : "unclear") : "" };
}

/* ——— что сказать ——— */
const MARK = { ok: "✓", bad: "✗", none: "–" }, LEVEL = { red: "🔴", yellow: "🟡", green: "🟢" };
/* Карточка администратору — одна для бота и мини-приложения. Подпись к фото — до 1024 знаков, поэтому длинные поля укорочены */
export function cardOf(order, v, j, fx = {}, late = "") {
  const usd = order.currency === "USD", local = usd ? approxLocal(order.amount, String(order.country || ""), fx) : "", months = Number(order.months) || 1, credited = v.credited != null && v.credited !== v.amount ? " · зачислено " + receiptAmountText({ amount: v.credited, currency: v.credited_currency }) : "";
  return [LEVEL[j.level] + " <b>" + esc(j.head) + "</b>" + (j.why ? "\n" + esc(j.why) : "") + (late ? "\n" + esc(late) : ""),
    "<b>Платёж на проверку</b>\n" + quote([(order.renew_agency_id ? "Продление" : "Новый кабинет") + ": <b>" + esc(cut(order.ag_name, 60)) + "</b> (" + esc(cut(order.ag_slug, 40)) + ")", (order.no ? "Счёт: № " + esc(order.no) : "Подписка: " + esc(cut(order.tariff_name, 40))) + (months > 1 ? ", " + months + " мес" : ""), "Клиент: " + esc([cut(order.owner_name, 60), cut(order.owner_phone, 24)].filter(Boolean).join(", ") || "—")]),
    "<b>Сумма</b>\n" + quote(["Ждём: <b>" + esc(fmtMoney(order.amount, usd ? "USD" : "UZS")) + "</b>" + (local ? " " + esc(local) : "") + (usd ? " · " + esc(COUNTRIES[countryOf(String(order.country || "XX"))].name) : ""), "В чеке: <b>" + esc(v.amount == null ? "не видно" : receiptAmountText(v)) + "</b>" + esc(credited)]),
    v._error || v.is_receipt === false ? "" : "<b>Проверка чека</b>\n" + quote(j.facts.map((f) => MARK[f.s] + " " + esc(cut(f.t, 90))))].filter(Boolean).join("\n\n");
}
/* Счёт истёк или закрыт новым заказом, а чек пришёл: деньги могли уйти. "" — счёт живой */
export async function lateNote(db, order, now = Date.now()) {
  const end = Date.parse(order.expires_at); if (!(order.status === "expired" || (order.status === "pending" && end < now))) return "";
  const { data } = await db.from("orders").select("ag_slug").eq("currency", order.currency || "UZS").eq("amount", order.amount).in("status", ["pending", "receipt"]).neq("id", order.id).limit(1);
  return "⏱ " + (end < now ? "Счёт истёк " + when(end, zoneOf(order)) + ", чек пришёл позже." : "Клиент уже открыл новый счёт, а чек прислал по прежнему.") + (data && data.length ? " Такую же сумму ждём от " + cut(data[0].ag_slug, 40) + ": сверьте, чьи деньги." : "");
}
/* Клиенту отказали или попросили другой снимок, а он за полчаса ничего не прислал: вдруг деньги ушли */
export const waitCard = (order, v, j, fx = {}) => cardOf(order, v, { ...j, level: "yellow", head: j.to === "used" ? "Чек уже был в другом заказе" : "Чек не принят, нового клиент не прислал", why: "Клиенту ответили полчаса назад. Проверьте, не пришли ли деньги." }, fx);
export const buttonsOf = (id) => [[{ text: "Подтвердить", callback_data: "ok:" + id }, { text: "Отклонить", callback_data: "no:" + id }]];
export const sureButtons = (id) => [[{ text: "Деньги пришли, подтвердить", callback_data: "okk:" + id }], [{ text: "Назад", callback_data: "nob:" + id }]];
/* Почему переспрашиваем. row — последний чек заказа; пусто — подтверждать можно сразу */
export function riskOf(row) {
  const c = row && row.checks; if (!c || c.safe === true) return ""; if (c.safe == null) return c.amount || c.amount_how === "approx" ? "" : "Сумма в чеке не сошлась или не видна. Подтвердить без неё?";   // чеки до этой версии
  return c.why_ask || "Чек не сошёлся. Всё равно подтвердить?";
}
export const askText = (j) => j.safe ? "" : (j.facts.find((x) => x.k === "amount").s === "none" ? "Суммы в чеке не видно. Подтвердить без суммы?" : j.head.replace(/^Не подтверждайте: (.)/, (_, a) => a.toUpperCase()) + ". Всё равно подтвердить?") + " Кабинет откроется сразу.";

/* Отказ с причиной. db — в заказ и выгрузку, text(заказ) — клиенту */
export const REASONS = {
  sum: { btn: "Сумма не та", db: "сумма не та", text: (o) => "Сумма не совпала со счётом: нужно ровно " + fmtMoney(o.amount, o.currency === "USD" ? "USD" : "UZS") + ".\n\nПришлите сюда чек на эту сумму. Если уже перевели другую, напишите в поддержку." },
  fake: { btn: "Это не чек", db: "не чек", text: () => "На картинке не чек о переводе.\n\nПришлите сюда скриншот из приложения банка, где видны сумма, время и номер." },
  money: { btn: "Деньги не пришли", db: "деньги не пришли", text: () => "Деньги на карту не поступили.\n\nПроверьте перевод в приложении банка. Если он прошёл, пришлите чек сюда ещё раз." },
};
export const reasonButtons = (id) => [[{ text: REASONS.sum.btn, callback_data: "nor:" + id + ":sum" }, { text: REASONS.fake.btn, callback_data: "nor:" + id + ":fake" }], [{ text: REASONS.money.btn, callback_data: "nor:" + id + ":money" }, { text: "Без причины", callback_data: "nor:" + id + ":none" }], [{ text: "Назад", callback_data: "nob:" + id }]];
export const rejectText = (order, code) => REASONS[code] ? "<b>Оплата не подтверждена</b>\n" + esc(REASONS[code].text(order)) : "";

/* Клиенту: заголовок и текст. Бот склеивает их разметкой, мини-приложение показывает текст */
const RU = { amount: "сумма", receipt: "номер чека", card: "карта получателя", time: "время платежа" };
export function clientText(order, j) {
  const usd = order.currency === "USD", human = "Если это точно она, отправьте ещё раз: проверим вручную.";
  if (j.to === "used") return ["Квитанция уже использована", "По ней оплачен другой счёт. Приложите квитанцию своего перевода или напишите в поддержку."];
  if (j.to === "again") return ["Квитанция уже на проверке", "Присылать её снова не нужно, ответ придёт в этот чат."];
  if (j.ask === "not_receipt") return ["Это не похоже на квитанцию", "Приложите скриншот перевода из приложения банка, где видны сумма, время и номер. " + human];
  if (j.ask === "unclear") return ["Квитанция видна не полностью", "Не разобрать: " + j.miss.join(" и ") + ". Приложите чёткий скриншот целиком. " + human.replace("точно она", "вся квитанция")];
  if (j.allOk && !j.bad.length) return ["Квитанция принята", usd ? "Данные сходятся. Сверяем поступление в долларах вручную, ответ придёт в этот чат." : "Данные сходятся, сверяем поступление. Ответ придёт в этот чат."];
  return ["Квитанция принята", (j.bad.length ? "Не совпало: " + j.bad.map((k) => RU[k]).join(", ") + ". " : "") + "Проверяем оплату вручную, ответ придёт в этот чат."];
}

/* ——— всё вместе: что уже было с этим чеком, решение и запись. База передаётся снаружи ——— */
export async function weigh(db, order, v, { fx, last4, hash = "", uid = "", source = "bot", fileId = null, now = Date.now() }) {
  const print = printOf(v), T = () => db.from("payment_receipts").select("id,order_id,verdict,receipt_no,raw"), Q = [["receipt_no", v.receipt_no], ["raw->>hash", hash], ["raw->>uid", uid], ["raw->>print", print]].filter(([, x]) => x);
  const got = await Promise.all([db.from("payment_receipts").select("id,order_id,verdict,receipt_no,raw").eq("order_id", order.id).limit(50), ...Q.map(([k, x]) => T().eq(k, x).limit(20))]);
    const mine = got[0].data || [], rows = [...new Map(got.slice(1).flatMap((r) => r.data || []).map((r) => [r.id, r])).values()], ids = [...new Set(rows.map((r) => r.order_id).filter((x) => x && x !== order.id))];
  const O = ids.length ? await db.from("orders").select("id,tg_chat_id,status,confirmed_at").in("id", ids) : { data: [] }; const blind = got.some((r) => r.error) || O.error;                                     // не знаем про повторы — решает человек
  const j = judge(order, v, { fx, last4, now, tries: blind ? 1 : mine.filter((r) => r.verdict === "retry").length, rep: blind ? "blind" : repeat(order, rows, O.data, { hash, uid }) });
  if (j.to === "again") return j;
  const taken = [...rows, ...mine].some((r) => r.receipt_no && r.receipt_no === v.receipt_no), row = { order_id: order.id, receipt_no: j.to === "client" || taken ? null : v.receipt_no ?? null, amount: v.amount ?? null, currency: v.currency ?? null, paid_at: Number.isFinite(paidMs(v.paid_at, zoneOf(order))) ? new Date(paidMs(v.paid_at, zoneOf(order))).toISOString() : null, card_last4: v.card_last4 ?? null, provider: v.provider ?? null, tg_file_id: fileId,
    raw: { ...v, source, hash: hash || null, uid: uid || null, print }, checks: { ...j.checks, amount_how: j.am.how, amount_usd: j.am.usd ?? null, duplicate: j.rep === "used", facts: Object.fromEntries(j.facts.map((f) => [f.k, f.s])), safe: j.safe, why_ask: askText(j) },
    verdict: j.to === "client" ? "retry" : j.to === "used" ? "rejected" : j.allOk && !j.bad.length ? "auto_ok" : "needs_review" };
  const { error } = await db.from("payment_receipts").insert(row); if (error) await db.from("payment_receipts").insert({ ...row, receipt_no: null, paid_at: null });   // номер занял другой чек в ту же секунду или дата не дата
  /* деньги, возможно, уже ушли: пока ждём чёткий снимок, счёт не сгорает */
  if (j.ask === "unclear" && order.status === "pending") await db.from("orders").update({ expires_at: new Date(now + 24 * 3600e3).toISOString() }).eq("id", order.id).eq("status", "pending");
  return j;
}
