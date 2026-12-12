// DETROYD SMART · Edge Function: google-cal — сроки проектов в Google Календаре.
//
// На каждый проект в Google агентства заводится отдельный календарь. Этапы и задачи со сроком
// становятся событиями: перенос срока двигает событие, закрытие помечает его ✅, удаление записи
// (или снятый срок) убирает событие. Ответственные задачи — гости её события (по подтверждённой
// «Рабочей почте Google»): Google сам кладёт событие в их личные календари. Что и как менять — решает
// events.mjs (её гоняет tests/probe_gcal.js); здесь только сеть, база и доступ.
// Повтор ничего не дублирует: связь «наша запись ↔ событие» — в google_links, у новых событий — свой
// номер (409 вместо второго события), отпечаток состояния не даёт трогать то, что не менялось.
// Один проект в один момент синхронизирует только один вызов — аренда gcal_lease (очередь, часовой проход
// и кнопка в кабинете не пересекаются). Любая ошибка чтения из базы — проект не трогаем, повтор позже:
// пустой ответ нельзя принять за «задач нет» — это разослало бы отмены всем.
//
// Действия:
//   sync_project  (сотрудник, JWT; проект должен быть ему виден) — синхронизировать один проект сейчас;
//   calendar_link (сотрудник, JWT; то же)                        — ссылка на календарь проекта;
//   sync_queue    (расписание, x-fn-secret) — проекты, где что-то поменялось (gcal_sync_queue), раз в минуту;
//   sync_all      (расписание, x-fn-secret) — все открытые проекты, раз в час: подстраховка.
// Ключ расписания — секрет «fn:google-cal» в Vault, сверяем через fn_secret_ok; в коде его нет.
// Миграция: supabase/migrations/20261212050000_gcal_assignees.sql (выкатывается до этой функции).
// Развёртывание: verify_jwt = false — пользовательские действия проверяют JWT сами, расписание — секрет.
// Секреты функции: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (APP_URL, AGENCY_TZ — по желанию).
import { createClient } from "npm:@supabase/supabase-js@2";
import { eventId, frozen, guestsOf, mailCount, planSync, queueOutcome, stageEvent, taskEvent, todayIn, withoutMoved } from "./events.mjs";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID") || "";
const CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
const DEFAULT_TZ = Deno.env.get("AGENCY_TZ") || "Asia/Tashkent";
const APP_URL = Deno.env.get("APP_URL") || "https://detroyd.com";

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const CAL = "https://www.googleapis.com/calendar/v3";
const TERMINAL = ["done", "archived", "closed", "cancelled"];
const QUEUE_BATCH = 25;          // проектов из очереди за один вызов
const BUDGET_MS = 90_000;        // не упираться в лимит времени функции: недоделанное — в следующий вызов
const LEASE_S = 180;             // аренда проекта дольше любого вызова
const PAGE = 1000;               // столько строк PostgREST отдаёт за раз — читаем страницами до конца
const IN_BATCH = 100;            // номеров в одном in(...) — адрес запроса не раздувается

const J = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    },
  });

// ─── доступ ───────────────────────────────────────────────────
/* Сотрудник агентства (не клиент, не уволенный) по JWT; token — чтобы проверить видимость проекта его правами */
async function caller(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data: u } = await sb.auth.getUser(token);
  if (!u?.user) return null;
  const { data: prof } = await sb.from("profiles")
    .select("id,agency_id,role").eq("id", u.user.id).is("archived_at", null).maybeSingle();
  if (!prof?.agency_id || String(prof.role || "") === "client") return null;
  return { ...prof, token };
}

/* Виден ли проект этому человеку — решают правила доступа базы, его же правами */
async function canSee(token: string, projectId: string) {
  if (!SB_ANON) return false;
  const u = createClient(SB_URL, SB_ANON, { auth: { persistSession: false }, global: { headers: { Authorization: "Bearer " + token } } });
  const { data, error } = await u.from("projects").select("id").eq("id", projectId).maybeSingle();
  return !error && !!data;
}

async function cronOk(req: Request) {
  const k = req.headers.get("x-fn-secret") || "";
  if (!k) return false;
  const { data, error } = await sb.rpc("fn_secret_ok", { p_name: "google-cal", p_value: k });
  return !error && data === true;
}

