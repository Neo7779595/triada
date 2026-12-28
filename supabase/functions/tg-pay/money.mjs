// tg-pay/money.mjs · деньги оплаты подписки: сумы для Узбекистана, доллары для остальных стран.
//
// Узбекистан платит как раньше — сумы на карту Humo/Uzcard (настройки pay_card / pay_holder),
// уникальный «хвост» 1–999 сум. Казахстан, Кыргызстан, Таджикистан и другие страны — доллары на Visa
// (pay_card_usd / pay_holder_usd, имя латиницей — так требует, например, Kaspi), «хвост» 1–99 центов.
// Рядом с долларами — «≈ в вашей валюте» по курсу ЦБ Узбекистана (billing_fx() в базе).
//
// Модуль чистый: ни базы, ни Telegram — их передают снаружи. Им пользуются бот (tg-pay),
// мини-приложение (mini) и напоминания (tg-cron); проверяет его tests/probe_billingusd.js.

/** @type {Record<string, {name: string, flag: string, ccy: string, local: (string|null), how?: string}>} */
export const COUNTRIES = {
  UZ: { name: "Узбекистан", flag: "🇺🇿", ccy: "UZS", local: null },
  KZ: { name: "Казахстан", flag: "🇰🇿", ccy: "USD", local: "KZT",
        how: "Kaspi: Переводы → Международные переводы → на карту Visa. Имя получателя — латиницей, как ниже." },
  KG: { name: "Кыргызстан", flag: "🇰🇬", ccy: "USD", local: "KGS",
        how: "Приложение банка (MBANK, Банк Азии, DemirBank и др.): перевод за рубеж на карту Visa." },
  TJ: { name: "Таджикистан", flag: "🇹🇯", ccy: "USD", local: "TJS",
        how: "Alif или приложение вашего банка: перевод за рубеж на карту Visa." },
  XX: { name: "Другая страна", flag: "🌍", ccy: "USD", local: null,
        how: "Перевод с вашей карты на карту Visa за рубеж в приложении банка." },
};
/** @type {Record<string, string>} */
export const LOCAL_SIGN = { KZT: "₸", KGS: "сом", TJS: "смн" };

export function countryOf(code) {
  const c = String(code || "").toUpperCase();
  return COUNTRIES[c] ? c : "UZ";
}
export function currencyOf(country) { return COUNTRIES[countryOf(country)].ccy; }

const groups = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/* «249 437 сум» · «$20.37» */
export function fmtMoney(amount, ccy) {
  const v = Number(amount);
  if (!Number.isFinite(v)) return "—";
  if (ccy === "USD") return "$" + v.toFixed(2).replace(/\.00$/, "");
  return groups(Math.round(v)) + " сум";
}
/* Сумма к переводу ровно до цента/сума — то, что копируют в банк: «20.37» · «249437» */
export function plainAmount(amount, ccy) {
  const v = Number(amount);
  return ccy === "USD" ? v.toFixed(2) : String(Math.round(v));
}

/* «≈ 10 185 ₸» по курсам ЦБ: fx = { KZT: тенге за $1, … } (billing_fx()). Нет курса — пусто. */
export function approxLocal(usd, country, fx) {
  const loc = COUNTRIES[countryOf(country)].local;
  const rate = loc && fx ? Number(fx[loc]) : NaN;
  const v = Number(usd);
  if (!loc || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(v)) return "";
  return "≈ " + groups(Math.round(v * rate)) + " " + LOCAL_SIGN[loc];
}

/* Сумма счёта за тариф — как billing_price() в базе: месяц — цена × месяцы, 3 месяца — квартальная цена. */
export function tariffPrice(t, ccy, months = 1) {
  if (!t) return null;
  const m = Math.max(1, Math.min(12, Number(months) || 1));
  // квартал: квартальная цена, а если её нет — 2 месяца (плати за 2 — получи 3), как на сайте и в базе
  if (ccy === "USD") {
    if (t.price_usd == null || !(Number(t.price_usd) > 0)) return null;
    if (m === 3) return Number(t.quarterly_price_usd) > 0 ? Number(t.quarterly_price_usd) : Math.round(Number(t.price_usd) * 200) / 100;
    return Math.round(Number(t.price_usd) * m * 100) / 100;
  }
  if (typeof t.price !== "number" || t.price <= 0) return null;
  if (m === 3) return Number(t.quarterly_price) > 0 ? Number(t.quarterly_price) : t.price * 2;
  return t.price * m;
}

