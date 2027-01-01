-- Журнал задач агентства (миграция 20270101090000): строку видит тот, кому видна сама задача, — и никто больше.
-- Данные свои, помечены «thag». Запускается после test_presentations.sql (берёт _results).
create or replace function public.t61(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t61(text, boolean, text) to authenticated;
truncate public._results;

-- Агентство F: владелец, директор, Нур-Ислам (только свои проекты), Мираншах (все проекты), уволенный, клиент. Агентство G: владелец.
insert into agencies values ('a6100000-0000-0000-0000-0000000000f1', 'thag-F'), ('a6100000-0000-0000-0000-0000000000f2', 'thag-G');
insert into profiles (id, agency_id, role, is_director, permissions, archived_at) values
  ('00000000-0000-0000-0000-000000006101', 'a6100000-0000-0000-0000-0000000000f1', 'agency_owner', false, '{}', null),
  ('00000000-0000-0000-0000-000000006102', 'a6100000-0000-0000-0000-0000000000f1', 'member', true,  '{"projects":{"view":true,"scope":"assigned"}}', null),
  ('00000000-0000-0000-0000-000000006103', 'a6100000-0000-0000-0000-0000000000f1', 'member', false, '{"projects":{"view":true,"scope":"assigned"}}', null),
  ('00000000-0000-0000-0000-000000006104', 'a6100000-0000-0000-0000-0000000000f1', 'member', false, '{"projects":{"view":true}}', null),
  ('00000000-0000-0000-0000-000000006105', 'a6100000-0000-0000-0000-0000000000f1', 'member', false, '{"projects":{"view":true}}', now()),
  ('00000000-0000-0000-0000-000000006106', 'a6100000-0000-0000-0000-0000000000f1', 'client', false, '{}', null),
  ('00000000-0000-0000-0000-000000006107', 'a6100000-0000-0000-0000-0000000000f2', 'agency_owner', false, '{}', null);
insert into projects (id, agency_id, client_id, name) values ('a6100000-0000-0000-0000-0000000000d1', 'a6100000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000006106', 'thag-P');

-- «личная» — участникам (Нур-Ислам), «общая» — всей команде, «проект» — задача проекта, «чужая» — агентства G.
set session_replication_role = replica;
insert into project_tasks (id, title, agency_id, project_id, assignee_id, assignees, created_by, visibility, status) values
  ('a6100000-0000-0000-0000-0000000000e1', 'thag личная', 'a6100000-0000-0000-0000-0000000000f1', null, '00000000-0000-0000-0000-000000006103', '["00000000-0000-0000-0000-000000006103"]', '00000000-0000-0000-0000-000000006103', 'participants', 'done'),
  ('a6100000-0000-0000-0000-0000000000e2', 'thag общая',  'a6100000-0000-0000-0000-0000000000f1', null, '00000000-0000-0000-0000-000000006103', '["00000000-0000-0000-0000-000000006103"]', '00000000-0000-0000-0000-000000006101', 'team', 'done'),
  ('a6100000-0000-0000-0000-0000000000e4', 'thag чужая',  'a6100000-0000-0000-0000-0000000000f2', null, '00000000-0000-0000-0000-000000006107', '[]', '00000000-0000-0000-0000-000000006107', 'team', 'done');
insert into project_tasks (id, title, agency_id, project_id, assignee_id, status) values
  ('a6100000-0000-0000-0000-0000000000e3', 'thag проект', 'a6100000-0000-0000-0000-0000000000f1', 'a6100000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000006103', 'done');
insert into task_history (task_id, project_id, task_title, old_status, new_status, changed_by) values
  ('a6100000-0000-0000-0000-0000000000e1', null, 'thag личная', 'active', 'done', '00000000-0000-0000-0000-000000006103'),
  ('a6100000-0000-0000-0000-0000000000e2', null, 'thag общая',  'active', 'done', '00000000-0000-0000-0000-000000006101'),
  ('a6100000-0000-0000-0000-0000000000e3', 'a6100000-0000-0000-0000-0000000000d1', 'thag проект', 'active', 'done', '00000000-0000-0000-0000-000000006103'),
  ('a6100000-0000-0000-0000-0000000000e4', null, 'thag чужая',  'active', 'done', '00000000-0000-0000-0000-000000006107'),
  ('a6100000-0000-0000-0000-0000000000e9', null, 'thag удалённая', 'active', 'done', '00000000-0000-0000-0000-000000006103'),   -- самой задачи уже нет
  ('a6100000-0000-0000-0000-0000000000e3', null, 'thag до переноса', 'wait', 'active', '00000000-0000-0000-0000-000000006103');   -- записана, когда задача ещё была без проекта
set session_replication_role = origin;

-- В заглушке у project_tasks защиты нет, в бою есть: включаем правила проектов как в бою (правила агентства — из миграции Планёрки).
alter table public.project_tasks enable row level security;
drop policy if exists tasks_scope_restrict on public.project_tasks;
create policy tasks_scope_restrict on public.project_tasks as restrictive for select to authenticated
  using ((select public.rls_scope_all()) or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false)
         or project_id is null);
