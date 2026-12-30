/* Короткие ссылки «Мониторинга»: detroyd.com/r/<код> → адрес клиента.
   Функция сайта, а не базы, потому что страну и город знает только хостинг (заголовки x-vercel-ip-*). Стоит рядом с базой (регион icn1).

   ПОРЯДОК. Узнали адрес → сразу отправили человека → посчитали переход уже после ответа. Счёт человека не держит и не ломает.
   АДРЕС. link_to() в базе. Ответ эта копия функции помнит FRESH: пауза, новый адрес и удаление доходят не позже чем через 15 секунд.
   БАЗА ДУМАЕТ ДОЛЬШЕ FAST. Копия моложе минуты (OLD) — ведём по ней сразу, а ответ базы дожидаемся после ответа человеку. Копия старше — ждём базу до LAST:
   иначе удалённая ссылка вела бы ещё долго. Из всех копий берём самую новую: у каждой записано, когда ответила база. Срок ссылки и адрес после него лежат в самой копии.
   БАЗА МОЛЧИТ СОВСЕМ. Напечатанный код обязан вести — берём самую новую копию, какая есть, любой давности. Где они лежат:
     память функции — пока эта копия функции жива, выпуск новой версии её стирает;
     Runtime Cache Vercel — выпуски переживает, но это кэш: при нехватке места Vercel убирает то, что давно не читали. В него попадают и открытые ссылки (сразу),
       и все ссылки разом (warm: раз в час по расписанию базы link-warm и при первом обращении к новой версии сайта) — поэтому ведут и коды, которыми давно не пользовались;
     CDN (/api/r?copy=1) — отдельно от предыдущих, до месяца, но только недавно открытые ссылки, и каждый выпуск сайта его очищает.
   Не знаем ничего — своя страница с кнопкой «Повторить», а не ошибка хостинга.
   СЧЁТ. Функция links-hit в Supabase, до трёх попыток. Все не удались — переход не теряем: он ждёт в памяти и в Runtime Cache (late) с настоящим временем, вместо адреса
   посетителя — отпечаток. Досылаем, как только служба ответит, и раз в час вместе с warm; база берёт не старше суток. Не поместилось или устарело — говорим базе, когда это было
   (gap), и сотрудник видит: часть переходов могла не посчитаться. Она пускает только наш сайт — по пропуску, который Vercel сам кладёт в каждый запрос (x-vercel-oidc-token);
   ключей в настройках нет. Нет пропуска — ведём, но не считаем, и пишем об этом в журнал. Роботы и предпросмотр в мессенджерах: ведём, но не считаем.
   ЧЕЛОВЕК. За одним адресом Wi-Fi или оператора — много людей с одинаковыми телефонами, поэтому браузеру даём случайную метку dr на 400 дней и при каждом посчитанном
   переходе продлеваем: только для адресов /r, страницам и чужим сайтам не видна, ничего о человеке в ней нет. По ней отличаем новых от вернувшихся.
   В базу метка, как и IP, уходит только ради отпечатка и нигде не хранится; у каждого агентства отпечаток свой, между агентствами человека не связать.
   /r/… приходит сюда с p=1 (vercel.json), и своими параметрами посетитель этого не перебьёт: copy и warm работают только у прямого /api/r.
   ЧТО ИМЕННО СЧИТАЕМ. Переход — это открытая короткая ссылка. Адрес tel:, tg:, почта: показываем свою страницу с кнопкой «Открыть» и считаем показ страницы — нажал ли
   человек кнопку, не знаем. Ссылку открыли внутри Instagram, а браузер сообщил, что пришли с другого известного сайта, — верим сайту: это более точный ответ.
   БРАУЗЕР — НЕ ИСТОЧНИК. Instagram, Telegram и другие APPS открывают у себя только то, на что нажали внутри них: программа и есть место. А в Яндекс Браузере и приложениях Яндекса и
   Google (GSA) открывают что угодно — ссылку из переписки, набранный адрес, код с Объектива. Такая программа (SURF) остаётся в app, а источник говорит только сайт: пришли из поиска —
   браузер сообщит yandex.* или google.*; не сообщил ничего — direct.
   Описание базы — миграция 20261230180000_link_monitoring. */
