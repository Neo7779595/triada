-- Планёрка — операционка агентства, этап 1: база (docs/design/planner-ops.md).
--
-- 1. Дела агентства живут в project_tasks — без проекта. У задачи всегда есть agency_id:
--    у задачи проекта его ставит база из проекта, у дела агентства — из профиля автора.
--    visibility (participants | team) и direction_id — только у дел агентства.
-- 2. Кто видит и меняет дела агентства — правила доступа (раздел 3 спецификации):
--    участники (постановщик, ответственные, проверяющий), владелец и директор — всегда;
--    «вся команда» — любой сотрудник агентства. Клиент и уволенный — никогда.
--    Ставить дела другим — владелец, директор, PM; сотрудник — только себе. Править чужое дело — участник или руководитель.
--    Пока дело «На утверждении», статус, проверяющего и проект меняют только проверяющий, владелец или директор;
--    себя проверяющим не назначить. Скрытое дело в проект переносит автор или руководитель, задачу проекта в дело — руководитель.
--    Исполнители и проверяющий — только действующие сотрудники агентства.
-- 3. Колонки доски агентства (planner_board_columns) привязаны к статусам проекта.
--    Колонка задаёт статус; статус, поменянный где угодно, переводит карточку в первую
--    колонку этого статуса. Последнюю колонку статуса удалить нельзя; статус — только
--    у пустой колонки; при удалении карточки уходят в колонку того же статуса.
-- 4. Направления агентства, план «Мой день» каждого и журнал переносов по колонкам.
-- 5. Функции, которые считали проект обязательным, теперь понимают задачу без проекта:
--    исполнитель (своё агентство), утверждение (_review_decide), Диск (дела агентства — мимо).
--
-- Старые таблицы личной Планёрки не трогаем: их данные удаляет миграция этапа, на котором
-- кабинет переходит на новую доску. Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

-- ─── кто есть кто ───
create or replace function public.planner_staff() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select p.role in ('agency_owner', 'member') and p.archived_at is null and p.agency_id is not null
                     from public.profiles p where p.id = auth.uid()), false) $$;
create or replace function public.planner_manager() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select p.role in ('agency_owner', 'member') and p.archived_at is null and p.agency_id is not null
                          and (p.role = 'agency_owner' or coalesce(p.is_director, false))
                     from public.profiles p where p.id = auth.uid()), false) $$;
create or replace function public.planner_assigner() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select p.role in ('agency_owner', 'member') and p.archived_at is null and p.agency_id is not null
                          and (p.role = 'agency_owner' or coalesce(p.is_director, false) or coalesce(p.is_pm, false))
                     from public.profiles p where p.id = auth.uid()), false) $$;
revoke all on function public.planner_staff(), public.planner_manager(), public.planner_assigner() from public, anon;
grant execute on function public.planner_staff(), public.planner_manager(), public.planner_assigner() to authenticated;

-- ─── направления агентства ───
create table if not exists public.planner_directions (
  id          uuid primary key default gen_random_uuid(),
  agency_id   uuid not null references public.agencies(id) on delete cascade,
  name        text not null,
  icon        text,
  color       text,
  idx         integer not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  constraint planner_directions_name_ok check (length(btrim(name)) between 1 and 40 and name = btrim(name)),
  constraint planner_directions_icon_ok check (icon is null or length(icon) <= 64),
  constraint planner_directions_color_ok check (color is null or color ~ '^#[0-9A-Fa-f]{6}$')
);
create unique index if not exists planner_directions_name_uq on public.planner_directions (agency_id, lower(name)) where archived_at is null;
create index if not exists planner_directions_agency on public.planner_directions (agency_id, idx);

-- условия входа в колонку: «все подзадачи закрыты», «есть срок», «есть проект или направление» — без повторов
create or replace function public.planner_board_gates_ok(g text[]) returns boolean
language plpgsql immutable set search_path to public, pg_temp as $$
begin
  if g is null then return false; end if;
  if cardinality(g) = 0 then return true; end if;
  if array_ndims(g) <> 1 or array_lower(g, 1) <> 1 or cardinality(g) > 3 then return false; end if;
  if array_position(g, null) is not null or not (g <@ array['subs_done', 'due', 'scope']::text[]) then return false; end if;
  return cardinality(g) = (select count(distinct x) from unnest(g) x);
