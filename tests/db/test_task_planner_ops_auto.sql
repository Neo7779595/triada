-- Планёрка — операционка агентства, этап 6в-2: правила колонок доски агентства (planner_board_columns.automations).
-- Формат проверяет база (planner_auto_ok — тот же, что был у личной Планёрки; проверки перенесены из прежнего
-- test_task_planner_auto.sql на этапе 6г), пишут владелец и директор, остальные — только читают.
-- Агентство DA: владелец Нур-Ислам (da01), директор Мираншах (da02), PM Худойберди (da03), сотрудник da04, клиент da05.
-- Агентство DB: владелец db01. Берёт _results, refused и affected из test_presentations.sql.

create or replace function public.t39(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t39(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
/* записать правила колонки «В работе» агентства C9 от имени текущего человека; сколько строк изменилось */
create or replace function public.t39_set(a text) returns int language plpgsql as
  $$ declare n int; begin update planner_board_columns set automations = a::jsonb where name = 'В работе' and agency_id = 'a1000000-0000-0000-0000-0000000000da';
     get diagnostics n = row_count; return n; end $$;
grant execute on function public.t39_set(text) to authenticated;
create or replace function public.t39_rules() returns jsonb language sql security definer as
  $$ select automations from public.planner_board_columns where name = 'В работе' and agency_id = 'a1000000-0000-0000-0000-0000000000da' $$;
grant execute on function public.t39_rules() to authenticated;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000da', 'DeTroyd Smart'), ('a1000000-0000-0000-0000-0000000000db', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000da01', 'a1000000-0000-0000-0000-0000000000da', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000da02', 'a1000000-0000-0000-0000-0000000000da', 'member', '{}', true, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000da03', 'a1000000-0000-0000-0000-0000000000da', 'member', '{}', false, true, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000da04', 'a1000000-0000-0000-0000-0000000000da', 'member', '{}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000da05', 'a1000000-0000-0000-0000-0000000000da', 'client', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000db01', 'a1000000-0000-0000-0000-0000000000db', 'agency_owner', '{}', false, false, null, 'Худойберди');

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000da01');
select planner_board_ensure();
select t39('новая доска: у всех колонок правил нет — пустой список',
  (select bool_and(automations = '[]'::jsonb) and count(*) = 5 from planner_board_columns where agency_id = 'a1000000-0000-0000-0000-0000000000da'));

-- ── правильное принимается (владелец)
select t39('набор «В работе» сохранён: 2 правила, у первого 2 действия',
  t39_set('[{"id":"r1","on":"enter","enabled":true,"acts":[{"k":"timer","mode":"timer"},{"k":"day_add"}]},{"id":"r2","on":"leave","enabled":true,"acts":[{"k":"timer_stop"}]}]') = 1
  and (select jsonb_array_length(t39_rules()) = 2 and jsonb_array_length(t39_rules()->0->'acts') = 2));
select t39('все виды действий принимаются (12 видов в двух правилах «попадает сюда», направление — uuid, пустое правило тоже)',
  not refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"timer","mode":"pomodoro"},{"k":"day_del"},{"k":"due","days":365},{"k":"prio","v":"urgent"},{"k":"cat","v":"00000000-0000-0000-0000-0000000000aa"},{"k":"check","items":["Текст","Ссылки"]},{"k":"subs_done"},{"k":"top"}]},{"id":"b","on":"enter","enabled":false,"acts":[{"k":"timer_stop"},{"k":"day_add"},{"k":"due_clear"},{"k":"bottom"}]},{"id":"c","on":"leave","enabled":true,"acts":[]}]')$q$));

-- ── мусор не принимается
select t39('не массив, 11 правил, лишний ключ правила, «on» не enter/leave, нет enabled, повтор id, id с пробелом',
  refused($q$select t39_set('{}')$q$)
  and refused($q$select t39_set((select jsonb_agg(jsonb_build_object('id','r'||g,'on','enter','enabled',true,'acts','[]'::jsonb))::text from generate_series(1,11) g))$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[],"x":1}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"create","enabled":true,"acts":[]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","acts":[]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[]},{"id":"a","on":"leave","enabled":true,"acts":[]}]')$q$)
  and refused($q$select t39_set('[{"id":"a b","on":"enter","enabled":true,"acts":[]}]')$q$));
select t39('11 действий, неизвестное действие, лишний ключ действия, одно действие дважды',
  refused($q$select t39_set((select '[{"id":"a","on":"enter","enabled":true,"acts":'||jsonb_agg(jsonb_build_object('k','day_add'))::text||'}]' from generate_series(1,11)))$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"delete_task"}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"day_add","v":1}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"day_add"},{"k":"day_add"}]}]')$q$));
select t39('таймер без вида и с чужим видом; срок 366 дней, строкой, дробью, минусом',
  refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"timer"}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"timer","mode":"stopwatch"}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"due","days":366}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"due","days":"1"}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"due","days":1.5}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"due","days":-1}]}]')$q$));
select t39('приоритет «neither», направление не uuid, чек-лист пустой / из 21 пункта / с пунктом 201 символ / из пробелов / с числом',
  refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"prio","v":"neither"}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"cat","v":"банк"}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":[]}]}]')$q$)
  and refused($q$select t39_set((select '[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":'||jsonb_agg('п'||g)::text||'}]}]' from generate_series(1,21) g))$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":["'||repeat('я',201)||'"]}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":["  "]}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":[1]}]}]')$q$));
select t39('«в начало / в конец колонки» в правиле «уходит отсюда» не принимается; null — тоже (правил нет — [])',
  refused($q$select t39_set('[{"id":"a","on":"leave","enabled":true,"acts":[{"k":"top"}]}]')$q$)
  and refused($q$select t39_set('[{"id":"a","on":"leave","enabled":true,"acts":[{"k":"bottom"}]}]')$q$)
  and refused($q$update planner_board_columns set automations = null where name = 'В работе'$q$));
select t39('после отказов в базе осталось последнее правильное (3 правила)', (select jsonb_array_length(t39_rules()) = 3));

-- ── директор пишет, остальные — нет
select pg_temp.as_('00000000-0000-0000-0000-00000000da02');
select t39('директор меняет правила (1 правило)', t39_set('[{"id":"d","on":"enter","enabled":true,"acts":[{"k":"subs_done"}]}]') = 1 and (select jsonb_array_length(t39_rules()) = 1));
select t39('…и неправильные директору тоже не записать', refused($q$select t39_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"delete_task"}]}]')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000da03');
select t39('PM правила видит, но не меняет: изменено 0 строк', (select count(*) = 5 from planner_board_columns) and t39_set('[]') = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000da04');
select t39('сотрудник правила видит, но не меняет: изменено 0 строк', (select count(*) = 5 from planner_board_columns) and t39_set('[]') = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000da05');
select t39('клиент колонок и правил не видит и не меняет', (select count(*) = 0 from planner_board_columns) and t39_set('[]') = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000db01');
select t39('владелец другого агентства чужих колонок не видит и не меняет', (select count(*) = 0 from planner_board_columns where agency_id = 'a1000000-0000-0000-0000-0000000000da') and t39_set('[]') = 0);
reset role; select set_config('request.jwt.claim.sub', '', false);
select t39('после всех попыток — правило директора на месте', (select (t39_rules()->0->>'id') = 'd'));
set role anon;
select t39('аноним колонки и правила не видит и не меняет', refused($q$select automations from planner_board_columns$q$) and refused($q$update planner_board_columns set automations = '[]'$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
