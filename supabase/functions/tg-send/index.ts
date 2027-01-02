// DETROYD SMART · Edge Function: tg-send (HTML)
// Клиентские уведомления о событиях проекта в группу клиента.
// event_type ∈ stage_start | stage_done | project_done | brief_ready | content_ready
//            | deadline_soon | deadline_overdue | report_published | task_review | test
// Кто вправе звать — auth.mjs: служба (ключ service_role) или вошедший сотрудник
// агентства проекта, который этот проект видит. Публичного ключа сайта мало.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authorize, bearer, sameStr, denyText, cleanData, overLimit, approvalKeyboard, OWN_LINK_FIELDS } from "./auth.mjs";
import { remindText } from "../_shared/remind.mjs";
import { remindWeb } from "./remind_web.mjs";
import { weekText } from "../_shared/week.mjs";
import { clientPlace, groupBtn, mainApp, withBtn } from "../_shared/open.mjs";
import { card, quote, title } from "../_shared/fmt.mjs";

const PLATFORM_BOT_TOKEN = Deno.env.get("TG_BOT_TOKEN")!;
const SB_URL         = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SB_ANON_KEY    = Deno.env.get("SUPABASE_ANON_KEY")!;
const sb = createClient(SB_URL, SB_SERVICE_KEY, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const esc = (s: any) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]!));   /* кавычка — ради href: с ней Telegram отклонил бы всё сообщение */
const MM = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
function fmtDate(iso: string) { try { const d = new Date(iso); return d.getDate() + " " + MM[d.getMonth()]; } catch { return iso; } }
function bar(pct: number) { const n = Math.max(0, Math.min(10, Math.round(pct / 10))); return "▰".repeat(n) + "▱".repeat(10 - n); }
function linkLine(data: any, label = "Откройте в платформе") { return (data.link && /^https?:\/\//i.test(data.link)) ? "<a href=\"" + esc(data.link) + "\">" + label + "</a>" : ""; }

/* Ограничение Telegram: подпись под фото — 1024 знака, обычное сообщение —
   4096. Карточка task_review со списком материалов легко пробивает лимит
   подписи, а резать её нельзя: клиент должен видеть все материалы целиком.
   Поэтому длинный текст уходит обычным сообщением, без баннера. */
const TG_CAPTION_LIMIT = 1024;
function tgCall(chatId: any, text: string, banner: string | null, extra: Record<string, unknown> = {}) {
  const fits = !!banner && String(text || "").length <= TG_CAPTION_LIMIT;
  return fits
    ? { method: "sendPhoto",  body: { chat_id: chatId, photo: banner, caption: text, parse_mode: "HTML", ...extra } }
    : { method: "sendMessage", body: { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra } };
}

function buildText(eventType: string, data: any, projName: string, pct: number, done: number, total: number) {
  const stage = esc(data.stage_name || "Этап"), proj = esc(projName), B = (v: any) => "<b>" + v + "</b>";
  const head = (text: string, rows: string[]) => title("◆", text) + "\n" + quote(rows.filter(Boolean), false);
  const note = data.note ? quote([esc(String(data.note))], false) : "";
  const progress = "Готово " + B(pct + "%") + "  " + bar(pct) + "\nЭтапы: " + B(done + " из " + total);
  const link = linkLine(data);
  const matLink = linkLine(data, "Открыть материал");   /* у этапа — ссылка на материал (Drive, Figma, Notion), не на платформу */

  switch (eventType) {
    case "stage_start":
      return card(head("Этап в работе", ["Проект: " + B(proj), "Этап: " + B(stage)]), progress, note, matLink);
    case "stage_done":
      return card(head("Этап завершён", ["Проект: " + B(proj), "Этап: " + B(stage)]), progress, note, matLink);
    case "project_done":
      return card(head("Проект завершён", ["Проект: " + B(proj)]), "Все этапы закрыты, материалы остаются в платформе.");
    case "brief_ready":
      return card(head("Бриф готов к заполнению", ["Проект: " + B(proj)]), link);
    case "content_ready":
      // Заголовком идёт то, что агентство набрало при отправке: этим экраном
      // уходит не только контент-план, но и конкурентный анализ, медиаплан и
      // что угодно ещё. Фраза «Контент-план готов» на конкурентном анализе
      // выглядела ошибкой и заставляла объясняться в переписке.
      return card(head(esc(data.title || "Материалы"), ["Проект: " + B(proj)]), "Материал готов, можно посмотреть и согласовать.", link);
    case "deadline_soon":
      return head("Приближается срок", ["Проект: " + B(proj), data.what && esc(data.what), data.date && "Срок: до " + B(esc(fmtDate(data.date))), data.days && "Осталось: " + B(esc(data.days + " дн."))]);
    case "deadline_overdue":
      return head("Срок пропущен", ["Проект: " + B(proj), data.what && esc(data.what), data.date && "Плановый срок: " + B(esc(fmtDate(data.date)))]);
    case "report_published":
      return card(head("Отчёт опубликован", ["Проект: " + B(proj), esc(data.title || "Отчёт")]), link);
    case "client_week":   /* руководитель нажал «Отправить» под этим же текстом (tg-webhook/week.mjs) */
      return weekText(data, projName) || "";
    case "client_remind":   /* руководитель нажал «Напомнить клиенту» и увидел этот же текст (tg-webhook/remind.mjs) */
      return remindText({ ...data, project: projName });
    case "test":
      return card(head("Бот подключён", ["Проект: " + B(proj)]), "Уведомления о ходе работ будут приходить в этот чат.");
    case "task_review": {
      /* Платформа отправляет это событие, когда материал ушёл клиенту на
         согласование. Раньше шаблона под него не было, и сообщение падало
         в запасную ветку: клиент получал баннер и одну строку «Обновление
         по проекту» — ни названия, ни материалов, ни кнопки.

         Клиенту показываем только то, что его касается. Кто из сотрудников
         отправил, какая сложность и какой приоритет — это внутренняя кухня:
         клиенту эти поля ни о чём не говорят, а вопросы вызывают.

         Ссылку платформа кладёт в cab, а не в link: у неё это адрес самого
         материала в кабинете, и она пуста, если кабинет клиенту не открыт.
         Кнопка, ведущая на форму входа, хуже, чем её отсутствие. */
      const items: any[] = Array.isArray(data.items) ? data.items : [];
      const list = items.map((x: any) => { const nm = esc(x && x.name ? x.name : "Материал");
        return "▸ " + (x && x.url && /^https?:\/\//i.test(String(x.url)) ? "<a href=\"" + esc(x.url) + "\">" + nm + "</a>" : nm); });
      const cab = (data.cab && /^https?:\/\//i.test(String(data.cab))) ? "<a href=\"" + esc(data.cab) + "\">Посмотреть и согласовать</a>" : "";
      /* список материалов клиенту не сворачиваем: он должен видеть его целиком */
      return card(head("Материалы на согласование", [B(esc(data.title || "Материал")), "Проект: " + B(proj), data.stage_name && "Этап: " + B(stage)]), "Ждём вашего решения.", note,
        list.length && "<b>Материалы: " + list.length + "</b>\n" + quote(list, false), cab);
    }
    default:
      return title("◆", "Обновление по проекту");
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const J = (b: any, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

  let body: any;
  try { body = await req.json(); } catch { return J({ ok: false, error: "bad json" }, 400); }
  const { project_id } = body || {}; let { event_type } = body || {};
  let data = cleanData(body && "data" in body ? body.data : {}, event_type);
  if (!project_id || !event_type || !data) return J({ ok: false, error: "project_id, event_type и data-объект обязательны" }, 400);

  /* Кто зовёт: служба по ключу service_role или пользователь по своему токену входа. */
  const token = bearer(req.headers.get("authorization"));
  let caller: any = null;
  if (token && sameStr(token, SB_SERVICE_KEY)) caller = { kind: "service" };
  else if (token) {
    try {
      const { data: u } = await sb.auth.getUser(token);
      if (u?.user?.id) {
        const { data: cp } = await sb.from("profiles").select("id,role,agency_id,archived_at,is_director").eq("id", u.user.id).maybeSingle();
        if (cp) caller = { kind: "user", ...cp };
      }
    } catch (_) { caller = null; }
  }
  if (!caller) return J({ ok: false, error: denyText("unauthorized") }, 401);

  const { data: proj } = await sb.from("projects").select("id,name,agency_id,tg_chat_id,tg_settings,client_id,cl_hidden,status,own").eq("id", project_id).maybeSingle();
  /* Видит ли вызывающий этот проект и работает ли с проектами — спрашиваем базу его же правами
     (RLS projects — агентство и область проектов; can_view / can_edit). Спрашиваем всегда, есть проект или нет. */
  let seen = caller.kind === "service", works = seen;
  if (caller.kind === "user") {
    try {
      const asUser = createClient(SB_URL, SB_ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: "Bearer " + token } } });
      const [vis, cv, ce] = await Promise.all([
        asUser.from("projects").select("id").eq("id", project_id).maybeSingle(),
        asUser.rpc("can_view", { mod: "projects" }), asUser.rpc("can_edit", { mod: "projects" })]);
      seen = !!proj && !!vis.data;
      works = ["agency_owner", "superadmin"].includes(String(caller.role)) || !!caller.is_director || cv.data === true || ce.data === true;
    } catch (_) { seen = false; works = false; }
  }
  /* Нет проекта и чужой проект — один и тот же отказ: не подсказываем, какие id существуют. */
  const az = authorize(caller, proj, event_type, seen, works);
  if (!az.ok) return J({ ok: false, error: denyText(az.why) }, az.why === "unauthorized" ? 401 : 403);
  if (!proj) return J({ ok: false, error: "project not found" }, 404);
  if (!proj.tg_chat_id) return J({ ok: false, skipped: "группа не привязана" });
  /* частота: не больше LIMIT_HOUR сообщений в час от одного человека в группу проекта */
  if (caller.kind === "user") {
    const { count, error: cntErr } = await sb.from("telegram_outbox").select("id", { count: "exact", head: true })
      .eq("project_id", project_id).eq("payload->>sent_by", String(caller.id)).gte("created_at", new Date(Date.now() - 3600e3).toISOString());
    if (overLimit(count, cntErr)) return J({ ok: false, error: denyText("too many") }, 429);
  }

  const settings = proj.tg_settings || {};
  if (event_type !== "test" && event_type !== "remind_task" && (settings[event_type] === false || event_type === "client_remind" && settings.task_review === false)) return J({ ok: false, skipped: "событие выключено в настройках" });

  /* «Напомнить» из кабинета: что напоминать, решает база, а не запрос; дальше — обычное client_remind */
  let undo: null | (() => Promise<unknown>) = null;
  if (event_type === "remind_task") {
    const KEY = { entity_type: "client_remind", milestone: "day" };
    const R: any = await remindWeb(data, proj, {
      today: () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10),
      load: async (id: string) => { const [t, a] = await Promise.all([sb.from("project_tasks").select("id,title,status,review_kind,review_started").eq("id", id).eq("project_id", proj.id).maybeSingle(), sb.from("task_approvals").select("id,title,status,sent_at").eq("task_id", id).eq("project_id", proj.id)]); if (t.error || a.error) throw t.error || a.error; return t.data ? { task: t.data, approvals: a.data || [] } : null; },
      marked: async (id: string, day: string) => { const { count, error } = await sb.from("deadline_reminders").select("id", { count: "exact", head: true }).match({ ...KEY, entity_id: id, due_key: day }); if (error) throw error; return !!count; },
      mark: async (id: string, day: string) => { const { data: m, error } = await sb.from("deadline_reminders").upsert({ ...KEY, entity_id: id, due_key: day }, { onConflict: "entity_type,entity_id,milestone,due_key", ignoreDuplicates: true }).select("id"); if (error) throw error; return !!(m && m.length); },
      unmark: async (id: string, day: string) => { await sb.from("deadline_reminders").delete().match({ ...KEY, entity_id: id, due_key: day }); },
    });
    if (R.reply) return J(R.reply, R.status);
    event_type = "client_remind"; data = R.data; undo = R.undo;
  }

  let done = 0, total = 0;
  const { data: stages } = await sb.from("project_stages").select("status").eq("project_id", project_id);
  if (stages) { total = stages.length; done = stages.filter((s: any) => s.status === "done").length; }
  const pct = total ? Math.round((done / total) * 100) : 0;

  let token2 = PLATFORM_BOT_TOKEN;
  let banner: string | null = null;
  if (proj.agency_id) {
    const { data: ag } = await sb.from("agencies").select("tg_bot_token,tg_banner_url").eq("id", proj.agency_id).maybeSingle();
    if (ag?.tg_bot_token) token2 = ag.tg_bot_token;
    if (ag?.tg_banner_url) banner = ag.tg_banner_url;
  }

  /* «Открыть …» — кабинет клиента на нужном месте. Есть кнопка — текстовая ссылка туда же не нужна: она открыла бы кабинет
     в браузере, мимо Telegram. Ссылка на материал этапа (Drive, Figma) остаётся: она не на платформу. */
  const place = clientPlace(event_type, data, proj);
  const shown = { ...data }; if (place) for (const k of OWN_LINK_FIELDS[String(event_type) as keyof typeof OWN_LINK_FIELDS] || []) delete shown[k];
  const text = buildText(event_type, shown, proj.name, pct, done, total);
  if (!text) return J({ ok: false, error: "рассказать нечего" }, 400);

  /* «Материалы на согласование» — с кнопками «Согласовать / Есть правки» (их ведёт tg-client),
     если запись этого проекта ждёт решения. Чужую или уже решённую запись кнопками не снабжаем.
     Только ботом платформы: нажатия на карточке бота агентства ушли бы на его вебхук, не к нам. */
  let extra: Record<string, unknown> = {};
  if (event_type === "task_review" && token2 === PLATFORM_BOT_TOKEN && approvalKeyboard(data.approval_id)) {
    const { data: ap } = await sb.from("task_approvals").select("id,project_id,status").eq("id", String(data.approval_id)).maybeSingle();
    if (ap && String(ap.project_id) === String(proj.id) && ap.status === "pending") extra = { reply_markup: approvalKeyboard(ap.id) };
  }
  /* приложение принадлежит боту платформы: его имя и спрашиваем */
  const markup = withBtn(extra.reply_markup, groupBtn(place, place ? await mainApp(() => fetch("https://api.telegram.org/bot" + PLATFORM_BOT_TOKEN + "/getMe").then((r) => r.json())) : ""));
  if (markup) extra = { reply_markup: markup };

  let ok = false, errText: string | null = null;
  try {
    const call = tgCall(proj.tg_chat_id, text, banner, extra);
    let r = await fetch("https://api.telegram.org/bot" + token2 + "/" + call.method, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(call.body),
    });
    let jr = await r.json();
    ok = !!jr.ok;
    /* Баннер не ушёл (битая ссылка, недоступный файл) — само уведомление
       обязано дойти до клиента: оформление не повод терять содержание. */
    if (!ok && call.method === "sendPhoto") {
      const plain = tgCall(proj.tg_chat_id, text, null, extra);
      r = await fetch("https://api.telegram.org/bot" + token2 + "/sendMessage", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plain.body),
      });
      jr = await r.json(); ok = !!jr.ok;
    }
    if (!ok) errText = jr.description || "telegram error";
  } catch (_e) { errText = "network error"; }            // сам текст ошибки наружу не отдаём: в нём адрес запроса

  if (!ok && undo) await undo();                         // не ушло — сегодня можно попробовать ещё раз

  await sb.from("telegram_outbox").insert({
    project_id, agency_id: proj.agency_id, chat_id: proj.tg_chat_id,
    event_type, payload: { ...data, sent_by: caller.kind === "user" ? caller.id : "service" },
    status: ok ? "sent" : "failed", attempts: 1, last_error: errText,
    sent_at: ok ? new Date().toISOString() : null,
  });

  return ok ? J({ ok: true }) : J({ ok: false, error: errText }, 502);
});