/* Карта и получатель для валюты. Долларовая касса работает, только когда задана Visa. */
export function payCard(S, ccy) {
  const s = S || {};
  if (ccy === "USD") {
    const card = String(s.pay_card_usd || "").trim();
    return card ? { card, holder: String(s.pay_holder_usd || "").trim() } : null;
  }
  return { card: String(s.pay_card || "").trim() || "карта не настроена", holder: String(s.pay_holder || "").trim() };
}
/* Доллары доступны: есть Visa и хотя бы один продаваемый тариф (sort < 99) с ценой в долларах —
   то же правило, что billing_usd_on() в базе. */
export function usdEnabled(S, tariffs) {
  return !!payCard(S, "USD") && (tariffs || []).some((t) => (t.sort == null || Number(t.sort) < 99) && tariffPrice(t, "USD") != null);
}

/* Строки «Сумма / Карта / Получатель / как перевести» для счёта в боте (HTML Telegram). */
export function payLines(order, S, fx, esc) {
  const e = esc || ((x) => String(x));
  const ccy = order.currency === "USD" ? "USD" : "UZS";
  const pc = payCard(S, ccy) || { card: "карта не настроена", holder: "" };
  const country = countryOf(order.country || (ccy === "USD" ? "XX" : "UZ"));
  const approx = ccy === "USD" ? approxLocal(order.amount, country, fx) : "";
  if (ccy !== "USD") {   // сумы — слово в слово как раньше
    return `Сумма — <code>${groups(Math.round(Number(order.amount)))}</code> сум\n` +
      `Карта — <code>${e(pc.card)}</code>\n` + (pc.holder ? `Получатель — ${e(pc.holder)}\n` : "") +
      `Последние цифры — <b>${e(String(order.tail))}</b>, по ним платёж найдётся автоматически`;
  }
  let s = `Сумма — <code>${e(fmtMoney(order.amount, ccy))}</code>${approx ? " " + e(approx) : ""}\n` +
          `Карта Visa — <code>${e(pc.card)}</code>\n` +
          (pc.holder ? `Получатель — <code>${e(pc.holder)}</code>\n` : "");
  {
    s += `Последние цифры — <b>${e(String(order.tail).padStart(2, "0"))} ¢</b>, по ним платёж найдётся\n`;
    s += `\n${e(COUNTRIES[country].how)}\nПереведите ровно ${e(fmtMoney(order.amount, ccy))}: банк сам пересчитает из вашей валюты.`;
  }
  return s;
}

/* Подсказка распознаванию чека: валюта и что искать. */
export function receiptPrompt(ccy) {
  const where = ccy === "USD"
    ? "Чек о переводе денег за рубеж на карту Visa (Kaspi, MBANK, Банк Азии, DemirBank, Alif, Душанбе Сити и др.). Сумма может быть в тенге, сомах, сомони, долларах или сумах. "
    : "На изображении — чек о переводе денег (Payme, Uzum или банк Узбекистана). ";
  return where +
    "Извлеки поля и верни ТОЛЬКО JSON, без пояснений и markdown:\n" +
    '{"is_receipt": true, если это чек или подтверждение перевода; false, если любая другая картинка (реклама, переписка, фото, логотип), ' +
    '"amount": число — списанная сумма, без пробелов, или null, ' +
    '"currency": "UZS"|"USD"|"KZT"|"KGS"|"TJS"|"RUB"|null — валюта этой суммы, ' +
    '"credited": число — сумма зачисления получателю, если в чеке указана отдельно, иначе null, ' +
    '"credited_currency": валюта зачисления или null, ' +
    '"receipt_no": "номер чека/транзакции" или null, ' +
    '"paid_at": "ISO 8601 дата-время" или null, ' +
    '"card_last4": "последние 4 цифры карты ПОЛУЧАТЕЛЯ" или null, ' +
    '"provider": "payme"|"uzum"|"kaspi"|"mbank"|"alif"|"other"|null}';
}

