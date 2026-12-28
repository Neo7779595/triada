// DETROYD SMART · Edge Function: tg-planner
// Планёрка в Telegram: утренняя сводка — задачи, где человек ответственный (проекты и дела агентства): просрочено, сегодня,
// «Мой день», застряли — в личный чат с ботом. Личной Планёрки и «скоро срок» по ней нет с этапа 6г.
// Сроки задач проектов и дел агентства напоминает tg-cron.
// Сводки Нусайбы (20261228090000_kitten_briefs): собирает база, забираем kitten_briefs_claim().
// Зовёт pg_cron раз в 5 минут (задание triada-planner-tg, заголовок x-cron-secret).
// Кому и что отправить, решает база: planner_tg_claim() — она же отмечает отправку,
// чтобы повтор ничего не дублировал (миграция 20261211030000_planner_tg; по новой модели — 20261214180000_planner_ops_tg, 20261215000000_planner_ops_retire).
// Вся логика отправки — runAll() и processItems() в card.mjs (её гоняет tests/probe_pltg.js);
// здесь только сеть, база и секрет.
//
// Развёртывание: verify_jwt = false — вход закрыт секретом cron (CRON_SECRET), как у tg-cron.
// Секреты функций: TG_BOT_TOKEN, CRON_SECRET (общие для проекта).
import { createClient } from "npm:@supabase/supabase-js@2";
import { briefFns, runAll } from "./card.mjs";
import { quietNow, tkHour } from "../_shared/notify.mjs";
import { marks, relink } from "../_shared/relink.mjs";

const TG_BOT_TOKEN = Deno.env.get("TG_BOT_TOKEN") || "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") || "";
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(SB_URL, SB_SERVICE_KEY, { auth: { persistSession: false } });

const BATCH = 50;            // сколько сообщений забираем у базы за раз
const BUDGET_MS = 100_000;   // не упираться в лимит времени функции: недоделанное — в следующий заход

const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

/* Секрет сравниваем за постоянное время — по хешам одинаковой длины. */
async function same(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

/* Ошибка — только описание от Telegram или «network error»: в тексте сетевой
   ошибки fetch есть адрес, а в адресе — токен бота. */
const clean = (s: unknown) => String(s ?? "").split(TG_BOT_TOKEN || "\u0000").join("***").slice(0, 300);
async function send(method: string, body: unknown): Promise<{ ok: boolean; status: number; err: string | null }> {
  try {
    const r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/" + method, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),          // зависший запрос не съест время всей рассылки (таймаут = повтор в следующий заход)
    });
    const j = await r.json().catch(() => ({}));
    if (j.ok) return { ok: true, status: 200, err: null };
    return { ok: false, status: Number(j.error_code || r.status) || 500, err: clean(j.description || "telegram error " + r.status) };
  } catch (_) { return { ok: false, status: 0, err: "network error" }; }
}

/* Баннер агентства — как у остальных сообщений бота; не отдался — шлём без него. */
const banners = new Map<string, string | null>();
async function banner(agencyId: string | null): Promise<string | null> {
  if (!agencyId) return null;
  if (!banners.has(agencyId)) {
    const { data, error } = await sb.from("agencies").select("tg_banner_url").eq("id", agencyId).maybeSingle();
    if (error) console.error("banner", error.message);
    const u = String(data?.tg_banner_url || "").trim();
    banners.set(agencyId, /^https:\/\//i.test(u) ? u : null);
  }
  return banners.get(agencyId) ?? null;
}

/* Бот на связи? Сменили ключ — подключаем его заново сами (_shared/relink.mjs). Сбой здесь сводкам не мешает. */
async function link(): Promise<string> {
  try {
    const state = await relink({
      token: TG_BOT_TOKEN, second: Deno.env.get("TELEGRAM_BOT_TOKEN") || "", self: SB_URL + "/functions/v1/tg-client", now: () => Date.now(), ...marks(sb),
      tg: async (method: string, body: unknown) => {
        const r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/" + method, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
        return await r.json();
      },
    });
    if (state !== "ok") console.log("[bot-link] " + state);
    return state;
  } catch (_) { console.error("[bot-link] network error"); return "no_answer"; }   // текст ошибки не печатаем: в адресе — ключ
}

/* сообщения коллег, которые не ушли сразу (вкладку закрыли, связь моргнула): минуту даём кабинету, потом досылаем сами */
async function resend(): Promise<number> {
  try {
    const t = Date.now(), at = (m: number) => new Date(t - m * 60_000).toISOString();
    await sb.from("staff_messages").update({ tg_state: "failed" }).eq("tg_state", "sending").lt("created_at", at(15));   // застряло посреди отправки: могло и дойти, второй раз не шлём
    const { data } = await sb.from("staff_messages").select("id,to_id").eq("tg_state", "new").lt("created_at", at(1)).gt("created_at", at(24 * 60)).order("created_at").limit(20);
    const R = await Promise.all((data || []).map((m: any) => fetch(SB_URL + "/functions/v1/tg-staff", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_SERVICE_KEY }, body: JSON.stringify({ profile_id: m.to_id, event_type: "message", data: { id: m.id } }), signal: AbortSignal.timeout(20_000) }).then((r) => r.ok, () => false)));
    return R.filter(Boolean).length;
  } catch (_) { return 0; }                                                 // таблицы ещё нет или сбой — сводкам не мешает
}

async function unclaim(c: Record<string, string>) {
  const { error } = await sb.from("deadline_reminders").delete()
    .eq("entity_type", c.entity_type).eq("entity_id", c.entity_id).eq("milestone", c.milestone).eq("due_key", c.due_key);
  if (error) console.error("unclaim", c.entity_type, c.milestone, error.message);   // без названий: отметка — только ключ
}

async function log(row: Record<string, unknown>) {
  const { error } = await sb.from("telegram_outbox").insert(row);
  if (error) console.error("outbox", error.message);
}

Deno.serve(async (req) => {
  if (!CRON_SECRET || !(await same(req.headers.get("x-cron-secret") || "", CRON_SECRET))) return new Response("forbidden", { status: 403 });
  if (!TG_BOT_TOKEN) return J({ ok: false, error: "no bot token" }, 500);

  const linked = await link(), late = await resend();
  try {
    const total = await runAll({
      now: () => Date.now(),
      claim: async (limit: number) => {
        // сводки Нусайбы; прежняя утренняя — тем, у кого настроек ещё нет. Сбой одной другую не останавливает
        const out: unknown[] = []; let bad = "";
        for (const f of briefFns(new Date().getUTCMinutes())) {
          if (out.length >= limit) break;
          const { data, error } = await sb.rpc(f, { p_limit: limit - out.length });
          if (error) { bad = f + ": " + error.message; console.error("claim", bad); } else if (Array.isArray(data)) out.push(...data);
        }
        if (bad && !out.length) throw new Error("claim: " + bad);
        /* тихие часы получателей; не прочитались — шлём как обычно, со звуком */
        const ids = [...new Set((out as any[]).map((i) => i?.profile_id).filter(Boolean))];
        if (ids.length) { const { data: ps } = await sb.from("profiles").select("id,tg_settings").in("id", ids), h = tkHour(); for (const i of out as any[]) i.silent = quietNow((ps || []).find((p: any) => p.id === i?.profile_id), h); }
        return out;
      },
      send, banner, unclaim, log,
    }, { batch: BATCH, budgetMs: BUDGET_MS });
    return J({ ok: true, link: linked, ...(late ? { late } : {}), ...total });
  } catch (e) {
    console.error("planner run", String(e).slice(0, 300));
    return J({ ok: false, link: linked, error: "run failed" }, 500);
  }
});
