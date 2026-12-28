/* Бот сам возвращается на связь после смены ключа. Подпись входящих сообщений выводится из ключа (tg-client/secret.ts):
   ключ сменили — Telegram шлёт прежнюю подпись, и бот молчит, пока не задать вебхук заново. tg-planner проверяет это раз в 5 минут.
   Ключ нигде не хранится и не печатается: в deadline_reminders лежит только его отпечаток (bot_link), по нему подпись не восстановить. */
const te = new TextEncoder(), NIL = "00000000-0000-0000-0000-000000000000", FRESH = 600;
async function mac(token, label) {
  const k = await crypto.subtle.importKey("raw", te.encode(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", k, te.encode(label))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export const hookSecret = (token) => mac(token, "tg-webhook-secret:v1");                       // то же, что в secret.ts у tg-client и tg-webhook
export const fingerprint = async (token) => (await mac(token, "tg-link-mark:v1")).slice(0, 22);
/* Почему пора подключить заново; "" — всё в порядке. known — этот ключ уже подключали. */
export function whyRelink(info, self, known, nowSec) {
  if (!info.url) return "empty";
  if (info.url !== self) return "address";
  if (!known) return "key";
  return /\b401\b/.test(String(info.last_error_message || "")) && nowSec - Number(info.last_error_date || 0) < FRESH ? "refused" : "";
}
/* Второе имя того же ключа (мини-приложение, оплата) забыли сменить: бот тот же, ключ другой. */
export const secondStale = (a, b) => !!a && !!b && a !== b && a.split(":")[0] === b.split(":")[0];
/* d: token, second, self, tg(method, body) → ответ Telegram, known(fp), save(fp), now(). Возвращает слово для ответа функции, без ключей. */
export async function relink(d) {
  const tail = secondStale(d.token, d.second) ? ",second_key_old" : "", r = await d.tg("getWebhookInfo", {});
  if (!r?.ok) return ([401, 404].includes(Number(r?.error_code)) ? "bad_key" : "no_answer") + tail;
  const fp = await fingerprint(d.token), info = r.result || {}, why = whyRelink(info, d.self, await d.known(fp), Math.floor(d.now() / 1000));
  if (!why) return "ok" + tail;
  const body = { url: d.self, secret_token: await hookSecret(d.token), drop_pending_updates: false };      // непрочитанное не теряем
  if (Array.isArray(info.allowed_updates) && info.allowed_updates.length) body.allowed_updates = info.allowed_updates;
  if (info.max_connections) body.max_connections = info.max_connections;
  const s = await d.tg("setWebhook", body); if (!s?.ok) return "failed:" + why + tail;
  await d.save(fp); return "relinked:" + why + tail;
}
/* Отметка в deadline_reminders. Не прочиталась — считаем ключ знакомым: из-за сбоя базы бота не дёргаем. */
export const marks = (sb) => ({
  known: async (fp) => { const { data, error } = await sb.from("deadline_reminders").select("id").eq("entity_type", "bot_link").eq("milestone", fp).limit(1); return !!error || !!data?.length; },
  save: async (fp) => {
    const { error } = await sb.from("deadline_reminders").upsert({ entity_type: "bot_link", entity_id: NIL, milestone: fp, due_key: "1" }, { onConflict: "entity_type,entity_id,milestone,due_key", ignoreDuplicates: true });
    if (error) console.error("bot_link", error.message); else await sb.from("deadline_reminders").delete().eq("entity_type", "bot_link").neq("milestone", fp);
  },
});
