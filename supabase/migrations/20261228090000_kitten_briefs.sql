-- Сводки Нусайбы: каждый сам выбирает, о чём, в какие дни и во сколько ему писать, и куда — в кабинет или в Telegram.
--
-- kitten_briefs      — настройки человека; next_at — когда сводка выйдет в следующий раз.
-- kitten_brief_runs  — вышедшие сводки: данные на тот момент. Человек видит только свои.
-- Виды: plan — задачи на день по приоритетам; busy — кто чем занят; load — сколько задач у каждого и насколько сложных.
-- busy, load и чужие задачи в plan — только руководителю (planner_manager); право проверяем и при сохранении, и при сборке:
-- перестал быть директором — чужого не получит. Задачи читаются «от имени» получателя, его правилами (_planner_task_seen).
--
-- Собирает база: kitten_briefs_tick() раз в 5 минут (pg_cron). Опоздали больше чем на 3 часа (база стояла) — этот раз пропускаем.
-- Сказать нечего — сводка не выходит. В Telegram шлёт функция tg-planner: берёт готовое у kitten_briefs_claim(), отметка — в
-- deadline_reminders, как у прежней утренней сводки; не дошло по временной причине — отметка снимается и уйдёт в следующий заход.
-- Согласие на Telegram прежнее (planner_tg_optin): привязано к тому чату, который был в момент включения.
--
-- Прежняя утренняя сводка (planner_tg_claim) больше не нужна тем, у кого есть настройки: иначе пришло бы дважды. Кто её
-- включал — получает «План на день» каждый день в 09:00 с теми же разделами. Время — Ташкент. Повторный запуск безопасен.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.kitten_brief_owners (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.kitten_brief_owners is 'Кому уже завели первую сводку: удалил все — заново не заводим.';

create table if not exists public.kitten_briefs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  kind text not null check (kind in ('plan', 'busy', 'load')),
  days int[] not null check (cardinality(days) between 1 and 7 and days <@ array[1, 2, 3, 4, 5, 6, 7]),
  at_time time not null check (extract(minute from at_time)::int % 5 = 0 and extract(second from at_time) = 0),
  who text not null default 'me' check (who in ('me', 'team', 'pick')),
  people uuid[] not null default '{}' check (cardinality(people) <= 100),
  show text[] not null default '{over,today,prio}' check (show <@ array['over', 'today', 'prio', 'diff', 'stale']),
  to_cab boolean not null default true,
  to_tg boolean not null default false,
  is_on boolean not null default true,
  next_at timestamptz, last_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (to_cab or to_tg)
);
comment on table public.kitten_briefs is 'Сводки Нусайбы: о чём, когда и куда. Только через kitten_brief_*.';
create index if not exists kitten_briefs_due on public.kitten_briefs (next_at) where is_on;
create index if not exists kitten_briefs_owner on public.kitten_briefs (owner_id, created_at);

create table if not exists public.kitten_brief_runs (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid references public.kitten_briefs(id) on delete set null,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  kind text not null, data jsonb not null,
  to_cab boolean not null, to_tg boolean not null,
  created_at timestamptz not null default now(), seen_at timestamptz,
  tg_tries int not null default 0   -- сколько раз отдавали боту: больше трёх не пробуем
);
comment on table public.kitten_brief_runs is 'Вышедшие сводки Нусайбы, 30 дней. Человек читает свои через kitten_briefs_home.';
create index if not exists kitten_brief_runs_owner on public.kitten_brief_runs (owner_id, created_at desc);
create index if not exists kitten_brief_runs_tg on public.kitten_brief_runs (created_at) where to_tg;

do $$ declare t text; begin
  foreach t in array array['kitten_brief_owners', 'kitten_briefs', 'kitten_brief_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop trigger if exists agency_frozen_guard on public.%I', t);
    execute format('create trigger agency_frozen_guard before insert or update or delete on public.%I '
                   'for each statement execute function public.agency_frozen_guard()', t);
  end loop;
end $$;

-- следующий раз строго после p_after
create or replace function public._kitten_brief_next(p_days int[], p_at time, p_after timestamptz) returns timestamptz
language sql immutable set search_path to 'public', 'pg_temp' as $$
  select min(x.t) from (select ((p_after at time zone 'Asia/Tashkent')::date + i + p_at) at time zone 'Asia/Tashkent' t,
                               extract(isodow from (p_after at time zone 'Asia/Tashkent')::date + i)::int d
                          from generate_series(0, 7) i) x
   where x.d = any (p_days) and x.t > p_after $$;

