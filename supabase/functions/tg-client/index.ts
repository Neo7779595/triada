// TRIADA · tg-client — клиентский контур бота.
//
// Функция стоит ПЕРЕД tg-webhook и решает ровно одну задачу: понять, кто пишет.
// Клиент в групповом чате проекта или в личке — отвечаем сами, строго в рамках
// его проекта. Всё остальное (сотрудники, коды привязки, голос, файлы, кнопки)
// без единого изменения уходит в tg-webhook. Любая ошибка в клиентской ветке
// тоже приводит к форварду — контур сотрудников сломать нельзя.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  identify, loadProject, clientOf, linkClient,
  routeClient, menuIntent, shouldAnswerInGroup,
  askClientAI, escalate, clientContext, CLIENT_MENU,
  renderStatus, renderStages, renderPlan, renderReport, renderMetrics,
  renderPending, renderTeam, renderHelp, renderDigest,
  progressOf, forecast, parsePlan, metricsOf, briefProgress,
} from "./client.ts";
import { tgWebhookSecret } from "./secret.ts";
import { secretVerdict, acceptUpdate, privateMismatch } from "./gate.mjs";
import { parseCa, handleApproveCallback, handleApproveReply, refuseText } from "./approve.mjs";

const TG_BOT_TOKEN = Deno.env.get("TG_BOT_TOKEN")!;
const TG_API = "https://api.telegram.org/bot" + TG_BOT_TOKEN;
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
/* Ключ админ-действий (info, setup, rollback, selftest) — только из секретов
   функций, без запасного в коде: setup перенастраивает вебхук бота. Нет секрета
   или он короче 24 знаков — админ-действия выключены. */
const ADMIN_KEY = Deno.env.get("PUBLISH_KEY") || "";
function adminOk(given: string | null): boolean {
  if (!ADMIN_KEY || ADMIN_KEY.length < 24 || !given || given.length !== ADMIN_KEY.length) return false;
  let d = 0; for (let i = 0; i < given.length; i++) d |= given.charCodeAt(i) ^ ADMIN_KEY.charCodeAt(i);
  return d === 0;
}
const UPSTREAM = SB_URL + "/functions/v1/tg-webhook";
const SELF_URL = SB_URL + "/functions/v1/tg-client";

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
/* Отказывать и апдейтам без секрета. Включается секретом функций TG_REQUIRE_SECRET=1,
   когда журнал показал «secret: ok» у живых апдейтов (иначе бот перестанет отвечать). */
const REQUIRE_SECRET = Deno.env.get("TG_REQUIRE_SECRET") === "1";
let WEBHOOK_SECRET: string | null = null;
async function webhookSecret(): Promise<string> { return WEBHOOK_SECRET ||= await tgWebhookSecret(TG_BOT_TOKEN); }

const OK = () => new Response("ok");
const J = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o, null, 2), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

// ─────────────────────────────────────────────────────────────
// TELEGRAM
// ─────────────────────────────────────────────────────────────
/* ═══ Баннер агентства ═══
   Клиент должен видеть тот же фирменный бланк, что и сотрудник в контуре
   booking-notify. Картинка лежит в agencies.tg_banner_url.

   Ограничение Telegram: подпись под фото — 1024 знака, обычное сообщение —
   4096. В этом контуре живут контент-план, отчёты и свободные ответы ИИ —
   тексты, у которых нельзя отрезать хвост. Поэтому правило одно: баннер
   ставим ТОЛЬКО если текст целиком помещается в подпись, иначе шлём обычным
   сообщением без картинки. Обрезать текст ради картинки запрещено. */
const TG_CAPTION_LIMIT = 1024;

/* Баннер агентства кешируется на 5 минут: одно сообщение клиента порождает
   несколько отправок, ходить в БД за одной и той же ссылкой каждый раз нет
   смысла. TTL нужен, чтобы смена баннера в кабинете подхватилась сама. */
const BANNER_TTL_MS = 5 * 60 * 1000;
const BANNER_BY_AGENCY = new Map<string, { url: string | null; at: number }>();

