// DETROYD SMART · Edge Function: tg-staff (HTML)
// Персональное уведомление сотруднику в личный чат с ботом.
// Вход (POST JSON): { profile_id, event_type, data }
//   event_type ∈ new_task | review_request | client_decision | review_verdict | deadline_reminder | test
//   data: { title, due, due_time, project_name, project_id, link, kind, entity, by,
//           task_id?, stage_id? — если переданы, дотягиваем сложность/приоритет/подзадачи/ссылки,
//           fallback_project? — кому переадресовать, если у адресата нет Telegram }
//
// Кто вправе звать — auth.mjs: служба (ключ service_role) или вошедший пользователь
// того же агентства, со своим токеном. Публичный ключ сайта больше не подходит.
//
// ⚠ БЕЗОПАСНОСТЬ: если сотрудник архивирован (уволен), НИЧЕГО не отправляем —
// возвращаем skipped, а payload логируется в telegram_outbox со статусом skipped.
// Триггер profile_on_archive_revoke_tg также обнуляет tg_user_id, но эта проверка
// служит явной защитой на уровне функции (defense-in-depth).
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { appBtn, staffPlace } from "../_shared/open.mjs";
import { buildText, esc, tgCall, reviewKeyboard, statusKeyboard, withOpen, canDecide, reviewCardData, agencyCardData, taskDetails, fallbackOf } from "./cards.ts";
import { kindOn, quietNow, tkHour } from "../_shared/notify.mjs";
import { authorize, bearer, sameStr, signedBy, denyText } from "./auth.mjs";
import { COLS, deliver } from "../_shared/dm.mjs";

const TG_BOT_TOKEN   = Deno.env.get("TG_BOT_TOKEN")!;
const SB_URL         = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(SB_URL, SB_SERVICE_KEY, { auth: { persistSession: false } });
/* Кнопки «Утвердить / На доработку». Работают, пока у вебхука бота включён
   секрет Telegram (без него решения из Telegram бот не принимает).
   Выключить без выката: секрет функций TG_REVIEW_BUTTONS=0. */
const REVIEW_BUTTONS = Deno.env.get("TG_REVIEW_BUTTONS") !== "0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function agencyBanner(agencyId: string | null | undefined): Promise<string | null> {
  if (!agencyId) return null;
  const { data } = await sb.from("agencies").select("tg_banner_url").eq("id", agencyId).maybeSingle();
  const u = data?.tg_banner_url;
  return (u && String(u).trim()) ? String(u).trim() : null;
}

// Дотягиваем сложность/приоритет/подзадачи/ссылки из БД
// Приоритет источников:
//   1) явный task_id / stage_id из payload
//   2) fallback: ищем задачу по title + project_id + assignee_id (когда платформа не передала id)
/* prof — получатель; direct=false — переадресация запасным получателям
   (у адресата нет Telegram): им ни кнопок, ни подписанных файлов. */
