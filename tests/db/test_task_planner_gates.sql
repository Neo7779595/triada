-- Планёрка · условия входа в колонку: planner_columns.gates — только subs_done / due / cat, не больше трёх, без null;
-- видит и меняет только владелец. Сотрудники b0e1, b0e2 и клиент b0e3 со своими досками «классика».

create or replace function public.t18(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t18(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function public.t18_set(g text) returns void language sql as
  $$ update planner_columns set gates = g::text[] where name = 'Готово' $$;
grant execute on function public.t18_set(text) to authenticated;

insert into profiles (id, agency_id, role, permissions, is_director, archived_at) values
  ('00000000-0000-0000-0000-00000000b0e1', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null),
  ('00000000-0000-0000-0000-00000000b0e2', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null),
  ('00000000-0000-0000-0000-00000000b0e3', 'a1000000-0000-0000-0000-0000000000b1', 'client', '{}', false, null),
  ('00000000-0000-0000-0000-00000000b0e4', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null);

set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0e1');
select planner_bootstrap('classic');
select t18('новая доска: условий нет ни у одной колонки', (select bool_and(gates = '{}'::text[]) and count(*) = 4 from planner_columns));
select t18_set('{subs_done,due,cat}');
select t18('все три условия сохраняются', (select gates = '{subs_done,due,cat}'::text[] from planner_columns where name = 'Готово'));
select t18('незнакомое условие, null внутри, null вместо списка — не принимаются',
  refused($q$select t18_set('{has_priority}')$q$) and refused($q$select t18_set('{due,NULL}')$q$)
  and refused($q$update planner_columns set gates = null where name = 'Готово'$q$));
select t18('четыре значения (с повтором) — не принимаются', refused($q$select t18_set('{due,due,cat,subs_done}')$q$));
select t18('двумерный массив и массив не с 1 — не принимаются (ошибкой ограничения)',
  refused($q$update planner_columns set gates = '{{due},{cat}}'::text[] where name = 'Готово'$q$)
  and refused($q$update planner_columns set gates = '[0:1]={due,cat}'::text[] where name = 'Готово'$q$));
select t18('после отказов — последнее правильное (три условия)', (select cardinality(gates) = 3 from planner_columns where name = 'Готово'));

select pg_temp.as_('00000000-0000-0000-0000-00000000b0e2');
update planner_columns set gates = '{}' where owner_id = '00000000-0000-0000-0000-00000000b0e1';
select t18('коллега чужих колонок не видит и условия не меняет', (select count(*) = 0 from planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0e1'));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0e3');
select t18('клиент кабинета колонок не видит и записать не может',
  (select count(*) = 0 from planner_columns) and refused($q$insert into planner_columns (name, gates) values ('Моя', '{due}')$q$));
/* уволенный: доска была, потом archived_at — колонок не видит, условия не меняет */
select pg_temp.as_('00000000-0000-0000-0000-00000000b0e4'); select planner_bootstrap('classic');
reset role; update public.profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000b0e4';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0e4');
update planner_columns set gates = '{due}';
select t18('уволенный своих колонок не видит и условия не меняет', (select count(*) = 0 from planner_columns));
reset role; select set_config('request.jwt.claim.sub', '', false);
select t18('у уволенного условия как были — пусто', (select bool_and(gates = '{}'::text[]) from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0e4'));
select t18('условия b0e1 после попыток коллеги и клиента — на месте', (select cardinality(gates) = 3 from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0e1' and name = 'Готово'));
set role anon;
select t18('аноним условия не видит и не меняет', refused($q$select gates from planner_columns$q$) and refused($q$update planner_columns set gates = '{}'$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
