import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// Деньги: сумы для Узбекистана, доллары на Visa для остальных стран — те же правила, что у бота (tg-pay/money.mjs).
import { countryOf, currencyOf, tariffPrice, payCard, usdEnabled, receiptPrompt, amountCheck, approxLocal,
  fmtMoney, receiptAmountText, COUNTRIES, monthsOf, paidUntilFor } from "../tg-pay/money.mjs";
import { withUsdScript } from "./inject.mjs";
import { MINI_PAY_JS } from "./mini-pay.mjs";
import { insertOrderUnique as insertOrderUniqueDb } from "../tg-pay/orders.mjs";

// ===== TPI · тот же алгоритм, что в веб-платформе (index.html · computeTeamMetrics) =====
const TPI_W = { output: 0.35, speed: 0.25, quality: 0.25, reliability: 0.15 };
const TPI_K = 4;
const DIFF_WEIGHT: Record<string, number> = { easy: 0.6, medium: 1.0, hard: 1.6 };
const OUTPUT_TARGET_PER_WEEK = 6;
const MIN_CYCLES_FOR_SPEED = 3;
const MIN_DUE_FOR_RELIAB = 3;
const FAST_REJECT_H = 8;
const RANK: Record<string, number> = { wait: 0, active: 1, review: 2, done: 3 };
const clamp01 = (v: number, lo: number, hi: number) => v < lo ? lo : v > hi ? hi : v;
const median = (a: number[]): number | null => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const diffW = (k: string | null) => (k && DIFF_WEIGHT[k] != null) ? DIFF_WEIGHT[k] : 1.0;

function walkHistory(rows: any[], idKey: string) {
  const byItem: Record<string, any[]> = {};
  (rows || []).forEach((r) => { const k = r[idKey]; if (k == null) return; (byItem[k] = byItem[k] || []).push(r); });
  const closes: any[] = [], returns: any[] = [];
  const seen: Record<string, boolean> = {};
  for (const id in byItem) {
    const list = byItem[id].slice().sort((a: any, b: any) => a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0);
    let activeStart: number | null = null, lastDoneBy: string | null = null, lastActiveMs: number | null = null;
    list.forEach((h: any) => {
      const ms = new Date(h.created_at).getTime();
      const f = RANK[h.old_status], to = RANK[h.new_status];
      if (h.new_status === "active") { activeStart = ms; lastActiveMs = ms; }
      if (h.new_status === "done") {
        closes.push({ by: h.changed_by, ms, durMs: activeStart != null ? Math.max(ms - activeStart, 0) : null, projectId: h.project_id || null, id, first: !seen[id] });
        seen[id] = true; lastDoneBy = h.changed_by; activeStart = null;
      }
      if (f != null && to != null && to < f) returns.push({ against: lastDoneBy || h.changed_by, ms, sinceActiveMs: lastActiveMs != null ? Math.max(ms - lastActiveMs, 0) : null });
    });
  }
  return { closes, returns };
}

async function computeEmployeeScores(db: any, agencyId: string, empId: string) {
  const scoresEmpty: any = { TPI: null, "скорость": null, "выработка": null, "качество": null, "надёжность": null, done7: 0, done30: 0, active: 0, medCycleH: null };
  const { data: projs } = await db.from("projects").select("id").eq("agency_id", agencyId);
  const pids = (projs ?? []).map((x: any) => x.id);
  if (!pids.length) return scoresEmpty;

  const days = 30, weeks = Math.max(1, days / 7);
  const t1 = Date.now(), t0 = t1 - days * 86400000;
  const c30iso = new Date(t0).toISOString();

  const [membRes, tasksRes, thistRes, shistRes] = await Promise.all([
    db.from("profiles").select("id,role").eq("agency_id", agencyId).neq("role", "client"),
    db.from("project_tasks").select("id,assignee_id,status,due_date,difficulty,project_id").in("project_id", pids),
    db.from("task_history").select("task_id,project_id,old_status,new_status,changed_by,created_at").in("project_id", pids).gte("created_at", c30iso),
    db.from("stage_history").select("stage_id,project_id,old_status,new_status,changed_by,created_at").in("project_id", pids).gte("created_at", c30iso),
  ]);
  const members = (membRes.data ?? []) as any[];
  const allTasks = (tasksRes.data ?? []) as any[];
  const thist = (thistRes.data ?? []) as any[];
  const shist = (shistRes.data ?? []) as any[];

  const taskDiff: Record<string, string | null> = {};
  const taskProj: Record<string, string> = {};
  const taskDue: Record<string, string | null> = {};
  allTasks.forEach((t: any) => { taskDiff[t.id] = t.difficulty || null; taskProj[t.id] = t.project_id; taskDue[t.id] = t.due_date || null; });

  const inWin = (ms: number) => ms >= t0 && ms < t1;
  const M: Record<string, any> = {};
  members.forEach((m: any) => M[m.id] = { role: m.role || "—", tp: 0, tpW: 0, redo: 0, returns: 0, softReturns: 0, closes: 0, cycles: [] as number[], onTime: 0, withDue: 0, open: 0, overdue: 0 });

  const sh = walkHistory(shist, "stage_id");
  const th = walkHistory(thist, "task_id");
  const closes = sh.closes.concat(th.closes);
  const returns = sh.returns.concat(th.returns);

  const roleCycles: Record<string, number[]> = {};
  const projCycles: Record<string, number[]> = {};
  const allCycles: number[] = [];

  closes.forEach((c: any) => {
    const a = M[c.by]; if (!a) return;
    const w = diffW(taskDiff[c.id]);
    if (!inWin(c.ms)) return;
    a.closes++;
    if (c.first) { a.tp++; a.tpW += w; } else a.redo++;
    if (c.durMs != null) { a.cycles.push(c.durMs); allCycles.push(c.durMs); (roleCycles[a.role] = roleCycles[a.role] || []).push(c.durMs); const pj = taskProj[c.id]; if (pj) (projCycles[pj] = projCycles[pj] || []).push(c.durMs); }
    if (c.id != null && taskDue[c.id]) { a.withDue++; if (c.ms <= new Date(taskDue[c.id] + "T23:59:59").getTime()) a.onTime++; }
  });
  returns.forEach((r: any) => {
    if (!inWin(r.ms)) return;
    const a = M[r.against]; if (!a) return;
    const soft = (r.sinceActiveMs != null && r.sinceActiveMs <= FAST_REJECT_H * 3600000);
    if (soft) { a.softReturns++; a.returns += 0.4; } else a.returns += 1;
  });

  const now = new Date(); now.setHours(0, 0, 0, 0);
  const per7: Record<string, number> = {};
  allTasks.forEach((t: any) => {
    if (!t.assignee_id) return;
    const a = M[t.assignee_id]; if (!a) return;
    if (t.status !== "done") { a.open++; if (t.due_date && new Date(t.due_date + "T00:00:00").getTime() < now.getTime()) a.overdue++; }
  });
  th.closes.filter((c: any) => c.first).forEach((c: any) => {
    if (c.ms >= t1 - 7 * 86400000 && c.ms < t1) per7[c.by] = (per7[c.by] || 0) + 1;
  });

  const projMedAll = median(([] as number[]).concat(...Object.values(projCycles)));
  members.forEach((m: any) => {
    const a = M[m.id];
    a.medCycle = median(a.cycles);
    a.lowSpeed = a.cycles.length < MIN_CYCLES_FOR_SPEED;
    a.lowDue = a.withDue < MIN_DUE_FOR_RELIAB;
    const perWeek = a.tpW / weeks;
    a.pOutput = (a.closes > 0 || a.tpW > 0) ? clamp01(100 * perWeek / OUTPUT_TARGET_PER_WEEK, 0, 100) : (a.closes ? 0 : null);
    const roleMed = median(roleCycles[a.role] || []);
    const benchMed = (roleMed != null && projMedAll != null) ? (roleMed * 0.6 + projMedAll * 0.4) : (roleMed != null ? roleMed : (projMedAll != null ? projMedAll : median(allCycles)));
    a.pSpeed = (a.medCycle != null && benchMed && !a.lowSpeed) ? clamp01(70 * benchMed / a.medCycle, 8, 100) : null;
    a.pQuality = a.closes > 0 ? clamp01(100 * (1 - a.returns / a.closes), 0, 100) : null;
    a.pReliab = (a.withDue > 0 && !a.lowDue) ? 100 * a.onTime / a.withDue : null;
  });

  const mean = (k: string) => { const v = members.map((m: any) => M[m.id][k]).filter((x: any) => x != null) as number[]; return v.length ? v.reduce((s: number, x: number) => s + x, 0) / v.length : 50; };
  const tm = { output: mean("pOutput"), speed: mean("pSpeed"), quality: mean("pQuality"), reliability: mean("pReliab") };
  const shrN = (raw0: number | null, key: keyof typeof tm, nn: number) => { if (raw0 == null) return null; const c = nn / (nn + TPI_K); return c * raw0 + (1 - c) * tm[key]; };

  const self = M[empId];
  if (!self) return scoresEmpty;
  const sOutput = shrN(self.pOutput, "output", self.closes);
  const sSpeed = shrN(self.pSpeed, "speed", self.cycles.length);
  const sQuality = shrN(self.pQuality, "quality", self.closes);
  const sReliab = shrN(self.pReliab, "reliability", self.withDue);
  let num = 0, den = 0;
  const add = (v: number | null, w: number) => { if (v != null) { num += v * w; den += w; } };
  add(sOutput, TPI_W.output); add(sSpeed, TPI_W.speed); add(sQuality, TPI_W.quality); add(sReliab, TPI_W.reliability);
  const tpi = den > 0 ? Math.round(num / den) : null;
  const round = (v: number | null) => v == null ? null : Math.round(v);
  return {
    TPI: tpi,
    "скорость": round(sSpeed),
    "выработка": round(sOutput),
    "качество": round(sQuality),
    "надёжность": round(sReliab),
    done7: per7[empId] || 0,
    done30: self.tp,
    active: self.open,
    medCycleH: self.medCycle != null ? Math.round(self.medCycle / 3600000 * 10) / 10 : null,
  };
}
// ===== end TPI =====

