-- Короткий логин: человек пишет «nur» и пароль, полный адрес «nur@agency.triada.app» подставляет база.
--   * адрес отдаётся только вместе с верным паролем: без него функция не говорит даже, есть ли такой логин;
--   * «nur» есть в двух агентствах — решает пароль. Совпал и пароль — не пускаем никуда и просим ID:
--     иначе тёзка с таким же простым паролем открыл бы чужой кабинет. Ни адресов, ни агентств не называем;
--   * ID — шесть цифр, у каждого свои и ни у кого не повторяются. Его можно ввести вместо логина; каждый день он не нужен;
--   * подбор: за 15 минут не больше 10 неверных попыток на логин с одного адреса сети, 50 на логин со всех адресов, 40 с адреса по всем
--     логинам и 150 любых вызовов с адреса. IPv6 считаем сетью /64: внутри неё адрес меняют свободно. Полный адрес работает как раньше;
--   * есть ли такой логин, не выдаёт и время ответа: без совпадений сверяем пароль с пустышкой;
--   * суперадмин по короткому логину не входит; уволенный и заблокированный — тоже;
--   * сам вход прежний: кабинет получает адрес и входит с паролем через Supabase Auth.
-- Повторный запуск не падает.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public._login_tries (
  key text not null,                                      -- 'l:' логин, 'i:' адрес сети, 'p:' логин с адресом — ошибки; 'a:' адрес — любой вызов. Пароля нет
  at timestamptz not null default now()
);
create index if not exists login_tries_key_idx on public._login_tries (key, at);
create index if not exists login_tries_at_idx on public._login_tries (at);
alter table public._login_tries enable row level security;
revoke all on public._login_tries from public, anon, authenticated;

create table if not exists public._login_ids (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique check (code ~ '^[1-9][0-9]{5}$')
);
alter table public._login_ids enable row level security;       -- политик нет: читают только через my_login_id()
revoke all on public._login_ids from public, anon, authenticated;

create or replace function public._login_id_new(p_user uuid) returns void
language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
begin
  for i in 1..50 loop
    if exists (select 1 from public._login_ids where user_id = p_user) then return; end if;
    insert into public._login_ids (user_id, code) values (p_user, (100000 + floor(random() * 900000))::int::text) on conflict do nothing;
  end loop;                                                -- не нашли свободный за 50 попыток: человека всё равно создаём, логин работает и без ID
end $$;
revoke all on function public._login_id_new(uuid) from public, anon, authenticated;

create or replace function public._login_id_trg() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin perform public._login_id_new(new.id); return null; end $$;
revoke all on function public._login_id_trg() from public, anon, authenticated;
drop trigger if exists trg_login_id on public.profiles;
create trigger trg_login_id after insert on public.profiles for each row execute function public._login_id_trg();
do $$ declare r record; begin for r in select id from public.profiles loop perform public._login_id_new(r.id); end loop; end $$;

-- Свой ID видит каждый; чужой — владелец и директор того же агентства.
create or replace function public.my_login_id(p_user uuid default null) returns text
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select l.code from public._login_ids l join public.profiles t on t.id = l.user_id
   where l.user_id = coalesce(p_user, auth.uid())
     and (l.user_id = auth.uid() or public.is_super()
          or exists (select 1 from public.profiles m where m.id = auth.uid() and m.archived_at is null and m.agency_id = t.agency_id
                       and (m.role::text = 'agency_owner' or (m.role::text = 'member' and coalesce(m.is_director, false)))))
$$;
revoke all on function public.my_login_id(uuid) from public, anon, authenticated;
grant execute on function public.my_login_id(uuid) to authenticated;

-- Окна создания подсказывают, занят ли короткий логин: чем меньше тёзок, тем реже спросим ID.
create or replace function public.login_free(p_login text) returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select case when exists (select 1 from public.profiles m where m.id = auth.uid() and m.archived_at is null and m.role::text in ('superadmin', 'agency_owner', 'member'))
    then not exists (select 1 from auth.users u where split_part(lower(u.email::text), '@', 1) = lower(btrim(coalesce(p_login, '')))) end
