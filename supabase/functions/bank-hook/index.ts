// ═══════════════════════════════════════════════════════════════════════════
// DETROYD · Edge Function `bank-hook`  (необязательная)
//
// Превращает полуавтомат в автомат: старый Android с SMS-форвардером шлёт сюда SMS банка о поступлении.
// Функция находит заказ с ТОЧНО такой суммой (хвост суммы = номер заказа) и подтверждает оплату через tg-pay.
// Без неё всё работает — платежи подтверждает администратор кнопкой.
//
// Деплой: verify_jwt — нет. Секрет BANK_HOOK_SECRET (форвардер шлёт его в заголовке x-hook-secret) ОБЯЗАТЕЛЕН:
// без него любой прислал бы «SMS» с суммой своего заказа и получил кабинет бесплатно. Нет секрета — закрыто для всех.
//
// Запрос: POST { "text": "Popolnenie: 1 900 137 sum. Karta *1234. Balans: ..." }
// ═══════════════════════════════════════════════════════════════════════════

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { hookAllowed, incomeAmount, strayText } from "./sms.mjs";
import { must, later } from "../tg-pay/queue.mjs";
import { buttonsOf } from "../tg-pay/receipt.mjs";

const SECRET = Deno.env.get("BANK_HOOK_SECRET") || "";
const SRK    = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const URL_   = Deno.env.get("SUPABASE_URL")!;

const db = createClient(URL_, SRK);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (!hookAllowed(SECRET, req.headers.get("x-hook-secret"))) return new Response("forbidden", { status: 403 });

  let body: { text?: string };
  try { body = await req.json(); } catch { return new Response("bad body", { status: 400 }); }
  const text = String(body.text ?? "");
  if (!text) return new Response("no text", { status: 400 });

  const amount = incomeAmount(text);                                   // только явное поступление; списания и остаток — мимо
  if (!amount) return json({ ok: true, skipped: "не поступление" });

  try { return await income(text, amount); }
  catch (e) { console.error("bank-hook", e); return json({ ok: false, error: "сбой, повторите" }, 503); }   // форвардер пришлёт ещё раз — поступление не теряем
});

const DAYS = 3;
async function income(text: string, amount: number) {
  // Форвардер прислал то же SMS ещё раз — второго поступления не было.
  const raw = text.slice(0, 500);
  const same = await must(() => db.from("bank_events").select("id,matched").eq("raw_text", raw).gte("created_at", new Date(Date.now() - 24 * 3600e3).toISOString()).limit(1).maybeSingle()) as Record<string, any> | null;
  if (same?.matched) return json({ ok: true, repeat: true });

  // SMS приходят по карте в сумах. Заказ с этой суммой мог уже подтвердить человек — тогда деньги его, и только его.
  const all = await must(() => db.from("orders").select("id,status,tail,no,ag_name,ag_slug,owner_name,owner_phone").eq("amount", amount).eq("currency", "UZS")
    .gte("created_at", new Date(Date.now() - DAYS * 24 * 3600e3).toISOString()).order("created_at", { ascending: false }).limit(5)) as Record<string, any>[];
  // Счета ровные, одну сумму ждут от разных людей: сама по себе она заказ не называет — поступление видит администратор, решает он.
  // По сумме проводятся только старые счета с «хвостом».
  const order = all.find((o) => Number(o.tail) > 0 && ["pending", "receipt", "provisioned"].includes(o.status)) ?? null;

  // Событие пишем всегда — это история поступлений. Занятым (matched) оно становится, только когда заказ проведён.
  const settled = order?.status === "provisioned";
  let id = same?.id ?? null;
  if (!id) id = (await must(() => db.from("bank_events").insert({ amount, raw_text: raw, order_id: order?.id ?? (all.length === 1 ? all[0].id : null), matched: settled }).select("id").single(), 1) as Record<string, any>).id;
  if (!order) {
    const open = all.filter((o) => o.status !== "provisioned");
    if (!open.length && all.length) return json({ ok: true, matched: false, amount });      // заказ уже подтвердил человек — второй раз не беспокоим
    // Деньги пришли, а живого заказа нет: счёт истёк, отклонён, перевели другую сумму. Раньше об этом не знал никто — теперь решает администратор.
    const { error } = await db.rpc("pay_note", { p_key: "bank:" + id, p_chat: null, p_order: open.length === 1 ? open[0].id : null,
      p_payload: { text: strayText(amount, open, DAYS), ...(open.length === 1 ? { markup: { inline_keyboard: buttonsOf(open[0].id) } } : {}) } });
    if (error && error.code !== "PGRST202") throw new Error(error.message);                              // не записалось — форвардер повторит SMS
    await later(async () => { await fetch(`${URL_}/functions/v1/tg-pay?task=drain`, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SRK}` }, body: "{}" }); });
    return json({ ok: true, matched: false, amount });
  }
  if (settled) return json({ ok: true, matched: true, order: order.id, amount });

  // Сумма однозначно указывает на заказ → выдаём доступ. Логика выдачи одна на всю систему — tg-pay.
  const r = await fetch(`${URL_}/functions/v1/tg-pay`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SRK}` },
    body: JSON.stringify({ task: "confirm", order_id: order.id, by: "bank" }),
  });
  const out = await r.json().catch(() => null);
  if (!out?.ok) return json({ ok: false, order: order.id, error: out?.error ?? "не проведён" }, 502);   // форвардер повторит, событие остаётся свободным для этого заказа
  if (id) await db.from("bank_events").update({ matched: true }).eq("id", id);
  return json({ ok: true, matched: true, order: order.id, amount });
}
