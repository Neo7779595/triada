-- Откат 20270101090000_task_history_agency_read: журнал задач агентства снова не читает никто, кроме администратора.
begin;
set local lock_timeout = '3s';
drop policy if exists taskhist_agency_read on public.task_history;
alter policy taskhist_scope_restrict on public.task_history using (
  (select public.rls_scope_all())
  or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false)
  or coalesce(project_id = any ((select public.rls_client_projects())::uuid[]), false));
commit;
