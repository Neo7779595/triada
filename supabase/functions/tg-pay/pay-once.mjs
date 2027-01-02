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

/* Связь оборвалась (кода ошибки нет) — спрашиваем ещё раз: эти функции базы переживают повтор. Отказ самой базы — сразу наружу. */
async function call(db, fn, args) {
  for (let i = 1; ; i++) {
    const { data, error } = await db.rpc(fn, args); if (!error) return data;
    if (error.code || i >= 3) throw new Error(error.message || String(error));
    await new Promise((r) => setTimeout(r, 150 * i * i));
  }
}
const msg = (e) => String((e && e.message) || e).slice(0, 300);

/**
 * Новый кабинет ровно один раз.
 * step.create(mark) → id созданного агентства; step.setup(id, resumed) доводит его до рабочего вида.
 * mark — метка «order:<id заказа>» в поле vertical нового агентства (setup её стирает). Ответ потерялся или функция умерла,
 * не записав id, — по метке повтор найдёт СВОЙ кабинет и доделает его. По одному адресу искать нельзя: он может быть чужим.
 * started: false — до создания дело не дошло, клиенту писать не о чем.
 * @returns {Promise<{state: string, error?: string, started?: boolean}>}
 */
export async function createOnce(db, orderId, by, step) {
  let c;
  try { c = await call(db, "order_claim", { p_order: orderId }); } catch (e) { return { state: "error", error: msg(e), started: false }; }
  if (!c || c.state !== "ok") return { state: (c && c.state) || "error" };
  const p = { p_order: orderId, p_token: c.token };
  try {
    let id = c.agency_id || null, resumed = !!id;
    if (!id) {
      const mark = "order:" + orderId;
      id = await findMarked(db, mark); resumed = !!id;
      if (!id) try { id = await step.create(mark); } catch (e) { id = await findMarked(db, mark); if (!id) throw e; resumed = true; }
      if (!id) throw new Error("кабинет не создан");
      if (!(await call(db, "order_link", { ...p, p_agency: id }))) return { state: "busy" };
    }
    await step.setup(id, resumed);
    if (!(await call(db, "order_finish", { ...p, p_by: by }))) return { state: "busy" };   // бронь истекла, доделывает другой
    return { state: "ok" };
  } catch (e) {
    try { await call(db, "order_release", p); } catch (_) { /* бронь снимется сама через 3 минуты */ }
    return { state: "error", error: msg(e), started: true };
  }
}
async function findMarked(db, mark) {
  const { data, error } = await db.from("agencies").select("id").eq("vertical", mark).limit(1).maybeSingle();
  if (error) throw new Error(error.message);                                     // не знаем, создан ли кабинет, — второй не создаём
  return data?.id ?? null;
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

/** Чек пришёл: 'ok' — заказ на проверке; 'settled' — уже проведён, чек ничего не меняет; 'error' — показать администратору, но сам кабинет не выдавать. */
export async function receiptOnce(db, orderId) {
  try { return (await call(db, "order_receipt", { p_order: orderId })) ? "ok" : "settled"; }
  catch (e) { console.error("order_receipt", orderId, e); return "error"; }
}

/** Поступление из SMS банка под этот заказ. Одно SMS — один заказ: занимаем его условной записью. Старые поступления не годятся. */
export async function takeBankEvent(db, order) {
  if (!Number(order.tail)) return false;      // ровный счёт: такую же сумму ждут и другие, по ней не угадываем — решает квитанция и человек
  const { data } = await db.from("bank_events").select("id,order_id").eq("amount", Number(order.amount)).eq("matched", false).gte("created_at", order.created_at).limit(5);
  for (const e of data ?? []) {
    if (e.order_id && e.order_id !== order.id) continue;
    const { data: got } = await db.from("bank_events").update({ matched: true, order_id: order.id }).eq("id", e.id).eq("matched", false).select("id");
    if (got?.length) return true;
  }
  return false;
}

/** Адрес кабинета могли занять, пока человек платил (двое назвались одинаково). Деньги уже пришли — берём соседний свободный,
    а не отказываем. Новый адрес сначала записываем в заказ: по нему база ищет недоделанный кабинет. make(адрес) → id. */
export async function freeSlug(db, order, make) {
  const base = String(order.ag_slug); let last = null;
  for (let i = 1; i <= 6; i++) {
    const slug = i === 1 ? base : base + "-" + (i < 5 ? i : crypto.randomUUID().slice(0, 4));
    const { data: busy } = await db.from("agencies").select("id").eq("slug", slug).limit(1).maybeSingle();
    if (busy) { last = last || new Error("логин с таким адресом уже занят — проверьте раздел «Агентства»"); continue; }
    if (slug !== order.ag_slug) { const { error } = await db.from("orders").update({ ag_slug: slug }).eq("id", order.id); if (error) throw new Error(error.message); order.ag_slug = slug; }
    try { return await make(slug); } catch (e) { last = e; if (!/уже занят|duplicate key|already exists/i.test(msg(e))) throw e; }
  }
  throw last;
}

/** Ответ provision-agency → id агентства. */
export async function agencyIdFrom(res) {
  const t = await res.text().catch(() => "");
  if (!res.ok) throw new Error(/already (been )?registered/i.test(t) ? "логин с таким адресом уже занят — проверьте раздел «Агентства»" : `HTTP ${res.status} ${t}`.slice(0, 300));
  let id = null; try { id = JSON.parse(t)?.agency?.id ?? null; } catch (_) { /* ниже — понятная ошибка */ }
  if (!id) throw new Error("provision-agency не вернула агентство");
  return id;
}
