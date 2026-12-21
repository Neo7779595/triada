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
import { insertOrderUnique as insertOrderUniqueDb } from "./orders.mjs";
import { monthsOf, periodText, priceForText, priceOnlyText, parseStartArg, paidUntilFor } from "./money.mjs";
import { COUNTRIES, countryOf, currencyOf, fmtMoney, approxLocal, tariffPrice, payCard, usdEnabled,
  payLines, receiptPrompt, amountCheck, receiptAmountText } from "./money.mjs";
const VISION_MODEL = Deno.env.get("VISION_MODEL") || "claude-sonnet-5";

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
const RECEIPT_MAX_AGE_H = 48;                   // чек старше — подозрителен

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
  if (cq) return /^(tariff|per|cc|ok|no|acc|rp):/.test(String(cq.data ?? ""));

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
    if (!isPayIntent && !isRegDeepLink && LEGACY_URL) return false;
  }

  return true;
}

// ───────────────────────── Telegram helpers ─────────────────────────
const api = (m: string, body: unknown) =>
  fetch(`${TG}/${m}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(r => r.json());

const send = (chat_id: number, text: string, extra: Record<string, unknown> = {}) =>
  api("sendMessage", { chat_id, text, parse_mode: "HTML", ...extra });

const kb = (rows: { text: string; callback_data: string }[][]) => ({ reply_markup: { inline_keyboard: rows } });

// Кнопка-строка, открывающая мини-апп (web_app). Ставим первой — это «вау»-вход.
const webAppRow = () => [{ text: "Открыть приложение", web_app: { url: WEBAPP_URL } }];
// Разметка: сверху web_app, ниже — обычные inline-кнопки (текстовый путь остаётся рабочим).
const kbApp = (rows: any[][] = []) => ({ reply_markup: { inline_keyboard: [webAppRow(), ...rows] } });
// Меню-кнопка чата → мини-апп (у каждого, кто открыл бота). Fire-and-forget, ошибки не ломают поток.
const setMenu = (chat_id: number) =>
  api("setChatMenuButton", { chat_id, menu_button: { type: "web_app", text: "Приложение", web_app: { url: WEBAPP_URL } } })
    .catch(() => {});
// Меню команд бота (список «/») — единый вид с описаниями. Idempotent.
const setCommands = () =>
  api("setMyCommands", { commands: [
    { command: "start",  description: "Приложение и подписка" },
    { command: "new",    description: "Новое агентство" },
    { command: "dostup", description: "Логины и пароли" },
    { command: "status", description: "Статус заказа" },
  ] }).catch(() => {});

const answerCb = (id: string, text = "") => api("answerCallbackQuery", { callback_query_id: id, text });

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
  return `Кабинет — <code>${host}</code>\nЛогин — <code>${login}</code>\nПароль — <code>${pass}</code>`;
}
// ⚠ Срок подписки НЕ считается здесь. Единственный источник правды —
//   RPC public.billing_apply_payment (см. renewProvision): продление того же
//   тарифа продлевает срок, переход на другой тариф обнуляет остаток старого.
//   Локальная арифметика по paid_until запрещена — она уже один раз разъехалась
//   между ботом и мини-аппом.

// ───────────────────────── Настройки платформы ─────────────────────────
// Реквизиты и админ-чат НЕ хардкодятся — задаются в генеральном кабинете.
async function settings() {
  const { data } = await db.from("platform_settings").select("data").eq("id", 1).maybeSingle();
  return (data?.data ?? {}) as Record<string, string | number>;
}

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
  const { data } = await db.from("tg_sessions").select("*").eq("chat_id", chat_id).maybeSingle();
  return data ?? { chat_id, step: null, data: {}, order_id: null };
}
const setSess = (chat_id: number, step: string | null, data: Record<string, unknown>, order_id: string | null = null) =>
  db.from("tg_sessions").upsert({ chat_id, step, data, order_id, updated_at: new Date().toISOString() });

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
    await makeOrder(chat_id, d, contact.user_id ? { id: contact.user_id } : undefined);
  } else {
    await send(chat_id, "Наберите /start, чтобы оформить подписку.", rmKb);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// ЗАКАЗ: уникальная сумма — ядро идентификации платежа
// ═══════════════════════════════════════════════════════════════════════════
async function makeOrder(chat_id: number, d: Record<string, string | number>, tg?: { id: number; username?: string }) {
  const base = Number(d.base_amount);
  const ccy = d.currency === "USD" ? "USD" : "UZS";

  // БД выдаёт сумму с уникальным хвостом: base + tail. Хвост случайный: 1..999 сум или 1..99 центов
  const { order, error } = await insertOrderUnique({
    tg_chat_id: chat_id,
    tg_user_id: tg?.id ?? null,
    tg_username: tg?.username ?? null,
    tariff_key: d.tariff_key, tariff_name: d.tariff_name,
    ag_name: d.ag_name, ag_slug: d.ag_slug,
    owner_name: d.owner_name, owner_phone: d.owner_phone, months: monthsOf(d.months),
    status: "pending", country: ccy === "USD" ? countryOf(String(d.country || "XX")) : "UZ",
    expires_at: new Date(Date.now() + ORDER_TTL * 60000).toISOString(),
  }, base, ccy);

  if (error || !order) {
    await send(chat_id, "<b>Заказ не создан</b>\n\nПовторите через минуту — /start.");
    return;
  }

  await setSess(chat_id, "wait_pay", d, order.id);

  const S = await settings();

  await send(chat_id,
    `<b>Счёт на оплату</b>\n` +
    `Агентство «${escH(d.ag_name)}» (<code>${escH(d.ag_slug)}</code>)` + HR +
    `Тариф — <b>${escH(d.tariff_name)}</b> · ${periodText(d.months)}` + (monthsOf(d.months) === 3 ? " (доступ на 90 дней)" : "") + `\n` +
    payLines(order, S, ccy === "USD" ? await getFx() : {}, escH) + HR +
    `Переведите сумму точно до последней цифры и пришлите фото чека сюда — счёт действует ${ORDER_TTL} мин.`,
    kbApp(),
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
  const { order, error: orderErr } = await insertOrderUnique({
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

  await send(chat_id,
    `<b>${kindRu}</b>\n` +
    `Агентство «${escH(ag.name)}» (<code>${escH(ag.slug)}</code>)` + arrow + HR +
    `Тариф — <b>${escH(t.name)}</b>\n` +
    `Период — <b>${months} мес</b>` + (months === 3 ? " (третий месяц — в подарок)" : "") + `\n` +
    payLines(order, S, ccy === "USD" ? await getFx() : {}, escH) + HR +
    `Переведите сумму точно до последней цифры и пришлите фото чека сюда — счёт действует ${ORDER_TTL} мин.`,
    kbApp());
  return true;
}

// ═══════════════════════════════════════════════════════════════════════════
// ЧЕК: Vision распознаёт → три проверки → авто или модерация
// ═══════════════════════════════════════════════════════════════════════════
async function onPhoto(chat_id: number, fileId: string) {
  const s = await getSess(chat_id);
  if (!s.order_id) return void send(chat_id, "<b>Активного заказа нет</b>\n\nОформите заказ — /start.");

  const { data: order } = await db.from("orders").select("*").eq("id", s.order_id).maybeSingle();
  if (!order) return void send(chat_id, "<b>Заказ не найден</b>\n\nНаберите /start, чтобы оформить заново.");
  if (order.status === "provisioned") return void send(chat_id, "<b>Заказ уже оплачен</b>\n\nПосмотрите детали — /status.");
  if (new Date(order.expires_at) < new Date() && order.status === "pending") {
    return void send(chat_id, "<b>Счёт истёк</b>\nСумма освобождена, оплата по нему не пройдёт.\n\nНаберите /start, чтобы выставить новый.");
  }

  await send(chat_id, "Проверяю чек…");

  // 1. скачиваем файл из Telegram
  const f = await fetch(`${TG}/getFile?file_id=${fileId}`).then(r => r.json());
  const path = f?.result?.file_path;
  if (!path) return void send(chat_id, "<b>Изображение не читается</b>\n\nПришлите чек ещё раз — фото или файлом.");
  const bin = await fetch(`https://api.telegram.org/file/bot${BOT}/${path}`).then(r => r.arrayBuffer());
  const b64 = toB64(new Uint8Array(bin));

  // 2. Vision вытаскивает поля чека — в валюте заказа
  const ccy = order.currency === "USD" ? "USD" : "UZS";
  const vision = await readReceipt(b64, ccy);

  // 3. ПРОВЕРКИ — сумы как раньше (до сума); доллары: в чеке $ — до цента, местная валюта — по курсу ЦБ ±3%
  const S = await settings();
  const fx = ccy === "USD" ? await getFx() : {};
  const am = amountCheck(order, vision, fx);
  const wantLast4 = String((payCard(S, ccy) || { card: "" }).card).replace(/\D/g, "").slice(-4);

  const checks = {
    amount:  am.ok && am.how === "exact",
    receipt: !!vision.receipt_no,
    card:    !wantLast4 || !vision.card_last4 || vision.card_last4 === wantLast4,
    fresh:   !vision.paid_at || (Date.now() - new Date(vision.paid_at).getTime()) < RECEIPT_MAX_AGE_H * 3600e3,
    after:   !vision.paid_at || new Date(vision.paid_at) >= new Date(new Date(order.created_at).getTime() - 3600e3),
  };

  // антидубль: этот чек уже проводили?
  let dup = false;
  if (vision.receipt_no) {
    const { data: seen } = await db.from("payment_receipts")
      .select("id").eq("receipt_no", vision.receipt_no).maybeSingle();
    dup = !!seen;
  }

  const allOk = checks.amount && checks.receipt && checks.card && checks.fresh && checks.after && !dup;
  const verdict = dup ? "rejected" : allOk ? "auto_ok" : "needs_review";

  await db.from("payment_receipts").insert({
    order_id: order.id,
    receipt_no: vision.receipt_no ?? null,
    amount: vision.amount ?? null,
    currency: vision.currency ?? null,
    paid_at: vision.paid_at ?? null,
    card_last4: vision.card_last4 ?? null,
    provider: vision.provider ?? null,
    tg_file_id: fileId,
    raw: vision, checks: { ...checks, duplicate: dup, amount_how: am.how, amount_usd: am.usd ?? null }, verdict,
  });

  if (dup) {
    await send(chat_id, "<b>Чек уже использован</b>\nПлатёж с этим номером чека уже проведён, заказ не изменился.\n\nПришлите другой чек или напишите в поддержку.");
    return;
  }

  await db.from("orders").update({ status: "receipt", updated_at: new Date().toISOString() }).eq("id", order.id);

  // ⬤ ВАЖНО: скрин — не доказательство оплаты, его можно подделать.
  //   Поэтому даже при auto_ok мы уведомляем админа: он сверяет с банком.
  //   Если подключён SMS-форвардер (bank-hook) — подтверждение придёт автоматом.
  // SMS банка приходят только по карте в сумах — долларовый платёж всегда подтверждает человек
  const bankConfirmed = ccy === "UZS" ? await bankMatched(Number(order.amount), order.id) : false;

  if (allOk && bankConfirmed) {
    await provision(order);                                    // деньги реально пришли — выдаём сразу
    return;
  }

  if (allOk) {
    await send(chat_id, "<b>Чек принят</b>\nДанные сходятся, сверяем поступление.\n\nДождитесь подтверждения — оно придёт в этот чат.");
  } else {
    const bad = Object.entries(checks).filter(([k, v]) => !v && !(k === "amount" && am.ok)).map(([k]) => k).join(", ");
    await send(chat_id, bad
      ? `<b>Чек принят, нужна ручная проверка</b>\nНе сошлось: ${bad}\n\nДождитесь ответа — решение придёт в этот чат.`
      : `<b>Чек принят</b>\nСумма в вашей валюте, сверяем поступление в долларах.\n\nДождитесь подтверждения — оно придёт в этот чат.`);
  }

  await notifyAdmin(order, vision, checks, S, am, fx);
}

