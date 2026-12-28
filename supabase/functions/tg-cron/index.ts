// DETROYD SMART · Edge Function: tg-cron
// 1) Авто-сводки по расписанию в группы (telegram_schedules).
// 2) Напоминания о дедлайнах в личку (задачи → исполнитель, этапы → ПМ). Задачи — и проектов, и дела агентства (Планёрка),
//    но только тем, кто видит задачу в кабинете (seen.mjs, миграция 20261214190000_planner_ops_bot).
// 3) Напоминания об оплате подписки владельцу (за 3 и 1 день до paid_until).
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { seenPairs } from "./seen.mjs";
import { groupBtn, mainApp, teamPlace, withBtn } from "../_shared/open.mjs";
import { card, quote, spaced, title } from "../_shared/fmt.mjs";
import { accessOf } from "../tg-webhook/access.mjs";
import { alertMax, dueAt, kindOn, quietNow } from "../_shared/notify.mjs";
import { alerts, HOUR_FROM, HOUR_TO, morning, ownerLoad, ownerMoney, wants } from "./owner.mjs";
import { clients, content, DIGESTS, digestLoad, evening, week } from "./digest.mjs";
import { finData } from "./owner.mjs";
import { weekLoad } from "../_shared/week.mjs";
import { loadContent, todayPosts, visibleProjects } from "../tg-webhook/content.mjs";
import { tune } from "../tg-webhook/settings.mjs";
import { fmtMoney } from "../tg-pay/money.mjs";

const TG_BOT_TOKEN   = Deno.env.get("TG_BOT_TOKEN")!;
const CRON_SECRET    = Deno.env.get("CRON_SECRET") || "";
const SB_URL         = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_URL        = "https://triada-phi.vercel.app";
const PLANNER_URL    = "https://detroyd.com/#planner";   // дело агентства (без проекта) живёт в Планёрке
let WEBAPP_URL       = "https://dtrcab4-neo7779595s-projects.vercel.app"; // fallback; актуальный адрес берём из platform_settings.mini_app_url
const sb = createClient(SB_URL, SB_SERVICE_KEY, { auth: { persistSession: false } });

const htmlEsc = (x: any) => String(x ?? "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]!));
const fmtToday = () => new Date().toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
const plTasks = (n: number) => (n % 10 === 1 && n % 100 !== 11) ? "задача" : ((n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? "задачи" : "задач");
const fmtSum = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/* Ограничение Telegram: подпись под фото — 1024 знака, обычное сообщение —
   4096. Сводка по большой команде выходит за лимит подписи легко, а резать
   её нельзя: список, оборванный на середине сотрудника, хуже сообщения без
   картинки. Поэтому длинный текст уходит обычным сообщением, без баннера. */
const TG_CAPTION_LIMIT = 1024;

/* silent — у получателя тихие часы: сообщение приходит, но без звука */
async function tgSend(chatId: string, text: string, banner?: string | null, replyMarkup?: any, silent = false) {
  try {
    const withPhoto = !!banner && String(text || "").length <= TG_CAPTION_LIMIT;
    const method = withPhoto ? "sendPhoto" : "sendMessage";
    const payload: any = withPhoto
      ? { chat_id: chatId, photo: banner, caption: text, parse_mode: "HTML" }
      : { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true };
    if (replyMarkup) payload.reply_markup = replyMarkup;
    if (silent) payload.disable_notification = true;
    let r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/" + method, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    });
    let j = await r.json();
    /* Баннер не ушёл (битая ссылка, недоступный файл) — само сообщение
       обязано дойти: сводка и напоминание важнее оформления. */
    if (!j.ok && withPhoto) {
      const fb: any = { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true };
      if (replyMarkup) fb.reply_markup = replyMarkup;
      if (silent) fb.disable_notification = true;
      r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/sendMessage", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fb),
      });
      j = await r.json();
    }
    return { ok: !!j.ok, err: j.ok ? null : (j.description || "tg error") };
  } catch (_e) { return { ok: false, err: "network error" }; }   // сам текст ошибки наружу не отдаём: в нём адрес запроса
}

