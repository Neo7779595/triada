// Секрет вебхука Telegram — выводится из токена бота, отдельно не хранится.
// Один и тот же файл — в tg-webhook (проверка) и в функции, которая вызывает setWebhook.
export async function tgWebhookSecret(botToken: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(botToken), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("tg-webhook-secret:v1")));
  return btoa(String.fromCharCode(...mac)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function sameStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
