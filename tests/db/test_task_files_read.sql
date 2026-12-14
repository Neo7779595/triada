-- Файлы задач (task-files) читает тот, кто видит задачу с этим файлом, или кто его загрузил (миграция 20261214140000).
-- Агентство CE (DTR SYSTEM): владелец Нур-Ислам (ce01), сотрудник Мираншах (ce02, исполнитель скрытого дела), сотрудник Худойберди (ce03,
-- не участник), клиент Мираншах (ce04), уволенный Худойберди (ce05). Агентство CF: владелец Нур-Ислам (cf01).
-- Файлы: «Выписка» — в скрытом деле «Сверить акт с банком»; «Черновик» — загрузил Худойберди, ни в какой задаче;
-- «Регламент» — в командном деле. Посчитано на бумаге (сколько файлов видно): владелец 2 (выписка, регламент; черновик — нет),
-- Мираншах 2 (выписка, регламент), Худойберди 2 (регламент и свой черновик), клиент 0, уволенный 0, чужой владелец 0.
-- Задача проекта DTR SYSTEM «Монтаж ролика» с файлом «Ролик»: Мираншах — в команде проекта (право просмотра проектов, область «свои»),
-- Худойберди — вне команды (та же область) → ролик видит владелец и Мираншах, Худойберди — нет.
-- Запись: Худойберди вписывает путь выписки в своё дело — отказ; Мираншах копирует выписку из видимого ему дела — можно.
-- Берёт _results, refused из test_presentations.sql; правила задач проектов — копия боевых, как в test_task_planner_ops.sql.

create or replace function public.t34(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t34(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function pg_temp.seen() returns text language sql as
  $$ select coalesce(string_agg(split_part(name, '/', 2), ',' order by name), '') from storage.objects where bucket_id = 'task-files' and name like 'a1000000-0000-0000-0000-0000000000c%' $$;

insert into storage.buckets (id, name) values ('task-files', 'task-files') on conflict do nothing;
insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000ce', 'DTR SYSTEM'), ('a1000000-0000-0000-0000-0000000000cf', 'DeTroyd System');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000ce01', 'a1000000-0000-0000-0000-0000000000ce', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000ce02', 'a1000000-0000-0000-0000-0000000000ce', 'member', '{"projects":{"view":true,"scope":"own"}}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000ce03', 'a1000000-0000-0000-0000-0000000000ce', 'member', '{"projects":{"view":true,"scope":"own"}}', false, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000ce04', 'a1000000-0000-0000-0000-0000000000ce', 'client', '{}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000ce05', 'a1000000-0000-0000-0000-0000000000ce', 'member', '{}', false, false, now(), 'Худойберди'),
  ('00000000-0000-0000-0000-00000000cf01', 'a1000000-0000-0000-0000-0000000000cf', 'agency_owner', '{}', false, false, null, 'Нур-Ислам');
insert into storage.objects (bucket_id, name, owner, owner_id) values
  ('task-files', 'a1000000-0000-0000-0000-0000000000ce/1_vypiska.pdf', '00000000-0000-0000-0000-00000000ce01', '00000000-0000-0000-0000-00000000ce01'),
  ('task-files', 'a1000000-0000-0000-0000-0000000000ce/2_chernovik.pdf', '00000000-0000-0000-0000-00000000ce03', '00000000-0000-0000-0000-00000000ce03'),
  ('task-files', 'a1000000-0000-0000-0000-0000000000ce/3_reglament.pdf', '00000000-0000-0000-0000-00000000ce01', '00000000-0000-0000-0000-00000000ce01'),
  ('task-files', 'a1000000-0000-0000-0000-0000000000ce/4_rolik.mp4', '00000000-0000-0000-0000-00000000ce01', '00000000-0000-0000-0000-00000000ce01');
insert into projects (id, agency_id, name, client_id, lead_id, leads) values
  ('cec00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000ce', 'DTR SYSTEM', '00000000-0000-0000-0000-00000000ce04', null, '[]');
insert into project_members (project_id, member_id) values ('cec00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000ce02');
insert into project_tasks (project_id, title, attachments) values ('cec00000-0000-0000-0000-000000000001', 'Монтаж ролика',
  '[{"type":"file","path":"a1000000-0000-0000-0000-0000000000ce/4_rolik.mp4","name":"Ролик.mp4"}]');
insert into project_tasks (title, agency_id, visibility, created_by, assignee_id, assignees, attachments) values
  ('Сверить акт с банком', 'a1000000-0000-0000-0000-0000000000ce', 'participants', '00000000-0000-0000-0000-00000000ce01',
   '00000000-0000-0000-0000-00000000ce02', '["00000000-0000-0000-0000-00000000ce02"]',
   '[{"type":"file","path":"a1000000-0000-0000-0000-0000000000ce/1_vypiska.pdf","name":"Выписка.pdf"}]'),
  ('Обновить регламент офиса', 'a1000000-0000-0000-0000-0000000000ce', 'team', '00000000-0000-0000-0000-00000000ce01', null, '[]',
   '[{"type":"file","path":"a1000000-0000-0000-0000-0000000000ce/3_reglament.pdf","name":"Регламент.pdf"}]');

alter table public.project_tasks enable row level security;
drop policy if exists tasks_scope_restrict on public.project_tasks;
create policy tasks_scope_restrict on public.project_tasks as restrictive for select to authenticated
  using ((select public.rls_scope_all()) or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false) or project_id is null);
