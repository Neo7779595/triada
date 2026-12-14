-- Планёрка — операционка, этап 5а: Статистика читает время дел агентства (docs/design/planner-ops.md, 2.3, раздел 3).
--
-- Отрезки дел агентства (time_logs с пустым project_id) пишет только база (этапы 4а/4б). Теперь их можно читать:
--   * владелец и директор — все отрезки дел своего агентства (статистика «вся команда»);
--   * остальные сотрудники — только свои (member_id = я): статистика у них «своя»;
--   * клиент, уволенный, чужое агентство — ничего.
-- Писать, менять и удалять отрезки дел с клиента по-прежнему нельзя. Строки проектов — по прежним правилам.
-- Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- отрезок дела — моего агентства? По задаче (мимо RLS задач: отрезок своего, уже скрытого от меня дела я всё равно вижу —
-- это моё время), а если дело удалили (task_id стал пустым) — по тому, на кого записан отрезок: время не пропадает.
-- Отвечает только да/нет — чужого агентства не раскрывает.
drop function if exists public._planner_task_my_agency(uuid);
create or replace function public._planner_log_my_agency(p_task uuid, p_member uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select t.agency_id = public.my_agency() from public.project_tasks t where t.id = p_task),
                  (select p.agency_id = public.my_agency() from public.profiles p where p.id = p_member and p_task is null), false) $$;
revoke all on function public._planner_log_my_agency(uuid, uuid) from public, anon;
grant execute on function public._planner_log_my_agency(uuid, uuid) to authenticated;

do $$ begin
  if to_regclass('public.time_logs') is null then return; end if;
  -- запись — только база (как в 20261214150000), чтение — отдельным правилом ниже
  execute 'drop policy if exists time_logs_ops_server_only on public.time_logs';
  execute 'drop policy if exists time_logs_ops_ins on public.time_logs';
  execute 'drop policy if exists time_logs_ops_upd on public.time_logs';
  execute 'drop policy if exists time_logs_ops_del on public.time_logs';
  execute 'create policy time_logs_ops_ins on public.time_logs as restrictive for insert to authenticated
           with check (project_id is not null or (select public.is_super()))';
  execute 'create policy time_logs_ops_upd on public.time_logs as restrictive for update to authenticated
           using (project_id is not null or (select public.is_super())) with check (project_id is not null or (select public.is_super()))';
  execute 'create policy time_logs_ops_del on public.time_logs as restrictive for delete to authenticated
           using (project_id is not null or (select public.is_super()))';
  execute 'drop policy if exists time_logs_ops_read on public.time_logs';
  execute 'create policy time_logs_ops_read on public.time_logs for select to authenticated using (
             project_id is null and (select public.planner_staff())
             and public._planner_log_my_agency(task_id, member_id)
             and ((select public.planner_manager()) or member_id = (select auth.uid())))';
  -- и ограничивающее: какое бы разрешающее правило ни было в базе, отрезки дел — только так (или суперадмину)
  execute 'drop policy if exists time_logs_ops_read_only on public.time_logs';
  execute 'create policy time_logs_ops_read_only on public.time_logs as restrictive for select to authenticated using (
             project_id is not null or (select public.is_super())
             or ((select public.planner_staff()) and public._planner_log_my_agency(task_id, member_id)
                 and ((select public.planner_manager()) or member_id = (select auth.uid()))))';
  -- ограничение по проектам «только свои» отрезков без проекта не касается: их отсекает правило выше
  if exists (select 1 from pg_policy where polname = 'timelogs_scope_restrict' and polrelid = 'public.time_logs'::regclass) then
    execute 'alter policy timelogs_scope_restrict on public.time_logs using (
               (select public.rls_scope_all()) or project_id is null
               or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false))';
  end if;
end $$;

commit;
