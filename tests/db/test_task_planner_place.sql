-- Планёрка — место карточки на доске: planner_task_place (миграция 20261214110000).
-- Агентство C9: владелец Нур-Ислам (c901), сотрудник Мираншах (c902, с правом правки проектов, в команде проекта),
-- сотрудник Худойберди (c903, без прав), клиент c904. Агентство CA: владелец c905. Проект DeTroyd Smart.
-- Берёт _results и refused из test_presentations.sql.

create or replace function public.t31(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t31(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function public.t31_task(p_title text) returns public.project_tasks language sql security definer as
  $$ select * from public.project_tasks where title = p_title and agency_id = 'a1000000-0000-0000-0000-0000000000c9' $$;
create or replace function public.t31_col(p_agency uuid, p_name text) returns uuid language sql security definer as
  $$ select id from public.planner_board_columns where agency_id = p_agency and name = p_name $$;
create or replace function public.t31_cname(p_id uuid) returns text language sql security definer as
  $$ select name from public.planner_board_columns where id = p_id $$;
grant execute on function public.t31_task(text), public.t31_col(uuid, text), public.t31_cname(uuid) to authenticated;
create or replace function public.t31_err(q text) returns text language plpgsql as $f$
begin execute q; return 'ok'; exception when others then return sqlerrm; end $f$;
grant execute on function public.t31_err(text) to authenticated;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000c9', 'DeTroyd System'), ('a1000000-0000-0000-0000-0000000000ca', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000c901', 'a1000000-0000-0000-0000-0000000000c9', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000c902', 'a1000000-0000-0000-0000-0000000000c9', 'member', '{"projects":{"view":true,"edit":true,"scope":"own"}}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000c903', 'a1000000-0000-0000-0000-0000000000c9', 'member', '{}', false, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000c904', 'a1000000-0000-0000-0000-0000000000c9', 'client', '{}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000c905', 'a1000000-0000-0000-0000-0000000000ca', 'agency_owner', '{}', false, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000c906', 'a1000000-0000-0000-0000-0000000000c9', 'member', '{}', false, true, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000c907', 'a1000000-0000-0000-0000-0000000000c9', 'member', '{}', true, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000c908', 'a1000000-0000-0000-0000-0000000000c9', 'member', '{}', false, false, now(), 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000c909', 'a1000000-0000-0000-0000-0000000000c9', 'member', '{"projects":{"view":true,"scope":"own"}}', false, false, null, 'Худойберди');
insert into projects (id, agency_id, name, client_id, lead_id, leads) values
  ('c9c00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000c9', 'DeTroyd Smart', '00000000-0000-0000-0000-00000000c904', null, '[]'),
  ('c9c00000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000c9', 'DeTroyd System', null, '00000000-0000-0000-0000-00000000c909', '[]');
insert into project_members (project_id, member_id) values ('c9c00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c902');

set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000c901'); select count(*) from planner_board_ensure();
select pg_temp.as_('00000000-0000-0000-0000-00000000c905'); select count(*) from planner_board_ensure();
reset role; select pg_temp.as_('');
insert into project_tasks (project_id, title) values
  ('c9c00000-0000-0000-0000-000000000001', 'Контент-план на январь'),
  ('c9c00000-0000-0000-0000-000000000001', 'Съёмка рилс'),
  ('c9c00000-0000-0000-0000-000000000002', 'Отчёт за ноябрь');
insert into project_tasks (title, agency_id, visibility, created_by, assignee_id, assignees) values
  ('Сверить акт с банком', 'a1000000-0000-0000-0000-0000000000c9', 'participants', '00000000-0000-0000-0000-00000000c901',
   '00000000-0000-0000-0000-00000000c903', '["00000000-0000-0000-0000-00000000c903"]'),
  ('Пакет документов к тендеру', 'a1000000-0000-0000-0000-0000000000c9', 'team', '00000000-0000-0000-0000-00000000c901', null, '[]');
set role authenticated;

-- Мираншах: право правки проектов, в команде DeTroyd Smart
select pg_temp.as_('00000000-0000-0000-0000-00000000c902');
select t31('сотрудник с правом правки переносит задачу своего проекта из Inbox в «Сегодня», статус «Ожидание» прежний',
  (select (planner_task_place((select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня')))->>'board_column_id' is not null)
  and (select status = 'wait' and t31_cname(board_column_id) = 'Сегодня' from t31_task('Контент-план на январь')));
select count(*) from (select planner_task_place((select id from t31_task('Съёмка рилс')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня'), 512)) z;
select t31('место внутри колонки — то, что прислали (512 — выше карточки на 1024)',
  (select board_pos = 512 from t31_task('Съёмка рилс')) and (select board_pos = 1024 from t31_task('Контент-план на январь')),
  (select string_agg(title || ':' || board_pos, ', ') from public.project_tasks where board_column_id = t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня')));
select t31('статус этой функцией не меняется: колонка «В работе» для задачи в «Ожидании» — отказ',
  refused($q$select planner_task_place((select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'В работе'))$q$)
  and (select status = 'wait' from t31_task('Контент-план на январь')));
select t31('задачу проекта вне своей области («только свои») не переставить',
  refused($q$select planner_task_place((select id from t31_task('Отчёт за ноябрь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня'))$q$));
select t31('скрытое дело агентства, где не участник, не переставить',
  refused($q$select planner_task_place((select id from t31_task('Сверить акт с банком')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня'))$q$));
select t31('колонку другого агентства не подставить',
  refused($q$select planner_task_place((select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000ca', 'Сегодня'))$q$));
select t31('бесконечное или пустое число места — отказ',
  refused($q$select planner_task_place((select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Inbox'), 'Infinity')$q$)
  and refused($q$select planner_task_place((select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Inbox'), 'NaN')$q$));

-- Худойберди: без прав на проекты, исполнитель скрытого дела
select pg_temp.as_('00000000-0000-0000-0000-00000000c903');
select t31('исполнитель переставляет своё дело агентства',
  (select (planner_task_place((select id from t31_task('Сверить акт с банком')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня')))->>'id' is not null)
  and (select t31_cname(board_column_id) = 'Сегодня' from t31_task('Сверить акт с банком')));
select t31('без прав на проекты чужую задачу проекта не переставить',
  refused($q$select planner_task_place((select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Inbox'))$q$));
select t31('командное дело, где не участник, — видно, но не переставить',
  refused($q$select planner_task_place((select id from t31_task('Пакет документов к тендеру')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня'))$q$));
reset role; update public.project_tasks set assignee_id = '00000000-0000-0000-0000-00000000c903' where id = (select id from t31_task('Контент-план на январь')); set role authenticated;
select t31('стал исполнителем задачи проекта — переставляет её',
  (select (planner_task_place((select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Inbox')))->>'id' is not null));

-- посторонний по номеру скрытого дела ничего не узнаёт: на все колонки — как на несуществующую задачу
select pg_temp.as_('00000000-0000-0000-0000-00000000c906');
select t31('PM не участник: скрытое дело на любую из пяти колонок — «не найдена», как случайный номер',
  (select bool_and(t31_err(format('select planner_task_place(%L, %L)', (select id from t31_task('Сверить акт с банком')), c.id)) like '%planner_task_not_found%')
     from public.planner_board_columns c where c.agency_id = 'a1000000-0000-0000-0000-0000000000c9')
  and t31_err(format('select planner_task_place(%L, %L)', gen_random_uuid(), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Inbox'))) like '%planner_task_not_found%',
  (select string_agg(t31_err(format('select planner_task_place(%L, %L)', (select id from t31_task('Сверить акт с банком')), c.id)), ' | ')
     from public.planner_board_columns c where c.agency_id = 'a1000000-0000-0000-0000-0000000000c9'));
select t31('PM командное дело, где не участник, видит, но не переставляет',
  t31_err(format('select planner_task_place(%L, %L)', (select id from t31_task('Пакет документов к тендеру')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Inbox'))) like '%planner_place_forbidden%');
select pg_temp.as_('00000000-0000-0000-0000-00000000c909');
select t31('ведущий проекта вне своей области («только свои», не в команде) задачу проекта не переставляет и о ней не узнаёт',
  t31_err(format('select planner_task_place(%L, %L)', (select id from t31_task('Отчёт за ноябрь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Inbox'))) like '%planner_task_not_found%');
select pg_temp.as_('00000000-0000-0000-0000-00000000c908');
select t31('уволенный ничего не переставляет',
  t31_err(format('select planner_task_place(%L, %L)', (select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня'))) like '%planner_no_access%');
select pg_temp.as_('00000000-0000-0000-0000-00000000c907');
select t31('директор переставляет скрытое дело, где не участник',
  (select (planner_task_place((select id from t31_task('Сверить акт с банком')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Inbox')))->>'id' is not null));

select pg_temp.as_('00000000-0000-0000-0000-00000000c901');
select t31('владелец переставляет любую задачу агентства (и задачу проекта вне чьей-либо команды)',
  (select (planner_task_place((select id from t31_task('Отчёт за ноябрь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня')))->>'id' is not null)
  and (select (planner_task_place((select id from t31_task('Пакет документов к тендеру')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня')))->>'id' is not null));
select pg_temp.as_('00000000-0000-0000-0000-00000000c904');
select t31('клиент не переставляет даже задачу своего проекта',
  refused($q$select planner_task_place((select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000c9', 'Сегодня'))$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000c905');
select t31('владелец другого агентства задачу не находит',
  refused($q$select planner_task_place((select id from t31_task('Контент-план на январь')), t31_col('a1000000-0000-0000-0000-0000000000ca', 'Сегодня'))$q$));
reset role; select pg_temp.as_('');
select t31('переносы записаны в журнал: 7 переносов от разных людей (с директором)',
  (select count(*) = 7 from public.planner_board_moves m join public.project_tasks t on t.id = m.task_id where t.agency_id = 'a1000000-0000-0000-0000-0000000000c9'),
  (select count(*)::text from public.planner_board_moves m join public.project_tasks t on t.id = m.task_id where t.agency_id = 'a1000000-0000-0000-0000-0000000000c9'));
set role anon;
select t31('аноним функцию не вызывает', refused($q$select planner_task_place(gen_random_uuid(), gen_random_uuid())$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