async function enrichData(data: any, prof: any, eventType: string, direct: boolean) {
  const profileId = String(prof.id);
  for (const k of ["about", "review_name", "team_names"]) delete data[k];          // только из базы: в запросе их мог написать кто угодно
  try {
    let taskRow: any = null;
    if (eventType === "review_request") {
      /* Просьба проверить — особый случай. Запросу (даже от вошедшего коллеги)
         не верим: всё, что увидит утверждающий и по чему нажмёт кнопку,
         берём только из базы: название, проект, этап, материалы. Присланное в
         запросе не печатаем, чужие файлы не подписываем. Задача — того же
         агентства, что получатель, иначе карточка без деталей и без кнопок. */
      return await enrichReview(data, prof, direct);
    }
    /* Дело агентства (задача без проекта) — карточка целиком из базы (agencyCardData). */
    if ((eventType === "new_task" || eventType === "review_verdict") && data.task_id) {
      const { data: at } = await sb.from("project_tasks")
        .select("id,title,project_id,agency_id,visibility,created_by,assignee_id,assignees,review_by,direction_id,due_date,due_time,subtasks,attachments,priority,difficulty,description, projects(agency_id)")
        .eq("id", data.task_id).maybeSingle();
      if (at && !at.project_id) return await agencyCardData(eventType, data, prof, at, dirName, namesOf);
      if (at && eventType === "new_task" && String((at as any).projects?.agency_id || "") === String(prof.agency_id || "")) Object.assign(data, await taskDetails(at, prof, namesOf));
    }
    /* Задачу и этап по id дотягиваем только из агентства адресата: чужой id в запросе
       не повод печатать в Telegram подзадачи и материалы другого агентства. */
    const sameAg = (row: any) => !!row && String(row.projects?.agency_id || "") === String(prof.agency_id || "");
    if (data.task_id) {
      const { data: t } = await sb.from("project_tasks")
        .select("difficulty,priority,subtasks,attachments, projects(agency_id)")
        .eq("id", data.task_id).maybeSingle();
      taskRow = sameAg(t) ? t : null;
    } else if (data.stage_id) {
      const { data: s0 } = await sb.from("project_stages")
        .select("*, projects(agency_id)")
        .eq("id", data.stage_id).maybeSingle();
      const s = sameAg(s0) ? s0 : null;
      if (s) {
        if (data.difficulty == null && (s as any).difficulty) data.difficulty = (s as any).difficulty;
        if (data.priority == null && (s as any).priority) data.priority = (s as any).priority;
        /* У этапа материалы лежат одной ссылкой в колонке link — раньше она
           до сотрудника не доезжала, и напоминание о дедлайне этапа приходило
           без документа, ради которого этап и заводили. */
        const sl = String((s as any).link || "");
        if (data.attachments == null && /^https?:\/\//i.test(sl)) {
          data.attachments = [{ url: sl, name: (s as any).name || "", type: "link" }];
        }
      }
    } else if (data.title) {
      // Fallback: платформа не передала task_id — ищем по title + assignee (+ project если известен)
      let q = sb.from("project_tasks")
        .select("difficulty,priority,subtasks,attachments,project_id, projects(name)")
        .eq("title", String(data.title))
        .eq("assignee_id", profileId)
        .neq("status", "done")
        .order("created_at", { ascending: false })
        .limit(3);
      if (data.project_id) q = q.eq("project_id", data.project_id);
      const { data: matches } = await q;
      if (matches && matches.length) {
        // Если есть project_name, стараемся подобрать по нему
        if (!data.project_id && data.project_name) {
          const byName = matches.find((m: any) => (m.projects?.name || "").toLowerCase() === String(data.project_name).toLowerCase());
          taskRow = byName || matches[0];
        } else {
          taskRow = matches[0];
        }
      }
    }
    if (taskRow) {
      if (data.difficulty == null) data.difficulty = taskRow.difficulty;
      if (data.priority == null) data.priority = taskRow.priority;
      if (data.subtasks == null) data.subtasks = taskRow.subtasks;
      if (data.attachments == null) data.attachments = taskRow.attachments;
    }
  } catch (_) {}
  return data;
}

/* Куда ведёт кнопка «Открыть»: задача и этап — только агентства получателя. */
async function openTarget(raw: any, prof: any) {
  if (!prof?.agency_id) return null;
  try {
    if (raw?.task_id) {
      const { data: t } = await sb.from("project_tasks").select("id,project_id,agency_id, projects(agency_id)").eq("id", raw.task_id).maybeSingle();
      const ag = (t as any)?.projects?.agency_id || (t as any)?.agency_id;
      return t && String(ag || "") === String(prof.agency_id || "") ? { task_id: (t as any).id, project_id: (t as any).project_id } : null;
    }
    if (raw?.stage_id) {
      const { data: s } = await sb.from("project_stages").select("id,project_id, projects(agency_id)").eq("id", raw.stage_id).maybeSingle();
      return s && String((s as any).projects?.agency_id || "") === String(prof.agency_id || "") ? { stage_id: (s as any).id, project_id: (s as any).project_id } : null;
    }
    if (raw?.project_id) {
      const { data: p } = await sb.from("projects").select("id,agency_id").eq("id", raw.project_id).maybeSingle();
      return p && String((p as any).agency_id || "") === String(prof.agency_id || "") ? { project_id: (p as any).id } : null;
    }
  } catch (_) { /* кнопка не повод терять сообщение */ }
  return null;
}

const namesOf = async (ids: string[]) => Object.fromEntries(((await sb.from("profiles").select("id,full_name").in("id", ids)).data || []).map((p: any) => [String(p.id), String(p.full_name || "")]));
const dirName = async (id: string) => (await sb.from("planner_directions").select("name").eq("id", id).maybeSingle()).data;
async function enrichReview(data: any, prof: any, direct: boolean) {
  return await reviewCardData(data, prof, direct, {
    task: async (id) => (await sb.from("project_tasks")
      .select("id,title,status,review_kind,review_by,attachments,subtasks,difficulty,priority,stage_id,project_id,agency_id,visibility,created_by,assignee_id,assignees,direction_id")
      .eq("id", id).maybeSingle()).data,
    direction: dirName,
    project: async (id) => (await sb.from("projects").select("id,name,agency_id,lead_id,leads").eq("id", id).maybeSingle()).data,
    stage: async (id) => (await sb.from("project_stages").select("name,link").eq("id", id).maybeSingle()).data,
    sign: async (path) => (await sb.storage.from("task-files").createSignedUrl(path, 86400)).data?.signedUrl || null,
  });
}

