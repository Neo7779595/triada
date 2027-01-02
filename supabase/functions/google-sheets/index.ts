// TRIADA · google-sheets — таблицы проекта ↔ Google.
//
// Проект ведёт несколько таблиц: контент-план, конкурентный анализ,
// исследования. Каждая таблица — отдельный документ Google со своим доступом:
// план клиенту показываем, внутреннюю кухню нет. Листы внутри таблицы — её
// вкладки, обычно месяцы. Поделить доступ внутри одного документа нельзя,
// поэтому граница доступа и граница таблицы — одно и то же.
//
// Связь двусторонняя, но всегда по явной кнопке: «Выгрузить» перезаписывает
// документ данными таблицы, «Загрузить» — наоборот, одну вкладку. Фоновой
// синхронизации нет намеренно: при одновременной правке с двух сторон любая
// автоматика молча затирает чью-то работу, и человек узнаёт об этом последним.
//
// Таблицу создаёт само приложение, в папке проекта на Диске агентства.
// Чужие таблицы по ссылке не подключаем: для этого нужен широкий доступ
// ко всему Диску, а разрешение drive.file намеренно узкое — приложение видит
// только то, что создало само. Заодно не трогаем состав разрешений, пока
// заявка на проверку в Google на рассмотрении.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { clip, inputs, multipart, planGrid } from "./plan.mjs";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID") || "";
const CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const DRIVE = "https://www.googleapis.com/drive/v3";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const SHEET_MIME = "application/vnd.google-apps.spreadsheet";

/* Потолки. Не про производительность Google, а про наш интерфейс: лист
   на десять тысяч строк в браузере всё равно не откроешь, а вот память
   вкладке он съест. Лучше честно сказать, что взяли первые N. */
const MAX_ROWS = 2000;
const MAX_COLS = 60;
/* Вкладок в одном документе — по числу месяцев с запасом. */
const MAX_TABS = 36;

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

// ─────────────────────────────────────────── доступ
async function caller(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data: u } = await sb.auth.getUser(token);
  if (!u?.user) return null;
  const { data: prof } = await sb.from("profiles")
    .select("id,agency_id,role,is_director,is_pm,permissions")
    .eq("id", u.user.id).is("archived_at", null).maybeSingle();
  return prof?.agency_id ? prof : null;
}

/** Проект обязан принадлежать агентству вызывающего — иначе чужой контент-план. */
async function ownProject(agencyId: string, projectId: string) {
  const { data } = await sb.from("projects")
    .select("id,name").eq("id", projectId).eq("agency_id", agencyId).maybeSingle();
  return data || null;
}

/** Свежий access-токен агентства (та же схема, что в google-drive). */
async function accessToken(agencyId: string): Promise<{ token: string } | { error: string }> {
  const { data: acc } = await sb.from("google_accounts")
    .select("id,access_token,refresh_token,expires_at,status")
    .eq("agency_id", agencyId).eq("status", "active").limit(1).maybeSingle();
  if (!acc) return { error: "Google не подключён — раздел «Интеграции»" };

  const fresh = acc.expires_at && new Date(acc.expires_at).getTime() - Date.now() > 60000;
  if (fresh && acc.access_token) return { token: String(acc.access_token) };
  if (!acc.refresh_token) return { error: "Нет refresh-токена, нужно переподключить Google" };

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
      refresh_token: String(acc.refresh_token), grant_type: "refresh_token",
    }).toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    const dead = String(j.error || "") === "invalid_grant";
    await sb.from("google_accounts").update({
      status: dead ? "revoked" : "error",
      last_error: String(j.error_description || j.error || "не удалось обновить токен"),
      updated_at: new Date().toISOString(),
    }).eq("id", acc.id);
    return { error: dead ? "Доступ к Google отозван — подключите заново" : "Не удалось обновить токен Google" };
  }
  await sb.from("google_accounts").update({
    access_token: j.access_token,
    expires_at: new Date(Date.now() + (Number(j.expires_in) || 3600) * 1000).toISOString(),
    status: "active", last_error: null, updated_at: new Date().toISOString(),
  }).eq("id", acc.id);
  return { token: String(j.access_token) };
}

