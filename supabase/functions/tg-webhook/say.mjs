// tg-webhook · фраза → черновик задачи или записи в расписание. Без модели: разбирает код — сразу и без выдумок. Имена и проекты
// берём только из базы; чего не понял — не додумывает, а спрашивает кнопкой. Чистые функции — tests/probe_botcreate.js.
import { findProjects } from "./content.mjs";

const D = (iso) => new Date(iso + "T00:00:00Z"), iso = (d) => d.toISOString().slice(0, 10);
export const plus = (s, n) => iso(new Date(D(s).getTime() + n * 864e5));
export const low = (s) => String(s || "").toLowerCase().replace(/ё/g, "е");          // длина та же: по ней вырезаем из исходной фразы
const L = "(?<![а-яa-z0-9])", R = "(?![а-яa-z0-9])";
const two = (n) => String(n).padStart(2, "0");

/* ——— это просьба создать? «создай задачу …», «поручи Мираншаху …», «запиши съёмку …». Вопросы и рассказы — нет ——— */
const VERB = "(?:созда(?:й|йте|ть|дим)|постав(?:ь|ьте|ить|им)|добав(?:ь|ьте|ить|им)|завед(?:и|ите|ем)|завести|запиш(?:и|ите|ем)|записать|назнач(?:ь|ьте|ить|им)|поруч(?:и|ите|ить|им)|заплан(?:ируй|ируйте|ировать|ируем)|заброн(?:ируй|ируйте|ировать|ируем)|оформ(?:и|ите|ить|им)|внес(?:и|ите|ем)|внести|сдела(?:й|йте)|новая|новую|новое|нужна|нужно|надо)";
const KIND = [["shoot", "съемочн[а-я]*\\s+д(?:ень|ня)|съемк[а-я]*|фотосесси[а-я]*|видеосъемк[а-я]*", "Съёмка"], ["call", "созвон[а-я]*|звон(?:ок|ка|ку)|зум|zoom", "Звонок"], ["meeting", "встреч[а-я]*|совещани[а-я]*|планерк[а-я]*|переговор[а-я]*|брифинг[а-я]*", "Встреча"], ["montage", "монтаж[а-я]*", "Монтаж"], ["other", "эфир[а-я]*|мероприяти[а-я]*|событи[а-я]*|запис[ьи]", "Событие"]];
const NOUN_T = "(?:задач[а-я]*|поручени[а-я]*|дел[оа])", NOUN_B = KIND.map((k) => k[1]).join("|"), HEAD = "^(?:(?:слушай|пожалуйста|привет|бот|так|ну|эй|и|а|давай|смотри|мне|можешь|можете|хочу|нужно|надо|прошу)[\\s,.!-]+){0,4}";
const STRONG = "(?:созда(?:й|йте|ть|дим)|постав(?:ь|ьте|ить|им)|добав(?:ь|ьте|ить|им)|завед(?:и|ите|ем)|завести|запиш(?:и|ите|ем)|записать|назнач(?:ь|ьте|ить|им)|заплан(?:ируй|ируйте|ировать|ируем)|заброн(?:ируй|ируйте|ировать|ируем)|оформ(?:и|ите|ить|им)|внес(?:и|ите|ем)|внести)";
/* просят сделать что-то другое: «создай сценарий съёмки», «пост про встречу» */
const NOTIT = /(?<![а-я])(?:пост|посты|отчет|отчеты|текст|тексты|сценари|списо|списк|план|плана|иде|описани|креатив|сторис|рилс|таблиц|документ|презентаци|письм|сообщени|напоминани|проект|папк|про|об?)(?:[а-я]{0,4})(?![а-я])/;
const bareWords = (x) => { let t = x; for (const f of [(q) => dateIn(q, "2026-01-01"), (q) => timeIn(q, "booking"), (q) => lenIn(q)]) { const h = f(t); if (h) t = t.slice(0, h.from) + " " + t.slice(h.to); } return wordsOf(t).filter((w) => !JUNK.has(w.w) && !/^(?:мне|нам|себе|меня|пожалуйста|срочно|новую|одну|час|часов|время|задач[ау])$/.test(w.w)).length; };
export function wantsCreate(text) {
  const t = low(text).trim(); if (t.length < 6 || t.length > 1500 || /^(как|почему|зачем|где|кто|когда|сколько|какие|какая|что)(?![а-я])/.test(t)) return null;
  let m;
  if ((m = new RegExp(HEAD + VERB + "[\\s,]+(?:мне\\s+|пожалуйста,?\\s+|еще\\s+|одну\\s+|новую\\s+|новое\\s+|срочную\\s+|важную\\s+|срочно\\s+|сложную\\s+|легкую\\s+|простую\\s+|среднюю\\s+){0,3}(?:(?:в|на)\\s+(расписани[а-я]*|календар[а-я]*)|(" + NOUN_T + ")" + R + "|(" + NOUN_B + ")" + R + ")").exec(t)))
    return { kind: m[2] ? "task" : "booking", at: m[2] ? m[0].length : m[3] ? m[0].length - m[3].length : m[0].length };
  if ((m = new RegExp(HEAD + "поруч(?:и|ите|ить)" + R).exec(t))) return { kind: "task", at: m[0].length };
  if ((m = new RegExp(HEAD + "да(?:й|йте|ть)\\s+(?:новую\\s+)?задачу" + R).exec(t)) && /[а-я](?:ть|ти|чь|ться)(?![а-я])/.test(t.slice(m[0].length))) return { kind: "task", at: m[0].length };
  if ((m = new RegExp(HEAD + "заброн(?:ируй|ируйте|ировать)" + R).exec(t))) return { kind: "booking", at: m[0].length };
  /* «Нужно, чтобы Мираншах отправил смету, создай задачу» */
  if (new RegExp("[а-я](?:[\\s,.!-]+)" + STRONG + "\\s+(?:(?:ему|ей|им)\\s+)?(?:это\\s+)?(?:как\\s+)?(?:на\\s+это\\s+)?задач[ау]\\s*[.!]*$").test(t)) return { kind: "task", at: 0, loose: true };
  if (/назнач(?:ь|ьте|ить|им)(?![а-я])[\s\S]{0,60}ответственн[а-я]*\s+за\s/.test(t)) return { kind: "task", at: 0, loose: true };
  /* порядок слов любой: «назначь на завтра съёмку», «Мираншаху поставь задачу», «запиши: завтра, съёмка …». Между глаголом и словом — только срок, час и имя */
  if ((m = new RegExp("^([\\s\\S]{0,60}?)" + L + STRONG + R).exec(t)) && wordsOf(m[1]).length <= 5) {
    const from = m[0].length, r = t.slice(from), k = new RegExp(L + "(?:(задач[ау]|поручение|дело)|(" + NOUN_B + ")|(?:в|на)\\s+(?:расписани|календар)[а-я]*)" + R).exec(r), mid = k ? r.slice(0, k.index) : r;
    if (k && !NOTIT.test(m[1] + " " + mid) && bareWords(mid) <= 3) return { kind: k[1] ? "task" : "booking", at: 0, loose: true };
    if (!k && /задач[ау](?![а-я])/.test(m[1])) return { kind: "task", at: 0, loose: true };   // «Мираншаху задачу поставь …»
    /* «назначь Мираншаху подготовить смету» */
    if (/^(?:назнач|постав)/.test(m[0].slice(m[1].length)) && !k && !NOTIT.test(r) && /^\s+[а-яa-z-]+(?:\s+[а-яa-z-]+)?\s+[а-я]+(?:ть|ти|чь|ться)(?![а-я])/.test(r)) return { kind: "task", at: from };
  }
  /* без глагола: «съёмка завтра с 18 до 22 …», «задача стажёру: проверить тексты» */
  if (!/\?\s*$/.test(t) && !/(?:(?<![а-я])не(?![а-я])|отмен|перенос|перенес|сдвин|не\s+будет|прош[ел]|была|было|были|закончил|состоял|готов|выполнен|сделан)/.test(t)) {
    if ((m = new RegExp(L + "(?<!(?<![а-я])(?:на|в|о|об|про|после|до|перед|со?|за|по)\\s)(?:" + NOUN_B + ")" + R).exec(t)) && wordsOf(t.slice(0, m.index)).length <= 3 && !NOTIT.test(t.slice(0, m.index)) && dateIn(t, "2026-01-01") && timeIn(t, "booking")) return { kind: "booking", at: 0, loose: true };
    if ((m = /^задач[ау](?![а-я])\s*[:—-]?/.exec(t)) && /[а-я](?:ть|ти|чь|ться)(?![а-я])/.test(t)) return { kind: "task", at: m[0].length };
  }
  /* «на завтра съёмку в 15:00 запиши в расписание» */
  if (new RegExp(L + VERB + R).test(t) && new RegExp("(?:в|на)\\s+(?:расписани|календар)").test(t) && t.length < 400) return { kind: "booking", at: 0 };
  return null;
}

