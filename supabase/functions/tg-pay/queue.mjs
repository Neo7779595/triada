// tg-pay/queue.mjs · что сказать — сначала в базу, потом в Telegram. Общий для бота (tg-pay) и мини-приложения (mini).
// Telegram берёт в один чат около сообщения в секунду, лишнее отвергает (429, retry_after). Поэтому важное — карточка чека,
// ответ о чеке, пароль от кабинета — записываем в pay_notices, а шлёт его один рассыльщик с паузами; отправлено — только когда
// Telegram принял. Что не ушло, дошлёт расписание (pay_tick, раз в минуту). Миграция 20270101100000_pay_queue.
// Нет миграции — работаем как раньше, напрямую. Проверяет tests/db/load_pay.js.

const nap = (ms) => new Promise((r) => setTimeout(r, ms));
/** Функции в базе нет: миграцию ещё не применили. */
const absent = (e) => /^(PGRST202|42883)$/.test(String(e?.code || "")) || /could not find the function/i.test(String(e?.message || ""));

/** Запрос к базе, который обязан ответить: сбой — ошибка, а не «ничего не найдено». Иначе на сбое базы человеку с чеком ответят «заказа нет». */
export async function must(make, tries = 3) {
  for (let i = 1; ; i++) { const { data, error } = await make(); if (!error) return data ?? null; if (i >= tries) throw new Error("база: " + (error.message || error)); await nap(200 * i * i); }
}

