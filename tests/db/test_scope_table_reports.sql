-- Отчёт клиенту из дашборда: кто отправляет, кто видит. Данные откатываются.
begin;
create temp table _t(n serial, name text, ok boolean, got text) on commit drop;
grant all on _t to authenticated, anon; grant usage on sequence _t_n_seq to authenticated, anon;
create function pg_temp.t(name text, ok boolean, got text default null) returns void language sql as
  $$ insert into _t(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.err(q text) returns text language plpgsql as
  $$ declare n int; begin execute q; get diagnostics n = row_count; return n::text; exception when others then return sqlerrm; end $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;
create function pg_temp.ins(prj text, tb text, pl text default '{}') returns text language sql as
  $$ select format('insert into project_table_reports(project_id,table_id,title,payload) values (%L,%L,''Декабрь'',%L)', prj, tb, pl) $$;

insert into agencies (id, name) values ('7e000000-0000-0000-0000-00000000000a', 'TR-A'), ('7f000000-0000-0000-0000-00000000000b', 'TR-B');
insert into profiles (id, agency_id, role, is_director, permissions) values
  ('7e000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-00000000000a', 'agency_owner', false, '{}'),
  ('7e000000-0000-0000-0000-000000000002', '7e000000-0000-0000-0000-00000000000a', 'client', false, '{}'),
  ('7e000000-0000-0000-0000-000000000003', '7e000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":false}}'),
  ('7e000000-0000-0000-0000-000000000004', '7e000000-0000-0000-0000-00000000000a', 'client', false, '{}'),
  ('7f000000-0000-0000-0000-000000000001', '7f000000-0000-0000-0000-00000000000b', 'agency_owner', false, '{}');
insert into projects (id, agency_id, client_id, name) values
  ('7e100000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-00000000000a', '7e000000-0000-0000-0000-000000000002', 'DeTroyd Smart'),
  ('7e100000-0000-0000-0000-000000000002', '7e000000-0000-0000-0000-00000000000a', '7e000000-0000-0000-0000-000000000004', 'DeTroyd System'),
  ('7f100000-0000-0000-0000-000000000001', '7f000000-0000-0000-0000-00000000000b', null, 'DTR SYSTEM');
insert into project_tables (id, project_id, title, data) values
  ('7e200000-0000-0000-0000-000000000001', '7e100000-0000-0000-0000-000000000001', 'a', '[]'),
  ('7e200000-0000-0000-0000-000000000002', '7e100000-0000-0000-0000-000000000002', 'b', '[]'),
  ('7f200000-0000-0000-0000-000000000001', '7f100000-0000-0000-0000-000000000001', 'c', '[]');

set local role authenticated;
select pg_temp.who('7e000000-0000-0000-0000-000000000001');
select pg_temp.t('владелец отправляет отчёт в свой проект', pg_temp.err(pg_temp.ins('7e100000-0000-0000-0000-000000000001', '7e200000-0000-0000-0000-000000000001')) = '1');
select pg_temp.t('второй отчёт из того же дашборда не заводится', pg_temp.err(pg_temp.ins('7e100000-0000-0000-0000-000000000001', '7e200000-0000-0000-0000-000000000001')) like '%duplicate key%');
select pg_temp.t('дашборд одного проекта не уходит клиенту другого', pg_temp.err(pg_temp.ins('7e100000-0000-0000-0000-000000000001', '7e200000-0000-0000-0000-000000000002')) like '%row-level security%');
select pg_temp.t('в чужое агентство — отказ', pg_temp.err(pg_temp.ins('7f100000-0000-0000-0000-000000000001', '7f200000-0000-0000-0000-000000000001')) like '%row-level security%');
select pg_temp.t('обновить можно', pg_temp.err('update project_table_reports set title = ''Декабрь, уточнён''') = '1');
select pg_temp.t('перенести отчёт к другому клиенту нельзя', pg_temp.err('update project_table_reports set project_id = ''7e100000-0000-0000-0000-000000000002''') like '%permission denied%');
select pg_temp.t('дату задним числом не поставить', pg_temp.err('update project_table_reports set published_at = ''2020-01-01''') like '%permission denied%');
select pg_temp.t('слишком большой — отказ', pg_temp.err(pg_temp.ins('7e100000-0000-0000-0000-000000000002', '7e200000-0000-0000-0000-000000000002', '{"a":"' || repeat('x', 1600000) || '"}')) like '%check%');

select pg_temp.who('7e000000-0000-0000-0000-000000000002');
select pg_temp.t('клиент видит свой отчёт', (select string_agg(title, ',') from project_table_reports) = 'Декабрь, уточнён');
select pg_temp.t('но не саму таблицу', (select count(*) from project_tables) = 0);
select pg_temp.t('автора отчёта клиенту не отдают', pg_temp.err('select created_by from project_table_reports') like '%permission denied%');
select pg_temp.t('клиент ничего не меняет', pg_temp.err('update project_table_reports set title = ''x''') = '0' and pg_temp.err('delete from project_table_reports') = '0');
select pg_temp.who('7e000000-0000-0000-0000-000000000004');
select pg_temp.t('клиент другого проекта не видит', (select count(*) from project_table_reports) = 0);
select pg_temp.who('7f000000-0000-0000-0000-000000000001');
select pg_temp.t('чужое агентство не видит и не удаляет', (select count(*) from project_table_reports) = 0 and pg_temp.err('delete from project_table_reports') = '0');
select pg_temp.who('7e000000-0000-0000-0000-000000000003');
select pg_temp.t('сотрудник без права менять проекты не отправляет и не убирает', pg_temp.err(pg_temp.ins('7e100000-0000-0000-0000-000000000002', '7e200000-0000-0000-0000-000000000002')) like '%row-level security%' and pg_temp.err('delete from project_table_reports') = '0');
reset role; set local role anon; select pg_temp.who('');
select pg_temp.t('аноним — отказ', pg_temp.err('select id from project_table_reports') like '%permission denied%');
reset role;
update projects set cl_hidden = '["reports"]' where id = '7e100000-0000-0000-0000-000000000001';
set local role authenticated; select pg_temp.who('7e000000-0000-0000-0000-000000000002');
select pg_temp.t('скрыли клиенту «Отчёты» — и база не отдаёт', (select count(*) from project_table_reports) = 0);
reset role;
delete from project_tables where id = '7e200000-0000-0000-0000-000000000001';
select pg_temp.t('удалили дашборд — отчёта у клиента тоже нет', (select count(*) from project_table_reports) = 0);
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _t order by n;
select (select count(*) from _t where ok) || ' ok · ' || (select count(*) from _t where not ok) || ' fail';
rollback;
