-- Планёрка · Telegram: кому и что уходит утренней сводкой и «скоро срок».
-- «Сейчас» задаём явно; часы — Ташкент (UTC+5). Сегодня — пятница 11.12.2026.
-- Сводка — только тем, кто сам включил её на свой нынешний Telegram (по умолчанию выключена).
-- Посчитано на бумаге:
--   c1 (включил): просрочено «Счёт» 09.12 и «Отчёт <b>» 10.12 10:00; сегодня «Звонок» 10:30
--      и «Купить» без времени (оно же в «Мой день»); «Мой день» без срока — «Спорт»;
--      сделанная просрочка, задача на 20.12 и вчерашний план — не в сводке.
--      → просрочено 2, сегодня 2 (Звонок, Купить), «Мой день» 1 (Спорт).
--   c2 не включал, c3 уволен, c4 без Telegram, c5 клиент, c6 — только сделанное,
--   c10 привязан к группе (-100…): никому.
--   c7: 12 просрочек → в списке 8, числом 12.   c8: «Встреча» сегодня 15:00.
--   07:00 — ничего (сводка с 09:00, до «Звонка» 3,5 ч).
--   09:05 — сводки c1, c7, c8. «Звонок» (через 1 ч 25 мин) назван в сводке c1 —
--           отдельно в этот час не шлём.   09:05 ещё раз — ничего.
--   10:05 — «скоро» по «Звонку» (через 25 мин).   12:00 — сводок нет (окно до 11:59).
--   13:05 — «скоро» по «Встрече» (через 1 ч 55 мин); 13:30 — уже нет. Перенесли на 16:00 → в 14:05 снова.
--   23:05 — «скоро» по «Ночному эфиру» c8 на 12.12 00:30 (через 1 ч 25 мин, уже завтра).
--   12.12 09:05 (04:05 UTC) — новая сводка c1: новый день.
--   14.12 — четыре сводки; пачками по 3 — три, одна, пусто.

