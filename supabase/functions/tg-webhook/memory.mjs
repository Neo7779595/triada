// Память бота: история переписки (bot_messages) и портрет пользователя (bot_user_memory).
//
// Память принадлежит профилю, а не аккаунту Telegram. Telegram переходит от профиля к профилю —
// перепривязка в кабинете, смена сотрудника, — и раньше бот подставлял новому профилю переписку и портрет
// прежнего: на «какие у меня задачи» владелец получал задачи директора, чей это был Telegram (2026-12-13).
// Теперь в ответ идёт только то, что сказано от лица текущего профиля. Старые сообщения не удаляются:
// они остаются за своим профилем. Сообщения без профиля (клиентский бот, tg-client) сюда не попадают.
//
// Портрет — одна строка на Telegram (bot_user_memory, ключ tg_id). Если она записана для другого профиля,
// для текущего её нет, а первое же его сообщение начинает портрет заново. Сброс необратим: вернут Telegram
// прежнему профилю — его история вернётся, а портрет и сводка начнутся с нуля. Портрет, посчитанный в фоне
// (updateMemory), записывается только в строку своего профиля: если Telegram за это время перепривязали,
// чужую строку он не перезапишет. Счётчик сообщений приблизительный: читается и пишется отдельными запросами.
//
// Чистый модуль без Deno: клиент Supabase передаётся снаружи, его подменяет tests/probe_botmem.js.

const EMPTY = () => ({ profile: {}, summary: null, msg_count: 0 });

export function botMemory(sb) {
  async function fetchHistory(tgId, profileId, limit = 20) {
    if (!profileId) return [];
    const { data } = await sb.from("bot_messages")
      .select("role,content,meta,created_at")
      .eq("tg_id", String(tgId))
      .eq("profile_id", String(profileId))
      .order("created_at", { ascending: false })
      .limit(limit);
    return (data || []).reverse().map((r) => ({ role: r.role, content: r.content, meta: r.meta || null }));
  }

  async function memoryRow(tgId) {
    const { data } = await sb.from("bot_user_memory")
      .select("profile_id,profile,summary,msg_count,last_update")
      .eq("tg_id", String(tgId))
      .maybeSingle();
    return data || null;
  }

  async function fetchMemory(tgId, profileId) {
    if (!profileId) return EMPTY();
    const row = await memoryRow(tgId);
    if (!row || String(row.profile_id || "") !== String(profileId)) return EMPTY();
    return { profile: row.profile || {}, summary: row.summary ?? null, msg_count: row.msg_count || 0, last_update: row.last_update };
  }

  async function saveMessage(tgId, profileId, role, content, meta = null) {
    try {
      await sb.from("bot_messages").insert({ tg_id: String(tgId), profile_id: profileId, role, content, meta });
      if (role !== "user" || !profileId) return;
      const row = await memoryRow(tgId);
      const same = !!row && String(row.profile_id || "") === String(profileId);
      const upd = { tg_id: String(tgId), profile_id: profileId, msg_count: (same ? (row.msg_count || 0) : 0) + 1, last_update: new Date().toISOString() };
      /* портрет и сводка прежнего профиля новому не достаются */
      if (!same) { upd.profile = {}; upd.summary = null; }
      await sb.from("bot_user_memory").upsert(upd, { onConflict: "tg_id" });
    } catch (_) { /* история — помощь ответу, а не его условие */ }
  }

  /* Портрет и сводка — только в строку того же профиля (update с условием, а не upsert по tg_id). */
  async function saveProfile(tgId, profileId, profile, summary) {
    if (!profileId) return;
    await sb.from("bot_user_memory")
      .update({ profile, summary, last_update: new Date().toISOString() })
      .eq("tg_id", String(tgId))
      .eq("profile_id", String(profileId));
  }

  return { fetchHistory, fetchMemory, saveMessage, saveProfile };
}
