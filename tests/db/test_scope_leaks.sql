-- Чужое агентство и клиент: согласования и рекламные данные.
-- В боевой базе правила «…_scope» двух таблиц лежали без «as restrictive»: вместо того чтобы сужать
-- доступ, они его открывали — владелец любого агентства читал чужие согласования прямым запросом.
-- Данные свои; откатываются в конце, чтобы не мешать остальным тестам.
begin;
create temp table _sl(n serial, name text, ok boolean, got text) on commit drop;
grant all on _sl to authenticated, anon; grant usage on sequence _sl_n_seq to authenticated, anon;
create function pg_temp.sl(name text, ok boolean, got text default null) returns void language sql as
  $$ insert into _sl(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.cnt(q text) returns int language plpgsql as
  $$ declare n int; begin execute 'select count(*) from ' || q into n; return n; exception when insufficient_privilege then return -1; end $$;
create function pg_temp.rows(q text) returns int language plpgsql as
  $$ declare n int; begin execute q; get diagnostics n = row_count; return n; exception when insufficient_privilege or check_violation then return -1; end $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;

insert into agencies (id, name) values ('5a000000-0000-0000-0000-00000000000a', 'SL-A'), ('5b000000-0000-0000-0000-00000000000b', 'SL-B');
insert into profiles (id, agency_id, role, is_director, permissions) values
  ('5a000000-0000-0000-0000-000000000001', '5a000000-0000-0000-0000-00000000000a', 'agency_owner', false, '{}'),
  ('5a000000-0000-0000-0000-000000000002', '5a000000-0000-0000-0000-00000000000a', 'client', false, '{}'),
  ('5a000000-0000-0000-0000-000000000003', '5a000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":true,"scope":"own"}}'),
  ('5a000000-0000-0000-0000-000000000004', '5a000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":true}}'),
  ('5a000000-0000-0000-0000-000000000005', '5a000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":false,"edit":false}}'),
  ('5b000000-0000-0000-0000-000000000001', '5b000000-0000-0000-0000-00000000000b', 'agency_owner', false, '{}'),
  ('5b000000-0000-0000-0000-000000000002', '5b000000-0000-0000-0000-00000000000b', 'client', false, '{}'),
  ('5c000000-0000-0000-0000-000000000009', null, 'superadmin', false, '{}');
insert into projects (id, agency_id, client_id, name) values
  ('5a100000-0000-0000-0000-000000000001', '5a000000-0000-0000-0000-00000000000a', '5a000000-0000-0000-0000-000000000002', 'DeTroyd Smart'),
  ('5a100000-0000-0000-0000-000000000002', '5a000000-0000-0000-0000-00000000000a', null, 'DTR SYSTEM');
insert into project_members (project_id, member_id) values ('5a100000-0000-0000-0000-000000000001', '5a000000-0000-0000-0000-000000000003');
insert into task_approvals (project_id, title) values
  ('5a100000-0000-0000-0000-000000000001', 'SL один'), ('5a100000-0000-0000-0000-000000000002', 'SL два');
insert into ad_accounts (id, project_id, provider, name) values
  ('5a200000-0000-0000-0000-000000000001', '5a100000-0000-0000-0000-000000000001', 'meta', 'SL один'),
  ('5a200000-0000-0000-0000-000000000002', '5a100000-0000-0000-0000-000000000002', 'meta', 'SL два');
insert into ad_facts_daily (account_id, entity_key, date, spend) values
  ('5a200000-0000-0000-0000-000000000001', 'К', '2026-12-01', 100), ('5a200000-0000-0000-0000-000000000002', 'К', '2026-12-01', 200);
insert into ad_imports (account_id, file_name) values
  ('5a200000-0000-0000-0000-000000000001', 'a.csv'), ('5a200000-0000-0000-0000-000000000002', 'b.csv');

set local role authenticated;
select pg_temp.who('5b000000-0000-0000-0000-000000000001');
select pg_temp.sl('владелец другого агентства не видит чужих согласований', pg_temp.cnt($$task_approvals where title like 'SL %'$$) = 0, pg_temp.cnt($$task_approvals where title like 'SL %'$$)::text);
select pg_temp.sl('и чужих рекламных кабинетов, фактов и загрузок — тоже',
  pg_temp.cnt('ad_accounts') = 0 and pg_temp.cnt('ad_facts_daily') = 0 and pg_temp.cnt('ad_imports') = 0, pg_temp.cnt('ad_accounts')::text);
select pg_temp.sl('и не может завести кабинет в чужом проекте', pg_temp.rows($$insert into ad_accounts (project_id, name) values ('5a100000-0000-0000-0000-000000000001', 'чужой')$$) = -1);
select pg_temp.who('5b000000-0000-0000-0000-000000000002');
select pg_temp.sl('клиент другого агентства чужих согласований не видит', pg_temp.cnt($$task_approvals where title like 'SL %'$$) = 0, pg_temp.cnt($$task_approvals where title like 'SL %'$$)::text);

select pg_temp.who('5a000000-0000-0000-0000-000000000002');
select pg_temp.sl('клиент видит согласования своего проекта и только их', (select string_agg(title, ',') from task_approvals where title like 'SL %') = 'SL один', (select string_agg(title, ',') from task_approvals));
select pg_temp.sl('сырые рекламные данные клиенту не отдаются даже по его проекту: расход и кампании — рабочие цифры агентства',
  pg_temp.cnt('ad_accounts') = 0 and pg_temp.cnt('ad_facts_daily') = 0 and pg_temp.cnt('ad_imports') = 0, pg_temp.cnt('ad_facts_daily')::text);
select pg_temp.sl('свою запись клиент по-прежнему согласует', pg_temp.rows($$update task_approvals set status = 'approved' where title = 'SL один'$$) = 1);

select pg_temp.who('5a000000-0000-0000-0000-000000000001');
select pg_temp.sl('владелец видит всё своё: два согласования, два кабинета, два факта, две загрузки',
  pg_temp.cnt($$task_approvals where title like 'SL %'$$) = 2 and pg_temp.cnt('ad_accounts') = 2 and pg_temp.cnt('ad_facts_daily') = 2 and pg_temp.cnt('ad_imports') = 2);
select pg_temp.who('5a000000-0000-0000-0000-000000000004');
select pg_temp.sl('сотрудник со всеми проектами — тоже', pg_temp.cnt($$task_approvals where title like 'SL %'$$) = 2 and pg_temp.cnt('ad_accounts') = 2 and pg_temp.cnt('ad_facts_daily') = 2);
select pg_temp.who('5a000000-0000-0000-0000-000000000003');
select pg_temp.sl('сотрудник «только свои проекты» видит согласования и рекламу только своего проекта',
  (select string_agg(title, ',') from task_approvals where title like 'SL %') = 'SL один' and pg_temp.cnt('ad_accounts') = 1 and pg_temp.cnt('ad_facts_daily') = 1 and pg_temp.cnt('ad_imports') = 1,
  pg_temp.cnt('ad_accounts')::text || '/' || pg_temp.cnt('ad_facts_daily')::text);
select pg_temp.sl('и не меняет рекламу чужого для него проекта',
  pg_temp.rows($$update ad_accounts set name = 'x' where id = '5a200000-0000-0000-0000-000000000002'$$) = 0
  and pg_temp.rows($$delete from ad_facts_daily where account_id = '5a200000-0000-0000-0000-000000000002'$$) = 0
  and pg_temp.rows($$insert into ad_accounts (project_id, name) values ('5a100000-0000-0000-0000-000000000002', 'x')$$) = -1);
select pg_temp.sl('а в своём проекте — может', pg_temp.rows($$insert into ad_accounts (project_id, name) values ('5a100000-0000-0000-0000-000000000001', 'свой')$$) = 1);
select pg_temp.who('5a000000-0000-0000-0000-000000000005');
select pg_temp.sl('сотрудник без права на проекты не видит ни того, ни другого', pg_temp.cnt($$task_approvals where title like 'SL %'$$) = 0 and pg_temp.cnt('ad_accounts') = 0 and pg_temp.cnt('ad_facts_daily') = 0);
select pg_temp.who('5c000000-0000-0000-0000-000000000009');
select pg_temp.sl('суперпользователь видит всё', pg_temp.cnt($$task_approvals where title like 'SL %'$$) = 2 and pg_temp.cnt('ad_accounts') = 3 and pg_temp.cnt('ad_facts_daily') = 2);
reset role;
set local role anon; select pg_temp.who('');
select pg_temp.sl('аноним рекламных таблиц не читает вовсе', pg_temp.cnt('ad_accounts') = -1 and pg_temp.cnt('ad_facts_daily') = -1 and pg_temp.cnt('ad_imports') = -1);
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _sl order by n;
select (select count(*) from _sl where ok) || ' ok · ' || (select count(*) from _sl where not ok) || ' fail';

rollback;
