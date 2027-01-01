// TRIADA · tg-webhook — Groq (текст+Whisper) + TTS: Gemini Puck → ElevenLabs → StreamElements Maxim
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Mp3Encoder } from "https://esm.sh/@breezystack/lamejs@1.2.7";
import { accessOf, buildContext, askAI, fetchHistory, fetchMemory, saveMessage, updateMemory, finBotFor, finBotGate, FIN_BOT_TRUST_HINT } from "./context.ts";
import { isFinanceQ, isMyTasksQ, myTasksEmptyText } from "./access.mjs";
import { seenOnly } from "./seen.mjs";
import { tgWebhookSecret } from "./secret.ts";
import { secretVerdict, acceptUpdate, privateMismatch, acceptMigration } from "./gate.mjs";
import { handleRemind, parseNc } from "./remind.mjs";
import { handleWeek, parseCw } from "./week.mjs";
import { weekLoad } from "../_shared/week.mjs";
import { readyScreen, whoOf as doersOf } from "./answer.mjs";
import { heardHint, listen, sure } from "./ears.mjs";
import { COLS as DM_COLS, answerTo, parseDm, pressed as pressedDm, reply as replyDm } from "../_shared/dm.mjs";
import { heard, parseDr, pressedDr, short, whoOf } from "./create.mjs";
import { labeled, linksOf, wantsCreate } from "./say.mjs";
import { cardScreen, gone, matchTasks, parseTs, pressedTs, statusHeard, stems, wantsStatus } from "./status.mjs";
import { allRows, byIds } from "../_shared/many.mjs";
import { askedAbout, loadContent, loadReport, loadReports, visibleProjects } from "./content.mjs";
import { answerAsked, fit, mayOpen, menuFor, menuSig, parseMn, pressed, questions, showScreen, tasksScreen } from "./menu.mjs";
import { ownerLoad, ownerMoney } from "../tg-cron/owner.mjs";
import { DOT, card, section, spaced } from "../_shared/fmt.mjs";
import { appBtn } from "../_shared/open.mjs";
import { dropWait, handleReviewCallback, handleReviewReply, reviewWaiting, isNotComment, parseRv, rvAckText, type RvDeps } from "./review.ts";
declare const EdgeRuntime: { waitUntil(p: Promise<any>): void } | undefined;

const TG_BOT_TOKEN   = Deno.env.get("TG_BOT_TOKEN")!;
const SB_URL         = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GROQ_API_KEY   = Deno.env.get("GROQ_API_KEY") || "";
const GROQ_MODEL     = Deno.env.get("GROQ_MODEL") || "llama-3.3-70b-versatile";
const STT_MODEL      = Deno.env.get("GROQ_STT_MODEL") || "whisper-large-v3";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") || "";
const GEMINI_TTS_MODEL = Deno.env.get("GEMINI_TTS_MODEL") || "gemini-2.5-flash-preview-tts";
const GEMINI_TTS_MODEL_FB = "gemini-2.5-pro-preview-tts";
const GEMINI_VOICE   = Deno.env.get("GEMINI_TTS_VOICE") || "Puck";
const ELEVEN_API_KEY = Deno.env.get("ELEVEN_API_KEY") || "";
const ELEVEN_VOICE   = Deno.env.get("ELEVEN_VOICE_ID") || "pNInz6obpgDQGcFmaJgB";
const ELEVEN_MODEL   = Deno.env.get("ELEVEN_MODEL") || "eleven_multilingual_v2";
const TTS_VOICE      = Deno.env.get("TTS_VOICE") || "Maxim";
const TG_API = "https://api.telegram.org/bot" + TG_BOT_TOKEN;
/* Номер бота — первая часть токена, до двоеточия. Нужен, чтобы отличить
   «добавили нас» от «добавили любого другого бота». */
const BOT_ID = String(TG_BOT_TOKEN || "").split(":")[0];
const sb = createClient(SB_URL, SB_SERVICE_KEY, { auth: { persistSession: false } });

const esc = (s: any) => String(s ?? "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]!));
const MM = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const fmtDate = (iso: string) => { try { const d = new Date(iso + "T00:00:00"); return d.getDate() + " " + MM[d.getMonth()]; } catch { return iso; } };

/* ——— прикреплённые материалы ———
   К задачам и броням прикрепляют сценарии в Google Документах, таблицы с
   данными, макеты. Бот про них молчал: человек читал «снять три рилса» и шёл
   искать сценарий руками. Теперь ссылка приходит вместе с задачей.
   Формат хранения — [{url, name, type}] в jsonb. */
function attName(a: any): string {
  const n = String(a?.name || "").trim();
  const u = String(a?.url || "");
  if (n && !/^https?:\/\//i.test(n)) return n.slice(0, 60);
  if (/docs\.google\.com\/document/i.test(u))     return "Google Документ";
  if (/docs\.google\.com\/spreadsheets/i.test(u)) return "Google Таблица";
  if (/docs\.google\.com\/presentation/i.test(u)) return "Google Презентация";
  if (/docs\.google\.com\/forms/i.test(u))        return "Google Форма";
  if (/drive\.google\.com/i.test(u))              return "Файл на Диске";
  if (/miro\.com/i.test(u))                       return "Доска Miro";
  if (/figma\.com/i.test(u))                      return "Макет Figma";
  if (/notion\.(so|site)/i.test(u))               return "Notion";
  if (/t\.me|telegram\.me/i.test(u))              return "Telegram";
  if (n) return n.slice(0, 60);
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "Ссылка"; }
}
/* Отдаём готовую строку или пусто. Одна-две ссылки — в строку, больше — списком:
   так карточка не разъезжается, но и ничего не теряется. */
function attBlock(raw: any, label = "Материалы", max = 8): string {
  const arr = Array.isArray(raw) ? raw : [];
  const ok = arr.filter((a: any) => a && typeof a.url === "string" && /^https?:\/\//i.test(a.url));
  if (!ok.length) return "";
  const shown = ok.slice(0, max);
  const links = shown.map((a: any) => "<a href=\"" + esc(a.url) + "\">" + esc(attName(a)) + "</a>");
  const tail = ok.length > shown.length ? " · ещё " + (ok.length - shown.length) : "";
  return links.length <= 2
    ? esc(label) + " — " + links.join(" · ") + esc(tail)
    : esc(label) + ":\n" + links.map((l) => "• " + l).join("\n") + esc(tail);
}

// ——— брони (время по Ташкенту UTC+5) ———
const KIND_MAP: Record<string,{icon:string,name:string}> = {
  shoot:   { icon:"", name:"Съёмка" },
  meeting: { icon:"", name:"Встреча" },
  call:    { icon:"", name:"Звонок" },
  montage: { icon:"", name:"Монтаж" },
  task:    { icon:"", name:"Работа" },
  other:   { icon:"", name:"Событие" },
};
const ROLE_MAP: Record<string,string> = {
  photographer:"фотограф", operator:"оператор", videographer:"видеограф",
  assistant:"ассистент",  director:"режиссёр",  producer:"продюсер",
  stylist:"стилист",      makeup:"визажист",    model:"модель",
  editor:"монтажёр",      designer:"дизайнер",  manager:"менеджер",
};
function tkDate(iso: string) { return new Date(new Date(iso).getTime() + 5*3600*1000); }
function bkDateKey(iso: string) { return tkDate(iso).toISOString().slice(0,10); }
function bkTime(iso: string) { const d = tkDate(iso); return String(d.getUTCHours()).padStart(2,"0") + ":" + String(d.getUTCMinutes()).padStart(2,"0"); }
function bkFmtDate(key: string) { try { const d = new Date(key + "T00:00:00"); return d.getDate() + " " + MM[d.getMonth()]; } catch { return key; } }
function bkRange(startIso: string, endIso: string, allDay: boolean) {
  if (allDay) return "весь день";
  const sd = bkDateKey(startIso), ed = bkDateKey(endIso);
  if (sd === ed) return bkTime(startIso) + " – " + bkTime(endIso);
  return bkFmtDate(sd) + " " + bkTime(startIso) + " – " + bkFmtDate(ed) + " " + bkTime(endIso);
}

const COACH_KB = `БАЗА МЕТОДИК (источник конкретных приёмов; формулируй кратко, адаптируй под цифры сотрудника):
СКОРОСТЬ (время от старта задачи до готово): тайм-боксинг и Помодоро 25/5; WIP-лимит 2–3 задачи «в работе» одновременно (многозадачность крадёт скорость); готовые шаблоны и заготовки под типовые задачи; правило 2 минут для мелочей; дробление большой задачи на подзадачи ≤2ч; батчинг однотипной работы и фокус-слоты без уведомлений.
ВЫРАБОТКА (объём сделанного за период): приоритезация по влиянию — сначала то, что двигает результат; ежедневный минимум задач и стабильный ритм; автоматизация рутины и переиспользование наработок; ранняя эскалация блокеров с утра, а не в конце дня; защищённые слоты глубокой работы без совещаний.
КАЧЕСТВО (доля задач без возврата с проверки): единый чек-лист «Готово значит готово» перед сдачей; самопроверка и вычитка до отправки на ревью; журнал типовых причин возвратов и их системное устранение; уточнение ТЗ до старта, а не после; парное ревью для сложных задач.
НАДЁЖНОСТЬ (доля задач в срок): буфер +20–30% к оценке под риски; реалистичные сроки вместо оптимистичных; предупреждать о риске срыва заранее; разносить дедлайны по календарю, не копить на один день; чек-поинты по подзадачам внутри срока.`;

function scoreEntry(p: any, maxDone: number, minCycle: number | null) {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const avgCycle = p.cycleN ? p.cycleSum / p.cycleN : null;
  const quality = (p.done30 + p.rework30) ? clamp(100 * p.done30 / (p.done30 + p.rework30)) : null;
  const output  = clamp(100 * p.done30 / maxDone);
  const speed   = (avgCycle && minCycle) ? clamp(100 * minCycle / avgCycle) : null;
  const reliab  = p.dueN ? clamp(100 * p.onTime / p.dueN) : null;
  const comps = [speed, output, quality, reliab].filter((v) => v != null) as number[];
  const tpi = comps.length ? Math.round(comps.reduce((a, b) => a + b, 0) / comps.length) : null;
  return { TPI: tpi, скорость: speed, выработка: output, качество: quality, надёжность: reliab };
}
function weakestMetric(sc: any): { key: string; val: number } | null {
  const map: Record<string, number | null> = { скорость: sc.скорость, выработка: sc.выработка, качество: sc.качество, надёжность: sc.надёжность };
  let best: { key: string; val: number } | null = null;
  for (const k of Object.keys(map)) { const v = map[k]; if (v == null) continue; if (best === null || v < best.val) best = { key: k, val: v }; }
  return best;
}

/* Нижние кнопки — по правам человека (menu.mjs). Набор помним по чату там же, где баннер. */
const MENU_BY_CHAT = new Map<string, any>();
const FIN_ON = new Map<string, { on: boolean; at: number }>();                       // включён ли в агентстве раздел «Финансы»: 5 минут
async function finOn(agencyId: string): Promise<boolean> {
  const hit = FIN_ON.get(String(agencyId)); if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.on;
  const { data, error } = await sb.from("agencies").select("modules").eq("id", agencyId).maybeSingle(); if (error) throw new Error("modules " + error.message);
  const on = data?.modules?.finance === true; FIN_ON.set(String(agencyId), { on, at: Date.now() }); return on;
}
/* Права сменились — клавиатура на телефоне остаётся прежней, пока бот не пришлёт новую. Какой набор уже стоит, помнит
   deadline_reminders (bot_menu, подпись набора): другой — присылаем один раз. quiet — клавиатура уйдёт с самим ответом. */
async function syncMenu(prof: any, chatId: number|string, quiet = false) {
  if (MENU_BY_CHAT.size > 500) MENU_BY_CHAT.clear();
  MENU_BY_CHAT.set(String(chatId), menuFor(prof, false));                           // база не ответит — кнопки без денег
  try {
    const fin = await finOn(prof.agency_id), sig = menuSig(prof, fin); MENU_BY_CHAT.set(String(chatId), menuFor(prof, fin));
    const { data, error } = await sb.from("deadline_reminders").upsert({ entity_type: "bot_menu", entity_id: prof.id, milestone: sig, due_key: "1" }, { onConflict: "entity_type,entity_id,milestone,due_key", ignoreDuplicates: true }).select("id");
    if (error || !data?.length) return;
    await sb.from("deadline_reminders").delete().eq("entity_type", "bot_menu").eq("entity_id", prof.id).neq("milestone", sig);
    if (!quiet) await tgSend(chatId, "<b>" + esc("Кнопки внизу обновились") + "</b>\n" + esc("Здесь только то, что вам открыто."), true, false);
  } catch (_) { /* клавиатура не повод терять ответ */ }
}

/* ═══ Баннер агентства ═══
   Тот же фирменный бланк, что и в booking-notify: картинка из
   agencies.tg_banner_url над сообщением бота.

   Ограничение Telegram: подпись под фото — 1024 знака, обычное сообщение —
   4096. В этом контуре живут расписание на неделю, списки задач, дедлайны и
   свободные ответы ассистента — тексты, которым нельзя отрезать хвост.
   Поэтому правило одно: баннер ставим ТОЛЬКО если текст целиком помещается в
   подпись, иначе шлём обычным сообщением без картинки. Обрезать текст ради
   оформления запрещено. */
const TG_CAPTION_LIMIT = 1024;

/* Ссылку на баннер держим в памяти 5 минут: один апдейт порождает несколько
   отправок, и ходить в БД за одной и той же строкой каждый раз незачем. TTL
   нужен, чтобы смена баннера в кабинете подхватилась сама. */
const BANNER_TTL_MS = 5 * 60 * 1000;
const BANNER_BY_AGENCY = new Map<string, { url: string | null; at: number }>();

/* Ключ — chat_id, а не одна глобальная переменная «текущее агентство».
   Причина: изолят обслуживает несколько апдейтов одновременно, и глобальная
   переменная означала бы, что сотрудник агентства A может увидеть баннер
   агентства B. chat_id — ровно то, что tgSend получает аргументом, поэтому
   перепутать чаты нельзя. */
const BANNER_BY_CHAT = new Map<string, string | null>();

async function agencyBanner(agencyId: string | null | undefined): Promise<string | null> {
  if (!agencyId) return null;
  const key = String(agencyId);
  const hit = BANNER_BY_AGENCY.get(key);
  if (hit && Date.now() - hit.at < BANNER_TTL_MS) return hit.url;
  let url: string | null = null;
  try {
    const { data } = await sb.from("agencies").select("tg_banner_url").eq("id", key).maybeSingle();
    const u = data?.tg_banner_url;
    url = (u && String(u).trim()) ? String(u).trim() : null;
  } catch (_) { url = null; }   // недоступная БД не повод молчать — просто без картинки
  BANNER_BY_AGENCY.set(key, { url, at: Date.now() });
  return url;
}

/** Запоминает баннер агентства для чатов текущего апдейта. Единственное место,
    через которое agency_id доезжает до tgSend — 38 точек вызова не трогаем. */
async function rememberBanner(agencyId: string | null | undefined, ...chatIds: (number | string | null | undefined)[]) {
  const url = await agencyBanner(agencyId);
  // Изолят живёт долго, чатов за это время накапливается много — подстраховка от роста.
  if (BANNER_BY_CHAT.size > 500) BANNER_BY_CHAT.clear();
  for (const c of chatIds) if (c !== null && c !== undefined && c !== "") BANNER_BY_CHAT.set(String(c), url);
}

/** allowBanner=false нужен там, где одно логическое сообщение разбито на
    несколько частей: картинку вешаем только на первую (см. handleAvailability). */
async function tgSend(chatId: number|string, text: string, withMenu = false, allowBanner = true) {
  const body: any = { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true };
  if (withMenu) body.reply_markup = MENU_BY_CHAT.get(String(chatId)) || menuFor(null);
  const banner = allowBanner ? (BANNER_BY_CHAT.get(String(chatId)) || null) : null;
  if (banner && String(text || "").length <= TG_CAPTION_LIMIT) {
    const photo: any = { chat_id: chatId, photo: banner, caption: text, parse_mode: "HTML" };
    if (body.reply_markup) photo.reply_markup = body.reply_markup;
    const rp = await fetch(TG_API + "/sendPhoto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(photo) });
    const jp = await rp.json().catch(() => ({}));
    if (jp?.ok) return;
    /* Картинка не ушла (битая ссылка, недоступный файл) — молча повторяем
       обычным сообщением: содержание важнее оформления. */
  }
  await fetch(TG_API + "/sendMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
async function tgSendAnswer(chatId: number|string, display: string, speak: string) {
  const clean = String(display || "").slice(0, 4000);
  const kb = { inline_keyboard: [[{ text: "Озвучить", callback_data: "tts" }, { text: "Ещё вопросы", callback_data: "mn:ask" }]] };
  let sent = false;
  const banner = BANNER_BY_CHAT.get(String(chatId)) || null;
  if (banner && clean.length <= TG_CAPTION_LIMIT) {
    const rp = await fetch(TG_API + "/sendPhoto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, photo: banner, caption: clean, parse_mode: "HTML", reply_markup: kb }) });
    sent = !!((await rp.json().catch(() => ({}))) as any)?.ok;
  }
  if (!sent) {
    const r = await fetch(TG_API + "/sendMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, text: clean, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: kb }) });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) { const plain = clean.replace(/<[^>]+>/g, "").slice(0, 4000); await fetch(TG_API + "/sendMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, text: plain, disable_web_page_preview: true, reply_markup: kb }) }); }
  }
  try { await sb.from("tg_last_answer").upsert({ chat_id: String(chatId), text: String(speak || "").slice(0, 4000), created_at: new Date().toISOString() }, { onConflict: "chat_id" }); } catch (_) {}
}
function speakText(html: string): string {
  let s = String(html || "").replace(/<[^>]+>/g, " ");
  s = s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, " ");
  s = s.replace(/[←-⇿⌀-➿⬀-⯿☀-⛿︀-️⃣‍]/g, " ");
  s = s.replace(/\bSMM\b/gi, "эс эм эм").replace(/смм/gi, "эс эм эм");
  s = s.replace(/\bMRR\b/gi, "эм эр эр").replace(/\bTPI\b/gi, "тэ пэ и").replace(/\bKPI\b/gi, "кей пи ай").replace(/\bROI\b/gi, "рои").replace(/\bCTR\b/gi, "си ти ар").replace(/\bER\b/g, "вовлечённость");
  s = s.replace(/\bDETROYD\s+SMART\b/gi, "детройд смарт").replace(/\bDETROYD\b/gi, "детройд").replace(/\bTRIADA\b/gi, "детройд смарт").replace(/\bTRD\b/gi, "тэ эр дэ");
  s = s.replace(/[—–_*#`>|]+/g, " ").replace(/\s+/g, " ").trim();
  return s;
}
function pcmToMp3(pcm: Uint8Array, rate: number): Uint8Array {
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 2));
  const enc = new Mp3Encoder(1, rate, 128);
  const out: Uint8Array[] = []; const block = 1152;
  for (let i = 0; i < samples.length; i += block) { const b = enc.encodeBuffer(samples.subarray(i, i + block)); if (b.length) out.push(new Uint8Array(b)); }
  const end = enc.flush(); if (end.length) out.push(new Uint8Array(end));
  const total = out.reduce((n, p) => n + p.length, 0); const res = new Uint8Array(total); let o = 0; for (const p of out) { res.set(p, o); o += p.length; }
  return res;
}
async function geminiTTSOnce(model: string, say: string): Promise<Uint8Array | null> {
  const body = { contents: [{ parts: [{ text: "Прочитай живо, бодро и харизматично, уверенным мужским голосом, без акцента: " + say }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_VOICE } } } } };
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + GEMINI_API_KEY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) { console.log("[gemini-tts]", model, "http", r.status); return null; }
    const j = await r.json();
    if (j?.error?.message) { console.log("[gemini-tts]", model, "err", j.error.message); return null; }
    const part = j?.candidates?.[0]?.content?.parts?.[0];
    const b64 = part?.inlineData?.data || part?.inline_data?.data;
    if (!b64) { const fr = j?.candidates?.[0]?.finishReason || "no-content"; console.log("[gemini-tts]", model, "empty", fr); return null; }
    const bin = atob(b64); const pcm = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) pcm[i] = bin.charCodeAt(i);
    return pcmToMp3(pcm, 24000);
  } catch (e) { console.log("[gemini-tts]", model, "exc", String(e)); return null; }
}

