// tg-pay/orders.mjs · заказ с уникальной суммой — общий для бота (tg-pay) и мини-приложения (mini).
// Одна сумма не может ждать оплаты дважды (индекс orders_active_amount_uniq): если два счёта в одну
// секунду получили одну сумму, второй берёт новую — до пятнадцати попыток (в долларах на цену всего 99 сумм: при ста счетах сразу трёх не хватало). Прежний неоплаченный счёт того же
// человека закрывается. База передаётся параметром.
/**
 * @param {any} db клиент Supabase с ключом службы
 * @param {Record<string, unknown>} row поля заказа без суммы
 * @param {number} base цена тарифа без «хвоста»
 * @param {string} ccy "UZS" | "USD"
 * @returns {Promise<{order: any, error: any, noAmount?: boolean, full?: boolean}>} full — все суммы этой цены заняты
 */
export async function insertOrderUnique(db, row, base, ccy) {
  // у одного человека — один неоплаченный счёт: прежний закрываем, чтобы серией заказов нельзя было
  // занять все свободные «хвосты» суммы (в долларах их всего 99 на цену)
  if (row.tg_user_id != null) {
    await db.from("orders").update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("tg_user_id", row.tg_user_id).eq("status", "pending");
  }
  let last = null;
  for (let i = 0; i < 15; i++) {
    if (i) await new Promise((r) => setTimeout(r, 10 + Math.random() * 40));
    const { data: amt, error: amtErr } = await db.rpc("next_pay_amount_ccy", { p_base: base, p_currency: ccy });
    if (amtErr && i < 3 && !/нет свободных сумм|BILLING_/.test(String(amtErr.message))) { last = amtErr; continue; }   // база моргнула
    if (amtErr || !amt?.[0]) return { order: null, error: amtErr ?? "no amount", noAmount: true, full: /нет свободных сумм/.test(String(amtErr?.message)) };
    const { amount, tail } = amt[0];
    const { data: order, error } = await db.from("orders").insert({ ...row, base_amount: base, amount, tail, currency: ccy }).select().single();
    if (!error && order) return { order, error: null };
    last = error;
    if (String(error?.code) !== "23505") break;
  }
  return { order: null, error: last };
}
