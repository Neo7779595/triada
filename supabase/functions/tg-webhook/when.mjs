// Дата в вопросе: «сегодня», «10 декабря», «неделю назад», «на прошлой неделе», «за ноябрь», «в пятницу». Чистая функция —
// проверка tests/probe_tgcontent.js. Возвращает {from, to, kind: day|week|month} или null, если даты в тексте нет.
// Число без года — ближайшее к сегодняшнему: 28 декабря «10 января» — следующий год, а «10 декабря» — этот.
const D = (iso) => new Date(iso + "T00:00:00Z"), iso = (d) => d.toISOString().slice(0, 10);
export const plusDay = (s, n) => iso(new Date(D(s).getTime() + n * 864e5));
const MON = ["январ", "феврал", "март", "апрел", "ма(?:й|я|е|ю)", "июн", "июл", "август", "сентябр", "октябр", "ноябр", "декабр"];
const WDAY = [["воскресень", 0], ["понедельник", 1], ["вторник", 2], ["сред[уаые]", 3], ["четверг", 4], ["пятниц", 5], ["суббот", 6]];
const N = { "один": 1, "одну": 1, "два": 2, "две": 2, "три": 3, "четыре": 4, "пять": 5, "шесть": 6, "семь": 7, "восемь": 8, "девять": 9, "десять": 10 };
const L = "(?<![а-яa-z0-9])", R = "(?![а-яa-z0-9])";
const ok = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? iso(x) : null; };
const near = (today, m, d) => { const y = Number(today.slice(0, 4)); return [y - 1, y, y + 1].map((q) => ok(q, m, d)).filter(Boolean).sort((a, b) => Math.abs(D(a) - D(today)) - Math.abs(D(b) - D(today)))[0] || null; };
export const monthOf = (y, m) => ({ from: y + "-" + String(m).padStart(2, "0") + "-01", to: iso(new Date(Date.UTC(y, m, 0))), kind: "month" });
const day = (s) => s ? { from: s, to: s, kind: "day" } : null;
export function parseWhen(text, today) {
  const t = String(text || "").toLowerCase().replace(/ё/g, "е"), has = (re) => new RegExp(L + re + R).exec(t);
  let m;
  if ((m = /(\d{4})-(\d{2})-(\d{2})/.exec(t))) return day(ok(+m[1], +m[2], +m[3]));
  if ((m = /(?<!\d)(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?!\d)/.exec(t)) && +m[2] >= 1 && +m[2] <= 12) return day(m[3] ? ok(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]) : near(today, +m[2], +m[1]));
  for (let i = 0; i < 12; i++) if ((m = new RegExp("(?<!\\d)(\\d{1,2})(?:-?го)?\\s+" + MON[i] + "[а-я]*(?:\\s+(\\d{4}))?").exec(t))) return day(m[2] ? ok(+m[2], i + 1, +m[1]) : near(today, i + 1, +m[1]));
  if (has("позавчера")) return day(plusDay(today, -2)); if (has("послезавтра")) return day(plusDay(today, 2));
  if (has("вчера[а-я]*")) return day(plusDay(today, -1)); if (has("завтра[а-я]*")) return day(plusDay(today, 1)); if (has("сегодня[а-я]*|сейчас")) return day(today);
  const num = "(\\d{1,3}|" + Object.keys(N).join("|") + ")?\\s*", q = (x) => x === undefined || x === "" ? 1 : N[x] || Number(x) || 1;
  if ((m = has(num + "(день|дня|дней|недел[юяиь]|недель|месяц[аев]*)\\s+назад"))) { const n = q(m[1]); if (/^мес/.test(m[2])) { const [y, k, d] = today.split("-").map(Number), z = new Date(Date.UTC(y, k - 1 - n, 1)), last = new Date(Date.UTC(z.getUTCFullYear(), z.getUTCMonth() + 1, 0)).getUTCDate(); return day(ok(z.getUTCFullYear(), z.getUTCMonth() + 1, Math.min(d, last))); } return day(plusDay(today, -n * (/^нед/.test(m[2]) ? 7 : 1))); }
  if ((m = has("через\\s+" + num + "(день|дня|дней|недел[юяи]|недель)"))) return day(plusDay(today, q(m[1]) * (/^нед/.test(m[2]) ? 7 : 1)));
  const wd = D(today).getUTCDay() || 7, mon = plusDay(today, 1 - wd), wk = (s) => ({ from: s, to: plusDay(s, 6), kind: "week" });
  if (has("(прошл|предыдущ)[а-я]*\\s+недел[а-я]*")) return wk(plusDay(mon, -7)); if (has("(следующ|будущ)[а-я]*\\s+недел[а-я]*")) return wk(plusDay(mon, 7));
  if (has("(за|последн[а-я]*)\\s+(7 дней|неделю)|последн[а-я]*\\s+недел[а-я]*")) return { from: plusDay(today, -6), to: today, kind: "week" }; if (has("(эт|текущ)[а-я]*\\s+недел[а-я]*|на\\s+неделе|на\\s+неделю")) return wk(mon);
  const [Y, M] = today.split("-").map(Number), mo = (k) => { const z = new Date(Date.UTC(Y, M - 1 + k, 1)); return monthOf(z.getUTCFullYear(), z.getUTCMonth() + 1); };
  if (has("прошл[а-я]*\\s+месяц[а-я]*")) return mo(-1); if (has("следующ[а-я]*\\s+месяц[а-я]*")) return mo(1); if (has("(эт|текущ)[а-я]*\\s+месяц[а-я]*|за\\s+месяц")) return mo(0);
  for (let i = 0; i < 12; i++) if ((m = new RegExp(L + MON[i] + "[а-я]*(?:\\s+(\\d{4}))?" + R).exec(t))) { if (m[1]) return monthOf(+m[1], i + 1); const c = near(today, i + 1, 15); return monthOf(+c.slice(0, 4), i + 1); }
  for (const [re, k] of WDAY) if ((m = has("(прошл[а-я]*\\s+|следующ[а-я]*\\s+)?" + re + "[а-я]*"))) { const c = D(today).getUTCDay(); if (/^прошл/.test(m[1] || "")) return day(plusDay(today, -(((c - k + 7) % 7) || 7))); const n = (k - c + 7) % 7; return day(plusDay(today, n && /(был[оаи]|вышл|опубликован)/.test(t) ? n - 7 : n)); }
  return null;
}
