-- Планёрка: дело агентства уносят с «На проверке» — planner_review_drop (миграция 20261222140000).
-- Агентство 4A1: владелец Нур-Ислам (c801), сотрудник Мираншах (c802) — проверяющий, не участник, сотрудник Худойберди
-- (c803) — исполнитель. Агентство 4A2: владелец c805. Дела: «Сверить акт с банком» (команда) и «Пакет документов» (скрытое).
-- На бумаге:
--   Мираншах (проверяющий, не участник) — в «Готово»: статус done, колонка «Готово», review_by пуст; это и было сломано;
--   в «Сегодня» (Ожидание): статус wait, колонка «Сегодня», место 512 — как прислали;
--   Худойберди (исполнитель, не проверяющий) — forbidden, дело на месте; владелец чужого агентства — не найдено/forbidden;
--   колонка чужого агентства — planner_column_wrong; колонка «На проверке» — planner_place_status; задача проекта — project_task.
create or replace function public.t32(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t32(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function public.t32_task(p_title text) returns public.project_tasks language sql security definer as
  $$ select * from public.project_tasks where title = p_title and agency_id = 'a1000000-0000-0000-0000-0000000004a1' $$;
create or replace function public.t32_col(p_agency uuid, p_name text) returns uuid language sql security definer as
  $$ select id from public.planner_board_columns where agency_id = p_agency and name = p_name $$;
create or replace function public.t32_cname(p_id uuid) returns text language sql security definer as
  $$ select name from public.planner_board_columns where id = p_id $$;
create or replace function public.t32_rv(p_title text) returns void language sql security definer as
  $$ update public.project_tasks set status = 'review', review_by = '00000000-0000-0000-0000-0000000004b2', review_kind = 'pm',
       review_started = now(), board_column_id = public.t32_col('a1000000-0000-0000-0000-0000000004a1', 'На проверке')
     where title = p_title and agency_id = 'a1000000-0000-0000-0000-0000000004a1' $$;
grant execute on function public.t32_task(text), public.t32_col(uuid, text), public.t32_cname(uuid), public.t32_rv(text) to authenticated;
create or replace function public.t32_err(q text) returns text language plpgsql as $f$
begin execute q; return 'ok'; exception when others then return sqlerrm; end $f$;
grant execute on function public.t32_err(text) to authenticated;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000004a1', 'DeTroyd System'), ('a1000000-0000-0000-0000-0000000004a2', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-0000000004b1', 'a1000000-0000-0000-0000-0000000004a1', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000004b2', 'a1000000-0000-0000-0000-0000000004a1', 'member', '{}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000004b3', 'a1000000-0000-0000-0000-0000000004a1', 'member', '{}', false, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-0000000004b5', 'a1000000-0000-0000-0000-0000000004a2', 'agency_owner', '{}', false, false, null, 'Худойберди');
insert into projects (id, agency_id, name) values ('4ac00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000004a1', 'DeTroyd Smart');
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000004b1'); select count(*) from planner_board_ensure();
select pg_temp.as_('00000000-0000-0000-0000-0000000004b5'); select count(*) from planner_board_ensure();
reset role; select pg_temp.as_('');
insert into project_tasks (title, agency_id, visibility, created_by, assignee_id, assignees) values
  ('Сверить акт с банком', 'a1000000-0000-0000-0000-0000000004a1', 'team', '00000000-0000-0000-0000-0000000004b1',
   '00000000-0000-0000-0000-0000000004b3', '["00000000-0000-0000-0000-0000000004b3"]'),
  ('Пакет документов к тендеру', 'a1000000-0000-0000-0000-0000000004a1', 'participants', '00000000-0000-0000-0000-0000000004b1',
   '00000000-0000-0000-0000-0000000004b3', '["00000000-0000-0000-0000-0000000004b3"]');
insert into project_tasks (project_id, title, status, review_by, review_kind) values
  ('4ac00000-0000-0000-0000-000000000001', 'Контент-план на январь', 'review', '00000000-0000-0000-0000-0000000004b2', 'pm');
select t32_rv('Сверить акт с банком'); select t32_rv('Пакет документов к тендеру');

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000004b3');
select t32('исполнитель, не проверяющий, решение не принимает — forbidden, дело на «На проверке»',
  (select planner_review_drop((select id from t32_task('Сверить акт с банком')), t32_col('a1000000-0000-0000-0000-0000000004a1', 'Готово'))->>'reason') = 'forbidden'
  and (select status = 'review' and t32_cname(board_column_id) = 'На проверке' from t32_task('Сверить акт с банком')));
select pg_temp.as_('00000000-0000-0000-0000-0000000004b5');
select t32('владелец чужого агентства — отказ',
  (select planner_review_drop((select id from t32_task('Сверить акт с банком')), t32_col('a1000000-0000-0000-0000-0000000004a2', 'Готово'))->>'ok') = 'false');
select pg_temp.as_('00000000-0000-0000-0000-0000000004b2');
select t32('колонка чужого агентства — planner_column_wrong',
  t32_err($q$select planner_review_drop((select id from t32_task('Сверить акт с банком')), t32_col('a1000000-0000-0000-0000-0000000004a2', 'Готово'))$q$) = 'planner_column_wrong');
select t32('колонка «На проверке» — planner_place_status',
  t32_err($q$select planner_review_drop((select id from t32_task('Сверить акт с банком')), t32_col('a1000000-0000-0000-0000-0000000004a1', 'На проверке'))$q$) = 'planner_place_status');
select t32('задача проекта — прежним путём проекта (project_task)',
  (select planner_review_drop((select id from public.project_tasks where project_id = '4ac00000-0000-0000-0000-000000000001'), t32_col('a1000000-0000-0000-0000-0000000004a1', 'Готово'))->>'reason') = 'project_task');
select t32('проверяющий-сотрудник (не участник) уносит в «Готово»: утверждено, колонка «Готово», проверяющий снят',
  (select planner_review_drop((select id from t32_task('Сверить акт с банком')), t32_col('a1000000-0000-0000-0000-0000000004a1', 'Готово'))->>'status') = 'done'
  and (select status = 'done' and t32_cname(board_column_id) = 'Готово' and review_by is null from t32_task('Сверить акт с банком')),
  (select status || ' ' || coalesce(t32_cname(board_column_id), '∅') from t32_task('Сверить акт с банком')));
select t32('скрытое дело — в «Сегодня» на место 512: вернули в работу, статус wait, колонка «Сегодня», таймер стоит',
  (select planner_review_drop((select id from t32_task('Пакет документов к тендеру')), t32_col('a1000000-0000-0000-0000-0000000004a1', 'Сегодня'), 512)->>'verdict') = 'changes'
  and (select status = 'wait' and t32_cname(board_column_id) = 'Сегодня' and board_pos = 512 and timer_started is null from t32_task('Пакет документов к тендеру')),
  (select status || ' ' || coalesce(t32_cname(board_column_id), '∅') || ' ' || board_pos from t32_task('Пакет документов к тендеру')));
select t32('повторно — уже решено (not_in_review)',
  (select planner_review_drop((select id from t32_task('Сверить акт с банком')), t32_col('a1000000-0000-0000-0000-0000000004a1', 'Inbox'))->>'reason') = 'not_in_review');
reset role;
set role anon;
select t32('аноним не вызывает', t32_err($q$select planner_review_drop((select id from public.project_tasks limit 1), null)$q$) <> 'ok');
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) filter (where ok) from _results) || ' ok · ' || (select count(*) filter (where not ok) from _results) || ' fail';