async function agencyBanner(agencyId: string): Promise<string | null> {
  const { data: ag } = await sb.from("agencies").select("tg_banner_url").eq("id", agencyId).maybeSingle();
  return ag?.tg_banner_url || null;
}

async function buildLoad(agencyId: string): Promise<string> {
  const { data: projs } = await sb.from("projects").select("id").eq("agency_id", agencyId);
  const pids = (projs || []).map((p: any) => p.id);
  let tasks: any[] = [];
  if (pids.length) {
    const { data } = await sb.from("project_tasks").select("assignee_id,status").in("project_id", pids).neq("status", "done");
    tasks = data || [];
  }
  const { data: profs } = await sb.from("profiles").select("id,full_name").eq("agency_id", agencyId);
  const nameById: Record<string, string> = {}; (profs || []).forEach((p: any) => { nameById[p.id] = p.full_name || "Сотрудник"; });

  const by: Record<string, { active: number; wait: number; review: number; total: number }> = {};
  for (const t of tasks) {
    const a = t.assignee_id || "_none";
    (by[a] || (by[a] = { active: 0, wait: 0, review: 0, total: 0 }));
    by[a].total++;
    if (t.status === "active") by[a].active++;
    else if (t.status === "wait") by[a].wait++;
    else if (t.status === "review") by[a].review++;
  }
  const rows = Object.keys(by).filter((k) => k !== "_none")
    .map((k) => ({ name: nameById[k] || "Сотрудник", s: by[k] }))
    .sort((x, y) => y.s.total - x.s.total);
  const noneCnt = by["_none"]?.total || 0;
  const grand = rows.reduce((n, r) => n + r.s.total, 0);

  const one = (r: any) => ["<b>" + htmlEsc(r.name) + "</b>: " + r.s.total + " " + plTasks(r.s.total), [r.s.active && "в работе " + r.s.active, r.s.review && "на проверке " + r.s.review, r.s.wait && "в очереди " + r.s.wait].filter(Boolean).join(", ")];
  return card("<b>Загрузка команды</b>\n" + htmlEsc(fmtToday()), rows.length ? quote(spaced(rows.map(one)), rows.length > 5) : "Активных задач нет.",
    "Всего активных: <b>" + (grand + noneCnt) + "</b>" + (noneCnt ? "\nБез исполнителя: <b>" + noneCnt + "</b>" : ""));
}

async function buildDone(agencyId: string): Promise<string> {
  const { data: projs } = await sb.from("projects").select("id").eq("agency_id", agencyId);
  const pids = (projs || []).map((p: any) => p.id);
  const cutoff = new Date(Date.now() - 7 * 86400000).toISOString();
  let tasks: any[] = [];
  if (pids.length) {
    const { data } = await sb.from("project_tasks").select("assignee_id,completed_at").in("project_id", pids).eq("status", "done").gte("completed_at", cutoff);
    tasks = data || [];
  }
  const { data: profs } = await sb.from("profiles").select("id,full_name").eq("agency_id", agencyId);
  const nameById: Record<string, string> = {}; (profs || []).forEach((p: any) => { nameById[p.id] = p.full_name || "Сотрудник"; });
  const by: Record<string, number> = {};
  for (const t of tasks) { const a = t.assignee_id || "_none"; by[a] = (by[a] || 0) + 1; }
  const rows = Object.keys(by).filter((k) => k !== "_none").map((k) => ({ name: nameById[k] || "Сотрудник", n: by[k] })).sort((a, b) => b.n - a.n);
  const total = rows.reduce((n, r) => n + r.n, 0); const noneN = by["_none"] || 0;
  return card("<b>Сделано за неделю</b>\nна " + htmlEsc(fmtToday()), rows.length ? quote(rows.map((r) => htmlEsc(r.name) + ": <b>" + r.n + "</b>")) : "Завершённых задач за неделю нет.",
    "Всего закрыто: <b>" + (total + noneN) + "</b>" + (noneN ? "\nБез исполнителя: <b>" + noneN + "</b>" : ""));
}

