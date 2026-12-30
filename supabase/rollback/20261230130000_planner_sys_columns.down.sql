-- Откат 20261230130000_planner_sys_columns: колонки по умолчанию снова обычные, в «Сегодня» задачи сами не переезжают.
-- Уже переехавшие задачи остаются, где стоят. Функции ниже — прежние, из 20261214100000_planner_ops_core.sql.
begin;
do $$ begin
  if to_regclass('cron.job') is null then return; end if;                              -- временная база проверок
  if exists (select 1 from cron.job where jobname = 'planner-today-sweep') then perform cron.unschedule('planner-today-sweep'); end if;
end $$;
drop function if exists public.planner_today_sweep();
drop trigger if exists project_tasks_today on public.project_tasks;
drop function if exists public.project_tasks_today();

create or replace function public.project_tasks_planner_after() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  -- первая расстановка (колонки не было) — не перенос, в журнал не идёт
  if tg_op = 'UPDATE' and old.board_column_id is not null and new.board_column_id is distinct from old.board_column_id then
    insert into public.planner_board_moves (task_id, from_column, to_column, by_user)
    values (new.id, old.board_column_id, new.board_column_id, auth.uid());
  end if;
  if tg_op = 'UPDATE' and (new.assignee_id is distinct from old.assignee_id
                           or coalesce(new.assignees, '[]'::jsonb) is distinct from coalesce(old.assignees, '[]'::jsonb)) then
    delete from public.planner_day_items d
     where d.task_id = new.id and d.user_id is distinct from new.assignee_id
       and not coalesce(new.assignees @> to_jsonb(d.user_id::text), false);
  end if;
  return null;
end $$;

create or replace function public.planner_board_columns_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_to uuid;
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.planner_board_columns c where c.agency_id = new.agency_id) >= 20 then
      raise exception 'planner_too_many_columns';
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if new.agency_id is distinct from old.agency_id then raise exception 'planner_column_agency_fixed'; end if;
    if new.status is distinct from old.status
       and exists (select 1 from public.project_tasks t where t.board_column_id = old.id) then
      raise exception 'planner_column_not_empty';
    end if;
    if new.status is distinct from old.status and not exists (
         select 1 from public.planner_board_columns c where c.agency_id = old.agency_id and c.status = old.status and c.id <> old.id) then
      raise exception 'planner_column_last_of_status';
    end if;
    new.updated_at := now();
    return new;
  else
    v_to := (select c.id from public.planner_board_columns c where c.agency_id = old.agency_id and c.status = old.status and c.id <> old.id
              order by c.idx, c.created_at, c.id limit 1);
    if v_to is null then
      -- агентство удаляется целиком — колонки уходят вместе с ним
      if exists (select 1 from public.agencies a where a.id = old.agency_id) then raise exception 'planner_column_last_of_status'; end if;
      return old;
    end if;
    -- карточки — в конец колонки того же статуса, в прежнем порядке
    update public.project_tasks t set board_column_id = v_to,
           board_pos = public._planner_tail_pos(v_to) + 1024 * o.rn
      from (select id, row_number() over (order by board_pos, created_at, id) as rn
              from public.project_tasks where board_column_id = old.id) o
     where t.id = o.id;
    return old;
  end if;
end $$;

create or replace function public._planner_board_seed(p_agency uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if p_agency is null or exists (select 1 from public.planner_board_columns c where c.agency_id = p_agency) then return; end if;
  insert into public.planner_board_columns (agency_id, name, status, color, idx) values
    (p_agency, 'Inbox', 'wait', '#E3B567', 0), (p_agency, 'Сегодня', 'wait', '#E3B567', 1),
    (p_agency, 'В работе', 'active', '#37E6C8', 2), (p_agency, 'На проверке', 'review', '#8A8FFF', 3),
    (p_agency, 'Готово', 'done', '#43D88C', 4);
  -- задачи агентства без колонки — в первую колонку своего статуса, по дате создания
  update public.project_tasks t
     set board_column_id = public._planner_first_col(p_agency, t.status),
         board_pos = 1024 * (select count(*) from public.project_tasks t2
                              where t2.agency_id = p_agency and t2.status = t.status and t2.board_column_id is null
                                and (t2.created_at, t2.id) <= (t.created_at, t.id))
   where t.agency_id = p_agency and t.board_column_id is null;
end $$;
revoke all on function public.project_tasks_planner_after(), public.planner_board_columns_guard(), public._planner_board_seed(uuid) from public, anon, authenticated;

drop index if exists public.planner_board_columns_sys;
alter table public.planner_board_columns drop constraint if exists planner_board_columns_sys_ok;
alter table public.planner_board_columns drop column if exists sys;
commit;
