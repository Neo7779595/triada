// Бот → «Настройки»: свои уведомления — включить, выбрать час, дни, виды и тихие часы. Меняет только настройки того, кто нажал
// (profiles.tg_settings); правила — _shared/notify.mjs, те же, что у профиля в кабинете. Проверка — tests/probe_tgnotify.js.
import { MAXES, alertMax, daysOf, hourOf, item, itemsFor, kindOn, on, patch, quietOf } from "../_shared/notify.mjs";
import { DOT, card, quote, title } from "../_shared/fmt.mjs";

const cb = (text, data) => ({ text, callback_data: "mn:" + data }), code = (k) => k.replace(/_/g, "-"), key = (v) => String(v || "").replace(/-/g, "_"), hh = (h) => String(h).padStart(2, "0") + ":00";
const WD = ["", "по понедельникам", "по вторникам", "по средам", "по четвергам", "по пятницам", "по субботам", "по воскресеньям"], W2 = ["", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const GROUPS = [["event", "Сразу, когда что-то случилось"], ["plan", "По расписанию"], ["alert", "Тревоги"]];
const when = (p, i) => { if (i.at === undefined) return ""; const d = daysOf(p, i.k); return ", " + hh(hourOf(p, i.k)) + (typeof d === "number" ? " " + WD[d] : d === "work" ? ", по будням" : ""); };
const part = (p, i) => { const n = (i.kinds || []).filter((x) => kindOn(p, i.k, x[0])).length; return i.kinds && n < i.kinds.length ? ", виды: " + n + " из " + i.kinds.length : ""; };
const mark = (v) => v ? "✓ " : "○ ";
const rows = (a, n) => a.reduce((r, b, j) => { if (j % n) r[r.length - 1].push(b); else r.push([b]); return r; }, []);

export function listScreen(p, items) {
  const q = quietOf(p);
  return { text: card("<b>Настройки уведомлений</b>\nТолько ваши, на других не влияют",
    GROUPS.map(([g, h]) => { const a = items.filter((i) => i.g === g); return a.length ? title("", h) + "\n" + quote(a.map((i) => mark(on(p, i.k)) + i.h + (on(p, i.k) ? when(p, i) + part(p, i) + (i.max ? ", до " + alertMax(p) + " в день" : "") : "")), false) : ""; }),
    title("", "Тихие часы") + "\n" + quote([q ? "С " + hh(q.from) + " до " + hh(q.to) + " приходит без звука" : "Не заданы, всё приходит со звуком"], false), "Нажмите, что настроить:"),
    kb: { inline_keyboard: [...rows(items.map((i) => cb(mark(on(p, i.k)) + i.h, "set:" + code(i.k))), 2), [cb("Тихие часы", "set:quiet")]] } };
}
const back = [cb("← Все настройки", "set")];
export function quietScreen(p) {
  const q = quietOf(p), cur = q ? q.from * 100 + q.to : 0, O = [[2208, "22 – 8"], [2307, "23 – 7"], [2109, "21 – 9"], [2010, "20 – 10"]];
  return { text: card("<b>Тихие часы</b>", q ? "С " + hh(q.from) + " до " + hh(q.to) + " уведомления приходят, но без звука." : "Сейчас всё приходит со звуком."), kb: { inline_keyboard: [...rows(O.map(([v, h]) => cb((cur === v ? "• " : "") + h, "setq:quiet:" + v)), 2), [cb((cur ? "" : "• ") + "Без тихих часов", "setq:quiet:0")], back] } };
}
export function itemScreen(p, i) {
  const v = on(p, i.k), c = code(i.k), M = item(i.k), kb = [[cb(v ? "Выключить" : "Включить", "seton:" + c + ":" + (v ? 0 : 1))]];
  if (v && i.at !== undefined) {
    const h = hourOf(p, i.k), d = daysOf(p, i.k), H = []; for (let x = i.hours[0]; x <= i.hours[1]; x++) H.push(cb((x === h ? "• " : "") + hh(x), "setat:" + c + ":" + x)); kb.push(...rows(H, 4));
    if (i.wday) kb.push(W2.slice(1).map((t, j) => cb((j + 1 === d ? "•" : "") + t, "setday:" + c + ":" + (j + 1)))); else kb.push([cb((d === "all" ? "• " : "") + "Каждый день", "setday:" + c + ":0"), cb((d === "work" ? "• " : "") + "По будням", "setday:" + c + ":1")]);
  }
  if (v && i.kinds) kb.push(...i.kinds.map((x) => [cb(mark(kindOn(p, i.k, x[0])) + x[1], "setkind:" + c + ":" + M.kinds.findIndex((y) => y[0] === x[0]))]));
  if (v && i.max) kb.push(MAXES.map((n) => cb((alertMax(p) === n ? "• " : "") + "До " + n + " в день", "setmax:" + c + ":" + n)));
  return { text: card("<b>" + i.h + "</b>", v ? title(DOT.green, "Включено" + when(p, i)) : title(DOT.gray, "Выключено"), v && i.kinds && "Отметьте, о чём писать."), kb: { inline_keyboard: [...kb, back] } };
}
/* screen: set | seton | setat | setday | setkind | setmax | setq; S: {get() → tg_settings, save(next)}; can, fin — права человека */
export async function settingsStep(screen, view, page, prof, S, can, fin) {
  const k = key(view), read = async () => ({ ...prof, tg_settings: await S.get() }); let p = await read(); const items = itemsFor(p, can, fin);
  if (screen === "setq" || (screen === "set" && k === "quiet")) {
    if (screen === "setq") { const next = patch(p.tg_settings, "quiet", "", page ? { from: Math.floor(page / 100), to: page % 100 } : null); if (next) { await S.save(next); p = { ...p, tg_settings: next }; } }
    return quietScreen(p);
  }
  if (screen === "set" && !k) return listScreen(p, items);
  const i = items.find((x) => x.k === k); if (!i) return listScreen(p, items);                                       // не положено этому человеку
  const what = { seton: ["on", page === 1], setat: ["at", page], setday: ["days", i.wday ? page : page === 1 ? "work" : "all"], setkind: ["kind", (item(k).kinds || [])[page]?.[0]], setmax: ["max", page] }[screen];
  if (what && !(screen === "setkind" && !i.kinds?.some((x) => x[0] === what[1]))) { const next = patch(p.tg_settings, what[0], k, what[1]); if (next) { await S.save(next); p = { ...p, tg_settings: next }; } }
  return itemScreen(p, i);
}
/* кнопка под сообщением по расписанию: открывает настройку новым сообщением, само сообщение остаётся */
export const tune = (kb, k) => ({ inline_keyboard: [...((kb && kb.inline_keyboard) || []), [cb("Настроить", "set:" + code(k) + ":1")]] });
