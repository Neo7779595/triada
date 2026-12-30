-- Планёрка: колонки по умолчанию и переезд задач в «Сегодня» (просьбы владельца от 30.12.2026).
--
-- 1. Пять стартовых колонок доски помечены: planner_board_columns.sys = inbox | today | active | review | done, каждая — одна
--    на агентство. Удалить их и сменить им статус нельзя никому, в том числе через API; имя, цвет, место, лимит и правила —
--    можно. Свои добавленные колонки живут как раньше. Метку ставит только база: присланная снаружи не принимается.
--    Существующие доски размечаются по имени, затем по стартовому набору (у него общий created_at) и порядку внутри него;
--    своя колонка чужую метку не получает. Чего не хватает — создаётся здесь и при каждом открытии доски (planner_board_ensure).
--    Агентство удаляется целиком, как и раньше: его колонки уходят вместе с ним.
-- 2. Задача «Ожидание» из Inbox со сроком на сегодня (Asia/Tashkent) переезжает в «Сегодня»:
--    · сразу, когда такой срок поставили при создании или правке (триггер project_tasks_today);
--    · с наступлением дня — planner_today_sweep(), pg_cron каждые 5 минут (00:00 в Ташкенте попадает в шаг).
--    Задачу, которую сегодня перенесли в Inbox руками, обход не трогает: до следующего дня или нового срока. Карточки
--    удалённой колонки попали в Inbox сами — их это не касается. Просроченные, свои колонки, закрытые проекты и замороженные
--    агентства — мимо. Лимит колонки, условия входа и правила колонок — для переноса руками: их считает кабинет.
--    Меняются только колонка и место: статус, история статусов, время, календарь и «следующий раз» повтора не задеты.
--    В журнале переносов (по нему считается «застряла») переезд записан без автора.
-- Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
lock table public.project_tasks in access exclusive mode;               -- сразу: иначе встречный порядок замков с сохранением задачи

alter table public.planner_board_columns add column if not exists sys text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.planner_board_columns'::regclass and conname = 'planner_board_columns_sys_ok') then
    alter table public.planner_board_columns add constraint planner_board_columns_sys_ok check (
      sys is null or (sys in ('inbox', 'today') and status = 'wait') or (sys in ('active', 'review', 'done') and status = sys));
  end if;
end $$;
create unique index if not exists planner_board_columns_sys on public.planner_board_columns (agency_id, sys) where sys is not null;

-- ─── правила колонок: прежние + защита помеченных ───
create or replace function public.planner_board_columns_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  v_to uuid;
  seed boolean := coalesce(current_setting('planner.sys_seed', true), '') = '1';   -- метки ставит только _planner_board_seed
begin
  if tg_op = 'INSERT' then
    if seed then return new; end if;
    new.sys := null;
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
    if not seed and (new.sys is distinct from old.sys or (old.sys is not null and new.status is distinct from old.status)) then
      raise exception 'planner_column_sys';
    end if;
    new.updated_at := now();
    return new;
  else
    v_to := (select c.id from public.planner_board_columns c where c.agency_id = old.agency_id and c.status = old.status and c.id <> old.id
              order by c.idx, c.created_at, c.id limit 1);
    if v_to is null or old.sys is not null then
      -- агентство удаляется целиком — колонки уходят вместе с ним
      if exists (select 1 from public.agencies a where a.id = old.agency_id) then
        raise exception '%', case when v_to is null then 'planner_column_last_of_status' else 'planner_column_sys' end;
      end if;
      if v_to is null then return old; end if;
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
revoke all on function public.planner_board_columns_guard() from public, anon, authenticated;