create or replace function public.t17(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t17(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

insert into profiles (id, agency_id, role, permissions, is_director, archived_at, tg_user_id, tg_username) values
  ('00000000-0000-0000-0000-00000000f0c1', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '5550111', 'dtr'),
  ('00000000-0000-0000-0000-00000000f0c2', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '222', null),
  ('00000000-0000-0000-0000-00000000f0c3', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '333', null),
  ('00000000-0000-0000-0000-00000000f0c4', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, null, null),
  ('00000000-0000-0000-0000-00000000f0c5', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '555', null),
  ('00000000-0000-0000-0000-00000000f0c6', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '666', null),
  ('00000000-0000-0000-0000-00000000f0c7', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '777', null),
  ('00000000-0000-0000-0000-00000000f0c8', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '888', null),
  ('00000000-0000-0000-0000-00000000f0c9', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, null, null),
  ('00000000-0000-0000-0000-00000000f0ca', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '-1001234567890', null);

create temp table _me (uid uuid, n text);
insert into _me select ('00000000-0000-0000-0000-00000000f0' || x)::uuid, case x when 'ca' then 'c10' else x end
  from unnest(array['c1','c2','c3','c4','c5','c6','c7','c8','c9','ca']) x;
grant select on _me to authenticated;

update profiles set tg_linked_at = '2026-12-01 09:00+00' where id = '00000000-0000-0000-0000-00000000f0c1';
-- у каждого своя доска; задачи кладёт сам владелец, как в кабинете; сводку включает сам
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c1'); select planner_bootstrap('classic');
select t17('сводка по умолчанию выключена: привязан, но не включал; куда — последние цифры чата и дата привязки, без @имени из профиля',
  (planner_tg_state() - 'linked_at') = '{"linked": true, "on": false, "tail": "111", "reason": null}'::jsonb
  and (planner_tg_state() ->> 'linked_at')::timestamptz = '2026-12-01 09:00+00', planner_tg_state()::text);
select t17('включил — сводка включена', planner_tg_set(true) ->> 'on' = 'true');
insert into planner_tasks (column_id, title, due_date) select id, 'Счёт', '2026-12-09' from planner_columns where kind = 'inbox';
insert into planner_tasks (column_id, title, due_date, due_time) select id, 'Отчёт <b>', '2026-12-10', '10:00' from planner_columns where kind = 'inbox';
insert into planner_tasks (column_id, title, due_date, due_time) select id, 'Звонок', '2026-12-11', '10:30' from planner_columns where kind = 'inbox';
insert into planner_tasks (column_id, title, due_date, my_day) select id, 'Купить', '2026-12-11', '2026-12-11' from planner_columns where kind = 'inbox';
insert into planner_tasks (column_id, title, my_day) select id, 'Спорт', '2026-12-11' from planner_columns where kind = 'inbox';
insert into planner_tasks (column_id, title, due_date) select id, 'Сделано давно', '2026-12-01' from planner_columns where name = 'Готово';
insert into planner_tasks (column_id, title, due_date) select id, 'Потом', '2026-12-20' from planner_columns where kind = 'inbox';
insert into planner_tasks (column_id, title, my_day) select id, 'Вчерашний план', '2026-12-10' from planner_columns where kind = 'inbox';
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c2'); select planner_bootstrap('classic');
insert into planner_tasks (column_id, title, due_date) select id, 'Тайна c2', '2026-12-01' from planner_columns where kind = 'inbox';
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c3'); select planner_bootstrap('classic'); select planner_tg_set(true);
insert into planner_tasks (column_id, title, due_date) select id, 'Тайна c3', '2026-12-01' from planner_columns where kind = 'inbox';
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c4'); select planner_bootstrap('classic');
select t17('без привязки Telegram включить нельзя', refused($q$select planner_tg_set(true)$q$));
insert into planner_tasks (column_id, title, due_date) select id, 'Тайна c4', '2026-12-01' from planner_columns where kind = 'inbox';
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c5'); select planner_bootstrap('classic'); select planner_tg_set(true);
insert into planner_tasks (column_id, title, due_date, due_time) select id, 'Тайна c5', '2026-12-11', '10:30' from planner_columns where kind = 'inbox';
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c6'); select planner_bootstrap('classic'); select planner_tg_set(true);
insert into planner_tasks (column_id, title, due_date) select id, 'Готовое c6', '2026-12-01' from planner_columns where name = 'Готово';
insert into planner_tasks (column_id, title) select id, 'Без срока c6' from planner_columns where kind = 'inbox';
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c7'); select planner_bootstrap('classic'); select planner_tg_set(true);
insert into planner_tasks (column_id, title, due_date) select c.id, 'Долг ' || g, date '2026-11-20' + g from planner_columns c, generate_series(1, 12) g where c.kind = 'inbox';
insert into planner_tasks (column_id, title) select id, repeat('Я', 200) from planner_columns where kind = 'inbox';
update planner_tasks set due_date = '2026-12-11' where title = repeat('Я', 200);
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c8'); select planner_bootstrap('classic'); select planner_tg_set(true);
insert into planner_tasks (column_id, title, due_date, due_time) select id, 'Встреча', '2026-12-11', '15:00' from planner_columns where kind = 'inbox';
insert into planner_tasks (column_id, title, due_date, due_time) select id, 'Ночной эфир', '2026-12-12', '00:30' from planner_columns where kind = 'inbox';
select pg_temp.as_('00000000-0000-0000-0000-00000000f0ca'); select planner_bootstrap('classic'); select planner_tg_set(true);
insert into planner_tasks (column_id, title, due_date) select id, 'Тайна группы', '2026-12-01' from planner_columns where kind = 'inbox';
reset role;
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000f0c3';
update profiles set role = 'client' where id = '00000000-0000-0000-0000-00000000f0c5';

-- что отдала база в каждый момент; только наши профили
create or replace function pg_temp.tid(t text) returns uuid language sql as
  $$ select id from public.planner_tasks where title = t and owner_id in (select uid from _me) $$;
create temp table _c (at text, j jsonb);
create or replace function pg_temp.run(at text, lim int default 50) returns int language sql as $$
  with x as (insert into _c select at, j from public.planner_tg_claim(at::timestamptz, lim) j
             where (j ->> 'profile_id')::uuid in (select uid from _me) returning 1)
  select count(*)::int from x $$;
create or replace function pg_temp.got(at_ text) returns text language sql as $$
  select coalesce(string_agg((select n from _me where uid = (j ->> 'profile_id')::uuid) || ':' || (j ->> 'kind'), ',' order by 1), '∅')
  from _c where at = at_ $$;

select pg_temp.run('2026-12-11 07:00+05');
select t17('07:00 — рано: ни сводок, ни «скоро»', pg_temp.got('2026-12-11 07:00+05') = '∅', pg_temp.got('2026-12-11 07:00+05'));

select pg_temp.run('2026-12-11 09:05+05');
select t17('09:05 — сводки ровно у c1, c7, c8: не включавший, уволенный, без Telegram, клиент, привязанный к группе и тот, у кого всё сделано, — без сводки; «Звонок» назван в сводке c1 — отдельного «скоро» нет',
  pg_temp.got('2026-12-11 09:05+05') = 'c1:digest,c7:digest,c8:digest', pg_temp.got('2026-12-11 09:05+05'));
create temp table _d1 as select j from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-00000000f0c1';
select t17('сводка c1: просрочено — «Счёт» 09.12, «Отчёт <b>» 10.12 10:00 (по сроку), всего 2',
  (select (j -> 'overdue') = '[{"title":"Счёт","due":"2026-12-09","time":null},{"title":"Отчёт <b>","due":"2026-12-10","time":"10:00"}]'::jsonb
     and (j ->> 'overdue_n')::int = 2 from _d1), (select (j -> 'overdue')::text from _d1));
select t17('сводка c1: сегодня — «Звонок» 10:30, затем «Купить» без времени, всего 2',
  (select (select array_agg(e ->> 'title') from jsonb_array_elements(j -> 'today') e) = array['Звонок','Купить']
     and (j -> 'today' -> 0 ->> 'time') = '10:30' and (j ->> 'today_n')::int = 2 from _d1), (select (j -> 'today')::text from _d1));
select t17('сводка c1: «Мой день» — только «Спорт»: «Купить» уже в «сегодня», вчерашний план — не сегодня',
  (select (select array_agg(e ->> 'title') from jsonb_array_elements(j -> 'myday') e) = array['Спорт'] and (j ->> 'myday_n')::int = 1 from _d1),
  (select (j -> 'myday')::text from _d1));
select t17('сводка c1: чат 5550111, день 11.12, отметка — planner_digest/morning/2026-12-11',
  (select j ->> 'chat_id' = '5550111' and j ->> 'day' = '2026-12-11'
     and j -> 'claim' = '{"entity_type":"planner_digest","entity_id":"00000000-0000-0000-0000-00000000f0c1","milestone":"morning","due_key":"2026-12-11"}'::jsonb from _d1));
select t17('в сводку не попало ни сделанное, ни будущее, ни чужое',
  (select not (j::text ~ 'Сделано давно|Потом|Тайна|Готовое|Вчерашний') from _d1));
select t17('сводка c7: 12 просрочек — в списке 8 самых старых, числом 12; название длиной 200 обрезано до 80',
  (select jsonb_array_length(j -> 'overdue') = 8 and (j ->> 'overdue_n')::int = 12 and j -> 'overdue' -> 0 ->> 'title' = 'Долг 1'
     and length(j -> 'today' -> 0 ->> 'title') = 80
   from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-00000000f0c7'));
select t17('«Звонок» в этот час не отмечен: его «скоро» придёт следующим часом',
  not exists (select 1 from deadline_reminders where entity_id = pg_temp.tid('Звонок')));
select t17('у клиента «скоро» не отмечен и не отправлен: задача c5 в 10:30 — мимо',
  not exists (select 1 from deadline_reminders where entity_id = pg_temp.tid('Тайна c5')));

select pg_temp.run('2026-12-11 10:05+05');
select t17('10:05 — «скоро» по «Звонку» c1 (через 25 мин); сводки второй раз нет',
  pg_temp.got('2026-12-11 10:05+05') = 'c1:soon'
  and (select j -> 'task' = '{"title":"Звонок","due":"2026-12-11","time":"10:30","tomorrow":false}'::jsonb from _c where at = '2026-12-11 10:05+05'),
  (select string_agg(j::text, ' ') from _c where at = '2026-12-11 10:05+05'));

-- не дошло (временный сбой) — tg-planner снимает отметку, и следующий час пробует снова
delete from deadline_reminders where entity_type = 'planner_digest' and entity_id = '00000000-0000-0000-0000-00000000f0c8' and due_key = '2026-12-11';
select pg_temp.run('2026-12-11 10:35+05');
select t17('отметку сняли (временный сбой) — в следующий запуск сводка c8 уходит снова, остальным — нет',
  pg_temp.got('2026-12-11 10:35+05') = 'c8:digest', pg_temp.got('2026-12-11 10:35+05'));

set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000f0c2'); select planner_tg_set(true); reset role;
select pg_temp.run('2026-12-11 12:00+05');
select t17('12:00 — окно сводки закрыто: включивший её c2 сегодня уже не получит', pg_temp.got('2026-12-11 12:00+05') = '∅', pg_temp.got('2026-12-11 12:00+05'));
select pg_temp.run('2026-12-11 11:59+05');
select t17('11:59 — ещё успевает: сводка c2', pg_temp.got('2026-12-11 11:59+05') = 'c2:digest', pg_temp.got('2026-12-11 11:59+05'));

select pg_temp.run('2026-12-11 12:30+05');
select t17('12:30 — до «Встречи» 2 ч 30 мин: рано', pg_temp.got('2026-12-11 12:30+05') = '∅', pg_temp.got('2026-12-11 12:30+05'));
select pg_temp.run('2026-12-11 13:05+05');
select t17('13:05 — «скоро» по «Встрече» c8: срок сегодня 15:00',
  (select count(*) = 1 and bool_and(j ->> 'kind' = 'soon' and j -> 'task' ->> 'title' = 'Встреча' and j -> 'task' ->> 'time' = '15:00'
     and j -> 'claim' ->> 'due_key' = '2026-12-11T15:00') from _c where at = '2026-12-11 13:05+05'), pg_temp.got('2026-12-11 13:05+05'));
select pg_temp.run('2026-12-11 13:30+05');
select t17('13:30 — второй раз не шлём', pg_temp.got('2026-12-11 13:30+05') = '∅', pg_temp.got('2026-12-11 13:30+05'));
update planner_tasks set due_time = '16:00' where id = pg_temp.tid('Встреча');
select pg_temp.run('2026-12-11 14:05+05');
select t17('срок перенесли на 16:00 — в 14:05 новое «скоро»', pg_temp.got('2026-12-11 14:05+05') = 'c8:soon', pg_temp.got('2026-12-11 14:05+05'));
select pg_temp.run('2026-12-11 16:05+05');
select t17('срок прошёл — «скоро» не шлём', pg_temp.got('2026-12-11 16:05+05') = '∅', pg_temp.got('2026-12-11 16:05+05'));
select pg_temp.run('2026-12-11 23:05+05');
select t17('23:05 — «скоро» через полночь: «Ночной эфир» c8 12.12 в 00:30, помечен «завтра»',
  (select count(*) = 1 and bool_and(j -> 'task' = '{"title":"Ночной эфир","due":"2026-12-12","time":"00:30","tomorrow":true}'::jsonb
     and j -> 'claim' ->> 'due_key' = '2026-12-12T00:30') from _c where at = '2026-12-11 23:05+05'), pg_temp.got('2026-12-11 23:05+05'));

select pg_temp.run('2026-12-12 04:05Z');
select t17('12.12 в 04:05 по UTC это 09:05 в Ташкенте — новая сводка c1',
  pg_temp.got('2026-12-12 04:05Z') ~ 'c1:digest' and (select bool_and(j ->> 'day' = '2026-12-12') from _c where at = '2026-12-12 04:05Z'),
  pg_temp.got('2026-12-12 04:05Z'));
select t17('пустое «сейчас» — пусто, без ошибки', (select count(*) = 0 from public.planner_tg_claim(null)));

-- перепривязка и общий Telegram гасят сводку
update profiles set tg_user_id = '999' where id = '00000000-0000-0000-0000-00000000f0c8';
update profiles set tg_user_id = '777' where id = '00000000-0000-0000-0000-00000000f0c9';
select pg_temp.run('2026-12-13 09:05+05');
select t17('13.12: профиль c8 перепривязали к другому Telegram — сводки нет; Telegram c7 привязан ещё и к c9 — у c7 тоже нет; c1 и c2 — есть',
  pg_temp.got('2026-12-13 09:05+05') = 'c1:digest,c2:digest', pg_temp.got('2026-12-13 09:05+05'));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000f0c8');
select t17('…и сам c8 видит: выключена, потому что Telegram перепривязали; включил на новый — включена',
  (planner_tg_state() ->> 'on') = 'false' and (planner_tg_state() ->> 'reason') = 'relinked' and (planner_tg_set(true) ->> 'on') = 'true');
select t17('…после включения причины нет', (planner_tg_state() ->> 'reason') is null and (planner_tg_state() ->> 'on') = 'true', planner_tg_state()::text);
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c7');
select t17('c7 видит причину: этот Telegram привязан ещё к одному профилю', (planner_tg_state() ->> 'reason') = 'shared', planner_tg_state()::text);
select pg_temp.as_('00000000-0000-0000-0000-00000000f0ca');
select t17('у привязанного к группе — «не личный чат»', (planner_tg_state() ->> 'reason') = 'not_private' and (planner_tg_state() ->> 'on') = 'false');
reset role;
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000f0c9';
select t17('14.12 по 3 за раз: три сводки, потом четвёртая, потом пусто',
  (select pg_temp.run('2026-12-14 09:05+05', 3)) = 3, pg_temp.got('2026-12-14 09:05+05'));
select t17('…вторая пачка — одна', (select pg_temp.run('2026-12-14 09:05+05', 3)) = 1);
select t17('…третья — пусто', (select pg_temp.run('2026-12-14 09:05+05', 3)) = 0);
select t17('14.12: c9 уволен — Telegram у c7 снова только свой, сводка вернулась; c8 включил заново — тоже',
  pg_temp.got('2026-12-14 09:05+05') = 'c1:digest,c2:digest,c7:digest,c8:digest', pg_temp.got('2026-12-14 09:05+05'));

-- кто может звать
select t17('сводки и проверки получателя из кабинета закрыты: claim, ok, item — только служебный доступ',
  not has_function_privilege('authenticated', 'public.planner_tg_claim(timestamptz, int)', 'execute')
  and not has_function_privilege('anon', 'public.planner_tg_claim(timestamptz, int)', 'execute')
  and has_function_privilege('service_role', 'public.planner_tg_claim(timestamptz, int)', 'execute')
  and not has_function_privilege('authenticated', 'public.planner_tg_ok(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.planner_tg_ok(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.planner_tg_item(text, date, text)', 'execute'));
select t17('выключатель и состояние — только после входа',
  has_function_privilege('authenticated', 'public.planner_tg_set(boolean)', 'execute') and not has_function_privilege('anon', 'public.planner_tg_set(boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.planner_tg_state()', 'execute') and not has_function_privilege('anon', 'public.planner_tg_state()', 'execute'));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000f0c1');
select t17('…и вызов claim от сотрудника отклоняется', refused($q$select public.planner_tg_claim('2026-12-15 09:05+05')$q$));
select t17('отметки об отправке из кабинета не прочесть и не стереть',
  refused($q$select count(*) from deadline_reminders$q$) and refused($q$delete from deadline_reminders$q$));
select t17('согласия из кабинета не прочесть и не записать: включить сводку коллеге нельзя',
  refused($q$select count(*) from planner_tg_optin$q$)
  and refused($q$insert into planner_tg_optin (owner_id, tg_user_id) values ('00000000-0000-0000-0000-00000000f0c6', '111')$q$));

-- выключатель: только своё согласие
select t17('c1 выключил — состояние «выключено», без причины', (planner_tg_set(false) - 'linked_at') = '{"linked": true, "on": false, "tail": "111", "reason": null}'::jsonb);
reset role;
select pg_temp.run('2026-12-15 09:05+05');
select t17('выключившему c1 сводка 15.12 не приходит, остальным — как прежде',
  pg_temp.got('2026-12-15 09:05+05') = 'c2:digest,c7:digest,c8:digest', pg_temp.got('2026-12-15 09:05+05'));
select t17('выключатель c1 не тронул согласия других', (select count(*) = 7 from planner_tg_optin where owner_id in (select uid from _me)),
  (select count(*)::text from planner_tg_optin where owner_id in (select uid from _me)));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000f0c5');
select t17('клиенту выключатель недоступен, состояние — пусто', refused($q$select planner_tg_set(false)$q$) and planner_tg_state() is null);
select pg_temp.as_('00000000-0000-0000-0000-00000000f0c1');
select t17('пустое значение не принимается', refused($q$select planner_tg_set(null)$q$));
reset role; set role anon;
select t17('без входа — нельзя', refused($q$select planner_tg_set(false)$q$) and refused($q$select planner_tg_state()$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