/* Ключ здесь — chat_id, а не «текущее агентство» в одной переменной модуля.
   Причина: изолят обслуживает несколько апдейтов одновременно, и глобальная
   переменная означала бы, что клиент агентства A может получить баннер
   агентства B. chat_id — ровно то, что tgSend получает аргументом, поэтому
   подмена невозможна. */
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
  } catch (_) { url = null; }   // недоступная БД не должна мешать ответу — просто без картинки
  BANNER_BY_AGENCY.set(key, { url, at: Date.now() });
  return url;
}

/** Запоминает баннер агентства для чатов текущего апдейта. Единственное место,
    через которое agency_id доезжает до tgSend — 13 точек вызова не трогаем. */
async function rememberBanner(agencyId: string | null | undefined, ...chatIds: (number | string | null | undefined)[]) {
  const url = await agencyBanner(agencyId);
  // Изолят живёт долго; чатов за это время может накопиться много — подстраховка от роста.
  if (BANNER_BY_CHAT.size > 500) BANNER_BY_CHAT.clear();
  for (const c of chatIds) if (c !== null && c !== undefined && c !== "") BANNER_BY_CHAT.set(String(c), url);
}

async function tgSend(chatId: number | string, text: string, withMenu: any = false) {
  const raw = String(text || "");
  const body: any = {
    chat_id: chatId,
    text: raw.slice(0, 4000),
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };
  if (withMenu === true) body.reply_markup = CLIENT_MENU;
  else if (withMenu && typeof withMenu === "object") body.reply_markup = withMenu;
  try {
    const banner = BANNER_BY_CHAT.get(String(chatId)) || null;
    if (banner && raw.length <= TG_CAPTION_LIMIT) {
      const photo: any = { chat_id: chatId, photo: banner, caption: raw, parse_mode: "HTML" };
      if (body.reply_markup) photo.reply_markup = body.reply_markup;
      const rp = await fetch(TG_API + "/sendPhoto", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(photo),
      });
      /* Смотрим именно на ok из тела ответа: по HTTP-коду Telegram не всегда
         отличает «фото не принято» от успеха, а пропустить это нельзя —
         сообщение просто не дойдёт. */
      if (((await rp.json().catch(() => ({}))) as any)?.ok) return true;
      /* Картинка не ушла (битая ссылка, файл недоступен) — молча продолжаем
         обычным сообщением ниже: ответ клиенту важнее оформления. */
    }
    const r = await fetch(TG_API + "/sendMessage", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (r.ok) return true;
    // Сломанная HTML-разметка не должна стоить клиенту ответа — шлём простым текстом.
    const plain = raw.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    delete body.parse_mode;
    body.text = plain.slice(0, 4000);
    const r2 = await fetch(TG_API + "/sendMessage", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return r2.ok;
  } catch (_) { return false; }
}
/* ═══ Согласование в Telegram (approve.mjs) ═══
   Кнопки «Согласовать / Есть правки» под карточкой материала и ответ на
   «Что поправить?». Принимаем только из подтверждённого Telegram (секрет вебхука):
   кто нажал — главное, что здесь проверяется, подделанный апдейт решал бы за клиента. */
const PLATFORM_URL = "https://detroyd.com";
async function tgCall(method: string, body: Record<string, unknown>): Promise<any> {
  try {
    const r = await fetch(TG_API + "/" + method, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return await r.json().catch(() => null);
  } catch (_) { return null; }
}
const CA_WAITS = "tg_client_review_waits";
const CA = {
  rpc: async (fn: string, args: Record<string, unknown>) => await sb.rpc(fn, args),
  tg: tgCall,
  waitGet: async (chat: string, user: string) => {
    const { data } = await sb.from(CA_WAITS).select("*").eq("chat_id", chat).eq("tg_user_id", user).maybeSingle();
    return data || null;
  },
  waitSet: async (row: Record<string, unknown>) => {
    const { error } = await sb.from(CA_WAITS).upsert({ ...row, created_at: new Date().toISOString() }, { onConflict: "chat_id,tg_user_id" });
    return !error;
  },
  waitDel: async (chat: string, user: string) => { await sb.from(CA_WAITS).delete().eq("chat_id", chat).eq("tg_user_id", user); },
  /* забрать атомарно (delete … returning): два быстрых сообщения не решают дважды */
  waitTake: async (chat: string, user: string) => {
    const { data } = await sb.from(CA_WAITS).delete().eq("chat_id", chat).eq("tg_user_id", user).select().maybeSingle();
    return data || null;
  },
  /* команде — через tg-staff ключом службы, как tg-webhook */
  notify: async (pid: string, ev: string, data: Record<string, unknown>) => {
    await fetch(SB_URL + "/functions/v1/tg-staff", { method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_KEY },
      body: JSON.stringify({ profile_id: pid, event_type: ev, data }) });
  },
  now: () => Date.now(),
  platformUrl: PLATFORM_URL,
};

async function typing(chatId: number | string) {
  try {
    await fetch(TG_API + "/sendChatAction", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, action: "typing" }),
    });
  } catch (_) { /* индикатор набора — не повод падать */ }
}

