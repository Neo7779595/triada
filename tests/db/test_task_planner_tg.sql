-- Планёрка · Telegram: кому и что уходит утренней сводкой — по новой модели (миграция 20261214180000_planner_ops_tg).
-- «Сейчас» задаём явно; часы — Ташкент (UTC+5). Сегодня — пятница 11.12.2026.
-- Сводка — из задач, где человек ответственный (assignee_id или в assignees): задачи проектов и дела агентства,
-- кроме сделанных и задач закрытых/архивных проектов. И только тем, кто сам включил её на свой нынешний Telegram.
-- Агентство B5 (DeTroyd Smart); проекты: DeTroyd Smart и DeTroyd System — идут, DTR SYSTEM — в архиве.
-- Колонки доски агентства — стандартные; пороги «застряла»: Inbox 7, В работе 3, Готово 1 (у «готово» не действует), Сегодня — нет.
-- Посчитано на бумаге (k1 включил):
--   просрочено — «Счёт» (дело, 09.12), «Отчёт <b>» (DeTroyd Smart, 10.12 10:00) → 2;
--   сегодня     — «Звонок» 10:30, затем без времени по названию (как в «Плане на сегодня»): «Вместе» (ответственный k2,
--                 k1 — в assignees), «Купить» (оно же в плане дня) → 3;
--   «Мой день» — «Созвон» (DeTroyd System, место 1024), «Спорт» (2048); «Купить» уже в «сегодня»,
--                 «Вчерашний план» — в плане на 10.12 → 2;
--   застряли    — «Прайс» (Inbox с 01.12 10:00 → 9 сут), «Отчёт клиенту» (DeTroyd Smart, В работе с 08.12 09:05 —
--                 ровно 3 сут) → 2; не застряли: «Письмо» (В работе с 08.12 09:06 — 2 сут 23 ч 59 мин),
--                 «Возврат» (создан 01.12, но перенесён в «В работе» 10.12 09:00 — 1 сут), «Без порога» (Сегодня);
--   не в сводке — «Сделано давно» (сделано), «Потом» (20.12), «Архив» (проект в архиве), «Чужая» (ответственный k2).
--   k2 не включал, k3 уволен, k4 без Telegram, k5 клиент, k6 — только сделанное и свежее, k10 привязан к группе: никому.
--   k7: 12 просрочек → в списке 8, числом 12; название в 200 знаков обрезано до 80.   k8: «Встреча» сегодня 15:00.
--   Сводка не выносит больше, чем кабинет: n1 видит только свои проекты (команда DeTroyd Smart) — «Мой проект» и «Дело n1»
--   в сводке, «Не мой проект» (DeTroyd System, он там ответственный, но не в команде) — нет; n2 без права смотреть проекты,
--   сроки и финансы — в сводке только «Дело n2», задачи проекта нет.
--   Личная Планёрка убрана (этап 6г, миграция 20261215000000_planner_ops_retire): даже если в её таблицах что-то есть
--   (у k8 — «Личный долг» 05.12 и «Спортзал» сегодня 17:30, записаны в обход кабинета), в сводку и «скоро» это не попадает;
--   кабинету писать туда и звать её функции нельзя. Задачи проектов «скоро» отсюда не получают (их шлёт tg-cron).
--   07:00 — ничего.  09:05 — сводки k1, k7, k8, n1, n2.  13:05 — «скоро» отсюда больше не шлём (его шлёт tg-cron).
--   12.12 09:05 (04:05 UTC) — новая сводка k1.   14.12 — шесть сводок; пачками по 3 — три, три, пусто.

