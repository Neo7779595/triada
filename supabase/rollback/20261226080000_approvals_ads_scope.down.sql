-- Откат 20261226080000_approvals_ads_scope. ВНИМАНИЕ: возвращает дыру — чужие согласования снова читаются.
-- Нужен, только если ограничение неожиданно закрыло доступ своим; чинить лучше новой миграцией.
begin;
drop policy if exists tappr_scope_restrict on public.task_approvals;
create policy tappr_scope_restrict on public.task_approvals for select using (
  (select rls_scope_all()) or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false)
  or coalesce(project_id = any ((select rls_client_projects())::uuid[]), false));
drop policy if exists ad_accounts_scope on public.ad_accounts;
create policy ad_accounts_scope on public.ad_accounts for select using (
  (select rls_scope_all()) or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false)
  or coalesce(project_id = any ((select rls_client_projects())::uuid[]), false));
drop policy if exists ad_accounts_read on public.ad_accounts;
create policy ad_accounts_read on public.ad_accounts for select using (
  (exists (select 1 from public.projects p where p.id = ad_accounts.project_id and p.agency_id = (select my_agency()) and (select can_view('projects'))))
  or (client_visible and coalesce(project_id = any ((select rls_client_projects())::uuid[]), false) and not cl_module_hidden(project_id, 'ads')));
drop policy if exists ad_facts_read on public.ad_facts_daily;
create policy ad_facts_read on public.ad_facts_daily for select using (
  exists (select 1 from public.ad_accounts a join public.projects p on p.id = a.project_id where a.id = ad_facts_daily.account_id
    and ((p.agency_id = (select my_agency()) and (select can_view('projects')))
      or (a.client_visible and coalesce(p.id = any ((select rls_client_projects())::uuid[]), false) and not cl_module_hidden(p.id, 'ads')))));
grant all on public.ad_accounts, public.ad_facts_daily, public.ad_imports to anon;
commit;
