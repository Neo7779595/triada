// DETROYD SMART · booking-notify — пишет сотруднику в личный чат бота о назначении на бронь и о её переносе.
// Вход (POST JSON): { booking_id, member_id?, role?, moved? }
//   moved = { start, end, all_day, by, to_start, to_end, to_all_day } — прежнее и новое время и кто перенёс: вместо «назначена» уйдёт «перенесена».
//   Его шлёт booking_moves_sweep() из базы (миграция 20261230150000_booking_moves), всегда с member_id.
//   Если member_id указан → шлём одному. Если нет → шлём всем участникам брони.
// Триггер БД дергает эндпоинт через pg_net сразу после INSERT в booking_members.
//
// Кто вправе звать: только триггер базы — заголовок x-fn-secret со случайным секретом
// из Vault (имя «fn:booking-notify», миграция 20261211040000_fn_secrets). Сверяет его
// база (fn_secret_ok), значение секрета в коде и в адресах не встречается. Раньше
// здесь был ключ публикации в адресе запроса, вписанный и в код, и в триггер.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { appBtn, bookingPlace } from "../_shared/open.mjs";
import { card, quote, title } from "../_shared/fmt.mjs";
import { quietNow, tkHour } from "../_shared/notify.mjs";

const TG = "https://api.telegram.org/bot" + Deno.env.get("TG_BOT_TOKEN")!;
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const PLATFORM_URL = "https://detroyd.com";
const sb = createClient(SB_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const CORS = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, content-type, x-fn-secret", "Access-Control-Allow-Methods":"POST, OPTIONS" };
const esc = (s: any) => String(s ?? "").replace(/[<>&]/g, (c) => ({ "<":"&lt;", ">":"&gt;", "&":"&amp;" }[c]!));

/* Секрет вызова сверяет база: здесь его значения нет. Верный ответ кешируем на минуту,
   чтобы пачка назначений не била в базу на каждое. */
let okUntil = 0, okValue = "";
async function callerOk(req: Request): Promise<boolean> {
  const v = req.headers.get("x-fn-secret") || "";
  if (v.length < 32 || v.length > 256) return false;
  if (okValue && Date.now() < okUntil && v.length === okValue.length) {
    let d = 0; for (let i = 0; i < v.length; i++) d |= v.charCodeAt(i) ^ okValue.charCodeAt(i);
    if (d === 0) return true;
  }
  const { data, error } = await sb.rpc("fn_secret_ok", { p_name: "booking-notify", p_value: v });
  if (error) { console.error("fn_secret_ok", error.message); return false; }
  if (data === true) { okValue = v; okUntil = Date.now() + 60_000; return true; }
  return false;
}

/* ═══ Баннер агентства ═══
   Сообщения бота выглядят одинаково во всех контурах: личка сотрудника,
   личка клиента, группа проекта, командная группа. Картинка берётся из
   agencies.tg_banner_url.

   Ограничение Telegram: подпись под фото — 1024 знака, обычное сообщение —
   4096. Если текст длиннее, шлём его без картинки: карточка, обрезанная на
   середине предложения, хуже карточки без баннера. */
const TG_CAPTION_LIMIT = 1024;
async function agencyBanner(agencyId: string | null | undefined): Promise<string | null> {
  if (!agencyId) return null;
  const { data } = await sb.from("agencies").select("tg_banner_url").eq("id", agencyId).maybeSingle();
  const u = data?.tg_banner_url;
  return (u && String(u).trim()) ? String(u).trim() : null;
}
function tgCall(chatId: any, text: string, banner: string | null, extra: Record<string, unknown> = {}) {
  const fits = !!banner && String(text || "").length <= TG_CAPTION_LIMIT;
  return fits
    ? { method: "sendPhoto",  body: { chat_id: chatId, photo: banner, caption: text, parse_mode: "HTML", ...extra } }
    : { method: "sendMessage", body: { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra } };
}

const KIND_MAP: Record<string,{icon:string,name:string,head:string,moved:string}> = {
  shoot:   { icon:"", name:"Съёмка",    head:"Съёмка назначена", moved:"Съёмка перенесена" },
  meeting: { icon:"", name:"Встреча",   head:"Встреча назначена", moved:"Встреча перенесена" },
  call:    { icon:"", name:"Звонок",    head:"Звонок назначен", moved:"Звонок перенесён" },
  montage: { icon:"", name:"Монтаж",    head:"Монтаж назначен", moved:"Монтаж перенесён" },
  task:    { icon:"", name:"Работа",    head:"Работа назначена", moved:"Работа перенесена" },
  other:   { icon:"", name:"Событие",   head:"Событие назначено", moved:"Событие перенесено" },
};
const ROLE_MAP: Record<string,string> = {
  photographer:"фотограф", operator:"оператор", videographer:"видеограф",
  assistant:"ассистент",  director:"режиссёр",  producer:"продюсер",
  stylist:"стилист",      makeup:"визажист",    model:"модель",
  editor:"монтажёр",      designer:"дизайнер",  manager:"менеджер",
};
const MONTHS = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const DOW = ["воскресенье","понедельник","вторник","среда","четверг","пятница","суббота"];

function toTk(iso: string): Date { return new Date(new Date(iso).getTime() + 5*3600*1000); }
function fmtDate(iso: string): string { const d = toTk(iso); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; }
function fmtDowDate(iso: string): string { const d = toTk(iso); return `${DOW[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; }
function fmtTime(iso: string): string { const d = toTk(iso); return `${String(d.getUTCHours()).padStart(2,"0")}:${String(d.getUTCMinutes()).padStart(2,"0")}`; }
function fmtRange(startIso: string, endIso: string, allDay: boolean): string {
  if (allDay) return "весь день";
  const s = toTk(startIso), e = toTk(endIso);
  const sd = s.toISOString().slice(0,10), ed = e.toISOString().slice(0,10);
  if (sd === ed) return `${fmtTime(startIso)} – ${fmtTime(endIso)}`;
  return `${fmtDate(startIso)} ${fmtTime(startIso)} – ${fmtDate(endIso)} ${fmtTime(endIso)}`;
}
function humanDelta(startIso: string): string {
  const nowTk = new Date(Date.now() + 5*3600*1000);
  const s = toTk(startIso);
  const nowMid = new Date(Date.UTC(nowTk.getUTCFullYear(), nowTk.getUTCMonth(), nowTk.getUTCDate()));
  const sMid   = new Date(Date.UTC(s.getUTCFullYear(),   s.getUTCMonth(),     s.getUTCDate()));
  const diff = Math.round((sMid.getTime() - nowMid.getTime()) / 86400000);
  if (diff === 0) return "сегодня";
  if (diff === 1) return "завтра";
  if (diff === -1) return "вчера";
  if (diff > 1 && diff <= 7) return `через ${diff} дн.`;
  if (diff < -1) return `${Math.abs(diff)} дн. назад`;
  return "";
}
function locMapUrl(loc: string): string { return `https://yandex.ru/maps/?text=${encodeURIComponent(loc)}`; }

type Moved = { start: string, end: string, all_day: boolean, by: string | null, to_start: string, to_end: string, to_all_day: boolean };
const fmtWhen = (a: string, z: string, all: boolean) => toTk(a).toISOString().slice(0, 10) === toTk(z).toISOString().slice(0, 10) || all ? `${fmtDowDate(a)}, ${fmtRange(a, z, all)}` : fmtRange(a, z, all);

async function sendOne(bookingId: string, memberId: string, role: string | null, moved: Moved | null = null): Promise<{ok:boolean, err?:string, skipped?:string}> {
  // 1. Бронь
  const { data: b } = await sb.from("bookings").select("*").eq("id", bookingId).maybeSingle();
  if (!b) return { ok:false, err:"booking not found" };
  if (moved) {      // новое время — то, о котором решила база: пока шёл вызов, событие могли сдвинуть ещё раз, об этом будет своё сообщение
    if (b.status !== "hold" && b.status !== "busy") return { ok:false, skipped:"not active" };
    b.starts_at = moved.to_start; b.ends_at = moved.to_end; b.all_day = moved.to_all_day;
  }

  // 2. Профиль получателя — только участник этой брони и того же агентства
  const { data: bm } = await sb.from("booking_members").select("member_id").eq("booking_id", bookingId).eq("member_id", memberId).maybeSingle();
  if (!bm) return { ok:false, skipped:"not a member" };
  const { data: p } = await sb.from("profiles").select("id,full_name,tg_user_id,tg_settings,agency_id,archived_at").eq("id", memberId).maybeSingle();
  if (!p) return { ok:false, err:"profile not found" };
  if (p.archived_at || String(p.agency_id || "") !== String(b.agency_id || "")) return { ok:false, skipped:"not in agency" };
  if (!p.tg_user_id) return { ok:false, skipped:"no tg" };
  const settings = p.tg_settings || {};
  if (settings.booking_assigned === false) return { ok:false, skipped:"disabled" };

  // 3. Постановщик, а при переносе — кто перенёс
  let creatorName = "";
  const whoId = moved ? moved.by : b.created_by;
  if (whoId) {
    const { data: c } = await sb.from("profiles").select("full_name").eq("id", whoId).maybeSingle();
    creatorName = c?.full_name || "";
  }

  // 4. Проект
  let projectName = "";
  if (b.project_id) {
    const { data: pr } = await sb.from("projects").select("name").eq("id", b.project_id).maybeSingle();
    projectName = pr?.name || "";
  }

  // 5. Собираем текст
  const K = KIND_MAP[b.kind] || KIND_MAP.other;
  const roleText = role ? (ROLE_MAP[role] || role) : "";
  const delta = humanDelta(b.starts_at);
  const dateLine = (delta ? `${esc(delta)}, ` : "") + fmtDowDate(b.starts_at);
  const timeLine = fmtRange(b.starts_at, b.ends_at, b.all_day);

  const note = String(b.note || "").trim(), fact = (k: string, v: string) => v ? k + ": <b>" + v + "</b>" : "";
  /* Заметку подрезаем: без ограничения одна длинная заметка выбивала карточку за лимит подписи и лишала её баннера. */
  const sameStart = !!moved && new Date(moved.start).getTime() === new Date(b.starts_at).getTime() && !!moved.all_day === !!b.all_day;   // сдвинули только конец
  const text = moved ? card(title("◆", esc(sameStart ? "Время изменено" : K.moved)), "<b>" + esc(b.title || K.name) + "</b>\n" + quote([fact("Было", esc(fmtWhen(moved.start, moved.end, !!moved.all_day))),
    fact("Стало", (delta ? esc(delta) + ", " : "") + esc(fmtWhen(b.starts_at, b.ends_at, !!b.all_day))), fact("Место", esc(b.location || "")), fact("Проект", esc(projectName)), fact("Кто перенёс", esc(creatorName))].filter(Boolean), false))
    : card(title("◆", esc(K.head)), "<b>" + esc(b.title || K.name) + "</b>\n" + quote([fact("Дата", dateLine), fact("Время", esc(timeLine)), fact("Место", esc(b.location || "")), fact("Роль", esc(roleText)),
    fact("Проект", esc(projectName)), fact("Назначил", esc(creatorName))].filter(Boolean), false), note && "<b>Заметка</b>\n" + quote([esc(note.length > 500 ? note.slice(0, 500) + "…" : note)], false));

  // 6. Кнопки
  type Btn = { text: string; url?: string; web_app?: { url: string }; callback_data?: string };
  const kb: Btn[][] = [];
  const row1: Btn[] = [];
  row1.push(appBtn(bookingPlace(b.kind, bookingId)));   // личный чат: открывается прямо в Telegram
  kb.push(row1);
  if (b.location) kb.push([{ text: "Открыть карту", url: locMapUrl(b.location) }]);

  // 7. Шлём — с баннером агентства, если текст помещается в подпись
  const banner = await agencyBanner(b.agency_id);
  const extra = { reply_markup: { inline_keyboard: kb }, ...(quietNow(p, tkHour()) ? { disable_notification: true } : {}) };
  const call = tgCall(p.tg_user_id, text, banner, extra);
  let ok = false, errText: string | null = null;
  try {
    let r = await fetch(TG + "/" + call.method, { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(call.body) });
    let jr = await r.json();
    ok = !!jr.ok;
    /* Баннер не ушёл (битая ссылка, недоступный файл) — сообщение обязано
       дойти всё равно: назначение на съёмку важнее оформления. */
    if (!ok && call.method === "sendPhoto") {
      const plain = tgCall(p.tg_user_id, text, null, extra);
      r = await fetch(TG + "/sendMessage", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(plain.body) });
      jr = await r.json();
      ok = !!jr.ok;
    }
    if (!ok) errText = jr.description || "telegram error";
  } catch (_e) { errText = "network error"; }          // текст сетевой ошибки содержит адрес с токеном бота

  // 8. Лог
  await sb.from("telegram_outbox").insert({
    project_id: b.project_id || null,
    agency_id: b.agency_id,
    chat_id: p.tg_user_id,
    event_type: moved ? "staff:booking_moved" : "staff:booking_assigned",
    payload: moved ? { booking_id: bookingId, member_id: memberId, from: moved.start, to: b.starts_at } : { booking_id: bookingId, member_id: memberId, role },
    status: ok ? "sent" : "failed",
    attempts: 1,
    last_error: errText,
    sent_at: ok ? new Date().toISOString() : null,
  });

  return ok ? { ok:true } : { ok:false, err: errText || "unknown" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await callerOk(req))) return new Response(JSON.stringify({error:"forbidden"}), { status:403, headers:{...CORS,"Content-Type":"application/json"} });

  let body: any;
  try { body = await req.json(); } catch { return new Response(JSON.stringify({error:"bad json"}), { status:400, headers:{...CORS,"Content-Type":"application/json"} }); }

  const bookingId = String(body.booking_id ?? "");
  if (!bookingId) return new Response(JSON.stringify({error:"booking_id required"}), { status:400, headers:{...CORS,"Content-Type":"application/json"} });

  const memberId = body.member_id ? String(body.member_id) : null;
  const role = body.role ? String(body.role) : null;
  const mv = body.moved;
  const moved: Moved | null = mv && [mv.start, mv.end, mv.to_start, mv.to_end].every((x) => !isNaN(Date.parse(x))) ? { start: String(mv.start), end: String(mv.end), all_day: !!mv.all_day, by: mv.by ? String(mv.by) : null, to_start: String(mv.to_start), to_end: String(mv.to_end), to_all_day: !!mv.to_all_day } : null;
  if (mv && (!moved || !memberId)) return new Response(JSON.stringify({error:"bad moved"}), { status:400, headers:{...CORS,"Content-Type":"application/json"} });

  if (memberId) {
    const r = await sendOne(bookingId, memberId, role, moved);
    return new Response(JSON.stringify(r), { headers:{...CORS,"Content-Type":"application/json"} });
  }

  // Broadcast всем участникам
  const { data: members } = await sb.from("booking_members").select("member_id, role").eq("booking_id", bookingId);
  const results: any[] = [];
  for (const m of (members || [])) {
    const r = await sendOne(bookingId, String(m.member_id), m.role || null);
    results.push({ member_id: m.member_id, ...r });
  }
  return new Response(JSON.stringify({ ok:true, results }), { headers:{...CORS,"Content-Type":"application/json"} });
});
