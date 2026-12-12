-- Планёрка · Telegram: раздел «Застряли» в утренней сводке.
-- «Сейчас» — пятница 11.12.2026 09:05 по Ташкенту (04:05 UTC). Застряла — не сделана, колонка не «готово»,
-- у колонки задан stale_days и задача лежит в ней не меньше stale_days полных суток (с column_since) — как метка в кабинете.
-- Задачи, уже названные в сводке (просрочено, сегодня, «Мой день» на сегодня), в «Застряли» не повторяем.
-- Посчитано на бумаге. Пороги у e1: Входящие 7, В работе 3, Готово 1 (у «готово» не действует), Сегодня — нет.
--   e1 (включил сводку):
--     «Прайс»          Входящие с 01.12 10:00 → 9 сут 23 ч 05 мин → 9   ≥ 7  — застряла
--     «Звонок»         Входящие с 08.12 09:00 → 3 сут 0 ч 05 мин → 3    < 7
--     «Вчерашний план» В работе с 01.12 12:00 (в плане на 10.12) → 9   ≥ 3  — застряла
--     «Срок через неделю» В работе с 01.12 10:30, срок 18.12 → 9 сут 22 ч 35 мин → 9 — застряла (срок в будущем — не названа выше)
--     «Отчёт <b>»      В работе с 08.12 09:05 → ровно 3 сут → 3          ≥ 3  — застряла (граница)
--     «Письмо»         В работе с 08.12 09:06 → 2 сут 23 ч 59 мин → 2    < 3  (граница)
--     «Срок сегодня»   В работе с 01.12, срок 11.12 → в «Сегодня», не в «Застряли»
--     «Просрочка»      В работе с 01.12, срок 05.12 → в «Просрочено»
--     «В плане»        В работе с 01.12, «Мой день» 11.12 → в «Мой день»
--     «Без порога»     Сегодня с 01.12 → у колонки порога нет
--     «Готовое»        Готово с 01.12 → сделано
--     → stale: Прайс (Входящие, 9), Вчерашний план (В работе, 9), Срок через неделю (В работе, 9), Отчёт <b> (В работе, 3) —
--       дольше лежит выше, при равных днях — место в колонке (у всех 0), затем время создания; stale_n 4;
--       просрочено 1, сегодня 1, «Мой день» 1.
--   e2 не включал сводку (застрявшая есть) — без сводки.
--   e3 включил, кроме одной застрявшей ничего нет — сводка только с «Застряли» (раньше её не было бы).
--   e4 включил, задача во «Входящих» с 10.12 (< 7) — сводки нет.
--   e5 включил, 10 застрявших в колонке с названием в 40 знаков (предел базы): «Дело g» с 20.11 10:00 + g сут → 20 − g дней
--     (19…10) → в списке 8 — с «Дело 1» по «Дело 8», «Дело 9» и «Дело 10» отрезаны; числом 10; название целиком.

