-- Откат 20261211000000_planner_myday.sql — только вручную: планы дня сотрудников пропадут.
begin;
set local lock_timeout = '3s';
drop index if exists public.planner_tasks_my_day;
alter table public.planner_tasks drop constraint if exists planner_tasks_my_day_range;
alter table public.planner_tasks drop constraint if exists planner_tasks_my_day_pos_finite;
alter table public.planner_tasks drop column if exists my_day_pos;
alter table public.planner_tasks drop column if exists my_day;
commit;
