-- Уволенный сотрудник не входит в кабинет и не читает данные старым ключом входа.
-- 1) увольнение: запрет входа (auth.users.banned_until) и сброс открытых сессий; возврат в команду снимает запрет;
-- 2) уже выданный ключ живёт до часа — его останавливает проверка перед каждым запросом к API и правило хранилища.
-- Суперадмина запрет не касается. Повторный запуск безопасен.
begin;
set local lock_timeout = '3s';

create or replace function public.me_archived() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
                  where p.id = auth.uid() and p.archived_at is not null and coalesce(p.role::text, '') <> 'superadmin')
$$;
revoke all on function public.me_archived() from public;
grant execute on function public.me_archived() to anon, authenticated, service_role;

create or replace function public.api_gate() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.me_archived() then raise exception 'account_archived' using errcode = '42501'; end if;
end $$;
revoke all on function public.api_gate() from public;
grant execute on function public.api_gate() to anon, authenticated, service_role;

-- Метка «запрет поставили мы»: по ней возврат в команду снимает только свой запрет, а не чужой.
create or replace function public._login_on_archive() returns trigger
language plpgsql security definer set search_path = '' as $$
declare mark constant timestamptz := '2999-12-31 00:00:00+00';
begin
  if new.archived_at is not null and old.archived_at is null and coalesce(new.role::text, '') <> 'superadmin' then
    update auth.users set banned_until = mark where id = new.id and (banned_until is null or banned_until < now());
    delete from auth.sessions where user_id = new.id;
  elsif new.archived_at is null and old.archived_at is not null then
    update auth.users set banned_until = null where id = new.id and banned_until = mark;
  end if;
  return null;
end $$;
revoke all on function public._login_on_archive() from public, anon, authenticated;
drop trigger if exists trg_login_archive on public.profiles;
create trigger trg_login_archive after update of archived_at on public.profiles
  for each row when (old.archived_at is distinct from new.archived_at) execute function public._login_on_archive();

-- Кто уволен раньше
update auth.users u set banned_until = '2999-12-31 00:00:00+00' from public.profiles p
 where p.id = u.id and p.archived_at is not null and coalesce(p.role::text, '') <> 'superadmin' and (u.banned_until is null or u.banned_until < now());
delete from auth.sessions s using public.profiles p
 where p.id = s.user_id and p.archived_at is not null and coalesce(p.role::text, '') <> 'superadmin';

drop policy if exists archived_none on storage.objects;
create policy archived_none on storage.objects as restrictive for all to authenticated
  using (not (select public.me_archived())) with check (not (select public.me_archived()));

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    alter role authenticator set pgrst.db_pre_request = 'public.api_gate';
  end if;
end $$;
notify pgrst, 'reload config';
commit;
