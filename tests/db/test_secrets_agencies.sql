-- Агентства: пароль владельца, логин, токен бота, чат владельца и код командной группы —
-- не читаются и не пишутся из кабинета; код группы — функцией agency_team_code владельцу.
-- Остальные колонки — читаются (новую колонку не забыли выдать). Идёт после test_presentations.sql.
create or replace function public.t19(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t19(text, boolean, text) to authenticated, anon;
truncate public._results;
-- как PostgREST: вошедший — роль authenticated в claims (иначе сторож агентства примет нас за службу)
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claim.role', 'authenticated', false) $$;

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
select t19('…ни логин, ни токен бота, ни чат владельца, ни код командной группы',
  refused($q$select access_login from agencies$q$) and refused($q$select tg_bot_token from agencies$q$) and refused($q$select tg_owner_chat from agencies$q$)
  and refused($q$select tg_team_code from agencies$q$));
select t19('подобрать пароль условием тоже нельзя', refused($q$select id from agencies where access_pass like 'p%'$q$));
select t19('клиенту код группы функцией не отдаётся', agency_team_code() is null);
select t19('select * — отказ: всё скрытое только явным списком колонок', refused($q$select * from agencies$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000a9e1');
select t19('сотрудник не читает пароль владельца', refused($q$select access_pass from agencies$q$));
select t19('сотруднику без права на команду код группы не отдаётся', agency_team_code() is null);
reset role;
update profiles set permissions = '{"team": {"view": true, "edit": true}}' where id = '00000000-0000-0000-0000-00000000a9e1';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000a9e1');
select t19('сотрудник, который ведёт команду, код получает', agency_team_code() = 'TEAM-ABCD', agency_team_code());
reset role;
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000a9e1';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000a9e1');
select t19('…а уволенный — уже нет', agency_team_code() is null);
select pg_temp.as_('00000000-0000-0000-0000-00000000a9a1');
select t19('и сам владелец из кабинета — тоже (пароль — только у служебных функций)', refused($q$select access_pass from agencies$q$));
select t19('владелец получает код командной группы функцией', agency_team_code() = 'TEAM-ABCD', agency_team_code());
select t19('владелец не может вписать себе чат владельца или пароль',
  refused($q$update agencies set tg_owner_chat = '999' where id = 'a1000000-0000-0000-0000-0000000000a9'$q$)
  and refused($q$update agencies set access_pass = 'x' where id = 'a1000000-0000-0000-0000-0000000000a9'$q$)
  and refused($q$update agencies set tg_team_code = 'TEAM-ZZZZ' where id = 'a1000000-0000-0000-0000-0000000000a9'$q$));
select t19('владелец не продлевает себе оплату и не меняет тариф',
  refused($q$update agencies set paid_until = '2099-01-01' where id = 'a1000000-0000-0000-0000-0000000000a9'$q$)
  and refused($q$update agencies set plan = 'max' where id = 'a1000000-0000-0000-0000-0000000000a9'$q$)
  and refused($q$update agencies set slug = 'x', logo_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1000000-0000-0000-0000-0000000000a9/0.png' where id = 'a1000000-0000-0000-0000-0000000000a9'$q$));
update agencies set logo_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1000000-0000-0000-0000-0000000000a9/logo.png' where id = 'a1000000-0000-0000-0000-0000000000a9';
select t19('…а логотип — может', (select logo_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1000000-0000-0000-0000-0000000000a9/logo.png' from agencies where id = 'a1000000-0000-0000-0000-0000000000a9'));
select t19('правка с возвратом id работает, с возвратом * — отказ (кабинет просит id)',
  not refused($q$update agencies set logo_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1000000-0000-0000-0000-0000000000a9/2.png' where id = 'a1000000-0000-0000-0000-0000000000a9' returning id$q$)
  and refused($q$update agencies set logo_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1000000-0000-0000-0000-0000000000a9/3.png' where id = 'a1000000-0000-0000-0000-0000000000a9' returning *$q$));
reset role;
set role anon;
select t19('аноним — тем более', refused($q$select access_pass from agencies$q$));
reset role;
select t19('все остальные колонки агентства кабинету выданы — новую колонку не забыли',
  not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'agencies'
    and c.column_name not in ('access_pass', 'access_login', 'tg_bot_token', 'tg_owner_chat', 'tg_team_code')
    and not (has_column_privilege('authenticated', 'public.agencies', c.column_name, 'select')
             and has_column_privilege('authenticated', 'public.agencies', c.column_name, 'update'))),
  (select string_agg(column_name, ',') from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'agencies'
    and c.column_name not in ('access_pass', 'access_login', 'tg_bot_token', 'tg_owner_chat', 'tg_team_code')
    and not (has_column_privilege('authenticated', 'public.agencies', c.column_name, 'select')
             and has_column_privilege('authenticated', 'public.agencies', c.column_name, 'update'))));
select t19('новый код группы сам себе выбирает свободный — кабинет его функцию не зовёт',
  not has_function_privilege('authenticated', 'public.gen_team_link_code()', 'execute'));
select t19('служба (service_role) читает всё', has_column_privilege('service_role', 'public.agencies', 'access_pass', 'select'));
select set_config('request.jwt.claim.role', '', false);           -- служба: миграция или функция оплаты
update agencies set paid_until = '2027-01-01', plan = 'pro' where id = 'a1000000-0000-0000-0000-0000000000a9';
select t19('служба (миграция, оплата) тариф и оплату меняет', (select paid_until = '2027-01-01' and plan = 'pro' from agencies where id = 'a1000000-0000-0000-0000-0000000000a9'));
insert into profiles (id, agency_id, role) values ('00000000-0000-0000-0000-00000000a9f1', null, 'superadmin');
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000a9f1');
update agencies set plan = 'max' where id = 'a1000000-0000-0000-0000-0000000000a9';
reset role;
select t19('суперадмин меняет тариф из кабинета', (select plan = 'max' from agencies where id = 'a1000000-0000-0000-0000-0000000000a9'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
