/* Короткие ссылки «Мониторинга»: detroyd.com/r/<код> → адрес клиента.
   Функция сайта, а не базы, потому что страну и город знает только хостинг (заголовки x-vercel-ip-*). Стоит рядом с базой (регион icn1).

   ПОРЯДОК. Узнали адрес → сразу отправили человека → посчитали переход уже после ответа. Счёт человека не держит и не ломает.
   АДРЕС. link_to() в базе. Ответ эта копия функции помнит FRESH: пауза, новый адрес и удаление доходят не позже чем через 15 секунд.
   БАЗА МОЛЧИТ. Напечатанный код обязан вести: берём последний известный адрес — из памяти функции, из Runtime Cache Vercel (переживает
   перезапуски и новые версии сайта) или из копии в CDN (/api/r?copy=1, хранится месяц и обновляется, когда ссылкой пользуются).
   Не знаем ничего — своя страница с кнопкой «Повторить», а не ошибка хостинга.
   СЧЁТ. link_hit(), до трёх попыток. Повтор второй раз не посчитает: база узнаёт того же человека по тому же месту в течение часа.
   Роботы и предпросмотр в мессенджерах: ведём, но не считаем. IP уходит в базу только ради отпечатка дня и нигде не хранится.
   Необязательный LINK_KEY в настройках Vercel — тот же секрет, что «fn:links» в Vault: тогда считать сможет только эта функция.
   Описание базы — миграция 20261230180000_link_monitoring. */
const BASE = 'https://frotqycnpnrsgncdylbq.supabase.co', SITE = 'https://detroyd.com';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZyb3RxeWNucG5yc2duY2R5bGJxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE0NDk1OTAsImV4cCI6MjA5NzAyNTU5MH0.CALL01cDTr7yv8d0a1TwqXKBwIkrPHE06CzfuIM_nkU';   // открытый ключ сайта, он же в index.html
const T = { FRESH: 15e3, FAST: 900, SPARE: 700, LAST: 2500, HIT: 3000, WARM: 5 * 60e3, PAUSES: [250, 1000], DOWN: 8e3 };   // DOWN: база молчит — столько следующих людей ведём сразу, не дожидаясь её каждый раз
const memory = new Map();