/* ——— дата вперёд ——— */
const MON = ["январ[а-я]*", "феврал[а-я]*", "март[а-я]*", "апрел[а-я]*", "ма[йяею]", "июн[а-я]*", "июл[а-я]*", "август[а-я]*", "сентябр[а-я]*", "октябр[а-я]*", "ноябр[а-я]*", "декабр[а-я]*"];
const ORD = ["перво", "второ", "третье", "четверто", "пято", "шесто", "седьмо", "восьмо", "девято", "десято", "одиннадцато", "двенадцато", "тринадцато", "четырнадцато", "пятнадцато", "шестнадцато", "семнадцато", "восемнадцато", "девятнадцато", "двадцато"];
const NUM = { "полтора": 1.5, "один": 1, "одного": 1, "одну": 1, "час": 1, "два": 2, "две": 2, "двух": 2, "три": 3, "трех": 3, "четыре": 4, "четырех": 4, "пять": 5, "пяти": 5, "шесть": 6, "шести": 6, "семь": 7, "семи": 7, "восемь": 8, "восьми": 8, "девять": 9, "девяти": 9, "десять": 10, "десяти": 10, "одиннадцать": 11, "одиннадцати": 11, "двенадцать": 12, "двенадцати": 12 };
const NW = Object.keys(NUM).filter((x) => x !== "час" && x !== "полтора").sort((a, b) => b.length - a.length).join("|"), n = (x) => NUM[x] || Number(x);
const WDAY = [["воскресень[а-я]*", 0], ["понедельник[а-я]*", 1], ["вторник[а-я]*", 2], ["сред[уаые]", 3], ["четверг[а-я]*", 4], ["пятниц[а-я]*", 5], ["суббот[а-я]*", 6]];
const real = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? iso(x) : null; };
const ahead = (today, m, d) => { const y = Number(today.slice(0, 4)), a = real(y, m, d); return a && a >= today ? a : real(y + 1, m, d); };
const PRE = "(?:(?:крайний\\s+)?срок[а-я]*\\s*[:—-]?\\s*|дедлайн[а-я]*\\s*[:—-]?\\s*|дат[аыу]\\s*[:—-]?\\s*|не\\s+позднее\\s+|(?:на|к|до|в|во|с)\\s+){0,3}";
/* {v, from, to} — что нашли и где это стояло во фразе */
export function dateIn(t, today) {
  const f = (re, g) => { const m = new RegExp(L + PRE + re + R).exec(t); if (!m) return null; const v = g(m); return v ? { v, from: m.index, to: m.index + m[0].length } : null; };
  for (let i = 0; i < 12; i++) { const r = f("(\\d{1,2})(?:-?го|-?е)?\\s+" + MON[i] + "(?:\\s+(20\\d{2})(?:\\s*год[а-я]*)?)?", (m) => m[2] ? real(+m[2], i + 1, +m[1]) : ahead(today, i + 1, +m[1])) ||
    f("(?:(двадцать|тридцать)\\s+)?(" + ORD.join("|") + "|тридцато)(?:го|е)\\s+" + MON[i], (m) => { const k = m[2] === "тридцато" ? 30 : ORD.indexOf(m[2]) + 1; return ahead(today, i + 1, k + (m[1] === "двадцать" ? 20 : m[1] === "тридцать" ? 30 : 0)); }); if (r) return r; }
  return f("(\\d{1,2})[./](0?[1-9]|1[0-2])(?:[./](\\d{2,4}))?(?![.:/]?\\d)(?!\\s*(?:утра|дня|вечера|ночи|час))", (m) => m[3] ? real(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]) : ahead(today, +m[2], +m[1]))
    || f("послезавтра", () => plus(today, 2)) || f("завтра(?:шн[а-я]*(?:\\s+день)?)?", () => plus(today, 1)) || f("сегодня(?:шн[а-я]*(?:\\s+день)?)?", () => today)
    || f("через\\s+(?:(\\d{1,3}|" + NW + ")\\s+)?(день|дня|дней|недел[юяи]|недель|месяц[а-я]*)", (m) => { const k = m[1] ? n(m[1]) : 1; if (!/^мес/.test(m[2])) return plus(today, k * (/^нед/.test(m[2]) ? 7 : 1)); const [y, mo, d] = today.split("-").map(Number), e = new Date(Date.UTC(y, mo + k, 0)); return iso(new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), Math.min(d, e.getUTCDate())))); })
    || f("кон(?:ца|цу|це|ец)\\s+(?:этой\\s+)?недел[а-я]*", () => { const w = D(today).getUTCDay(); return plus(today, (5 - w + 7) % 7); }) || f("кон(?:ца|цу|це|ец)\\s+(?:этого\\s+)?месяц[а-я]*", () => { const [y, m] = today.split("-").map(Number); return iso(new Date(Date.UTC(y, m, 0))); })
    || WDAY.map(([re, k]) => f("(?:(?:эт|ближайш)[а-я]*\\s+)?(следующ[а-я]*\\s+)?" + re, (m) => { const c = D(today).getUTCDay(), mon = plus(today, 1 - (c || 7)); return m[1] ? plus(mon, 7 + (k + 6) % 7) : plus(today, (k - c + 7) % 7 || 7); })).find(Boolean) || null;
}

