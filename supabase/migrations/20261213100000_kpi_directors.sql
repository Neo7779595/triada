-- KPI агентства — директору, как владельцу (решение владельца 2026-12-13).
--
-- Записывать KPI агентства — периоды (открыть, закрыть), цели, риски, снимки, оповещения — и раздавать права
-- на KPI (kpi_permissions) мог только владелец: в правилах стояло my_role() = 'agency_owner'. Директор мог это
-- лишь по отдельно выданному праву или в своих проектах. Владелец решил: директор управляет KPI агентства
-- так же, как он.
--   kpi_is_head() — вошедший — владелец своего агентства или директор (сотрудник с отметкой «директор»),
--   не в архиве. Подставлена вместо «владельца» в правила записи всех таблиц KPI и в чтение kpi_permissions
--   (раздавать права — значит видеть, кому что выдано). Остальные условия правил — без изменений:
--   выданные права, лидеры проектов, автор риска.
-- Владелец в архиве больше не пишет KPI (раньше правило архив не проверяло) — как и в биллинге
-- (can_manage_billing).
-- Заодно закрыта дыра: «владелец или право» стояло только в USING, а при добавлении строки (WITH CHECK)
-- проверялось лишь своё агентство — новый период, цель, риск, снимок или оповещение мог записать любой из
-- агентства, включая клиента. Теперь WITH CHECK — то же условие, что USING.
-- Повторный запуск не падает. Откат: supabase/rollback/20261213100000_kpi_directors.down.sql.
begin;
set local lock_timeout = '3s';

create or replace function public.kpi_is_head() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.archived_at is null and p.agency_id is not null
      and (p.role = 'agency_owner' or (p.role = 'member' and coalesce(p.is_director, false))))
$$;
revoke all on function public.kpi_is_head() from public, anon;
grant execute on function public.kpi_is_head() to authenticated, service_role;

drop policy if exists kper_write on public.kpi_periods;
create policy kper_write on public.kpi_periods for all
  using ((agency_id = (select my_agency())) and ((select kpi_is_head())
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = 'agency') and (p.actions ->> 'close_period')::boolean = true)))
  with check ((agency_id = (select my_agency())) and ((select kpi_is_head())
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = 'agency') and (p.actions ->> 'close_period')::boolean = true)));

drop policy if exists kperm_read on public.kpi_permissions;
create policy kperm_read on public.kpi_permissions for select
  using (((agency_id = (select my_agency())) and ((select kpi_is_head()) or (member_id = (select auth.uid())))) or (select is_super()));

drop policy if exists kperm_write on public.kpi_permissions;
create policy kperm_write on public.kpi_permissions for all
  using ((agency_id = (select my_agency())) and (select kpi_is_head()))
  with check ((agency_id = (select my_agency())) and (select kpi_is_head()));

drop policy if exists ktgt_write on public.kpi_targets;
create policy ktgt_write on public.kpi_targets for all
  using ((agency_id = (select my_agency())) and ((select kpi_is_head())
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = kpi_targets.scope_kind) and (p.scope_id is null or p.scope_id = kpi_targets.scope_id)
      and (p.actions ->> 'set_target')::boolean = true)
    or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_targets.scope_id and pr.agency_id = (select my_agency())
      and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))))
  with check ((agency_id = (select my_agency())) and ((select kpi_is_head())
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = kpi_targets.scope_kind) and (p.scope_id is null or p.scope_id = kpi_targets.scope_id)
      and (p.actions ->> 'set_target')::boolean = true)
    or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_targets.scope_id and pr.agency_id = (select my_agency())
      and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))));

drop policy if exists krisk_write on public.kpi_risks;
create policy krisk_write on public.kpi_risks for all
  using ((agency_id = (select my_agency())) and ((select kpi_is_head())
    or (owner_id = (select auth.uid()))
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = kpi_risks.scope_kind) and (p.scope_id is null or p.scope_id = kpi_risks.scope_id)
      and (p.actions ->> 'edit_risks')::boolean = true)
    or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_risks.scope_id and pr.agency_id = (select my_agency())
      and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))))
  with check ((agency_id = (select my_agency())) and ((select kpi_is_head())
    or (owner_id = (select auth.uid()))
    or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
      and (p.scope_kind is null or p.scope_kind = kpi_risks.scope_kind) and (p.scope_id is null or p.scope_id = kpi_risks.scope_id)
      and (p.actions ->> 'edit_risks')::boolean = true)
    or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_risks.scope_id and pr.agency_id = (select my_agency())
      and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))));

drop policy if exists ksnap_write on public.kpi_snapshots;
create policy ksnap_write on public.kpi_snapshots for all
  using ((agency_id = (select my_agency())) and (select kpi_is_head()))
  with check ((agency_id = (select my_agency())) and (select kpi_is_head()));

drop policy if exists kalert_write on public.kpi_alerts;
create policy kalert_write on public.kpi_alerts for all
  using ((agency_id = (select my_agency())) and (select kpi_is_head()))
  with check ((agency_id = (select my_agency())) and (select kpi_is_head()));

commit;
