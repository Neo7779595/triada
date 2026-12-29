-- Срок новой цели открывает тот, кто вправе ставить цели (решение владельца 2026-12-29).
--
-- Раньше новый период kpi_periods создавали руководитель и тот, у кого есть право закрывать периоды. Сотрудник с одним правом
-- ставить цели и менеджер проекта могли поставить цель, но только на срок, который кто-то уже открыл.
-- Теперь им можно и создать период — от своего имени и не закрытый. Менять, закрывать и удалять периоды они по-прежнему не могут,
-- а саму цель проверяет прежнее правило ktgt_write: свой проект или выданная область.
-- Повторный запуск не падает. Откат: supabase/rollback/20261229210000_kpi_goal_period.down.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.kpi_sets_goals() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.kpi_actor_ok() and (
    exists (select 1 from public.kpi_permissions p where p.agency_id = public.my_agency() and p.member_id = auth.uid()
      and coalesce((p.actions ->> 'set_target')::boolean, false))
    or exists (select 1 from public.projects pr where pr.agency_id = public.my_agency()
      and (pr.lead_id = auth.uid() or pr.leads @> to_jsonb(auth.uid()::text))))
$$;
revoke all on function public.kpi_sets_goals() from public, anon;
grant execute on function public.kpi_sets_goals() to authenticated, service_role;

drop policy if exists kper_insert_goal on public.kpi_periods;
create policy kper_insert_goal on public.kpi_periods for insert
  with check (agency_id = (select my_agency()) and (select kpi_sets_goals()) and created_by = (select auth.uid()) and status <> 'closed');

commit;
