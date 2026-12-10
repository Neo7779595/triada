-- Откат 20261211010000_planner_recur.sql — только вручную: правила повтора пропадут, созданные копии останутся.
begin;
set local lock_timeout = '3s';
drop trigger if exists planner_tasks_recur on public.planner_tasks;
drop function if exists public.planner_tasks_recur();
alter table public.planner_tasks drop constraint if exists planner_tasks_recur_ok;
drop function if exists public.planner_recur_next(jsonb, date, date);
drop function if exists public.planner_recur_ok(jsonb);
alter table public.planner_tasks drop column if exists recur_auto;
alter table public.planner_tasks drop column if exists recur_next;
alter table public.planner_tasks drop column if exists recur;
commit;
