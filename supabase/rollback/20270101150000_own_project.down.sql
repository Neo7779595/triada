-- Откат 20270101150000_own_project. ВНИМАНИЕ: свои проекты снова становятся обычными и входят во все общие цифры. Сначала вернуть прежний кабинет и бота.
begin;
drop trigger if exists trg_guard_project_own on public.projects;
drop function if exists public.guard_project_own();
create or replace function public.my_agency_active_projects() returns integer language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.projects p where p.agency_id = public.my_agency() and public.project_is_active(p.status) $$;

create or replace function public.enforce_project_limit() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_plan text; v_limit int; v_count int;
begin
  select a.plan into v_plan from public.agencies a where a.id = NEW.agency_id;
  if v_plan is null then return NEW; end if;
  select nullif(t.limits->>'projects','')::int into v_limit from public.tariffs t where t.key = v_plan;
  if v_limit is null or v_limit <= 0 then return NEW; end if;
  select count(*) into v_count from public.projects p
    where p.agency_id = NEW.agency_id and public.project_is_active(p.status);
  if v_count >= v_limit then
    raise exception 'PROJECT_LIMIT_REACHED: тариф % допускает % активных проектов (используется %)', v_plan, v_limit, v_count using errcode = 'check_violation';
  end if;
  return NEW;
end $$;

create or replace function public.check_project_reactivate_limit() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_active int; v_limit int; v_plan text; v_tariff_name text;
begin
  if NEW.status = 'active' and OLD.status in ('done','archived','closed') then
    select plan into v_plan from public.agencies where id = NEW.agency_id;
    if v_plan is null then return NEW; end if;                                   -- нет тарифа — нет лимита
    select nullif(t.limits->>'projects','')::int, t.name into v_limit, v_tariff_name from public.tariffs t where t.key = v_plan;
    if v_limit is null or v_limit <= 0 then return NEW; end if;
    select count(*) + 1 into v_active from public.projects p where p.agency_id = NEW.agency_id and public.project_is_active(p.status) and p.id <> NEW.id;
    if v_active > v_limit then
      raise exception 'PROJECT_LIMIT_REACHED_REACTIVATE: возврат проекта «%» невозможен — активных станет % (лимит тарифа % = %). Повысьте тариф чтобы вернуть.',
        NEW.name, v_active, coalesce(v_tariff_name, v_plan), v_limit using errcode = 'check_violation', hint = 'Upgrade tariff to reactivate project';
    end if;
  end if;
  return NEW;
end $$;

do $do$ declare f record; d text; n int := 0; begin
  for f in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('validate_billing_change', 'billing_options') loop
    d := pg_get_functiondef(f.oid);
    if position('select count(*) into v_active from public.projects p where p.agency_id = p_agency_id and public.project_is_active(p.status);' in d) > 0 then n := n + 1; continue; end if;
    if d !~ 'v_active := public\._projects_used\(p_agency_id\);' then raise exception 'нечего возвращать, текст функции другой: %', f.proname; end if;
    execute regexp_replace(d, 'v_active := public\._projects_used\(p_agency_id\);', 'select count(*) into v_active from public.projects p where p.agency_id = p_agency_id and public.project_is_active(p.status);'); n := n + 1;
  end loop;
end $do$;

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

create or replace function public.kpi_keep(p_members uuid[], p_from date, p_to date)
returns table (member_id uuid, project_id uuid, project text, due date, closed date, next date, state text)
language sql stable security definer set search_path to 'public' as $$
  with me as (
    select public.my_agency() as agency, public.kpi_actor_ok() as staff, public.rls_scope_all() and public.can_view('projects') as every,
           case when public.can_view('projects') then coalesce(public.rls_member_projects(), '{}') else '{}' end as mine, (now() at time zone 'Asia/Tashkent')::date as today
  ), p as (
    select r.id, r.lead_id, r.name, k.end_date as cur, r.status is not distinct from 'done' as done,
           case when r.status = 'done' then coalesce((r.closed_at at time zone 'Asia/Tashkent')::date, k.end_date) end as closed
    from public.projects r cross join me left join public.project_contracts k on k.project_id = r.id
    where me.staff and r.agency_id = me.agency and r.lead_id = any (p_members)
  ), ends as (
    -- продлён, только если договор и правда пошёл дальше этого дня
    select c.project_id, c.period_end as d, (p.cur > c.period_end or exists (select 1 from public.project_cycles n where n.project_id = c.project_id and n.period_end > c.period_end)) as renewed
      from public.project_cycles c join p on p.id = c.project_id where c.period_end is not null
    union all select l.project_id, l.old_end, true from public.project_contract_log l join p on p.id = l.project_id
      where l.new_end >= l.old_end + 15 and l.at >= coalesce(l.prev_at, '-infinity') + interval '3 days'
        and (p.cur > l.old_end or exists (select 1 from public.project_cycles c where c.project_id = l.project_id and c.period_end > l.old_end))
    union all select p.id, p.cur, false from p where p.cur is not null
  ), last as (
    -- сначала решённые, из них последний; в один день и цикл, и нынешний договор — продления с новой датой не было
    select distinct on (e.project_id) e.project_id, e.d, coalesce(e.renewed, false) as renewed from ends e cross join me where e.d between p_from and p_to
    order by e.project_id, (not coalesce(e.renewed, false) and e.d >= me.today), e.d desc, coalesce(e.renewed, false)
  ), s as (
    select p.*, l.d, case when not p.done and p.cur >= me.today then p.cur end as nxt, me.every or p.id = any (me.mine) as open, case
      when p.done and (p.closed is null or p.closed < p_from) then null
      when p.done and p.closed <= p_to then 'lost'
      when l.d is null then null
      when l.renewed then 'kept'
      when l.d < me.today then 'lost' else 'wait' end as st
    from p cross join me left join last l on l.project_id = p.id
  )
  select s.lead_id, case when s.open then s.id end, case when s.open then s.name end, case when s.open then s.d end,
         case when s.open then s.closed end, case when s.open then s.nxt end, s.st from s where s.st is not null
$$;

drop function if exists public._projects_used(uuid, uuid, boolean);
alter table public.projects drop column if exists own;
notify pgrst, 'reload schema';
commit;
