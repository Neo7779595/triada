/* Пропуск Vercel: наш ли это сайт просит посчитать переход. Общего секрета нет — ни копировать, ни терять нечего.
   Vercel сам кладёт функции сайта в каждый запрос подписанный токен OIDC (заголовок x-vercel-oidc-token, живёт два часа). Подпись сверяем
   с открытыми ключами Vercel, затем — кому и для чего он выдан: команда, проект triada, среда. https://vercel.com/docs/oidc/reference */
export const TEAM = 'detroydprojects', PROJECT = 'triada';
/* в настройках проекта два вида выпуска, команда (обычный) и общий: принимаем оба, команда и проект всё равно сверяются ниже */
export const ISSUERS = ['https://oidc.vercel.com/' + TEAM, 'https://oidc.vercel.com'];
const KEEP = 3600e3, AGAIN = 60e3, SLACK = 60;
const raw = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
const part = s => JSON.parse(new TextDecoder().decode(raw(s)));

/* get(адрес) → тело JSON или ошибка; now — часы, для проверок */
export function gate({ get, now = Date.now }) {
  const keys = new Map(), seen = new Map();                                      // открытые ключи по выпускающему; уже проверенные токены
  async function jwk(iss, kid) {
    let k = keys.get(iss); const t = now(), has = k && k.set[kid], old = !k || t - k.at > KEEP;
    if (has && !old) return has;
    if (!k || t - k.asked > AGAIN) {                                               // час прошёл или ключ незнаком — спросить заново, но не чаще раза в минуту
      if (k) k.asked = t;
      try {
        const j = await get(iss + '/.well-known/jwks'), set = {};
        for (const x of j.keys || []) if (x.kty === 'RSA' && x.kid) set[x.kid] = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: x.n, e: x.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
        k = { at: t, asked: t, set }; keys.set(iss, k);
      } catch (e) { if (!has) throw Object.assign(new Error('jwks'), { retry: true }); }      // ключи Vercel не ответили — прежние ещё годятся
    }
    return k && k.set[kid];
  }
  /* → { env } или { no: причина, retry? } */
  return async function check(token) {
    const t = now(); if (!token || token.length > 8000) return { no: 'token' };
    const s = seen.get(token); if (s) { if (s.exp * 1000 > t) return { env: s.env }; seen.delete(token); }
    try {
      const [h, p, sig, more] = token.split('.'); if (!sig || more !== undefined) return { no: 'token' };
      const head = part(h), c = part(p), aud = Array.isArray(c.aud) ? c.aud : [c.aud];
      if (head.alg !== 'RS256' || !head.kid) return { no: 'alg' };
      if (!ISSUERS.includes(c.iss)) return { no: 'issuer' };
      if (aud.length !== 1 || aud[0] !== 'https://vercel.com/' + TEAM) return { no: 'audience' };
      if (c.owner !== TEAM || c.project !== PROJECT || c.sub !== 'owner:' + TEAM + ':project:' + PROJECT + ':environment:' + c.environment) return { no: 'project' };
      if (!(c.exp * 1000 > t - SLACK * 1000)) return { no: 'expired' };
      if (c.nbf && c.nbf * 1000 > t + SLACK * 1000) return { no: 'early' };
      const key = await jwk(c.iss, String(head.kid)); if (!key) return { no: 'key' };
      if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, raw(sig), new TextEncoder().encode(h + '.' + p))) return { no: 'signature' };
      if (seen.size > 200) seen.clear(); seen.set(token, { exp: c.exp, env: c.environment });
      return { env: c.environment };
    } catch (e) { return e && e.retry ? { no: 'jwks', retry: true } : { no: 'token' }; }
  };
}

/* Весь ответ функции. rpc(имя, данные) → { ok, data }. Копии ссылок читать можно и проверочной версии сайта, считать — только настоящей */
export async function answer({ method, token, body, check, rpc }) {
  if (method !== 'POST') return [405, { error: 'POST only' }];
  const who = await check(token); if (who.no) return [who.retry ? 503 : 401, { error: who.no }];
  if (who.env !== 'production' && who.env !== 'preview') return [403, { error: 'environment' }];
  if (body && body.copies === true) { const r = await rpc('link_copies', {}); return r.ok && r.data ? [200, { copies: r.data }] : [503, { error: 'base' }]; }
  if (body && body.gap) { const g = body.gap; if (who.env === 'preview') return [200, { ok: false }]; const r = await rpc('link_gap', { p_a: Math.round(+g.a) || 0, p_b: Math.round(+g.b) || 0, p_n: Math.round(+g.n) || 0 }); return r.ok ? [200, { ok: true }] : [503, { error: 'base' }]; }
  if (!body || typeof body.code !== 'string' || !body.hit || typeof body.hit !== 'object') return [400, { error: 'bad request' }];
  if (who.env === 'preview') return [200, { counted: false, why: 'preview' }];
  const r = await rpc('link_hit', { p_code: body.code, p_hit: body.hit }); return r.ok ? [200, { counted: r.data === true }] : [503, { error: 'base' }];
}
