-- Планёрка · таймер и помодоро: время ставит база, один таймер на человека,
-- отрезок не длиннее плана и 16 часов, видит и меняет только владелец.
-- Идёт после test_task_planner_recur.sql; свой сотрудник b0bc.

create or replace function public.t16(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t16(text, boolean, text) to authenticated;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

insert into profiles (id, agency_id, role, permissions, is_director, archived_at) values
  ('00000000-0000-0000-0000-00000000b0bc', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null);
create temp table _other as select id from public.planner_tasks where owner_id = '00000000-0000-0000-0000-00000000b0b1' limit 1;
grant select on _other to authenticated;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0bc');
select planner_bootstrap('classic');
insert into planner_tasks (column_id, title) select id, 'Отчёт' from planner_columns where name = 'Сегодня';
insert into planner_tasks (column_id, title) select id, 'Звонок' from planner_columns where name = 'Сегодня';
insert into planner_tasks (column_id, title) select id, 'Архив задач' from planner_columns where name = 'Готово';
create temp table _k as select (select id from planner_tasks where title = 'Отчёт') a, (select id from planner_tasks where title = 'Звонок') b,
  (select id from planner_tasks where title = 'Архив задач') d, (select id from planner_columns where name = 'Готово') done;
grant select on _k to authenticated;

select planner_timer_start((select a from _k));
select t16('старт: идёт таймер на «Отчёт», начало ставит база',
  (select count(*) = 1 and bool_and(kind = 'timer' and ended_at is null and abs(extract(epoch from started_at - now())) < 5) from planner_time_logs));
select planner_timer_start((select b from _k), 'pomodoro', 25);
select t16('старт другой задачи закрывает прежний: идёт один — помодоро на «Звонок» 25 мин',
  (select count(*) = 1 from planner_time_logs where ended_at is null and task_id = (select b from _k) and kind = 'pomodoro' and planned_min = 25)
  and (select ended_at is not null from planner_time_logs where task_id = (select a from _k)));
select t16('стоп чужого id (старый, уже закрытый отрезок «Отчёта») идущий помидор не трогает',
  (select (planner_timer_stop((select id from planner_time_logs where task_id = (select a from _k)))).id is null)
  and (select count(*) = 1 from planner_time_logs where ended_at is null));
select planner_timer_stop((select id from planner_time_logs where ended_at is null));
select t16('стоп своего идущего: ничего не идёт', (select count(*) = 0 from planner_time_logs where ended_at is null));
select t16('стоп, когда отрезок уже закрыт, — пусто, без ошибки', (select (planner_timer_stop((select id from planner_time_logs where task_id = (select b from _k)))).id is null));

select t16('писать отрезки напрямую нельзя: вставка', refused($q$insert into planner_time_logs (task_id, started_at) values ((select a from _k), now() - interval '5 hours')$q$));
select t16('…и правка времени', refused($q$update planner_time_logs set started_at = now() - interval '5 hours'$q$));
select t16('задача коллеги — нельзя', refused($q$select planner_timer_start((select id from _other))$q$));
select t16('несуществующая задача — нельзя', refused($q$select planner_timer_start('00000000-0000-0000-0000-0000000000ff')$q$));
select t16('сделанная задача — нельзя', refused($q$select planner_timer_start((select d from _k))$q$));
select t16('мусорный вид и длина — нельзя', refused($q$select planner_timer_start((select a from _k), 'sleep')$q$)
  and refused($q$select planner_timer_start((select a from _k), 'timer', 500)$q$) and refused($q$select planner_timer_start((select a from _k), 'pomodoro')$q$));

-- длина отрезка: помодоро — не дольше плана, забытый таймер — не дольше 16 часов
select planner_timer_start((select a from _k), 'pomodoro', 25);
reset role; update public.planner_time_logs set started_at = now() - interval '40 minutes' where ended_at is null;
set role authenticated;
select planner_timer_stop((select id from planner_time_logs where ended_at is null));
select t16('помодоро 25 мин остановили через 40 мин — засчитано ровно 25',
  (select ended_at - started_at = interval '25 minutes' from planner_time_logs where task_id = (select a from _k) and kind = 'pomodoro'),
  (select string_agg((ended_at - started_at)::text, ',') from planner_time_logs where task_id = (select a from _k) and kind = 'pomodoro'));
select planner_timer_start((select a from _k));
reset role; update public.planner_time_logs set started_at = now() - interval '20 hours' where ended_at is null;
set role authenticated;
select planner_timer_start((select b from _k));
select t16('таймер забыли на 20 часов, запустили другой — прежний закрыт на 16 часах',
  (select ended_at - started_at = interval '16 hours' from planner_time_logs where task_id = (select a from _k) and kind = 'timer' and started_at < now() - interval '10 hours'),
  (select string_agg((ended_at - started_at)::text, ',') from planner_time_logs where task_id = (select a from _k) and kind = 'timer'));

-- задачу отметили сделанной — её таймер остановился; удалили — её отрезки удалены
update planner_tasks set column_id = (select done from _k) where id = (select b from _k);
select t16('«Звонок» отметили сделанным — его таймер остановлен', (select count(*) = 0 from planner_time_logs where ended_at is null));
delete from planner_time_logs where id = (select id from planner_time_logs where task_id = (select a from _k) order by started_at limit 1);
select t16('свой отрезок можно удалить: было 3 отрезка «Отчёта» — осталось 2', (select count(*) = 2 from planner_time_logs where task_id = (select a from _k)), (select count(*)::text from planner_time_logs where task_id = (select a from _k)));
delete from planner_tasks where id = (select a from _k);
select t16('задачу удалили — её время удалено', (select count(*) = 0 from planner_time_logs where task_id = (select a from _k)));

-- колонку пометили «готово» целиком — таймер её задачи остановлен
insert into planner_tasks (column_id, title) select id, 'В работе — таймер' from planner_columns where name = 'В работе';
select planner_timer_start((select id from planner_tasks where title = 'В работе — таймер'));
update planner_columns set is_done = true where name = 'В работе';
select t16('колонку с задачей под таймером пометили «готово» — таймер остановлен', (select count(*) = 0 from planner_time_logs where ended_at is null));
update planner_columns set is_done = false where name = 'В работе';

-- чужие
insert into planner_tasks (column_id, title) select id, 'Личное' from planner_columns where name = 'Сегодня';
select planner_timer_start((select id from planner_tasks where title = 'Личное'));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b1');
select t16('коллега чужое время не видит', (select count(*) = 0 from planner_time_logs));
select planner_timer_stop((select id from public.planner_tasks where false));
delete from planner_time_logs;
select t16('коллега чужую задачу не запускает', refused($q$select planner_timer_start((select id from planner_tasks where title = 'Личное'))$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b6');
select t16('клиент таймером не пользуется', refused($q$select planner_timer_stop(gen_random_uuid())$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b9');
select t16('уволенный таймером не пользуется', refused($q$select planner_timer_stop(gen_random_uuid())$q$));
reset role; select set_config('request.jwt.claim.sub', '', false);
select t16('права на функции: аноним — ни на одну; служебные (planner_time_end, триггер) — никому из клиентов',
  not has_function_privilege('anon','public.planner_timer_start(uuid,text,integer)','execute')
  and not has_function_privilege('anon','public.planner_timer_stop(uuid)','execute')
  and not has_function_privilege('authenticated','public.planner_time_end(timestamptz,integer)','execute')
  and not has_function_privilege('authenticated','public.planner_tasks_timer_stop()','execute')
  and has_function_privilege('authenticated','public.planner_timer_start(uuid,text,integer)','execute'));
select t16('коллега не остановил и не удалил чужой идущий таймер',
  (select count(*) = 1 from public.planner_time_logs where ended_at is null and owner_id = '00000000-0000-0000-0000-00000000b0bc'));
set role anon;
select t16('аноним время не видит и таймер не запускает', refused($q$select * from planner_time_logs$q$) and refused($q$select planner_timer_stop(gen_random_uuid())$q$));
reset role;

-- лимит 20 000 отрезков — скользящий
insert into public.planner_time_logs (owner_id, task_id, started_at, ended_at)
  select '00000000-0000-0000-0000-00000000b0bc', (select id from public.planner_tasks where title = 'Личное'), now() - make_interval(mins => g + 100), now() - make_interval(mins => g + 99)
    from generate_series(1, 20000) g;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0bc');
select planner_timer_start((select id from planner_tasks where title = 'Личное'));
select t16('20 000 отрезков: новый всё равно начат, самые старые ушли — всего не больше 20 000',
  (select count(*) <= 20000 and count(*) filter (where ended_at is null) = 1 from planner_time_logs),
  (select count(*)::text from planner_time_logs));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
