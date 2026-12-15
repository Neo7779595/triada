-- Ответственные и проверяющий задачи проекта — только действующие сотрудники
-- агентства проекта (владелец или сотрудник), не клиент и не уволенный.
-- Раньше база проверяла одно агентство, а у профиля клиента оно тоже есть:
-- клиента можно было сделать ответственным или проверяющим задачи, которую ему
-- не открывали, — ему шли уведомления, сводки и приглашения календаря.
-- Тех, кто уже стоит, не перепроверяем: давний ответственный не мешает сохранить.
-- И группу проекта в Telegram пользователь только отвязывает; привязывает служба.
-- Миграция 20261216100000_task_people_staff_only. Данные свои; _results и refused — из test_presentations.sql.

create or replace function public.tso(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tso(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies values ('a1000000-0000-0000-0000-0000000000f7', 'D1');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm) values
  ('00000000-0000-0000-0000-00000000f7f1', 'a1000000-0000-0000-0000-0000000000f7', 'agency_owner', '{}', false, false),  -- владелец
  ('00000000-0000-0000-0000-00000000f7f2', 'a1000000-0000-0000-0000-0000000000f7', 'member', '{}', false, true),         -- PM
  ('00000000-0000-0000-0000-00000000f7f3', 'a1000000-0000-0000-0000-0000000000f7', 'client', '{}', false, false);        -- клиент агентства
insert into profiles (id, agency_id, role, permissions, is_director, archived_at) values
  ('00000000-0000-0000-0000-00000000f7f4', 'a1000000-0000-0000-0000-0000000000f7', 'member', '{}', false, now());       -- уволенный
insert into projects (id, agency_id, name, lead_id) values
  ('f7100000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000f7', 'DeTroyd Smart', null);
-- «давняя» задача: клиент уже стоит ответственным (до правила) — сохранять прочее не мешает
alter table project_tasks disable trigger project_tasks_assignee_guard;
insert into project_tasks (id, project_id, title, assignee_id, assignees) values
  ('f7700000-0000-0000-0000-000000000001', 'f7100000-0000-0000-0000-000000000001', 'Контент-план', null, '[]'),
  ('f7700000-0000-0000-0000-000000000002', 'f7100000-0000-0000-0000-000000000001', 'Давняя', '00000000-0000-0000-0000-00000000f7f3', '["00000000-0000-0000-0000-00000000f7f3"]');
alter table project_tasks enable trigger project_tasks_assignee_guard;

create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
-- текст отказа ('' — прошло): проверяем, что отказала именно эта проверка, а не RLS или другая
create or replace function pg_temp.err(q text) returns text language plpgsql as
  $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000f7f1');
-- ответственные
select tso('владелец ставит ответственным клиента — отказ',
  pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"assignee_id":"00000000-0000-0000-0000-00000000f7f3","assignees":["00000000-0000-0000-0000-00000000f7f3"]}')$q$) = 'assignee_wrong_agency', pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"assignee_id":"00000000-0000-0000-0000-00000000f7f3","assignees":["00000000-0000-0000-0000-00000000f7f3"]}')$q$));
select tso('клиента — вторым в списке ответственных — отказ',
  pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"assignees":["00000000-0000-0000-0000-00000000f7f2","00000000-0000-0000-0000-00000000f7f3"]}')$q$) = 'assignee_wrong_agency', pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"assignees":["00000000-0000-0000-0000-00000000f7f2","00000000-0000-0000-0000-00000000f7f3"]}')$q$));
select tso('уволенного — ответственным — отказ',
  pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"assignee_id":"00000000-0000-0000-0000-00000000f7f4","assignees":["00000000-0000-0000-0000-00000000f7f4"]}')$q$) = 'assignee_wrong_agency', pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"assignee_id":"00000000-0000-0000-0000-00000000f7f4","assignees":["00000000-0000-0000-0000-00000000f7f4"]}')$q$));
select tso('сотрудника (PM) — можно',
  not refused($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"assignee_id":"00000000-0000-0000-0000-00000000f7f2","assignees":["00000000-0000-0000-0000-00000000f7f2"]}')$q$));
-- проверяющий
select tso('проверяющим — клиента — отказ (клиенту — через «Клиент», материалом)',
  pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"status":"review","review_kind":"pm","review_by":"00000000-0000-0000-0000-00000000f7f3"}')$q$) = 'review_by_wrong_agency', pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"status":"review","review_kind":"pm","review_by":"00000000-0000-0000-0000-00000000f7f3"}')$q$));
select tso('проверяющим — уволенного — отказ',
  pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"status":"review","review_kind":"pm","review_by":"00000000-0000-0000-0000-00000000f7f4"}')$q$) = 'review_by_wrong_agency', pg_temp.err($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"status":"review","review_kind":"pm","review_by":"00000000-0000-0000-0000-00000000f7f4"}')$q$));
select tso('проверяющим — владельца — можно',
  not refused($q$select update_project_task('f7700000-0000-0000-0000-000000000001', '{"status":"review","review_kind":"pm","review_by":"00000000-0000-0000-0000-00000000f7f1"}')$q$));
