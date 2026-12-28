-- Откат 20261229090000_archived_no_access: уволенные снова смогут войти со своим паролем.
begin;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then alter role authenticator reset pgrst.db_pre_request; end if;
end $$;
notify pgrst, 'reload config';
drop policy if exists archived_none on storage.objects;
drop trigger if exists trg_login_archive on public.profiles;
drop function if exists public._login_on_archive();
drop function if exists public.api_gate();
drop function if exists public.me_archived();
update auth.users set banned_until = null where banned_until = '2999-12-31 00:00:00+00';
commit;
