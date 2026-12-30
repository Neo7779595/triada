// Финансовая сводка для бота: те же числа, что на экране «Финансы» (fin_core.mjs — функции кабинета дословно).
// Чистые функции, без сети и базы: данные приносит finBotLoad (context.ts), проверка — tests/probe_botfin.js.
import * as F from "./fin_core.mjs";

const MON = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const ENV_KIND = { owner: "выплата совладельцу", account: "копится на отдельном счёте", keep: "копится на обороте", give: "отдаётся (садака, подарки)" };
const ACC_KIND = { cash: "наличка", card: "карта", bank: "счёт", wallet: "кошелёк" };
const EVERY = { month: "каждый месяц", quarter: "раз в квартал", year: "раз в год", once: "разово" };
const r0 = (n) => Math.round(Number(n) || 0);
const monLabel = (from) => MON[Number(String(from).slice(5, 7)) - 1] + " " + String(from).slice(0, 4);
const cats = (arr) => (arr || []).slice(0, 40).map((x) => ({ статья: clip(x.name, 60), сумма: x.amount }));
/* Текст из базы (названия, заметки) — данные, а не разметка: без угловых скобок и не длиннее n */
const clip = (s, n) => String(s == null ? "" : s).replace(/[<>]/g, " ").slice(0, n);

/* Сведения о совладельцах (имя, доля, кто внёс или взял) — в сводке только при owners=true:
   их видит тот, кому видны совладельцы (владелец и директор). */
