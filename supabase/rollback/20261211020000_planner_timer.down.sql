-- Откат 20261211020000_planner_timer.sql — только вручную: учёт времени сотрудников пропадёт.
begin;
set local lock_timeout = '3s';
drop trigger if exists planner_tasks_timer_stop on public.planner_tasks;
drop function if exists public.planner_tasks_timer_stop();
drop function if exists public.planner_timer_stop(uuid);
drop function if exists public.planner_timer_start(uuid, text, integer);
drop function if exists public.planner_time_end(timestamptz, integer);
drop table if exists public.planner_time_logs;
commit;