async function geminiTTS(text: string): Promise<Uint8Array | null> {
  if (!GEMINI_API_KEY) return null;
  const clean = speakText(text); if (!clean) return null;
  const say = clean.slice(0, 900);
  // 2 попытки на основной flash-модели
  for (let i = 0; i < 2; i++) {
    const r = await geminiTTSOnce(GEMINI_TTS_MODEL, say);
    if (r && r.length > 500) return r;
    if (i === 0) await new Promise(res => setTimeout(res, 500));
  }
  // Резерв — pro-версия TTS (тот же голос Puck)
  const r2 = await geminiTTSOnce(GEMINI_TTS_MODEL_FB, say);
  if (r2 && r2.length > 500) return r2;
  // Последний шанс — короткая версия текста (600 симв) через flash
  const short = say.slice(0, 600);
  if (short.length < say.length) {
    const r3 = await geminiTTSOnce(GEMINI_TTS_MODEL, short);
    if (r3 && r3.length > 500) return r3;
  }
  return null;
}
async function elevenTTS(text: string): Promise<Uint8Array | null> {
  if (!ELEVEN_API_KEY) return null;
  const clean = speakText(text); if (!clean) return null;
  const say = clean.slice(0, 850);
  const body = { text: say, model_id: ELEVEN_MODEL, voice_settings: { stability: 0.3, similarity_boost: 0.75, style: 0.65, use_speaker_boost: true } };
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/text-to-speech/" + ELEVEN_VOICE + "?output_format=mp3_44100_128", { method: "POST", headers: { "xi-api-key": ELEVEN_API_KEY, "Content-Type": "application/json", "Accept": "audio/mpeg" }, body: JSON.stringify(body) });
    if (!r.ok) return null;
    if (!(r.headers.get("content-type") || "").includes("audio")) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    return buf.length > 800 ? buf : null;
  } catch { return null; }
}
async function oneTTS(c: string): Promise<Uint8Array | null> {
  try {
    const r = await fetch("https://api.streamelements.com/kappa/v2/speech?voice=" + encodeURIComponent(TTS_VOICE) + "&text=" + encodeURIComponent(c), { headers: { "User-Agent": "Mozilla/5.0" } });
    if (r.ok && (r.headers.get("content-type") || "").includes("audio")) return new Uint8Array(await r.arrayBuffer());
  } catch (_) {}
  try {
    const r = await fetch("https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ru&q=" + encodeURIComponent(c), { headers: { "User-Agent": "Mozilla/5.0" } });
    if (r.ok && (r.headers.get("content-type") || "").includes("audio")) return new Uint8Array(await r.arrayBuffer());
  } catch (_) {}
  return null;
}
async function ttsVoice(text: string): Promise<Uint8Array | null> {
  // Только Gemini Puck. Никаких страховок — сколько ждать, столько и ждём.
  try {
    const g = await geminiTTS(text);
    if (g && g.length > 500) return g;
  } catch (_) {}
  return null;
}
async function tgSendAudio(chatId: number|string, bytes: Uint8Array) {
  const fd = new FormData();
  fd.append("chat_id", String(chatId));
  fd.append("audio", new Blob([bytes], { type: "audio/mpeg" }), "otvet.mp3");
  fd.append("title", "Ответ ассистента");
  await fetch(TG_API + "/sendAudio", { method: "POST", body: fd });
}

/* Распознавание голоса. Раньше — только Groq, и ошибка глоталась молча: когда
   ключ Groq перестал работать, голосовые перестали распознаваться, а текстовый
   чат выжил лишь потому, что у него был запасной Gemini. Теперь у голоса тот
   же запасной путь: Groq (если задан ключ) → Gemini, и причина сбоя — в логе. */
async function tgVoiceBytes(fileId: string): Promise<ArrayBuffer | null> {
  const gf = await fetch(TG_API + "/getFile?file_id=" + encodeURIComponent(fileId));
  const gj = await gf.json().catch(() => ({}));
  const fp = gj?.result?.file_path;
  if (!fp) { console.log("[stt] getFile:", gj?.description || "no file_path"); return null; }
  const fr = await fetch("https://api.telegram.org/file/bot" + TG_BOT_TOKEN + "/" + fp);
  if (!fr.ok) { console.log("[stt] download:", fr.status); return null; }
  return await fr.arrayBuffer();
}
/* первый движок: текст и уверенность. plain — без языка и подсказки: вдруг говорят по-узбекски */
async function sttGroq(buf: ArrayBuffer, mime: string, hint = "", plain = false): Promise<any> {
  if (!GROQ_API_KEY) return null;
  try {
    const fd = new FormData(), m = String(mime || "audio/ogg").split(";")[0], ext = /mp4|m4a|aac/.test(m) ? "m4a" : /mpeg|mp3/.test(m) ? "mp3" : /wav/.test(m) ? "wav" : /webm/.test(m) ? "webm" : "ogg";
    fd.append("file", new Blob([buf], { type: m }), "voice." + ext);
    fd.append("model", STT_MODEL); fd.append("temperature", "0");
    if (!plain) { fd.append("language", "ru"); if (hint) fd.append("prompt", hint); }   // имена и рабочие слова: без них «Нур-Ислам» слышался как «умер Ислам»
    fd.append("response_format", "verbose_json");
    const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: "Bearer " + GROQ_API_KEY }, body: fd, signal: AbortSignal.timeout(12000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.log("[stt] groq:", r.status, j?.error?.message || ""); return null; }
    return { text: String(j?.text || "").trim(), sure: sure(j) };
  } catch (e) { console.log("[stt] groq:", String(e)); return null; }
}
function b64(buf: ArrayBuffer): string {
  const u = new Uint8Array(buf); let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
/* 2.0-flash и 2.5-flash отключены в 2026 году — слушают нынешние */
const STT_GEMINI_MODELS = [...new Set([Deno.env.get("GEMINI_STT_MODEL") || "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-flash-latest"])];
/* второй движок: понимает смысл, русский и узбекский. "" — речи нет, null — не ответил */
async function sttGemini(buf: ArrayBuffer, mime: string, hint = ""): Promise<string | null> {
  if (!GEMINI_API_KEY) return null; const till = Date.now() + 14000;
  const audio = b64(buf);
  const m = String(mime || "audio/ogg").split(";")[0];
  for (const model of STT_GEMINI_MODELS) {
    if (Date.now() > till - 2000) break;
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY }, signal: AbortSignal.timeout(Math.min(9000, till - Date.now())),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [
            { inline_data: { mime_type: m, data: audio } },
            { text: "Дословно перепиши речь из аудио на том языке, на котором говорят (обычно русский или узбекский). Только текст речи, без пояснений, кавычек и меток времени. Время и даты пиши цифрами: 18:00. Говорят с рабочим ботом агентства: задачи, сроки, съёмки, сотрудники. Слово похоже на имя из подсказки — пиши имя как в подсказке. Не отвечай на вопросы и не додумывай. Если речи нет — верни ровно [нет речи]." + (hint ? " Подсказка для имён и слов, в ответ её не переписывай: " + hint : "") },
          ] }],
          generationConfig: { temperature: 0, maxOutputTokens: 2048 },
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { console.log("[stt] gemini", model, r.status, j?.error?.message || ""); continue; }
      const t = (j?.candidates?.[0]?.content?.parts || []).filter((x: any) => !x?.thought).map((x: any) => x?.text || "").join("").trim();
      if (/^\[?нет речи\]?[.]?$/i.test(t)) return ""; if (t) return t.replace(/^["«]|["»]$/g, "").trim();
    } catch (e) { console.log("[stt] gemini", model, String(e)); }
  }
  return null;
}
/* имена коллег — кому открыта «Команда», проекты — только видимые человеку */
async function voiceHint(prof: any): Promise<{ hint: string; names: string[] }> {
  const me = [prof.full_name].filter(Boolean);
  try {
    const a = accessOf(prof), [t, p] = await Promise.all([a.can("team") ? sb.from("profiles").select("full_name").eq("agency_id", prof.agency_id).neq("role", "client").is("archived_at", null).limit(200) : { data: [] }, visibleProjects(sb, prof, true)]);
    const names = [...new Set([...me, ...((t as any).data || []).map((x: any) => x.full_name)].filter(Boolean))] as string[]; return { names, hint: heardHint([...names.slice(0, 25), ...p.slice(0, 20).map((x: any) => x.name)]) };
  } catch (_) { return { names: me, hint: heardHint(me) }; }
}
/* text — чему верим; maybe — что послышалось, когда уверенности нет */
async function transcribeVoice(fileId: string, mime: string, wait: Promise<{ hint: string; names: string[] }>): Promise<{ text: string; maybe?: string }> {
  if (!GROQ_API_KEY && !GEMINI_API_KEY) { console.log("[stt] нет ключей распознавания"); return { text: "" }; }
  try {
    const t0 = Date.now(), [buf, { hint, names }] = await Promise.all([tgVoiceBytes(fileId), wait]);        // файл и имена команды — одновременно: ответ быстрее
    if (!buf) return { text: "" }; let c: any = null;
    const r = await listen({ hint, names, first: async () => { const x = await sttGroq(buf, mime, hint); c = x?.sure; return x; }, second: () => sttGemini(buf, mime, hint), again: () => sttGroq(buf, mime, "", true) });
    console.log("[stt]", "взяли:", r.via, "· повод:", r.why || "нет", "· уверенность:", c?.lp?.toFixed?.(2) ?? "—", "· мс:", Date.now() - t0);   // без текста: чужая речь в журнал не пишется
    return r;
  } catch (e) { console.log("[stt]", String(e)); return { text: "" }; }
}

