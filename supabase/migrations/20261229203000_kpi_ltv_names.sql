-- LTV менеджера: название проекта — только если проект ему открыт (решение владельца: «сотрудники видят только то, что им открыто»).
--
-- kpi_ltv отдаёт менеджеру итоги по проектам, где главный — он. Завершённый проект, из участников которого его убрали, в кабинете ему
-- уже не виден, а функция отдавала его название. Сумму оставляем: иначе цель по LTV у менеджера и у руководителя не сойдётся.
-- Остальное — слово в слово как в 20261229200000_kpi_ltv. Повторный запуск не падает.
-- Откат: supabase/rollback/20261229203000_kpi_ltv_names.down.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.kpi_ltv(p_members uuid[], p_to date default null)
returns table (member_id uuid, project_id uuid, project text, got bigint, paid boolean)
language sql stable security definer set search_path to 'public' as $$
  with me as (
    select public.kpi_ltv_all() as every, public.kpi_actor_ok() as staff, (now() at time zone 'Asia/Tashkent')::date as today
  ), day as (
    select case when me.every then least(coalesce(p_to, me.today), me.today)
      when p_to < me.today and exists (select 1 from public.kpi_targets g join public.kpi_periods k on k.id = g.period_id
        where g.agency_id = public.my_agency() and k.agency_id = g.agency_id
          and g.metric_key = 'ltv' and g.scope_kind = 'member' and g.scope_id = auth.uid() and k.end_date = p_to) then p_to
      else me.today end as d from me
  )
  select p.lead_id, p.id, case when me.every or public.rls_scope_all() or p.id = any (public.rls_member_projects()) then p.name else 'Проект, закрытый для вас' end,
         coalesce(sum(case o.kind when 'refund_out' then -o.amount else o.amount end), 0)::bigint, count(o.id) > 0
  from public.projects p cross join me cross join day
  left join public.fin_ops o on o.project_id = p.id and o.agency_id = p.agency_id and o.voided_at is null
    and o.kind in ('income', 'prepay', 'refund_out') and o.op_date <= day.d
  where p.agency_id = public.my_agency() and p.lead_id = any (p_members)
    and (me.every or (me.staff and p.lead_id = auth.uid()))
  group by p.lead_id, p.id, p.name, me.every
$$;
revoke all on function public.kpi_ltv(uuid[], date) from public, anon;
grant execute on function public.kpi_ltv(uuid[], date) to authenticated, service_role;

commit;