/* Токен бота — им проверяется подпись initData. Без токена подпись считалась бы
   от пустого ключа и её мог бы подделать кто угодно, поэтому без токена вход закрыт. */
const BOT = Deno.env.get("TELEGRAM_BOT_TOKEN") || Deno.env.get("TG_BOT_TOKEN") || "";
const AI_KEY = Deno.env.get("ANTHROPIC_API_KEY")!;
const VISION_MODEL = Deno.env.get("VISION_MODEL") || "claude-sonnet-5";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const TG = `https://api.telegram.org/bot${BOT}`;
const SUB_DAYS = 30;
const ORDER_TTL = 60;
const RECEIPT_MAX_AGE_H = 48;

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const FUNCTION_URL = `${SB_URL}/functions/v1/mini`;
const APP_URL = Deno.env.get("MINI_APP_URL") || "https://detroyd-mini-neo7779595s-projects.vercel.app";
/* Ключ публикации — только из секретов функций. Запасного ключа в коде нет:
   код видит каждый, у кого есть доступ к проекту, а ключ перезаписывает
   мини-приложение у всех. Секрета нет — публикация выключена. */
const PUBLISH_KEY = Deno.env.get("PUBLISH_KEY") || "";
function keyOk(given: string | null): boolean {
  if (!PUBLISH_KEY || PUBLISH_KEY.length < 24 || !given || given.length !== PUBLISH_KEY.length) return false;
  let d = 0; for (let i = 0; i < given.length; i++) d |= given.charCodeAt(i) ^ PUBLISH_KEY.charCodeAt(i);
  return d === 0;
}

let _html: string | null = null;
async function getHtml(): Promise<string> {
  if (_html !== null) return _html;
  const { data, error } = await db.storage.from("app").download("mini.html");
  if (error || !data) return "<!doctype html><meta charset=utf-8><body>updating</body>";
  _html = await data.text();
  return _html;
}

/* Долларовая касса в мини-приложении: страница живёт в хранилище (app/mini.html), а выбор страны и цены
   в долларах — скрипт из mini-pay.mjs (импортом, едет вместе с функцией), дописывается перед </body>. */
async function getFx(): Promise<Record<string, number>> {
  try { const { data } = await db.rpc("billing_fx"); return (data ?? {}) as Record<string, number>; } catch (_e) { return {}; }
}
/* Текст для HTML-разметки Telegram: имя агентства, телефон, номер чека вводит клиент или читает модель с картинки. */
const escT = (x: unknown) => String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/* Ответ «реквизиты для оплаты» в валюте заказа. */
function payInfo(order: Record<string, any>, S: Record<string, any>, fx: Record<string, number>) {
  const ccy = order.currency === "USD" ? "USD" : "UZS";
  // сумы — как раньше: карта и получатель прямо из настроек (пусто, если не заданы)
  const pc = ccy === "USD" ? (payCard(S, "USD") || { card: "", holder: "" }) : { card: String(S.pay_card ?? ""), holder: String(S.pay_holder ?? "") };
  const country = ccy === "USD" ? countryOf(order.country || "XX") : "UZ";
  return { currency: ccy, country, card: pc.card, holder: pc.holder,
    approx: ccy === "USD" ? approxLocal(order.amount, country, fx) : "",
    how: ccy === "USD" ? (COUNTRIES[country].how || "") : "" };
}

/* Заказ с уникальной суммой — общий с ботом (tg-pay/orders.mjs). */
const insertOrderUnique = (row: Record<string, unknown>, base: number, ccy: string) => insertOrderUniqueDb(db, row, base, ccy);
/* Доллары включены: Visa в настройках и цена в $ хотя бы у одного продаваемого тарифа (как billing_usd_on). */
async function usdOn(S: Record<string, any>): Promise<boolean> {
  if (!payCard(S, "USD")) return false;
  const { data } = await db.from("tariffs").select("price_usd,sort").not("price_usd", "is", null).lt("sort", 99).limit(1);
  return usdEnabled(S, data ?? []);
}

async function publishToStorage(): Promise<string> {
  _html = null;
  let html = await getHtml();
  html = html.replace("location.href.split('#')[0].split('?')[0]", JSON.stringify(FUNCTION_URL));
  const { error } = await db.storage.from("app").upload("mini.html", new TextEncoder().encode(html), { contentType: "text/html; charset=utf-8", upsert: true, cacheControl: "60" });
  return error ? ("ERR: " + error.message) : ("OK bytes=" + html.length);
}

const money = (n: number) => Math.round(Number(n)).toLocaleString("ru-RU").replace(/,/g, " ");
const JSON_H = { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: JSON_H });

async function settings(): Promise<Record<string, string | number>> {
  const { data } = await db.from("platform_settings").select("data").eq("id", 1).maybeSingle();
  return (data?.data ?? {}) as Record<string, string | number>;
}

