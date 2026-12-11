// TRIADA · клиентский бот — отвечает клиенту в чате проекта.
//
// Главная идея: в групповом чате сидят и сотрудники агентства, и клиент.
// Бот обязан различать, кто пишет, и отвечать по-разному:
//   • сотрудник  — видит всё, что ему доступно в платформе (личный ассистент);
//   • клиент     — видит ТОЛЬКО свой проект и только то, что ему положено.
// Финансы, себестоимость, KPI, загрузка команды и чужие проекты клиенту
// недоступны ни командой, ни через свободный вопрос к ИИ: их просто нет
// в контексте, который уходит модели.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY") || "";
const GROQ_MODEL = Deno.env.get("GROQ_MODEL") || "llama-3.3-70b-versatile";
const GROQ_MODEL_FB = Deno.env.get("GROQ_MODEL_FB") || "llama-3.1-8b-instant";
const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") || "";
const GEMINI_MODEL = Deno.env.get("GEMINI_CHAT_MODEL") || "gemini-2.0-flash";

const sb = createClient(SB_URL, SB_SERVICE_KEY, { auth: { persistSession: false } });

const E = (s: any) => String(s ?? "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]!));
const LINE = "\n──────────────────\n";
const MON = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const MONS = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];

const DAY = 86400000;
function dOnly(v: any): Date | null {
  if (!v) return null;
  const s = String(v).slice(0, 10);
  const d = new Date(s + "T00:00:00");
  return isNaN(d.getTime()) ? null : d;
}
function today0(): Date { const t = new Date(); t.setHours(0, 0, 0, 0); return t; }
function daysTo(v: any): number | null { const d = dOnly(v); return d ? Math.round((d.getTime() - today0().getTime()) / DAY) : null; }
function fmtD(v: any): string { const d = dOnly(v); return d ? d.getDate() + " " + MON[d.getMonth()] : "—"; }
function fmtDS(v: any): string { const d = dOnly(v); return d ? d.getDate() + " " + MONS[d.getMonth()] : "—"; }
function plural(n: number, a: string, b: string, c: string) {
  n = Math.abs(n); const m = n % 10, h = n % 100;
  if (m === 1 && h !== 11) return a;
  if (m >= 2 && m <= 4 && (h < 10 || h >= 20)) return b;
  return c;
}
function nf(n: any): string {
  if (n == null || n === "" || !isFinite(Number(n))) return "—";
  return String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
function pf(n: any): string {
  if (n == null || !isFinite(Number(n))) return "—";
  return Number(n).toFixed(1).replace(".", ",") + "%";
}
function median(arr: number[]): number | null {
  const a = arr.filter((x) => isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function bar(pct: number, width = 10): string {
  const n = Math.max(0, Math.min(width, Math.round((pct / 100) * width)));
  return "▰".repeat(n) + "▱".repeat(width - n);
}

// Статусы этапов на языке клиента: «wait» — это не «ожидание непонятно чего».
const ST_RU: Record<string, string> = {
  done: "готово", active: "в работе", wait: "в очереди",
  review: "на проверке", changes: "на доработке", hold: "на паузе",
};
const ST_IC: Record<string, string> = { done: "✅", active: "🔵", wait: "⚪️", review: "🟣", changes: "🟠", hold: "⏸" };
const TERMINAL: Record<string, number> = { done: 1, archived: 1, closed: 1, cancelled: 1 };

// ─────────────────────────────────────────────────────────────
// КТО ПИШЕТ
// ─────────────────────────────────────────────────────────────
export type Who =
  | { kind: "staff"; profile: any; project: any | null }
  | { kind: "client"; project: any }
  | { kind: "unknown"; project: any | null };

/** Определяет собеседника: сотрудник агентства или клиент/гость. */
export async function identify(chatId: number | string, fromId: number | string | null): Promise<Who> {
  /* К одному чату исторически могли привязать несколько проектов. maybeSingle() на такой
     выборке возвращает ошибку, и бот молча замолкал. Берём список и выбираем осознанно:
     сначала живой проект, при прочих равных — привязанный позже. */
  const { data: rows } = await sb.from("projects")
    .select("id,name,agency_id,status,service,category,created_at,tg_chat_id,tg_settings,lead_id,tg_linked_at")
    .eq("tg_chat_id", String(chatId));
  const list = rows || [];
  const project = list.slice().sort((a: any, b: any) => {
    const aA = TERMINAL[String(a.status || "")] ? 1 : 0, bA = TERMINAL[String(b.status || "")] ? 1 : 0;
    if (aA !== bA) return aA - bA;
    return String(b.tg_linked_at || "").localeCompare(String(a.tg_linked_at || ""));
  })[0] || null;

  if (fromId) {
    const { data: prof } = await sb.from("profiles")
      .select("id,full_name,agency_id,role,is_pm,is_director,role_title,dept,permissions")
      .eq("tg_user_id", String(fromId)).is("archived_at", null).maybeSingle();
    if (prof) {
      // сотрудник ЧУЖОГО агентства в этой группе — для нас он не свой
      if (!project || String(prof.agency_id) === String(project.agency_id)) {
        return { kind: "staff", profile: prof, project: project || null };
      }
    }
  }
  if (project) return { kind: "client", project };
  return { kind: "unknown", project: null };
}

// ─────────────────────────────────────────────────────────────
// СБОР ДАННЫХ ПРОЕКТА (только то, что можно показать клиенту)
// ─────────────────────────────────────────────────────────────
export async function loadProject(projectId: string) {
  const [stagesR, reportsR, sharesR, apprR, briefR, contractR, membersR] = await Promise.all([
    /* Внутренний content_plans здесь СПЕЦИАЛЬНО не читается: черновик плана —
       внутренняя кухня. Клиент видит только content_shares — то, что ему открыли. */
    sb.from("project_stages").select("id,idx,name,status,due_date,due_time,completed_at,link").eq("project_id", projectId).order("idx"),
    sb.from("reports").select("id,title,kind,published_at,payload").eq("project_id", projectId).order("published_at", { ascending: false }).limit(8),
    sb.from("content_shares").select("sheet_id,name,data,shared_at").eq("project_id", projectId).order("shared_at", { ascending: false }),
    sb.from("content_approvals").select("sheet_id,row_id,status,comment,decided_at").eq("project_id", projectId),
    sb.from("project_briefs").select("fields,answers,updated_at").eq("project_id", projectId).maybeSingle(),
    sb.from("project_contracts").select("start_date,end_date").eq("project_id", projectId).maybeSingle(),
    sb.from("project_members").select("member_id, profiles(full_name,role_title,tg_username)").eq("project_id", projectId),
  ]);
  return {
    stages: stagesR.data || [],
    reports: reportsR.data || [],
    shares: sharesR.data || [],
    approvals: apprR.data || [],
    brief: briefR.data || null,
    contract: contractR.data || null,
    members: membersR.data || [],
  };
}

// ─────────────────────────────────────────────────────────────
// ПРОГРЕСС И ПРОГНОЗ
// ─────────────────────────────────────────────────────────────
export function progressOf(stages: any[]) {
  const total = stages.length;
  const done = stages.filter((s) => s.status === "done").length;
  const active = stages.filter((s) => s.status === "active").length;
  const left = total - done;
  const pct = total ? Math.round((100 * done) / total) : 0;
  const cur = stages.find((s) => s.status === "active")
    || stages.find((s) => s.status === "review")
    || stages.find((s) => s.status !== "done");
  const next = stages.filter((s) => s.status !== "done" && s.due_date)
    .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))[0] || null;
  const overdue = stages.filter((s) => s.status !== "done" && s.due_date && (daysTo(s.due_date) ?? 0) < 0);
  return { total, done, active, left, pct, cur, next, overdue };
}

/** Прогноз даты завершения по фактической скорости команды, а не по обещаниям. */
export function forecast(stages: any[], contract: any) {
  const closed = stages.filter((s) => s.status === "done" && s.completed_at)
    .map((s) => new Date(s.completed_at).getTime()).filter((t) => isFinite(t)).sort((a, b) => a - b);
  const p = progressOf(stages);
  if (p.left <= 0) return { ok: true, done: true, text: "все этапы закрыты" };
  const gapsAll: number[] = [];
  for (let i = 1; i < closed.length; i++) gapsAll.push((closed[i] - closed[i - 1]) / DAY);
  /* Пакетные закрытия «десять этапов за вечер» — это занос данных, а не темп работы.
     Такие интервалы выбрасываем, иначе прогноз обещает сдачу послезавтра. */
  const gaps = gapsAll.filter((g) => g >= 0.25);
  if (gaps.length < 2) return { ok: false, text: "прогноз появится, когда закроется больше этапов" };
  const med = median(gaps);
  if (med == null || med <= 0) return { ok: false, text: "данных для прогноза пока мало" };
  const weak = gaps.length < 4;
  const daysLeft = Math.round(med * p.left);
  const eta = new Date(Date.now() + daysLeft * DAY);
  const end = dOnly(contract?.end_date);
  let verdict = "";
  if (end) {
    const slack = Math.round((end.getTime() - eta.getTime()) / DAY);
    verdict = slack >= 0
      ? "Укладываемся в срок договора, запас — " + slack + " " + plural(slack, "день", "дня", "дней")
      : "По текущему темпу выходим за срок договора на " + Math.abs(slack) + " " + plural(Math.abs(slack), "день", "дня", "дней");
  }
  return {
    ok: true, done: false, med, daysLeft, eta, weak,
    text: "около " + fmtD(eta.toISOString()) + " · по темпу " + med.toFixed(1).replace(".", ",") + " " + plural(Math.round(med), "день", "дня", "дней") + " на этап"
      + (weak ? " · оценка предварительная" : ""),
    verdict,
  };
}

// ─────────────────────────────────────────────────────────────
// КОНТЕНТ-ПЛАН
// ─────────────────────────────────────────────────────────────
type Col = { id: string; name: string; type: string; sys?: string; opts?: any[] };
function pickCols(cols: Col[], rows: any[] = []) {
  const byName = (re: RegExp) => cols.find((c) => re.test(String(c.name || "").toLowerCase()));
  /* Колонки в таблицах пользователей часто называются «Колонка». Если у выбранной
     колонки заголовков пусто во всех строках — берём ту, где текста больше всего,
     иначе весь план выглядит пустым. */
  const filled = (c?: Col) => c ? rows.filter((r) => { const v = r?.c?.[c.id]; return v != null && String(v).trim() !== ""; }).length : 0;
  let title = byName(/тема|назван|публикац.*тем|заголов/) || cols.find((c) => c.type === "text") || cols[0];
  if (filled(title) === 0 && rows.length) {
    const best = cols.filter((c) => c.type === "text" || c.type === "long")
      .map((c) => ({ c, n: filled(c) })).sort((x, y) => y.n - x.n)[0];
    if (best && best.n > 0) title = best.c;
  }
  const pubDate = byName(/дата\s*публикац|выход/) || cols.filter((c) => c.type === "date").slice(-1)[0];
  const shootDate = byName(/съём|съем/);
  const status = cols.find((c) => c.type === "select" && (c.opts || []).some((o: any) => /опубликов/i.test(String(o?.v || ""))))
    || byName(/^статус$/);
  const kind = byName(/^тип$/);
  const pub = cols.find((c) => c.sys === "pub");
  return { title, pubDate, shootDate, status, kind, pub };
}
function cellText(row: any, col?: Col): string {
  if (!col) return "";
  const v = row?.c?.[col.id];
  if (v == null || v === "") return "";
  if (typeof v === "object") return String(v.name || v.v || "");
  return String(v);
}
export function parsePlan(shares: any[], approvals: any[]) {
  const sheets = (shares || []).map((sh) => {
    const d = sh.data || {};
    const cols: Col[] = Array.isArray(d.cols) ? d.cols : [];
    const C = pickCols(cols, Array.isArray(d.rows) ? d.rows : []);
    const appr: Record<string, any> = {};
    (approvals || []).filter((a) => String(a.sheet_id) === String(sh.sheet_id)).forEach((a) => { appr[String(a.row_id)] = a; });
    const rows = (Array.isArray(d.rows) ? d.rows : [])
      .map((r: any) => {
        const t = cellText(r, C.title);
        if (!t.trim()) return null;                       // пустые строки таблицы — не публикации
        const st = cellText(r, C.status);
        const checked = C.pub ? !!r?.c?.[C.pub.id] : false;
        const a = appr[String(r.id)];
        const aSt = String(a?.status || "").toLowerCase();
        return {
          id: r.id, title: t,
          date: cellText(r, C.pubDate), shoot: cellText(r, C.shootDate),
          kind: cellText(r, C.kind), status: st,
          published: checked || /опубликов/i.test(st),
          approval: a ? (/approve|ok|yes|да|соглас/.test(aSt) ? "approved" : "changes") : null,
          comment: a?.comment || "",
        };
      }).filter(Boolean) as any[];
    return { sheetId: sh.sheet_id, name: sh.name || d.name || "Контент-план", sharedAt: sh.shared_at, rows };
  });
  const all = sheets.flatMap((s) => s.rows);
  return {
    shared: sheets.length > 0, sheets, rows: all,
    published: all.filter((r) => r.published).length,
    total: all.length,
    waiting: all.filter((r) => !r.approval && !r.published).length,
    changes: all.filter((r) => r.approval === "changes").length,
  };
}

// ─────────────────────────────────────────────────────────────
// МЕТРИКИ ОТЧЁТА — те же формулы, что в кабинете
// ─────────────────────────────────────────────────────────────
function sumK(m: any, keys: string[]) {
  let t: number | null = null;
  keys.forEach((k) => { if (m && m[k] != null && m[k] !== "") t = (t || 0) + Number(m[k]); });
  return t;
}
export function metricsOf(report: any) {
  const m = (report?.payload?.metrics) || {};
  const prev = (report?.payload?.prev) || {};
  const goals = (report?.payload?.goals) || {};
  const aud = m.subscribers_current != null ? m.subscribers_current : (m.followers_manual != null ? m.followers_manual : m.followers);
  const reach = m.total_reach != null ? m.total_reach : sumK(m, ["reels_reach", "stories_reach", "posts_reach"]);
  const views = m.total_views != null ? m.total_views : sumK(m, ["reels_views", "stories_views", "posts_views"]);
  const content = m.content_total != null ? m.content_total : sumK(m, ["reels_count", "posts_count", "stories_count"]);
  const growth = (m.followers != null) ? Number(m.followers)
    : (aud != null && m.followers_prev != null ? Number(aud) - Number(m.followers_prev) : null);
  return {
    period: report?.payload?.period || "", note: report?.payload?.note || "",
    aud, reach, views, content, growth,
    er: m.er, lr: m.lr, sr: m.sr, tr: m.tr, shr: m.shr,
    frequency: m.frequency,
    posts: { n: m.posts_count, reach: m.posts_reach, views: m.posts_views },
    reels: { n: m.reels_count, reach: m.reels_reach, views: m.reels_views },
    stories: { n: m.stories_count, reach: m.stories_reach, views: m.stories_views },
    prevAud: m.followers_prev != null ? m.followers_prev : prev.followers,
    prevEr: prev.er, goalEr: goals.er,
    raw: m,
  };
}
function delta(cur: any, prv: any, pp = false): string {
  if (cur == null || prv == null || !isFinite(Number(cur)) || !isFinite(Number(prv))) return "";
  const c = Number(cur), p = Number(prv);
  if (pp) { const d = c - p; if (Math.abs(d) < 0.05) return " (без изменений)"; return " (" + (d > 0 ? "↑ +" : "↓ −") + Math.abs(d).toFixed(1).replace(".", ",") + " п.п.)"; }
  if (p === 0) return "";
  const d = ((c - p) / p) * 100;
  if (Math.abs(d) < 0.5) return " (без изменений)";
  return " (" + (d > 0 ? "↑ +" : "↓ −") + Math.round(Math.abs(d)) + "%)";
}
function hasAny(mt: any) {
  return [mt.aud, mt.reach, mt.views, mt.er, mt.growth, mt.content].some((v) => v != null && v !== "");
}

// ─────────────────────────────────────────────────────────────
// ЭКРАНЫ ДЛЯ КЛИЕНТА
// ─────────────────────────────────────────────────────────────
export function renderStatus(proj: any, D: any): string {
  const p = progressOf(D.stages);
  const f = forecast(D.stages, D.contract);
  let h = "<b>" + E("Ход работ") + "</b>\n" + E(proj.name);
  if (!p.total) return h + LINE + E("Этапы ещё не заведены. Команда составит план работ, и он появится здесь.");

  h += " · <b>" + bar(p.pct) + "</b> " + p.pct + "%";
  h += E(" · закрыто " + p.done + " " + plural(p.done, "этап", "этапа", "этапов") + " из " + p.total) + LINE;

  if (p.cur) {
    h += E("Сейчас в работе — ") + "<b>" + E(p.cur.name) + "</b>\n";
    if (p.cur.due_date) {
      const dl = daysTo(p.cur.due_date)!;
      const when = dl < 0 ? ("просрочен на " + Math.abs(dl) + " " + plural(Math.abs(dl), "день", "дня", "дней"))
        : dl === 0 ? "сегодня" : dl === 1 ? "завтра" : ("осталось " + dl + " " + plural(dl, "день", "дня", "дней"));
      h += E("Срок этапа — ") + "<b>" + E(fmtD(p.cur.due_date) + ", " + when) + "</b>\n";
    }
    h += "\n";
  }
  if (p.next && (!p.cur || p.next.id !== p.cur.id)) {
    h += E("Следующий этап — ") + "<b>" + E(p.next.name + ", до " + fmtD(p.next.due_date)) + "</b>\n";
  }
  h += E("Осталось этапов — ") + "<b>" + E(p.left) + "</b>\n";
  if (f.ok && !f.done) {
    h += E("Прогноз завершения — ") + "<b>" + E(f.text) + "</b>\n";
    if (f.verdict) h += E(f.verdict) + "\n";
  }
  if (D.contract?.end_date) {
    const dl = daysTo(D.contract.end_date);
    h += E("Договор — ") + "<b>" + E("до " + fmtD(D.contract.end_date) + (dl != null && dl >= 0 ? (", осталось " + dl + " " + plural(dl, "день", "дня", "дней")) : dl != null ? ", срок истёк" : "")) + "</b>\n";
  }
  if (p.overdue.length) {
    h += "\n" + E("Вышли за срок — ") + "<b>" + E(p.overdue.length + " " + plural(p.overdue.length, "этап", "этапа", "этапов")) + "</b>" + E(": ");
    h += E(p.overdue.slice(0, 3).map((s: any) => s.name).join(", "));
  }
  return h;
}

export function renderStages(proj: any, D: any): string {
  const p = progressOf(D.stages);
  if (!p.total) return "<b>" + E("План работ") + "</b>\n" + E(proj.name) + LINE + E("Этапы ещё не заведены. Команда составит план работ, и он появится здесь.");
  let h = "<b>" + E("План работ") + "</b>\n" + E(proj.name);
  h += " · <b>" + bar(p.pct) + "</b> " + p.pct + "%" + E(" · закрыто " + p.done + " из " + p.total) + LINE;
  D.stages.forEach((s: any, i: number) => {
    const ic = ST_IC[s.status] || "⚪️";
    const st = ST_RU[s.status] || s.status;
    let line = "<b>" + E(String(i + 1).padStart(2, "0") + ". " + s.name) + "</b>\n";
    const bits: string[] = [ic + " " + st];
    if (s.status === "done" && s.completed_at) bits.push("закрыт " + fmtDS(s.completed_at));
    else if (s.due_date) {
      const dl = daysTo(s.due_date)!;
      bits.push("срок " + fmtDS(s.due_date) + (dl < 0 ? " · просрочен" : dl === 0 ? " · сегодня" : ""));
    }
    line += "     <i>" + E(bits.join(" · ")) + "</i>\n";
    h += line;
  });
  h += "\n" + E("Осталось " + p.left + " " + plural(p.left, "этап", "этапа", "этапов"));
  return h;
}

export function renderPlan(proj: any, D: any, query?: string): string {
  const P = parsePlan(D.shares, D.approvals);
  if (!P.shared) {
    return "<b>" + E("Контент-план") + "</b>\n" + E(proj.name) + LINE
      + E("Пока не опубликован. Команда согласует план и откроет его — он появится здесь и в вашем кабинете.");
  }
  let rows = P.rows;
  let head = "<b>" + E("Контент-план") + "</b>\n" + E(proj.name) + LINE;

  if (query && query.trim()) {
    const q = query.toLowerCase().trim();
    const found = rows.filter((r) => (r.title + " " + r.kind + " " + r.status).toLowerCase().includes(q));
    if (!found.length) return head + E("По запросу «" + query + "» совпадений нет. Всего публикаций в плане — " + P.total + ".");
    rows = found;
    head += E("По запросу «" + query + "» — " + found.length + " " + plural(found.length, "публикация", "публикации", "публикаций")) + "\n\n";
  } else {
    head += "<b>" + E(P.published + " из " + P.total + " опубликовано") + "</b>";
    if (P.waiting) head += E(", ждут вашего согласования — " + P.waiting);
    if (P.changes) head += E(", вы вернули на доработку — " + P.changes);
    head += "\n\n";
  }

  const sorted = rows.slice().sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
  const lines = sorted.slice(0, 25).map((r) => {
    const ic = r.published ? "✅" : r.approval === "changes" ? "✏️" : r.approval === "approved" ? "☑️" : "⚪️";
    let s = ic + " <b>" + E(r.title) + "</b>";
    const meta: string[] = [];
    if (r.date) meta.push(fmtDS(r.date));
    if (r.kind) meta.push(r.kind);
    if (r.status && !r.published) meta.push(r.status);
    if (meta.length) s += "\n     <i>" + E(meta.join(" · ")) + "</i>";
    return s;
  });
  let h = head + lines.join("\n");
  if (sorted.length > 25) h += "\n\n" + E("И ещё " + (sorted.length - 25) + " — весь план открыт в вашем кабинете.");
  return h;
}

export function renderReport(proj: any, D: any): string {
  const rep = (D.reports || [])[0];
  if (!rep) {
    return "<b>" + E("Отчёт") + "</b>\n" + E(proj.name) + LINE
      + E("Пока не опубликован. Команда выпустит его, и он придёт в этот чат.");
  }
  const mt = metricsOf(rep);
  const prevRep = (D.reports || [])[1];
  const pmt = prevRep ? metricsOf(prevRep) : null;

  let h = "<b>" + E(rep.title || "Отчёт") + "</b>\n";
  h += E((rep.kind ? rep.kind + " · " : "") + (mt.period ? mt.period + " · " : "") + "опубликован " + fmtD(rep.published_at)) + LINE;

  if (!hasAny(mt)) return h + E("Цифры ещё не заполнены. Команда внесёт их в отчёт.");

  /* Аудиторию сравниваем ТОЛЬКО с аудиторией прошлого отчёта. Поле followers_prev
     хранит прирост прошлого периода — если сравнить с ним, выходит «+165 542%». */
  const audPrev = pmt ? pmt.aud : null;
  h += E("Аудитория — ") + "<b>" + E(nf(mt.aud)) + "</b>" + E(delta(mt.aud, audPrev)) + "\n";
  if (mt.growth != null) {
    const g = Number(mt.growth);
    h += E("Прирост за период — ") + "<b>" + E((g > 0 ? "+" : g < 0 ? "−" : "") + nf(Math.abs(g))) + "</b>\n";
  }
  h += "\n";
  h += E("Просмотры — ") + "<b>" + E(nf(mt.views)) + "</b>" + E(delta(mt.views, pmt?.views)) + "\n";
  h += E("Охват — ") + "<b>" + E(nf(mt.reach)) + "</b>" + E(delta(mt.reach, pmt?.reach)) + "\n";
  const erPrev = mt.prevEr != null ? mt.prevEr : (pmt ? pmt.er : null);
  h += E("ER — ") + "<b>" + E(pf(mt.er)) + "</b>" + E(delta(mt.er, erPrev, true)) + "\n";
  if (mt.goalEr != null) h += E("     цель " + pf(mt.goalEr) + (mt.er != null ? (Number(mt.er) >= Number(mt.goalEr) ? " — достигнута" : " — пока не достигнута") : "")) + "\n";
  if (mt.content != null) h += E("Контента выпущено — ") + "<b>" + E(nf(mt.content)) + "</b>" + E(delta(mt.content, pmt?.content)) + "\n";

  const fmtBlock = (nm: string, b: any) => (b.n != null || b.reach != null || b.views != null)
    ? "\n<i>" + E(nm + " — " + (b.n != null ? nf(b.n) + " шт" : "—") + " · охват " + nf(b.reach) + " · просмотры " + nf(b.views)) + "</i>" : "";
  const detail = fmtBlock("Reels", mt.reels) + fmtBlock("Посты", mt.posts) + fmtBlock("Сторис", mt.stories);
  if (detail) h += "\n<b>" + E("По форматам") + "</b>" + detail + "\n";

  if (mt.note) h += "\n<blockquote>" + E(String(mt.note).slice(0, 400)) + "</blockquote>";
  return h;
}

export function renderMetrics(proj: any, D: any): string {
  const reps = (D.reports || []).filter((r: any) => hasAny(metricsOf(r)));
  if (!reps.length) return renderReport(proj, D);
  if (reps.length === 1) return renderReport(proj, D);

  let h = "<b>" + E("Динамика") + "</b>\n";
  h += E(proj.name) + LINE;
  const rows: Array<[string, (m: any) => any, (v: any) => string, boolean]> = [
    ["Аудитория", (m) => m.aud, nf, false],
    ["Просмотры", (m) => m.views, nf, false],
    ["Охват", (m) => m.reach, nf, false],
    ["ER", (m) => m.er, pf, true],
    ["Контент", (m) => m.content, nf, false],
  ];
  const cur = metricsOf(reps[0]), prv = metricsOf(reps[1]);
  const lblA = cur.period || fmtD(reps[0].published_at);
  const lblB = prv.period || fmtD(reps[1].published_at);
  const same = String(lblA).trim().toLowerCase() === String(lblB).trim().toLowerCase();
  h += "<b>" + E(same
    ? (lblA + ": от " + fmtD(reps[0].published_at) + " ↔ от " + fmtD(reps[1].published_at))
    : (lblA + " ↔ " + lblB)) + "</b>\n\n";
  rows.forEach(([nm, get, fmt, pp]) => {
    const c = get(cur), p = get(prv);
    if (c == null && p == null) return;
    h += E(nm) + " — <b>" + E(fmt(c)) + "</b>" + E(delta(c, p, pp)) + "\n";
  });
  const hist = reps.slice(0, 6).reverse();
  const series = hist.map((r: any) => metricsOf(r).views).filter((v: any) => v != null).map(Number);
  if (series.length >= 3) {
    const mx = Math.max(...series) || 1;
    const spark = series.map((v) => "▁▂▃▄▅▆▇█"[Math.min(7, Math.round((v / mx) * 7))]).join("");
    h += "\n" + E("Просмотры по периодам — ") + "<code>" + spark + "</code>\n";
  }
  h += "\n" + E("Напишите /report — покажу последний отчёт целиком.");
  return h;
}

/** Самая полезная кнопка: что тормозит работу на стороне клиента. */
/* Бриф хранится двумя способами: плоским массивом полей и «книгой» из нескольких
   брифов {v, briefs:[{id, fields:[]}]}. Считаем обе формы одинаково. */
export function briefProgress(brief: any): { total: number; answered: number } | null {
  if (!brief) return null;
  const f = brief.fields, a = brief.answers || {};
  const isField = (x: any) => x && x.type !== "section";
  if (Array.isArray(f)) {
    const flds = f.filter(isField);
    const ans = flds.filter((x: any) => { const v = a[x.id]; return v != null && v !== "" && !(Array.isArray(v) && !v.length); }).length;
    return flds.length ? { total: flds.length, answered: ans } : null;
  }
  if (f && Array.isArray(f.briefs)) {
    let total = 0, answered = 0;
    f.briefs.forEach((b: any) => {
      if (b && b.visible === false) return;                       // скрытый бриф клиенту не показывают
      const flds = Array.isArray(b?.fields) ? b.fields.filter(isField) : [];
      const bag = (a && a[b?.id]) || {};
      total += flds.length;
      answered += flds.filter((x: any) => { const v = bag[x.id]; return v != null && v !== "" && !(Array.isArray(v) && !v.length); }).length;
    });
    return total ? { total, answered } : null;
  }
  return null;
}

export function renderPending(proj: any, D: any): string {
  const P = parsePlan(D.shares, D.approvals);
  const items: string[] = [];

  if (P.shared && P.waiting) {
    const list = P.rows.filter((r) => !r.approval && !r.published).slice(0, 5).map((r) => "     • " + E(r.title)).join("\n");
    items.push("<b>" + E("Согласовать " + P.waiting + " " + plural(P.waiting, "публикацию", "публикации", "публикаций") + " в контент-плане") + "</b>\n" + list);
  }
  const bp = briefProgress(D.brief);
  if (bp && bp.answered < bp.total) {
    items.push("<b>" + E("Дозаполнить бриф — " + bp.answered + " из " + bp.total + " ответов") + "</b>\n     <i>" + E("Чем полнее бриф, тем точнее команда попадёт в задачу.") + "</i>");
  }
  const rev = (D.stages || []).filter((s: any) => s.status === "review");
  if (rev.length) {
    items.push("<b>" + E("Принять " + rev.length + " " + plural(rev.length, "этап", "этапа", "этапов")) + "</b>\n" + rev.slice(0, 5).map((s: any) => "     • " + E(s.name)).join("\n"));
  }

  let h = "<b>" + E("Что нужно от вас") + "</b>\n" + E(proj.name) + LINE;
  if (!items.length) return h + E("Ничего — всё, что зависело от вас, закрыто. Команда работает дальше.");
  h += items.join("\n\n");
  return h;
}

export function renderTeam(proj: any, D: any): string {
  const list = (D.members || []).map((m: any) => m.profiles).filter(Boolean);
  let h = "<b>" + E("Команда проекта") + "</b>\n" + E(proj.name) + LINE;
  if (!list.length) return h + E("Состав пока не назначен. Менеджер соберёт команду, и она появится здесь.");
  h += list.map((p: any) => "• <b>" + E(p.full_name || "—") + "</b>" + (p.role_title ? E(" — " + p.role_title) : "")).join("\n");
  h += "\n\n" + E("Пишите сюда — вопрос увидит вся команда.");
  return h;
}

export function renderHelp(proj: any): string {
  let h = "<b>" + E("Что можно спросить") + "</b>\n" + E(proj.name) + LINE;
  h += E("Спрашивайте своими словами — отвечу по фактам из платформы. Или командой:") + "\n\n";
  h += "<blockquote><b>Ход работ</b>\n"
    + E("/status — этап, срок, прогресс и прогноз\n/stages — все этапы со сроками\n/pending — что нужно от вас") + "</blockquote>\n";
  h += "<blockquote><b>Контент и результат</b>\n"
    + E("/plan — контент-план и публикации\n/report — последний отчёт целиком\n/metrics — динамика: просмотры, охват, ER, подписчики") + "</blockquote>\n";
  h += "<blockquote><b>Прочее</b>\n"
    + E("/digest — итоги недели\n/team — кто ведёт проект\n/manager — позвать менеджера") + "</blockquote>\n\n";
  h += E("Примеры вопросов: «на каком мы этапе», «когда следующий срок», «сколько было просмотров», "
    + "«вырос ли ER», «когда выйдет пост про доставку», «что осталось сделать».");
  return h;
}

// ─────────────────────────────────────────────────────────────
// ЭСКАЛАЦИЯ НА МЕНЕДЖЕРА
// ─────────────────────────────────────────────────────────────
export async function escalate(proj: any, D: any, askedBy: string, question: string) {
  let lead: any = null;
  if (proj.lead_id) {
    const { data } = await sb.from("profiles").select("full_name,tg_username,tg_user_id").eq("id", proj.lead_id).maybeSingle();
    lead = data || null;
  }
  if (!lead) lead = (D.members || []).map((m: any) => m.profiles).filter(Boolean)[0] || null;
  const raw = String(lead?.tg_username || "").replace(/^@/, "").trim();
  const valid = /^[A-Za-z0-9_]{5,32}$/.test(raw);          // в поле встречаются ссылки и мусор — упоминать их нельзя
  const tag = valid ? "@" + raw : (lead?.full_name ? "<b>" + E(lead.full_name) + "</b>" : E("команда"));
  let h = "<b>" + E("Вопрос менеджеру") + "</b>\n";
  h += E("От — " + askedBy) + LINE;
  h += "<blockquote>" + E(String(question).slice(0, 600)) + "</blockquote>\n";
  h += E("Подключитесь, ") + tag + E(".");
  return h;
}

// ─────────────────────────────────────────────────────────────
// СВОБОДНЫЙ ВОПРОС — ИИ поверх клиентского контекста
// ─────────────────────────────────────────────────────────────
const CLIENT_SYS = `Ты — ассистент digital-агентства в рабочем чате с КЛИЕНТОМ агентства.
Отвечаешь на вопросы клиента о ЕГО проекте: ход работ, этапы, сроки, контент-план, отчёты и метрики.

ЖЕЛЕЗНЫЕ ПРАВИЛА
1. Отвечай ТОЛЬКО по данным из блока ДАННЫЕ. Никогда не выдумывай цифры, даты и факты.
2. Если данных нет — так и скажи: «этих данных пока нет» и подскажи, что появится и когда. Не строй догадок.
3. НИКОГДА не обсуждай деньги: стоимость, бюджет проекта, себестоимость, маржу, зарплаты, тарифы агентства.
   На такой вопрос отвечай: «По коммерческим вопросам вас сориентирует менеджер — напишите /manager».
4. Никогда не упоминай других клиентов, другие проекты, внутренние метрики агентства, KPI и загрузку сотрудников.
5. Не обещай сроков, которых нет в данных. Не извиняйся за агентство и не оценивай его работу.
6. Ты на стороне клиента и на стороне команды одновременно: спокойно, по делу, без оправданий.

СТИЛЬ
· Русский, вежливое «вы». Коротко: 2–5 предложений, если вопрос не требует списка.
· Конкретика вместо воды: цифра, дата, статус.
· Никакого markdown. Только простой текст и, если нужно, <b>жирный</b> — это Telegram HTML.
· Не здоровайся в каждом сообщении и не подписывайся.`;

async function callGroq(model: string, messages: any[], maxTokens = 700) {
  if (!GROQ_API_KEY) return { ok: false, text: "" };            // ключа нет в секретах — отвечаем без ИИ
  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + GROQ_API_KEY },
      body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: maxTokens }),
    });
    if (!r.ok) return { ok: false, text: "" };
    const j = await r.json();
    const t = j?.choices?.[0]?.message?.content?.trim();
    return t ? { ok: true, text: t } : { ok: false, text: "" };
  } catch (_) { return { ok: false, text: "" }; }
}
async function callGemini(system: string, messages: any[], maxTokens = 700) {
  if (!GEMINI_KEY) return { ok: false, text: "" };
  try {
    const contents = messages.filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content || "") }] }));
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + GEMINI_MODEL + ":generateContent?key=" + GEMINI_KEY, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.3, maxOutputTokens: maxTokens } }),
    });
    if (!r.ok) return { ok: false, text: "" };
    const j = await r.json();
    const t = j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("").trim();
    return t ? { ok: true, text: t } : { ok: false, text: "" };
  } catch (_) { return { ok: false, text: "" }; }
}

