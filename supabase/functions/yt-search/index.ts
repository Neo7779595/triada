// DETROYD SMART · Edge Function: yt-search
// Поиск роликов YouTube для раздела «Инструменты». Ключ YOUTUBE_API_KEY живёт только здесь, в секретах функций.
// Вход (POST JSON, токен входа сотрудника с правом видеть «Инструменты»): { q, kind: video | shorts, page?, lang? }
// Ответ: { state: ok | nokey | key | quota | limit | down | no, items?, next? }. Ошибки YouTube наружу не отдаём: в них бывает ключ.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ask, detailUrl, KEEP_DAYS, LIMITS, pack, refund, searchUrl, why } from "./core.mjs";

const URL_ = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };

async function yt(url: string): Promise<{ status: number; body: any }> {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
  try { const r = await fetch(url, { signal: c.signal }); return { status: r.status, body: await r.json().catch(() => null) }; }
  catch (_e) { return { status: 0, body: null }; }
  finally { clearTimeout(t); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
  if (req.method !== "POST") return J({ error: "POST only" }, 405);

  const auth = req.headers.get("authorization") || "", token = auth.replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  if (!u?.user?.id) return J({ error: "unauthorized" }, 401);
  const me = createClient(URL_, ANON, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false } });
  const [{ data: p }, { data: sees }] = await Promise.all([
    db.from("profiles").select("role,agency_id,archived_at,is_director").eq("id", u.user.id).maybeSingle(), me.rpc("can_view", { mod: "tools" })]);
  if (!p || p.archived_at || !p.agency_id || !["agency_owner", "member"].includes(p.role) || !(sees === true || p.is_director === true)) return J({ state: "no" }, 403);          // директор видит раздел всегда, как в кабинете

  const a = ask(await req.json().catch(() => null));
  if (!a) return J({ error: "bad query" }, 400);
  const key = Deno.env.get("YOUTUBE_API_KEY") || "";
  if (!key) return J({ state: "nokey" });

  const { data: take, error } = await db.rpc("yt_take", { p_user: u.user.id, p_agency: p.agency_id, p_key: a.key, p_base: a.base, p_page: a.page, p_user_max: LIMITS.user, p_agency_max: LIMITS.agency, p_all_max: LIMITS.all, p_days: KEEP_DAYS });
  if (error || !take) return J({ state: "down" });
  if (take.state === "hit") return J({ state: "ok", ...take.data });
  if (take.state !== "go") return J({ state: take.state === "limit" || take.state === "quota" ? take.state : "down" });   // bad — чужой номер страницы: до Google он не доходит

  const s = await yt(searchUrl(a, key));
  if (s.status !== 200 || !s.body) {
    const w = s.status ? why(s.status, s.body) : "down";
    console.error("[yt-search]", s.status, w);
    if (refund(w)) await db.rpc("yt_back", { p_user: u.user.id });
    return J({ state: w });
  }
  const ids = (s.body.items || []).map((x: any) => x?.id?.videoId).filter(Boolean);
  const d = ids.length ? await yt(detailUrl(ids, key)) : { status: 200, body: { items: [] } };
  const out = pack(a, s.body, d.status === 200 ? d.body : null);
  /* без длительностей помним только час */
  await db.from("yt_cache").upsert({ k: a.key, base: a.base, data: out, at: new Date(Date.now() - (d.status === 200 ? 0 : KEEP_DAYS * 864e5 - 36e5)).toISOString() });
  return J({ state: "ok", ...out });
});