const BOT_UNAME: { name: string | null } = { name: null };
async function botUsername(): Promise<string> {
  if (BOT_UNAME.name != null) return BOT_UNAME.name;
  try {
    const r = await fetch(TG_API + "/getMe");
    const j = await r.json();
    BOT_UNAME.name = String(j?.result?.username || "").toLowerCase();
  } catch (_) { BOT_UNAME.name = ""; }
  return BOT_UNAME.name!;
}

// ─────────────────────────────────────────────────────────────
// ПАМЯТЬ ДИАЛОГА
// ─────────────────────────────────────────────────────────────
async function fetchHist(key: string, n = 12) {
  try {
    const { data } = await sb.from("bot_messages").select("role,content")
      .eq("tg_id", key).order("created_at", { ascending: false }).limit(n);
    return (data || []).reverse().map((r: any) => ({ role: String(r.role || "user"), content: String(r.content || "") }));
  } catch (_) { return []; }
}
async function saveMsg(key: string, role: string, content: string) {
  try {
    await sb.from("bot_messages").insert({
      tg_id: key, profile_id: null, role,
      content: String(content || "").slice(0, 4000), meta: { contour: "client" },
    });
  } catch (_) { /* история — приятный бонус, а не условие ответа */ }
}

// ─────────────────────────────────────────────────────────────
// КОДЫ ПРИВЯЗКИ
// ─────────────────────────────────────────────────────────────
/* Команды клиентского контура. Всё остальное со слэшем (/stop, /tasks, /deadlines,
   /schedule) принадлежит боту сотрудников — перехватывать их нельзя, иначе
   сотрудник в клиентской группе не сможет, например, отписаться от уведомлений. */
const CLIENT_CMDS = new Set([
  "start", "status", "stages", "etapy", "plan", "content", "report",
  "metrics", "stats", "pending", "todo", "team", "help", "digest", "week",
  "manager", "human",
]);
function staffOnlyCommand(text: string): boolean {
  const m = String(text || "").trim().match(/^\/([a-zA-Z_]+)/);
  return !!m && !CLIENT_CMDS.has(m[1].toLowerCase());
}

function extractCode(raw: string): { kind: "proj" | "emp" | "team"; code: string } | null {
  if (!raw) return null;
  const s = raw.trim().toUpperCase();
  const m = s.match(/(TEAM|TRD|EMP)[-_]?[A-HJ-NP-Z2-9]{4}/);
  if (!m) return null;
  const norm = m[0].replace("_", "-").replace(/^(TEAM|TRD|EMP)(?!-)/, "$1-");
  const kind = norm.startsWith("TEAM") ? "team" : norm.startsWith("EMP") ? "emp" : "proj";
  return { kind, code: norm };
}