/* В журнал — без подписанных ссылок: outbox не должен становиться их хранилищем. */
function forLog(d: any) {
  const x = { ...d };
  if (Array.isArray(x.attachments)) x.attachments = x.attachments.map((a: any) => a && a._signed ? { ...a, url: undefined } : a);
  return x;
}

/* Кому переадресовать сообщение, если у адресата нет Telegram: ведущие
   проекта, затем владелец агентства, затем команда проекта.
   Только живые и подключённые, в порядке приоритета. */
async function fallbackTargets(projectId: string, exceptId: string) {
  try {
    const { data: pj } = await sb.from("projects").select("lead_id,leads,agency_id").eq("id", projectId).maybeSingle();
    if (!pj) return [];
    /* переадресация — только внутри агентства адресата: чужой проект не повод писать чужим людям */
    const { data: rp } = await sb.from("profiles").select("agency_id").eq("id", exceptId).maybeSingle();
    if (!rp || String(rp.agency_id || "") !== String(pj.agency_id || "")) return [];
    const ids: string[] = [];
    if (pj.lead_id) ids.push(String(pj.lead_id));
    if (Array.isArray(pj.leads)) pj.leads.forEach((x: any) => { if (x) ids.push(String(x)); });
    if (pj.agency_id) {
      const { data: own } = await sb.from("profiles").select("id").eq("agency_id", pj.agency_id).eq("role", "agency_owner").limit(3);
      (own || []).forEach((o: any) => ids.push(String(o.id)));
    }
    const { data: mem } = await sb.from("project_members").select("member_id").eq("project_id", projectId).limit(30);
    (mem || []).forEach((m: any) => { if (m.member_id) ids.push(String(m.member_id)); });
    const uniq = [...new Set(ids)].filter((x) => x && x !== exceptId);
    if (!uniq.length) return [];
    const { data: profs } = await sb.from("profiles")
      .select("id,full_name,tg_user_id,archived_at").in("id", uniq);
    const live = (profs || []).filter((p: any) => p.tg_user_id && !p.archived_at);
    live.sort((a: any, b: any) => uniq.indexOf(String(a.id)) - uniq.indexOf(String(b.id)));
    return live;
  } catch (_) { return []; }
}

