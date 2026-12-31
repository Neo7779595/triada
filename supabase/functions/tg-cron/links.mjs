// tg-cron · сторож адресов «Мониторинга»: открывается ли то, куда ведут короткие ссылки и QR-коды. Чистые функции: сеть приходит в io,
// проверка — tests/probe_linkwatch.js. Когда неудача становится поломкой, решает база (миграция 20261231140000_link_watch).
//
// Ложная тревога хуже опоздавшей: «bad» — только верный признак. Всё, что можно понять двояко, — «none»: база такой ответ не считает.
import { pool } from "../_shared/many.mjs";
import { appBtn } from "../_shared/open.mjs";
import { DOT, card, quote, spaced, title } from "../_shared/fmt.mjs";
import { on } from "../_shared/notify.mjs";
import { accessOf } from "../tg-webhook/access.mjs";

const UA = "Mozilla/5.0 (compatible; TriadaLinkCheck/1.0; +https://detroyd.com)", HOPS = 6, HANDS = 6, PAUSE = 300;
const ok = { s: "ok" }, none = { s: "none" }, bad = (why) => ({ s: "bad", why });

/* Адрес внутренней сети — и в четырёх числах, и в IPv6. Не разобрали — считаем внутренним: лишний раз не проверить не страшно */
export function inner(ip) {
  const s = String(ip || "").toLowerCase().replace(/^\[|\]$/g, ""), v4 = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (v4) { const [a, b, c, d] = v4.slice(1).map(Number); if ([a, b, c, d].some((x) => x > 255)) return true;
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) || (a === 198 && (b === 18 || b === 19)); }
  return !/^[23][0-9a-f]{3}:[0-9a-f:]*$/.test(s) || /^2002:/.test(s) || /^2001:0*:/.test(s);                       // снаружи живут только 2000::/3, без туннелей
}
/* имя, по которому вообще можно идти: сайт, а не число и не внутреннее имя */
const named = (h) => h.includes(".") && !h.includes("..") && !/^[\d.]+$|^\[|:/.test(h) && !/(^|\.)(local|localhost|internal|lan|home|corp|onion|invalid|test|nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me|vcap\.me)$/.test(h);
const OPEN = /(^|\.)(t\.me|telegram\.(me|org)|wa\.me|whatsapp\.com|viber\.com|instagram\.com|facebook\.com|tiktok\.com|play\.google\.com|apps\.apple\.com)$/;

/* что значит ответ. 401, 403, 429 и прочие 4xx — вход, лимит, защита от роботов: сайт жив */
export function verdict(status, h = () => null) {
  if (status === 404 || status === 410) return h("cf-mitigated") ? none : bad("gone");
  if (status >= 500) return h("cf-mitigated") || (status === 503 && h("retry-after")) ? none : bad("error");          // защита и плановые работы — не поломка
  return ok;
}
/* Один адрес. io: {get(url) → {status, header(имя)}; бросает ошибку, dns(имя) → массив адресов | "nx" | null — не узнали}.
   Каждое перенаправление проверяем заново: чужой сайт не должен привести сервер во внутреннюю сеть */
export async function check(url, io) {
  let u; try { u = new URL(url); } catch { return none; }
  for (let i = 0; i < HOPS; i++) {
    if (!/^https?:$/.test(u.protocol)) return i ? ok : none;                                                         // увели в приложение: телефон, Telegram, магазин
    const host = u.hostname.replace(/\.$/, "").toLowerCase(); if (u.username || u.password || !named(host)) return none;
    if (i && OPEN.test(host)) return ok;
    const ips = await io.dns(host); if (ips === "nx") return bad("dns"); if (!Array.isArray(ips) || !ips.length || ips.some(inner)) return none;
    let r; try { r = await io.get(u.href); } catch (e) { return /connection refused/i.test(String(e?.message || e) + String(e?.cause?.message || "") + String(e?.cause?.code || "").replace("ECONNREFUSED", "connection refused")) ? bad("refused") : none; }   // долго, сертификат, обрыв — не знаем
    const to = r.status >= 300 && r.status < 400 && r.header("location"); if (!to) return verdict(r.status, r.header);
    try { u = new URL(to, u); } catch { return none; }
  }
  return none;                                                                                                       // ходит по кругу: часто так сайты встречают тех, у кого нет cookie
}
/* Все адреса: разные сайты — в шесть рук, один сайт — по одному и с паузой. Время вышло — остальные в другой раз.
   Не открылось сразу многое — скорее пропала связь у нас, чем пять сайтов разом */
export async function watch(list, io, ms = 60e3) {
  const by = new Map(), out = [], end = io.now() + ms;
  for (const x of list || []) { let h = ""; try { h = new URL(x.url).hostname; } catch { continue; } by.set(h, [...(by.get(h) || []), x]); }
  await pool([...by.values()], HANDS, async (a) => { for (let i = 0; i < a.length; i++) { if (io.now() > end) return; if (i) await io.wait(PAUSE); let r = none; try { r = await check(a[i].url, io); } catch { /* не поняли */ } out.push({ k: a[i].k, ...r }); } });
  const net = (r) => r.why === "dns" || r.why === "refused", sites = out.filter((r) => r.s !== "none").length, n = out.filter(net).length;
  return n >= 5 && n * 2 > sites ? out.map((r) => net(r) ? { k: r.k, ...none } : r) : out;
}

/* Настоящая сеть. Имя ищем через DNS по HTTPS: он отвечает кодом, и «домена нет» не спутать с «не ответили». Домена нет — только когда так говорят двое */
export function net(fetch_ = fetch) {
  const seen = new Map(), T = (ms) => AbortSignal.timeout(ms);
  const ask = async (base, host, type) => { const r = await fetch_(base + "?name=" + encodeURIComponent(host) + "&type=" + type, { headers: { accept: "application/dns-json" }, signal: T(5000) }); if (!r.ok) throw new Error("dns " + r.status); return await r.json(); };
  const from = async (base, host) => { const ips = []; for (const [t, n] of [["A", 1], ["AAAA", 28]]) { const j = await ask(base, host, t); if (j.Status === 3) return "nx"; if (j.Status !== 0) return null; ips.push(...(j.Answer || []).filter((x) => x.type === n).map((x) => x.data)); } return ips.length ? ips : "nx"; };
  const dns = async (host) => { const a = await from("https://cloudflare-dns.com/dns-query", host).catch(() => null); if (Array.isArray(a)) return a; const b = await from("https://dns.google/resolve", host).catch(() => null); return Array.isArray(b) ? b : a === "nx" && b === "nx" ? "nx" : null; };
  return {
    now: () => Date.now(), wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    dns: (host) => { if (!seen.has(host)) seen.set(host, dns(host)); return seen.get(host); },
    get: async (url) => { const r = await fetch_(url, { redirect: "manual", headers: { "User-Agent": UA, Accept: "text/html,*/*;q=0.8", "Accept-Language": "ru,uz;q=0.8,en;q=0.6" }, signal: T(12e3) }); r.body?.cancel().catch(() => {}); return { status: r.status, header: (k) => r.headers.get(k) }; },
  };
}

/* ——— кому и что писать ——— */
/* Владельцу и директору — обо всех; ответственному за проект — о его проекте, если ему открыт «Мониторинг». */
export function sees(p, x) {
  if (!p || p.agency_id !== x.agency || p.archived_at || !/^[1-9]\d{0,15}$/.test(String(p.tg_user_id || "")) || !["agency_owner", "member"].includes(p.role) || !on(p, "link_watch")) return false;
  const a = accessOf(p); return a.canBypass || (!!x.project && a.can("monitoring") && (x.leads || []).includes(p.id));
}
/* отметка «уже писали»: одна поломка одной ссылки — одному человеку один раз */
export const mark = (p, x) => ({ entity_type: "link_watch", entity_id: x.id, milestone: x.e, due_key: p.id + ":" + Date.parse(x.since) });

const esc = (s) => String(s ?? "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c])), cut = (s, n) => { const t = String(s ?? "").trim(); return esc(t.length > n ? t.slice(0, n - 1) + "…" : t); };
const MM = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"], when = (iso) => { const d = new Date(Date.parse(iso) + 5 * 3600e3); return d.getUTCDate() + " " + MM[d.getUTCMonth()] + ", " + d.toISOString().slice(11, 16); };
const WHY = { dns: "Сайта с таким адресом нет: домен не найден", gone: "Сайт отвечает, что такой страницы нет", error: "Сайт отвечает ошибкой", refused: "Сайт не принимает посетителей" }, N = 8;
export function message(e, items) {
  const down = e === "down", ps = [...new Set(items.map((x) => x.project || ""))], qr = items.some((x) => x.kind === "qr");
  const one = (x) => ["<b>" + (x.kind === "qr" ? "QR-код" : "Ссылка") + " «" + cut(x.name, 60) + (x.place ? ": " + cut(x.place, 40) : "") + "»</b>", x.project ? "Проект: " + cut(x.pname, 60) : "Ссылка агентства", ...(down ? [WHY[x.why] || WHY.error, "Не открывается с " + when(x.since)] : []), "Адрес: " + cut(x.url, 90)];
  return { text: card(title(down ? DOT.red : DOT.green, down ? (items.length > 1 ? "Не открываются адреса" : "Адрес не открывается") : "Снова открывается"), quote(spaced([...items.slice(0, N).map(one), items.length > N && ["и ещё " + (items.length - N)]]), items.length > 3),
      down && "Люди переходят и попадают на неработающую страницу. Откройте адрес и проверьте. Если он изменился, впишите новый в «Мониторинге»" + (qr ? ": напечатанный QR-код перепечатывать не нужно." : ".")),
    kb: { inline_keyboard: [[appBtn({ text: "Открыть «Мониторинг»", to: ps.length === 1 && ps[0] ? { p: ps[0], t: "monitoring" } : { section: "monitoring" } })]] } };
}
