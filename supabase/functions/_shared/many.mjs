// Большие агентства: база отдаёт не больше 1000 строк за раз, а длинный список id не помещается в адрес запроса (отказ
// примерно с двухсот). Одно место на все функции бота. Чистые функции — tests/probe_botscale.js.
const PAGE = 1000, IDS = 100;
/* все страницы запроса. make() — новый запрос с устойчивым порядком (order) */
export async function allRows(make) {
  const out = []; for (let i = 0; ; i += PAGE) { const { data, error } = await make().range(i, i + PAGE - 1); if (error) throw new Error(error.message); out.push(...(data || [])); if (!data || data.length < PAGE) return out; }
}
/* работа над списком в n рук; порядок ответов — как у списка. Ошибки ловит fn, если одна не должна мешать остальным */
export async function pool(list, n, fn) {
  const out = new Array(list.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); } })); return out;
}
export const parts = (ids, n = IDS) => { const u = [...new Set((ids || []).filter((x) => x !== null && x !== undefined))], o = []; for (let i = 0; i < u.length; i += n) o.push(u.slice(i, i + n)); return o; };
/* строки по списку id: make(часть) — запрос с .in(…, часть) и order */
export async function byIds(ids, make) { return (await pool(parts(ids), 4, (p) => allRows(() => make(p)))).flat(); }
/* n первых по списку id: make(часть) — запрос с тем же order и limit(n), cmp — тот же порядок */
export async function topIds(ids, make, n, cmp) {
  const r = await pool(parts(ids), 4, async (p) => { const { data, error } = await make(p); if (error) throw new Error(error.message); return data || []; }); return r.length > 1 ? r.flat().sort(cmp).slice(0, n) : r.flat();
}
