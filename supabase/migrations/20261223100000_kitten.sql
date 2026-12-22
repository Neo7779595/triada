-- Нусайба — котёнок кабинета агентства: рыбки, опыт, покупки, задания (docs/design/kitten.md).
--
-- Котёнок личный: одна строка kitten_pets на сотрудника. Клиенту и владельцу платформы не заводится —
-- функции отвечают null, таблицы пусты и закрыты.
--
-- Рыбки начисляет только база, человек не пишет в эти таблицы напрямую (политик записи нет, права отозваны):
--   * задача: 1 рыбка и 1 опыт каждому ответственному — на следующий день (Ташкент), если она всё ещё «Готово».
--     0 — без срока, позже срока, закрыта быстрее 30 минут после создания, шестая и дальше за день.
--     За одну задачу человеку платят один раз (уникальность в kitten_awards): вернули и закрыли снова — второй рыбки нет;
--   * этап в срок: 3 рыбки на всех ответственных (поровну вниз: 3, 1, 1), не больше двух этапов в день;
--   * три задания дня — 1 рыбка; каждые пять дней с закрытой задачей — 5 рыбок (дни не обязаны идти подряд:
--     выходные, отпуск и больничный ничего не сбивают);
--   * 10 рыбок при знакомстве.
-- Считаем с момента знакомства (kitten_pets.since): за старые задачи не платим.
-- Начисление ленивое — при открытии кабинета (kitten_home), отдельного cron нет.
--
-- Когда задачу завели и закрыли, берём из журналов task_history / stage_history: их пишут только триггеры базы, а
-- created_at и completed_at самой задачи человек может прислать свои.
--
-- Уровень — от опыта (0, 10, 40, 90, 170, 300), купить его нельзя. Цены и наборы — _kitten_goods(), _kitten_sets();
-- те же числа в index.html сверяет проба probe_kitten.
-- Осознанно допущено: срок берётся на момент начисления (его можно сдвинуть до утра), «поел», «поиграл» и «новость» —
-- со слов браузера, цель команды — два числа по всему агентству. Рыбки не деньги, предел 5 в день держится в базе.
-- Повторный запуск безопасен.
begin;

create table if not exists public.kitten_pets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  fish integer not null default 0 check (fish >= 0),
  xp integer not null default 0 check (xp >= 0),
  look jsonb not null default '{"house":"felt","food":"dry","toy":"ball","wear":"none","coat":"auto"}'::jsonb,
  freq text not null default 'mid' check (freq in ('hid', 'off', 'low', 'mid', 'play')),
  since timestamptz not null default now()
);
comment on table public.kitten_pets is 'Котёнок сотрудника (Нусайба): рыбки, опыт, что надето. Пишут только функции kitten_*.';
create table if not exists public.kitten_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item text not null, created_at timestamptz not null default now(),
  primary key (user_id, item)
);
comment on table public.kitten_items is 'Купленное и полученное котёнку.';
create table if not exists public.kitten_awards (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null, ref text not null, day date not null,
  fish integer not null default 0, xp integer not null default 0, why text,
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
comment on table public.kitten_awards is 'Журнал начислений рыбок: одна задача, этап или награда — одна строка на человека. why — почему 0.';
create index if not exists kitten_awards_user_day on public.kitten_awards (user_id, kind, day);
create table if not exists public.kitten_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null, news text[] not null default '{}', news_clear boolean not null default false,
  feed boolean not null default false, play boolean not null default false,
  primary key (user_id, day)
);
comment on table public.kitten_days is 'Задания дня: разобранные новости, покормил, поиграл.';

