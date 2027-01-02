// bank-hook/sms.mjs · разбор SMS банка и проверка секрета. Без обращений к базе — проверяется пробой.

/** Секрет не задан или короткий — закрыто для всех; сравнение не выдаёт время по совпавшему началу. */
export function hookAllowed(secret, got) {
  const a = String(secret || ""), b = String(got || "");
  if (a.length < 16) return false;
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

const IN = /(попол|поступ|зачисл|приход|popoln|postup|zachisl|prihod|kirim|tushum|received)/i;
const OUT = /(спис|расход|покупк|перевод|оплат|возврат|spis|rasx?od|rashod|chiqim|pokupk|perevod|oplat|otpravl|vozvrat|to.?lov|purchase|sent)/i;
const REST = /(баланс|остат|доступн|balans|balance|ostat|dostupn|qoldi)/i;

/**
 * Сумма поступления или null. Разрешительный список: только SMS, где прямо сказано о поступлении и ничего о списании;
 * сумма — первая после этого слова и до остатка на карте. Сомневаемся — null: подтвердит человек.
 */
export function incomeAmount(text) {
  const t = String(text || "").replace(/[\u00a0\u202f]/g, " "), at = t.search(IN);
  if (at < 0 || OUT.test(t)) return null;
  let s = t.slice(at); const r = s.search(REST); if (r >= 0) s = s.slice(0, r);
  s = s.replace(/\b\d{1,4}[./-]\d{1,2}[./-]\d{2,4}\b/g, " | ").replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, " | ").replace(/[*x•]+ ?\d{4}\b/gi, " | ");   // дата, время, хвост карты
  const m = /(\d{1,3}(?:[ .,]\d{3})+|\d{4,})(?:[.,]\d{2})?(?!\d)/.exec(s);
  const n = m ? Number(m[1].replace(/[ .,]/g, "")) : NaN;
  return Number.isFinite(n) && n > 1000 ? n : null;
}

const esc = (x) => String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), sum = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " сум";
/** Поступление без живого заказа. orders — недавние заказы с этой суммой: истёкшие и отклонённые. */
export function strayText(amount, orders, days) {
  const who = (o) => esc(o.ag_name || "—") + " (" + esc(o.ag_slug || "—") + ")" + ([o.owner_name, o.owner_phone].some(Boolean) ? ", " + esc([o.owner_name, o.owner_phone].filter(Boolean).join(", ")) : "");
  if (!orders.length) return "<b>Деньги пришли, заказа нет</b>\n" + sum(amount) + "\n\nНи одного счёта на такую сумму за " + days + " дня. Если это оплата подписки, найдите клиента и подтвердите его заказ.";
  if (orders.length > 1) return "<b>Деньги пришли, а счетов с такой суммой несколько</b>\n" + sum(amount) + "\n" + orders.map((o) => "• " + who(o)).join("\n") + "\n\nУточните у клиентов, кто платил.";
  if (["pending", "receipt"].includes(orders[0].status)) return "<b>Поступила оплата</b>\n" + sum(amount) + "\nСчёт" + (orders[0].no ? " № " + esc(orders[0].no) : "") + ": " + who(orders[0]) + "\n\n" + (orders[0].status === "receipt" ? "Квитанция уже у вас. Если всё сходится, подтвердите заказ." : "Квитанцию клиент ещё не прислал. Если это он, подтвердите заказ.");
  return "<b>Деньги пришли по " + (orders[0].status === "rejected" ? "отклонённому заказу" : "истёкшему счёту") + "</b>\n" + sum(amount) + "\n" + who(orders[0]) + "\n\nЕсли это он, подтвердите заказ.";
}
