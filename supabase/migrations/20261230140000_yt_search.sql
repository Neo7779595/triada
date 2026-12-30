-- Поиск YouTube в «Инструментах» (просьба владельца 30.12.2026): память запросов и дневной счёт.
-- Google даёт около 100 поисков в день на всю платформу, поэтому одинаковый запрос отдаём из памяти, а новых — не больше p_limit на человека.
-- Ходит сюда только функция yt-search ключом службы. Повторный запуск безопасен.
begin;
set local lock_timeout = '3s';
create table if not exists public.yt_cache (k text primary key, data jsonb not null, at timestamptz not null default now());
create index if not exists yt_cache_at on public.yt_cache (at);
create table if not exists public.yt_use (user_id uuid not null references public.profiles(id) on delete cascade, day date not null, n integer not null default 0, primary key (user_id, day));
alter table public.yt_cache enable row level security;
alter table public.yt_use enable row level security;
revoke all on public.yt_cache, public.yt_use from public, anon, authenticated;
grant select, insert, update, delete on public.yt_cache, public.yt_use to service_role;

-- hit — ответ из памяти; go — можно спросить YouTube (поиск засчитан); limit — на сегодня хватит. День — по Ташкенту
create or replace function public.yt_take(p_user uuid, p_key text, p_limit integer, p_days integer) returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare d jsonb; t date := (now() at time zone 'Asia/Tashkent')::date; c integer;
begin
  select x.data into d from public.yt_cache x where x.k = p_key and x.at > now() - make_interval(days => p_days);
  if found then return jsonb_build_object('state', 'hit', 'data', d); end if;
  insert into public.yt_use as u (user_id, day, n) values (p_user, t, 1)
    on conflict (user_id, day) do update set n = u.n + 1 where u.n < p_limit returning u.n into c;
  if c is null then return '{"state":"limit"}'; end if;
  if c = 1 then                                                          -- раз в день на человека: старое не копим
    delete from public.yt_cache x where x.at < now() - make_interval(days => p_days);
    delete from public.yt_use x where x.user_id = p_user and x.day < t - 7;
  end if;
  return '{"state":"go"}';
end $$;
-- YouTube не ответил — поиск возвращаем
create or replace function public.yt_back(p_user uuid) returns void language sql volatile security definer set search_path to 'public', 'pg_temp' as $$
  update public.yt_use u set n = greatest(0, u.n - 1) where u.user_id = p_user and u.day = (now() at time zone 'Asia/Tashkent')::date $$;
revoke all on function public.yt_take(uuid, text, integer, integer), public.yt_back(uuid) from public, anon, authenticated;
grant execute on function public.yt_take(uuid, text, integer, integer), public.yt_back(uuid) to service_role;
commit;

-- ─── Откат: supabase/rollback/20261230140000_yt_search.down.sql ───