-- открытые задачи, которые видит сам человек: свои, всей команды или выбранных людей. Вызывать «от имени» p_user
create or replace function public._kitten_brief_tasks(p_user uuid, p_agency uuid, p_who text, p_people uuid[], p_now timestamptz)
returns table (id uuid, title text, due date, tm text, proj text, pri text, dif text, st text, run boolean, ppl uuid[], stale int, myday double precision)
language sql stable set search_path to 'public', 'pg_temp' as $$
  select t.id, left(coalesce(nullif(btrim(t.title), ''), 'Без названия'), 120), t.due_date,
         case when t.due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]' then left(t.due_time, 5) end,
         nullif(left(btrim(pr.name), 60), ''), t.priority, t.difficulty, t.status, t.timer_started is not null, w.ppl,
         case when c.id is null or c.status = 'done' or c.stale_days is null then 0
              else public.planner_tg_stale_days(coalesce((select max(mv.at) from public.planner_board_moves mv where mv.task_id = t.id and mv.to_column = t.board_column_id),
                                                         greatest(t.created_at, c.created_at)), c.stale_days, false, p_now) end,
         di.pos
    from public.project_tasks t
    left join public.projects pr on pr.id = t.project_id
    left join public.planner_board_columns c on c.id = t.board_column_id and c.agency_id = p_agency
    left join public.planner_day_items di on di.user_id = p_user and di.task_id = t.id and di.day = (p_now at time zone 'Asia/Tashkent')::date
    cross join lateral (select coalesce(array_agg(distinct x.u), '{}') ppl from (
        select t.assignee_id u where t.assignee_id is not null
        union select e.v::uuid from jsonb_array_elements_text(case when jsonb_typeof(t.assignees) = 'array' then t.assignees else '[]' end) e(v)
               where e.v ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$') x) w
   where p_user = auth.uid() and p_agency = (select public.my_agency()) and t.agency_id = p_agency and t.status <> 'done'
     and (t.project_id is null or coalesce(pr.status, '') not in ('done', 'archived', 'closed'))
     and case p_who when 'me' then p_user = any (w.ppl) when 'pick' then w.ppl && p_people else true end
     and public._planner_task_seen(p_user, t.id) $$;

/* данные сводки на момент p_now; null — сказать нечего или больше нельзя */
create or replace function public._kitten_brief_data(p_user uuid, p_kind text, p_who text, p_people uuid[], p_show text[], p_now timestamptz) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  td date := (p_now at time zone 'Asia/Tashkent')::date; ag uuid; mgr boolean; wh text; r jsonb;
  cap constant int := 8;
  was text := current_setting('request.jwt.claim.sub', true); was_role text := current_setting('request.jwt.claim.role', true);
  was_claims text := current_setting('request.jwt.claims', true);
begin
  select p.agency_id into ag from public.profiles p
   where p.id = p_user and p.archived_at is null and p.agency_id is not null and p.role::text in ('agency_owner', 'member');
  if ag is null or p_now is null then return null; end if;
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  mgr := public.planner_manager();
  wh := case when mgr then p_who else 'me' end;

  if p_kind = 'plan' then
    with t as materialized (select * from public._kitten_brief_tasks(p_user, ag, wh, p_people, p_now)),
    s as (
      select t.*, case
          when t.due < td then case when 'over' = any (p_show) then 'over' end
          when t.due = td or (wh = 'me' and t.myday is not null) then case when 'today' = any (p_show) then
               case when 'prio' = any (p_show) then coalesce(nullif(t.pri, ''), 'neither') else 'today' end end
          when 'prio' = any (p_show) and t.pri in ('urgent_important', 'important') and t.due <= td + 2 then 'soon'
          when 'stale' = any (p_show) and t.stale > 0 then 'stale' end k
        from t),
    n as (
      select s.*, array_position(array['over', 'urgent_important', 'important', 'urgent', 'neither', 'today', 'soon', 'stale'], s.k) o,
             row_number() over (partition by s.k order by case when s.k = 'stale' then -s.stale end, s.due nulls last, s.tm nulls last, s.myday nulls last, s.title, s.id) rn
        from s where s.k is not null)
    select jsonb_build_object('kind', 'plan', 'day', td, 'who', wh, 'n', (select count(*) from n),
             'sec', jsonb_agg(x.j order by x.o)) into r
      from (select n.k, n.o, jsonb_build_object('k', n.k, 'n', count(*), 'items', jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                     'id', n.id, 't', n.title, 'd', n.due, 'tm', n.tm, 'p', n.proj,
                     'df', case when 'diff' = any (p_show) then n.dif end, 'days', case when n.k = 'stale' then n.stale end,
                     'w', case when wh <> 'me' then (select jsonb_agg(left(p.full_name, 40) order by p.full_name) from public.profiles p where p.id = any (n.ppl)) end))
                   order by n.rn) filter (where n.rn <= cap)) j
              from n group by n.k, n.o) x
     having count(*) > 0;

  elsif p_kind in ('busy', 'load') and mgr then
    with t as materialized (select * from public._kitten_brief_tasks(p_user, ag, case when wh = 'pick' then 'pick' else 'team' end, p_people, p_now)),
    m as (select p.id, left(coalesce(nullif(btrim(p.full_name), ''), 'Без имени'), 60) nm from public.profiles p
           where p.agency_id = ag and p.archived_at is null and p.role::text in ('agency_owner', 'member') and (wh <> 'pick' or p.id = any (p_people))),
    c as (select m.id, m.nm, count(t.id) n, count(t.id) filter (where t.dif = 'hard') h, count(t.id) filter (where t.dif = 'medium') md, count(t.id) filter (where t.dif = 'easy') e,
                 count(t.id) filter (where t.due < td) ov, count(t.id) filter (where t.due = td) nw
            from m left join t on m.id = any (t.ppl) group by m.id, m.nm)
    select jsonb_build_object('kind', p_kind, 'day', td, 'who', wh, 'n', sum(c.n), 'people', jsonb_agg(jsonb_build_object(
             'id', c.id, 'nm', c.nm, 'n', c.n, 'over', c.ov, 'today', c.nw)
             || case when p_kind = 'load' then jsonb_build_object('hard', c.h, 'mid', c.md, 'easy', c.e, 'none', c.n - c.h - c.md - c.e)
                else jsonb_build_object('now', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', q.id, 't', q.title, 'p', q.proj, 'run', nullif(q.run, false))) order by q.rn), '[]')
                       from (select t.*, row_number() over (order by t.run desc, t.due nulls last, t.tm nulls last, t.title, t.id) rn from t
                              where c.id = any (t.ppl) and (t.st = 'active' or t.run)) q where q.rn <= 3)) end
             order by case when p_kind = 'load' then c.h * 3 + c.md * 2 + c.e + (c.n - c.h - c.md - c.e) * 2 else c.n end desc, c.n desc, c.nm, c.id)) into r
      from c having sum(c.n) > 0;
  end if;

  perform set_config('request.jwt.claim.sub', coalesce(was, ''), true);
  perform set_config('request.jwt.claim.role', coalesce(was_role, ''), true);
  perform set_config('request.jwt.claims', coalesce(was_claims, ''), true);
  return r;
