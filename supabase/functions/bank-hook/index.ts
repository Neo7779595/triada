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
import { hookAllowed, incomeAmount } from "./sms.mjs";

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

  // Форвардер прислал то же SMS ещё раз — второго поступления не было.
  const raw = text.slice(0, 500);
  const { data: same } = await db.from("bank_events").select("id,matched").eq("raw_text", raw).gte("created_at", new Date(Date.now() - 24 * 3600e3).toISOString()).limit(1).maybeSingle();
  if (same?.matched) return json({ ok: true, repeat: true });

  // SMS приходят по карте в сумах. Заказ с этой суммой мог уже подтвердить человек — тогда деньги его, и только его.
  const { data: order } = await db.from("orders").select("id,status").eq("amount", amount).eq("currency", "UZS")
    .in("status", ["pending", "receipt", "provisioned"]).gte("created_at", new Date(Date.now() - 3 * 24 * 3600e3).toISOString())
    .order("created_at", { ascending: false }).limit(1).maybeSingle();

  // Событие пишем всегда — это история поступлений. Занятым (matched) оно становится, только когда заказ проведён.
  const settled = order?.status === "provisioned";
  let id = same?.id ?? null;
  if (!id) id = (await db.from("bank_events").insert({ amount, raw_text: raw, order_id: order?.id ?? null, matched: settled }).select("id").single()).data?.id ?? null;
  if (!order) return json({ ok: true, matched: false, amount });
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
});
