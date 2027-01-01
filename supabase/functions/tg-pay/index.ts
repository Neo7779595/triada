// ═══════════════════════════════════════════════════════════════════════════
// DETROYD · Edge Function `tg-pay`
// Telegram-бот: выбор тарифа → заказ с уникальной суммой → чек → агентство
//
// Деплой:  supabase functions deploy tg-pay --no-verify-jwt
// Секреты: TELEGRAM_BOT_TOKEN, ANTHROPIC_API_KEY, TG_WEBHOOK_SECRET
//          (SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY подставляются платформой)
//
// Webhook: https://api.telegram.org/bot<TOKEN>/setWebhook
//            ?url=https://<project>.supabase.co/functions/v1/tg-pay
//            &secret_token=<TG_WEBHOOK_SECRET>
// ═══════════════════════════════════════════════════════════════════════════

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BOT     = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const AI_KEY  = Deno.env.get("ANTHROPIC_API_KEY")!;
const HOOK_SECRET = Deno.env.get("TG_WEBHOOK_SECRET") || "";
// Деньги: сумы для Узбекистана, доллары на Visa для остальных стран (см. money.mjs).
import { makeQueue, handOver, tgCall, must, later } from "./queue.mjs";   // важное — через очередь в базе: 429, сбой сети и смерть функции его не теряют
import { LOST, shortLogin, lostState, lostText, lostRows } from "./lost.mjs";   // «Забыли пароль?» с экрана входа
import { insertOrderUnique as insertOrderUniqueDb } from "./orders.mjs";
// Один заказ проводится один раз: решает база (см. pay-once.mjs).
import { STATE_RU, isFinal, createOnce, renewOnce, rejectOnce, receiptOnce, takeBankEvent, agencyIdFrom, freeSlug } from "./pay-once.mjs";
import { monthsOf, periodText, priceForText, priceOnlyText, parseStartArg, paidUntilFor } from "./money.mjs";
import { COUNTRIES, countryOf, currencyOf, fmtMoney, approxLocal, tariffPrice, payCard, usdEnabled,
  payLines, receiptPrompt, amountCheck } from "./money.mjs";
// Чек: прочитать, сверить, показать — одинаково с мини-приложением.
import { mimeOf, shotHash, readShot, weigh, cardOf, buttonsOf, sureButtons, reasonButtons, riskOf, clientText, rejectText, REASONS, lateNote, waitCard } from "./receipt.mjs";
const VISION_MODELS = [Deno.env.get("VISION_MODEL") || "claude-sonnet-5-6", "claude-sonnet-5"];

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,   // бот работает под service_role, RLS не мешает
);

const TG = `https://api.telegram.org/bot${BOT}`;
// URL мини-аппа (кабинет DETROYD на Vercel). Кнопка web_app открывает его прямо в Telegram.
// Хардкод: секрет MINI_APP_URL мог остаться со старым адресом, поэтому берём новый напрямую.
let WEBAPP_URL = "https://dtrcab4-neo7779595s-projects.vercel.app"; // fallback; актуальный адрес берём из platform_settings.mini_app_url
const SUB_DAYS   = 30;                          // длительность подписки
const ORDER_TTL  = 60;                          // минут на оплату — потом сумма освобождается

const WORK_MS = 130e3;                          // столько функция работает после ответа Telegram (предел платформы — 150 секунд)

// base64 без переполнения: спред всего Uint8Array в String.fromCharCode падает
// (RangeError) на больших фото. Кодируем чанками по 32 КБ.
function toB64(bytes: Uint8Array): string {
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    s += String.fromCharCode(...bytes.subarray(i, i + CH));
  }
  return btoa(s);
}

// ⬤ У бота может быть только ОДИН webhook. Твой бот уже принимает входящие
//   (deep-link'и ?start=CODE и ?startgroup=CODE — привязка сотрудников и групп).
//   Поэтому tg-pay работает как роутер: своё обрабатывает сам, чужое —
//   прозрачно пересылает старой функции. Её код менять не нужно.
//
//   LEGACY_TG_URL    — полный URL старой webhook-функции
//                      (узнать: curl https://api.telegram.org/bot<TOKEN>/getWebhookInfo)
//   LEGACY_TG_SECRET — секрет, который она ожидала в заголовке (если был)
const LEGACY_URL    = Deno.env.get("LEGACY_TG_URL")    || "";
const LEGACY_SECRET = Deno.env.get("LEGACY_TG_SECRET") || "";

async function forward(update: unknown) {
  if (!LEGACY_URL) return;                      // не настроен — просто игнорируем
  try {
    const h: Record<string, string> = {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
    };
    if (LEGACY_SECRET) h["x-telegram-bot-api-secret-token"] = LEGACY_SECRET;
    await fetch(LEGACY_URL, { method: "POST", headers: h, body: JSON.stringify(update) });
  } catch (e) { console.error("forward", e); }
}

// ⬤ ОТДЕЛЬНЫЙ БОТ (LEGACY_TG_URL пуст) — весь личный трафик наш.
//   Если бот общий со старым (LEGACY_TG_URL задан) — чужие сценарии
//   (привязка по «/start CODE», группы) уходят старой функции нетронутыми.
//
//   ИСКЛЮЧЕНИЕ: pay_intents deeplink (10-char lowercase alphanum) — наш,
//   даже если LEGACY_URL задан. Кабинет генерирует такие коды в agUpgradeFlow/agRenewFlow.
async function isOurs(u: Record<string, any>): Promise<boolean> {
  const cq = u.callback_query;
  if (cq) return /^(tariff|per|cc|ok|okk|no|nor|nob|acc|rp|rpa|reg|lost):/.test(String(cq.data ?? ""));

  const msg = u.message;
  if (!msg) return false;                            // my_chat_member, вступление в группу и т.п.
  if (msg.chat?.type !== "private") return false;    // оплата живёт только в личке

  const text = String(msg.text ?? "").trim();

  // «/start CODE»:
  //   • 10-char lowercase alphanum → pay_intent из кабинета, обрабатываем здесь.
  //   • t_<key>  → deep-link из публичной витрины detroyd.com, обрабатываем здесь.
  //   • Всё остальное (EMP-/TEAM-/TRD-…) → чужие сценарии, отдаём legacy (если есть).
  const startArg = text.match(/^\/start\s+(\S+)/i)?.[1] ?? "";
  if (startArg) {
    const isPayIntent = /^[a-z0-9]{10}$/i.test(startArg) && !/^(EMP|TEAM|TRD)/i.test(startArg);
    const isRegDeepLink = parseStartArg(startArg) != null;   // t_<тариф>[-<страна>][-m3]
    if (!isPayIntent && !isRegDeepLink && startArg !== LOST && LEGACY_URL) return false;
  }

  return true;
}

// ───────────────────────── Telegram helpers ─────────────────────────
// Ждёт, сколько просит Telegram (429), и повторяет сбой сети; не бросает — смотрим на ok.
const api = (m: string, body: unknown, opt: Record<string, number> = {}): Promise<any> => tgCall(BOT, m, body, opt);
const adminChat = async () => Number((await settings()).pay_admin_chat ?? 0);
const Q = makeQueue(db, BOT, adminChat, handOver(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!));
/** Администратору платежей: чек, деньги без заказа, сбой выдачи. Не потеряется. */
const toAdmin = (key: string, text: string, extra: Record<string, unknown> = {}) => Q.note({ key, text, ...extra });
/** Клиенту — то, без чего он останется в неведении: счёт, ответ о чеке, доступы. */
const say = (chat_id: number, text: string, extra: Record<string, unknown> = {}) => Q.note({ key: "say:" + crypto.randomUUID(), chat: chat_id, text, ...extra });

const send = (chat_id: number, text: string, extra: Record<string, unknown> = {}) =>
  api("sendMessage", { chat_id, text, parse_mode: "HTML", ...extra });

const kb = (rows: any[][]) => ({ reply_markup: { inline_keyboard: rows } });

// Кнопка-строка, открывающая мини-апп (web_app). Ставим первой — это «вау»-вход.
const webAppRow = () => [{ text: "Открыть приложение", web_app: { url: WEBAPP_URL } }];
// Разметка: сверху web_app, ниже — обычные inline-кнопки (текстовый путь остаётся рабочим).
const kbApp = (rows: any[][] = []) => ({ reply_markup: { inline_keyboard: [webAppRow(), ...rows] } });
// Меню-кнопка чата → мини-апп (у каждого, кто открыл бота). Fire-and-forget, ошибки не ломают поток.
// У кого уже есть кабинет (привязан как сотрудник или входит из Telegram) — кнопка «Кабинет», у остальных — приложение с подпиской.
const setMenu = async (chat_id: number) => {
  try {
    const id = String(chat_id);
    const [a, b] = await Promise.all([db.from("_tg_logins").select("tg_user_id").eq("tg_user_id", id).limit(1), db.from("profiles").select("id").eq("tg_user_id", id).is("archived_at", null).limit(1)]);
    const own = !!(a.data?.length || b.data?.length);
    await api("setChatMenuButton", { chat_id, menu_button: { type: "web_app", text: own ? "Кабинет" : "Приложение", web_app: { url: own ? "https://detroyd.com/" : WEBAPP_URL } } }, { tries: 1 });
  } catch (_) { /* кнопка не важнее ответа */ }
};
// Меню команд бота (список «/») — единый вид с описаниями. Одно на бота: хватает раза на запуск функции, а не на каждый /start.
let commandsSet = false;
const setCommands = () => commandsSet ? null : (commandsSet = true,
  api("setMyCommands", { commands: [
    { command: "start",  description: "Приложение и подписка" },
    { command: "new",    description: "Новое агентство" },
    { command: "dostup", description: "Логины и пароли" },
    { command: "status", description: "Статус заказа" },
  ] }, { tries: 1 }));

const answerCb = (id: string, text = "", show_alert = false) => api("answerCallbackQuery", { callback_query_id: id, text, show_alert });

const money = (n: number) => Math.round(n).toLocaleString("ru-RU").replace(/,/g, " ");
const HR = "\n──────────────────\n";