const api = (m: string, body: unknown) => fetch(`${TG}/${m}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({}));
const send = (chat_id: number, text: string, extra: Record<string, unknown> = {}) => api("sendMessage", { chat_id, text, parse_mode: "HTML", ...extra });

const TRANSLIT: Record<string, string> = { "а":"a","б":"b","в":"v","г":"g","д":"d","е":"e","ё":"e","ж":"zh","з":"z","и":"i","й":"y","к":"k","л":"l","м":"m","н":"n","о":"o","п":"p","р":"r","с":"s","т":"t","у":"u","ф":"f","х":"h","ц":"ts","ч":"ch","ш":"sh","щ":"sch","ъ":"","ы":"y","ь":"","э":"e","ю":"yu","я":"ya" };
function slugify(str: string): string { return String(str ?? "").toLowerCase().split("").map(c => TRANSLIT[c] ?? c).join("").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30); }
async function uniqueSlug(base: string): Promise<string> {
  let slug = base || "agency", n = 1;
  while (true) { const { data: busy } = await db.from("agencies").select("id").eq("slug", slug).maybeSingle(); if (!busy) break; n++; slug = `${base}-${n}`; }
  return slug;
}
function descFromFeatures(features: unknown): string {
  if (!Array.isArray(features)) return "Доступ ко всем модулям";
  const on = features.filter((f: any) => Array.isArray(f) ? f[0] : true).map((f: any) => Array.isArray(f) ? String(f[1] ?? "") : String(f ?? "")).filter(Boolean);
  return on.slice(0, 2).join(" · ") || "Доступ ко всем модулям";
}
function daysLeft(paidUntil: string | null): number | null {
  if (!paidUntil) return null;
  const d = new Date(String(paidUntil).slice(0, 10) + "T00:00:00Z").getTime();
  if (isNaN(d)) return null;
  return Math.ceil((d - Date.now()) / 86400000);
}
// Русские правила плюрализации — нужны для честной строки «срок прежнего тарифа закрыт».
function plRu(n: number, one: string, few: string, many: string): string {
  const m10 = Math.abs(n) % 10, m100 = Math.abs(n) % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}
// ⚠ Локальной арифметики по paid_until здесь больше НЕТ.
//   Единственный источник правды — RPC public.billing_apply_payment:
//     • продление того же тарифа → срок продлевается от max(сегодня, paid_until)
//     • переход на другой тариф  → остаток старого тарифа сгорает, отсчёт с сегодня
//   Раньше формула была продублирована здесь и в tg-pay — и обе прибавляли
//   остаток старого тарифа при смене плана. Не возвращать.

async function hmacRaw(keyData: Uint8Array, msg: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", keyData, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return new Uint8Array(sig);
}
const toHex = (b: Uint8Array) => [...b].map(x => x.toString(16).padStart(2, "0")).join("");
type TgUser = { id: number; name: string; username?: string };

async function verifyInitData(initData: string): Promise<TgUser | null> {
  if (!BOT) return null;
  if (!initData || typeof initData !== "string") return null;
  let p: URLSearchParams;
  try { p = new URLSearchParams(initData); } catch { return null; }
  const hash = p.get("hash");
  if (!hash) return null;
  p.delete("hash");
  const dcsWithSig = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  p.delete("signature");
  const dcsNoSig = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const enc = new TextEncoder();
  const secret = await hmacRaw(enc.encode("WebAppData"), BOT);
  const want = hash.toLowerCase();
  const h1 = toHex(await hmacRaw(secret, dcsWithSig));
  const h2 = toHex(await hmacRaw(secret, dcsNoSig));
  const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
  if (!same(h1, want) && !same(h2, want)) return null;
  /* Подпись без даты не истекает никогда — такие не принимаем; старше суток или из будущего — тоже. */
  const authDate = Number(p.get("auth_date") ?? 0);
  const age = Date.now() / 1000 - authDate;
  if (!authDate || !Number.isFinite(authDate) || age > 86400 || age < -300) return null;
  try {
    const user = JSON.parse(p.get("user") ?? "null");
    if (!user?.id) return null;
    const name = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
    return { id: Number(user.id), name, username: user.username };
  } catch { return null; }
}

async function readReceipt(b64: string, mime: string, ccy = "UZS") {
  // сумы — прежняя подсказка слово в слово (так чеки Payme/Uzum распознавались и раньше); доллары — общая с ботом
  const prompt = ccy === "USD" ? receiptPrompt("USD") : "На изображении — чек о переводе денег (Payme, Uzum или банк Узбекистана). " + "Извлеки поля и верни ТОЛЬКО JSON, без пояснений и markdown:\n" + '{"amount": число сум без пробелов или null, ' + '"receipt_no": "номер чека/транзакции" или null, ' + '"paid_at": "ISO 8601 дата-время" или null, ' + '"card_last4": "последние 4 цифры карты ПОЛУЧАТЕЛЯ" или null, ' + '"provider": "payme"|"uzum"|"other"|null}';
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": AI_KEY, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model: VISION_MODEL, max_tokens: ccy === "USD" ? 500 : 400, messages: [{ role: "user", content: [ { type: "image", source: { type: "base64", media_type: mime, data: b64 } }, { type: "text", text: prompt } ] }] }) }).then(x => x.json());
    const txt = (r?.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("").replace(/```json|```/g, "").trim();
    return JSON.parse(txt);
  } catch (_e) { return { amount: null, receipt_no: null, paid_at: null, card_last4: null, provider: null, _error: true }; }
}

async function bankMatched(amount: number, orderId: string) {
  const { data } = await db.from("bank_events").select("id").eq("amount", amount).eq("matched", false).limit(1);
  if (!data?.length) return false;
  await db.from("bank_events").update({ matched: true, order_id: orderId }).eq("id", data[0].id);
  return true;
}

async function notifyAdmin(order: Record<string, any>, v: Record<string, any>, checks: Record<string, boolean>, S: Record<string, any>, imgB64?: string, imgMime?: string,
  am: { ok: boolean; how: string; usd?: number } = { ok: false, how: "none" }, fx: Record<string, number> = {}) {
  const admin = Number(S.pay_admin_chat ?? 0);
  if (!admin) return;
  const ok = (b: boolean) => b ? "🟢" : "🔴";
  const totalChecks = [checks.amount, checks.receipt, checks.card, checks.fresh, checks.after].filter(Boolean).length;
  const badge = totalChecks === 5 ? "✅ Всё сходится" : (totalChecks >= 3 ? "⚠️ Есть расхождения" : "🔴 Требует внимания");
  const kind = order.renew_agency_id ? "🔄 Продление/смена тарифа" : "🆕 Новый кабинет";
  const caption =
    `💳 <b>Оплата на проверку</b>\n` +
    `<i>${kind} · ${badge}</i>\n\n` +
    `🏢 <b>${escT(order.ag_name)}</b>\n` +
    `🔗 <code>${escT(order.ag_slug)}</code>\n` +
    `👤 ${escT(order.owner_name)}${order.owner_phone ? " · " + escT(order.owner_phone) : ""}\n` +
    `📦 Тариф: <b>${escT(order.tariff_name)}</b>${Number(order.months) > 1 ? ` · <b>${Number(order.months)} мес</b>` : ""}\n\n` +
    `💰 <b>Сумма</b>\n` +
    (order.currency === "USD"
      ? `   Ожидали: <b>${fmtMoney(order.amount, "USD")}</b> ${escT(approxLocal(order.amount, String(order.country || ""), fx))} · ${escT(COUNTRIES[countryOf(String(order.country || "XX"))].name)}\n` +
        `   В чеке:  <b>${escT(receiptAmountText(v))}</b>${am.how === "approx" && am.usd != null ? " ≈ " + fmtMoney(am.usd, "USD") + " по курсу ЦБ" : ""}\n\n`
      : `   Ожидали: <b>${money(Number(order.amount))}</b> сум\n` +
        `   В чеке:  <b>${v.amount ? money(Number(v.amount)) : "—"}</b> сум\n\n`) +
    `🔍 <b>Проверка чека</b>\n` +
    `${am.how === "approx" ? (am.ok ? "🟡" : "🔴") : ok(checks.amount)}  сумма${am.how === "approx" ? " (по курсу, сверьте поступление в $)" : ""}\n` +
    `${ok(checks.receipt)}  № чека <code>${escT(v.receipt_no ?? "—")}</code>\n` +
    `${ok(checks.card)}  карта получателя\n` +
    `${ok(checks.fresh)}  свежий чек\n` +
    `${ok(checks.after)}  после заказа\n\n` +
    `🕒 ${escT(v.paid_at ?? "время не распознано")}`;
  const markup = { reply_markup: { inline_keyboard: [
    [{ text: "✅ Подтвердить оплату", callback_data: `ok:${order.id}` }],
    [{ text: "❌ Отклонить", callback_data: `no:${order.id}` }],
  ] } };
  if (imgB64 && imgMime) {
    try {
      const bin = atob(imgB64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const fd = new FormData();
      fd.append("chat_id", String(admin));
      fd.append("caption", caption.slice(0, 1020));
      fd.append("parse_mode", "HTML");
      fd.append("reply_markup", JSON.stringify(markup.reply_markup));
      fd.append("photo", new Blob([bytes], { type: imgMime }), "receipt." + (imgMime.split("/")[1] || "jpg"));
      const r = await fetch(`${TG}/sendPhoto`, { method: "POST", body: fd }).then(x => x.json()).catch(() => null);
      if (r?.ok) return;
    } catch (_) { /* fallback ниже */ }
  }
  await send(admin, caption, markup);
}

function genPass(len = 10): string {
  const abc = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = new Uint8Array(len); crypto.getRandomValues(buf);
  return Array.from(buf, (b) => abc[b % abc.length]).join("");
}
function credsBlock(host: string, login: string, pass: string): string {
  return `🔗 Кабинет: <code>${host}</code>\n👤 Логин: <code>${login}</code>\n🔑 Пароль: <code>${pass}</code>`;
}

async function provision(order: Record<string, any>, by = "auto"): Promise<{ invite_url: string; login: string; ag_name: string; paid_until: string; access_login: string; access_pass: string } | null> {
  if (order.status === "provisioned") return null;
  const login = String(order.ag_slug);
  const email = `${login}@${order.ag_slug}.triada.app`;
  const tmp = genPass();
  let pErr: string | null = null;
  try {
    const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const r = await fetch(`${SB_URL}/functions/v1/provision-agency`, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SRK}`, "apikey": SRK }, body: JSON.stringify({ email, password: tmp, login, agency: { name: order.ag_name, slug: order.ag_slug, plan: order.tariff_key, accent: "#37E6C8", logo_url: "", owner_name: order.owner_name } }) });
    if (!r.ok) { const t = await r.text().catch(() => ""); pErr = `HTTP ${r.status} ${t}`.slice(0, 300); }
  } catch (e) { pErr = String(e); }
  if (pErr) {
    const S = await settings();
    const admin = Number(S.pay_admin_chat ?? 0);
    if (admin) await send(admin, `⚠️ Не удалось создать агентство <b>${order.ag_slug}</b>: ${pErr}`);
    await send(Number(order.tg_chat_id), "Оплата принята, но при создании кабинета возникла ошибка. Мы уже разбираемся.");
    return null;
  }
  const { data: ag } = await db.from("agencies").select("id").eq("slug", order.ag_slug).maybeSingle();
  const { data: pf } = await db.from("profiles").select("id").eq("agency_id", ag?.id).eq("role", "agency_owner").limit(1).maybeSingle();
  const paidUntil = paidUntilFor(order.months);   // квартал — 90 дней
  const oc = order.currency === "USD" ? countryOf(order.country || "XX") : "UZ";   // продления — в той же валюте
  await db.from("agencies").update({ status: "active", paid_until: paidUntil, tg_owner_chat: order.tg_chat_id, access_login: email, access_pass: tmp,
    billing_country: oc, billing_currency: currencyOf(oc) }).eq("id", ag?.id);
  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  await db.from("agency_invites").insert({ token, agency_id: ag?.id, user_id: pf?.id, login, order_id: order.id, expires_at: new Date(Date.now() + 24 * 3600e3).toISOString() });
  await db.from("orders").update({ status: "provisioned", agency_id: ag?.id, confirmed_by: by, confirmed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", order.id);
  await db.from("tg_sessions").upsert({ chat_id: Number(order.tg_chat_id), step: null, data: {}, order_id: null, updated_at: new Date().toISOString() });
  const S = await settings();
  const host = String(S.pay_host ?? "https://detroyd.com");
  const invite_url = `${host}/#invite=${token}`;
  await send(Number(order.tg_chat_id), `✅ <b>Кабинет «${order.ag_name}» создан!</b>\n\n` + `<b>Данные для входа</b> — нажми, чтобы скопировать:\n` + credsBlock(host, email, tmp) + `\n\nОплачено до: <b>${paidUntil}</b>\n\n💾 Доступы сохранены — открыть их в боте: /dostup`);
  return { invite_url, login, ag_name: String(order.ag_name), paid_until: paidUntil, access_login: email, access_pass: tmp };
}

// ═══════════════════════════════════════════════════════════════════════════
// RENEW / UPGRADE / DOWNGRADE: единая точка обновления agencies.
// Читает pay_intent (если есть), классифицирует kind.
// Финальная валидация через validate_billing_change RPC — защита от подмены на этапе оплаты.
// Тариф и срок применяет БД (billing_apply_payment) — та же формула, что у бота tg-pay:
//   • продление того же тарифа → срок продлевается от max(сегодня, paid_until)
//   • переход на другой тариф  → остаток старого тарифа сгорает, отсчёт с сегодня
// ═══════════════════════════════════════════════════════════════════════════
async function renewFulfill(order: Record<string, any>, by = "auto"): Promise<{ renewed: true; ag_name: string; login: string; paid_until: string; plan_changed: boolean; new_plan?: string } | null> {
  if (order.status === "provisioned") return null;
  const { data: ag } = await db.from("agencies").select("id,name,slug,paid_until,plan").eq("id", order.renew_agency_id).maybeSingle();
  if (!ag) { await send(Number(order.tg_chat_id), "Оплата принята, но агентство для продления не найдено. Мы уже разбираемся."); return null; }

  // 1. Читаем pay_intent (источник правды: kind + target)
  let intent: Record<string, any> | null = null;
  let months = 1;
  if (order.pay_intent_id) {
    const { data: pi } = await db.from("pay_intents").select("*").eq("id", order.pay_intent_id).maybeSingle();
    intent = pi ?? null;
    if (pi?.months && pi.months > 0) months = Math.max(1, Math.min(12, Math.round(Number(pi.months))));   // как в цене счёта: 1..12
  }

  // 2. Определяем kind: приоритет — pay_intent, fallback — сравнение order.tariff_key vs ag.plan
  const intentKind = intent?.kind as string | undefined;
  const targetKey = String(intent?.target_tariff_key || order.tariff_key || ag.plan);
  let kind = intentKind || (targetKey === ag.plan ? "renew" : "upgrade");
  if (!["renew","upgrade","downgrade"].includes(kind)) kind = "renew";

  // 3. Финальная валидация (для non-renew): re-check лимитов на момент подтверждения
  //    (мог измениться active_projects за время между intent и оплатой)
  if (kind !== "renew") {
    try {
      await db.rpc("validate_billing_change", { p_agency_id: ag.id, p_kind: kind, p_target_tariff_key: targetKey });
    } catch (e: any) {
      const S = await settings();
      const admin = Number(S.pay_admin_chat ?? 0);
      const msg = String(e?.message || e);
      if (admin) await send(admin, `⚠️ <b>${ag.slug}</b>: смена тарифа отклонена валидатором на этапе выдачи: ${msg}`);
      await send(Number(order.tg_chat_id), `Оплата принята, но смена тарифа не выполнилась: ${msg}\n\nДеньги будут возвращены — свяжитесь с DETROYD.`);
      return null;
    }
  }

  // 4. ★ АТОМАРНОСТЬ: сначала «захватываем» order — переводим в provisioned только если
  //    он ещё НЕ provisioned. Защита от двойного применения (админ нажал дважды,
  //    bank-hook пришёл повторно, ретрай сети) — иначе срок сдвинулся бы дважды.
  const nowIso = new Date().toISOString();
  const { data: claimed, error: claimErr } = await db.from("orders").update({
    status: "provisioned", agency_id: ag.id, confirmed_by: by, confirmed_at: nowIso, updated_at: nowIso,
  }).eq("id", order.id).neq("status", "provisioned").select("id").maybeSingle();
  if (claimErr) { console.error("renewFulfill: claim failed", order.id, claimErr); return null; }
  if (!claimed) {
    // Уже обработан другим процессом — идемпотентно отдаём текущее состояние, без второго сдвига срока.
    console.warn("renewFulfill: order already provisioned, skipping apply", order.id);
    const { data: agNow } = await db.from("agencies").select("plan,paid_until").eq("id", ag.id).maybeSingle();
    return { renewed: true, ag_name: String(ag.name), login: String(ag.slug), paid_until: String(agNow?.paid_until ?? ag.paid_until ?? ""), plan_changed: false };
  }

  // 5. Тариф + срок — одной транзакцией в БД (SELECT ... FOR UPDATE внутри)
  const { data: applied, error: applyErr } = await db.rpc("billing_apply_payment", {
    p_agency_id: ag.id, p_target_tariff_key: targetKey, p_months: months,
  });
  const res: Record<string, any> | null = Array.isArray(applied) ? (applied[0] ?? null) : (applied ?? null);
  if (applyErr || !res) {
    console.error("renewFulfill: billing_apply_payment failed after claim, rolling back", order.id, applyErr);
    await db.from("orders").update({ status: "receipt", confirmed_by: null, confirmed_at: null, updated_at: new Date().toISOString() }).eq("id", order.id);
    await send(Number(order.tg_chat_id), "Оплата принята, но продление не применилось. Мы уже разбираемся — доступ включим вручную.");
    return null;
  }
  if (res.warn) console.error("renewFulfill: billing warn", order.id, res.warn);
  const paidUntil = String(res.paid_until);
  const planChanged = !!res.plan_changed;
  const dropped = Number(res.days_dropped || 0);

  if (order.pay_intent_id) {
    await db.from("pay_intents").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", order.pay_intent_id);
  }
  await db.from("tg_sessions").upsert({ chat_id: Number(order.tg_chat_id), step: null, data: {}, order_id: null, updated_at: new Date().toISOString() });

  const label = kind === "upgrade" ? "Тариф повышен" : kind === "downgrade" ? "Тариф понижен" : "Подписка продлена";
  const planLine = planChanged ? `\nНовый тариф: <b>${order.tariff_name || targetKey}</b>` : "";
  // Честно проговариваем сброс срока: при смене тарифа остаток старого не переносится.
  const dropLine = (planChanged && dropped > 0)
    ? `\n<i>Срок прежнего тарифа (${dropped} ${plRu(dropped, "день", "дня", "дней")}) закрыт — новый тариф считается с сегодня.</i>` : "";
  await send(Number(order.tg_chat_id), `<b>${label} ✅</b>\n\nАгентство: <b>${ag.name}</b>\nЛогин: <code>${ag.slug}</code>${planLine}\nОплачено до: <b>${paidUntil}</b>${dropLine}\n\nСпасибо! Доступ активен.`);
  return { renewed: true, ag_name: String(ag.name), login: String(ag.slug), paid_until: paidUntil, plan_changed: planChanged, new_plan: planChanged ? String(res.plan) : undefined };
}

// ═══════════════════════════════════════════════════════════════════════════
// ACTIONS
// ═══════════════════════════════════════════════════════════════════════════

async function actInit(u: TgUser) {
  const S = await settings();
  const { data: tariffs } = await db.from("tariffs").select("*").order("sort");
  const payable = (tariffs ?? []).filter((t: any) => typeof t.price === "number" && t.price > 0 && Number(t.sort ?? 0) < 99 && !t.limits?.is_trial).map((t: any) => ({ key: t.key, name: t.name, price: t.price,
    quarterly_price: t.quarterly_price ?? null, price_usd: t.price_usd ?? null, quarterly_price_usd: t.quarterly_price_usd ?? null, per: t.per || "мес", popular: !!t.popular, desc: descFromFeatures(t.features), projects_limit: Number(t.limits?.projects || 0) || null }));
  const { data: last } = await db.from("orders").select("*").eq("tg_chat_id", u.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  let resume: Record<string, unknown> | null = null;
  if (last && (last.status === "pending" || last.status === "receipt") && new Date(last.expires_at) > new Date()) {
    resume = { order_id: last.id, amount: last.amount, tail: last.tail, months: monthsOf(last.months), slug: last.ag_slug, tariff_name: last.tariff_name, tariff_key: last.tariff_key, base_amount: last.base_amount, status: last.status,
      ...payInfo(last, S, last.currency === "USD" ? await getFx() : {}) };
  }
  const { data: ags } = await db.from("agencies").select("id,name,slug,status,plan,paid_until,mrr,logo_url,created_at,access_login,access_pass,billing_country").eq("tg_owner_chat", u.id).order("created_at", { ascending: false });
  let agencies: unknown[] = [];
  if (ags?.length) {
    const ids = ags.map((a: any) => a.id);
    const [{ data: pr }, { data: pf }] = await Promise.all([ db.from("projects").select("agency_id,mrr").in("agency_id", ids), db.from("profiles").select("agency_id,role").in("agency_id", ids) ]);
    const pc: Record<string, number> = {}, tc: Record<string, number> = {}, mc: Record<string, number> = {};
    (pr ?? []).forEach((r: any) => { pc[r.agency_id] = (pc[r.agency_id] || 0) + 1; mc[r.agency_id] = (mc[r.agency_id] || 0) + Number(r.mrr || 0); });
    (pf ?? []).forEach((r: any) => { if (r.role !== "client") tc[r.agency_id] = (tc[r.agency_id] || 0) + 1; });
    const tmap: Record<string, string> = {};
    (tariffs ?? []).forEach((t: any) => { tmap[t.key] = t.name; });
    // Для каждого агентства — plan_options (список тарифов с kind/allowed/reason)
    const planOpts: Record<string, unknown[]> = {};
    await Promise.all(ids.map(async (id: string) => {
      try {
        const { data: opts } = await db.rpc("billing_options", { p_agency_id: id });
        planOpts[id] = opts || [];
      } catch (_e) { planOpts[id] = []; }
    }));
    agencies = ags.map((a: any) => ({
      id: a.id, name: a.name, login: a.slug, status: a.status, plan: a.plan,
      tariff_name: tmap[a.plan] || a.plan, paid_until: a.paid_until, days_left: daysLeft(a.paid_until),
      projects_count: pc[a.id] || 0, team_count: tc[a.id] || 0, mrr: mc[a.id] || 0,
      logo_url: a.logo_url || "", access_login: a.access_login || `${a.slug}@${a.slug}.triada.app`, access_pass: a.access_pass || "",
      plan_options: planOpts[a.id] || [], billing_country: a.billing_country || "UZ",
    }));
  }
  const usd = usdEnabled(S, (tariffs ?? []).filter((t: any) => Number(t.sort ?? 0) < 99));
  // долларовая касса — внутри pay: страница хранит его в ST.pay, и скрипт mini-pay.mjs берёт оттуда
  const billing = { usd, fx: usd ? await getFx() : {}, countries: Object.fromEntries(Object.entries(COUNTRIES).map(([k, c]) => [k, { name: c.name, flag: c.flag, ccy: c.ccy, local: c.local, how: c.how || "" }])) };
  return json({ tariffs: payable, pay: { card: S.pay_card ?? "", holder: S.pay_holder ?? "", host: S.pay_host ?? "", domain: S.domain ?? "detroyd.app", billing }, user: { name: u.name, username: u.username ?? null }, agencies, resume });
}

async function actAgency(u: TgUser, body: Record<string, any>) {
  const { data: a } = await db.from("agencies").select("*").eq("id", body.agency_id).maybeSingle();
  if (!a || Number(a.tg_owner_chat) !== u.id) return json({ error: "Нет доступа к агентству" }, 403);
  const [{ data: projects }, { data: team }, { data: t }, { data: pays }, { data: planOpts }] = await Promise.all([
    db.from("projects").select("id,name,category,service,health,pct,status,mrr,stages_done,stages_total,logo_url").eq("agency_id", a.id).order("created_at", { ascending: false }),
    db.from("profiles").select("id,full_name,role,role_title,dept,phone,is_pm,avatar_url,color,tg_user_id,tg_username").eq("agency_id", a.id).neq("role", "client").order("is_pm", { ascending: false }),
    db.from("tariffs").select("name").eq("key", a.plan).maybeSingle(),
    db.from("orders").select("created_at,confirmed_at,tariff_name,amount,currency,status,renew_agency_id").eq("agency_id", a.id).order("created_at", { ascending: false }).limit(20),
    db.rpc("billing_options", { p_agency_id: a.id }),
  ]);
  const payments = (pays ?? []).map((o: any) => ({ date: String(o.confirmed_at || o.created_at || "").slice(0, 10), tariff_name: o.tariff_name,
    // страница подписывает сумму «сум» — долларовый платёж отдаём без amount, а текстом (его ставит mini-pay)
    ...(o.currency === "USD" ? { amount: null, amount_text: fmtMoney(o.amount, "USD") } : { amount: o.amount }), status: o.status, kind: o.renew_agency_id ? "renew" : "new" }));
  const sumMrr = (projects ?? []).reduce((s: number, p: any) => s + Number(p.mrr || 0), 0);
  return json({ agency: { id: a.id, name: a.name, login: a.slug, status: a.status, plan: a.plan, tariff_name: t?.name || a.plan, paid_until: a.paid_until, days_left: daysLeft(a.paid_until), mrr: sumMrr, created_at: a.created_at, logo_url: a.logo_url || "", access_login: a.access_login || `${a.slug}@${a.slug}.triada.app`, access_pass: a.access_pass || "", plan_options: planOpts || [] }, projects: projects ?? [], team: team ?? [], payments });
}

async function actProject(u: TgUser, body: Record<string, any>) {
  const { data: p } = await db.from("projects").select("*").eq("id", body.project_id).maybeSingle();
  if (!p) return json({ error: "Проект не найден" }, 404);
  const { data: own } = await db.from("agencies").select("id").eq("id", p.agency_id).eq("tg_owner_chat", u.id).maybeSingle();
  if (!own) return json({ error: "Нет доступа к проекту" }, 403);
  const [{ data: brief }, { data: reports }, { data: cp }, { data: contract }] = await Promise.all([
    db.from("project_briefs").select("fields,answers").eq("project_id", p.id).maybeSingle(),
    db.from("reports").select("title,kind,published_at").eq("project_id", p.id).order("published_at", { ascending: false }).limit(12),
    db.from("content_plans").select("data,updated_at").eq("project_id", p.id).maybeSingle(),
    db.from("project_contracts").select("start_date,end_date").eq("project_id", p.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const briefArr: { q: string; a: string }[] = [];
  try {
    const bs = (brief as any)?.fields?.briefs; const ans = (brief as any)?.answers || {};
    if (Array.isArray(bs)) for (const b of bs) {
      const aid = ans[b.id] || {};
      for (const f of (b.fields || [])) {
        const val = aid[f.id];
        const sval = Array.isArray(val) ? val.filter(Boolean).join(", ") : (val == null ? "" : String(val));
        if (f.label && sval.trim()) briefArr.push({ q: String(f.label), a: sval });
      }
    }
  } catch (_e) { /* */ }
  let cpCount = 0;
  try { const sh = (cp as any)?.data?.sheets; if (Array.isArray(sh)) cpCount = sh.length; } catch (_e) { /* */ }
  return json({ project: { id: p.id, name: p.name, category: p.category, service: p.service, health: p.health, pct: p.pct, status: p.status, mrr: p.mrr || 0, cost: p.cost || 0, stages_done: p.stages_done, stages_total: p.stages_total, tariff: p.tariff, note: p.note, contacts: p.contacts || {}, logo_url: p.logo_url || "", tg_chat_id: p.tg_chat_id, contract: contract || null }, brief: briefArr, reports: reports ?? [], content_plan_count: cpCount, content_plan_updated: (cp as any)?.updated_at || null });
}

async function actOrder(u: TgUser, body: Record<string, any>) {
  // продаются только видимые тарифы (sort < 99) и не пробные — как в кабинете
  const { data: t } = await db.from("tariffs").select("*").eq("key", body.tariff_key).lt("sort", 99).maybeSingle();
  if (!t || typeof t.price !== "number" || t.price <= 0 || t.limits?.is_trial) return json({ error: "Тариф не найден" }, 400);
  const name = String(body.ag_name ?? "").trim().slice(0, 60);
  if (name.length < 2) return json({ error: "Укажите название агентства" }, 400);
  let base = slugify(String(body.ag_slug ?? "") || name);
  if (base.length < 3) base = slugify(name);
  if (base.length < 3) base = "agency";
  const slug = await uniqueSlug(base);
  const oname = (String(body.owner_name ?? "").trim().slice(0, 60)) || "Владелец";
  const ophone = String(body.owner_phone ?? "").trim().slice(0, 30);
  // страна оплаты: Узбекистан — сумы; остальные — доллары, если долларовая касса включена
  const S0 = await settings();
  const usd = await usdOn(S0);
  const country = usd ? countryOf(body.country) : "UZ";
  const ccy = currencyOf(country);
  const months = monthsOf(body.months);          // месяц или квартал (плати за 2 — получи 3 месяца)
  const basePrice = tariffPrice(t, ccy, months);
  if (basePrice == null) return json({ error: "Этот тариф пока не продаётся в долларах. Выберите другой." }, 400);
  const ins = await insertOrderUnique({ tg_chat_id: u.id, tg_user_id: u.id, tg_username: u.username ?? null, tariff_key: t.key, tariff_name: t.name, country, months,
    ag_name: name, ag_slug: slug, owner_name: oname, owner_phone: ophone, status: "pending", expires_at: new Date(Date.now() + ORDER_TTL * 60000).toISOString() }, basePrice, ccy);
  if (!ins.order) return json({ error: ins.noAmount ? "Не удалось сформировать счёт. Попробуйте через минуту." : "Не удалось создать заказ" }, 500);
  const order = ins.order, amount = order.amount, tail = order.tail;
  await db.from("tg_sessions").upsert({ chat_id: u.id, step: "wait_pay", order_id: order.id, updated_at: new Date().toISOString(), data: { tariff_key: t.key, tariff_name: t.name, base_amount: basePrice, months, ag_name: name, ag_slug: slug, owner_name: oname, owner_phone: ophone } });
  return json({ order_id: order.id, amount, tail, slug, tariff_name: t.name, months, ...payInfo(order, S0, ccy === "USD" ? await getFx() : {}) });
}

// ═══════════════════════════════════════════════════════════════════════════
// RENEW/UPGRADE/DOWNGRADE: одна точка входа. Backend определяет kind,
// проверяет допустимость (лимиты для downgrade), создаёт pay_intent + order.
// UI не решает kind — только выбирает target tariff.
// ═══════════════════════════════════════════════════════════════════════════
function nano10(): string {
  const abc = "0123456789abcdefghjkmnpqrstuvwxyz";
  const buf = new Uint8Array(10); crypto.getRandomValues(buf);
  return Array.from(buf, (b) => abc[b % abc.length]).join("");
}
function friendlyBillingError(msg: string): string {
  if (/BILLING_RENEW_TARIFF_MISMATCH/.test(msg)) return "Продлить можно только текущий тариф. Для смены — выберите другой тариф в этом же списке (система сама определит upgrade/downgrade).";
  if (/BILLING_DOWNGRADE_LIMIT/.test(msg)) {
    // сырой формат: 'BILLING_DOWNGRADE_LIMIT: у агентства активных проектов X — превышает лимит тарифа Y (N). Закройте лишние проекты или выберите тариф с большим лимитом.'
    const m = msg.match(/активных проектов[^—]*—[^\.]*/);
    return "Не удаётся спуститься: " + (m ? m[0] : "у вас больше активных проектов, чем позволяет тариф") + ". Закройте лишние проекты или выберите тариф с большим лимитом.";
  }
  if (/BILLING_NOT_UPGRADE/.test(msg)) return "Это не апгрейд: у выбранного тарифа лимит проектов не выше текущего.";
  if (/BILLING_NOT_DOWNGRADE/.test(msg)) return "Это не downgrade: у выбранного тарифа лимит проектов не ниже текущего.";
  if (/BILLING_SAME_TARIFF/.test(msg)) return "Это тот же тариф — используйте продление.";
  if (/BILLING_INVALID/.test(msg)) return "Неверные параметры смены тарифа.";
  return msg;
}
async function actRenew(u: TgUser, body: Record<string, any>) {
  const { data: a } = await db.from("agencies").select("*").eq("id", body.agency_id).maybeSingle();
  if (!a || Number(a.tg_owner_chat) !== u.id) return json({ error: "Нет доступа к агентству" }, 403);

  // страна оплаты: владелец может сменить её здесь же (Узбекистан — сумы, остальные — доллары, если касса включена).
  // В агентство записываем только после того, как заказ создан, — неудачная попытка страну не меняет.
  const S0 = await settings();
  const usd = await usdOn(S0);
  const wantCc = body.country ? countryOf(body.country) : countryOf(a.billing_country || "UZ");
  const newCc = (wantCc !== "UZ" && !usd) ? countryOf(a.billing_country || "UZ") : wantCc;
  const ccy = currencyOf(newCc) === "USD" && usd ? "USD" : "UZS";
  const payCc = ccy === "USD" ? newCc : "UZ";

  const targetKey = String(body.tariff_key || a.plan);
  const { data: t } = await db.from("tariffs").select("*").eq("key", targetKey).maybeSingle();
  if (!t || typeof t.price !== "number" || t.price <= 0) return json({ error: "Тариф не найден или требует индивидуального договора. Свяжитесь с DETROYD." }, 400);
  // скрытый (sort ≥ 99) или пробный тариф — только продление того, что уже стоит у агентства
  if ((Number(t.sort ?? 0) >= 99 || t.limits?.is_trial) && t.key !== a.plan) return json({ error: "Этот тариф недоступен для покупки. Выберите другой." }, 400);

  // 1. Автоматическая классификация kind
  const { data: kindRaw, error: kindErr } = await db.rpc("billing_classify", { p_agency_id: a.id, p_target_tariff_key: targetKey });
  if (kindErr) return json({ error: "Не удалось определить тип операции: " + kindErr.message }, 500);
  const kind = String(kindRaw || "");
  if (!["renew","upgrade","downgrade"].includes(kind)) return json({ error: "Неверный тариф или конфигурация" }, 400);

  // 2. Валидация (для downgrade — проверяет лимиты)
  try {
    await db.rpc("validate_billing_change", { p_agency_id: a.id, p_kind: kind, p_target_tariff_key: targetKey });
  } catch (e: any) {
    return json({ error: friendlyBillingError(String(e?.message || e)), kind }, 409);
  }

  // 3. Сумма. Квартальный бонус (months=3): плати за 2 — получи 3 месяца доступа.
  // basePrice = quarterly_price (обычно = price × 2). paid_until на сервере = months*30 = 90 дней.
  // Если у тарифа нет quarterly_price — фолбэк на price*months (без бонуса).
  // Разрешаем месяц (1) или квартал (3). Другие значения приводим к 1.
  const rawMonths = Number(body.months) || 1;
  const months = (rawMonths === 3) ? 3 : 1;
  const basePrice = tariffPrice(t, ccy, months);
  if (basePrice == null) return json({ error: "Этот тариф пока не продаётся в долларах. Выберите другой или напишите в DETROYD." }, 400);

  // 4. Создаём pay_intent (триггер валидатора применится ещё раз — двойная защита)
  let intentId: string | null = null;
  try {
    const { data: intent, error: intentErr } = await db.from("pay_intents").insert({
      code: nano10(), agency_id: a.id, kind,
      from_tariff_key: a.plan, target_tariff_key: targetKey,
      months, amount_expected: basePrice, currency: ccy, status: "claimed", claimed_at: new Date().toISOString(),
    }).select().single();
    if (intentErr) throw intentErr;
    intentId = intent.id;
  } catch (e: any) {
    return json({ error: friendlyBillingError(String(e?.message || e)), kind }, 409);
  }

  // 5. Order → линкуем с pay_intent
  const ins = await insertOrderUnique({
    tg_chat_id: u.id, tg_user_id: u.id, tg_username: u.username ?? null,
    tariff_key: t.key, tariff_name: t.name,
    ag_name: a.name, ag_slug: a.slug, owner_name: a.owner_name ?? "Владелец", owner_phone: "",
    status: "pending", renew_agency_id: a.id, agency_id: a.id, pay_intent_id: intentId, months,
    country: payCc,
    expires_at: new Date(Date.now() + ORDER_TTL * 60000).toISOString(),
  }, basePrice, ccy);
  if (!ins.order) return json({ error: ins.noAmount ? "Не удалось сформировать счёт. Попробуйте через минуту." : "Не удалось создать заказ" }, 500);
  const order = ins.order, amount = order.amount, tail = order.tail;
  if (payCc !== countryOf(a.billing_country || "UZ")) {
    await db.from("agencies").update({ billing_country: payCc, billing_currency: currencyOf(payCc) }).eq("id", a.id);
  }

  // 6. Линкуем order с intent
  if (intentId) await db.from("pay_intents").update({ order_id: order.id }).eq("id", intentId);

  await db.from("tg_sessions").upsert({ chat_id: u.id, step: "wait_pay", order_id: order.id, updated_at: new Date().toISOString(), data: { tariff_key: t.key, tariff_name: t.name, base_amount: basePrice, ag_name: a.name, ag_slug: a.slug, renew_agency_id: a.id, kind } });
  const S = await settings();
  // days_reset — сколько дней текущего тарифа сгорит при смене (для честного предупреждения в UI).
  const dLeft = daysLeft(a.paid_until);
  const daysReset = (kind !== "renew" && dLeft != null && dLeft > 0) ? dLeft : 0;
  return json({ order_id: order.id, amount, tail, slug: a.slug, tariff_name: t.name, renew: true, kind, months, days_reset: daysReset,
    ...payInfo(order, S, ccy === "USD" ? await getFx() : {}) });
}

async function actReceipt(u: TgUser, body: Record<string, any>) {
  const { data: order } = await db.from("orders").select("*").eq("id", body.order_id).maybeSingle();
  if (!order) return json({ error: "Заказ не найден" }, 404);
  if (Number(order.tg_chat_id) !== u.id) return json({ error: "forbidden" }, 403);
  if (order.status === "provisioned") return json({ verdict: "provisioned", message: "Этот заказ уже оплачен." });
  if (new Date(order.expires_at) < new Date() && order.status === "pending") return json({ verdict: "error", message: "Счёт истёк. Вернитесь в бот и наберите /start." });
  const raw = String(body.image ?? "");
  const b64 = raw.replace(/^data:[^,]+,/, "");
  if (!b64) return json({ error: "Пустое изображение" }, 400);
  let mime = "image/jpeg";
  const m = raw.match(/^data:(image\/(?:jpeg|png|webp|gif))/i);
  if (m) mime = m[1].toLowerCase();
  else if (body.mime && /^image\/(jpeg|png|webp|gif)$/i.test(body.mime)) mime = String(body.mime).toLowerCase();
  const ccy = order.currency === "USD" ? "USD" : "UZS";
  const vision = await readReceipt(b64, mime, ccy);
  const S = await settings();
  const fx = ccy === "USD" ? await getFx() : {};
  const am = amountCheck(order, vision, fx);   // сумы — до сума; доллары — до цента или по курсу ЦБ ±3% (решает человек)
  const wantLast4 = String((payCard(S, ccy) || { card: "" }).card).replace(/\D/g, "").slice(-4);
  const checks = { amount: am.ok && am.how === "exact", receipt: !!vision.receipt_no, card: !wantLast4 || !vision.card_last4 || vision.card_last4 === wantLast4, fresh: !vision.paid_at || (Date.now() - new Date(vision.paid_at).getTime()) < RECEIPT_MAX_AGE_H * 3600e3, after: !vision.paid_at || new Date(vision.paid_at) >= new Date(new Date(order.created_at).getTime() - 3600e3) };
  let dup = false;
  if (vision.receipt_no) { const { data: seen } = await db.from("payment_receipts").select("id").eq("receipt_no", vision.receipt_no).maybeSingle(); dup = !!seen; }
  const allOk = checks.amount && checks.receipt && checks.card && checks.fresh && checks.after && !dup;
  const verdict = dup ? "rejected" : allOk ? "auto_ok" : "needs_review";
  await db.from("payment_receipts").insert({ order_id: order.id, receipt_no: vision.receipt_no ?? null, amount: vision.amount ?? null, currency: vision.currency ?? null, paid_at: vision.paid_at ?? null, card_last4: vision.card_last4 ?? null, provider: vision.provider ?? null, tg_file_id: null, raw: { ...vision, source: "miniapp" }, checks: { ...checks, amount_how: am.how, amount_usd: am.usd ?? null, duplicate: dup }, verdict });
  if (dup) return json({ verdict: "rejected", message: "Этот чек уже был использован. Если это ошибка — напишите в поддержку." });
  await db.from("orders").update({ status: "receipt", updated_at: new Date().toISOString() }).eq("id", order.id);
  // SMS банка приходят только по карте в сумах — долларовый платёж всегда подтверждает человек
  const bankConfirmed = allOk && ccy === "UZS" && await bankMatched(Number(order.amount), order.id);
  if (allOk && bankConfirmed) {
    if (order.renew_agency_id) { const rn = await renewFulfill(order, "auto"); if (rn) return json({ verdict: "renewed", ...rn }); return json({ verdict: "error", message: "Оплата принята, но продление не выполнилось. Мы уже разбираемся." }); }
    const prov = await provision(order, "auto"); if (prov) return json({ verdict: "provisioned", ...prov }); return json({ verdict: "error", message: "Оплата принята, но кабинет не создался. Мы уже разбираемся." });
  }
  await notifyAdmin(order, vision, checks, S, b64, mime, am, fx);
  if (allOk && ccy === "USD") return json({ verdict: "auto_ok", message: "Чек принят и сходится. Платёж в долларах сверяем вручную по поступлению на карту — доступ придёт прямо в этот чат, как только деньги зачислятся." });
  return allOk ? json({ verdict: "auto_ok", message: "Чек принят и сходится. Проверяем поступление — доступ придёт в течение нескольких минут прямо в этот чат." }) : json({ verdict: "needs_review", message: "Чек принят и передан на проверку. Мы свяжемся с вами, доступ придёт в этот чат." });
}

async function actStatus(u: TgUser) {
  const { data: o } = await db.from("orders").select("status,amount,ag_slug").eq("tg_chat_id", u.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return json({ status: o?.status ?? null, amount: o?.amount ?? null, slug: o?.ag_slug ?? null });
}

async function actEmployee(u: TgUser, body: Record<string, any>) {
  const empId = String(body.employee_id ?? "");
  if (!empId) return json({ error: "employee_id" }, 400);
  const { data: p } = await db.from("profiles").select("id,full_name,role,role_title,dept,phone,is_pm,avatar_url,color,tg_user_id,tg_username,agency_id").eq("id", empId).maybeSingle();
  if (!p) return json({ error: "Не найден" }, 404);
  const { data: own } = await db.from("agencies").select("id").eq("id", p.agency_id).eq("tg_owner_chat", u.id).maybeSingle();
  if (!own) return json({ error: "Нет доступа" }, 403);
  const emp = { id: p.id, full_name: p.full_name, role: p.role, role_title: p.role_title, dept: p.dept, phone: p.phone, is_pm: p.is_pm, avatar_url: p.avatar_url, color: p.color, tg_user_id: p.tg_user_id, tg_username: p.tg_username };
  const scores = await computeEmployeeScores(db, p.agency_id, empId);
  return json({ employee: emp, scores });
}

// Отдельный action для UI: показать список доступных смен тарифа + причины блокировок
async function actPlanOptions(u: TgUser, body: Record<string, any>) {
  const { data: a } = await db.from("agencies").select("id,tg_owner_chat,plan,paid_until").eq("id", body.agency_id).maybeSingle();
  if (!a || Number(a.tg_owner_chat) !== u.id) return json({ error: "Нет доступа к агентству" }, 403);
  const { data: opts, error } = await db.rpc("billing_options", { p_agency_id: a.id });
  if (error) return json({ error: error.message }, 500);
  const dLeft = daysLeft(a.paid_until);
  // days_left отдаём отдельно: UI показывает «при смене тарифа сгорит N дней».
  return json({ current_plan: a.plan, days_left: dLeft, options: opts || [] });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: JSON_H });
  if (req.method === "GET") {
    const url = new URL(req.url);
    if (keyOk(url.searchParams.get("publish"))) return new Response(await publishToStorage(), { headers: JSON_H });
    const html = withUsdScript(await getHtml(), MINI_PAY_JS);
    return new Response(html, { headers: { "Content-Type": "text/HTML; charset=utf-8", "Cache-Control": "public, max-age=60", "Access-Control-Allow-Origin": "*" } });
  }
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ error: "bad request" }, 400); }
  const u = await verifyInitData(String(body.initData ?? ""));
  if (!u) return json({ error: "Не удалось подтвердить Telegram-сессию. Откройте приложение через бот." }, 401);
  try {
    switch (body.action) {
      case "init": return await actInit(u);
      case "agency": return await actAgency(u, body);
      case "project": return await actProject(u, body);
      case "order": return await actOrder(u, body);
      case "renew": return await actRenew(u, body);
      case "changePlan": return await actRenew(u, body); // alias — та же логика (kind определяется автоматически)
      case "planOptions": return await actPlanOptions(u, body);
      case "receipt": return await actReceipt(u, body);
      case "status": return await actStatus(u);
      case "employee": return await actEmployee(u, body);
      default: return json({ error: "unknown action" }, 400);
    }
  } catch (e) { console.error("mini", body.action, e); return json({ error: "Внутренняя ошибка. Попробуйте ещё раз." }, 500); }
});