create or replace function public.t17(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t17(text, boolean, text) to authenticated, anon;
truncate public._results;
-- эта сводка осталась тем, у кого нет настроек Нусайбы (20261228090000_kitten_briefs): здесь их ни у кого не заводим
create or replace function public._t17_no_briefs() returns trigger language plpgsql as $$ begin return null; end $$;
create or replace trigger t17_no_briefs before insert on public.kitten_brief_owners for each row execute function public._t17_no_briefs();
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000b5', 'DeTroyd Smart');
insert into profiles (id, agency_id, role, permissions, is_director, archived_at, tg_user_id, tg_username, full_name) values
  ('00000000-0000-0000-0000-0000000b5c01', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{"projects":{"view":true}}', false, null, '5550111', 'dtr', 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000b5c02', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{"projects":{"view":true}}', false, null, '222', null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000b5c03', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{}', false, null, '333', null, 'Стажёр'),
  ('00000000-0000-0000-0000-0000000b5c04', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{}', false, null, null, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000b5c05', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{}', false, null, '555', null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000b5c06', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{}', false, null, '666', null, 'Стажёр'),
  ('00000000-0000-0000-0000-0000000b5c07', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{"projects":{"view":true}}', false, null, '777', null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000b5c08', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{"projects":{"view":true}}', false, null, '888', null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000b5c09', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{}', false, null, null, null, 'Стажёр'),
  ('00000000-0000-0000-0000-0000000b5c0a', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{}', false, null, '-1001234567890', null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000b5c0b', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{"projects":{"view":true,"scope":"own"}}', false, null, '1111', null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000b5c0c', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{}', false, null, '1212', null, 'Стажёр'),
  ('00000000-0000-0000-0000-0000000b5c0d', 'a1000000-0000-0000-0000-0000000000b5', 'agency_owner', '{}', false, null, null, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000b5c0e', 'a1000000-0000-0000-0000-0000000000b5', 'member', '{"deadlines":{"view":true}}', false, null, null, null, 'Мираншах');
create temp table _me (uid uuid, n text);
insert into _me select ('00000000-0000-0000-0000-0000000b5c' || x)::uuid,
  case x when '0a' then 'k10' when '0b' then 'n1' when '0c' then 'n2' when '0d' then 'o1' when '0e' then 'n3' else 'k' || ltrim(x, '0') end
  from unnest(array['01','02','03','04','05','06','07','08','09','0a','0b','0c','0d','0e']) x;
grant select on _me to authenticated;
update profiles set tg_linked_at = '2026-12-01 09:00+00' where id = '00000000-0000-0000-0000-0000000b5c01';

insert into projects (id, agency_id, name, status) values
  ('b5c00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000b5', 'DeTroyd Smart', 'active'),
  ('b5c00000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000b5', 'DTR SYSTEM', 'archived'),
  ('b5c00000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-0000000000b5', 'DeTroyd System', 'active');
insert into project_members (project_id, member_id) values ('b5c00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000b5c0b');
select public._planner_board_seed('a1000000-0000-0000-0000-0000000000b5');
update planner_board_columns set stale_days = case name when 'Inbox' then 7 when 'В работе' then 3 when 'Готово' then 1 end,
       created_at = '2026-11-01 00:00+05'             -- доска заведена давно: дни в колонке считаются с задачи
 where agency_id = 'a1000000-0000-0000-0000-0000000000b5';
create or replace function pg_temp.col(n text) returns uuid language sql as
  $$ select id from public.planner_board_columns where agency_id = 'a1000000-0000-0000-0000-0000000000b5' and name = n $$;
create or replace function pg_temp.u(k text) returns uuid language sql as $$ select uid from _me where n = k $$;

-- задачи кладёт служба (без входа): права на запись здесь не проверяем — их проверяют тесты этапов 1–3
select set_config('request.jwt.claim.sub', '', false);
create or replace function pg_temp.task(title text, who text, col text, due date default null, tm text default null,
                                        proj int default null, made timestamptz default '2026-12-10 10:00+05', also text default null) returns void
language sql as $$
  insert into public.project_tasks (agency_id, project_id, title, assignee_id, assignees, created_by, board_column_id, due_date, due_time, created_at)
  values ('a1000000-0000-0000-0000-0000000000b5',
          case when proj is null then null else ('b5c00000-0000-0000-0000-00000000000' || proj)::uuid end,
          title, pg_temp.u(who),
          to_jsonb(array_remove(array[pg_temp.u(who)::text, pg_temp.u(also)::text], null)),
          pg_temp.u('k1'), pg_temp.col(col), due, tm, made) $$;
select pg_temp.task('Счёт', 'k1', 'Inbox', '2026-12-09');
select pg_temp.task('Отчёт <b>', 'k1', 'Inbox', '2026-12-10', '10:00', 1);
select pg_temp.task('Звонок', 'k1', 'Inbox', '2026-12-11', '10:30');
select pg_temp.task('Купить', 'k1', 'Inbox', '2026-12-11');
select pg_temp.task('Вместе', 'k2', 'Inbox', '2026-12-11', also => 'k1');
select pg_temp.task('Спорт', 'k1', 'Inbox');
select pg_temp.task('Созвон', 'k1', 'Inbox', proj => 3);
select pg_temp.task('Сделано давно', 'k1', 'Готово', '2026-12-01');
select pg_temp.task('Потом', 'k1', 'Inbox', '2026-12-20');
select pg_temp.task('Вчерашний план', 'k1', 'Inbox');
select pg_temp.task('Архив', 'k1', 'Inbox', '2026-12-01', proj => 2);
select pg_temp.task('Чужая', 'k2', 'Inbox', '2026-12-01');
select pg_temp.task('Прайс', 'k1', 'Inbox', made => '2026-12-01 10:00+05');
select pg_temp.task('Письмо', 'k1', 'В работе', made => '2026-12-08 09:06+05');
select pg_temp.task('Отчёт клиенту', 'k1', 'В работе', proj => 1, made => '2026-12-08 09:05+05');
select pg_temp.task('Возврат', 'k1', 'Inbox', made => '2026-12-01 10:00+05');
select pg_temp.task('Без порога', 'k1', 'Сегодня', made => '2026-12-01 10:00+05');
select pg_temp.task('Тайна k3', 'k3', 'Inbox', '2026-12-01');
select pg_temp.task('Тайна k5', 'k5', 'Inbox', '2026-12-01');
select pg_temp.task('Готовое k6', 'k6', 'Готово', '2026-12-01');
select pg_temp.task('Без срока k6', 'k6', 'Inbox');
select pg_temp.task('Долг ' || g, 'k7', 'Inbox', (date '2026-11-20' + g)) from generate_series(1, 12) g;
select pg_temp.task(repeat('Я', 200), 'k7', 'Inbox', '2026-12-11');
select pg_temp.task('Встреча', 'k8', 'Inbox', '2026-12-11', '15:00', 3);
select pg_temp.task('Тайна группы', 'k10', 'Inbox', '2026-12-01');
select pg_temp.task('Мой проект', 'n1', 'Inbox', '2026-12-11', proj => 1);
select pg_temp.task('Не мой проект', 'n1', 'Inbox', '2026-12-11', proj => 3);
select pg_temp.task('Дело n1', 'n1', 'Inbox', '2026-12-11');
select pg_temp.task('Проект n2', 'n2', 'Inbox', '2026-12-09', proj => 1);
select pg_temp.task('Дело n2', 'n2', 'Inbox', '2026-12-09');
select pg_temp.task('Задача владельца', 'o1', 'Inbox', proj => 3);   -- владелец без Telegram: только для сверки с RLS («видит всё»)
select pg_temp.task('Скрытое дело владельца', 'o1', 'Inbox', also => 'n1');
select pg_temp.task('Задача n3', 'n3', 'Inbox', proj => 1);   -- только «Сроки»: в кабинете не видна (проверка проекта под RLS projects)
select pg_temp.task('Дело n3', 'n3', 'Inbox');
create or replace function pg_temp.tid(t text) returns uuid language sql as
  $$ select id from public.project_tasks where title = t and agency_id = 'a1000000-0000-0000-0000-0000000000b5' $$;
-- «Возврат» перенесли в «В работе» 10.12 в 09:00: в колонке он с переноса, а не с создания
update project_tasks set board_column_id = pg_temp.col('В работе') where id = pg_temp.tid('Возврат');
update planner_board_moves set at = '2026-12-10 09:00+05' where task_id = pg_temp.tid('Возврат');
insert into planner_day_items (user_id, task_id, day, pos) values
  (pg_temp.u('k1'), pg_temp.tid('Купить'), '2026-12-11', 512),
  (pg_temp.u('k1'), pg_temp.tid('Спорт'), '2026-12-11', 2048),
  (pg_temp.u('k1'), pg_temp.tid('Созвон'), '2026-12-11', 1024),
  (pg_temp.u('k1'), pg_temp.tid('Вчерашний план'), '2026-12-10', 1024);

-- согласия: каждый — сам за себя
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c01');
select t17('сводка по умолчанию выключена: привязан, но не включал; куда — последние цифры чата, без @имени и даты из профиля',
  planner_tg_state() = '{"linked": true, "on": false, "tail": "111", "reason": null}'::jsonb, planner_tg_state()::text);
select t17('включил — сводка включена', planner_tg_set(true) ->> 'on' = 'true');
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c03'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c04');
select t17('без привязки Telegram включить нельзя', refused($q$select planner_tg_set(true)$q$));
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c05'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c06'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c07'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c08'); select planner_tg_set(true);
select t17('личная Планёрка закрыта: доску не создать, личное дело не записать',
  refused($q$select planner_bootstrap('classic')$q$) and refused($q$insert into planner_tasks (column_id, title) values (gen_random_uuid(), 'x')$q$));
reset role;                                           -- в обход кабинета: личные дела k8 в прежних таблицах
select planner_bootstrap('classic');
insert into planner_tasks (column_id, title, due_date) select id, 'Личный долг', '2026-12-05' from planner_columns where kind = 'inbox' and owner_id = '00000000-0000-0000-0000-0000000b5c08';
insert into planner_tasks (column_id, title, due_date, due_time) select id, 'Спортзал', '2026-12-11', '17:30' from planner_columns where kind = 'inbox' and owner_id = '00000000-0000-0000-0000-0000000b5c08';
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c0a'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c0b'); select planner_tg_set(true);
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c0c'); select planner_tg_set(true);
reset role;
select set_config('request.jwt.claim.sub', '', false);
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-0000000b5c03';
update profiles set role = 'client' where id = '00000000-0000-0000-0000-0000000b5c05';

-- что отдала база в каждый момент; только наши профили
create temp table _c (at text, j jsonb);
create or replace function pg_temp.run(at text, lim int default 50) returns int language sql as $$
  with x as (insert into _c select at, j from public.planner_tg_claim(at::timestamptz, lim) j
             where (j ->> 'profile_id')::uuid in (select uid from _me) returning 1)
  select count(*)::int from x $$;
create or replace function pg_temp.got(at_ text) returns text language sql as $$
  select coalesce(string_agg(x, ',' order by x), '∅')                 -- по подписи: порядок строк выдачи не задан
  from (select (select n from _me where uid = (j ->> 'profile_id')::uuid) || ':' || (j ->> 'kind') as x from _c where at = at_) q $$;
create or replace function pg_temp.titles(j jsonb) returns text language sql as
  $$ select coalesce(string_agg(e ->> 'title', ', ' order by o), '') from jsonb_array_elements(j) with ordinality x(e, o) $$;

select pg_temp.run('2026-12-11 07:00+05');
select t17('07:00 — рано: сводок нет', pg_temp.got('2026-12-11 07:00+05') = '∅', pg_temp.got('2026-12-11 07:00+05'));

select pg_temp.run('2026-12-11 09:05+05');
select t17('09:05 — сводки ровно у k1, k7, k8, n1, n2: не включавший, уволенный, без Telegram, клиент, привязанный к группе и тот, у кого только сделанное и свежее, — без сводки',
  pg_temp.got('2026-12-11 09:05+05') = 'k1:digest,k7:digest,k8:digest,n1:digest,n2:digest', pg_temp.got('2026-12-11 09:05+05'));
select t17('n1 (только свои проекты): сегодня — «Дело n1» и «Мой проект» (он в команде); «Не мой проект» он в кабинете не видит — и в сводке его нет',
  (select pg_temp.titles(j -> 'today') = 'Дело n1, Мой проект' and (j ->> 'today_n')::int = 2 and not (j::text ~ 'Не мой проект|DeTroyd System')
   from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-0000000b5c0b'),
  (select (j -> 'today')::text from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-0000000b5c0b'));
select t17('n2 (без права смотреть проекты, сроки и финансы): просрочено — только «Дело n2», задачи проекта нет',
  (select pg_temp.titles(j -> 'overdue') = 'Дело n2' and (j ->> 'overdue_n')::int = 1 and not (j::text ~ 'Проект n2')
   from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-0000000b5c0c'),
  (select (j -> 'overdue')::text from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-0000000b5c0c'));
select t17('после сборки «я» и роль в сеансе службы — прежние (пусто): сводка собиралась от имени получателя только на время',
  coalesce(current_setting('request.jwt.claim.sub', true), '') = '' and coalesce(current_setting('request.jwt.claim.role', true), '') = '');
select t17('выборка задач без «от имени» (служба, чужой человек) — пусто: она отвечает только самому человеку',
  (select count(*) = 0 from public._planner_tg_mine('00000000-0000-0000-0000-0000000b5c01', 'a1000000-0000-0000-0000-0000000000b5')));
create temp table _d1 as select j from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-0000000b5c01';
select t17('k1, просрочено: «Счёт» 09.12 (дело — без проекта), «Отчёт <b>» 10.12 10:00 в DeTroyd Smart; всего 2',
  (select (j -> 'overdue') = '[{"title":"Счёт","due":"2026-12-09","time":null},{"title":"Отчёт <b>","due":"2026-12-10","time":"10:00","proj":"DeTroyd Smart"}]'::jsonb
     and (j ->> 'overdue_n')::int = 2 from _d1), (select (j -> 'overdue')::text from _d1));
select t17('k1, сегодня: «Звонок» 10:30, затем без времени по названию — «Вместе» (k1 в соисполнителях), «Купить»; всего 3',
  (select pg_temp.titles(j -> 'today') = 'Звонок, Вместе, Купить' and (j -> 'today' -> 0 ->> 'time') = '10:30' and (j ->> 'today_n')::int = 3 from _d1),
  (select (j -> 'today')::text from _d1));
select t17('k1, «Мой день»: как расставил — «Созвон» (DeTroyd System), «Спорт»; «Купить» уже в «сегодня», вчерашний план — не сегодня',
  (select pg_temp.titles(j -> 'myday') = 'Созвон, Спорт' and j -> 'myday' -> 0 ->> 'proj' = 'DeTroyd System' and (j ->> 'myday_n')::int = 2 from _d1),
  (select (j -> 'myday')::text from _d1));
select t17('k1, застряли: «Прайс» — Inbox, 9 дн.; «Отчёт клиенту» — В работе, ровно 3 дн. (граница), в DeTroyd Smart; всего 2',
  (select (j -> 'stale') = '[{"title":"Прайс","col":"Inbox","days":9},{"title":"Отчёт клиенту","proj":"DeTroyd Smart","col":"В работе","days":3}]'::jsonb
     and (j ->> 'stale_n')::int = 2 from _d1), (select (j -> 'stale')::text from _d1));
select t17('k1: не застряли «Письмо» (на минуту меньше 3 сут), «Возврат» (в колонке с переноса 10.12 — 1 сут), «Без порога»',
  (select not (j::text ~ 'Письмо|Возврат|Без порога') from _d1));
select t17('k1: сделанное, будущее, архивный проект, чужое и чужие тайны — не в сводке',
  (select not (j::text ~ 'Сделано давно|Потом|Архив|Чужая|Тайна|Готовое|Вчерашний') from _d1));
select t17('k1: чат 5550111, агентство, день 11.12, отметка — planner_digest/morning/2026-12-11',
  (select j ->> 'chat_id' = '5550111' and j ->> 'agency_id' = 'a1000000-0000-0000-0000-0000000000b5' and j ->> 'day' = '2026-12-11'
     and j -> 'claim' = '{"entity_type":"planner_digest","entity_id":"00000000-0000-0000-0000-0000000b5c01","milestone":"morning","due_key":"2026-12-11"}'::jsonb from _d1));
select t17('k7: 12 просрочек — в списке 8 самых старых, числом 12; название длиной 200 обрезано до 80',
  (select jsonb_array_length(j -> 'overdue') = 8 and (j ->> 'overdue_n')::int = 12 and j -> 'overdue' -> 0 ->> 'title' = 'Долг 1'
     and j -> 'overdue' -> 7 ->> 'title' = 'Долг 8' and length(j -> 'today' -> 0 ->> 'title') = 80
   from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-0000000b5c07'));
select t17('k8: личных дел в сводке нет — просрочек нет, сегодня только «Встреча» (проект) 15:00',
  (select j -> 'overdue' = '[]'::jsonb and (j ->> 'overdue_n')::int = 0
     and j -> 'today' = '[{"title":"Встреча","due":"2026-12-11","time":"15:00","proj":"DeTroyd System"}]'::jsonb
   from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-0000000b5c08'),
  (select j::text from _c where at = '2026-12-11 09:05+05' and j ->> 'profile_id' = '00000000-0000-0000-0000-0000000b5c08'));
select t17('09:05 ещё раз — ничего: сводка раз в день', pg_temp.run('2026-12-11 09:05+05') = 0);
-- сводка видит ровно то, что человек читает в кабинете сам (RLS): сравниваем с его собственным чтением.
-- Правила чтения project_tasks — как в боевой базе (сверено 2026-12-14: tasks_read, tasks_scope_restrict, tasks_agency_read,
-- tasks_super_all); после сравнения возвращаем таблицу как была.
create temp table _rls_was as select relrowsecurity as on_ from pg_class where oid = 'public.project_tasks'::regclass;
alter table public.project_tasks enable row level security;
drop policy if exists tasks_read on public.project_tasks;
create policy tasks_read on public.project_tasks for select using (exists (select 1 from projects p
  where p.id = project_tasks.project_id and p.agency_id = (select my_agency())
    and ((select can_view('projects')) or (select can_view('deadlines')) or (select can_view('finance')))));
drop policy if exists tasks_scope_restrict on public.project_tasks;
create policy tasks_scope_restrict on public.project_tasks as restrictive for select to authenticated
  using ((select rls_scope_all()) or coalesce((project_id = any ((select rls_member_projects())::uuid[])), false) or (project_id is null));
drop policy if exists tasks_super_all on public.project_tasks;
create policy tasks_super_all on public.project_tasks for all using ((select is_super()));
create temp table _rls (who text, ids text);
grant all on _rls to authenticated;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c01');
insert into _rls select 'k1', string_agg(id::text, ',' order by id) from project_tasks t
  where t.status <> 'done' and (t.assignee_id = auth.uid() or t.assignees ? auth.uid()::text) and t.project_id is distinct from 'b5c00000-0000-0000-0000-000000000002';
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c0b');
insert into _rls select 'n1', string_agg(id::text, ',' order by id) from project_tasks t
  where t.status <> 'done' and (t.assignee_id = auth.uid() or t.assignees ? auth.uid()::text) and t.project_id is distinct from 'b5c00000-0000-0000-0000-000000000002';
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c0d');
insert into _rls select 'o1', string_agg(id::text, ',' order by id) from project_tasks t
  where t.status <> 'done' and (t.assignee_id = auth.uid() or t.assignees ? auth.uid()::text) and t.project_id is distinct from 'b5c00000-0000-0000-0000-000000000002';
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c0e');
insert into _rls select 'n3', string_agg(id::text, ',' order by id) from project_tasks t
  where t.status <> 'done' and (t.assignee_id = auth.uid() or t.assignees ? auth.uid()::text) and t.project_id is distinct from 'b5c00000-0000-0000-0000-000000000002';
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c0c');
insert into _rls select 'n2', string_agg(id::text, ',' order by id) from project_tasks t
  where t.status <> 'done' and (t.assignee_id = auth.uid() or t.assignees ? auth.uid()::text) and t.project_id is distinct from 'b5c00000-0000-0000-0000-000000000002';
reset role;
create or replace function pg_temp.mine(k text) returns text language plpgsql as $$
declare v text; begin
  perform set_config('request.jwt.claim.sub', pg_temp.u(k)::text, false);
  select string_agg(id::text, ',' order by id) into v from public._planner_tg_mine(pg_temp.u(k), 'a1000000-0000-0000-0000-0000000000b5');
  perform set_config('request.jwt.claim.sub', '', false);
  return v; end $$;
drop policy tasks_read on public.project_tasks; drop policy tasks_super_all on public.project_tasks;
do $$ begin if not (select on_ from _rls_was) then execute 'alter table public.project_tasks disable row level security'; end if; end $$;
select t17('выборка сводки совпадает с тем, что k1, n1, n2, n3 («Сроки») и владелец сами читают в кабинете (RLS), — не больше и не меньше',
  (select bool_and(r.ids is not distinct from pg_temp.mine(r.who)) and count(*) = 5 and bool_and(r.ids is not null) from _rls r),
  (select string_agg(r.who || ' rls=' || coalesce(r.ids, '∅') || ' tg=' || coalesce(pg_temp.mine(r.who), '∅'), ' | ') from _rls r));

-- не дошло (временный сбой) — tg-planner снимает отметку, и следующий час пробует снова
delete from deadline_reminders where entity_type = 'planner_digest' and entity_id = '00000000-0000-0000-0000-0000000b5c08' and due_key = '2026-12-11';
select pg_temp.run('2026-12-11 10:35+05');
select t17('отметку сняли (временный сбой) — в следующий запуск сводка k8 уходит снова, остальным — нет',
  pg_temp.got('2026-12-11 10:35+05') = 'k8:digest', pg_temp.got('2026-12-11 10:35+05'));

set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000b5c02'); select planner_tg_set(true); reset role;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.run('2026-12-11 12:00+05');
select t17('12:00 — окно сводки закрыто: включивший её k2 сегодня уже не получит', pg_temp.got('2026-12-11 12:00+05') = '∅', pg_temp.got('2026-12-11 12:00+05'));
select pg_temp.run('2026-12-11 11:59+05');
select t17('11:59 — ещё успевает: сводка k2 — «Чужая» просрочена, «Вместе» сегодня (он ответственный)',
  pg_temp.got('2026-12-11 11:59+05') = 'k2:digest'
  and (select pg_temp.titles(j -> 'overdue') = 'Чужая' and pg_temp.titles(j -> 'today') = 'Вместе' from _c where at = '2026-12-11 11:59+05'),
  (select string_agg(j::text, ' ') from _c where at = '2026-12-11 11:59+05'));

select pg_temp.run('2026-12-11 13:05+05');
select t17('13:05 — до «Встречи» k8 меньше 2 часов, но «скоро срок» по задачам проектов отсюда не идёт: его шлёт tg-cron',
  pg_temp.got('2026-12-11 13:05+05') = '∅' and not exists (select 1 from deadline_reminders where entity_type = 'planner_task' and entity_id = pg_temp.tid('Встреча')),
  pg_temp.got('2026-12-11 13:05+05'));
select pg_temp.run('2026-12-11 16:05+05');
select t17('16:05 — «скоро» по личному «Спортзалу» k8 больше не шлём: личной Планёрки нет',
  pg_temp.got('2026-12-11 16:05+05') = '∅' and not exists (select 1 from deadline_reminders where entity_type = 'planner_task'),
  (select string_agg(j::text, ' ') from _c where at = '2026-12-11 16:05+05'));

-- задачу закрыли — из сводки ушла
update project_tasks set board_column_id = pg_temp.col('Готово') where id = pg_temp.tid('Счёт');
select pg_temp.run('2026-12-12 04:05Z');
select t17('12.12 в 04:05 по UTC это 09:05 в Ташкенте — новая сводка k1; «Счёт» сделан — в просроченных только «Отчёт <b>», а вчерашние «сегодня» — уже просрочка',
  pg_temp.got('2026-12-12 04:05Z') ~ 'k1:digest'
  and (select pg_temp.titles(j -> 'overdue') = 'Отчёт <b>, Звонок, Вместе, Купить' and j ->> 'day' = '2026-12-12'
       from _c where at = '2026-12-12 04:05Z' and j ->> 'profile_id' = '00000000-0000-0000-0000-0000000b5c01'),
  (select string_agg(j -> 'overdue' ->> 0, ' ') from _c where at = '2026-12-12 04:05Z'));
select t17('пустое «сейчас» — пусто, без ошибки', (select count(*) = 0 from public.planner_tg_claim(null)));

-- перепривязка и общий Telegram гасят сводку
update profiles set tg_user_id = '999' where id = '00000000-0000-0000-0000-0000000b5c08';
update profiles set tg_user_id = '777' where id = '00000000-0000-0000-0000-0000000b5c09';
select pg_temp.run('2026-12-13 09:05+05');
select t17('13.12: профиль k8 перепривязали к другому Telegram — сводки нет; Telegram k7 привязан ещё и к k9 — у k7 тоже нет; k1, k2, n1, n2 — есть',
  pg_temp.got('2026-12-13 09:05+05') = 'k1:digest,k2:digest,n1:digest,n2:digest', pg_temp.got('2026-12-13 09:05+05'));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000b5c08');
select t17('…и сам k8 видит: выключена, потому что Telegram перепривязали; включил на новый — включена',
  (planner_tg_state() ->> 'on') = 'false' and (planner_tg_state() ->> 'reason') = 'relinked' and (planner_tg_set(true) ->> 'on') = 'true');
select t17('…после включения причины нет', (planner_tg_state() ->> 'reason') is null and (planner_tg_state() ->> 'on') = 'true', planner_tg_state()::text);
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c07');
select t17('k7 видит причину: этот Telegram привязан ещё к одному профилю', (planner_tg_state() ->> 'reason') = 'shared', planner_tg_state()::text);
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c0a');
select t17('у привязанного к группе — «не личный чат»', (planner_tg_state() ->> 'reason') = 'not_private' and (planner_tg_state() ->> 'on') = 'false');
reset role;
select set_config('request.jwt.claim.sub', '', false);
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-0000000b5c09';
select t17('14.12 по 3 за раз: три сводки, ещё три, потом пусто',
  (select pg_temp.run('2026-12-14 09:05+05', 3)) = 3, pg_temp.got('2026-12-14 09:05+05'));
select t17('…вторая пачка — тоже три', (select pg_temp.run('2026-12-14 09:05+05', 3)) = 3);
select t17('…третья — пусто', (select pg_temp.run('2026-12-14 09:05+05', 3)) = 0);
select t17('14.12: k9 уволен — Telegram у k7 снова только свой, сводка вернулась; k8 включил заново — тоже',
  pg_temp.got('2026-12-14 09:05+05') = 'k1:digest,k2:digest,k7:digest,k8:digest,n1:digest,n2:digest', pg_temp.got('2026-12-14 09:05+05'));

-- кто может звать
select t17('сводки и проверки получателя из кабинета закрыты: claim, ok, item и выборка задач — только служебный доступ',
  not has_function_privilege('authenticated', 'public.planner_tg_claim(timestamptz, int)', 'execute')
  and not has_function_privilege('anon', 'public.planner_tg_claim(timestamptz, int)', 'execute')
  and has_function_privilege('service_role', 'public.planner_tg_claim(timestamptz, int)', 'execute')
  and not has_function_privilege('authenticated', 'public.planner_tg_ok(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.planner_tg_ok(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.planner_tg_item(text, date, text)', 'execute')
  and not has_function_privilege('authenticated', 'public._planner_tg_mine(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public._planner_tg_mine(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public._planner_tg_item2(text, date, text, text)', 'execute'));
select t17('выключатель и состояние — только после входа',
  has_function_privilege('authenticated', 'public.planner_tg_set(boolean)', 'execute') and not has_function_privilege('anon', 'public.planner_tg_set(boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.planner_tg_state()', 'execute') and not has_function_privilege('anon', 'public.planner_tg_state()', 'execute'));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000b5c01');
select t17('…и вызов claim и выборки задач коллеги от сотрудника отклоняется',
  refused($q$select public.planner_tg_claim('2026-12-15 09:05+05')$q$)
  and refused($q$select * from public._planner_tg_mine('00000000-0000-0000-0000-0000000b5c02', 'a1000000-0000-0000-0000-0000000000b5')$q$));
select t17('отметки об отправке из кабинета не прочесть и не стереть',
  refused($q$select count(*) from deadline_reminders$q$) and refused($q$delete from deadline_reminders$q$));
select t17('согласия из кабинета не прочесть и не записать: включить сводку коллеге нельзя',
  refused($q$select count(*) from planner_tg_optin$q$)
  and refused($q$insert into planner_tg_optin (owner_id, tg_user_id) values ('00000000-0000-0000-0000-0000000b5c06', '111')$q$));

-- выключатель: только своё согласие
select t17('k1 выключил — состояние «выключено», без причины', planner_tg_set(false) = '{"linked": true, "on": false, "tail": "111", "reason": null}'::jsonb);
reset role;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.run('2026-12-15 09:05+05');
select t17('выключившему k1 сводка 15.12 не приходит, остальным — как прежде',
  pg_temp.got('2026-12-15 09:05+05') = 'k2:digest,k7:digest,k8:digest,n1:digest,n2:digest', pg_temp.got('2026-12-15 09:05+05'));
select t17('выключатель k1 не тронул согласия других (k2, k3, k5–k8, k10, n1, n2)', (select count(*) = 9 from planner_tg_optin where owner_id in (select uid from _me)),
  (select count(*)::text from planner_tg_optin where owner_id in (select uid from _me)));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000b5c05');
select t17('клиенту выключатель недоступен, состояние — пусто', refused($q$select planner_tg_set(false)$q$) and planner_tg_state() is null);
select pg_temp.as_('00000000-0000-0000-0000-0000000b5c01');
select t17('пустое значение не принимается', refused($q$select planner_tg_set(null)$q$));
reset role; set role anon;
select t17('без входа — нельзя', refused($q$select planner_tg_set(false)$q$) and refused($q$select planner_tg_state()$q$));
reset role;

-- Боевая база не принимает от веб-запросов DELETE и UPDATE без WHERE (расширение safeupdate у роли authenticator), даже во
-- временной таблице; здесь его нет, поэтому смотрим на текст функции. Из-за этого сводка не уходила с 15.12.2026.
select t17('сводка собирается и в боевой базе: в функции нет DELETE и UPDATE без WHERE',
  (select count(*) > 0 and bool_and(m.x[1] ~* '\mwhere\M')
     from pg_proc p, regexp_matches(regexp_replace(regexp_replace(p.prosrc, '/\*.*?\*/', '', 'g'), '--[^\n]*', '', 'g'), '\m((?:delete\s+from|update)\s[^;]*)', 'gi') m(x)
    where p.oid = 'public.planner_tg_claim(timestamptz, int)'::regprocedure));

-- миграция 6г на живых данных: у k8 личная доска с «Входящими» (их строчный триггер не даёт удалить) и дела — всё уходит
reset role; select set_config('request.jwt.claim.sub', '', false);
select t17('перед миграцией у k8 есть личная доска, дела и их переносы', (select count(*) from planner_columns where kind = 'inbox' and owner_id = '00000000-0000-0000-0000-0000000b5c08') = 1
  and (select count(*) from planner_tasks) = 2 and (select count(*) from planner_task_moves) >= 2);
\ir ../../supabase/migrations/20261215000000_planner_ops_retire.sql
\ir ../../supabase/migrations/20261225040000_planner_digest_where.sql
select t17('миграция 6г на живых данных проходит: личных дел, колонок, сфер, отрезков и переносов не осталось',
  (select count(*) from planner_tasks) + (select count(*) from planner_columns) + (select count(*) from planner_categories)
  + (select count(*) from planner_time_logs) + (select count(*) from planner_task_moves) = 0);

drop trigger t17_no_briefs on public.kitten_brief_owners;
drop function public._t17_no_briefs();
delete from public.kitten_briefs;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