/** Компактный, безопасный для клиента слепок проекта. Ничего лишнего сюда не попадает. */
export function clientContext(proj: any, D: any) {
  const p = progressOf(D.stages);
  const f = forecast(D.stages, D.contract);
  const P = parsePlan(D.shares, D.approvals);
  const rep = (D.reports || [])[0];
  const mt = rep ? metricsOf(rep) : null;
  const prevRep = (D.reports || [])[1];
  const pmt = prevRep ? metricsOf(prevRep) : null;
  return {
    сегодня: new Date().toISOString().slice(0, 10),
    проект: proj.name,
    услуга: proj.service || null,
    статус_проекта: TERMINAL[String(proj.status || "")] ? "завершён" : "в работе",
    прогресс_процент: p.pct,
    этапов_всего: p.total, этапов_закрыто: p.done, этапов_осталось: p.left,
    текущий_этап: p.cur ? { название: p.cur.name, статус: ST_RU[p.cur.status] || p.cur.status, дедлайн: p.cur.due_date || null } : null,
    ближайший_дедлайн: p.next ? { этап: p.next.name, дата: p.next.due_date } : null,
    просроченные_этапы: p.overdue.map((s: any) => ({ этап: s.name, срок: s.due_date })),
    все_этапы: (D.stages || []).map((s: any) => ({ n: s.idx, этап: s.name, статус: ST_RU[s.status] || s.status, срок: s.due_date || null, закрыт: s.completed_at ? String(s.completed_at).slice(0, 10) : null })),
    прогноз_завершения: f.ok && !f.done ? { дата: (f as any).eta?.toISOString().slice(0, 10), комментарий: f.verdict || null } : null,
    договор_до: D.contract?.end_date || null,
    контент_план: P.shared ? {
      опубликован_клиенту: true, публикаций_всего: P.total, опубликовано: P.published,
      ждут_согласования: P.waiting, на_доработке: P.changes,
      список: P.rows.slice(0, 40).map((r) => ({ тема: r.title, дата: r.date || null, тип: r.kind || null, статус: r.status || null, опубликован: r.published })),
    } : { опубликован_клиенту: false },
    отчёт: rep ? {
      название: rep.title, тип: rep.kind, период: mt!.period, опубликован: String(rep.published_at).slice(0, 10),
      аудитория: mt!.aud, прирост_подписчиков: mt!.growth, просмотры: mt!.views, охват: mt!.reach,
      ER_процент: mt!.er, цель_ER: mt!.goalEr, единиц_контента: mt!.content,
      reels: mt!.reels, посты: mt!.posts, сторис: mt!.stories,
      предыдущий_период: pmt ? { период: pmt.period, аудитория: pmt.aud, просмотры: pmt.views, охват: pmt.reach, ER: pmt.er } : null,
    } : null,
    команда: (D.members || []).map((m: any) => m.profiles).filter(Boolean).map((x: any) => ({ имя: x.full_name, роль: x.role_title || null })),
    бриф_заполнен: (() => { const bp = briefProgress(D.brief); return bp ? bp.answered + " из " + bp.total : null; })(),
  };
}