function extractCode(raw: string): { kind: "proj"|"emp"|"team"; code: string } | null {
  if (!raw) return null;
  const s = raw.trim().toUpperCase();
  const m = s.match(/(TEAM|TRD|EMP)[-_]?[A-HJ-NP-Z2-9]{4}/);
  if (!m) return null;
  const norm = m[0].replace("_", "-").replace(/^(TEAM|TRD|EMP)(?!-)/, "$1-");
  const kind = norm.startsWith("TEAM") ? "team" : norm.startsWith("EMP") ? "emp" : "proj";
  return { kind, code: norm };
}

async function linkTeam(chatId: number|string, chatType: string, code: string, title?: string) {
  if (chatType !== "group" && chatType !== "supergroup") { await tgSend(chatId, "<b>" + esc("Код команды работает только в группе") + "</b>\n" + esc("Отправьте его в рабочей группе агентства.")); return; }
  const { data: ag } = await sb.from("agencies").select("id,name").eq("tg_team_code", code).maybeSingle();
  if (!ag) { await tgSend(chatId, "<b>" + esc("Агентство по этому коду не найдено") + "</b>\n" + esc("Проверьте код или запросите новый у руководителя.")); return; }
  // Код команды сам называет агентство — берём баннер прямо отсюда.
  await rememberBanner(ag.id, chatId);
  await sb.from("telegram_team_groups").upsert({ agency_id: ag.id, chat_id: String(chatId), title: title || "Рабочая группа" }, { onConflict: "agency_id,chat_id" });
  await tgSend(chatId, "<b>" + esc("Группа привязана") + "</b>\n" + esc("Агентство «" + ag.name + "» — сюда приходят командные сводки."));
}

async function linkGroup(chatId: number|string, chatType: string, code: string) {
  if (chatType !== "group" && chatType !== "supergroup") { await tgSend(chatId, "<b>" + esc("Код проекта работает только в группе") + "</b>\n" + esc("Отправьте его в группе, которую нужно привязать к проекту.")); return; }
  const { data: proj } = await sb.from("projects").select("id,name,tg_chat_id").eq("tg_link_code", code).maybeSingle();
  if (!proj) { await tgSend(chatId, "<b>" + esc("Проект по этому коду не найден") + "</b>\n" + esc("Проверьте код в карточке проекта на платформе.")); return; }
  if (proj.tg_chat_id && String(proj.tg_chat_id) !== String(chatId)) { await tgSend(chatId, "<b>" + esc("Проект уже привязан к другой группе") + "</b>\n" + esc("Отвяжите прежнюю группу на платформе и повторите.")); return; }
  await sb.from("projects").update({ tg_chat_id: String(chatId), tg_linked_at: new Date().toISOString() }).eq("id", proj.id);
  await tgSend(chatId, "<b>" + esc("Группа привязана") + "</b>\n" + esc("Проект «" + proj.name + "» — сюда приходят уведомления о ходе работ."));
}

/* Кнопка «Добавить бота в группу» открывает ссылку с кодом, но Telegram этот
   код боту не передаёт — приходит только «бота добавили». Поэтому платформа
   заранее пишет намерение: кто и какой проект собирается привязать. Здесь
   берём свежую запись того, кто добавил бота, и привязываем сами.
   Ищем строго по автору: сопоставлять «по агентству» нельзя — два человека
   заводят две группы в одну минуту, и проекты перепутаются. */
const INTENT_TTL_MIN = 30;
async function linkByIntent(chat: any, byTgUserId?: number|string): Promise<boolean> {
  try {
    if (!byTgUserId) return false;
    const { data: prof } = await sb.from("profiles").select("id,agency_id")
      .eq("tg_user_id", String(byTgUserId)).is("archived_at", null).maybeSingle();
    if (!prof) return false;
    // Все ответы этой ветки уходят в группу, которую привязывает сотрудник, —
    // агентство берём из его профиля.
    await rememberBanner(prof.agency_id, chat?.id);
    const since = new Date(Date.now() - INTENT_TTL_MIN * 60000).toISOString();
    const { data: it } = await sb.from("tg_link_intents")
      .select("id,kind,project_id,agency_id")
      .eq("profile_id", prof.id).gte("created_at", since)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!it) return false;
    /* Заявку гасим в любом случае: повторное срабатывание привязало бы
       следующую добавленную группу к тому же проекту. */
    await sb.from("tg_link_intents").delete().eq("id", it.id);

    if (it.kind === "team") {
      await sb.from("telegram_team_groups").upsert(
        { agency_id: it.agency_id, chat_id: String(chat.id), title: chat.title || "Рабочая группа" },
        { onConflict: "agency_id,chat_id" });
      await tgSend(chat.id, "<b>" + esc("Группа привязана") + "</b>\n" + esc("Сюда приходят командные сводки."));
      return true;
    }
    if (!it.project_id) return false;
    const { data: proj } = await sb.from("projects").select("id,name,tg_chat_id,agency_id")
      .eq("id", it.project_id).maybeSingle();
    if (!proj || String(proj.agency_id) !== String(prof.agency_id)) return false;
    if (proj.tg_chat_id && String(proj.tg_chat_id) !== String(chat.id)) {
      await tgSend(chat.id, "<b>" + esc("Проект уже привязан к другой группе") + "</b>\n" + esc("Отвяжите прежнюю группу на платформе и повторите."));
      return true;
    }
    await sb.from("projects").update({ tg_chat_id: String(chat.id), tg_linked_at: new Date().toISOString() }).eq("id", proj.id);
    await tgSend(chat.id, "<b>" + esc("Группа привязана") + "</b>\n" + esc("Проект «" + proj.name + "» — сюда приходят уведомления о ходе работ."));
    return true;
  } catch (_) { return false; }
}

async function linkStaff(chatId: number|string, chatType: string, fromId: number|string, code: string) {
  if (chatType !== "private") { await tgSend(chatId, "<b>" + esc("Личный код работает только в личном чате") + "</b>\n" + esc("Откройте личный чат с ботом и отправьте код там.")); return; }
  // Ищем ТОЛЬКО активных: у архивированных сотрудников тригер profile_on_archive_revoke_tg
  // обнуляет tg_link_code, но добавляем .is("archived_at", null) как страховку.
  const { data: prof } = await sb.from("profiles").select("id,full_name,tg_user_id,agency_id,role,is_pm,is_director,role_title,dept,permissions")
    .eq("tg_link_code", code).is("archived_at", null).maybeSingle();
  if (!prof) { await tgSend(chatId, "<b>" + esc("Код не найден или доступ отозван") + "</b>\n" + esc("Запросите новый код у руководителя.")); return; }
  // Занятый профиль чужим кодом не перехватывают. Код EMP-XXXX виден коллегам
  // по агентству, и без этой проверки любой из них предъявлял бы его боту со
  // своего аккаунта: сотрудник молча переставал получать задачи, а уведомления
  // уходили постороннему. Снимает привязку либо сам сотрудник командой /stop,
  // либо руководитель в его карточке. Повторная привязка того же аккаунта —
  // это не перехват, её пропускаем.
  if (prof.tg_user_id && String(prof.tg_user_id) !== String(fromId)) {
    await tgSend(chatId, "<b>" + esc("Профиль уже привязан к другому Telegram") + "</b>\n" + esc("Если профиль ваш — отправьте /stop с того аккаунта, который привязан сейчас, либо попросите руководителя снять привязку в вашей карточке сотрудника."));
    return;
  }
  const { data: taken } = await sb.from("profiles").select("id")
    .eq("tg_user_id", String(fromId)).is("archived_at", null).neq("id", prof.id).maybeSingle();
  if (taken) { await tgSend(chatId, "<b>" + esc("Этот Telegram уже привязан к другому профилю") + "</b>\n" + esc("Отправьте /stop, чтобы отвязать, и повторите.")); return; }
  const { data: saved, error: upErr } = await sb.from("profiles")
    .update({ tg_user_id: String(fromId), tg_linked_at: new Date().toISOString() })
    .eq("id", prof.id).select("id,tg_user_id").maybeSingle();
  // Ответу «ок» не верим: на profiles висит триггер-гвардия, и она умеет молча
  // вернуть строку как была. Пока не прочитали свой tg_user_id обратно —
  // привязки нет, и говорить «Аккаунт привязан» нельзя: человек уходит
  // уверенный, что всё готово, а бот его в следующем же сообщении не узнаёт.
  if (upErr || !saved || String(saved.tg_user_id || "") !== String(fromId)) {
    console.error("linkStaff: привязка не сохранилась", prof.id, upErr?.message || "");
    await tgSend(chatId, "<b>" + esc("Привязать не вышло") + "</b>\n" + esc("База не сохранила привязку — попробуйте ещё раз через минуту. Если повторится, покажите это сообщение разработчику: профиль " + prof.id + "."));
    return;
  }
  await syncMenu(prof, chatId, true);
  await tgSend(chatId, "<b>" + esc("Аккаунт привязан") + "</b>\n" + esc((prof.full_name || "Коллега") + ", задачи, сроки и расписание будут приходить сюда.") + "\n" + esc("Кнопки внизу: «Сегодня» покажет главное, «Спросить» — готовые вопросы."), true);
}

/* «📋 Мои задачи» — только задачи, которые человек видит в кабинете (seen.mjs); null — база не ответила */
async function fetchStaffTasks(profileId: string): Promise<any[] | null> {
  /* и ответственный, и соисполнитель — как «Мои» в кабинете */
  const Q = () => sb.from("project_tasks").select("id,title,status,due_date,due_time,project_id, projects(name)").neq("status", "done").limit(1000);
  const [a, b] = await Promise.all([Q().eq("assignee_id", profileId), Q().contains("assignees", JSON.stringify([profileId]))]);
  if (a.error || b.error) { console.error("tasks", a.error?.message || b.error?.message); return null; }
  const data = [...new Map([...(a.data || []), ...(b.data || [])].map((t: any) => [t.id, t])).values()];
  return await seenOnly(sb, profileId, data || []);
}

async function fetchStaffBookings(profileId: string, agencyId: string, daysAhead = 21) {
  const now = new Date();
  const start = new Date(now.getTime() - 86400000).toISOString();
  const end = new Date(now.getTime() + daysAhead * 86400000).toISOString();
  const mem = await allRows(() => sb.from("booking_members").select("booking_id, role").eq("member_id", profileId).order("booking_id"));
  const map: Record<string, string|null> = {};
  (mem || []).forEach((m: any) => { map[m.booking_id] = m.role || null; });
  const ids = Object.keys(map);
  if (!ids.length) return [];
  /* записей за годы — сотни: спрашиваем частями */
  const bks = await byIds(ids, (part) => sb.from("bookings")
    .select("id,title,kind,status,starts_at,ends_at,all_day,location,note,attachments,project_id, projects(name)")
    .in("id", part)
    .eq("agency_id", agencyId)
    .neq("status", "cancelled")
    .gte("ends_at", start)
    .lte("starts_at", end)
    .order("starts_at", { ascending: true }).order("id"));
  return bks.sort((x: any, y: any) => String(x.starts_at).localeCompare(String(y.starts_at))).map((b: any) => ({ ...b, role: map[b.id] || null }));
}

const tkToday = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);