/* Допуск на комиссию и курс банка отправителя, когда в чеке не доллары. */
export const FX_TOLERANCE = 0.03;

/* Проверка суммы чека. Сумы — как раньше: совпадение до сума.
   Доллары: в чеке доллары — до цента; в чеке местная валюта — по курсу ЦБ ±3% (ok:'approx' — решает человек). */
export function amountCheck(order, v, fx) {
  const amt = v && v.amount != null ? Number(v.amount) : NaN;
  if (order.currency !== "USD") {
    return { ok: Number.isFinite(amt) && Math.abs(amt - Number(order.amount)) < 1, how: "exact" };
  }
  const want = Number(order.amount);
  const pairs = [[v && v.credited, v && v.credited_currency], [v && v.amount, v && v.currency]];
  for (const [a, c] of pairs) {
    const x = Number(a);
    if (Number.isFinite(x) && String(c || "").toUpperCase() === "USD") return { ok: Math.abs(x - want) < 0.005, how: "exact" };
  }
  for (const [a, c] of pairs) {
    const x = Number(a), cc = String(c || "").toUpperCase(), rate = fx ? Number(cc === "UZS" ? fx.UZS : fx[cc]) : NaN;
    if (Number.isFinite(x) && Number.isFinite(rate) && rate > 0) {
      const usd = x / rate;
      return { ok: Math.abs(usd - want) <= want * FX_TOLERANCE, how: "approx", usd: Math.round(usd * 100) / 100 };
    }
  }
  return { ok: false, how: "none" };
}

/* Сумма из чека для админа: «10 230 KZT» · «$20.37» · «249 437 сум» */
export function receiptAmountText(v) {
  if (!v || v.amount == null || !Number.isFinite(Number(v.amount))) return "—";
  const c = String(v.currency || "").toUpperCase();
  if (c === "USD") return fmtMoney(v.amount, "USD");
  if (!c || c === "UZS") return fmtMoney(v.amount, "UZS");
  return groups(Math.round(Number(v.amount))) + " " + (LOCAL_SIGN[c] || c);
}

/* ── Срок: месяц или квартал (плати за 2 — получи 3 месяца) ── */
/** @param {unknown} m @returns {1|3} */
export function monthsOf(m) { return Number(m) === 3 ? 3 : 1; }
/* До какого дня доступ: месяц — 30 дней, квартал — 90 (от «сегодня», в датах UTC). «2026-12-21» + 3 → «2027-03-21». */
export function paidUntilFor(months, now = Date.now()) {
  return new Date(Number(now) + 30 * monthsOf(months) * 86400e3).toISOString().slice(0, 10);
}
/* Цена без срока: «249 000 сум», «$21 ≈ 9 743 ₸» — для кнопок, где срок уже написан. */
export function priceOnlyText(t, ccy, months, country, fx) {
  const p = tariffPrice(t, ccy, monthsOf(months));
  if (p == null) return "";
  return fmtMoney(p, ccy) + (ccy === "USD" && approxLocal(p, country, fx) ? " " + approxLocal(p, country, fx) : "");
}
/* «за месяц» · «за 3 месяца» */
export function periodText(m) { return monthsOf(m) === 3 ? "за 3 месяца" : "за месяц"; }
/* Цена тарифа за срок, текстом: «249 000 сум за месяц», «$42 за 3 месяца ≈ 3 674 сом». */
export function priceForText(t, ccy, months, country, fx) {
  const p = tariffPrice(t, ccy, monthsOf(months));
  if (p == null) return "";
  return `${fmtMoney(p, ccy)} ${periodText(months)}` + (ccy === "USD" ? (approxLocal(p, country, fx) ? " " + approxLocal(p, country, fx) : "") : "");
}
/* Ссылка с сайта: t_<тариф>[-<страна>][-m3] → { key, country, months }; не наша ссылка — null. */
export function parseStartArg(arg) {
  const m = /^t_([a-z0-9_]{2,40}?)(?:-(uz|kz|kg|tj|xx))?(?:-m(1|3))?$/i.exec(String(arg || ""));
  if (!m) return null;
  return { key: m[1].toLowerCase(), country: m[2] ? m[2].toUpperCase() : undefined, months: m[3] ? monthsOf(m[3]) : undefined };
}