// Читаемый пароль (без похожих символов 0/O/1/l/I) — выдаём готовым, клиент копирует.
function genPass(len = 10): string {
  const abc = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => abc[b % abc.length]).join("");
}
// Блок «данные для входа». Значения в <code> в Telegram тапаются и копируются одним касанием.
function credsBlock(host: string, login: string, pass: string): string {
  return `Кабинет — <code>${host}</code>\nЛогин — <code>${shortLogin(login)}</code>\nПароль — <code>${pass}</code>`;
}
// ⚠ Срок подписки НЕ считается здесь. Единственный источник правды —
//   RPC public.billing_apply_payment (см. renewProvision): продление того же
//   тарифа продлевает срок, переход на другой тариф обнуляет остаток старого.
//   Локальная арифметика по paid_until запрещена — она уже один раз разъехалась
//   между ботом и мини-аппом.

// ───────────────────────── Настройки платформы ─────────────────────────
// Реквизиты и админ-чат НЕ хардкодятся — задаются в генеральном кабинете.
async function settings() {
  const row = await must(() => db.from("platform_settings").select("data").eq("id", 1).maybeSingle()).catch(() => null);
  if (row?.data) lastSettings = row.data as Record<string, string | number>;   // база моргнула — живём на прежних
  return lastSettings;
}
let lastSettings: Record<string, string | number> = {};

// Курсы ЦБ для подсказки «≈ в вашей валюте»: { UZS: сумов за $1, KZT/KGS/TJS: единиц за $1 }.
async function getFx(): Promise<Record<string, number>> {
  try { const { data } = await db.rpc("billing_fx"); return (data ?? {}) as Record<string, number>; } catch (_e) { return {}; }
}
const escH = (x: unknown) => String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Где платят: Узбекистан — сумы, остальные — доллары. Спрашиваем, только когда долларовая касса включена
// (в настройках есть Visa и у тарифов есть цены в долларах) — иначе всё как раньше.
async function askCountry(chat_id: number, tariffKey = "", months?: number) {
  const rows = Object.entries(COUNTRIES).map(([code, c]) => [{
    text: `${c.flag} ${c.name} · ${c.ccy === "UZS" ? "сум" : "$"}`,
    callback_data: `cc:${code}` + (tariffKey ? `:${tariffKey}` + (months ? `:${monthsOf(months)}` : "") : ""),
  }]);
  await send(chat_id, "<b>Где вы платите?</b>\nУзбекистан — в сумах на карту Humo/Uzcard. Остальные страны — в долларах на карту Visa, ваш банк сам пересчитает.", kb(rows));
}

// Заказ с уникальной суммой — общий с мини-приложением (orders.mjs).
const insertOrderUnique = (row: Record<string, unknown>, base: number, ccy: string) => insertOrderUniqueDb(db, row, base, ccy);

// ───────────────────────── Сессия диалога ─────────────────────────
async function getSess(chat_id: number) {
  const data = await must(() => db.from("tg_sessions").select("*").eq("chat_id", chat_id).maybeSingle());
  return data ?? { chat_id, step: null, data: {}, order_id: null };
}
const setSess = (chat_id: number, step: string | null, data: Record<string, unknown>, order_id: string | null = null) =>
  must(() => db.from("tg_sessions").upsert({ chat_id, step, data, order_id, updated_at: new Date().toISOString() }));

const TRANSLIT: Record<string, string> = { "а":"a","б":"b","в":"v","г":"g","д":"d","е":"e","ё":"e","ж":"zh","з":"z","и":"i","й":"y","к":"k","л":"l","м":"m","н":"n","о":"o","п":"p","р":"r","с":"s","т":"t","у":"u","ф":"f","х":"h","ц":"ts","ч":"ch","ш":"sh","щ":"sch","ъ":"","ы":"y","ь":"","э":"e","ю":"yu","я":"ya" };
function slugify(str: string): string {
  return String(str ?? "").toLowerCase().split("").map(c => TRANSLIT[c] ?? c).join("")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
}
async function uniqueSlug(base: string): Promise<string> {
  let slug = base || "agency", n = 1;
  while (true) {
    const { data: busy } = await db.from("agencies").select("id").eq("slug", slug).maybeSingle();
    if (!busy) break;
    n++; slug = `${base}-${n}`;
  }
  return slug;
}
const replyKb = (rows: any[], oneTime = true) => ({ reply_markup: { keyboard: rows, resize_keyboard: true, one_time_keyboard: oneTime } });
const rmKb = { reply_markup: { remove_keyboard: true } };

// ═══════════════════════════════════════════════════════════════════════════
// СЦЕНАРИЙ: /start → тариф → анкета → счёт
// ═══════════════════════════════════════════════════════════════════════════
async function showTariffs(chat_id: number, header?: string, country?: string) {
  const { data: tariffs } = await db.from("tariffs").select("*").order("sort");
  const S0 = await settings();
  const usd = usdEnabled(S0, tariffs ?? []);
  if (usd && !country) { await askCountry(chat_id); return; }
  const cc = usd ? countryOf(country) : "UZ";
  const ccy = currencyOf(cc);
  const fx = ccy === "USD" ? await getFx() : {};
  const payable = (tariffs ?? []).filter(t => tariffPrice(t, ccy) != null);

  if (!payable.length) {
    await send(chat_id, "<b>Тарифы пока не настроены</b>\nОформить подписку сейчас нельзя.\n\nПовторите позже — /start.");
    return;
  }

  await setSess(chat_id, "tariff", { country: cc, currency: ccy });
  await send(chat_id,
    (header ?? (
      "<b>DETROYD SMART SYSTEM</b>\n" +
      "<i>Операционная система агентства</i>" + HR +
      "Клиенты, проекты, задачи, отчёты, команда и оплаты — в одном приложении.\n\n" +
      "Откройте приложение — регистрация и кабинет в несколько касаний."
    )) +
    "\n\n<i>Или выберите тариф ниже:</i>",
    kbApp(payable.map(t => [{
      text: ccy === "USD"
        ? `${t.name} · ${fmtMoney(tariffPrice(t, "USD"), "USD")}/мес ${approxLocal(tariffPrice(t, "USD"), cc, fx)}`.trim()
        : `${t.name} · ${money(Number(t.price))} сум/мес`,
      callback_data: `tariff:${t.key}`,
    }])),
  );
}

// Контекстный /start.
// ⚠ Security: приветствие "С возвращением, кабинет X" показываем только реальному
//   владельцу через profiles.role='agency_owner'. Иначе PM/Director после разовой
//   оплаты за агентство видел бы это агентство как "своё".
//   Незавершённый order плательщика — резюмируем всегда (это его собственный платёж).
async function start(chat_id: number) {
  setMenu(chat_id);                                     // меню-кнопка → мини-апп (idempotent)
  setCommands();                                        // список команд «/» с описаниями (idempotent)

  const S = await settings();
  const host = String(S.pay_host ?? "https://detroyd.com");

  // 1) Незавершённый order → всегда резюмируем (плательщик = chat_id, его собственный контекст).
  const { data: pending } = await db.from("orders").select("*")
    .eq("tg_chat_id", chat_id)
    .in("status", ["pending", "receipt"])
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (pending) {
    if (pending.status === "receipt") {
      await send(chat_id,
        `<b>Платёж на проверке</b>\n` +
        `Чек получен, идёт сверка с банком` + HR +
        (pending.currency === "USD" ? `Сумма — <code>${fmtMoney(pending.amount, "USD")}</code>\n` : `Сумма — <code>${money(Number(pending.amount))}</code> сум\n`) +
        `Результат придёт в этот чат автоматически.` + HR +
        `Откройте приложение, чтобы видеть статус заказа.`,
        kbApp());
      return;
    }
    await setSess(chat_id, "wait_pay", {
      tariff_key: pending.tariff_key, tariff_name: pending.tariff_name, base_amount: pending.base_amount, months: monthsOf(pending.months),
      ag_name: pending.ag_name, ag_slug: pending.ag_slug, owner_name: pending.owner_name, owner_phone: pending.owner_phone,
      currency: pending.currency || "UZS", country: pending.country || "",
    }, pending.id);
    await send(chat_id,
      `<b>Незавершённый заказ</b>\n` +
      `Агентство «${pending.ag_name}» (<code>${pending.ag_slug}</code>)` + HR +
      `Тариф — <b>${pending.tariff_name}</b>\n` +
      payLines(pending, S, pending.currency === "USD" ? await getFx() : {}, escH) + `\n` +
      HR +
      `Переведите сумму точно до последней цифры и пришлите фото чека сюда. Начать заново — /new`,
      kbApp());
    return;
  }

  // 2) Профильная проверка отправителя — определяем реальную роль.
  const { data: senderProf } = await db.from("profiles")
    .select("id,role,is_director,is_pm,agency_id,full_name")
    .eq("tg_user_id", String(chat_id))
    .is("archived_at", null)
    .maybeSingle();

  // 3) "С возвращением" — только реальному agency_owner (по profile).
  if (senderProf?.role === "agency_owner" && senderProf.agency_id) {
    const { data: ag } = await db.from("agencies")
      .select("id,name,slug,paid_until,status")
      .eq("id", senderProf.agency_id).maybeSingle();
    if (ag) {
      const paidStr = ag.paid_until ? `\nОплачено до — <b>${ag.paid_until}</b>` : "";
      await send(chat_id,
        `<b>С возвращением</b>` + HR +
        `Агентство — <b>${escH(ag.name)}</b>\nЛогин — <code>${escH(ag.slug)}</code>\nВход — ${escH(host)}` + paidStr + HR +
        `Откройте приложение: клиенты, задачи, отчёты, команда и продление подписки.`,
        kbApp());
      return;
    }
  }

  // 4) Легаси: провизнутый order этого chat_id + tg_owner_chat совпадает.
  //    (для случаев когда владелец пока не привязан через profile.tg_user_id)
  const { data: legacyLast } = await db.from("orders").select("*")
    .eq("tg_chat_id", chat_id).eq("status", "provisioned")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (legacyLast) {
    // Проверяем, что для этого агентства chat_id действительно = tg_owner_chat.
    const { data: agLegacy } = await db.from("agencies")
      .select("id,tg_owner_chat").eq("slug", legacyLast.ag_slug).maybeSingle();
    if (agLegacy && agLegacy.tg_owner_chat && Number(agLegacy.tg_owner_chat) === Number(chat_id)) {
      const { data: inv } = await db.from("agency_invites")
        .select("token,expires_at,used_at").eq("order_id", legacyLast.id)
        .order("expires_at", { ascending: false }).limit(1).maybeSingle();
      if (inv && !inv.used_at && new Date(inv.expires_at) > new Date()) {
        await send(chat_id,
          `<b>Кабинет «${legacyLast.ag_name}» создан</b>\n` +
          `Осталось задать пароль` + HR +
          `${host}/#invite=${inv.token}\nСсылка одноразовая, действует 24 часа.` + HR +
          `Откройте ссылку и задайте пароль — дальше всё управление в приложении.`,
          kbApp());
      } else {
        await send(chat_id,
          `<b>С возвращением</b>` + HR +
          `Агентство — <b>${legacyLast.ag_name}</b>\nЛогин — <code>${legacyLast.ag_slug}</code>\nВход — ${host}` + HR +
          `Откройте приложение: клиенты, задачи, отчёты, команда и продление подписки.`,
          kbApp());
      }
      return;
    }
  }

  // 5) Member (director/PM/обычный) без своих активных операций → нейтральное сообщение.
  //    Не показываем "кабинет X" (это утечка контекста и приглашение вводить в заблуждение).
  if (senderProf?.role === "member") {
    const roleLbl = senderProf.is_director ? "Директор" : senderProf.is_pm ? "PM" : "Сотрудник";
    await send(chat_id,
      `<b>Здравствуйте</b>` + HR +
      `Роль — <b>${roleLbl}</b>\nПодписку и оплаты ведёт владелец агентства.` + HR +
      `Откройте приложение: задачи, дедлайны и расписание.`,
      kbApp());
    return;
  }

  // 6) Новый пользователь без профиля и активных заказов → выбор тарифа для регистрации.
  await showTariffs(chat_id);
}