// ─────────────────────────────────────────────────────────────
// ОТВЕТ КЛИЕНТУ
// ─────────────────────────────────────────────────────────────
async function serveClient(chatId: number | string, proj: any, text: string, askedBy: string, isGroup: boolean) {
  /* Единственное место, где agency_id проекта превращается в баннер. Регистрируем
     сразу два чата: текущий и чат проекта — карточка менеджера дублируется туда
     (см. ветку "manager"), и без этого дубль ушёл бы без баннера. */
  await rememberBanner(proj.agency_id, chatId, proj.tg_chat_id);
  const D = await loadProject(proj.id);
  const intent = menuIntent(text) || routeClient(text);
  const menu = isGroup ? false : CLIENT_MENU;

  switch (intent.t) {
    case "status": await tgSend(chatId, renderStatus(proj, D), menu); return;
    case "stages": await tgSend(chatId, renderStages(proj, D), menu); return;
    case "plan": await tgSend(chatId, renderPlan(proj, D, (intent as any).q), menu); return;
    case "report": await tgSend(chatId, renderReport(proj, D), menu); return;
    case "metrics": await tgSend(chatId, renderMetrics(proj, D), menu); return;
    case "pending": await tgSend(chatId, renderPending(proj, D), menu); return;
    case "team": await tgSend(chatId, renderTeam(proj, D), menu); return;
    case "help": await tgSend(chatId, renderHelp(proj), menu); return;
    case "digest": await tgSend(chatId, renderDigest(proj, D), menu); return;
    case "manager": {
      const card = await escalate(proj, D, askedBy, (intent as any).q || text);
      await tgSend(chatId, card);
      // из лички дублируем в чат проекта — там менеджера увидит вся команда
      if (!isGroup && proj.tg_chat_id && String(proj.tg_chat_id) !== String(chatId)) {
        try { await tgSend(proj.tg_chat_id, card); } catch (_) { /* группа могла быть удалена */ }
      }
      return;
    }
    default: {
      await typing(chatId);
      const key = "c" + String(chatId);          // память привязана к чату: диалог не теряет нить
      const hist = await fetchHist(key, 12);
      const ans = await askClientAI(text, proj, D, hist);
      await tgSend(chatId, ans, menu);
      await saveMsg(key, "user", text);
      await saveMsg(key, "assistant", ans);
      return;
    }
  }
}

// ─────────────────────────────────────────────────────────────
// ДИАГНОСТИКА ЧАТА · /diag
// Единственная команда, которая доезжает до бота в любой группе: при
// включённой приватности Telegram отдаёт боту команды, ответы на его
// сообщения и обращения через @, а обычную переписку — нет. Поэтому когда
// «в группе тихо», спросить бота можно только командой. Отвечает, что он
// про этот чат знает и что именно слышит.
// ─────────────────────────────────────────────────────────────
const escD = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function sendDiag(chat: any) {
  const isGroup = chat.type === "group" || chat.type === "supergroup";
  let me: any = null, mem: any = null;
  try { me = (await (await fetch(TG_API + "/getMe")).json())?.result || null; } catch (_) {}
  if (isGroup && me?.id) {
    try {
      const r = await fetch(TG_API + "/getChatMember", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat.id, user_id: me.id }),
      });
      mem = (await r.json())?.result || null;
    } catch (_) {}
  }
  const { data: rows } = await sb.from("projects")
    .select("name,status,tg_settings,tg_linked_at").eq("tg_chat_id", String(chat.id));
  const proj: any = (rows || [])[0] || null;
  const { data: team } = await sb.from("telegram_team_groups")
    .select("title").eq("chat_id", String(chat.id)).maybeSingle();

  const tip = chat.type === "supergroup" ? "супергруппа"
            : chat.type === "group" ? "обычная группа" : "личный чат";
  const readsAll = me?.can_read_all_group_messages === true;
  const admin = mem?.status === "administrator" || mem?.status === "creator";
  const L: string[] = [];
  L.push("<b>Диагностика чата</b>");
  L.push(escD("Чат: " + chat.id + " · " + tip));
  L.push(escD("Проект: " + (proj ? proj.name + " · " + proj.status : "не привязан")));
  if (team) L.push(escD("Рабочая группа агентства: " + (team.title || "да")));
  if (proj) L.push(escD("Режим ответов: " + String(proj.tg_settings?.bot_mode || "smart")));
  if (isGroup) {
    L.push(escD("Я здесь: " + (admin ? "администратор"
      : mem?.status === "member" ? "обычный участник" : (mem?.status || "не смог определить"))));
  }
  L.push(escD("Слышу в группах: " + (readsAll || admin ? "все сообщения"
    : "только команды, ответы на мои сообщения и обращения через @" + (me?.username || ""))));

  if (isGroup && !readsAll && !admin) {
    L.push("");
    L.push(escD("Поэтому на обычные сообщения я здесь не отвечаю. Лечится одним из двух:"));
    L.push(escD("1) сделать меня администратором этой группы — админу Telegram отдаёт все сообщения, действует сразу;"));
    L.push(escD("2) отключить приватность в @BotFather (/setprivacy → Disable) и переподключить меня в этой группе — удалить и добавить заново. В группах, куда бота добавили ДО смены настройки, она не применяется — поэтому в новых чатах всё работает, а в старых нет."));
  }
  if (isGroup && !proj && !team) {
    L.push("");
    L.push(escD("Группа ни к чему не привязана: отправьте сюда код проекта TRD-XXXX из карточки проекта или код команды TEAM-XXXX."));
  }
  await tgSend(chat.id, L.join("\n"));
}