create policy tasks_read on public.project_tasks for select using (exists (select 1 from projects p
  where p.id = project_tasks.project_id and p.agency_id = (select my_agency())
    and ((select can_view('projects')) or (select can_view('deadlines')) or (select can_view('finance')))));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000ce01');
select t34('владелец: файлы своих дел и задачи проекта — выписка, регламент, ролик; чужой несохранённый черновик — нет', pg_temp.seen() = '1_vypiska.pdf,3_reglament.pdf,4_rolik.mp4', pg_temp.seen());
select pg_temp.as_('00000000-0000-0000-0000-00000000ce02');
select t34('Мираншах (исполнитель скрытого дела, в команде проекта): выписка, регламент, ролик', pg_temp.seen() = '1_vypiska.pdf,3_reglament.pdf,4_rolik.mp4', pg_temp.seen());
select pg_temp.as_('00000000-0000-0000-0000-00000000ce03');
select t34('Худойберди (не участник, не в команде проекта): ни выписки, ни ролика; регламент и свой черновик — да', pg_temp.seen() = '2_chernovik.pdf,3_reglament.pdf', pg_temp.seen());
select t34('Худойберди вписывает путь выписки в своё дело — отказ', refused($q$insert into project_tasks (title, visibility, attachments) values ('Мой акт', 'participants',
  '[{"type":"file","path":"a1000000-0000-0000-0000-0000000000ce/1_vypiska.pdf","name":"Выписка.pdf"}]')$q$));
select t34('…и выписку по-прежнему не видит', pg_temp.seen() = '2_chernovik.pdf,3_reglament.pdf', pg_temp.seen());
insert into project_tasks (title, visibility, attachments) values ('Свой черновик', 'participants',
  '[{"type":"file","path":"a1000000-0000-0000-0000-0000000000ce/2_chernovik.pdf","name":"Черновик.pdf"}]');
select t34('свой загруженный файл в своё дело — можно', (select count(*) = 1 from project_tasks where title = 'Свой черновик'));
select pg_temp.as_('00000000-0000-0000-0000-00000000ce02');
insert into project_tasks (title, visibility, attachments) values ('Копия акта', 'participants',
  '[{"type":"file","path":"a1000000-0000-0000-0000-0000000000ce/1_vypiska.pdf","name":"Выписка.pdf"}]');
select t34('Мираншах копирует выписку из дела, которое видит, — можно', (select count(*) = 1 from project_tasks where title = 'Копия акта'));
select pg_temp.as_('00000000-0000-0000-0000-00000000ce04');
select t34('клиент файлы задач агентства не читает', pg_temp.seen() = '', pg_temp.seen());
select pg_temp.as_('00000000-0000-0000-0000-00000000ce05');
select t34('уволенный файлы не читает', pg_temp.seen() = '', pg_temp.seen());
select pg_temp.as_('00000000-0000-0000-0000-00000000cf01');
select t34('владелец другого агентства файлы не читает', pg_temp.seen() = '', pg_temp.seen());
reset role;
drop policy tasks_read on public.project_tasks; alter table public.project_tasks disable row level security;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
