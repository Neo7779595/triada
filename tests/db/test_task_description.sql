-- Описание задачи: пишется при создании и правке тем, у кого есть право правки;
-- исполнитель без права и посторонний — только читают или не видят; клиент описания не читает (правила чтения задач — как в
-- боевой базе, сверено 2026-12-10); размер ограничен.
-- Данные свои. Берёт _results и refused из test_presentations.sql.

create or replace function public.t11(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t11(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies values ('a1000000-0000-0000-0000-0000000000d1', 'F1'), ('a1000000-0000-0000-0000-0000000000d2', 'F2');
insert into profiles (id, agency_id, role, permissions) values
  ('00000000-0000-0000-0000-00000000d0d1', 'a1000000-0000-0000-0000-0000000000d1', 'agency_owner', '{}'),
  ('00000000-0000-0000-0000-00000000d0d2', 'a1000000-0000-0000-0000-0000000000d1', 'member', '{"projects":{"view":true}}'),   -- исполнитель без права правки
  ('00000000-0000-0000-0000-00000000d0d3', 'a1000000-0000-0000-0000-0000000000d1', 'member', '{"projects":{"view":true}}'),   -- посторонний
  ('00000000-0000-0000-0000-00000000d0d4', 'a1000000-0000-0000-0000-0000000000d1', 'client', '{}'),
  ('00000000-0000-0000-0000-00000000d0d5', 'a1000000-0000-0000-0000-0000000000d2', 'agency_owner', '{}');   -- владелец чужого агентства
insert into projects (id, agency_id, name, client_id, lead_id, leads) values
  ('d1d00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000d1', 'F-P1', '00000000-0000-0000-0000-00000000d0d4', '00000000-0000-0000-0000-00000000d0d1', '[]');
insert into project_tasks (id, project_id, title, assignee_id, assignees, description) values
  ('d7d00000-0000-0000-0000-000000000001', 'd1d00000-0000-0000-0000-000000000001', 'Задача', '00000000-0000-0000-0000-00000000d0d2',
   '["00000000-0000-0000-0000-00000000d0d2"]', '<p>Было</p>');

-- правила чтения задач с боевой базы — только на время этого файла
alter table public.project_tasks enable row level security;
create policy tasks_read on public.project_tasks for select using (exists (select 1 from projects p
  where p.id = project_tasks.project_id and p.agency_id = (select my_agency())
    and ((select can_view('projects')) or (select can_view('deadlines')) or (select can_view('finance')))));
-- ограничивающее правило создаёт миграция (с 20261214100000 — с делами агентства); здесь — его боевой вид
drop policy if exists tasks_scope_restrict on public.project_tasks;
create policy tasks_scope_restrict on public.project_tasks as restrictive for select to authenticated using (
  (select rls_scope_all()) or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false) or project_id is null);
create policy tasks_super_all on public.project_tasks for all using ((select is_super()));
create policy tasks_write on public.project_tasks for all using (exists (select 1 from projects p
  where p.id = project_tasks.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))));

create or replace function pg_temp.d() returns text language sql security definer as
  $$ select coalesce((select description from public.project_tasks where id = 'd7d00000-0000-0000-0000-000000000001'), 'нет') $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d0d1', false);
select t11('владелец создаёт задачу сразу с описанием',
  (select description = '<p><b>Снять</b> ролик</p>' from create_project_task('{"project_id":"d1d00000-0000-0000-0000-000000000001","title":"Новая","description":"<p><b>Снять</b> ролик</p>"}')));
select t11('пустое описание при создании — пусто, а не пустая строка',
  (select description is null from create_project_task('{"project_id":"d1d00000-0000-0000-0000-000000000001","title":"Без описания","description":""}')));
select update_project_task('d7d00000-0000-0000-0000-000000000001', '{"title":"Задача 2"}');
select t11('правка без описания описание не трогает', pg_temp.d() = '<p>Было</p>', pg_temp.d());
select update_project_task('d7d00000-0000-0000-0000-000000000001', '{"description":"<p>Стало</p>"}');
select t11('владелец меняет описание', pg_temp.d() = '<p>Стало</p>', pg_temp.d());

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d0d2', false);
select t11('исполнитель без права правки описание не меняет',
  refused($q$select update_project_task('d7d00000-0000-0000-0000-000000000001', '{"description":"<p>Стало, и ещё</p>"}')$q$));
select t11('но видит описание своей задачи',
  (select description = '<p>Стало</p>' from project_tasks where id = 'd7d00000-0000-0000-0000-000000000001'));

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d0d3', false);
select t11('посторонний сотрудник без права описание не меняет',
  refused($q$select update_project_task('d7d00000-0000-0000-0000-000000000001', '{"description":"<p>взлом</p>"}')$q$));

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d0d5', false);
select t11('владелец чужого агентства описание не читает',
  (select count(*) = 0 from project_tasks where id = 'd7d00000-0000-0000-0000-000000000001'));
select t11('и не меняет', refused($q$select update_project_task('d7d00000-0000-0000-0000-000000000001', '{"description":"<p>чужой</p>"}')$q$));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d0d4', false);
select t11('клиент проекта описания задач не читает',
  (select count(*) = 0 from project_tasks where project_id = 'd1d00000-0000-0000-0000-000000000001'));
select t11('и не меняет',
  refused($q$select update_project_task('d7d00000-0000-0000-0000-000000000001', '{"description":"<p>клиент</p>"}')$q$));

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d0d1', false);
select t11('описание длиннее 200 000 знаков не сохраняется',
  refused($q$select update_project_task('d7d00000-0000-0000-0000-000000000001', jsonb_build_object('description', repeat('a', 200001)))$q$));
select update_project_task('d7d00000-0000-0000-0000-000000000001', '{"description":""}');
select t11('стёртое описание — пусто', pg_temp.d() = 'нет', pg_temp.d());
reset role; select set_config('request.jwt.claim.sub', '', false);

drop policy tasks_read on public.project_tasks; drop policy tasks_scope_restrict on public.project_tasks;
drop policy tasks_super_all on public.project_tasks; drop policy tasks_write on public.project_tasks;
alter table public.project_tasks disable row level security;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