/* Данные экранов меню. Права — те же, что в кабинете: задачи через seen.mjs, команда — база (planner_manager), деньги — finBotGate */
function screenData(prof: any, fromId: number|string) {
  const today = tkToday(), ag = prof.agency_id;
  return {
    prof, today,
    /* свежие настройки перед каждой правкой: их могли только что поменять в кабинете. Пишем только себе */
    settings: { get: async () => { const { data, error } = await sb.from("profiles").select("tg_settings").eq("id", prof.id).maybeSingle(); if (error) throw new Error("settings " + error.message); return data?.tg_settings || {}; },
      save: async (next: any) => { const { data, error } = await sb.from("profiles").update({ tg_settings: next }).eq("id", prof.id).select("id"); if (error || !data?.length) throw new Error("settings " + (error?.message || "не сохранились")); } },
    projects: (live: boolean) => visibleProjects(sb, prof, live), content: (ps: any[], w: any) => loadContent(sb, ps, w), reports: (ps: any[]) => loadReports(sb, ps), report: (src: string, id: string) => loadReport(sb, src, id),
    fin: () => finOn(ag), empty: esc(myTasksEmptyText(prof).lines.join("\n")),
    mine: () => fetchStaffTasks(prof.id),
    reviews: async () => {
      const acc = accessOf(prof), all = acc.isOwner || acc.isDirector;
      const { data, error } = await sb.from("project_tasks").select("id,title,project_id,assignee_id,review_by,review_kind, projects(name)").eq("agency_id", ag).eq("status", "review").order("due_date", { ascending: true }).limit(1000);
      if (error) return null;
      const list = await seenOnly(sb, prof.id, (data || []).filter((t: any) => t.review_kind !== "client" && (t.review_by === prof.id || (all && !t.review_by))));
      if (list === null) return null;
      const ids = [...new Set(list.map((t: any) => t.assignee_id).filter(Boolean))], pp = await byIds(ids, (part) => sb.from("profiles").select("id,full_name").in("id", part).order("id"));
      return { list, names: Object.fromEntries(pp.map((p: any) => [p.id, p.full_name])) };
    },
    sched: async () => (await fetchStaffBookings(prof.id, ag)).map((b: any) => ({ id: b.id, kind: b.kind, title: b.title, name: (KIND_MAP[b.kind] || KIND_MAP.other).name, date: bkDateKey(b.starts_at), time: bkRange(b.starts_at, b.ends_at, b.all_day), all_day: b.all_day,
      hint: bkWhenHint(b), place: b.location, project: b.projects?.name, role: b.role ? (ROLE_MAP[b.role] || b.role) : "", note: b.note, att: attBlock(b.attachments, "Материалы", 4) })),
    brief: async (kind: string) => {
      const { data, error } = await sb.rpc("_kitten_brief_data", { p_user: prof.id, p_kind: kind, p_who: kind === "plan" ? "me" : "team", p_people: [], p_show: ["over", "today", "prio", "stale"], p_now: new Date().toISOString() });
      if (error) throw new Error("brief " + error.message); return data;
    },
    money: async () => { const g = await finBotGate(prof, String(fromId)); if (g.ok) { const d = await ownerMoney(sb, ag, today); return { g: d, why: d ? "" : "empty" }; } return { g: null, why: g.reason === "error" ? "" : g.reason }; },
    day: async () => {
      const [{ data: a }, gate] = await Promise.all([sb.from("agencies").select("id,name").eq("id", ag).maybeSingle(), finBotGate(prof, String(fromId))]);
      const [base, m] = await Promise.all([ownerLoad(sb, a || { id: ag, name: "" }, today), gate.ok ? ownerMoney(sb, ag, today) : null]);
      return { ...base, me: prof.id, money: m, moneyHint: gate.reason === "no_trust" };
    },
  };
}
/* Экран — без баннера: сообщение с картинкой нельзя переключать на месте */
async function sendScreen(chatId: number|string, r: any, msgId: number | null = null) {
  const body: any = { chat_id: chatId, text: r.text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: r.kb };
  if (msgId) {
    const e = await fetch(TG_API + "/editMessageText", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, message_id: msgId }) }), j: any = await e.json().catch(() => ({}));
    if (j?.ok || /not modified/i.test(String(j?.description || ""))) return;                          // нажали ту же кнопку — менять нечего
  }
  await fetch(TG_API + "/sendMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

/* «Какие у меня задачи?» — готовым списком (как кнопка «📋 Мои задачи»), без модели. Пара «вопрос — ответ» идёт в
   историю: уточнение следом («а какие из них срочные?») модель поймёт. */
const TASKS_DOWN = "<b>" + "Не удалось загрузить задачи" + "</b>\n" + "Попробуйте чуть позже.";
async function sendMyTasks(chatId: any, fromId: any, prof: any, q: string, prefix = "") {
  const tasks = await fetchStaffTasks(prof.id);
  if (tasks === null) { await tgSend(chatId, prefix ? prefix + "\n\n" + TASKS_DOWN : TASKS_DOWN, true); return; }
  const r = tasksScreen(tasks, tkToday(), "all", 0, esc(myTasksEmptyText(prof).lines.join("\n")));
  await sendScreen(chatId, { kb: fit(r.kb, prof), text: prefix ? prefix + "\n\n" + r.text : r.text });
  const brief = tasks.length ? "Показал список твоих открытых задач (" + tasks.length + "): " + tasks.slice(0, 10).map((t: any) => t.title).join("; ") : "Показал: на тебе нет открытых задач.";
  await saveMessage(String(fromId), prof.id, "user", q);
  await saveMessage(String(fromId), prof.id, "assistant", brief);
}

/* Насколько событие близко — считаем по Ташкенту, как и всё остальное в боте. */
function bkWhenHint(b: any): string {
  if (b.all_day) return "";
  const now = Date.now();
  const s = new Date(b.starts_at).getTime();
  const e = new Date(b.ends_at || b.starts_at).getTime();
  if (now >= s && now <= e) return "идёт сейчас";
  if (now > e) return "уже прошло";
  const mins = Math.round((s - now) / 60000);
  if (mins <= 60) return "через " + mins + " мин";
  const h = Math.floor(mins / 60), m = mins % 60;
  return "через " + h + " ч" + (m ? " " + m + " мин" : "");
}

// ——— Занятость / календарь (Phase 4) ———
const RU_MON = [/^январ/,/^феврал/,/^март/,/^апрел/,/^ма[йея]$/,/^июн/,/^июл/,/^август/,/^сентябр/,/^октябр/,/^ноябр/,/^декабр/];
function normRu(s: any) { return String(s ?? "").toLowerCase().replace(/ё/g, "е"); }
function parseRuDate(text: string): string | null {
  const t = normRu(text);
  const now = new Date(Date.now() + 5*3600000);
  const iso = (d: Date) => d.toISOString().slice(0,10);
  const addDays = (n: number) => { const d = new Date(now); d.setUTCDate(d.getUTCDate()+n); return iso(d); };
  if (/послезавтра/.test(t)) return addDays(2);
  if (/завтра/.test(t)) return addDays(1);
  if (/сегодня|сейчас/.test(t)) return addDays(0);
  let m = t.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = t.match(/(\d{1,2})[.\/](\d{1,2})(?:[.\/](\d{2,4}))?/);
  if (m) { let y = m[3] ? Number(m[3]) : now.getUTCFullYear(); if (y<100) y+=2000; const d = new Date(Date.UTC(y, Number(m[2])-1, Number(m[1]))); if (!isNaN(d.getTime())) return iso(d); }
  m = t.match(/(\d{1,2})\s+([а-я]+)/);
  if (m) { const da = Number(m[1]); const w = m[2]; const mi = RU_MON.findIndex(re=>re.test(w)); if (mi>=0) { const y = now.getUTCFullYear(); let d = new Date(Date.UTC(y, mi, da)); if (iso(d) < addDays(0)) d = new Date(Date.UTC(y+1, mi, da)); return iso(d); } }
  const WD: [RegExp,number][] = [[/понедельник/,1],[/вторник/,2],[/(^|[^а-я])сред/,3],[/четверг/,4],[/пятниц/,5],[/суббот/,6],[/воскресень/,0]];
  for (const [re,dow] of WD) { if (re.test(t)) { const cur = now.getUTCDay(); let diff = (dow-cur+7)%7; if (diff===0) diff=7; return addDays(diff); } }
  return null;
}
function tashMin(isoTs: string) { const d = new Date(new Date(isoTs).getTime() + 5*3600000); return d.getUTCHours()*60 + d.getUTCMinutes(); }
function fmtMin(m: number) { return String(Math.floor(m/60)).padStart(2,"0") + ":" + String(m%60).padStart(2,"0"); }
function computeFree(bks: any[]): string {
  const W0 = 8*60, W1 = 22*60;
  if (bks.some(b=>b.all_day)) return "";
  const busy = bks.map(b=>[Math.max(W0, tashMin(b.starts_at)), Math.min(W1, tashMin(b.ends_at))]).filter(x=>x[1]>x[0]).sort((a,b)=>a[0]-b[0]);
  const gaps: [number,number][] = []; let cur = W0;
  for (const [s,e] of busy) { if (s>cur) gaps.push([cur,s]); cur = Math.max(cur,e); }
  if (cur<W1) gaps.push([cur,W1]);
  return gaps.map(([a,b])=>fmtMin(a)+"–"+fmtMin(b)).join(", ");
}
const KIND_RU: Record<string,string> = { shoot:"Съёмка", meeting:"Встреча", call:"Звонок", montage:"Монтаж", task:"Работа", other:"Бронь" };
function bkTimeRange(b: any): string { if (b.all_day) return "весь день"; return fmtMin(tashMin(b.starts_at)) + "–" + fmtMin(tashMin(b.ends_at)); }
/* Кто есть кто в вопросе. Имена в базе бывают и кириллицей, и латиницей
   («nurislam», «detroyd»), а спрашивают обычно в падеже: «что у Мираншаха завтра».
   Поэтому сравниваем и по подстроке, и по огрублённой основе, и через
   транслитерацию — иначе бот отвечал «не понял, о ком речь» на живую речь. */
const RU2LAT: Record<string,string> = { а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ё:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"c",ч:"ch",ш:"sh",щ:"sch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya" };
const translit = (s: string) => s.split("").map((c) => (RU2LAT[c] !== undefined ? RU2LAT[c] : c)).join("");
const nmStem = (w: string) => {
  const s = normRu(w).replace(/[ъь]/g, "");
  return s.length > 4 ? s.replace(/(ами|ями|ому|ему|ого|его|ой|ей|ий|ый|ая|ое|ые|ов|ев|ин|ым|им|ах|ях|а|я|у|ю|е|и|ы|о)$/,"") : s;
};
const AVAIL_STOP = new Set(["свободен","свободна","свободны","свободно","занят","занята","заняты","занятость","доступен","доступна","сегодня","завтра","послезавтра","сейчас","кто","что","когда","этот","эта","сотрудник","сотрудника","сотрудники","ли","на","в","у","и","он","она"]);

/* Расстояние Левенштейна с потолком 1: «хантер» после транслитерации даёт
   «hanter», а в базе «hunter» — разница в одну букву. Столько же даёт опечатка. */
function lev1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

function findMembers(members: any[], text: string): any[] {
  const words = normRu(text).split(/[^a-zа-я0-9ё]+/).filter((w) => w.length >= 3 && !AVAIL_STOP.has(w));
  if (!words.length) return [];
  const cand = words.flatMap((w) => [w, translit(w)]);
  const stems = cand.map(nmStem).filter((s) => s.length >= 3);
  const out: any[] = [];
  for (const m of members) {
    const toks = normRu(m.full_name).split(/[\s\-]+/).filter((w: string) => w.length >= 3);
    const hit = toks.some((tok: string) => {
      const t2 = translit(tok), ts = nmStem(tok);
      if (cand.some((w) => w === tok || w === t2 || w.startsWith(tok) || tok.startsWith(w))) return true;
      if (ts.length >= 3 && stems.some((s) => s === ts || s.startsWith(ts) || ts.startsWith(s))) return true;
      return tok.length >= 5 && cand.some((w) => w.length >= 5 && lev1(w, tok));
    });
    if (hit) out.push(m);
  }
  return out;
}

/* Спросили про человека — отвечаем фактами: чьи брони, во сколько, что за
   события. Что важно и чего раньше не было:
   · без даты в вопросе считаем «сегодня», а не отказываемся отвечать;
   · занятым считаем только УЧАСТНИКА брони. Раньше в занятые попадал и автор
     записи — руководитель, который завёл съёмку на команду, числился занятым
     вместе с ней;
   · если день пустой, так и говорим: «броней нет» — чтобы «свободен» не
     читалось как «я посмотрел и он точно свободен», когда смотреть было не на что;
   · дедлайны задач показываем отдельно и подписываем: это нагрузка, но не бронь. */
async function handleAvailability(chatId: number|string, prof: any, text: string) {
  const ag = prof.agency_id;
  if (!mayOpen(prof, "sched")) { await tgSend(chatId, "<b>" + esc("Расписание вам не открыто") + "</b>\n" + esc("Доступ даёт владелец агентства."), true); return; }
  const today = new Date(Date.now() + 5*3600000).toISOString().slice(0,10);
  const date = parseRuDate(text) || today;
  const startIso = new Date(date + "T00:00:00+05:00").toISOString();
  const endIso   = new Date(date + "T23:59:59+05:00").toISOString();
  const dLabel = fmtDate(date) + (date === today ? ", сегодня" : "");
  const send = (text: string) => sendScreen(chatId, { text: text.slice(0, 4000), kb: { inline_keyboard: [[{ text: "Моё расписание", callback_data: "mn:sched" }], [appBtn({ text: "Открыть расписание", to: { section: "schedule" } })]] } });

  const { data: members } = await sb.from("profiles")
    .select("id,full_name,role,is_pm,role_title")
    .eq("agency_id", ag).neq("role","client").is("archived_at", null);
  const mem = (members || []).filter((m: any) => m.full_name);
  const { data: projs } = await sb.from("projects").select("id").eq("agency_id", ag);
  const pids = (projs || []).map((p: any) => p.id);

  const { data: bksRaw } = await sb.from("bookings")
    .select("id,title,kind,status,starts_at,ends_at,all_day,location,note,attachments,created_by, booking_members(member_id)")
    .eq("agency_id", ag).neq("status","cancelled")
    .lt("starts_at", endIso).gt("ends_at", startIso);
  const bks = bksRaw || [];
  let tks: any[] = [];
  let tksDown = false;   // база не ответила на проверку видимости — задачи не показываем и говорим об этом
  if (pids.length) {
    const tRows = await byIds(pids, (part) => sb.from("project_tasks")
      .select("id,title,assignee_id,due_date,status,attachments, projects(name)")
      .eq("due_date", date).neq("status","done").in("project_id", part).order("id"));
    /* задачи коллег — только те, что видит спрашивающий в кабинете (seen.mjs); не ответила база — без задач */
    const _tv = await seenOnly(sb, prof.id, tRows || []);
    tksDown = _tv === null;
    tks = _tv || [];
  }
  /* Только участники: бронь «занимает» того, кого на неё поставили. */
  const bookingsOf = (mid: string) => bks.filter((b: any) => (b.booking_members || []).some((x: any) => String(x.member_id) === String(mid)));
  const tasksOf = (mid: string) => tks.filter((t: any) => String(t.assignee_id) === String(mid));
  const bkLine = (b: any) => ["<b>" + esc(bkTimeRange(b)) + "</b>  " + esc(b.title || KIND_RU[b.kind] || "Бронь"), [KIND_RU[b.kind] || "", b.location || ""].filter(Boolean).map(esc).join(", "), attBlock(b.attachments), b.note ? esc(String(b.note).slice(0, 200)) : ""].filter(Boolean);
  const taskLine = (t: any) => "▸ " + esc(t.title || "Задача") + (t.projects?.name ? " <i>(" + esc(t.projects.name) + ")</i>" : "");

  const named = findMembers(mem, text);
  /* Слова, которые не про дату и не про сам вопрос, — похоже, имя. Разбираем
     на токены руками: \b в JS считает кириллицу не-буквой и здесь бесполезен. */
  const leftovers = normRu(text).split(/[^a-zа-яё0-9]+/)
    .filter((w) => w.length >= 3 && !AVAIL_STOP.has(w) && !/^\d+$/.test(w) && !RU_MON.some((re) => re.test(w)));

  if (named.length) {
    const blocks = named.slice(0, 6).map((m: any) => {
      const mb = bookingsOf(m.id).slice().sort((a: any,b: any) => (a.all_day?0:tashMin(a.starts_at)) - (b.all_day?0:tashMin(b.starts_at)));
      const mt = tasksOf(m.id);
      const free = mb.length ? computeFree(mb) : "";
      return [section(mb.length ? DOT.yellow : DOT.green, esc(m.full_name) + (mb.length ? ": есть брони, " + mb.length : ": свободное время"), mb.length ? spaced(mb.map(bkLine)) : ["Броней нет, рабочий день 08:00–22:00"], false),
        mb.length ? (free ? "Свободные окна: <b>" + esc(free) + "</b>" : "Свободных окон нет.") : "",
        mt.length ? section(DOT.gray, "Задачи со сроком в этот день: " + mt.length, mt.slice(0, 8).map(taskLine)) : tksDown ? esc("Задачи сейчас не загрузились, попробуйте чуть позже.") : ""].filter(Boolean).join("\n\n");
    });
    await send(card("<b>Занятость</b>\n" + esc(dLabel), blocks));
    return;
  }

  /* Имя в вопросе было, но в команде такого нет — честно говорим об этом,
     иначе человек примет сводку по всем за ответ про своего сотрудника. */
  if (leftovers.length) {
    const names = mem.map((m: any) => m.full_name).slice(0, 20).join(", ");
    await tgSend(chatId, "<b>" + esc("Не понял, о ком речь") + "</b>\n" + esc("В команде: " + (names || "никого")) + "\n\n"
      + esc("Спросите так: «свободен ли Мираншах завтра». Ниже занятость на " + fmtDate(date) + "."), true);
  }

  const freeNames: string[] = []; const busyLines: string[] = [];
  const sorted = mem.slice().sort((a: any,b: any) => String(a.full_name).localeCompare(String(b.full_name), "ru"));
  for (const m of sorted) {
    const mb = bookingsOf(m.id);
    if (!mb.length) { freeNames.push(esc(m.full_name)); }
    else {
      const allDay = mb.some((b: any) => b.all_day);
      const label = allDay ? "весь день" : mb.slice().sort((a: any,b: any) => tashMin(a.starts_at) - tashMin(b.starts_at)).map((b: any) => bkTimeRange(b)).join(", ");
      const what = mb.map((b: any) => b.title || KIND_RU[b.kind] || "бронь").slice(0, 2).join(", ");
      busyLines.push("<b>" + esc(m.full_name) + "</b>: " + esc(label) + ", " + esc(what));
    }
  }
  await send(card("<b>Занятость</b>\n" + esc(dLabel), !bks.length && "Броней на этот день нет ни у кого.", section(DOT.yellow, "Есть брони: " + busyLines.length, busyLines), section(DOT.green, "Без броней: " + freeNames.length, freeNames)));
}

// ─── Решение по утверждению из Telegram (кнопки под «Просят проверить») ───
const RV: RvDeps = {
  rpc: (fn, args) => sb.rpc(fn, args) as any,
  waitGet: async (chatId) => { const { data } = await sb.from("tg_review_wait").select("*").eq("chat_id", chatId).maybeSingle(); return data || null; },
  waitSet: async (row) => { const { error } = await sb.from("tg_review_wait").upsert({ ...row, created_at: new Date().toISOString() }, { onConflict: "chat_id" }); if (error) console.log("[rv] wait:", error.message); return !error; },
  waitDel: async (chatId) => { await sb.from("tg_review_wait").delete().eq("chat_id", chatId); },
  waitTake: async (chatId) => { const { data, error } = await sb.from("tg_review_wait").delete().eq("chat_id", chatId).select("*"); if (error) console.log("[rv] take:", error.message); return (data && data[0]) || null; },
  tg: async (method, body) => { const r = await fetch(TG_API + "/" + method, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return await r.json().catch(() => ({})); },
  notify: async (profileId, eventType, data) => {
    const r = await fetch(SB_URL + "/functions/v1/tg-staff", { method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_SERVICE_KEY },
      body: JSON.stringify({ profile_id: profileId, event_type: eventType, data }) });
    if (!r.ok) console.log("[rv] notify:", r.status);
  },
  profileIdByTg: async (tgUserId) => { const { data } = await sb.from("profiles").select("id").eq("tg_user_id", tgUserId).is("archived_at", null).maybeSingle(); return data?.id || null; },
  now: () => Date.now(),
  redraw: async (chatId, msgId, task, tgUser) => { const { data, error } = await sb.rpc("task_card_tg", { p_task: task, p_tg_user: tgUser }); if (error) throw new Error(error.message); const r = data?.ok ? cardScreen(data, tkToday()) : gone(); await RV.tg("editMessageText", { chat_id: chatId, message_id: msgId, text: r.text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: r.kb }); },
  platformUrl: "https://detroyd.com",
};

/* сообщения коллег: внешний мир для _shared/dm.mjs. Кто нажал и ответил — только из Telegram */
const dmDb = (r: any) => { if (r.error) throw new Error(r.error.message); return r.data; };   // сбой базы — не «не нашли»
const dmDeps = (cqId = "") => ({
  me: async (tg: string) => tg ? dmDb(await sb.from("profiles").select("id,full_name,agency_id,role").eq("tg_user_id", tg).is("archived_at", null).maybeSingle()) : null,
  person: async (id: string) => dmDb(await sb.from("profiles").select("id,full_name,archived_at").eq("id", id).maybeSingle()),
  get: async (id: string) => (await sb.from("staff_messages").select(DM_COLS).eq("id", id).maybeSingle()).data,
  find: async (to: string, n: number) => { const r = await sb.from("staff_messages").select(DM_COLS).eq("to_id", to).or("tg_msg_id.eq." + Number(n) + ",tg_ask_id.cs.{" + Number(n) + "}").order("created_at", { ascending: false }).limit(1);
    if (r.error && /42P01|PGRST205/.test(String(r.error.code))) return null; return (dmDb(r) || [])[0] || null; },   // таблицы ещё нет — переписки тоже
  ack: async (id: string, to: string) => { const at = new Date().toISOString(), { data } = await sb.from("staff_messages").update({ ack_at: at, read_at: at }).eq("id", id).eq("to_id", to).is("ack_at", null).select(DM_COLS); return (data && data[0]) || null; },
  ask: async (id: string, n: number[]) => { await sb.from("staff_messages").update({ tg_ask_id: n }).eq("id", id); },
  seen: async (id: string) => { await sb.from("staff_messages").update({ read_at: new Date().toISOString() }).eq("id", id).is("read_at", null); },
  add: async (row: any) => { const { data, error } = await sb.from("staff_messages").insert(row).select("id"); if (error && error.code !== "23505") throw new Error(error.message); return data?.[0]?.id || null; },
  send: async (id: string, to: string) => { const r = await fetch(SB_URL + "/functions/v1/tg-staff", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_SERVICE_KEY }, body: JSON.stringify({ profile_id: to, event_type: "message", data: { id } }) }); return await r.json().catch(() => null); },
  say: async (chat: number|string, text: string) => { await RV.tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML" }); },
  toast: async (text: string) => { if (cqId) await RV.tg("answerCallbackQuery", { callback_query_id: cqId, ...(text ? { text } : {}) }); }, tg: RV.tg,
});
/* сбой переписки не должен отдать ответ коллеге ассистенту: говорим и останавливаемся */
async function dmReply(msg: any, text: string, hit: any): Promise<void> {
  try { await replyDm(msg, hit, text, dmDeps()); } catch (e) { console.error("[dm]", String((e as any)?.message || e).slice(0, 160)); await tgSend(msg.chat.id, esc(/agency_frozen/.test(String((e as any)?.message)) ? "Кабинет агентства заморожен, ответ не ушёл." : "Ответ не ушёл, попробуйте ещё раз.")); }
}

