-- KPI на LTV проектов для проект-менеджеров (решение владельца 2026-12-29).
--
-- LTV проекта — сколько клиент заплатил за всё время минус возвраты, по журналу «Финансов» (fin_ops), в сумах:
-- поступления income и prepay, минус refund_out; отменённые операции и операции с будущей датой не в счёт —
-- ровно как «Получено» в «Финансах» (finFactMath). Проект засчитывается только главному менеджеру (projects.lead_id):
-- у проекта с двумя менеджерами сумма не задваивается.
--
-- Менеджеру «Финансы» закрыты, и открывать их нельзя. Поэтому kpi_ltv отдаёт одни итоги по проектам, без операций:
--   * тот, кто видит все «Финансы» (владелец или сотрудник с этим правом), — по любому сотруднику своего агентства;
--   * сотрудник — только по проектам, где он сам главный; остальным и клиентам — ничего. Директору без «Финансов» — тоже.
-- Цели KPI читает всё агентство, а в цели по LTV записаны суммы. Ограничения ktgt_money_*: такую цель видят те, кому открыты
-- все «Финансы», и сам менеджер; ставят, меняют и удаляют — только первые (и при обычном праве ставить цели).
-- Повторный запуск не падает. Откат: supabase/rollback/20261229200000_kpi_ltv.down.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.kpi_ltv_all() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.kpi_actor_ok() and public.can_view('finance') and public.rls_scope_all()
$$;
revoke all on function public.kpi_ltv_all() from public, anon;
grant execute on function public.kpi_ltv_all() to authenticated, service_role;

-- p_members — чьи проекты; p_to — на какой день (цель закрылась — число больше не меняется). ops = 0 — оплат в «Финансах» нет.
create or replace function public.kpi_ltv(p_members uuid[], p_to date default null)
returns table (member_id uuid, project_id uuid, project text, got bigint, ops integer, last_on date)
language sql stable security definer set search_path to 'public' as $$
  select p.lead_id, p.id, p.name,
         coalesce(sum(case o.kind when 'refund_out' then -o.amount else o.amount end), 0)::bigint,
         count(o.id)::integer, max(o.op_date)
  from public.projects p
  left join public.fin_ops o on o.project_id = p.id and o.agency_id = p.agency_id and o.voided_at is null
    and o.kind in ('income', 'prepay', 'refund_out')
    and o.op_date <= least(coalesce(p_to, 'infinity'::date), (now() at time zone 'Asia/Tashkent')::date)
  where p.agency_id = public.my_agency() and p.lead_id = any (p_members)
    and (public.kpi_ltv_all() or (p.lead_id = auth.uid() and public.kpi_actor_ok()))
  group by p.lead_id, p.id, p.name
$$;
revoke all on function public.kpi_ltv(uuid[], date) from public, anon;
grant execute on function public.kpi_ltv(uuid[], date) to authenticated, service_role;

-- Цель с деньгами: 'ltv' — на менеджера; 'fin_…' — показатели «Финансов» (появятся следом, закрываем заранее).
-- p_write — ставить и менять. Обычных целей функция не касается: до неё дело не доходит (см. условие в правилах).
create or replace function public.kpi_money_ok(p_key text, p_kind text, p_id uuid, p_write boolean) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select case when p_key = 'ltv' then (public.kpi_ltv_all() and (p_kind = 'member' or not p_write))
                or (not p_write and p_kind = 'member' and p_id = auth.uid() and public.kpi_actor_ok())
              when p_key like 'fin\_%' then public.kpi_actor_ok() and public.can_view('finance')
                and (public.rls_scope_all() or (p_kind = 'project' and coalesce(p_id = any (public.rls_member_projects()), false)))
              else true end
$$;
revoke all on function public.kpi_money_ok(text, text, uuid, boolean) from public, anon;
grant execute on function public.kpi_money_ok(text, text, uuid, boolean) to authenticated, service_role;

drop policy if exists ktgt_money_s on public.kpi_targets;
drop policy if exists ktgt_money_i on public.kpi_targets;
drop policy if exists ktgt_money_u on public.kpi_targets;
drop policy if exists ktgt_money_d on public.kpi_targets;
create policy ktgt_money_s on public.kpi_targets as restrictive for select
  using (metric_key !~ '^(ltv$|fin_)' or kpi_money_ok(metric_key, scope_kind, scope_id, false) or (select is_super()));
create policy ktgt_money_i on public.kpi_targets as restrictive for insert
  with check (metric_key !~ '^(ltv$|fin_)' or kpi_money_ok(metric_key, scope_kind, scope_id, true) or (select is_super()));
create policy ktgt_money_u on public.kpi_targets as restrictive for update
  using (metric_key !~ '^(ltv$|fin_)' or kpi_money_ok(metric_key, scope_kind, scope_id, true) or (select is_super()))
  with check (metric_key !~ '^(ltv$|fin_)' or kpi_money_ok(metric_key, scope_kind, scope_id, true) or (select is_super()));
create policy ktgt_money_d on public.kpi_targets as restrictive for delete
  using (metric_key !~ '^(ltv$|fin_)' or kpi_money_ok(metric_key, scope_kind, scope_id, true) or (select is_super()));

commit;