// Vision: тот же подход, что в smm-extract — Claude читает скрин
async function readReceipt(b64: string, ccy = "UZS") {
  const prompt = receiptPrompt(ccy);

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": AI_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: VISION_MODEL,
        max_tokens: 500,
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64 } },
            { type: "text", text: prompt },
          ],
        }],
      }),
    }).then(x => x.json());

    const txt = (r?.content ?? []).filter((c: { type: string }) => c.type === "text")
      .map((c: { text: string }) => c.text).join("").replace(/```json|```/g, "").trim();
    return JSON.parse(txt);
  } catch (_e) {
    return { amount: null, receipt_no: null, paid_at: null, card_last4: null, provider: null, _error: true };
  }
}

// Пришли ли реальные деньги (SMS-форвардер). Нет форвардера → всегда false, решает админ.
async function bankMatched(amount: number, orderId: string) {
  const { data } = await db.from("bank_events")
    .select("id").eq("amount", amount).eq("matched", false).limit(1);
  if (!data?.length) return false;
  await db.from("bank_events").update({ matched: true, order_id: orderId }).eq("id", data[0].id);
  return true;
}

// ═══════════════════════════════════════════════════════════════════════════
// МОДЕРАЦИЯ: админу — чек и две кнопки
// ═══════════════════════════════════════════════════════════════════════════
async function notifyAdmin(order: Record<string, unknown>, v: Record<string, unknown>, checks: Record<string, boolean>, S: Record<string, unknown>,
  am: { ok: boolean; how: string; usd?: number } = { ok: false, how: "none" }, fx: Record<string, number> = {}) {
  const admin = Number(S.pay_admin_chat ?? 0);
  if (!admin) return;

  const mark = (ok: boolean) => (ok ? "✓" : "✗");
  const isUsd = order.currency === "USD";
  const want = isUsd
    ? `<code>${fmtMoney(order.amount, "USD")}</code> ${escH(approxLocal(order.amount, String(order.country || ""), fx))} · ${escH(COUNTRIES[countryOf(String(order.country || "XX"))].name)}`
    : `<code>${money(Number(order.amount))}</code> сум`;
  const got = isUsd
    ? `<code>${escH(receiptAmountText(v))}</code>${am.how === "approx" && am.usd != null ? ` ≈ ${fmtMoney(am.usd, "USD")} по курсу ЦБ` : ""}`
    : `<code>${v.amount ? money(Number(v.amount)) : "—"}</code> сум`;
  const amountMark = am.how === "approx" ? (am.ok ? "≈" : "✗") : mark(checks.amount);
  await send(admin,
    `<b>Платёж на проверку</b>\n` +
    `Агентство «${escH(order.ag_name)}» (<code>${escH(order.ag_slug)}</code>) — тариф ${escH(order.tariff_name)}` +
    (Number(order.months) > 1 ? ` · <b>${Number(order.months)} мес</b>` : "") + HR +
    `Владелец — ${escH(order.owner_name)}, ${escH(order.owner_phone)}\n` +
    `Ожидаем — ${want}\n` +
    `В чеке — ${got}\n` +
    `Чек № — <code>${escH(v.receipt_no ?? "—")}</code>\n` +
    `Время — ${escH(v.paid_at ?? "—")}\n` +
    `Проверки — ${amountMark} сумма, ${mark(checks.receipt)} номер чека, ${mark(checks.card)} карта, ${mark(checks.fresh)} свежесть` + HR +
    (isUsd ? `Сверьте поступление на Visa в долларах и подтвердите.` : `Сверьте поступление в банке и подтвердите.`),
    kb([[
      { text: "Подтвердить", callback_data: `ok:${order.id}` },
      { text: "Отклонить",   callback_data: `no:${order.id}` },
    ]]),
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ВЫДАЧА: создаём агентство и одноразовую ссылку на пароль
// ═══════════════════════════════════════════════════════════════════════════
async function renewProvision(order: Record<string, any>, by = "auto"): Promise<boolean> {
  if (order.status === "provisioned") return true;
  const { data: ag } = await db.from("agencies").select("id,name,slug,plan,paid_until,tg_owner_chat").eq("id", order.renew_agency_id).maybeSingle();
  if (!ag) {
    const S = await settings();
    const admin = Number(S.pay_admin_chat ?? 0);
    if (admin) await send(admin, `<b>Продление без агентства</b>\nЗаказ <code>${order.id}</code> — агентство не найдено.\n\nРазберите заказ вручную.`);
    await send(Number(order.tg_chat_id), "<b>Оплата принята, продление задержано</b>\nАгентство для продления не найдено, оплата зафиксирована.\n\nПодождите — разбираемся и вернёмся в этот чат.");
    return false;
  }

  // Кол-во месяцев — из pay_intent (upgrade/renew из кабинета), иначе legacy 1 месяц
  let months = 1;
  let intent: Record<string, any> | null = null;
  if (order.pay_intent_id) {
    const { data: pi } = await db.from("pay_intents").select("months,kind,target_tariff_key,from_tariff_key")
      .eq("id", order.pay_intent_id).maybeSingle();
    intent = pi ?? null;
    if (pi?.months && pi.months > 0) months = Math.max(1, Math.min(12, Math.round(Number(pi.months))));   // как в цене счёта: 1..12
  }

  // Целевой тариф: intent — источник правды (кабинет уже классифицировал операцию),
  // order.tariff_key — то, за что реально выставлен счёт, ag.plan — последний фолбэк.
  const targetPlan = String(intent?.target_tariff_key || order.tariff_key || ag.plan || "");

  // ★ АТОМАРНОСТЬ: сначала «захватываем» order (переводим в provisioned) — только если
  //   он ещё НЕ provisioned. Это гарантирует, что при двойном подтверждении (админ дважды
  //   нажал «ok:», bank-hook пришёл повторно, ретрай сети) второй вызов увидит уже занятый
  //   заказ и НЕ сдвинет paid_until ещё раз (иначе — бесплатный месяц бонусом).
  const nowIso = new Date().toISOString();
  const { data: claimed, error: claimErr } = await db.from("orders").update({
    status: "provisioned",
    agency_id: ag.id,
    confirmed_by: by,
    confirmed_at: nowIso,
    updated_at: nowIso,
  }).eq("id", order.id).neq("status", "provisioned").select("id").maybeSingle();

  if (claimErr) {
    console.error("renewProvision: failed to claim order", order.id, claimErr);
    return false;
  }
  if (!claimed) {
    // Уже provisioned другим процессом. Идемпотентно возвращаем success без второго списания.
    console.warn("renewProvision: order already provisioned, skipping paid_until extend", order.id);
    return true;
  }

  // ★ Тариф и срок применяет БД — RPC billing_apply_payment. Одна формула на бот,
  //   мини-апп и кабинет, всё внутри одной транзакции с SELECT ... FOR UPDATE:
  //     • продление того же тарифа → срок продлевается от max(сегодня, paid_until)
  //     • переход на другой тариф  → остаток старого тарифа сгорает, отсчёт с сегодня
  const { data: applied, error: agErr } = await db.rpc("billing_apply_payment", {
    p_agency_id: ag.id,
    p_target_tariff_key: targetPlan,
    p_months: months,
  });
  const res: Record<string, any> | null = Array.isArray(applied) ? (applied[0] ?? null) : (applied ?? null);
  if (agErr || !res) {
    // Rollback: возвращаем order в состояние receipt чтобы можно было повторить.
    console.error("renewProvision: billing_apply_payment failed after order claim, rolling back", order.id, agErr);
    await db.from("orders").update({
      status: "receipt",
      confirmed_by: null,
      confirmed_at: null,
      updated_at: new Date().toISOString(),
    }).eq("id", order.id);
    return false;
  }
  if (res.warn) console.error("renewProvision: billing warn", order.id, res.warn);
  const paidUntil = String(res.paid_until);
  const newPlan = String(res.plan);
  const planChanged = !!res.plan_changed;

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

  // pay_intent → paid (кабинет получит realtime UPDATE и закроет модалку ожидания)
  if (order.pay_intent_id) {
    await db.from("pay_intents").update({
      status: "paid",
      paid_at: new Date().toISOString(),
    }).eq("id", order.pay_intent_id);
  }

  await setSess(Number(order.tg_chat_id), null, {}, null);

  const kindRu = planChanged
    ? (intent?.kind === "downgrade" ? "Тариф понижен" : "Тариф изменён")
    : "Подписка продлена";
  const planLine = planChanged ? `\nНовый тариф — <b>${escH(order.tariff_name || newPlan)}</b>` : "";
  // Честно проговариваем сброс срока: при смене тарифа остаток старого не переносится.
  const dropped = Number(res.days_dropped || 0);
  const dropLine = (planChanged && dropped > 0)
    ? `\n<i>Срок прежнего тарифа (${dropped} ${_pl(dropped, "день", "дня", "дней")}) закрыт — новый тариф считается с сегодня.</i>`
    : "";
  await send(Number(order.tg_chat_id),
    `<b>${kindRu}</b>\n` +
    `Доступ активен` + HR +
    `Агентство — <b>${escH(ag.name)}</b>\n` +
    `Логин — <code>${escH(ag.slug)}</code>` + planLine + `\n` +
    `Оплачено до — <b>${paidUntil}</b>` + dropLine);
  return true;
}

async function provision(order: Record<string, any>, by = "auto"): Promise<boolean> {
  if (order.status === "provisioned") return true;
  if (order.renew_agency_id) { return await renewProvision(order, by); }

  const login = String(order.ag_slug);
  const email = `${login}@${order.ag_slug}.triada.app`;              // логин для входа
  const tmp   = genPass();                                          // готовый пароль — сразу выдаём клиенту

  // Используем существующую, отлаженную функцию платформы — не дублируем логику.
  // Вызываем напрямую через fetch с явным service_role в Authorization:
  // functions.invoke не всегда прокидывает ключ в заголовок → provision-agency отдавал 401.
  let pErr: string | null = null;
  try {
    const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")!}/functions/v1/provision-agency`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SRK}`, "apikey": SRK },
      body: JSON.stringify({
        email, password: tmp, login,
        agency: {
          name: order.ag_name, slug: order.ag_slug, plan: order.tariff_key,
          accent: "#37E6C8", logo_url: "", owner_name: order.owner_name,
        },
      }),
    });
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      pErr = `HTTP ${r.status} ${t}`.slice(0, 300);
    }
  } catch (e) {
    pErr = String(e);
  }
  if (pErr) {
    const S = await settings();
    const admin = Number(S.pay_admin_chat ?? 0);
    if (admin) await send(admin, `<b>Кабинет не создан</b>\nАгентство <code>${order.ag_slug}</code>\n\nОшибка: ${pErr}`);
    await send(Number(order.tg_chat_id), "<b>Оплата принята, кабинет ещё не создан</b>\nСоздание сорвалось на нашей стороне, оплата зафиксирована.\n\nПодождите — доступы придут в этот чат.");
    return false;
  }

  // дочитываем созданное
  const { data: ag } = await db.from("agencies").select("id").eq("slug", order.ag_slug).maybeSingle();
  const { data: pf } = await db.from("profiles").select("id")
    .eq("agency_id", ag?.id).eq("role", "agency_owner").limit(1).maybeSingle();

  // квартал — 90 дней (плати за 2 — получи 3), месяц — 30
  const paidUntil = paidUntilFor(order.months);
  // Пароль задаём напрямую (service_role admin) и храним логин+пароль для показа в чате и в приложении.
  if (pf?.id) { try { await db.auth.admin.updateUserById(pf.id, { password: tmp }); } catch (_e) { /* пароль уже задан provision-agency */ } }
  // Для новосозданного агентства order.tg_chat_id ЯВЛЯЕТСЯ владельцем
  // (это его /start → анкета → оплата). Здесь безопасно привязать tg_owner_chat.
  const oc = order.currency === "USD" ? countryOf(order.country || "XX") : "UZ";
  await db.from("agencies").update({
    status: "active", paid_until: paidUntil, tg_owner_chat: order.tg_chat_id,
    access_login: email, access_pass: tmp,          // готовые доступы — показываем в чате и в приложении
    billing_country: oc, billing_currency: currencyOf(oc),   // продления — в той же валюте
  }).eq("id", ag?.id);

  await db.from("orders").update({
    status: "provisioned", agency_id: ag?.id,
    confirmed_by: by, confirmed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", order.id);

  // pay_intent → paid (для new-agency-flow редко, но защитимся)
  if (order.pay_intent_id) {
    await db.from("pay_intents").update({
      status: "paid",
      paid_at: new Date().toISOString(),
    }).eq("id", order.pay_intent_id);
  }

  await setSess(Number(order.tg_chat_id), null, {}, null);

  const S = await settings();
  const host = String(S.pay_host ?? "https://detroyd.com");

  await send(Number(order.tg_chat_id),
    `<b>Кабинет «${escH(order.ag_name)}» создан</b>\n` +
    `Данные для входа — нажмите на значение, чтобы скопировать` + HR +
    credsBlock(host, email, tmp) + `\n` +
    `Оплачено до — <b>${paidUntil}</b>` + HR +
    `Откройте доступы в любой момент — команда /dostup или кнопка ниже.`,
    kbApp([[{ text: "Мои доступы", callback_data: "acc:me" }]]),
  );
  return true;
}

// ═══════════════════════════════════════════════════════════════════════════
// МОИ ДОСТУПЫ: логины и пароли всех агентств владельца, всегда под рукой
// ═══════════════════════════════════════════════════════════════════════════
async function showAccess(chat: number) {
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
    msg += HR + `<b>${a.name}</b>\nКабинет — <code>${host}</code>\nЛогин — <code>${login}</code>\n` +
      (a.access_pass ? `Пароль — <code>${a.access_pass}</code>` : `Пароль — <i>не сохранён</i>, нажмите «Новый пароль» ниже`);
    if (!a.access_pass) rows.push([{ text: `Новый пароль · ${a.name}`.slice(0, 60), callback_data: `rp:${a.slug}` }]);
  }
  await send(chat, msg, kbApp(rows));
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
      await send(Number(r.chat_id), msg, kbApp());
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: JSON_H });
  try { const _s = await settings(); if (_s.mini_app_url) WEBAPP_URL = String(_s.mini_app_url); } catch (_e) { /* fallback остаётся */ }

  const url = new URL(req.url);

  // ежедневная задача (pg_cron дёргает /functions/v1/tg-pay?task=sweep)
  if (url.searchParams.get("task") === "sweep") {
    const s = await sweep();
    return new Response(JSON.stringify({ ok: true, ...s }), { headers: JSON_H });
  }

  let u: Record<string, any>;
  try { u = await req.json(); } catch { return new Response("ok"); }

  // ── Подтверждение / отклонение заказа.
  //    Одна точка выдачи на всю систему: сюда приходит и bank-hook, и генеральный кабинет.
  //    Telegram такого поля никогда не пришлёт, так что ветка безопасна.
  if (u.task === "confirm" || u.task === "reject") {
    const who = await whoIs(req);
    if (!who) return new Response(JSON.stringify({ ok: false, error: "forbidden" }), { status: 403, headers: JSON_H });

    const { data: o } = await db.from("orders").select("*").eq("id", u.order_id).maybeSingle();
    if (!o) return new Response(JSON.stringify({ ok: false, error: "заказ не найден" }), { status: 404, headers: JSON_H });

    if (u.task === "confirm") {
      await provision(o, u.by ?? (who === "service" ? "bank" : "manual"));
    } else {
      await db.from("orders").update({
        status: "rejected", reject_reason: u.reason ?? "manual", updated_at: new Date().toISOString(),
      }).eq("id", o.id);
      // pay_intent → cancelled (кабинет закроет ожидание)
      if (o.pay_intent_id) {
        await db.from("pay_intents").update({ status: "cancelled" }).eq("id", o.pay_intent_id);
      }
      await send(Number(o.tg_chat_id),
        "<b>Платёж не подтверждён</b>\nОплата по заказу не найдена, доступ не выдан.\n\nПроверьте сумму, пришлите чек ещё раз или напишите в поддержку.");
    }
    return new Response(JSON.stringify({ ok: true }), { headers: JSON_H });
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

  try {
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
        return new Response("ok");
      }

      if (act === "cc") {                                          // выбрали страну оплаты: cc:<страна>[:<тариф>[:<срок>]]
        const [, , third = "", fourth = ""] = String(cq.data ?? "").split(":");
        const cc = countryOf(arg);
        await answerCb(cq.id, COUNTRIES[cc].name);
        if (third) await pickTariff(chat, third, cc, fourth ? monthsOf(fourth) : undefined); else await showTariffs(chat, undefined, cc);
        return new Response("ok");
      }

      if (act === "acc") { await showAccess(Number(chat)); await answerCb(cq.id); return new Response("ok"); }

      if (act === "rp") {
        const okr = await resetAccess(Number(chat), String(arg));
        await answerCb(cq.id, okr ? "Пароль обновлён" : "Не удалось");
        if (!okr) await send(Number(chat), "<b>Пароль не изменён</b>\n\nПовторите позже или напишите в поддержку.");
        return new Response("ok");
      }

      if (act === "ok" || act === "no") {                         // только админ
        const S = await settings();
        if (Number(S.pay_admin_chat ?? 0) !== chat) { await answerCb(cq.id, "Нет прав"); return new Response("ok"); }

        const { data: order } = await db.from("orders").select("*").eq("id", arg).maybeSingle();
        if (!order) { await answerCb(cq.id, "Заказ не найден"); return new Response("ok"); }

        if (act === "ok") {
          const okProv = await provision(order, "manual");
          await answerCb(cq.id, okProv ? "Подтверждено" : "Ошибка выдачи");
          if (okProv) {
            await send(chat, `<b>Заказ подтверждён</b>\n<code>${order.ag_slug}</code> — ${order.renew_agency_id ? "подписка продлена" : "кабинет создан, доступы отправлены клиенту"}`);
          } else {
            await send(chat, `<b>Выдача не прошла</b>\n<code>${order.ag_slug}</code> — оплата подтверждена, кабинет не выдан.\n\nПроверьте и нажмите «Подтвердить» ещё раз: заказ не помечен выполненным.`);
          }
        } else {
          await db.from("orders").update({ status: "rejected", reject_reason: "manual", updated_at: new Date().toISOString() }).eq("id", arg);
          if (order.pay_intent_id) {
            await db.from("pay_intents").update({ status: "cancelled" }).eq("id", order.pay_intent_id);
          }
          await send(Number(order.tg_chat_id), "<b>Платёж не подтверждён</b>\nОплата по заказу не найдена, доступ не выдан.\n\nПроверьте сумму, пришлите чек ещё раз или напишите в поддержку.");
          await answerCb(cq.id, "Отклонено");
          await send(chat, `<b>Заказ отклонён</b>\n<code>${order.ag_slug}</code>`);
        }
      }
      return new Response("ok");
    }

    const msg  = u.message;
    if (!msg) return new Response("ok");
    const chat = msg.chat.id as number;

    if (msg.photo?.length) {                                      // скрин чека
      const best = msg.photo[msg.photo.length - 1];               // максимальное разрешение
      await onPhoto(chat, best.file_id);
      return new Response("ok");
    }

    if (msg.document && /^image\//i.test(String(msg.document.mime_type ?? ""))) {   // чек, присланный файлом
      await onPhoto(chat, msg.document.file_id);
      return new Response("ok");
    }

    if (msg.contact) {                                            // поделился контактом — авто имя+телефон
      await onContact(chat, msg.contact);
      return new Response("ok");
    }

    const text = String(msg.text ?? "").trim();

    // /start <10-char-code> — pay_intent из кабинета (agency_owner нажал «Оплатить в боте»)
    const payMatch = text.match(/^\/start\s+([a-z0-9]{10})$/i);
    if (payMatch) {
      const handled = await tryHandlePayIntent(chat, msg.from?.id, payMatch[1]);
      if (handled) return new Response("ok");
      // intent не найден / истёк / чужой — покажем обычный start вместо тишины
      await start(chat);
      return new Response("ok");
    }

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
          return new Response("ok");
        }
      }

      // Проверим что такой тариф существует, платный и не legacy — иначе безопасный fallback
      const { data: t } = await db.from("tariffs").select("*").eq("key", tariffKey).lt("sort", 99).maybeSingle();
      if (t && typeof t.price === "number" && t.price > 0) {
        await pickTariff(chat, tariffKey, regCountry, regMonths);
      } else {
        await start(chat);   // тарифа нет / demo / enterprise → обычный welcome с полным списком
      }
      return new Response("ok");
    }

    if (text === "/start")  { await start(chat); return new Response("ok"); }
    if (text === "/new")    { await showTariffs(chat); return new Response("ok"); }
    if (text === "/dostup" || text === "/dostupy" || text === "/keys") { await showAccess(chat); return new Response("ok"); }
    if (text === "/status") {
      const { data: o } = await db.from("orders").select("*").eq("tg_chat_id", chat)
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      await send(chat, o
        ? `<b>Последний заказ</b>` + HR + `Статус — <b>${o.status}</b>\nСумма — ` + (o.currency === "USD" ? `<code>${fmtMoney(o.amount, "USD")}</code>` : `<code>${money(Number(o.amount))}</code> сум`) + HR + `Откройте приложение, чтобы увидеть детали.`
        : `<b>Заказов пока нет</b>\n\nОткройте приложение, чтобы оформить подписку.`,
        kbApp());
      return new Response("ok");
    }
    if (text) await step(chat, text);
  } catch (e) {
    console.error("tg-pay", e);
  }

  return new Response("ok");
});

