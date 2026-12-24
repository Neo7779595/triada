-- Вход в кабинет из Telegram: пароль один раз, дальше кабинет открывается сам.
--
-- Связь «Telegram ↔ вход» хранится отдельно от profiles.tg_user_id. Та связь — для уведомлений и ставится по коду
-- EMP-XXXX (код видит и руководитель), поэтому входом она быть не может. Эту создаёт только функция tg-login:
-- человек уже вошёл по паролю, а Telegram подтвердил подписью, кто открыл приложение.
--   * один Telegram — один вход: вошли под другим — связь переезжает; у одного входа может быть несколько Telegram;
--   * сменили пароль, уволили, заблокировали — связь больше не пускает и удаляется;
--   * суперадмин через Telegram не входит;
--   * имя с «_» — служебная таблица: снять свой вход можно и в замороженном агентстве;
--   * свои связи человек видит и может снять сам; ставить их из браузера нельзя.
create table if not exists public._tg_logins (
  tg_user_id text primary key check (tg_user_id ~ '^[0-9]{1,20}$'),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  tg_name text,
  pw_mark text not null,                                  -- отпечаток хеша пароля на момент входа; наружу не отдаётся
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index if not exists tg_logins_profile_idx on public._tg_logins (profile_id);
alter table public._tg_logins enable row level security;
revoke all on public._tg_logins from public, anon, authenticated;
grant select (tg_user_id, profile_id, tg_name, created_at, last_at), delete on public._tg_logins to authenticated;
grant select, insert, update, delete on public._tg_logins to service_role;
drop policy if exists tg_logins_own_read on public._tg_logins;
create policy tg_logins_own_read on public._tg_logins for select to authenticated using (profile_id = (select auth.uid()));
drop policy if exists tg_logins_own_delete on public._tg_logins;
create policy tg_logins_own_delete on public._tg_logins for delete to authenticated using (profile_id = (select auth.uid()));

-- Кого вообще можно пускать: живой профиль не суперадмина и незаблокированная учётная запись.
create or replace function public._tg_login_user(p_profile uuid) returns table (email text, pw_mark text)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select u.email::text, encode(sha256(convert_to(u.id::text || ':' || u.encrypted_password, 'UTF8')), 'hex')
    from auth.users u join public.profiles p on p.id = u.id
   where u.id = p_profile and p.archived_at is null and p.role::text <> 'superadmin'
     and coalesce(u.email, '') <> '' and coalesce(u.encrypted_password, '') <> '' and (u.banned_until is null or u.banned_until < now())
$$;

-- Запомнить вход: человек вошёл по паролю внутри Telegram.
create or replace function public.tg_login_link(p_profile uuid, p_tg text, p_name text) returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare u record;
begin
  select * into u from public._tg_login_user(p_profile);
  if not found then return 'denied'; end if;
  insert into public._tg_logins (tg_user_id, profile_id, tg_name, pw_mark) values (p_tg, p_profile, left(nullif(trim(p_name), ''), 80), u.pw_mark)
  on conflict (tg_user_id) do update set profile_id = excluded.profile_id, tg_name = excluded.tg_name, pw_mark = excluded.pw_mark, last_at = now(),
    created_at = case when public._tg_logins.profile_id = excluded.profile_id then public._tg_logins.created_at else now() end;
  return 'ok';
end $$;

-- Войти по связи: «ok» и адрес учётной записи; «none» — связи нет; «password» — пароль сменили или доступ закрыт, связь снята.
create or replace function public.tg_login_take(p_tg text) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare l public._tg_logins; u record;
begin
  select * into l from public._tg_logins where tg_user_id = p_tg for update;
  if not found then return jsonb_build_object('state', 'none'); end if;
  select * into u from public._tg_login_user(l.profile_id);
  if not found or u.pw_mark is distinct from l.pw_mark then
    delete from public._tg_logins where tg_user_id = p_tg;
    return jsonb_build_object('state', 'password');
  end if;
  update public._tg_logins set last_at = now() where tg_user_id = p_tg;
  return jsonb_build_object('state', 'ok', 'email', u.email);
end $$;

-- Увольнение снимает вход сразу, не дожидаясь попытки.
create or replace function public._tg_login_on_archive() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  delete from public._tg_logins where profile_id = new.id;
  return null;
end $$;
drop trigger if exists trg_tg_login_archive on public.profiles;
create trigger trg_tg_login_archive after update of archived_at on public.profiles for each row
  when (new.archived_at is not null and old.archived_at is null) execute function public._tg_login_on_archive();

do $$ declare f text; begin
  foreach f in array array['_tg_login_user(uuid)', 'tg_login_link(uuid, text, text)', 'tg_login_take(text)', '_tg_login_on_archive()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  grant execute on function public.tg_login_link(uuid, text, text), public.tg_login_take(text) to service_role;
end $$;

-- Секрет служебного вызова tg-login (поставить кнопку бота) — в Vault, как у booking-notify; значение нигде не печатается.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'fn:tg-login') then
    perform vault.create_secret(encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text || random()::text, 'UTF8')), 'hex'),
                                'fn:tg-login', 'заголовок x-fn-secret: кнопка меню бота → tg-login');
  end if;
end $$;
