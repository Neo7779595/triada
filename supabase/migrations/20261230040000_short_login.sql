-- Короткий логин: человек пишет «nur» и пароль, полный адрес «nur@agency.triada.app» подставляет база.
--   * адрес отдаётся только вместе с верным паролем: без него функция не говорит даже, есть ли такой логин;
--   * «nur» есть в двух агентствах — решает пароль; пароль одинаковый у обоих — вернём оба, человек выберет агентство;
--   * подбор: не больше 10 неверных попыток на логин и 40 с одного адреса сети за 15 минут. Полный адрес при этом работает как раньше;
--   * суперадмин по короткому логину не входит; уволенный и заблокированный — тоже;
--   * сам вход прежний: кабинет получает адрес и входит с паролем через Supabase Auth.
-- Повторный запуск не падает.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public._login_tries (
  key text not null,                                      -- 'l:' + логин или 'i:' + адрес сети; пароль не хранится
  at timestamptz not null default now()
);
create index if not exists login_tries_key_idx on public._login_tries (key, at);
alter table public._login_tries enable row level security;
revoke all on public._login_tries from public, anon, authenticated;

create or replace function public.login_resolve(p_login text, p_password text) returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'extensions', 'pg_temp' as $$
declare l text := lower(btrim(coalesce(p_login, ''))); h jsonb; ip text; r jsonb; n int;
begin
  if l !~ '^[a-z0-9._+-]{2,64}$' or length(coalesce(p_password, '')) not between 1 and 128 then return '{"state":"no"}'; end if;
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  ip := left(coalesce(nullif(h->>'cf-connecting-ip', ''), nullif(h->>'x-real-ip', ''), nullif(btrim(split_part(h->>'x-forwarded-for', ',', 1)), ''), '-'), 64);
  perform pg_advisory_xact_lock(hashtext('login:' || l));          -- попытки на один логин — по очереди: параллельный подбор предел не обойдёт
  delete from public._login_tries where at < now() - interval '1 day';
  if (select count(*) from public._login_tries where key = 'l:' || l and at > now() - interval '15 minutes') >= 10
     or (select count(*) from public._login_tries where key = 'i:' || ip and at > now() - interval '15 minutes') >= 40 then return '{"state":"wait"}'; end if;
  /* сначала отбираем по логину, и только потом сверяем пароль: сверка дорогая */
  with c as materialized (
    select u.email::text as email, u.encrypted_password as h, coalesce(nullif(btrim(a.name), ''), 'Кабинет') as agency
      from auth.users u join public.profiles p on p.id = u.id left join public.agencies a on a.id = p.agency_id
     where split_part(lower(u.email::text), '@', 1) = l and p.archived_at is null and p.role::text <> 'superadmin'
       and coalesce(u.encrypted_password, '') like '$2%' and (u.banned_until is null or u.banned_until < now())
     order by u.id limit 20)
  select jsonb_agg(jsonb_build_object('email', c.email, 'agency', c.agency) order by c.agency), count(*) into r, n
    from c where crypt(p_password, c.h) = c.h;
  if coalesce(n, 0) = 0 then
    insert into public._login_tries (key) values ('l:' || l), ('i:' || ip);
    return '{"state":"no"}';
  end if;
  if n = 1 then return jsonb_build_object('state', 'ok', 'email', r->0->>'email'); end if;
  return jsonb_build_object('state', 'many', 'list', r);
end $$;
revoke all on function public.login_resolve(text, text) from public, anon, authenticated;
grant execute on function public.login_resolve(text, text) to anon, authenticated;
commit;
