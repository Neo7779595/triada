-- Откат 20261213100000_kpi_directors: правила KPI — как были до миграции (сверено с боевой базой 2026-12-13):
-- пишет владелец или выданное право, читает любой из агентства; функции kpi_* удаляются.
-- Одна дыра не возвращается: при добавлении строки (WITH CHECK) — то же условие, что на правку (до миграции там
-- стояло только «своё агентство», и писать мог любой, включая клиента).
begin;
set local lock_timeout = '3s';
drop policy if exists kper_insert on public.kpi_periods;
drop policy if exists kper_update on public.kpi_periods;
drop policy if exists kper_delete on public.kpi_periods;
drop policy if exists kper_write on public.kpi_periods;
drop policy if exists krisk_insert on public.kpi_risks;
drop policy if exists krisk_update on public.kpi_risks;
drop policy if exists krisk_delete on public.kpi_risks;
drop policy if exists krisk_write on public.kpi_risks;
drop policy if exists kperm_read on public.kpi_permissions;
drop policy if exists kperm_write on public.kpi_permissions;
drop policy if exists ktgt_write on public.kpi_targets;
drop policy if exists ksnap_write on public.kpi_snapshots;
drop policy if exists kalert_write on public.kpi_alerts;
drop policy if exists kper_read on public.kpi_periods;
drop policy if exists ktgt_read on public.kpi_targets;
drop policy if exists krisk_read on public.kpi_risks;
drop policy if exists ksnap_read on public.kpi_snapshots;
drop policy if exists kalert_read on public.kpi_alerts;
create policy kper_write on public.kpi_periods for all
  using ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = 'agency') and (p.actions ->> 'close_period')::boolean = true)))
  with check ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = 'agency') and (p.actions ->> 'close_period')::boolean = true)));
create policy kperm_read on public.kpi_permissions for select
  using (((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner') or (member_id = (select auth.uid())))) or (select is_super()));
create policy kperm_write on public.kpi_permissions for all
  using ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'))
  with check ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'));
create policy ktgt_write on public.kpi_targets for all
  using ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = kpi_targets.scope_kind) and (p.scope_id is null or p.scope_id = kpi_targets.scope_id)
      and (p.actions ->> 'set_target')::boolean = true)
    or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_targets.scope_id and pr.agency_id = (select my_agency())
      and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))))
  with check ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = kpi_targets.scope_kind) and (p.scope_id is null or p.scope_id = kpi_targets.scope_id)
      and (p.actions ->> 'set_target')::boolean = true)
    or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_targets.scope_id and pr.agency_id = (select my_agency())
      and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))));
create policy krisk_write on public.kpi_risks for all
  using ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
    or (owner_id = (select auth.uid()))
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = kpi_risks.scope_kind) and (p.scope_id is null or p.scope_id = kpi_risks.scope_id)
      and (p.actions ->> 'edit_risks')::boolean = true)
    or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_risks.scope_id and pr.agency_id = (select my_agency())
      and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))))
  with check ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
    or (owner_id = (select auth.uid()))
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = kpi_risks.scope_kind) and (p.scope_id is null or p.scope_id = kpi_risks.scope_id)
      and (p.actions ->> 'edit_risks')::boolean = true)
    or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_risks.scope_id and pr.agency_id = (select my_agency())
      and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))));
create policy ksnap_write on public.kpi_snapshots for all
  using ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'))
  with check ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'));
create policy kalert_write on public.kpi_alerts for all
  using ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'))
  with check ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'));
create policy kper_read on public.kpi_periods for select
  using ((agency_id = (select my_agency())) or (select is_super()));
create policy ktgt_read on public.kpi_targets for select
  using ((agency_id = (select my_agency())) or (select is_super()));
create policy krisk_read on public.kpi_risks for select
  using ((agency_id = (select my_agency())) or (select is_super()));
create policy ksnap_read on public.kpi_snapshots for select
  using ((agency_id = (select my_agency())) or (select is_super()));
create policy kalert_read on public.kpi_alerts for select
  using ((agency_id = (select my_agency())) or (select is_super()));
drop function if exists public.kpi_has_right(text, text, uuid);
drop function if exists public.kpi_leads(uuid);
drop function if exists public.kpi_member_ok(uuid);
drop function if exists public.kpi_period_ok(uuid);
drop function if exists public.kpi_actor_ok();
drop function if exists public.kpi_is_head();
commit;