async function notifyStaff(profileId: string, data: any): Promise<boolean> {
  try {
    const r = await fetch(SB_URL + "/functions/v1/tg-staff", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + SB_SERVICE_KEY },
      body: JSON.stringify({ profile_id: profileId, event_type: "deadline_reminder", data }),
    });
    const j = await r.json().catch(() => ({}));
    return !!j.ok;
  } catch { return false; }
}

function dueMilestones(due: string, dueTime: string | null, nowTk: Date, todayStr: string, hour: number): string[] {
  const res: string[] = [];
  const tmr = new Date(nowTk.getTime() + 86400000).toISOString().slice(0, 10);
  if (due === tmr && hour === 18) res.push("day_before");
  if (due === todayStr && hour === 9) res.push("morning");
  if (dueTime && /^\d{1,2}:\d{2}/.test(dueTime) && due === todayStr) {
    const dh = parseInt(String(dueTime).slice(0, 2), 10);
    if (!isNaN(dh) && hour === dh - 2) res.push("soon");
  }
  const timePart = (dueTime && /^\d{1,2}:\d{2}/.test(dueTime)) ? String(dueTime).slice(0, 5) : "23:59";
  const dl = new Date(due + "T" + timePart + ":00Z");
  if (nowTk.getTime() > dl.getTime()) res.push("overdue");
  return res;
}

async function processReminders(): Promise<number> {
  const nowTk = new Date(Date.now() + 5 * 3600 * 1000);
  const todayStr = nowTk.toISOString().slice(0, 10);
  const hour = nowTk.getUTCHours();
  let remind = 0;

  /* постранично: PostgREST отдаёт не больше 1000 строк за раз — остальные напоминания раньше молча терялись */
  const taskList: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data: page, error } = await sb.from("project_tasks").select("id,title,due_date,due_time,assignee_id,project_id,status")
      .not("due_date", "is", null).neq("status", "done").order("id").range(from, from + 999);
    if (error) { console.error("tasks", error.message); break; }
    taskList.push(...(page || []));
    if (!page || page.length < 1000) break;
  }
  const stageList: any[] = [];
  for (let from = 0; ; from += 1000) {   // этапы — тоже постранично
    const { data: page, error } = await sb.from("project_stages").select("id,name,due_date,due_time,project_id,status")
      .not("due_date", "is", null).neq("status", "done").order("id").range(from, from + 999);
    if (error) { console.error("stages", error.message); break; }
    stageList.push(...(page || []));
    if (!page || page.length < 1000) break;
  }

  const pidSet = new Set<string>();
  taskList.forEach((t: any) => t.project_id && pidSet.add(t.project_id));
  stageList.forEach((s: any) => s.project_id && pidSet.add(s.project_id));
  const projById: Record<string, any> = {};
  if (pidSet.size) {
    const { data: projs } = await sb.from("projects").select("id,name,lead_id").in("id", [...pidSet]);
    (projs || []).forEach((p: any) => { projById[p.id] = p; });
  }
  const profSet = new Set<string>();
  taskList.forEach((t: any) => t.assignee_id && profSet.add(t.assignee_id));
  Object.values(projById).forEach((p: any) => p.lead_id && profSet.add(p.lead_id));
  const profById: Record<string, any> = {};
  if (profSet.size) {
    const { data: profs } = await sb.from("profiles").select("id,tg_user_id").in("id", [...profSet]).is("archived_at", null);   // уволенным — не напоминаем
    (profs || []).forEach((p: any) => { profById[p.id] = p; });
  }

  async function fire(entityType: string, entityId: string, recipientId: string | null, due: string, dueTime: string | null, title: string, projectId: string | null) {
    if (!recipientId) return;
    const prof = profById[recipientId];
    if (!prof || !prof.tg_user_id) return;
    const ms = dueMilestones(due, dueTime, nowTk, todayStr, hour);
    if (!ms.length) return;
    const dueKey = due + (dueTime ? ("T" + String(dueTime).slice(0, 5)) : "");
    const projName = projById[projectId || ""]?.name || "";
    const link = projectId ? APP_URL + "/?p=" + projectId : PLANNER_URL;
    for (const m of ms) {
      const { data: ins } = await sb.from("deadline_reminders")
        .upsert({ entity_type: entityType, entity_id: entityId, milestone: m, due_key: dueKey }, { onConflict: "entity_type,entity_id,milestone,due_key", ignoreDuplicates: true })
        .select("id");
      if (ins && ins.length) {
        // Пробрасываем task_id / stage_id — tg-staff дотянет сложность/приоритет/подзадачи/ссылки из БД
        const dataPayload: any = { title, due, due_time: dueTime, project_name: projName, project_id: projectId, link, kind: m, entity: entityType };
        if (entityType === "task")  dataPayload.task_id  = entityId;
        if (entityType === "stage") dataPayload.stage_id = entityId;
        const ok = await notifyStaff(recipientId, dataPayload);
        if (ok) remind++;
      }
    }
  }

  /* задача — только тому, кто видит её в кабинете: иначе название задачи и проекта ушло бы мимо прав.
     Спрашиваем базу только о тех, кому в этот час есть что напомнить (Telegram привязан, есть повод) */
  const due = taskList.filter((t: any) => t.assignee_id && profById[t.assignee_id]?.tg_user_id
    && dueMilestones(t.due_date, t.due_time, nowTk, todayStr, hour).length > 0);
  const seen = await seenPairs(sb, due);
  for (const t of due) {
    if (!t.assignee_id || !seen.has(String(t.assignee_id) + ":" + String(t.id))) continue;
    await fire("task", t.id, t.assignee_id, t.due_date, t.due_time, t.title || "Задача", t.project_id);
  }
  for (const s of stageList) { const pr = projById[s.project_id]; await fire("stage", s.id, pr?.lead_id || null, s.due_date, s.due_time, s.name || "Этап", s.project_id); }

  return remind;
}

