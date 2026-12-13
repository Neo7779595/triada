// Права бота и «вопрос о деньгах?» — чистые функции без сети и базы: их проверяет tests/probe_botfin.js.

export function accessOf(prof) {
  const isOwner = prof.role === "agency_owner" || prof.role === "superadmin";
  const isPM = !!prof.is_pm;
  const isDirector = !!prof.is_director;
  const canBypass = isOwner || isPM || isDirector;
  const perms = prof.permissions || {};
  const t = ((prof.role_title || "") + " " + (prof.dept || "")).toLowerCase();
  const roleMgr = /директор|руковод|менеджер|pm/.test(t);
  const can = (mod, action = "view") => {
    if (canBypass) return true;
    const m = perms[mod];
    if (m && typeof m === "object" && action in m) return !!m[action];
    return false;
  };
  const projectScope = canBypass ? "all" : (perms.projects?.scope || "all");
  /* Деньги агентства в боте — только владельцу и директору (решение владельца 2026-12-13). Раньше их видел
     любой ПМ и любой с «директор/руководитель/бухгалтер» в должности: в кабинете ПМ видит только свои проекты. */
  const isFin = isOwner || isDirector;
  const modules = ["overview","projects","team","finance","cycles","kpi","calendar","deadlines","leaderboard","tools","kb"].filter(m => m === "finance" ? isFin : can(m));
  return {
    isOwner, isPM, isDirector, canBypass,
    isFin,
    isManager: canBypass || roleMgr,
    can, projectScope, modules,
  };
}

/* Вопрос о деньгах? Слова денег и названия счетов, конвертов, статей и совладельцев агентства.
   Короткое уточнение после денежного вопроса («а в ноябре?») — тоже о деньгах. */
const FIN_WORDS = /(приход|приш[её]л|пришл|расход|потрат|тратил|прибыл|убыт|маржа|марж|деньг|денег|касс|сч[её]т|баланс|остат|конверт|резерв|фонд|садак|распредел|долг|долж|выплат|зарплат|аренд|налог|аванс|оплат|заплат|заработ|выручк|оборот|mrr|финанс|бюджет|изъя|вклад|совладел|партн[её]р|дол[ея] |займ|заём|кредит|перевод|сум\b|сумм|доллар|\$|млн|миллион|тысяч|свободн|разрыв|ждём|ждем|поступ|платеж|платёж|подписк)/i;
export function isFinanceQ(q, fin, history = []) {
  const t = String(q || "").toLowerCase();
  if (FIN_WORDS.test(t)) return true;
  const names = [];
  (fin?.accounts || []).forEach((a) => names.push(a.name));
  (fin?.envelopes || []).forEach((e) => { names.push(e.name); if (e.category) names.push(e.category); });
  (fin?.owners || []).forEach((o) => names.push(String(o.name || "").split(/\s+/)[0]));
  (fin?.ops || []).forEach((o) => { if (o.category) names.push(o.category); });
  if (names.some((n) => { const x = String(n || "").trim().toLowerCase(); return x.length >= 3 && t.includes(x); })) return true;
  const lastUser = [...history].reverse().find((h) => h.role === "user");
  return !!lastUser && t.length <= 80 && FIN_WORDS.test(String(lastUser.content || "").toLowerCase());
}
