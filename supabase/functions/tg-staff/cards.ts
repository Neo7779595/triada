// tg-staff · карточки сообщений. Чистые функции без сети и базы — их гоняют тесты.

export const esc = (s: any) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]!));
const MM = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
function fmtDate(iso: string) { try { const d = new Date(iso + "T00:00:00"); return d.getDate() + " " + MM[d.getMonth()]; } catch { return iso; } }
function fmtDue(due?: string, time?: string) { if (!due) return ""; let s = fmtDate(due); if (time && /^\d{1,2}:\d{2}/.test(time)) s += ", " + String(time).slice(0, 5); return s; }

/* Баннер агентства и способ отправки.
   Ограничение Telegram: подпись под фото — 1024 знака, обычное сообщение — 4096.
   Карточка задачи с подзадачами, материалами и комментарием выходит за 1024
   регулярно — и раньше именно на самых насыщенных карточках баннер молча
   терялся: sendPhoto падал на лимите, и сообщение спасал повтор без картинки.
   Резать текст нельзя (оборванный список материалов хуже отсутствия картинки),
   поэтому длинную карточку сразу шлём обычным сообщением. */
export const TG_CAPTION_LIMIT = 1024;
export function tgCall(chatId: any, text: string, banner: string | null, extra: Record<string, unknown> = {}) {
  const fits = !!banner && String(text || "").length <= TG_CAPTION_LIMIT;
  return fits
    ? { method: "sendPhoto",  body: { chat_id: chatId, photo: banner, caption: text, parse_mode: "HTML", ...extra } }
    : { method: "sendMessage", body: { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra } };
}

const DIFF_LABEL: Record<string, {icon: string, ru: string}> = {
  easy:   { icon: "", ru: "лёгкая" },
  medium: { icon: "", ru: "средняя" },
  hard:   { icon: "", ru: "сложная" },
};
const PRI_LABEL: Record<string, {icon: string, ru: string}> = {
  urgent_important: { icon: "", ru: "срочно и важно" },
  important:        { icon: "", ru: "важно, не срочно" },
  urgent:           { icon: "", ru: "срочно, не важно" },
  neither:          { icon: "", ru: "не срочно, не важно" },
};

export const DIV = "\n──────────────────\n";

function metaBlock(data: any): string {
  const rows: string[] = [];
  if (data.project_name) rows.push("Проект — <b>" + esc(String(data.project_name)) + "</b>");
  if (data.due)          rows.push("Срок — <b>" + esc(fmtDue(data.due, data.due_time)) + "</b>");
  if (data.by)           rows.push((data.review ? "Отправил на проверку — <b>" : "Поставил — <b>") + esc(String(data.by)) + "</b>");
  if (data.stage_name)   rows.push("Этап — <b>" + esc(String(data.stage_name)) + "</b>");
  const diff = DIFF_LABEL[String(data.difficulty || "")];
  if (diff) rows.push(diff.icon + "Сложность — <b>" + diff.ru + "</b>");
  const pri = PRI_LABEL[String(data.priority || "")];
  if (pri) rows.push(pri.icon + "Приоритет — <b>" + pri.ru + "</b>");
  if (!rows.length) return "";
  return "<blockquote>" + rows.join("\n") + "</blockquote>";
}

function subtasksBlock(subtasks: any): string {
  if (!Array.isArray(subtasks) || !subtasks.length) return "";
  const done = subtasks.filter((s: any) => s?.done).length;
  const total = subtasks.length;
  const rows = subtasks.slice(0, 8).map((s: any) => (s?.done ? "✓  " : "•  ") + esc(String(s?.title || ""))).join("\n");
  const more = subtasks.length > 8 ? "\n<i>…и ещё " + (subtasks.length - 8) + "</i>" : "";
  const pct = total ? Math.round(done / total * 100) : 0;
  return "<b>Подзадачи</b> <i>" + done + " из " + total + " — " + pct + "%</i>\n<blockquote>" + rows + more + "</blockquote>";
}

/* Понятное имя вместо голой ссылки: человек должен видеть, что откроет. */
export function attTitle(a: any): string {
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
  if (n) return n.slice(0, 60);
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "Ссылка"; }
}

