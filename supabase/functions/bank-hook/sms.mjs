// bank-hook/sms.mjs · разбор SMS банка и проверка секрета. Без обращений к базе — проверяется пробой.

/** Секрет не задан — закрыто для всех; сравнение не выдаёт время по совпавшему началу. */
export function hookAllowed(secret, got) {
  const a = String(secret || ""), b = String(got || "");
  if (a.length < 16) return false;
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

// Из SMS вытаскиваем ВСЕ числа, похожие на сумму: «1 900 137», «1.900.137», «1900137,00» — нормализуем.
export function amounts(text) {
  const out = [], re = /(\d[\d\s.,]{3,})/g; let m;
  while ((m = re.exec(text))) {
    const n = Number(m[1].replace(/[\s.]/g, "").replace(/,\d{1,2}$/, "").replace(/,/g, ""));
    if (Number.isFinite(n) && n > 1000) out.push(n);
  }
  return [...new Set(out)];
}

/** Списание, а не поступление. */
export const isOutgoing = (text) => !/попол|postup|prihod|kirim|received|\+/i.test(text) && /spisan|rasxod|chiqim|otpravl/i.test(text);