create policy tasks_read on public.project_tasks for select using (exists (select 1 from projects p
  where p.id = project_tasks.project_id and p.agency_id = (select my_agency())
    and ((select can_view('projects')) or (select can_view('deadlines')) or (select can_view('finance')))));
create policy tasks_super_all on public.project_tasks for all using ((select is_super())) with check ((select is_super()));
create policy tasks_write on public.project_tasks for all using (exists (select 1 from projects p
  where p.id = project_tasks.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))))
  with check (exists (select 1 from projects p where p.id = project_tasks.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))));

create or replace function pg_temp.sees(uid text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', uid, true); execute 'set local role authenticated';
  select coalesce(string_agg(replace(task_title, 'thag ', ''), ', ' order by task_title), '—') into r from task_history where task_title like 'thag%';
  execute 'reset role'; return r;
end $$;

select t61('владелец: обе задачи агентства и проект', pg_temp.sees('00000000-0000-0000-0000-000000006101') = 'личная, общая, проект', pg_temp.sees('00000000-0000-0000-0000-000000006101'));
select t61('директор — то же', pg_temp.sees('00000000-0000-0000-0000-000000006102') = 'личная, общая, проект', pg_temp.sees('00000000-0000-0000-0000-000000006102'));
select t61('Нур-Ислам, в проекте не состоит: свою личную и общую, проекта нет', pg_temp.sees('00000000-0000-0000-0000-000000006103') = 'личная, общая', pg_temp.sees('00000000-0000-0000-0000-000000006103'));
select t61('Мираншах: общую и проект, чужой личной нет', pg_temp.sees('00000000-0000-0000-0000-000000006104') = 'общая, проект', pg_temp.sees('00000000-0000-0000-0000-000000006104'));
select t61('уволенный: задач агентства нет', pg_temp.sees('00000000-0000-0000-0000-000000006105') !~ 'личная|общая', pg_temp.sees('00000000-0000-0000-0000-000000006105'));
select t61('клиент: только свой проект', pg_temp.sees('00000000-0000-0000-0000-000000006106') = 'проект', pg_temp.sees('00000000-0000-0000-0000-000000006106'));
select t61('владелец другого агентства: только своё', pg_temp.sees('00000000-0000-0000-0000-000000006107') = 'чужая', pg_temp.sees('00000000-0000-0000-0000-000000006107'));
select t61('гостю правило не выдано', not exists (select 1 from pg_policies where tablename = 'task_history' and policyname = 'taskhist_agency_read' and roles <> '{authenticated}'));
select t61('писать в журнал по-прежнему нельзя', not exists (select 1 from pg_policies where tablename = 'task_history' and policyname = 'taskhist_agency_read' and cmd <> 'SELECT'));

drop policy tasks_read on public.project_tasks; drop policy tasks_super_all on public.project_tasks; drop policy tasks_write on public.project_tasks;
alter table public.project_tasks disable row level security;
-- уборка: следующие файлы работают в той же базе
set session_replication_role = replica;
delete from task_history where task_title like 'thag%'; delete from project_tasks where title like 'thag%'; delete from projects where name = 'thag-P';
delete from profiles where id::text like '00000000-0000-0000-0000-00000000610_'; delete from agencies where name like 'thag-%';
set session_replication_role = origin;
select set_config('request.jwt.claim.sub', '', false);
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
