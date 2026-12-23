// tg-pay/pay-once.mjs · один заказ — одно решение. Общий для бота (tg-pay) и мини-приложения (mini).
// Что с заказом можно сделать, решает база (миграция order_pay_once): она держит строку заказа, поэтому второе
// нажатие, повтор сети, банк и чек вдогонку не проведут одну оплату дважды и не отменят уже выданное.

/** Что ответить, когда заказ уже решён. */
export const STATE_RU = {
  done: "Заказ уже подтверждён — ничего не изменилось",
  used: "Заказ уже проводили раньше — второй раз не проводим",
  busy: "Кабинет по этому заказу создаётся прямо сейчас — подождите минуту",
  already: "Заказ уже отклонён",
  half: "Кабинет по этому заказу уже создан, выдача не закончена — нажмите «Подтвердить», чтобы доделать",
  missing: "Заказ не найден",
  no_agency: "Агентство для продления не найдено",
  renew: "Это продление, а не новый кабинет",
};
/** Состояния, после которых кнопки под заявкой больше не нужны. */
export const isFinal = (s) => s === "ok" || s === "done" || s === "used" || s === "already";

async function call(db, fn, args) {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message || String(error));
  return data;
}
const msg = (e) => String((e && e.message) || e).slice(0, 300);

/**
 * Новый кабинет ровно один раз.
 * step.create() → id созданного агентства; step.setup(id, resumed) → то, что понадобится для сообщения клиенту.
 * Сорвалось после создания — повтор пропустит create и доделает setup.
 * @returns {Promise<{state: string, error?: string, info?: any}>}
 */
export async function createOnce(db, orderId, by, step) {
  let c;
  try { c = await call(db, "order_claim", { p_order: orderId }); } catch (e) { return { state: "error", error: msg(e) }; }
  if (!c || c.state !== "ok") return { state: (c && c.state) || "error" };
  const p = { p_order: orderId, p_token: c.token };
  try {
    let id = c.agency_id || null; const resumed = !!id;
    if (!id) {
      id = await step.create();
      if (!id) throw new Error("кабинет не создан");
      if (!(await call(db, "order_link", { ...p, p_agency: id }))) return { state: "busy" };
    }
    const info = await step.setup(id, resumed);
    if (!(await call(db, "order_finish", { ...p, p_by: by }))) return { state: "busy" };   // бронь истекла, доделывает другой
    return { state: "ok", info };
  } catch (e) {
    try { await call(db, "order_release", p); } catch (_) { /* бронь снимется сама через 3 минуты */ }
    return { state: "error", error: msg(e) };
  }
}

/** Продление: заказ и срок меняются в одной транзакции базы. */
export async function renewOnce(db, orderId, by) {
  try { return (await call(db, "order_renew", { p_order: orderId, p_by: by })) || { state: "error" }; }
  catch (e) { return { state: "error", error: msg(e) }; }
}

/** Отказ. 'ok' — только здесь клиенту пишут, что оплата не подтверждена. */
export async function rejectOnce(db, orderId, reason) {
  try { return (await call(db, "order_reject", { p_order: orderId, p_reason: reason })) || "error"; }
  catch (e) { console.error("order_reject", orderId, e); return "error"; }
}

/** Чек пришёл. false — заказ уже проведён, чек ничего не меняет. Ошибка базы не прячет чек от администратора. */
export async function receiptOnce(db, orderId) {
  try { return !!(await call(db, "order_receipt", { p_order: orderId })); }
  catch (e) { console.error("order_receipt", orderId, e); return true; }
}

/** Ответ provision-agency → id агентства. */
export async function agencyIdFrom(res) {
  const t = await res.text().catch(() => "");
  if (!res.ok) throw new Error(/already (been )?registered/i.test(t) ? "логин с таким адресом уже занят — проверьте раздел «Агентства»" : `HTTP ${res.status} ${t}`.slice(0, 300));
  let id = null; try { id = JSON.parse(t)?.agency?.id ?? null; } catch (_) { /* ниже — понятная ошибка */ }
  if (!id) throw new Error("provision-agency не вернула агентство");
  return id;
}
