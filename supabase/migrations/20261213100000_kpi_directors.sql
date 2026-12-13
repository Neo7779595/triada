-- KPI агентства — директору, как владельцу (решение владельца 2026-12-13), и закрытые дыры в правах KPI.
--
-- Записывать KPI агентства (периоды, цели, риски, снимки, оповещения) и раздавать права на KPI мог только
-- владелец (my_role() = 'agency_owner'); директор — лишь по выданному праву или в своих проектах. Теперь:
--   kpi_is_head() — владелец своего агентства или директор (сотрудник с отметкой «директор»), не в архиве —
--   управляет KPI агентства, как владелец. Владелец в архиве больше не пишет (как в биллинге).
-- Тест на копии боевых правил и аудит нашли дыры, закрытые здесь же:
--   * при добавлении строки (WITH CHECK) проверялось только своё агентство: период, цель, риск, снимок или
--     оповещение мог записать любой из агентства, включая клиента. Теперь — то же условие, что на правку;
--   * риск с owner_id = себе вставлял кто угодно, включая клиента. Ответственный теперь только правит свой риск;
--   * выданное право и лидерство в проекте действовали для уволенных и клиентов. Теперь — только сотрудник или
--     владелец не в архиве (kpi_actor_ok, kpi_has_right, kpi_leads); лидер проекта проверяется без RLS projects;
--   * право «закрывать периоды» позволяло удалить период (каскадом — его цели и риски). Удаляет руководитель;
--   * руководитель мог выдать права на KPI клиенту; теперь — только сотруднику своего агентства (kpi_member_ok);
--   * цель или риск можно было привязать к периоду чужого агентства (kpi_period_ok);
--   * клиент и уволенный читали все KPI агентства (цели сотрудников, риски, оповещения). Теперь читают
--     владелец и сотрудники не в архиве.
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
create or replace function public.kpi_actor_ok() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.archived_at is null and p.agency_id is not null
    and p.role in ('agency_owner', 'member'))