/* «Напомнить клиенту»: внешний мир для remind.mjs */
const NC = {
  tg: RV.tg, today: () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10),
  actor: async (tg: string) => tg ? (await sb.from("profiles").select("id,role,agency_id,is_director,archived_at").eq("tg_user_id", tg).is("archived_at", null).maybeSingle()).data : null,
  item: async (kind: string, id: string) => {
    const P = "projects(id,name,agency_id,tg_chat_id)";
    if (kind === "a") { const { data: a } = await sb.from("task_approvals").select("id,title,status,sent_at," + P).eq("id", id).maybeSingle() as any; return a ? { project: a.projects, title: a.title, sent_at: a.sent_at, open: a.status === "pending", data: { approval_id: a.id } } : null; }
    const { data: s } = await sb.from("content_shares").select("id,name,sheet_id,project_id,shared_at," + P).eq("id", id).maybeSingle() as any; if (!s) return null;
    const { count } = await sb.from("content_approvals").select("id", { count: "exact", head: true }).eq("project_id", s.project_id).eq("sheet_id", s.sheet_id).in("status", ["approved", "changes"]).gte("decided_at", s.shared_at);
    return { project: s.projects, title: s.name, sent_at: s.shared_at, open: !count, data: { sheet_id: s.sheet_id } };
  },
  mark: async (id: string, day: string) => { const { data } = await sb.from("deadline_reminders").upsert({ entity_type: "client_remind", entity_id: id, milestone: "day", due_key: day }, { onConflict: "entity_type,entity_id,milestone,due_key", ignoreDuplicates: true }).select("id"); return !!(data && data.length); },
  unmark: async (id: string, day: string) => { await sb.from("deadline_reminders").delete().eq("entity_type", "client_remind").eq("entity_id", id).eq("due_key", day); },
  send: async (pid: string, data: Record<string, unknown>) => { try { const r = await fetch(SB_URL + "/functions/v1/tg-send", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_SERVICE_KEY }, body: JSON.stringify({ project_id: pid, event_type: "client_remind", data }) }); return await r.json(); } catch (_e) { return { ok: false, error: "нет связи" }; } },
};

/* «Итоги недели — клиенту»: внешний мир для week.mjs */
const CW = {
  tg: RV.tg, today: NC.today, actor: NC.actor,
  project: async (id: string) => (await sb.from("projects").select("id,name,agency_id,tg_chat_id,cl_hidden").eq("id", id).maybeSingle()).data,
  week: (p: any, day: string) => weekLoad(sb, p, day),
  mark: async (id: string, key: string) => { const { data } = await sb.from("deadline_reminders").upsert({ entity_type: "client_week", entity_id: id, milestone: "week", due_key: key }, { onConflict: "entity_type,entity_id,milestone,due_key", ignoreDuplicates: true }).select("id"); return !!(data && data.length); },
  unmark: async (id: string, key: string) => { await sb.from("deadline_reminders").delete().eq("entity_type", "client_week").eq("entity_id", id).eq("due_key", key); },
  send: async (pid: string, data: Record<string, unknown>) => { try { const r = await fetch(SB_URL + "/functions/v1/tg-send", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_SERVICE_KEY }, body: JSON.stringify({ project_id: pid, event_type: "client_week", data }) }); return await r.json(); } catch (_e) { return { ok: false, error: "нет связи" }; } },
};