-- новая задача
select tso('новая задача с клиентом-ответственным — отказ',
  pg_temp.err($q$select create_project_task('{"project_id":"f7100000-0000-0000-0000-000000000001","title":"Съёмка","assignee_id":"00000000-0000-0000-0000-00000000f7f3"}')$q$) = 'assignee_wrong_agency', pg_temp.err($q$select create_project_task('{"project_id":"f7100000-0000-0000-0000-000000000001","title":"Съёмка","assignee_id":"00000000-0000-0000-0000-00000000f7f3"}')$q$));
select tso('новая задача с PM — можно',
  not refused($q$select create_project_task('{"project_id":"f7100000-0000-0000-0000-000000000001","title":"Съёмка","assignee_id":"00000000-0000-0000-0000-00000000f7f2"}')$q$));
-- давние не перепроверяем
select tso('у давней задачи с клиентом-ответственным правится название',
  not refused($q$select update_project_task('f7700000-0000-0000-0000-000000000002', '{"title":"Давняя 2"}')$q$));
select tso('и к давнему клиенту можно добавить сотрудника',
  not refused($q$select update_project_task('f7700000-0000-0000-0000-000000000002', '{"assignees":["00000000-0000-0000-0000-00000000f7f3","00000000-0000-0000-0000-00000000f7f2"]}')$q$));
reset role; select set_config('request.jwt.claim.sub', '', false);

select tso('у задачи — PM ответственный и владелец проверяющий, клиента нет',
  (select assignee_id = '00000000-0000-0000-0000-00000000f7f2' and review_by = '00000000-0000-0000-0000-00000000f7f1'
     and not coalesce(assignees @> '["00000000-0000-0000-0000-00000000f7f3"]', false)
   from project_tasks where id = 'f7700000-0000-0000-0000-000000000001'));
-- прямой запрос мимо RPC — тот же отказ (триггер)
select tso('прямой UPDATE: проверяющим клиента — отказ',
  pg_temp.err($q$update project_tasks set review_by = '00000000-0000-0000-0000-00000000f7f3' where id = 'f7700000-0000-0000-0000-000000000001'$q$) = 'review_by_wrong_agency', pg_temp.err($q$update project_tasks set review_by = '00000000-0000-0000-0000-00000000f7f3' where id = 'f7700000-0000-0000-0000-000000000001'$q$));

-- группа проекта в Telegram: пользователь только отвязывает, привязывает служба (tg-webhook)
insert into projects (id, agency_id, name, tg_chat_id) values ('f7100000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000f7', 'DeTroyd System', '-1001');
insert into profiles (id, agency_id, role, permissions) values ('00000000-0000-0000-0000-00000000f7f5', null, 'superadmin', '{}');
-- как в Supabase: служба ходит мимо RLS
alter role service_role bypassrls; grant select, update on public.projects to service_role;
-- функция базы, которую может позвать пользователь: роль запроса внутри — всё равно его
create or replace function public.tso_bind(pid uuid, chat text) returns void language sql security definer set search_path to 'public' as
  $$ update projects set tg_chat_id = chat where id = pid $$;
grant execute on function public.tso_bind(uuid, text) to anon, authenticated;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000f7f1');
select tso('владелец вписать проекту чужую группу не может',
  pg_temp.err($q$update projects set tg_chat_id = '-1009' where id = 'f7100000-0000-0000-0000-000000000002'$q$) = 'project_chat_bind_service_only', pg_temp.err($q$update projects set tg_chat_id = '-1009' where id = 'f7100000-0000-0000-0000-000000000002'$q$));
select tso('название проекта с привязанной группой правится', not refused($q$update projects set name = 'DeTroyd System 2' where id = 'f7100000-0000-0000-0000-000000000002'$q$));
select tso('отвязать группу (null) — можно', not refused($q$update projects set tg_chat_id = null where id = 'f7100000-0000-0000-0000-000000000002'$q$));
select tso('и функция базы от имени пользователя (security definer) группу не привязывает',
  pg_temp.err($q$select public.tso_bind('f7100000-0000-0000-0000-000000000002', '-1009')$q$) = 'project_chat_bind_service_only');
select pg_temp.as_('00000000-0000-0000-0000-00000000f7f5');
select tso('суперадмин из кабинета новый проект сразу с группой не заводит',
  pg_temp.err($q$insert into projects (id, agency_id, name, tg_chat_id) values ('f7100000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-0000000000f7', 'DTR SYSTEM', '-1009')$q$) = 'project_chat_bind_service_only');
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
select tso('без входа (anon) — тоже нет', pg_temp.err($q$select public.tso_bind('f7100000-0000-0000-0000-000000000002', '-1009')$q$) = 'project_chat_bind_service_only');
reset role; set role service_role;
select tso('служба (service_role, как tg-webhook) привязывает группу', pg_temp.err($q$update projects set tg_chat_id = '-1003' where id = 'f7100000-0000-0000-0000-000000000002'$q$) = '');
reset role; select set_config('request.jwt.claim.sub', '', false);
select tso('у проекта — группа службы (-1003)', (select tg_chat_id = '-1003' from projects where id = 'f7100000-0000-0000-0000-000000000002'));
select tso('миграции и pg_cron (postgres) привязывают группу', pg_temp.err($q$update projects set tg_chat_id = '-1002' where id = 'f7100000-0000-0000-0000-000000000002'$q$) = '');
select tso('в базе — группа -1002, проект переименован', (select tg_chat_id = '-1002' and name = 'DeTroyd System 2' from projects where id = 'f7100000-0000-0000-0000-000000000002'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