$$;
create or replace function public.kpi_has_right(act text, kind text, sid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.kpi_actor_ok() and exists (select 1 from public.kpi_permissions p
    where p.agency_id = public.my_agency() and p.member_id = auth.uid()
      and (p.scope_kind is null or p.scope_kind = kind) and (p.scope_id is null or p.scope_id is not distinct from sid)
      and coalesce((p.actions ->> act)::boolean, false))
$$;
create or replace function public.kpi_leads(pid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.kpi_actor_ok() and exists (select 1 from public.projects pr
    where pr.id = pid and pr.agency_id = public.my_agency()
      and (pr.lead_id = auth.uid() or pr.leads @> to_jsonb(auth.uid()::text)))
$$;
create or replace function public.kpi_member_ok(mid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.kpi_actor_ok() and exists (select 1 from public.profiles p where p.id = mid and p.agency_id = public.my_agency()
    and p.role = 'member' and p.archived_at is null)
$$;
create or replace function public.kpi_period_ok(pid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select pid is null or exists (select 1 from public.kpi_periods k where k.id = pid and k.agency_id = public.my_agency())
$$;
revoke all on function public.kpi_is_head() from public, anon;
grant execute on function public.kpi_is_head() to authenticated, service_role;
revoke all on function public.kpi_actor_ok() from public, anon;
grant execute on function public.kpi_actor_ok() to authenticated, service_role;
revoke all on function public.kpi_has_right(text, text, uuid) from public, anon;
grant execute on function public.kpi_has_right(text, text, uuid) to authenticated, service_role;
revoke all on function public.kpi_leads(uuid) from public, anon;
grant execute on function public.kpi_leads(uuid) to authenticated, service_role;
revoke all on function public.kpi_member_ok(uuid) from public, anon;
grant execute on function public.kpi_member_ok(uuid) to authenticated, service_role;
revoke all on function public.kpi_period_ok(uuid) from public, anon;
grant execute on function public.kpi_period_ok(uuid) to authenticated, service_role;

-- периоды: добавить и закрыть — руководитель или право «закрывать периоды»; удалить (каскадом уходят цели и риски) — руководитель
drop policy if exists kper_write on public.kpi_periods;
drop policy if exists kper_insert on public.kpi_periods;
drop policy if exists kper_update on public.kpi_periods;
drop policy if exists kper_delete on public.kpi_periods;
create policy kper_insert on public.kpi_periods for insert
  with check ((agency_id = (select my_agency())) and ((select kpi_is_head()) or (select kpi_has_right('close_period', 'agency', null))));
create policy kper_update on public.kpi_periods for update
  using ((agency_id = (select my_agency())) and ((select kpi_is_head()) or (select kpi_has_right('close_period', 'agency', null))))
  with check ((agency_id = (select my_agency())) and ((select kpi_is_head()) or (select kpi_has_right('close_period', 'agency', null))));
create policy kper_delete on public.kpi_periods for delete
  using ((agency_id = (select my_agency())) and (select kpi_is_head()));
drop policy if exists kper_read on public.kpi_periods;
create policy kper_read on public.kpi_periods for select
  using (((agency_id = (select my_agency())) and (select kpi_actor_ok())) or (select is_super()));

-- права на KPI: раздаёт руководитель и только сотрудникам своего агентства (не клиенту, не уволенному)
drop policy if exists kperm_read on public.kpi_permissions;
drop policy if exists kperm_write on public.kpi_permissions;
create policy kperm_read on public.kpi_permissions for select
  using (((agency_id = (select my_agency())) and (select kpi_actor_ok()) and ((select kpi_is_head()) or member_id = (select auth.uid()))) or (select is_super()));
create policy kperm_write on public.kpi_permissions for all
  using ((agency_id = (select my_agency())) and (select kpi_is_head()))
  with check ((agency_id = (select my_agency())) and (select kpi_is_head()) and kpi_member_ok(member_id));

-- цели: руководитель, выданное право (с областью) или лидер проекта; период — своего агентства
drop policy if exists ktgt_write on public.kpi_targets;
create policy ktgt_write on public.kpi_targets for all
  using ((agency_id = (select my_agency())) and ((select kpi_is_head()) or kpi_has_right('set_target', scope_kind, scope_id) or (scope_kind = 'project' and kpi_leads(scope_id))))
  with check ((agency_id = (select my_agency())) and ((select kpi_is_head()) or kpi_has_right('set_target', scope_kind, scope_id) or (scope_kind = 'project' and kpi_leads(scope_id))) and kpi_period_ok(period_id));
drop policy if exists ktgt_read on public.kpi_targets;
create policy ktgt_read on public.kpi_targets for select
  using (((agency_id = (select my_agency())) and (select kpi_actor_ok())) or (select is_super()));

-- риски: добавить и удалить — руководитель, право или лидер проекта; ответственный за риск — только править свой
drop policy if exists krisk_write on public.kpi_risks;
drop policy if exists krisk_insert on public.kpi_risks;
drop policy if exists krisk_update on public.kpi_risks;
drop policy if exists krisk_delete on public.kpi_risks;
create policy krisk_insert on public.kpi_risks for insert
  with check ((agency_id = (select my_agency())) and ((select kpi_is_head()) or kpi_has_right('edit_risks', scope_kind, scope_id) or (scope_kind = 'project' and kpi_leads(scope_id))) and kpi_period_ok(period_id));
create policy krisk_update on public.kpi_risks for update
  using ((agency_id = (select my_agency())) and ((select kpi_is_head()) or kpi_has_right('edit_risks', scope_kind, scope_id) or (scope_kind = 'project' and kpi_leads(scope_id)) or (owner_id = (select auth.uid()) and (select kpi_actor_ok()))))
  with check ((agency_id = (select my_agency())) and ((select kpi_is_head()) or kpi_has_right('edit_risks', scope_kind, scope_id) or (scope_kind = 'project' and kpi_leads(scope_id)) or (owner_id = (select auth.uid()) and (select kpi_actor_ok()))) and kpi_period_ok(period_id));
create policy krisk_delete on public.kpi_risks for delete
  using ((agency_id = (select my_agency())) and ((select kpi_is_head()) or kpi_has_right('edit_risks', scope_kind, scope_id) or (scope_kind = 'project' and kpi_leads(scope_id))));
drop policy if exists krisk_read on public.kpi_risks;
create policy krisk_read on public.kpi_risks for select
  using (((agency_id = (select my_agency())) and (select kpi_actor_ok())) or (select is_super()));

-- снимки и оповещения — руководитель
drop policy if exists ksnap_write on public.kpi_snapshots;
create policy ksnap_write on public.kpi_snapshots for all
  using ((agency_id = (select my_agency())) and (select kpi_is_head()))
  with check ((agency_id = (select my_agency())) and (select kpi_is_head()));
drop policy if exists ksnap_read on public.kpi_snapshots;
create policy ksnap_read on public.kpi_snapshots for select
  using (((agency_id = (select my_agency())) and (select kpi_actor_ok())) or (select is_super()));
drop policy if exists kalert_write on public.kpi_alerts;
create policy kalert_write on public.kpi_alerts for all
  using ((agency_id = (select my_agency())) and (select kpi_is_head()))
  with check ((agency_id = (select my_agency())) and (select kpi_is_head()));
drop policy if exists kalert_read on public.kpi_alerts;
create policy kalert_read on public.kpi_alerts for select
  using (((agency_id = (select my_agency())) and (select kpi_actor_ok())) or (select is_super()));

commit;