// Напоминания об оплате подписки владельцу агентства.
// Запускается раз в день (в 10:00 по Ташкенту), пороги: за 3 и за 1 день до agencies.paid_until.
// Дедуп через таблицу payment_reminders (agency_id + paid_until + threshold) — по одному напоминанию на порог за цикл.
async function processPaymentReminders(): Promise<number> {
  const nowTk = new Date(Date.now() + 5 * 3600 * 1000);
  const hour = nowTk.getUTCHours();
  if (hour !== 10) return 0; // одно окно в сутки, чтобы не слать ежечасно

  const d3 = new Date(nowTk.getTime() + 3 * 86400000).toISOString().slice(0, 10);
  const d1 = new Date(nowTk.getTime() + 1 * 86400000).toISOString().slice(0, 10);

  // цена в долларах — для агентств, которые платят в долларах (Казахстан, Кыргызстан, Таджикистан…);
  // до миграции billing_usd колонок нет — читаем как раньше
  let { data: tariffRows, error: tErr } = await sb.from("tariffs").select("key,name,price,per,price_usd");
  if (tErr) ({ data: tariffRows } = await sb.from("tariffs").select("key,name,price,per"));
  const tmap: Record<string, { name: string; price: number; price_usd: number | null; per: string }> = {};
  (tariffRows || []).forEach((t: any) => { tmap[t.key] = { name: t.name || t.key, price: Number(t.price) || 0, price_usd: t.price_usd != null ? Number(t.price_usd) : null, per: t.per || "мес" }; });

  let { data: ags, error: aErr } = await sb.from("agencies")
    .select("id,name,slug,plan,paid_until,tg_owner_chat,billing_currency")
    .in("paid_until", [d3, d1]);
  if (aErr) ({ data: ags } = await sb.from("agencies").select("id,name,slug,plan,paid_until,tg_owner_chat").in("paid_until", [d3, d1]));
  const list = ags || [];
  let sent = 0;

  for (const a of list) {
    if (!a.tg_owner_chat || !a.paid_until) continue;
    const threshold = a.paid_until === d1 ? "d1" : "d3";
    const days = threshold === "d1" ? 1 : 3;

    const { data: ins } = await sb.from("payment_reminders")
      .upsert({ agency_id: a.id, paid_until: a.paid_until, threshold }, { onConflict: "agency_id,paid_until,threshold", ignoreDuplicates: true })
      .select("id");
    if (!ins || !ins.length) continue;

    const tf = tmap[a.plan || ""] || null;
    const tariffName = tf?.name || a.plan || "—";
    const usd = (a as { billing_currency?: string }).billing_currency === "USD";
    const priceLine = usd
      ? (tf && tf.price_usd ? ("К оплате: <b>" + fmtMoney(tf.price_usd, "USD") + "</b> / " + htmlEsc(tf.per) + "\n") : "")
      : (tf && tf.price ? ("К оплате: <b>" + fmtSum(tf.price) + " сум</b> / " + htmlEsc(tf.per) + "\n") : "");

    const dayWord = days === 1 ? "1 день" : days + " дня";
    const text =
      card(title("◆", "Подписка кончается через " + dayWord), quote([htmlEsc(a.name || "—"), "Тариф: <b>" + htmlEsc(tariffName) + "</b>", priceLine.trim(), "Оплачено до: <b>" + htmlEsc(a.paid_until) + "</b>"].filter(Boolean), false),
        "Продлите доступ, чтобы кабинет и бот работали без перерыва.");
    const kb = { inline_keyboard: [[{ text: "Продлить подписку", web_app: { url: WEBAPP_URL + "?renew=" + a.id } }]] };

    /* Раньше сюда явно передавали null, и владелец единственный в боте
       получал карточку без фирменного баннера — и именно на сообщении
       о деньгах, где доверие к отправителю важнее всего. */
    const banner = await agencyBanner(a.id);

    const r = await tgSend(String(a.tg_owner_chat), text, banner, kb);
    if (r.ok) sent++;
  }
  return sent;
}

