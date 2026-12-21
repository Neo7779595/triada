-- Замороженное агентство (миграция 20261222130000_agency_frozen_lock): в кабинете ничего нельзя записать.
-- Агентство F заморожено (владелец uF, клиент cF), агентство A работает (владелец uA), uS — владелец платформы.
-- На бумаге:
--   uF: insert / update / delete проекта — agency_frozen; и под ролью authenticated — agency_frozen, а не отказ RLS;
--   cF (клиент F): запись задачи — agency_frozen;  uF правит свой профиль (profiles вне правила) — можно;
--   чтение uF не перехватывается; uA пишет; uS пишет в F; запись без пользователя (cron) проходит;
--   uS снял заморозку — uF снова пишет; правило стоит на всех таблицах public, кроме profiles и служебных «_…»;
--   anon не вызывает agency_frozen_me();
--   записи без пользователя (служебный ключ) в замороженное F: новый проект, новый профиль, решение клиента по
--   материалу — agency_frozen; в работающее A — проходят;
--   uF правит чужой профиль своего агентства — agency_frozen; uS правит его — можно;
--   файлы: uA загружает в task-files/<A>/… — можно, uF в task-files/<F>/… — нет.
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
  ('a1000000-0000-0000-0000-0000000003f1', 'DTR SYSTEM', 'active'),
  ('a1000000-0000-0000-0000-0000000003f2', 'DeTroyd Smart', 'active');
insert into profiles (id, agency_id, role, permissions, is_director, full_name) values
  ('00000000-0000-0000-0000-0000000003f1', 'a1000000-0000-0000-0000-0000000003f1', 'agency_owner', '{}', false, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000003f2', 'a1000000-0000-0000-0000-0000000003f1', 'client', '{}', false, 'Худойберди'),
  ('00000000-0000-0000-0000-0000000003f3', 'a1000000-0000-0000-0000-0000000003f2', 'agency_owner', '{}', false, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000003f0', null, 'superadmin', '{}', false, 'Нур-Ислам');
insert into projects (id, agency_id, name) values ('0c000000-0000-0000-0000-0000000003f1', 'a1000000-0000-0000-0000-0000000003f1', 'DeTroyd System');
-- заводим людей и проект, пока агентство работает, — потом замораживаем (в замороженное их уже не завести)
update agencies set status = 'suspended' where id = 'a1000000-0000-0000-0000-0000000003f1';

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
select tfz('владелец замороженного агентства не правит чужой профиль своего агентства',
  (select pg_temp.as_('00000000-0000-0000-0000-0000000003f1')) is null and
  pg_temp.err($q$update profiles set full_name = 'x' where id = '00000000-0000-0000-0000-0000000003f2'$q$) like '%agency_frozen%');
select pg_temp.as_('00000000-0000-0000-0000-0000000003f0');
select tfz('владелец платформы правит профиль в замороженном агентстве',
  pg_temp.err($q$update profiles set full_name = 'Худойберди' where id = '00000000-0000-0000-0000-0000000003f2'$q$) = '');
select pg_temp.nobody();
select tfz('служебный ключ: новый проект в замороженном агентстве — agency_frozen (provision-client)',
  pg_temp.err($q$insert into projects (id, agency_id, name) values ('0c000000-0000-0000-0000-0000000003f4', 'a1000000-0000-0000-0000-0000000003f1', 'DTR SYSTEM')$q$) like '%agency_frozen%');
select tfz('служебный ключ: новый профиль в замороженном агентстве — agency_frozen (provision-member)',
  pg_temp.err($q$insert into profiles (id, agency_id, role, full_name) values ('00000000-0000-0000-0000-0000000003f5', 'a1000000-0000-0000-0000-0000000003f1', 'member', 'Мираншах')$q$) like '%agency_frozen%');
select tfz('служебный ключ: в работающее агентство профиль заводится',
  pg_temp.err($q$insert into profiles (id, agency_id, role, full_name) values ('00000000-0000-0000-0000-0000000003f6', 'a1000000-0000-0000-0000-0000000003f2', 'member', 'Мираншах')$q$) = '');
insert into task_approvals (id, project_id, title) values ('0e000000-0000-0000-0000-0000000003f1', '0c000000-0000-0000-0000-0000000003f1', 'Сторис');
select tfz('клиент замороженного агентства не согласует материал кнопкой в Telegram (решение без пользователя)',
  pg_temp.err($q$update task_approvals set status = 'approved' where id = '0e000000-0000-0000-0000-0000000003f1'$q$) like '%agency_frozen%');
insert into storage.buckets (id, name) values ('task-files', 'task-files') on conflict (id) do nothing;
grant usage on schema storage to authenticated; grant select, insert on storage.objects to authenticated;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000003f3');
select tfz('файлы: работающее агентство загружает в свою папку',
  pg_temp.err($q$insert into storage.objects (bucket_id, name) values ('task-files', 'a1000000-0000-0000-0000-0000000003f2/plan.png')$q$) = '');
select pg_temp.as_('00000000-0000-0000-0000-0000000003f1');
select tfz('файлы: замороженное агентство не загружает',
  pg_temp.err($q$insert into storage.objects (bucket_id, name) values ('task-files', 'a1000000-0000-0000-0000-0000000003f1/plan.png')$q$) <> '');
reset role;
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

delete from storage.objects where name like 'a1000000-0000-0000-0000-0000000003f%';
delete from task_approvals where id = '0e000000-0000-0000-0000-0000000003f1';
delete from projects where id in ('0c000000-0000-0000-0000-0000000003f1', '0c000000-0000-0000-0000-0000000003f2', '0c000000-0000-0000-0000-0000000003f3');
delete from profiles where id::text like '00000000-0000-0000-0000-0000000003f%';
delete from agencies where id::text like 'a1000000-0000-0000-0000-0000000003f%';
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) filter (where ok) from _results) || ' ok · ' || (select count(*) filter (where not ok) from _results) || ' fail';