end $$;

/* раз в 5 минут: кому пора — собираем и кладём; чья-то ошибка остальным не мешает */
create or replace function public.kitten_briefs_tick(p_now timestamptz default now(), p_limit int default 500) returns int
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare b record; d jsonb; made int := 0;
begin
  if p_now is null then return 0; end if;
  for b in select k.* from public.kitten_briefs k where k.is_on and k.next_at <= p_now order by k.next_at, k.id
            limit least(greatest(coalesce(p_limit, 500), 1), 2000) for update skip locked loop
    begin
      update public.kitten_briefs set next_at = public._kitten_brief_next(b.days, b.at_time, p_now), last_at = p_now where id = b.id;
      if b.next_at < p_now - interval '3 hours' or public.agency_frozen_ag(b.agency_id)
         or not exists (select 1 from public.profiles p where p.id = b.owner_id and p.agency_id = b.agency_id) then continue; end if;
      d := public._kitten_brief_data(b.owner_id, b.kind, b.who, b.people, b.show, p_now);
      if d is null then continue; end if;
      insert into public.kitten_brief_runs (brief_id, owner_id, agency_id, kind, data, to_cab, to_tg, created_at)
      values (b.id, b.owner_id, b.agency_id, b.kind, d, b.to_cab, b.to_tg and public.planner_tg_ok(b.owner_id), p_now);
      made := made + 1;
    exception when others then raise warning 'kitten_briefs_tick %: %', b.id, sqlerrm; end;
  end loop;
  delete from public.kitten_brief_runs where created_at < p_now - interval '30 days';
  return made;
