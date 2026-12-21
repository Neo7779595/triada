-- Замороженное агентство (миграция 20261222130000_agency_frozen_lock): в кабинете ничего нельзя записать.
-- Агентство F заморожено (владелец uF, клиент cF), агентство A работает (владелец uA), uS — владелец платформы.
-- На бумаге:
--   uF: insert / update / delete проекта — agency_frozen; и под ролью authenticated — agency_frozen, а не отказ RLS;
--   cF (клиент F): запись задачи — agency_frozen;  uF правит свой профиль (profiles вне правила) — можно;
--   чтение uF не перехватывается; uA пишет; uS пишет в F; запись без пользователя (cron) проходит;
--   uS снял заморозку — uF снова пишет; правило стоит на всех таблицах public, кроме profiles и служебных «_…»;
--   anon не вызывает agency_frozen_me().
create or replace function public.tfz(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tfz(text, boolean, text) to authenticated, anon, service_role;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false) $$;
create or replace function pg_temp.nobody() returns void language sql as $$
  select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;

select pg_temp.nobody();
insert into agencies (id, name, status) values
  ('a1000000-0000-0000-0000-0000000003f1', 'DTR SYSTEM', 'suspended'),
  ('a1000000-0000-0000-0000-0000000003f2', 'DeTroyd Smart', 'active');
insert into profiles (id, agency_id, role, permissions, is_director, full_name) values
  ('00000000-0000-0000-0000-0000000003f1', 'a1000000-0000-0000-0000-0000000003f1', 'agency_owner', '{}', false, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000003f2', 'a1000000-0000-0000-0000-0000000003f1', 'client', '{}', false, 'Худойберди'),
  ('00000000-0000-0000-0000-0000000003f3', 'a1000000-0000-0000-0000-0000000003f2', 'agency_owner', '{}', false, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000003f0', null, 'superadmin', '{}', false, 'Нур-Ислам');
insert into projects (id, agency_id, name) values ('0c000000-0000-0000-0000-0000000003f1', 'a1000000-0000-0000-0000-0000000003f1', 'DeTroyd System');

select pg_temp.as_('00000000-0000-0000-0000-0000000003f1');
select tfz('владелец замороженного агентства не создаёт проект',
  pg_temp.err($q$insert into projects (id, agency_id, name) values ('0c000000-0000-0000-0000-0000000003f2', 'a1000000-0000-0000-0000-0000000003f1', 'DTR SYSTEM')$q$) like '%agency_frozen%');
select tfz('и не меняет проект', pg_temp.err($q$update projects set name = 'x' where id = '0c000000-0000-0000-0000-0000000003f1'$q$) like '%agency_frozen%');
select tfz('и не удаляет проект', pg_temp.err($q$delete from projects where id = '0c000000-0000-0000-0000-0000000003f1'$q$) like '%agency_frozen%');
set role authenticated;
select tfz('под ролью authenticated — тоже agency_frozen, а не отказ правил доступа',
  pg_temp.err($q$insert into projects (id, agency_id, name) values ('0c000000-0000-0000-0000-0000000003f2', 'a1000000-0000-0000-0000-0000000003f1', 'DTR SYSTEM')$q$) like '%agency_frozen%');
reset role;
select tfz('свой профиль править можно (вход в кабинет его обновляет)',
  pg_temp.err($q$update profiles set full_name = 'Мираншах' where id = '00000000-0000-0000-0000-0000000003f1'$q$) = '');
select tfz('чтение не перехватывается: проект агентства виден (1)', (select count(*) from projects where agency_id = 'a1000000-0000-0000-0000-0000000003f1') = 1);
select pg_temp.as_('00000000-0000-0000-0000-0000000003f2');
select tfz('клиент замороженного агентства не создаёт задачу',
  pg_temp.err($q$insert into project_tasks (id, project_id, title, status) values ('0d000000-0000-0000-0000-0000000003f1', '0c000000-0000-0000-0000-0000000003f1', 'Сторис', 'wait')$q$) like '%agency_frozen%');
select pg_temp.as_('00000000-0000-0000-0000-0000000003f3');
select tfz('работающее агентство пишет',
  pg_temp.err($q$insert into projects (id, agency_id, name) values ('0c000000-0000-0000-0000-0000000003f3', 'a1000000-0000-0000-0000-0000000003f2', 'DTR SYSTEM')$q$) = '');
select pg_temp.as_('00000000-0000-0000-0000-0000000003f0');
select tfz('владелец платформы пишет и в замороженное агентство',
  pg_temp.err($q$update projects set name = 'DeTroyd System' where id = '0c000000-0000-0000-0000-0000000003f1'$q$) = '');
select pg_temp.nobody();
select tfz('запись без пользователя (cron, сервис) проходит',
  pg_temp.err($q$update projects set name = 'DeTroyd System' where id = '0c000000-0000-0000-0000-0000000003f1'$q$) = '');
select pg_temp.as_('00000000-0000-0000-0000-0000000003f0');
update agencies set status = 'active' where id = 'a1000000-0000-0000-0000-0000000003f1';
select pg_temp.as_('00000000-0000-0000-0000-0000000003f1');
select tfz('заморозку сняли — владелец снова пишет',
  pg_temp.err($q$insert into projects (id, agency_id, name) values ('0c000000-0000-0000-0000-0000000003f2', 'a1000000-0000-0000-0000-0000000003f1', 'DTR SYSTEM')$q$) = '');
select pg_temp.nobody();
select tfz('правило стоит на всех таблицах public, кроме profiles и служебных «_…»',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'profiles' and left(c.relname, 1) <> '_'
      and not exists (select 1 from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'agency_frozen_guard')) = 0);
set role anon;
select tfz('аноним не вызывает agency_frozen_me()', pg_temp.err($q$select agency_frozen_me()$q$) <> '');
reset role;

delete from projects where id in ('0c000000-0000-0000-0000-0000000003f1', '0c000000-0000-0000-0000-0000000003f2', '0c000000-0000-0000-0000-0000000003f3');
delete from profiles where id::text like '00000000-0000-0000-0000-0000000003f%';
delete from agencies where id::text like 'a1000000-0000-0000-0000-0000000003f%';
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) filter (where ok) from _results) || ' ok · ' || (select count(*) filter (where not ok) from _results) || ' fail';
