-- Увольнение закрывает вход, сессии и запросы старым ключом; возврат открывает. Данные откатываются.
begin;
create temp table _t(n serial, name text, ok boolean, got text) on commit drop;
grant all on _t to authenticated, anon, service_role; grant usage on sequence _t_n_seq to authenticated, anon, service_role;
grant select, insert on storage.objects to authenticated, anon;
create function pg_temp.t(name text, ok boolean, got text default null) returns void language sql as
  $$ insert into _t(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.err(q text) returns text language plpgsql as
  $$ declare x text; n int; begin execute q; get diagnostics n = row_count; return n::text; exception when others then return sqlerrm; end $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;

insert into agencies (id, name) values ('7a000000-0000-0000-0000-00000000000a', 'AR-A');
insert into auth.users (id, email, banned_until) values ('7a000000-0000-0000-0000-000000000001', 'a1', null), ('7a000000-0000-0000-0000-000000000002', 'a2', null), ('7a000000-0000-0000-0000-000000000003', 'a3', now() + interval '1 day'), ('7a000000-0000-0000-0000-000000000004', 'a4', null);
insert into profiles (id, agency_id, role, is_director, permissions) values
  ('7a000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-00000000000a', 'agency_owner', false, '{}'), ('7a000000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true}}'),
  ('7a000000-0000-0000-0000-000000000003', '7a000000-0000-0000-0000-00000000000a', 'member', false, '{}'), ('7a000000-0000-0000-0000-000000000004', '7a000000-0000-0000-0000-00000000000a', 'superadmin', false, '{}');
insert into auth.sessions (user_id) values ('7a000000-0000-0000-0000-000000000001'), ('7a000000-0000-0000-0000-000000000002'), ('7a000000-0000-0000-0000-000000000002'), ('7a000000-0000-0000-0000-000000000004');
insert into storage.objects (bucket_id, name) select 'task-files', '7a000000-0000-0000-0000-00000000000a/x.png' where exists (select 1 from storage.buckets where id = 'task-files');

set local role authenticated; select pg_temp.who('7a000000-0000-0000-0000-000000000002');
select pg_temp.t('работающий сотрудник: запрос проходит', pg_temp.err('select public.api_gate()') = '1' and not public.me_archived());
reset role; select pg_temp.who('');
update profiles set archived_at = now() where id in ('7a000000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-000000000003', '7a000000-0000-0000-0000-000000000004');
select pg_temp.t('уволен — вход закрыт', (select banned_until > now() + interval '100 years' from auth.users where id = '7a000000-0000-0000-0000-000000000002'));
select pg_temp.t('его сессии сброшены, чужие целы', (select count(*) from auth.sessions where user_id = '7a000000-0000-0000-0000-000000000002') = 0 and (select count(*) from auth.sessions where user_id = '7a000000-0000-0000-0000-000000000001') = 1);
select pg_temp.t('чужой запрет не перезаписан', (select banned_until < now() + interval '2 days' from auth.users where id = '7a000000-0000-0000-0000-000000000003'));
select pg_temp.t('суперадмина не запирает', (select banned_until is null from auth.users where id = '7a000000-0000-0000-0000-000000000004') and (select count(*) from auth.sessions where user_id = '7a000000-0000-0000-0000-000000000004') = 1);

set local role authenticated; select pg_temp.who('7a000000-0000-0000-0000-000000000002');
select pg_temp.t('старый ключ — отказ на любой запрос', pg_temp.err('select public.api_gate()') = 'account_archived', pg_temp.err('select public.api_gate()'));
select pg_temp.t('и файлов не видно', (select count(*) from storage.objects) = 0);
select pg_temp.who('7a000000-0000-0000-0000-000000000001');
select pg_temp.t('владелец работает как прежде', pg_temp.err('select public.api_gate()') = '1');
reset role; set local role anon; select pg_temp.who('');
select pg_temp.t('без входа (сайт, форма брони) запрос проходит', pg_temp.err('select public.api_gate()') = '1');
reset role; set local role service_role;
select pg_temp.t('служба работает как прежде', pg_temp.err('select public.api_gate()') = '1');
reset role;

update profiles set archived_at = null where id in ('7a000000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-000000000003');
select pg_temp.t('вернули в команду — вход открыт', (select banned_until is null from auth.users where id = '7a000000-0000-0000-0000-000000000002'));
select pg_temp.t('чужой запрет возвратом не снят', (select banned_until is not null from auth.users where id = '7a000000-0000-0000-0000-000000000003'));
set local role authenticated; select pg_temp.who('7a000000-0000-0000-0000-000000000002');
select pg_temp.t('и запросы снова проходят', pg_temp.err('select public.api_gate()') = '1');
reset role;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _t order by n;
select (select count(*) from _t where ok) || ' ok · ' || (select count(*) from _t where not ok) || ' fail';
rollback;
