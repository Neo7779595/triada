-- Планёрка · Telegram: раздел «Застряли» в утренней сводке — по доске агентства (миграция 20261214180000_planner_ops_tg).
-- «Сейчас» — пятница 11.12.2026 09:05 по Ташкенту. Застряла — открытая задача, где человек ответственный, лежит в колонке
-- доски агентства не меньше её порога (planner_board_columns.stale_days) полных суток; в колонке — с последнего переноса
-- в неё, иначе с создания. Колонка «готово» и колонка без порога не считаются.
-- Агентство B6 (DTR SYSTEM). Пороги: Inbox 7, На проверке 2, Готово 1, В работе — нет; колонка «Сегодня» переименована
-- в «Очень длинное название колонки для теста» (40 знаков — предел базы) с порогом 1.
-- Посчитано на бумаге:
--   s3 (включил): «Застряла» — Inbox с 01.12 10:00 → 9 сут 23 ч 05 мин → 9 ≥ 7; больше ничего → сводка только с «Застряли».
--   s4 (включил): «Свежая» — Inbox с 10.12 10:00 → 0 → сводки нет.
--   s5 (включил): «Дело g» в длинной колонке с (20.11 10:00 + g сут) → 20 − g дней (19…10) → в списке 8, «Дело 1» (19) …
--       «Дело 8» (12), числом 10; название колонки целиком.
--   s6 (включил): «Вдвоём» (ответственный s2, s6 — в соисполнителях) Inbox с 01.12 → 9; «Проверка» — На проверке с 05.12 10:00
--       → 5 сут 23 ч → 5 ≥ 2; «Готовое» (Готово) и «Работа» (В работе, без порога) — нет → «Вдвоём» 9, «Проверка» 5; всего 2.
--       Колонку «На проверке» завели 05.12 в 10:00 (остальные — 01.11): «Давняя проверка», созданная 01.10, лежит в ней
--       не дольше колонки — 5 дн., а не 71 → у s6: «Вдвоём» 9, затем по названию «Давняя проверка» 5, «Проверка» 5; всего 3.
--   s7 (включил): в Inbox с 01.12 — «Сегодня и застряла» (срок сегодня) → в «сегодня»; «В плане и застряла» (план на 11.12)
--       → в «Мой день»; «Срок через неделю» (18.12) → в «Застряли», 9 дн. Названное выше в «Застряли» не повторяем.
--   s2 не включал (застрявшая есть) — без сводки.
--   12.12: у Inbox сняли порог — у s3 сводки нет, у s6 — «Давняя проверка» и «Проверка» (по 6), у s5 — снова,
--       у s7 — «Сегодня и застряла» уже просрочена.