end $$;
grant execute on function public.planner_board_gates_ok(text[]) to authenticated;

-- ─── колонки доски агентства ───
create table if not exists public.planner_board_columns (
  id          uuid primary key default gen_random_uuid(),
  agency_id   uuid not null references public.agencies(id) on delete cascade,
  name        text not null,
  status      text not null,
  icon        text,
  color       text,
  idx         integer not null default 0,
  wip_limit   integer,
  automations jsonb not null default '[]'::jsonb,
  gates       text[] not null default '{}',
  stale_days  integer,
  done_days   integer,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint planner_board_columns_status_ok check (status in ('wait', 'active', 'review', 'done')),
  constraint planner_board_columns_name_ok check (length(btrim(name)) between 1 and 40 and name = btrim(name)),
  constraint planner_board_columns_icon_ok check (icon is null or length(icon) <= 64),
  constraint planner_board_columns_color_ok check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  constraint planner_board_columns_wip_ok check (wip_limit is null or wip_limit between 1 and 999),
  constraint planner_board_columns_stale_ok check (stale_days is null or stale_days between 1 and 365),
  constraint planner_board_columns_done_days_ok check (done_days is null or done_days between 0 and 365),
  constraint planner_board_columns_auto_ok check (public.planner_auto_ok(automations) and pg_column_size(automations) <= 32768),
  constraint planner_board_columns_gates_ok check (public.planner_board_gates_ok(gates))
);
create index if not exists planner_board_columns_agency on public.planner_board_columns (agency_id, idx);

-- ─── задачи: агентство, видимость, направление, место на доске ───
alter table public.project_tasks add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
alter table public.project_tasks add column if not exists visibility text;
alter table public.project_tasks add column if not exists direction_id uuid references public.planner_directions(id) on delete set null;
alter table public.project_tasks add column if not exists board_column_id uuid references public.planner_board_columns(id) on delete set null;
alter table public.project_tasks add column if not exists board_pos double precision not null default 0;
update public.project_tasks t set agency_id = p.agency_id from public.projects p
 where p.id = t.project_id and t.agency_id is distinct from p.agency_id;
alter table public.project_tasks alter column project_id drop not null;
alter table public.project_tasks alter column agency_id set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.project_tasks'::regclass and conname = 'project_tasks_visibility_ok') then
    alter table public.project_tasks add constraint project_tasks_visibility_ok check (
      (project_id is null and visibility in ('participants', 'team'))
      or (project_id is not null and visibility is null and direction_id is null));
  end if;
end $$;
create index if not exists project_tasks_agency_ops on public.project_tasks (agency_id) where project_id is null;
create index if not exists project_tasks_board on public.project_tasks (board_column_id, board_pos);

-- ─── план «Мой день» и журнал переносов ───
create table if not exists public.planner_day_items (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  task_id    uuid not null references public.project_tasks(id) on delete cascade,
  day        date not null,
  pos        double precision not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, task_id)
);
create index if not exists planner_day_items_day on public.planner_day_items (user_id, day, pos);
create table if not exists public.planner_board_moves (
  id          bigserial primary key,
  task_id     uuid not null references public.project_tasks(id) on delete cascade,
  from_column uuid,
  to_column   uuid,
  by_user     uuid,
  at          timestamptz not null default now()
);
create index if not exists planner_board_moves_task on public.planner_board_moves (task_id, at desc);

-- ─── колонка ↔ статус и правила дела агентства (до остальных BEFORE-триггеров задачи) ───
create or replace function public._planner_first_col(p_agency uuid, p_status text) returns uuid
language sql stable security definer set search_path to 'public' as $$
  select c.id from public.planner_board_columns c where c.agency_id = p_agency and c.status = p_status
   order by c.idx, c.created_at, c.id limit 1 $$;