create or replace function public.t_tgst(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_tgst(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

insert into profiles (id, agency_id, role, permissions, is_director, archived_at, tg_user_id) values
  ('00000000-0000-0000-0000-00000000e7e1', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '9100001'),
  ('00000000-0000-0000-0000-00000000e7e2', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '9100002'),
  ('00000000-0000-0000-0000-00000000e7e3', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '9100003'),
  ('00000000-0000-0000-0000-00000000e7e4', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '9100004'),
  ('00000000-0000-0000-0000-00000000e7e5', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null, '9100005');
create temp table _me (uid uuid, n text);
insert into _me select ('00000000-0000-0000-0000-00000000e7' || x)::uuid, x from unnest(array['e1','e2','e3','e4','e5']) x;
grant select on _me to authenticated;

/* доски, пороги и задачи кладёт сам владелец, как в кабинете; сводку включает сам */
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e7e1'); select planner_bootstrap('classic'); select planner_tg_set(true);
update planner_columns set stale_days = 7 where kind = 'inbox';
update planner_columns set stale_days = 3 where name = 'В работе';
update planner_columns set stale_days = 1 where name = 'Готово';
insert into planner_tasks (column_id, title) select id, 'Прайс' from planner_columns where kind = 'inbox';
insert into planner_tasks (column_id, title) select id, 'Звонок' from planner_columns where kind = 'inbox';
insert into planner_tasks (column_id, title, my_day) select id, 'Вчерашний план', '2026-12-10' from planner_columns where name = 'В работе';
insert into planner_tasks (column_id, title, due_date) select id, 'Срок через неделю', '2026-12-18' from planner_columns where name = 'В работе';
insert into planner_tasks (column_id, title) select id, 'Отчёт <b>' from planner_columns where name = 'В работе';
insert into planner_tasks (column_id, title) select id, 'Письмо' from planner_columns where name = 'В работе';
insert into planner_tasks (column_id, title, due_date) select id, 'Срок сегодня', '2026-12-11' from planner_columns where name = 'В работе';
insert into planner_tasks (column_id, title, due_date) select id, 'Просрочка', '2026-12-05' from planner_columns where name = 'В работе';
insert into planner_tasks (column_id, title, my_day) select id, 'В плане', '2026-12-11' from planner_columns where name = 'В работе';
insert into planner_tasks (column_id, title) select id, 'Без порога' from planner_columns where name = 'Сегодня';
insert into planner_tasks (column_id, title) select id, 'Готовое' from planner_columns where name = 'Готово';

select pg_temp.as_('00000000-0000-0000-0000-00000000e7e2'); select planner_bootstrap('classic');
update planner_columns set stale_days = 1 where kind = 'inbox';
insert into planner_tasks (column_id, title) select id, 'Не включал' from planner_columns where kind = 'inbox';

select pg_temp.as_('00000000-0000-0000-0000-00000000e7e3'); select planner_bootstrap('classic'); select planner_tg_set(true);
update planner_columns set stale_days = 7 where kind = 'inbox';
insert into planner_tasks (column_id, title) select id, 'Застряла' from planner_columns where kind = 'inbox';

select pg_temp.as_('00000000-0000-0000-0000-00000000e7e4'); select planner_bootstrap('classic'); select planner_tg_set(true);
update planner_columns set stale_days = 7 where kind = 'inbox';
insert into planner_tasks (column_id, title) select id, 'Свежая' from planner_columns where kind = 'inbox';

select pg_temp.as_('00000000-0000-0000-0000-00000000e7e5'); select planner_bootstrap('classic'); select planner_tg_set(true);
update planner_columns set stale_days = 1, name = 'Очень длинное название колонки для теста' where name = 'В работе';
insert into planner_tasks (column_id, title) select c.id, 'Дело ' || g from planner_columns c, generate_series(1, 10) g where c.stale_days = 1;
reset role;

/* когда задача попала в колонку — ставит база; «прошлое» кладём в обход её правила */
set session_replication_role = replica;
update public.planner_tasks t set column_since = v.at::timestamptz from (values
  ('Прайс', '2026-12-01 10:00+05'), ('Звонок', '2026-12-08 09:00+05'), ('Вчерашний план', '2026-12-01 12:00+05'),
  ('Срок через неделю', '2026-12-01 10:30+05'), ('Отчёт <b>', '2026-12-08 09:05+05'), ('Письмо', '2026-12-08 09:06+05'), ('Срок сегодня', '2026-12-01 10:00+05'),
  ('Просрочка', '2026-12-01 10:00+05'), ('В плане', '2026-12-01 10:00+05'), ('Без порога', '2026-12-01 10:00+05'),
  ('Готовое', '2026-12-01 10:00+05'), ('Не включал', '2026-12-01 10:00+05'), ('Застряла', '2026-12-01 10:00+05'),
  ('Свежая', '2026-12-10 10:00+05')) v(title, at)
where t.title = v.title and t.owner_id in (select uid from _me);
update public.planner_tasks set column_since = '2026-11-20 10:00+05'::timestamptz + (substring(title from 6)::int * interval '1 day')
where title like 'Дело %' and owner_id = '00000000-0000-0000-0000-00000000e7e5';
set session_replication_role = origin;

create temp table _c (at text, j jsonb);
create or replace function pg_temp.run(at text, lim int default 50) returns int language sql as $$
  with x as (insert into _c select at, j from public.planner_tg_claim(at::timestamptz, lim) j
             where (j ->> 'profile_id')::uuid in (select uid from _me) returning 1)
  select count(*)::int from x $$;
create or replace function pg_temp.got(at_ text) returns text language sql as $$
  select coalesce(string_agg(x, ',' order by x), '∅')                 -- по подписи: порядок строк выдачи не задан
  from (select (select n from _me where uid = (j ->> 'profile_id')::uuid) || ':' || (j ->> 'kind') as x from _c where at = at_) q $$;
create or replace function pg_temp.d(who text) returns jsonb language sql as $$
  select j from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = (select uid::text from _me where n = who) $$;

select pg_temp.run('2026-12-11 09:05+05');
select t_tgst('09:05 — сводки у e1, e3 (только застрявшая), e5; не включавший e2 и e4 без застрявших — без сводки',
  pg_temp.got('2026-12-11 09:05+05') = 'e1:digest,e3:digest,e5:digest', pg_temp.got('2026-12-11 09:05+05'));
select t_tgst('e1 «Застряли»: Прайс, Вчерашний план, Срок через неделю (по 9), Отчёт <b> (3) — дольше лежит выше; всего 4',
  (pg_temp.d('e1') -> 'stale') = '[{"title":"Прайс","col":"Входящие","days":9},{"title":"Вчерашний план","col":"В работе","days":9},{"title":"Срок через неделю","col":"В работе","days":9},{"title":"Отчёт <b>","col":"В работе","days":3}]'::jsonb
  and (pg_temp.d('e1') ->> 'stale_n')::int = 4, (pg_temp.d('e1') -> 'stale')::text || ' n=' || (pg_temp.d('e1') ->> 'stale_n'));
select t_tgst('e1: границы — «Отчёт <b>» ровно 3 сут здесь, «Письмо» на минуту меньше — нет; «Звонок» 3 сут при пороге 7 — нет',
  (select count(*) = 1 from jsonb_array_elements(pg_temp.d('e1') -> 'stale') x where x ->> 'title' = 'Отчёт <b>')
  and not exists (select 1 from jsonb_array_elements(pg_temp.d('e1') -> 'stale') x where x ->> 'title' in ('Письмо', 'Звонок')));
select t_tgst('e1: названное выше (сегодня, просрочено, «Мой день») и колонка без порога, «готово» — не в «Застряли»; остальные разделы как были',
  not exists (select 1 from jsonb_array_elements(pg_temp.d('e1') -> 'stale') x where x ->> 'title' in ('Срок сегодня', 'Просрочка', 'В плане', 'Без порога', 'Готовое'))
  and (pg_temp.d('e1') ->> 'overdue_n')::int = 1 and (pg_temp.d('e1') ->> 'today_n')::int = 1 and (pg_temp.d('e1') ->> 'myday_n')::int = 1,
  pg_temp.d('e1')::text);
select t_tgst('e3: в сводке только «Застряли» — «Застряла» (Входящие, 9), остальные разделы пустые',
  (pg_temp.d('e3') -> 'stale') = '[{"title":"Застряла","col":"Входящие","days":9}]'::jsonb and (pg_temp.d('e3') ->> 'stale_n')::int = 1
  and (pg_temp.d('e3') ->> 'overdue_n')::int = 0 and (pg_temp.d('e3') ->> 'today_n')::int = 0 and (pg_temp.d('e3') ->> 'myday_n')::int = 0, pg_temp.d('e3')::text);
select t_tgst('e5: 10 застрявших — в списке 8, с «Дело 1» (19 дн.) по «Дело 8» (12 дн.), числом 10; название колонки в 40 знаков (предел) — целиком',
  jsonb_array_length(pg_temp.d('e5') -> 'stale') = 8 and (pg_temp.d('e5') ->> 'stale_n')::int = 10
  and (pg_temp.d('e5') -> 'stale' -> 0) = '{"title":"Дело 1","col":"Очень длинное название колонки для теста","days":19}'::jsonb
  and (pg_temp.d('e5') -> 'stale' -> 7 ->> 'title') = 'Дело 8' and (pg_temp.d('e5') -> 'stale' -> 7 ->> 'days')::int = 12 and (pg_temp.d('e5') -> 'stale' -> 0 ->> 'col') = 'Очень длинное название колонки для теста', pg_temp.d('e5')::text);
select t_tgst('09:05 ещё раз — ничего: сводка раз в день', pg_temp.run('2026-12-11 09:05+05') = 0);
select pg_temp.run('2026-12-11 12:00+05');
select t_tgst('12:00 — сводок нет: окно до 11:59', pg_temp.got('2026-12-11 12:00+05') = '∅', pg_temp.got('2026-12-11 12:00+05'));
/* e3 вычистил порог у колонки — назавтра сказать нечего */
update public.planner_columns set stale_days = null where owner_id = '00000000-0000-0000-0000-00000000e7e3';
select pg_temp.run('2026-12-12 09:05+05');
select t_tgst('12.12 09:05: у e3 порог сняли — сводки нет; у e1 и e5 — снова (новый день)',
  pg_temp.got('2026-12-12 09:05+05') = 'e1:digest,e5:digest', pg_temp.got('2026-12-12 09:05+05'));
select t_tgst('выдача сводок по-прежнему только служебная: сотрудник и аноним вызвать не могут',
  not has_function_privilege('authenticated', 'public.planner_tg_claim(timestamptz, int)', 'execute')
  and not has_function_privilege('anon', 'public.planner_tg_claim(timestamptz, int)', 'execute')
  and has_function_privilege('service_role', 'public.planner_tg_claim(timestamptz, int)', 'execute'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