export async function askClientAI(question: string, proj: any, D: any, history: { role: string; content: string }[] = []): Promise<string> {
  const ctx = clientContext(proj, D);
  let data = JSON.stringify(ctx);
  if (data.length > 6000) data = data.slice(0, 6000) + "…";
  const system = CLIENT_SYS + "\n\n───────── ДАННЫЕ ПРОЕКТА ─────────\n" + data;
  const messages: any[] = [{ role: "system", content: system }];
  history.slice(-6).forEach((h) => {
    if (h.role === "user" || h.role === "assistant") messages.push({ role: h.role, content: String(h.content || "").slice(0, 350) });
  });
  messages.push({ role: "user", content: question });

  const a = await callGroq(GROQ_MODEL, messages, 600);
  if (a.ok) return a.text;
  const g = await callGemini(system, messages, 600);
  if (g.ok) return g.text;
  const f = await callGroq(GROQ_MODEL_FB, messages, 600);
  if (f.ok) return f.text;
  return "<b>" + E("Ответ сейчас недоступен") + "</b>\n" + E("Повторите вопрос через минуту или напишите /manager — позову менеджера.");
}

// ─────────────────────────────────────────────────────────────
// МАРШРУТИЗАЦИЯ КЛИЕНТСКИХ КОМАНД И ВОПРОСОВ
// ─────────────────────────────────────────────────────────────
export type Intent =
  | { t: "status" } | { t: "stages" } | { t: "plan"; q?: string } | { t: "report" }
  | { t: "metrics" } | { t: "pending" } | { t: "team" } | { t: "help" }
  | { t: "manager"; q: string } | { t: "digest" } | { t: "ai" } | { t: "none" };

