// «Напомнить клиенту»: один и тот же текст — в примере, который бот показывает руководителю (tg-webhook/remind.mjs),
// и в сообщении клиенту (tg-send). Что показали, то и ушло.
import { card, quote, title } from "./fmt.mjs";
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]));
/* день по Ташкенту: «26 декабря» */
export function dayTk(iso) { const d = new Date(Date.parse(String(iso || "")) + 5 * 3600e3); return isNaN(d) ? "" : d.getUTCDate() + " " + MM[d.getUTCMonth()]; }
export function remindText(d) {
  const day = dayTk(d && d.sent_at), what = esc(String((d && d.title) || "Материал").slice(0, 160));
  return card(title("◆", "Ждём вашего ответа") + "\n" + quote(["<b>" + what + "</b>", d && d.project && "Проект: " + esc(d.project), day && "Отправили вам " + day].filter(Boolean), false),
    "Посмотрите, пожалуйста: можно согласовать или написать, что поправить.");
}
