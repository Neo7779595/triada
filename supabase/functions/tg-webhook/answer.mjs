// tg-webhook · чтобы ассистент не выдумывал: готовые экраны вместо модели, данные целыми записями, проверка ответа. Чистые функции — tests/probe_bottruth.js.
import { mayOpen, boss } from "./menu.mjs";

const low = (s) => String(s || "").toLowerCase().replace(/ё/g, "е");
/* На эти вопросы у базы есть точный ответ — показываем экран, модель не спрашиваем. null — пусть отвечает ассистент */
export function readyScreen(text, prof) {
  const t = low(text); if (!t || t.length > 90) return null;
  const s = /перегруж|(кто|как|какая|кого|насколько).{0,25}загру[жз]|загрузк[аеу] (команд|сотрудник|у )/.test(t) ? ["team", "load"]
    : /(кто|чем).{0,12}(чем|кто)? ?занят[аы]? ?(команд|сотрудник|$|\?)/.test(t) && /чем/.test(t) ? ["team", "busy"]
    : /(горит|горят|просроч)/.test(t) && /(команд|агентств|у нас|у всех)/.test(t) && boss(prof) ? ["today", ""] : null;
  return s && mayOpen(prof, s[0]) ? { screen: s[0], view: s[1] } : null;
}

/* Реплика, а не вопрос о работе: «спасибо», «ого», «привет» */
export const isChat = (q) => { const t = low(q).trim(); return t.length < 40 && !/\?/.test(t) && !/(задач|проект|срок|дедлайн|распис|съем|встреч|финанс|марж|команд|сотрудник|эффектив|kpi|цикл|отчет|клиент|бюджет|план|кто|что|как|где|когда|сколько|почему|зачем|покажи|скажи|расскажи|список|горит|просроч|загру|сегодня|завтра)/.test(t); };
export const wantsCoach = (q) => /(эффектив|метрик|расти|повысить|улучшить|техник|продуктив|успевать|tpi)/.test(low(q));

/* Сколько у кого открытых задач: проекты и дела агентства, вместе с соисполнителями — как в кабинете */
export const whoOf = (t) => [...new Set([t.assignee_id, ...(Array.isArray(t.assignees) ? t.assignees : [])].filter(Boolean).map(String))];
export function teamLoad(tasks, people, today) {
  const by = {}, add = (k, t) => { const r = by[k] = by[k] || { всего: 0, в_работе: 0, в_очереди: 0, на_проверке: 0, просрочено: 0 }; r.всего++;
    if (t.status === "active") r.в_работе++; else if (t.status === "review") r.на_проверке++; else r.в_очереди++; if (t.due_date && String(t.due_date).slice(0, 10) < today) r.просрочено++; };
  tasks.forEach((t) => { const w = whoOf(t); (w.length ? w : ["_none"]).forEach((k) => add(k, t)); });
  const live = Object.fromEntries(people.filter((p) => !p.archived_at).map((p) => [String(p.id), p.full_name]));
  const rows = Object.keys(live).map((id) => ({ сотрудник: live[id], ...(by[id] || { всего: 0 }) })), gone = Object.keys(by).filter((k) => k !== "_none" && !live[k]);
  if (gone.length) rows.push({ сотрудник: "бывшие сотрудники", всего: gone.reduce((n, k) => n + by[k].всего, 0) }); if (by._none) rows.push({ сотрудник: "без исполнителя", ...by._none });
  return rows.sort((a, b) => b.всего - a.всего);
}

/* Данные для модели. Раньше JSON резали по числу знаков посреди записи, и задачи с командой туда не попадали. Теперь: сначала
   главное и то, о чём спросили; список, который не влез, — целыми записями и с пометкой, сколько показано */