const crypto = require('crypto');
const BASE = 'https://frotqycnpnrsgncdylbq.supabase.co', SITE = 'https://detroyd.com';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZyb3RxeWNucG5yc2duY2R5bGJxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE0NDk1OTAsImV4cCI6MjA5NzAyNTU5MH0.CALL01cDTr7yv8d0a1TwqXKBwIkrPHE06CzfuIM_nkU';   // открытый ключ сайта, он же в index.html
const T = { FRESH: 15e3, OLD: 60e3, FAST: 900, SPARE: 700, LAST: 2500, HIT: 3000, WARM: 5 * 60e3, EACH: 10 * 60e3, PAUSES: [250, 1000], DOWN: 8e3 };   // DOWN: база молчит — столько следующих людей ведём сразу, не дожидаясь её каждый раз; WARM, EACH — как часто освежать долгие копии
const LATE = { MAX: 500, KEEP: 23 * 3600e3, SLOTS: 64, PACK: 60, PICK: 200 }, late = { list: [], gap: null, busy: false, mine: false, slot: 'r:late:' + crypto.randomInt(64) };      // MAX — сколько недосланных держим, PACK — сколько досылаем за раз, PICK — сколько забираем с чужой полки
const memory = new Map(), flying = new Map(), run = { down: 0, warm: false, said: 0 };      // memory: код → { d: ответ, at: когда спросили базу, warm: когда положили в долгие копии }

const head = (h, k) => String(h[k] || '');
/* Роботы. BOT — узнаём в любой подписи, даже когда робот представился телефоном. TOOL — программы и библиотеки: в подписи настоящего мобильного браузера (PHONE) такое слово —
   это модель или код телефона: «ruby» — Redmi Note 12 Pro, «Phantom» — Tecno, «Cubot» — марка. Человека за робота не принимаем */
