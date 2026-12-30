-- Планёрка — операционка агентства, этап 1 (миграция 20261214100000_planner_ops_core, docs/design/planner-ops.md).
-- Агентство C7: владелец Нур-Ислам (c701), директор Мираншах (c702), PM Стажёр (c703), сотрудники c704 (с правами
-- на проекты, в команде проекта DeTroyd Smart) и c705 (без прав на проекты), клиент c706, уволенный c707.
-- Агентство C8: владелец c708. Берёт _results, refused и affected из test_presentations.sql.

create or replace function public.t30(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t30(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
-- что видно «изнутри» (без правил доступа) — для проверок результата
create or replace function public.t30_task(p_title text) returns public.project_tasks language sql security definer as
  $$ select * from public.project_tasks where title = p_title order by created_at desc limit 1 $$;
create or replace function public.t30_col(p_id uuid) returns text language sql security definer as
  $$ select name from public.planner_board_columns where id = p_id $$;
create or replace function public.t30_dir(p_name text) returns uuid language sql security definer as
  $$ select id from public.planner_directions where name = p_name $$;
grant execute on function public.t30_task(text), public.t30_col(uuid), public.t30_dir(text) to authenticated;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000c7', 'DeTroyd System'), ('a1000000-0000-0000-0000-0000000000c8', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000c701', 'a1000000-0000-0000-0000-0000000000c7', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000c702', 'a1000000-0000-0000-0000-0000000000c7', 'member', '{}', true, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000c703', 'a1000000-0000-0000-0000-0000000000c7', 'member', '{}', false, true, null, 'Стажёр'),
  ('00000000-0000-0000-0000-00000000c704', 'a1000000-0000-0000-0000-0000000000c7', 'member', '{"projects":{"view":true,"edit":true,"scope":"own"}}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000c705', 'a1000000-0000-0000-0000-0000000000c7', 'member', '{}', false, false, null, 'Стажёр'),
  ('00000000-0000-0000-0000-00000000c706', 'a1000000-0000-0000-0000-0000000000c7', 'client', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000c707', 'a1000000-0000-0000-0000-0000000000c7', 'member', '{}', false, false, now(), 'Мираншах'),
  ('00000000-0000-0000-0000-00000000c708', 'a1000000-0000-0000-0000-0000000000c8', 'agency_owner', '{}', false, false, null, 'Стажёр');
insert into projects (id, agency_id, name, client_id, lead_id, leads) values
  ('c7c00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000c7', 'DeTroyd Smart', '00000000-0000-0000-0000-00000000c706', null, '[]'),
  ('c7c00000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000c8', 'DTR SYSTEM', null, null, '[]');
insert into project_members (project_id, member_id) values ('c7c00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c704');
insert into project_stages (id, project_id, name) values ('c7c5a000-0000-0000-0000-000000000001', 'c7c00000-0000-0000-0000-000000000001', 'Контент · январь');

-- правила чтения и записи задач проектов с боевой базы — только на время этого файла; ограничивающее — как в миграции
-- (test_task_description.sql при уборке его удаляет)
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

set role authenticated;

-- ═══ колонки по умолчанию ═══
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
select t30('сотрудник открывает доску — у агентства пять колонок: Inbox · Сегодня · В работе · На проверке · Готово',
  (select string_agg(name || ':' || status, ' · ' order by idx) from planner_board_ensure())
    = 'Inbox:wait · Сегодня:wait · В работе:active · На проверке:review · Готово:done',
  (select string_agg(name || ':' || status, ' · ' order by idx) from planner_board_columns));
select planner_board_ensure();
select t30('повторный вход колонки не задваивает — по-прежнему пять', (select count(*) = 5 from planner_board_columns));
select pg_temp.as_('00000000-0000-0000-0000-00000000c706');
select t30('клиент доску не открывает и колонок не видит',
  refused($q$select planner_board_ensure()$q$) and (select count(*) = 0 from planner_board_columns));
select pg_temp.as_('00000000-0000-0000-0000-00000000c707');
select t30('уволенный доску не открывает и колонок не видит',
  refused($q$select planner_board_ensure()$q$) and (select count(*) = 0 from planner_board_columns));
select pg_temp.as_('00000000-0000-0000-0000-00000000c708');
select t30('владелец другого агентства колонок агентства C7 не видит',
  (select count(*) = 0 from planner_board_columns where agency_id = 'a1000000-0000-0000-0000-0000000000c7'));

-- ═══ колонки меняют владелец и директор ═══
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
select t30('сотрудник колонку не переименует, не добавит и не удалит',
  affected($q$update planner_board_columns set name = 'Мои' where name = 'Inbox'$q$) = 0
  and refused($q$insert into planner_board_columns (agency_id, name, status) values ('a1000000-0000-0000-0000-0000000000c7', 'Моя', 'wait')$q$)
  and affected($q$delete from planner_board_columns where name = 'Сегодня'$q$) = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000c703');
select t30('PM колонки не меняет', affected($q$update planner_board_columns set name = 'Мои' where name = 'Inbox'$q$) = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000c702');
insert into planner_board_columns (agency_id, name, status, idx) values ('a1000000-0000-0000-0000-0000000000c7', 'Тендеры', 'active', 9);
select t30('директор добавляет колонку «Тендеры» со статусом «В работе»', (select count(*) = 6 from planner_board_columns));
select pg_temp.as_('00000000-0000-0000-0000-00000000c701');
select t30('владелец переименовывает колонку', affected($q$update planner_board_columns set name = 'Входящие' where name = 'Inbox'$q$) = 1);
update planner_board_columns set name = 'Inbox' where name = 'Входящие';
select t30('последнюю колонку статуса «На проверке» удалить нельзя', refused($q$delete from planner_board_columns where name = 'На проверке'$q$));
select t30('последней колонке статуса «Готово» статус не сменить', refused($q$update planner_board_columns set status = 'wait' where name = 'Готово'$q$));
select t30('неверный статус, пустое название, лишнее условие входа — не принимаются',
  refused($q$update planner_board_columns set status = 'later' where name = 'Тендеры'$q$)
  and refused($q$update planner_board_columns set name = ' ' where name = 'Тендеры'$q$)
  and refused($q$update planner_board_columns set gates = '{due,cat}' where name = 'Тендеры'$q$)
  and refused($q$update planner_board_columns set gates = '{due,due}' where name = 'Тендеры'$q$));
select t30('условия «подзадачи, срок, проект или направление» принимаются',
  affected($q$update planner_board_columns set gates = '{subs_done,due,scope}' where name = 'Тендеры'$q$) = 1);
insert into planner_board_columns (agency_id, name, status, idx) select 'a1000000-0000-0000-0000-0000000000c7', 'К' || g, 'wait', 20 + g from generate_series(1, 14) g;
select t30('двадцатая колонка ещё добавляется, двадцать первая — нет',
  (select count(*) = 20 from planner_board_columns)
  and refused($q$insert into planner_board_columns (agency_id, name, status) values ('a1000000-0000-0000-0000-0000000000c7', 'Лишняя', 'wait')$q$));
delete from planner_board_columns where name like 'К%';
select t30('колонку в чужое агентство не добавить',
  refused($q$insert into planner_board_columns (agency_id, name, status) values ('a1000000-0000-0000-0000-0000000000c8', 'Чужая', 'wait')$q$));

-- ═══ направления ═══
insert into planner_directions (agency_id, name, idx) values ('a1000000-0000-0000-0000-0000000000c7', 'Банк', 0), ('a1000000-0000-0000-0000-0000000000c7', 'Тендеры', 1);
select t30('владелец заводит направления «Банк» и «Тендеры»', (select count(*) = 2 from planner_directions));
select t30('то же название ещё раз (другими буквами) — нельзя',
  refused($q$insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000c7', 'банк')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
select t30('сотрудник направления видит, но не заводит',
  (select count(*) = 2 from planner_directions)
  and refused($q$insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000c7', 'HR')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c706');
select t30('клиент направлений не видит', (select count(*) = 0 from planner_directions));
select pg_temp.as_('00000000-0000-0000-0000-00000000c708');
insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000c8', 'Чужое');

-- ═══ дела агентства: кто ставит ═══
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
insert into project_tasks (title, assignee_id, assignees) values ('Свое дело', '00000000-0000-0000-0000-00000000c705', '["00000000-0000-0000-0000-00000000c705"]');
select t30('сотрудник ставит дело себе: агентство своё, автор — он, видят участники, колонка Inbox, «Ожидание»',
  (select agency_id = 'a1000000-0000-0000-0000-0000000000c7' and created_by = '00000000-0000-0000-0000-00000000c705'
     and visibility = 'participants' and status = 'wait' and t30_col(board_column_id) = 'Inbox' from t30_task('Свое дело')),
  (select row(agency_id, created_by, visibility, status, t30_col(board_column_id))::text from t30_task('Свое дело')));
select t30('сотрудник не ставит дело коллеге — ни основным, ни в составе',
  refused($q$insert into project_tasks (title, assignee_id) values ('Коллеге', '00000000-0000-0000-0000-00000000c704')$q$)
  and refused($q$insert into project_tasks (title, assignees) values ('Коллеге', '["00000000-0000-0000-0000-00000000c704"]')$q$));
insert into project_tasks (title, created_by) values ('Подпись', '00000000-0000-0000-0000-00000000c701');
select t30('автором чужим не подписаться: автор — тот, кто вошёл',
  (select created_by = '00000000-0000-0000-0000-00000000c705' from t30_task('Подпись')));
select t30('дело в чужое агентство — нельзя',
  refused($q$insert into project_tasks (title, agency_id) values ('Чужое', 'a1000000-0000-0000-0000-0000000000c8')$q$));
select t30('направление чужого агентства — нельзя',
  t30_dir('Чужое') is not null
  and refused(format($q$insert into project_tasks (title, direction_id) values ('Чужое', %L)$q$, t30_dir('Чужое'))));
select t30('у дела агентства не бывает утверждения клиентом',
  refused($q$insert into project_tasks (title, review_kind) values ('Клиенту', 'client')$q$));
select t30('у дела агентства не бывает этапа проекта (даже настоящего этапа проекта своего агентства)',
  refused($q$insert into project_tasks (title, stage_id) values ('Этап', 'c7c5a000-0000-0000-0000-000000000001')$q$));

select pg_temp.as_('00000000-0000-0000-0000-00000000c703');
insert into project_tasks (title, assignee_id, assignees, visibility, direction_id)
  select 'Сверить акт с банком', '00000000-0000-0000-0000-00000000c705', '["00000000-0000-0000-0000-00000000c705"]', 'team', id
    from planner_directions where name = 'Банк';
select t30('PM ставит дело сотруднику — видно всей команде, направление «Банк»',
  (select visibility = 'team' and direction_id is not null and created_by = '00000000-0000-0000-0000-00000000c703' from t30_task('Сверить акт с банком')));
select t30('исполнитель из чужого агентства — нельзя',
  refused($q$insert into project_tasks (title, assignee_id) values ('Чужому', '00000000-0000-0000-0000-00000000c708')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c701');
insert into project_tasks (title, assignee_id, assignees) values ('Пакет документов к тендеру', '00000000-0000-0000-0000-00000000c704', '["00000000-0000-0000-0000-00000000c704"]');
select pg_temp.as_('00000000-0000-0000-0000-00000000c706');
select t30('клиент дела агентства не ставит', refused($q$insert into project_tasks (title) values ('Клиентское')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c707');
select t30('уволенный дела агентства не ставит', refused($q$insert into project_tasks (title) values ('После увольнения')$q$));
reset role; select pg_temp.as_('');
set role anon;
select t30('аноним дел не ставит и не видит',
  refused($q$insert into project_tasks (title, agency_id) values ('Аноним', 'a1000000-0000-0000-0000-0000000000c7')$q$)
  and refused($q$select count(*) from planner_board_columns$q$));
reset role; set role authenticated;

-- ═══ кто видит ═══
-- скрытое «Пакет документов к тендеру» (владелец → c704); командное «Сверить акт с банком» (PM → c705); скрытые c705 «Свое дело», «Подпись»
select pg_temp.as_('00000000-0000-0000-0000-00000000c704');
select t30('ответственный видит скрытое дело, командное — тоже; чужие скрытые — нет',
  (select string_agg(title, ' | ' order by title) from project_tasks where project_id is null)
    = 'Пакет документов к тендеру | Сверить акт с банком',
  (select string_agg(title, ' | ' order by title) from project_tasks where project_id is null));
select pg_temp.as_('00000000-0000-0000-0000-00000000c703');
select t30('PM видит командное и своё поставленное, скрытые чужие — нет',
  (select string_agg(title, ' | ' order by title) from project_tasks where project_id is null) = 'Сверить акт с банком',
  (select string_agg(title, ' | ' order by title) from project_tasks where project_id is null));
select pg_temp.as_('00000000-0000-0000-0000-00000000c702');
select t30('директор видит все дела агентства (4)', (select count(*) = 4 from project_tasks where project_id is null));
select pg_temp.as_('00000000-0000-0000-0000-00000000c701');
select t30('владелец видит все дела агентства (4)', (select count(*) = 4 from project_tasks where project_id is null));
select pg_temp.as_('00000000-0000-0000-0000-00000000c706');
select t30('клиент дел агентства не видит — ни одного', (select count(*) = 0 from project_tasks where project_id is null));
select pg_temp.as_('00000000-0000-0000-0000-00000000c708');
select t30('владелец другого агентства дел агентства C7 не видит', (select count(*) = 0 from project_tasks where project_id is null));
reset role; update public.profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000c704'; set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000c704');
select t30('уволенный не видит даже свои дела', (select count(*) = 0 from project_tasks where project_id is null));
reset role; update public.profiles set archived_at = null where id = '00000000-0000-0000-0000-00000000c704'; set role authenticated;

-- ═══ кто меняет ═══
select pg_temp.as_('00000000-0000-0000-0000-00000000c704');
select t30('сотрудник не участник командного дела — видит, но не меняет',
  affected($q$update project_tasks set due_date = '2026-12-20' where title = 'Сверить акт с банком'$q$) = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
select t30('ответственный переносит дело в «В работе» — статус «В работе»',
  affected($q$update project_tasks set board_column_id = (select id from planner_board_columns where name = 'В работе') where title = 'Сверить акт с банком'$q$) = 1
  and (select status = 'active' from t30_task('Сверить акт с банком')));
select t30('ответственный не закрывает командное дело от команды — видимость меняет автор или руководитель',
  refused($q$update project_tasks set visibility = 'participants' where title = 'Сверить акт с банком'$q$));
select t30('ответственный не добавляет коллегу в исполнители',
  refused($q$update project_tasks set assignees = '["00000000-0000-0000-0000-00000000c705","00000000-0000-0000-0000-00000000c704"]' where title = 'Сверить акт с банком'$q$));
select t30('автора не подменить', refused($q$update project_tasks set created_by = '00000000-0000-0000-0000-00000000c705' where title = 'Сверить акт с банком'$q$));
update project_tasks set status = 'review', review_by = '00000000-0000-0000-0000-00000000c703', review_kind = 'pm' where title = 'Сверить акт с банком';
select t30('на утверждение — карточка в «На проверке»',
  (select status = 'review' and t30_col(board_column_id) = 'На проверке' from t30_task('Сверить акт с банком')));
select t30('ответственный сам себе «Готово» из «На утверждении» не ставит',
  refused($q$update project_tasks set status = 'done' where title = 'Сверить акт с банком'$q$)
  and refused($q$update project_tasks set board_column_id = (select id from planner_board_columns where name = 'Готово') where title = 'Сверить акт с банком'$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c703');
select t30('проверяющий решает через review_decide: «Готово», карточка в «Готово»',
  (select (review_decide((select id from t30_task('Сверить акт с банком')), 'approve'))->>'status' = 'done')
  and (select status = 'done' and completed_at is not null and t30_col(board_column_id) = 'Готово' from t30_task('Сверить акт с банком')));
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
select t30('ответственный не удаляет чужое поставленное дело', affected($q$delete from project_tasks where title = 'Сверить акт с банком'$q$) = 0);
select t30('автор удаляет своё дело', affected($q$delete from project_tasks where title = 'Подпись'$q$) = 1);
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
select t30('сотрудник без прав на проекты своё дело в проект не переносит',
  refused($q$update project_tasks set project_id = 'c7c00000-0000-0000-0000-000000000001' where title = 'Свое дело'$q$)
  and (select project_id is null from t30_task('Свое дело')));

-- ═══ утверждение не обойти ═══
select pg_temp.as_('00000000-0000-0000-0000-00000000c701');
insert into project_tasks (title, assignee_id, assignees, status, review_by, review_kind) values
  ('Договор аренды', '00000000-0000-0000-0000-00000000c705', '["00000000-0000-0000-0000-00000000c705"]', 'review', '00000000-0000-0000-0000-00000000c701', 'pm');
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
select t30('на утверждении ответственный не меняет проверяющего на себя',
  refused($q$update project_tasks set review_by = '00000000-0000-0000-0000-00000000c705' where title = 'Договор аренды'$q$));
select t30('на утверждении ответственный не уводит задачу обратно в работу, чтобы потом закрыть самому',
  refused($q$update project_tasks set status = 'active' where title = 'Договор аренды'$q$)
  and refused($q$update project_tasks set board_column_id = (select id from planner_board_columns where name = 'Inbox') where title = 'Договор аренды'$q$));
select t30('после всех попыток дело всё ещё на утверждении у владельца',
  (select status = 'review' and review_by = '00000000-0000-0000-0000-00000000c701' from t30_task('Договор аренды')));
insert into project_tasks (title, assignee_id, assignees) values ('Своя проверка', '00000000-0000-0000-0000-00000000c705', '["00000000-0000-0000-0000-00000000c705"]');
select t30('сотрудник не назначает проверяющим самого себя',
  refused($q$update project_tasks set status = 'review', review_by = '00000000-0000-0000-0000-00000000c705' where title = 'Своя проверка'$q$));
select t30('проверяющий — только сотрудник своего агентства: не клиент и не чужой',
  refused($q$update project_tasks set status = 'review', review_by = '00000000-0000-0000-0000-00000000c706' where title = 'Своя проверка'$q$)
  and refused($q$update project_tasks set status = 'review', review_by = '00000000-0000-0000-0000-00000000c708' where title = 'Своя проверка'$q$));
select t30('на проверку владельцу ответственный отправляет', affected($q$update project_tasks set status = 'review', review_by = '00000000-0000-0000-0000-00000000c701', review_kind = 'pm' where title = 'Своя проверка'$q$) = 1);
select pg_temp.as_('00000000-0000-0000-0000-00000000c701');
insert into project_tasks (title, assignee_id, assignees, visibility) values ('Планёрка команды', '00000000-0000-0000-0000-00000000c705', '["00000000-0000-0000-0000-00000000c705"]', 'team');
select pg_temp.as_('00000000-0000-0000-0000-00000000c703');
select t30('PM командное дело владельца видит, но не правит (он не участник)',
  (select count(*) = 1 from project_tasks where title = 'Планёрка команды')
  and affected($q$update project_tasks set title = 'Переименовал' where title = 'Планёрка команды'$q$) = 0);
select t30('PM и в своём деле себя проверяющим не назначает',
  refused($q$update project_tasks set review_by = '00000000-0000-0000-0000-00000000c703' where title = 'Сверить акт с банком'$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c701');
select t30('исполнитель дела — только действующий сотрудник: не клиент и не уволенный',
  refused($q$insert into project_tasks (title, assignee_id) values ('Клиенту дело', '00000000-0000-0000-0000-00000000c706')$q$)
  and refused($q$insert into project_tasks (title, assignees) values ('Уволенному дело', '["00000000-0000-0000-0000-00000000c707"]')$q$));

select pg_temp.as_('00000000-0000-0000-0000-00000000c701');
insert into project_tasks (title, assignee_id, assignees, status, review_by, review_kind) values
  ('Акт сверки с подрядчиком', '00000000-0000-0000-0000-00000000c705', '["00000000-0000-0000-0000-00000000c705"]', 'review', '00000000-0000-0000-0000-00000000c703', 'pm');
select pg_temp.as_('00000000-0000-0000-0000-00000000c703');
select t30('проверяющий видит скрытое дело, хотя не автор и не исполнитель', (select count(*) = 1 from project_tasks where title = 'Акт сверки с подрядчиком'));
select t30('«На доработку» через review_decide — дело в первой колонке «В работе»',
  (select (review_decide((select id from t30_task('Акт сверки с подрядчиком')), 'changes', 'нет подписи'))->>'status' = 'active')
  and (select status = 'active' and review_by is null and t30_col(board_column_id) = 'В работе' from t30_task('Акт сверки с подрядчиком')));
select pg_temp.as_('00000000-0000-0000-0000-00000000c704');
select t30('сотрудник вне дела по номеру скрытой задачи статус не узнаёт',
  (select (review_decide((select id from t30_task('Договор аренды')), 'check'))->>'reason' = 'forbidden'));
select pg_temp.as_('00000000-0000-0000-0000-00000000c702');
select t30('директор удаляет чужое дело', affected($q$delete from project_tasks where title = 'Акт сверки с подрядчиком'$q$) = 1);
update planner_board_columns set idx = -1 where name = 'Тендеры';
update project_tasks set status = 'active' where title = 'Своя проверка';
select t30('после перестановки колонок «первой» для статуса становится верхняя: «Тендеры»',
  (select t30_col(board_column_id) = 'Тендеры' from t30_task('Своя проверка')));
update planner_board_columns set idx = 9 where name = 'Тендеры';
update project_tasks set board_column_id = (select id from planner_board_columns where name = 'В работе') where title = 'Своя проверка';

-- ═══ скрытое дело не раскрыть переносом в проект ═══
insert into project_tasks (title, assignee_id, assignees, status, review_by, review_kind) values
  ('Зарплатная ведомость', '00000000-0000-0000-0000-00000000c704', '["00000000-0000-0000-0000-00000000c704"]', 'review', '00000000-0000-0000-0000-00000000c701', 'pm');
select pg_temp.as_('00000000-0000-0000-0000-00000000c704');
select t30('ответственный с правами на проект не переносит скрытое дело в проект (и не закрывает так утверждение)',
  refused($q$update project_tasks set project_id = 'c7c00000-0000-0000-0000-000000000001' where title = 'Зарплатная ведомость'$q$)
  and refused($q$update project_tasks set project_id = 'c7c00000-0000-0000-0000-000000000001', status = 'done' where title = 'Зарплатная ведомость'$q$)
  and (select project_id is null and status = 'review' and visibility = 'participants' from t30_task('Зарплатная ведомость')));

-- ═══ задачи проектов на доске ═══
reset role; select pg_temp.as_('');
insert into project_tasks (project_id, title, assignee_id) values ('c7c00000-0000-0000-0000-000000000001', 'Контент-план на январь', '00000000-0000-0000-0000-00000000c704');
select t30('задача проекта: агентство из проекта, колонка Inbox, видимости и направления нет',
  (select agency_id = 'a1000000-0000-0000-0000-0000000000c7' and t30_col(board_column_id) = 'Inbox' and visibility is null and direction_id is null
     from t30_task('Контент-план на январь')));
update project_tasks set status = 'active' where title = 'Контент-план на январь';
select t30('статус поменяли в проекте — карточка в первой колонке «В работе»',
  (select t30_col(board_column_id) = 'В работе' from t30_task('Контент-план на январь')));
update project_tasks set board_column_id = (select id from planner_board_columns where name = 'Тендеры') where title = 'Контент-план на январь';
select t30('в колонку того же статуса — статус не меняется, карточка в «Тендеры»',
  (select status = 'active' and t30_col(board_column_id) = 'Тендеры' from t30_task('Контент-план на январь')));
update project_tasks set status = 'active', title = title where title = 'Контент-план на январь';
select t30('правка без смены статуса карточку не двигает', (select t30_col(board_column_id) = 'Тендеры' from t30_task('Контент-план на январь')));
update project_tasks set board_column_id = (select id from planner_board_columns where name = 'Inbox') where title = 'Контент-план на январь';
select t30('перетащили в Inbox — в проекте «Ожидание»', (select status = 'wait' from t30_task('Контент-план на январь')));
select t30('переносы записаны в журнал (Inbox → В работе → Тендеры → Inbox), первая расстановка — нет',
  (select count(*) = 3 from public.planner_board_moves where task_id = (select id from t30_task('Контент-план на январь'))));
update project_tasks set visibility = 'team' where title = 'Контент-план на январь';
select t30('у задачи проекта не бывает видимости дела агентства — база снимает её', (select visibility is null from t30_task('Контент-план на январь')));
select t30('колонка другого агентства — нельзя', refused($q$insert into project_tasks (project_id, title, board_column_id)
  select 'c7c00000-0000-0000-0000-000000000002', 'Чужая колонка', id from planner_board_columns where name = 'Inbox' and agency_id = 'a1000000-0000-0000-0000-0000000000c7'$q$));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000c704');
select t30('участник проекта видит задачу проекта рядом с делами агентства',
  (select count(*) = 1 from project_tasks where title = 'Контент-план на январь'));
select t30('сотрудник с правами на проект не уводит задачу проекта в скрытые дела агентства',
  refused($q$update project_tasks set project_id = null, visibility = 'participants' where title = 'Контент-план на январь'$q$)
  and (select project_id is not null from t30_task('Контент-план на январь')));
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
select t30('сотрудник без доступа к проекту его задачу на доске не видит', (select count(*) = 0 from project_tasks where title = 'Контент-план на январь'));
reset role; update public.profiles set permissions = '{"projects":{"view":true,"edit":true,"scope":"own"}}' where id = '00000000-0000-0000-0000-00000000c705'; set role authenticated;
select t30('с правом на проекты, но «только свои» — задачу проекта не из своей команды не видит, командное дело агентства видит',
  (select count(*) = 0 from project_tasks where title = 'Контент-план на январь')
  and (select count(*) = 1 from project_tasks where title = 'Планёрка команды'));
select t30('ограничивающее правило на задачи — то, что создаёт миграция (с делами агентства)',
  (select qual like '%project_id IS NULL%' from pg_policies where tablename = 'project_tasks' and policyname = 'tasks_scope_restrict' and permissive = 'RESTRICTIVE'));
reset role; update public.profiles set permissions = '{}' where id = '00000000-0000-0000-0000-00000000c705'; set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000c706');
select t30('клиент задачи проекта через доску не меняет',
  affected($q$update project_tasks set board_column_id = null where title = 'Контент-план на январь'$q$) = 0);

-- ═══ колонки: удаление и смена статуса с задачами ═══
select pg_temp.as_('00000000-0000-0000-0000-00000000c701');
update project_tasks set board_column_id = (select id from planner_board_columns where name = 'Сегодня') where title = 'Пакет документов к тендеру';
select t30('у колонки с задачами статус не сменить', refused($q$update planner_board_columns set status = 'active' where name = 'Сегодня'$q$));
select t30('колонку по умолчанию «Сегодня» удалить нельзя', refused($q$delete from planner_board_columns where name = 'Сегодня'$q$));
insert into planner_board_columns (agency_id, name, status, idx) values ('a1000000-0000-0000-0000-0000000000c7', 'Ждём ответа', 'wait', 10);
update project_tasks set board_column_id = (select id from planner_board_columns where name = 'Ждём ответа') where title = 'Пакет документов к тендеру';
delete from planner_board_columns where name = 'Ждём ответа';
select t30('удалили свою колонку «Ждём ответа» — её карточка в Inbox, статус «Ожидание» как был',
  (select status = 'wait' and t30_col(board_column_id) = 'Inbox' from t30_task('Пакет документов к тендеру')));
select t30('у пустой колонки статус меняется (Тендеры: «В работе» → «На утверждении»)',
  affected($q$update planner_board_columns set status = 'review' where name = 'Тендеры'$q$) = 1);

-- ═══ «Мой день» ═══
select pg_temp.as_('00000000-0000-0000-0000-00000000c704');
insert into planner_day_items (user_id, task_id, day) select '00000000-0000-0000-0000-00000000c704', id, '2026-12-14' from project_tasks where title = 'Пакет документов к тендеру';
select t30('ответственный добавляет свою задачу в план дня', (select count(*) = 1 from planner_day_items));
select t30('чужую задачу в свой план не добавить',
  refused($q$insert into planner_day_items (user_id, task_id, day) select '00000000-0000-0000-0000-00000000c704', id, '2026-12-14' from project_tasks where title = 'Сверить акт с банком'$q$));
select t30('в план коллеги не записать',
  refused($q$insert into planner_day_items (user_id, task_id, day) select '00000000-0000-0000-0000-00000000c705', id, '2026-12-14' from project_tasks where title = 'Пакет документов к тендеру'$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c705');
select t30('план дня коллеги не виден', (select count(*) = 0 from planner_day_items));
select pg_temp.as_('00000000-0000-0000-0000-00000000c701');
update project_tasks set assignee_id = '00000000-0000-0000-0000-00000000c705', assignees = '["00000000-0000-0000-0000-00000000c705"]' where title = 'Пакет документов к тендеру';
reset role;
select t30('задачу передали другому — из плана дня прежнего ответственного она ушла',
  (select count(*) = 0 from public.planner_day_items where user_id = '00000000-0000-0000-0000-00000000c704'));
select t30('журнал переносов не пишется руками',
  (select has_table_privilege('authenticated', 'public.planner_board_moves', 'INSERT')) = false);

-- ═══ агентство без колонок: задачи ждут, при первом входе встают по своим статусам ═══
insert into public.project_tasks (project_id, title, status) values ('c7c00000-0000-0000-0000-000000000002', 'Отчёт за ноябрь', 'active');
select t30('у агентства без доски задача проекта живёт без колонки',
  (select board_column_id is null and status = 'active' from t30_task('Отчёт за ноябрь')));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000c708');
select planner_board_ensure();
reset role;
select t30('первый вход в Планёрку: задача встала в «В работе», статус тот же, в журнал переносов — не попала',
  (select t30_col(board_column_id) = 'В работе' and status = 'active' from t30_task('Отчёт за ноябрь'))
  and (select count(*) = 0 from public.planner_board_moves where task_id = (select id from t30_task('Отчёт за ноябрь'))));

-- уборка: правила задач проектов — только на время файла
drop policy tasks_read on public.project_tasks; drop policy tasks_super_all on public.project_tasks; drop policy tasks_write on public.project_tasks;
alter table public.project_tasks disable row level security;
select set_config('request.jwt.claim.sub', '', false);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
