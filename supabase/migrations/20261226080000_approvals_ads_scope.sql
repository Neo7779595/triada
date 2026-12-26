-- Согласования и рекламные данные видит только своё агентство.
--
-- Правила tappr_scope_restrict (task_approvals) и ad_accounts_scope (ad_accounts) задумывались как
-- ограничивающие: «сотрудник видит только свои проекты». Но созданы они без «as restrictive», а обычные
-- правила в Postgres складываются по «или». Условие rls_scope_all() истинно для владельца любого агентства
-- (и для всякого, у кого область проектов не задана), поэтому прямым запросом читались чужие строки.
-- У остальных таблиц (reports, content_approvals, project_tasks…) такое же правило ограничивающее.
--
-- Заодно сырые рекламные данные (расход, кампании) больше не отдаются клиенту: это рабочее место
-- агентства. Клиент увидит только готовый отчёт, который ему отправили. Таблицы рекламы пока пустые.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

drop policy if exists tappr_scope_restrict on public.task_approvals;
create policy tappr_scope_restrict on public.task_approvals
  as restrictive for select using (
    (select rls_scope_all())
    or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false)
    or coalesce(project_id = any ((select rls_client_projects())::uuid[]), false)
  );

-- «for all»: область действует и на запись. Факты и загрузки проверяются через ad_accounts,
-- а он внутри их правил читается уже с этим ограничением.
drop policy if exists ad_accounts_scope on public.ad_accounts;
create policy ad_accounts_scope on public.ad_accounts
  as restrictive for all
  using ((select rls_scope_all()) or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false))
  with check ((select rls_scope_all()) or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false));

drop policy if exists ad_accounts_read on public.ad_accounts;
create policy ad_accounts_read on public.ad_accounts for select using (
  exists (select 1 from public.projects p
    where p.id = ad_accounts.project_id and p.agency_id = (select my_agency()) and (select can_view('projects'))));

drop policy if exists ad_facts_read on public.ad_facts_daily;
create policy ad_facts_read on public.ad_facts_daily for select using (
  exists (select 1 from public.ad_accounts a join public.projects p on p.id = a.project_id
    where a.id = ad_facts_daily.account_id and p.agency_id = (select my_agency()) and (select can_view('projects'))));

revoke all on public.ad_accounts, public.ad_facts_daily, public.ad_imports from anon;

commit;

-- ─── Откат: supabase/rollback/20261226080000_approvals_ads_scope.down.sql ───
