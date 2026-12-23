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
import { hookAllowed, amounts, isOutgoing } from "./sms.mjs";

const SECRET = Deno.env.get("BANK_HOOK_SECRET") || "";
const SRK    = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const URL_   = Deno.env.get("SUPABASE_URL")!;

const db = createClient(URL_, SRK);
const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (!hookAllowed(SECRET, req.headers.get("x-hook-secret"))) return new Response("forbidden", { status: 403 });

  let body: { text?: string };
  try { body = await req.json(); } catch { return new Response("bad body", { status: 400 }); }
  const text = String(body.text ?? "");
  if (!text) return new Response("no text", { status: 400 });

  // только поступления — исходящие переводы игнорируем
  if (isOutgoing(text)) return json({ ok: true, skipped: "не поступление" });

  const cands = amounts(text);
  let matched: { order: Record<string, unknown>; amount: number } | null = null;
  for (const a of cands) {
    // SMS приходят по карте в сумах — долларовый заказ с такой же цифрой ими не подтверждаем
    const { data } = await db.from("orders").select("*").eq("amount", a).eq("currency", "UZS")
      .in("status", ["pending", "receipt"]).limit(1).maybeSingle();
    if (data) { matched = { order: data, amount: a }; break; }
  }

  // событие пишем всегда — даже несопоставленное. Это история поступлений.
  await db.from("bank_events").insert({
    amount: matched?.amount ?? cands[0] ?? null,
    raw_text: text.slice(0, 500),
    order_id: matched ? (matched.order.id as string) : null,
    matched: !!matched,
  });
  if (!matched) return json({ ok: true, matched: false, tried: cands });

  // Сумма однозначно указывает на заказ → выдаём доступ. Логика выдачи одна на всю систему — tg-pay.
  const r = await fetch(`${URL_}/functions/v1/tg-pay`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SRK}` },
    body: JSON.stringify({ task: "confirm", order_id: matched.order.id, by: "bank" }),
  });
  const out = await r.json().catch(() => null);
  return json({ ok: !!out?.ok, matched: true, order: matched.order.id, amount: matched.amount });
});