create or replace function public._planner_tail_pos(p_col uuid) returns double precision
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select max(t.board_pos) from public.project_tasks t where t.board_column_id = p_col), 0) + 1024 $$;
revoke all on function public._planner_first_col(uuid, text), public._planner_tail_pos(uuid) from public, anon, authenticated;

create or replace function public.project_tasks_agency_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  uid uuid := auth.uid();
  me  record;
  mgr boolean := false;
  asg boolean := false;
  col record;
  moved boolean;
begin
  -- 1. агентство: у задачи проекта — из проекта, у дела агентства — из профиля автора
  if new.project_id is not null then
    new.agency_id := (select p.agency_id from public.projects p where p.id = new.project_id);
    new.visibility := null; new.direction_id := null;
  else
    if tg_op = 'UPDATE' and old.project_id is not null then
      new.agency_id := old.agency_id;                       -- из проекта в дело агентства: агентство проекта, не присланное
    elsif new.agency_id is null and uid is not null then
      new.agency_id := (select p.agency_id from public.profiles p where p.id = uid);
    end if;
    if new.agency_id is null then raise exception 'planner_task_no_agency'; end if;
    if tg_op = 'UPDATE' and old.project_id is null and new.agency_id is distinct from old.agency_id then
      raise exception 'planner_task_agency_fixed';
    end if;
    new.visibility := coalesce(new.visibility, 'participants');
    if coalesce(new.review_kind, '') = 'client' then raise exception 'planner_task_no_client_review'; end if;
    if new.direction_id is not null and (tg_op = 'INSERT' or new.direction_id is distinct from old.direction_id)
       and not exists (select 1 from public.planner_directions d
                        where d.id = new.direction_id and d.agency_id = new.agency_id and d.archived_at is null) then
      raise exception 'planner_direction_wrong';
    end if;
    -- исполнители и проверяющий дела агентства — только действующие сотрудники этого агентства (не клиент, не уволенный)
    if exists (
         select 1 from (
           select new.assignee_id::text as x where new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
           union all
           select new.review_by::text where new.review_by is not null and (tg_op = 'INSERT' or new.review_by is distinct from old.review_by)
           union all
           select a from jsonb_array_elements_text(coalesce(new.assignees, '[]'::jsonb)) a
            where tg_op = 'INSERT' or not coalesce(old.assignees @> to_jsonb(a), false)) w
         where not exists (select 1 from public.profiles pr where pr.id::text = w.x and pr.agency_id = new.agency_id
                             and pr.role in ('agency_owner', 'member') and pr.archived_at is null)) then
      raise exception 'planner_person_not_staff';
    end if;
  end if;

  -- 2. колонка ↔ статус. Явно выбранная колонка задаёт статус; иначе статус выбирает колонку.
  moved := new.board_column_id is not null and (tg_op = 'INSERT' or new.board_column_id is distinct from old.board_column_id);
  if moved then
    select c.id, c.status, c.agency_id into col from public.planner_board_columns c where c.id = new.board_column_id;
    if col.id is null or col.agency_id is distinct from new.agency_id then raise exception 'planner_column_wrong'; end if;
    new.status := col.status;
    if (tg_op = 'INSERT' and coalesce(new.board_pos, 0) = 0) or (tg_op = 'UPDATE' and new.board_pos is not distinct from old.board_pos) then
      new.board_pos := public._planner_tail_pos(new.board_column_id);
    end if;
  elsif new.board_column_id is null
        or (tg_op = 'UPDATE' and (new.status is distinct from old.status or new.agency_id is distinct from old.agency_id))
           and not exists (select 1 from public.planner_board_columns c
                            where c.id = new.board_column_id and c.status = new.status and c.agency_id = new.agency_id) then
    new.board_column_id := public._planner_first_col(new.agency_id, new.status);
    new.board_pos := case when new.board_column_id is null then 0 else public._planner_tail_pos(new.board_column_id) end;
  end if;

  -- 3. права на дело агентства (и на перенос между делом и проектом) — когда пишет человек;
  --    служба и бот без входа пишут по своим правилам
  if uid is not null and (new.project_id is null or (tg_op = 'UPDATE' and old.project_id is null)) then
    select p.role, p.is_director, p.is_pm into me from public.profiles p where p.id = uid;
    mgr := coalesce(me.role in ('superadmin', 'agency_owner'), false) or coalesce(me.is_director, false);
    asg := mgr or coalesce(me.is_pm, false);
    if tg_op = 'INSERT' then
      new.created_by := uid;
      if not asg and ((new.assignee_id is not null and new.assignee_id <> uid)
          or exists (select 1 from jsonb_array_elements_text(coalesce(new.assignees, '[]'::jsonb)) a where a <> uid::text)) then
        raise exception 'planner_assign_others_forbidden';
      end if;
      if not mgr and new.review_by = uid then raise exception 'planner_review_self'; end if;
    else
      if new.created_by is distinct from old.created_by then raise exception 'planner_task_author_fixed'; end if;
      -- перенос между делом и проектом: скрытое дело раскрывает только автор или руководитель, обратно — руководитель
      if old.project_id is null and new.project_id is not null and not mgr and old.created_by is distinct from uid then
        raise exception 'planner_visibility_forbidden';
      end if;
      if old.project_id is not null and new.project_id is null and not mgr then
        raise exception 'planner_scope_forbidden';
      end if;
      if new.project_id is null and not asg
         and ((new.assignee_id is not null and new.assignee_id <> uid and new.assignee_id is distinct from old.assignee_id)
              or exists (select 1 from jsonb_array_elements_text(coalesce(new.assignees, '[]'::jsonb)) a
                          where a <> uid::text and not coalesce(old.assignees @> to_jsonb(a), false))) then
        raise exception 'planner_assign_others_forbidden';
      end if;
      if new.visibility is distinct from old.visibility and old.project_id is null and new.project_id is null
         and not mgr and old.created_by is distinct from uid then
        raise exception 'planner_visibility_forbidden';
      end if;
      if old.project_id is null then
        -- на утверждении решает только проверяющий или руководитель: ни статус, ни проверяющего, ни проект не сменить
        if old.status = 'review' and not mgr and old.review_by is distinct from uid
           and (new.status is distinct from old.status or new.review_by is distinct from old.review_by
                or new.review_kind is distinct from old.review_kind or new.project_id is distinct from old.project_id) then
          raise exception 'planner_review_forbidden';
        end if;
        -- вне утверждения проверяющего выбирают, отправляя на проверку; иначе — автор или руководитель
        if old.status <> 'review' and new.review_by is distinct from old.review_by and not mgr
           and old.created_by is distinct from uid and new.status is distinct from 'review' then
          raise exception 'planner_review_forbidden';
        end if;
        if not mgr and new.review_by = uid and new.review_by is distinct from old.review_by then
          raise exception 'planner_review_self';
        end if;
      end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.project_tasks_agency_guard() from public, anon, authenticated;
