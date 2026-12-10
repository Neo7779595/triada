-- Задача без этапа: этап у задачи можно снять правкой, а чужой проектный этап — не поставить.
-- И права на правку и создание задач — от лица каждой роли: владелец, ответственный
-- (lead_id и leads), сотрудник с правом правки, исполнитель и соисполнитель без
-- права, посторонний сотрудник, сотрудник вне области, клиент, уволенный,
-- профиль без агентства, владелец чужого агентства.
-- Данные свои. Запускается после test_presentations.sql (берёт _results, refused).

create or replace function public.t10(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t10(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies values ('a1000000-0000-0000-0000-0000000000e1', 'E1'), ('a1000000-0000-0000-0000-0000000000e2', 'E2');
insert into profiles (id, agency_id, role, permissions) values
  ('00000000-0000-0000-0000-00000000e0e1', 'a1000000-0000-0000-0000-0000000000e1', 'agency_owner', '{}'),
  ('00000000-0000-0000-0000-00000000e0e2', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{}'),
  ('00000000-0000-0000-0000-00000000e0e3', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{}'),                                  -- ответственный по lead_id
  ('00000000-0000-0000-0000-00000000e0e4', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{}'),                                  -- ответственный по leads
  ('00000000-0000-0000-0000-00000000e0e5', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{"projects":{"edit":true}}'),          -- с правом правки
  ('00000000-0000-0000-0000-00000000e0e6', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{}'),                                  -- посторонний, без права
  ('00000000-0000-0000-0000-00000000e0e7', 'a1000000-0000-0000-0000-0000000000e1', 'client', '{"projects":{"edit":true}}'),          -- клиент, даже с флагом
  ('00000000-0000-0000-0000-00000000e0e8', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{}'),                                  -- соисполнитель
  ('00000000-0000-0000-0000-00000000e0e9', null,                                   'agency_owner', '{}'),                            -- профиль без агентства
  ('00000000-0000-0000-0000-00000000e0ea', 'a1000000-0000-0000-0000-0000000000e2', 'agency_owner', '{}'),                            -- владелец чужого агентства
  ('00000000-0000-0000-0000-00000000e0eb', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{"projects":{"edit":true,"scope":"own"}}'); -- с правом, но вне области
insert into profiles (id, agency_id, role, permissions) values
  ('00000000-0000-0000-0000-00000000e0ed', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{"projects":{"scope":"own"}}');      -- исполнитель вне области проекта
insert into profiles (id, agency_id, role, permissions, archived_at) values
  ('00000000-0000-0000-0000-00000000e0ec', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{"projects":{"edit":true}}', now());   -- уволенный
insert into projects (id, agency_id, name) values
  ('e1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000e1', 'E-P1'),
  ('e1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000e1', 'E-P2');
-- третий проект: lead_id задан, leads пуст (NULL); четвёртый — ответственный только в leads
insert into projects (id, agency_id, name, lead_id, leads) values
  ('e1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-0000000000e1', 'E-P3', '00000000-0000-0000-0000-00000000e0e3', null),
  ('e1000000-0000-0000-0000-000000000004', 'a1000000-0000-0000-0000-0000000000e1', 'E-P4', null, '["00000000-0000-0000-0000-00000000e0e4"]');
insert into project_stages (id, project_id, name) values
  ('e5000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'Бриф'),
  ('e5000000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000001', 'Съёмка'),
  ('e5000000-0000-0000-0000-000000000009', 'e1000000-0000-0000-0000-000000000002', 'Чужой этап');
insert into project_tasks (id, project_id, stage_id, title, assignee_id, assignees) values
  ('e7000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000001', 'Задача', '00000000-0000-0000-0000-00000000e0e2',
   '["00000000-0000-0000-0000-00000000e0e2","00000000-0000-0000-0000-00000000e0e8"]'),
  ('e7000000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000001', null, 'Свободная', null, '[]'),
  ('e7000000-0000-0000-0000-000000000003', 'e1000000-0000-0000-0000-000000000003', null, 'В P3', '00000000-0000-0000-0000-00000000e0e2', '["00000000-0000-0000-0000-00000000e0e2"]'),
  ('e7000000-0000-0000-0000-000000000004', 'e1000000-0000-0000-0000-000000000004', null, 'В P4', null, '[]'),
  ('e7000000-0000-0000-0000-000000000005', 'e1000000-0000-0000-0000-000000000001', null, 'Исполнитель вне области', '00000000-0000-0000-0000-00000000e0ed', '["00000000-0000-0000-0000-00000000e0ed"]');

create or replace function pg_temp.st(t text) returns text language sql as
  $$ select coalesce((select status from project_tasks where id = t::uuid), 'нет') $$;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

create or replace function pg_temp.stg() returns text language sql as
  $$ select coalesce((select stage_id::text from project_tasks where id = 'e7000000-0000-0000-0000-000000000001'), 'нет') $$;

set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e0e1', false);
select update_project_task('e7000000-0000-0000-0000-000000000001', '{"title":"Задача 2"}');
select t10('правка без этапа в патче этап не трогает', pg_temp.stg() = 'e5000000-0000-0000-0000-000000000001', pg_temp.stg());
select update_project_task('e7000000-0000-0000-0000-000000000001', '{"stage_id":"e5000000-0000-0000-0000-000000000002"}');
select t10('этап меняется на другой этап того же проекта', pg_temp.stg() = 'e5000000-0000-0000-0000-000000000002', pg_temp.stg());
select update_project_task('e7000000-0000-0000-0000-000000000001', '{"stage_id":""}');
select t10('пустой этап — задача остаётся без этапа', pg_temp.stg() = 'нет', pg_temp.stg());
select update_project_task('e7000000-0000-0000-0000-000000000001', '{"stage_id":null}');
select t10('этап null — тоже без этапа', pg_temp.stg() = 'нет', pg_temp.stg());
select t10('этап чужого проекта поставить нельзя',
  refused($q$select update_project_task('e7000000-0000-0000-0000-000000000001', '{"stage_id":"e5000000-0000-0000-0000-000000000009"}')$q$));
select t10('и задача от отказа без этапа и осталась', pg_temp.stg() = 'нет', pg_temp.stg());
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e0e2', false);
select t10('исполнитель этап не меняет — как и раньше',
  refused($q$select update_project_task('e7000000-0000-0000-0000-000000000001', '{"stage_id":"e5000000-0000-0000-0000-000000000001"}')$q$));
select t10('а статус своей задачи — двигает', not refused($q$select update_project_task('e7000000-0000-0000-0000-000000000001', '{"status":"active"}')$q$));
select t10('название чужими руками у проекта без ответственного не меняется',
  refused($q$select update_project_task('e7000000-0000-0000-0000-000000000001', '{"title":"взлом"}')$q$));
-- создание: у проекта без ответственного сотрудник без права правки задач не создаёт
select t10('сотрудник без права правки задачу не создаёт',
  refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"x"}')$q$));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e0e1', false);
select t10('владелец создаёт задачу без этапа',
  (select stage_id is null from create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"Без этапа"}')));
select t10('и с этапом своего проекта',
  (select stage_id = 'e5000000-0000-0000-0000-000000000001' from create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"С этапом","stage_id":"e5000000-0000-0000-0000-000000000001"}')));
select t10('а с этапом чужого проекта — нет',
  refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"x","stage_id":"e5000000-0000-0000-0000-000000000009"}')$q$));

-- ─── права от лица каждой роли ───
select pg_temp.as_('00000000-0000-0000-0000-00000000e0e8');
select t10('соисполнитель (не первый) двигает статус своей задачи', not refused($q$select update_project_task('e7000000-0000-0000-0000-000000000001', '{"status":"review"}')$q$));
select t10('но название — нет', refused($q$select update_project_task('e7000000-0000-0000-0000-000000000001', '{"title":"x"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0e6');
select t10('посторонний сотрудник без права задачу без исполнителя не двигает',
  refused($q$select update_project_task('e7000000-0000-0000-0000-000000000002', '{"status":"done"}')$q$));
select t10('и чужую задачу — тоже', refused($q$select update_project_task('e7000000-0000-0000-0000-000000000001', '{"status":"done"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0e7');
select t10('клиент задачу без исполнителя не двигает', refused($q$select update_project_task('e7000000-0000-0000-0000-000000000002', '{"status":"active"}')$q$));
select t10('клиент с флагом projects.edit задачу не правит', refused($q$select update_project_task('e7000000-0000-0000-0000-000000000001', '{"title":"x"}')$q$));
select t10('и не создаёт', refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"x"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0ec');
select t10('уволенный с правом правки задачу не правит', refused($q$select update_project_task('e7000000-0000-0000-0000-000000000001', '{"title":"x"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0e9');
select t10('профиль без агентства задачу не правит', refused($q$select update_project_task('e7000000-0000-0000-0000-000000000002', '{"status":"active"}')$q$));
select t10('и не создаёт', refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"x"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0ea');
select t10('владелец чужого агентства задачу не правит', refused($q$select update_project_task('e7000000-0000-0000-0000-000000000002', '{"status":"active"}')$q$));
select t10('и не создаёт', refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"x"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0eb');
select t10('сотрудник с правом, но вне области проекта, задачу не правит', refused($q$select update_project_task('e7000000-0000-0000-0000-000000000002', '{"title":"x"}')$q$));
select t10('и не создаёт', refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"x"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0e5');
select t10('сотрудник с правом правки правит любую задачу проекта', not refused($q$select update_project_task('e7000000-0000-0000-0000-000000000002', '{"title":"Свободная 2","status":"active"}')$q$));
select t10('и создаёт задачи', not refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"от сотрудника"}')$q$));
select t10('исполнителя из чужого агентства не назначить',
  refused($q$select update_project_task('e7000000-0000-0000-0000-000000000002', '{"assignee_id":"00000000-0000-0000-0000-00000000e0ea","assignees":["00000000-0000-0000-0000-00000000e0ea"]}')$q$));
select t10('и при создании — тоже',
  refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"x","assignees":["00000000-0000-0000-0000-00000000e0ea"]}')$q$));
select t10('автор новой задачи — тот, кто создаёт, а не присланный',
  (select created_by = '00000000-0000-0000-0000-00000000e0e5' from create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"автор","created_by":"00000000-0000-0000-0000-00000000e0e1"}')));
select t10('список исполнителей не массивом не принимается',
  refused($q$select update_project_task('e7000000-0000-0000-0000-000000000002', '{"assignees":"00000000-0000-0000-0000-00000000e0ea"}')$q$));
select t10('и при создании — тоже',
  refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000001","title":"x","assignees":"00000000-0000-0000-0000-00000000e0ea"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0ed');
select t10('исполнитель вне области проекта двигает статус своей задачи', not refused($q$select update_project_task('e7000000-0000-0000-0000-000000000005', '{"status":"active"}')$q$));
select t10('но название не меняет', refused($q$select update_project_task('e7000000-0000-0000-0000-000000000005', '{"title":"x"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0e3');
select t10('ответственный по lead_id правит задачу своего проекта', not refused($q$select update_project_task('e7000000-0000-0000-0000-000000000003', '{"title":"P3 правка"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0e4');
select t10('ответственный по leads правит задачу своего проекта', not refused($q$select update_project_task('e7000000-0000-0000-0000-000000000004', '{"title":"P4 правка"}')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e0e2');
select t10('у проекта с lead_id и пустым leads исполнитель без права название не меняет',
  refused($q$select update_project_task('e7000000-0000-0000-0000-000000000003', '{"title":"взлом"}')$q$));
select t10('у проекта с lead_id и пустым leads задачу не создать без права',
  refused($q$select create_project_task('{"project_id":"e1000000-0000-0000-0000-000000000003","title":"x"}')$q$));
reset role; select set_config('request.jwt.claim.sub', '', false);
select t10('после всех отказов: свободная задача сдвинута только сотрудником с правом', pg_temp.st('e7000000-0000-0000-0000-000000000002') = 'active', pg_temp.st('e7000000-0000-0000-0000-000000000002'));

-- ─── давние данные не мешают сохранению ───
-- задача с исполнителем из чужого агентства и этапом чужого проекта (так могло остаться от старых правил)
alter table project_tasks disable trigger project_tasks_stage_guard;
alter table project_tasks disable trigger project_tasks_assignee_guard;
insert into project_tasks (id, project_id, stage_id, title, assignee_id, assignees) values
  ('e7000000-0000-0000-0000-000000000006', 'e1000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000009', 'Старая',
   '00000000-0000-0000-0000-00000000e0ea', '["00000000-0000-0000-0000-00000000e0ea"]');
alter table project_tasks enable trigger project_tasks_stage_guard;
alter table project_tasks enable trigger project_tasks_assignee_guard;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000e0e1');
select t10('давний исполнитель из чужого агентства не мешает сохранить задачу',
  not refused($q$select update_project_task('e7000000-0000-0000-0000-000000000006', '{"title":"Старая 2","assignee_id":"00000000-0000-0000-0000-00000000e0ea","assignees":["00000000-0000-0000-0000-00000000e0ea"]}')$q$));
select t10('и давний чужой этап не мешает сменить статус', not refused($q$select update_project_task('e7000000-0000-0000-0000-000000000006', '{"status":"active"}')$q$));
select t10('а добавить к ним ещё одного чужого нельзя',
  refused($q$select update_project_task('e7000000-0000-0000-0000-000000000006', '{"assignees":["00000000-0000-0000-0000-00000000e0ea","00000000-0000-0000-0000-00000000e0e9"]}')$q$));
reset role; select set_config('request.jwt.claim.sub', '', false);

-- ─── прямая запись в таблицу (как у владельца) тоже не ставит этап чужого проекта ───
select t10('прямая вставка с этапом чужого проекта отклоняется',
  refused($q$insert into project_tasks (project_id, stage_id, title) values ('e1000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000009', 'x')$q$));
select t10('прямая правка на этап чужого проекта отклоняется',
  refused($q$update project_tasks set stage_id = 'e5000000-0000-0000-0000-000000000009' where id = 'e7000000-0000-0000-0000-000000000001'$q$));
select t10('прямая запись исполнителя из чужого агентства отклоняется',
  refused($q$update project_tasks set assignees = '["00000000-0000-0000-0000-00000000e0ea"]' where id = 'e7000000-0000-0000-0000-000000000002'$q$));
select t10('и прямая вставка с ним — тоже',
  refused($q$insert into project_tasks (project_id, title, assignee_id) values ('e1000000-0000-0000-0000-000000000001', 'x', '00000000-0000-0000-0000-00000000e0ea')$q$));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000e0e1');
select update_project_task('e7000000-0000-0000-0000-000000000002', '{"assignees":null}');
reset role; select set_config('request.jwt.claim.sub', '', false);
select t10('пустой список исполнителей (null) сохраняется как пустой массив',
  (select jsonb_typeof(assignees) = 'array' from project_tasks where id = 'e7000000-0000-0000-0000-000000000002'),
  (select assignees::text from project_tasks where id = 'e7000000-0000-0000-0000-000000000002'));
select t10('прямая вставка без этапа и со своим этапом проходит',
  not refused($q$insert into project_tasks (project_id, stage_id, title) values ('e1000000-0000-0000-0000-000000000001', null, 'a'), ('e1000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000001', 'b')$q$));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
