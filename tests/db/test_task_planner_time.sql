-- Планёрка · правила колонки по времени: planner_columns.stale_days (null или 1…365) и done_days (null или 0…365);
-- видит и меняет только владелец. Сотрудники b0f1, b0f2, клиент b0f3, уволенный b0f4 — доски «классика».

create or replace function public.t_pltime(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_pltime(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

insert into profiles (id, agency_id, role, permissions, is_director, archived_at) values
  ('00000000-0000-0000-0000-00000000b0f1', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null),
  ('00000000-0000-0000-0000-00000000b0f2', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null),
  ('00000000-0000-0000-0000-00000000b0f3', 'a1000000-0000-0000-0000-0000000000b1', 'client', '{}', false, null),
  ('00000000-0000-0000-0000-00000000b0f4', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null);

set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0f1');
select planner_bootstrap('classic');
select t_pltime('новая доска: у всех колонок оба поля пустые', (select bool_and(stale_days is null and done_days is null) and count(*) = 4 from planner_columns));
update planner_columns set stale_days = 3 where name = 'В работе';
update planner_columns set done_days = 0 where name = 'Готово';
select t_pltime('3 дня и «все» (0) сохраняются',
  (select stale_days = 3 from planner_columns where name = 'В работе') and (select done_days = 0 from planner_columns where name = 'Готово'));
update planner_columns set stale_days = 365, done_days = 365 where name = 'Сегодня';
select t_pltime('границы: 365 и 365 принимаются', (select stale_days = 365 and done_days = 365 from planner_columns where name = 'Сегодня'));
select t_pltime('stale_days 0, −1, 366 — не принимаются',
  refused($q$update planner_columns set stale_days = 0 where name = 'В работе'$q$) and refused($q$update planner_columns set stale_days = -1 where name = 'В работе'$q$)
  and refused($q$update planner_columns set stale_days = 366 where name = 'В работе'$q$));
select t_pltime('done_days −1 и 366 — не принимаются',
  refused($q$update planner_columns set done_days = -1 where name = 'Готово'$q$) and refused($q$update planner_columns set done_days = 366 where name = 'Готово'$q$));
select t_pltime('после отказов — последнее правильное (3 и 0)',
  (select stale_days = 3 from planner_columns where name = 'В работе') and (select done_days = 0 from planner_columns where name = 'Готово'));
update planner_columns set stale_days = null where name = 'В работе';
select t_pltime('«не отмечать» — снова null', (select stale_days is null from planner_columns where name = 'В работе'));
update planner_columns set stale_days = 7 where name = 'В работе';

select pg_temp.as_('00000000-0000-0000-0000-00000000b0f2');
update planner_columns set stale_days = 1, done_days = 1 where owner_id = '00000000-0000-0000-0000-00000000b0f1';
select t_pltime('коллега чужих колонок не видит и настройки не меняет', (select count(*) = 0 from planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0f1'));
select t_pltime('коллега не вставит колонку с настройками от имени b0f1',
  refused($q$insert into planner_columns (owner_id, name, stale_days, done_days) values ('00000000-0000-0000-0000-00000000b0f1', 'Чужая', 3, 0)$q$));
/* у клиента есть своя колонка (положили в обход проверок, как будто осталась с прошлой роли) — он её всё равно не видит и не меняет */
reset role; set session_replication_role = replica;
insert into public.planner_columns (owner_id, name, kind, idx) values ('00000000-0000-0000-0000-00000000b0f3', 'Клиентская', 'custom', 1);
set session_replication_role = origin;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0f3');
update planner_columns set stale_days = 3;
select t_pltime('клиент кабинета колонок не видит (даже своей) и записать не может',
  (select count(*) = 0 from planner_columns) and refused($q$insert into planner_columns (name, stale_days) values ('Моя', 3)$q$));
reset role;
select t_pltime('у колонки клиента настройка не изменилась', (select stale_days is null from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0f3'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000b0f4'); select planner_bootstrap('classic');
reset role; update public.profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000b0f4';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0f4');
update planner_columns set stale_days = 3;
select t_pltime('уволенный своих колонок не видит и настройки не меняет', (select count(*) = 0 from planner_columns));
reset role; select set_config('request.jwt.claim.sub', '', false);
select t_pltime('у уволенного настройки как были — пусто', (select bool_and(stale_days is null) from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0f4'));
select t_pltime('настройки b0f1 после попыток коллеги и клиента — на месте',
  (select stale_days = 7 from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0f1' and name = 'В работе')
  and (select done_days = 0 from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0f1' and name = 'Готово'));
set role anon;
select t_pltime('аноним настройки не видит и не меняет', refused($q$select stale_days from planner_columns$q$) and refused($q$update planner_columns set done_days = 1$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
