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
-- Менеджеру — только итог: сумма по проекту и есть ли оплаты. День считает база: сегодня, а для закончившейся цели — её последний
-- день; иначе, перебирая даты, он восстановил бы весь журнал оплат. Главного менеджера меняет только владелец (guard_project_settings):
-- без этой охраны сотрудник назначил бы главным себя и увидел чужие суммы, поэтому миграция её требует.
-- Период с денежной целью (kpi_periods) не удалить и не сдвинуть, а саму цель не переделать в обычную — иначе суммы увидели бы все.
-- Повторный запуск не падает. Откат: supabase/rollback/20261229200000_kpi_ltv.down.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

do $$ begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.projects'::regclass and tgname = 'trg_guard_project_settings' and tgenabled in ('O', 'A'))
     or not exists (select 1 from pg_proc where proname = 'guard_project_settings' and pronamespace = 'public'::regnamespace and prosrc ~ 'new\.lead_id') then
    raise exception 'нет охраны trg_guard_project_settings: без неё сотрудник назначит главным менеджером себя';
  end if;
end $$;

create or replace function public.kpi_ltv_all() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.kpi_actor_ok() and public.can_view('finance') and public.rls_scope_all()
$$;
revoke all on function public.kpi_ltv_all() from public, anon;
grant execute on function public.kpi_ltv_all() to authenticated, service_role;

-- p_members — чьи проекты; p_to — на какой день. paid = false — оплат в «Финансах» нет.
drop function if exists public.kpi_ltv(uuid[], date);
create function public.kpi_ltv(p_members uuid[], p_to date default null)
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
  select p.lead_id, p.id, p.name,
         coalesce(sum(case o.kind when 'refund_out' then -o.amount else o.amount end), 0)::bigint, count(o.id) > 0
  from public.projects p cross join me cross join day
  left join public.fin_ops o on o.project_id = p.id and o.agency_id = p.agency_id and o.voided_at is null
    and o.kind in ('income', 'prepay', 'refund_out') and o.op_date <= day.d
  where p.agency_id = public.my_agency() and p.lead_id = any (p_members)
    and (me.every or (me.staff and p.lead_id = auth.uid()))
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

-- Обычную цель в денежную и обратно не превращаем: сумма осталась бы в цели, которую читает всё агентство.
create or replace function public.kpi_money_key_guard() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if (old.metric_key ~ '^(ltv$|fin_)') is distinct from (new.metric_key ~ '^(ltv$|fin_)') then
    raise exception 'kpi_money_key: денежную цель нельзя превратить в обычную и наоборот';
  end if;
  return new;
end $$;
revoke all on function public.kpi_money_key_guard() from public, anon, authenticated;
drop trigger if exists kpi_money_key_guard on public.kpi_targets;
create trigger kpi_money_key_guard before update of metric_key on public.kpi_targets for each row execute function public.kpi_money_key_guard();

-- Период, в котором есть денежная цель: сдвинуть даты или удалить (каскадом — цель) может тот, кому открыты все «Финансы».
-- Остальное, в том числе закрытие периода, — как раньше. Без входа (служебный ключ, удаление агентства) не вмешиваемся.
create or replace function public.kpi_money_period_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null and not public.is_super() and not public.kpi_ltv_all()
     and (tg_op = 'DELETE' or new.id is distinct from old.id or new.start_date is distinct from old.start_date or new.end_date is distinct from old.end_date)
     and exists (select 1 from public.kpi_targets g where g.period_id = old.id and g.metric_key ~ '^(ltv$|fin_)') then
    raise exception 'kpi_money_period: в периоде есть цели с деньгами, его меняет тот, кому открыты «Финансы»';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.kpi_money_period_guard() from public, anon, authenticated;
drop trigger if exists kpi_money_period_guard on public.kpi_periods;
create trigger kpi_money_period_guard before update or delete on public.kpi_periods for each row execute function public.kpi_money_period_guard();

commit;