do $$ declare t text; begin
  foreach t in array array['kitten_pets', 'kitten_items', 'kitten_awards', 'kitten_days'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_own', t);
    execute format('drop trigger if exists agency_frozen_guard on public.%I', t);
    execute format('create trigger agency_frozen_guard before insert or update or delete on public.%I '
                   'for each statement execute function public.agency_frozen_guard()', t);
  end loop;
end $$;

create or replace function public._kitten_today() returns date language sql stable set search_path to 'public', 'pg_temp' as $$
  select (now() at time zone 'Asia/Tashkent')::date $$;
create or replace function public._kitten_level(p_xp integer) returns integer language sql immutable set search_path to 'public', 'pg_temp' as $$
  select (select count(*)::int from unnest(array[0, 10, 40, 90, 170, 300]) n where n <= p_xp) $$;

-- товары: что, раздел, цена, с какого уровня; цена null — не продаётся (награда за набор)
create or replace function public._kitten_goods() returns table (item text, kind text, price integer, lvl integer)
language sql immutable set search_path to 'public', 'pg_temp' as $$
  values ('felt','house',0,1),('box','house',60,1),('yurt','house',100,1),('tipi','house',120,1),('pumpkin','house',140,1),
    ('teapot','house',160,2),('snow','house',180,1),('castle','house',240,4),('rocket','house',320,5),
    ('dry','food',0,1),('milk','food',30,1),('pate','food',40,1),('shrimp','food',60,1),('chicken','food',70,2),
    ('salmon','food',80,1),('sushi','food',110,3),('cake','food',130,1),
    ('ball','toy',0,1),('jingle','toy',40,1),('mouse','toy',50,1),('camel','toy',80,2),('feather','toy',90,1),
    ('bird','toy',110,2),('butterfly','toy',130,3),('laser','toy',150,3),
    ('none','wear',0,1),('bow','wear',40,1),('santa','wear',70,1),('scarf','wear',80,2),('doppi','wear',90,1),
    ('glasses','wear',100,2),('headset','wear',140,3),('cap','wear',160,4),('crown','wear',400,6),
    ('auto','coat',0,1),('ginger','coat',150,1),('smoke','coat',150,2),('sand','coat',null,1),('gold','coat',null,1) $$;
-- наборы: собрал все четыре — окрас в подарок
create or replace function public._kitten_sets() returns table (id text, coat text, items text[])
language sql immutable set search_path to 'public', 'pg_temp' as $$
  values ('nomad', 'sand', array['yurt','milk','camel','doppi']), ('ny', 'gold', array['snow','cake','jingle','santa']) $$;

-- кому положен котёнок: действующий сотрудник агентства (не клиент, не владелец платформы, агентство не заморожено)
create or replace function public._kitten_me() returns uuid language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select p.id from public.profiles p
   where p.id = auth.uid() and p.agency_id is not null and p.archived_at is null
     and p.role::text not in ('client', 'superadmin') and not public.agency_frozen_me() $$;

-- мои сделанные задачи и этапы: когда заведены и когда закрыты в последний раз — по журналу
create or replace function public._kitten_done(p_user uuid, p_since timestamptz)
returns table (kind text, id uuid, due date, born timestamptz, done_at timestamptz, people integer)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select 'task', t.id, t.due_date, h.born, h.done_at, 1
    from public.project_tasks t
    cross join lateral (select min(x.created_at) born, max(x.created_at) filter (where x.new_status = 'done') done_at
                          from public.task_history x where x.task_id = t.id) h
   where t.status = 'done' and t.completed_at is not null and h.done_at >= p_since
     and (t.assignee_id = p_user or t.assignees @> to_jsonb(p_user::text))
     and not exists (select 1 from public.kitten_awards a where a.user_id = p_user and a.kind = 'task' and a.ref = t.id::text)
  union all
  select 'stage', s.id, s.due_date, h.born, h.done_at,
      (select count(distinct x)::int from (select s.assignee_id::text x union select jsonb_array_elements_text(
        case when jsonb_typeof(s.assignees) = 'array' then s.assignees else '[]'::jsonb end)) q where x is not null)
    from public.project_stages s
    cross join lateral (select min(x.created_at) born, max(x.created_at) filter (where x.new_status = 'done') done_at
                          from public.stage_history x where x.stage_id = s.id) h
   where s.status = 'done' and h.done_at >= p_since
     and (s.assignee_id = p_user or s.assignees @> to_jsonb(p_user::text))
     and not exists (select 1 from public.kitten_awards a where a.user_id = p_user and a.kind = 'stage' and a.ref = s.id::text) $$;

-- начислить за сделанное до сегодняшнего дня; вернёт, сколько рыбок пришло
create or replace function public._kitten_settle(p_user uuid) returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare td date := public._kitten_today(); t0 timestamptz; r record; d date; w text; f int; got int := 0;
begin
  select since into t0 from public.kitten_pets where user_id = p_user for update;   -- две вкладки не начислят дважды
  if t0 is null then return 0; end if;
  for r in select * from public._kitten_done(p_user, t0) x
            where (x.done_at at time zone 'Asia/Tashkent')::date < td order by x.done_at, x.id
  loop
    d := (r.done_at at time zone 'Asia/Tashkent')::date;
    w := case when r.done_at - r.born < interval '30 minutes' then 'fast'
              when r.due is null then 'no_due' when d > r.due then 'late' end;
    if w is null and (select count(*) from public.kitten_awards a where a.user_id = p_user and a.kind = r.kind and a.day = d and a.fish > 0)
        >= (case r.kind when 'task' then 5 else 2 end) then w := 'limit'; end if;
    f := case when w is not null then 0 when r.kind = 'task' then 1 else 3 / greatest(1, r.people) end;
    insert into public.kitten_awards (user_id, kind, ref, day, fish, xp, why) values (p_user, r.kind, r.id::text, d, f, f, w) on conflict do nothing;
    if found then got := got + f; end if;
  end loop;
  if got > 0 then update public.kitten_pets set fish = fish + got, xp = xp + got where user_id = p_user; end if;
  return got;
end $$;

-- дни с закрытой задачей (быстрые не считаем) и сколько пятёрок уже забрали
create or replace function public._kitten_week(p_user uuid, out days integer, out taken integer)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select (select count(distinct day)::int from public.kitten_awards where user_id = p_user and kind = 'task' and why is distinct from 'fast'),
         (select count(*)::int from public.kitten_awards where user_id = p_user and kind = 'week') $$;

-- задания дня: закрыть 2 задачи, разобрать 3 новости (или все, если их меньше), покормить и поиграть
create or replace function public._kitten_today_state(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare td date := public._kitten_today(); a timestamptz := td::timestamp at time zone 'Asia/Tashkent'; q public.kitten_days; c int; w int; nn int;
begin
  select * into q from public.kitten_days where user_id = p_user and day = td;
  select count(*), count(*) filter (where x.due >= td) into c, w
    from public._kitten_done(p_user, greatest(a, (select since from public.kitten_pets where user_id = p_user))) x
   where x.kind = 'task' and x.done_at - x.born >= interval '30 minutes';
  nn := coalesce(cardinality(q.news), 0);
  return jsonb_build_object('closed', c, 'wait', least(5, w), 'cap', 5, 'news', nn, 'news_ok', nn >= 3 or coalesce(q.news_clear, false),
    'feed', coalesce(q.feed, false), 'play', coalesce(q.play, false),
    'done', c >= 2 and (nn >= 3 or coalesce(q.news_clear, false)) and coalesce(q.feed, false) and coalesce(q.play, false),
    'gift', exists (select 1 from public.kitten_awards where user_id = p_user and kind = 'gift' and ref = td::text));
end $$;

create or replace function public._kitten_state(p_user uuid, p_got integer default 0) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare k public.kitten_pets; wd int; wt int; ag uuid; m0 timestamptz; g int; staff int;
begin
  select * into k from public.kitten_pets where user_id = p_user;
  if k.user_id is null then return null; end if;
  select days, taken into wd, wt from public._kitten_week(p_user);
  select agency_id into ag from public.profiles where id = p_user;
  m0 := date_trunc('month', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent';
  select count(*) into g from public.project_tasks t where t.agency_id = ag and t.status = 'done' and t.completed_at >= m0;
  select count(*) into staff from public.profiles p where p.agency_id = ag and p.archived_at is null and p.role::text not in ('client', 'superadmin');
  return jsonb_build_object('fish', k.fish, 'xp', k.xp, 'level', public._kitten_level(k.xp), 'look', k.look, 'freq', k.freq, 'got', p_got,
    'items', coalesce((select jsonb_agg(item order by created_at, item) from public.kitten_items where user_id = p_user), '[]'::jsonb),
    'today', public._kitten_today_state(p_user), 'week', jsonb_build_object('n', least(5, wd - wt * 5), 'ready', wd / 5 > wt),
    'goal', jsonb_build_object('n', g, 'target', greatest(10, staff * 8)));
end $$;

create or replace function public.kitten_home() returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare u uuid := public._kitten_me(); g int;
begin
  if u is null then return null; end if;
  insert into public.kitten_pets (user_id, agency_id, fish) select u, agency_id, 10 from public.profiles where id = u on conflict do nothing;
  if found then insert into public.kitten_awards (user_id, kind, ref, day, fish) values (u, 'hello', '1', public._kitten_today(), 10) on conflict do nothing; end if;
  g := public._kitten_settle(u);
  return public._kitten_state(u, g);
end $$;

create or replace function public.kitten_act(p_kind text, p_ref text default null) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare u uuid := public._kitten_me(); td date := public._kitten_today();
begin
  if u is null or not exists (select 1 from public.kitten_pets where user_id = u) then return null; end if;
  if p_kind not in ('feed', 'play', 'news', 'news_clear') then raise exception 'kitten_wrong'; end if;
  insert into public.kitten_days (user_id, day) values (u, td) on conflict do nothing;
  if p_kind = 'feed' then update public.kitten_days set feed = true where user_id = u and day = td and not feed;
  elsif p_kind = 'play' then update public.kitten_days set play = true where user_id = u and day = td and not play;
  elsif p_kind = 'news_clear' then update public.kitten_days set news_clear = true where user_id = u and day = td and not news_clear;
  elsif length(coalesce(p_ref, '')) between 1 and 80 then
    update public.kitten_days set news = news || p_ref where user_id = u and day = td and not p_ref = any(news) and cardinality(news) < 20;
  end if;
  return public._kitten_state(u);
end $$;

create or replace function public.kitten_claim(p_kind text) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare u uuid := public._kitten_me(); td date := public._kitten_today(); f int; r text; wd int; wt int;
begin
  if u is null then return null; end if;
  perform 1 from public.kitten_pets where user_id = u for update;
  if not found then return null; end if;
  if p_kind = 'gift' then
    if not (public._kitten_today_state(u) ->> 'done')::boolean then raise exception 'kitten_not_yet'; end if;
    f := 1; r := td::text;
  elsif p_kind = 'week' then
    select days, taken into wd, wt from public._kitten_week(u);
    if wd / 5 <= wt then raise exception 'kitten_not_yet'; end if;
    f := 5; r := (wt + 1)::text;
  else raise exception 'kitten_wrong'; end if;
  insert into public.kitten_awards (user_id, kind, ref, day, fish) values (u, p_kind, r, td, f) on conflict do nothing;
  if found then update public.kitten_pets set fish = fish + f where user_id = u; end if;
  return public._kitten_state(u, 0);
end $$;

create or replace function public._kitten_owns(p_user uuid, p_item text) returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select exists (select 1 from public._kitten_goods() g where g.item = p_item and g.price = 0)
      or exists (select 1 from public.kitten_items i where i.user_id = p_user and i.item = p_item) $$;

create or replace function public.kitten_buy(p_item text) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare u uuid := public._kitten_me(); k public.kitten_pets; g record; s record;
begin
  if u is null then return null; end if;
  select * into k from public.kitten_pets where user_id = u for update;
  if k.user_id is null then return null; end if;
  select * into g from public._kitten_goods() x where x.item = p_item;
  if g.item is null or g.price is null then raise exception 'kitten_wrong'; end if;
  if not public._kitten_owns(u, p_item) then
    if public._kitten_level(k.xp) < g.lvl then raise exception 'kitten_level'; end if;
    if k.fish < g.price then raise exception 'kitten_poor'; end if;
    insert into public.kitten_items (user_id, item) values (u, p_item);
    update public.kitten_pets set fish = fish - g.price where user_id = u;
  end if;
  update public.kitten_pets set look = look || jsonb_build_object(g.kind, p_item) where user_id = u;
  for s in select * from public._kitten_sets() loop
    if p_item = any(s.items) and not public._kitten_owns(u, s.coat) and (select bool_and(public._kitten_owns(u, i)) from unnest(s.items) i) then
      insert into public.kitten_items (user_id, item) values (u, s.coat) on conflict do nothing;
      update public.kitten_pets set look = look || jsonb_build_object('coat', s.coat) where user_id = u;
    end if;
  end loop;
  return public._kitten_state(u);
end $$;

create or replace function public.kitten_use(p_item text) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare u uuid := public._kitten_me(); kd text;
begin
  if u is null then return null; end if;
  select kind into kd from public._kitten_goods() x where x.item = p_item;
  if kd is null or not public._kitten_owns(u, p_item) then raise exception 'kitten_wrong'; end if;
  update public.kitten_pets set look = look || jsonb_build_object(kd, p_item) where user_id = u;
  return public._kitten_state(u);
end $$;

create or replace function public.kitten_freq(p_freq text) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare u uuid := public._kitten_me();
begin
  if u is null then return null; end if;
  if p_freq is null or p_freq not in ('hid', 'off', 'low', 'mid', 'play') then raise exception 'kitten_wrong'; end if;
  update public.kitten_pets set freq = p_freq where user_id = u;
  return public._kitten_state(u);
end $$;

do $$ declare f text; begin
  foreach f in array array['_kitten_today()', '_kitten_level(integer)', '_kitten_goods()', '_kitten_sets()', '_kitten_me()', '_kitten_done(uuid, timestamptz)', '_kitten_settle(uuid)',
    '_kitten_week(uuid)', '_kitten_today_state(uuid)', '_kitten_state(uuid, integer)', '_kitten_owns(uuid, text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['kitten_home()', 'kitten_act(text, text)', 'kitten_claim(text)', 'kitten_buy(text)', 'kitten_use(text)', 'kitten_freq(text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

commit;
