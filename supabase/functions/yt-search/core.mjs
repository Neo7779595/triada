// yt-search · чистая часть: разбор запроса и ответов YouTube. Без сети и базы — её гоняет tests/probe_ytsearch.js.

/* новых поисков в день: на человека, на агентство, на всю платформу (у Google их 100). Повтор того же запроса бесплатный */
export const LIMITS = { user: 25, agency: 60, all: 95 };
export const KEEP_DAYS = 7;

/* запрос из кабинета. Ключ памяти — без регистра и лишних пробелов: «Reels» и «reels » — один запрос */
export function ask(b) {
  const q = String(b?.q ?? "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 120);
  const kind = b?.kind === "shorts" ? "shorts" : "video";
  const page = /^[\w-]{1,120}$/.test(String(b?.page ?? "")) ? String(b.page) : "";
  const lang = ["ru", "uz", "en"].includes(b?.lang) ? b.lang : "ru";
  const base = [kind, lang, q.toLowerCase()].join("|");
  return q.length < 2 ? null : { q, kind, page, lang, base, key: page + "|" + base };
}

/* у YouTube нет признака «Shorts»: берём короткие ролики и просим слово в запросе, а длиннее трёх минут отсеиваем ниже */
export function searchUrl(a, key) {
  const p = new URLSearchParams({ part: "snippet", type: "video", maxResults: "24", safeSearch: "moderate", videoEmbeddable: "true",
    relevanceLanguage: a.lang, q: a.kind === "shorts" ? a.q + " #shorts" : a.q, key });
  if (a.kind === "shorts") p.set("videoDuration", "short");
  if (a.page) p.set("pageToken", a.page);
  return "https://www.googleapis.com/youtube/v3/search?" + p;
}
export function detailUrl(ids, key) {
  return "https://www.googleapis.com/youtube/v3/videos?" + new URLSearchParams({ part: "contentDetails,statistics,status", id: ids.join(","), maxResults: "50", key });
}
export function secs(iso) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(iso || ""));
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
}
/* поиск отдаёт названия с &amp; и &#39; — раскрываем; в разметку их кладёт кабинет, сам экранируя */
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export const plain = (s) => String(s ?? "").replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, h, n) =>
  d || h ? String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(h, 16))) : Object.hasOwn(ENT, n.toLowerCase()) ? ENT[n.toLowerCase()] : m);

export function pack(a, found, details) {
  const D = new Map((details?.items || []).map((x) => [x.id, x]));
  const items = (found?.items || []).map((x) => {
    const id = x?.id?.videoId, d = D.get(id), s = x?.snippet || {};
    if (!/^[\w-]{11}$/.test(id || "") || (d && d.status && d.status.embeddable === false)) return null;
    const live = s.liveBroadcastContent && s.liveBroadcastContent !== "none";
    return { id, t: plain(s.title).slice(0, 200), ch: plain(s.channelTitle).slice(0, 100), at: s.publishedAt || "", d: live ? 0 : secs(d?.contentDetails?.duration), v: Number(d?.statistics?.viewCount) || 0, live: live ? 1 : 0 };
  }).filter((x) => x && (a.kind !== "shorts" || !details || (x.d > 0 && x.d <= 180)));
  return { items, next: /^[\w-]{1,120}$/.test(found?.nextPageToken || "") ? found.nextPageToken : "" };
}

/* поиск возвращаем человеку, только когда Google точно ничего не списал: предел вышел или ключ не принят */
export const refund = (w) => w === "quota" || w === "key";
/* отказ YouTube понятным словом: кончился дневной предел, ключ не подошёл, прочее */
export function why(status, body) {
  const r = String(body?.error?.errors?.[0]?.reason || body?.error?.details?.find?.((x) => x?.reason)?.reason || "");
  if (/quota|rateLimit/i.test(r)) return "quota";
  if (status === 400 && /key/i.test(r + (body?.error?.message || "")) || status === 403 || status === 401) return "key";
  return "down";
}
