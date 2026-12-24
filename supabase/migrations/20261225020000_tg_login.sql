-- Вход в кабинет из Telegram: пароль один раз, дальше кабинет открывается сам.
--
-- Связь «Telegram ↔ вход» хранится отдельно от profiles.tg_user_id. Та связь — для уведомлений и ставится по коду
-- EMP-XXXX (код видит и руководитель), поэтому входом она быть не может. Эту создаёт только функция tg-login:
-- человек только что вошёл по паролю И ввёл код, который бот прислал в этот самый Telegram. Без кода нельзя: подпись
-- Telegram говорит, кто её получил, а не кто сидит за экраном, — ссылкой с чужой подписью к кабинету привязали бы чужой Telegram.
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
  last_at timestamptz not null default now(),
  hits int not null default 0, hits_at timestamptz not null default now()   -- не больше 10 входов за 5 минут
);
-- Код подтверждения: хеш, 5 минут, 5 попыток; один на Telegram.
create table if not exists public._tg_login_codes (
  tg_user_id text primary key check (tg_user_id ~ '^[0-9]{1,20}$'),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  code_hash text not null, tries int not null default 0, sent int not null default 1,
  sent_from timestamptz not null default now(), expires_at timestamptz not null
);
alter table public._tg_login_codes enable row level security;
revoke all on public._tg_login_codes from public, anon, authenticated;
grant select, insert, update, delete on public._tg_login_codes to service_role;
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
     and coalesce(u.email, '') not in ('', 'detroyd@detroyd.triada.app')      -- демо-вход общий: его никому не запоминаем
     and coalesce(u.encrypted_password, '') <> '' and (u.banned_until is null or u.banned_until < now())
$$;

-- Код подтверждения: функция придумала его и сейчас отправит в этот Telegram. Не чаще трёх раз за 10 минут — на Telegram и на вход.
create or replace function public.tg_login_ask(p_profile uuid, p_tg text, p_code text) returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n int;
begin
  if p_code !~ '^[0-9]{6}$' or not exists (select 1 from public._tg_login_user(p_profile)) then return 'denied'; end if;
  perform pg_advisory_xact_lock(hashtext('tg_login'));             -- одна очередь на всех: запрос короткий и редкий, а счёт общий для входа и Telegram
  delete from public._tg_login_codes where sent_from < now() - interval '10 minutes' and expires_at < now();
  select coalesce(max(sent), 0) into n from public._tg_login_codes where tg_user_id = p_tg or profile_id = p_profile;
  if n >= 3 then return 'wait'; end if;
  insert into public._tg_login_codes (tg_user_id, profile_id, code_hash, sent, expires_at)
    values (p_tg, p_profile, encode(sha256(convert_to(p_tg || ':' || p_profile || ':' || p_code, 'UTF8')), 'hex'), n + 1, now() + interval '5 minutes')
  on conflict (tg_user_id) do update set profile_id = excluded.profile_id, code_hash = excluded.code_hash, tries = 0, sent = excluded.sent, expires_at = excluded.expires_at;
  return 'ok';
end $$;

-- Запомнить вход: код верный. «code» — неверный, «expired» — вышло время или попытки.
create or replace function public.tg_login_link(p_profile uuid, p_tg text, p_name text, p_code text) returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare u record; c public._tg_login_codes;
begin
  select * into c from public._tg_login_codes where tg_user_id = p_tg and profile_id = p_profile for update;
  if not found or c.expires_at < now() or c.tries >= 5 then return 'expired'; end if;
  if c.code_hash is distinct from encode(sha256(convert_to(p_tg || ':' || p_profile || ':' || coalesce(p_code, ''), 'UTF8')), 'hex') then
    update public._tg_login_codes set tries = tries + 1 where tg_user_id = p_tg;
    return 'code';
  end if;
  select * into u from public._tg_login_user(p_profile);
  if not found then return 'denied'; end if;
  update public._tg_login_codes set code_hash = '', expires_at = now() - interval '1 second' where tg_user_id = p_tg;   -- гасим код, счётчик отправок остаётся
  insert into public._tg_logins (tg_user_id, profile_id, tg_name, pw_mark) values (p_tg, p_profile, left(nullif(trim(p_name), ''), 80), u.pw_mark)
  on conflict (tg_user_id) do update set profile_id = excluded.profile_id, tg_name = excluded.tg_name, pw_mark = excluded.pw_mark, last_at = now(),
    created_at = case when public._tg_logins.profile_id = excluded.profile_id then public._tg_logins.created_at else now() end;
  return 'ok';
end $$;

-- «Выйти» внутри Telegram: связь этого Telegram снимается, к кому бы она ни вела.
create or replace function public.tg_login_forget(p_tg text) returns void
language sql security definer set search_path to 'public', 'pg_temp' as $$
  update public._tg_login_codes set code_hash = '', expires_at = now() - interval '1 second' where tg_user_id = p_tg;   -- не удаляем: иначе «Выйти» обнуляло бы предел отправок
  delete from public._tg_logins where tg_user_id = p_tg;
$$;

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
  if l.hits_at > now() - interval '5 minutes' and l.hits >= 10 then return jsonb_build_object('state', 'none'); end if;
  update public._tg_logins set last_at = now(), hits = case when hits_at > now() - interval '5 minutes' then hits + 1 else 1 end,
    hits_at = case when hits_at > now() - interval '5 minutes' then hits_at else now() end where tg_user_id = p_tg;
  return jsonb_build_object('state', 'ok', 'email', u.email);
end $$;

-- Увольнение снимает вход сразу, не дожидаясь попытки.
create or replace function public._tg_login_on_archive() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  delete from public._tg_logins where profile_id = new.id;
  delete from public._tg_login_codes where profile_id = new.id;
  return null;
end $$;
drop trigger if exists trg_tg_login_archive on public.profiles;
create trigger trg_tg_login_archive after update of archived_at on public.profiles for each row
  when (new.archived_at is not null and old.archived_at is null) execute function public._tg_login_on_archive();

do $$ declare f text; begin
  foreach f in array array['_tg_login_user(uuid)', 'tg_login_ask(uuid, text, text)', 'tg_login_link(uuid, text, text, text)', 'tg_login_forget(text)', 'tg_login_take(text)', '_tg_login_on_archive()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  grant execute on function public.tg_login_ask(uuid, text, text), public.tg_login_link(uuid, text, text, text), public.tg_login_forget(text), public.tg_login_take(text) to service_role;
end $$;

-- Секрет служебного вызова tg-login (поставить кнопку бота) — в Vault, как у booking-notify; значение нигде не печатается.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'fn:tg-login') then
    perform vault.create_secret(encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text || random()::text, 'UTF8')), 'hex'),
                                'fn:tg-login', 'заголовок x-fn-secret: кнопка меню бота → tg-login');
  end if;
end $$;
