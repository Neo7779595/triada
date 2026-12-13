// Права бота и «вопрос о деньгах?» — чистые функции без сети и базы: их проверяет tests/probe_botfin.js.

export function accessOf(prof) {
  prof = prof || {};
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
  /* Деньги агентства в боте — владельцу и директору с правом на финансы (решение владельца 2026-12-13), как в
     базе: финансы читает can_view('finance') (у директора — только с правом «Финансы»), совладельцев —
     can_see_owners (владелец, директор). Раньше их видел любой ПМ и любой с «директор/бухгалтер» в должности.
     Клиент, ушедший и профиль без агентства — никогда. */
  const active = prof.role !== "client" && !prof.archived_at && !!prof.agency_id;
  const isFin = active && (isOwner || (isDirector && perms.finance?.view === true));
  const modules = ["overview","projects","team","finance","cycles","kpi","calendar","deadlines","leaderboard","tools","kb"].filter(m => m === "finance" ? isFin : can(m));
  return {
    isOwner, isPM, isDirector, canBypass,
    isFin,
    isManager: canBypass || roleMgr,
    can, projectScope, modules,
  };
}

/* Вопрос о деньгах? Денежные слова — целыми словами и сочетаниями, чтобы «счёт» не находился в «насчёт»,
   «долг» в «должность», «свободн» в «свободна ли Мария»; и названия счетов, конвертов и статей агентства —
   тоже целыми словами (имён совладельцев здесь нет: «как дела у Абдурауфа» — не о деньгах).
   Уточнение («а в ноябре?») — о деньгах, если о деньгах был последний ответ бота (fin в meta). */
const W = "(?<![\\p{L}\\p{N}])";
const E = "(?![\\p{L}\\p{N}])";
const FIN_WORDS = new RegExp(W + "(" + [
  "приход\\p{L}*", "приш(ло|ли|ёл|ел)\\s+(денег|деньги|оплат\\p{L}*|от\\s+клиент\\p{L}*)", "расход\\p{L}*", "потрат\\p{L}*", "трат\\p{L}*", "прибыл\\p{L}*", "убыт\\p{L}*", "марж\\p{L}*",
  "деньг\\p{L}*", "денег", "денежн\\p{L}*", "касс\\p{L}*", "сч[её]т(а|у|ом|е|ах|ов|ам|ами)?", "баланс\\p{L}*",
  "остат\\p{L}*\\s+(на|по|в|денег|средств|сч\\p{L}*|карт\\p{L}*|касс\\p{L}*)", "остаток\\s*\\??$",
  "конверт\\p{L}*", "резерв\\p{L}*", "фонд\\p{L}*", "садак\\p{L}*", "распредел\\p{L}*", "долг(и|ов|а|ам)?", "должник\\p{L}*", "(нам|мне|агентству)\\s+долж\\p{L}*", "долж\\p{L}*\\s+(нам|мне|денег|деньги)", "задолж\\p{L}*",
  "выплат\\p{L}*", "выдал\\p{L}*", "зарплат\\p{L}*", "аренд\\p{L}*", "налог\\p{L}*", "аванс\\p{L}*", "оплат\\p{L}*", "заплат\\p{L}*",
  "заработ\\p{L}*", "выручк\\p{L}*", "оборот\\p{L}*", "mrr", "финанс\\p{L}*", "бюджет\\p{L}*", "изъя\\p{L}*", "вклад\\p{L}*", "внёс", "внес(ли|ла)?",
  "взял(а|и)?\\s+(из|сверх|денег|деньги)", "совладел\\p{L}*", "дол(я|ю|и|ей)\\s+(прибыл|совладел|партн)\\p{L}*", "займ\\p{L}*", "заём", "кредит\\p{L}*",
  "перевод\\p{L}*\\s+(на|с)\\s+сч\\p{L}*", "сум", "сумм\\p{L}*", "доллар\\p{L}*", "млн", "миллион\\p{L}*",
  "свободн\\p{L}*\\s+(денег|деньги|средств)", "кассов\\p{L}*", "ждём\\s+(оплат|денег|поступ)\\p{L}*", "ждем\\s+(оплат|денег|поступ)\\p{L}*",
  "поступлени\\p{L}*", "плат[её]ж\\p{L}*", "сколько\\s+(ушло|потратили|заработали)",
].join("|") + ")" + E, "iu");
const FIN_WORK = new RegExp(W + "(задач\\p{L}*|проект\\p{L}*|съ[её]мк\\p{L}*|расписан\\p{L}*|созвон\\p{L}*|встреч\\p{L}*|свобод\\p{L}*|дедлайн\\p{L}*|отч[её]т\\p{L}*|напомн\\p{L}*|спасибо|ок|понял\\p{L}*|у\\s+меня|мне|план\\p{L}*|будет|дела|делать)" + E, "iu");
const FIN_FOLLOW = new RegExp("^(а|и|ну|а\\s+если)" + E + "|" + W + "(январ|феврал|март|апрел|ма[йея]|июн|июл|август|сентябр|октябр|ноябр|декабр|год|месяц|квартал|недел|вчера|сегодня|прошл|позапрошл|этот|этом|тот|том|всего|итого|итог)\\p{L}*" + E, "iu");
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function isFinanceQ(q, fin, history = []) {
  const t = String(q || "").toLowerCase();
  if (FIN_WORDS.test(t)) return true;
  const names = [];
  (fin?.accounts || []).forEach((a) => names.push(a.name));
  (fin?.envelopes || []).forEach((e) => { names.push(e.name); if (e.category) names.push(e.category); });
  /* статьи («Реклама», «Сервисы») — обычные слова: о деньгах, только если спрашивают «сколько» или «куда ушло» */
  if (/(?<![\p{L}])(сколько|ушл\p{L}*)(?![\p{L}])/iu.test(t)) (fin?.categories || []).forEach((c) => names.push(c));
  if (names.some((n) => { const x = String(n || "").trim().toLowerCase(); return x.length >= 3 && new RegExp(W + esc(x) + E, "iu").test(t); })) return true;
  /* Уточнение после ответа о деньгах: короткое, со словом времени или «а …», и не о работе —
     иначе «спасибо» и «какие задачи на завтра» навсегда оставались бы в деньгах */
  const last = [...history].reverse().find((h) => h.role === "assistant");
  if (!(last && last.meta && last.meta.fin) || t.length > 60 || FIN_WORK.test(t)) return false;
  return FIN_FOLLOW.test(t);
}