async function api(base: string, token: string, path: string, init: RequestInit = {}) {
  const r = await fetch(base + path, {
    ...init,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const txt = await r.text();
  let body: any = null;
  try { body = txt ? JSON.parse(txt) : null; } catch (_) { body = { raw: txt }; }
  return { ok: r.ok, status: r.status, body };
}
const drive = (t: string, p: string, i: RequestInit = {}) => api(DRIVE, t, p, i);
const sheets = (t: string, p: string, i: RequestInit = {}) => api(SHEETS, t, p, i);

const gerr = (r: any, fallback: string) =>
  String(r?.body?.error?.message || r?.body?.error?.status || fallback);

/* Отдельный случай: в проекте Google Cloud не включён Sheets API. Google отвечает
   длинным английским текстом со ссылкой внутри — читать его человеку незачем.
   Достаём ссылку и отдаём понятный ответ, интерфейс покажет его окном с кнопкой. */
const ENABLE_FALLBACK = "https://console.cloud.google.com/apis/library/sheets.googleapis.com";
function apiDisabledUrl(r: any): string | null {
  const det = r?.body?.error?.details;
  if (Array.isArray(det)) {
    for (const d of det) {
      if (String(d?.reason || "") === "SERVICE_DISABLED") {
        return String(d?.metadata?.activationUrl || ENABLE_FALLBACK);
      }
    }
  }
  const m = String(r?.body?.error?.message || "");
  if (/has not been used in project|API .*(is )?disabled/i.test(m)) {
    const link = /(https?:\/\/\S+?)(?=\s|$)/.exec(m);
    return link ? link[1] : ENABLE_FALLBACK;
  }
  return null;
}
function sheetFail(r: any, fallback: string) {
  const url = apiDisabledUrl(r);
  if (url) {
    return {
      ok: false, code: "api_disabled", enable_url: url,
      error: "В проекте Google Cloud не включён Google Sheets API",
    };
  }
  return { ok: false, error: fallback + ": " + gerr(r, String(r.status)) };
}

// ─────────────────────────────────────────── связь «таблица ↔ документ»
/* Ключ связи — таблица проекта: один документ Google на таблицу, листы внутри
   него становятся вкладками. */
const linkKey = (projectId: string, bookId: string) => String(projectId) + ":" + String(bookId);

async function readLink(agencyId: string, projectId: string, bookId: string) {
  const { data } = await sb.from("google_links").select("*")
    .eq("agency_id", agencyId).eq("kind", "sheet")
    .eq("entity_type", "cp_book").eq("entity_id", linkKey(projectId, bookId)).maybeSingle();
  return data || null;
}
async function saveLink(agencyId: string, projectId: string, bookId: string, googleId: string, meta: unknown) {
  await sb.from("google_links").upsert({
    agency_id: agencyId, kind: "sheet", entity_type: "cp_book",
    entity_id: linkKey(projectId, bookId), google_id: googleId,
    parent_google_id: null, meta, updated_at: new Date().toISOString(),
  }, { onConflict: "agency_id,entity_type,entity_id,kind" });
}
async function dropLink(agencyId: string, projectId: string, bookId: string) {
  await sb.from("google_links").delete()
    .eq("agency_id", agencyId).eq("kind", "sheet")
    .eq("entity_type", "cp_book").eq("entity_id", linkKey(projectId, bookId));
}

/** Жив ли документ: его могли удалить руками или отправить в корзину. */
async function alive(token: string, fileId: string) {
  const r = await drive(token, "/files/" + encodeURIComponent(fileId) + "?fields=id,name,trashed,webViewLink");
  if (!r.ok || !r.body?.id || r.body.trashed) return null;
  return { id: String(r.body.id), name: String(r.body.name || ""), url: String(r.body.webViewLink || "") };
}

/** Папка проекта на Диске — кладём документ рядом с остальными файлами проекта. */
async function projectFolder(agencyId: string, projectId: string) {
  const { data } = await sb.from("google_links").select("google_id")
    .eq("agency_id", agencyId).eq("kind", "folder")
    .eq("entity_type", "project").eq("entity_id", String(projectId)).maybeSingle();
  return data?.google_id ? String(data.google_id) : null;
}

// ─────────────────────────────────────────── значения
/* Клетка в Google — всегда строка. Флажок пишем словом: галочку в Google
   пришлось бы ставить отдельным запросом на форматирование, а читаться
   она всё равно будет как TRUE/FALSE. Слово понятнее и человеку. */
const YES = "ДА";

function cellOut(col: any, raw: unknown): string {
  if (raw == null) return "";
  /* «Статус публикации» держит либо признак, либо ссылку на опубликованный
     материал. Ссылку и отдаём — она и значит «опубликовано», и ведёт куда надо. */
  if (col?.sys === "pub") {
    if (typeof raw === "string" && raw.trim()) return raw.trim();
    return raw ? YES : "";
  }
  if (col?.type === "check") return raw ? YES : "";
  /* Сценарий хранится как идентификатор документа — в таблице от него толку нет.
     Пишем адрес: он и открывается, и читается. Обратно колонку не тянем. */
  if (col?.type === "doc") {
    const id = String(raw).trim();
    return id ? "https://docs.google.com/document/d/" + id + "/edit" : "";
  }
  return String(raw);
}

/** Вкладки документа. Название и размер у каждой свои, gid — постоянный. */
async function tabsOf(token: string, ssId: string) {
  const r = await sheets(token, "/" + encodeURIComponent(ssId) +
    "?fields=sheets.properties(sheetId,title,index,gridProperties(rowCount,columnCount))");
  if (!r.ok) return { fail: sheetFail(r, "Не удалось прочитать документ") };
  const list = (r.body?.sheets || []).map((s: any) => ({
    id: Number(s?.properties?.sheetId),
    title: String(s?.properties?.title || ""),
    rows: Number(s?.properties?.gridProperties?.rowCount || 1000),
    cols: Number(s?.properties?.gridProperties?.columnCount || 26),
  }));
  if (!list.length) return { fail: { ok: false, error: "В документе нет ни одной вкладки" } };
  return { list };
}
/* Диапазон в A1. Без адреса — вся вкладка целиком: так не упрёмся в границы
   сетки, а они у каждой вкладки свои. */
const range = (tab: string, a1?: string) =>
  "'" + String(tab).replace(/'/g, "''") + "'" + (a1 ? "!" + a1 : "");

/** Значения одного листа платформы — прямоугольник со строкой заголовков. */
function gridOf(sheet: any): string[][] {
  const cols = (Array.isArray(sheet?.cols) ? sheet.cols : []).slice(0, MAX_COLS);
  const rows = (Array.isArray(sheet?.rows) ? sheet.rows : []).slice(0, MAX_ROWS);
  const out: string[][] = [cols.map((c: any) => String(c?.name || ""))];
  for (const r of rows) out.push(cols.map((c: any) => cellOut(c, r?.c ? r.c[c.id] : "")));
  return out;
}

// ─────────────────────────────────────────── контент-план по шаблону владельца (02.01.2027)
/* При первом открытии «Контент-плана» у проекта появляется своя копия шаблона: план, дашборд, KPI, справочник, расчёты.
   Копию делаем загрузкой файла content-plan.xlsx с переводом в Google Таблицу: скопировать чужую таблицу по ссылке разрешение
   drive.file не даёт, а созданный нами файл — наш. Формулы, списки, подсветку и графики Google при этом восстанавливает.
   Дальше план ведут только в Google, кабинет его читает (action=read) — для IG отчёта и для бота. Выгрузка поверх такого
   документа запрещена: она стёрла бы формулы. */
const PLAN = "Контент-план", REF = "Справочник", DASH = "Дашборд", PLAN_ROWS = 2002;
const TPL = /^https?:/.test(import.meta.url) ? new URL("./content-plan.xlsx", import.meta.url).href
  : "https://raw.githubusercontent.com/Neo7779595/triada/main/supabase/functions/google-sheets/content-plan.xlsx";
const planDone = (file: { id: string; name: string; url: string }, gid: number | null, created: boolean) => ({
  ok: true, tpl: true, created, spreadsheet_id: file.id, name: file.name, gid,
  url: file.url || ("https://docs.google.com/spreadsheets/d/" + file.id) });
async function plan(agencyId: string, projectId: string, bookId: string, rows: unknown, who: string) {
  const t = await accessToken(agencyId);
  if ("error" in t) return { ok: false, error: t.error };
  const token = t.token, proj = await ownProject(agencyId, projectId);
  if (!proj) return { ok: false, error: "Проект не найден" };
  const link = await readLink(agencyId, projectId, bookId);
  if (link?.google_id) {
    const was = await alive(token, String(link.google_id));
    if (was) return planDone(was, (link.meta as any)?.gid ?? null, false);
    await dropLink(agencyId, projectId, bookId);
  }
  const src = await fetch(TPL);
  if (!src.ok) return { ok: false, error: "Шаблон контент-плана не открылся, попробуйте ещё раз" };
  const parent = await projectFolder(agencyId, projectId);
  const body = multipart({ name: String(proj.name || "Проект") + " · " + PLAN, mimeType: SHEET_MIME, ...(parent ? { parents: [parent] } : {}) }, new Uint8Array(await src.arrayBuffer()));
  const up = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": body.type }, body: body.bytes });
  const made = await up.json().catch(() => ({}));
  if (!up.ok || !made?.id) return { ok: false, error: "Не удалось создать таблицу: " + gerr({ body: made }, String(up.status)) };
  const file = { id: String(made.id), name: String(made.name || ""), url: String(made.webViewLink || "") };
  const wipe = async () => { try { await drive(token, "/files/" + encodeURIComponent(file.id), { method: "DELETE" }); } catch (_) { /* не критично */ } };
  const tt = await tabsOf(token, file.id);
  if ("fail" in tt) { await wipe(); return tt.fail; }
  const tab = tt.list.find((x) => x.title === PLAN), dash = tt.list.find((x) => x.title === DASH);
  if (!tab) { await wipe(); return { ok: false, error: "В шаблоне нет листа «" + PLAN + "»" }; }
  /* план могли открыть двое разом: связь одна, второй документ убираем и отдаём первый */
  const ins = await sb.from("google_links").insert({ agency_id: agencyId, kind: "sheet", entity_type: "cp_book", entity_id: linkKey(projectId, bookId), google_id: file.id,
    parent_google_id: null, meta: { tpl: 1, gid: tab.id, book_name: PLAN, project_name: proj.name, created_by: who }, updated_at: new Date().toISOString() });
  if (ins.error) {
    await wipe();
    const now = await readLink(agencyId, projectId, bookId), first = now?.google_id ? await alive(token, String(now.google_id)) : null;
    return first ? planDone(first, (now!.meta as any)?.gid ?? null, false) : { ok: false, error: "Не удалось запомнить таблицу, попробуйте ещё раз" };
  }
  /* название проекта — в шапку дашборда; строки, которые успели вписать в кабинете, пока Google не был подключён, — в план */
  const data: unknown[] = inputs(rows, PLAN, PLAN_ROWS);
  if (dash) data.push({ range: range(DASH, "B2"), values: [[clip(proj.name, 80)]] });
  const put = await sheets(token, "/" + encodeURIComponent(file.id) + "/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }) });
  if (!put.ok) console.warn("plan values", gerr(put, String(put.status)));
  if (dash) await sheets(token, "/" + encodeURIComponent(file.id) + ":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [
    { repeatCell: { range: { sheetId: dash.id, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 1, endColumnIndex: 2 },
      cell: { userEnteredFormat: { textFormat: { bold: true, fontSize: 14, foregroundColor: { red: 1, green: 1, blue: 1 } }, verticalAlignment: "MIDDLE", wrapStrategy: "OVERFLOW_CELL" } },
      fields: "userEnteredFormat(textFormat,verticalAlignment,wrapStrategy)" } }] }) });
  try { await grantTeam(token, file.id, agencyId); } catch (_) { /* доступ команды не должен ронять создание */ }
  return planDone(file, tab.id, true);
}
/** План целиком, как он виден в таблице: строка заголовков и заполненные строки; из «Справочника» — подписчики. */
async function read(agencyId: string, projectId: string, bookId: string) {
  const t = await accessToken(agencyId);
  if ("error" in t) return { ok: false, error: t.error };
  if (!(await ownProject(agencyId, projectId))) return { ok: false, error: "Проект не найден" };
  const link = await readLink(agencyId, projectId, bookId);
  if (!link?.google_id) return { ok: false, code: "no_plan", error: "У проекта ещё нет таблицы — откройте вкладку «Контент-план»" };
  const q = [range(PLAN, "A1:AZ" + PLAN_ROWS), range(REF, "G1:J12")].map((x) => "ranges=" + encodeURIComponent(x)).join("&");
  const r = await sheets(t.token, "/" + encodeURIComponent(String(link.google_id)) + "/values:batchGet?" + q + "&valueRenderOption=FORMATTED_VALUE");
  if (!r.ok) {
    if (!(await alive(t.token, String(link.google_id)))) { await dropLink(agencyId, projectId, bookId); return { ok: false, code: "gone", error: "Таблицу удалили в Google. Откройте «Контент-план» — появится новая" }; }
    return sheetFail(r, "Не удалось прочитать таблицу");
  }
  const V = r.body?.valueRanges || [], g = planGrid(V[0]?.values);
  if (!g) return { ok: false, error: "В таблице не нашёлся лист «" + PLAN + "» с колонками «Дата» и «Охват»" };
  return { ok: true, spreadsheet_id: String(link.google_id), gid: (link.meta as any)?.gid ?? null, header: g.header, rows: g.rows, ref: V[1]?.values || [] };
}