/* ——— время: «к 6 00 вечера», «в 18:30», «с 15 до 17», «в шесть», «в обед» ——— */
const H = "(\\d{1,2}|" + NW + ")", MI = "(?:\\s*[:.\\s-]\\s*([0-5]\\d))?", PART = "(?:\\s*час[а-я]*)?(?:\\s*(утра|дня|вечера|ночи))?";
const clock = (h, m, part, hint) => { let x = n(h); if (!(x >= 0 && x <= 24)) return null; if (/вечера|дня/.test(part || "") && x < 12) x += 12; else if (/ночи|утра/.test(part || "") && x === 12) x = 0; else if (!part && x >= 1 && x <= (hint || 7) && !/^0\d/.test(String(h))) x += 12; return x > 23 ? null : two(x) + ":" + two(m || 0); };
export function timeIn(t, kind = "") {
  const at = (m, o) => ({ ...o, from: m.index, to: m.index + m[0].length }); let m;
  /* промежуток: «с 18 до 22», «от 18 00 до 22 00», «18:00–22:00», «18 00 22 00». Без предлога — только у записи в расписание */
  const S = "(?:(?:время|начало)\\s*[:—-]?\\s*)?", span = (m, i) => { const b = clock(m[i + 3], m[i + 4], m[i + 5]), a = clock(m[i], m[i + 1], m[i + 2] || (m[i + 5] === "утра" ? "утра" : ""), b && b <= "13:00" ? 0.5 : 7); return a && b && a < b ? at(m, { v: a, end: b }) : null; };
  const both = [L + S + "(?:с|c|от)\\s+" + H + MI + PART + "\\s*(?:до|по|[-–—])\\s*" + H + MI + PART + R]; if (kind === "booking") both.push(L + S + "(?:(?:в|на)\\s+)?" + H + MI + PART + "\\s*(?:до|по)\\s*" + H + MI + PART + R, L + S + "(?:(?:в|на)\\s+)?(\\d{1,2})(?:[:.\\s]([0-5]\\d))?()\\s*[-–—]\\s*(\\d{1,2})(?:[:.\\s]([0-5]\\d))?()" + R + "(?!\\s*(?:" + MON.join("|") + "))", L + S + "(?:(?:в|на)\\s+)?(\\d{1,2})[:.\\s]([0-5]\\d)()[\\s,]+(\\d{1,2})[:.\\s]([0-5]\\d)()" + R);
  for (const re of both) if ((m = new RegExp(re).exec(t))) { const v = span(m, 1); if (v) return v; }
  if ((m = new RegExp(L + "(?:к|до|в)\\s+(?:конц[уа]\\s+(?:рабочего\\s+)?дня)" + R).exec(t))) return at(m, { v: "18:00" });
  if ((m = new RegExp(L + "(?:к|до|в)\\s+(обед[а-я]*|полдень|полудню|полудня)" + R).exec(t))) return at(m, { v: /^обед/.test(m[1]) ? "13:00" : "12:00" });
  if (kind !== "booking" && (m = new RegExp(L + "(?:к|до)\\s+вечер[ау]" + R).exec(t))) return at(m, { v: "18:00" });
  const P = "(?:(?:к|в|во|до|на|с|время\\s*[:—-]?|начало\\s*[:—-]?(?:\\s+в)?)\\s+)?";
  for (const re of [L + P + H + MI + "(?:\\s*час[а-я]*)?\\s*(утра|дня|вечера|ночи)" + R, L + P + "(\\d{1,2})\\s*[:.]\\s*([0-5]\\d)()(?!\\.?\\d)" + R, L + "(?:к|в|во|до|с)\\s+(\\d{1,2})\\s+([0-5]\\d)()" + R, L + "(?:к|в|во|до|с)\\s+" + H + "()(?:\\s*час[а-я]*)()" + R, L + "(?:к|в|во|до|с)\\s+" + H + "()()(?=\\s*(?:[,.;!?]|$|(?:исполнител|ответствен|контрол|провер|это|и|на|по|для|участник|локаци|место|проект)[а-я]*))"])
    if ((m = new RegExp(re).exec(t))) { const v = clock(m[1], m[2], m[3]); if (v) return at(m, { v }); }
  return null;
}
export function lenIn(t) { const m = new RegExp(L + "(?:на|длительность\\s*[:—-]?|продлится|займет)\\s+(?:(\\d{1,3}|" + NW + "|полтора|пол)\\s*)?(час[а-я]*|минут[а-я]*|ч|мин)" + R).exec(t) || new RegExp(L + "на\\s+(пол)(часа)" + R).exec(t); if (!m) return null;
  const k = m[1] === "пол" ? .5 : m[1] ? n(m[1]) : 1, v = Math.round(/^м/.test(m[2]) ? k : k * 60); return v >= 5 && v <= 1440 ? { v, from: m.index, to: m.index + m[0].length } : null; }