const head = (h, k) => String(h[k] || '');
const BOT = /(?<!cu)bot\b|bot[\/;_-]|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-external|^whatsapp\/|vkshare|skypeuripreview|embedly|preview|lighthouse|headless|phantom|puppeteer|playwright|^curl\/|^wget|python|go-http|^java\/|okhttp|axios|node-fetch|undici|libwww|httpclient|scrapy|uptime|pingdom|scanner|^viber$/i;
const APPS = [['instagram', /instagram/i], ['facebook', /\bFB(AN|AV|_IAB)|FBIOS/], ['telegram', /telegram/i], ['tiktok', /tiktok|musical_ly|bytedancewebview|trill_/i], ['vk', /vkandroidapp|vkclient|\bVK\/\d/i], ['viber', /viber/i], ['snapchat', /snapchat/i], ['twitter', /twitter/i], ['linkedin', /linkedinapp/i], ['pinterest', /pinterest/i], ['yandex', /yasearchbrowser|yasearchapp|yaapp_/i], ['google', /\bGSA\//]];
const SITES = [['instagram', /(^|\.)(instagram\.com|ig\.me)$/], ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/], ['telegram', /(^|\.)(t\.me|telegram\.(org|me))$|^org\.telegram/], ['tiktok', /(^|\.)tiktok\.com$/], ['youtube', /(^|\.)(youtube\.com|youtu\.be)$|^com\.google\.android\.youtube/], ['whatsapp', /(^|\.)(whatsapp\.com|wa\.me)$|^com\.whatsapp/],
  ['vk', /(^|\.)(vk\.com|vk\.ru)$/], ['ok', /(^|\.)ok\.ru$/], ['twitter', /(^|\.)(t\.co|twitter\.com|x\.com)$/], ['linkedin', /(^|\.)(linkedin\.com|lnkd\.in)$/], ['pinterest', /(^|\.)pinterest\.[a-z.]+$/], ['viber', /(^|\.)viber\.com$/],
  ['google', /(^|\.)google\.[a-z.]{2,6}$|^com\.google\.android\.(googlequicksearchbox|gm)/], ['yandex', /(^|\.)(yandex\.[a-z.]{2,6}|ya\.ru)$/], ['bing', /(^|\.)bing\.com$/], ['duckduckgo', /(^|\.)duckduckgo\.com$/]];
const first = (list, s) => (list.find(x => x[1].test(s)) || [null])[0];

/* откуда пришли: только имя сайта, без страницы и запроса */
function refHost(r) { const m = /^(?:https?|android-app|ios-app):\/\/([^/?#:@\s]+)(?=[/?#:]|$)/i.exec(r || ''), h = m ? m[1].toLowerCase().replace(/^www\./, '') : ''; return h === 'detroyd.com' ? '' : h; }
/* у IPv6 человеку принадлежит вся подсеть /64, и телефон меняет остаток сам: берём первые четыре группы */
function person(ip) { ip = String(ip || '').split(',')[0].trim().toLowerCase(); if (!ip.includes(':') || /^::ffff:\d+\./.test(ip)) return ip.replace(/^::ffff:/, ''); const [a, b] = ip.split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : [], full = b === undefined ? l : l.concat(Array(Math.max(0, 8 - l.length - r.length)).fill('0'), r); return full.slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':'); }

/* кто пришёл; null — робот, предпросмотр или загрузка про запас: ведём, но не считаем */
function who(h, method) {
  const ua = head(h, 'user-agent').slice(0, 400);
  if ((method && method !== 'GET') || ua.length < 12 || BOT.test(ua) || /prefetch|prerender|preview/i.test(head(h, 'purpose') + head(h, 'sec-purpose') + head(h, 'x-purpose') + head(h, 'x-moz'))) return null;
  const app = first(APPS, ua), ref = refHost(head(h, 'referer')), site = ref && first(SITES, ref);
  const os = /iphone|ipad|ipod/i.test(ua) ? 'ios' : /android/i.test(ua) ? 'android' : /windows/i.test(ua) ? 'windows' : /mac os x|macintosh/i.test(ua) ? 'macos' : /cros/i.test(ua) ? 'chromeos' : /linux/i.test(ua) ? 'linux' : null;
  const dev = /ipad/i.test(ua) ? 'ipad' : /iphone|ipod/i.test(ua) ? 'iphone' : os === 'android' ? (/mobile/i.test(ua) ? 'android' : 'tablet') : os ? 'desktop' : 'other';
  let city = head(h, 'x-vercel-ip-city'); try { city = decodeURIComponent(city); } catch (e) { city = ''; }
  return { ip: person(head(h, 'x-real-ip') || head(h, 'x-forwarded-for')), ua, src: site || app || (ref ? 'site' : 'direct'), ref: ref.slice(0, 80) || null, dev, os, app, cc: head(h, 'x-vercel-ip-country') || null, reg: head(h, 'x-vercel-ip-country-region') || null, city: city.slice(0, 80) || null };
}

/* последняя проверка: сайт или известное приложение. Возвращает адрес, годный для заголовка, или '' */
function safe(u) {
  u = String(u || '').trim(); if (!u || u.length > 2048 || /[\u0000-\u0020\u007f\\]/.test(u)) return '';
  if (/^https?:\/\//i.test(u)) { try { const x = new URL(u); return x.username || x.password || !x.hostname.includes('.') || /^[\d.]+$|^\[/.test(x.hostname) || (/^(www\.)?detroyd\.com$/.test(x.hostname) && /^\/+(api\/)?r(\/|$)/i.test(x.pathname)) ? '' : x.href; } catch (e) { return ''; } }
  return /^(tel:\+?[\d()-]+|sms:\+?\d+([?&]body=.*)?|mailto:[^@?]+@[^@?]+(\?.*)?|tg:\/\/[a-z]+(\?.*)?|whatsapp:\/\/send\/?\?.+|viber:\/\/[a-z]+\/?\?.+)$/i.test(u) ? u : '';
}
/* метки для Аналитики клиента. Чужие метки и сам запрос не трогаем; мессенджерам метки не нужны */
function label(u, l) {
  if (!l || !/^https?:/i.test(u) || /^https?:\/\/([^/]*\.)?(t\.me|telegram\.me|wa\.me|whatsapp\.com)([/?#:]|$)/i.test(u)) return u;
  const i = u.indexOf('#'), hash = i < 0 ? '' : u.slice(i); let b = i < 0 ? u : u.slice(0, i);
  for (const [k, v] of [['utm_source', l.s], ['utm_medium', l.m], ['utm_campaign', l.c]]) if (v && !new RegExp('[?&]' + k + '=', 'i').test(b)) b += (b.includes('?') ? (/[?&]$/.test(b) ? '' : '&') : '?') + k + '=' + encodeURIComponent(v);
  return b + hash;
}

/* ─── свои страницы ─── */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const SAY = {
  ru: { pause: ['Ссылка временно не работает', 'Попробуйте открыть её позже'], end: ['Срок этой ссылки закончился', 'Предложение больше не действует'], none: ['Такой ссылки нет', 'Проверьте адрес или попросите новую ссылку'], gone: ['Этой ссылки больше нет', 'Её удалил владелец'], err: ['Не получилось открыть', 'Проверьте интернет и попробуйте ещё раз'], go: 'Открыть', again: 'Повторить' },
  uz: { pause: ['Havola vaqtincha ishlamayapti', 'Uni keyinroq ochib ko‘ring'], end: ['Havola muddati tugagan', 'Taklif endi amal qilmaydi'], none: ['Bunday havola yo‘q', 'Manzilni tekshiring yoki yangi havola so‘rang'], gone: ['Bu havola endi yo‘q', 'Uni egasi o‘chirgan'], err: ['Ochib bo‘lmadi', 'Internetni tekshirib, qayta urinib ko‘ring'], go: 'Ochish', again: 'Qayta urinish' },
  en: { pause: ['This link is paused', 'Please try again later'], end: ['This link has expired', 'The offer is no longer available'], none: ['No such link', 'Check the address or ask for a new link'], gone: ['This link no longer exists', 'Its owner has removed it'], err: ['Could not open the link', 'Check your connection and try again'], go: 'Open', again: 'Try again' } };
const STATUS = { pause: 503, end: 410, gone: 410, none: 404, err: 503 };
const lang = h => { const a = (head(h, 'accept-language').slice(0, 2) || 'ru').toLowerCase(); return Object.prototype.hasOwnProperty.call(SAY, a) ? a : 'ru'; };
function page(kind, d, lg, to) {
  const S = SAY[lg], own = String(d && d.logo || ''), logo = own.startsWith(BASE + '/storage/v1/object/public/') ? '<img src="' + esc(own) + '" alt="">' : '', name = !logo && d && d.name ? '<p class="n">' + esc(d.name) + '</p>' : '';
  const body = to ? '<a href="' + esc(to) + '">' + S.go + '</a>' : logo + name + '<h1>' + S[kind][0] + '</h1><p>' + S[kind][1] + '</p>' + (kind === 'err' ? '<a href="">' + S.again + '</a>' : '');
  return '<!doctype html><html lang="' + lg + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="color-scheme" content="light dark"><title>' + (to ? S.go : S[kind][0]) + '</title>' + (to ? '<meta http-equiv="refresh" content="0;url=' + esc(to) + '">' : '')
    + '<style>body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;box-sizing:border-box;text-align:center;font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#141a2c;background:#fff}img{width:76px;height:76px;border-radius:20px;object-fit:cover}h1{margin:8px 0 0;font-size:25px;line-height:1.25;max-width:15em;text-wrap:balance}p{margin:0;color:#59617a;max-width:24em}.n{font-weight:600}a{margin-top:14px;padding:14px 28px;border-radius:14px;background:#141a2c;color:#fff;text-decoration:none;font-weight:600}@media(prefers-color-scheme:dark){body{background:#0d1220;color:#f2f5ff}p{color:#a4adc6}a{background:#f2f5ff;color:#0d1220}}</style></head><body>' + body + '</body></html>';
}

/* ─── база и запасные копии ─── */
async function call(url, ms, opt) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, Object.assign({ signal: c.signal }, opt)); if (!r.ok) throw new Error(url.replace(/\?.*/, '') + ' ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
const auth = { apikey: KEY, Authorization: 'Bearer ' + KEY }, sleep = ms => new Promise(r => setTimeout(r, ms)), good = d => !!d && typeof d === 'object' && (d.s === 'ok' ? !!d.u : ['pause', 'end', 'gone', 'none'].includes(d.s));
async function lookup(code, ms) { const d = await call(BASE + '/rest/v1/rpc/link_to?p_code=' + encodeURIComponent(code), ms, { headers: auth }); if (!good(d)) throw new Error('link_to'); return d; }
/* что даёт платформа: досчитать после ответа и кэш, который переживает перезапуск. То же место, откуда их берёт пакет @vercel/functions; нет его — обходимся */
const platform = () => { try { const g = globalThis[Symbol.for('@vercel/request-context')]; return (g && g.get && g.get()) || {}; } catch (e) { return {}; } };
const limit = (p, ms) => Promise.race([p, sleep(ms).then(() => { throw new Error('late'); })]);
const copyUrl = code => SITE + '/api/r?copy=1&c=' + encodeURIComponent(code);

/* последнее, что знали о ссылке, когда база не ответила */
async function spare(code, cache) {
  const m = memory.get(code); if (m) return [m.d, 'mem'];
  const tries = [];
  if (cache && cache.get) tries.push(limit(Promise.resolve(cache.get('r:' + code)), T.SPARE).then(d => { if (!good(d)) throw new Error('empty'); return [d, 'cache']; }));
  if (process.env.VERCEL_ENV === 'production') tries.push(call(copyUrl(code), T.SPARE).then(d => { if (!good(d)) throw new Error('empty'); return [d, 'cdn']; }));
  return tries.length ? Promise.any(tries).catch(() => null) : null;
}
/* запомнить на будущее: в памяти — сразу, в долгих копиях — не чаще раза в пять минут или когда ответ изменился */
async function keep(code, d, cache) {
  if (d.s === 'none') return; const m = memory.get(code), same = m && JSON.stringify(m.d) === JSON.stringify(d), now = Date.now();
  if (memory.size > 2000 && !m) memory.clear(); memory.set(code, { d, at: now, warm: same && now - m.warm < T.WARM ? m.warm : now });
  if (same && now - m.warm < T.WARM) return;
  await Promise.allSettled([cache && cache.set ? limit(Promise.resolve(cache.set('r:' + code, d, { ttl: 30 * 86400, tags: ['r'] })), T.HIT) : 0, process.env.VERCEL_ENV === 'production' ? call(copyUrl(code), T.HIT) : 0]);
}
async function count(code, hit) {
  const body = JSON.stringify({ p_code: code, p_hit: hit, p_key: process.env.LINK_KEY || null });
  for (let i = 0; ; i++) try { return await call(BASE + '/rest/v1/rpc/link_hit', T.HIT, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, auth), body }); }
  catch (e) { if (i >= T.PAUSES.length) { console.error('r: переход не посчитан', code, String(e && e.message || e).slice(0, 120)); return null; } await sleep(T.PAUSES[i]); }
}

module.exports = async (req, res) => {
  const h = req.headers || {}, q = req.query || {}, lg = lang(h), code = String(q.c || '').toLowerCase(), ctx = platform(), cache = ctx.cache, t0 = Date.now(), valid = /^[a-z0-9][a-z0-9.-]{0,47}$/.test(code);
  const later = []; let from = '';
  const send = (status, type, body) => { res.statusCode = status; if (type) res.setHeader('Content-Type', type); if (from) { res.setHeader('X-R', from); res.setHeader('Server-Timing', 'find;dur=' + (Date.now() - t0)); } res.end(req.method === 'HEAD' ? undefined : body); };
  const html = (kind, d, to) => { if (kind === 'err') res.setHeader('Retry-After', '10'); send(to ? 200 : STATUS[kind], 'text/html; charset=utf-8', page(kind, d, lg, to)); };
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('X-Content-Type-Options', 'nosniff');

  if (q.copy) {                                                                  // запасная копия для CDN: ответ базы как есть. Ошибку не храним — тогда CDN отдаёт прежнюю
    if (!valid) return send(400, 'application/json', '{}');
    try { const d = await lookup(code, T.LAST); if (d.s !== 'none') res.setHeader('Vercel-CDN-Cache-Control', 'public, max-age=60, stale-while-revalidate=2592000'); return send(200, 'application/json', JSON.stringify(d)); } catch (e) { return send(503, 'application/json', '{}'); }
  }
  if (!valid) return html('none', null);

  const m = memory.get(code); let d = m && Date.now() - m.at < T.FRESH ? m.d : null; from = d ? 'mem' : 'db';
  if (!d) {
    try { d = await lookup(code, T.FAST); later.push(keep(code, d, cache)); }
    catch (e) {
      const s = await spare(code, cache); if (s) { d = s[0]; from = 'spare-' + s[1]; memory.set(code, { d, at: Date.now() - T.FRESH + T.DOWN, warm: 0 }); } else try { d = await lookup(code, T.LAST); later.push(keep(code, d, cache)); } catch (e2) { d = { s: 'err' }; from = 'none'; }
      console.error('r: база не ответила', code, from, String(e && e.message || e).slice(0, 120));
    }
  }
  const to = d.s === 'ok' ? safe(d.u) : '';
  if (d.s === 'ok' && !to) { console.error('r: негодный адрес', code); html('none', null); }
  else if (to && /^https?:/i.test(to)) { res.setHeader('Location', label(to, d.l)); send(302); }
  else if (to) html('', null, to);                                              // телефон, Telegram, почта: на такой адрес браузер заголовком не переведёт
  else html(d.s, d);
  /* человек уже ушёл по адресу — теперь считаем */
  if (to) { const hit = who(h, req.method); if (hit && hit.ip) later.push(count(code, hit)); }
  const rest = Promise.allSettled(later); if (ctx.waitUntil) ctx.waitUntil(rest); else await rest;
};
Object.assign(module.exports, { who, safe, label, refHost, person, page, memory, T });
