// pay-reminders — daily sweep: шлёт TG-напоминания владельцам агентств
// с приближающимся или истёкшим paid_until. Дедуп через payment_reminders
// (unique index: agency_id + paid_until + threshold), чтобы не спамить.
//
// Триггерится pg_cron'ом раз в сутки. Секрет x-cron-secret опционален —
// если CRON_SECRET env задан, требуем совпадение заголовка.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BOT = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const CRON_SECRET = Deno.env.get("CRON_SECRET") || "";
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

// Русские правила плюрализации
function _pl(n: number, one: string, few: string, many: string): string {
  const m10 = Math.abs(n) % 10, m100 = Math.abs(n) % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

async function settings(): Promise<Record<string, any>> {
  try {
    const { data } = await db.from("platform_settings").select("data").eq("id", 1).maybeSingle();
    return (data?.data ?? {}) as Record<string, any>;
  } catch { return {}; }
}

async function sendTG(chat_id: number, text: string, webAppUrl: string) {
  const body = {
    chat_id, text, parse_mode: "HTML",
    reply_markup: { inline_keyboard: [[{ text: "Открыть приложение", web_app: { url: webAppUrl } }]] },
  };
  return await fetch(`https://api.telegram.org/bot${BOT}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function msgFor(r: Record<string, any>): string | null {
  const d = Number(r.days);
  if (r.kind === "soon") {
    if (d === 7) return `<b>Подписка истекает через ${d} ${_pl(d, "день", "дня", "дней")}</b>\n\nПродлите доступ командой /start.`;
    if (d === 3) return `<b>Подписка истекает через ${d} ${_pl(d, "день", "дня", "дней")}</b>\nПосле этого кабинет перейдёт в режим только чтения.\n\nПродлите доступ командой /start.`;
    if (d === 1) return `<b>Подписка истекает завтра</b>\nДальше три дня на продление, потом режим только чтения.\n\nПродлите доступ командой /start.`;
    return `<b>Подписка истекает через ${d} ${_pl(d, "день", "дня", "дней")}</b>\n\nПродлите доступ командой /start.`;
  }
  if (r.kind === "today") {
    return `<b>Подписка истекает сегодня</b>\nДальше три дня на продление, потом режим только чтения.\n\nПродлите доступ командой /start.`;
  }
  if (r.kind === "grace") {
    const abs = Math.abs(d);
    return `<b>Подписка истекла ${abs} ${_pl(abs, "день", "дня", "дней")} назад</b>\nКабинет уже в режиме только чтения, данные сохранены.\n\nПродлите доступ командой /start.`;
  }
  return null;
}

const JSON_H = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: JSON_H });

  // Опциональная защита от постороннего вызова
  if (CRON_SECRET && req.headers.get("x-cron-secret") !== CRON_SECRET) {
    return new Response("forbidden", { status: 403, headers: JSON_H });
  }

  // dry-run: только показать кого бы уведомили, без записи и отправки
  const url = new URL(req.url);
  const dryRun = url.searchParams.get("dry") === "1";

  const { data, error } = await db.rpc("subscription_sweep", { p_grace: 3 });
  if (error) {
    return new Response(JSON.stringify({ ok: false, error: String(error.message ?? error) }),
      { status: 500, headers: JSON_H });
  }

  const S = await settings();
  const webAppUrl = String(S.pay_host || S.mini_app_url || "https://detroyd.com");

  const rows = (data ?? []) as Record<string, any>[];
  const preview: any[] = [];
  let sent = 0, skipped = 0, errored = 0;

  for (const r of rows) {
    if (!r.chat_id || !r.threshold || !r.paid_until || !r.agency_id) continue;

    if (dryRun) {
      preview.push({ agency_id: r.agency_id, chat_id: r.chat_id, kind: r.kind, days: r.days, threshold: r.threshold, paid_until: r.paid_until, msg: msgFor(r) });
      continue;
    }

    // Дедуп: пытаемся застолбить (agency,paid_until,threshold) — если уже отправляли, upsert вернёт [].
    const { data: ins, error: insErr } = await db
      .from("payment_reminders")
      .upsert(
        { agency_id: r.agency_id, paid_until: r.paid_until, threshold: r.threshold, sent_at: new Date().toISOString() },
        { onConflict: "agency_id,paid_until,threshold", ignoreDuplicates: true },
      )
      .select();
    if (insErr) { errored++; console.error("dedup upsert", r.agency_id, r.threshold, insErr); continue; }
    if (!ins?.length) { skipped++; continue; }

    const msg = msgFor(r);
    if (!msg) { skipped++; continue; }

    try {
      const resp = await sendTG(Number(r.chat_id), msg, webAppUrl);
      if (!resp.ok) throw new Error(`TG ${resp.status} ${await resp.text().catch(() => "")}`);
      sent++;
    } catch (e) {
      errored++;
      console.error("send", r.agency_id, r.threshold, e);
      // откатим бронь — ретрайнем завтра
      try { await db.from("payment_reminders").delete().eq("agency_id", r.agency_id).eq("paid_until", r.paid_until).eq("threshold", r.threshold); } catch (_) {}
    }
  }

  const body = { ok: true, total: rows.length, sent, skipped, errored, dry: dryRun, preview: dryRun ? preview : undefined };
  return new Response(JSON.stringify(body, null, 2), { headers: JSON_H });
});