/* ——— люди: падежи, «Нур Ислам» раздельно, латиница в базе, одна опечатка ——— */
const LAT = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
const lat = (s) => s.split("").map((c) => LAT[c] ?? c).join("");
const stem = (w) => w.length > 2 ? w.replace(/(ами|ями|ому|ему|ого|его|ой|ей|ом|ем|ый|ий|ая|ое|ах|ях|а|я|у|ю|е|и|ы|о|ь|й)$/, "") : w;
const near = (a, b) => { if (a === b) return true; if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, k = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++k > 1) return false; if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; } } return k + (a.length - i) + (b.length - j) <= 1; };
const bare = (w) => low(w).replace(/[^а-яa-z0-9]/g, ""), keyOf = (w) => lat(stem(bare(w)));
/* имя «Мираншах» само похоже на падеж («…ах»), поэтому сравниваем и целое слово, и основу */
export const keys = (w) => [...new Set([lat(bare(w)), keyOf(w)])].filter((x) => x.length > 1), alike = (a, b) => a.some((x) => b.some((y) => near(x, y))), equal = (a, b) => a.some((x) => b.includes(x));
const KNOWN = new WeakMap(), partsOf = (p) => KNOWN.get(p) || (KNOWN.set(p, partsNew(p)), KNOWN.get(p));        // имена разбираем один раз: в команде бывают сотни
const partsNew = (p) => low(p.full_name).split(/\s+/).filter((x) => x.length > 1).flatMap((x) => [keys(x), ...(x.includes("-") ? x.split("-").filter((y) => y.length > 3).map(keys) : [])]);
/* слова фразы с местами; дефис — часть слова */
export const wordsOf = (t) => [...t.matchAll(/[а-яa-z0-9]+(?:-[а-яa-z0-9]+)*/g)].map((m) => ({ w: m[0], from: m.index, to: m.index + m[0].length }));
/* человек с этого слова: ids, сколько слов занял; soft — точного имени нет, есть похожее: «Марине» при одной Карине — не ставим, а спрашиваем */
function personAt(W, i, people) {
  for (const len of [3, 2, 1]) { const part = W.slice(i, i + len); if (part.length < len) continue;
    if (len > 1 && part.some((x, k) => k && x.from - part[k - 1].to > 1)) continue;
    if (part.some((x) => x.w.length < 3)) continue; const joined = keys(part.map((x) => x.w).join("")), each = part.map((x) => keys(x.w));
    const find = (eq) => people.filter((p) => { const P = partsOf(p); return P.some((x) => eq(x, joined)) || len > 1 && P.length > 1 && each.every((e, k) => part[k].w.length > 2 && P.some((x) => eq(x, e))); });
    const hit = find(equal); if (hit.length) return { ids: hit.map((p) => String(p.id)), len }; if (len === 1) { const near1 = find(alike); if (near1.length) return { ids: near1.map((p) => String(p.id)), len, soft: true }; } }
  return null;
}

/* люди, названные в вопросе, — только точные имена */
export function peopleIn(text, people) { const W = wordsOf(low(text)), o = new Set(); for (let i = 0; i < W.length; i++) { const p = personAt(W, i, people); if (p && !p.soft) { p.ids.forEach((x) => o.add(x)); i += p.len - 1; } } return [...o]; }
/* тёзки: к имени — должность или отдел, а если и они одинаковы — номер, как в карточке сотрудника */
export function labeled(people) {
  const n = (s) => low(s).replace(/\s+/g, " ").trim(), by = {}; people.forEach((p) => { (by[n(p.full_name)] = by[n(p.full_name)] || []).push(p); });
  return people.map((p) => { const G = by[n(p.full_name)], base = String(p.full_name || "Без имени"); if (G.length < 2) return { ...p, label: base }; const own = (k) => String(p[k] || "").trim(), uniq = (k) => own(k) && G.filter((x) => n(x[k]) === n(p[k])).length === 1;
    return { ...p, label: base + " (" + (uniq("role_title") ? own("role_title") : uniq("dept") ? own("dept") : "#" + String(p.id).replace(/-/g, "").slice(0, 4).toUpperCase()) + ")" }; });
}