drop trigger if exists project_tasks_agency_guard on public.project_tasks;
create trigger project_tasks_agency_guard before insert or update on public.project_tasks
  for each row execute function public.project_tasks_agency_guard();

-- после записи: журнал переносов по колонкам; из «Моего дня» уходит тот, с кого сняли задачу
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
revoke all on function public.project_tasks_planner_after() from public, anon, authenticated;
drop trigger if exists project_tasks_planner_after on public.project_tasks;
create trigger project_tasks_planner_after after update on public.project_tasks
  for each row execute function public.project_tasks_planner_after();

-- исполнитель — из своего агентства и у дела агентства (агентство — у задачи)
create or replace function public.project_tasks_assignee_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_agency uuid;
begin
  if new.assignees is not null and jsonb_typeof(new.assignees) <> 'array' then
    raise exception 'assignees_not_array';
  end if;
  v_agency := coalesce((select p.agency_id from public.projects p where p.id = new.project_id), new.agency_id);
  if (new.assignee_id is not null
        and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
        and not exists (select 1 from public.profiles pr where pr.id = new.assignee_id and pr.agency_id = v_agency))
     or exists (
        select 1 from jsonb_array_elements_text(coalesce(new.assignees, '[]'::jsonb)) a
        where (tg_op = 'INSERT' or not coalesce(old.assignees @> to_jsonb(a), false))
          and not exists (select 1 from public.profiles pr where pr.id::text = a and pr.agency_id = v_agency)) then
    raise exception 'assignee_wrong_agency';
  end if;
  return new;
