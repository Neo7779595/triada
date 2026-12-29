-- KPI на удержание проектов (решение владельца 2026-12-29: «под LTV упор дай на удержание: срок продлевать, KPI ставить»).
--
-- Продление проектов менеджера — доля проектов, которые остались после конца договора. Берём проекты, где он главный (projects.lead_id,
-- как в LTV) и у которых в этот срок кончился договор или проект закрыли. У каждого проекта один ответ, по последнему концу договора в сроке:
--   kept — договор продлили; lost — договор кончился и не продлён либо проект закрыли; wait — договор кончается сегодня или позже, судить рано.
-- Концы договоров: нынешний (project_contracts), прошлых циклов (project_cycles) и те, что сдвинули правкой даты. Правку база раньше
-- не помнила: старая дата затиралась. Теперь её записывает журнал project_contract_log; считать по нему можно с этого дня.
-- Денег здесь нет, доля видна всему агентству, как и сама цель. Названия проектов — только тому, кому проект открыт.
-- Повторный запуск не падает. Откат: supabase/rollback/20261229230000_kpi_keep.down.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.project_contract_log (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  old_end date not null, new_end date not null,
  by_id uuid, at timestamptz not null default now()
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
    insert into public.project_contract_log (project_id, old_end, new_end, by_id) values (new.project_id, old.end_date, new.end_date, auth.uid());
  end if;
  return null;
end $$;
revoke all on function public.log_contract_end() from public, anon, authenticated;
drop trigger if exists trg_log_contract_end on public.project_contracts;
create trigger trg_log_contract_end after update on public.project_contracts for each row
  when (old.end_date is distinct from new.end_date and old.end_date is not null and new.end_date is not null) execute function public.log_contract_end();

create or replace function public.kpi_keep(p_members uuid[], p_from date, p_to date)
returns table (member_id uuid, project_id uuid, project text, due date, closed date, state text)
language sql stable security definer set search_path to 'public' as $$
  with me as (
    select public.my_agency() as agency, public.kpi_actor_ok() as staff, public.rls_scope_all() and public.can_view('projects') as every,
           case when public.can_view('projects') then coalesce(public.rls_member_projects(), '{}') else '{}' end as mine, (now() at time zone 'Asia/Tashkent')::date as today
  ), p as (
    select r.id, r.lead_id, r.name, case when r.status = 'done' then (r.closed_at at time zone 'Asia/Tashkent')::date end as closed, r.status = 'done' as done
    from public.projects r cross join me where me.staff and r.agency_id = me.agency and r.lead_id = any (p_members)
  ), ends as (
    select c.project_id, c.period_end as d, true as renewed from public.project_cycles c join p on p.id = c.project_id where c.period_end is not null
    union all select l.project_id, l.old_end, true from public.project_contract_log l join p on p.id = l.project_id where l.new_end > l.old_end
      -- дату могли сдвинуть и вернуть назад: продлением считаем, только если договор и правда пошёл дальше
      and (exists (select 1 from public.project_contracts k where k.project_id = l.project_id and k.end_date > l.old_end)
        or exists (select 1 from public.project_cycles c where c.project_id = l.project_id and c.period_end > l.old_end))
    union all select k.project_id, k.end_date, false from public.project_contracts k join p on p.id = k.project_id
  ), last as (
    -- в один день и прошлый цикл, и нынешний договор: продления с новой датой не было
    select distinct on (e.project_id) e.project_id, e.d, e.renewed from ends e where e.d between p_from and p_to order by e.project_id, e.d desc, e.renewed
  ), s as (
    select p.*, l.d, case
      when p.done and (p.closed is null or p.closed < p_from) then null
      when p.done and p.closed <= p_to then 'lost'
      when l.d is null then null
      when l.renewed then 'kept'
      when p.done and p.closed > p_to and l.d < p.closed then 'kept'
      when l.d < me.today then 'lost' else 'wait' end as st
    from p cross join me left join last l on l.project_id = p.id
  )
  select s.lead_id, case when me.every or s.id = any (me.mine) then s.id end, case when me.every or s.id = any (me.mine) then s.name end,
         s.d, s.closed, s.st from s cross join me where s.st is not null
$$;
revoke all on function public.kpi_keep(uuid[], date, date) from public, anon;
grant execute on function public.kpi_keep(uuid[], date, date) to authenticated, service_role;

commit;
