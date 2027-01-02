// tg-pay/words.mjs · всё, что бот говорит клиенту о подписке, и кнопки под этим.
// Тексты утверждены владельцем 02.01.2027: спокойный деловой тон — кто мы, за что счёт, что будет дальше, куда обратиться.
// Модуль чистый: данные дают снаружи, проверяет tests/probe_onebot.js.
import { fmtMoney, plainAmount, payCard, approxLocal, countryOf, COUNTRIES } from "./money.mjs";

export const SUPPORT = "https://t.me/detroyd_system", TERMS = "https://detroyd.com/terms/", DEMO = "https://detroyd.com/?demo";
export const INVOICE_DAYS = 3;
const e = (x) => String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const q = (...rows) => "<blockquote>" + rows.filter(Boolean).join("\n") + "</blockquote>";
const MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
/** «2 января 2027»: день из базы («2027-01-02») как есть, момент времени — по Ташкенту */
export function dayRu(d) {
  const s = String(d ?? ""), k = /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : Number.isFinite(Date.parse(s)) ? new Date(Date.parse(s) + 5 * 3600e3).toISOString().slice(0, 10) : "";
  return k ? Number(k.slice(8)) + " " + MON[Number(k.slice(5, 7)) - 1] + " " + k.slice(0, 4) : "";
}
export const shortDay = (d) => dayRu(d).replace(/ \d{4}$/, "");
/** плюс дни к дате «2027-02-01» */
export const addDays = (d, n) => new Date(Date.parse(String(d).slice(0, 10) + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const todayTk = (now = Date.now()) => new Date(now + 5 * 3600e3).toISOString().slice(0, 10);
const days = (n) => { const a = Math.abs(n) % 100, b = a % 10; return n + " " + (b === 1 && a !== 11 ? "день" : b > 1 && b < 5 && (a < 12 || a > 14) ? "дня" : "дней"); };
export const daysLeft = (until, now = Date.now()) => Math.round((Date.parse(String(until).slice(0, 10)) - Date.parse(todayTk(now))) / 864e5);
const url = (text, u) => ({ text, url: u }), cb = (text, d) => ({ text, callback_data: d }), copy = (text, v) => ({ text, copy_text: { text: String(v) } });
const SUP = url("Поддержка", SUPPORT), first = (n) => String(n ?? "").trim().split(/\s+/)[0] || "";

/* ——— открыть агентство ——— */
export const hello = (usd) => ({ text: "<b>Здравствуйте!</b>\nЭто DETROYD SMART, платформа для управления агентством." + q("Подписка: " + usd + " $ в месяц", "Проекты и сотрудники: без ограничений") + "Чтобы открыть кабинет, напишите название вашего агентства.",
  rows: [[url("Посмотреть демо", DEMO), url("Условия", TERMS)]] });
export const askName = "<b>Напишите название агентства</b>\nОт двух символов. Его увидят ваша команда и клиенты.";
export const askContact = (name) => "Спасибо. Оформляем кабинет для <b>" + e(name) + "</b>.\n\nОтправьте контакт владельца: на него оформим доступ. Номер нужен только для входа и связи по вашему кабинету.";
export const CONTACT_BTN = "Отправить мой контакт";
export const foreignContact = "<b>Нужен ваш контакт</b>\nДоступ оформляется на того, кто пишет в этот чат. Нажмите кнопку «" + CONTACT_BTN + "» внизу.";

/* ——— счёт ——— */
/** order — строка заказа, S — настройки с реквизитами, o: { usd — цена в долларах, fx, until — до какого числа оплачено сейчас (продление), canSwitch } */
export function bill(order, S, { usd = 30, fx = {}, until = "", canSwitch = false, now = Date.now() } = {}) {
  const ccy = order.currency === "USD" ? "USD" : "UZS", pc = payCard(S, ccy) || { card: "карта не настроена", holder: "" }, cc = countryOf(order.country || (ccy === "USD" ? "XX" : "UZ"));
  const near = ccy === "USD" ? approxLocal(order.amount, cc, fx) : "", live = until && daysLeft(until, now) > 0 ? String(until).slice(0, 10) : todayTk(now), m = Math.max(1, Number(order.months) || 1);
  const term = order.renew_agency_id ? "Период: с " + shortDay(live) + " до <b>" + dayRu(addDays(live, 30 * m)) + "</b>" : "Период: " + 30 * m + " дней со дня подключения";
  const sum = fmtMoney(order.amount, ccy), text = "<b>Счёт № " + e(order.no) + " от " + dayRu(order.created_at || now) + "</b>"
    + q("Подписка DETROYD SMART, " + m + " " + (m === 1 ? "месяц" : m < 5 ? "месяца" : "месяцев"), "Агентство: " + e(order.ag_name), term, "Итого: <b>" + e(sum) + "</b>" + (ccy === "USD" ? (near ? " (" + e(near) + ")" : "") : " (" + usd * m + " $ по курсу ЦБ)"))
    + "Реквизиты для оплаты" + q("Карта" + (ccy === "USD" ? " Visa" : "") + ": <code>" + e(pc.card) + "</code>", pc.holder ? "Получатель: " + e(pc.holder) : "")
    + (ccy === "USD" && COUNTRIES[cc].how ? e(COUNTRIES[cc].how) + "\n\n" : "")
    + "После оплаты приложите квитанцию в этот чат. Счёт действителен " + days(INVOICE_DAYS) + ".";
  return { text, rows: [[copy("Скопировать сумму", plainAmount(order.amount, ccy).replace(/\.00$/, "")), copy("Скопировать карту", String(pc.card).replace(/\s+/g, ""))],
    ...(canSwitch ? [[ccy === "USD" ? cb("Оплата картой Узбекистана", "ccy:UZS") : cb("Оплата из другой страны", "ccy:USD")]] : []), [url("Условия", TERMS), SUP]] };
}
export const noBill = "<b>Счёт не сформирован</b>\nПовторите через минуту. Если не получится, напишите нам.";
export const SUPPORT_ROWS = [[SUP]];

/* ——— квитанция ——— */
export const reading = "Проверяем квитанцию…";
export const received = (order) => "<b>Квитанция принята</b>" + q("Счёт № " + e(order.no), e(fmtMoney(order.amount, order.currency === "USD" ? "USD" : "UZS")))
  + "Проверяем поступление оплаты. " + (order.renew_agency_id ? "Кабинет продолжает работать как обычно." : "Данные для входа придут в этот чат, больше ничего делать не нужно.");
export const noOrder = "<b>Открытого счёта нет</b>\nЧтобы получить счёт, нажмите /start.";
export const already = "<b>Этот счёт уже оплачен</b>\nНичего присылать не нужно.";

/* ——— готово ——— */
export const opened = (order, { host, login, pass, until, asked = "" }) => "<b>Оплата подтверждена</b>\n" + (first(order.owner_name) ? e(first(order.owner_name)) + ", добро" : "Добро") + " пожаловать в DETROYD SMART. Кабинет агентства " + e(order.ag_name) + " открыт."
  + q("Адрес: " + e(host), "Логин: <code>" + e(login) + "</code>", "Пароль: <code>" + e(pass) + "</code>", "Подписка до " + dayRu(until)) + (asked ? "Логин " + e(asked) + " занят, подобрали ближайший свободный.\n\n" : "") + "Логин и пароль копируются нажатием. Рекомендуем сменить пароль после первого входа.";
export const renewed = (name, until) => "<b>Подписка продлена</b>\nБлагодарим, что работаете с нами." + q(e(name), "Действует до <b>" + dayRu(until) + "</b>") + "Квитанция сохранена в разделе «Подписка».";
export const delayed = "<b>Оплата подтверждена, кабинет ещё создаётся</b>\nЗадержка на нашей стороне, оплата зафиксирована. Данные для входа придут в этот чат.";

/* ——— меню и напоминания ——— */
export const MORE = [cb("Открыть ещё одно агентство", "reg:new")];
export function menu(ag, name = "", now = Date.now()) {
  const d = ag.paid_until ? daysLeft(ag.paid_until, now) : null;
  return { text: (name ? "<b>С возвращением, " + e(first(name)) + "!</b>" : "<b>" + e(ag.name) + "</b>") + q(name ? e(ag.name) : "", ag.paid_until ? (d < 0 ? "Подписка закончилась " : "Подписка до ") + dayRu(ag.paid_until) : "", d != null && d >= 0 ? (d === 0 ? "Последний день" : "Осталось " + days(d)) : ""),
    rows: [[cb("Продлить подписку", "bill:renew")], [cb("Данные для входа", "acc:me"), SUP]] };
}
/** d — дней до конца (минус — прошло). null — этот день без сообщения */
export function remind(ag, d, name = "") {
  const who = first(name) ? e(first(name)) + ", " : "", day = shortDay(ag.paid_until), R = [[cb("Продлить подписку", "bill:renew")], [SUP]], cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  if (d > 0) return { text: "<b>Подписка заканчивается " + day + "</b>\n" + cap(who + (d === 1 ? "завтра последний день" : "осталось " + days(d)) + ".") + " Продлите заранее, чтобы работа команды " + e(ag.name) + " не прерывалась.", rows: R };
  if (d === 0) return { text: "<b>Сегодня последний день подписки</b>\n" + cap(who + "продлите подписку") + ", чтобы работа команды " + e(ag.name) + " не прерывалась. Ещё три дня кабинет будет работать как обычно.", rows: R };
  if (d >= -3) return { text: "<b>Подписка закончилась " + day + "</b>\nКабинет " + e(ag.name) + " работает до " + shortDay(addDays(ag.paid_until, 3)) + ", затем откроется только для просмотра. Все данные сохраняются.", rows: [[cb("Получить счёт", "bill:renew")], [SUP]] };
  return { text: "<b>Подписка закончилась " + day + "</b>\nКабинет открыт для просмотра, все данные " + e(ag.name) + " сохранены. Полный доступ вернётся сразу после подтверждения оплаты.", rows: [[cb("Получить счёт", "bill:renew")], [SUP]] };
}
export const expired = (order) => ({ text: "<b>Срок счёта № " + e(order.no) + " истёк</b>\nЕсли вы уже оплатили, приложите квитанцию, мы её учтём. Если нет, подготовим новый счёт.", rows: [[cb("Новый счёт", order.renew_agency_id ? "bill:renew" : "bill:again")], [SUP]] });
/* страна по номеру: +998 — Узбекистан, +77/+76 — Казахстан, +996, +992; остальные платят как «другая страна» */
export function countryByPhone(phone) { const d = String(phone ?? "").replace(/\D/g, ""); return /^998/.test(d) ? "UZ" : /^996/.test(d) ? "KG" : /^992/.test(d) ? "TJ" : /^7[67]/.test(d) ? "KZ" : d ? "XX" : "UZ"; }
