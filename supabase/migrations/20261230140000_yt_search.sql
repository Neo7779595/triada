-- Поиск YouTube в «Инструментах» (просьба владельца 30.12.2026): память запросов и дневной счёт.
-- Google даёт около 100 поисков в день на всю платформу, поэтому одинаковый запрос отдаём из памяти, а у новых три предела: человек, агентство, вся платформа.
-- Ходит сюда только функция yt-search ключом службы. Повторный запуск безопасен.
begin;
set local lock_timeout = '3s';
create table if not exists public.yt_cache (k text primary key, base text not null, data jsonb not null, at timestamptz not null default now());
create index if not exists yt_cache_at on public.yt_cache (at);
create index if not exists yt_cache_base on public.yt_cache (base);
create table if not exists public.yt_use (user_id uuid not null references public.profiles(id) on delete cascade, day date not null, agency_id uuid not null references public.agencies(id) on delete cascade, n integer not null default 0, primary key (user_id, day));
create index if not exists yt_use_day on public.yt_use (day, agency_id);
create index if not exists yt_use_agency on public.yt_use (agency_id);
alter table public.yt_cache enable row level security;
alter table public.yt_use enable row level security;
revoke all on public.yt_cache, public.yt_use from public, anon, authenticated;
grant select, insert, update, delete on public.yt_cache, public.yt_use to service_role;
-- правило для всех таблиц public: замороженное агентство не пишет
drop trigger if exists agency_frozen_guard on public.yt_cache;
create trigger agency_frozen_guard before insert or update or delete on public.yt_cache for each statement execute function public.agency_frozen_guard();
drop trigger if exists agency_frozen_guard on public.yt_use;
create trigger agency_frozen_guard before insert or update or delete on public.yt_use for each statement execute function public.agency_frozen_guard();

-- день у Google начинается в полночь по Калифорнии: тогда же обнуляется и его предел
create or replace function public._yt_day() returns date language sql stable set search_path to 'public', 'pg_temp' as $$ select (now() at time zone 'America/Los_Angeles')::date $$;

-- hit — ответ из памяти; go — можно спросить YouTube (поиск засчитан); limit — человеку на сегодня хватит; quota — хватит агентству или платформе;
-- bad — такой страницы мы не выдавали: выдуманный номер до Google не доходит, иначе им за минуту сожгли бы предел всей платформы
create or replace function public.yt_take(p_user uuid, p_agency uuid, p_key text, p_base text, p_page text, p_user_max integer, p_agency_max integer, p_all_max integer, p_days integer) returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare d jsonb; t date := public._yt_day(); mine integer; ag integer; al integer;
begin
  select x.data into d from public.yt_cache x where x.k = p_key and x.at > now() - make_interval(days => p_days);
  if found then return jsonb_build_object('state', 'hit', 'data', d); end if;
  if coalesce(p_page, '') <> '' and not exists (select 1 from public.yt_cache x where x.base = p_base and x.data->>'next' = p_page) then return '{"state":"bad"}'; end if;
  perform pg_advisory_xact_lock(hashtext('yt_use'));                     -- счёт общий: одновременные поиски — по очереди
  select coalesce(sum(u.n) filter (where u.user_id = p_user), 0), coalesce(sum(u.n) filter (where u.agency_id = p_agency), 0), coalesce(sum(u.n), 0) into mine, ag, al from public.yt_use u where u.day = t;
  if mine >= p_user_max then return '{"state":"limit"}'; end if;
  if ag >= p_agency_max or al >= p_all_max then return '{"state":"quota"}'; end if;
  insert into public.yt_use as u (user_id, day, agency_id, n) values (p_user, t, p_agency, 1) on conflict (user_id, day) do update set n = u.n + 1;
  if mine = 0 then                                                       -- раз в день на человека: старое не копим
    delete from public.yt_cache x where x.at < now() - make_interval(days => p_days);
    delete from public.yt_use x where x.day < t - 7;
  end if;
  return '{"state":"go"}';
end $$;
-- Google ничего не списал — поиск возвращаем
create or replace function public.yt_back(p_user uuid) returns void language sql volatile security definer set search_path to 'public', 'pg_temp' as $$
  update public.yt_use u set n = greatest(0, u.n - 1) where u.user_id = p_user and u.day = public._yt_day() $$;
revoke all on function public._yt_day(), public.yt_take(uuid, uuid, text, text, text, integer, integer, integer, integer), public.yt_back(uuid) from public, anon, authenticated;
grant execute on function public.yt_take(uuid, uuid, text, text, text, integer, integer, integer, integer), public.yt_back(uuid) to service_role;
commit;

-- ─── Откат: supabase/rollback/20261230140000_yt_search.down.sql ───
