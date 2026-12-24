// tg-login · правила входа из Telegram. Чистые функции без сети и базы — их гоняет tests/probe_tglogin.js (node).

export const MAX_AGE = 3600;            // подпись Telegram свежее часа: перехваченная вчера — не пропуск
export const CABINET = "https://detroyd.com/";

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hmac(key, text) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(text)));
}
export function same(a, b) {
  a = String(a ?? ""); b = String(b ?? "");
  if (!a || !b || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* Кто открыл приложение: подпись initData токеном бота (правила Telegram Web Apps). Любое сомнение — null. */
export async function verify(initData, token, now = Date.now()) {
  if (!token || typeof initData !== "string" || !initData || initData.length > 8192) return null;
  let p; try { p = new URLSearchParams(initData); } catch { return null; }
  const keys = [...p.keys()];
  if (new Set(keys).size !== keys.length) return null;                       // повтор поля — не наш случай, а чей-то фокус
  const hash = String(p.get("hash") || "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  p.delete("hash");
  const line = () => [...p.entries()].map(([k, v]) => k + "=" + v).sort().join("\n");
  const secret = await hmac(enc.encode("WebAppData"), token);
  let good = same(hex(await hmac(secret, line())), hash);
  if (!good && p.has("signature")) { p.delete("signature"); good = same(hex(await hmac(secret, line())), hash); }
  if (!good) return null;
  const at = Number(p.get("auth_date")), age = now / 1000 - at;
  if (!Number.isFinite(at) || at <= 0 || age > MAX_AGE || age < -300) return null;
  try {
    const u = JSON.parse(p.get("user") || "null");
    if (!u || u.is_bot || !/^[0-9]{1,20}$/.test(String(u.id))) return null;
    return { id: String(u.id), name: [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || (u.username ? "@" + u.username : "") };
  } catch { return null; }
}

/* Весь разговор: deps — сеть и база. Ответы без подробностей: снаружи не узнать, есть ли такая учётная запись. */
export async function handle(req, deps) {
  if (req.action === "menu") {                                               // служебное: кнопка меню бота для всех
    if (!(await deps.secretOk(req.secret))) return { status: 403, body: { error: "forbidden" } };
    return { status: 200, body: { ok: await deps.menu(null) } };
  }
  const tg = await verify(req.initData, deps.token, deps.now ? deps.now() : Date.now());
  if (!tg) return { status: 401, body: { error: "telegram" } };
  if (req.action === "login") {
    const r = await deps.take(tg.id);
    if (!r || r.state !== "ok" || !r.email) return { status: 200, body: { state: r && r.state === "password" ? "password" : "none" } };
    const token_hash = await deps.ticket(r.email);
    if (!token_hash) return { status: 502, body: { error: "ticket" } };
    return { status: 200, body: { state: "ok", token_hash } };
  }
  if (req.action === "link") {
    const uid = await deps.user(req.jwt);
    if (!uid) return { status: 401, body: { error: "session" } };
    const st = await deps.link(uid, tg.id, tg.name);
    if (st !== "ok") return { status: 403, body: { error: "denied" } };
    await deps.menu(tg.id);                                                  // у этого человека кнопка чата — кабинет
    return { status: 200, body: { state: "ok", name: tg.name } };
  }
  return { status: 400, body: { error: "action" } };
}

export const menuBody = (chat) => Object.assign(chat ? { chat_id: Number(chat) } : {},
  { menu_button: { type: "web_app", text: "Кабинет", web_app: { url: CABINET } } });