$$;
revoke all on function public.login_free(text) from public, anon, authenticated;
grant execute on function public.login_free(text) to authenticated;

create or replace function public.login_resolve(p_login text, p_password text) returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'extensions', 'pg_temp' as $$
declare l text := lower(btrim(coalesce(p_login, ''))); h jsonb; ip text; m text; n int; b text; cn int; kn int;
begin
  if l !~ '^[a-z0-9._+-]{2,64}$' or length(coalesce(p_password, '')) not between 1 and 128 then return '{"state":"no"}'; end if;
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  ip := left(coalesce(nullif(h->>'cf-connecting-ip', ''), nullif(h->>'x-real-ip', ''), nullif(btrim(split_part(h->>'x-forwarded-for', ',', 1)), ''), '-'), 64);
  begin if family(ip::inet) = 6 then ip := host(network(set_masklen(ip::inet, 64))); end if; exception when others then null; end;
  /* вызовы с одного адреса и на один логин — по одному: параллельный подбор предел не обойдёт. Не ждём в очереди: кабинет повторит сам */
  if not pg_try_advisory_xact_lock(hashtext('login-ip:' || ip)) or not pg_try_advisory_xact_lock(hashtext('login:' || l)) then return '{"state":"busy"}'; end if;
  if random() < 0.02 then delete from public._login_tries where at < now() - interval '1 day'; end if;
  if (select count(*) from public._login_tries where key = 'p:' || ip || ' ' || l and at > now() - interval '15 minutes') >= 10
     or (select count(*) from public._login_tries where key = 'l:' || l and at > now() - interval '15 minutes') >= 50
     or (select count(*) from public._login_tries where key = 'i:' || ip and at > now() - interval '15 minutes') >= 40
     or (select count(*) from public._login_tries where key = 'a:' || ip and at > now() - interval '15 minutes') >= 150 then return '{"state":"wait"}'; end if;
  insert into public._login_tries (key) values ('a:' || ip);
  /* сначала отбираем по логину, и только потом сверяем пароль: сверка дорогая */
  with c as materialized (
    select u.email::text as email, u.encrypted_password as h, coalesce(i.code = l, false) as byid
      from auth.users u join public.profiles p on p.id = u.id left join public._login_ids i on i.user_id = u.id
     where (split_part(lower(u.email::text), '@', 1) = l or i.code = l) and p.archived_at is null and p.role::text <> 'superadmin'
       and coalesce(u.encrypted_password, '') like '$2%' and (u.banned_until is null or u.banned_until < now())
     order by coalesce(i.code = l, false) desc, u.id limit 9),
  /* тёзок больше восьми — пароль не перебираем, сразу просим ID; сам ID проверяем всегда */
  k as materialized (select c.* from c where c.byid or (select count(*) from c) <= 8),
  z as materialized (select k.email, k.byid from k where crypt(p_password, k.h) = k.h)
  select (select min(email) from z), (select count(*) from z), (select min(email) from z where byid), (select count(*) from c), (select count(*) from k) into m, n, b, cn, kn;
  if kn = 0 then perform crypt(p_password, '$2a$10$abcdefghijklmnopqrstuu5Lh4gHq0H8J0m4wQ1mYfWb8o0Zy5S3K'); end if;
  if cn > 8 and n = 0 then n := 2; end if;
  if coalesce(n, 0) = 0 then
    insert into public._login_tries (key) values ('l:' || l), ('i:' || ip), ('p:' || ip || ' ' || l);
    return '{"state":"no"}';
  end if;
  if b is not null then return jsonb_build_object('state', 'ok', 'email', b); end if;       -- ID один на всю систему: он решает сразу
  if n = 1 then return jsonb_build_object('state', 'ok', 'email', m); end if;
  return '{"state":"many"}';
end $$;
revoke all on function public.login_resolve(text, text) from public, anon, authenticated;
grant execute on function public.login_resolve(text, text) to anon, authenticated;
commit;
