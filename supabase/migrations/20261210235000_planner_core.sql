-- Планёрка — личные дела сотрудника, без привязки к агентству.
--
-- Приватность — главное. Каждую запись видит и меняет только её владелец
-- (owner_id = auth.uid()). Ни руководитель агентства, ни директор, ни
-- суперадмин чужих записей не видят: в правилах нет ни одного исключения.
-- Пользоваться может сотрудник агентства (не клиент), пока его не уволили
-- (archived_at): уволенный теряет доступ, записи хранятся.
--
-- Что считает база, а не браузер (чтобы статистика не врала):
--  • completed_at — когда задача попала в колонку «значит готово»; ушла из
--    неё — снова не сделана; переход между двумя «готовыми» колонками дату
--    не меняет. Если колонку пометили «готово» позже, задачи в ней считаются
--    сделанными с того момента, как в неё попали (column_since), а не «сегодня».
--  • column_since — когда задача попала в текущую колонку.
--  • planner_task_moves — каждое перемещение (и создание) задачи; писать туда
--    может только триггер.
--  • Браузер не может подменить owner_id, completed_at, column_since, created_at.
--
-- Правила доски:
--  • «Входящие» (kind = 'inbox') у человека ровно одни; их нельзя удалить,
--    сделать «готовыми» или превратить в обычную колонку.
--  • Удалили колонку — её задачи переезжают во «Входящие», ничего не теряется.
--  • Колонка, сфера и задача — только свои: задачу нельзя положить в чужую
--    колонку или пометить чужой сферой.
--  • Лимиты от мусора: колонок до 20, сфер до 50, задач до 5 000; описание
--    до 100 000 байт. Проверка «сколько уже есть» идёт под блокировкой владельца,
--    иначе параллельные запросы её обходят.
--  • Realtime: таблицы Планёрки в публикацию supabase_realtime не добавлять —
--    события удаления рассылаются там без правил доступа.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- ─── кто может пользоваться Планёркой ───────────────────────────────────
create or replace function public.planner_can_use()
 returns boolean
 language sql
 stable
 security definer
 set search_path to public, pg_temp
as $$
  select coalesce((select p.role <> 'client' and p.archived_at is null
                     from public.profiles p where p.id = auth.uid()), false)
$$;
revoke all on function public.planner_can_use() from public, anon;
grant execute on function public.planner_can_use() to authenticated;

-- ─── колонки ────────────────────────────────────────────────────────────
create table if not exists public.planner_columns (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind       text not null default 'custom' check (kind in ('inbox','custom')),
  name       text not null check (length(btrim(name)) between 1 and 40),
  is_done    boolean not null default false,
  color      text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  icon       text check (icon is null or octet_length(icon) <= 64),
  wip_limit  integer check (wip_limit is null or wip_limit between 1 and 999),
  idx        integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint planner_columns_inbox_not_done check (not (kind = 'inbox' and is_done))
);
create unique index if not exists planner_columns_one_inbox on public.planner_columns (owner_id) where kind = 'inbox';
create index if not exists planner_columns_owner on public.planner_columns (owner_id, idx);

-- ─── сферы жизни ────────────────────────────────────────────────────────
create table if not exists public.planner_categories (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 40),
  color       text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  emoji       text check (emoji is null or octet_length(emoji) <= 64),  -- в байтах: эмодзи-семья — один знак, но 18 байт
  idx         integer not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists planner_categories_name on public.planner_categories (owner_id, lower(btrim(name))) where archived_at is null;
create index if not exists planner_categories_owner on public.planner_categories (owner_id, idx);

