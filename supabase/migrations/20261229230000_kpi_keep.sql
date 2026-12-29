-- KPI на удержание проектов (решение владельца 2026-12-29: «под LTV упор дай на удержание: срок продлевать, KPI ставить»).
--
-- Продление проектов менеджера — доля проектов, которые остались после конца договора. Берём проекты, где он главный (projects.lead_id,
-- как в LTV) и у которых в этот срок кончился договор или проект закрыли. У каждого проекта один ответ, по последнему концу договора в сроке:
--   kept — договор продлили; lost — договор кончился и не продлён либо проект закрыли; wait — договор кончается сегодня или позже, судить рано.
-- У помесячных договоров нынешний конец всегда впереди, поэтому ответ даёт последний уже решённый, а ближайший будущий отдаём отдельно (next).
-- Концы договоров: нынешний (project_contracts), прошлых циклов (project_cycles) и те, что сдвинули правкой даты. Правку база раньше
-- не помнила: старая дата затиралась. Теперь её записывает журнал project_contract_log; считать по нему можно с этого дня.
-- Правка — ещё не продление, если дату сдвинули меньше чем на 15 дней или поправили в первые 3 дня после прошлой записи (опечатка).
-- project_since — с какого дня проект с нами: правка обеих дат в настройках затирала и начало.
-- Денег здесь нет, доля видна всему агентству, как и сама цель. Названия проектов — только тому, кому проект открыт.
-- Повторный запуск не падает. Откат: supabase/rollback/20261229230000_kpi_keep.down.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.project_contract_log (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  old_start date, new_start date, old_end date not null, new_end date not null,
  prev_at timestamptz, by_id uuid, at timestamptz not null default now()
);
create index if not exists project_contract_log_project on public.project_contract_log (project_id, old_end);
-- журнал читает только kpi_keep: правил нет, прав у браузера тоже
alter table public.project_contract_log enable row level security;
revoke all on public.project_contract_log from public, anon, authenticated;
-- замороженное агентство не пишет ни в одну таблицу (20261222130000_agency_frozen_lock)
drop trigger if exists agency_frozen_guard on public.project_contract_log;
create trigger agency_frozen_guard before insert or update or delete on public.project_contract_log
  for each statement execute function public.agency_frozen_guard();

create or replace function public.log_contract_end() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.project_id is not distinct from old.project_id then
    insert into public.project_contract_log (project_id, old_start, new_start, old_end, new_end, prev_at, by_id)
      values (new.project_id, old.start_date, new.start_date, old.end_date, new.end_date,
        coalesce((select max(l.at) from public.project_contract_log l where l.project_id = new.project_id), old.created_at), auth.uid());
  end if;
  return null;
end $$;
revoke all on function public.log_contract_end() from public, anon, authenticated;
drop trigger if exists trg_log_contract_end on public.project_contracts;
create trigger trg_log_contract_end after update on public.project_contracts for each row
  when ((old.end_date is distinct from new.end_date or old.start_date is distinct from new.start_date) and old.end_date is not null and new.end_date is not null) execute function public.log_contract_end();

drop function if exists public.kpi_keep(uuid[], date, date);
create function public.kpi_keep(p_members uuid[], p_from date, p_to date)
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
revoke all on function public.kpi_keep(uuid[], date, date) from public, anon;
grant execute on function public.kpi_keep(uuid[], date, date) to authenticated, service_role;

-- с какого дня проект с нами: самое раннее начало из договора, прошлых циклов и затёртых правкой дат. Только открытые человеку проекты
create or replace function public.project_since() returns table (project_id uuid, since date)
language sql stable security definer set search_path to 'public' as $$
  with me as (
    select public.my_agency() as agency, public.rls_scope_all() as every, coalesce(public.rls_member_projects(), '{}') as mine
    where public.kpi_actor_ok() and public.can_view('projects')
  )
  select r.id, least(
      (select k.start_date from public.project_contracts k where k.project_id = r.id),
      (select min(c.period_start) from public.project_cycles c where c.project_id = r.id),
      (select min(l.old_start) from public.project_contract_log l where l.project_id = r.id and l.at >= coalesce(l.prev_at, '-infinity') + interval '3 days'))
  from public.projects r cross join me where r.agency_id = me.agency and (me.every or r.id = any (me.mine))
$$;
revoke all on function public.project_since() from public, anon;
grant execute on function public.project_since() to authenticated, service_role;

commit;
