/* probe_botmem — память бота принадлежит профилю, а не аккаунту Telegram.

   Telegram переходит от профиля к профилю (перепривязка в кабинете, смена сотрудника). Раньше история и
   «портрет» бота лежали по tg_id: после перепривязки к владельцу бот подставлял в ответ переписку и портрет
   прежнего профиля, и на «какие у меня задачи» отвечал чужими задачами (2026-12-13). Теперь бот видит только
   то, что было сказано от лица текущего профиля.

   Подменяется только дверь наружу — клиент Supabase (таблицы bot_messages и bot_user_memory в памяти).

   Сцена на бумаге. Telegram 555 был привязан к профилю N (Нур-Ислам): 3 сообщения от N, портрет
   { имя: 'Нур-Ислам' }, сводка «обсуждали монтаж», счётчик 7. Рядом — 2 сообщения без профиля с тем же tg_id
   (страховка: клиентский бот пишет под ключом «c»+чат, но строка без профиля не должна попасть никому)
   и 1 сообщение другого Telegram 777 от профиля O.
   [A] Пока Telegram у N: история N — 3 сообщения по порядку, память — портрет Нур-Ислама, счётчик 7;
       новое сообщение N: счётчик 8, портрет и сводка остаются.
   [B] Telegram перепривязан к O (владелец): истории нет (0), портрета нет, сводки нет, счётчик 0.
   [C] Первое сообщение O: в памяти профиль O, портрет пуст, сводки нет, счётчик 1; история O — 1 сообщение;
       сообщения N никуда не делись (4 у N, всего у tg 555: 4 + 1 + 2 клиентских = 7).
   [D] 25 сообщений O → в историю идут последние 20 по порядку: с 6-го по 25-е.
   [F] Портрет N, досчитанный в фоне уже после перепривязки, в строку O не пишется: у O портрет пуст, профиль — O;
       свой портрет O записывается.
   [E] Профиль не известен — истории и памяти нет. */
const path = require('path');
let pass = 0, fail = 0;
function ok(name, cond, info) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (info !== undefined ? '  → ' + JSON.stringify(info) : '')); }
}

/* Клиент Supabase в памяти: from().select().eq().order().limit() / maybeSingle() / insert() / upsert(). */
function fakeSb(tables) {
  let clock = 100;   /* новые строки — после начальных сцены (T0001…T0006): метки одного формата */
  return {
    from(t) {
      const rows = tables[t] = tables[t] || [];
      const q = { f: [], ord: null, lim: null, upd: null };
      const run = () => {
        let r = rows.filter(x => q.f.every(([k, v]) => String(x[k]) === String(v) && x[k] != null));
        if (q.ord) r = r.slice().sort((a, b) => (a[q.ord.k] < b[q.ord.k] ? -1 : a[q.ord.k] > b[q.ord.k] ? 1 : 0) * (q.ord.asc ? 1 : -1));
        if (q.lim != null) r = r.slice(0, q.lim);
        return r.map(x => JSON.parse(JSON.stringify(x)));
      };
      const b = {
        select() { return b; },
        eq(k, v) { q.f.push([k, v]); return b; },
        order(k, o) { q.ord = { k, asc: !(o && o.ascending === false) }; return b; },
        limit(n) { q.lim = n; return b; },
        maybeSingle() { const r = run(); return Promise.resolve({ data: r[0] || null, error: null }); },
        then(res, rej) {
          if (q.upd) { rows.forEach(x => { if (q.f.every(([k, v]) => x[k] != null && String(x[k]) === String(v))) Object.assign(x, q.upd); }); return Promise.resolve({ data: null, error: null }).then(res, rej); }
          return Promise.resolve({ data: run(), error: null }).then(res, rej);
        },
        update(vals) { q.upd = vals; return b; },
        insert(row) { clock++; rows.push(Object.assign({ created_at: 'T' + String(clock).padStart(4, '0') }, row)); return Promise.resolve({ error: null }); },
        upsert(row, o) {
          const k = (o && o.onConflict) || 'id', i = rows.findIndex(x => String(x[k]) === String(row[k]));
          if (i < 0) rows.push(Object.assign({}, row)); else rows[i] = Object.assign({}, rows[i], row);
          return Promise.resolve({ error: null });
        },
      };
      return b;
    },
  };
}