/* Раньше блоков было два — «Ссылки» и «Файлы», — и они разбирали строго
   type === "link" / "file". Всё остальное (image, pdf, mime-тип) молча
   пропадало, а у файлов вдобавок печаталось только имя: открыть сценарий
   из Telegram было нельзя. Теперь один блок «Материалы»: всё, у чего есть
   адрес, — кликабельно, остальное перечисляем как есть, и ничего не теряем. */
function attachBlock(attachments: any): string {
  if (!Array.isArray(attachments) || !attachments.length) return "";
  const rows = attachments.slice(0, 8).map((a: any) => {
    const u = String(a?.url || "");
    return /^https?:\/\//i.test(u)
      ? "•  <a href=\"" + esc(u) + "\">" + esc(attTitle(a)) + "</a>"
      : "•  <i>" + esc(String(a?.name || "материал")) + "</i>";
  }).join("\n");
  const more = attachments.length > 8 ? "\n<i>…и ещё " + (attachments.length - 8) + "</i>" : "";
  return "<b>Материалы</b>\n<blockquote>" + rows + more + "</blockquote>";
}

/* Ссылка этапа (часто это контент-план) — первым материалом просьбы проверить:
   утверждающему она нужна, чтобы решить, не заходя в платформу. Не дублируем,
   если та же ссылка уже прикреплена к задаче. */
