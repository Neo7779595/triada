-- Сохранённые таблицы: кто видит и кто меняет. Данные откатываются.
begin;
create temp table _t(n serial, name text, ok boolean, got text) on commit drop;
grant all on _t to authenticated, anon; grant usage on sequence _t_n_seq to authenticated, anon;
create function pg_temp.t(name text, ok boolean, got text default null) returns void language sql as
  $$ insert into _t(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.err(q text) returns text language plpgsql as
  $$ declare x text; n int; begin execute q; get diagnostics n = row_count; return n::text; exception when others then return sqlerrm; end $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;
create function pg_temp.ins(prj text, title text default 'Июнь', d text default '[]') returns text language sql as
  $$ select format('insert into project_tables(project_id,title,data) values (%L,%L,%L)', prj, title, d) $$;

insert into agencies (id, name) values ('6e000000-0000-0000-0000-00000000000a', 'PT-A'), ('6f000000-0000-0000-0000-00000000000b', 'PT-B');
insert into profiles (id, agency_id, role, is_director, permissions) values
  ('6e000000-0000-0000-0000-000000000001', '6e000000-0000-0000-0000-00000000000a', 'agency_owner', false, '{}'),
  ('6e000000-0000-0000-0000-000000000002', '6e000000-0000-0000-0000-00000000000a', 'client', false, '{}'),
  ('6e000000-0000-0000-0000-000000000003', '6e000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":false}}'),
  ('6f000000-0000-0000-0000-000000000001', '6f000000-0000-0000-0000-00000000000b', 'agency_owner', false, '{}');
insert into projects (id, agency_id, client_id, name) values
  ('6e100000-0000-0000-0000-000000000001', '6e000000-0000-0000-0000-00000000000a', '6e000000-0000-0000-0000-000000000002', 'DeTroyd Smart'),
  ('6e100000-0000-0000-0000-000000000002', '6e000000-0000-0000-0000-00000000000a', null, 'DeTroyd System'),
  ('6f100000-0000-0000-0000-000000000001', '6f000000-0000-0000-0000-00000000000b', null, 'DTR SYSTEM');

set local role authenticated;
select pg_temp.who('6e000000-0000-0000-0000-000000000001');
select pg_temp.t('владелец сохраняет таблицу в свой проект', pg_temp.err(pg_temp.ins('6e100000-0000-0000-0000-000000000001')) = '1');
select pg_temp.t('и видит её', (select count(*) from project_tables) = 1);
select pg_temp.t('в чужой проект — отказ', pg_temp.err(pg_temp.ins('6f100000-0000-0000-0000-000000000001')) like '%row-level security%');
select pg_temp.t('переименовать можно', pg_temp.err('update project_tables set title = ''Июль''') = '1');
select pg_temp.t('перенести к другому клиенту нельзя', pg_temp.err('update project_tables set project_id = ''6e100000-0000-0000-0000-000000000002''') like '%permission denied%');
select pg_temp.t('автора подменить нельзя', pg_temp.err('update project_tables set created_by = null') like '%permission denied%');
select pg_temp.t('сохранить от чужого имени нельзя', pg_temp.err('insert into project_tables(project_id,title,data,created_by) values (''6e100000-0000-0000-0000-000000000001'',''x'',''[]'',null)') like '%permission denied%');
select pg_temp.t('автор записан сам', (select bool_and(created_by = '6e000000-0000-0000-0000-000000000001') from project_tables));
select pg_temp.t('без названия — отказ', pg_temp.err(pg_temp.ins('6e100000-0000-0000-0000-000000000001', '  ')) like '%check%');
select pg_temp.t('вместо таблицы подсунули другое — отказ', pg_temp.err(pg_temp.ins('6e100000-0000-0000-0000-000000000001', 'x', '{}')) like '%check%');
select pg_temp.t('слишком большая — отказ', pg_temp.err(pg_temp.ins('6e100000-0000-0000-0000-000000000001', 'x', '["' || repeat('a', 4600000) || '"]')) like '%check%');

select pg_temp.who('6e000000-0000-0000-0000-000000000002');
select pg_temp.t('клиент не видит сохранённых таблиц', (select count(*) from project_tables) = 0);
select pg_temp.t('клиент не может сохранить, изменить и удалить', pg_temp.err(pg_temp.ins('6e100000-0000-0000-0000-000000000001')) like '%row-level security%'
  and pg_temp.err('update project_tables set title = ''x''') = '0' and pg_temp.err('delete from project_tables') = '0');
select pg_temp.who('6f000000-0000-0000-0000-000000000001');
select pg_temp.t('чужое агентство не видит и не удаляет', (select count(*) from project_tables) = 0 and pg_temp.err('delete from project_tables') = '0');
select pg_temp.who('6e000000-0000-0000-0000-000000000003');
select pg_temp.t('сотрудник с правом смотреть ничего не меняет', pg_temp.err(pg_temp.ins('6e100000-0000-0000-0000-000000000001')) like '%row-level security%' and pg_temp.err('delete from project_tables') = '0');
reset role; set local role anon; select pg_temp.who('');
select pg_temp.t('аноним — отказ', pg_temp.err('select count(*) from project_tables') like '%permission denied%');
reset role;
select pg_temp.t('после всех отказов таблица одна и на месте', (select string_agg(title, ',') from project_tables) = 'Июль');
delete from projects where id = '6e100000-0000-0000-0000-000000000001';
select pg_temp.t('проект удалён — его таблиц тоже нет', (select count(*) from project_tables) = 0);
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _t order by n;
select (select count(*) from _t where ok) || ' ok · ' || (select count(*) from _t where not ok) || ' fail';
rollback;
