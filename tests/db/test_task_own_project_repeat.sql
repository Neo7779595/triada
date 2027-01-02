-- Повтор у задач «Нашего проекта»: закрыли — следующая встала в тот же проект и этап. Проектам клиентов повтора нет, как и было.
-- 7 января 2030 — понедельник; «каждый день» → 8 января, «каждую неделю по понедельникам» → 14 января.
truncate public._results;
create or replace function public.t_or(name text, ok boolean, got text default null) returns void language sql security definer as
  $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_or(text, boolean, text) to authenticated, anon;
create or replace function pg_temp.as_(uid text) returns void language sql as $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function pg_temp.er(q text) returns text language plpgsql as $f$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $f$;

insert into agencies (id, name) values ('0e520000-0000-0000-0000-000000000001', 'DeTroyd Smart'), ('0e520000-0000-0000-0000-000000000002', 'DeTroyd System');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-0000000e5201', '0e520000-0000-0000-0000-000000000001', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000e5202', '0e520000-0000-0000-0000-000000000001', 'member', '{}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000e5203', '0e520000-0000-0000-0000-000000000002', 'agency_owner', '{}', false, false, null, 'Мираншах');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5201');
select public.planner_board_ensure();
insert into projects (id, agency_id, name, status, own) values ('0e52a000-0000-0000-0000-000000000001', '0e520000-0000-0000-0000-000000000001', 'DTR SYSTEM', 'active', true);
insert into projects (id, agency_id, name, status) values ('0e52a000-0000-0000-0000-000000000002', '0e520000-0000-0000-0000-000000000001', 'DeTroyd System', 'active');
insert into project_stages (id, project_id, name, status, idx) values
  ('0e52b000-0000-0000-0000-000000000001', '0e52a000-0000-0000-0000-000000000001', 'Первый', 'active', 0),
  ('0e52b000-0000-0000-0000-000000000002', '0e52a000-0000-0000-0000-000000000001', 'Второй', 'wait', 1);
insert into project_tasks (id, project_id, stage_id, title, status, due_date, due_time, assignee_id, assignees, review_by, review_kind, subtasks, created_by) values
  ('0e52c000-0000-0000-0000-000000000001', '0e52a000-0000-0000-0000-000000000001', '0e52b000-0000-0000-0000-000000000001', 'Планёрка', 'wait', '2030-01-07', '10:00',
   '00000000-0000-0000-0000-0000000e5202', '["00000000-0000-0000-0000-0000000e5202"]', '00000000-0000-0000-0000-0000000e5201', 'pm', '[{"title":"Повестка","done":true}]', '00000000-0000-0000-0000-0000000e5201'),
  ('0e52c000-0000-0000-0000-000000000002', '0e52a000-0000-0000-0000-000000000002', null, 'Отчёт', 'wait', '2030-01-07', null, null, '[]', null, null, '[]', '00000000-0000-0000-0000-0000000e5201');
create or replace function pg_temp.nx() returns public.project_tasks language sql as
  $$ select * from public.project_tasks where title = 'Планёрка' and agency_id = '0e520000-0000-0000-0000-000000000001' order by due_date desc limit 1 $$;
create or replace function pg_temp.n() returns int language sql as $$ select count(*)::int from public.project_tasks where title = 'Планёрка' $$;

select t_or('владелец ставит повтор задаче своего проекта', (select recur->>'freq' from public.task_repeat('0e52c000-0000-0000-0000-000000000001', '{"freq":"daily"}')) = 'daily');
select t_or('задаче проекта клиента — нельзя', pg_temp.er($q$select public.task_repeat('0e52c000-0000-0000-0000-000000000002', '{"freq":"daily"}')$q$) = 'task_repeat_own_only');
select t_or('и мимо функции — тоже', pg_temp.er($q$insert into project_tasks (project_id, title, due_date, recur) values ('0e52a000-0000-0000-0000-000000000002', 'X', '2030-01-07', '{"freq":"daily"}')$q$) = 'task_repeat_own_only');
select t_or('непонятное правило не пишется', pg_temp.er($q$select public.task_repeat('0e52c000-0000-0000-0000-000000000001', '{"freq":"hourly"}')$q$) like '%project_tasks_recur_ok%');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5202');
select t_or('сотрудник без права правки повтор не меняет', pg_temp.er($q$select public.task_repeat('0e52c000-0000-0000-0000-000000000001', null)$q$) = 'no_edit_permission');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5203');
select t_or('чужое агентство задачи не видит', pg_temp.er($q$select public.task_repeat('0e52c000-0000-0000-0000-000000000001', null)$q$) = 'task_not_found');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5201');

update project_tasks set status = 'done', review_by = null, review_kind = null where id = '0e52c000-0000-0000-0000-000000000001';
select t_or('закрыли — следующая на завтра, в том же проекте и этапе', (x).due_date = '2030-01-08' and (x).project_id = '0e52a000-0000-0000-0000-000000000001' and (x).stage_id = '0e52b000-0000-0000-0000-000000000001'
  and (x).status = 'wait' and (x).due_time = '10:00' and pg_temp.n() = 2, row_to_json(x)::text) from (select pg_temp.nx() x) q;
select t_or('те же люди, проверяющий остался, подзадачи открыты заново, повтор продолжается', (x).assignee_id = '00000000-0000-0000-0000-0000000e5202' and (x).review_by = '00000000-0000-0000-0000-0000000e5201'
  and (x).review_kind = 'pm' and (x).subtasks->0->>'done' = 'false' and (x).recur->>'freq' = 'daily' and (x).visibility is null and (x).board_column_id is not null, row_to_json(x)::text) from (select pg_temp.nx() x) q;
update project_tasks set status = 'active' where id = '0e52c000-0000-0000-0000-000000000001';
select t_or('вернули в работу — нетронутая следующая убрана', pg_temp.n() = 1, pg_temp.n()::text);
update project_stages set status = 'done' where id = '0e52b000-0000-0000-0000-000000000001'; update project_stages set status = 'active' where id = '0e52b000-0000-0000-0000-000000000002';
update project_tasks set status = 'done' where id = '0e52c000-0000-0000-0000-000000000001';
select t_or('этап уже закрыт — следующая встаёт в текущий этап', (pg_temp.nx()).stage_id = '0e52b000-0000-0000-0000-000000000002', (pg_temp.nx()).stage_id::text);
update project_tasks set due_date = null where id = (pg_temp.nx()).id and due_date = '2030-01-08';
select t_or('сняли срок из окна проекта — запись проходит, повтор снят', (select count(*) from project_tasks where title = 'Планёрка' and due_date is null and recur is null) = 1);
select t_or('функция закрыта для входа без имени', not has_function_privilege('anon', 'public.task_repeat(uuid, jsonb)', 'execute') and not has_function_privilege('authenticated', 'public._project_repeats(uuid)', 'execute'));

select pg_temp.as_('');
set session_replication_role = replica;
delete from planner_board_moves where task_id in (select id from project_tasks where agency_id::text like '0e52%'); delete from project_tasks where agency_id::text like '0e52%' or project_id::text like '0e52%';
delete from project_stages where project_id::text like '0e52%'; delete from projects where agency_id::text like '0e52%'; delete from planner_board_columns where agency_id::text like '0e52%';
delete from profiles where agency_id::text like '0e52%'; delete from agencies where id::text like '0e52%';
set session_replication_role = origin;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
