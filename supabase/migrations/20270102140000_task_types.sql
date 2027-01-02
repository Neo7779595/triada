-- Типы задач и точный учёт времени (план и макеты утверждены владельцем 02.01.2027).
--   * Тип — одно поле у задачи: «Монтаж», «Съёмка», «Дизайн»… Список свой у каждого агентства; создаёт тип любой, кто ставит задачи,
--     правят, объединяют и убирают в архив владелец и директор. Тип необязателен: «Без типа» остаётся видимым.
--   * Не указан — база подбирает по названию (task_type_guess). Человек выбрал сам или сам снял — type_auto = false, не подбираем.
--   * task_spans — кто и сколько держал задачу: ждёт начала, в работе, утверждаем мы, утверждает клиент. Пишет сама база при каждой
--     смене статуса, проверяющего или исполнителя. Согласие клиента, отмеченное сотрудником, — всё равно время клиента (review_kind).
--   * task_runs — отрезки работы. Сумма отрезков задачи всегда равна приросту project_tasks.time_spent: их пишет тот же триггер.
--   * Отрезок длиннее 8 часов похож на забытый таймер: в расчёты не идёт, пока человек не подтвердит время (task_time_fix).
--   * Старые задачи не пересчитываются: у них нет полного журнала. Замеры начинаются с задач, поставленных после этой миграции.
-- Повторный запуск не падает.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- ═══ Типы ═══
create table if not exists public.task_types (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  name text not null check (btrim(name) <> '' and char_length(name) <= 40),
  icon text not null default 'tag' check (icon ~ '^[a-z]{2,10}$'),
  color text not null default '#8fb4ff' check (color ~ '^#[0-9a-f]{6}$'),
  unit text check (unit in ('video', 'layout', 'script', 'post', 'photo', 'page', 'day')),
  words text[] not null default '{}',
  idx integer not null default 100,
  archived_at timestamptz,
  merged_into uuid references public.task_types(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now());
create unique index if not exists task_types_name_once on public.task_types (agency_id, lower(btrim(name))) where archived_at is null;
create index if not exists task_types_merged_idx on public.task_types (merged_into) where merged_into is not null;
create index if not exists task_types_author_idx on public.task_types (created_by) where created_by is not null;
comment on column public.task_types.unit is 'За что считать время: за ролик, макет, сценарий… Пусто — за задачу';
comment on column public.task_types.words is 'Начала слов, по которым тип подбирается к названию задачи';

alter table public.project_tasks add column if not exists type_id uuid references public.task_types(id) on delete set null;
alter table public.project_tasks add column if not exists qty integer not null default 1;
alter table public.project_tasks add column if not exists type_auto boolean not null default true;
alter table public.project_tasks drop constraint if exists project_tasks_qty_ok;
alter table public.project_tasks add constraint project_tasks_qty_ok check (qty between 1 and 999);
create index if not exists project_tasks_type_idx on public.project_tasks (type_id) where type_id is not null;
comment on column public.project_tasks.type_auto is 'true — тип подобран по названию; false — человек выбрал или снял сам';

-- ═══ Журналы ═══
create table if not exists public.task_spans (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.project_tasks(id) on delete cascade,
  state text not null check (state in ('wait', 'work', 'us', 'client')),
  who uuid references public.profiles(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  next text check (next in ('wait', 'work', 'us', 'client', 'done')),
  first boolean not null default false,
  check (ended_at is null or ended_at >= started_at));
create unique index if not exists task_spans_open_once on public.task_spans (task_id) where ended_at is null;
create index if not exists task_spans_task_idx on public.task_spans (task_id, started_at);
create index if not exists task_spans_who_idx on public.task_spans (who) where who is not null;
comment on column public.task_spans.first is 'Отрезок открыт при создании задачи: журнал этой задачи полный';

create table if not exists public.task_runs (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.project_tasks(id) on delete cascade,
  who uuid references public.profiles(id) on delete set null,
  started_at timestamptz not null,
  sec integer not null,
  sec_was integer,
  checked_by uuid references public.profiles(id) on delete set null,
  checked_at timestamptz);
create index if not exists task_runs_task_idx on public.task_runs (task_id);
create index if not exists task_runs_time_idx on public.task_runs (started_at);
create index if not exists task_runs_who_idx on public.task_runs (who) where who is not null;
create index if not exists task_runs_checked_idx on public.task_runs (checked_by) where checked_by is not null;
comment on column public.task_runs.sec_was is 'Сколько натикал таймер до поправки человеком';

create table if not exists public.work_norms (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  hours integer not null check (hours between 10 and 300),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now());
create index if not exists work_norms_agency_idx on public.work_norms (agency_id);
create index if not exists work_norms_author_idx on public.work_norms (updated_by) where updated_by is not null;
comment on table public.work_norms is 'Норма часов чистой работы в месяц; нет строки — 120';

-- ═══ Кто что видит ═══
alter table public.task_types enable row level security;
alter table public.task_spans enable row level security;
alter table public.task_runs enable row level security;
alter table public.work_norms enable row level security;
revoke all on public.task_types, public.task_spans, public.task_runs, public.work_norms from anon, authenticated;
grant select on public.task_types, public.task_spans, public.task_runs, public.work_norms to authenticated;
grant all on public.task_types, public.task_spans, public.task_runs, public.work_norms to service_role;
drop policy if exists task_types_read on public.task_types;
create policy task_types_read on public.task_types for select to authenticated using (agency_id = (select public.my_agency()) and (select public.planner_staff()));
-- журналы открыты вместе с задачей: подзапрос идёт с правами спрашивающего
drop policy if exists task_spans_read on public.task_spans;
create policy task_spans_read on public.task_spans for select to authenticated using ((select public.planner_staff()) and exists (select 1 from public.project_tasks t where t.id = task_spans.task_id and t.agency_id = (select public.my_agency())));
drop policy if exists task_runs_read on public.task_runs;
create policy task_runs_read on public.task_runs for select to authenticated using ((select public.planner_staff()) and exists (select 1 from public.project_tasks t where t.id = task_runs.task_id and t.agency_id = (select public.my_agency()))
  and ((select public.planner_manager()) or who = (select auth.uid())));
drop policy if exists work_norms_read on public.work_norms;
create policy work_norms_read on public.work_norms for select to authenticated using (agency_id = (select public.my_agency()) and ((select public.planner_manager()) or member_id = (select auth.uid())));
do $$ declare t text; begin
  foreach t in array array['task_types', 'task_spans', 'task_runs', 'work_norms'] loop
    execute format('drop trigger if exists agency_frozen_guard on public.%I', t);
    execute format('create trigger agency_frozen_guard before insert or update or delete on public.%I for each statement execute function public.agency_frozen_guard()', t);
  end loop;
end $$;

-- ═══ Подбор типа по названию ═══ то же правило в кабинете (ttGuess): длиннее совпавшее начало слова — точнее тип
create or replace function public._tt_norm(p text) returns text language sql immutable set search_path to 'pg_catalog' as $$
  select translate(lower(coalesce(p, '')), 'ё‘’ʻʼ`', 'е''''''''''') $$;
create or replace function public.task_type_guess(p_agency uuid, p_title text) returns uuid language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  with n as (select ' ' || regexp_replace(public._tt_norm(p_title), '[^a-zа-яўқғҳ0-9'']+', ' ', 'g') || ' ' as s),
  w as (select t.id, t.idx, ' ' || btrim(regexp_replace(public._tt_norm(x), '[^a-zа-яўқғҳ0-9'']+', ' ', 'g')) as w
          from public.task_types t cross join lateral unnest(t.words || t.name) x
         where t.agency_id = p_agency and t.archived_at is null)
  select w.id from w, n where char_length(w.w) >= 4 and position(w.w in n.s) > 0
   order by char_length(w.w) desc, position(w.w in n.s), w.idx, w.id limit 1 $$;

-- «Смонтировать 3 ролика» → 3; то же правило в кабинете (tktCount)
create or replace function public._tt_count(p_title text, p_unit text) returns int language sql immutable set search_path to 'pg_catalog' as $$
  select greatest(1, coalesce(nullif(substring(lower(coalesce(p_title, '')) from '(?:^|\s)(\d{1,3})\s+(?:[а-яёa-z-]+\s+)?(?:' || (case p_unit
    when 'video' then 'ролик|рилс|reels|видео|клип' when 'layout' then 'макет|баннер|обложк|карточ|креатив' when 'script' then 'сценар' when 'post' then 'пост|публикац'
    when 'photo' then 'фото' when 'page' then 'страниц' when 'day' then 'день|дня|дней' end) || ')'), '')::int, 1)) $$;
create or replace function public._task_types_seed(p_agency uuid) returns void language sql security definer set search_path to 'public', 'pg_temp' as $$
  insert into public.task_types (agency_id, name, icon, color, unit, words, idx)
  select p_agency, v.name, v.icon, v.color, v.unit, v.words, v.idx from (values
    ('Съёмка',       'shoot', '#ff8fa3', null,     array['съемк', 'съемоч', 'отснят', 'снять', 'фотосес', 'suratga', 'syomka', 'shoot'], 10),
    ('Монтаж',       'cut',   '#ffb066', 'video',  array['монтаж', 'смонтир', 'видеомонтаж', 'montaj', 'edit video'], 20),
    ('Дизайн',       'des',   '#c9a2ff', 'layout', array['дизайн', 'макет', 'баннер', 'обложк', 'логотип', 'карточк', 'креатив', 'dizayn', 'banner', 'design'], 30),
    ('Сценарий',     'scr',   '#35e6c4', 'script', array['сценар', 'ssenariy', 'script'], 40),
    ('Контент-план', 'plan',  '#8fb4ff', null,     array['контент план', 'контентплан', 'темы и рубрик', 'kontent reja', 'content plan'], 50),
    ('Публикация',   'pub',   '#7fd4ff', null,     array['публикац', 'опубликов', 'выложить', 'запостить', 'nashr', 'publish'], 60),
    ('Отчёт',        'rep',   '#6fe08f', null,     array['отчет', 'hisobot', 'report'], 70),
    ('Озвучка',      'voi',   '#d8dee9', null,     array['озвуч', 'диктор', 'ovozlashtir', 'voiceover'], 80)
  ) v(name, icon, color, unit, words, idx)
  where not exists (select 1 from public.task_types t where t.agency_id = p_agency) $$;
create or replace function public.agencies_task_types() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin perform public._task_types_seed(new.id); return null; end $$;
drop trigger if exists agencies_task_types on public.agencies;
create trigger agencies_task_types after insert on public.agencies for each row execute function public.agencies_task_types();
select public._task_types_seed(a.id) from public.agencies a;

-- ═══ Тип у задачи ═══ имя по алфавиту после project_tasks_agency_guard: агентство задачи к этому времени уже проставлено
create or replace function public.project_tasks_type() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare r record; n int := 0;
begin
  new.qty := greatest(1, least(999, coalesce(new.qty, 1)));
  new.type_auto := coalesce(new.type_auto, true);
  if tg_op = 'UPDATE' and new.type_id is not distinct from old.type_id and new.agency_id is not distinct from old.agency_id then return new; end if;
  if tg_op = 'INSERT' and new.type_id is null and new.type_auto then
    new.type_id := public.task_type_guess(new.agency_id, new.title);
    if new.qty = 1 and new.type_id is not null then new.qty := public._tt_count(new.title, (select y.unit from public.task_types y where y.id = new.type_id)); end if;
    return new;
  end if;
  while new.type_id is not null and n < 5 loop
    select t.agency_id, t.archived_at, t.merged_into into r from public.task_types t where t.id = new.type_id;
    if r.agency_id is distinct from new.agency_id then
      if tg_op = 'UPDATE' and new.type_id is not distinct from old.type_id then new.type_id := null; return new; end if;   -- задача ушла в другое агентство
      raise exception 'task_type_wrong';
    end if;
    exit when r.archived_at is null;
    new.type_id := r.merged_into; n := n + 1;                 -- объединённый тип ведёт к новому, просто архивный — «Без типа»
  end loop;
  return new;
end $$;
drop trigger if exists project_tasks_type on public.project_tasks;
create trigger project_tasks_type before insert or update of type_id, qty, type_auto, project_id, agency_id on public.project_tasks for each row execute function public.project_tasks_type();

-- ═══ Запись журналов ═══ после всех правил строки: пишем то, что в базе действительно сохранилось
create or replace function public._task_state(p_status text, p_kind text) returns text language sql immutable set search_path to 'pg_catalog' as $$
  select case p_status when 'wait' then 'wait' when 'active' then 'work' when 'review' then case when p_kind = 'client' then 'client' else 'us' end end $$;
-- уволенный и удалённый из базы сотрудник остаётся в списке задачи номером: в журнал пишем только тех, кто есть
create or replace function public._task_who(p uuid) returns uuid language sql stable security definer set search_path to 'public', 'pg_temp' as $$ select x.id from public.profiles x where x.id = p $$;
create or replace function public.project_tasks_zlog() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare s0 text; s1 text; w0 uuid; w1 uuid; d int; t0 timestamptz := now(); te timestamptz;
begin
  s1 := public._task_state(new.status, new.review_kind);
  w1 := case when s1 in ('wait', 'work') then coalesce(new.assignee_id, public._planner_uuid(new.assignees->>0)) when s1 = 'us' then new.review_by end;
  if tg_op = 'INSERT' then
    if s1 is not null then insert into public.task_spans (task_id, state, who, started_at, first) values (new.id, s1, public._task_who(w1), t0, true); end if;
    return null;
  end if;
  s0 := public._task_state(old.status, old.review_kind);
  w0 := case when s0 in ('wait', 'work') then coalesce(old.assignee_id, public._planner_uuid(old.assignees->>0)) when s0 = 'us' then old.review_by end;
  if s0 is distinct from s1 or w0 is distinct from w1 then
    update public.task_spans set ended_at = greatest(t0, started_at), next = coalesce(s1, 'done') where task_id = new.id and ended_at is null returning ended_at into te;
    -- ждали чужую запись — прежний отрезок мог закрыться позже нашего начала: новый идёт ровно от его конца
    if s1 is not null then insert into public.task_spans (task_id, state, who, started_at) values (new.id, s1, public._task_who(w1), greatest(t0, te)); end if;
  end if;
  d := coalesce(new.time_spent, 0) - coalesce(old.time_spent, 0);
  if d <> 0 and coalesce(current_setting('triada.time_fix', true), '') <> '1' then
    insert into public.task_runs (task_id, who, started_at, sec)
    values (new.id, public._task_who(coalesce(old.timer_by, old.assignee_id, public._planner_uuid(old.assignees->>0))), coalesce(old.timer_started, t0 - make_interval(secs => greatest(d, 0))), d);
  end if;
  return null;
exception when others then
  raise warning 'task log % not written: %', new.id, sqlerrm;      -- статус задачи важнее журнала
  return null;
end $$;
drop trigger if exists project_tasks_zlog on public.project_tasks;
create trigger project_tasks_zlog after insert or update on public.project_tasks for each row execute function public.project_tasks_zlog();

-- ═══ Действия ═══
-- новый тип: любой, кто ставит задачи. Такое имя уже есть — отдаём его, второго не заводим
create or replace function public.task_type_add(p_name text, p_unit text default null, p_icon text default null, p_color text default null) returns public.task_types
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare ag uuid := public.my_agency(); nm text := left(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), 40); r public.task_types;
begin
  if ag is null or not public.planner_staff() then raise exception 'task_type_denied' using errcode = '42501'; end if;
  if nm = '' then raise exception 'task_type_no_name'; end if;
  perform pg_advisory_xact_lock(hashtextextended('task_types:' || ag::text, 0));
  select * into r from public.task_types t where t.agency_id = ag and t.archived_at is null and public._tt_norm(btrim(t.name)) = public._tt_norm(nm) limit 1;
  if found then return r; end if;
  if (select count(*) from public.task_types t where t.agency_id = ag and t.archived_at is null) >= 60 then raise exception 'task_type_many'; end if;
  insert into public.task_types (agency_id, name, unit, icon, color, idx, created_by)
  values (ag, nm, nullif(p_unit, ''), coalesce(nullif(p_icon, ''), 'tag'), coalesce(nullif(lower(p_color), ''), '#8fb4ff'),
          coalesce((select max(idx) from public.task_types t where t.agency_id = ag), 0) + 10, auth.uid()) returning * into r;
  return r;
end $$;

create or replace function public.task_type_save(p_id uuid, p_patch jsonb) returns public.task_types
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare r public.task_types; nm text;
begin
  if not public.planner_manager() then raise exception 'task_type_denied' using errcode = '42501'; end if;
  select * into r from public.task_types t where t.id = p_id and t.agency_id = public.my_agency() and t.merged_into is null for update;
  if not found then raise exception 'task_type_wrong'; end if;
  nm := case when p_patch ? 'name' then left(regexp_replace(btrim(coalesce(p_patch->>'name', '')), '\s+', ' ', 'g'), 40) else r.name end;
  if nm = '' then raise exception 'task_type_no_name'; end if;
  if (not p_patch ? 'archived' or not (p_patch->>'archived')::boolean) and exists (select 1 from public.task_types t
       where t.agency_id = r.agency_id and t.id <> r.id and t.archived_at is null and public._tt_norm(btrim(t.name)) = public._tt_norm(nm)) then raise exception 'task_type_exists'; end if;
  update public.task_types t set name = nm,
    unit  = case when p_patch ? 'unit' then nullif(p_patch->>'unit', '') else t.unit end,
    icon  = coalesce(nullif(p_patch->>'icon', ''), t.icon),
    color = coalesce(nullif(lower(p_patch->>'color'), ''), t.color),
    idx   = coalesce((p_patch->>'idx')::int, t.idx),
    archived_at = case when p_patch ? 'archived' then case when (p_patch->>'archived')::boolean then coalesce(t.archived_at, now()) end else t.archived_at end
   where t.id = r.id returning * into r;
  return r;
end $$;

-- объединить: задачи, время и слова подбора переходят в другой тип
create or replace function public.task_type_merge(p_from uuid, p_to uuid) returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare a public.task_types; b public.task_types; n int;
begin
  if not public.planner_manager() then raise exception 'task_type_denied' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_from = p_to then raise exception 'task_type_wrong'; end if;
  perform 1 from public.task_types t where t.id in (p_from, p_to) order by t.id for update;
  select * into a from public.task_types t where t.id = p_from and t.agency_id = public.my_agency() and t.merged_into is null;
  if not found then raise exception 'task_type_wrong'; end if;
  select * into b from public.task_types t where t.id = p_to and t.agency_id = public.my_agency() and t.archived_at is null;
  if not found then raise exception 'task_type_wrong'; end if;
  update public.project_tasks t set type_id = b.id where t.type_id = a.id;
  get diagnostics n = row_count;
  update public.task_types t set words = (select coalesce(array_agg(distinct x), '{}') from unnest(b.words || a.words || public._tt_norm(a.name)) x) where t.id = b.id;
  update public.task_types t set merged_into = b.id where t.merged_into = a.id;
  update public.task_types t set merged_into = b.id, archived_at = coalesce(t.archived_at, now()) where t.id = a.id;
  return n;
end $$;

-- «Обычно»: середина замеров за полгода. Меньше 5 — пусто: на таком числе вывод случаен. Забытые таймеры в замеры не идут
create or replace function public.task_type_stats() returns table (type_id uuid, tasks bigint, mine bigint, measured bigint, usual_sec integer, usual_days numeric)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  with t as (select t.id, t.type_id, t.qty, t.status, t.completed_at, t.created_by, t.created_at, t.time_spent from public.project_tasks t
              where t.agency_id = public.my_agency() and t.type_id is not null and public.planner_staff()),
  r as (select r.task_id, sum(r.sec) sec, bool_or(r.sec > 28800 and r.checked_at is null) forgot from public.task_runs r join t on t.id = r.task_id group by 1),
  s as (select s.task_id, bool_or(s.first) whole, sum(extract(epoch from s.ended_at - s.started_at)) sec from public.task_spans s join t on t.id = s.task_id group by 1),
  m as (select t.type_id, r.sec::numeric / t.qty as unit_sec, s.sec / 86400 as days from t join r on r.task_id = t.id join s on s.task_id = t.id
         where t.status = 'done' and t.completed_at > now() - interval '180 days' and s.whole and not r.forgot and r.sec = t.time_spent and r.sec >= 60)
  select t.type_id, count(*), count(*) filter (where t.created_by = auth.uid() and t.created_at > now() - interval '90 days'),
         coalesce(max(q.n), 0), max(q.sec), max(q.days)
    from t left join (select m.type_id, count(*) n, case when count(*) >= 5 then round(percentile_cont(0.5) within group (order by m.unit_sec))::int end sec,
                             case when count(*) >= 5 then round(percentile_cont(0.5) within group (order by m.days)::numeric, 1) end days from m group by 1) q on q.type_id = t.type_id
   group by t.type_id $$;

-- сколько ушло на самом деле: человек поправляет итог названных отрезков вниз или подтверждает как есть. Вверх нельзя: время берётся только из таймера.
-- Свои отрезки — любой, чужие — владелец, директор и ведущий проекта. Отрезки — одной задачи. Возвращает новое время задачи
create or replace function public.task_time_fix(p_runs bigint[], p_sec integer) returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare t public.project_tasks%rowtype; uid uuid := auth.uid(); r record; l record; cut int; take int; want int; have int; pr record; was int; total int; tid uuid;
begin
  if uid is null or not public.planner_staff() then raise exception 'not_authenticated'; end if;
  select min(x.task_id::text)::uuid into tid from public.task_runs x where x.id = any(p_runs);
  select * into t from public.project_tasks x where x.id = tid and x.agency_id = public.my_agency() for update;
  if not found or exists (select 1 from public.task_runs x where x.id = any(p_runs) and x.task_id <> tid) then raise exception 'task_not_found'; end if;
  select p.lead_id, p.leads into pr from public.projects p where p.id = t.project_id;
  if exists (select 1 from public.task_runs x where x.id = any(p_runs) and x.who is distinct from uid)
     and not (public.planner_manager() or coalesce(pr.lead_id = uid, false) or coalesce(pr.leads @> to_jsonb(uid::text), false)) then raise exception 'no_edit_permission'; end if;
  select coalesce(sum(x.sec), 0) into was from public.task_runs x where x.id = any(p_runs) and x.sec > 0;
  if p_sec is null or p_sec < 0 or p_sec > was then raise exception 'task_time_range'; end if;
  cut := was - p_sec; total := coalesce(t.time_spent, 0) - cut;
  if total < 0 then raise exception 'task_time_range'; end if;
  perform set_config('triada.time_fix', '1', true);
  for r in select * from public.task_runs x where x.id = any(p_runs) and x.sec > 0 order by x.sec desc, x.id loop
    take := least(cut, r.sec); cut := cut - take; want := r.sec - take;
    update public.task_runs x set sec = want, sec_was = case when take > 0 then coalesce(x.sec_was, x.sec) else x.sec_was end, checked_at = now(), checked_by = uid where x.id = r.id;
    continue when take = 0;
    -- тот же отрезок в общем журнале, по нему считают KPI и «Сводка»: укорачиваем с конца, проект строки не трогаем. Часы браузера могут отставать,
    -- поэтому «тот же» — строка, которая лежит на нашем отрезке больше чем наполовину
    have := 0;
    for l in select g.id, g.seconds, g.started_at from public.time_logs g where g.kind = 'work' and g.task_id = t.id and g.member_id is not distinct from r.who and g.seconds > 0
                and extract(epoch from least(g.started_at + make_interval(secs => g.seconds), r.started_at + make_interval(secs => r.sec)) - greatest(g.started_at, r.started_at)) * 2 > g.seconds
              order by g.started_at, g.id loop
      if have + l.seconds > want then
        if want - have > 0 then update public.time_logs g set seconds = want - have where g.id = l.id; else delete from public.time_logs g where g.id = l.id; end if;
        have := want;
      else have := have + l.seconds; end if;
    end loop;
  end loop;
  if total <> coalesce(t.time_spent, 0) then update public.project_tasks x set time_spent = total where x.id = t.id; end if;
  perform set_config('triada.time_fix', '', true);
  return total;
end $$;
-- строка журнала от браузера пришла после поправки: больше исправленного времени она не принесёт
create or replace function public.time_logs_fixed() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare r record; have int;
begin
  if new.kind is distinct from 'work' or new.task_id is null or new.started_at is null or coalesce(new.seconds, 0) <= 0 then return new; end if;
  select x.started_at, x.sec, x.sec_was into r from public.task_runs x where x.task_id = new.task_id and x.who is not distinct from new.member_id and x.sec_was is not null
     and extract(epoch from least(new.started_at + make_interval(secs => new.seconds), x.started_at + make_interval(secs => x.sec_was)) - greatest(new.started_at, x.started_at)) * 2 > new.seconds
   order by x.id desc limit 1;
  if not found then return new; end if;
  select coalesce(sum(g.seconds), 0) into have from public.time_logs g where g.kind = 'work' and g.task_id = new.task_id and g.member_id is not distinct from new.member_id
     and g.started_at >= r.started_at - interval '10 minutes' and g.started_at < r.started_at + make_interval(secs => r.sec_was);
  new.seconds := least(new.seconds, r.sec - have);
  if new.seconds <= 0 then return null; end if;
  return new;
end $$;
drop trigger if exists time_logs_fixed on public.time_logs;
create trigger time_logs_fixed before insert on public.time_logs for each row execute function public.time_logs_fixed();

create or replace function public.work_norm_set(p_member uuid, p_hours integer) returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if not coalesce((select p.role = 'agency_owner' and p.archived_at is null from public.profiles p where p.id = auth.uid()), false) then raise exception 'work_norm_denied' using errcode = '42501'; end if;
  if p_hours is null or p_hours not between 10 and 300 then raise exception 'work_norm_range'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_member and p.agency_id = public.my_agency() and p.role in ('agency_owner', 'member')) then raise exception 'work_norm_member'; end if;
  insert into public.work_norms (member_id, agency_id, hours, updated_by, updated_at) values (p_member, public.my_agency(), p_hours, auth.uid(), now())
  on conflict (member_id) do update set hours = excluded.hours, agency_id = excluded.agency_id, updated_by = excluded.updated_by, updated_at = now();
  return p_hours;
end $$;

-- ═══ Тип проходит через создание, правку и повтор ═══ (остальное в функциях прежнее)
create or replace function public.create_project_task(payload jsonb)
 returns setof project_tasks
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid; v_agency uuid; v_project_agency uuid; v_project_lead uuid;
  v_project_leads jsonb; v_role text; v_perm_edit boolean; v_is_lead boolean; v_project_id uuid;
  v_director boolean;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select role, agency_id, coalesce(is_director, false) into v_role, v_agency, v_director
    from profiles where id = v_uid and archived_at is null;
  if v_role is null then raise exception 'no_profile'; end if;
  if v_role = 'client' then raise exception 'no_edit_permission'; end if;
  v_project_id := (payload->>'project_id')::uuid;
  select agency_id, lead_id, leads into v_project_agency, v_project_lead, v_project_leads
    from projects where id = v_project_id;
  if v_project_agency is null then raise exception 'project_not_found'; end if;
  if v_role <> 'superadmin' and v_project_agency is distinct from v_agency then
    raise exception 'wrong_agency';
  end if;
  if v_role not in ('superadmin','agency_owner') and not coalesce(public.can_see_project(v_project_id), false) then
    raise exception 'project_out_of_scope';
  end if;
  v_is_lead := coalesce(v_project_lead = v_uid, false) or coalesce(v_project_leads @> to_jsonb(v_uid::text), false);
  -- директор правит задачи, как владелец: кабинет и так показывает ему всё
  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead or v_director
    or coalesce(((select permissions from profiles where id = v_uid) #>> array['projects','edit'])::boolean, false), false);
  if not v_perm_edit then raise exception 'no_edit_permission'; end if;
  if payload ? 'assignees' and jsonb_typeof(payload->'assignees') not in ('array','null') then
    raise exception 'assignees_not_array';
  end if;
  if (nullif(payload->>'assignee_id','') is not null
        and not exists (select 1 from profiles pr where pr.id = (payload->>'assignee_id')::uuid and pr.agency_id = v_project_agency))
     or (jsonb_typeof(payload->'assignees') = 'array' and exists (
        select 1 from jsonb_array_elements_text(payload->'assignees') a
        where not exists (select 1 from profiles pr where pr.id::text = a and pr.agency_id = v_project_agency))) then
    raise exception 'assignee_wrong_agency';
  end if;
  if nullif(payload->>'stage_id','') is not null then
    if not exists (select 1 from project_stages s where s.id = (payload->>'stage_id')::uuid and s.project_id = v_project_id) then
      raise exception 'stage_wrong_project';
    end if;
  end if;
  return query
  insert into project_tasks (project_id, stage_id, title, status, assignee_id, assignees, due_date, due_time, idx, subtasks, difficulty, priority, timer_started, review_started, attachments, created_by, description, type_id, qty, type_auto)
  values (
    v_project_id,
    nullif(payload->>'stage_id','')::uuid,
    coalesce(payload->>'title',''),
    coalesce(payload->>'status','wait'),
    nullif(payload->>'assignee_id','')::uuid,
    case when jsonb_typeof(payload->'assignees') = 'array' then payload->'assignees' else '[]'::jsonb end,
    nullif(payload->>'due_date','')::date,
    nullif(payload->>'due_time',''),
    coalesce((payload->>'idx')::int, 0),
    coalesce(payload->'subtasks','[]'::jsonb),
    nullif(payload->>'difficulty',''),
    nullif(payload->>'priority',''),
    nullif(payload->>'timer_started','')::timestamptz,
    nullif(payload->>'review_started','')::timestamptz,
    coalesce(payload->'attachments','[]'::jsonb),
    v_uid,                                           -- автор — всегда тот, кто создаёт
    nullif(payload->>'description',''),
    nullif(payload->>'type_id','')::uuid,
    coalesce(nullif(payload->>'qty','')::int, 1),
    not payload ? 'type_id'                           -- тип передан (даже пустой) — решил человек, по названию не подбираем
  )
  returning *;
end;
$function$;

create or replace function public.update_project_task(task_id uuid, patch jsonb)
 returns setof public.project_tasks
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid; v_agency uuid; v_role text; v_project_agency uuid; v_project_lead uuid;
  v_project_leads jsonb; v_is_lead boolean; v_perm_edit boolean; v_project_id uuid;
  v_director boolean;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select role, agency_id, coalesce(is_director, false) into v_role, v_agency, v_director
    from profiles where id = v_uid and archived_at is null;
  if v_role is null then raise exception 'no_profile'; end if;
  if v_role = 'client' then raise exception 'no_edit_permission'; end if;

  select project_id into v_project_id from project_tasks where id = task_id;
  if v_project_id is null then raise exception 'task_not_found'; end if;

  select agency_id, lead_id, leads into v_project_agency, v_project_lead, v_project_leads
    from projects where id = v_project_id;
  if v_project_agency is null then raise exception 'project_not_found'; end if;
  if v_role <> 'superadmin' and v_project_agency is distinct from v_agency then
    raise exception 'wrong_agency';
  end if;

  v_is_lead := coalesce(v_project_lead = v_uid, false) or coalesce(v_project_leads @> to_jsonb(v_uid::text), false);

  -- директор правит задачи, как владелец: кабинет и так показывает ему всё
  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead or v_director
    or coalesce(((select permissions from profiles where id = v_uid) #>> array['projects','edit'])::boolean, false), false);
  -- вне своей области проекта права правки нет; путь исполнителя ниже остаётся
  if v_perm_edit and v_role not in ('superadmin','agency_owner') and not coalesce(public.can_see_project(v_project_id), false) then
    v_perm_edit := false;
  end if;

  -- assignee может двигать статус/таймеры/подзадачи + прикреплять материалы к своей задаче.
  -- review_by / review_kind в этом же списке: на утверждение задачу отправляет
  -- именно исполнитель, и он же указывает, кто проверяет. timer_plan_sec — длина помидора в секундах, часть таймера.
  if not v_perm_edit then
    declare
      v_assignee uuid;
      v_assignees jsonb;
      v_only_own_fields boolean;
    begin
      select assignee_id, assignees into v_assignee, v_assignees from project_tasks where id = task_id;
      -- исполнитель — первый (assignee_id) или любой из assignees; у задачи без
      -- исполнителя таких нет, и править её без права правки нельзя
      if v_assignee is distinct from v_uid and not coalesce(v_assignees @> to_jsonb(v_uid::text), false) then
        raise exception 'no_edit_permission';
      end if;
      v_only_own_fields := (
        (select bool_and(k in ('status','time_spent','timer_started','timer_plan_sec','review_spent','review_started','completed_at','subtasks','attachments','review_by','review_kind','type_id','qty'))
         from jsonb_object_keys(patch) k)
      );
      if not v_only_own_fields then raise exception 'assignee_can_only_change_status_and_timers'; end if;
    end;
  end if;

  -- Проверяющий должен быть из того же агентства: иначе ссылкой на чужой профиль
  -- можно было бы отправить уведомление за пределы своей команды.
  if patch ? 'review_by' and nullif(patch->>'review_by','') is not null then
    if not exists (select 1 from profiles pr where pr.id = (patch->>'review_by')::uuid and pr.agency_id = v_project_agency) then
      raise exception 'review_by_wrong_agency';
    end if;
  end if;

  -- Исполнители: список — только массивом; новые — только из агентства проекта.
  -- Уже стоящих не перепроверяем, чтобы давний исполнитель не мешал сохранению.
  if patch ? 'assignees' and jsonb_typeof(patch->'assignees') not in ('array','null') then
    raise exception 'assignees_not_array';
  end if;
  if (patch ? 'assignee_id' and nullif(patch->>'assignee_id','') is not null
        and (patch->>'assignee_id')::uuid is distinct from (select t.assignee_id from project_tasks t where t.id = task_id)
        and not exists (select 1 from profiles pr where pr.id = (patch->>'assignee_id')::uuid and pr.agency_id = v_project_agency))
     or (jsonb_typeof(patch->'assignees') = 'array' and exists (
        select 1 from jsonb_array_elements_text(patch->'assignees') a
        where not coalesce((select t.assignees from project_tasks t where t.id = task_id) @> to_jsonb(a), false)
          and not exists (select 1 from profiles pr where pr.id::text = a and pr.agency_id = v_project_agency))) then
    raise exception 'assignee_wrong_agency';
  end if;

  -- Этап — только этого же проекта: иначе задачу можно было бы привязать к чужому этапу.
  if patch ? 'stage_id' and nullif(patch->>'stage_id','') is not null then
    if not exists (select 1 from project_stages s where s.id = (patch->>'stage_id')::uuid and s.project_id = v_project_id) then
      raise exception 'stage_wrong_project';
    end if;
  end if;

  return query
  update project_tasks set
    status = coalesce(nullif(patch->>'status',''), status),
    title = coalesce(nullif(patch->>'title',''), title),
    stage_id = case when patch ? 'stage_id'
                    then nullif(patch->>'stage_id','')::uuid
                    else stage_id end,
    assignee_id = case when patch ? 'assignee_id'
                       then nullif(patch->>'assignee_id','')::uuid
                       else assignee_id end,
    -- полный состав исполнителей; assignee_id остаётся первым из него
    assignees = case when patch ? 'assignees'
                     then (case when jsonb_typeof(patch->'assignees') = 'array' then patch->'assignees' else '[]'::jsonb end)
                     else assignees end,
    due_date = case when patch ? 'due_date'
                    then nullif(patch->>'due_date','')::date
                    else due_date end,
    due_time = case when patch ? 'due_time'
                    then nullif(patch->>'due_time','')
                    else due_time end,
    time_spent = case when patch ? 'time_spent'
                      then coalesce((patch->>'time_spent')::int, time_spent)
                      else time_spent end,
    timer_started = case when patch ? 'timer_started'
                          then nullif(patch->>'timer_started','')::timestamptz
                          else timer_started end,
    timer_plan_sec = case when patch ? 'timer_plan_sec'
                          then nullif(patch->>'timer_plan_sec','')::int
                          else timer_plan_sec end,
    review_spent = case when patch ? 'review_spent'
                        then coalesce((patch->>'review_spent')::bigint, review_spent)
                        else review_spent end,
    review_started = case when patch ? 'review_started'
                          then nullif(patch->>'review_started','')::timestamptz
                          else review_started end,
    review_by = case when patch ? 'review_by'
                     then nullif(patch->>'review_by','')::uuid
                     else review_by end,
    review_kind = case when patch ? 'review_kind'
                       then nullif(patch->>'review_kind','')
                       else review_kind end,
    completed_at = case when patch ? 'completed_at'
                        then nullif(patch->>'completed_at','')::timestamptz
                        else completed_at end,
    subtasks = case when patch ? 'subtasks' then coalesce(patch->'subtasks', subtasks) else subtasks end,
    difficulty = case when patch ? 'difficulty' then nullif(patch->>'difficulty','') else difficulty end,
    priority = case when patch ? 'priority' then nullif(patch->>'priority','') else priority end,
    attachments = case when patch ? 'attachments' then coalesce(patch->'attachments', attachments) else attachments end,
    description = case when patch ? 'description' then nullif(patch->>'description','') else description end,
    type_id = case when patch ? 'type_id' then nullif(patch->>'type_id','')::uuid else type_id end,
    type_auto = case when patch ? 'type_id' then false else type_auto end,
    qty = case when patch ? 'qty' then coalesce(nullif(patch->>'qty','')::int, 1) else qty end
  where id = task_id
  returning *;
end;
$function$;

create or replace function public.project_tasks_recur() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare rv uuid; tz text; today date; nxt date; col uuid; nid uuid; who text; prev text;
begin
  if tg_op = 'INSERT' then
    new.recur_next := null;
    new.recur_auto := coalesce(current_setting('planner.recur_insert', true), '') = '1';
    if new.recur is not null and new.project_id is not null and not public._project_repeats(new.project_id) then raise exception 'task_repeat_own_only'; end if;
    return new;
  end if;
  new.recur_next := old.recur_next;
  -- «следующий раз, созданный сам»: остаётся таким, пока его никто не правил
  new.recur_auto := old.recur_auto
    and (new.title, new.description, new.subtasks, new.attachments, new.due_date, new.due_time, new.priority, new.difficulty,
         new.direction_id, new.visibility, new.assignee_id, new.assignees, new.status, new.recur,
         new.time_spent, new.timer_started, new.board_column_id, new.review_by)
        is not distinct from
        (old.title, old.description, old.subtasks, old.attachments, old.due_date, old.due_time, old.priority, old.difficulty,
         old.direction_id, old.visibility, old.assignee_id, old.assignees, old.status, old.recur,
         old.time_spent, old.timer_started, old.board_column_id, old.review_by);
  -- повтор есть у дел агентства и у задач нашего проекта; проект клиента, снятая отметка или снятый срок — повтора нет
  if new.project_id is not null and (new.recur is null or new.due_date is null or not public._project_repeats(new.project_id)) then
    new.recur := null; new.recur_next := null; return new;
  end if;

  if old.status is distinct from 'done' and new.status = 'done' and new.recur is not null and new.due_date is not null
     and (new.recur_next is null or not exists (select 1 from public.project_tasks x where x.id = new.recur_next)) then
    tz := coalesce(new.recur->>'tz', 'Asia/Tashkent');
    begin today := (now() at time zone tz)::date;
    exception when others then today := (now() at time zone 'Asia/Tashkent')::date; end;
    nxt := public.planner_recur_next(new.recur, new.due_date, today);
    new.recur_next := null;
    col := case when nxt is null then null else public._planner_first_col(new.agency_id, 'wait') end;
    -- автор — действующий сотрудник того же агентства: уволенный или ушедший в другое агентство дела больше не ставит
    if col is not null and not exists (select 1 from public.profiles p where p.id = new.created_by and p.agency_id = new.agency_id
                                          and p.role in ('agency_owner', 'member') and p.archived_at is null) then
      col := null;
    end if;
    if col is not null then
      -- следующий раз пишется от имени автора дела: его правами база проверяет, кому он вправе ставить дела
      prev := current_setting('request.jwt.claim.sub', true);
      who := coalesce(new.created_by, auth.uid())::text;
      -- проверяющий задачи проекта остаётся и в следующий раз, пока он работает в агентстве (решение его снимает, поэтому смотрим прежнюю строку)
      if new.project_id is not null and coalesce(old.review_kind, new.review_kind) = 'pm' then
        rv := (select p.id from public.profiles p where p.id = coalesce(old.review_by, new.review_by) and p.agency_id = new.agency_id
                  and p.role in ('agency_owner', 'member') and p.archived_at is null);
      end if;
      begin
        perform set_config('request.jwt.claim.sub', who, true);
        perform set_config('planner.recur_insert', '1', true);
        insert into public.project_tasks (agency_id, project_id, stage_id, review_by, review_kind, title, description, subtasks, attachments,
                                          assignee_id, assignees, created_by, direction_id, visibility, priority, difficulty, due_date, due_time,
                                          recur, status, board_column_id, type_id, qty, type_auto)
        values (new.agency_id, new.project_id,
                -- тот же этап; его уже закрыли — текущий этап проекта
                case when new.project_id is null or new.stage_id is null then null else coalesce(
                  (select s.id from public.project_stages s where s.id = new.stage_id and s.project_id = new.project_id and s.status <> 'done'),
                  (select s.id from public.project_stages s where s.project_id = new.project_id and s.status = 'active' order by s.idx limit 1)) end,
                rv, case when rv is null then null else 'pm' end, new.title, new.description,
                coalesce((select jsonb_agg(case when jsonb_typeof(x) = 'object' then x || '{"done":false}'::jsonb else x end order by o)
                            from jsonb_array_elements(coalesce(new.subtasks, '[]'::jsonb)) with ordinality s(x, o)), '[]'::jsonb),
                coalesce(new.attachments, '[]'::jsonb), new.assignee_id, coalesce(new.assignees, '[]'::jsonb), new.created_by,
                (select d.id from public.planner_directions d where d.id = new.direction_id and d.archived_at is null),
                new.visibility, new.priority, new.difficulty, nxt, new.due_time, new.recur, 'wait', col, new.type_id, new.qty, new.type_auto)
        returning id into nid;
        new.recur_next := nid;
      exception when others then
        new.recur_next := null;                        -- «Готово» важнее следующего раза; причина — в журнал базы
        raise warning 'planner recur: next for % not created: %', new.id, sqlerrm;
      end;
      perform set_config('planner.recur_insert', '', true);
      perform set_config('request.jwt.claim.sub', coalesce(prev, ''), true);
    end if;
  elsif old.status = 'done' and new.status is distinct from 'done' and new.recur_next is not null then
    -- по следующему разу уже работали (время, план дня) — не трогаем
    delete from public.project_tasks t
     where t.id = new.recur_next and t.agency_id = new.agency_id and t.project_id is not distinct from new.project_id and t.status = 'wait' and t.recur_auto
       and coalesce(t.time_spent, 0) = 0 and not exists (select 1 from public.planner_day_items d where d.task_id = t.id);
    if not exists (select 1 from public.project_tasks x where x.id = new.recur_next) then new.recur_next := null; end if;
  end if;
  return new;
end $function$;

create or replace function public.project_tasks_time() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare t0 timestamptz := now(); uid uuid := auth.uid(); asg boolean; stop_at timestamptz; restart boolean;
begin
  -- поправка «сколько ушло на самом деле» (task_time_fix): меняется только итог, таймер ни при чём
  if tg_op = 'UPDATE' and coalesce(current_setting('triada.time_fix', true), '') = '1' then return new; end if;
  -- длина помидора: только при запуске или перезапуске таймера; пока идёт — прежняя; таймер стоит — длины нет
  if tg_op = 'UPDATE' then
    restart := new.timer_started is not null and new.timer_started is distinct from old.timer_started;
    if not restart and new.timer_started is not null then new.timer_plan_sec := old.timer_plan_sec; end if;
  end if;
  if new.timer_started is null then new.timer_plan_sec := null; end if;

  if new.project_id is not null then
    -- дело перенесли в проект: время — как было у дела, идущий отрезок закрываем как дело, дальше время ведёт проект
    if tg_op = 'UPDATE' and old.project_id is null then
      new.time_spent := coalesce(old.time_spent, 0); new.review_spent := coalesce(old.review_spent, 0);
      if old.timer_started is not null then
        stop_at := public._planner_stop_at(old.timer_started, old.timer_plan_sec, t0);
        new.time_spent := new.time_spent + floor(extract(epoch from (stop_at - old.timer_started)))::int;
        perform public._planner_log_work(null, new.id, coalesce(old.timer_by, old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
      end if;
      new.timer_started := null; new.timer_by := null; new.timer_plan_sec := null;
      return new;
    end if;
    -- задача проекта на помидоре: остановку (пауза, смена статуса, перезапуск) считает база — не больше плана
    if tg_op = 'UPDATE' and old.project_id is not null and old.timer_started is not null and old.timer_plan_sec is not null
       and (new.timer_started is null or new.timer_started is distinct from old.timer_started) then
      stop_at := public._planner_stop_at(old.timer_started, old.timer_plan_sec, t0);
      new.time_spent := coalesce(old.time_spent, 0) + floor(extract(epoch from (stop_at - old.timer_started)))::int;
      perform public._planner_log_work(new.project_id, new.id, coalesce(old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
    elsif tg_op = 'UPDATE' and old.timer_plan_sec is not null and new.timer_started is not distinct from old.timer_started then
      new.time_spent := coalesce(old.time_spent, 0);                       -- пока идёт помидор, время с клиента не меняется
    end if;
    -- помидор пошёл (или перезапущен) — по часам базы
    if new.timer_plan_sec is not null and new.timer_started is not null
       and (tg_op = 'INSERT' or new.timer_started is distinct from old.timer_started) then new.timer_started := t0; end if;
    return new;
  end if;

  asg := uid is not null and (new.assignee_id = uid or coalesce(new.assignees @> to_jsonb(uid::text), false));
  if tg_op = 'INSERT' then
    new.time_spent := 0; new.review_spent := 0;
    new.timer_started := case when new.timer_started is not null and new.status = 'active' and asg then t0 end;
    new.timer_by := case when new.timer_started is not null then uid end;
    if new.timer_started is null then new.timer_plan_sec := null; end if;
    new.review_started := case when new.status = 'review' then t0 end;
    if new.timer_by is not null then perform public._planner_timer_solo(new.timer_by, new.id); end if;
    return new;
  end if;
  if old.project_id is not null then                                        -- задачу проекта перенесли в дела агентства
    new.time_spent := coalesce(old.time_spent, 0); new.review_spent := coalesce(old.review_spent, 0);
    if old.timer_started is not null then                                   -- идущий отрезок — в проект, где он шёл
      stop_at := public._planner_stop_at(old.timer_started, old.timer_plan_sec, t0);
      new.time_spent := new.time_spent + floor(extract(epoch from (stop_at - old.timer_started)))::int;
      perform public._planner_log_work(old.project_id, new.id, coalesce(old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
    end if;
    new.timer_started := case when new.status = 'active' and old.timer_started is not null then t0 end;
    new.timer_by := case when new.timer_started is not null then coalesce(old.assignee_id, public._planner_uuid(old.assignees->>0)) end;
    if new.timer_by is null then new.timer_started := null; end if;
    new.timer_plan_sec := null;
    new.review_started := case when new.status = 'review' then t0 end;
    if new.timer_by is not null then perform public._planner_timer_solo(new.timer_by, new.id); end if;
    return new;
  end if;

  -- работа: вне «В работе» таймер не идёт; запускает только ответственный
  if new.status is distinct from 'active' then new.timer_started := null; new.timer_plan_sec := null; end if;
  if new.timer_started is not null and old.timer_started is null and not asg then new.timer_started := null; new.timer_plan_sec := null; end if;
  if new.timer_started is not null and old.timer_started is not null then                 -- идущий не перезапускаем
    new.timer_started := old.timer_started; new.timer_plan_sec := old.timer_plan_sec; end if;
  if old.timer_started is not null and new.timer_started is null then
    stop_at := public._planner_stop_at(old.timer_started, old.timer_plan_sec, t0);
    new.time_spent := coalesce(old.time_spent, 0) + floor(extract(epoch from (stop_at - old.timer_started)))::int;
    perform public._planner_log_work(null, new.id, coalesce(old.timer_by, old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
    new.timer_by := null; new.timer_plan_sec := null;
  else
    new.time_spent := coalesce(old.time_spent, 0);
    if new.timer_started is not null and old.timer_started is null then
      new.timer_started := t0; new.timer_by := uid;
      perform public._planner_timer_solo(uid, new.id);                     -- один таймер на человека
    else
      new.timer_by := old.timer_by;
    end if;
  end if;

  -- утверждение: пока дело на утверждении, время идёт, остановить его можно только сменой статуса
  if new.status = 'review' then
    new.review_started := coalesce(old.review_started, t0);
    new.review_spent := coalesce(old.review_spent, 0);
  else
    new.review_started := null;
    new.review_spent := coalesce(old.review_spent, 0)
      + case when old.review_started is not null then greatest(0, floor(extract(epoch from (least(t0, old.review_started + interval '30 days') - old.review_started))))::bigint else 0 end;
  end if;
  return new;
end $$;

-- служебное — не для кабинета
revoke all on function public._tt_norm(text), public.task_type_guess(uuid, text), public._task_types_seed(uuid), public.agencies_task_types(), public.project_tasks_type(), public._task_state(text, text), public._task_who(uuid), public._tt_count(text, text), public.time_logs_fixed(), public.project_tasks_zlog() from public, anon, authenticated;
revoke all on function public.task_type_add(text, text, text, text), public.task_type_save(uuid, jsonb), public.task_type_merge(uuid, uuid), public.task_type_stats(), public.task_time_fix(bigint[], integer), public.work_norm_set(uuid, integer) from public, anon;
grant execute on function public.task_type_add(text, text, text, text), public.task_type_save(uuid, jsonb), public.task_type_merge(uuid, uuid), public.task_type_stats(), public.task_time_fix(bigint[], integer), public.work_norm_set(uuid, integer) to authenticated;
grant execute on function public.task_type_guess(uuid, text) to service_role;
commit;
notify pgrst, 'reload schema';