create or replace function public.t_tgst(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_tgst(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000b6', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_director, archived_at, tg_user_id, full_name) values
  ('00000000-0000-0000-0000-0000000b6e02', 'a1000000-0000-0000-0000-0000000000b6', 'member', '{}', false, null, '9200002', 'Мираншах'),
  ('00000000-0000-0000-0000-0000000b6e03', 'a1000000-0000-0000-0000-0000000000b6', 'member', '{}', false, null, '9200003', 'Худойберди'),
  ('00000000-0000-0000-0000-0000000b6e04', 'a1000000-0000-0000-0000-0000000000b6', 'member', '{}', false, null, '9200004', 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000b6e05', 'a1000000-0000-0000-0000-0000000000b6', 'member', '{}', false, null, '9200005', 'Мираншах'),
  ('00000000-0000-0000-0000-0000000b6e06', 'a1000000-0000-0000-0000-0000000000b6', 'member', '{}', false, null, '9200006', 'Худойберди'),
  ('00000000-0000-0000-0000-0000000b6e07', 'a1000000-0000-0000-0000-0000000000b6', 'member', '{}', false, null, '9200007', 'Нур-Ислам');
create temp table _me (uid uuid, n text);
insert into _me select ('00000000-0000-0000-0000-0000000b6e0' || x)::uuid, 's' || x from unnest(array['2','3','4','5','6','7']) x;
grant select on _me to authenticated;

select public._planner_board_seed('a1000000-0000-0000-0000-0000000000b6');
update planner_board_columns set stale_days = case name when 'Inbox' then 7 when 'На проверке' then 2 when 'Готово' then 1 when 'Сегодня' then 1 end,
       name = case name when 'Сегодня' then 'Очень длинное название колонки для теста' else name end,
       created_at = case name when 'На проверке' then '2026-12-05 10:00+05'::timestamptz else '2026-11-01 00:00+05' end
 where agency_id = 'a1000000-0000-0000-0000-0000000000b6';
create or replace function pg_temp.col(n text) returns uuid language sql as
  $$ select id from public.planner_board_columns where agency_id = 'a1000000-0000-0000-0000-0000000000b6' and name = n $$;
create or replace function pg_temp.u(k text) returns uuid language sql as $$ select uid from _me where n = k $$;

select set_config('request.jwt.claim.sub', '', false);
create or replace function pg_temp.task(title text, who text, col text, made timestamptz, also text default null, due date default null) returns void
language sql as $$
  insert into public.project_tasks (agency_id, title, assignee_id, assignees, created_by, board_column_id, created_at, due_date)
  values ('a1000000-0000-0000-0000-0000000000b6', title, pg_temp.u(who), to_jsonb(array_remove(array[pg_temp.u(who)::text, pg_temp.u(also)::text], null)),
          pg_temp.u(who), pg_temp.col(col), made, due) $$;
select pg_temp.task('Не включал', 's2', 'Inbox', '2026-12-01 10:00+05');
select pg_temp.task('Застряла', 's3', 'Inbox', '2026-12-01 10:00+05');
select pg_temp.task('Свежая', 's4', 'Inbox', '2026-12-10 10:00+05');
select pg_temp.task('Дело ' || g, 's5', 'Очень длинное название колонки для теста', '2026-11-20 10:00+05'::timestamptz + g * interval '1 day')
  from generate_series(1, 10) g;
select pg_temp.task('Вдвоём', 's2', 'Inbox', '2026-12-01 10:00+05', also => 's6');
select pg_temp.task('Проверка', 's6', 'На проверке', '2026-12-05 10:00+05');
select pg_temp.task('Готовое', 's6', 'Готово', '2026-12-01 10:00+05');
select pg_temp.task('Работа', 's6', 'В работе', '2026-12-01 10:00+05');
select pg_temp.task('Давняя проверка', 's6', 'На проверке', '2026-10-01 10:00+05');
select pg_temp.task('Сегодня и застряла', 's7', 'Inbox', '2026-12-01 10:00+05', due => '2026-12-11');
select pg_temp.task('В плане и застряла', 's7', 'Inbox', '2026-12-01 10:00+05');
select pg_temp.task('Срок через неделю', 's7', 'Inbox', '2026-12-01 10:00+05', due => '2026-12-18');
insert into planner_day_items (user_id, task_id, day, pos)
  select pg_temp.u('s7'), id, '2026-12-11', 1024 from project_tasks where title = 'В плане и застряла' and agency_id = 'a1000000-0000-0000-0000-0000000000b6';

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000b6e03'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b6e04'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b6e05'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b6e06'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b6e07'); select planner_tg_set(true);
reset role;
select set_config('request.jwt.claim.sub', '', false);

create temp table _c (at text, j jsonb);
create or replace function pg_temp.run(at text, lim int default 50) returns int language sql as $$
  with x as (insert into _c select at, j from public.planner_tg_claim(at::timestamptz, lim) j
             where (j ->> 'profile_id')::uuid in (select uid from _me) returning 1)
  select count(*)::int from x $$;
create or replace function pg_temp.got(at_ text) returns text language sql as $$
  select coalesce(string_agg(x, ',' order by x), '∅')
  from (select (select n from _me where uid = (j ->> 'profile_id')::uuid) || ':' || (j ->> 'kind') as x from _c where at = at_) q $$;
create or replace function pg_temp.d(at_ text, who text) returns jsonb language sql as
  $$ select j from _c where at = at_ and (j ->> 'profile_id')::uuid = pg_temp.u(who) $$;
create or replace function pg_temp.titles(j jsonb) returns text language sql as
  $$ select coalesce(string_agg(e ->> 'title', ', ' order by o), '') from jsonb_array_elements(j) with ordinality x(e, o) $$;

select pg_temp.run('2026-12-11 09:05+05');
select t_tgst('09:05 — сводки у s3 (только застрявшая), s5, s6, s7; не включавший s2 и s4 без застрявших — без сводки',
  pg_temp.got('2026-12-11 09:05+05') = 's3:digest,s5:digest,s6:digest,s7:digest', pg_temp.got('2026-12-11 09:05+05'));
select t_tgst('s3: в сводке только «Застряли» — «Застряла» (Inbox, 9 дн.), остальные разделы пустые',
  pg_temp.d('2026-12-11 09:05+05', 's3') -> 'stale' = '[{"title":"Застряла","col":"Inbox","days":9}]'::jsonb
  and (select (j ->> 'overdue_n')::int + (j ->> 'today_n')::int + (j ->> 'myday_n')::int = 0 and (j ->> 'stale_n')::int = 1
       from (select pg_temp.d('2026-12-11 09:05+05', 's3') j) q),
  pg_temp.d('2026-12-11 09:05+05', 's3')::text);
select t_tgst('s5: 10 застрявших — в списке 8, с «Дело 1» (19 дн.) по «Дело 8» (12 дн.), числом 10; название колонки в 40 знаков целиком',
  (select jsonb_array_length(j -> 'stale') = 8 and (j ->> 'stale_n')::int = 10
     and j -> 'stale' -> 0 = '{"title":"Дело 1","col":"Очень длинное название колонки для теста","days":19}'::jsonb
     and j -> 'stale' -> 7 ->> 'title' = 'Дело 8' and (j -> 'stale' -> 7 ->> 'days')::int = 12
   from (select pg_temp.d('2026-12-11 09:05+05', 's5') j) q),
  (select (j -> 'stale')::text from (select pg_temp.d('2026-12-11 09:05+05', 's5') j) q));
select t_tgst('s6: «Вдвоём» (соисполнитель, Inbox 9), затем по названию «Давняя проверка» (в колонке не дольше её самой — 5, не 71) и «Проверка» (5); «Готово» и колонка без порога — нет',
  (select pg_temp.d('2026-12-11 09:05+05', 's6') -> 'stale')
    = '[{"title":"Вдвоём","col":"Inbox","days":9},{"title":"Давняя проверка","col":"На проверке","days":5},{"title":"Проверка","col":"На проверке","days":5}]'::jsonb,
  (select (pg_temp.d('2026-12-11 09:05+05', 's6') -> 'stale')::text));
select t_tgst('s7: названное выше в «Застряли» не повторяем — «Сегодня и застряла» в «сегодня», «В плане и застряла» в «Мой день»; со сроком через неделю — застряла, 9 дн.',
  (select pg_temp.titles(j -> 'today') = 'Сегодня и застряла' and pg_temp.titles(j -> 'myday') = 'В плане и застряла'
     and j -> 'stale' = '[{"title":"Срок через неделю","col":"Inbox","days":9}]'::jsonb and (j ->> 'stale_n')::int = 1
   from (select pg_temp.d('2026-12-11 09:05+05', 's7') j) q),
  pg_temp.d('2026-12-11 09:05+05', 's7')::text);

update planner_board_columns set stale_days = null where agency_id = 'a1000000-0000-0000-0000-0000000000b6' and name = 'Inbox';
select pg_temp.run('2026-12-12 09:05+05');
select t_tgst('12.12: у Inbox сняли порог — у s3 сводки нет, у s6 остались «Давняя проверка» и «Проверка» (по 6 дн.), у s5 — снова, у s7 — просрочка',
  pg_temp.got('2026-12-12 09:05+05') = 's5:digest,s6:digest,s7:digest'
  and pg_temp.d('2026-12-12 09:05+05', 's6') -> 'stale' = '[{"title":"Давняя проверка","col":"На проверке","days":6},{"title":"Проверка","col":"На проверке","days":6}]'::jsonb,
  pg_temp.got('2026-12-12 09:05+05'));

-- перенос обнуляет «застряла»: в колонке — с переноса
update project_tasks set board_column_id = pg_temp.col('Inbox') where title = 'Проверка' and agency_id = 'a1000000-0000-0000-0000-0000000000b6';
update project_tasks set board_column_id = pg_temp.col('На проверке') where title = 'Проверка' and agency_id = 'a1000000-0000-0000-0000-0000000000b6';
update planner_board_moves set at = '2026-12-12 12:00+05'
 where task_id = (select id from project_tasks where title = 'Проверка' and agency_id = 'a1000000-0000-0000-0000-0000000000b6');
select pg_temp.run('2026-12-13 09:05+05');
select t_tgst('13.12: «Проверку» вернули на проверку 12.12 в 12:00 — там она 0 сут, у s6 застряла только «Давняя проверка» (7)',
  pg_temp.got('2026-12-13 09:05+05') = 's5:digest,s6:digest,s7:digest'
  and pg_temp.d('2026-12-13 09:05+05', 's6') -> 'stale' = '[{"title":"Давняя проверка","col":"На проверке","days":7}]'::jsonb,
  (pg_temp.d('2026-12-13 09:05+05', 's6') -> 'stale')::text);

select t_tgst('выдача сводок по-прежнему только служебная: сотрудник и аноним вызвать не могут',
  not has_function_privilege('authenticated', 'public.planner_tg_claim(timestamptz, int)', 'execute')
  and not has_function_privilege('anon', 'public.planner_tg_claim(timestamptz, int)', 'execute'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
