// DETROYD SMART · Edge Function: links-hit
// «Мониторинг»: посчитать переход по короткой ссылке. Зовёт только функция сайта api/r.js, уже после того как человек ушёл по адресу.
// Вход (POST JSON, заголовок x-oidc — пропуск Vercel; что в нём сверяем — core.mjs): { code, hit } | { copies: true } — ответы по всем кодам для запасных копий | { gap } — когда счёт молчал.
// Ответ: { counted } | { copies }. 401 — пропуск не наш, 503 — повторить. Кто проверен, зовёт базу ключом службы: другим link_hit() закрыта.
// verify_jwt выключен: токена входа здесь нет, вместо него — пропуск. Без пропуска до базы не доходит ничего.
import { answer, gate } from "./core.mjs";

const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function ask(url: string, ms: number, opt: RequestInit = {}): Promise<Response> {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...opt, signal: c.signal }); } finally { clearTimeout(t); }
}
const check = gate({ get: async (url: string) => { const r = await ask(url, 2000); if (!r.ok) throw new Error("jwks " + r.status); return await r.json(); } });
async function rpc(name: string, args: unknown): Promise<{ ok: boolean; data?: unknown }> {
  try {
    const r = await ask(URL_ + "/rest/v1/rpc/" + name, 4000, { method: "POST", headers: { "Content-Type": "application/json", apikey: KEY, Authorization: "Bearer " + KEY }, body: JSON.stringify(args) });
    if (r.ok) return { ok: true, data: await r.json() };
    console.error("[links-hit]", name, r.status, (await r.text()).slice(0, 200));
  } catch (e) { console.error("[links-hit]", name, String((e as Error)?.message || e).slice(0, 200)); }
  return { ok: false };
}

Deno.serve(async (req) => {
  const token = req.headers.get("x-oidc") || "";
  const text = req.method === "POST" && token ? await req.text().catch(() => "") : "";
  let body: unknown = null; try { if (text.length < 8000) body = JSON.parse(text); } catch (_e) { /* плохое тело: ответит answer() */ }
  const [status, out] = await answer({ method: req.method, token, body, check, rpc });
  if (status === 401) console.error("[links-hit] пропуск не принят:", (out as { error: string }).error);
  return new Response(JSON.stringify(out), { status, headers: { "Content-Type": "application/json" } });
});