/** Свежий access-токен агентства. Обновляем заранее — за 5 минут: один токен служит весь вызов (до 90 с и дольше). */
async function accessToken(agencyId: string): Promise<{ token: string; tz: string } | { error: string }> {
  const { data: acc, error } = await sb.from("google_accounts")
    .select("id,access_token,refresh_token,expires_at,status,settings")
    .eq("agency_id", agencyId).eq("status", "active").limit(1).maybeSingle();
  if (error) return { error: "База не ответила" };
  if (!acc) return { error: "Google не подключён" };
  const tz = String((acc.settings as any)?.timezone || DEFAULT_TZ);

  const fresh = acc.expires_at && new Date(acc.expires_at).getTime() - Date.now() > 5 * 60_000;
  if (fresh && acc.access_token) return { token: String(acc.access_token), tz };

  if (!acc.refresh_token) return { error: "Нет refresh-токена, нужно переподключить Google" };
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
      refresh_token: String(acc.refresh_token), grant_type: "refresh_token",
    }).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    /* invalid_grant — доступ отозван на стороне Google: помечаем, чтобы интерфейс показал это честно */
    const dead = String(j.error || "") === "invalid_grant";
    await sb.from("google_accounts").update({
      status: dead ? "revoked" : "error",
      last_error: String(j.error_description || j.error || "не удалось обновить токен").slice(0, 300),
      updated_at: new Date().toISOString(),
    }).eq("id", acc.id);
    return { error: dead ? "Доступ к Google отозван — подключите заново" : "Не удалось обновить токен" };
  }
  await sb.from("google_accounts").update({
    access_token: j.access_token,
    expires_at: new Date(Date.now() + (Number(j.expires_in) || 3600) * 1000).toISOString(),
    status: "active", last_error: null, updated_at: new Date().toISOString(),
  }).eq("id", acc.id);
  return { token: String(j.access_token), tz };
}
/* Сеть до Google упала — не роняем весь вызов */
const safeToken = (agencyId: string) => accessToken(agencyId).catch(() => ({ error: "Google не ответил" }));
function tokenCache() {
  const m = new Map<string, Promise<{ token: string; tz: string } | { error: string }>>();
  return (agencyId: string) => { if (!m.has(agencyId)) m.set(agencyId, safeToken(agencyId)); return m.get(agencyId)!; };
}