end $$;

/* вышедшая сводка с чужими задачами — только пока человек руководитель (сняли с директоров — прежние тоже закрыты) */
create or replace function public._kitten_brief_may(p_user uuid, p_kind text, p_data jsonb) returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select (p_kind = 'plan' and coalesce(p_data->>'who', '') = 'me')
      or coalesce((select p.archived_at is null and (p.role = 'agency_owner' or (p.role = 'member' and coalesce(p.is_director, false))) from public.profiles p where p.id = p_user), false) $$;

/* для tg-planner: готовые сводки в Telegram, каждая — один раз. Не дошла (сеть) — бот снимает отметку, и база отдаст её ещё
   дважды: через 10 минут и через час. Больше нельзя: ответ мог потеряться, а сообщение — дойти */
create or replace function public.kitten_briefs_claim(p_now timestamptz default now(), p_limit int default 50) returns setof jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare r record; n int; sent int := 0; lim int := least(greatest(coalesce(p_limit, 50), 1), 500);
begin
  if p_now is null then return; end if;
  for r in select x.id, x.owner_id, x.agency_id, x.data, p.tg_user_id from public.kitten_brief_runs x join public.profiles p on p.id = x.owner_id and p.agency_id = x.agency_id
            where x.to_tg and x.created_at > p_now - interval '3 hours' and x.created_at <= p_now and public.planner_tg_ok(x.owner_id)
              and x.tg_tries < 3 and x.created_at + (array[0, 10, 60])[x.tg_tries + 1] * interval '1 minute' <= p_now
              and public._kitten_brief_may(x.owner_id, x.kind, x.data) and not public.agency_frozen_ag(x.agency_id)
              and not exists (select 1 from public.deadline_reminders d where d.entity_type = 'kitten_brief' and d.entity_id = x.id and d.milestone = 'tg' and d.due_key = '1')
            order by x.created_at, x.id loop
    exit when sent >= lim;
    insert into public.deadline_reminders (entity_type, entity_id, milestone, due_key) values ('kitten_brief', r.id, 'tg', '1') on conflict do nothing;
    get diagnostics n = row_count; if n = 0 then continue; end if;
    update public.kitten_brief_runs set tg_tries = tg_tries + 1 where id = r.id;
    sent := sent + 1;
    return next jsonb_build_object('kind', 'brief', 'profile_id', r.owner_id, 'chat_id', r.tg_user_id, 'agency_id', r.agency_id, 'day', r.data->'day', 'data', r.data,
      'claim', jsonb_build_object('entity_type', 'kitten_brief', 'entity_id', r.id, 'milestone', 'tg', 'due_key', '1'));
  end loop;
end $$;

/* первая сводка человека: «План на день». Кто получал утреннюю в Telegram — каждый день и с «Застряли», как было; остальные — по будням в кабинет */
create or replace function public._kitten_brief_seed(p_user uuid, p_now timestamptz) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n int; ag uuid; tg boolean := public.planner_tg_ok(p_user);
begin
  select p.agency_id into ag from public.profiles p where p.id = p_user and p.archived_at is null and p.agency_id is not null and p.role::text in ('agency_owner', 'member');
  if ag is null then return; end if;
  insert into public.kitten_brief_owners (owner_id) values (p_user) on conflict do nothing;
  get diagnostics n = row_count; if n = 0 then return; end if;
  insert into public.kitten_briefs (owner_id, agency_id, kind, days, at_time, show, to_tg, next_at)
  select p_user, ag, 'plan', d.v, '09:00', case when tg then array['over', 'today', 'prio', 'stale'] else array['over', 'today', 'prio'] end, tg, public._kitten_brief_next(d.v, '09:00', p_now)
    from (select case when tg then array[1, 2, 3, 4, 5, 6, 7] else array[1, 2, 3, 4, 5] end v) d;
