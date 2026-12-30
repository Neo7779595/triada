-- Категории «Базы знаний»: общие для агентства, чужие не видны, править можно только с правом.
create or replace function public.t41(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t41(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, false), set_config('request.jwt.claims', case when u = '' then '' else '{"sub":"' || u || '"}' end, false); $$;
insert into agencies (id, name) values ('a4100000-0000-0000-0000-000000000001', 'DeTroyd Smart'), ('a4100000-0000-0000-0000-000000000002', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions) values
  ('00000000-0000-0000-0000-0000000041a1', 'a4100000-0000-0000-0000-000000000001', 'agency_owner', '{}'),
  ('00000000-0000-0000-0000-0000000041a2', 'a4100000-0000-0000-0000-000000000001', 'member', '{"kb":{"view":true}}'),
  ('00000000-0000-0000-0000-0000000041a3', 'a4100000-0000-0000-0000-000000000001', 'member', '{}'),
  ('00000000-0000-0000-0000-0000000041b1', 'a4100000-0000-0000-0000-000000000002', 'agency_owner', '{}');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000041a1');
insert into kb_categories (agency_id, name, color) values ('a4100000-0000-0000-0000-000000000001', 'Брендбук', '#37E6C8');
select t41('владелец завёл категорию', (select count(*) from kb_categories) = 1);
do $$ begin
  begin insert into kb_categories (agency_id, name) values ('a4100000-0000-0000-0000-000000000001', ' брендбук '); perform t41('вторая такая же, но с другой буквой — отказ', false);
  exception when unique_violation then perform t41('вторая такая же, но с другой буквой — отказ', true); end;
  begin insert into kb_categories (agency_id, name) values ('a4100000-0000-0000-0000-000000000002', 'Чужая'); perform t41('в чужое агентство не записать', false);
  exception when insufficient_privilege then perform t41('в чужое агентство не записать', true); end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000041a2');
select t41('коллега с доступом к разделу видит ту же категорию', (select string_agg(name, ',') from kb_categories) = 'Брендбук');
do $$ begin begin insert into kb_categories (agency_id, name) values ('a4100000-0000-0000-0000-000000000001', 'Моя'); perform t41('без права правки не завести', false);
  exception when insufficient_privilege then perform t41('без права правки не завести', true); end; end $$;
with d as (delete from kb_categories returning 1) select t41('и не удалить', (select count(*) from d) = 0);
select pg_temp.as_user('00000000-0000-0000-0000-0000000041a3');
select t41('кому раздел закрыт, не видит категорий', (select count(*) from kb_categories) = 0);
select pg_temp.as_user('00000000-0000-0000-0000-0000000041b1');
select t41('другое агентство не видит', (select count(*) from kb_categories) = 0);
insert into kb_categories (agency_id, name) values ('a4100000-0000-0000-0000-000000000002', 'Брендбук');
select t41('в другом агентстве то же название разрешено', (select count(*) from kb_categories) = 1);
reset role;
update agencies set status = 'suspended' where id = 'a4100000-0000-0000-0000-000000000002';
set role authenticated;
do $$ begin begin insert into kb_categories (agency_id, name) values ('a4100000-0000-0000-0000-000000000002', 'Новая'); perform t41('замороженное агентство не пишет', false);
  exception when insufficient_privilege then perform t41('замороженное агентство не пишет', true); end; end $$;
reset role;
select pg_temp.as_user('');
select t41('гостю таблица закрыта', not has_table_privilege('anon', 'public.kb_categories', 'select'));
delete from kb_categories where agency_id::text like 'a4100000%'; delete from profiles where id::text like '%0000000041__'; delete from agencies where id::text like 'a4100000%';
select case when ok then '  ✓ ' else '  ✗ ' end || name || coalesce(' — ' || got, '') from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