-- ─── задачи ─────────────────────────────────────────────────────────────
create table if not exists public.planner_tasks (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  column_id    uuid not null references public.planner_columns(id),
  category_id  uuid references public.planner_categories(id) on delete set null,
  title        text not null check (length(btrim(title)) between 1 and 300),
  description  text check (description is null or octet_length(description) <= 100000),
  subtasks     jsonb not null default '[]'::jsonb check (jsonb_typeof(subtasks) = 'array'),
  links        jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  due_date     date,
  due_time     text check (due_time is null or due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  priority     text check (priority is null or priority in ('urgent_important','important','urgent','neither')),
  difficulty   text check (difficulty is null or difficulty in ('easy','medium','hard')),
  pos          double precision not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  column_since timestamptz not null default now(),
  completed_at timestamptz,
  constraint planner_tasks_time_needs_date check (due_time is null or due_date is not null),
  constraint planner_tasks_subtasks_size check (pg_column_size(subtasks) <= 200000),
  constraint planner_tasks_links_size check (pg_column_size(links) <= 50000)
);
create index if not exists planner_tasks_board on public.planner_tasks (owner_id, column_id, pos);
create index if not exists planner_tasks_done on public.planner_tasks (owner_id, completed_at);
create index if not exists planner_tasks_column on public.planner_tasks (column_id);
create index if not exists planner_tasks_category on public.planner_tasks (category_id);

-- ─── история перемещений (для статистики) ───────────────────────────────
create table if not exists public.planner_task_moves (
  id          bigint generated always as identity primary key,
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  task_id     uuid not null references public.planner_tasks(id) on delete cascade,
  from_column uuid,                       -- без внешнего ключа: колонку могут удалить, история остаётся
  to_column   uuid not null,
  from_done   boolean,
  to_done     boolean not null,
  at          timestamptz not null default now()
);
create index if not exists planner_task_moves_owner on public.planner_task_moves (owner_id, at);
create index if not exists planner_task_moves_task on public.planner_task_moves (task_id, at);

-- ─── правила колонок ────────────────────────────────────────────────────
create or replace function public.planner_columns_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to public, pg_temp
as $function$
begin
  if tg_op = 'INSERT' then
    if new.owner_id is distinct from auth.uid() and auth.uid() is not null then
      raise exception 'planner_not_yours';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('planner_cols:' || new.owner_id::text, 0));
    if (select count(*) from planner_columns c where c.owner_id = new.owner_id) >= 20 then
      raise exception 'planner_too_many_columns';
    end if;
    new.created_at := now(); new.updated_at := now();
    new.name := btrim(new.name);
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id then raise exception 'planner_owner_fixed'; end if;
    if new.kind is distinct from old.kind then raise exception 'planner_kind_fixed'; end if;
    new.created_at := old.created_at; new.updated_at := now();
    new.name := btrim(new.name);
    return new;
  end if;
  -- DELETE. Профиль удаляют целиком (каскад) — уходит всё, правила ни при чём.
  if not exists (select 1 from profiles p where p.id = old.owner_id) then return old; end if;
  -- «Входящие» не удаляются; задачи удаляемой колонки, которые ещё в ней
  -- (planner_column_delete переносит их заранее куда скажут), — во «Входящие»
  if old.kind = 'inbox' then raise exception 'planner_inbox_fixed'; end if;
  update planner_tasks t
     set column_id = (select c.id from planner_columns c where c.owner_id = old.owner_id and c.kind = 'inbox')
   where t.column_id = old.id;
  return old;
end;
$function$;
revoke all on function public.planner_columns_guard() from public, anon, authenticated;
drop trigger if exists planner_columns_guard on public.planner_columns;
create trigger planner_columns_guard before insert or update or delete on public.planner_columns
  for each row execute function public.planner_columns_guard();

-- колонку пометили «готово» (или сняли пометку) — задачи в ней становятся
-- сделанными с момента, как в неё попали (или перестают быть сделанными)
create or replace function public.planner_columns_done_sync()
 returns trigger
 language plpgsql
 security definer
 set search_path to public, pg_temp
as $function$
begin
  if new.is_done is distinct from old.is_done then
    update planner_tasks t
       set completed_at = case when new.is_done then t.column_since else null end
     where t.column_id = new.id;
  end if;
  return null;
end;
$function$;
revoke all on function public.planner_columns_done_sync() from public, anon, authenticated;
drop trigger if exists planner_columns_done_sync on public.planner_columns;
create trigger planner_columns_done_sync after update of is_done on public.planner_columns
  for each row execute function public.planner_columns_done_sync();