async function pickTariff(chat_id: number, key: string, country?: string, months?: number) {
  // продаются только видимые (sort < 99) и не пробные тарифы: callback_data от Telegram может быть любым
  const { data: t } = await db.from("tariffs").select("*").eq("key", key).lt("sort", 99).maybeSingle();
  if (!t || typeof t.price !== "number" || t.price <= 0 || t.limits?.is_trial) {
    await send(chat_id, "<b>Тариф не найден</b>\n\nНаберите /start, чтобы выбрать тариф заново.");
    return;
  }
  // страна — из кнопки, из ссылки сайта или из витрины, где выбирали тариф
  let cc = country;
  if (!cc) { const s0 = await getSess(chat_id); cc = (s0.data as Record<string, string> | null)?.country || ""; }
  const S0 = await settings();
  const { data: all } = await db.from("tariffs").select("price_usd,sort").not("price_usd", "is", null).lt("sort", 99).limit(1);
  const usd = usdEnabled(S0, all ?? []);
  if (usd && !cc) { await askCountry(chat_id, t.key, months); return; }
  cc = usd ? countryOf(cc) : "UZ";
  const ccy = currencyOf(cc);
  if (tariffPrice(t, ccy) == null) {
    await send(chat_id, `<b>${escH(t.name)} пока не продаётся в долларах</b>\n\nВыберите другой тариф.`);
    await showTariffs(chat_id, undefined, cc);
    return;
  }
  const fx = ccy === "USD" ? await getFx() : {};
  // срок: месяц или квартал (плати за 2 — получи 3). Не выбран (кнопка тарифа в боте) — спрашиваем.
  if (!months) {
    await send(chat_id, `<b>${escH(t.name)}</b>\nНа какой срок оформить?`, kb([
      [{ text: `1 месяц · ${priceOnlyText(t, ccy, 1, cc, fx)}`, callback_data: `per:${t.key}:1:${cc}` }],
      [{ text: `3 месяца · ${priceOnlyText(t, ccy, 3, cc, fx)} · +1 мес в подарок`, callback_data: `per:${t.key}:3:${cc}` }],
    ]));
    return;
  }
  const m = monthsOf(months);
  const price = tariffPrice(t, ccy, m) as number;
  await setSess(chat_id, "ag_name", { tariff_key: t.key, tariff_name: t.name, base_amount: price, currency: ccy, country: cc, months: m });
  await send(chat_id, `<b>Тариф выбран</b>\n${escH(t.name)} — ${priceForText(t, ccy, m, cc, fx)}` +
    (m === 3 ? "\nДоступ на 90 дней: третий месяц — в подарок." : "") + `\n\nНапишите название агентства.`);
}

// Анкета: название → адрес → владелец → телефон
async function step(chat_id: number, text: string) {
  const s = await getSess(chat_id);
  const d = (s.data ?? {}) as Record<string, string | number>;

  if (s.step === "ag_name") {
    if (text.length < 2) return void send(chat_id, "<b>Слишком короткое название</b>\n\nВведите название агентства — от двух символов.");
    d.ag_name = text.slice(0, 60);
    const sug = await uniqueSlug(slugify(text));
    await setSess(chat_id, "ag_slug", d);
    return void send(chat_id,
      `<b>Адрес кабинета</b>\nПодобран поддомен: <code>${sug}</code>\n\nНажмите кнопку ниже, чтобы принять, или введите свой — латиница и цифры.`,
      replyKb([[{ text: sug }]]));
  }

  if (s.step === "ag_slug") {
    const base = slugify(text);
    if (base.length < 3) return void send(chat_id, "<b>Слишком короткий адрес</b>\n\nВведите не меньше трёх символов — латиница и цифры.");

    // авто-уникальный адрес: если занят — сами подбираем свободный суффикс, регистрация не блокируется
    const slug = await uniqueSlug(base);

    d.ag_slug = slug;
    await setSess(chat_id, "contact", d);
    return void send(chat_id,
      (slug === base ? "" : `Адрес <code>${base}</code> занят — назначен <code>${slug}</code>.\n\n`) +
      `<b>Последний шаг</b>\nНужны имя и телефон для связи.\n\nНажмите кнопку ниже — данные подставятся из Telegram.`,
      replyKb([[{ text: "Поделиться контактом", request_contact: true }]]));
  }

  if (s.step === "contact") {
    if (text.length < 2) return void send(chat_id, "<b>Нужны имя и фамилия</b>\n\nНажмите кнопку «Поделиться контактом» внизу или напишите их сообщением.");
    d.owner_name = text.slice(0, 60);
    await setSess(chat_id, "phone", d);
    return void send(chat_id, "Напишите номер телефона для связи.", rmKb);
  }

  if (s.step === "phone") {
    d.owner_phone = text.slice(0, 30);
    return void makeOrder(chat_id, d);
  }

  // сообщение вне сценария
  return void send(chat_id, "<b>Не понял запрос</b>\n\nОткройте приложение или наберите /start.", kbApp());
}

