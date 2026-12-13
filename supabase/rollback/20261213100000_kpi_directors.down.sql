-- Откат 20261213100000_kpi_directors: правила записи KPI — снова «владелец или выданное право», как были до миграции
-- (сверено с боевой базой 2026-12-13); функция kpi_is_head удаляется. Дыра при добавлении строк не возвращается:
-- WITH CHECK — то же условие, что USING (до миграции там стояло только «своё агентство», и писать мог любой).
begin;
drop policy if exists kper_write on public.kpi_periods;
create policy kper_write on public.kpi_periods for all
  using ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = 'agency') and (p.actions ->> 'close_period')::boolean = true)))
  with check ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = 'agency') and (p.actions ->> 'close_period')::boolean = true)));

drop policy if exists kperm_read on public.kpi_permissions;
create policy kperm_read on public.kpi_permissions for select
  using (((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner') or (member_id = (select auth.uid())))) or (select is_super()));

drop policy if exists kperm_write on public.kpi_permissions;
create policy kperm_write on public.kpi_permissions for all
  using ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'))
  with check ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'));

drop policy if exists ktgt_write on public.kpi_targets;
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

drop policy if exists krisk_write on public.kpi_risks;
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

drop policy if exists ksnap_write on public.kpi_snapshots;
create policy ksnap_write on public.kpi_snapshots for all
  using ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'))
  with check ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'));

drop policy if exists kalert_write on public.kpi_alerts;
create policy kalert_write on public.kpi_alerts for all
  using ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'))
  with check ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'));

drop function if exists public.kpi_is_head();
commit;