/* ═══ Создать задачу или запись через бота: внешний мир для create.mjs ═══ */
const PROF = "id,full_name,agency_id,role,is_pm,is_director,role_title,dept,permissions", DR = "id,kind,data,rev,state,msg_id,updated_at";
const tgCall = async (method: string, body: Record<string, unknown>) => { try { const x = await fetch(TG_API + "/" + method, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return await x.json(); } catch (_) { return { ok: false }; } };
/* подпись в уведомлении коллеге — как из кабинета (_tgBy) */
const signOf = (prof: any, agency?: string) => prof.role !== "member" ? "Генеральный профиль · " + (agency || "Агентство") : (prof.full_name || "Коллега") + (prof.is_director ? " · Директор" : prof.is_pm ? " · Проект-менеджер" : "");
function draftDeps(prof: any, fromId: number|string, chatId: number|string, cq: any = null) {
  let C: any = null, said = false; const tg = String(fromId), mine = () => sb.from("bot_drafts").select(DR).eq("profile_id", prof.id);
  const bad = (e: any, what: string) => { if (e) throw new Error("draft " + what + ": " + e.message); };
  const D: any = {
    prof, done: () => { if (cq && !said) { said = true; tgCall("answerCallbackQuery", { callback_query_id: cq.id }); } },
    toast: async (text: string) => { if (!cq) return void await tgSend(chatId, esc(text)); if (!said) { said = true; await tgCall("answerCallbackQuery", { callback_query_id: cq.id, text: text.slice(0, 190), show_alert: true }); } },
    /* люди агентства и проекты, где человек вправе создавать: владелец и директор — все, ведущий — свои, с правом «Проекты · правка» — видимые */
    ctx: async () => { if (C) return C; const a = accessOf(prof), all = a.isOwner || a.isDirector, edit = a.can("projects", "edit");
      const [ps, pj, dr, ag, seen] = await Promise.all([allRows(() => sb.from("profiles").select("id,full_name,role_title,dept").eq("agency_id", prof.agency_id).in("role", ["agency_owner", "member"]).is("archived_at", null).order("full_name").order("id")),
        allRows(() => sb.from("projects").select("id,name,lead_id,leads,own").eq("agency_id", prof.agency_id).eq("status", "active").order("name").order("id")),
        sb.from("planner_directions").select("id,name").eq("agency_id", prof.agency_id).is("archived_at", null).order("idx").limit(200), sb.from("agencies").select("name").eq("id", prof.agency_id).maybeSingle(), all || !edit ? [] : visibleProjects(sb, prof, true)]);
      const ok = new Set((seen as any[]).map((p) => String(p.id))), t = new Date(Date.now() + 5 * 3600e3).toISOString();
      return C = { me: String(prof.id), today: t.slice(0, 10), now: t.slice(11, 16), canAssign: all || a.isPM, sched: a.can("calendar"), dirs: (dr as any).data || [], agency: (ag as any).data?.name || "", people: labeled(ps), projects: pj.filter((p: any) => all || p.lead_id === prof.id || (Array.isArray(p.leads) && p.leads.map(String).includes(String(prof.id))) || ok.has(String(p.id))).map((p: any) => ({ id: p.id, name: p.name, own: !!p.own })) }; },
    open: async () => { const { data, error } = await mine().eq("state", "open").maybeSingle(); if (error) { console.error("draft open", error.message); return null; } return data; },
    byShort: async (id: string) => { const { data, error } = await mine().order("created_at", { ascending: false }).limit(30); bad(error, "find"); return (data || []).find((x: any) => short(x) === id) || null; },
    fresh: async (kind: string, data: any, src: string) => {
      const old = (await sb.from("bot_drafts").update({ state: "cancel", updated_at: new Date().toISOString() }).eq("profile_id", prof.id).eq("state", "open").neq("src", src).select("msg_id")).data || [];
      for (const o of old) if (o.msg_id) tgCall("editMessageReplyMarkup", { chat_id: chatId, message_id: o.msg_id });                      // у прежней карточки кнопок больше нет
      const { data: row, error } = await sb.from("bot_drafts").insert({ profile_id: prof.id, tg_user_id: tg, src, kind, data }).select(DR).single();
      if (error && error.code === "23505") { const { data: was } = await mine().eq("src", src).maybeSingle(); return { ...(was || {}), again: true }; }   // Telegram прислал то же сообщение ещё раз
      bad(error, "new"); return row; },
    save: async (row: any, data: any) => { const { data: x, error } = await sb.from("bot_drafts").update({ data, rev: row.rev + 1, updated_at: new Date().toISOString() }).eq("id", row.id).eq("rev", row.rev).eq("state", "open").select(DR).maybeSingle(); bad(error, "save"); return x; },
    cancel: async (row: any) => { await sb.from("bot_drafts").update({ state: "cancel", updated_at: new Date().toISOString() }).eq("id", row.id).eq("state", "open"); },
    commit: async (row: any) => { const { data, error } = await sb.rpc("bot_draft_commit", { p_draft: row.id, p_tg_user: tg }); if (error) { console.error("draft commit", error.message); return { ok: false, reason: "error" }; } if (!data?.ok) console.log("[draft] отказ:", String(data?.reason || "").slice(0, 80)); return data; },
    /* кто из участников уже занят в это время */
    clash: async (d: any, c: any) => { if (!d.date || !d.time || d.all) return []; const s = Date.parse(d.date + "T" + d.time + ":00+05:00"), e = s + (d.len || 60) * 6e4, who = whoOf(d, c);
      const { data } = await sb.from("bookings").select("title,starts_at,ends_at,all_day,booking_members!inner(member_id)").eq("agency_id", prof.agency_id).neq("status", "cancelled").in("booking_members.member_id", who).lt("starts_at", new Date(e).toISOString()).gt("ends_at", new Date(s).toISOString()).order("starts_at").limit(10);
      return (data || []).flatMap((b: any) => (b.booking_members || []).filter((m: any) => who.includes(String(m.member_id))).map((m: any) => ((c.people.find((p: any) => String(p.id) === String(m.member_id)) || {}).label || "Участник") + " уже занят(а) " + bkRange(b.starts_at, b.ends_at, b.all_day) + ": " + String(b.title || "").slice(0, 60))).slice(0, 4); },
    /* карточка живёт одним сообщением: кнопка правит её на месте, новое сообщение человека — переносит вниз */
    show: async (row: any, r: any, below = false) => {
      const body = { chat_id: chatId, text: r.text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: r.kb }, at = cq && !below ? cq.message?.message_id : row.msg_id;
      if (at && !below) { const j = await tgCall("editMessageText", { ...body, message_id: at }); if (j?.ok || /not modified/i.test(String(j?.description || ""))) return; }
      const [j] = await Promise.all([tgCall("sendMessage", body), at && below ? tgCall("deleteMessage", { chat_id: chatId, message_id: at }) : null]);
      if (j?.ok) await sb.from("bot_drafts").update({ msg_id: j.result.message_id }).eq("id", row.id); else console.error("draft show", String(j?.description || "нет связи").slice(0, 160)); },
    /* новая задача — исполнителям, кроме себя: то же уведомление, что из кабинета. Участникам записи пишет сама база */
    told: async (d: any, c: any, id: string) => { const to = whoOf(d, c).filter((x) => x !== c.me), nm = (x: string) => (c.people.find((p: any) => String(p.id) === x) || {}).label || "Сотрудник"; if (!to.length) return []; if (d.kind !== "task") return ["Участникам отправлено уведомление."];
      /* подпись «кто поставил» — как из кабинета (_tgBy) */
      const by = signOf(prof, c.agency);
      const data = { by, title: d.title, due: d.date || "", due_time: d.time || "", priority: d.pri || null, difficulty: d.diff || null, subtasks: d.subs.map((t: string) => ({ title: t, done: false })), attachments: d.links, project_name: d.proj ? (c.projects.find((p: any) => String(p.id) === String(d.proj)) || {}).name || "" : "Агентство", link: "https://detroyd.com" + (d.proj ? "/?p=" + d.proj : "/"), task_id: id, ...(d.proj ? { project_id: d.proj } : {}) };
      return await Promise.all(to.map(async (x) => { try { const q = await fetch(SB_URL + "/functions/v1/tg-staff", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_SERVICE_KEY }, body: JSON.stringify({ profile_id: x, event_type: "new_task", data }) }), j: any = await q.json().catch(() => ({}));
        return j?.ok ? nm(x) + ": уведомление отправлено." : nm(x) + (/Telegram/i.test(String(j?.skipped || "")) ? ": Telegram не подключён, задача видна в кабинете." : ": уведомление не ушло, задача видна в кабинете."); } catch (_) { return nm(x) + ": уведомление не ушло, задача видна в кабинете."; } })); },
  };
  return D;
}
/* ═══ Статус задачи через бота: внешний мир для status.mjs. Что можно и сама смена — база (task_card_tg, task_status_tg) ═══ */
function statusDeps(prof: any, fromId: number|string, chatId: number|string, cq: any = null, prefix = "") {
  let said = false; const tg = String(fromId), ag = prof?.agency_id;
  const rpc = async (fn: string, args: Record<string, unknown>) => { const { data, error } = await sb.rpc(fn, args); if (error) throw new Error(fn + " " + error.message); return data; };
  const D: any = {
    today: tkToday(), prefix, settle: (task: string) => dropWait(RV, chatId, task),
    card: (id: string) => rpc("task_card_tg", { p_task: id, p_tg_user: tg }),
    set: (id: string, to: string, from: string, reviewer: string | null) => rpc("task_status_tg", { p_task: id, p_tg_user: tg, p_status: to, p_from: from, p_review_by: reviewer }),
    toast: async (text: string, alert = false) => { if (!cq || said) return; said = true; await tgCall("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text: text.slice(0, 190), show_alert: alert } : {}) }); },
    show: (r: any, fresh = false) => sendScreen(chatId, r, fresh || !cq ? null : cq.message.message_id),
    by: async () => { const { data } = prof.role !== "member" ? await sb.from("agencies").select("name").eq("id", ag).maybeSingle() : { data: null }; return signOf(prof, (data as any)?.name); },
    notify: async (pid: string, event: string, data: Record<string, unknown>) => { try { const r = await fetch(SB_URL + "/functions/v1/tg-staff", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_SERVICE_KEY }, body: JSON.stringify({ profile_id: pid, event_type: event, data }) }); return await r.json(); } catch (_) { return { ok: false }; } },
    /* похожие по названию: сначала — что человек видит в кабинете (seen.mjs), потом — свои или те, где база разрешает сменить статус.
       Готовые за две недели — только когда просят вернуть в работу. Без названия («задача готова») — свои открытые */
    find: async (q: string, to: string) => {
      const me = String(prof.id), S = stems(q), Q = () => { const x = sb.from("project_tasks").select("id,title,status,due_date,project_id,assignee_id,assignees,review_by, projects(name)").eq("agency_id", ag); return to === "active" ? x.or("status.neq.done,completed_at.gte." + new Date(Date.now() - 14 * 864e5).toISOString()) : x.neq("status", "done"); };
      const own = (t: any) => doersOf(t).includes(me); let rows: any[] = [];
      if (S.length) rows = await allRows(() => Q().or(S.map((x: string) => "title.ilike.%" + x + "%").join(",")).order("id"));
      else { const [a, b] = await Promise.all([Q().eq("assignee_id", me).limit(1000), Q().contains("assignees", JSON.stringify([me])).limit(1000)]); if (a.error || b.error) throw new Error("find " + (a.error || b.error)!.message); rows = [...new Map([...(a.data || []), ...(b.data || [])].map((t: any) => [t.id, t])).values()]; }
      const near = matchTasks(q, rows).map((x: any) => x.t), seen = await seenOnly(sb, me, near); if (seen === null) throw new Error("seen");
      const top = matchTasks(q, seen), best = top.filter((x: any) => x.score === top[0]?.score).map((x: any) => x.t), out: any[] = [];
      /* чужих похожих у руководителя бывает много — права спрашиваем у первых двадцати, свои берём все */
      let left = 20; for (const pass of [best, top.map((x: any) => x.t).filter((t: any) => !best.includes(t))]) { for (const t of pass) { if (own(t) || String(t.review_by || "") === me) { out.push(t); continue; } if (left-- <= 0) continue; const c: any = await D.card(t.id); if (c?.ok && c.to?.length) out.push(t); } if (out.length) break; }
      return out; },
  };
  return D;
}
const TS_DOWN = "<b>" + "Не получилось открыть задачу" + "</b>\n" + "Ничего не изменилось. Повторите через минуту.";
/* фраза о статусе. sure — только сказанные прямо о задаче («задача … готова»): они раньше черновика, остальные — после него */
async function statusSaid(prof: any, fromId: number|string, chatId: number|string, text: string, sure: boolean, prefix = ""): Promise<boolean> {
  try { return await statusHeard(statusDeps(prof, fromId, chatId, null, prefix), text, sure); }
  catch (e) { console.error("[ts]", String((e as any)?.message || e).slice(0, 200)); await tgSend(chatId, TS_DOWN, true); return true; }
}
/* сбой черновика не роняет бота: говорим и не отдаём фразу ассистенту — он бы ответил, будто создал */
async function draftHeard(prof: any, fromId: number|string, chatId: number|string, text: string, o: any): Promise<boolean> {
  try { return await heard(draftDeps(prof, fromId, chatId), text, o); }
  catch (e) { console.error("[draft]", String((e as any)?.message || e).slice(0, 200)); if (!wantsCreate(text) && !o.files) return false; await tgSend(chatId, "<b>" + esc("Черновик не создался") + "</b>\n" + esc("Ничего не потерялось и не задвоилось. Повторите через минуту."), true); return true; }
}
/* файл или фото из чата — в хранилище агентства: в папку bot, откуда база разрешает прикрепить к созданному */
async function takeFile(prof: any, kind: string, m: any): Promise<any | string> {
  if (Number(m.file_size || 0) > 20 * 1024 * 1024) return "Telegram не отдаёт боту файлы больше 20 МБ. Загрузите файл на Диск и пришлите ссылку.";
  const buf = await tgVoiceBytes(m.file_id); if (!buf) return "Не получилось забрать файл из Telegram. Пришлите ещё раз.";
  const name = String(m.file_name || (m.mime_type ? "Файл" : "Фото.jpg")).slice(-120), mime = m.mime_type || "image/jpeg", safe = name.replace(/[^\w.\-]+/g, "_").slice(-80);
  const path = prof.agency_id + "/bot/" + Date.now() + "_" + crypto.randomUUID().slice(0, 8) + "_" + safe;
  const { error } = await sb.storage.from(kind === "booking" ? "booking-files" : "task-files").upload(path, buf, { upsert: false, contentType: mime });
  if (error) { console.error("draft file", error.message); return "Файл не сохранился: такой тип или размер хранилище не принимает. Пришлите ссылку."; }
  return { type: "file", path, name, size: Number(m.file_size || buf.byteLength || 0), mime };
}

