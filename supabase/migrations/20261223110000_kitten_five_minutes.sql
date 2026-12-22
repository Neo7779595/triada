-- Котёнок: рыбка за быструю задачу — от 5 минут, а не от 30.
--
-- Подготовить договор или передать доступы — настоящая работа на 5–20 минут, и она должна считаться. Быстрее 5 минут —
-- по-прежнему 0: это «завёл и сразу закрыл». От накрутки держат прежние пределы:
-- 5 рыбок за задачи и 2 этапа в день. Для этапов порог тот же — 5 минут.
-- Меняются только две функции: начисление (_kitten_settle) и задания дня (_kitten_today_state), в каждой — одно число.
-- Задним числом ничего не пересчитывается: строки kitten_awards, которые уже есть, остаются как были.
-- Повторный запуск безопасен. Откат — supabase/rollback/20261223110000_kitten_five_minutes.down.sql.
begin;

-- начислить за сделанное до сегодняшнего дня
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
    w := case when r.done_at - r.born < interval '5 minutes' then 'fast'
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

-- задания дня
create or replace function public._kitten_today_state(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare td date := public._kitten_today(); a timestamptz := td::timestamp at time zone 'Asia/Tashkent'; q public.kitten_days; c int; w int; nn int;
begin
  select * into q from public.kitten_days where user_id = p_user and day = td;
  select count(*), count(*) filter (where x.due >= td) into c, w
    from public._kitten_done(p_user, greatest(a, (select since from public.kitten_pets where user_id = p_user))) x
   where x.kind = 'task' and x.done_at - x.born >= interval '5 minutes';
  nn := coalesce(cardinality(q.news), 0);
  return jsonb_build_object('closed', c, 'wait', least(5, w), 'cap', 5, 'news', nn, 'news_ok', nn >= 3 or coalesce(q.news_clear, false),
    'feed', coalesce(q.feed, false), 'play', coalesce(q.play, false),
    'done', c >= 2 and (nn >= 3 or coalesce(q.news_clear, false)) and coalesce(q.feed, false) and coalesce(q.play, false),
    'gift', exists (select 1 from public.kitten_awards where user_id = p_user and kind = 'gift' and ref = td::text));
end $$;

revoke all on function public._kitten_settle(uuid), public._kitten_today_state(uuid) from public, anon, authenticated;

commit;
