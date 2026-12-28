// tg-webhook · какие задачи человек видит в кабинете (миграция 20261214190000_planner_ops_bot).
// Бот читает задачи ключом службы — мимо RLS. Ответственным задачи проекта можно поставить и того, кто проект
// не видит (вне команды при «только свои проекты», без права смотреть проекты): такие задачи бот не называет.
// Правило считает база (tg_seen_task_ids — тем же правилом, что RLS project_tasks); здесь — только отбор.
// Ошибка базы — null («список сейчас недоступен»), а не пустой список: иначе бот уверенно сказал бы «задач нет».
// Чистая часть (keepSeen) и отбор с подменной базой — в tests/probe_botseen.js.

/* оставить строки, чей id в списке видимых; порядок — прежний */
export function keepSeen(rows, ids) {
  const ok = new Set((Array.isArray(ids) ? ids : []).map(String));
  return (Array.isArray(rows) ? rows : []).filter((r) => r && r.id != null && ok.has(String(r.id)));
}

/* какие из id человек видит; null — база не ответила */
export async function seenIds(sb, profileId, ids) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).filter(Boolean).map(String))];
  if (!profileId || !list.length) return [];
  const out = []; for (let i = 0; i < list.length; i += 5000) {                       // база принимает не больше 5000 за раз
    const { data, error } = await sb.rpc("tg_seen_task_ids", { p_user: profileId, p_ids: list.slice(i, i + 5000) });
    if (error) { console.error("tg_seen_task_ids", error.message); return null; }
    if (Array.isArray(data)) out.push(...data.map(String)); }
  return out;
}

/* отобрать строки; null — база не ответила (показывать нельзя ни их, ни «задач нет») */
export async function seenOnly(sb, profileId, rows) {
  const list = Array.isArray(rows) ? rows : [];
  const ids = await seenIds(sb, profileId, list.map((r) => r && r.id));
  return ids === null ? null : keepSeen(list, ids);
}