/* «Утро владельца» (09:00 или час, который человек выбрал) и «Тревоги» (10–20): владельцу и директору, кто не выключил (owner.mjs, _shared/notify.mjs). Повторы держит
   deadline_reminders: одна ступень одного дела — один раз. Сбой одного агентства не мешает остальным. */
async function processOwners(): Promise<number> { return await ownersRun(true) + await ownersRun(false); }
async function ownersRun(isM: boolean): Promise<number> {
  const now = new Date(Date.now() + 5 * 3600 * 1000), hour = now.getUTCHours(), today = now.toISOString().slice(0, 10);
  if (!isM && (hour < HOUR_FROM || hour > HOUR_TO)) return 0;
  const key = isM ? "owner_morning" : "owner_alert";
  const { data: profs } = await sb.from("profiles").select("id,agency_id,role,is_director,is_pm,permissions,tg_user_id,tg_settings,archived_at").in("role", ["agency_owner", "member"]).not("tg_user_id", "is", null).is("archived_at", null);
  const to = (profs || []).filter((p: any) => p.agency_id && wants(p, key) && (!isM || dueAt(p, key, hour, today))); if (!to.length) return 0;
  const { data: ags } = await sb.from("agencies").select("id,name,status,modules,tg_banner_url").in("id", [...new Set(to.map((p: any) => p.agency_id))]);
  const { data: trust } = await sb.from("bot_fin_trust").select("profile_id,tg_user_id").in("profile_id", to.map((p: any) => p.id));
  const mark = async (type: string, id: string, ms: string, due: string) => { const { data } = await sb.from("deadline_reminders").upsert({ entity_type: type, entity_id: id, milestone: ms, due_key: due }, { onConflict: "entity_type,entity_id,milestone,due_key", ignoreDuplicates: true }).select("id"); return data && data.length ? data[0].id : null; };
  let n = 0;
  for (const ag of (ags || []).filter((a: any) => a.status === "active" || a.status === "trial")) {
    try {
      const mine = to.filter((p: any) => p.agency_id === ag.id), fin = (p: any) => ag.modules?.finance === true && accessOf(p).isFin, sees = (p: any) => fin(p) && (trust || []).some((t: any) => t.profile_id === p.id && String(t.tg_user_id) === String(p.tg_user_id));
      const base = await ownerLoad(sb, ag, today); let money: any = null, moneyAt = false;
      for (const p of mine) {
        if (sees(p) && !moneyAt) { money = await ownerMoney(sb, ag.id, today); moneyAt = true; }
        const x = { ...base, me: p.id, money: sees(p) ? money : null, moneyHint: fin(p) && !sees(p), head: hour < 12 ? "Доброе утро" : "Добрый день" };
        const send = async (type: string, id: string, ms: string, due: string, m: any, banner: string | null) => {
          const row = await mark(type, id, ms, p.id + ":" + due); if (!row) return false;                         // об этом уже писали
          const r = await tgSend(String(p.tg_user_id), m.text, banner, tune(m.kb, key), quietNow(p, hour));
          if (!r.ok && r.err === "network error") await sb.from("deadline_reminders").delete().eq("id", row);      // связь — попробуем через час; закрытый чат не трогаем
          await sb.from("telegram_outbox").insert({ project_id: null, agency_id: ag.id, chat_id: String(p.tg_user_id), event_type: type === "owner_morning" ? "owner:morning" : "owner:alert", payload: { profile_id: p.id, step: ms },
            status: r.ok ? "sent" : "failed", attempts: 1, last_error: r.err, sent_at: r.ok ? new Date().toISOString() : null });
          if (r.ok) n++; return r.ok;
        };
        if (isM) { await send("owner_morning", p.id, "day", today, morning(x), ag.tg_banner_url || null); continue; }
        const { count, error } = await sb.from("telegram_outbox").select("id", { count: "exact", head: true }).eq("event_type", "owner:alert").eq("status", "sent").eq("payload->>profile_id", p.id).gte("created_at", new Date(Date.parse(today + "T00:00:00Z") - 5 * 3600e3).toISOString());
        let left = error || typeof count !== "number" ? 0 : alertMax(p) - count;                                    // не посчитали — молчим: лучше позже, чем засыпать
        for (const a of alerts(x)) { if (left <= 0) break; if (!kindOn(p, key, a.step.split(":")[0])) continue; if (await send("owner_alert", a.id, a.step, a.per, a, null)) left--; }
      }
    } catch (e) { console.error("owner", ag.id, String((e as any)?.message || e).slice(0, 200)); }
  }
  return n;
}

