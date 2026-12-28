// tg-login — вход в кабинет из Telegram (detroyd.com внутри Telegram). Правила — core.mjs, здесь только сеть и база.
//   POST { action: "login", initData }                    → { state: ok|none|password, token_hash? }
//   POST { action: "ask",   initData } + токен входа       → бот шлёт код в этот Telegram: sent | start (бот не запущен) | wait
//   POST { action: "link",  initData, code } + токен входа → запомнить этот Telegram за вошедшим: ok | code | expired
//   POST { action: "forget", initData }                   → «Выйти»: этот Telegram больше не входит сам
//   POST { action: "menu" } + заголовок x-fn-secret        → кнопка меню бота «Кабинет» (секрет fn:tg-login в Vault)
// token_hash — одноразовый пропуск Supabase Auth: кабинет меняет его на обычную сессию (verifyOtp).
// Развёртывание: verify_jwt = false — до входа токена нет, вход закрыт подписью Telegram.
import { createClient } from "npm:@supabase/supabase-js@2";
import { handle, menuBody } from "./core.mjs";

/* Уведомления шлют с TG_BOT_TOKEN, меню и приложение — с TELEGRAM_BOT_TOKEN: это один бот. Подпись сверяем с обоими именами. */
const BOTS = [...new Set([Deno.env.get("TG_BOT_TOKEN"), Deno.env.get("TELEGRAM_BOT_TOKEN")].filter(Boolean))] as string[], BOT = BOTS[0] || "";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function bot(method: string, body: unknown): Promise<boolean> {
  try {
    const r = await fetch("https://api.telegram.org/bot" + BOT + "/" + method, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
    return !!(await r.json()).ok;
  } catch (_) { return false; }                                              // текст ошибки fetch содержит адрес с токеном
}

const deps = {
  tokens: BOTS,
  take: async (tg: string) => {
    const { data, error } = await sb.rpc("tg_login_take", { p_tg: tg });
    if (error) throw new Error("take: " + error.message);
    return data;
  },
  ask: async (uid: string, tg: string, code: string) => {
    const { data, error } = await sb.rpc("tg_login_ask", { p_profile: uid, p_tg: tg, p_code: code });
    if (error) throw new Error("ask: " + error.message);
    return data;
  },
  forget: async (tg: string) => {
    const { error } = await sb.rpc("tg_login_forget", { p_tg: tg });
    if (error) throw new Error("forget: " + error.message);
  },
  code: () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0"),
  say: (chat: string, text: string, kb: unknown) => bot("sendMessage", { chat_id: Number(chat), text, parse_mode: "HTML", protect_content: true, reply_markup: kb }),
  link: async (uid: string, tg: string, name: string, code: string) => {
    const { data, error } = await sb.rpc("tg_login_link", { p_profile: uid, p_tg: tg, p_name: name, p_code: code });
    if (error) throw new Error("link: " + error.message);
    return data;
  },
  user: async (jwt: string) => jwt ? (await sb.auth.getUser(jwt)).data?.user?.id || null : null,
  ticket: async (email: string) => {
    const { data, error } = await sb.auth.admin.generateLink({ type: "magiclink", email });   // письмо не уходит — только пропуск
    if (error) console.error("ticket", error.message);
    return data?.properties?.hashed_token || null;
  },
  app: async () => { try { const r = await (await fetch("https://api.telegram.org/bot" + BOTS[0] + "/getMe")).json(); return r?.result ? { bot: r.result.username, main: !!r.result.has_main_web_app } : null; } catch (_) { return null; } },
  menu: (chat: string | null) => bot("setChatMenuButton", menuBody(chat)),
  secretOk: async (v: string) => v ? (await sb.rpc("fn_secret_ok", { p_name: "tg-login", p_value: v })).data === true : false,
};

Deno.serve(async (req) => {
  const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return J({ error: "method" }, 405);
  let b: any; try { const t = await req.text(); if (t.length > 16384) return J({ error: "size" }, 413); b = JSON.parse(t); } catch { return J({ error: "json" }, 400); }
  try {
    const r = await handle({ action: String(b?.action || ""), initData: b?.initData, code: b?.code, secret: req.headers.get("x-fn-secret") || "",
      jwt: (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") }, deps);
    return J(r.body, r.status);
  } catch (e) { console.error("tg-login", String((e as Error)?.message || e).slice(0, 200)); return J({ error: "server" }, 500); }
});
