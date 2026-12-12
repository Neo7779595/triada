-- Планёрка · автоматизация колонок: правила хранит колонка, формат проверяет база (planner_auto_ok),
-- видит и меняет только владелец колонки. Свои сотрудники b0d1 и b0d2 со свежими досками «классика».

create or replace function public.t17(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t17(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
/* записать правила колонки «В работе» текущего человека; ошибка — refused */
create or replace function public.t17_set(a text) returns void language sql as
  $$ update planner_columns set automations = a::jsonb where name = 'В работе' $$;
grant execute on function public.t17_set(text) to authenticated;

insert into profiles (id, agency_id, role, permissions, is_director, archived_at) values
  ('00000000-0000-0000-0000-00000000b0d1', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null),
  ('00000000-0000-0000-0000-00000000b0d2', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null),
  ('00000000-0000-0000-0000-00000000b0d3', 'a1000000-0000-0000-0000-0000000000b1', 'client', '{}', false, null),
  ('00000000-0000-0000-0000-00000000b0d4', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null);

set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0d1');
select planner_bootstrap('classic');
select t17('новая доска: у всех колонок правил нет — пустой список',
  (select bool_and(automations = '[]'::jsonb) and count(*) = 4 from planner_columns), (select string_agg(automations::text, ' ') from planner_columns));

-- ── правильное принимается
select t17_set('[{"id":"r1","on":"enter","enabled":true,"acts":[{"k":"timer","mode":"timer"},{"k":"day_add"}]},{"id":"r2","on":"leave","enabled":true,"acts":[{"k":"timer_stop"}]}]');
select t17('набор «В работе» сохранён: 2 правила, у первого 2 действия',
  (select jsonb_array_length(automations) = 2 and jsonb_array_length(automations->0->'acts') = 2 from planner_columns where name = 'В работе'));
select t17('все виды действий в правиле «попадает сюда» принимаются (12 видов в двух правилах, пустое правило тоже)',
  not refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"timer","mode":"pomodoro"},{"k":"day_del"},{"k":"due","days":365},{"k":"prio","v":"urgent"},{"k":"cat","v":"00000000-0000-0000-0000-0000000000aa"},{"k":"check","items":["Текст","Ссылки"]},{"k":"subs_done"},{"k":"top"}]},{"id":"b","on":"enter","enabled":false,"acts":[{"k":"timer_stop"},{"k":"day_add"},{"k":"due_clear"},{"k":"bottom"}]},{"id":"c","on":"leave","enabled":true,"acts":[]}]')$q$));

-- ── мусор не принимается
select t17('не массив, 11 правил, лишний ключ правила, «on» не enter/leave, нет enabled, enabled строкой, повтор id, id с пробелом',
  refused($q$select t17_set('{}')$q$)
  and refused($q$select t17_set((select jsonb_agg(jsonb_build_object('id','r'||g,'on','enter','enabled',true,'acts','[]'::jsonb))::text from generate_series(1,11) g))$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[],"x":1}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"create","enabled":true,"acts":[]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","acts":[]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":"true","acts":[]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[]},{"id":"a","on":"leave","enabled":true,"acts":[]}]')$q$)
  and refused($q$select t17_set('[{"id":"a b","on":"enter","enabled":true,"acts":[]}]')$q$));
select t17('11 действий, неизвестное действие, лишний ключ действия, одно действие дважды',
  refused($q$select t17_set((select '[{"id":"a","on":"enter","enabled":true,"acts":'||jsonb_agg(jsonb_build_object('k','day_add'))::text||'}]' from generate_series(1,11)))$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"delete_task"}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"day_add","v":1}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"day_add"},{"k":"day_add"}]}]')$q$));
select t17('таймер без вида и с чужим видом; срок 366 дней, строкой, дробью, минусом',
  refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"timer"}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"timer","mode":"stopwatch"}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"due","days":366}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"due","days":"1"}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"due","days":1.5}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"due","days":-1}]}]')$q$));
select t17('приоритет «neither», сфера не uuid, чек-лист пустой / из 21 пункта / с пунктом 201 символ / с пустым пунктом / из перевода строки и табуляции / с числом',
  refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"prio","v":"neither"}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"cat","v":"семья"}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":[]}]}]')$q$)
  and refused($q$select t17_set((select '[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":'||jsonb_agg('п'||g)::text||'}]}]' from generate_series(1,21) g))$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":["'||repeat('я',201)||'"]}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":["  "]}]}]')$q$)
  and refused($q$select t17_set(E'[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":["\\n\\t"]}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"enter","enabled":true,"acts":[{"k":"check","items":[1]}]}]')$q$));
select t17('«в начало / в конец колонки» в правиле «уходит отсюда» не принимается',
  refused($q$select t17_set('[{"id":"a","on":"leave","enabled":true,"acts":[{"k":"top"}]}]')$q$)
  and refused($q$select t17_set('[{"id":"a","on":"leave","enabled":true,"acts":[{"k":"bottom"}]}]')$q$));
select t17('пусто (null) не принимается — правил нет означает []', refused($q$update planner_columns set automations = null where name = 'В работе'$q$));
select t17('после отказов в базе осталось последнее правильное (3 правила)',
  (select jsonb_array_length(automations) = 3 from planner_columns where name = 'В работе'));

-- ── чужое: коллега и аноним
select pg_temp.as_('00000000-0000-0000-0000-00000000b0d2');
select planner_bootstrap('classic');
update planner_columns set automations = '[]'::jsonb where owner_id = '00000000-0000-0000-0000-00000000b0d1';
select t17('коллега чужих колонок не видит и правила в них не меняет',
  (select count(*) = 0 from planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0d1'));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0d3');
update planner_columns set automations = '[]'::jsonb where owner_id = '00000000-0000-0000-0000-00000000b0d1';
select t17('клиент кабинета колонок и правил не видит, записать не может',
  (select count(*) = 0 from planner_columns) and refused($q$insert into planner_columns (name, automations) values ('Моя', '[]')$q$));
/* уволенный: доска была, потом archived_at — Планёрка закрыта, и правила тоже */
select pg_temp.as_('00000000-0000-0000-0000-00000000b0d4'); select planner_bootstrap('classic');
reset role; update public.profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000b0d4';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0d4');
update planner_columns set automations = '[{"id":"x","on":"enter","enabled":true,"acts":[]}]'::jsonb;
select t17('уволенный своих колонок больше не видит и правила не меняет', (select count(*) = 0 from planner_columns));
reset role; select set_config('request.jwt.claim.sub', '', false);
select t17('у уволенного правила как были — пусто', (select bool_and(automations = '[]'::jsonb) from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0d4'));
select t17('правила b0d1 после попыток коллеги и клиента — на месте (3 правила)',
  (select jsonb_array_length(automations) = 3 from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0d1' and name = 'В работе'));
select t17('права на проверку формата: аноним — нет; вошедшие (роль authenticated) и сервер — да, её зовёт check при записи (клиентов от колонок отсекает RLS)',
  not has_function_privilege('anon','public.planner_auto_ok(jsonb)','execute') and has_function_privilege('authenticated','public.planner_auto_ok(jsonb)','execute')
  and has_function_privilege('service_role','public.planner_auto_ok(jsonb)','execute'));   -- серверные записи в колонки тоже проходят check
set role anon;
select t17('аноним колонки и их правила не видит и не меняет',
  refused($q$select automations from planner_columns$q$) and refused($q$update planner_columns set automations = '[]'$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
