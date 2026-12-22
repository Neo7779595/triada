-- Трудозатраты задач проектов: один отрезок работы — не длиннее 16 часов (то же правило, что у дел агентства,
-- 20261214150000_planner_ops_time: «забытый на выходные таймер не даёт 60 ч»).
--
-- Было: у задачи проекта таймер запускается сам, когда задачу переносят в «В работе», и останавливается, когда
-- уносят. Всё время в статусе — ночи, выходные, недели — ложилось в time_spent и в журнал time_logs как работа.
-- На 22.12.2026 у 22 задач было 1 834 ч «работы», из них 1 813 ч — у 13 задач с отрезками длиннее 16 ч; с правилом
-- 16 ч по журналу — 339 ч. Эти часы читают «Циклы» (трудозатраты), «Финансы» (часы проекта, выручка и прибыль на час),
-- KPI «Время задачи», команда и карточка проекта.
-- Стало (кабинет — с этого же выпуска, здесь — прошлые данные):
--   * отрезок журнала работы задачи проекта длиннее 16 ч урезается до 16 ч;
--   * накопленное time_spent задачи пересчитывается по журналу — только вниз (где журнал неполный, больше не станет);
--   * прежние значения — в _bak_task_time_20261222 (kind 'log' / 'task', id, val): вернуть можно одним запросом.
-- Дела агентства (project_id пусто) не трогаем: их время уже считает база по этому правилу.
-- Повторный запуск безопасен: второй раз урезать и пересчитывать нечего, резерв не перезаписывается.

create table if not exists public._bak_task_time_20261222 (kind text not null, id uuid not null, val integer, primary key (kind, id));
alter table public._bak_task_time_20261222 enable row level security;   -- политик нет: читает только сервис
revoke all on public._bak_task_time_20261222 from anon, authenticated;

insert into public._bak_task_time_20261222 (kind, id, val)
  select 'log', l.id, l.seconds from public.time_logs l
   where l.kind = 'work' and l.project_id is not null and l.seconds > 57600
  on conflict do nothing;

insert into public._bak_task_time_20261222 (kind, id, val)
  select 'task', t.id, t.time_spent from public.project_tasks t
    join (select task_id, sum(least(seconds, 57600)) s from public.time_logs
           where kind = 'work' and project_id is not null and task_id is not null group by task_id) l on l.task_id = t.id
   where t.project_id is not null and coalesce(t.time_spent, 0) > l.s
  on conflict do nothing;

update public.time_logs set seconds = 57600
 where kind = 'work' and project_id is not null and seconds > 57600;

update public.project_tasks t set time_spent = l.s
  from (select task_id, sum(seconds) s from public.time_logs
         where kind = 'work' and project_id is not null and task_id is not null group by task_id) l
 where l.task_id = t.id and t.project_id is not null and coalesce(t.time_spent, 0) > l.s;
