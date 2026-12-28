-- Файлы брифов: видят клиент проекта и команда проекта. Данные откатываются.
begin;
create temp table _t(n serial, name text, ok boolean, got text) on commit drop;
grant all on _t to authenticated, anon, service_role; grant usage on sequence _t_n_seq to authenticated, anon, service_role;
grant select, insert on storage.objects to authenticated, anon;
create function pg_temp.t(name text, ok boolean, got text default null) returns void language sql as
  $$ insert into _t(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.err(q text) returns text language plpgsql as
  $$ declare x text; n int; begin execute q; get diagnostics n = row_count; return n::text; exception when others then return sqlerrm; end $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;

insert into agencies (id, name) values ('7a000000-0000-0000-0000-00000000000a', 'BF-A'), ('7b000000-0000-0000-0000-00000000000b', 'BF-B');
insert into profiles (id, agency_id, role, is_director, permissions, archived_at) values
  ('7a000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-00000000000a', 'agency_owner', false, '{}', null), ('7a000000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-00000000000a', 'client', false, '{}', null),
  ('7a000000-0000-0000-0000-000000000003', '7a000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"scope":"own"}}', null), ('7a000000-0000-0000-0000-000000000004', '7a000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true}}', now()),
  ('7a000000-0000-0000-0000-000000000005', '7a000000-0000-0000-0000-00000000000a', 'client', false, '{}', null), ('7b000000-0000-0000-0000-00000000000b', '7b000000-0000-0000-0000-00000000000b', 'agency_owner', false, '{}', null);
insert into projects (id, agency_id, client_id, name) values ('7a100000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-00000000000a', '7a000000-0000-0000-0000-000000000002', 'DeTroyd Smart'), ('7a100000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-00000000000a', '7a000000-0000-0000-0000-000000000005', 'DeTroyd System'), ('7b100000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-00000000000b', null, 'DTR SYSTEM');
insert into project_members (project_id, member_id) values ('7a100000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-000000000003');
insert into storage.objects (bucket_id, name) values ('brief-files', '7a100000-0000-0000-0000-000000000001/a.pdf'), ('brief-files', '7a100000-0000-0000-0000-000000000002/b.pdf'), ('brief-files', '7b100000-0000-0000-0000-000000000001/c.pdf'), ('brief-files', 'banner/7a100000-0000-0000-0000-000000000001/d.jpg');

select pg_temp.t('хранилище закрыто, файл до 15 МБ', (select not public and file_size_limit = 15728640 from storage.buckets where id = 'brief-files'));
set local role anon; select pg_temp.who('');
select pg_temp.t('без входа списка файлов нет', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files') = '');
select pg_temp.t('без входа файл не положить', pg_temp.err(format('insert into storage.objects(bucket_id,name) values (%L,%L)', 'brief-files', '7a100000-0000-0000-0000-000000000001/z.html')) like '%row-level security%');
reset role; set local role authenticated;
select pg_temp.who('7a000000-0000-0000-0000-000000000002');
select pg_temp.t('клиент видит файлы и обложку своего проекта', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files') = 'a.pdf,d.jpg', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files'));
select pg_temp.t('клиент прикрепляет файл к своему брифу', pg_temp.err(format('insert into storage.objects(bucket_id,name) values (%L,%L)', 'brief-files', '7a100000-0000-0000-0000-000000000001/new.pdf')) = '1');
select pg_temp.t('а к чужому — отказ', pg_temp.err(format('insert into storage.objects(bucket_id,name) values (%L,%L)', 'brief-files', '7a100000-0000-0000-0000-000000000002/new.pdf')) like '%row-level security%');
select pg_temp.who('7a000000-0000-0000-0000-000000000001');
select pg_temp.t('владелец видит оба своих проекта, чужое агентство — нет', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files') = 'a.pdf,new.pdf,b.pdf,d.jpg', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files'));
select pg_temp.t('владелец ставит обложку', pg_temp.err(format('insert into storage.objects(bucket_id,name) values (%L,%L)', 'brief-files', 'banner/7a100000-0000-0000-0000-000000000001/e.jpg')) = '1');
select pg_temp.who('7a000000-0000-0000-0000-000000000003');
select pg_temp.t('сотрудник «только свои проекты» — только свой', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files') = 'b.pdf', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files'));
select pg_temp.who('7a000000-0000-0000-0000-000000000004');
select pg_temp.t('уволенный — ничего', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files') = '', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files'));
select pg_temp.who('7b000000-0000-0000-0000-00000000000b');
select pg_temp.t('чужое агентство — только своё', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files') = 'c.pdf', (select coalesce(string_agg(split_part(name, '/', case when name like 'banner/%' then 3 else 2 end), ',' order by name), '') from storage.objects where bucket_id = 'brief-files'));
select pg_temp.t('имя без проекта — отказ', pg_temp.err(format('insert into storage.objects(bucket_id,name) values (%L,%L)', 'brief-files', 'x.pdf')) like '%row-level security%');
reset role;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _t order by n;
select (select count(*) from _t where ok) || ' ok · ' || (select count(*) from _t where not ok) || ' fail';
rollback;
