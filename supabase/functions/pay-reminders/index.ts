// pay-reminders — раз в день зовёт напоминания о подписке. Сами тексты, кому и когда — в tg-pay (task=sweep) и subscription_sweep().
// Раньше за 3 и за 1 день писали сразу две программы, эта и tg-cron: владелец получал одно и то же дважды.
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, CRON_SECRET = Deno.env.get("CRON_SECRET") || "";
const JSON_H = { "Content-Type": "application/json" };

Deno.serve(async (req) => {
  if (CRON_SECRET && req.headers.get("x-cron-secret") !== CRON_SECRET) return new Response("forbidden", { status: 403, headers: JSON_H });
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/tg-pay?task=sweep`, { method: "POST", headers: { ...JSON_H, "Authorization": `Bearer ${SRK}` }, body: "{}" });
  return new Response(await r.text(), { status: r.status, headers: JSON_H });
});