-- ─── правила сфер ───────────────────────────────────────────────────────
create or replace function public.planner_categories_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to public, pg_temp
as $function$
begin
  if tg_op = 'INSERT' then
    if new.owner_id is distinct from auth.uid() and auth.uid() is not null then
      raise exception 'planner_not_yours';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('planner_cats:' || new.owner_id::text, 0));
    if (select count(*) from planner_categories c where c.owner_id = new.owner_id) >= 50 then
      raise exception 'planner_too_many_categories';
    end if;
    new.created_at := now();
  else
    if new.owner_id is distinct from old.owner_id then raise exception 'planner_owner_fixed'; end if;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  new.name := btrim(new.name);
  return new;
end;
$function$;
revoke all on function public.planner_categories_guard() from public, anon, authenticated;
drop trigger if exists planner_categories_guard on public.planner_categories;
create trigger planner_categories_guard before insert or update on public.planner_categories
  for each row execute function public.planner_categories_guard();

-- ─── правила задач ──────────────────────────────────────────────────────
create or replace function public.planner_tasks_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to public, pg_temp
as $function$
declare v_done boolean; v_old_done boolean;
begin
  if tg_op = 'INSERT' then
    if new.owner_id is distinct from auth.uid() and auth.uid() is not null then
      raise exception 'planner_not_yours';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('planner_tasks:' || new.owner_id::text, 0));
    if (select count(*) from planner_tasks t where t.owner_id = new.owner_id) >= 5000 then
      raise exception 'planner_too_many_tasks';
    end if;
  elsif new.owner_id is distinct from old.owner_id then
    raise exception 'planner_owner_fixed';
  end if;

  -- колонка — только своя
  select c.is_done into v_done from planner_columns c where c.id = new.column_id and c.owner_id = new.owner_id;
  if not found then raise exception 'planner_column_not_yours'; end if;

  -- сфера — только своя; в архивную новую задачу не положить
  if new.category_id is not null
     and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id) then
    if not exists (select 1 from planner_categories g
                    where g.id = new.category_id and g.owner_id = new.owner_id and g.archived_at is null) then
      raise exception 'planner_category_not_yours';
    end if;
  end if;

  new.title := btrim(new.title);
  new.updated_at := now();

  if tg_op = 'INSERT' then
    new.created_at := now();
    new.column_since := now();
    new.completed_at := case when v_done then now() else null end;
    return new;
  end if;

  new.created_at := old.created_at;
  if new.column_id is distinct from old.column_id then
    select c.is_done into v_old_done from planner_columns c where c.id = old.column_id;
    new.column_since := now();
    new.completed_at := case
      when not v_done then null
      when coalesce(v_old_done, false) and old.completed_at is not null then old.completed_at   -- из «готово» в «готово»
      else now() end;
  else
    new.column_since := old.column_since;
    -- совпадает с колонкой, если её пометку только что сменил planner_columns_done_sync
    new.completed_at := case
      when not v_done then null
      when old.completed_at is not null then old.completed_at
      else new.column_since end;
  end if;
  return new;
end;
$function$;
revoke all on function public.planner_tasks_guard() from public, anon, authenticated;
drop trigger if exists planner_tasks_guard on public.planner_tasks;
create trigger planner_tasks_guard before insert or update on public.planner_tasks
  for each row execute function public.planner_tasks_guard();

create or replace function public.planner_tasks_log_move()
 returns trigger
 language plpgsql
 security definer
 set search_path to public, pg_temp
as $function$
begin
  if tg_op = 'INSERT' then
    insert into planner_task_moves (owner_id, task_id, from_column, to_column, from_done, to_done)
    values (new.owner_id, new.id, null, new.column_id, null, new.completed_at is not null);
  elsif new.column_id is distinct from old.column_id then
    insert into planner_task_moves (owner_id, task_id, from_column, to_column, from_done, to_done)
    values (new.owner_id, new.id, old.column_id, new.column_id, old.completed_at is not null, new.completed_at is not null);
  end if;
  return null;
end;
$function$;
revoke all on function public.planner_tasks_log_move() from public, anon, authenticated;
drop trigger if exists planner_tasks_log_move on public.planner_tasks;
create trigger planner_tasks_log_move after insert or update of column_id on public.planner_tasks
  for each row execute function public.planner_tasks_log_move();

-- ─── доступ: только своё ────────────────────────────────────────────────
alter table public.planner_columns    enable row level security;
alter table public.planner_categories enable row level security;
alter table public.planner_tasks      enable row level security;
alter table public.planner_task_moves enable row level security;

