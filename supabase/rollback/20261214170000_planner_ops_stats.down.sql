-- Откат 20261214170000_planner_ops_stats: отрезки дел агентства снова не читает никто, кроме суперадмина (как после 150000).
begin;
drop policy if exists time_logs_ops_read on public.time_logs;
drop policy if exists time_logs_ops_read_only on public.time_logs;
drop policy if exists time_logs_ops_ins on public.time_logs;
drop policy if exists time_logs_ops_upd on public.time_logs;
drop policy if exists time_logs_ops_del on public.time_logs;
drop policy if exists time_logs_ops_server_only on public.time_logs;
create policy time_logs_ops_server_only on public.time_logs as restrictive for all to authenticated
  using (project_id is not null or (select public.is_super())) with check (project_id is not null or (select public.is_super()));
do $$ begin
  if exists (select 1 from pg_policy where polname = 'timelogs_scope_restrict' and polrelid = 'public.time_logs'::regclass) then
    execute 'alter policy timelogs_scope_restrict on public.time_logs using (
      (select public.rls_scope_all()) or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false))';
  end if;
end $$;
drop function if exists public._planner_log_my_agency(uuid, uuid);
commit;