// ─────────────────────────────────────────── действия
/** Выгрузка: таблица проекта → документ Google. Каждый лист платформы — своя
    вкладка. Вкладки, которых у нас уже нет, не трогаем: лишняя вкладка
    безобиднее потерянных данных, а удалять чужую работу молча нельзя. */
async function push(agencyId: string, projectId: string, book: any, who: string) {
  const t = await accessToken(agencyId);
  if ("error" in t) return { ok: false, error: t.error };
  const token = t.token;

  const proj = await ownProject(agencyId, projectId);
  if (!proj) return { ok: false, error: "Проект не найден" };

  const bookId = String(book?.id || "");
  if (!bookId) return { ok: false, error: "Не передана таблица" };
  const list = (Array.isArray(book?.sheets) ? book.sheets : []).slice(0, MAX_TABS);
  if (!list.length) return { ok: false, error: "В таблице нет ни одного листа" };
  if (!list.some((s: any) => Array.isArray(s?.cols) && s.cols.length)) {
    return { ok: false, error: "В листах нет ни одной колонки" };
  }

  const title = String(proj.name || "Проект") + " · " + String(book?.name || "Таблица");

  // 1. Находим существующий документ или заводим новый
  const link = await readLink(agencyId, projectId, bookId);
  if ((link?.meta as any)?.tpl) return { ok: false, error: "Этот план ведётся в Google: выгрузка поверх него стёрла бы формулы и графики" };
  let file = link?.google_id ? await alive(token, String(link.google_id)) : null;
  let created = false;
  if (!file) {
    const parent = await projectFolder(agencyId, projectId);
    const body: Record<string, unknown> = { name: title, mimeType: SHEET_MIME };
    if (parent) body.parents = [parent];
    const r = await drive(token, "/files?fields=id,name,webViewLink", { method: "POST", body: JSON.stringify(body) });
    if (!r.ok) return { ok: false, error: "Не удалось создать документ: " + gerr(r, String(r.status)) };
    file = { id: String(r.body.id), name: String(r.body.name || title), url: String(r.body.webViewLink || "") };
    created = true;
  } else if (file.name !== title) {
    // таблицу переименовали у нас — приводим название файла в порядок
    await drive(token, "/files/" + encodeURIComponent(file.id) + "?fields=id", { method: "PATCH", body: JSON.stringify({ name: title }) });
    file.name = title;
  }

  const doc = file;
  const fill = async (): Promise<Record<string, unknown>> => {
    const tt = await tabsOf(token, doc.id);
    if ("fail" in tt) return tt.fail;
    const tabs = tt.list;

    /* 2. Сопоставляем листы с вкладками. Сначала по gid — он переживает
       переименование с обеих сторон. Потом по названию. Чего нет — заводим. */
    /* Названия вкладок в документе обязаны быть разными, а у нас два листа
       вполне могут называться «Июль 2026». Разводим заранее — иначе Google
       откажется создавать вторую, и весь документ останется недописанным. */
    const taken = new Set<string>();
    const wanted = list.map((s: any) => {
      const base = (String(s?.name || "Лист").trim() || "Лист").slice(0, 90);
      let t = base, n = 2;
      while (taken.has(t)) t = base.slice(0, 84) + " (" + (n++) + ")";
      taken.add(t);
      return t;
    });

    const used = new Set<number>();
    const plan = list.map((s: any, i: number) => {
      const want = wanted[i];
      let tab = (s?.gid != null) ? tabs.find((x) => x.id === Number(s.gid) && !used.has(x.id)) : undefined;
      if (!tab) tab = tabs.find((x) => x.title === want && !used.has(x.id));
      if (tab) used.add(tab.id);
      return { sheet: s, title: want, tab, grid: gridOf(s) };
    });

    /* Новый документ приходит с одной пустой вкладкой. Её отдаём первому листу,
       вместо того чтобы добавлять свою и оставлять чужую висеть. */
    const spare = tabs.filter((x) => !used.has(x.id));
    if (created && spare.length) {
      const orphan = plan.find((p) => !p.tab);
      if (orphan) { orphan.tab = spare.shift(); used.add(orphan.tab!.id); }
    }

    const pre: unknown[] = [];
    plan.forEach((p) => {
      const needRows = p.grid.length + 1, needCols = Math.max(1, p.grid[0]?.length || 1);
      if (!p.tab) {
        pre.push({ addSheet: { properties: { title: p.title, gridProperties: { rowCount: Math.max(200, needRows), columnCount: Math.max(26, needCols) } } } });
        return;
      }
      if (p.tab.title !== p.title) {
        pre.push({ updateSheetProperties: { properties: { sheetId: p.tab.id, title: p.title }, fields: "title" } });
      }
      if (p.tab.rows < needRows || p.tab.cols < needCols) {
        pre.push({ updateSheetProperties: {
          properties: { sheetId: p.tab.id, gridProperties: { rowCount: Math.max(p.tab.rows, needRows), columnCount: Math.max(p.tab.cols, needCols) } },
          fields: "gridProperties.rowCount,gridProperties.columnCount" } });
      }
    });
    if (pre.length) {
      const r = await sheets(token, "/" + encodeURIComponent(doc.id) + ":batchUpdate", {
        method: "POST", body: JSON.stringify({ requests: pre }),
      });
      if (!r.ok) return sheetFail(r, "Не удалось подготовить вкладки");
      /* Ответ на addSheet приносит gid новой вкладки — только по нему её потом
         и найдёшь, названия меняются. */
      const replies = (r.body?.replies || []).map((x: any) => x?.addSheet?.properties).filter(Boolean);
      let i = 0;
      plan.forEach((p) => {
        if (p.tab) return;
        const np = replies[i++];
        if (np) p.tab = { id: Number(np.sheetId), title: String(np.title || p.title), rows: 0, cols: 0 };
      });
      /* Переименованные вкладки в памяти остались под прежним названием. Дальше
         по нему собираются диапазоны — а такой вкладки в документе уже нет, и
         Google отвечает «Unable to parse range». */
      plan.forEach((p) => { if (p.tab) p.tab.title = p.title; });
    }
    const ready = plan.filter((p) => !!p.tab);
    if (!ready.length) return { ok: false, error: "Не удалось создать вкладки в документе" };

    // 3. Чистим и пишем заново — иначе удалённые у нас строки остались бы в Google
    const clr = await sheets(token, "/" + encodeURIComponent(doc.id) + "/values:batchClear", {
      method: "POST", body: JSON.stringify({ ranges: ready.map((p) => range(p.tab!.title)) }),
    });
    if (!clr.ok) return sheetFail(clr, "Не удалось очистить документ");

    const put = await sheets(token, "/" + encodeURIComponent(doc.id) + "/values:batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "USER_ENTERED",
        data: ready.map((p) => ({ range: range(p.tab!.title, "A1"), values: p.grid })),
      }),
    });
    if (!put.ok) return sheetFail(put, "Не удалось записать данные");

    /* 4. Оформление. Шапка жирная и закреплённая — вкладки листают, а не смотрят
       первый экран. Датам жёстко задаём формат дд.ММ.гггг: иначе Google покажет их
       по языку аккаунта, и при обратной загрузке 07.08 и 08.07 не различить. */
    const fmt: unknown[] = [];
    ready.forEach((p) => {
      const gid = p.tab!.id;
      fmt.push({ updateSheetProperties: { properties: { sheetId: gid, gridProperties: { frozenRowCount: 1 } }, fields: "gridProperties.frozenRowCount" } });
      fmt.push({ repeatCell: { range: { sheetId: gid, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: "userEnteredFormat.textFormat.bold" } });
      const cols = (Array.isArray(p.sheet?.cols) ? p.sheet.cols : []).slice(0, MAX_COLS);
      cols.forEach((c: any, i: number) => {
        if (c?.type !== "date") return;
        fmt.push({ repeatCell: {
          range: { sheetId: gid, startRowIndex: 1, startColumnIndex: i, endColumnIndex: i + 1 },
          cell: { userEnteredFormat: { numberFormat: { type: "DATE", pattern: "dd.MM.yyyy" } } },
          fields: "userEnteredFormat.numberFormat" } });
      });
      if (created && cols.length) {
        fmt.push({ autoResizeDimensions: { dimensions: { sheetId: gid, dimension: "COLUMNS", startIndex: 0, endIndex: cols.length } } });
      }
    });
    if (fmt.length) {
      await sheets(token, "/" + encodeURIComponent(doc.id) + ":batchUpdate", {
        method: "POST", body: JSON.stringify({ requests: fmt }),
      });
    }

    const tabMap: Record<string, number> = {};
    ready.forEach((p) => { tabMap[String(p.sheet?.id || "")] = p.tab!.id; });

    /* Раздаём доступ команде на каждой выгрузке: людей в агентстве прибавляется,
       почты в профилях появляются позже — разовая выдача при создании оставила
       бы новичков за дверью. Уже выданное не переспрашиваем, так что это дёшево. */
    let team = { granted: 0, team: 0, failed: [] as string[] };
    try { team = await grantTeam(token, doc.id, agencyId); } catch (_) { /* доступ команды не должен ронять выгрузку */ }

    const meta = {
      ...((link?.meta as Record<string, unknown>) || {}),
      book_name: String(book?.name || ""), project_name: proj.name,
      pushed_at: new Date().toISOString(), pushed_by: who,
      tabs: ready.length,
    };
    await saveLink(agencyId, projectId, bookId, doc.id, meta);

    return {
      ok: true, created, url: doc.url || ("https://docs.google.com/spreadsheets/d/" + doc.id),
      spreadsheet_id: doc.id, name: doc.name, tabs: tabMap, sheets: ready.length, team,
      rows: ready.reduce((a, p) => a + Math.max(0, p.grid.length - 1), 0),
      truncated: (Array.isArray(book?.sheets) && book.sheets.length > MAX_TABS)
        || list.some((s: any) => (Array.isArray(s?.rows) && s.rows.length > MAX_ROWS) || (Array.isArray(s?.cols) && s.cols.length > MAX_COLS)),
    };
  };

  const res = await fill();
  /* Документ завели, а записать не смогли — убираем за собой. Иначе на Диске
     копятся пустые файлы с одинаковым названием, и человек не понимает,
     какой из них рабочий. Удаляем только то, что сами сейчас и создали. */
  if (!res.ok && created) {
    try { await drive(token, "/files/" + encodeURIComponent(doc.id), { method: "DELETE" }); } catch (_) { /* не критично */ }
  }
  return res;
}