end $$;

/* ——— для кабинета ——— */
create or replace function public.kitten_briefs_home() returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare me uuid := public._kitten_me(); ag uuid; mgr boolean;
begin
  if me is null then return null; end if;
  select agency_id into ag from public.profiles where id = me; mgr := public.planner_manager();
  -- сменил агентство: прежние сводки остаются в прошлом, в новом первая заводится заново
  delete from public.kitten_briefs where owner_id = me and agency_id <> ag;
  if found then delete from public.kitten_brief_owners where owner_id = me; end if;
  perform public._kitten_brief_seed(me, now());
  return jsonb_build_object('mgr', mgr, 'tg', public.planner_tg_state(),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'kind', b.kind, 'days', b.days, 'at', to_char(b.at_time, 'HH24:MI'), 'who', b.who, 'people', b.people, 'show', b.show,
                                                          'cab', b.to_cab, 'tg', b.to_tg, 'on', b.is_on, 'next', case when b.is_on then b.next_at end) order by b.created_at, b.id), '[]')
               from public.kitten_briefs b where b.owner_id = me),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'brief', x.brief_id, 'at', x.created_at, 'seen', x.seen_at is not null, 'data', x.data) order by x.created_at desc, x.id), '[]')
               from (select * from public.kitten_brief_runs r where r.owner_id = me and r.agency_id = ag and r.to_cab and public._kitten_brief_may(me, r.kind, r.data) order by r.created_at desc, r.id limit 20) x),
    'staff', case when mgr then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nm', left(coalesce(nullif(btrim(p.full_name), ''), 'Без имени'), 60)) order by p.full_name, p.id), '[]')
               from public.profiles p where p.agency_id = ag and p.archived_at is null and p.role::text in ('agency_owner', 'member')) end);
end $$;

/* разбор настроек из окна: чужого не попросить, лишнего не прислать */
create or replace function public._kitten_brief_in(p jsonb) returns public.kitten_briefs
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare b public.kitten_briefs; me uuid := public._kitten_me();
begin
  if me is null then raise exception 'brief_no_access' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'brief_bad' using errcode = '22023'; end if;
  b.owner_id := me; select agency_id into b.agency_id from public.profiles where id = me;
  b.kind := p->>'kind'; b.who := coalesce(p->>'who', 'me'); b.to_cab := coalesce((p->>'cab')::boolean, false); b.to_tg := coalesce((p->>'tg')::boolean, false); b.is_on := coalesce((p->>'on')::boolean, true);
  if coalesce(p->>'at', '') !~ '^([01][0-9]|2[0-3]):[0-5][05]$' then raise exception 'brief_time' using errcode = '22023'; end if;
  b.at_time := (p->>'at')::time;
  select array_agg(distinct x::int order by x::int) into b.days from jsonb_array_elements_text(case when jsonb_typeof(p->'days') = 'array' then p->'days' else '[]' end) x where x ~ '^[1-7]$';
  select coalesce(array_agg(distinct x), '{}') into b.show from jsonb_array_elements_text(case when jsonb_typeof(p->'show') = 'array' then p->'show' else '[]' end) x where x in ('over', 'today', 'prio', 'diff', 'stale');
  if b.kind is null or b.kind not in ('plan', 'busy', 'load') or b.who not in ('me', 'team', 'pick') then raise exception 'brief_bad' using errcode = '22023'; end if;
  if b.days is null then raise exception 'brief_days' using errcode = '22023'; end if;
  if not (b.to_cab or b.to_tg) then raise exception 'brief_where' using errcode = '22023'; end if;
  if b.kind = 'plan' and not (b.show && array['over', 'today', 'stale']) then raise exception 'brief_show' using errcode = '22023'; end if;
  if (b.kind <> 'plan' or b.who <> 'me') and not public.planner_manager() then raise exception 'brief_manager' using errcode = '42501'; end if;
  if b.kind <> 'plan' and b.who = 'me' then b.who := 'team'; end if;
  b.people := '{}';
  if b.who = 'pick' then
    select coalesce(array_agg(q.id order by q.id), '{}') into b.people from public.profiles q
     where q.agency_id = b.agency_id and q.archived_at is null and q.role::text in ('agency_owner', 'member')
       and q.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(p->'people') = 'array' then p->'people' else '[]' end));
    if b.people = '{}' then raise exception 'brief_people' using errcode = '22023'; end if;
  end if;
  return b;