// ─── Свободный чат с памятью ───
async function handleAIChat(chat: any, fromId: number|string, prof: any, question: string, prefix: string = "") {
  const tgId = String(fromId);
  /* у базы есть точный ответ («кто перегружен») — готовый экран, без модели */
  const rs = readyScreen(question, prof);
  if (rs) {
    const r = await showScreen(rs.screen, rs.view, 0, screenData(prof, fromId));
    if (r) {
      await sendScreen(chat.id, prefix ? { ...r, text: prefix + "\n\n" + r.text } : r);
      await saveMessage(tgId, prof.id, "user", question); await saveMessage(tgId, prof.id, "assistant", String(r.text).replace(/<[^>]+>/g, " ").slice(0, 600)); return;
    }
  }
  /* Деньги — владельцу и директору с финансами, при включённом разделе и с подтверждённого Telegram (finBotGate):
     и сводка, и деньги в обычном контексте. Прошлые ответы о деньгах тому, кому они сейчас закрыты, не подставляем. */
  const [gate, history, memory] = await Promise.all([finBotGate(prof, tgId), fetchHistory(tgId, prof.id, 20), fetchMemory(tgId, prof.id)]);
  const ctx = await buildContext(prof, gate.ok, question);
  const hist = gate.ok ? history : history.filter((h: any) => !(h.meta && h.meta.fin));
  const fin = gate.ok ? await finBotFor(prof, question, hist) : null;
  let ans = await askAI(question, ctx, hist, memory, fin);
  if (gate.reason === "no_trust" && isFinanceQ(question, null, [])) ans += "\n\n" + FIN_BOT_TRUST_HINT;
  const display = prefix ? prefix + "\n\n" + ans : ans;
  await tgSendAnswer(chat.id, display, ans);
  // фиксируем оба сообщения
  const meta = fin && fin.digest ? { fin: true } : null;
  await saveMessage(tgId, prof.id, "user", question, meta);
  await saveMessage(tgId, prof.id, "assistant", ans, meta);
  // раз в 6 пользовательских сообщений обновляем портрет в фоне
  const cnt = (memory?.msg_count || 0) + 1;
  if (cnt >= 6 && cnt % 6 === 0) {
    const bg = updateMemory(tgId, prof.id, prof).catch(() => {});
    try { if (typeof EdgeRuntime !== "undefined" && (EdgeRuntime as any)?.waitUntil) (EdgeRuntime as any).waitUntil(bg); } catch (_) {}
  }
}

/* Запрос — от Telegram? Telegram присылает секрет вебхука в заголовке
   X-Telegram-Bot-Api-Secret-Token (задаётся в setWebhook). Секрет выводится
   из токена бота (HMAC), поэтому отдельный ключ хранить не нужно, а знает его
   только тот, у кого есть токен. Без этой проверки любой, кто знает адрес
   функции и Telegram-id утверждающего, мог бы «нажать» за него «Утвердить».
   Апдейты приходят через tg-client: он пересылает этот заголовок как есть. */
let WEBHOOK_SECRET: string | null = null;
async function webhookSecret(): Promise<string> { return WEBHOOK_SECRET ||= await tgWebhookSecret(TG_BOT_TOKEN); }
/* "ok" — заголовок есть и верный; "none" — заголовка нет (секрет у вебхука
   ещё не включён: всё работает как раньше, кроме решений по утверждению);
   "bad" — заголовок есть, но чужой. */
async function fromTelegram(req: Request): Promise<"ok" | "none" | "bad"> {
  return secretVerdict(req.headers.get("x-telegram-bot-api-secret-token"), await webhookSecret()) as "ok" | "none" | "bad";
}
/* Отказывать и апдейтам без секрета — тем же секретом функций, что у tg-client. */
const REQUIRE_SECRET = Deno.env.get("TG_REQUIRE_SECRET") === "1";

serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const origin = await fromTelegram(req);
  if (!acceptUpdate(origin, REQUIRE_SECRET)) { console.log("[webhook] отклонён запрос: секрет " + origin); return new Response("forbidden", { status: 401 }); }
  /* Решение по утверждению — только из подтверждённого Telegram: иначе любой,
     кто знает Telegram-id утверждающего, мог бы «нажать» за него. */
  const trusted = origin === "ok";
  let update: any;
  try { update = await req.json(); } catch { return new Response("ok"); }
  /* В личном чате номер чата равен номеру отправителя; иначе апдейт подделан —
     ответ (задачи, контекст сотрудника) ушёл бы в чужой чат, а /stop отвязал бы чужой Telegram. */
  if (privateMismatch(update)) { console.log("[webhook] личный чат не совпадает с отправителем — пропущен"); return new Response("ok"); }

  try {
    const cq = update.callback_query;
    if (cq) {
      const data = cq.data; const cbChat = cq.message?.chat?.id;
      // ack и «record_voice» — fire-and-forget, не ждём
      const rvp = parseRv(data), dr = parseDr(data);
      if (dr) {                                                               // черновик отвечает на нажатие сам: подсказка — всплывающим окном
        const { data: prof } = await sb.from("profiles").select(PROF).eq("tg_user_id", String(cq.from?.id || "")).is("archived_at", null).maybeSingle();
        if (!trusted || !prof || prof.role === "client" || cq.message?.chat?.type !== "private") { await tgCall("answerCallbackQuery", { callback_query_id: cq.id }); return new Response("ok"); }
        const D = draftDeps(prof, cq.from.id, cbChat, cq);
        try { await pressedDr(D, { ...dr, src: "cb:" + cq.id }); } catch (e) { console.error("[draft]", String((e as any)?.message || e).slice(0, 200)); await D.toast("Не получилось, попробуйте ещё раз"); }
        D.done(); return new Response("ok");
      }
      const ts = parseTs(data);
      if (ts) {                                                               // статус задачи: подсказка — ответом на нажатие, карточка — в этом же сообщении
        if (cq.message?.chat?.type !== "private") { await tgCall("answerCallbackQuery", { callback_query_id: cq.id, text: "Только в личном чате с ботом", show_alert: true }); return new Response("ok"); }
        const { data: prof } = trusted ? await sb.from("profiles").select(PROF).eq("tg_user_id", String(cq.from?.id || "")).is("archived_at", null).maybeSingle() : { data: null };
        if (!prof || prof.role === "client") { await tgCall("answerCallbackQuery", { callback_query_id: cq.id }); return new Response("ok"); }
        const D = statusDeps(prof, cq.from.id, cbChat, cq);
        try { await pressedTs(D, ts); } catch (e) { console.error("[ts]", String((e as any)?.message || e).slice(0, 200)); await D.toast("Не получилось, попробуйте ещё раз", true); }
        return new Response("ok");
      }
      if (parseDm(data)) { try { if (trusted && cq.message?.chat?.type === "private") await pressedDm(cq, dmDeps(cq.id)); } catch (e) { console.error("[dm]", String((e as any)?.message || e).slice(0, 160)); } return new Response("ok"); }
      fetch(TG_API + "/answerCallbackQuery", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ callback_query_id: cq.id, text: rvp ? rvAckText(rvp.op) : (data === "tts" ? "Озвучиваю" : "") }) }).catch(() => {});
      if (rvp) {
        if (trusted) await handleReviewCallback(cq, RV);
        else { console.log("[rv] кнопка без секрета вебхука — пропущена"); if (cbChat) await tgSend(cbChat, "<b>" + esc("Не получилось, попробуйте ещё раз") + "</b>"); }
        return new Response("ok");
      }
      if (parseNc(data)) { if (trusted) await handleRemind(cq, NC); return new Response("ok"); }
      if (parseCw(data)) { if (trusted) await handleWeek(cq, CW); return new Response("ok"); }
      const mn = parseMn(data);
      if (mn) {
        if (cq.message?.chat?.type !== "private") return new Response("ok");                                // в группе — ни задач, ни денег
        const { data: prof } = await sb.from("profiles").select("id,full_name,agency_id,role,is_pm,is_director,role_title,dept,permissions").eq("tg_user_id", String(cq.from?.id || "")).is("archived_at", null).maybeSingle();
        if (!prof || prof.role === "client") return new Response("ok");
        await syncMenu(prof, cbChat);
        if (mn.screen === "q") { const q = questions(prof, await finOn(prof.agency_id))[Number(mn.view)]; if (q) { await rememberBanner(prof.agency_id, cbChat); await tgSend(cbChat, "<i>" + esc(q) + "</i>", false, false); await handleAIChat(cq.message.chat, cq.from.id, prof, q, ""); } return new Response("ok"); }
        const r = await showScreen(mn.screen, mn.view, mn.page, screenData(prof, cq.from.id)); if (r) await sendScreen(cbChat, r, mn.screen === "set" && mn.page === 1 ? null : cq.message.message_id);   // «Настроить» под сводкой — новым сообщением
        return new Response("ok");
      }
      if (data === "tts" && cbChat) {
        fetch(TG_API + "/sendChatAction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: cbChat, action: "record_voice" }) }).catch(() => {});
        const { data: row } = await sb.from("tg_last_answer").select("text").eq("chat_id", String(cbChat)).maybeSingle();
        const a = row?.text || "";
        if (a) { const audio = await ttsVoice(a); if (audio && audio.length > 500) await tgSendAudio(cbChat, audio); else await tgSend(cbChat, esc("Не удалось озвучить ответ. Нажмите кнопку ещё раз.")); }
      }
      return new Response("ok");
    }

    /* Группа стала супергруппой — переносим привязки. Только из подтверждённого
       Telegram: поддельный апдейт иначе увёл бы группу проекта в чужой чат. */
    const mig = update.message?.migrate_to_chat_id;
    if (mig && !acceptMigration(update, trusted)) { console.log("[webhook] перенос группы без секрета — пропущен"); return new Response("ok"); }
    if (mig && update.message?.chat?.id) {
      const oldId = String(update.message.chat.id);
      await sb.from("projects").update({ tg_chat_id: String(mig) }).eq("tg_chat_id", oldId);
      await sb.from("telegram_team_groups").update({ chat_id: String(mig) }).eq("chat_id", oldId);
      return new Response("ok");
    }

    const mcm = update.my_chat_member;
    if (mcm) {
      const st = mcm.new_chat_member?.status; const chat = mcm.chat;
      if ((st==="member"||st==="administrator") && (chat?.type==="group"||chat?.type==="supergroup")) {
        const done = await linkByIntent(chat, mcm.from?.id);
        if (!done) {
          await tgSend(chat.id, "<b>" + esc("Бот DETROYD SMART подключён") + "</b>\n" + esc("Отправьте код проекта ") + "<b>TRD-XXXX</b>" + esc(", если привязка не сработала автоматически."));
        }
      }
      return new Response("ok");
    }

    const msg = update.message ?? update.channel_post;
    const text: string = (msg?.text || "").trim();
    const chat = msg?.chat;
    const fromId = msg?.from?.id;
    if (!chat) return new Response("ok");

    /* Второй путь к той же привязке. Событие «my_chat_member» приходит не
       всегда — его может отсечь список allowed_updates у вебхука, — а
       служебное сообщение «в группу добавили участника» приходит всегда.
       Сверяем по номеру бота: чужого бота в чате принимать за свой нельзя. */
    const joined: any[] = msg?.new_chat_members || (msg?.new_chat_member ? [msg.new_chat_member] : []);
    if (joined.length && (chat.type === "group" || chat.type === "supergroup")
        && joined.some((u: any) => u?.is_bot && String(u?.id) === BOT_ID)) {
      if (await linkByIntent(chat, fromId)) return new Response("ok");
    }

    /* ответили на сообщение коллеги — это ему, раньше черновиков и ассистента */
    let dmHit: any = null;
    if (trusted && msg?.reply_to_message && chat?.type === "private") {
      try { dmHit = await answerTo(msg, dmDeps()); }
      catch (e) { console.error("[dm]", String((e as any)?.message || e).slice(0, 160)); await tgSend(chat.id, esc("Не получилось прочитать, на что вы ответили. Отправьте ещё раз.")); return new Response("ok"); }   // личный ответ не должен уйти ассистенту
    }
    const voice = msg?.voice || msg?.audio;
    if (dmHit && !voice) { await dmReply(msg, String(msg.text || msg.caption || ""), dmHit); return new Response("ok"); }
    if (voice && fromId && chat.type === "private") {
      const { data: prof } = await sb.from("profiles").select("id,full_name,agency_id,role,is_pm,is_director,role_title,dept,permissions").eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
      if (!prof) { await tgSend(chat.id, "<b>" + esc("Аккаунт не привязан") + "</b>\n" + esc("Отправьте свой код EMP-XXXX из платформы.")); return new Response("ok"); }
      if (prof.role === "client") return new Response("ok");
      await rememberBanner(prof.agency_id, chat.id); await syncMenu(prof, chat.id);   // баннер и кнопки для всех ответов на это голосовое
      try { await fetch(TG_API + "/sendChatAction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat.id, action: "typing" }) }); } catch (_) {}
      const rvW = trusted ? await reviewWaiting(chat.id, RV) : null;   // ждём комментарий «что поправить» — голос и есть он
      const { text: q, maybe } = await transcribeVoice(voice.file_id, voice.mime_type || "audio/ogg", voiceHint(prof));
      if (!q) { await tgSend(chat.id, "<b>" + esc(maybe ? "Не расслышал" : "Голосовое не распознано") + "</b>\n" + esc(maybe ? "Послышалось: «" + maybe.slice(0, 200) + "». Повторите чуть медленнее или напишите текстом, наугад ничего не делаю." : "Повторите чётче или напишите текстом."), true); return new Response("ok"); }
      if (dmHit) { await dmReply(msg, q, dmHit); return new Response("ok"); }
      if (rvW && await handleReviewReply(chat.id, fromId, q, rvW, RV)) return new Response("ok");
      /* «создай задачу …» голосом и правки к открытому черновику */
      const st = trusted && wantsStatus(q), heardAs = "<i>Распознал:</i> «" + esc(q) + "»";
      if (st && st.sure && await statusSaid(prof, fromId, chat.id, q, true, heardAs)) return new Response("ok");      // «задача … готова» — карточка с кнопками статуса
      if (trusted && await draftHeard(prof, fromId, chat.id, q, { voice: true, src: chat.id + ":" + msg.message_id })) return new Response("ok");
      if (st && await statusSaid(prof, fromId, chat.id, q, false, heardAs)) return new Response("ok");
      if (/свободн|свободен|занят|доступен|занятост/i.test(q)) {
        await handleAvailability(chat.id, prof, q);
        return new Response("ok");
      }
      if (/^расписан|моё расписан|когда (у меня )?съём|когда ближайшая|мои события/i.test(q)) {
        const r = await showScreen("sched", "", 0, screenData(prof, fromId)); if (r) await sendScreen(chat.id, r);
        return new Response("ok");
      }
      /* «какие у меня задачи» голосом — тот же готовый список, что кнопка «📋 Мои задачи», без модели */
      if (isMyTasksQ(q)) { await sendMyTasks(chat.id, fromId, prof, q, "<i>Распознал:</i> «" + esc(q) + "»"); return new Response("ok"); }
      const aq = askedAbout(q, tkToday());
      if (aq) { const r = await answerAsked(aq, q, screenData(prof, fromId)); await sendScreen(chat.id, { kb: r.kb, text: "<i>Распознал:</i> «" + esc(q) + "»\n\n" + r.text }); return new Response("ok"); }
      await handleAIChat(chat, fromId, prof, q, "<i>Распознал:</i> «" + esc(q) + "»");
      return new Response("ok");
    }

    /* фото и файлы — материалы к открытому черновику (или сразу с подписью «создай задачу …») */
    const media = msg?.document || (Array.isArray(msg?.photo) ? msg.photo[msg.photo.length - 1] : null) || msg?.video;
    if (media && fromId && trusted && chat.type === "private") {
      const { data: prof } = await sb.from("profiles").select(PROF).eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
      if (!prof || prof.role === "client") return new Response("ok");
      const cap = String(msg.caption || "").trim(), w = wantsCreate(cap), D = draftDeps(prof, fromId, chat.id); let row = w ? null : await D.open();
      for (let i = 0; !w && !row && msg.media_group_id && i < 5; i++) { await new Promise((res) => setTimeout(res, 700)); row = await D.open(); }   // альбом: черновик ещё создаётся из первой картинки
      if (!w && !row) { await tgSend(chat.id, "<b>" + esc("Куда прикрепить?") + "</b>\n" + esc("Сначала скажите, что создать: «создай задачу …». Потом пришлите файл, прикреплю."), true); return new Response("ok"); }
      const f = await takeFile(prof, w ? w.kind : row.kind, media); if (typeof f === "string") { await tgSend(chat.id, esc(f), true); if (!w) return new Response("ok"); }
      await draftHeard(prof, fromId, chat.id, cap, { src: chat.id + ":" + msg.message_id, files: typeof f === "string" ? [] : [f], links: linksOf(cap, msg.caption_entities) });
      return new Response("ok");
    }

    if (!text) return new Response("ok");

    /* Ждём комментарий к возврату на доработку — следующее обычное сообщение
       в личном чате и есть он. Команды, кнопки меню и коды привязки идут своим путём. */
    /* Код «Деньги в Telegram» из кабинета: подтверждает этот Telegram для ответов о деньгах (bot_fin_trust_redeem) —
       только если именно он привязан к профилю, которому выдан код. Секрет вебхука (trusted) здесь не нужен:
       подделать отправителя мало — нужен сам код (выдаётся после входа в кабинет, 40 бит, 10 минут), а подмену
       личного чата отсекает privateMismatch выше. */
    const finCode = chat.type === "private" && fromId ? String(text || "").trim().match(/^FIN-[0-9A-F]{10}$/i) : null;
    if (finCode) {
      const { data: rd, error: rdErr } = await sb.rpc("bot_fin_trust_redeem", { p_code: finCode[0], p_tg: String(fromId) });
      const R: Record<string, string> = {
        ok: "<b>Готово</b>\n" + esc("Спрашивайте о деньгах агентства: «сколько на счетах», «приход за декабрь», «сколько в NUR и куда ушло», «кто нам должен»."),
        other_tg: "<b>" + esc("Этот Telegram не привязан к вашему профилю") + "</b>\n" + esc("Код выдан профилю, к которому привязан другой Telegram. Если профиль ваш — проверьте привязку в кабинете и скажите руководителю: к профилю мог быть привязан чужой Telegram."),
        expired: "<b>" + esc("Код устарел") + "</b>\n" + esc("Возьмите новый в кабинете: Финансы → «Деньги в Telegram» → «Включить»."),
        not_found: "<b>" + esc("Код не найден") + "</b>\n" + esc("Возьмите новый в кабинете: Финансы → «Деньги в Telegram» → «Включить»."),
        no_right: "<b>" + esc("Нет права на финансы") + "</b>\n" + esc("Деньги в Telegram — владельцу и директору с правом на финансы."),
      };
      if (rdErr) console.log("[fin] код не проверился:", String(rdErr.message || "").slice(0, 200));
      await tgSend(chat.id, rdErr ? esc("Не получилось проверить код — попробуйте через минуту.") : (R[String(rd)] || R.not_found));
      return new Response("ok");
    }
    if (trusted && fromId && chat.type === "private" && !isNotComment(text) && !extractCode(text)) {
      const rvW = await reviewWaiting(chat.id, RV);
      if (rvW && await handleReviewReply(chat.id, fromId, text, rvW, RV)) return new Response("ok");
    }

    if (/^\/stop/i.test(text) && fromId) {
      // Только личный чат. В группе команду видят все участники, включая клиента,
      // и там она читается как «отключить бота всем» — хотя снимает привязку
      // только у того, кто её отправил. Убираем повод для недоразумения.
      if (chat.type !== "private") {
        await tgSend(chat.id, "<b>" + esc("Команда работает только в личном чате") + "</b>\n" + esc("Откройте личный чат с ботом и отправьте /stop там. Она снимает только вашу собственную привязку — на других участников и на эту группу не влияет."));
        return new Response("ok");
      }
      // Профиль ищем строго по отправителю: снять можно только СВОЮ привязку,
      // чужую не тронуть при всём желании — id берётся из апдейта Telegram,
      // а не из текста сообщения.
      // /stop может нажать даже архивированный (чтобы отписаться) — не фильтруем архивных здесь
      const { data: p } = await sb.from("profiles").select("id").eq("tg_user_id", String(fromId)).maybeSingle();
      if (p) {
        const { data: off, error: offErr } = await sb.from("profiles")
          .update({ tg_user_id: null, tg_linked_at: null }).eq("id", p.id).select("id,tg_user_id").maybeSingle();
        // Та же проверка, что и при привязке: сначала читаем результат, потом отвечаем.
        if (offErr || !off || off.tg_user_id) {
          console.error("/stop: отвязка не сохранилась", p.id, offErr?.message || "");
          await tgSend(chat.id, "<b>" + esc("Отключить не вышло") + "</b>\n" + esc("База не сняла привязку — попробуйте ещё раз через минуту."));
        } else {
          await tgSend(chat.id, "<b>" + esc("Уведомления отключены") + "</b>\n" + esc("Чтобы вернуть, отправьте свой код EMP-XXXX."));
        }
      }
      else { await tgSend(chat.id, esc("Аккаунт не привязан — отключать нечего.")); }
      return new Response("ok");
    }

    const startM = text.match(/^\/start(?:@\w+)?(?:\s+(\S+))?/i);
    const payload = startM ? startM[1] : null;
    const found = extractCode(payload || text);
    if (found) {
      if (found.kind === "emp")       await linkStaff(chat.id, chat.type, fromId, found.code);
      else if (found.kind === "team") await linkTeam(chat.id, chat.type, found.code, chat.title);
      else                            await linkGroup(chat.id, chat.type, found.code);
      return new Response("ok");
    }

    // Голый /start — кнопка «Запустить» в пустом чате шлёт его без кода. Раньше
    // бот на это молчал, и молчание читалось как «сломался». Отвечаем тем, что
    // человек и хотел узнать: узнаёт его бот или ещё нет.
    if (startM && !found && fromId && chat.type === "private") {
      const { data: sp } = await sb.from("profiles").select("id,full_name,agency_id,role,is_pm,is_director,role_title,dept,permissions")
        .eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
      if (sp) await syncMenu(sp, chat.id, true);
      if (sp) await tgSend(chat.id, "<b>" + esc("Аккаунт привязан") + "</b>\n" + esc((sp.full_name || "Коллега") + ", задачи, сроки и расписание приходят сюда."), true);
      else    await tgSend(chat.id, "<b>" + esc("Аккаунт не привязан") + "</b>\n" + esc("Отправьте свой код EMP-XXXX из платформы."));
      return new Response("ok");
    }

    /* простой вопрос о своих задачах — готовым списком; с условием («сложные», «на завтра») — модели, она фильтрует */
    const hit = pressed(text);
    const screen = hit ? hit.screen : isMyTasksQ(text) || /^\/tasks|^дедлайн|^\/deadlines/i.test(text) ? "tasks" : /^расписан|^моё расписан|^события|^\/schedule/i.test(text) ? "sched"
      : /^\/today/i.test(text) ? "today" : /что спросить|^\/help|помощь/i.test(text) ? "ask" : /^\/settings|^настро(й|ить|йки)( мои)? уведомлени/i.test(text) ? "set" : "";
    const wantsGrow = screen === "grow" || /как расти/i.test(text);
    if (screen && !wantsGrow && fromId && chat.type === "private") {
      const { data: prof } = await sb.from("profiles").select("id,full_name,agency_id,role,is_pm,is_director,role_title,dept,permissions").eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
      if (!prof) { await tgSend(chat.id, "<b>" + esc("Аккаунт не привязан") + "</b>\n" + esc("Отправьте свой код EMP-XXXX из платформы.")); return new Response("ok"); }
      if (prof.role === "client") return new Response("ok");
      await rememberBanner(prof.agency_id, chat.id); await syncMenu(prof, chat.id);
      if (isMyTasksQ(text)) { await sendMyTasks(chat.id, fromId, prof, text); return new Response("ok"); }
      const r = await showScreen(screen, "", 0, screenData(prof, fromId)); if (r) await sendScreen(chat.id, r);
      return new Response("ok");
    }

    /* «создай задачу …», «запиши съёмку …» и правки к открытому черновику — раньше остальных ответов */
    if (trusted && fromId && chat.type === "private" && !startM && !/^\//.test(text)) {
      const { data: prof } = await sb.from("profiles").select(PROF).eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
      const st = prof && prof.role !== "client" && wantsStatus(text);
      if (st && st.sure && await statusSaid(prof, fromId, chat.id, text, true)) return new Response("ok");             // «задача … готова» — карточка с кнопками статуса
      if (prof && prof.role !== "client" && await draftHeard(prof, fromId, chat.id, text, { src: chat.id + ":" + msg.message_id, links: linksOf(text, msg.entities) })) return new Response("ok");
      if (st && await statusSaid(prof, fromId, chat.id, text, false)) return new Response("ok");
    }

    const wantsAvail = /свободн|свободен|занят|доступен|занятост/i.test(text);
    if (wantsAvail && fromId && chat.type === "private") {
      const { data: prof } = await sb.from("profiles").select("id,full_name,agency_id,role,is_pm,is_director,role_title,dept,permissions").eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
      if (!prof) { await tgSend(chat.id, "<b>" + esc("Аккаунт не привязан") + "</b>\n" + esc("Отправьте свой код EMP-XXXX из платформы.")); return new Response("ok"); }
      if (prof.role === "client") return new Response("ok");
      await rememberBanner(prof.agency_id, chat.id); await syncMenu(prof, chat.id);   // ответ про занятость
      try { await fetch(TG_API + "/sendChatAction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat.id, action: "typing" }) }); } catch (_) {}
      await handleAvailability(chat.id, prof, text);
      return new Response("ok");
    }

    if (fromId && chat.type === "private" && !startM && (wantsGrow || text.length >= 3)) {
      const { data: prof } = await sb.from("profiles").select("id,full_name,agency_id,role,is_pm,is_director,role_title,dept,permissions").eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
      if (!prof) { await tgSend(chat.id, "<b>" + esc("Аккаунт не привязан") + "</b>\n" + esc("Отправьте свой код EMP-XXXX из платформы.")); return new Response("ok"); }
      if (prof.role === "client") return new Response("ok");
      await rememberBanner(prof.agency_id, chat.id); await syncMenu(prof, chat.id);   // свободный чат с ассистентом
      try { await fetch(TG_API + "/sendChatAction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat.id, action: "typing" }) }); } catch (_) {}
      /* контент и отчёты на любую дату — готовым экраном с кнопками, без модели: она бы додумывала */
      const aq = wantsGrow ? null : askedAbout(text, tkToday());
      if (aq) { await sendScreen(chat.id, await answerAsked(aq, text, screenData(prof, fromId))); return new Response("ok"); }
      const q = wantsGrow ? "Как мне повысить эффективность? Над какой метрикой поработать и какими техниками?" : text;
      await handleAIChat(chat, fromId, prof, q, "");
      return new Response("ok");
    }

    return new Response("ok");
  } catch (e) {
    console.error("[tg-webhook]", e);
    return new Response("ok");
  }
});