/** Загрузка: одна вкладка документа → лист платформы. Возвращаем сырой
    прямоугольник, раскладывать по колонкам будет интерфейс — он знает про
    типы и опции. */
async function pull(agencyId: string, projectId: string, bookId: string, gid: number | null, title: string) {
  const t = await accessToken(agencyId);
  if ("error" in t) return { ok: false, error: t.error };
  const token = t.token;

  if (!(await ownProject(agencyId, projectId))) return { ok: false, error: "Проект не найден" };

  const link = await readLink(agencyId, projectId, bookId);
  if (!link?.google_id) return { ok: false, error: "Документ ещё не создан — сначала выгрузите таблицу в Google" };

  const file = await alive(token, String(link.google_id));
  if (!file) {
    await dropLink(agencyId, projectId, bookId);
    return { ok: false, error: "Документ удалён в Google. Связь снята — выгрузите таблицу заново." };
  }

  const tt = await tabsOf(token, file.id);
  if ("fail" in tt) return tt.fail;
  /* Ищем вкладку по gid, а если его ещё нет — по названию листа. Молча брать
     первую нельзя: в документе их столько же, сколько месяцев. */
  let tab = (gid != null) ? tt.list.find((x) => x.id === Number(gid)) : undefined;
  if (!tab && title) tab = tt.list.find((x) => x.title === title);
  if (!tab) return { ok: false, error: "В документе нет вкладки «" + (title || gid) + "». Выгрузите таблицу заново." };

  /* Числа берём как числа (UNFORMATTED_VALUE), а даты — строкой в формате самой
     ячейки (FORMATTED_STRING). Формат мы задали при выгрузке, так что дата всегда
     придёт как дд.ММ.гггг, независимо от языка аккаунта. */
  const r = await sheets(token, "/" + encodeURIComponent(file.id) + "/values/" +
    encodeURIComponent(range(tab.title)) +
    "?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING");
  if (!r.ok) return sheetFail(r, "Не удалось прочитать вкладку");

  const grid: string[][] = Array.isArray(r.body?.values) ? r.body.values : [];
  if (!grid.length) return { ok: false, error: "Вкладка пуста — в ней нет даже строки заголовков" };

  const header = (grid[0] || []).slice(0, MAX_COLS).map((v: any) => String(v == null ? "" : v).trim());
  const body = grid.slice(1, MAX_ROWS + 1).map((row) => {
    const out: string[] = [];
    for (let i = 0; i < header.length; i++) out.push(String(row?.[i] == null ? "" : row[i]));
    return out;
  });

  await saveLink(agencyId, projectId, bookId, file.id, {
    ...(link.meta || {}), pulled_at: new Date().toISOString(),
  });

  return {
    ok: true, url: file.url, spreadsheet_id: file.id, name: file.name,
    gid: tab.id, tab: tab.title, header, rows: body, yes: YES,
    truncated: grid.length > MAX_ROWS + 1 || (grid[0] || []).length > MAX_COLS,
  };
}