async function gapi(token: string, path: string, init: RequestInit = {}) {
  const r = await fetch(CAL + path, {
    ...init,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!r) return { ok: false, status: 0, body: null as any };
  const txt = await r.text();
  let body: any = null;
  try { body = txt ? JSON.parse(txt) : null; } catch (_) { body = null; }
  return { ok: r.ok, status: r.status, body };
}
const evPath = (cal: string, id = "") => "/calendars/" + encodeURIComponent(cal) + "/events" + (id ? "/" + encodeURIComponent(id) : "");
const subscribeOf = (cal: string) => "https://calendar.google.com/calendar/u/0/r/month?cid=" + btoa(cal).replace(/=+$/, "");

/* Прочитать всё, страницами по PAGE (порядок по id — иначе страницы перекрываются), до пустой страницы:
   длину страницы может урезать настройка проекта (Max rows), короткая страница ещё не значит «всё».
   Ошибка — null: неполный список нельзя принять за полный, иначе недочитанные события удалились бы
   с отменами гостям. */
async function readAll(build: () => any, by = "id"): Promise<any[] | null> {
  const out: any[] = [];
  while (out.length < 100_000) {
    const { data, error } = await build().order(by).range(out.length, out.length + PAGE - 1);
    if (error) return null;
    if (!data || data.length === 0) return out;
    out.push(...data);
  }
  return null;                                                     // столько строк не бывает — не доверяем
}
/* in(...) пачками */
async function readIn(build: (ids: string[]) => any, ids: string[], by = "id"): Promise<any[] | null> {
  const out: any[] = [];
  for (let i = 0; i < ids.length; i += IN_BATCH) {
    const part = await readAll(() => build(ids.slice(i, i + IN_BATCH)), by);
    if (!part) return null;
    out.push(...part);
  }
  return out;
}

/* убрать связь события и её состояние гостей */
async function dropLink(l: any) {
  await Promise.all([
    sb.from("google_links").delete().eq("id", l.id),
    sb.from("gcal_event_state").delete().eq("agency_id", l.agency_id).eq("entity_type", l.entity_type).eq("entity_id", String(l.entity_id)),
  ]);
}

// ─── аренда проекта ───────────────────────────────────────────
const lease = async (pid: string) => { const { data, error } = await sb.rpc("gcal_lease", { p_project: pid, p_secs: LEASE_S }); return !error && data === true; };
const release = (pid: string) => sb.rpc("gcal_release", { p_project: pid });

// ─── синхронизация проекта (вызывается только под арендой) ─────
type Auth = { token: string; tz: string };
async function syncProject(agencyId: string, projectId: string, auth: Auth, deadline: number) {
  const { token, tz } = auth;
  const fail = (error: string) => ({ ok: false, error });
  const { data: proj, error: e1 } = await sb.from("projects")
    .select("id,name,agency_id,status").eq("id", projectId).eq("agency_id", agencyId).maybeSingle();
  if (e1) return fail("База не ответила");
  if (!proj) return { ok: false, gone: true, error: "Проект не найден" };
  if (TERMINAL.includes(String(proj.status || ""))) return { ok: true, skipped: "closed" };

  // ─── календарь проекта ───
  const { data: calLink, error: e2 } = await sb.from("google_links").select("*")
    .eq("agency_id", agencyId).eq("entity_type", "project").eq("entity_id", String(projectId))
    .eq("kind", "calendar").maybeSingle();
  if (e2) return fail("База не ответила");
  let calendarId = calLink?.google_id || "";
  if (calendarId) {
    const chk = await gapi(token, "/calendars/" + encodeURIComponent(calendarId));   // могли удалить руками
    if (chk.status === 404 || chk.status === 410) calendarId = "";
    else if (!chk.ok) return fail("Google не ответил (" + chk.status + ")");
  }
  if (!calendarId) {
    const made = await gapi(token, "/calendars", {
      method: "POST",
      body: JSON.stringify({ summary: "DETROYD · " + proj.name, description: "Сроки проекта «" + proj.name + "». Календарь ведёт система автоматически.", timeZone: tz }),
    });
    if (!made.ok || !made.body?.id) return fail("Не удалось создать календарь (" + made.status + ")");
    calendarId = String(made.body.id);
    const { error } = await sb.from("google_links").upsert({
      agency_id: agencyId, kind: "calendar", entity_type: "project", entity_id: String(projectId),
      google_id: calendarId, meta: {}, updated_at: new Date().toISOString(),
    }, { onConflict: "agency_id,entity_type,entity_id,kind" });
    if (error) return fail("База не ответила");
  }

  // ─── что синхронизируем ───
  const [stages, tasks] = await Promise.all([
    readAll(() => sb.from("project_stages").select("id,name,status,due_date,due_time,link").eq("project_id", projectId).not("due_date", "is", null)),
    readAll(() => sb.from("project_tasks").select("id,title,status,due_date,due_time,priority,assignee_id,assignees").eq("project_id", projectId).not("due_date", "is", null)),
  ]);
  if (!stages || !tasks) return fail("База не ответила");
  /* ответственные — только люди этого же агентства; гость — сотрудник с подтверждённой почтой */
  const ids = new Set<string>();
  tasks.forEach((t: any) => {
    if (t.assignee_id) ids.add(String(t.assignee_id));
    if (Array.isArray(t.assignees)) t.assignees.forEach((v: unknown) => { if (typeof v === "string" && v) ids.add(v); });
  });
  const people: Record<string, any> = {};
  if (ids.size) {
    const ps = await readIn((part) => sb.from("profiles").select("id,full_name,google_email,google_email_ok,archived_at,role")
      .eq("agency_id", agencyId).in("id", part), [...ids]);
    if (!ps) return fail("База не ответила");
    ps.forEach((p: any) => {
      people[String(p.id)] = { name: String(p.full_name || ""), email: String(p.google_email || ""), ok: p.google_email_ok === true,
        archived: !!p.archived_at, client: String(p.role || "") === "client" };
    });
  }
  const today = todayIn(tz);
  const items: any[] = [];
  stages.forEach((s: any) => items.push({ type: "stage", id: String(s.id), ev: stageEvent(s, proj, tz, APP_URL), gids: [], frozen: true }));
  tasks.forEach((x: any) => items.push({ type: "task", id: String(x.id), ev: taskEvent(x, proj, tz, people, APP_URL), gids: guestsOf(x, people).gids, frozen: frozen(x, today) }));

  /* связи: этого календаря и записей, что сейчас здесь (задачу могли перенести из другого проекта) */
  const ex = await readAll(() => sb.from("google_links").select("*").eq("agency_id", agencyId).eq("kind", "event").eq("parent_google_id", calendarId));
  if (!ex) return fail("База не ответила");
  const links: any[] = ex;
  const here = new Set(links.map((l) => l.entity_type + ":" + l.entity_id));
  const blocked = new Set<string>();                               // не удалось перенести из календаря прежнего проекта
  const itemIds = items.filter((i) => i.ev).map((i) => i.id);
  if (itemIds.length) {
    const other = await readIn((part) => sb.from("google_links").select("*").eq("agency_id", agencyId).eq("kind", "event").in("entity_id", part), itemIds);
    if (!other) return fail("База не ответила");
    for (const l of other) {
      if (l.parent_google_id === calendarId || here.has(l.entity_type + ":" + l.entity_id)) continue;
      /* событие лежит в календаре прежнего проекта — переносим его сюда молча, с гостями */
      const mv = await gapi(token, evPath(l.parent_google_id, l.google_id) + "/move?destination=" + encodeURIComponent(calendarId) + "&sendUpdates=none", { method: "POST" });
      if (mv.ok) {
        const { error } = await sb.from("google_links").update({ parent_google_id: calendarId, updated_at: new Date().toISOString() }).eq("id", l.id);
        if (error) return fail("База не ответила");
        links.push({ ...l, parent_google_id: calendarId });
      } else if (mv.status === 404 || mv.status === 410) {
        await dropLink(l);                                     // события уже нет — заведём заново
      } else {                                                 // это событие не перенеслось — остальные всё равно обновляем
        console.error("[google-cal] move", mv.status);
        blocked.add(l.entity_type + ":" + l.entity_id);
      }
    }
  }

  /* Кого звали и когда писали — в закрытой таблице gcal_event_state (google_links читает всё агентство,
     включая клиентов: там только номер события). Для плана подставляем это состояние вместо meta. */
  if (links.length) {
    const st = await readIn((part) => sb.from("gcal_event_state").select("entity_type,entity_id,gids,gh,fz,sa")
      .eq("agency_id", agencyId).in("entity_id", part).order("entity_type"), [...new Set(links.map((l) => String(l.entity_id)))], "entity_id");
    if (!st) return fail("База не ответила");
    const byKey: Record<string, any> = {};
    st.forEach((r: any) => { byKey[r.entity_type + ":" + r.entity_id] = { gids: r.gids || [], gh: r.gh || undefined, fz: !!r.fz, sa: Number(r.sa) || 0 }; });
    links.forEach((l) => { l.meta = byKey[l.entity_type + ":" + l.entity_id] || {}; });
  }

  /* событие, которое по плану надо удалить, может просто переехать с задачей в другой проект: его заберёт
     проход того проекта (перенос молча). Здесь такие не трогаем, иначе гостям ушли бы «отмена» и «приглашение». */
  const plan0 = planSync(items.filter((i) => !blocked.has(i.type + ":" + i.id)), links);
  const delIds = plan0.filter((o: any) => o.op === "delete").map((o: any) => String(o.link.entity_id));
  const movedAway = new Set<string>();
  if (delIds.length) {
    const [mt, ms] = await Promise.all([
      readIn((part) => sb.from("project_tasks").select("id,project_id").in("id", part).not("due_date", "is", null).neq("project_id", projectId), delIds),
      readIn((part) => sb.from("project_stages").select("id,project_id").in("id", part).not("due_date", "is", null).neq("project_id", projectId), delIds),
    ]);
    if (!mt || !ms) return fail("База не ответила");
    [...mt, ...ms].forEach((r: any) => movedAway.add(String(r.id)));
  }
  const plan = withoutMoved(plan0, movedAway);

  const n = { created: 0, updated: 0, skipped: 0, removed: 0, failed: blocked.size, timeout: false };
  let retryAt = 0;                                                 // смена гостей отложена до конца 10-минутного окна
  /* связь (номер события, без подробностей) и состояние гостей (закрытая таблица) */
  const saveLink = async (key: string, googleId: string, op: any, mailed: boolean) => {
    const i = key.indexOf(":"), prev = op.link && op.link.meta && typeof op.link.meta === "object" ? op.link.meta : {};
    const et = key.slice(0, i), eid = key.slice(i + 1), now = new Date().toISOString();
    const row = { agency_id: agencyId, kind: "event", entity_type: et, entity_id: eid, google_id: googleId, parent_google_id: calendarId,
      synced_hash: op.hash, meta: {}, updated_at: now };
    const state = { agency_id: agencyId, entity_type: et, entity_id: eid, gids: op.gids, gh: op.gh, fz: !!op.fz,
      sa: mailed ? Date.now() : (Number(prev.sa) || 0), updated_at: now };
    for (let k = 0; k < 2; k++) {                                     // одна повторная попытка: без записи следующий проход написал бы гостям ещё раз
      const [a, b] = await Promise.all([
        sb.from("gcal_event_state").upsert(state, { onConflict: "agency_id,entity_type,entity_id" }),
        sb.from("google_links").upsert(row, { onConflict: "agency_id,entity_type,entity_id,kind" }),
      ]);
      if (!a.error && !b.error) return;
    }
    n.failed++;
  };
  /* дневной лимит писем агентства: исчерпан — меняем молча (событие у гостей всё равно обновится) */
  const allow = async (op: any) => {
    const c = mailCount(op);
    if (!c) return op.send;
    const { data, error } = await sb.rpc("gcal_mail_quota", { p_agency: agencyId, p_n: c });
    return !error && data === true ? "all" : "none";
  };
  /* новое событие под своим номером; 409 — оно уже есть (параллельный проход или когда-то удалённое): правим его */
  const insert = async (op: any) => {
    const i = op.key.indexOf(":"), id = eventId(op.key.slice(0, i), op.key.slice(i + 1));
    const send = await allow(op);
    const ins = await gapi(token, evPath(calendarId) + "?sendUpdates=" + send, { method: "POST", body: JSON.stringify(id ? { ...op.ev, id } : op.ev) });
    if (ins.ok && ins.body?.id) { n.created++; await saveLink(op.key, String(ins.body.id), op, send === "all"); return; }
    if (ins.status === 409 && id) {
      const cur = await gapi(token, evPath(calendarId, id));
      const again = cur.ok && cur.body?.status === "cancelled" ? send : "none";   // живое уже приглашало — второго письма не шлём
      const up = await gapi(token, evPath(calendarId, id) + "?sendUpdates=" + again, { method: "PATCH", body: JSON.stringify(op.ev) });
      if (up.ok) { n.updated++; await saveLink(op.key, id, op, again === "all"); return; }
    }
    n.failed++;
  };

  for (const op of plan as any[]) {
    if (Date.now() > deadline) { n.timeout = true; break; }            // время вышло — остальное в следующий раз
    if (op.op === "skip") { n.skipped++; continue; }
    if (op.op === "insert") { await insert(op); continue; }
    if (op.wait) retryAt = Math.max(retryAt, Number(op.wait));
    if (op.op === "patch") {
      const send = await allow(op);
      const up = await gapi(token, evPath(calendarId, op.link.google_id) + "?sendUpdates=" + send, { method: "PATCH", body: JSON.stringify(op.ev) });
      if (up.ok) { n.updated++; await saveLink(op.key, String(op.link.google_id), op, send === "all"); continue; }
      if (up.status === 404 || up.status === 410) {               // события больше нет (календарь пересоздали) — заводим заново, как новое
        await dropLink(op.link);
        await insert({ ...op, link: { meta: { sa: Number(op.link.meta?.sa) || 0 } }, send: !op.fz && !op.wait && op.gids.length ? "all" : "none" });
      } else n.failed++;
      continue;
    }
    if (op.op === "delete") {                                       // записи нет или сняли срок
      const send = await allow(op);
      const del = await gapi(token, evPath(calendarId, op.link.google_id) + "?sendUpdates=" + send, { method: "DELETE" });
      if (del.ok || del.status === 404 || del.status === 410) { await dropLink(op.link); n.removed++; }
      else n.failed++;
    }
  }

  await sb.from("google_accounts").update({ last_sync_at: new Date().toISOString() }).eq("agency_id", agencyId);
  /* смена гостей отложена — вернуться к проекту, когда кончится окно (отметка новее взятой: очередь её не сотрёт) */
  if (retryAt) {
    const { error } = await sb.from("gcal_sync_queue").upsert({
      project_id: projectId, agency_id: agencyId, queued_at: new Date().toISOString(),
      next_at: new Date(retryAt + 5_000).toISOString(), attempts: 0, last_error: null,
    }, { onConflict: "project_id" });
    if (error) n.failed++;
  }
  /* Открываем сразу вид «Месяц»: дневной почти всегда пуст, и кажется, что синхронизация не сработала.
     Часть событий не прошла — календарь всё равно открываем, повтор будет сам (done:false держит проект в очереди). */
  return {
    ok: true, done: n.failed === 0 && !n.timeout, timeout: n.timeout, project: proj.name, subscribe: subscribeOf(calendarId),
    created: n.created, updated: n.updated, skipped: n.skipped, removed: n.removed, failed: n.failed, total: items.length,
    ...(n.failed || n.timeout ? { warning: "Часть событий не обновилась — повторим автоматически" } : {}),
  };
}

/* Синхронизация под арендой: занят другой проход — пропускаем (busy) */
async function syncLeased(agencyId: string, projectId: string, auth: Auth, deadline: number) {
  if (!(await lease(projectId))) return { ok: true, busy: true, done: false };
  try { return await syncProject(agencyId, projectId, auth, deadline); }
  catch (e) { console.error("[google-cal] sync", String((e as any)?.message || e).slice(0, 200)); return { ok: false, error: "сбой синхронизации" }; }
  finally { await release(projectId); }
}

// ─────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return J({ ok: true });
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "";

  if (!CLIENT_ID || !CLIENT_SECRET) return J({ error: "not_configured", message: "Не заданы GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET." }, 503);

  try {
    // ─── один проект — из интерфейса ───
    if (action === "sync_project") {
      const prof = await caller(req);
      if (!prof) return J({ error: "unauthorized" }, 401);
      let projectId = url.searchParams.get("project_id") || "";
      if (!projectId && req.method === "POST") { const b = await req.json().catch(() => ({})); projectId = String(b.project_id || ""); }
      if (!projectId) return J({ error: "project_id обязателен" }, 400);
      if (!(await canSee(prof.token, projectId))) return J({ error: "forbidden" }, 403);
      const t = await safeToken(String(prof.agency_id));
      if ("error" in t) return J({ ok: false, error: t.error });
      const r: any = await syncLeased(String(prof.agency_id), projectId, t, Date.now() + BUDGET_MS);
      if (r.busy) {                                                   // уже синхронизируется — отдаём ссылку на календарь, если он есть
        const { data: l } = await sb.from("google_links").select("google_id").eq("agency_id", prof.agency_id)
          .eq("entity_type", "project").eq("entity_id", projectId).eq("kind", "calendar").maybeSingle();
        return J(l ? { ok: true, busy: true, created: 0, updated: 0, removed: 0, subscribe: subscribeOf(String(l.google_id)) }
                   : { ok: false, error: "Синхронизация уже идёт — попробуйте через минуту" });
      }
      return J(r);
    }

    // ─── очередь: проекты, где что-то поменялось ───
    if (action === "sync_queue") {
      if (!(await cronOk(req))) return J({ error: "forbidden" }, 403);
      const deadline = Date.now() + BUDGET_MS, tok = tokenCache();
      /* gcal_take сразу берёт аренду на выданные проекты: параллельный вызов их не получит */
      const { data: rows, error } = await sb.rpc("gcal_take", { p_limit: QUEUE_BATCH, p_secs: LEASE_S });
      if (error) return J({ ok: false, error: "queue" }, 500);
      let done = 0, failed = 0, later = 0;
      for (const r of rows || []) {
        let res: any;
        if (Date.now() > deadline) res = { notTried: true };          // не дошли — строка ждёт следующего вызова без штрафа
        else {
          const t = await tok(String(r.agency_id));
          res = "error" in t ? { ok: false, error: t.error }
            : await syncProject(String(r.agency_id), String(r.project_id), t, deadline).catch((e) => {
                console.error("[google-cal] sync", String(e?.message || e).slice(0, 200));
                return { ok: false, error: "сбой синхронизации" };
              });
        }
        const what = queueOutcome(res);
        if (what === "delete") {
          /* удаляем ровно ту отметку, что взяли: если за время синхронизации проект снова поменяли, отметка новее — останется */
          await sb.from("gcal_sync_queue").delete().eq("project_id", r.project_id).eq("queued_at", r.queued_at);
          done++;
        } else if (what === "backoff") {
          const a = Number(r.attempts || 0) + 1;
          await sb.from("gcal_sync_queue").update({
            attempts: a, last_error: String(res.error || res.warning || "ошибка").slice(0, 200),
            next_at: new Date(Date.now() + Math.min(60, 2 ** a) * 60_000).toISOString(),
          }).eq("project_id", r.project_id).eq("queued_at", r.queued_at);
          failed++;
        } else later++;
        await release(String(r.project_id));
      }
      return J({ ok: true, picked: (rows || []).length, done, failed, later });
    }

    // ─── все открытые проекты — раз в час ───
    if (action === "sync_all") {
      if (!(await cronOk(req))) return J({ error: "forbidden" }, 403);
      const deadline = Date.now() + BUDGET_MS, tok = tokenCache();
      const { data: accounts, error } = await sb.from("google_accounts").select("agency_id").eq("status", "active");
      if (error) return J({ ok: false }, 500);
      let projects = 0, synced = 0, failed = 0, busy = 0;
      /* в случайном порядке: если времени не хватит, недоделанными каждый час будут разные агентства и проекты */
      const shuffle = <T,>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      for (const a of shuffle([...(accounts || [])])) {
        const t = await tok(String(a.agency_id));
        if ("error" in t) { failed++; continue; }                        // подключение сломано — проекты этого агентства не трогаем
        /* статусы фильтруем у себя: not.in у PostgREST капризен и молча отдавал пустой список */
        const all = await readAll(() => sb.from("projects").select("id,status").eq("agency_id", a.agency_id));
        if (!all) { failed++; continue; }
        const open = shuffle(all.filter((p: any) => !TERMINAL.includes(String(p.status || ""))));
        projects += open.length;
        for (const p of open) {
          if (Date.now() > deadline) break;
          const r: any = await syncLeased(String(a.agency_id), String(p.id), t, deadline);   // сбой одного проекта не останавливает остальные
          if (r.busy) busy++; else if (r.ok) synced++; else failed++;
        }
      }
      return J({ ok: true, accounts: (accounts || []).length, projects, synced, busy, failed });
    }

    // ─── ссылка на календарь проекта ───
    if (action === "calendar_link") {
      const prof = await caller(req);
      if (!prof) return J({ error: "unauthorized" }, 401);
      const projectId = url.searchParams.get("project_id") || "";
      if (!projectId || !(await canSee(prof.token, projectId))) return J({ connected: false });
      const { data: l } = await sb.from("google_links").select("google_id")
        .eq("agency_id", prof.agency_id).eq("entity_type", "project").eq("entity_id", projectId)
        .eq("kind", "calendar").maybeSingle();
      if (!l) return J({ connected: false });
      return J({ connected: true, subscribe: subscribeOf(String(l.google_id)) });
    }

    /* Прежнее «share» (открыть календарь проекта команде) убрано: кабинет его не вызывал, а адреса брались
       из входа в кабинет (…triada.app), которых в Google нет. Задачи доходят до людей приглашениями. */
    return J({ error: "unknown action" }, 400);
  } catch (e) {
    console.error("[google-cal]", String(e).slice(0, 300));
    return J({ error: "internal" }, 500);
  }
});