-- ─── стартовый набор: доску без меток размечает по статусу и порядку, недостающие колонки ставит ───
create or replace function public._planner_board_seed(p_agency uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare r record; v_idx integer; prev text := null;
begin
  if p_agency is null or (select count(*) = 5 from public.planner_board_columns c where c.agency_id = p_agency and c.sys is not null)
     or public.agency_frozen_ag(p_agency) then return; end if;
  perform 1 from public.agencies a where a.id = p_agency for update;                     -- доску открыли двое сразу: набор один
  if not found then return; end if;
  perform set_config('planner.sys_seed', '1', true);
  -- доску без меток размечаем по имени, затем по стартовому набору (он вставлен одной командой, created_at общий): чужую колонку не занимаем
  if not exists (select 1 from public.planner_board_columns s where s.agency_id = p_agency and s.sys is not null) then
    update public.planner_board_columns c set sys = k.sys
      from (select distinct on (z.sys) z.id, z.sys from (
              select x.id, x.idx, x.created_at, x.created_at = min(x.created_at) over () as stock,
                     case when x.status <> 'wait' then x.status
                          when lower(btrim(x.name)) in ('сегодня', 'today', 'bugun') then 'today'
                          when lower(btrim(x.name)) in ('inbox', 'входящие') then 'inbox' end as sys
                from public.planner_board_columns x where x.agency_id = p_agency) z
             where z.sys is not null order by z.sys, z.stock desc, z.idx, z.created_at, z.id) k
     where k.id = c.id;
    -- стартовые «Ожидания» переименовали: остались двое из одного набора — по порядку
    update public.planner_board_columns c set sys = k.want
      from (select x.id, (array(select w from unnest(array['inbox', 'today']) with ordinality u(w, o)
                                 where not exists (select 1 from public.planner_board_columns s where s.agency_id = p_agency and s.sys = w) order by o))
                         [row_number() over (order by x.idx, x.id)] as want
              from public.planner_board_columns x
             where x.agency_id = p_agency and x.status = 'wait' and x.sys is null
               and x.created_at = (select min(m.created_at) from public.planner_board_columns m where m.agency_id = p_agency)) k
     where k.id = c.id and k.want is not null;
  end if;
  for r in select * from (values ('inbox', 'Inbox', 'wait', '#E3B567'), ('today', 'Сегодня', 'wait', '#E3B567'),
                                 ('active', 'В работе', 'active', '#37E6C8'), ('review', 'На проверке', 'review', '#8A8FFF'),
                                 ('done', 'Готово', 'done', '#43D88C')) v(sys, name, status, color) loop
    if not exists (select 1 from public.planner_board_columns c where c.agency_id = p_agency and c.sys = r.sys) then
      -- место — сразу за предыдущей из набора, Inbox — первой; остальные сдвигаются
      v_idx := case when prev is null then coalesce((select min(c.idx) from public.planner_board_columns c where c.agency_id = p_agency), 0)
                    else (select c.idx + 1 from public.planner_board_columns c where c.agency_id = p_agency and c.sys = prev) end;
      if exists (select 1 from public.planner_board_columns c where c.agency_id = p_agency and c.idx = v_idx) then
        update public.planner_board_columns set idx = idx + 1 where agency_id = p_agency and idx >= v_idx;
      end if;
      insert into public.planner_board_columns (agency_id, name, status, color, idx, sys) values (p_agency, r.name, r.status, r.color, v_idx, r.sys);
    end if;
    prev := r.sys;
  end loop;
  perform set_config('planner.sys_seed', '', true);
  -- задачи агентства без колонки — в первую колонку своего статуса, по дате создания
  update public.project_tasks t
     set board_column_id = public._planner_first_col(p_agency, t.status),
         board_pos = 1024 * (select count(*) from public.project_tasks t2
                              where t2.agency_id = p_agency and t2.status = t.status and t2.board_column_id is null
                                and (t2.created_at, t2.id) <= (t.created_at, t.id))
   where t.agency_id = p_agency and t.board_column_id is null;
end $$;
revoke all on function public._planner_board_seed(uuid) from public, anon, authenticated;

do $$ declare a uuid; begin
  for a in select distinct agency_id from public.planner_board_columns loop perform public._planner_board_seed(a); end loop;
end $$;

-- ─── переезд в «Сегодня» ───
-- имя — после project_tasks_agency_guard (колонка уже выбрана) и project_tasks_recur (переезд — не правка «следующего раза»)
create or replace function public.project_tasks_today() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_to uuid;
begin
  if new.status is distinct from 'wait' or new.board_column_id is null
     or new.due_date is distinct from (now() at time zone 'Asia/Tashkent')::date
     or not (tg_op = 'INSERT' or new.due_date is distinct from old.due_date
             or coalesce(current_setting('planner.today', true), '') = '1') then return new; end if;
  v_to := (select d.id from public.planner_board_columns i join public.planner_board_columns d on d.agency_id = i.agency_id and d.sys = 'today'
            where i.id = new.board_column_id and i.sys = 'inbox');
  if v_to is null or public.agency_frozen_ag(new.agency_id) then return new; end if;
  new.board_column_id := v_to;
  new.board_pos := public._planner_tail_pos(v_to);
  return new;
end $$;
revoke all on function public.project_tasks_today() from public, anon, authenticated;
drop trigger if exists project_tasks_today on public.project_tasks;
create trigger project_tasks_today before insert or update of due_date, board_pos on public.project_tasks
  for each row execute function public.project_tasks_today();

-- журнал переносов: переезд вслед за сроком — без автора (человек менял срок, а не колонку)
create or replace function public.project_tasks_planner_after() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_auto boolean := false;
begin
  -- первая расстановка (колонки не было) — не перенос, в журнал не идёт
  if tg_op = 'UPDATE' and old.board_column_id is not null and new.board_column_id is distinct from old.board_column_id then
    if new.due_date is distinct from old.due_date and new.status = 'wait' and old.status = 'wait' then
      v_auto := exists (select 1 from public.planner_board_columns i join public.planner_board_columns d on d.agency_id = i.agency_id
                         where i.id = old.board_column_id and i.sys = 'inbox' and d.id = new.board_column_id and d.sys = 'today');
    end if;
    insert into public.planner_board_moves (task_id, from_column, to_column, by_user)
    values (new.id, old.board_column_id, new.board_column_id, case when v_auto then null else auth.uid() end);
  end if;
  if tg_op = 'UPDATE' and (new.assignee_id is distinct from old.assignee_id
                           or coalesce(new.assignees, '[]'::jsonb) is distinct from coalesce(old.assignees, '[]'::jsonb)) then
    delete from public.planner_day_items d
     where d.task_id = new.id and d.user_id is distinct from new.assignee_id
       and not coalesce(new.assignees @> to_jsonb(d.user_id::text), false);
  end if;
  return null;
end $$;
revoke all on function public.project_tasks_planner_after() from public, anon, authenticated;

-- обход: кто переехал — число. Каждая задача — своей записью: место в конце колонки считается по очереди, а сбой одной не мешает другим
create or replace function public.planner_today_sweep() returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_day  date := (now() at time zone 'Asia/Tashkent')::date;
  v_from timestamptz := v_day::timestamp at time zone 'Asia/Tashkent';
  r record; n integer := 0; bad integer := 0; why text;
begin
  perform set_config('planner.today', '1', true);
  for r in
    select t.id
      from public.planner_board_columns i
      join public.planner_board_columns d on d.agency_id = i.agency_id and d.sys = 'today'
      join public.agencies a on a.id = i.agency_id and a.status is distinct from 'suspended'
      join public.project_tasks t on t.board_column_id = i.id and t.status = 'wait' and t.due_date = v_day
     where i.sys = 'inbox'
       and not exists (select 1 from public.projects p where p.id = t.project_id and p.status in ('done', 'archived', 'closed'))
       -- сегодня в Inbox её принёс человек из другой колонки «Ожидания», которая есть и сейчас, — не спорим; смена статуса — не выбор колонки
       and not exists (select 1 from public.planner_board_moves m join public.planner_board_columns f on f.id = m.from_column
                        where m.task_id = t.id and m.to_column = i.id and m.at >= v_from and f.status = 'wait')
     order by t.board_column_id, t.board_pos, t.created_at, t.id
       for update of t skip locked
  loop
    begin
      update public.project_tasks set board_pos = board_pos where id = r.id;               -- колонку ставит project_tasks_today
      n := n + 1;
    exception when others then bad := bad + 1; why := sqlerrm; raise warning 'planner today: % not moved: %', r.id, why; end;
  end loop;
  perform set_config('planner.today', '', true);
  if n = 0 and bad > 0 then raise exception 'planner today: % not moved: %', bad, why; end if;      -- иначе в журнале pg_cron сплошной успех
  return n;
end $$;
revoke all on function public.planner_today_sweep() from public, anon, authenticated;

-- расписание: то же имя — та же задача, повтор её не задваивает. Нет pg_cron (временная база проверок) — пропускаем
do $$ begin
  if to_regclass('cron.job') is null then
    raise notice 'pg_cron нет: с наступлением дня задачи в «Сегодня» никто не перенесёт';
    return;
  end if;
  perform cron.schedule('planner-today-sweep', '*/5 * * * *', 'select public.planner_today_sweep()');
end $$;

commit;

-- ─── Откат: supabase/rollback/20261230130000_planner_sys_columns.down.sql ───