const TOPIC = [[/(задач|дел[ао]?\b|кто|кому|у кого|команд|сотрудник|загру|нагруз)/, ["открытые_задачи_команды", "команда"]], [/(срок|дедлайн|гор(ит|ят)|просроч|сегодня|завтра|недел|успе|начать)/, ["дедлайны_задач", "дедлайны_этапов", "мои_события"]],
  [/(проект|клиент|этап|договор|контракт|риск)/, ["проекты", "дедлайны_этапов", "циклы"]], [/(эффектив|метрик|tpi|скорост|качеств|выработк|надежн|расти|лучш)/, ["моя_эффективность", "эффективность_сотрудников", "моя_активность", "лидерборд"]],
  [/(распис|съем|встреч|созвон|брон)/, ["мои_события", "расписание_агентства", "занятость"]], [/(час|врем|делал|закры|сделал)/, ["моя_активность"]], [/(инструмент|сервис|ссылк)/, ["инструменты"]], [/(материал|база знаний|инструкц)/, ["база_знаний"]], [/kpi/, ["kpi_периоды", "kpi_алерты"]]];
const FIRST = ["сотрудник", "должность", "роли", "сейчас", "доступные_модули", "мои_задачи_итог", "загрузка_команды", "мои_задачи"];
export function pickData(ctx, question, cap) {
  const t = low(question), keys = [...new Set([...FIRST, ...TOPIC.filter(([re]) => re.test(t)).flatMap(([, k]) => k), ...Object.keys(ctx)])].filter((k) => ctx[k] !== undefined && ctx[k] !== null), out = {}, miss = []; let left = cap;
  for (const k of keys) { const v = ctx[k], n = JSON.stringify(v).length + k.length + 6;
    if (n <= left) { out[k] = v; left -= n; continue; }
    if (Array.isArray(v)) { const part = []; let room = left - k.length * 2 - 40; for (const x of v) { const m = JSON.stringify(x).length + 1; if (m > room) break; part.push(x); room -= m; }
      if (part.length) { out[k] = part; out[k + "_показано"] = part.length + " из " + v.length; left = room; continue; } }
    miss.push(k); }
  if (miss.length) out["не_поместилось"] = miss; return JSON.stringify(out);
}

/* Что в ответе названо как задача или проект, а в данных этого нет. Пустой список — ответу можно верить */
const plain = (s) => low(String(s || "").replace(/<[^>]+>/g, " ").replace(/&(amp|lt|gt|quot);/g, " ")).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function invented(text, ctx, heard = "") {
  const have = " " + plain(JSON.stringify(ctx).replace(/\\[nrt"\\]/g, " ") + " " + heard) + " ", bad = [], known = (s) => { const p = plain(s); return !p || have.includes(" " + p + " "); };
  const check = (s) => { if (!known(s)) bad.push(String(s).trim().slice(0, 80)); };
  for (const m of String(text || "").matchAll(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/g)) { const isTask = /(срок|приоритет|сложность|подзадачи|статус|исполнитель)\s*:/i.test(m[1].replace(/<[^>]+>/g, ""));
    if (isTask) for (const b of m[1].matchAll(/<b>([\s\S]*?)<\/b>/g)) if (!/:\s*$/.test(b[1]) && !/^\s*(срок|приоритет|сложность|подзадачи|статус|исполнитель|проект)/i.test(b[1])) check(b[1]); }
  for (const m of String(text || "").replace(/<[^>]+>/g, "").matchAll(/(?:^|\n)\s*(?:Проект|Задача|Исполнитель)\s*:\s*([^\n]+)/g)) if (!/^(—|-|нет|не указан|дело агентства)/i.test(m[1].trim())) check(m[1]);
  return [...new Set(bad)];
}
export const HONEST = "<b>Не буду выдумывать</b>\n\nТочного ответа в данных кабинета я не нашёл. Спросите конкретнее, например «какие у меня задачи» или «кто перегружен», либо откройте раздел кнопкой ниже.";

/* Подсказка распознаванию речи: имена и слова, которые звучат в рабочих вопросах */
export const heardHint = (names) => ("Вопрос рабочему ассистенту агентства: задачи, проекты, сроки, отчёты, контент-план, сотрудники, загрузка. " + (names && names.length ? "Имена и проекты: " + names.join(", ") + "." : "")).slice(0, 600);