/** Понимаем и команды, и живую речь: «на каком мы этапе», «сколько просмотров». */
export function routeClient(text: string): Intent {
  const t = String(text || "").trim();
  const l = t.toLowerCase().replace(/ё/g, "е");
  const cmd = (l.match(/^\/([a-z_]+)/) || [])[1];

  if (cmd) {
    if (cmd === "status" || cmd === "start") return { t: "status" };
    if (cmd === "stages" || cmd === "etapy") return { t: "stages" };
    if (cmd === "plan" || cmd === "content") return { t: "plan" };
    if (cmd === "report") return { t: "report" };
    if (cmd === "metrics" || cmd === "stats") return { t: "metrics" };
    if (cmd === "pending" || cmd === "todo") return { t: "pending" };
    if (cmd === "team") return { t: "team" };
    if (cmd === "help") return { t: "help" };
    if (cmd === "digest" || cmd === "week") return { t: "digest" };
    if (cmd === "manager" || cmd === "human") return { t: "manager", q: t.replace(/^\/\w+\s*/, "") || "Клиент просит связаться." };
  }

  if (/(позов|позва|нужен|дай|свяж).{0,14}(менеджер|человек|людей)|менеджера сюда|хочу поговорить с человеком/.test(l)) {
    return { t: "manager", q: t };
  }
  // поиск по контент-плану: «когда выйдет пост про доставку»
  const findM = l.match(/(?:когда|выйдет|опубликуе\w*|будет)\s+(?:пост|публикац\w*|видео|reels|рилс)?\s*(?:про|о|об)\s+(.{2,40})/);
  if (findM) return { t: "plan", q: findM[1].replace(/[?.!]+$/, "").trim() };

  if (/контент[- ]?план|публикац|посты|график выхода|что выйдет|расписание публикац/.test(l)) return { t: "plan" };
  if (/отчет|отчёт|результаты за|итоги месяца/.test(l)) return { t: "report" };
  if (/просмотр|охват|подписчик|аудитор|\ber\b|вовлеч|метрик|статистик|динамик|прирост/.test(l)) return { t: "metrics" };
  if (/что (нужно|требуется|ждете|ждёте) от (меня|нас)|что от меня|мои задачи|что согласовать|нужно ли что/.test(l)) return { t: "pending" };
  /* Порядок важен: «на каком мы этапе» и «сколько этапов осталось» — это вопрос о статусе,
     а не просьба показать весь список. Список просят явно: «покажи этапы», «все этапы». */
  if (/на каком (мы )?этап|как (дела|идут дела|продвига)|статус проекта|что по проекту|прогресс|дедлайн|срок|когда (сдад|закончи|готово)|успеваем|сколько этап\S* (осталось|закрыт|готов|сдел)|осталось этап/.test(l)) return { t: "status" };
  if (/(покажи|все|полный|список|перечисл)\s*(мне\s*)?этап|^этапы|дорожн.{0,6}карт|план работ|этапы проекта/.test(l)) return { t: "stages" };
  if (/кто (веде|работае|занимае|в команде)|команда проекта|менеджер проекта/.test(l)) return { t: "team" };
  if (/^\s*(привет|здравствуйте|добрый день|доброе утро|добрый вечер|hi|hello)\W*$/.test(l)) return { t: "help" };
  if (/итоги недели|что за неделю|сводка за неделю|дайджест/.test(l)) return { t: "digest" };
  if (/что ты умеешь|помощь|как пользоваться|что спросить|команды/.test(l)) return { t: "help" };

  return { t: "ai" };
}

