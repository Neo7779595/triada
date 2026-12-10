-- Планёрка · «Мой день»: план дня — часть личной задачи. Взять в план, убрать
-- и переставить может только владелец; коллега, руководитель, директор,
-- суперадмин, клиент и уволенный — нет. Мусорные даты не принимаются.
-- Идёт после test_task_planner.sql: те же профили и доска владельца b0b1.

create or replace function public.t14(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t14(text, boolean, text) to authenticated;
truncate public._results;

create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create temp table _d as
  select (select id from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0b1' and kind = 'inbox') as inbox;
grant select on _d to authenticated;

set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0b1');
insert into planner_tasks (column_id, title, my_day, my_day_pos) values ((select inbox from _d), 'План дня', '2026-12-10', 1024);
select t14('владелец берёт задачу в план дня с порядком',
  (select my_day = '2026-12-10' and my_day_pos = 1024 from planner_tasks where title = 'План дня'));
insert into planner_tasks (column_id, title) values ((select inbox from _d), 'Без плана');
select t14('без плана — my_day пуст, порядок 0',
  (select my_day is null and my_day_pos = 0 from planner_tasks where title = 'Без плана'));
update planner_tasks set my_day = '2026-12-11', my_day_pos = 2048 where title = 'План дня';
select t14('владелец переносит на другой день и меняет порядок',
  (select my_day = '2026-12-11' and my_day_pos = 2048 from planner_tasks where title = 'План дня'));
update planner_tasks set my_day = null where title = 'План дня';
select t14('владелец убирает из плана', (select my_day is null from planner_tasks where title = 'План дня'));
update planner_tasks set my_day = '2026-12-10' where title = 'План дня';
select t14('дата раньше 2020 не принимается', refused($q$update planner_tasks set my_day = '1999-01-01' where title = 'План дня'$q$));
select t14('порядок NaN не принимается', refused($q$update planner_tasks set my_day_pos = 'NaN' where title = 'План дня'$q$));
select t14('порядок бесконечность не принимается', refused($q$update planner_tasks set my_day_pos = 'Infinity' where title = 'План дня'$q$));
select t14('дата позже 2100 не принимается', refused($q$update planner_tasks set my_day = '2101-01-01' where title = 'План дня'$q$));

-- чужие: каждый по отдельности не видит план дня и не может его снять
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b2');
select t14('коллега план дня не видит', (select count(*) = 0 from planner_tasks where title = 'План дня'));
update planner_tasks set my_day = null where title = 'План дня';
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b3');
select t14('руководитель агентства план дня не видит', (select count(*) = 0 from planner_tasks where title = 'План дня'));
update planner_tasks set my_day = null where title = 'План дня';
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b4');
select t14('директор план дня не видит', (select count(*) = 0 from planner_tasks where title = 'План дня'));
update planner_tasks set my_day = null where title = 'План дня';
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b5');
select t14('суперадмин план дня не видит', (select count(*) = 0 from planner_tasks where title = 'План дня'));
update planner_tasks set my_day = null where title = 'План дня';
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b6');
select t14('клиент план дня не видит', (select count(*) = 0 from planner_tasks where title = 'План дня'));
update planner_tasks set my_day = null where title = 'План дня';
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b8');
select t14('чужое агентство план дня не видит', (select count(*) = 0 from planner_tasks where title = 'План дня'));
update planner_tasks set my_day = null where title = 'План дня';
reset role; select set_config('request.jwt.claim.sub', '', false);
-- уволенный: его же план дня ему больше недоступен (записи хранятся)
insert into profiles (id, agency_id, role, permissions, is_director, archived_at) values
  ('00000000-0000-0000-0000-00000000b0b9', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null);
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0b9');
select planner_bootstrap('classic');
insert into planner_tasks (column_id, title, my_day) values ((select id from planner_columns where kind = 'inbox'), 'План уволенного', '2026-12-10');
reset role; select set_config('request.jwt.claim.sub', '', false);
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000b0b9';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0b9');
select t14('уволенный свой план дня больше не видит', (select count(*) = 0 from planner_tasks));
update planner_tasks set my_day = null where title = 'План уволенного';
reset role; select set_config('request.jwt.claim.sub', '', false);
select t14('и не меняет — запись хранится как была', (select my_day = '2026-12-10' from public.planner_tasks where title = 'План уволенного'));
select t14('и не меняют: задача по-прежнему в плане на 10 декабря',
  (select my_day = '2026-12-10' from public.planner_tasks where title = 'План дня'));
set role anon;
select t14('аноним план дня не видит', refused($q$select my_day from planner_tasks$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
