// Вид сообщений бота — один на всех отправителей. Заголовок раздела жирным, под ним блок-цитата, одна мысль — одна строка.
// Сводкам и тревогам — цветная точка (что горит), карточкам задач и сообщениям клиенту — строгий знак ◆.
// Длинный список сворачиваем: Telegram показывает первые строки и раскрывает по нажатию. Суммы — всегда целиком.
export const DOT = { red: "🔴", yellow: "🟡", green: "🟢", gray: "⚪" };
export const FOLD = 5;
export const quote = (rows, fold = rows.length > FOLD) => "<blockquote" + (fold ? " expandable" : "") + ">" + rows.join("\n") + "</blockquote>";
export const title = (mark, text) => (mark ? mark + " " : "") + "<b>" + text + "</b>";
/* раздел: пустые строки данных выпадают, без данных раздела нет */
export function section(mark, text, rows, fold) {
  const r = (rows || []).filter((x) => x || x === "");
  return r.some(Boolean) ? title(mark, text) + "\n" + quote(r, fold) : "";
}
export const card = (...parts) => parts.flat().filter(Boolean).join("\n\n");
/* люди или группы в одном блоке — через пустую строку */
export const spaced = (groups) => groups.filter((g) => g && g.length).flatMap((g, i) => (i ? [""] : []).concat(g));