const BOT = /(?<!cu)bots?\b|(?<!cu)bot[\/;_-]|crawl|spider|slurp|google(other|-)|-google\b|yandex(metrika|images|direct)|yadirect|google-inspectiontool|facebookexternalhit|facebookcatalog|meta-external|vkshare|skypeuripreview|embedly|iframely|bingpreview|link ?preview|slack-imgproxy|lighthouse|headlesschrome|gtmetrix|pagespeed|pingdom|pingerbot|newrelic|site24x7|statuscake|uptime(robot|-kuma)|phantomjs|puppeteer|playwright/i;
const TOOL = /inspect|zgrab|masscan|nuclei|archiver|expanse|-user\/|postman|insomnia|\bruby\b|faraday|guzzle|\bperl\b|\bphp\/|feedfetcher|^whatsapp\/|preview|headless|phantom|^curl\/|libcurl|^wget|python|aiohttp|go-http|^java\/|okhttp|axios|node-fetch|undici|^got[ \/(]|libwww|httpclient|http-client|reqwest|restsharp|\bdart(\/|:io)|scrapy|^dalvik\/|uptime|zabbix|nagios|check_http|datadog|health-?check|validator|scanner|^viber$/i;
const PHONE = /^Mozilla\/5\.0 \((Linux; (U; )?Android|iPhone|iPad|iPod)[^)]*\).*(AppleWebKit|Gecko)\/.*(Mobile|Safari|Firefox)/i, robot = ua => BOT.test(ua) || (!PHONE.test(ua) && TOOL.test(ua));
const APPS = [['instagram', /instagram/i], ['facebook', /\bFB(AN|AV|_IAB)|FBIOS/], ['telegram', /telegram/i], ['tiktok', /tiktok|musical_ly|bytedancewebview|trill_/i], ['vk', /vkandroidapp|vkclient|\bVK\/\d/i], ['viber', /viber/i], ['snapchat', /snapchat/i], ['twitter', /twitter/i], ['linkedin', /linkedinapp/i], ['pinterest', /pinterest/i], ['yandex', /yasearchbrowser|yasearchapp|yaapp_/i], ['google', /\bGSA\//]], SURF = ['yandex', 'google'];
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
  if ((method && method !== 'GET') || ua.length < 12 || robot(ua) || /prefetch|prerender|preview/i.test(head(h, 'purpose') + head(h, 'sec-purpose') + head(h, 'x-purpose') + head(h, 'x-moz'))) return null;
  const app = first(APPS, ua), ref = refHost(head(h, 'referer')), site = ref && first(SITES, ref);
  const os = /iphone|ipad|ipod/i.test(ua) ? 'ios' : /android/i.test(ua) ? 'android' : /windows/i.test(ua) ? 'windows' : /mac os x|macintosh/i.test(ua) ? 'macos' : /cros/i.test(ua) ? 'chromeos' : /linux/i.test(ua) ? 'linux' : null;
  const dev = /ipad/i.test(ua) ? 'ipad' : /iphone|ipod/i.test(ua) ? 'iphone' : os === 'android' ? (/mobile/i.test(ua) ? 'android' : 'tablet') : os ? 'desktop' : 'other';
  let city = head(h, 'x-vercel-ip-city'); try { city = decodeURIComponent(city); } catch (e) { city = ''; }
  return { ip: person(head(h, 'x-real-ip') || head(h, 'x-forwarded-for')), ua, src: site || (SURF.includes(app) ? null : app) || (ref ? 'site' : 'direct'), ref: ref.slice(0, 80) || null, dev, os, app, cc: head(h, 'x-vercel-ip-country') || null, reg: head(h, 'x-vercel-ip-country-region') || null, city: city.slice(0, 80) || null };
}

/* путь, как его поймёт сервер: %72 → r, \ → /, без «.», «..» и лишних слэшей. То же в базе — _link_path(); случаи для проверки общие (tests/db/test_task_link_monitoring.sql) */
function plain(p) {
  for (let i = 0; i < 5 && /%[0-7][0-9a-f]/i.test(p); i++) p = p.replace(/%([0-7][0-9a-f])/gi, (m, h) => h === '00' ? m : String.fromCharCode(parseInt(h, 16)));
  const o = []; for (const x of p.replace(/\\/g, '/').toLowerCase().split('/')) if (x === '..') o.pop(); else if (x && x !== '.') o.push(x); return '/' + o.join('/');
}
/* последняя проверка: сайт или известное приложение. Возвращает адрес, годный для заголовка, или ''. Сокращатели, программы и похожие буквы не пускает база
   при сохранении; здесь их не повторяем: напечатанный код не должен замолчать от того, что список стал длиннее */
function safe(u) {
  u = String(u || '').trim(); if (!u || u.length > 2048 || /[\u0000-\u0020\u007f\\\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(u)) return '';
  if (/^https?:\/\//i.test(u)) { try {
    const x = new URL(u), h = x.hostname.replace(/\.$/, ''), p = plain((/^https?:\/\/[^/?#]*([^?#]*)/i.exec(u) || [])[1] || ''), own = /(^|\.)detroyd\.com$|^triada[a-z0-9-]*\.vercel\.app$/.test(h) && /^\/(r|api\/r)(\.js)?(\/|$)/.test(p);
    return x.username || x.password || !h.includes('.') || h.includes('..') || x.port === '0' || /^[\d.]+$|^\[/.test(h) || /(^|\.)(nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me|vcap\.me)$/.test(h) || /%[01][0-9a-f]|[\u0000-\u001f\u007f]/.test(p) || own ? '' : x.href;
  } catch (e) { return ''; } }
  return /^(tel:(?=(\D*\d){3})\+?[\d()-]+|sms:\+?\d+([?&]body=.*)?|mailto:[^@?]+@[^@?]+(\?.*)?|tg:\/\/[a-z]+(\?.*)?|whatsapp:\/\/send\/?\?.+|viber:\/\/[a-z]+\/?\?.+)$/i.test(u) ? u : '';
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
  try { const r = await fetch(url, Object.assign({ signal: c.signal }, opt)); if (!r.ok) throw Object.assign(new Error(url.replace(/\?.*/, '') + ' ' + r.status), { status: r.status }); return await r.json(); } finally { clearTimeout(t); }
}
const auth = { apikey: KEY, Authorization: 'Bearer ' + KEY }, sleep = ms => new Promise(r => setTimeout(r, ms)), good = d => !!d && typeof d === 'object' && (d.s === 'ok' ? !!d.u : ['pause', 'end', 'gone', 'none'].includes(d.s));
async function lookup(code, ms) { const d = await call(BASE + '/rest/v1/rpc/link_to?p_code=' + encodeURIComponent(code), ms, { headers: auth }); if (!good(d)) throw new Error('link_to'); return d; }
/* что даёт платформа: досчитать после ответа и кэш, который переживает перезапуск. То же место, откуда их берёт пакет @vercel/functions; нет его — обходимся */
const platform = () => { try { const g = globalThis[Symbol.for('@vercel/request-context')]; return (g && g.get && g.get()) || {}; } catch (e) { return {}; } };
const limit = (p, ms) => Promise.race([p, sleep(ms).then(() => { throw new Error('late'); })]), prod = () => process.env.VERCEL_ENV === 'production';
const copyUrl = code => SITE + '/api/r?copy=1&c=' + encodeURIComponent(code);

/* срок ссылки мог выйти, пока ответ лежал в копии */
const due = d => d.s === 'ok' && d.x && Date.now() >= d.x ? (d.a ? { s: 'ok', u: d.a, l: d.l } : { s: 'end', name: d.name, logo: d.logo }) : d;
/* у всех копий один вид: { d: ответ, at: когда спросили базу } */
const copy = (x, from) => { if (!x || !good(x.d) || !(x.at > 0)) throw new Error('empty'); return { d: x.d, at: x.at, from }; };
const bucket = code => 'r:all:' + crypto.createHash('md5').update(code).digest()[0] % 32;

/* самая новая копия из всех, где она есть. Пока база молчит, остальные места смотрим один раз: найденное дальше берём из памяти */
async function spare(code, cache) {
  const tries = [], m = memory.get(code); if (m && Date.now() - m.near < T.DOWN) return copy(m, 'mem'); if (m) tries.push(copy(m, 'mem'));
  if (cache && cache.get) { const get = k => limit(Promise.resolve().then(() => cache.get(k)), T.SPARE); tries.push(get('r:c:' + code).then(x => copy(x, 'cache')), get(bucket(code)).then(x => copy({ d: x.c[code], at: x.at }, 'cache'))); }
  if (prod()) tries.push(call(copyUrl(code), T.SPARE).then(x => copy(x, 'cdn')));
  const all = (await Promise.allSettled(tries)).filter(x => x.status === 'fulfilled').map(x => x.value).sort((a, b) => b.at - a.at), best = all[0]; if (!best) return null;
  const now = memory.get(code); if (!now || now.at <= best.at) memory.set(code, { d: best.d, at: best.at, warm: now && now.at === best.at ? now.warm : 0, near: Date.now() }); return best;
}
/* спросить базу и запомнить: в памяти — сразу, в долгих копиях — не чаще раза в пять минут или когда ответ изменился.
   Один код спрашиваем один раз, сколько бы человек ни пришло в эту секунду. kept — когда улеглись и долгие копии */
function learn(code, cache) {
  const f = flying.get(code); if (f) return f;
  const at = Date.now(), ask = lookup(code, T.LAST).then(d => {
    run.down = 0; const m = memory.get(code); if (d.s === 'none' || (m && m.at > at)) return d;
    const same = m && JSON.stringify(m.d) === JSON.stringify(d), still = same && at - m.warm < T.WARM; if (memory.size > 2000 && !m) memory.clear();
    memory.set(code, { d, at, warm: still ? m.warm : at }); if (!still) job.long = Promise.allSettled([cache && cache.set ? limit(Promise.resolve().then(() => cache.set('r:c:' + code, { d, at }, { ttl: 30 * 86400, tags: ['r'] })), T.HIT) : 0, prod() ? call(copyUrl(code), T.HIT) : 0]); return d;
  }, e => { run.down = Date.now() + T.DOWN; throw e; }).finally(() => flying.delete(code));
  const job = { ask }; job.kept = ask.then(() => job.long, () => 0); flying.set(code, job); return job;
}
/* куда ведёт код → [ответ, откуда]; later — что доделать после ответа человеку */
async function find(code, cache, later) {
  const m = memory.get(code); if (m && Date.now() - m.at < T.FRESH) return [m.d, 'mem'];
  const job = learn(code, cache), end = job.ask.then(d => ({ d }), e => ({ e })); later.push(job.kept);
  const down = Date.now() < run.down; let r = await Promise.race([end, sleep(down ? 5 : T.FAST)]); if (r && r.d) return [r.d, 'db'];
  const c = await spare(code, cache); let from = c ? 'spare-' + c.from : 'none';
  if (!(c && (r || down || Date.now() - c.at < T.OLD))) { r = r || await end; if (r.e && !c) { const j = learn(code, cache); later.push(j.kept); r = await j.ask.then(d => ({ d }), e => ({ e })); } if (r.d) return [r.d, 'db']; }
  console.error('r: база не ответила', code, from, r && r.e ? String(r.e.message || r.e).slice(0, 120) : down ? 'молчит' : 'дольше ' + T.FAST + ' мс');
  return [c ? c.d : { s: 'err' }, from];
}

/* ─── служба счёта ─── */
const HITS = BASE + '/functions/v1/links-hit', hits = (token, body, ms) => call(HITS, ms, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-oidc': token }, body: JSON.stringify(body) });
const say = (t, code) => { const now = Date.now(); if (now - run.said > 60e3) { run.said = now; console.error('r: переходы не считаются — ' + t, code || ''); } };      // одна понятная строка в минуту, а не на каждый переход
async function count(code, hit, token, at, cache) {
  if (!token) { say('нет пропуска Vercel (x-vercel-oidc-token). Включить: Vercel → triada → Settings → Security → Secure Backend Access with OIDC Federation', code); await wait(code, hit, at, cache); return null; }
  for (let i = 0; ; i++) try { const r = await hits(token, { code, hit }, T.HIT); await flush(token, cache); return r; }
  catch (e) {
    const no = e && (e.status === 401 || e.status === 403); if (no) say('links-hit не принял пропуск Vercel, причина в её журнале', code);
    if (no || i >= T.PAUSES.length) { if (!no) console.error('r: переход не посчитан, дошлём позже', code, String(e && e.message || e).slice(0, 120)); await wait(code, hit, at, cache); return null; } await sleep(T.PAUSES[i]);
  }
}
/* ─── досылка ─── Без сложностей: список в памяти этой копии функции и его же снимок в Runtime Cache, на случай если копию остановят. Дважды дошедшее база запишет один раз:
   та же метка, то же место, тот же час */
/* полка — своя: на чужую с недосланным не пишем, иначе затрём его. Провал лежит рядом с полкой */
const gapKey = k => k.replace('r:late:', 'r:gap:'), peek = (cache, k) => limit(Promise.resolve().then(() => cache.get(k)), T.SPARE).catch(() => null);
async function claim(cache) { if (late.mine || !cache || !cache.get) return; late.mine = true; for (let i = 0; i < 6; i++) { const l = await peek(cache, late.slot); if (!Array.isArray(l) || !l.length) return; late.slot = 'r:late:' + crypto.randomInt(LATE.SLOTS); } }
const lost = (a, b, n) => { const g = late.gap; late.gap = g ? { a: Math.min(g.a, a), b: Math.max(g.b, b), n: g.n + n } : { a, b, n }; };
const shelf = (cache, k, v) => cache && cache.set ? limit(Promise.resolve().then(() => cache.set(k, v, { ttl: 86400, tags: ['r'] })), T.HIT).catch(() => 0) : 0;
async function wait(code, hit, at, cache) {
  const h = Object.assign({}, hit, { at, ip: 'h' + crypto.createHash('sha256').update((process.env.VERCEL_DEPLOYMENT_ID || '') + hit.ip).digest('hex').slice(0, 24) }); delete h.ua; late.list.push({ code, hit: h });
  await claim(cache); let g = 0; while (late.list.length > LATE.MAX) { const x = late.list.shift(); lost(x.hit.at, x.hit.at, 1); g = 1; } await Promise.all([shelf(cache, late.slot, late.list), g && shelf(cache, gapKey(late.slot), late.gap)]);
}
/* отдать недосланное; служба снова не ответила — остаток ждёт дальше */
async function push(token, list, most = LATE.PACK) {
  for (let n = 0; list.length && n < most; n++) {
    const x = list[0]; if (Date.now() - x.hit.at > LATE.KEEP) { list.shift(); lost(x.hit.at, x.hit.at, 1); continue; }
    try { await hits(token, x, T.HIT); } catch (e) { if (e && e.status === 400) lost(x.hit.at, x.hit.at, 1); else return false; } list.shift();
  } return true;
}
async function flush(token, cache) {
  if (late.busy || !token || (!late.list.length && !late.gap)) return; late.busy = true;
  try { const had = late.list.length; if (await push(token, late.list) && late.gap) { const g = late.gap; await hits(token, { gap: g }, T.HIT); if (late.gap === g) late.gap = null; await shelf(cache, gapKey(late.slot), null); } if (had) await shelf(cache, late.slot, late.list); } catch (e) { /* провал запомнен, скажем в следующий раз */ } finally { late.busy = false; }
}
/* чужие снимки: копия функции остановилась и дослать не успела */
async function gather(token, cache) {
  const keys = Array.from({ length: LATE.SLOTS }, (_, i) => 'r:late:' + i).filter(k => k !== late.slot), all = await Promise.all(keys.map(async k => [k, await peek(cache, k), await peek(cache, gapKey(k))]));
  for (const [k, l, g] of all) {
    if (Array.isArray(l) && l.length) { const ok = await push(token, l, LATE.PICK); await shelf(cache, k, l); if (!ok) return; }
    if (g && g.a) { try { await hits(token, { gap: g }, T.HIT); } catch (e) { return; } await shelf(cache, gapKey(k), null); }
  }
  await flush(token, cache);
}
/* запасные копии всех ссылок разом, 32 записи. Не чаще раза в EACH; новая версия сайта — сразу. Звать может кто угодно: наружу ничего не отдаёт, лишний раз не работает */
async function warm(token, cache) {
  if (!token || !cache || !cache.set || !cache.get) return false; const at = Date.now(), dep = process.env.VERCEL_DEPLOYMENT_ID || '', stamp = x => cache.set('r:warm', { at: x, dep }, { ttl: 86400, tags: ['r'] });
  try {
    const was = await limit(Promise.resolve(cache.get('r:warm')), T.SPARE); if (was && was.dep === dep && at - was.at < T.EACH) return false; await limit(Promise.resolve(stamp(at)), T.HIT);
    const all = (await hits(token, { copies: true }, 9000)).copies, b = {}; for (const k of Object.keys(all)) if (good(all[k])) { const n = bucket(k); (b[n] = b[n] || {})[k] = all[k]; }
    const r = await Promise.allSettled(Object.keys(b).map(n => limit(Promise.resolve(cache.set(n, { at, c: b[n] }, { ttl: 30 * 86400, tags: ['r'] })), 5000))); if (r.some(x => x.status === 'rejected')) throw new Error('cache'); await gather(token, cache); return true;
  } catch (e) { console.error('r: запасные копии не обновились', String(e && e.message || e).slice(0, 120)); await Promise.resolve().then(() => stamp(0)).catch(() => 0); return false; }
}
/* метка браузера: пришёл с ней — ck, и продлеваем; выдали новую — nc */
function mark(h, res) {
  const m = /(?:^|;\s*)dr=([A-Za-z0-9_-]{22})(?:;|$)/.exec(head(h, 'cookie')), v = m ? m[1] : crypto.randomBytes(16).toString('base64url');
  res.setHeader('Set-Cookie', 'dr=' + v + '; Max-Age=34560000; Path=/r; HttpOnly; Secure; SameSite=Lax'); return m ? { ck: v } : { nc: v };
}

module.exports = async (req, res) => {
  const h = req.headers || {}, q = req.query || {}, own = !q.p, lg = lang(h), code = String(q.c || '').toLowerCase(), ctx = platform(), cache = ctx.cache, token = head(h, 'x-vercel-oidc-token') || String(ctx.headers && ctx.headers['x-vercel-oidc-token'] || ''), t0 = Date.now(), valid = /^[a-z0-9][a-z0-9.-]{0,47}$/.test(code);
  const later = []; let from = '';
  const send = (status, type, body) => { res.statusCode = status; if (type) res.setHeader('Content-Type', type); if (from) { res.setHeader('X-R', from); res.setHeader('Server-Timing', 'find;dur=' + (Date.now() - t0)); } res.end(req.method === 'HEAD' ? undefined : body); };
  const html = (kind, d, to) => { if (kind === 'err') res.setHeader('Retry-After', '10'); send(to ? 200 : STATUS[kind], 'text/html; charset=utf-8', page(kind, d, lg, to)); };
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('X-Content-Type-Options', 'nosniff');

  if (own && q.warm) { const w = warm(token, cache); if (ctx.waitUntil) ctx.waitUntil(w); else await w; return send(202, 'application/json', '{"ok":true}'); }
  if (own && q.copy) {                                                           // запасная копия для CDN: ответ базы и время. Ошибку не храним — тогда CDN отдаёт прежнюю
    if (!valid) return send(400, 'application/json', '{}');
    try { const at = Date.now(), d = await lookup(code, T.LAST); if (d.s !== 'none') res.setHeader('Vercel-CDN-Cache-Control', 'public, max-age=60, stale-while-revalidate=2592000, stale-if-error=2592000'); return send(200, 'application/json', JSON.stringify({ d, at })); } catch (e) { return send(503, 'application/json', '{}'); }
  }
  if (!valid) return html('none', null);

  const f = await find(code, cache, later), d = due(f[0]); from = f[1];
  const to = d.s === 'ok' ? safe(d.u) : '';
  const hit = to ? who(h, req.method) : null; if (hit && hit.ip) Object.assign(hit, mark(h, res), { fp: crypto.createHash('sha256').update((process.env.VERCEL_DEPLOYMENT_ID || '') + '|' + hit.ip + '|' + hit.ua).digest('hex').slice(0, 24) });
  if (d.s === 'ok' && !to) { console.error('r: негодный адрес', code); html('none', null); }
  else if (to && /^https?:/i.test(to)) { res.setHeader('Location', label(to, d.l)); send(302); }
  else if (to) html('', null, to);                                              // телефон, Telegram, почта: на такой адрес браузер заголовком не переведёт
  else html(d.s, d);
  /* человек уже ушёл по адресу — теперь считаем */
  if (hit && hit.ip) later.push(count(code, hit, token, t0, cache));
  if (!run.warm) { run.warm = true; later.push(warm(token, cache)); }
  const rest = Promise.allSettled(later); if (ctx.waitUntil) ctx.waitUntil(rest); else await rest;
};
Object.assign(module.exports, { late, who, safe, plain, label, refHost, person, page, memory, flying, run, T });