// Пользователь поделился контактом → сами берём имя и телефон, без ручного ввода
async function onContact(chat_id: number, contact: Record<string, any>) {
  const s = await getSess(chat_id);
  const d = (s.data ?? {}) as Record<string, string | number>;
  const nm = [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim();
  d.owner_name = String(nm || d.owner_name || "Владелец").slice(0, 60);
  d.owner_phone = String(contact.phone_number ?? "").slice(0, 30);
  if (s.step === "contact" || s.step === "phone" || s.step === "owner") {
    await makeOrder(chat_id, d);
  } else {
    await send(chat_id, "Наберите /start, чтобы оформить подписку.", rmKb);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// ЗАКАЗ: уникальная сумма — ядро идентификации платежа
// ═══════════════════════════════════════════════════════════════════════════
// Все суммы этой цены заняты: человеку — честно, администратору — кто это был, чтобы не потерять клиента.
async function noAmounts(chat_id: number, who: string, tariff: unknown) {
  await say(chat_id, "<b>Сейчас слишком много заказов</b>\nСвободный счёт появится в течение часа.\n\nПовторите чуть позже — /start. Мы уже знаем и следим.");
  await toAdmin(`full:${chat_id}:${new Date().toISOString().slice(0, 13)}`, `<b>Не хватило суммы для счёта</b>\n${escH(who)}\nТариф: ${escH(tariff)}\n\nВсе суммы этой цены ждут оплаты. Разберите заказы на проверке или напишите клиенту сами.`);
}
async function makeOrder(chat_id: number, d: Record<string, string | number>) {
  const base = Number(d.base_amount);
  const ccy = d.currency === "USD" ? "USD" : "UZS";

  // БД выдаёт сумму с уникальным хвостом: base + tail. Хвост случайный: 1..999 сум или 1..99 центов
  const { order, error, full } = await insertOrderUnique({
    tg_chat_id: chat_id,
    tg_user_id: chat_id,                 // личный чат = сам человек; id из контакта мог быть чужим — и закрыл бы чужой счёт
    tariff_key: d.tariff_key, tariff_name: d.tariff_name,
    ag_name: d.ag_name, ag_slug: d.ag_slug,
    owner_name: d.owner_name, owner_phone: d.owner_phone, months: monthsOf(d.months),
    status: "pending", country: ccy === "USD" ? countryOf(String(d.country || "XX")) : "UZ",
    expires_at: new Date(Date.now() + ORDER_TTL * 60000).toISOString(),
  }, base, ccy);

  if (error || !order) {
    if (full) return void await noAmounts(chat_id, [d.ag_name, d.owner_name, d.owner_phone].filter(Boolean).join(", "), d.tariff_name);
    await send(chat_id, "<b>Заказ не создан</b>\n\nПовторите через минуту — /start.");
    return;
  }

  await setSess(chat_id, "wait_pay", d, order.id);

  const S = await settings();

  await say(chat_id,
    `<b>Счёт на оплату</b>\n` +
    `Агентство «${escH(d.ag_name)}» (<code>${escH(d.ag_slug)}</code>)` + HR +
    `Тариф — <b>${escH(d.tariff_name)}</b> · ${periodText(d.months)}` + (monthsOf(d.months) === 3 ? " (доступ на 90 дней)" : "") + `\n` +
    payLines(order, S, ccy === "USD" ? await getFx() : {}, escH) + HR +
    `Переведите сумму точно до последней цифры и пришлите фото чека сюда — счёт действует ${ORDER_TTL} мин.`,
    { markup: kbApp().reply_markup, order: order.id },
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// СЦЕНАРИЙ ИЗ КАБИНЕТА: /start <10-char-code> → pay_intent → order → счёт
// Deeplink генерируется в agent-кабинете (index.html:agUpgradeFlow/agRenewFlow).
// Проверяем владельца по tg_owner_chat; если пуст — привязываем текущего chat_id.
// ═══════════════════════════════════════════════════════════════════════════
async function tryHandlePayIntent(chat_id: number, fromId: number | undefined, code: string): Promise<boolean> {
  // 1. Найти активный intent (RLS не мешает — service_role)
  const { data: intent } = await db.from("pay_intents")
    .select("*, agencies!inner(id,name,slug,tg_owner_chat,owner_name,plan,paid_until,billing_country)")
    .eq("code", code.toLowerCase())
    .eq("status", "created")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!intent) return false;   // не найдено — вызывающий сделает fallback

  const ag = intent.agencies as Record<string, any>;
  const ownerChat = ag.tg_owner_chat ? Number(ag.tg_owner_chat) : null;

  // 2. Определяем кто именно нажал ссылку — по привязке profiles.tg_user_id
  //    (linkStaff через /start EMP-XXXX кладёт fromId в profiles.tg_user_id)
  let senderProf: Record<string, any> | null = null;
  if (fromId) {
    const { data: p } = await db.from("profiles")
      .select("id,role,is_director,is_pm,agency_id,tg_user_id,permissions")
      .eq("tg_user_id", String(fromId))
      .is("archived_at", null)
      .maybeSingle();
    senderProf = p ?? null;
  }
  const isOwnerOfThisAgency = !!(senderProf && senderProf.role === "agency_owner" && senderProf.agency_id === ag.id);
  // PM больше НЕ имеет автоматического доступа к биллингу.
  // Разрешаем: agency_owner, member.is_director, member с явной permissions.billing.view=true.
  const permsBilling = senderProf && senderProf.permissions && (senderProf.permissions as any).billing;
  const hasBillingPerm = !!(permsBilling && (permsBilling.view === true || permsBilling.view === "true"));
  const isBillingMgr = !!(senderProf && senderProf.agency_id === ag.id && senderProf.role === "member" && (senderProf.is_director || hasBillingPerm));

  // 3. Проверка прав: владелец / директор / сотрудник с разрешением на биллинг.
  //    Legacy: если у агентства уже есть tg_owner_chat === fromId — тоже пускаем
  //    (для тех кому уже привязан chat до этого фикса).
  const legacyOwnerMatch = !!(ownerChat && fromId && ownerChat === Number(fromId));
  if (!isOwnerOfThisAgency && !isBillingMgr && !legacyOwnerMatch) {
    await send(chat_id, "<b>Нет доступа к оплате</b>\nСчёт по этому агентству оформляет владелец, директор или сотрудник с правом «Оплаты и тарифы».\n\nПривяжите свой Telegram кодом EMP-XXXX из кабинета.");
    return true;
  }

  // 4. Привязка tg_owner_chat — ТОЛЬКО если это действительно владелец
  //    и поле ещё не заполнено. PM/Director никогда не становятся tg_owner_chat.
  if (!ownerChat && isOwnerOfThisAgency && fromId) {
    await db.from("agencies").update({ tg_owner_chat: fromId }).eq("id", ag.id);
  }

  // 3. Целевой тариф (fallback на текущий agencies.plan, если intent.target пуст)
  const targetKey = intent.target_tariff_key || ag.plan;
  const { data: t } = await db.from("tariffs").select("*").eq("key", targetKey).maybeSingle();
  if (!t || typeof t.price !== "number" || t.price <= 0) {
    await send(chat_id, "<b>Тариф недоступен</b>\nТариф из ссылки закрыт или оформляется по отдельному договору.\n\nНапишите в DETROYD, чтобы подобрать подходящий.");
    return true;
  }

  // скрытый (sort ≥ 99) или пробный тариф — только продление того, что уже стоит у агентства
  if ((Number(t.sort ?? 0) >= 99 || t.limits?.is_trial) && t.key !== ag.plan) {
    await send(chat_id, "<b>Тариф недоступен</b>\nЭтот тариф не продаётся. Откройте «Изменить тариф» в кабинете и выберите другой.");
    return true;
  }

  // 4. Order с уникальным «хвостом». Сумма — цена тарифа по правилу базы (billing_price: месяц × месяцы,
  //    квартал — квартальная цена) в валюте кода. Число из кода не берём: коды, созданные до миграции
  //    billing_usd, кабинет мог записать с любой суммой — счёт по ним был бы дешевле тарифа.
  const months = Math.max(1, Math.min(12, Number(intent.months) || 1));
  const ccy = intent.currency === "USD" ? "USD" : "UZS";
  const base = tariffPrice(t, ccy, months);
  if (base == null) {
    await send(chat_id, "<b>Тариф недоступен</b>\nЭтот тариф пока не продаётся в долларах. Выберите другой в кабинете или напишите в DETROYD.");
    return true;
  }
  if (ccy === "USD" && !payCard(await settings(), "USD")) {
    await send(chat_id, "<b>Оплата в долларах пока недоступна</b>\nКарта для оплаты из-за рубежа ещё не настроена.\n\nНапишите в DETROYD — поможем оплатить.");
    return true;
  }
  const { order, error: orderErr, full } = await insertOrderUnique({
    tg_chat_id: chat_id,
    tg_user_id: fromId ?? null,
    tariff_key: t.key,
    tariff_name: t.name,
    ag_name: ag.name,
    ag_slug: ag.slug,
    owner_name: ag.owner_name ?? null,
    agency_id: ag.id,
    renew_agency_id: ag.id,        // всегда — существующее агентство → provision пойдёт renewProvision
    pay_intent_id: intent.id, months,
    status: "pending", country: ccy === "USD" ? countryOf(ag.billing_country || "XX") : "UZ",
    expires_at: new Date(Date.now() + ORDER_TTL * 60000).toISOString(),
  }, base, ccy);
  if (orderErr || !order) {
    console.error("pay_intent order insert", orderErr);
    if (full) { await noAmounts(chat_id, [ag.name, ag.owner_name].filter(Boolean).join(", "), t.name); return true; }
    await send(chat_id, "<b>Заказ не создан</b>\n\nПовторите через минуту.");
    return true;
  }

  // 5. Intent → claimed + session
  await db.from("pay_intents").update({
    status: "claimed",
    claimed_at: new Date().toISOString(),
    order_id: order.id,
  }).eq("id", intent.id);

  await setSess(chat_id, "wait_pay", {
    tariff_key: t.key, tariff_name: t.name, base_amount: base, months,
    ag_name: ag.name, ag_slug: ag.slug,
    owner_name: ag.owner_name ?? "", owner_phone: "", currency: ccy, country: order.country,
  }, order.id);

  // 6. Реквизиты (карта/сумма/tail) — в валюте кода
  const S = await settings();
  const kindRu = intent.kind === "renew" ? "Продление подписки" : "Переход на тариф";
  const fromKey = intent.from_tariff_key || ag.plan;
  const arrow = (intent.kind === "upgrade" && fromKey && fromKey !== targetKey)
    ? `\nПереход — <b>${escH(String(fromKey).toUpperCase())}</b> → <b>${escH(t.name)}</b>`
    : "";

  await say(chat_id,
    `<b>${kindRu}</b>\n` +
    `Агентство «${escH(ag.name)}» (<code>${escH(ag.slug)}</code>)` + arrow + HR +
    `Тариф — <b>${escH(t.name)}</b>\n` +
    `Период — <b>${months} мес</b>` + (months === 3 ? " (третий месяц — в подарок)" : "") + `\n` +
    payLines(order, S, ccy === "USD" ? await getFx() : {}, escH) + HR +
    `Переведите сумму точно до последней цифры и пришлите фото чека сюда — счёт действует ${ORDER_TTL} мин.`,
    { markup: kbApp().reply_markup, order: order.id });
  return true;
}

// ═══════════════════════════════════════════════════════════════════════════
// ЧЕК: Vision распознаёт → три проверки → авто или модерация
// ═══════════════════════════════════════════════════════════════════════════
/** Счёт, к которому чек: из диалога, а если диалог сбросился (или отказали и просят другой чек) — последний нерешённый за три дня.
    Истёкший тоже: деньги могли уйти до того, как счёт сгорел. */
async function orderFor(chat_id: number): Promise<Record<string, any> | null> {
  const s = await getSess(chat_id);
  if (s.order_id) return { id: s.order_id };
  const data = await must(() => db.from("orders").select("id,status,confirmed_at").eq("tg_chat_id", chat_id).gte("created_at", new Date(Date.now() - 3 * 86400e3).toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle()) as Record<string, any> | null;
  return data && !data.confirmed_at && ["pending", "receipt", "rejected", "expired"].includes(data.status) ? data : null;
}
/** Файл из Telegram. Не отдал (слишком большой, не отвечает) — null: чек всё равно уйдёт человеку, ему картинка видна и так. */
async function fileBytes(fileId: string): Promise<Uint8Array | null> {
  for (let i = 1; i <= 3; i++) {
    try {
      const f = await fetch(`${TG}/getFile?file_id=${fileId}`, { signal: AbortSignal.timeout(15000) }).then(r => r.json());
      if (f?.result?.file_path) { const r = await fetch(`https://api.telegram.org/file/bot${BOT}/${f.result.file_path}`, { signal: AbortSignal.timeout(30000) }); if (r.ok) return new Uint8Array(await r.arrayBuffer()); }
      else if (Number(f?.error_code) === 400) return null;
    } catch (_) { /* ещё раз */ }
    await new Promise(r => setTimeout(r, 400 * i * i));
  }
  return null;
}
// kind: photo — фото, image — картинка файлом, file — PDF: бот его не читает, смотрит человек. job — сообщение Telegram (номер, который раз).
// Сбой базы здесь — ошибка наружу: сообщение возьмём в работу ещё раз, а не ответим «заказа нет» человеку, который уже заплатил.
async function onPhoto(chat_id: number, fileId: string, uid = "", kind: "photo" | "image" | "file" = "photo", job: { id?: number; tries: number } = { tries: 1 }) {
  const mark = job.id ? String(job.id) : crypto.randomUUID(), tellAs = (text: string, order: string | null = null) => say(chat_id, text, { key: "say:" + mark, order });
  const s = await orderFor(chat_id);
  if (!s) return void await tellAs("<b>Активного заказа нет</b>\n\nОформите заказ — /start.");

  const order = await must(() => db.from("orders").select("*").eq("id", s.id).maybeSingle()) as Record<string, any> | null;
  if (!order) return void await tellAs("<b>Заказ не найден</b>\n\nНаберите /start, чтобы оформить заново.");
  if (order.status === "provisioned") return void await tellAs("<b>Заказ уже оплачен</b>\n\nПосмотрите детали — /status.");

  if (job.tries === 1) await send(chat_id, "Проверяю чек…");

  // 1. скачиваем файл из Telegram
  const bytes = kind === "file" ? null : await fileBytes(fileId);

  // 2. Vision вытаскивает поля чека — в валюте заказа
  const ccy = order.currency === "USD" ? "USD" : "UZS";
  const S = await settings();
  const fx = ccy === "USD" ? await getFx() : {};
  const last4 = String((payCard(S, ccy) || { card: "" }).card).replace(/\D/g, "").slice(-4);
  const v = !bytes ? { is_receipt: null, amount: null, receipt_no: null, paid_at: null, card_last4: null, provider: null, _error: true }
    : await readShot({ key: AI_KEY, models: VISION_MODELS, b64: toB64(bytes), mime: mimeOf(bytes), prompt: receiptPrompt(ccy), until: Date.now() + 80000,
      doubt: (x: any) => !amountCheck(order, x, fx).ok || !!(last4 && x.card_last4 && x.card_last4 !== last4) });

  // 3. Сверяем и решаем, кому чек: клиенту за чётким снимком, администратору или никому (повтор)
  const j = await weigh(db, order, v, { fx, last4, hash: bytes ? await shotHash(bytes) : "", uid, fileId });
  const [head, body] = clientText(order, j), tell = () => tellAs(`<b>${escH(head)}</b>\n${escH(body)}`, order.id);
  const pic = { order: order.id, markup: { inline_keyboard: buttonsOf(order.id) }, [kind === "photo" ? "photo" : "document"]: fileId };
  if (j.to !== "human") {
    // просим другой снимок. Не пришлёт за полчаса — деньги, возможно, ушли: пусть посмотрит администратор
    if (j.to !== "again") await toAdmin("unclear:" + order.id, waitCard(order, v, j, fx), { ...pic, delay: 1800 });
    return void await tell();
  }

  // счёт истёк или закрыт новым, а чек пришёл: сам кабинет не открываем, решает человек
  const late = await lateNote(db, order);

  // пока распознавали чек, заказ могли подтвердить: проведённый обратно «на проверку» не возвращаем
  const got = await receiptOnce(db, order.id);
  if (got === "settled") return void await tellAs("<b>Заказ уже оплачен</b>\n\nПосмотрите детали — /status.");

  // ⬤ ВАЖНО: скрин — не доказательство оплаты, его можно подделать.
  //   Поэтому даже при auto_ok мы уведомляем админа: он сверяет с банком.
  //   Если подключён SMS-форвардер (bank-hook) — подтверждение придёт автоматом.
  // SMS банка приходят только по карте в сумах — долларовый платёж всегда подтверждает человек
  const bankConfirmed = ccy === "UZS" && j.allOk && got === "ok" && !late ? await takeBankEvent(db, order) : false;   // Пришли ли реальные деньги (SMS-форвардер). Нет форвардера → решает админ.

  if (j.allOk && bankConfirmed) {
    await provision(order);                                    // деньги реально пришли — выдаём сразу
    return;
  }

  // сначала администратору, потом «принято» клиенту: обещаем, только когда карточка записана
  if (!await toAdmin(`card:${order.id}:${mark}`, cardOf(order, v, j, fx, late), pic) && await adminChat()) throw new Error("карточка чека не записана");
  await tell();
}

/** Кнопки под карточкой: меняем на месте, а если сообщение уже не правится — присылаем отдельным. */
async function swapButtons(chat: number, message_id: number | undefined, rows: unknown[], text: string) {
  const reply_markup = { inline_keyboard: rows };
  const r = message_id ? await api("editMessageReplyMarkup", { chat_id: chat, message_id, reply_markup }).catch(() => null) : null;
  if (!r?.ok && !/not modified/i.test(String(r?.description ?? ""))) await send(chat, text, { reply_markup });
}

// ═══════════════════════════════════════════════════════════════════════════
// ВЫДАЧА: создаём агентство и одноразовую ссылку на пароль
// ═══════════════════════════════════════════════════════════════════════════
async function renewProvision(order: Record<string, any>, by = "auto"): Promise<Outcome> {
  // Тариф, срок и статус заказа меняет база одной транзакцией (order_renew → billing_apply_payment):
  //   • продление того же тарифа → срок продлевается от max(сегодня, paid_until)
  //   • переход на другой тариф  → остаток старого тарифа сгорает, отсчёт с сегодня
  const res: Record<string, any> = await renewOnce(db, order.id, by);
  if (res.state === "no_agency") {
    await toAdmin("noag:" + order.id, `<b>Продление без агентства</b>\nЗаказ <code>${order.id}</code> — агентство не найдено.\n\nРазберите заказ вручную.`, { order: order.id });
    await say(Number(order.tg_chat_id), "<b>Оплата принята, продление задержано</b>\nАгентство для продления не найдено, оплата зафиксирована.\n\nПодождите — разбираемся и вернёмся в этот чат.", { key: "wait:" + order.id, order: order.id });
    return { state: "no_agency" };
  }
  if (res.state !== "ok") {
    if (res.state === "error") {
      console.error("renewProvision", order.id, res.error);
      // оплату по SMS подтверждает не человек — сбой должен кто-то увидеть
      await toAdmin(failKey(order.id), `<b>Продление не прошло</b>\n<code>${escH(order.ag_slug)}</code> — срок не изменён.\n\nОшибка: ${escH(res.error)}`, { order: order.id, markup: { inline_keyboard: buttonsOf(order.id) } });
    }
    return { state: res.state, error: res.error };
  }
  if (res.warn) console.error("renewProvision: billing warn", order.id, res.warn);
  const { data: agRow } = await db.from("agencies").select("id,name,slug,tg_owner_chat").eq("id", order.renew_agency_id).maybeSingle();
  const ag: Record<string, any> = agRow ?? { id: order.renew_agency_id, name: order.ag_name, slug: order.ag_slug, tg_owner_chat: 1 };
  const paidUntil = String(res.paid_until);
  const newPlan = String(res.plan);
  const planChanged = !!res.plan_changed;

  const kindRu = planChanged
    ? (res.kind === "downgrade" ? "Тариф понижен" : "Тариф изменён")
    : "Подписка продлена";
  const planLine = planChanged ? `\nНовый тариф — <b>${escH(order.tariff_name || newPlan)}</b>` : "";
  // Честно проговариваем сброс срока: при смене тарифа остаток старого не переносится.
  const dropped = Number(res.days_dropped || 0);
  const dropLine = (planChanged && dropped > 0)
    ? `\n<i>Срок прежнего тарифа (${dropped} ${_pl(dropped, "день", "дня", "дней")}) закрыт — новый тариф считается с сегодня.</i>`
    : "";
  await say(Number(order.tg_chat_id),                          // заказ проведён — первым делом клиенту, остальное подождёт
    `<b>${kindRu}</b>\n` +
    `Доступ активен` + HR +
    `Агентство — <b>${escH(ag.name)}</b>\n` +
    `Логин — <code>${escH(ag.slug)}</code>` + planLine + `\n` +
    `Оплачено до — <b>${paidUntil}</b>` + dropLine, { key: "done:" + order.id, order: order.id });

  // ⚠ Security: tg_owner_chat НЕ перезаписываем из order.tg_chat_id.
  //   Оплату может провести директор/PM — их chat_id не должен становиться
  //   получателем /dostup, паролей и всех дальнейших уведомлений.
  //   Привязка tg_owner_chat = только через profile-owner (проверка ниже).
  //   Отдельным апдейтом, вне денежной транзакции.
  if (!ag.tg_owner_chat) {
    try {
      const { data: senderProf } = await db.from("profiles")
        .select("id,role,agency_id")
        .eq("tg_user_id", String(order.tg_chat_id))
        .is("archived_at", null).maybeSingle();
      if (senderProf?.role === "agency_owner" && senderProf.agency_id === ag.id) {
        await db.from("agencies").update({ tg_owner_chat: Number(order.tg_chat_id) }).eq("id", ag.id);
      }
    } catch (_) {}
  }

  await setSess(Number(order.tg_chat_id), null, {}, null).catch(() => {});
  return { state: "ok" };
}

/** Сбой выдачи — каждый раз новое сообщение: администратор нажал снова и должен увидеть, что снова не вышло. */
const failKey = (id: string) => `fail:${id}:${Date.now()}`;
type Outcome = { state: string; error?: string; started?: boolean };
async function provision(order: Record<string, any>, by = "auto"): Promise<Outcome> {
  if (order.renew_agency_id) return await renewProvision(order, by);

  const asked = String(order.ag_slug), mail = () => `${order.ag_slug}@${order.ag_slug}.triada.app`;   // логин для входа
  const tmp   = genPass();                                          // готовый пароль — сразу выдаём клиенту
  const paidUntil = paidUntilFor(order.months);                     // квартал — 90 дней (плати за 2 — получи 3), месяц — 30

  const out = await createOnce(db, order.id, by, {
    // Используем существующую, отлаженную функцию платформы — не дублируем логику.
    // Вызываем напрямую через fetch с явным service_role в Authorization:
    // functions.invoke не всегда прокидывает ключ в заголовок → provision-agency отдавал 401.
    create: (mark: string) => freeSlug(db, order, async (login: string) => {     // адрес могли занять, пока человек платил
      const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      return await agencyIdFrom(await fetch(`${Deno.env.get("SUPABASE_URL")!}/functions/v1/provision-agency`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SRK}`, "apikey": SRK },
        body: JSON.stringify({
          email: mail(), password: tmp, login,
          agency: {
            name: order.ag_name, slug: login, plan: order.tariff_key,
            accent: "#37E6C8", logo_url: "", owner_name: order.owner_name, vertical: mark,
          },
        }),
      }));
    }),
    setup: async (id: string, resumed: boolean) => {
      // Прошлая попытка создала кабинет, но не дошла до конца — у него другой пароль, ставим новый.
      if (resumed) {
        const { data: pf } = await db.from("profiles").select("id").eq("agency_id", id).eq("role", "agency_owner").limit(1).maybeSingle();
        if (!pf?.id) throw new Error("у кабинета нет владельца");
        const { error } = await db.auth.admin.updateUserById(pf.id, { password: tmp });
        if (error) throw new Error(error.message);
      }
      // Для новосозданного агентства order.tg_chat_id ЯВЛЯЕТСЯ владельцем
      // (это его /start → анкета → оплата). Здесь безопасно привязать tg_owner_chat.
      const oc = order.currency === "USD" ? countryOf(order.country || "XX") : "UZ";
      const { error } = await db.from("agencies").update({
        status: "active", paid_until: paidUntil, tg_owner_chat: order.tg_chat_id, vertical: null,
        access_login: mail(), access_pass: tmp,          // готовые доступы — показываем в чате и в приложении
        billing_country: oc, billing_currency: currencyOf(oc),   // продления — в той же валюте
      }).eq("id", id);
      if (error) throw new Error(error.message);
    },
  });
  if (out.state === "error") {
    await toAdmin(failKey(order.id), `<b>Кабинет не создан</b>\nАгентство <code>${escH(order.ag_slug)}</code>\n\nОшибка: ${escH(out.error)}`, { order: order.id, markup: { inline_keyboard: buttonsOf(order.id) } });
    if (out.started) await say(Number(order.tg_chat_id), "<b>Оплата принята, кабинет ещё не создан</b>\nСоздание сорвалось на нашей стороне, оплата зафиксирована.\n\nПодождите — доступы придут в этот чат.", { key: "wait:" + order.id, order: order.id });
  }
  if (out.state !== "ok") return out;                                // уже выдан или выдаётся — второй раз клиенту не пишем

  const S = await settings();
  const host = String(S.pay_host ?? "https://detroyd.com");

  await say(Number(order.tg_chat_id),
    `<b>Кабинет «${escH(order.ag_name)}» создан</b>\n` +
    `Данные для входа — нажмите на значение, чтобы скопировать` + HR +
    credsBlock(host, mail(), tmp) + `\n` +
    (order.ag_slug === asked ? "" : `Адрес <code>${escH(asked)}</code> заняли раньше, ваш — <code>${escH(order.ag_slug)}</code>\n`) +
    `Оплачено до — <b>${paidUntil}</b>` + HR +
    `Откройте доступы в любой момент — команда /dostup или кнопка ниже.`,
    { key: "done:" + order.id, order: order.id, markup: kbApp([[{ text: "Мои доступы", callback_data: "acc:me" }]]).reply_markup },
  );
  await setSess(Number(order.tg_chat_id), null, {}, null).catch(() => {});
  return { state: "ok" };
}

const NOT_CONFIRMED = "<b>Платёж не подтверждён</b>\nОплата по заказу не найдена, доступ не выдан.\n\nПроверьте сумму, пришлите чек ещё раз или напишите в поддержку.";
/** Отказ: клиенту пишем, только если отказ действительно состоялся. */
async function reject(order: Record<string, any>, reason = "manual"): Promise<string> {
  const why = REASONS[reason as keyof typeof REASONS];            // причина с кнопки: в заказ — коротко, клиенту — что исправить
  const st = await rejectOnce(db, order.id, why ? why.db : reason);
  if (st === "ok") await say(Number(order.tg_chat_id), rejectText(order, reason) || NOT_CONFIRMED, { order: order.id });
  return st;
}

// ═══════════════════════════════════════════════════════════════════════════
// МОИ ДОСТУПЫ: логины и пароли всех агентств владельца, всегда под рукой
// ═══════════════════════════════════════════════════════════════════════════
async function showAccess(chat: number, lost = false) {
  // ⚠ Security: пароли выдаём ТОЛЬКО реальному владельцу — тому, у кого в profiles
  //   role='agency_owner' И привязан tg_user_id=chat (через /start EMP-XXXX).
  //   Legacy fallback: если у агентства уже привязан tg_owner_chat=chat И
  //   в profiles нет соответствующего owner-профиля, всё равно показываем
  //   (для обратной совместимости с ранее привязанными кабинетами).
  const { data: ownerProfs } = await db.from("profiles")
    .select("agency_id")
    .eq("role", "agency_owner")
    .eq("tg_user_id", String(chat))
    .is("archived_at", null);
  const ownedIds = (ownerProfs || []).map((p: any) => p.agency_id).filter(Boolean);
  const { data: legacyByChat } = await db.from("agencies")
    .select("id").eq("tg_owner_chat", chat);
  const legacyIds = (legacyByChat || []).map((a: any) => a.id).filter(Boolean);
  const allowedIds = Array.from(new Set([...ownedIds, ...legacyIds]));
  if (!allowedIds.length) {
    await send(chat, "<b>Агентств пока нет</b>\nЛогин и пароль появятся здесь после оформления подписки.\n\nОформите подписку — /new. Если агентство уже есть, привяжите Telegram кодом EMP-XXXX из кабинета.", kbApp());
    return;
  }
  const { data: ags } = await db.from("agencies")
    .select("id,name,slug,access_login,access_pass")
    .in("id", allowedIds)
    .order("created_at", { ascending: false });
  if (!ags?.length) {
    await send(chat, "<b>Агентств пока нет</b>\nЛогин и пароль появятся здесь после оформления подписки.\n\nОформите подписку — /new.", kbApp());
    return;
  }
  const S = await settings();
  const host = String(S.pay_host ?? "https://detroyd.com");
  let msg = `<b>Ваши доступы</b>\n<i>Нажмите на значение — оно скопируется.</i>`;
  const rows: { text: string; callback_data: string }[][] = [];
  for (const a of ags) {
    const login = a.access_login || `${a.slug}@${a.slug}.triada.app`;
    msg += HR + `<b>${a.name}</b>\nКабинет — <code>${host}</code>\nЛогин — <code>${shortLogin(login)}</code>\n` +
      (a.access_pass ? `Пароль — <code>${a.access_pass}</code>` : `Пароль — <i>не сохранён</i>, нажмите «Новый пароль» ниже`);
    if (!a.access_pass || lost) rows.push([{ text: `Новый пароль · ${a.name}`.slice(0, 60), callback_data: `${a.access_pass ? "rpa" : "rp"}:${a.slug}` }]);   // пароль есть — сначала переспросим
  }
  await send(chat, msg, kbApp(rows));
}

// «Забыли пароль?» на экране входа. Владельцу — его доступы (пароль всегда последний: смену в кабинете сюда передаёт change-password),
// сотруднику и клиенту агентства — кто задаёт им пароль, незнакомому — что кабинета нет, и регистрация.
async function lostAccess(chat: number) {
  const id = String(chat);
  const [p, a, l] = await Promise.all([
    db.from("profiles").select("role,agencies(name)").eq("tg_user_id", id).is("archived_at", null).limit(5),
    db.from("agencies").select("id").eq("tg_owner_chat", chat).limit(1),
    db.from("_tg_logins").select("profiles(role,archived_at,agencies(name))").eq("tg_user_id", id).limit(1),
  ]);
  const st = lostState(p, a, l);
  if (st.kind === "owner") return void await showAccess(chat, true);
  await send(chat, lostText(st), kb(lostRows(st)));
}

// Сброс пароля агентства: генерируем новый, ставим напрямую (admin) и сохраняем.
// ⚠ Security: доступ к сбросу — только реальному владельцу через profile-check.
async function resetAccess(chat: number, slug: string): Promise<boolean> {
  // 1. Отправитель должен быть привязанным agency_owner
  const { data: ownerProf } = await db.from("profiles")
    .select("id,agency_id")
    .eq("role", "agency_owner")
    .eq("tg_user_id", String(chat))
    .is("archived_at", null)
    .maybeSingle();
  // 2. Legacy fallback — если tg_owner_chat уже привязан (обратная совместимость)
  const { data: a } = await db.from("agencies").select("id,name,slug,access_login,tg_owner_chat")
    .eq("slug", slug).maybeSingle();
  if (!a) return false;
  const isVerifiedOwner = !!(ownerProf && ownerProf.agency_id === a.id);
  const isLegacyOwner = a.tg_owner_chat && Number(a.tg_owner_chat) === Number(chat);
  if (!isVerifiedOwner && !isLegacyOwner) return false;
  const { data: owner } = await db.from("profiles").select("id")
    .eq("agency_id", a.id).eq("role", "agency_owner").limit(1).maybeSingle();
  if (!owner?.id) return false;
  const np = genPass();
  const { error } = await db.auth.admin.updateUserById(owner.id, { password: np });
  if (error) return false;
  const login = a.access_login || `${a.slug}@${a.slug}.triada.app`;
  await db.from("agencies").update({ access_login: login, access_pass: np }).eq("id", a.id);
  const S = await settings();
  const host = String(S.pay_host ?? "https://detroyd.com");
  await send(chat, `<b>Пароль обновлён</b>\n` + `Агентство «${a.name}»` + HR + credsBlock(host, login, np) +
    HR + `Откройте доступы в любой момент — /dostup.`, kbApp());
  return true;
}

// ═══════════════════════════════════════════════════════════════════════════
// НАПОМИНАНИЯ О ПРОДЛЕНИИ (дёргать раз в сутки, pg_cron делает это сам)
// Дедуп: не отправляем один и тот же порог (D-7/D-3/D-1/D0/G1..G3) дважды
// для одного цикла (agency_id + paid_until + threshold) — уникальный индекс
// payment_reminders_dedup обеспечивает атомарность.
// ═══════════════════════════════════════════════════════════════════════════
function _pl(n: number, one: string, few: string, many: string): string {
  const m10 = Math.abs(n) % 10, m100 = Math.abs(n) % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}
function _sweepMsg(r: Record<string, any>): string | null {
  const d = Number(r.days);
  if (r.kind === "soon") {
    if (d === 7) return `<b>Подписка заканчивается через ${d} ${_pl(d,"день","дня","дней")}</b>\nПродление доступно в приложении и в этом чате.\n\nПродлите подписку — /start.`;
    if (d === 3) return `<b>Подписка заканчивается через ${d} дня</b>\nПосле окончания кабинет перейдёт в режим чтения.\n\nПродлите подписку — /start.`;
    if (d === 1) return `<b>Подписка заканчивается завтра</b>\nПосле окончания — три дня grace-периода, затем режим чтения.\n\nПродлите подписку — /start.`;
    return `<b>Подписка заканчивается через ${d} ${_pl(d,"день","дня","дней")}</b>\n\nПродлите подписку — /start.`;
  }
  if (r.kind === "today") {
    return `<b>Подписка заканчивается сегодня</b>\nПосле окончания — три дня grace-периода, затем кабинет перейдёт в режим чтения.\n\nПродлите подписку — /start.`;
  }
  if (r.kind === "grace") {
    const abs = Math.abs(d);
    return `<b>Подписка истекла ${abs} ${_pl(abs,"день","дня","дней")} назад</b>\nКабинет работает в режиме ограниченного доступа, grace-период ${abs} из 3.\n\nПродлите подписку — доступ вернётся сразу после подтверждения оплаты: /start.`;
  }
  return null;
}
async function sweep() {
  const { data, error } = await db.rpc("subscription_sweep", { p_grace: 3 });
  if (error) { console.error("sweep rpc", error); return { total: 0, sent: 0, skipped: 0, error: String(error.message ?? error) }; }
  let sent = 0, skipped = 0;
  for (const r of (data ?? []) as Record<string, any>[]) {
    if (!r.chat_id || !r.threshold || !r.paid_until || !r.agency_id) continue;
    // Дедуп: пытаемся застолбить (agency,paid_until,threshold).
    // ignoreDuplicates:true → при конфликте возвращает []; успех → возвращает [row].
    const { data: ins, error: insErr } = await db
      .from("payment_reminders")
      .upsert(
        { agency_id: r.agency_id, paid_until: r.paid_until, threshold: r.threshold, sent_at: new Date().toISOString() },
        { onConflict: "agency_id,paid_until,threshold", ignoreDuplicates: true },
      )
      .select();
    if (insErr) { console.error("dedup upsert", r.agency_id, r.threshold, insErr); continue; }
    if (!ins?.length) { skipped++; continue; }

    const msg = _sweepMsg(r);
    if (!msg) continue;
    try {
      const got = await send(Number(r.chat_id), msg, kbApp());
      if (!got.ok && Number(got.error_code) !== 403) throw new Error(String(got.description || got.error));
      sent++;
    } catch (e) {
      console.error("sweep send", r.agency_id, r.threshold, e);
      // откатим бронь чтобы завтра можно было ретрайнуть
      try { await db.from("payment_reminders").delete().eq("agency_id", r.agency_id).eq("paid_until", r.paid_until).eq("threshold", r.threshold); } catch (_) {}
    }
  }
  return { total: (data ?? []).length, sent, skipped };
}

// ═══════════════════════════════════════════════════════════════════════════
// ROUTER
// ═══════════════════════════════════════════════════════════════════════════
const JSON_H = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*",
                 "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };

// Расписание базы: секрет «fn:tg-pay» в Vault, сверяет сама база (fn_secret_ok) — в коде его нет.
async function cronKey(req: Request): Promise<boolean> {
  const k = req.headers.get("x-fn-secret"); if (!k) return false;
  const { data } = await db.rpc("fn_secret_ok", { p_name: "tg-pay", p_value: k });
  return data === true;
}

// Кто просит подтвердить заказ: bank-hook (service_role) или суперадмин из кабинета (его JWT).
async function whoIs(req: Request): Promise<"service" | "superadmin" | null> {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const tok = auth.slice(7);
  if (tok === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return "service";
  const { data } = await db.auth.getUser(tok);
  if (!data?.user) return null;
  const { data: p } = await db.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  return p?.role === "superadmin" ? "superadmin" : null;
}

/** Обработать сообщение. tries: 0 — без очереди, 1 — первый раз, дальше — повторы после сбоя. */
async function run(u: Record<string, any>, tries: number) {
  try { await handle(u, { id: u.update_id, tries: Math.max(1, tries) }); if (tries) await Q.end(u.update_id); }
  catch (e) { console.error("tg-pay", e); if (tries) await Q.end(u.update_id, e); }
}

/** Сообщение Telegram → сценарий. Ошибка уходит наружу: run() возьмёт сообщение ещё раз. */
async function handle(u: Record<string, any>, job: { id?: number; tries: number }) {
  // нажатия кнопок
  if (u.callback_query) {
    const cq   = u.callback_query;
    const chat = cq.message?.chat?.id;
    const [act, arg] = String(cq.data ?? "").split(":");

    if (act === "tariff") { await pickTariff(chat, arg); await answerCb(cq.id); }

    if (act === "per") {                                         // выбрали срок: per:<тариф>:<1|3>:<страна>
      const [, , m, cc] = String(cq.data ?? "").split(":");
      await answerCb(cq.id, monthsOf(m) === 3 ? "3 месяца" : "1 месяц");
      await pickTariff(chat, arg, cc ? countryOf(cc) : undefined, monthsOf(m));
      return;
    }

    if (act === "cc") {                                          // выбрали страну оплаты: cc:<страна>[:<тариф>[:<срок>]]
      const [, , third = "", fourth = ""] = String(cq.data ?? "").split(":");
      const cc = countryOf(arg);
      await answerCb(cq.id, COUNTRIES[cc].name);
      if (third) await pickTariff(chat, third, cc, fourth ? monthsOf(fourth) : undefined); else await showTariffs(chat, undefined, cc);
      return;
    }

    if (act === "reg") { await answerCb(cq.id); await showTariffs(Number(chat)); return; }

    if (act === "lost") { await answerCb(cq.id); await lostAccess(Number(chat)); return; }

    if (act === "acc") { await showAccess(Number(chat)); await answerCb(cq.id); return; }

    if (act === "rpa") {                                          // случайное нажатие не должно менять рабочий пароль
      await answerCb(cq.id);
      await send(Number(chat), "<b>Задать новый пароль?</b>\nНынешний перестанет работать.", kb([[{ text: "Да, новый пароль", callback_data: `rp:${arg}` }]]));
      return;
    }

    if (act === "rp") {
      const okr = await resetAccess(Number(chat), String(arg));
      await answerCb(cq.id, okr ? "Пароль обновлён" : "Не удалось");
      if (!okr) await send(Number(chat), "<b>Пароль не изменён</b>\n\nПовторите позже или напишите в поддержку.");
      return;
    }

    if (["ok", "okk", "no", "nor", "nob"].includes(act)) {       // только админ
      const S = await settings();
      if (Number(S.pay_admin_chat ?? 0) !== chat) { await answerCb(cq.id, "Нет прав"); return; }

      const order = await must(() => db.from("orders").select("*").eq("id", arg).maybeSingle()) as Record<string, any> | null;
      if (!order) { await answerCb(cq.id, "Заказ не найден"); return; }

      const yes = act === "ok" || act === "okk", msgId = cq.message?.message_id;
      const open = order.status !== "provisioned" && !order.confirmed_at && order.status !== "rejected";   // решённому заказу вопросы не нужны
      if (act === "nob") { await answerCb(cq.id); if (open) await swapButtons(chat, msgId, buttonsOf(order.id), "Решение по заказу <code>" + escH(order.ag_slug) + "</code>:"); return; }
      if (act === "no" && open) { await answerCb(cq.id, "Почему отклоняем? Клиент увидит причину"); await swapButtons(chat, msgId, reasonButtons(order.id), "<b>Почему отклоняем?</b>\n<code>" + escH(order.ag_slug) + "</code>"); return; }
      if (act === "ok" && !order.confirmed_at && order.status !== "provisioned") {   // чек не сошёлся — переспрашиваем, чтобы не открыть кабинет случайным нажатием
        const rows = await must(() => db.from("payment_receipts").select("checks,verdict,created_at").eq("order_id", order.id).neq("verdict", "retry").order("created_at", { ascending: false }).limit(1)) as any[];   // база не ответила — не подтверждаем молча
        const risk = riskOf((rows ?? [])[0]);
        if (risk) { await answerCb(cq.id, risk.slice(0, 190), true); await swapButtons(chat, msgId, sureButtons(order.id), "<b>" + escH(risk) + "</b>\n<code>" + escH(order.ag_slug) + "</code>"); return; }
      }
      const code = act === "nor" ? String(cq.data ?? "").split(":")[2] ?? "" : "";
      const out: Outcome = yes ? await provision(order, "manual") : { state: await reject(order, REASONS[code as keyof typeof REASONS] ? code : "manual") };
      const said = STATE_RU[out.state as keyof typeof STATE_RU];
      await answerCb(cq.id, out.state === "ok" ? (yes ? "Подтверждено" : "Отклонено") : said ?? "Не получилось");
      // заявка решена — кнопки под ней убираем, чтобы старое сообщение не нажали снова
      if (isFinal(out.state) && cq.message?.message_id) await toAdmin("res:" + cq.id + ":btn", "", { edit: cq.message.message_id, markup: { inline_keyboard: [] } });
      const tellBoss = (text: string) => toAdmin("res:" + cq.id, text);
      if (out.state === "ok") {
        await tellBoss(yes
          ? `<b>Заказ подтверждён</b>\n<code>${escH(order.ag_slug)}</code> — ${order.renew_agency_id ? "подписка продлена" : "кабинет создан, доступы отправлены клиенту"}`
          : `<b>Заказ отклонён</b>\n<code>${escH(order.ag_slug)}</code>` + (REASONS[code as keyof typeof REASONS] ? `\nПричина: ${REASONS[code as keyof typeof REASONS].db}. Клиент её увидел.` : ""));
      } else if (said) {
        await tellBoss(`<b>${escH(said)}</b>\n<code>${escH(order.ag_slug)}</code>`);
      } else {
        await tellBoss(yes
          ? `<b>Выдача не прошла</b>\n<code>${escH(order.ag_slug)}</code> — ${order.renew_agency_id ? "срок не изменён" : "кабинет не выдан"}.\n\nПроверьте и нажмите «Подтвердить» ещё раз: заказ не помечен выполненным.`
          : `<b>Отказ не записан</b>\n<code>${escH(order.ag_slug)}</code>\n\nНажмите ещё раз.`);
      }
    }
    return;
  }

  const msg  = u.message;
  if (!msg) return;
  const chat = msg.chat.id as number;

  if (msg.photo?.length) {                                      // скрин чека
    const best = msg.photo[msg.photo.length - 1];               // максимальное разрешение
    await onPhoto(chat, best.file_id, String(best.file_unique_id ?? ""), "photo", job);
    return;
  }

  if (msg.document && /^(image\/|application\/pdf)/i.test(String(msg.document.mime_type ?? ""))) {   // чек файлом: картинка или PDF из банка
    await onPhoto(chat, msg.document.file_id, String(msg.document.file_unique_id ?? ""), /^image\//i.test(msg.document.mime_type) ? "image" : "file", job);
    return;
  }

  if (msg.contact) {                                            // поделился контактом — авто имя+телефон
    await onContact(chat, msg.contact);
    return;
  }

  const text = String(msg.text ?? "").trim();

  // /start <10-char-code> — pay_intent из кабинета (agency_owner нажал «Оплатить в боте»)
  const payMatch = text.match(/^\/start\s+([a-z0-9]{10})$/i);
  if (payMatch) {
    const handled = await tryHandlePayIntent(chat, msg.from?.id, payMatch[1]);
    if (handled) return;
    // intent не найден / истёк / чужой — покажем обычный start вместо тишины
    await start(chat);
    return;
  }

  if (text === "/start " + LOST) { await lostAccess(chat); return; }   // кнопка «Забыли пароль?» на экране входа

  // /start t_<tariff_key> — deep-link из публичной витрины detroyd.com (кнопка «Открыть агентство»).
  // Незалогиненный пользователь выбрал тариф на сайте → бот сразу открывает форму регистрации
  // с pre-selected тарифом. Безопасность: реального provision не будет без оплаты — здесь только UX preselect.
  const regMatch = parseStartArg(text.match(/^\/start\s+(\S+)$/i)?.[1] ?? "");   // t_<тариф>[-<страна>][-m3]
  if (regMatch) {
    const tariffKey = regMatch.key;
    const regCountry = regMatch.country;                     // страна, выбранная на сайте
    const regMonths = regMatch.months;                       // срок, выбранный на сайте (месяц или квартал)

    // ★ Существующий владелец агентства (или связанный сотрудник) ошибочно нажал
    //   «Открыть агентство» на сайте? Не начинаем новый flow — показываем
    //   обычный /start (welcome со списком его агентств и кнопкой «Продлить»).
    const fromId = msg.from?.id;
    if (fromId) {
      const { data: existingProf } = await db.from("profiles")
        .select("role,agency_id")
        .eq("tg_user_id", String(fromId))
        .is("archived_at", null)
        .maybeSingle();
      if (existingProf?.role === "agency_owner" && existingProf.agency_id) {
        await send(chat, "<b>Кабинет уже есть</b>\nНовое агентство по этой ссылке не оформляется.\n\nОткройте приложение и выберите «Изменить тариф», чтобы сменить тариф.");
        await start(chat);
        return;
      }
    }

    // Проверим что такой тариф существует, платный и не legacy — иначе безопасный fallback
    const { data: t } = await db.from("tariffs").select("*").eq("key", tariffKey).lt("sort", 99).maybeSingle();
    if (t && typeof t.price === "number" && t.price > 0) {
      await pickTariff(chat, tariffKey, regCountry, regMonths);
    } else {
      await start(chat);   // тарифа нет / demo / enterprise → обычный welcome с полным списком
    }
    return;
  }

  if (text === "/start")  { await start(chat); return; }
  if (text === "/new")    { await showTariffs(chat); return; }
  if (text === "/dostup" || text === "/dostupy" || text === "/keys") { await showAccess(chat); return; }
  if (text === "/status") {
    const { data: o } = await db.from("orders").select("*").eq("tg_chat_id", chat)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    await send(chat, o
      ? `<b>Последний заказ</b>` + HR + `Статус — <b>${o.status}</b>\nСумма — ` + (o.currency === "USD" ? `<code>${fmtMoney(o.amount, "USD")}</code>` : `<code>${money(Number(o.amount))}</code> сум`) + HR + `Откройте приложение, чтобы увидеть детали.`
      : `<b>Заказов пока нет</b>\n\nОткройте приложение, чтобы оформить подписку.`,
      kbApp());
    return;
  }
  if (text) await step(chat, text);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: JSON_H });
  try { const _s = await settings(); if (_s.mini_app_url) WEBAPP_URL = String(_s.mini_app_url); } catch (_e) { /* fallback остаётся */ }

  const url = new URL(req.url);

  // ежедневная задача (pg_cron дёргает /functions/v1/tg-pay?task=sweep)
  if (url.searchParams.get("task") === "sweep") {
    if ((await whoIs(req)) !== "service") return new Response(JSON.stringify({ ok: false, error: "forbidden" }), { status: 403, headers: JSON_H });
    const s = await sweep();
    return new Response(JSON.stringify({ ok: true, ...s }), { headers: JSON_H });
  }

  // раз в минуту, и только если есть работа: сорвавшееся — заново, неотправленное — дослать
  if (url.searchParams.get("task") === "drain") {
    if ((await whoIs(req)) !== "service" && !(await cronKey(req))) return new Response(JSON.stringify({ ok: false, error: "forbidden" }), { status: 403, headers: JSON_H });
    await later(async () => {
      const till = Date.now() + WORK_MS;
      const L: Record<string, any>[] = await Q.due();                // сначала это: чек, который отдали человеку, сам ставит сообщения в очередь, и рассылка должна их застать
      const [again] = await Promise.all([Promise.all(L.map((x) => run(x.body, Number(x.tries)))), Q.drain(till)]);
      if (again.length) await Q.drain(till);
    });
    return new Response(JSON.stringify({ ok: true }), { headers: JSON_H });
  }

  let u: Record<string, any>;
  try { u = await req.json(); } catch { return new Response("ok"); }

  // ── Подтверждение / отклонение заказа.
  //    Одна точка выдачи на всю систему: сюда приходит и bank-hook, и генеральный кабинет.
  //    Telegram такого поля никогда не пришлёт, так что ветка безопасна.
  if (u.task === "confirm" || u.task === "reject") {
    const who = await whoIs(req);
    if (!who) return new Response(JSON.stringify({ ok: false, error: "forbidden" }), { status: 403, headers: JSON_H });

    const o = await must(() => db.from("orders").select("*").eq("id", u.order_id).maybeSingle()) as Record<string, any> | null;
    if (!o) return new Response(JSON.stringify({ ok: false, error: "заказ не найден" }), { status: 404, headers: JSON_H });

    // Отвечаем то, что вышло на самом деле: «готово» — только если заказ проведён (или отклонён) в базе.
    const out: Outcome = u.task === "confirm" ? await provision(o, u.by ?? (who === "service" ? "bank" : "manual")) : { state: await reject(o, String(u.reason ?? "manual")) };
    await later(() => Q.drain(Date.now() + WORK_MS));                 // ответ клиенту — сразу, а не через минуту
    const good = out.state === "ok" || out.state === (u.task === "confirm" ? "done" : "already");
    return new Response(JSON.stringify(good ? { ok: true, state: out.state } : { ok: false, state: out.state, error: STATE_RU[out.state as keyof typeof STATE_RU] ?? out.error ?? "не получилось, попробуйте ещё раз" }), { headers: JSON_H });
  }

  // ── дальше только Telegram webhook
  // Без секрета вебхука закрыто: иначе любой мог бы прислать «нажатие» кнопки «Подтвердить» от имени админа.
  if (!HOOK_SECRET || req.headers.get("x-telegram-bot-api-secret-token") !== HOOK_SECRET) {
    return new Response("forbidden", { status: 403 });
  }

  // ⬤ РАЗВИЛКА: наше — обрабатываем, чужое — отдаём старой функции нетронутым.
  //   Привязка сотрудников (/start CODE), группы проектов (?startgroup), любые
  //   другие сценарии бота продолжают работать как работали.
  if (!(await isOurs(u))) {
    await forward(u);
    return new Response("ok");
  }

  // Одно и то же сообщение Telegram присылает снова, если не дождался ответа. Отмечаем его в базе до работы: повтор не создаст второй счёт
  // и не прочитает чек дважды. База молчит — отвечаем отказом, и Telegram пришлёт сообщение позже сам.
  let job: string | null = null;
  if (u.update_id) {
    try { job = await Q.begin(u); } catch (e) { console.error("tg-pay", e); return new Response("later", { status: 503 }); }
    if (job === "dup") return new Response("ok");
  }
  const till = Date.now() + WORK_MS, work = () => run(u, job ? 1 : 0);
  // Чек распознаётся до минуты — отвечаем Telegram сразу, работаем после. Сорвётся — сообщение лежит в базе, возьмём снова.
  const slow = !!(u.message?.photo?.length || u.message?.document);
  if (slow && job) { await later(async () => { await work(); await Q.drain(till); }); return new Response("ok"); }
  await work();
  await later(() => Q.drain(till));
  return new Response("ok");
});
