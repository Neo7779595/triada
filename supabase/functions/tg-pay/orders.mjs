// tg-pay/orders.mjs · новый счёт — общий для бота (tg-pay) и мини-приложения (mini).
// Сумма ровная (next_pay_amount_ccy отдаёт саму цену): одинаковые счета разных людей друг другу не мешают, платёж узнаём
// по квитанции. Прежний неоплаченный счёт того же человека закрывается. База передаётся параметром.
/**
 * @param {any} db клиент Supabase с ключом службы
 * @param {Record<string, unknown>} row поля заказа без суммы
 * @param {number} base цена подписки
 * @param {string} ccy "UZS" | "USD"
 * @returns {Promise<{order: any, error: any, noAmount?: boolean}>}
 */
export async function insertOrderUnique(db, row, base, ccy) {
  if (row.tg_user_id != null) {
    await db.from("orders").update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("tg_user_id", row.tg_user_id).eq("status", "pending");
  }
  let last = null;
  for (let i = 0; i < 4; i++) {
    if (i) await new Promise((r) => setTimeout(r, 60 * i));
    const { data: amt, error: amtErr } = await db.rpc("next_pay_amount_ccy", { p_base: base, p_currency: ccy });
    if (amtErr && i < 3 && !/BILLING_/.test(String(amtErr.message))) { last = amtErr; continue; }   // база моргнула
    if (amtErr || !amt?.[0]) return { order: null, error: amtErr ?? "no amount", noAmount: true };
    const { amount, tail } = amt[0];
    const { data: order, error } = await db.from("orders").insert({ ...row, base_amount: base, amount, tail, currency: ccy }).select().single();
    if (!error && order) return { order, error: null };
    last = error;
    if (error?.code) break;                                   // база отказала по правилу — повтор не поможет
  }
  return { order: null, error: last };
}