end;
$$;
revoke all on function public.project_tasks_assignee_guard() from public, anon, authenticated;

-- Диск: материалы дел агентства не копируются (у них нет папки проекта)
create or replace function public.trg_drive_task() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare ag uuid;
begin
  if new.project_id is null then return null; end if;
  if tg_op = 'UPDATE' and new.attachments is not distinct from old.attachments then return null; end if;
  if new.attachments is null or new.attachments::text not like '%"path"%' then return null; end if;
  begin
    select agency_id into ag from public.projects where id = new.project_id;
    perform public._drive_enqueue_list(ag, new.project_id, 'task-files', new.attachments,
      case when tg_op = 'UPDATE' and new.project_id is not distinct from old.project_id then old.attachments end);
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public.trg_drive_task() from public, anon, authenticated;

-- утверждение: и для дела агентства (решают проверяющий, владелец, директор)
create or replace function public._review_decide(p_task uuid, p_actor uuid, p_verdict text, p_comment text, p_source text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  t  public.project_tasks%rowtype;
  a  record;
  pr record;
  v_now timestamptz := now();
  v_new text;
  v_rs bigint;
  v_c text;
  v_lead boolean;
begin
  -- check — те же проверки без изменений: бот спрашивает «Что поправить?»
  -- только у того, кто вправе вернуть задачу, а не после того, как человек
  -- написал комментарий впустую.
  if p_verdict is null or p_verdict not in ('approve', 'changes', 'check') then
    return jsonb_build_object('ok', false, 'reason', 'bad_verdict');
  end if;
  select id, role, agency_id, full_name, archived_at, is_pm, is_director, permissions
    into a from public.profiles where id = p_actor;
  if a.id is null or a.archived_at is not null or coalesce(a.role::text, '') in ('', 'client') then
    return jsonb_build_object('ok', false, 'reason', 'no_actor');
  end if;
  select * into t from public.project_tasks where id = p_task for update;
  if t.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  -- Дело агентства (без проекта, Планёрка): агентство — у самой задачи, ведущих нет.
  if t.project_id is null then
    select null::uuid as id, null::text as name, t.agency_id as agency_id, null::uuid as lead_id, null::jsonb as leads into pr;
  else
    select id, name, agency_id, lead_id, leads into pr from public.projects where id = t.project_id;
  end if;
  if (t.project_id is not null and pr.id is null) or pr.agency_id is null
     or (a.role::text is distinct from 'superadmin' and pr.agency_id is distinct from a.agency_id) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;
  -- Скрытое дело агентства — даже его статус только участникам и руководителям.
  if t.project_id is null and coalesce(t.visibility, 'participants') <> 'team'
     and not (coalesce(a.role::text in ('superadmin', 'agency_owner'), false) or coalesce(a.is_director, false)
              or coalesce(t.created_by = p_actor, false) or coalesce(t.assignee_id = p_actor, false) or coalesce(t.review_by = p_actor, false)
              or coalesce(t.assignees @> to_jsonb(p_actor::text), false)) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;
  -- Статус — сотруднику своего агентства, без названия: кто решал в платформе и
  -- потом нажал кнопку в боте, должен услышать «уже решили», а не «нет права».
  if t.status <> 'review' then
    return jsonb_build_object('ok', false, 'reason', 'not_in_review', 'status', t.status);
  end if;
  if coalesce(t.review_kind, '') = 'client' then
    return jsonb_build_object('ok', false, 'reason', 'client_review');
  end if;
  -- Каждое условие сведено к true/false: NULL в цепочке OR (ведущий не указан)
  -- превратил бы «нет прав» в «неизвестно» — и проверка пропустила бы всех.
  v_lead := coalesce(pr.lead_id = p_actor, false) or coalesce(pr.leads @> to_jsonb(p_actor::text), false);
  if not (coalesce(t.review_by = p_actor, false)
          or coalesce(a.role::text in ('superadmin', 'agency_owner'), false)
          or coalesce(a.is_director, false)
          or (coalesce(a.is_pm, false) and v_lead)) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;
  if p_verdict = 'check' then
    return jsonb_build_object('ok', true, 'check', true, 'task_id', t.id, 'title', t.title, 'status', t.status);
  end if;

  v_new := case p_verdict when 'approve' then 'done' else 'active' end;
  v_rs  := coalesce(t.review_spent, 0)
         + case when t.review_started is not null then greatest(0, floor(extract(epoch from v_now - t.review_started)))::bigint else 0 end;
  v_c   := nullif(btrim(coalesce(p_comment, '')), '');
  if v_c is not null and length(v_c) > 2000 then v_c := left(v_c, 2000); end if;

  -- Триггеры истории берут автора из auth.uid(): на время вызова это решивший.
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  update public.project_tasks
     set status = v_new, review_spent = v_rs, review_started = null,
         timer_started = case when v_new = 'active' then v_now else null end,
         review_by = null, review_kind = null
   where id = t.id;
  perform public.pev_log(t.project_id, 'task', t.id, 'verdict', t.title,
    jsonb_build_object('to', p_verdict, 'comment', v_c, 'source', coalesce(p_source, 'platform')), p_actor);

  return jsonb_build_object('ok', true, 'verdict', p_verdict, 'status', v_new, 'task_id', t.id, 'title', t.title,
    'project_id', t.project_id, 'project_name', pr.name, 'assignee_id', t.assignee_id,
    'stage_name', (select s.name from public.project_stages s where s.id = t.stage_id),
    'actor_id', a.id, 'actor_name', a.full_name, 'comment', v_c);
end $$;
revoke all on function public._review_decide(uuid, uuid, text, text, text) from public, anon, authenticated;

-- ─── колонки: правила ───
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
revoke all on function public.planner_board_columns_guard() from public, anon, authenticated;
drop trigger if exists planner_board_columns_guard on public.planner_board_columns;
create trigger planner_board_columns_guard before insert or update or delete on public.planner_board_columns
  for each row execute function public.planner_board_columns_guard();

create or replace function public.planner_directions_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.planner_directions d where d.agency_id = new.agency_id) >= 50 then
    raise exception 'planner_too_many_directions';
  end if;
  if tg_op = 'UPDATE' and new.agency_id is distinct from old.agency_id then raise exception 'planner_direction_agency_fixed'; end if;
  return new;