/* внешний мир для сообщений коллег (_shared/dm.mjs). В журнал — без текста переписки */
const DM = {
  claim: async (id: string) => { const { data } = await sb.from("staff_messages").update({ tg_state: "sending" }).eq("id", id).eq("tg_state", "new").select(COLS); return (data && data[0]) || null; },
  person: async (id: string) => { const { data, error } = await sb.from("profiles").select("id,full_name,agency_id,role,is_director,tg_user_id,tg_settings,archived_at").eq("id", id).maybeSingle(); if (error) throw new Error(error.message); return data; },
  set: async (id: string, f: any) => { const { error } = await sb.from("staff_messages").update(f).eq("id", id); if (error) console.error("[dm] set", error.message); },
  tg: async (method: string, body: unknown) => { const r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/" + method, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000) }); return await r.json(); },
  log: async (m: any, state: string, err: string | null, to: any) => { try { await sb.from("telegram_outbox").insert({ project_id: null, agency_id: m.agency_id, chat_id: null, event_type: "staff:message", payload: { message_id: m.id }, status: state === "sent" ? "sent" : state === "failed" || err ? "failed" : "skipped", attempts: state === "sent" || err ? 1 : 0, last_error: err || (state === "no_tg" ? "no tg_user_id" : state === "off" ? "event off" : null), sent_at: state === "sent" ? new Date().toISOString() : null }); } catch (_) { /* журнал не повод терять сообщение */ } },
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const J = (b: any, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

  let body: any;
  try { body = await req.json(); } catch { return J({ ok: false, error: "bad json" }, 400); }
  const { profile_id, event_type } = body;
  let data = body.data || {};
  if (!profile_id || !event_type) return J({ ok: false, error: "profile_id и event_type обязательны" }, 400);

  /* Кто зовёт: служба по ключу service_role или пользователь по своему токену входа. */
  const token = bearer(req.headers.get("authorization"));
  let caller: any = null;
  if (token && sameStr(token, SB_SERVICE_KEY)) caller = { kind: "service" };
  else if (token) {
    try {
      const { data: u } = await sb.auth.getUser(token);
      if (u?.user?.id) {
        const { data: cp } = await sb.from("profiles").select("id,full_name,role,agency_id,archived_at,is_pm,is_director").eq("id", u.user.id).maybeSingle();
        if (cp) caller = { kind: "user", ...cp };
      }
    } catch (_) { caller = null; }
  }
  if (!caller) return J({ ok: false, error: denyText("unauthorized") }, 401);

  /* Сообщение коллеги: текст, карточку и адресата берём только из базы по номеру; звать может автор или служба */
  if (event_type === "message") {
    const id = String(data.id || ""); if (!/^[0-9a-f-]{36}$/i.test(id)) return J({ ok: false, error: "нет номера сообщения" }, 400);
    if (caller.kind !== "service") {
      const { data: own } = await sb.from("staff_messages").select("id").eq("id", id).eq("from_id", caller.id).maybeSingle();
      if (!own || caller.archived_at || caller.role === "client") return J({ ok: false, error: denyText("forbidden") }, 403);
    }
    return J(await deliver(id, DM));
  }

  // ★ Читаем archived_at — если сотрудник уволен, ничего не отправляем.
  const { data: prof } = await sb.from("profiles")
    .select("id,full_name,agency_id,tg_user_id,tg_settings,archived_at,role,is_pm,is_director")
    .eq("id", profile_id).maybeSingle();
  /* Чужому агентству — отказ, и тот же отказ, если профиля нет: не подсказываем, какие id существуют. */
  const az = authorize(caller, prof, event_type);
  if (!az.ok) return J({ ok: false, error: denyText(az.why) }, az.why === "unauthorized" ? 401 : 403);
  if (!prof) return J({ ok: false, error: "profile not found" }, 404);
  if (caller.kind === "user") {
    let agName = "";
    if (caller.agency_id) { const { data: ag } = await sb.from("agencies").select("name").eq("id", caller.agency_id).maybeSingle(); agName = ag?.name || ""; }
    data = signedBy(caller, data, agName);
  }
  if (prof.archived_at) {
    // Сотрудник архивирован — доступ отозван. Логируем факт в outbox для аудита.
    await sb.from("telegram_outbox").insert({
      project_id: data.project_id || null, agency_id: prof.agency_id, chat_id: null,
      event_type: "staff:" + event_type, payload: { profile_id, archived: true, ...data },
      status: "skipped", attempts: 0, last_error: "profile archived",
      sent_at: null,
    });
    return J({ ok: false, skipped: "сотрудник архивирован — доступ отозван" });
  }
  /* Молчаливый пропуск — худший вид сбоя: в платформе всё хорошо, в чате
     пусто, и почему — не узнать. Пишем в outbox любой отказ. */
  const logRow = async (status: string, err: string | null, extra: any = {}) => {
    try {
      await sb.from("telegram_outbox").insert({
        project_id: data.project_id || null, agency_id: prof.agency_id, chat_id: extra.chat_id ?? null,
        event_type: "staff:" + event_type, payload: { profile_id, ...forLog(data), ...extra },
        status, attempts: status === "skipped" ? 0 : 1, last_error: err,
        sent_at: status === "sent" ? new Date().toISOString() : null,
      });
    } catch (_) { /* лог не повод терять сообщение */ }
  };

  const settings = prof.tg_settings || {};
  if (event_type !== "test" && settings[event_type] === false) {
    await logRow("skipped", "event off");
    return J({ ok: false, skipped: "событие выключено" });
  }
  if (event_type === "deadline_reminder" && !kindOn(prof, event_type, String(data.kind || "soon"))) { await logRow("skipped", "kind off"); return J({ ok: false, skipped: "этот вид напоминания выключен" }); }

  if (!prof.tg_user_id) {
    /* Ответ клиента терять нельзя: у отправителя может не быть Telegram, а
       решение всё равно должно кого-то догнать. Тогда пишем ведущим проекта,
       а если и у них нет — владельцу или команде, честно объяснив, почему. */
    if (event_type === "review_request") data = await enrichData(data, prof, event_type, false);   // fallback_project — из задачи
    else if (data.task_id) {
      /* переадресация — только в проект самой задачи; у дела агентства проекта нет — и переадресации нет:
         иначе скрытое дело ушло бы ведущим и команде любого присланного проекта */
      const { data: ft } = await sb.from("project_tasks").select("project_id").eq("id", data.task_id).maybeSingle();
      data = { ...data, fallback_project: fallbackOf(data, ft) };
    }
    if (data.fallback_project) {
      const alt = await fallbackTargets(String(data.fallback_project), prof.id);
      if (alt.length) {
        const open = { reply_markup: withOpen(null, appBtn(staffPlace(event_type, data, await openTarget(data, prof)))) };
        if (event_type !== "review_request") data = await enrichData(data, prof, event_type, false);
        const base = buildText(event_type, { ...data, link: "" }, prof.full_name);
        const head = "<i>" + esc("Пришло вам: у " + (prof.full_name || "сотрудника") + " не подключён Telegram") + "</i>\n\n";
        /* Переадресованная карточка — такое же сообщение бота, как и обычное,
           и выглядеть должна так же: ведущий не должен видеть голый текст там,
           где все остальные сообщения приходят с баннером агентства.
           Агентство берём по профилю адресата: запасные получатели — его же коллеги. */
        const fbBanner = await agencyBanner(prof.agency_id);
        let anyOk = false;
        for (const t of alt.slice(0, 2)) {
          const full = head + base;
          const call = tgCall(t.tg_user_id, full, fbBanner, open);
          let r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/" + call.method, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(call.body),
          });
          let jr = await r.json();
          /* Картинка не ушла — само сообщение обязано дойти: это уже вторая
             попытка доставить одно и то же решение, третьей не будет. */
          if (!jr.ok && call.method === "sendPhoto") {
            const plain = tgCall(t.tg_user_id, full, null, open);
            r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/sendMessage", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify(plain.body),
            });
            jr = await r.json();
          }
          if (jr.ok) anyOk = true;
          await logRow(jr.ok ? "sent" : "failed", jr.ok ? null : (jr.description || "telegram error"),
            { chat_id: t.tg_user_id, fallback_to: t.id, fallback_name: t.full_name, fallback_from: prof.id });
        }
        return J({ ok: anyOk, fallback: alt.slice(0, 2).map((x: any) => x.full_name),
                   skipped: anyOk ? undefined : "сотрудник не подключил Telegram" });
      }
    }
    await logRow("skipped", "no tg_user_id");
    return J({ ok: false, skipped: "сотрудник не подключил Telegram" });
  }

  const target = await openTarget(data, prof);
  // Дотягиваем данные из БД (по id или по title+assignee)
  data = await enrichData(data, prof, event_type, true);

  const banner = await agencyBanner(prof.agency_id);

  /* Кнопки решения — только на просьбе проверить задачу, которая сейчас на
     утверждении у команды, и только тому, кто вправе решать (сверено по базе).
     Само решение база всё равно проверит ещё раз. */
  const kb = (event_type === "review_request" && REVIEW_BUTTONS) ? reviewKeyboard(data) : null;
  data._kb = !!kb;
  const text = buildText(event_type, { ...data, link: "" }, prof.full_name);
  const extra: Record<string, unknown> = { reply_markup: withOpen(kb || statusKeyboard(event_type, target), appBtn(staffPlace(event_type, data, target))), ...(quietNow(prof, tkHour()) ? { disable_notification: true } : {}) };

  let ok = false, errText: string | null = null;
  try {
    const call = tgCall(prof.tg_user_id, text, banner, extra);
    let r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/" + call.method, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(call.body),
    });
    let jr = await r.json();
    ok = !!jr.ok;
    /* Баннер не ушёл (битая ссылка, недоступный файл) — сама задача обязана
       дойти до сотрудника: оформление не повод терять содержание. */
    if (!ok && call.method === "sendPhoto") {
      const plain = tgCall(prof.tg_user_id, text, null, extra);
      r = await fetch("https://api.telegram.org/bot" + TG_BOT_TOKEN + "/sendMessage", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plain.body),
      });
      jr = await r.json(); ok = !!jr.ok;
    }
    if (!ok) errText = jr.description || "telegram error";
  } catch (_e) { errText = "network error"; }            // сам текст ошибки наружу не отдаём: в нём адрес запроса

  const logData = forLog(data);
  await sb.from("telegram_outbox").insert({
    project_id: data.project_id || null, agency_id: prof.agency_id, chat_id: prof.tg_user_id,
    event_type: "staff:" + event_type, payload: { profile_id, ...logData },
    status: ok ? "sent" : "failed", attempts: 1, last_error: errText,
    sent_at: ok ? new Date().toISOString() : null,
  });

  return ok ? J({ ok: true }) : J({ ok: false, error: errText }, 502);
});