/** Стоит ли вообще отвечать в группе. По умолчанию — не лезем в разговор без повода. */
export function shouldAnswerInGroup(text: string, opts: { mentioned: boolean; replyToBot: boolean; mode: string }): boolean {
  if (opts.mode === "off") return false;
  const t = String(text || "").trim();
  if (/^\//.test(t)) return true;                       // команда — всегда
  if (opts.mentioned || opts.replyToBot) return true;   // обратились напрямую
  if (opts.mode === "always") return t.length >= 3;
  // «умный» режим: вопрос по нашей теме — отвечаем, болтовню команды не трогаем
  const l = t.toLowerCase().replace(/ё/g, "е");
  const isQuestion = /\?\s*$/.test(t) || /^(когда|сколько|какой|какая|какие|что|где|как|почему|можно ли|есть ли|опубликован)/.test(l);
  const onTopic = /этап|дедлайн|срок|прогресс|контент[- ]?план|публикац|отчет|отчёт|просмотр|охват|подписчик|аудитор|\ber\b|вовлеч|метрик|статистик|проект|сдад|готово|согласова/.test(l);
  return isQuestion && onTopic;
}

export const CLIENT_MENU = {
  keyboard: [["📊 Статус", "🗺 Этапы"], ["📅 Контент-план", "📈 Отчёт"], ["🎯 Что от меня", "🙋 Менеджер"]],
  resize_keyboard: true, is_persistent: true,
};

/** Кнопки под текстовым меню — работают и в группе. */
export function menuIntent(text: string): Intent | null {
  const t = String(text || "").trim();
  if (/^📊/.test(t)) return { t: "status" };
  if (/^🗺/.test(t)) return { t: "stages" };
  if (/^📅/.test(t)) return { t: "plan" };
  if (/^📈/.test(t)) return { t: "report" };
  if (/^🎯/.test(t)) return { t: "pending" };
  if (/^🙋/.test(t)) return { t: "manager", q: "Клиент просит связаться." };
  return null;
}

// ─────────────────────────────────────────────────────────────
// ЛИЧНЫЙ ЧАТ КЛИЕНТА: привязка по коду проекта
// ─────────────────────────────────────────────────────────────
/** Клиент прислал TRD-XXXX в личку — привязываем его к проекту на чтение. */
export async function linkClient(chatId: number | string, fromId: number | string, code: string, from: any) {
  const { data: proj } = await sb.from("projects").select("id,name,agency_id,status").eq("tg_link_code", code).maybeSingle();
  if (!proj) return { ok: false, text: "<b>" + E("Код не подошёл") + "</b>\n" + E("Проект с таким кодом не найден.") + "\n" + E("Проверьте код у менеджера и пришлите его ещё раз.") };
  if (TERMINAL[String(proj.status || "")]) return { ok: false, text: "<b>" + E("Проект завершён") + "</b>\n" + E(proj.name) + "\n" + E("Напишите менеджеру, если нужны новые работы.") };
  const nm = [from?.first_name, from?.last_name].filter(Boolean).join(" ") || null;
  await sb.from("tg_client_links").upsert({
    tg_user_id: String(fromId), project_id: proj.id, agency_id: proj.agency_id,
    chat_id: String(chatId), display_name: nm, username: from?.username || null,
    linked_at: new Date().toISOString(), last_seen_at: new Date().toISOString(),
  }, { onConflict: "tg_user_id" });
  return {
    ok: true, project: proj,
    text: "<b>" + E("Готово" + (nm ? ", " + nm : "")) + "</b>\n"
      + E(proj.name) + "\n\n"
      + E("Вы подключены к проекту. Отвечаю по ходу работ, срокам, контент-плану и отчётам — цифрами из платформы.")
      + "\n" + E("Начните с /status или напишите «как дела по проекту»."),
  };
}

/** Клиент, уже привязанный к проекту в личке. */
export async function clientOf(fromId: number | string) {
  const { data } = await sb.from("tg_client_links").select("project_id").eq("tg_user_id", String(fromId)).maybeSingle();
  if (!data) return null;
  const { data: proj } = await sb.from("projects")
    .select("id,name,agency_id,status,service,category,created_at,tg_chat_id,tg_settings,lead_id")
    .eq("id", data.project_id).maybeSingle();
  if (!proj) return null;
  sb.from("tg_client_links").update({ last_seen_at: new Date().toISOString() }).eq("tg_user_id", String(fromId)).then(() => {}, () => {});
  return proj;
}

/** Еженедельная сводка в чат проекта: что сделали, что впереди, что нужно от клиента. */
export function renderDigest(proj: any, D: any): string {
  const p = progressOf(D.stages);
  const weekAgo = Date.now() - 7 * DAY;
  const closed = (D.stages || []).filter((s: any) => s.status === "done" && s.completed_at && new Date(s.completed_at).getTime() >= weekAgo);
  const soon = (D.stages || []).filter((s: any) => s.status !== "done" && s.due_date && (daysTo(s.due_date) ?? 99) <= 7 && (daysTo(s.due_date) ?? -1) >= 0);
  const P = parsePlan(D.shares, D.approvals);
  const rep = (D.reports || [])[0];
  const freshRep = rep && new Date(rep.published_at).getTime() >= weekAgo;

  let h = "<b>" + E("Итоги недели") + "</b>\n" + E(proj.name);
  h += " · <b>" + bar(p.pct) + "</b> " + p.pct + "%" + E(" · закрыто " + p.done + " из " + p.total) + LINE;

  h += "<b>" + E("Сделали") + "</b>\n";
  if (closed.length) h += closed.map((s: any) => E("• " + s.name)).join("\n") + "\n";
  else h += E("• закрытых этапов за неделю нет, работа идёт внутри текущего этапа") + "\n";
  if (freshRep) h += E("• опубликован отчёт «" + (rep.title || "отчёт") + "»") + "\n";

  h += "\n<b>" + E("Впереди") + "</b>\n";
  if (soon.length) h += soon.map((s: any) => E("• " + s.name + " — до " + fmtD(s.due_date))).join("\n") + "\n";
  else if (p.next) h += E("• " + p.next.name + " — до " + fmtD(p.next.due_date)) + "\n";
  else h += E("• ближайшие сроки не назначены") + "\n";

  const need: string[] = [];
  if (P.shared && P.waiting) need.push("согласовать " + P.waiting + " " + plural(P.waiting, "публикацию", "публикации", "публикаций") + " в контент-плане");
  const rev = (D.stages || []).filter((s: any) => s.status === "review");
  if (rev.length) need.push("принять " + rev.length + " " + plural(rev.length, "этап", "этапа", "этапов"));
  if (need.length) h += "\n<b>" + E("Ждём от вас") + "</b>\n" + need.map((n) => E("• " + n)).join("\n") + "\n";

  h += "\n" + E("Спрашивайте прямо здесь — отвечу цифрами. /help — список команд.");
  return h;
}

export { E as escClient, LINE as DIVIDER, sb as sbClient };