end $$;
revoke all on function public.planner_directions_guard() from public, anon, authenticated;
drop trigger if exists planner_directions_guard on public.planner_directions;
create trigger planner_directions_guard before insert or update on public.planner_directions
  for each row execute function public.planner_directions_guard();

-- ─── колонки по умолчанию: Inbox, Сегодня, В работе, На проверке, Готово ───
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
revoke all on function public._planner_board_seed(uuid) from public, anon, authenticated;

create or replace function public.planner_board_ensure() returns setof public.planner_board_columns
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.planner_staff() then raise exception 'planner_no_access'; end if;
  perform public._planner_board_seed(public.my_agency());
  return query select * from public.planner_board_columns c where c.agency_id = public.my_agency() order by c.idx, c.created_at, c.id;
end $$;
revoke all on function public.planner_board_ensure() from public, anon;
grant execute on function public.planner_board_ensure() to authenticated;

do $$ declare a uuid; begin
  for a in select id from public.agencies loop perform public._planner_board_seed(a); end loop;
end $$;

-- ─── правила доступа ───
-- RLS на project_tasks в боевой базе включена давно; здесь — только новые правила и обновлённое ограничивающее.
drop policy if exists tasks_scope_restrict on public.project_tasks;
create policy tasks_scope_restrict on public.project_tasks as restrictive for select to authenticated
  using ((select public.rls_scope_all()) or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false)
         or project_id is null);