drop policy if exists planner_columns_own on public.planner_columns;
create policy planner_columns_own on public.planner_columns for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.planner_can_use()))
  with check (owner_id = (select auth.uid()) and (select public.planner_can_use()));

drop policy if exists planner_categories_own on public.planner_categories;
create policy planner_categories_own on public.planner_categories for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.planner_can_use()))
  with check (owner_id = (select auth.uid()) and (select public.planner_can_use()));

drop policy if exists planner_tasks_own on public.planner_tasks;
create policy planner_tasks_own on public.planner_tasks for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.planner_can_use()))
  with check (owner_id = (select auth.uid()) and (select public.planner_can_use()));

drop policy if exists planner_task_moves_own on public.planner_task_moves;
create policy planner_task_moves_own on public.planner_task_moves for select to authenticated
  using (owner_id = (select auth.uid()) and (select public.planner_can_use()));

-- права по умолчанию в Supabase дают всем ролям всё, включая TRUNCATE (он
-- не смотрит на правила доступа и стёр бы записи всех людей) — снимаем и
-- выдаём ровно нужное
revoke all on public.planner_columns, public.planner_categories, public.planner_tasks, public.planner_task_moves from public, anon, authenticated;
grant select, insert, update, delete on public.planner_columns, public.planner_categories, public.planner_tasks to authenticated;
grant select on public.planner_task_moves to authenticated;

-- ─── первый вход: доска из шаблона ──────────────────────────────────────
-- Повторный вызов ничего не создаёт: «Входящие» уже есть — возвращаем как есть.
create or replace function public.planner_bootstrap(p_template text default 'classic')
 returns setof public.planner_columns
 language plpgsql
 security invoker
 set search_path to public, pg_temp
as $function$
declare v_uid uuid := auth.uid(); v_names text[]; i int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.planner_can_use() then raise exception 'planner_no_access'; end if;
  -- два вызова наперегонки (две вкладки): второй ждёт первого и ничего не дублирует
  perform pg_advisory_xact_lock(hashtextextended('planner_bootstrap:' || v_uid::text, 0));
  if not exists (select 1 from planner_columns where owner_id = v_uid and kind = 'inbox') then
    v_names := case p_template
      when 'gtd'  then array['Следующие','Жду','Когда-нибудь','Готово']
      when 'time' then array['Сегодня','На неделе','Позже','Готово']
      else             array['Сегодня','В работе','Готово'] end;
    insert into planner_columns (owner_id, kind, name, idx, color) values (v_uid, 'inbox', 'Входящие', 0, '#8A8FFF');
    for i in 1 .. array_length(v_names, 1) loop
      insert into planner_columns (owner_id, kind, name, idx, is_done, color)
      values (v_uid, 'custom', v_names[i], i, i = array_length(v_names, 1),
              case when i = array_length(v_names, 1) then '#43D88C' else null end);
    end loop;
    if not exists (select 1 from planner_categories where owner_id = v_uid) then
      insert into planner_categories (owner_id, name, emoji, color, idx) values
        (v_uid, 'Семья',    '👨‍👩‍👧', '#F2785C', 0),
        (v_uid, 'Карьера',  '💼', '#6AA9FF', 1),
        (v_uid, 'Здоровье', '🏃', '#43D88C', 2),
        (v_uid, 'Финансы',  '💰', '#E3B567', 3),
        (v_uid, 'Учёба',    '📚', '#8A8FFF', 4),
        (v_uid, 'Отдых',    '🌴', '#37E6C8', 5);
    end if;
  end if;
  return query select * from planner_columns where owner_id = v_uid order by (kind = 'inbox') desc, idx, created_at;
end;
$function$;
revoke all on function public.planner_bootstrap(text) from public, anon;
grant execute on function public.planner_bootstrap(text) to authenticated;

-- ─── удалить колонку, перенеся её задачи туда, куда выбрал человек ──────
-- Без выбора — во «Входящие». Удаляя «Готово», задачи разумно перенести в
-- другую «готовую» колонку, иначе они перестанут считаться сделанными —
-- это решает интерфейс, спрашивая человека.
create or replace function public.planner_column_delete(p_id uuid, p_target uuid default null)
 returns void
 language plpgsql
 security invoker
 set search_path to public, pg_temp