/* Сводки дня и недели (digest.mjs): тем же людям и с теми же правами, что «Утро». Каждая — раз в день: отметка в
   deadline_reminders. Не ушло из-за связи — отметку снимаем; пустую сводку не шлём. */
async function processDigests(): Promise<number> {
  const now = new Date(Date.now() + 5 * 3600 * 1000), today = now.toISOString().slice(0, 10), hour = now.getUTCHours();
  const { data: profs } = await sb.from("profiles").select("id,agency_id,role,is_director,is_pm,permissions,tg_user_id,tg_settings,archived_at").in("role", ["agency_owner", "member"]).not("tg_user_id", "is", null).is("archived_at", null);
  let n = 0;
  for (const key of DIGESTS) {
    const to = (profs || []).filter((p: any) => p.agency_id && wants(p, key) && dueAt(p, key, hour, today)); if (!to.length) continue;
    const { data: ags } = await sb.from("agencies").select("id,name,status,modules").in("id", [...new Set(to.map((p: any) => p.agency_id))]);
    const { data: trust } = key === "owner_week" ? await sb.from("bot_fin_trust").select("profile_id,tg_user_id").in("profile_id", to.map((p: any) => p.id)) : { data: [] };
    for (const ag of (ags || []).filter((a: any) => a.status === "active" || a.status === "trial")) {
      try {
        const x: any = key === "owner_clients" ? await clientsLoad(ag, today) : await digestLoad(sb, ag, today, key === "owner_content" ? "content" : ""); let fin: any = undefined;
        for (const p of to.filter((p: any) => p.agency_id === ag.id)) {
          const sees = key === "owner_week" && ag.modules?.finance === true && accessOf(p).isFin && (trust || []).some((t: any) => t.profile_id === p.id && String(t.tg_user_id) === String(p.tg_user_id));
          if (sees && fin === undefined) fin = await finData(sb, ag.id);
          const m = key === "owner_clients" ? clients(x) : key === "owner_content" ? content(x) : key === "owner_evening" ? evening(x) : week({ ...x, fin: sees ? fin : null }); if (!m) continue;
          const { data: row } = await sb.from("deadline_reminders").upsert({ entity_type: key, entity_id: p.id, milestone: "day", due_key: today }, { onConflict: "entity_type,entity_id,milestone,due_key", ignoreDuplicates: true }).select("id");
          if (!row || !row.length) continue;                                                                     // сегодня уже писали
          const r = await tgSend(String(p.tg_user_id), m.text, null, tune(m.kb, key), quietNow(p, hour));
          if (!r.ok && r.err === "network error") await sb.from("deadline_reminders").delete().eq("id", row[0].id);
          await sb.from("telegram_outbox").insert({ project_id: null, agency_id: ag.id, chat_id: String(p.tg_user_id), event_type: key.replace("_", ":"), payload: { profile_id: p.id }, status: r.ok ? "sent" : "failed", attempts: 1, last_error: r.err, sent_at: r.ok ? new Date().toISOString() : null });
          if (r.ok) n++;
        }
      } catch (e) { console.error("digest", key, ag.id, String((e as any)?.message || e).slice(0, 200)); }
    }
  }
  return n;
}
/* «Публикации на сегодня», 09:00 или свой час: всем, кому открыты проекты, — по своим проектам. Выключатель — content_today в профиле */
async function processContentToday(): Promise<number> {
  const now = new Date(Date.now() + 5 * 3600 * 1000), today = now.toISOString().slice(0, 10), yest = new Date(now.getTime() - 86400000).toISOString().slice(0, 10), hour = now.getUTCHours();
  const { data: profs } = await sb.from("profiles").select("id,agency_id,role,is_director,is_pm,permissions,tg_user_id,tg_settings,archived_at").in("role", ["agency_owner", "member"]).not("tg_user_id", "is", null).is("archived_at", null);
  const to = (profs || []).filter((p: any) => p.agency_id && /^[1-9]\d{0,15}$/.test(String(p.tg_user_id)) && dueAt(p, "content_today", hour, today) && accessOf(p).can("projects")); if (!to.length) return 0;
  const { data: ags } = await sb.from("agencies").select("id,name,status").in("id", [...new Set(to.map((p: any) => p.agency_id))]); let n = 0;
  for (const p of to) {
    const ag = (ags || []).find((a: any) => a.id === p.agency_id && (a.status === "active" || a.status === "trial")); if (!ag) continue;
    try {
      const ps = await visibleProjects(sb, p), rows = await loadContent(sb, ps, { from: today, to: today }); if (!rows.some((r: any) => r.posts.length)) continue;
      const m = todayPosts(rows, await loadContent(sb, ps, { from: yest, to: yest }), today, ag.name); if (!m) continue;
      const { data: row } = await sb.from("deadline_reminders").upsert({ entity_type: "content_today", entity_id: p.id, milestone: "day", due_key: today }, { onConflict: "entity_type,entity_id,milestone,due_key", ignoreDuplicates: true }).select("id"); if (!row || !row.length) continue;
      const r = await tgSend(String(p.tg_user_id), m.text, null, tune(m.kb, "content_today"), quietNow(p, hour)); if (r.ok) n++; else if (r.err === "network error") await sb.from("deadline_reminders").delete().eq("id", row[0].id);
      await sb.from("telegram_outbox").insert({ project_id: null, agency_id: ag.id, chat_id: String(p.tg_user_id), event_type: "content:today", payload: { profile_id: p.id }, status: r.ok ? "sent" : "failed", attempts: 1, last_error: r.err, sent_at: r.ok ? new Date().toISOString() : null });
    } catch (e) { console.error("content today", p.id, String((e as any)?.message || e).slice(0, 200)); }
  }
  return n;
}
/* проекты с группой клиента, которым есть что рассказать за неделю */
async function clientsLoad(ag: any, today: string) {
  const { data, error } = await sb.from("projects").select("id,name,cl_hidden,tg_settings").eq("agency_id", ag.id).eq("status", "active").not("tg_chat_id", "is", null).order("name").limit(200); if (error) throw new Error(error.message);
  const list: any[] = []; for (const p of (data || []).filter((p: any) => (p.tg_settings || {}).client_week !== false)) { const d = await weekLoad(sb, p, today); if (d.done.length + d.next.length + d.wait.length) list.push({ id: p.id, project: p.name || "Проект", done: d.done.length, next: d.next.length, wait: d.wait.length }); }
  return { agency: ag.name, list };
}