drop policy if exists tasks_agency_read on public.project_tasks;
create policy tasks_agency_read on public.project_tasks for select to authenticated using (
  project_id is null and agency_id = (select public.my_agency()) and (select public.planner_staff())
  and (visibility = 'team' or (select public.planner_manager())
       or created_by = (select auth.uid()) or assignee_id = (select auth.uid()) or review_by = (select auth.uid())
       or coalesce(assignees @> jsonb_build_array((select auth.uid())::text), false)));
drop policy if exists tasks_agency_insert on public.project_tasks;
create policy tasks_agency_insert on public.project_tasks for insert to authenticated with check (
  project_id is null and agency_id = (select public.my_agency()) and (select public.planner_staff()));
drop policy if exists tasks_agency_update on public.project_tasks;
create policy tasks_agency_update on public.project_tasks for update to authenticated using (
  project_id is null and agency_id = (select public.my_agency()) and (select public.planner_staff())
  and ((select public.planner_manager())
       or created_by = (select auth.uid()) or assignee_id = (select auth.uid()) or review_by = (select auth.uid())
       or coalesce(assignees @> jsonb_build_array((select auth.uid())::text), false)))
  with check (project_id is null and agency_id = (select public.my_agency()) and (select public.planner_staff()));
drop policy if exists tasks_agency_delete on public.project_tasks;
create policy tasks_agency_delete on public.project_tasks for delete to authenticated using (
  project_id is null and agency_id = (select public.my_agency()) and (select public.planner_staff())
  and ((select public.planner_manager()) or created_by = (select auth.uid())));

alter table public.planner_board_columns enable row level security;
drop policy if exists planner_board_columns_read on public.planner_board_columns;
create policy planner_board_columns_read on public.planner_board_columns for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.planner_staff()));
drop policy if exists planner_board_columns_write on public.planner_board_columns;
create policy planner_board_columns_write on public.planner_board_columns for all to authenticated
  using (agency_id = (select public.my_agency()) and (select public.planner_manager()))
  with check (agency_id = (select public.my_agency()) and (select public.planner_manager()));

alter table public.planner_directions enable row level security;
drop policy if exists planner_directions_read on public.planner_directions;
create policy planner_directions_read on public.planner_directions for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.planner_staff()));
drop policy if exists planner_directions_write on public.planner_directions;
create policy planner_directions_write on public.planner_directions for all to authenticated
  using (agency_id = (select public.my_agency()) and (select public.planner_manager()))
  with check (agency_id = (select public.my_agency()) and (select public.planner_manager()));

alter table public.planner_day_items enable row level security;
drop policy if exists planner_day_items_own on public.planner_day_items;
create policy planner_day_items_own on public.planner_day_items for all to authenticated
  using (user_id = (select auth.uid()) and (select public.planner_staff()))
  with check (user_id = (select auth.uid()) and (select public.planner_staff())
    and exists (select 1 from public.project_tasks t where t.id = task_id
                 and (t.assignee_id = (select auth.uid()) or coalesce(t.assignees @> jsonb_build_array((select auth.uid())::text), false))));

alter table public.planner_board_moves enable row level security;
drop policy if exists planner_board_moves_read on public.planner_board_moves;
create policy planner_board_moves_read on public.planner_board_moves for select to authenticated
  using ((select public.planner_staff()) and exists (select 1 from public.project_tasks t where t.id = task_id));

revoke all on public.planner_board_columns, public.planner_directions, public.planner_day_items, public.planner_board_moves from anon;
revoke truncate, references, trigger on public.planner_board_columns, public.planner_directions, public.planner_day_items, public.planner_board_moves from authenticated;
grant select, insert, update, delete on public.planner_board_columns, public.planner_directions, public.planner_day_items to authenticated;
revoke insert, update, delete on public.planner_board_moves from authenticated;
grant select on public.planner_board_moves to authenticated;

-- изменения — в реальном времени (публикации нет на временном Postgres проб)
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['planner_board_columns', 'planner_directions', 'planner_day_items'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

commit;
