-- Откат 20261214130000_planner_ops_recur: повтор у дел агентства. Следующие разы, уже созданные, остаются обычными делами.
begin;
drop trigger if exists project_tasks_recur on public.project_tasks;
drop function if exists public.project_tasks_recur();
alter table public.project_tasks drop constraint if exists project_tasks_recur_ok;
alter table public.project_tasks drop column if exists recur_auto, drop column if exists recur_next, drop column if exists recur;
commit;
