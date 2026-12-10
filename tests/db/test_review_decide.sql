-- Решение по утверждению задачи: принять или вернуть на доработку с комментарием —
-- из платформы (review_decide) и из Telegram (review_decide_tg). Кто вправе,
-- решает база. Данные свои; refused() и _results — из test_presentations.sql.

create or replace function public.t6(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t6(text, boolean, text) to authenticated, anon, service_role;
grant execute on function public.refused(text) to anon, service_role;
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;   -- как в боевой базе: бот (service_role) читает всё
truncate public._results;

-- Агентство R9. Владелец, исполнитель, утверждающий (без права правки проектов),
-- PM, посторонний сотрудник без прав, архивный, клиент. Telegram — у утверждающего и архивного.
insert into agencies values ('a9000000-0000-0000-0000-0000000000a9', 'R9');
insert into profiles (id, agency_id, role, is_director, permissions, full_name, is_pm, archived_at, tg_user_id) values
  ('00000000-0000-0000-0000-000000000091', 'a9000000-0000-0000-0000-0000000000a9', 'agency_owner', false, '{}', 'Владелец', false, null, null),
  ('00000000-0000-0000-0000-000000000092', 'a9000000-0000-0000-0000-0000000000a9', 'member', false, '{}', 'Исполнитель', false, null, '7002'),
  ('00000000-0000-0000-0000-000000000093', 'a9000000-0000-0000-0000-0000000000a9', 'member', false, '{}', 'Утверждающий', false, null, '7001'),
  ('00000000-0000-0000-0000-000000000094', 'a9000000-0000-0000-0000-0000000000a9', 'member', false, '{}', 'PM', true, null, null),
  ('00000000-0000-0000-0000-000000000095', 'a9000000-0000-0000-0000-0000000000a9', 'member', false, '{}', 'Посторонний', false, null, '7005'),
  ('00000000-0000-0000-0000-000000000096', 'a9000000-0000-0000-0000-0000000000a9', 'member', false, '{}', 'Ушедший', false, now(), '7006'),
  ('00000000-0000-0000-0000-000000000097', 'a9000000-0000-0000-0000-0000000000a9', 'client', false, '{}', 'Клиент', false, null, '7007');
insert into projects (id, agency_id, client_id, name, cl_hidden) values
  ('9a000000-0000-0000-0000-00000000009a', 'a9000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-000000000097', 'P9', '[]');
insert into project_stages (id, project_id, name) values ('9b000000-0000-0000-0000-00000000009b', '9a000000-0000-0000-0000-00000000009a', 'ПРОДАКШН');
insert into project_tasks (id, project_id, stage_id, title, status, assignee_id, review_by, review_kind, review_started, review_spent) values
  ('9c000000-0000-0000-0000-000000000001', '9a000000-0000-0000-0000-00000000009a', '9b000000-0000-0000-0000-00000000009b', 'Обложки', 'review',
   '00000000-0000-0000-0000-000000000092', '00000000-0000-0000-0000-000000000093', 'pm', now() - interval '10 minutes', 100),
  ('9c000000-0000-0000-0000-000000000002', '9a000000-0000-0000-0000-00000000009a', null, 'Сценарий у клиента', 'review',
   '00000000-0000-0000-0000-000000000092', null, 'client', now(), 0),
  ('9c000000-0000-0000-0000-000000000003', '9a000000-0000-0000-0000-00000000009a', null, 'Рилс', 'review',
   '00000000-0000-0000-0000-000000000092', '00000000-0000-0000-0000-000000000096', 'pm', now(), 0);

-- ═══ Кто не может решать ═══
set role anon; select set_config('request.jwt.claim.sub', '', false);
select t6('без входа решить нельзя', refused($q$select review_decide('9c000000-0000-0000-0000-000000000001', 'approve')$q$));
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000095', false);
select t6('посторонний сотрудник без прав — отказ, задача на месте', (select review_decide('9c000000-0000-0000-0000-000000000001', 'changes', 'x')->>'reason') = 'forbidden'
  and (select status from project_tasks where id = '9c000000-0000-0000-0000-000000000001') = 'review');
select t6('из браузера нельзя вызвать решение «за другого» через Telegram', refused($q$select review_decide_tg('9c000000-0000-0000-0000-000000000001', '7001', 'approve')$q$));
select t6('и внутреннюю функцию с любым автором', refused($q$select _review_decide('9c000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000093', 'approve', null, 'x')$q$));
select t6('журнал событий напрямую не пишется — только триггерами', refused($q$select pev_log('9a000000-0000-0000-0000-00000000009a', 'task', null, 'verdict', 'подлог', '{}'::jsonb, null)$q$));
select t6('ожидание комментария в боте из браузера не читается', refused($q$select count(*) from tg_review_wait$q$));
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000097', false);
select t6('клиент решать не может', (select review_decide('9c000000-0000-0000-0000-000000000001', 'approve')->>'reason') = 'no_actor');
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', false);
select t6('владелец чужого агентства — отказ', (select review_decide('9c000000-0000-0000-0000-000000000001', 'approve')->>'reason') = 'forbidden');
reset role;

-- ═══ Утверждающий возвращает на доработку из платформы ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000093', false);
select t6('непонятный вердикт не принимается', (select review_decide('9c000000-0000-0000-0000-000000000001', 'maybe')->>'reason') = 'bad_verdict');
select t6('назначенный утверждающий возвращает на доработку, хоть и без права правки проектов',
  (select review_decide('9c000000-0000-0000-0000-000000000001', 'changes', '  поправьте шрифт  ')) @> '{"ok":true,"status":"active","verdict":"changes","comment":"поправьте шрифт"}');
reset role;
select t6('задача в работе, рабочий таймер пошёл, утверждение снято',
  (select status = 'active' and timer_started is not null and review_started is null and review_by is null and review_kind is null
     from project_tasks where id = '9c000000-0000-0000-0000-000000000001'));
select t6('время на утверждении накоплено: было 100 с, плюс ~10 мин',
  (select review_spent between 690 and 760 from project_tasks where id = '9c000000-0000-0000-0000-000000000001'),
  (select review_spent::text from project_tasks where id = '9c000000-0000-0000-0000-000000000001'));
select t6('в истории — кто вернул', (select changed_by from task_history where task_id = '9c000000-0000-0000-0000-000000000001' and new_status = 'active'
  order by created_at desc limit 1) = '00000000-0000-0000-0000-000000000093');
select t6('комментарий лёг в журнал проекта — без пробелов по краям',
  (select details->>'comment' = 'поправьте шрифт' and details->>'to' = 'changes' and details->>'source' = 'platform' and actor_id = '00000000-0000-0000-0000-000000000093'
     from project_events where entity_id = '9c000000-0000-0000-0000-000000000001' and action = 'verdict' order by id desc limit 1));
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000093', false);
select t6('повторное решение по уже решённой — «не на утверждении» и где она сейчас',
  (select review_decide('9c000000-0000-0000-0000-000000000001', 'approve')) @> '{"ok":false,"reason":"not_in_review","status":"active"}');
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000091', false);
select t6('задачу, которую ждёт клиент, командой не решают', (select review_decide('9c000000-0000-0000-0000-000000000002', 'approve')->>'reason') = 'client_review');
reset role;

-- ═══ Из Telegram ═══
update project_tasks set status = 'review', review_by = '00000000-0000-0000-0000-000000000093', review_kind = 'pm', review_started = now(), timer_started = null
 where id = '9c000000-0000-0000-0000-000000000001';
set role service_role;
select t6('нажал незнакомый Telegram — отказ', (select review_decide_tg('9c000000-0000-0000-0000-000000000001', '9999', 'approve')->>'reason') = 'no_actor');
select t6('ушедший сотрудник — отказ, даже если он утверждающий', (select review_decide_tg('9c000000-0000-0000-0000-000000000003', '7006', 'approve')->>'reason') = 'no_actor');
select t6('посторонний по Telegram — отказ, задача на месте', (select review_decide_tg('9c000000-0000-0000-0000-000000000001', '7005', 'approve')->>'reason') = 'forbidden'
  and (select status from project_tasks where id = '9c000000-0000-0000-0000-000000000001') = 'review');
select t6('утверждающий утверждает кнопкой в боте', (select review_decide_tg('9c000000-0000-0000-0000-000000000001', '7001', 'approve')) @> '{"ok":true,"status":"done","verdict":"approve","assignee_id":"00000000-0000-0000-0000-000000000092","stage_name":"ПРОДАКШН","actor_name":"Утверждающий"}');
reset role;
select t6('задача готова, дата завершения стоит, таймеры остановлены',
  (select status = 'done' and completed_at is not null and timer_started is null and review_started is null from project_tasks where id = '9c000000-0000-0000-0000-000000000001'));
select t6('в истории — утверждающий, а не «система»', (select changed_by from task_history where task_id = '9c000000-0000-0000-0000-000000000001' and new_status = 'done'
  order by created_at desc limit 1) = '00000000-0000-0000-0000-000000000093');
select t6('событие помечено как решение из Telegram', (select details->>'source' from project_events where entity_id = '9c000000-0000-0000-0000-000000000001' and action = 'verdict' order by id desc limit 1) = 'telegram');
-- PM и владелец тоже вправе (как в платформе); длинный комментарий обрезается.
update project_tasks set status = 'review', review_by = '00000000-0000-0000-0000-000000000093', review_kind = 'pm', review_started = now() where id = '9c000000-0000-0000-0000-000000000001';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000094', false);
select t6('PM проекта вправе вернуть на доработку', (select review_decide('9c000000-0000-0000-0000-000000000001', 'changes', repeat('я', 2500))->>'ok') = 'true');
reset role;
select t6('комментарий не длиннее 2000 знаков', (select length(details->>'comment') from project_events where entity_id = '9c000000-0000-0000-0000-000000000001' and action = 'verdict' order by id desc limit 1) = 2000);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
