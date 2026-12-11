-- Агентства: пароль владельца, логин, токен бота и чат владельца — не читаются из кабинета.
-- Остальные колонки — читаются (новую колонку не забыли выдать). Идёт после test_presentations.sql.
create or replace function public.t19(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t19(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

insert into agencies (id, name, slug, access_pass, access_login, tg_bot_token, tg_owner_chat, tg_team_code)
values ('a1000000-0000-0000-0000-0000000000a9', 'Секретное', 'sec', 'pass-xyz', 'owner@x', '123:AAtoken', '777', 'TEAM-ABCD');
insert into profiles (id, agency_id, role) values
  ('00000000-0000-0000-0000-00000000a9c1', 'a1000000-0000-0000-0000-0000000000a9', 'client'),
  ('00000000-0000-0000-0000-00000000a9e1', 'a1000000-0000-0000-0000-0000000000a9', 'member'),
  ('00000000-0000-0000-0000-00000000a9a1', 'a1000000-0000-0000-0000-0000000000a9', 'agency_owner');

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000a9c1');
select t19('клиент видит своё агентство (название)', (select name = 'Секретное' from agencies where id = 'a1000000-0000-0000-0000-0000000000a9'));
select t19('клиент не читает пароль владельца', refused($q$select access_pass from agencies$q$));
select t19('…ни логин, ни токен бота, ни чат владельца',
  refused($q$select access_login from agencies$q$) and refused($q$select tg_bot_token from agencies$q$) and refused($q$select tg_owner_chat from agencies$q$));
select t19('select * — отказ: всё скрытое только явным списком колонок', refused($q$select * from agencies$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000a9e1');
select t19('сотрудник не читает пароль владельца', refused($q$select access_pass from agencies$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000a9a1');
select t19('и сам владелец из кабинета — тоже (пароль — только у служебных функций)', refused($q$select access_pass from agencies$q$));
reset role;
set role anon;
select t19('аноним — тем более', refused($q$select access_pass from agencies$q$));
reset role;
select t19('все остальные колонки агентства кабинету выданы — новую колонку не забыли',
  not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'agencies'
    and c.column_name not in ('access_pass', 'access_login', 'tg_bot_token', 'tg_owner_chat')
    and not has_column_privilege('authenticated', 'public.agencies', c.column_name, 'select')),
  (select string_agg(column_name, ',') from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'agencies'
    and c.column_name not in ('access_pass', 'access_login', 'tg_bot_token', 'tg_owner_chat')
    and not has_column_privilege('authenticated', 'public.agencies', c.column_name, 'select')));
select t19('служба (service_role) читает всё', has_column_privilege('service_role', 'public.agencies', 'access_pass', 'select'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