exception when invalid_text_representation then raise exception 'brief_bad' using errcode = '22023';
end $$;

create or replace function public.kitten_brief_save(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare b public.kitten_briefs := public._kitten_brief_in(p); i uuid := p_id;
begin
  -- Telegram отметил сам человек — это и есть согласие на нынешний чат. Другие сводки не трогаем; выключенной согласие не нужно
  if b.to_tg and b.is_on and not public.planner_tg_ok(b.owner_id) then
    insert into public.planner_tg_optin (owner_id, tg_user_id) select id, tg_user_id from public.profiles where id = b.owner_id and tg_user_id is not null
    on conflict (owner_id) do update set tg_user_id = excluded.tg_user_id, created_at = now();
    if not found then raise exception 'planner_tg_not_linked' using errcode = '22023'; end if;
    if not public.planner_tg_ok(b.owner_id) then raise exception 'brief_tg' using errcode = '22023'; end if;
  end if;
  perform public._kitten_brief_seed(b.owner_id, now());
  if i is null then
    perform 1 from public.profiles where id = b.owner_id for update;
    if (select count(*) from public.kitten_briefs where owner_id = b.owner_id) >= 12 then raise exception 'brief_many' using errcode = '22023'; end if;
    insert into public.kitten_briefs (owner_id, agency_id, kind, days, at_time, who, people, show, to_cab, to_tg, is_on, next_at)
    values (b.owner_id, b.agency_id, b.kind, b.days, b.at_time, b.who, b.people, b.show, b.to_cab, b.to_tg, b.is_on, public._kitten_brief_next(b.days, b.at_time, now())) returning id into i;
  else
    update public.kitten_briefs k set kind = b.kind, days = b.days, at_time = b.at_time, who = b.who, people = b.people, show = b.show, to_cab = b.to_cab, to_tg = b.to_tg,
           is_on = b.is_on, next_at = public._kitten_brief_next(b.days, b.at_time, now()), updated_at = now() where k.id = i and k.owner_id = b.owner_id;
    if not found then raise exception 'brief_gone' using errcode = '22023'; end if;
  end if;
  return public.kitten_briefs_home() || jsonb_build_object('id', i);
end $$;

create or replace function public.kitten_brief_del(p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if public._kitten_me() is null then return null; end if;
  delete from public.kitten_briefs where id = p_id and owner_id = public._kitten_me();
  return public.kitten_briefs_home();
end $$;

/* пример в окне — настоящие данные по ещё не сохранённым настройкам; p_send — прислать сейчас */
create or replace function public.kitten_brief_try(p jsonb, p_send boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare b public.kitten_briefs := public._kitten_brief_in(p); d jsonb; tg boolean;
begin
  d := public._kitten_brief_data(b.owner_id, b.kind, b.who, b.people, b.show, now());
  if not coalesce(p_send, false) or d is null then return jsonb_build_object('data', d); end if;
  perform 1 from public.profiles where id = b.owner_id for update;
  if (select count(*) from public.kitten_brief_runs where owner_id = b.owner_id and brief_id is null and created_at > now() - interval '1 hour') >= 10 then raise exception 'brief_often' using errcode = '22023'; end if;
  tg := b.to_tg and public.planner_tg_ok(b.owner_id);
  insert into public.kitten_brief_runs (owner_id, agency_id, kind, data, to_cab, to_tg, seen_at) values (b.owner_id, b.agency_id, b.kind, d, true, tg, now());
  return public.kitten_briefs_home() || jsonb_build_object('data', d, 'sent_tg', tg);
end $$;

create or replace function public.kitten_brief_seen(p_ids uuid[]) returns void
language sql security definer set search_path to 'public', 'pg_temp' as $$
  update public.kitten_brief_runs set seen_at = now() where id = any (p_ids) and owner_id = public._kitten_me() and seen_at is null $$;

/* прежний выключатель «Утренняя сводка» в «Моём дне»: включил — «План на день» идёт и в Telegram. Выключил — все сводки остаются только в кабинете */
create or replace function public.planner_tg_set(p_on boolean) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare chat text; n int;
begin
  if auth.uid() is null or not public.planner_can_use() then raise exception 'planner_no_access' using errcode = '42501'; end if;
  if p_on is null then raise exception 'planner_bad_value' using errcode = '22023'; end if;
  if p_on then
    select tg_user_id into chat from public.profiles where id = auth.uid();
    if chat is null then raise exception 'planner_tg_not_linked' using errcode = '22023'; end if;
    insert into public.planner_tg_optin (owner_id, tg_user_id) values (auth.uid(), chat)
    on conflict (owner_id) do update set tg_user_id = excluded.tg_user_id, created_at = now();
    if public.planner_tg_ok(auth.uid()) then
      perform public._kitten_brief_seed(auth.uid(), now());
      if not exists (select 1 from public.kitten_briefs where owner_id = auth.uid() and to_tg and is_on) then
        update public.kitten_briefs set to_tg = true, is_on = true, next_at = public._kitten_brief_next(days, at_time, now()), updated_at = now()
         where id = (select id from public.kitten_briefs where owner_id = auth.uid() and kind = 'plan' order by created_at, id limit 1);
        get diagnostics n = row_count;
        if n = 0 then
          insert into public.kitten_briefs (owner_id, agency_id, kind, days, at_time, to_tg, next_at)
          select p.id, p.agency_id, 'plan', array[1, 2, 3, 4, 5], '09:00', true, public._kitten_brief_next(array[1, 2, 3, 4, 5], '09:00', now()) from public.profiles p where p.id = auth.uid() and p.agency_id is not null;
        end if;
      end if;
    end if;
  else
    delete from public.planner_tg_optin where owner_id = auth.uid();
    update public.kitten_briefs set to_tg = false, to_cab = true, updated_at = now() where owner_id = auth.uid() and to_tg;
  end if;
  return public.planner_tg_state();
end $$;

do $$ declare f text; begin
  foreach f in array array['_kitten_brief_next(int[], time, timestamptz)', '_kitten_brief_tasks(uuid, uuid, text, uuid[], timestamptz)', '_kitten_brief_data(uuid, text, text, uuid[], text[], timestamptz)',
                           '_kitten_brief_seed(uuid, timestamptz)', '_kitten_brief_may(uuid, text, jsonb)', '_kitten_brief_in(jsonb)', 'kitten_briefs_tick(timestamptz, int)', 'kitten_briefs_claim(timestamptz, int)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; end loop;
  foreach f in array array['kitten_briefs_home()', 'kitten_brief_save(uuid, jsonb)', 'kitten_brief_del(uuid)', 'kitten_brief_try(jsonb, boolean)', 'kitten_brief_seen(uuid[])', 'planner_tg_set(boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop;
  grant execute on function public.kitten_briefs_tick(timestamptz, int), public.kitten_briefs_claim(timestamptz, int) to service_role;
end $$;

/* прежняя сводка молчит у тех, у кого есть настройки. Меняем одно условие, остальное тело — как в 20261225040000 */
do $$ declare s text := pg_get_functiondef('public.planner_tg_claim(timestamptz, int)'::regprocedure);
              a text := 'and public.planner_tg_ok(p.id)'; begin
  if s not like '%kitten_brief_owners%' then
    if (length(s) - length(replace(s, a, ''))) / length(a) <> 1 then raise exception 'planner_tg_claim: ждали одно условие'; end if;
    execute replace(s, a, a || E'\n        and not exists (select 1 from public.kitten_brief_owners bo where bo.owner_id = p.id)   -- сводки Нусайбы');
  end if;
end $$;

-- кто включал утреннюю сводку, получает её теперь от Нусайбы
select public._kitten_brief_seed(p.id, now()) from public.profiles p where public.planner_tg_ok(p.id);

/* расписание: собирать — каждые 5 минут; tg-planner — тоже (был раз в час). Нет pg_cron (временная база тестов) — пропускаем */
do $$ declare j bigint; begin
  if to_regclass('cron.job') is null then return; end if;
  perform cron.schedule('kitten-briefs', '*/5 * * * *', 'select public.kitten_briefs_tick()');
  select jobid into j from cron.job where jobname = 'triada-planner-tg';
  if j is not null then perform cron.alter_job(j, schedule => '1-56/5 * * * *'); end if;
end $$;
commit;

-- ─── Откат: supabase/rollback/20261228090000_kitten_briefs.down.sql ───
