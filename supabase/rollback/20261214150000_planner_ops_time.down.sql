-- Откат 20261214150000_planner_ops_time: время дел агентства снова присылает кабинет; журнал — по прежним правилам.
-- Отрезки, уже записанные базой (time_logs с пустым project_id), остаются — их видит только суперадмин.
begin;
drop trigger if exists project_tasks_time on public.project_tasks;
drop function if exists public.project_tasks_time();
drop function if exists public._planner_log_time(uuid, uuid, timestamptz, timestamptz);
drop function if exists public._planner_uuid(text);
drop function if exists public._planner_timer_solo(uuid, uuid);
drop index if exists public.project_tasks_one_timer;
drop policy if exists time_logs_ops_server_only on public.time_logs;
alter table public.project_tasks drop column if exists timer_by;
commit;
