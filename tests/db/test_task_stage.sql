-- Задача без этапа: этап у задачи можно снять правкой, а чужой проектный этап — не поставить.
-- И права: у проекта без ответственного сотрудник без права правки задачу не правит.
-- Данные свои. Запускается после test_presentations.sql (берёт _results, refused).

create or replace function public.t10(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t10(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies values ('a1000000-0000-0000-0000-0000000000e1', 'E1');
insert into profiles (id, agency_id, role, permissions) values
  ('00000000-0000-0000-0000-00000000e0e1', 'a1000000-0000-0000-0000-0000000000e1', 'agency_owner', '{}'),
  ('00000000-0000-0000-0000-00000000e0e2', 'a1000000-0000-0000-0000-0000000000e1', 'member', '{}');
insert into projects (id, agency_id, name) values
  ('e1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000e1', 'E-P1'),
  ('e1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000e1', 'E-P2');
insert into project_stages (id, project_id, name) values
  ('e5000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'Бриф'),
  ('e5000000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000001', 'Съёмка'),
  ('e5000000-0000-0000-0000-000000000009', 'e1000000-0000-0000-0000-000000000002', 'Чужой этап');
insert into project_tasks (id, project_id, stage_id, title, assignee_id) values
  ('e7000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000001', 'Задача', '00000000-0000-0000-0000-00000000e0e2');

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
reset role; select set_config('request.jwt.claim.sub', '', false);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