// ─────────────────────────────────────────────────────────────
// МАРШРУТИЗАЦИЯ: наше или в tg-webhook
// true  — обработали сами, дальше не передаём
// false — не наше, форвардим без изменений
// ─────────────────────────────────────────────────────────────
async function handleClient(update: any, trusted = false): Promise<boolean> {
  const msg = update?.message || update?.edited_message;
  if (!msg || !msg.chat) return false;
  if (msg.migrate_to_chat_id || msg.new_chat_members || msg.left_chat_member) return false;

  /* Ответ на «Что поправить?» — правки клиента по материалу. Раньше всего прочего:
     иначе сообщение ушло бы ассистенту. Только новое сообщение в группе и только из подтверждённого Telegram. */
  if (trusted && update.message && (msg.chat.type === "group" || msg.chat.type === "supergroup")) {
    if (await handleApproveReply(msg, CA)) return true;
  }

  const chat = msg.chat;
  const fromId = msg.from?.id || null;
  const text = String(msg.text || "").trim();
  if (!text) return false;                                  // голос, файлы, фото — контур сотрудника
  if (msg.from?.is_bot) return false;

  if (/^\/diag(?:@\w+)?$/i.test(text)) { await sendDiag(chat); return true; }

  const startM = text.match(/^\/start(?:@\w+)?(?:\s+(\S+))?/i);
  const found = extractCode(startM ? (startM[1] || "") : text.slice(0, 80));

  // Код проекта в личке — клиент подключается к своему проекту.
  // Коды EMP/TEAM и коды в группах — целиком зона tg-webhook.
  if (found) {
    if (found.kind !== "proj" || chat.type !== "private" || !fromId) return false;
    const { data: staffP } = await sb.from("profiles").select("id")
      .eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
    if (staffP) return false;
    const r = await linkClient(chat.id, fromId, found.code, msg.from);
    // Приветствие после привязки — первое сообщение клиенту, оно короткое и
    // всегда влезает в подпись, поэтому баннер тут особенно уместен.
    if (r.ok) await rememberBanner((r as any).project?.agency_id, chat.id);
    await tgSend(chat.id, r.text, r.ok ? CLIENT_MENU : false);
    return true;
  }

  const isGroup = chat.type === "group" || chat.type === "supergroup";

  if (isGroup) {
    const who = await identify(chat.id, fromId);
    if (!who.project) return false;                         // группа не привязана к проекту
    const proj: any = who.project;

    const uname = await botUsername();
    const mentioned = !!(uname && new RegExp("@" + uname, "i").test(text));
    const rf = msg.reply_to_message?.from;
    const replyToBot = !!(rf?.is_bot && (!uname || String(rf.username || "").toLowerCase() === uname));
    const mode = String(proj.tg_settings?.bot_mode || "smart");
    const clean = uname ? text.replace(new RegExp("@" + uname, "ig"), "").trim() : text;
    if (staffOnlyCommand(clean)) return false;              // /stop, /tasks и прочее — в tg-webhook

    // Сотрудник в клиентской группе: только по прямому обращению —
    // бот не встревает во внутреннюю переписку команды.
    if (who.kind === "staff") {
      if (!(mentioned || replyToBot || /^\//.test(clean))) return false;
      await typing(chat.id);
      await serveClient(chat.id, proj, clean || "/status", (who as any).profile?.full_name || "Сотрудник", true);
      return true;
    }

    // Клиент или гость в чате проекта
    if (!shouldAnswerInGroup(clean, { mentioned, replyToBot, mode })) return false;
    const nm = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ")
      || (msg.from?.username ? "@" + msg.from.username : "Клиент");
    await typing(chat.id);
    await serveClient(chat.id, proj, clean, nm, true);
    return true;
  }

  // Личный чат клиента, уже привязанного кодом проекта. Отвечаем только в чат
  // самого отправителя: иначе подделанный апдейт (чужой from.id + свой chat.id)
  // вывел бы статус и отчёты чужого проекта в посторонний чат.
  if (chat.type === "private" && fromId && String(chat.id) === String(fromId)) {
    if (staffOnlyCommand(text)) return false;
    const { data: staffProf } = await sb.from("profiles").select("id")
      .eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
    if (staffProf) return false;                            // сотрудник — его ведёт tg-webhook
    const proj = await clientOf(fromId);
    if (!proj) return false;
    const nm = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") || "Клиент";
    await serveClient(chat.id, proj, text, nm, false);
    return true;
  }

  return false;
}

async function forward(req: Request, raw: string): Promise<Response> {
  try {
    const h = new Headers({ "Content-Type": "application/json" });
    const st = req.headers.get("x-telegram-bot-api-secret-token");
    if (st) h.set("X-Telegram-Bot-Api-Secret-Token", st);
    const au = req.headers.get("authorization");
    if (au) h.set("Authorization", au);
    const ak = req.headers.get("apikey");
    if (ak) h.set("apikey", ak);
    await fetch(UPSTREAM, { method: "POST", headers: h, body: raw });
  } catch (e) {
    console.error("[tg-client] forward failed", String(e));
  }
  return OK();
}

// ─────────────────────────────────────────────────────────────
// САМОПРОВЕРКА РАЗВЁРНУТОГО КОДА
// ─────────────────────────────────────────────────────────────
async function selftest() {
  const out: Array<{ t: string; ok: boolean; got?: string }> = [];
  const T = (t: string, ok: boolean, got?: any) => out.push({ t, ok: !!ok, got: got === undefined ? undefined : String(got).slice(0, 120) });
  const R = (q: string) => routeClient(q).t;

  try {
    T("route:статус", R("на каком мы этапе") === "status", R("на каком мы этапе"));
    T("route:сколько этапов", R("сколько этапов осталось") === "status", R("сколько этапов осталось"));
    T("route:список этапов", R("покажи все этапы") === "stages", R("покажи все этапы"));
    T("route:метрики", R("сколько было просмотров") === "metrics", R("сколько было просмотров"));
    T("route:отчёт", R("покажи отчёт") === "report", R("покажи отчёт"));
    T("route:что от меня", R("что нужно от меня") === "pending", R("что нужно от меня"));
    T("route:менеджер", R("позовите менеджера") === "manager", R("позовите менеджера"));
    const fm: any = routeClient("когда выйдет пост про доставку");
    T("route:поиск в плане", fm.t === "plan" && /доставк/.test(String(fm.q || "")), fm.t + ":" + fm.q);
    T("menu:кнопка", (menuIntent("📊 Статус") || { t: "" }).t === "status");
    T("group:болтовню не трогаем", shouldAnswerInGroup("ну ладно, договорились", { mentioned: false, replyToBot: false, mode: "smart" }) === false);
    T("group:вопрос по теме", shouldAnswerInGroup("когда будет отчет?", { mentioned: false, replyToBot: false, mode: "smart" }) === true);
    T("group:off молчит", shouldAnswerInGroup("/status", { mentioned: true, replyToBot: false, mode: "off" }) === false);

    T("cmd:/stop отдаём сотрудникам", staffOnlyCommand("/stop") === true);
    T("cmd:/tasks отдаём сотрудникам", staffOnlyCommand("/tasks") === true);
    T("cmd:/deadlines отдаём сотрудникам", staffOnlyCommand("/deadlines") === true);
    T("cmd:/schedule отдаём сотрудникам", staffOnlyCommand("/schedule") === true);
    T("cmd:/status наш", staffOnlyCommand("/status") === false);
    T("cmd:/plan наш", staffOnlyCommand("/plan") === false);
    T("cmd:/manager наш", staffOnlyCommand("/manager срочно") === false);
    T("cmd:текст — не команда", staffOnlyCommand("когда отчёт?") === false);
    T("cmd:защита включена в обе ветки",
      (handleClient.toString().match(/staffOnlyCommand/g) || []).length === 2,
      (handleClient.toString().match(/staffOnlyCommand/g) || []).length);

    const stages = [
      { id: 1, idx: 1, name: "Бриф", status: "done", due_date: "2026-06-01", completed_at: "2026-06-01T10:00:00Z" },
      { id: 2, idx: 2, name: "Съёмка", status: "done", due_date: "2026-06-10", completed_at: "2026-06-11T10:00:00Z" },
      { id: 3, idx: 3, name: "Монтаж", status: "done", due_date: "2026-06-20", completed_at: "2026-06-22T10:00:00Z" },
      { id: 4, idx: 4, name: "Публикации", status: "active", due_date: "2026-08-01" },
      { id: 5, idx: 5, name: "Отчёт", status: "wait", due_date: "2026-08-20" },
    ];
    const p = progressOf(stages);
    T("progress:3 из 5 = 60%", p.total === 5 && p.done === 3 && p.left === 2 && p.pct === 60, p.pct);
    T("progress:текущий этап", p.cur?.name === "Публикации", p.cur?.name);
    T("forecast:считает", (forecast(stages, { end_date: "2026-09-01" }) as any).ok === true);
    const batch = stages.map((s, i) => i < 3 ? { ...s, completed_at: "2026-06-22T0" + i + ":00:00Z" } : s);
    T("forecast:пакетный занос отбрасываем", (forecast(batch, null) as any).ok === false);

    const plan = parsePlan([{
      sheet_id: "s1", name: "План", shared_at: "2026-07-01",
      data: {
        cols: [{ id: "c1", name: "Колонка", type: "text" }, { id: "c2", name: "Колонка", type: "date" }],
        rows: [{ id: "r1", c: { c1: "Пост про доставку", c2: "2026-07-05" } }, { id: "r2", c: { c1: "Reels меню", c2: "2026-07-09" } }, { id: "r3", c: {} }],
      },
    }], []);
    T("plan:колонка-без-имени", plan.shared === true && plan.total === 2, plan.total);

    const mt = metricsOf({ payload: { metrics: { subscribers_current: 12000, followers: 850, total_views: 300000, er: 4.2, followers_prev: 700 } } });
    T("metrics:аудитория", Number(mt.aud) === 12000, mt.aud);
    T("metrics:прирост не в процентах", Number(mt.growth) === 850, mt.growth);

    const bp = briefProgress({ fields: { v: 2, briefs: [{ id: "b1", fields: [{ id: "f1", type: "text" }, { id: "f2", type: "text" }, { id: "s", type: "section" }] }] }, answers: { b1: { f1: "да" } } });
    T("brief:книга брифов", !!bp && bp.total === 2 && bp.answered === 1, bp ? bp.answered + "/" + bp.total : "null");

    const proj = { id: "p", name: "Тестовый проект", status: "active", service: "SMM" };
    const D = { stages, reports: [], shares: [], approvals: [], brief: null, contract: { end_date: "2026-09-01" }, members: [] };
    T("render:статус", renderStatus(proj, D).includes("Тестовый проект"));
    T("render:этапы", renderStages(proj, D).includes("Публикации"));
    T("render:дайджест", renderDigest(proj, D).length > 80);
    T("render:помощь", renderHelp(proj).includes("/status"));

    // Главное правило продукта: в контекст для ИИ не попадает ничего денежного.
    const ctxJson = JSON.stringify(clientContext(proj, D)).toLowerCase();
    const leak = ["бюджет", "себестоим", "маржа", "зарплат", "тариф", "kpi", "оклад", "выручк", "прибыл", "загрузк"]
      .filter((w) => ctxJson.includes(w));
    T("security:в контексте нет финансов", leak.length === 0, leak.join(","));
  } catch (e) {
    T("исключение в тестах", false, String(e));
  }

  // Живая проверка: реальный проект из базы проходит весь путь до текста ответа.
  let live: any = { ok: false };
  try {
    const { data: rows } = await sb.from("projects").select("id,name,tg_chat_id,status")
      .not("tg_chat_id", "is", null).limit(1);
    const pr: any = (rows || [])[0];
    if (pr) {
      const who = await identify(pr.tg_chat_id, null);
      const D = await loadProject(pr.id);
      const txt = renderStatus(pr, D);
      live = {
        ok: true, project: pr.name, identified: who.kind,
        stages: D.stages.length, reports: D.reports.length, shares: D.shares.length,
        status_len: txt.length, status_head: txt.slice(0, 90),
      };
    }
  } catch (e) { live = { ok: false, error: String(e) }; }

  const failed = out.filter((x) => !x.ok);
  return { passed: out.length - failed.length, total: out.length, failed, live };
}

// ─────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  const url = new URL(req.url);
  const action = url.searchParams.get("action");

  if (action) {
    if (!adminOk(url.searchParams.get("key"))) return J({ error: "forbidden" }, 403);

    if (action === "info") {
      const r = await fetch(TG_API + "/getWebhookInfo");
      return J({ webhook: await r.json(), self: SELF_URL, upstream: UPSTREAM });
    }
    if (action === "selftest") return J(await selftest());
    if (action === "setup" || action === "rollback") {
      // Сохраняем настройки текущего вебхука, меняем только адрес.
      const cur = await (await fetch(TG_API + "/getWebhookInfo")).json().catch(() => null);
      const prev = cur?.result || {};
      const body: any = { url: action === "setup" ? SELF_URL : UPSTREAM, drop_pending_updates: false };
      if (Array.isArray(prev.allowed_updates) && prev.allowed_updates.length) body.allowed_updates = prev.allowed_updates;
      if (prev.max_connections) body.max_connections = prev.max_connections;
      /* Секрет вебхука — всегда тот, что выводится из токена бота (его же ждут
         tg-client и tg-webhook): произвольный уронил бы бота, пустой — снял бы защиту. */
      body.secret_token = await webhookSecret();
      const r = await fetch(TG_API + "/setWebhook", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const res = await r.json();
      const after = await (await fetch(TG_API + "/getWebhookInfo")).json().catch(() => null);
      return J({ applied: body, setWebhook: res, now: after?.result || null });
    }
    return J({ error: "unknown action" }, 400);
  }

  if (req.method !== "POST") return new Response("tg-client ok");

  /* Апдейт — от Telegram? Секрет вебхука (заголовок X-Telegram-Bot-Api-Secret-Token)
     выводится из токена бота так же, как в tg-webhook. Чужой секрет — отказ.
     Без заголовка пока пропускаем и пишем в журнал «secret: none»: так видно,
     включён ли секрет у вебхука, — после этого апдейты без него закроем. */
  const verdict = secretVerdict(req.headers.get("x-telegram-bot-api-secret-token"), await webhookSecret());
  console.log("[tg-client] secret: " + verdict);
  if (!acceptUpdate(verdict, REQUIRE_SECRET)) return new Response("forbidden", { status: 401 });

  const raw = await req.text();
  let update: any;
  try { update = JSON.parse(raw); } catch { return OK(); }
  if (privateMismatch(update)) { console.log("[tg-client] личный чат не совпадает с отправителем — пропущен"); return OK(); }

  /* Кнопки согласования клиента — наши; в tg-webhook не уходят. */
  const cq = update?.callback_query;
  if (cq && parseCa(cq.data)) {
    let res: any = { ack: refuseText({}), alert: true };
    if (verdict === "ok") { try { res = (await handleApproveCallback(cq, CA)) || res; } catch (e) { console.error("[ca]", e); } }
    else { console.log("[ca] кнопка без секрета вебхука — пропущена"); res = { ack: refuseText({ reason: "untrusted" }), alert: true }; }
    /* ответ на нажатие — сразу после решения базы; сообщения в группу и команде — следом */
    await tgCall("answerCallbackQuery", { callback_query_id: cq.id, text: res.ack, show_alert: !!res.alert });
    if (res.after) { try { await res.after(); } catch (e) { console.error("[ca] after", e); } }
    return OK();
  }

  try {
    if (await handleClient(update, verdict === "ok")) return OK();
  } catch (e) {
    // Клиентская ветка упала — молча отдаём апдейт основному боту.
    console.error("[tg-client]", e);
  }
  return await forward(req, raw);
});