export function stageLinkAtt(attachments: any, stage: any): any[] {
  const list = Array.isArray(attachments) ? attachments.slice() : [];
  const u = String(stage?.link || "").trim();
  if (!/^https?:\/\//i.test(u)) return list;
  if (list.some((a: any) => String(a?.url || "").trim() === u)) return list;
  const nm = String(stage?.name || "").trim();
  list.unshift({ type: "link", url: u, name: nm ? ("Этап: " + nm) : "Материал этапа" });
  return list;
}

/* Файлы задачи лежат в закрытом хранилище: в карточку — подписанной ссылкой.
   Не вышло подписать — остаётся имя файла, как раньше. Не больше 8, как и в блоке. */
export async function signFileAtts(attachments: any, sign: (path: string) => Promise<string | null>): Promise<any> {
  if (!Array.isArray(attachments)) return attachments;
  const out: any[] = [];
  for (let i = 0; i < attachments.length; i++) {
    const a = attachments[i];
    if (i < 8 && a && !a.url && a.path) {
      let u: string | null = null;
      try { u = await sign(String(a.path)); } catch (_) { u = null; }
      out.push(u ? { ...a, url: u, _signed: true } : a);
    } else out.push(a);
  }
  return out;
}

/* Ссылка «Откройте в платформе» — только на саму платформу: tg-staff вызывают
   с публичным ключом, и чужая ссылка в карточке бота была бы готовым фишингом. */
const PLATFORM_HOSTS = new Set(["detroyd.com", "www.detroyd.com", "triada-phi.vercel.app", "triada-op9b.vercel.app"]);
export function safeLink(u: any): string {
  const s = String(u || "").trim();
  try { const x = new URL(s); return (x.protocol === "https:" && PLATFORM_HOSTS.has(x.hostname)) ? s : ""; } catch { return ""; }
}

/* Кто вправе решать по задаче — те же правила, что у review_decide в базе. */
export function canDecide(prof: any, task: any, project: any): boolean {
  if (!prof || !task || !project) return false;
  if (prof.archived_at || String(prof.role || "") === "client" || !prof.role) return false;
  if (String(prof.role) !== "superadmin" && String(prof.agency_id || "") !== String(project.agency_id || "")) return false;
  const me = String(prof.id);
  const lead = String(project.lead_id || "") === me || (Array.isArray(project.leads) && project.leads.map(String).includes(me));
  return String(task.review_by || "") === me || ["superadmin", "agency_owner"].includes(String(prof.role))
    || !!prof.is_director || (!!prof.is_pm && lead);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* «Открыть …» — кабинет внутри Telegram, сразу на нужном месте. Кнопка web_app есть только в личных чатах, а tg-staff
   пишет именно туда. Проект — из базы (задача того же агентства); ничего не нашли — просто кабинет. */
export const CABINET = "https://detroyd.com/";
export function openButton(row: { task_id?: any; stage_id?: any; project_id?: any } | null): any {
  const id = (v: any) => UUID.test(String(v || "")) ? String(v) : "";
  const t = id(row?.task_id), p = id(row?.project_id), s = id(row?.stage_id);
  if (t && p) return { text: "Открыть задачу", web_app: { url: CABINET + "?p=" + p + "&task=" + t } };
  if (t) return { text: "Открыть задачу", web_app: { url: CABINET + "?op=" + t } };
  if (p) return { text: s ? "Открыть этап" : "Открыть проект", web_app: { url: CABINET + "?p=" + p + (s ? "&t=stages" : "") } };
  return { text: "Открыть кабинет", web_app: { url: CABINET } };
}
export function withOpen(kb: any | null, btn: any): any {
  return { inline_keyboard: [...(kb?.inline_keyboard || []), [btn]] };
}

/* Кнопки решения. callback_data ≤ 64 байт: "rv:a:" + uuid = 41. Только для
   задачи, которую сейчас ждёт команда (не клиент): иначе кнопки обещали бы
   то, что сделать нельзя. */
export function reviewKeyboard(data: any): any | null {
  const id = String(data?.task_id || "");
  if (!UUID.test(id)) return null;
  if (data._can_decide !== true) return null;                 // проверено по базе: задача и права получателя
  if (data._task_status !== "review") return null;
  if (data._review_kind === "client") return null;
  return { inline_keyboard: [[
    { text: "✓ Утвердить", callback_data: "rv:a:" + id },
    { text: "↩ На доработку", callback_data: "rv:r:" + id },
  ]] };
}

/* Данные карточки «Просят проверить». tg-staff вызывают с публичным ключом,
   поэтому всё, что увидит утверждающий и по чему нажмёт кнопку, берём только
   из базы: название, проект, этап, материалы. Присланное в запросе о задаче не
   печатаем, присланные пути не подписываем. Задача — того же агентства, что
   получатель; иначе карточка без деталей и без кнопок. direct=false —
   переадресация запасным получателям: им ни кнопок, ни подписанных файлов. */
export type ReviewLoaders = {
  task: (id: string) => Promise<any>;
  project: (id: string) => Promise<any>;
  stage: (id: string) => Promise<any>;
  sign: (path: string) => Promise<string | null>;
  direction?: (id: string) => Promise<any>;
};
export async function reviewCardData(data: any, prof: any, direct: boolean, L: ReviewLoaders): Promise<any> {
  // Из запроса — только срок, «кто отправил» и ссылка (её проверяет safeLink).
  const out: any = { due: data?.due, due_time: data?.due_time, by: data?.by, link: data?.link, title: "Задача" };
  try {
    if (!UUID.test(String(data?.task_id || ""))) return out;
    const t = await L.task(String(data.task_id));
    if (!t) return out;
    /* Дело агентства — без проекта: «проект» карточки — само агентство задачи, ведущих нет; скрытое дело
       («только участники») не участнику — без деталей. */
    let pj: any;
    if (t.project_id) pj = await L.project(String(t.project_id));
    else {
      if (!agencyTaskOpen(t, prof)) return out;
      pj = { id: null, name: await agencyLabel(t, L.direction), agency_id: t.agency_id, lead_id: null, leads: [] };
    }
    if (!pj || String(pj.agency_id || "") !== String(prof?.agency_id || "")) return out;
    out.task_id = t.id; out.project_id = pj.id; out.title = t.title || "Задача"; out.project_name = pj.name || "";
    out.subtasks = t.subtasks; out.difficulty = t.difficulty; out.priority = t.priority;
    if (data.fallback_project && pj.id) out.fallback_project = pj.id;  // переадресация — как просили, но только в проект задачи
    out._task_status = t.status; out._review_kind = t.review_kind;
    const st = t.stage_id ? await L.stage(String(t.stage_id)) : null;
    if (st?.name) out.stage_name = st.name;
    let atts: any[] = (Array.isArray(t.attachments) ? t.attachments : []).map((a: any) => ({ type: a?.type, name: a?.name, url: a?.url, path: a?.path }));
    atts = stageLinkAtt(atts, st);
    out._can_decide = !!direct && canDecide(prof, t, pj);
    if (out._can_decide) {
      /* Подпись — только тому, кто вправе решать, на сутки, и только путям
         из вложений задачи внутри папки её агентства. */
      const pre = String(pj.agency_id) + "/";
      atts = await signFileAtts(atts, async (path: string) => (path.startsWith(pre) && !path.includes("..")) ? await L.sign(path) : null);
    }
    out.attachments = atts.map((a: any) => { const { path: _p, ...rest } = a; return rest; });
  } catch (_e) { /* карточка уйдёт без деталей — лучше, чем никак */ }
  return out;
}

/* Кому переадресовать, если у адресата нет Telegram: при номере задачи — только в её проект (задача найдена и с проектом),
   иначе — никуда. Без номера задачи — как прислали (прежние вызовы кабинета проекта). */
export function fallbackOf(data: any, taskRow: any): string | null {
  if (!data?.fallback_project) return null;
  if (!data?.task_id) return String(data.fallback_project);
  return taskRow?.project_id ? String(taskRow.project_id) : null;
}

/* Дело агентства (задача без проекта): видно ли его получателю. «Вся команда» — всем сотрудникам агентства,
   «только участники» — автору, ответственным и проверяющему; владелец и директор видят дела агентства всегда. */
export function agencyTaskOpen(t: any, prof: any): boolean {
  if (!t || !prof || String(t.agency_id || "") !== String(prof.agency_id || "")) return false;
  if (String(t.visibility || "participants") === "team") return true;
  if (String(prof.role || "") === "agency_owner" || !!prof.is_director) return true;
  const me = String(prof.id || "");
  return String(t.created_by || "") === me || String(t.assignee_id || "") === me || String(t.review_by || "") === me
    || (Array.isArray(t.assignees) && t.assignees.map(String).includes(me));
}
export async function agencyLabel(t: any, dir?: (id: string) => Promise<any>): Promise<string> {
  let d: any = null;
  try { if (t?.direction_id && dir) d = await dir(String(t.direction_id)); } catch (_) { d = null; }
  return "Агентство" + (d?.name ? " · " + String(d.name) : "");
}

/* «Новая задача» и «вердикт» по делу агентства: о задаче — только то, что в базе (название, направление, срок,
   подзадачи, материалы, приоритет), присланное в запросе не печатаем — иначе любой сотрудник мог бы прислать коллеге
   от имени бота карточку со своей ссылкой. Из запроса — подпись «кто» (её ставит auth.mjs по профилю), ссылка
   на платформу (её проверяет safeLink), а у вердикта — решение и комментарий проверяющего. Файлы — именем, без подписи. */
export async function agencyCardData(eventType: string, data: any, prof: any, t: any, dir?: (id: string) => Promise<any>): Promise<any> {
  const out: any = { by: data?.by, link: data?.link, title: "Задача" };
  if (eventType === "review_verdict") { out.status = data?.status; out.comment = data?.comment; }
  if (!t || t.project_id || !agencyTaskOpen(t, prof)) return out;
  out.task_id = t.id; out.title = t.title || "Задача"; out.project_name = await agencyLabel(t, dir);
  if (eventType === "new_task") {
    out.due = t.due_date || ""; out.due_time = t.due_time || "";
    out.subtasks = t.subtasks; out.priority = t.priority; out.difficulty = t.difficulty;
    out.attachments = (Array.isArray(t.attachments) ? t.attachments : []).map((a: any) => ({ type: a?.type, name: a?.name, url: a?.url }));
  }
  return out;
}

function noteBlock(note: any): string {
  const s = String(note || "").trim();
  if (!s) return "";
  return "<b>Комментарий</b>\n<blockquote><i>" + esc(s.slice(0, 500)) + "</i></blockquote>";
}

function assembleCard(header: string, title: string, data: any): string {
  let s = header + "\n──────────────────\n\n";
  s += "<b>" + esc(title || "Задача") + "</b>";

  const meta = metaBlock(data);
  if (meta) s += "\n\n" + meta;
  const subs = subtasksBlock(data.subtasks);
  if (subs) s += "\n\n" + subs;
  const att = attachBlock(data.attachments);
  if (att) s += "\n\n" + att;
  const note = noteBlock(data.note);
  if (note) s += "\n\n" + note;

  s += "\n──────────────────\n";
  const lk = safeLink(data.link);
  const action = lk ? "<a href=\"" + esc(lk) + "\">Откройте в платформе</a>" : "";
  if (action) s += "\n" + action + "\n";
  s += "\n<i>DETROYD SMART</i>";
  return s;
}

export function buildText(eventType: string, data: any, name: string) {
  const sign = "<i>DETROYD SMART</i>";
  switch (eventType) {
    case "new_task":
      return assembleCard("<b>Новая задача</b>", data.title, data);
    /* Просьба проверить работу. Отличается от новой задачи по сути: работу
       уже сделали, от получателя ждут ответа, а не выполнения. */
    case "review_request": {
      data.review = true;
      return assembleCard("<b>Просят проверить</b>", data.title, data);
    }
    /* Ответ клиента по материалу. Правки — самое важное сообщение в этом
       контуре: пока их не прочли, работа стоит. Поэтому комментарий клиента
       идёт целиком и первым, а не сноской под карточкой. */
    case "client_decision": {
      const fix = String(data.status || "") === "changes";
      const head = fix ? "<b>Клиент просит правки</b>" : "<b>Клиент согласовал</b>";
      let s = head + DIV + "<b>" + esc(String(data.title || "Материал")) + "</b>";
      const rows: string[] = [];
      if (data.project_name) rows.push("Проект — <b>" + esc(String(data.project_name)) + "</b>");
      if (data.stage_name) rows.push("Этап — <b>" + esc(String(data.stage_name)) + "</b>");
      if (data.by) rows.push("Решил — <b>" + esc(String(data.by)) + "</b>");   /* из Telegram-группы: кто нажал */
      if (rows.length) s += "\n\n<blockquote>" + rows.join("\n") + "</blockquote>";
      const cm = String(data.comment || "").trim();
      if (fix) s += "\n\n<b>Что поправить</b>\n<blockquote><i>" + esc(cm ? cm.slice(0, 700) : "клиент не уточнил — спросите в чате") + "</i></blockquote>";
      const plan = data.entity === "content_plan";            /* решение по контент-плану: задачи за ним нет */
      s += "\n\n" + esc(plan ? (fix ? "Правки ждут в контент-плане." : "Можно брать в работу.") : fix ? "Задача вернулась в работу." : "Задача закрыта.");
      if (safeLink(data.link)) s += "\n<a href=\"" + esc(safeLink(data.link)) + "\">Откройте в платформе</a>";
      return s + DIV + sign;
    }
    /* Вердикт проверяющего из команды. Для исполнителя это тот же поворот, что
       и решение клиента: работу либо приняли, либо вернули — и следующий шаг
       снова за ним. Отличается только тем, кто решил. Комментарий «что
       поправить» — причина возврата, поэтому он идёт сразу под названием. */
    case "review_verdict": {
      const fix = String(data.status || "") === "changes";
      let s = (fix ? "<b>Работу вернули на доработку</b>" : "<b>Работу приняли</b>")
            + DIV + "<b>" + esc(String(data.title || "Задача")) + "</b>";
      const rows: string[] = [];
      if (data.project_name) rows.push("Проект — <b>" + esc(String(data.project_name)) + "</b>");
      if (data.stage_name) rows.push("Этап — <b>" + esc(String(data.stage_name)) + "</b>");
      if (data.by) rows.push("Проверил — <b>" + esc(String(data.by)) + "</b>");
      if (rows.length) s += "\n\n<blockquote>" + rows.join("\n") + "</blockquote>";
      const cm = String(data.comment || "").trim();
      if (fix && cm) s += "\n\n<b>Что поправить</b>\n<blockquote><i>" + esc(cm.slice(0, 700)) + "</i></blockquote>";
      if (safeLink(data.link)) s += "\n\n<a href=\"" + esc(safeLink(data.link)) + "\">Откройте в платформе</a>";
      return s + DIV + sign;
    }
    case "deadline_reminder": {
      const kind = data.kind || "soon";
      const header = kind === "day_before" ? "<b>Дедлайн завтра</b>"
                   : kind === "morning"    ? "<b>Дедлайн сегодня</b>"
                   : kind === "overdue"    ? "<b>Дедлайн просрочен</b>"
                   :                         "<b>Дедлайн скоро</b>";
      const suffix = data.entity === "stage" ? " <i>— этап проекта</i>" : "";
      return assembleCard(header + suffix, data.title, data);
    }
    case "test":
      return "<b>Бот подключён</b>\n" +
             esc("Здравствуйте, " + (name || "коллега")) + DIV +
             "<blockquote>Сюда придут ваши задачи, напоминания о сроках, назначения на съёмки и командные сводки.</blockquote>" +
             DIV + sign;
    default:
      return "<b>Уведомление по задаче</b>" + DIV + sign;
  }
}