export function finDigest(data, opt = {}) {
  const today = opt.today || F.finToday();
  const accounts = data.accounts || [], ops = data.ops || [], plans = data.plans || [], months = data.months || [];
  const envelopes = data.envelopes || [], projects = data.projects || [], owners = opt.owners ? (data.owners || []) : [];
  const settings = data.settings || {};
  F.finLoad({ accounts, ops, plans, months, envelopes });

  const accName = {}; accounts.forEach((a) => { if (a && a.id) accName[a.id] = clip(a.name || "счёт", 60); });
  const prName = {}; projects.forEach((p) => { if (p && p.id != null) prName[String(p.id)] = clip(p.name || "проект", 60); });
  const ownName = {}; owners.forEach((o) => { if (o && o.id) ownName[o.id] = clip(o.name || "совладелец", 60); });
  const envById = {}; envelopes.forEach((e) => { if (e && e.id) envById[e.id] = e; });

  /* ── деньги сейчас (дашборд: fn2Free, конверты, finReserveMath + fn2Runway, прогноз следующего месяца) ── */
  const cur = { from: F._fn2Mon(today), to: F._fn2MonEnd(today) };
  const M = F.finMath(accounts, ops, { asOf: today });
  const live = envelopes.filter((e) => e && !e.archived_at)
    .sort((a, b) => ((a.sort || 0) - (b.sort || 0)) || String(a.name || "").localeCompare(String(b.name || "")));
  const envAcc = F.fn2EnvAcc(live, { ops }, months, M.byId);
  const aside = F.fn2EnvAside(live, envAcc, accounts);
  const W = F.fn2Win(cur, today), A = F.fn2Alloc(plans, ops, W);
  const free = F.finFree(accounts, A.ops, plans, { today, to: F.finPlus(today, 30), late: F.fn2Late(plans, A.ops, W, today) });
  const R = F.finReserveMath(accounts, ops, settings, { today });
  const rw = F.fn2Runway(free.working, R.avgExpense);
  const nFrom = F._fn2AddMon(cur.from, 1);
  const nb = F.finPlanBoard(plans.filter((p) => p && !p.archived_at), A.ops, { from: nFrom, to: F._fn2MonEnd(nFrom) });
  const ahead = ops.filter((o) => o && !o.voided_at && String(o.op_date || "").slice(0, 10) > today).length;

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
      хватит_месяцев_без_резерва: rw ? (rw.none ? 0 : rw.months) : null,
      средний_расход_в_месяц: r0(R.avgExpense) || null,
      операций_будущим_числом_не_в_остатке: ahead,
    },
    прогноз_следующего_месяца: { месяц: monLabel(nFrom), придёт_по_плану: r0(nb.openIn), уйдёт_по_плану: r0(nb.openOut), останется: r0(nb.openIn - nb.openOut) },
    счета: M.accounts.map((a) => ({
      счёт: clip(a.name, 60), вид: ACC_KIND[a.kind] || a.kind, остаток: r0(a.bal),
      назначение: a.reserve ? "резерв" : (a.purpose === "charity" ? "фонд благотворительности" : "рабочий"),
      в_архиве: a.archived || undefined,
    })),
    займы: { мы_должны: r0(M.debtOwed), нам_должны: r0(M.debtDue) },
  };

  /* ── конверты: сколько отложено, сколько потрачено — и на что ── */
  out.конверты = envelopes.filter((e) => e && e.id).map((e) => {
    const puts = F._finEnvPuts(e, months).reduce((s, p) => s + p.a, 0);
    const acc = e.kind === "account" || e.kind === "keep" ? F.fn2EnvAcc([e], { ops }, months, M.byId)[e.id] : null;
    const row = {
      конверт: clip(e.name, 60), что_с_деньгами: ENV_KIND[e.kind] || e.kind,
      доля: e.pct != null ? Number(e.pct) + "% от прибыли к распределению" : (e.fixed != null ? r0(e.fixed) + " сум в месяц" : null),
      всего_отложено_распределениями: puts,
    };
    if (e.kind === "account") {
      row.счёт = accName[e.account_id] || null; row.сейчас_на_счёте = acc;
      /* куда ушло со счёта конверта с тех пор, как завели конверт: расходы по статьям и переводы с него */
      const by = {}, since = F._finEnvDay(e.created_at, "");
      ops.forEach((o) => {
        const od = String(o && o.op_date || "").slice(0, 10);
        if (!o || o.voided_at || o.account_id !== e.account_id || od > today || (since && od < since)) return;
        const K = F.FIN_KINDS[o.kind]; if (!K || !(o.kind === "transfer" || K.money < 0)) return;
        const k = o.kind === "transfer" ? "перевод на «" + (accName[o.account_to] || "?") + "»" : (o.category ? clip(o.category, 60) : K.l);
        by[k] = (by[k] || 0) + r0(o.amount);
      });
      row.ушло_со_счёта = Object.keys(by).map((k) => ({ куда: k, сумма: by[k] })).sort((a, b) => b.сумма - a.сумма);
    }
    if (e.kind === "keep") { row.статья_трат = clip(F._fn2EnvCat(e), 60); row.осталось = acc; row.потрачено = puts - (acc || 0); }
    if (e.kind === "owner" && opt.owners) row.совладелец = ownName[e.owner_id] || null;
    if (e.archived_at) row.в_архиве = true;
    return row;
  });

  /* ── месяцы: каждый, с первой операции (до 36, пустые — нулями), и годы ── */
  const first = ops.reduce((m, o) => { const d = o && !o.voided_at ? String(o.op_date || "").slice(0, 10) : ""; return d && d < m ? d : m; }, cur.from);
  const per = [];
  for (let k = 0; k < 36; k++) {
    const from = F._fn2AddMon(cur.from, -k); if (from < F._fn2Mon(first)) break;
    const P = { from, to: F._fn2MonEnd(from) };
    const m = F.finMonthMath(ops, P, { today });
    /* проекты помесячно — за последние 12 месяцев; раньше — в «годы» */
    const pr = k >= 12 ? undefined : F.fn2Projects({ ops }, P, projects, today).filter((r) => r.got || r.spent).sort((a, b) => (b.got - a.got) || (b.spent - a.spent))
      .slice(0, 40).map((r) => ({ проект: clip(r.name, 60), пришло: r.got, из_них_авансы: r.advance || undefined, прямые_затраты: r.spent, прибыль_без_команды: r.profit }));
    const closed = F.finMonthClosed(from), d = closed && closed.distributed;
    let dist = "не распределено";
    if (closed) {
      const paid = {}; (Array.isArray(d && d.paid) ? d.paid : []).forEach((p) => { if (p && p.k) paid[p.k] = (paid[p.k] || 0) + r0(p.amount); });
      dist = {
        распределено: String(closed.closed_at || "").slice(0, 10),
        база: d && d.v === 2 ? r0(d.base) : null,
        строки: d && Array.isArray(d.rows) ? d.rows.map((x) => {
          const e = envById[x.env];
          const name = x.env === "__own" ? "Совладельцам" : clip((e && e.name) || x.name || "конверт", 60);
          return { конверт: name, вид: ENV_KIND[x.kind || (e && e.kind)] || x.kind, сумма: r0(x.amount),
            выдано_при_распределении: x.kind === "owner" ? (paid["env:" + x.env] || 0) : undefined };
        }) : [],
      };
    }
    per.push({
      месяц: monLabel(from) + (k === 0 ? " (текущий, по сегодня)" : ""),
      приход: m.income, из_него_авансы: m.advance, возвраты_клиентам: m.refund, расход: m.expense,
      прибыль: m.rest, маржа_процент: m.income > 0 ? Math.round(100 * m.rest / m.income) : null,
      к_распределению: m.distBase,
      вошло_из_авансов: m.advIn || undefined, авансы_отложены_на_следующие_месяцы: m.advLater || undefined,
      авансы_без_месяцев_ждут: m.advNone.reduce((s, x) => s + x.left, 0) || undefined,
      потрачено_из_конвертов_не_в_расходе: m.envOut || undefined,
      вне_прибыли_пришло: m.nonIn || undefined, вне_прибыли_ушло: m.nonOut || undefined,
      операций: m.ops,
      приход_по_статьям: cats(m.catIn), расход_по_статьям: cats(m.catOut),
      по_проектам: pr,
      распределение: dist,
    });
  }
  out.месяцы = per;
  const years = {}; per.forEach((_, i) => { years[F._fn2AddMon(cur.from, -i).slice(0, 4)] = 1; });
  out.годы = Object.keys(years).sort().reverse().map((y) => {
    const m = F.finMonthMath(ops, { from: y + "-01-01", to: y + "-12-31" }, { today });
    const pr = F.fn2Projects({ ops }, { from: y + "-01-01", to: y + "-12-31" }, projects, today).filter((r) => r.got || r.spent)
      .sort((a, b) => (b.got - a.got) || (b.spent - a.spent)).slice(0, 40)
      .map((r) => ({ проект: clip(r.name, 60), пришло: r.got, прямые_затраты: r.spent, прибыль_без_команды: r.profit }));
    return { год: y + (y === today.slice(0, 4) ? " (по сегодня)" : ""), приход: m.income, расход: m.expense, прибыль: m.rest,
      авансы: m.advance, возвраты_клиентам: m.refund, расход_по_статьям: cats(m.catOut), по_проектам: pr };
  });

  /* ── долги клиентов и план ── */
  out.кто_должен = F.fn2Debtors(plans, ops, cur, today).map((x) => ({
    что: clip(x.title, 80), проект: x.projectId ? (prName[x.projectId] || null) : null, срок: x.date, долг: x.left, дней_просрочки: x.days }));
  out.план_этого_месяца = F.fn2Plans(plans, ops, cur, today).map((i) => ({
    что: clip(i.title, 80), поток: i.flow === "in" ? "приход" : "расход", дата: i.date, сумма: i.amount, оплачено: i.paid, осталось: i.left }));
  out.ближайшие_платежи_30_дней = free.board.items.filter((i) => i.left > 0).slice(0, 40).map((i) => ({
    что: clip(i.title, 80), поток: i.flow === "in" ? "придёт" : "уйдёт", дата: i.date, сумма: i.left, просрочен: i.date < today || undefined }));
  out.регулярные_платежи = plans.filter((p) => p && !p.archived_at).map((p) => ({
    что: clip(p.title, 80), поток: p.flow === "in" ? "приход" : "расход", сумма: r0(p.amount), как_часто: EVERY[p.every] || p.every,
    когда: p.every === "once" ? (p.due_date || null) : (p.every === "month" ? (p.day_of_month ? p.day_of_month + "-го числа" : null) : (p.starts_on ? "с " + p.starts_on : null)),
    с: p.every === "month" && p.starts_on ? p.starts_on : undefined,   // новая сумма — отдельной строкой: прежняя «до», новая «с»
    до: p.ends_on || undefined, проект: p.project_id != null ? (prName[String(p.project_id)] || null) : undefined,
    статья: p.category ? clip(p.category, 60) : undefined, кому: p.counterparty ? clip(p.counterparty, 60) : undefined }));

  /* ── совладельцы: карточка кабинета (finOwnersNow) — прибыль за всё время по сегодня минус отложенное в конверты ── */
  if (opt.owners && owners.length) {
    const B = F.finOwnerBoard(owners, ops, M.profit - F.finEnvGiven(today));
    out.совладельцы = {
      делится_прибыль_за_всё_время: B.profit,
      строки: B.rows.map((r) => {
        const neg = r.saldo < 0, overAmt = r.outSum - r.inSum - Math.max(0, r.due), over = neg && overAmt > 0;
        const row = { имя: clip(r.name, 60), доля_процент: r.pct, внёс: r.inSum, взял: r.outSum, доля_прибыли: r.due };
        if (!neg) row.может_ещё_взять = r.saldo; else if (over) row.взял_сверх_доли = overAmt; else row.доля_убытка = -r.due;
        return row;
      }),
      не_разнесено: (B.lostIn || B.lostOut) ? { вклады_без_совладельца: B.lostIn, изъятия_без_совладельца: B.lostOut } : undefined,
    };
  }

  /* ── операции: последние, по одной строке ── */
  const days = Number(opt.opsDays || 120), cap = Number(opt.opsMax || 300);
  const since = F.finPlus(today, -days);
  const list = ops.filter((o) => o && F.FIN_KINDS[o.kind] && String(o.op_date || "").slice(0, 10) >= since)
    .sort((a, b) => String(b.op_date || "").localeCompare(String(a.op_date || "")) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
  out.операции_показано = Math.min(cap, list.length) + " из " + list.length + " за последние " + days + " дней";
  out.операции = list.slice(0, cap).map((o) => {
    const K = F.FIN_KINDS[o.kind], a = r0(o.amount), d = String(o.op_date).slice(0, 10);
    const env = o.kind === "expense" ? F.finEnvPaid(o) : 0;
    const bits = [d, K.l, String(a),
      o.kind === "transfer" ? (accName[o.account_id] || "?") + " → " + (accName[o.account_to] || "?") : (accName[o.account_id] || "?")];
    if (o.category) bits.push("статья: " + clip(o.category, 60));
    const who = o.owner_id ? (ownName[o.owner_id] || (opt.owners ? null : "совладелец")) : null;
    if (who) bits.push("совладелец: " + who);
    else if (o.counterparty && (opt.owners || !/^owner_/.test(o.kind))) bits.push("кто: " + clip(o.counterparty, 60));
    if (o.project_id != null) bits.push("проект: " + (prName[String(o.project_id)] || "?"));
    if (o.month_close_id) bits.push("часть распределения прибыли");
    if (env > 0) bits.push("из конверта: " + env);
    if (o.kind === "loan_repay" && r0(o.interest) > 0) bits.push("проценты: " + r0(o.interest));
    if (o.note) bits.push("заметка: " + clip(o.note, 80));
    if (d > today && !o.voided_at) bits.push("БУДУЩИМ ЧИСЛОМ — в остатках ещё нет");
    if (o.voided_at) bits.push("ОТМЕНЕНА" + (o.void_reason ? " (" + clip(o.void_reason, 60) + ")" : ""));
    return bits.join(" · ");
  });
  return out;
}

/* Сводка поменьше — для запасной модели с малым лимитом: поля целиком, а не обрывок строки */
export function finDigestSmall(d) {
  return Object.assign({}, d, { операции: (d.операции || []).slice(0, 20), операции_показано: "20 последних",
    месяцы: (d.месяцы || []).slice(0, 2).map((m) => Object.assign({}, m, { по_проектам: (m.по_проектам || []).slice(0, 5),
      приход_по_статьям: (m.приход_по_статьям || []).slice(0, 5), расход_по_статьям: (m.расход_по_статьям || []).slice(0, 8) })),
    годы: (d.годы || []).slice(0, 1).map((y) => ({ год: y.год, приход: y.приход, расход: y.расход, прибыль: y.прибыль })),
    регулярные_платежи: (d.регулярные_платежи || []).slice(0, 15) });
}

/* Кто из совладельцев и что получил по распределению лежит в отдельных таблицах (миграция 20261213060000) —
   сводим обратно, как это делает кабинет (tLoadFin): «кто» — в операцию, строки совладельцев — на место
   общей строки «Совладельцам» в порядке конвертов, отметки выдачи — на место общей отметки. */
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
