// Финансовая сводка для бота: те же числа, что на экране «Финансы» (fin_core.mjs — функции кабинета дословно).
// Чистые функции, без сети и базы: данные приносит fin_load (context.ts), проверка — tests/probe_botfin.js.
import * as F from "./fin_core.mjs";

const MON = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const ENV_KIND = { owner: "выплата совладельцу", account: "копится на отдельном счёте", keep: "копится на обороте", give: "отдаётся (садака, подарки)" };
const ACC_KIND = { cash: "наличка", card: "карта", bank: "счёт", wallet: "кошелёк" };
const r0 = (n) => Math.round(Number(n) || 0);
const monLabel = (from) => MON[Number(String(from).slice(5, 7)) - 1] + " " + String(from).slice(0, 4);
const top = (arr, n) => (arr || []).slice(0, n).map((x) => ({ статья: x.name, сумма: x.amount }));

/* Сведения о совладельцах (имя, доля, кто внёс или взял) — в сводке только при owners=true:
   их видит тот, кому видны совладельцы (владелец и директор). */
export function finDigest(data, opt = {}) {
  const today = opt.today || F.finToday();
  const accounts = data.accounts || [], ops = data.ops || [], plans = data.plans || [], months = data.months || [];
  const envelopes = data.envelopes || [], projects = data.projects || [], owners = opt.owners ? (data.owners || []) : [];
  F.finLoad({ accounts, ops, plans, months, envelopes });

  const accName = {}; accounts.forEach((a) => { if (a && a.id) accName[a.id] = a.name || "счёт"; });
  const prName = {}; projects.forEach((p) => { if (p && p.id != null) prName[String(p.id)] = p.name || "проект"; });
  const ownName = {}; owners.forEach((o) => { if (o && o.id) ownName[o.id] = o.name || "совладелец"; });
  const envById = {}; envelopes.forEach((e) => { if (e && e.id) envById[e.id] = e; });

  /* ── деньги сейчас ── */
  const cur = { from: F._fn2Mon(today), to: F._fn2MonEnd(today) };
  const M = F.finMath(accounts, ops, { asOf: today });
  const live = envelopes.filter((e) => e && !e.archived_at)
    .sort((a, b) => ((a.sort || 0) - (b.sort || 0)) || String(a.name || "").localeCompare(String(b.name || "")));
  const envAcc = F.fn2EnvAcc(live, { ops }, months, M.byId);
  const aside = F.fn2EnvAside(live, envAcc, accounts);
  const A = F.fn2Alloc(plans, ops, F.fn2Win(cur, today));
  const free = F.finFree(accounts, A.ops, plans, { today, to: F.finPlus(today, 30) });

  const out = {
    сегодня: today,
    валюта: "сум",
    деньги_сейчас: {
      всего_на_счетах: r0(M.total),
      оборотные_без_резерва_и_фонда: r0(M.working),
      в_резерве: r0(M.reserve),
      в_фонде_благотворительности: r0(M.charity),
      отложено_в_конвертах: r0(aside.total),
      свободно_до: free.to,
      свободно_можно_тратить: Math.max(0, r0(free.free) - r0(aside.total)),
      кассовый_разрыв: free.gapDate ? { дата: free.gapDate, не_хватит: r0(free.gapAmt) } : null,
      ждём_поступлений_30_дней: r0(free.inSum),
      уйдёт_по_плану_30_дней: r0(free.outSum),
    },
    счета: M.accounts.map((a) => ({
      счёт: a.name, вид: ACC_KIND[a.kind] || a.kind, остаток: r0(a.bal),
      назначение: a.reserve ? "резерв" : (a.purpose === "charity" ? "фонд благотворительности" : "рабочий"),
      в_архиве: a.archived || undefined,
    })),
    займы: { мы_должны: r0(M.debtOwed), нам_должны: r0(M.debtDue) },
  };

  /* ── конверты ── */
  out.конверты = envelopes.filter((e) => e && e.id).map((e) => {
    const puts = F._finEnvPuts(e, months).reduce((s, p) => s + p.a, 0);
    const acc = e.kind === "account" || e.kind === "keep" ? F.fn2EnvAcc([e], { ops }, months, M.byId)[e.id] : null;
    const row = {
      конверт: e.name, что_с_деньгами: ENV_KIND[e.kind] || e.kind,
      доля: e.pct != null ? Number(e.pct) + "% от прибыли к распределению" : (e.fixed != null ? r0(e.fixed) + " сум в месяц" : null),
      всего_отложено_распределениями: puts,
    };
    if (e.kind === "account") { row.счёт = accName[e.account_id] || null; row.сейчас_на_счёте = acc; }
    if (e.kind === "keep") { row.статья_трат = F._fn2EnvCat(e); row.осталось = acc; row.потрачено = puts - (acc || 0); }
    if (e.kind === "owner" && opt.owners) row.совладелец = ownName[e.owner_id] || null;
    if (e.archived_at) row.в_архиве = true;
    return row;
  });

  /* ── месяцы: этот и пять прошлых ── */
  const per = [];
  for (let k = 0; k < 6; k++) {
    const from = F._fn2AddMon(cur.from, -k), P = { from, to: F._fn2MonEnd(from) };
    const m = F.finMonthMath(ops, P, { today });
    const pr = F.fn2Projects({ ops }, P, projects, today).filter((r) => r.got || r.spent)
      .map((r) => ({ проект: r.name, пришло: r.got, из_них_авансы: r.advance || undefined, потрачено_на_проект: r.spent, прибыль: r.profit }));
    const closed = F.finMonthClosed(from), d = closed && closed.distributed;
    let dist = "не распределено";
    if (closed) {
      const paid = {}; (Array.isArray(d && d.paid) ? d.paid : []).forEach((p) => { if (p && p.k) paid[p.k] = (paid[p.k] || 0) + r0(p.amount); });
      dist = {
        распределено: String(closed.closed_at || "").slice(0, 10),
        база: d && d.v === 2 ? r0(d.base) : null,
        строки: d && Array.isArray(d.rows) ? d.rows.map((x) => {
          const e = envById[x.env], own = x.kind === "owner";
          const name = x.env === "__own" ? "Совладельцам" : ((e && e.name) || x.name || "конверт");
          return { конверт: name, вид: ENV_KIND[x.kind || (e && e.kind)] || x.kind, сумма: r0(x.amount),
            выплачено: own ? (paid["env:" + x.env] || 0) : undefined };
        }) : [],
      };
    }
    if (!m.ops && !closed && k > 0) continue;
    per.push({
      месяц: monLabel(from) + (k === 0 ? " (текущий, по сегодня)" : ""),
      приход: m.income, из_него_авансы: m.advance, возвраты_клиентам: m.refund, расход: m.expense,
      прибыль: m.rest, маржа_процент: m.income > 0 ? Math.round(100 * m.rest / m.income) : null,
      к_распределению: m.distBase,
      потрачено_из_конвертов_не_в_расходе: m.envOut || undefined,
      вне_прибыли_пришло: m.nonIn || undefined, вне_прибыли_ушло: m.nonOut || undefined,
      приход_по_статьям: top(m.catIn, 8), расход_по_статьям: top(m.catOut, 12),
      по_проектам: pr.slice(0, 15),
      распределение: dist,
    });
  }
  out.месяцы = per;

  /* ── долги клиентов и план ── */
  out.кто_должен = F.fn2Debtors(plans, ops, cur, today).map((x) => ({
    что: x.title, проект: x.projectId ? (prName[x.projectId] || null) : null, срок: x.date, долг: x.left, дней_просрочки: x.days }));
  out.план_этого_месяца = F.fn2Plans(plans, ops, cur, today).map((i) => ({
    что: i.title, поток: i.flow === "in" ? "приход" : "расход", дата: i.date, сумма: i.amount, оплачено: i.paid, осталось: i.left }));
  out.ближайшие_платежи_30_дней = free.board.items.filter((i) => i.left > 0).slice(0, 30).map((i) => ({
    что: i.title, поток: i.flow === "in" ? "придёт" : "уйдёт", дата: i.date, сумма: i.left }));
  const EVERY = { month: "каждый месяц", quarter: "раз в квартал", year: "раз в год", once: "разово" };
  out.регулярные_платежи = plans.filter((p) => p && !p.archived_at).map((p) => ({
    что: p.title, поток: p.flow === "in" ? "приход" : "расход", сумма: r0(p.amount), как_часто: EVERY[p.every] || p.every,
    когда: p.every === "once" ? p.due_date : (p.every === "month" ? p.day_of_month + "-го числа" : "с " + p.starts_on),
    до: p.ends_on || undefined, проект: p.project_id != null ? (prName[String(p.project_id)] || null) : undefined,
    статья: p.category || undefined, кому: p.counterparty || undefined }));

  /* ── совладельцы ── */
  if (opt.owners && owners.length) {
    out.совладельцы = owners.map((o) => {
      let vin = 0, vout = 0;
      ops.forEach((x) => { if (!x || x.voided_at || x.owner_id !== o.id) return;
        if (x.kind === "owner_in") vin += r0(x.amount); if (x.kind === "owner_out") vout += r0(x.amount); });
      return { имя: o.name, доля_процент: o.share_pct != null ? Number(o.share_pct) : null, вложил_всего: vin, изъял_всего: vout };
    });
  }

  /* ── операции: последние, по одной строке ── */
  const since = F.finPlus(today, -Number(opt.opsDays || 120));
  const list = ops.filter((o) => o && F.FIN_KINDS[o.kind] && String(o.op_date || "").slice(0, 10) >= since)
    .sort((a, b) => String(b.op_date || "").localeCompare(String(a.op_date || "")) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
  out.операций_за_период = list.length;
  out.операции = list.slice(0, Number(opt.opsMax || 150)).map((o) => {
    const K = F.FIN_KINDS[o.kind], a = r0(o.amount);
    const env = o.kind === "expense" ? F.finEnvPaid(o) : 0;
    const bits = [String(o.op_date).slice(0, 10), K.l, String(a),
      o.kind === "transfer" ? (accName[o.account_id] || "?") + " → " + (accName[o.account_to] || "?") : (accName[o.account_id] || "?")];
    if (o.category) bits.push("статья: " + o.category);
    const who = o.owner_id ? (ownName[o.owner_id] || (opt.owners ? null : "совладелец")) : null;
    if (who) bits.push("совладелец: " + who);
    else if (o.counterparty && (opt.owners || !/^owner_/.test(o.kind))) bits.push("кто: " + o.counterparty);
    if (o.project_id != null) bits.push("проект: " + (prName[String(o.project_id)] || "?"));
    if (o.month_close_id) bits.push("часть распределения прибыли");
    if (env > 0) bits.push("из конверта: " + env);
    if (o.kind === "loan_repay" && r0(o.interest) > 0) bits.push("проценты: " + r0(o.interest));
    if (o.note) bits.push("заметка: " + String(o.note).slice(0, 80));
    if (o.voided_at) bits.push("ОТМЕНЕНА" + (o.void_reason ? " (" + String(o.void_reason).slice(0, 60) + ")" : ""));
    return bits.join(" · ");
  });
  return out;
}

/* Кто из совладельцев и что получил по распределению лежит в отдельных таблицах (миграция 20261213060000) —
   сводим обратно, как это делает кабинет (tLoadFin): «кто» — в операцию, строки совладельцев — на место
   общей строки «Совладельцам» в порядке конвертов. */
export function finMergeOwners(ops, months, envelopes, opOwn, mnOwn) {
  if (opOwn && opOwn.length) {
    const w = {}; opOwn.forEach((x) => { if (x && x.op_id) w[x.op_id] = x; });
    ops.forEach((o) => { const x = o && w[o.id]; if (!x) return;
      if (o.owner_id == null && x.owner_id) o.owner_id = x.owner_id;
      if (!o.counterparty && x.who) o.counterparty = x.who; });
  }
  if (mnOwn && mnOwn.length) {
    const w = {}; mnOwn.forEach((x) => { if (x && x.month_id && Array.isArray(x.rows)) w[x.month_id] = x; });
    const ord = {}; (envelopes || []).forEach((e, i) => { if (e && e.id) ord[e.id] = i; });
    months.forEach((m) => { const d = m && m.distributed, x = w[m && m.id];
      if (!x || !d || !Array.isArray(d.rows)) return;
      const at = (r) => (r && ord[r.env] != null) ? ord[r.env] : 1e6;
      const all = d.rows.filter((r) => !(r && r.env === "__own" && r.split)).concat(x.rows).map((r, i) => ({ r, i }))
        .sort((a, b) => (at(a.r) - at(b.r)) || (a.i - b.i)).map((y) => y.r);
      const paid = Array.isArray(d.paid) ? d.paid.filter((p) => !(p && p.k === "env:__own")).concat(Array.isArray(x.paid) ? x.paid : []) : d.paid;
      m.distributed = Object.assign({}, d, { rows: all }, paid !== undefined ? { paid } : {}); });
  }
}