(async () => {
  const dir = path.join(__dirname, '../supabase/functions/tg-webhook/');
  let MM;
  try { MM = await import(path.join(dir, 'memory.mjs')); }
  catch (e) { ok('модуль памяти бота memory.mjs есть', false, String(e && e.message)); console.log(`\n${pass} ok · ${fail} fail`); process.exit(1); }

  const N = 'prof-nur', O = 'prof-own', TG = '555';
  const tables = {
    bot_messages: [
      { tg_id: TG, profile_id: N, role: 'user', content: 'какие у меня задачи', meta: null, created_at: 'T0001' },
      { tg_id: TG, profile_id: N, role: 'assistant', content: 'Монтаж ролика до пятницы', meta: null, created_at: 'T0002' },
      { tg_id: TG, profile_id: N, role: 'user', content: 'спасибо', meta: null, created_at: 'T0003' },
      { tg_id: TG, profile_id: null, role: 'user', content: 'клиентский бот', meta: { contour: 'client' }, created_at: 'T0004' },
      { tg_id: TG, profile_id: null, role: 'assistant', content: 'клиентский ответ', meta: { contour: 'client' }, created_at: 'T0005' },
      { tg_id: '777', profile_id: O, role: 'user', content: 'другой Telegram', meta: null, created_at: 'T0006' },
    ],
    bot_user_memory: [{ tg_id: TG, profile_id: N, profile: { имя: 'Нур-Ислам' }, summary: 'обсуждали монтаж', msg_count: 7 }],
  };
  const M = MM.botMemory(fakeSb(tables));

  console.log('[A] пока Telegram у Нур-Ислама');
  const hN = await M.fetchHistory(TG, N, 20);
  ok('[A] история Нур-Ислама — 3 его сообщения по порядку', hN.length === 3 && hN.map(h => h.content).join('|') === 'какие у меня задачи|Монтаж ролика до пятницы|спасибо', hN);
  const mN = await M.fetchMemory(TG, N);
  ok('[A] память — портрет Нур-Ислама, сводка, счётчик 7', mN.profile && mN.profile.имя === 'Нур-Ислам' && mN.summary === 'обсуждали монтаж' && mN.msg_count === 7, mN);
  await M.saveMessage(TG, N, 'user', 'а что завтра?');
  const mN2 = await M.fetchMemory(TG, N);
  ok('[A] новое сообщение Нур-Ислама: счётчик 8, портрет и сводка на месте', mN2.msg_count === 8 && mN2.profile.имя === 'Нур-Ислам' && mN2.summary === 'обсуждали монтаж', mN2);

  console.log('[B] Telegram перепривязан к владельцу');
  const hO = await M.fetchHistory(TG, O, 20);
  ok('[B] после перепривязки бот не видит переписку прежнего профиля: истории 0', hO.length === 0, hO.map(h => h.content));
  const mO = await M.fetchMemory(TG, O);
  ok('[B] и портрета прежнего профиля: портрет пуст, сводки нет, счётчик 0',
    mO && JSON.stringify(mO.profile || {}) === '{}' && mO.summary == null && (mO.msg_count || 0) === 0, mO);

  console.log('[C] первое сообщение владельца');
  await M.saveMessage(TG, O, 'user', 'какие у меня задачи');
  const row = tables.bot_user_memory.filter(r => r.tg_id === TG)[0] || {};
  ok('[C] в памяти — профиль владельца, портрет пуст, сводки нет, счётчик 1',
    row.profile_id === O && JSON.stringify(row.profile || {}) === '{}' && row.summary == null && row.msg_count === 1, row);
  const hO2 = await M.fetchHistory(TG, O, 20);
  ok('[C] история владельца — только его 1 сообщение', hO2.length === 1 && hO2[0].content === 'какие у меня задачи', hO2.map(h => h.content));
  ok('[C] сообщения Нур-Ислама не удалены: у него 4, всего у Telegram 7',
    tables.bot_messages.filter(r => r.profile_id === N).length === 4 && tables.bot_messages.filter(r => r.tg_id === TG).length === 7);

  console.log('[D] длинная переписка');
  for (let i = 2; i <= 25; i++) await M.saveMessage(TG, O, i % 2 ? 'user' : 'assistant', 'm' + i);
  const h20 = await M.fetchHistory(TG, O, 20);
  ok('[D] 25 сообщений → последние 20 по порядку: с 6-го по 25-е',
    h20.length === 20 && h20[0].content === 'm6' && h20[19].content === 'm25', h20.map(h => h.content));

  console.log('[F] портрет из фона после перепривязки');
  await M.saveProfile(TG, N, { имя: 'Нур-Ислам' }, 'сводка Нур-Ислама');
  const rF = tables.bot_user_memory.filter(r => r.tg_id === TG)[0] || {};
  ok('[F] портрет прежнего профиля, досчитанный после перепривязки, к новому не возвращается',
    rF.profile_id === O && JSON.stringify(rF.profile || {}) === '{}' && rF.summary == null, rF);
  await M.saveProfile(TG, O, { имя: 'Владелец' }, 'сводка владельца');
  const mF = await M.fetchMemory(TG, O);
  ok('[F] свой портрет владельца записывается', mF.profile.имя === 'Владелец' && mF.summary === 'сводка владельца', mF);

  console.log('[E] профиль не известен');
  ok('[E] без профиля истории и памяти нет',
    (await M.fetchHistory(TG, null, 20)).length === 0 && JSON.stringify((await M.fetchMemory(TG, null)).profile || {}) === '{}');

  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
