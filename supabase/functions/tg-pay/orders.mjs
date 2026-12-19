// tg-pay/orders.mjs · заказ с уникальной суммой — общий для бота (tg-pay) и мини-приложения (mini).
// Одна сумма не может ждать оплаты дважды (индекс orders_active_amount_uniq): если два счёта в одну
// секунду получили одну сумму, второй берёт новую — до трёх попыток. Прежний неоплаченный счёт того же
// человека закрывается. База передаётся параметром.
/**
 * @param {any} db клиент Supabase с ключом службы
 * @param {Record<string, unknown>} row поля заказа без суммы
 * @param {number} base цена тарифа без «хвоста»
 * @param {string} ccy "UZS" | "USD"
 * @returns {Promise<{order: any, error: any, noAmount?: boolean}>}
 */
export async function insertOrderUnique(db, row, base, ccy) {
  // у одного человека — один неоплаченный счёт: прежний закрываем, чтобы серией заказов нельзя было
  // занять все свободные «хвосты» суммы (в долларах их всего 99 на цену)
  if (row.tg_user_id != null) {
    await db.from("orders").update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("tg_user_id", row.tg_user_id).eq("status", "pending");
  }
  let last = null;
  for (let i = 0; i < 3; i++) {
    const { data: amt, error: amtErr } = await db.rpc("next_pay_amount_ccy", { p_base: base, p_currency: ccy });
    if (amtErr || !amt?.[0]) return { order: null, error: amtErr ?? "no amount", noAmount: true };
    const { amount, tail } = amt[0];
    const { data: order, error } = await db.from("orders").insert({ ...row, base_amount: base, amount, tail, currency: ccy }).select().single();
    if (!error && order) return { order, error: null };
    last = error;
    if (String(error?.code) !== "23505") break;
  }
  return { order: null, error: last };
}
