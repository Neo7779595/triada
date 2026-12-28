// tg-webhook · слух бота. Первый движок отвечает вместе с уверенностью; сомневаемся — слушает второй; имена команды правим по звучанию;
// не расслышали — честно просим повторить, а не действуем наугад. Чистые функции, сеть приходит снаружи — tests/probe_botears.js.
const low = (s) => String(s || "").toLowerCase().replace(/ё/g, "е"), words = (s) => low(s).match(/[а-яa-z0-9ўқғҳ'’-]+/g) || [];

/* Подсказка — образец того, как говорят с ботом: движок подражает стилю и написанию. Имена в конце: у длинной подсказки он читает только хвост */
export const heardHint = (names) => { const N = [...new Set((names || []).filter(Boolean).map((x) => String(x).trim()))]; let tail = ""; for (const n of N) { if (tail.length + n.length > 300) break; tail += (tail ? ", " : "") + n; }
  return "Голосовая команда рабочему боту. Какие у меня задачи? У кого какие задачи? Кто перегружен? Создай задачу, срок завтра к 18:00. Запиши съёмку на завтра с 18:00 до 22:00, участники. Поменяй время. Проекты, контент-план, отчёт." + (tail ? " Имена и проекты: " + tail + "." : ""); };

/* На тишине и шуме распознавание «слышит» эти фразы из титров */
const GHOST = /^(?:аминь|продолжение следует|субтитры .*|редактор субтитров.*|корректор .*|спасибо за (?:просмотр|внимание)|подпис(?:ывайтесь|аться).*|ставьте лайки.*|до новых встреч|динамичная музыка|музыка|аплодисменты|смех|thank you.*|thanks for watching.*|you|bye)[\s.!…]*$/;
export const ghost = (t) => { const x = low(t).trim(); return !/[а-яa-zўқғҳ]/.test(x) || GHOST.test(x); };
/* вернул саму подсказку: длинный кусок — всегда эхо, короткую фразу из неё человек мог сказать и сам */
export const echo = (t, hint) => { const x = String(t || "").trim(); return !!hint && x.length > 0 && hint.includes(x) && x.length > 32; };

const WORK = /(\d|место|локаци|офис|студи|начал|конец|направлен|назван|описани|сложн|легк|важн|срочн|задач|дел[оа]?(?![а-я])|проект|срок|дедлайн|съем|встреч|созвон|звон|монтаж|эфир|распис|календар|отчет|клиент|команд|сотрудник|финанс|баланс|деньг|расход|доход|оплат|долж|договор|этап|цикл|план|пост|рилс|сторис|сценари|правк|провер|соглас|исполнител|участник|приоритет|врем|завтра|сегодня|недел|месяц|час|созда|постав|запиш|назнач|добав|покаж|расскаж|помен|измен|перенес|отмен|удал|сдел|подготов|загру|перегру|свобод|занят|эффектив|рейтинг|кто|кого|кому|кем|что|чего|чем|как|какой|какая|какие|каких|когда|где|сколько|почему|зачем|привет|спасибо|хорошо|понял|понятно|ладно|окей|молодец|нет|давай|смотри|слушай)/;
/* Похоже ли на то, что говорят рабочему боту. Короткая фраза без единого рабочего слова и без имени — повод переслушать */
export const strange = (t, names = []) => { const w = words(t); return w.length > 0 && w.length <= 9 && !(WORK.test(low(t)) || /(?:^|\s)да(?:\s|$|[,.!])/.test(low(t))) && !words(names.join(" ")).some((n) => n.length > 3 && w.some((x) => x.startsWith(n.slice(0, -1)))); };

/* Уверенность движка: средняя по кускам с учётом длины. Старый ответ без чисел — «не знаю», это не повод сомневаться */
export function sure(j) {
  const S = Array.isArray(j?.segments) ? j.segments.filter((s) => Number.isFinite(s?.avg_logprob)) : []; if (!S.length) return { lp: null, min: null, ns: 0, cr: 0 };
  const len = (s) => Math.max(0.1, (s.end || 0) - (s.start || 0)), all = S.reduce((a, s) => a + len(s), 0);
  return { lp: S.reduce((a, s) => a + s.avg_logprob * len(s), 0) / all, min: Math.min(...S.map((s) => s.avg_logprob)), ns: Math.max(...S.map((s) => s.no_speech_prob || 0)), cr: Math.max(...S.map((s) => s.compression_ratio || 0)) };
}
/* почему не верим услышанному; пусто — верим */
export function doubt(t, c, hint = "", names = []) {
  if (!t) return "пусто"; if (ghost(t)) return "титры"; if (echo(t, hint)) return "подсказка";
  if (c && c.ns > 0.6) return "тишина"; if (c && c.cr > 2.4) return "повторы"; if (c && c.lp !== null && (c.lp < -0.45 || c.min < -0.8)) return "неуверенно";
  return strange(t, names) ? "непонятно" : "";
}
const lost = (t, c, hint) => !t || ghost(t) || echo(t, hint) || !!c && (c.ns > 0.8 || c.lp !== null && c.lp < -1);

/* ——— имена по звучанию: «умер Ислам» → «Нур-Ислам», «Мираншаг» → «Мираншах». Падеж сохраняем ——— */
const flat = (s) => low(s).replace(/[^а-яa-z]/g, "");
export function dist(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; }
const ENDS = ["", "а", "у", "ом", "е"], own = (n) => /[бвгджзклмнпрстфхцчшщ]$/i.test(n) ? ENDS.map((e) => n + e) : [n];
export function fixNames(text, full) {
  const names = [...new Set((full || []).map((x) => String(x || "").trim().split(/\s+/)[0]).filter((x) => flat(x).length >= 5 && /[а-яё]/i.test(x)))]; if (!names.length) return String(text || "");
  const forms = names.flatMap((n) => own(n).map((f) => ({ n, f, k: flat(f) }))), src = String(text || ""), W = [...src.matchAll(/[А-Яа-яЁё]+(?:-[А-Яа-яЁё]+)*/g)].map((m) => ({ w: m[0], a: m.index, b: m.index + m[0].length })), cut = [];
  const best = (k, room) => { const R = forms.map((x) => ({ ...x, d: dist(k, x.k) })).sort((x, y) => x.d - y.d), b = R[0]; return b.d <= room && !R.some((x) => x.n !== b.n && x.d <= b.d + 1) ? b : null; };
  for (let i = 0; i < W.length; i++) {
    const one = flat(W[i].w), next = W[i + 1], pair = next && /^[\s-]+$/.test(src.slice(W[i].b, next.a)) ? one + flat(next.w) : "";
    /* уже верно */
    if (forms.some((x) => x.k === one)) continue; if (pair && forms.some((x) => x.k === pair)) { i++; continue; }
    /* двойное имя, второй кусок услышан точно: «умер Ислам» */
    const two = pair && one.length >= 2 && forms.find((x) => { const p = low(x.f).split("-"); return p.length === 2 && p[1] === flat(next.w) && one.length <= p[0].length + 2 && one !== p[0]; });
    if (two && !forms.some((x) => x.n !== two.n && x.k.endsWith(flat(next.w))) && dist(pair, two.k) <= 3 && !/^(?:про|для|что|как|где|кто|или|это|наш|мой|и|а|у|с|к|на|от|по)$/.test(one)) { cut.push([W[i].a, next.b, two.f]); i++; continue; }
    if (one.length >= 7 && /^[А-ЯЁ]/.test(W[i].w)) { const b = best(one, one.length >= 9 ? 2 : 1); if (b) cut.push([W[i].a, W[i].b, b.f]); }
  }
  return cut.reverse().reduce((s, [a, b, f]) => s.slice(0, a) + f + s.slice(b), src);
}
/* «Такие у меня задачи» — это вопрос «Какие…» */
export const tidy = (t, names) => fixNames(String(t || "").replace(/\s+/g, " ").trim().replace(/^Такие(?=\s+(?:у\s+\S+\s+)?(?:задачи|сроки|проекты)(?![а-я]))/i, "Какие"), names);

/* Слушаем. first() → {text, sure} | null; second() → текст, "" (речи нет) или null (не ответил); again() — первый движок без языка и подсказки.
   Возвращает { text, maybe, via, why }: text пуст — просим повторить; maybe — что послышалось */
export async function listen({ first, second, again, hint = "", names = [] }) {
  const a = await first().catch(() => null), why = a ? doubt(a.text, a.sure, hint, names) : "не ответил";
  if (!why) return { text: tidy(a.text, names), via: "первый", why: "" };
  const b = await second().catch(() => null); if (b && !ghost(b) && !echo(b, hint)) return { text: tidy(b, names), via: "второй", why };
  if (b === "" && (!a || lost(a.text, a.sure, hint))) return { text: "", maybe: "", via: "нет речи", why };
  const c = b === null && a ? await again().catch(() => null) : null, R = [a, c].filter((x) => x && !lost(x.text, x.sure, hint)).sort((x, y) => (y.sure?.lp ?? -0.5) - (x.sure?.lp ?? -0.5));
  /* оба мнения шаткие: действовать нельзя, показываем, что послышалось */
  const t = R[0]; if (!t || (t.sure?.lp ?? 0) < -0.8) return { text: "", maybe: a && !ghost(a.text) && !echo(a.text, hint) ? tidy(a.text, names) : "", via: "не расслышал", why };
  return { text: tidy(t.text, names), via: t === a ? "первый" : "повтор", why };
}
