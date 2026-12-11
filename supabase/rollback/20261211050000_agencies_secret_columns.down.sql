-- Откат 20261211050000_agencies_secret_columns.sql: снова отдаёт кабинету пароль владельца,
-- токен бота и код командной группы — только вместе с заменой пароля владельца.
begin;
grant select, insert, update on public.agencies to anon, authenticated;
drop function if exists public.agency_team_code();
commit;
