// tg-cron · напоминание о сроке задачи — только тому, кто видит её в кабинете (миграция 20261214190000_planner_ops_bot).
// Ответственным задачи проекта можно поставить и того, кто проект не видит (вне команды при «только свои проекты»,
// без права смотреть проекты, сроки и финансы): название задачи и проекта ему в Telegram не уходят.
// Правило считает база (tg_seen_task_ids); здесь — один вызов на ответственного, пачками до 5000 задач.
// Чистая функция с подменяемым sb — её гоняет tests/probe_botseen.js.

import { pool } from "../_shared/many.mjs";
export const SEEN_CHUNK = 5000;

/* tasks: [{id, assignee_id}] → Set «ответственный:задача», которые можно напоминать; ошибка базы — без напоминаний этому человеку */
export async function seenPairs(sb, tasks) {
  const by = new Map();
  for (const t of Array.isArray(tasks) ? tasks : []) {
    if (!t || !t.id || !t.assignee_id) continue;
    const k = String(t.assignee_id);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(String(t.id));
  }
  const ok = new Set();
  await pool([...by], 6, async ([uid, ids]) => {
    for (let i = 0; i < ids.length; i += SEEN_CHUNK) {
      const { data, error } = await sb.rpc("tg_seen_task_ids", { p_user: uid, p_ids: ids.slice(i, i + SEEN_CHUNK) });
      if (error) { console.error("tg_seen_task_ids", error.message); continue; }
      for (const id of Array.isArray(data) ? data : []) ok.add(uid + ":" + String(id));
    }
  });
  return ok;
}