/* секрет cron сравниваем за постоянное время — по хешам одинаковой длины (как в tg-planner) */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

serve(async (req) => {
  if (!CRON_SECRET || !(await sameSecret(req.headers.get("x-cron-secret") || "", CRON_SECRET))) {
    return new Response("forbidden", { status: 403 });
  }
  try { const { data: _ps } = await sb.from("platform_settings").select("data").eq("id", 1).maybeSingle(); const _mu = (_ps?.data as any)?.mini_app_url; if (_mu) WEBAPP_URL = String(_mu); } catch (_e) { /* fallback остаётся */ }

  let reminded = 0;
  try { reminded = await processReminders(); } catch (e) { console.error("reminders", e); }

  let payReminded = 0;
  try { payReminded = await processPaymentReminders(); } catch (e) { console.error("payreminders", e); }

  let owners = 0;
  try { owners = await processOwners(); } catch (e) { console.error("owners", e); }
  try { owners += await processContentToday(); } catch (e) { console.error("content today", e); }
  try { owners += await processDigests(); } catch (e) { console.error("digests", e); }

  const now = new Date(Date.now() + 5 * 3600 * 1000);
  const dow = now.getUTCDay() === 0 ? 7 : now.getUTCDay();
  const hour = now.getUTCHours();
  const todayStr = now.toISOString().slice(0, 10);

  const { data: schedules } = await sb.from("telegram_schedules").select("*").eq("enabled", true);
  if (!schedules || !schedules.length) return new Response(JSON.stringify({ ok: true, due: 0, reminded, payReminded, owners }), { headers: { "Content-Type": "application/json" } });

  let fired = 0, sent = 0, failed = 0;
  for (const sc of schedules) {
    if (!Array.isArray(sc.days) || !sc.days.includes(dow)) continue;
    if (sc.hour !== hour) continue;
    if (sc.last_run_on === todayStr) continue;

    const { data: groups } = await sb.from("telegram_team_groups").select("chat_id").eq("agency_id", sc.agency_id);
    if (!groups || !groups.length) { await sb.from("telegram_schedules").update({ last_run_on: todayStr }).eq("id", sc.id); continue; }

    const text = sc.kind === "done" ? await buildDone(sc.agency_id) : await buildLoad(sc.agency_id);
    const banner = await agencyBanner(sc.agency_id);
    fired++;
    const bot = await mainApp(() => fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/getMe").then((r) => r.json()));
    const kb = withBtn(null, groupBtn(teamPlace(sc.kind), bot));
    for (const g of groups) {
      const r = await tgSend(g.chat_id, text, banner, kb);
      if (r.ok) sent++; else failed++;
      await sb.from("telegram_outbox").insert({
        project_id: null, agency_id: sc.agency_id, chat_id: g.chat_id,
        event_type: "cron:" + sc.kind, payload: { schedule_id: sc.id },
        status: r.ok ? "sent" : "failed", attempts: 1, last_error: r.err,
        sent_at: r.ok ? new Date().toISOString() : null,
      });
    }
    await sb.from("telegram_schedules").update({ last_run_on: todayStr }).eq("id", sc.id);
  }
  return new Response(JSON.stringify({ ok: true, fired, sent, failed, reminded, payReminded, owners }), { headers: { "Content-Type": "application/json" } });
});