as $function$
declare v_uid uuid := auth.uid(); v_kind text; v_target uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.planner_can_use() then raise exception 'planner_no_access'; end if;
  select kind into v_kind from planner_columns where id = p_id and owner_id = v_uid;
  if not found then raise exception 'planner_column_not_yours'; end if;
  if v_kind = 'inbox' then raise exception 'planner_inbox_fixed'; end if;
  if p_target is null then
    select id into v_target from planner_columns where owner_id = v_uid and kind = 'inbox';
  else
    select id into v_target from planner_columns where id = p_target and owner_id = v_uid;
    if not found then raise exception 'planner_column_not_yours'; end if;
  end if;
  if v_target = p_id then raise exception 'planner_target_is_same'; end if;
  update planner_tasks set column_id = v_target where column_id = p_id and owner_id = v_uid;
  delete from planner_columns where id = p_id and owner_id = v_uid;
end;
$function$;
revoke all on function public.planner_column_delete(uuid, uuid) from public, anon;
grant execute on function public.planner_column_delete(uuid, uuid) to authenticated;

-- ─── порядок колонок одним действием ────────────────────────────────────
-- Принимается только полная перестановка своих колонок; «Входящие» всегда первые.
create or replace function public.planner_columns_reorder(p_ids uuid[])
 returns setof public.planner_columns
 language plpgsql
 security invoker
 set search_path to public, pg_temp
as $function$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.planner_can_use() then raise exception 'planner_no_access'; end if;
  if p_ids is null or array_length(p_ids, 1) is null then raise exception 'empty_order'; end if;
  if (select count(distinct x) from unnest(p_ids) x) <> array_length(p_ids, 1) then raise exception 'duplicate_ids'; end if;
  select count(*) into v_n from planner_columns where owner_id = v_uid;
  if v_n <> array_length(p_ids, 1)
     or exists (select 1 from unnest(p_ids) x where not exists (select 1 from planner_columns c where c.id = x and c.owner_id = v_uid)) then
    raise exception 'order_incomplete';
  end if;
  update planner_columns c
     set idx = case when c.kind = 'inbox' then 0 else o.ord::int end
    from unnest(p_ids) with ordinality as o(id, ord)
   where c.id = o.id and c.owner_id = v_uid;
  return query select * from planner_columns where owner_id = v_uid order by (kind = 'inbox') desc, idx, created_at;
end;
$function$;
revoke all on function public.planner_columns_reorder(uuid[]) from public, anon;
grant execute on function public.planner_columns_reorder(uuid[]) to authenticated;

-- ─── порядок сфер одним действием ───────────────────────────────────────
-- Принимается только полная перестановка своих сфер, что не в архиве.
create or replace function public.planner_categories_reorder(p_ids uuid[])
 returns setof public.planner_categories
 language plpgsql
 security invoker
 set search_path to public, pg_temp
as $function$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.planner_can_use() then raise exception 'planner_no_access'; end if;
  if p_ids is null or array_length(p_ids, 1) is null then raise exception 'empty_order'; end if;
  if (select count(distinct x) from unnest(p_ids) x) <> array_length(p_ids, 1) then raise exception 'duplicate_ids'; end if;
  select count(*) into v_n from planner_categories where owner_id = v_uid and archived_at is null;
  if v_n <> array_length(p_ids, 1)
     or exists (select 1 from unnest(p_ids) x where not exists (
          select 1 from planner_categories g where g.id = x and g.owner_id = v_uid and g.archived_at is null)) then
    raise exception 'order_incomplete';
  end if;
  update planner_categories g set idx = o.ord::int - 1
    from unnest(p_ids) with ordinality as o(id, ord)
   where g.id = o.id and g.owner_id = v_uid;
  return query select * from planner_categories where owner_id = v_uid order by archived_at nulls first, idx, created_at;
end;
$function$;
revoke all on function public.planner_categories_reorder(uuid[]) from public, anon;
grant execute on function public.planner_categories_reorder(uuid[]) to authenticated;

commit;

-- ─── Откат (вручную) ─────────────────────────────────────────────────────
-- supabase/rollback/20261210235000_planner_core.down.sql — удаляет таблицы
-- Планёрки вместе с записями.
