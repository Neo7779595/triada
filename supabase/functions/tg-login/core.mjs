// tg-login · правила входа из Telegram. Чистые функции без сети и базы — их гоняет tests/probe_tglogin.js (node).

/* Сколько секунд живёт подпись Telegram. Войти без пароля — только сразу после запуска; запомнить — пока набирают пароль и код;
   забыть — хоть сутки: худшее, чем грозит старая подпись, — снова ввести пароль. */
export const AGE = { login: 600, ask: 3600, link: 3600, forget: 86400 };
export const PASS_AGE = 900;            // пароль введён не раньше 15 минут назад: украденная сессия Telegram себе не привяжет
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
export async function verify(initData, token, now = Date.now(), maxAge = AGE.login) {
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
  if (!Number.isFinite(at) || at <= 0 || age > maxAge || age < -300) return null;
  try {
    const u = JSON.parse(p.get("user") || "null");
    if (!u || u.is_bot || !/^[0-9]{1,20}$/.test(String(u.id))) return null;
    return { id: String(u.id), name: [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || (u.username ? "@" + u.username : "") };
  } catch { return null; }
}

/* Когда человек вводил пароль (секунды), по отметкам amr в токене входа; подпись токена уже проверил сервер. Нет такой — 0. */
export function passwordAt(jwt) {
  try {
    const b = String(jwt).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"), c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), (x) => x.charCodeAt(0))));
    return Math.max(0, ...(Array.isArray(c.amr) ? c.amr : []).filter((x) => x && x.method === "password").map((x) => Number(x.timestamp) || 0));
  } catch { return 0; }
}
/* Имени и агентства в тексте нет: сообщение может прийти чужому Telegram, если к нему пытаются привязать чей-то вход. */
export const codeText = (code) => "<b>Вход в кабинет без пароля</b>\n\nНажмите кнопку ниже и подтвердите в кабинете. Действует 5 минут.\n\nЕсли кабинет открыт на другом экране — введите там код <b>" + code + "</b>."
  + "\n\n<b>Никому не пересылайте</b> это сообщение. Если вы его не запрашивали — просто не обращайте внимания.\n\n<i>DETROYD SMART</i>";

/* Кнопка под кодом: открывает кабинет с уже вписанным кодом. Одного кода мало — нужны вход того же человека и та же подпись Telegram. */
export const codeKb = (code) => ({ inline_keyboard: [[{ text: "Подтвердить вход", web_app: { url: CABINET + "?tgk=" + code } }]] });

/* Весь разговор: deps — сеть и база. Ответы без подробностей: снаружи не узнать, есть ли такая учётная запись. */
export async function handle(req, deps) {
  if (req.action === "menu") {                                               // служебное: кнопка меню бота для всех
    if (String(req.secret || "").length !== 64 || !(await deps.secretOk(req.secret))) return { status: 403, body: { error: "forbidden" } };
    const ok = await deps.menu(null), app = deps.app ? await deps.app() : null;  // app — включено ли у бота главное приложение: от него зависят кнопки в группах
    return { status: 200, body: app === null ? { ok } : { ok, app } };
  }
  if (!Object.hasOwn(AGE, req.action)) return { status: 400, body: { error: "action" } };
  const now = deps.now ? deps.now() : Date.now(), t = deps.tokens || [];
  let tg = null; for (let i = 0; i < t.length && !tg; i++) tg = await verify(req.initData, t[i], now, AGE[req.action]);
  if (!tg) return { status: 401, body: { error: "telegram" } };
  if (req.action === "login") {
    const r = await deps.take(tg.id);
    if (!r || r.state !== "ok" || !r.email) return { status: 200, body: { state: r && r.state === "password" ? "password" : "none" } };
    const token_hash = await deps.ticket(r.email);
    if (!token_hash) return { status: 502, body: { error: "ticket" } };
    return { status: 200, body: { state: "ok", token_hash } };
  }
  if (req.action === "forget") { await deps.forget(tg.id); return { status: 200, body: { state: "ok" } }; }
  /* ask и link: человек вошёл по паролю только что */
  const me = await deps.user(req.jwt);
  if (!me) return { status: 401, body: { error: "session" } };
  if (now / 1000 - passwordAt(req.jwt) > PASS_AGE) return { status: 403, body: { error: "password" } };
  if (req.action === "ask") {
    const code = deps.code(), st = await deps.ask(me, tg.id, code);
    if (st !== "ok") return { status: 200, body: { state: st === "wait" ? "wait" : "denied" } };
    return { status: 200, body: { state: (await deps.say(tg.id, codeText(code), codeKb(code))) ? "sent" : "start" } };   // бот не может написать первым
  }
  const st = await deps.link(me, tg.id, tg.name, String(req.code || "").replace(/\D/g, "").slice(0, 6));
  if (st !== "ok") return { status: 200, body: { state: st } };
  await deps.menu(tg.id);                                                    // у этого человека кнопка чата — кабинет
  return { status: 200, body: { state: "ok" } };
}

export const menuBody = (chat) => Object.assign(chat ? { chat_id: Number(chat) } : {},
  { menu_button: { type: "web_app", text: "Кабинет", web_app: { url: CABINET } } });
