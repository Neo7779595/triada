-- Директор правит, создаёт и удаляет задачи своего агентства, как владелец.
-- И удаление задач — по тем же правилам, что правка: без права правки
-- (в том числе у проекта без ответственного), клиентом, уволенным, из чужого
-- агентства и профилем без агентства задачу не удалить.
-- Данные свои. Берёт _results и refused из test_presentations.sql.

create or replace function public.t12(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t12(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies values ('a1000000-0000-0000-0000-0000000000c1', 'C1'), ('a1000000-0000-0000-0000-0000000000c2', 'C2');
insert into profiles (id, agency_id, role, permissions, is_director) values
  ('00000000-0000-0000-0000-00000000c0c1', 'a1000000-0000-0000-0000-0000000000c1', 'agency_owner', '{}', false),
  ('00000000-0000-0000-0000-00000000c0c2', 'a1000000-0000-0000-0000-0000000000c1', 'member', '{"projects":{"scope":"own"}}', true),  -- директор без флага, scope own
  ('00000000-0000-0000-0000-00000000c0c3', 'a1000000-0000-0000-0000-0000000000c1', 'member', '{}', false),                           -- сотрудник без права
  ('00000000-0000-0000-0000-00000000c0c4', 'a1000000-0000-0000-0000-0000000000c1', 'client', '{"projects":{"edit":true}}', false),   -- клиент с флагом
  ('00000000-0000-0000-0000-00000000c0c5', 'a1000000-0000-0000-0000-0000000000c2', 'member', '{}', true),                            -- директор чужого агентства
  ('00000000-0000-0000-0000-00000000c0c6', null,                                   'member', '{"projects":{"edit":true}}', false);   -- без агентства
insert into profiles (id, agency_id, role, permissions, is_director, archived_at) values
  ('00000000-0000-0000-0000-00000000c0c7', 'a1000000-0000-0000-0000-0000000000c1', 'member', '{}', true, now());                     -- уволенный директор
insert into projects (id, agency_id, name) values ('c1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000c1', 'C-P1');  -- без ответственного
insert into project_tasks (id, project_id, title, assignee_id, assignees) values
  ('c7000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'Первая', null, '[]'),
  ('c7000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001', 'Вторая', null, '[]'),
  ('c7000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000001', 'Третья', null, '[]');

create or replace function pg_temp.has(t text) returns boolean language sql as
  $$ select exists (select 1 from project_tasks where id = t::uuid) $$;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

set role authenticated;
-- удаление: отказы
select pg_temp.as_('00000000-0000-0000-0000-00000000c0c3');
select t12('сотрудник без права у проекта без ответственного задачу не удаляет',
  refused($q$select delete_project_task('c7000000-0000-0000-0000-000000000001')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c0c4');
select t12('клиент, даже с флагом, задачу не удаляет', refused($q$select delete_project_task('c7000000-0000-0000-0000-000000000001')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c0c5');
select t12('директор чужого агентства задачу не удаляет', refused($q$select delete_project_task('c7000000-0000-0000-0000-000000000001')$q$));
select t12('и не правит', refused($q$select update_project_task('c7000000-0000-0000-0000-000000000001', '{"title":"x"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c0c6');
select t12('профиль без агентства задачу не удаляет', refused($q$select delete_project_task('c7000000-0000-0000-0000-000000000001')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c0c7');
select t12('уволенный директор задачу не удаляет', refused($q$select delete_project_task('c7000000-0000-0000-0000-000000000001')$q$));
select t12('и не правит', refused($q$select update_project_task('c7000000-0000-0000-0000-000000000001', '{"title":"x"}')$q$));
reset role; select set_config('request.jwt.claim.sub', '', false);
select t12('после всех отказов задача на месте', pg_temp.has('c7000000-0000-0000-0000-000000000001'));

-- директор своего агентства, без флага и со scope own — как владелец
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000c0c2');
select t12('директор без флага правит задачу', not refused($q$select update_project_task('c7000000-0000-0000-0000-000000000001', '{"title":"Первая 2","description":"<p>от директора</p>"}')$q$));
select t12('директор создаёт задачу', not refused($q$select create_project_task('{"project_id":"c1000000-0000-0000-0000-000000000001","title":"от директора"}')$q$));
select t12('директор удаляет задачу', not refused($q$select delete_project_task('c7000000-0000-0000-0000-000000000002')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c0c1');
select t12('владелец удаляет задачу, как и раньше', not refused($q$select delete_project_task('c7000000-0000-0000-0000-000000000003')$q$));
reset role; select set_config('request.jwt.claim.sub', '', false);
select t12('правка директора сохранилась',
  (select title = 'Первая 2' and description = '<p>от директора</p>' from project_tasks where id = 'c7000000-0000-0000-0000-000000000001'));
select t12('удалённые директором и владельцем задачи удалены',
  not pg_temp.has('c7000000-0000-0000-0000-000000000002') and not pg_temp.has('c7000000-0000-0000-0000-000000000003'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
