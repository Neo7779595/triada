// DETROYD SMART · Edge Function: tg-team
// Командная сводка в рабочую Telegram-группу агентства. Текст считает кабинет и
// присылает готовым; функция доставляет его во все группы агентства и пишет в журнал.
// Вход (POST JSON): { agency_id, text, kind? } — text в HTML, kind ∈ test | load | done | summary
// Кто вправе звать — auth.mjs: вошедший сотрудник, который ведёт команду этого агентства.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authorize, bearer, sameStr, overLimit, denyText, TEXT_MAX } from "./auth.mjs";
import { groupBtn, mainApp, teamPlace, withBtn } from "../_shared/open.mjs";

const TG_BOT_TOKEN   = Deno.env.get("TG_BOT_TOKEN")!;
const SB_URL         = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SB_ANON_KEY    = Deno.env.get("SUPABASE_ANON_KEY")!;
const sb = createClient(SB_URL, SB_SERVICE_KEY, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/* Ограничение Telegram: подпись под фото — 1024 знака, обычное сообщение —
   4096. Командная сводка на десяток сотрудников выходит за 1024 регулярно,
   а резать её нельзя: сводка с оборванным на середине списком бесполезна.
   Поэтому длинный текст уходит обычным сообщением, без баннера. */
const TG_CAPTION_LIMIT = 1024;
function tgCall(chatId: any, text: string, banner: string | null, extra: Record<string, unknown> = {}) {
  const fits = !!banner && text.length <= TG_CAPTION_LIMIT;
  return fits
    ? { method: "sendPhoto",   body: { chat_id: chatId, photo: banner, caption: text, parse_mode: "HTML", ...extra } }
    : { method: "sendMessage", body: { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra } };
}
async function tgPost(call: { method: string; body: unknown }): Promise<any> {
  const r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/" + call.method, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(call.body),
  });
  return await r.json();
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const J = (b: any, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

  let body: any;
  try { body = await req.json(); } catch { return J({ ok: false, error: "bad json" }, 400); }
  const { agency_id, kind = "summary" } = body || {};
  const text = typeof body?.text === "string" ? body.text : "";
  if (!agency_id || !text.trim()) return J({ ok: false, error: "agency_id и text обязательны" }, 400);
  if (text.length > TEXT_MAX) return J({ ok: false, error: "сообщение длиннее, чем принимает Telegram" }, 400);

  /* Кто зовёт: служба по ключу service_role или человек по своему токену входа. */
  const token = bearer(req.headers.get("authorization"));
  let caller: any = null, leads = false;
  if (token && sameStr(token, SB_SERVICE_KEY)) caller = { kind: "service" };
  else if (token) {
    try {
      const { data: u } = await sb.auth.getUser(token);
      if (u?.user?.id) {
        const { data: cp } = await sb.from("profiles").select("id,role,agency_id,archived_at").eq("id", u.user.id).maybeSingle();
        if (cp) {
          caller = { kind: "user", ...cp };
          const asUser = createClient(SB_URL, SB_ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: "Bearer " + token } } });
          leads = (await asUser.rpc("can_edit", { mod: "team" })).data === true;
        }
      }
    } catch (_) { caller = null; }
  }
  const az = authorize(caller, agency_id, kind, leads);
  if (!az.ok) return J({ ok: false, error: denyText(az.why) }, az.why === "unauthorized" ? 401 : az.why === "forbidden" ? 403 : 400);
  if (caller.kind === "user") {
    const { count, error } = await sb.from("telegram_outbox").select("id", { count: "exact", head: true })
      .eq("agency_id", agency_id).like("event_type", "team:%").eq("payload->>sent_by", String(caller.id))
      .gte("created_at", new Date(Date.now() - 3600e3).toISOString());
    if (overLimit(count, error)) return J({ ok: false, error: denyText("too many") }, 429);
  }

  // все рабочие группы агентства
  const { data: groups } = await sb.from("telegram_team_groups").select("chat_id,title").eq("agency_id", agency_id);
  if (!groups || !groups.length) return J({ ok: false, skipped: "нет привязанных рабочих групп" });

  // баннер агентства (если задан) — прикрепляем к сводке
  const { data: ag } = await sb.from("agencies").select("tg_banner_url").eq("id", agency_id).maybeSingle();
  const banner: string | null = ag?.tg_banner_url || null;

  const bot = await mainApp(() => fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/getMe").then((r) => r.json()));
  const extra = { reply_markup: withBtn(null, groupBtn(teamPlace(kind), bot)) };
  let sent = 0, failed = 0; let lastErr: string | null = null;
  for (const g of groups) {
    let ok = false, errText: string | null = null;
    try {
      const call = tgCall(g.chat_id, text, banner, extra);
      let jr = await tgPost(call);
      /* Баннер не ушёл (битая ссылка, недоступный файл) — сводка обязана
         дойти всё равно: оформление не повод терять содержание. */
      if (!jr.ok && call.method === "sendPhoto") jr = await tgPost(tgCall(g.chat_id, text, null, extra));
      ok = !!jr.ok;
      if (!ok) errText = jr.description || "telegram error";
    } catch (_e) { errText = "network error"; }          // сам текст ошибки наружу не отдаём: в нём адрес запроса
    if (ok) sent++; else { failed++; lastErr = errText; }
    await sb.from("telegram_outbox").insert({
      project_id: null, agency_id, chat_id: g.chat_id,
      event_type: "team:" + kind, payload: { kind, sent_by: caller.kind === "user" ? caller.id : "service" },
      status: ok ? "sent" : "failed", attempts: 1, last_error: errText,
      sent_at: ok ? new Date().toISOString() : null,
    });
  }
  return J({ ok: sent > 0, sent, failed, error: failed && !sent ? lastErr : undefined });
});