const LINK = /(?:https?:\/\/|www\.)[^\s<>"']+|(?<![a-z0-9@._-])(?:docs|drive|sheets)\.google\.com\/[^\s<>"']+|(?<![a-z0-9@._-])(?:figma\.com|t\.me|youtu\.be|youtube\.com|instagram\.com|disk\.yandex\.ru|notion\.so|miro\.com|dropbox\.com)\/[^\s<>"']+/gi;
const NICE = [[/docs\.google\.com\/document/i, "Google Документ"], [/docs\.google\.com\/spreadsheets|sheets\.google/i, "Google Таблица"], [/docs\.google\.com\/presentation/i, "Google Презентация"], [/docs\.google\.com\/forms/i, "Google Форма"], [/drive\.google\.com/i, "Файл на Диске"], [/youtube\.com|youtu\.be/i, "Видео на YouTube"], [/instagram\.com/i, "Публикация в Instagram"], [/tiktok\.com/i, "Видео в TikTok"], [/figma\.com/i, "Макет Figma"], [/miro\.com/i, "Доска Miro"], [/notion\.(so|site)/i, "Notion"], [/t\.me\//i, "Пост в Telegram"], [/\.pdf(\?|$)/i, "PDF-документ"]];
export function linkOf(u) { let s = String(u || "").trim().replace(/[),.;!?»]+$/, ""); if (!/^https?:\/\//i.test(s)) s = "https://" + s; try { const x = new URL(s); if (!/^https?:$/.test(x.protocol) || !x.hostname.includes(".") || x.username || s.length > 2000) return null; return { type: "link", url: x.href, name: (NICE.find(([re]) => re.test(s)) || [0, x.hostname.replace(/^www\./, "")])[1] }; } catch { return null; } }
/* ссылки в тексте и спрятанные под словами (entities Telegram) */
export const linksOf = (text, entities = []) => { const u = [...String(text || "").matchAll(LINK)].map((m) => m[0]).concat((entities || []).filter((e) => e && e.type === "text_link").map((e) => e.url)).map(linkOf).filter(Boolean); return u.filter((x, i) => u.findIndex((y) => y.url === x.url) === i); };

const WHO = "(?:исполнител[а-я]*|ответственн[а-я]*|делает|выполняет|участник[а-я]*|участвуют|участвует)", REV = "(?:контрол[а-я]*|проверяющ[а-я]*|провер(?:яет|ит|ка|ку)|принима(?:ет|ющий|ющая)|утвержда(?:ет|ющий))";
const JUNK = new Set("это этот эту эта там тут например пожалуйста вот ну и а так еще также будет пусть чтобы чтоб что нужно надо необходимо должен должна который которая для по на к в во с со до от за у о об под".split(" "));
/* Общий разбор: и новой фразы, и правки к открытому черновику. C: {today, people, projects}. Возвращает найденное и остаток */
export function pick(text, kind, C) {
  const src = String(text || ""), t = low(src), gone = new Array(src.length).fill(false), o = { warn: [] }, cutOut = (a, b) => { for (let i = a; i < b; i++) gone[i] = true; }, rest = () => t.split("").map((c, i) => gone[i] ? "\u0001" : c).join("").replace(/\u0001/g, " ");
  const grab = (re, fn) => { const m = re.exec(rest()); if (m && fn(m) !== false) cutOut(m.index, m.index + m[0].length); return !!m; };
  const links = linksOf(src); if (links.length) o.links = links; for (const m of src.matchAll(LINK)) cutOut(m.index, m.index + m[0].length);
  const orig = (a, b) => src.slice(a, b).trim();
  /* подписанные части — до конца фразы или до следующей подписи */
  const STOP = "(?=\\s*(?:[,.;\\n]\\s*)?(?:" + WHO + "|" + REV + "|описани[а-я]*|подзадач[а-я]*|срок|дедлайн|локаци[а-я]*|место|адрес|проект[а-я]*|приоритет|сложность|направлени[а-я]*|названи[а-я]*)" + R + "|\\n|$)";
  const label = (names, key, map = (x) => x) => { const m = new RegExp(L + "(?:" + names + ")\\s*[:—-]?\\s+([\\s\\S]+?)" + STOP).exec(rest()); if (m) { const a = m.index + m[0].length - m[1].length, v = map(orig(a, m.index + m[0].length).replace(/^[\s:—,-]+|[\s,.;]+$/g, "")); if (v && v.length) { o[key] = v; cutOut(m.index, m.index + m[0].length); } } };
  label("описание|описанием|подробности|комментарий", "desc"); label("подзадачи|подзадачами", "subs", (x) => x.split(/[,;\n]+|\s+и\s+(?=[а-яё]+(?:ть|ти)\s)/i).map((y) => y.trim()).filter(Boolean).slice(0, 30));
  label("название|названием|назови|назвать", "title"); if (kind === "booking") label("локация|локацией|место|адрес|место проведения", "loc");
  /* где */
  if (grab(new RegExp(L + "(?:это\\s+)?(?:задач[а-я]*|дел[оа]?|поручени[а-я]*)?\\s*(?:по|для|от)?\\s*(?:самого\\s+)?агентств[а-я]*" + R), () => { o.proj = ""; })) { /* дело агентства */ }
  else { const m = new RegExp(L + "(?:по|в|во|для|на|из)?\\s*проект[а-я]*\\s+(?:это\\s+|будет\\s+)?[«\"]?((?:[а-яa-z0-9-]+[»\"]?\\s*){1,4})").exec(rest()); if (m) { let done = false; const W = wordsOf(m[1]); for (let k = W.length; k > 0 && !done; k--) { const s = m[1].slice(0, W[k - 1].to), hit = findProjects(s, C.projects); if (hit.length) { let a = 1; while (a <= k && !(findProjects(m[1].slice(0, W[a - 1].to), C.projects).length === hit.length)) a++; if (hit.length === 1) o.proj = String(hit[0].id); else o.projAsk = hit.map((p) => String(p.id)); const b = m.index + m[0].length - m[1].length + W[Math.min(a, k) - 1].to; cutOut(m.index, Math.max(b, m.index)); /* остальные слова имени проекта */ const nm = low((hit[0] || {}).name || "").split(/[^а-яa-z0-9]+/); for (let j = Math.min(a, k); j < W.length; j++) if (nm.some((x) => x && near(keyOf(x), keyOf(W[j].w)))) cutOut(m.index + m[0].length - m[1].length + W[j].from, m.index + m[0].length - m[1].length + W[j].to); else break; done = true; } }
      if (!done && W.length && !/^(?:и|а|на|до|к)$/.test(W[0].w)) { const a = m.index + m[0].length - m[1].length; o.warn.push("Проекта «" + orig(a, a + W[0].to) + "» не нашёл — выберите из списка"); o.projAsk = []; cutOut(m.index, a + W[0].to); } } }
  if (o.proj === undefined && !o.projAsk) { const W = wordsOf(rest()); let best = null;
    for (const p of C.projects || []) { const nm = wordsOf(low(p.name)).map((x) => keyOf(x.w)); if (!nm.length || nm.join("").length < 4) continue; for (let i = 1; i + nm.length <= W.length; i++) if (/^(?:по|для)$/.test(W[i - 1].w) && nm.every((x, j) => keyOf(W[i + j].w) === x)) { if (!best || nm.length > best.k) best = { k: nm.length, i, ids: [String(p.id)] }; else if (nm.length === best.k) best.ids.push(String(p.id)); break; } }
    if (best && !personAt(W, best.i, C.people)) { if (best.ids.length === 1) o.proj = best.ids[0]; else o.projAsk = best.ids; cutOut(W[best.i - 1].from, W[best.i + best.k - 1].to); } }
  const like = (w) => o.warn.push("«" + orig(w.from, w.to) + "» в команде не нашёл, есть похожее имя — выберите человека");
  /* проверяющий и исполнители — по подписям */
  const people = (from, many) => { const W = wordsOf(rest()).filter((x) => x.from >= from), ids = [], ask = []; let i = 0, end = from; while (i < W.length) { if (/^(?:это|будет|у|нас|станет|наш|наша|тоже|на|поменяй|поменять|измени|изменить|замени|заменить|поставь|сделай|теперь|пусть)$/.test(W[i].w) && !ids.length) { i++; continue; } if (many && ids.length + ask.length && /^(?:и|а|также|еще|плюс)$/.test(W[i].w)) { if (!personAt(W, i + 1, C.people)) break; i++; continue; }
      const p = personAt(W, i, C.people); if (!p) break; end = W[i + p.len - 1].to; i += p.len; if (p.ids.length === 1 && !p.soft) ids.push(p.ids[0]); else { ask.push(p.ids); if (p.soft) like(W[i - p.len]); } if (!many) break; if (i < W.length && !/^[\s,;и]*$/.test(rest().slice(end, W[i].from).replace(/\s+/g, " ")) ) break; }
    return { ids: [...new Set(ids)], ask, end, next: W[i] }; };
  const role = (re, key, many) => { const m = new RegExp(L + re + R + "\\s*[:—-]?").exec(rest()); if (!m) return; const self = /^\s*(?:это\s+|буду\s+)?(?:я|меня|мне|сам|сама)(?![а-я])/.exec(rest().slice(m.index + m[0].length)); if (self) { o[key] = many ? [String(C.me)] : String(C.me); cutOut(m.index, m.index + m[0].length + self[0].length); return; } const f = people(m.index + m[0].length, many); if (f.ids.length || f.ask.length) { o[key] = many ? f.ids : f.ids[0] || ""; if (f.ask.length) o[key + "Ask"] = f.ask[0]; cutOut(m.index, f.end); }
    else if (f.next && /^(?:исполнител|ответственн|проверяющ|контролирующ|контролер|участник)/.test(m[0]) && f.next.from - m.index - m[0].length < 14 && !JUNK.has(f.next.w)) { o.warn.push("«" + orig(f.next.from, f.next.to) + "» в команде не нашёл — выберите человека"); o[key + "Ask"] = []; cutOut(m.index, f.next.to); } };
  if (/без\s+(?:проверк|контрол)/.test(rest())) grab(/без\s+(?:проверк|контрол)[а-я]*/, () => { o.rv = ""; }); else role(REV, "rv", false);
  role(WHO, "who", true);
  /* срок и время */
  if (grab(new RegExp(L + "без\\s+(?:срок|дедлайн|дат)[а-я]*" + R), () => { o.date = ""; o.time = ""; })) { /* снят */ }
  else { const len = kind === "booking" ? lenIn(rest()) : null; if (len) { o.len = len.v; cutOut(len.from, len.to); } const d = dateIn(rest(), C.today); if (d) { o.date = d.v; cutOut(d.from, d.to); const e = kind === "booking" ? dateIn(rest(), C.today) : null; if (e) { cutOut(e.from, e.to); if (e.v !== d.v) { o.date = d.v < e.v ? d.v : e.v; o.warn.push("Назвали два дня: запись будет на первый, второй добавьте отдельно"); } } } if (grab(new RegExp(L + "без\\s+времени" + R), () => { o.time = ""; })) { /* без часа */ } else { const h = timeIn(rest(), kind); if (h) { o.time = h.v; if (h.end) { if (kind === "booking") { const mi = (x) => +x.slice(0, 2) * 60 + +x.slice(3); o.len = mi(h.end) - mi(h.v); } else o.time = h.end; } cutOut(h.from, h.to);
      if (!h.end && kind === "booking" && !o.len) grab(new RegExp(L + "(?:до|(?:закончим|закончится|заканчиваем|конец|окончание)\\s*[:—-]?(?:\\s*(?:в|до))?)\\s+(?:(час[ау]?)(?:\\s+дня)?|" + H + MI + PART + ")" + R), (m) => { const e = m[1] ? "13:00" : clock(m[2], m[3], m[4]), mi = (x) => +x.slice(0, 2) * 60 + +x.slice(3); if (!e || e <= h.v) return false; o.len = mi(e) - mi(h.v); }); } }
    if (kind === "booking") grab(new RegExp(L + "(?:на\\s+)?(?:весь|целый)\\s+день" + R), () => { o.all = true; }); }
  if (kind === "task") { grab(new RegExp(L + "(?:очень\\s+)?срочн[а-я]*\\s+и\\s+важн[а-я]*" + R), () => { o.pri = "urgent_important"; }) || grab(new RegExp(L + "(?:приоритет\\s*[:—-]?\\s*)?(?:очень\\s+)?срочн(?:о|ая|ую|ое|ый)" + R), () => { o.pri = "urgent_important"; }) || grab(new RegExp(L + "(?:приоритет\\s*[:—-]?\\s*(?:высок[а-я]*|важн[а-я]*)|(?:это\\s+)?(?:очень\\s+)?важн(?:о|ая задача|ую задачу))" + R), () => { o.pri = "important"; }); }
  if (new RegExp(L + "(?:кажд(?:ый|ую|ое|ые)|ежедневн[а-я]*|еженедельн[а-я]*|ежемесячн[а-я]*)" + R).test(t)) o.warn.push("Повтор через бота не ставлю: создам один раз, повтор включите в кабинете");
  if (kind === "task") { const lv = (x) => /^(?:легк|прост|низк)/.test(x) ? "easy" : /^средн/.test(x) ? "medium" : "hard"; grab(new RegExp(L + "сложность[а-я]*\\s*[:—-]?\\s*(легк[а-я]*|прост[а-я]*|низк[а-я]*|средн[а-я]*|сложн[а-я]*|высок[а-я]*)" + R), (m) => { o.diff = lv(m[1]); }) || grab(new RegExp(L + "(?:это\\s+|сделай\\s+|пусть\\s+будет\\s+)?(?:(легкая|простая|средняя|сложная)\\s+задача|(?<=(?:сделай|будет)\\s+)(легкой|простой|средней|сложной))" + R), (m) => { o.diff = lv(m[1] || m[2]); });
    /* направление дел агентства — только из списка */
    const m = new RegExp(L + "(?:по\\s+|в\\s+)?направлени[а-я]*\\s*[:—-]?\\s*[«\"]?((?:[а-яa-z0-9-]+[»\"]?\\s*){1,3})").exec(rest()); if (m) { const G = wordsOf(m[1]), from = m.index + m[0].length - m[1].length; let hit = null, k = G.length; for (; k > 0 && !hit; k--) { const said = G.slice(0, k).map((x) => keyOf(x.w)).join(" "); hit = (C.dirs || []).find((d) => low(d.name).split(/[^а-яa-z0-9]+/).filter(Boolean).map(keyOf).join(" ") === said); if (hit) break; }
      if (hit) { o.dir = String(hit.id); cutOut(m.index, from + G[k - 1].to); } else if (G.length) { o.warn.push("Направления «" + orig(from, from + G[0].to) + "» нет — выберите из списка"); cutOut(m.index, from + G[0].to); } } }
  return { o, rest, cutOut, people, src, like };
}

/* Остаток фразы — название: без служебных слов по краям, с большой буквы */
const HEADW = new Set("давай давайте итак мы это этот эту эта там тут например пожалуйста вот ну и а так еще также будет пусть чтобы чтоб что нужно надо необходимо должен должна который которая".split(" "));
export function titleOf(src, rest, prep = false) {
  let W = wordsOf(rest).map((x) => ({ ...x })); const edge = (x) => JUNK.has(x.w), so = /(?:чтобы|чтоб)\s/.test(low(src).slice(0, 40)); while (W.length && (prep ? HEADW : JUNK).has(W[0].w)) W.shift(); while (W.length && edge(W[W.length - 1])) W.pop(); if (!W.length) return "";
  /* куски, между которыми что-то вырезали, соединяем; знак конца фразы оставляем пробелом */
  const parts = []; let a = W[0].from, b = W[0].to; for (const x of W.slice(1)) { if (/^[^а-яa-z0-9]*$/i.test(low(src.slice(b, x.from)))) b = x.to; else { parts.push([a, b]); a = x.from; b = x.to; } } parts.push([a, b]);
  let s = parts.map(([x, y], i) => { let p = src.slice(x, y); if (i) p = p.replace(/^(?:[А-Яа-яЁё]+\s*)$/, (q) => JUNK.has(low(q).trim()) ? "" : q); return p; }).filter(Boolean).join(" ").replace(/\s+([,.;:!?])/g, "$1").replace(/\s+/g, " ").replace(/^[\s,.;:—-]+|[\s,.;:—-]+$/g, "");
  s = s.replace(/^(?:это|там|чтобы|чтоб|нужно|надо)\s+/i, ""); if (so) s = s.replace(/^([а-яё]+[аия])(?:л|ла|ло|ли)(?![а-яё])/i, "$1ть");   // «чтобы … сделал» → «сделать»
  const IRR = { снимет: "снять", соберет: "собрать", напишет: "написать", возьмет: "взять", найдет: "найти", закажет: "заказать", покажет: "показать", заберет: "забрать", привезет: "привезти", придет: "прийти", поедет: "поехать" };
  if (/(?:^|[\s,])пусть\s/.test(low(src))) s = s.replace(/^[а-яё]+/i, (x) => IRR[low(x)] || x).replace(/^([а-яё]+?)(уе|ае|яе|и)т(?![а-яё])/i, (_, a, b) => a + ({ уе: "ова", ае: "а", яе: "я", и: "и" })[b.toLowerCase()] + "ть");   // «пусть обновит» → «обновить»
  return s ? s[0].toUpperCase() + s.slice(1) : "";
}
const KEYS = ["title", "desc", "subs", "loc", "proj", "projAsk", "who", "whoAsk", "rv", "rvAsk", "date", "time", "len", "all", "pri", "diff", "dir", "links"];
/* ——— новая фраза → черновик ——— */
const TO = /^(?:по|пере|от|на|до)?(?:звони|пиш|писа|сла|шл|правл|прави|да|веча|вети|мина|помни|каза|сказа|кину|дари|плати|мога|мочь|общи|вез|нес|верну|ясни)[а-я]*(?:ть|ти|чь)$|^(?:сказать|скинуть|выслать|помочь|сообщить|вернуть|объяснить|заплатить|оплатить|показать|рассказать|перевести|предложить)$/;
export function draftOf(text, C, w = wantsCreate(text) || { kind: "task", at: 0 }) {
  const src = String(text || "").slice(w.at).replace(/ответственн[а-яё]*\s+за(?=\s)/i, (x) => " ".repeat(x.length)), kind = w.kind, d = { kind, title: "", desc: "", subs: [], proj: "", who: [], rv: "", date: "", time: "", pri: "", diff: "", dir: "", links: [], files: [], warn: [] };
  const P = pick(src, kind, C), o = P.o; KEYS.forEach((k) => { if (o[k] !== undefined) d[k] = o[k]; }); d.warn = o.warn;
  const front = low(String(text).slice(0, w.at)); if (kind === "task" && !d.diff) d.diff = /(?:легкую|простую)/.test(front) ? "easy" : /среднюю/.test(front) ? "medium" : /сложную/.test(front) ? "hard" : "";
  if (kind === "task" && !d.pri && /важн[а-я]*/.test(front) && !/срочн/.test(front)) d.pri = "important";
  if (/срочн[а-я]*/.test(low(String(text).slice(0, w.at))) && kind === "task" && !d.pri) d.pri = "urgent_important";
  let r = P.rest();
  const drop = (re, all) => { for (let i = 0; i < (all ? 9 : 1); i++) { const m = new RegExp(L + re + R).exec(r); if (!m) return i > 0; P.cutOut(m.index, m.index + m[0].length); r = P.rest(); } return true; };
  if (w.loose) { if (kind === "task") drop(STRONG + "\\s+(?:ему|ей|им)\\s+задач[ау]"); drop(VERB, kind === "booking"); if (kind === "task") { drop(NOUN_T); drop(STRONG); } }
  if (kind === "booking") { const m = new RegExp(L + "(?:меня|нас)" + R).exec(r.slice(0, 60)); if (m) { d.plusMe = true; P.cutOut(m.index, m.index + m[0].length); r = P.rest(); } drop(STRONG, true); }
  if (kind === "task" && !d.who.length) { const m = new RegExp(L + "(?:(?:на|для)\\s+(?:меня|себя)|себе|мне)" + R).exec(r.slice(0, 60)); if (m) { d.who = [String(C.me)]; P.cutOut(m.index, m.index + m[0].length); r = P.rest(); } }
  if (kind === "booking") { d.len = o.len || 60; d.bk = "other"; drop("(?:тип|вид)[а-я]*\\s*[:—-]?"); drop("мне|нам");
    /* назвали и «событие», и «съёмку» — верим точному слову; повторы убираем */
    const own = /(?<![а-я])(эфир|мероприяти)/.exec(r); for (const [k, re, nm] of KIND) if (drop("(?:" + re + ")", true)) { d.bk = k; d.noun = k === "other" && own ? (own[1] === "эфир" ? "Эфир" : "Мероприятие") : nm; break; } if (d.noun && d.bk !== "other") drop("(?:событи[а-я]*|запис[ьи])", true); drop("(?:время|начало|начнем|начинаем|начнется|закончим|нужен|нужна|нужны|нужно)", true);
    if (!d.loc) { const m = new RegExp(L + "(?:в\\s+|на\\s+)?(студи[юияей]+|офис[еа]?)" + R).exec(r); if (m) { d.loc = /^студ/.test(m[1]) ? "студия" : "офис"; P.cutOut(m.index, m.index + m[0].length); r = P.rest(); } } const c = /(?:в|на)\s+(?:расписани|календар)[а-я]*/.exec(r); if (c) { P.cutOut(c.index, c.index + c[0].length); r = P.rest(); } const v = new RegExp(L + VERB + R).exec(r); if (v && !w.at) { P.cutOut(v.index, v.index + v[0].length); r = P.rest(); } }
  /* исполнитель без подписи: «задачу Мираншаху …», «для Мираншаха», «чтобы Мираншах …», «с Мираншахом» — с большой буквы или сразу после команды */
  const W = wordsOf(r), seen = []; let chain = -9;                                // «Стажёру и Партнёру» — второй в том же ряду
  for (let i = 0; i < W.length; i++) { const p = personAt(W, i, C.people); if (!p) continue; const prev = W[i - 1], big = /[A-ZА-ЯЁ]/.test(src[W[i].from]), row = chain === i || chain === i - 1 && /^(?:и|плюс)$/.test(prev.w), lead = row || i === 0 || i === 1 && /^(?:для|на|чтобы|чтоб|с|со)$/.test(prev.w) || prev && /^(?:для|чтобы|чтоб)$/.test(prev.w); if (p.soft && !lead || !big && !lead && !(d.who.some((x) => p.ids.includes(x))) && !(kind === "task" && !d.who.length && !seen.length && p.ids.length === 1 && /[ую]$/.test(W[i].w))) continue;
    /* в названии имя нужно, если исполнитель уже назван отдельно и это другой человек: «созвониться с Стажёром» */
    /* «позвонить Мираншаху» — адресат, а не исполнитель */
    if (kind === "task" && !lead && /[ую]$/.test(W[i].w) && W.slice(Math.max(0, i - 4), i).some((x) => TO.test(x.w))) { i += p.len - 1; continue; }
    const other = kind === "task" && !lead && (d.who.length || seen.length) && !p.ids.some((x) => d.who.includes(x)); if (other) { i += p.len - 1; continue; } if (kind === "task" && prev && /^(?:с|со|у|от|про|о|об)$/.test(prev.w) && i > 1) { i += p.len - 1; continue; }
    const withPrep = row && chain === i - 1 || prev && /^(?:для|на|чтобы|чтоб)$/.test(prev.w) || kind === "booking" && prev && /^(?:с|со|и)$/.test(prev.w); if (kind === "booking" && prev && /^(?:с|со)$/.test(prev.w)) d.plusMe = true;
    P.cutOut(withPrep ? prev.from : W[i].from, W[i + p.len - 1].to); if (p.soft) P.like(W[i]); if (p.ids.length === 1 && !p.soft) seen.push(p.ids[0]); else if (!p.ids.some((x) => d.who.includes(x))) d.whoAsk = p.ids; i += p.len - 1; chain = i + 1; }
  if (seen.length && (kind === "booking" || !d.who.length)) d.who = [...new Set([...d.who, ...seen])];
  if (!d.title) d.title = titleOf(src, P.rest(), kind === "booking");
  if (kind === "booking") { if (!o.title) d.title = d.noun ? (d.title ? d.noun + " " + d.title[0].toLowerCase() + d.title.slice(1) : d.noun) : d.title || "Событие"; delete d.noun; }
  soon(d, C); if (d.title.length > 180) { d.desc = [d.title, d.desc].filter(Boolean).join("\n\n"); const c = d.title.slice(0, 120).replace(/\s+\S*$/, ""); d.title = c + "…"; }
  return d;
}

/* час назван, а день нет — ближайший: сегодня, а если час уже прошёл — завтра */
function soon(d, C) { if (d.time && !d.date) d.date = C.now && d.time <= C.now ? plus(C.today, 1) : C.today; return d; }

/* ——— правка словами к открытому черновику: «исполнитель Стажёр», «на 26 декабря», «без проверки». null — это не правка: пусть отвечает бот ——— */
const EDIT = new Set("нет не да а и лучше давай пусть поставь поменяй поменять измени изменить исправь исправить перенеси перенести сдвинь назначь тип вид начало конец длительность сделай замени добавь укажи будет теперь это срок дата время дату на к до в с по еще плюс также пожалуйста тогда ой только проект проекту ссылку ссылка материал материалы сюда туда вот к задаче задачи".split(" "));
export function editOf(d, text, C) {
  const t = low(text).trim(); if (!t || t.length > 600 || /\?\s*$/.test(t) || /^(?:а\s+|и\s+|ну\s+)?(?:что|как|какие|какой|какая|кто|когда|где|сколько|почему|зачем|покажи|расскажи|есть ли)(?![а-я])/.test(t)) return null; const P = pick(text, d.kind, C), o = { ...P.o }; let r = P.rest();
  /* «тип встреча», «это монтаж» */
  if (d.kind === "booking") for (const [k, re, nm] of KIND) { const m = new RegExp(L + "(?:" + re + ")" + R).exec(r); if (m && (k !== "other" || /событи/.test(m[0]))) { if (k !== d.bk) { o.bk = k; const was = (KIND.find((x) => x[0] === d.bk) || [])[2] || "Событие"; if (String(d.title).startsWith(was)) o.title = nm + d.title.slice(was.length); } P.cutOut(m.index, m.index + m[0].length); r = P.rest(); o.same = true; break; } }
  const W = wordsOf(r), only = W.filter((x) => !EDIT.has(x.w)); if (!o.who && !o.whoAsk && only.length) { const f = personAt(only, 0, C.people); if (f && f.len === only.length) { if (f.ids.length === 1 && !f.soft) o.who = [f.ids[0]]; else { o.whoAsk = f.ids; if (f.soft) P.like(only[0]); } only.length = 0; } }
  if (o.links && only.length > 2) return { ...d, warn: [], links: joinLinks(d.links, o.links) };       // переслали пост со ссылкой: берём ссылку, текст не трогаем
  delete o.same; const keys = Object.keys(o).filter((k) => k !== "warn"); if (!keys.length && !o.warn.length || only.length > 2 && !(o.desc || o.title || o.subs)) return null;
  const add = /(?:^|\s)(?:добавь|еще|также|плюс)(?:\s|$)/.test(t), n2 = { ...d, warn: o.warn }; keys.forEach((k) => { if (k === "links") n2.links = joinLinks(d.links, o.links); else if (k === "who") n2.who = add ? [...new Set([...d.who, ...o.who])] : o.who; else n2[k] = o[k]; });
  if (o.who) delete n2.whoAsk; if (o.whoAsk) n2.whoAsk = o.whoAsk; if (o.rv !== undefined && !o.rvAsk) delete n2.rvAsk; if (o.proj !== undefined) delete n2.projAsk; if (o.date === "") n2.time = ""; if (o.time && d.all) n2.all = false; return soon(n2, C);
}
export const joinLinks = (a, b) => { const o = [...(a || [])]; (b || []).forEach((x) => { if (!o.some((y) => y.url === x.url)) o.push(x); }); return o.slice(0, 30); };
/* похоже на правку, но не разобрали: переспросить, а не отдавать ассистенту */
export const likeEdit = (text) => { const t = low(text).trim(); return wordsOf(t).length <= 14 && !/\?\s*$/.test(t) && !/^(?:а\s+|и\s+)?(?:что|как|какие|какой|какая|кто|когда|где|сколько|почему|зачем|покажи|расскажи)(?![а-я])/.test(t) && /(?:врем|срок|дат[ауы]|поменя|измени|исправ|перенес|сдвин|убер|убрать|удали|исполнител|участник|проверя|тип|назван|длительн|приоритет|сложност|направлени|не\s+так|неправильн|неверн|не\s+то)/.test(t); };
export const saysYes = (t) => /^(?:да|ага|ок|окей|верно|все верно|правильно|создавай|создай|создать|подтверждаю|добавляй|отлично создавай|да создавай|да создай|все верно создавай|готово)$/.test(low(t).replace(/[^а-я ]+/g, " ").replace(/\s+/g, " ").trim());
export const saysNo = (t) => /^(?:отмена|отмени|отменить|не надо|не нужно|удали черновик|стоп)$/.test(low(t).replace(/[^а-я ]+/g, " ").replace(/\s+/g, " ").trim());