/* ─────────────────────────────────────────── доступ команды
   Документ создаёт аккаунт агентства, и по умолчанию видит его только он.
   Сотрудник открывает таблицу в платформе своим Google — и упирается в
   «Нет доступа», хотя работать с планом обязан. Поэтому каждый раз, когда
   мы трогаем документ, раздаём команде право редактировать.
   Берём только те адреса, которые сотрудники сами указали в профиле:
   догадываться, каким Google человек пользуется, нельзя. */
function _mail(v: unknown): string {
  const e = String(v ?? "").trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : "";
}
async function teamEmails(agencyId: string): Promise<string[]> {
  const { data } = await sb.from("profiles")
    .select("google_email")
    .eq("agency_id", agencyId).is("archived_at", null).neq("role", "client");
  const out = new Set<string>();
  (data || []).forEach((p: any) => { const e = _mail(p?.google_email); if (e) out.add(e); });
  return [...out];
}
async function grantTeam(token: string, fileId: string, agencyId: string) {
  const emails = await teamEmails(agencyId);
  if (!emails.length) return { granted: 0, team: 0, failed: [] as string[] };
  const base = "/files/" + encodeURIComponent(fileId) + "/permissions";
  /* Уже выданное не трогаем: повторная выдача — лишний запрос и лишнее письмо. */
  const cur = await drive(token, base + "?fields=permissions(id,type,role,emailAddress)");
  const KEEP = new Set(["writer", "owner", "organizer", "fileOrganizer"]);
  const have = new Set<string>();
  (cur.body?.permissions || []).forEach((p: any) => {
    const e = _mail(p?.emailAddress);
    if (e && KEEP.has(String(p?.role || ""))) have.add(e);
  });
  let granted = 0; const failed: string[] = [];
  for (const e of emails) {
    if (have.has(e)) continue;
    const body = JSON.stringify({ type: "user", role: "writer", emailAddress: e });
    let r = await drive(token, base + "?fields=id&sendNotificationEmail=false", { method: "POST", body });
    /* Без уведомления Google отказывается делиться с адресом, за которым нет
       аккаунта Google. Тогда шлём приглашение — человек примет его сам. */
    if (!r.ok) r = await drive(token, base + "?fields=id&sendNotificationEmail=true", { method: "POST", body });
    if (r.ok) granted++; else failed.push(e);
  }
  return { granted, team: emails.length, failed };
}
/** То же самое по кнопке — для документа, который завели раньше. */
async function shareToTeam(agencyId: string, projectId: string, bookId: string) {
  const t = await accessToken(agencyId);
  if ("error" in t) return { ok: false, error: t.error };
  const token = t.token;
  if (!(await ownProject(agencyId, projectId))) return { ok: false, error: "Проект не найден" };
  const link = await readLink(agencyId, projectId, bookId);
  if (!link?.google_id) return { ok: false, error: "Документ ещё не создан — сначала выгрузите таблицу в Google" };
  const file = await alive(token, String(link.google_id));
  if (!file) {
    await dropLink(agencyId, projectId, bookId);
    return { ok: false, error: "Документ удалён в Google. Связь снята — выгрузите таблицу заново." };
  }
  const res = await grantTeam(token, file.id, agencyId);
  return { ok: true, ...res, spreadsheet_id: file.id, url: file.url };
}