/** Вызов Telegram: ждёт, сколько тот просит (всего до budget мс), и повторяет сбой сети (tries раз). Не бросает: { ok:false, … } — не вышло. */
export async function tgCall(bot, method, body, { tries = 4, budget = tries > 1 ? 25000 : 0, timeout = 20000 } = {}) {
  const till = Date.now() + budget; let r = { ok: false, error: "нет связи" };
  for (let i = 1; ; ) {
    try {
      const form = typeof body === "function" ? body() : null;                  // файл: форму собираем заново на каждую попытку
      const res = await fetch(`https://api.telegram.org/bot${bot}/${method}`, { method: "POST", signal: AbortSignal.timeout(timeout), ...(form ? { body: form } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
      r = await res.json();
    } catch (e) { r = { ok: false, error: String((e && e.message) || e).replaceAll(bot, "…") }; }
    const code = Number(r.error_code) || 0, wait = Number(r.parameters?.retry_after) || 0;
    if (r.ok || (code >= 400 && code < 500 && code !== 429) || (!wait && i >= tries)) return r;
    const ms = wait ? wait * 1000 + Math.random() * 400 : 300 * i * i++; if (Date.now() + ms > till) return r;
    await nap(ms);
  }
}

/** Одна отправка: чек с картинкой, а не вышло с картинкой — текстом. p: text, markup, photo | document (file_id) | shot (base64) + mime;
    edit — номер своего сообщения: поменять под ним кнопки на markup. */
async function deliver(bot, chat, p, { tries = 1, last = false } = {}) {
  const kb = p.markup ? { reply_markup: p.markup } : {}, call = (m, b) => tgCall(bot, m, b, { tries });
  let r = null;
  if (p.edit) { r = await call("editMessageReplyMarkup", { chat_id: chat, message_id: p.edit, ...kb }); return Number(r.error_code) === 400 ? { ok: true } : r; }   // уже убраны или сообщение старое — не беда
  if (p.shot) {
    const bytes = Uint8Array.from(atob(p.shot), (c) => c.charCodeAt(0)), mime = p.mime || "image/jpeg";
    r = await call("sendPhoto", () => { const f = new FormData(); f.append("chat_id", String(chat)); f.append("caption", p.text); f.append("parse_mode", "HTML"); if (p.markup) f.append("reply_markup", JSON.stringify(p.markup)); f.append("photo", new Blob([bytes], { type: mime }), "receipt." + (mime.split("/")[1] || "jpg")); return f; });
  } else if (p.photo || p.document) {
    const as = (k) => call(k === "photo" ? "sendPhoto" : "sendDocument", { chat_id: chat, [k]: p.photo || p.document, caption: p.text, parse_mode: "HTML", ...kb });
    r = await as(p.photo ? "photo" : "document"); if (Number(r.error_code) === 400) r = await as(p.photo ? "document" : "photo");
  }
  if (r && (r.ok || (!last && Number(r.error_code) !== 400))) return r;           // 429 или сеть — картинку пришлём позже, а не бросаем
  r = await call("sendMessage", { chat_id: chat, text: p.text, parse_mode: "HTML", ...kb });
  if (Number(r.error_code) === 400 && /pars|entit/i.test(String(r.description))) r = await call("sendMessage", { chat_id: chat, text: String(p.text).replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"), ...kb });
  // кнопки не подошли — текст важнее: человек должен узнать, что оплата прошла (02.01.2027: продление подтвердили, а сообщение не ушло)
  if (Number(r.error_code) === 400 && p.markup && /keyboard|button|markup/i.test(String(r.description))) { console.error("рассылка: кнопки не приняты", r.description); r = await call("sendMessage", { chat_id: chat, text: p.text, parse_mode: "HTML" }); }
  return r;
}

/** Работа после ответа. Edge-функция живёт, пока она не кончится; вне её (проба) — ждём тут же. */
export async function later(job) {
  const p = (async () => { try { await job(); } catch (e) { console.error("later", e); } })();
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(p); else await p;
}

/** Передать рассылку свежему запуску tg-pay: у одного запуска мало времени и процессора, а очередь бывает длинной. */
export const handOver = (url, key) => () => fetch(url + "/functions/v1/tg-pay?task=drain", { method: "POST", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key }, body: "{}" }).then((r) => r.text()).catch(() => 0);   // не вышло — продолжит расписание

const BATCH = 30;                                                                 // сообщений за один запуск
export function makeQueue(db, bot, adminChat, hand) {
  const rpc = async (fn, args, tries = 3) => { for (let i = 1; ; i++) { const { data, error } = await db.rpc(fn, args); if (!error) return data ?? null; if (absent(error)) return null; if (i >= tries) throw new Error(fn + ": " + (error.message || error)); await nap(200 * i * i); } };

  /**
   * Сказать важное. key — повод: второй раз по нему не напишем. chat: null — администратору. delay — секунд подождать; такое
   * без очереди не шлём вовсе. true — сказали или скажем обязательно; false — не вышло ни через базу, ни напрямую.
   */
  async function note({ key, chat = null, order = null, delay = 0, ...payload }) {
    let put = null; try { put = await rpc("pay_note", { p_key: key, p_chat: chat, p_order: order, p_payload: payload, p_delay: delay }); } catch (e) { console.error("очередь", e.message); }
    if (put === true || put === false) return true;
    if (delay) return false;
    const to = chat ?? await adminChat().catch(() => 0); if (!to) return false;
    return !!(await deliver(bot, to, payload, { tries: 4, last: true })).ok;
  }

  /** Разослать, что накопилось, до времени till. Рассыльщик один на всех: занято — уходим, другой отправит и наше. Не всё успели — передаём дальше. */
  async function drain(till) {
    const token = crypto.randomUUID(); let sent = 0, done = 0;
    try {
      while (Date.now() < till && done < BATCH) {
        const t = await rpc("pay_take", { p_token: token }); if (!t || (t.state !== "rows" && t.state !== "wait")) return sent;
        if (t.state === "wait") { await nap(Math.min(1000, Number(t.ms) || 500)); continue; }   // не дольше секунды: за это время могло прийти новое
        const t0 = Date.now(); done += t.rows.length; await Promise.all(t.rows.map(async (x) => {
          const r = await deliver(bot, x.chat, x.payload, { last: x.tries >= 4 }), code = Number(r.error_code) || 0; if (r.ok) sent++;
          await rpc("pay_sent", { p_id: x.id, p_r: { ok: !!r.ok, message_id: r.result?.message_id ?? null, retry_after: code === 429 ? Number(r.parameters?.retry_after) || 5 : null,
            fatal: code === 403 || /chat not found|user is deactivated/i.test(String(r.description || "")), error: String(r.description || r.error || "") } });
        }));
        if (t.rows.length > 9) await nap(Math.max(0, 400 - (Date.now() - t0)));    // от бота — не больше 30 сообщений в секунду
      }
      await rpc("pay_stop", { p_token: token }); if (hand) await hand();
    } catch (e) { console.error("рассылка", e.message); }                         // дошлёт расписание
    return sent;
  }

  return { note, drain,
    /** Взять сообщение Telegram: 'run' — обрабатываем, 'dup' — уже было, null — очереди нет. База молчит — ошибка: пусть Telegram повторит. */
    begin: (u) => rpc("pay_update_begin", { p_id: u.update_id, p_body: u, p_run: crypto.randomUUID() }),
    end: (id, e) => rpc("pay_update_end", { p_id: id, p_error: e ? String((e && e.message) || e).slice(0, 300) : null }).catch((x) => console.error("очередь", x.message)),   // не записалось — через 4 минуты возьмём снова
    due: async () => (await rpc("pay_updates_due", { p_limit: 5 })) || [] };
}
