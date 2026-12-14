// tg-webhook · часы человека за 7 дней для ответов бота: всего, по проектам и по делам агентства.
// Чистая функция без сети и базы — её гоняет tests/probe_bothours.js (node).
// Отрезок с project_id — работа в проекте; без проекта — дело агентства (Планёрка, миграции 20261214150000–170000).

const h1 = (sec) => Math.round(sec / 3600 * 10) / 10;           // часы с одним знаком

export function hoursSplit(rows) {
  let proj = 0, ag = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    const s = Math.max(0, Number(r && r.seconds) || 0);
    if (r && r.project_id) proj += s; else ag += s;
  }
  /* части округляем, «всего» — их сумма: модель не увидит 0,3 + 0,3 = 0,5 */
  const p = h1(proj), a = h1(ag);
  return { всего: Math.round((p + a) * 10) / 10, проекты: p, агентство: a };
}
