import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

/* Загрузка мини-приложения (app/mini.html) — его открывают все пользователи бота,
   поэтому ключ только из секретов функций (PUBLISH_KEY), не короче 24 знаков.
   Раньше ключ был вписан прямо в код. Нет секрета — загрузка выключена. */
const PUBLISH_KEY = Deno.env.get("PUBLISH_KEY") || "";
function keyOk(given: string | null): boolean {
  if (!PUBLISH_KEY || PUBLISH_KEY.length < 24 || !given || given.length !== PUBLISH_KEY.length) return false;
  let d = 0; for (let i = 0; i < given.length; i++) d |= given.charCodeAt(i) ^ PUBLISH_KEY.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type" }});
  }
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  const url = new URL(req.url);
  if (!keyOk(url.searchParams.get("key"))) return new Response("forbidden", { status: 403, headers: { "Access-Control-Allow-Origin": "*" } });
  const len = Number(req.headers.get("content-length") || 0);
  if (len > 5_000_000) return new Response("too large", { status: 413, headers: { "Access-Control-Allow-Origin": "*" } });
  const html = await req.text();
  if (html.length > 5_000_000) return new Response("too large", { status: 413, headers: { "Access-Control-Allow-Origin": "*" } });
  if (!html || html.length < 500) return new Response("too small: " + html.length, { status: 400, headers: { "Access-Control-Allow-Origin": "*" } });
  const { error } = await db.storage.from("app").upload("mini.html", new TextEncoder().encode(html), { contentType: "text/html; charset=utf-8", upsert: true, cacheControl: "60" });
  if (error) return new Response("ERR: " + error.message, { status: 500, headers: { "Access-Control-Allow-Origin": "*" } });
  return new Response(JSON.stringify({ ok: true, bytes: html.length }), { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });
});