/** Показать таблицу клиенту. У клиента аккаунта Google обычно нет вовсе,
    поэтому единственный работающий вариант — доступ по ссылке на чтение.
    Доступ выдаётся на документ целиком: поделить вкладки внутри него нельзя,
    поэтому конкурентов и внутреннюю кухню держат в отдельной таблице. */
async function shareToClient(agencyId: string, projectId: string, bookId: string, on: boolean) {
  const t = await accessToken(agencyId);
  if ("error" in t) return { ok: false, error: t.error };
  const token = t.token;

  if (!(await ownProject(agencyId, projectId))) return { ok: false, error: "Проект не найден" };

  const link = await readLink(agencyId, projectId, bookId);
  if (!link?.google_id) return { ok: false, error: "Документ ещё не создан — сначала выгрузите таблицу в Google" };

  const file = await alive(token, String(link.google_id));
  if (!file) {
    await dropLink(agencyId, projectId, bookId);
    return { ok: false, error: "Документ удалён в Google. Связь снята — выгрузите таблицу заново." };
  }
  const base = "/files/" + encodeURIComponent(file.id) + "/permissions";

  if (on) {
    const r = await drive(token, base + "?fields=id", {
      method: "POST", body: JSON.stringify({ type: "anyone", role: "reader" }),
    });
    if (!r.ok) {
      return {
        ok: false,
        error: "Не удалось открыть доступ по ссылке: " + gerr(r, String(r.status)) +
          ". Возможно, в вашем Google Workspace запрещено делиться файлами за пределы организации.",
      };
    }
  } else {
    /* Снимаем только общий доступ. Личные доступы сотрудников не трогаем —
       их выдавали не мы и не для клиента. */
    const list = await drive(token, base + "?fields=permissions(id,type)");
    const anyone = (list.body?.permissions || []).filter((p: any) => String(p?.type || "") === "anyone");
    for (const p of anyone) {
      await drive(token, base + "/" + encodeURIComponent(String(p.id)), { method: "DELETE" });
    }
  }

  await saveLink(agencyId, projectId, bookId, file.id, {
    ...(link.meta || {}), client_visible: on, client_changed_at: new Date().toISOString(),
  });
  return { ok: true, client_visible: on, spreadsheet_id: file.id, url: file.url };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return J({ ok: true });
  if (!CLIENT_ID || !CLIENT_SECRET) {
    return J({ ok: false, error: "Интеграция с Google ещё не настроена" }, 503);
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "status";

  const prof = await caller(req);
  if (!prof) return J({ ok: false, error: "unauthorized" }, 401);

  let payload: any = {};
  try { payload = await req.json(); } catch (_) { payload = {}; }

  const agencyId = String(prof.agency_id);
  const projectId = String(payload.project_id || "");
  if (!projectId) return J({ ok: false, error: "Не передан проект" }, 400);
  /* Ключ связи — таблица проекта. book_id приходит не от всех версий интерфейса,
     поэтому принимаем и book.id из полезной нагрузки. */
  const bookId = String(payload.book_id || payload.book?.id || "");

  /* Контент-план ведёт команда проекта, поэтому право то же, что на проекты.
     Сотрудник без доступа к проектам сюда не попадёт и через прямой запрос. */
  const role = String(prof.role || "");
  const canEdit = role === "agency_owner" || role === "superadmin" || prof.is_director || prof.is_pm
    || !!((prof.permissions || {}) as any)?.projects?.edit;
  /* «team» разрешаем любому сотруднику агентства: действие раздаёт доступ
     только по адресам, которые люди сами указали в своих профилях, — новых
     прав ни у кого не появляется. Зато упёршийся в «Нет доступа» открывает
     себе таблицу сам, не отвлекая руководителя. */
  if (!canEdit && action !== "team") {
    return J({ ok: false, error: "Недостаточно прав: нужен доступ к редактированию проектов" }, 403);
  }

  try {
    if (action === "push") {
      const res = await push(agencyId, projectId, payload.book || {}, String(prof.id));
      return J(res, res.ok ? 200 : 400);
    }
    if (!bookId) return J({ ok: false, error: "Не передана таблица" }, 400);
    if (action === "plan") {
      const res = await plan(agencyId, projectId, bookId, payload.rows, String(prof.id));
      return J(res, res.ok ? 200 : 400);
    }
    if (action === "read") {
      const res = await read(agencyId, projectId, bookId);
      return J(res, res.ok ? 200 : 400);
    }
    if (action === "pull") {
      const gid = (payload.gid == null || payload.gid === "") ? null : Number(payload.gid);
      const res = await pull(agencyId, projectId, bookId, gid, String(payload.title || ""));
      return J(res, res.ok ? 200 : 400);
    }
    if (action === "team") {
      const res = await shareToTeam(agencyId, projectId, bookId);
      return J(res, res.ok ? 200 : 400);
    }
    if (action === "share") {
      const res = await shareToClient(agencyId, projectId, bookId,
        String(payload.on || "") === "1" || payload.on === true);
      return J(res, res.ok ? 200 : 400);
    }
    if (action === "unlink") {
      /* Отвязываем — заодно закрываем доступ по ссылке. Иначе документ
         останется открытым всему интернету, а в системе о нём ни следа. */
      const link = await readLink(agencyId, projectId, bookId);
      if (link?.google_id && (link.meta as any)?.client_visible) {
        try { await shareToClient(agencyId, projectId, bookId, false); } catch (_) { /* не критично */ }
      }
      await dropLink(agencyId, projectId, bookId);
      return J({ ok: true, message: "Связь снята. Документ остался на Google Диске." });
    }
    // status
    const link = await readLink(agencyId, projectId, bookId);
    if (!link?.google_id) return J({ ok: true, linked: false });
    return J({
      ok: true, linked: true, spreadsheet_id: link.google_id,
      url: "https://docs.google.com/spreadsheets/d/" + link.google_id + "/edit",
      client_visible: !!(link.meta as any)?.client_visible,
      meta: link.meta || null, updated_at: link.updated_at || null,
    });
  } catch (e) {
    return J({ ok: false, error: String((e as Error)?.message || e) }, 500);
  }
});
