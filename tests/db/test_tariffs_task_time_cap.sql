-- Трудозатраты задач проектов: отрезок работы не длиннее 16 ч (миграция 20261222180000_task_time_cap). Всё — в транзакции.
-- На бумаге (прошлые данные):
--   A — строки 3 ч, 60 ч (выходные), 2 ч; time_spent 65 ч → 60 ч урезается до 16 ч, срезано 44 ч → time_spent 65 − 44 = 21 ч;
--   B — строка 5 ч, time_spent 8 ч (3 ч не дошли до журнала) → длинных отрезков нет, 8 ч остаются;
--   C — без журнала, 40 ч → не трогаем;
--   D — дело агентства (без проекта), строка 20 ч → не трогаем;
--   E — отрезок через полночь: 10 ч до 00:00 и 10 ч с 00:00 (тот же человек) → один отрезок 20 ч → вторая строка 16 − 10 = 6 ч,
--       time_spent 20 − 4 = 16 ч;
--   F — перенесена из дел агентства: строка 5 ч без проекта + 3 ч в проекте, time_spent 8 ч → 8 ч (строку дела не трогаем);
--   G — две строки по 10 ч подряд, но у разных людей → это два отрезка, не урезаем, time_spent 20 ч;
--   H — одна и та же строка 4 ч записана дважды (пауза из двух вкладок) → вторая обнуляется, журнал 4 ч, time_spent 4 ч;
--   резерв: строки 60→16, 10→6 и повтор 4→0, задачи 65→21 и 20→16. Повторный запуск ничего не меняет.
-- Дальше (база держит правило сама):
--   строка 60 ч на задачу проекта → 16 ч; две строки 10 + 10 ч одного отрезка одной командой → 10 + 6 ч;
--   отрезок на чужого человека (не себя и не исполнителя задачи) — отказ; на исполнителя задачи — можно;
--   таймер шёл 72 ч, кабинет присылает +72 ч → +16 ч; таймер шёл 2 ч, прислано +5 ч → +2 ч;
--   таймер не останавливали, прислано +5 ч → время не меняется; служебная правка без пользователя — как прислали;
--   запуск таймера «16 ч назад» или «через 10 минут» (часы устройства) → время старта — часы базы;
--   отрезок без человека (у задачи нет исполнителя) — можно; та же строка второй раз — отказ;
--   резерв: аноним и сотрудник не могут ни прочитать, ни записать, ни удалить.
-- Имя test_tariffs_* — чтобы идти после test_presentations (_results — оттуда).
begin;
create or replace function public.ttc(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.ttc(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.h(tid text) returns numeric language sql as $$ select round(time_spent / 3600.0, 2) from project_tasks where id = tid::uuid $$;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000c1', 'DeTroyd Smart');
insert into projects (id, agency_id, name) values ('0b000000-0000-0000-0000-0000000000c1', 'a1000000-0000-0000-0000-0000000000c1', 'DeTroyd System');
insert into profiles (id, agency_id, role, permissions, is_director, full_name) values
  ('00000000-0000-0000-0000-0000000000c1', 'a1000000-0000-0000-0000-0000000000c1', 'agency_owner', '{}', false, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000000c2', 'a1000000-0000-0000-0000-0000000000c1', 'member', '{}', false, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000000c3', 'a1000000-0000-0000-0000-0000000000c1', 'member', '{}', false, 'Стажёр');
insert into project_tasks (id, project_id, title, status, time_spent) values
  ('0c000000-0000-0000-0000-0000000000a1', '0b000000-0000-0000-0000-0000000000c1', 'A', 'done', 65*3600),
  ('0c000000-0000-0000-0000-0000000000b1', '0b000000-0000-0000-0000-0000000000c1', 'B', 'done', 8*3600),
  ('0c000000-0000-0000-0000-0000000000c2', '0b000000-0000-0000-0000-0000000000c1', 'C', 'done', 40*3600),
  ('0c000000-0000-0000-0000-0000000000e1', '0b000000-0000-0000-0000-0000000000c1', 'E', 'done', 20*3600),
  ('0c000000-0000-0000-0000-0000000000f1', '0b000000-0000-0000-0000-0000000000c1', 'F', 'done', 8*3600),
  ('0c000000-0000-0000-0000-0000000000a7', '0b000000-0000-0000-0000-0000000000c1', 'G', 'done', 20*3600),
  ('0c000000-0000-0000-0000-0000000000a5', '0b000000-0000-0000-0000-0000000000c1', 'H', 'done', 4*3600);
insert into project_tasks (id, agency_id, title, status, time_spent) values
  ('0c000000-0000-0000-0000-0000000000d1', 'a1000000-0000-0000-0000-0000000000c1', 'D', 'done', 20*3600);
-- журнал «до»: в боевой базе до миграции нет ни триггера, ни запрета повтора — как и здесь до первого запуска
drop trigger if exists time_logs_work_cap on time_logs; drop index if exists time_logs_work_once;
alter table time_logs disable trigger user;
insert into time_logs (id, project_id, task_id, member_id, kind, seconds, started_at) values
  ('1f000000-0000-0000-0000-0000000000a1', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a1', null, 'work', 3*3600, '2026-12-01 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000a2', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a1', null, 'work', 60*3600, '2026-12-05 18:00+05'),
  ('1f000000-0000-0000-0000-0000000000a3', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a1', null, 'work', 2*3600, '2026-12-08 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000b1', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000b1', null, 'work', 5*3600, '2026-12-02 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000d1', null, '0c000000-0000-0000-0000-0000000000d1', null, 'work', 20*3600, '2026-12-03 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000e1', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c2', 'work', 10*3600, '2026-12-10 14:00+05'),
  ('1f000000-0000-0000-0000-0000000000e2', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c2', 'work', 10*3600, '2026-12-11 00:00+05'),
  ('1f000000-0000-0000-0000-0000000000f1', null, '0c000000-0000-0000-0000-0000000000f1', null, 'work', 5*3600, '2026-12-04 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000f2', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000f1', null, 'work', 3*3600, '2026-12-06 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000a8', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000c2', 'work', 10*3600, '2026-12-12 08:00+05'),
  ('1f000000-0000-0000-0000-0000000000a9', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000c3', 'work', 10*3600, '2026-12-12 18:00+05'),
  ('1f000000-0000-0000-0000-0000000000a5', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000c2', 'work', 4*3600, '2026-12-13 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000a6', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000c2', 'work', 4*3600, '2026-12-13 10:00+05');
alter table time_logs enable trigger user;
delete from public._bak_task_time_20261222;
create temp table d0 as select (select time_spent from project_tasks where id = '0c000000-0000-0000-0000-0000000000d1') ts;
\ir ../../supabase/migrations/20261222180000_task_time_cap.sql
create temp table r1 as select id, time_spent from project_tasks where id::text like '0c000000-0000-0000-0000-0000000000%';
create temp table r2 as select id, seconds from time_logs where id::text like '1f000000-0000-0000-0000-0000000000%';
\ir ../../supabase/migrations/20261222180000_task_time_cap.sql

select ttc('A: строка 60 ч (выходные) урезана до 16 ч, 3 ч и 2 ч — как были',
  (select string_agg(seconds/3600 || '', ',' order by started_at) = '3,16,2' from time_logs where task_id = '0c000000-0000-0000-0000-0000000000a1'),
  (select string_agg(seconds/3600 || '', ',' order by started_at) from time_logs where task_id = '0c000000-0000-0000-0000-0000000000a1'));
select ttc('A: из 65 ч вычтено ровно срезанное (44 ч) — 21 ч', pg_temp.h('0c000000-0000-0000-0000-0000000000a1') = 21, pg_temp.h('0c000000-0000-0000-0000-0000000000a1')::text);
select ttc('B: длинных отрезков нет — 8 ч остаются, хотя в журнале только 5 ч', pg_temp.h('0c000000-0000-0000-0000-0000000000b1') = 8, pg_temp.h('0c000000-0000-0000-0000-0000000000b1')::text);
select ttc('C без журнала — 40 ч', pg_temp.h('0c000000-0000-0000-0000-0000000000c2') = 40);
select ttc('D (дело агентства) не трогаем', (select (select time_spent from project_tasks where id = '0c000000-0000-0000-0000-0000000000d1') is not distinct from d0.ts
  and (select seconds from time_logs where id = '1f000000-0000-0000-0000-0000000000d1') = 20*3600 from d0));
select ttc('E: отрезок через полночь склеен (10 + 10 = 20 ч) — вторая строка 6 ч, задача 16 ч',
  (select string_agg(seconds/3600 || '', ',' order by started_at) = '10,6' from time_logs where task_id = '0c000000-0000-0000-0000-0000000000e1')
  and pg_temp.h('0c000000-0000-0000-0000-0000000000e1') = 16,
  (select string_agg(seconds/3600 || '', ',' order by started_at) from time_logs where task_id = '0c000000-0000-0000-0000-0000000000e1') || ' / ' || pg_temp.h('0c000000-0000-0000-0000-0000000000e1'));
select ttc('F: перенесена из дел агентства — строку дела не трогаем, 8 ч остаются',
  pg_temp.h('0c000000-0000-0000-0000-0000000000f1') = 8 and (select seconds from time_logs where id = '1f000000-0000-0000-0000-0000000000f1') = 5*3600);
select ttc('G: 10 + 10 ч подряд, но у разных людей — два отрезка, не урезаем, 20 ч',
  pg_temp.h('0c000000-0000-0000-0000-0000000000a7') = 20 and (select sum(seconds) from time_logs where task_id = '0c000000-0000-0000-0000-0000000000a7') = 20*3600);
select ttc('H: повтор строки (две вкладки) обнулён — журнал 4 ч, время задачи 4 ч',
  (select sum(seconds) = 4*3600 from time_logs where task_id = '0c000000-0000-0000-0000-0000000000a5') and pg_temp.h('0c000000-0000-0000-0000-0000000000a5') = 4);
select ttc('в резерве до и после: строки 60→16, 10→6 и повтор 4→0, задачи 65→21 и 20→16',
  (select string_agg(kind || ':' || (val/3600) || '>' || (after/3600), ',' order by kind, val desc, after) = 'log:60>16,log:10>6,log:4>0,task:65>21,task:20>16' from public._bak_task_time_20261222),
  (select string_agg(kind || ':' || (val/3600) || '>' || (after/3600), ',' order by kind, val desc, after) from public._bak_task_time_20261222));
select ttc('повторный запуск ничего не меняет',
  not exists (select 1 from r1 join project_tasks t using (id) where t.time_spent is distinct from r1.time_spent)
  and not exists (select 1 from r2 join time_logs l using (id) where l.seconds is distinct from r2.seconds));

-- ── дальше правило держит база ──
insert into time_logs (id, project_id, task_id, member_id, kind, seconds, started_at) values
  ('1f000000-0000-0000-0000-0000000000b2', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'work', 60*3600, '2026-12-14 10:00+05');
select ttc('новая строка 60 ч на задачу проекта — в журнале 16 ч', (select seconds = 16*3600 from time_logs where id = '1f000000-0000-0000-0000-0000000000b2'));
insert into time_logs (id, project_id, task_id, member_id, kind, seconds, started_at) values
  ('1f000000-0000-0000-0000-0000000000b3', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'work', 10*3600, '2026-12-16 14:00+05'),
  ('1f000000-0000-0000-0000-0000000000b4', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'work', 10*3600, '2026-12-17 00:00+05');
select ttc('отрезок через полночь одной командой (10 + 10 ч) — 10 + 6 ч',
  (select string_agg(seconds/3600 || '', ',' order by started_at) = '10,6' from time_logs where id in ('1f000000-0000-0000-0000-0000000000b3', '1f000000-0000-0000-0000-0000000000b4')));

update project_tasks set assignee_id = '00000000-0000-0000-0000-0000000000c2' where id = '0c000000-0000-0000-0000-0000000000b1';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000000c1');
select ttc('отрезок на чужого человека (Стажёр — не я и не исполнитель задачи) — отказ',
  pg_temp.err($q$insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) values ('0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c3', 'work', 3600, now())$q$) <> '');
select ttc('отрезок без человека — можно (часы не приписываются тому, кто нажал паузу)',
  pg_temp.err($q$insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) values ('0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000b1', null, 'work', 3600, now())$q$) = '');
select ttc('отрезок на задачу другого проекта — отказ',
  pg_temp.err($q$insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) values ('0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000d1', null, 'work', 3600, now())$q$) <> '');
select ttc('отрезок на исполнителя задачи (Мираншах) — можно',
  pg_temp.err($q$insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) values ('0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c2', 'work', 3600, now())$q$) = '',
  pg_temp.err($q$insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) values ('0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c2', 'work', 3600, now())$q$));
select ttc('та же строка второй раз (пауза из двух вкладок) — отказ',
  pg_temp.err($q$insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) select project_id, task_id, member_id, kind, seconds, started_at from time_logs where task_id = '0c000000-0000-0000-0000-0000000000b1' and member_id = '00000000-0000-0000-0000-0000000000c2' and seconds = 3600 limit 1$q$) <> '');
select ttc('резерв: сотрудник не может прочитать', pg_temp.err('select * from public._bak_task_time_20261222') <> '');
select ttc('резерв: сотрудник не может записать и удалить',
  pg_temp.err($q$insert into public._bak_task_time_20261222 (kind, id, val) values ('x', gen_random_uuid(), 1)$q$) <> ''
  and pg_temp.err('delete from public._bak_task_time_20261222') <> '');
reset role;
set role anon; select set_config('request.jwt.claims', '', false); select set_config('request.jwt.claim.sub', '', false);
select ttc('резерв: аноним не может ни прочитать, ни записать, ни удалить',
  pg_temp.err('select * from public._bak_task_time_20261222') <> ''
  and pg_temp.err($q$insert into public._bak_task_time_20261222 (kind, id, val) values ('x', gen_random_uuid(), 1)$q$) <> ''
  and pg_temp.err('delete from public._bak_task_time_20261222') <> '');
reset role;

-- время задачи: таймер шёл 72 ч (2 ч, не шёл) — кабинет присылает больше, база берёт не больше, чем шёл таймер, и ≤ 16 ч
update project_tasks set time_spent = 0, timer_started = now() - interval '72 hours', status = 'active' where id = '0c000000-0000-0000-0000-0000000000c2';
update project_tasks set time_spent = 0, timer_started = now() - interval '2 hours', status = 'active' where id = '0c000000-0000-0000-0000-0000000000f1';
update project_tasks set time_spent = 3600, timer_started = now() - interval '1 hour', status = 'active' where id = '0c000000-0000-0000-0000-0000000000a7';
select pg_temp.as_('00000000-0000-0000-0000-0000000000c1');
update project_tasks set time_spent = 72*3600, timer_started = null, status = 'done' where id = '0c000000-0000-0000-0000-0000000000c2';
update project_tasks set time_spent = 5*3600, timer_started = null, status = 'done' where id = '0c000000-0000-0000-0000-0000000000f1';
update project_tasks set time_spent = 6*3600 where id = '0c000000-0000-0000-0000-0000000000a7';
select ttc('таймер шёл 72 ч, прислано 72 ч — записано 16 ч', pg_temp.h('0c000000-0000-0000-0000-0000000000c2') = 16, pg_temp.h('0c000000-0000-0000-0000-0000000000c2')::text);
select ttc('таймер шёл 2 ч, прислано 5 ч — записано 2 ч', pg_temp.h('0c000000-0000-0000-0000-0000000000f1') between 2 and 2.01, pg_temp.h('0c000000-0000-0000-0000-0000000000f1')::text);
select ttc('таймер не останавливали, прислано +5 ч — время то же (1 ч)', pg_temp.h('0c000000-0000-0000-0000-0000000000a7') = 1, pg_temp.h('0c000000-0000-0000-0000-0000000000a7')::text);
select set_config('request.jwt.claims', '', false); select set_config('request.jwt.claim.sub', '', false);
update project_tasks set time_spent = 30*3600 where id = '0c000000-0000-0000-0000-0000000000a7';
select ttc('служебная правка без пользователя — как прислали (30 ч)', pg_temp.h('0c000000-0000-0000-0000-0000000000a7') = 30, pg_temp.h('0c000000-0000-0000-0000-0000000000a7')::text);
-- старт таймера — по часам базы: ни «16 ч назад», ни «через 10 минут» (часы устройства) не проходят
select pg_temp.as_('00000000-0000-0000-0000-0000000000c1');
update project_tasks set status = 'active', timer_started = now() - interval '16 hours' where id = '0c000000-0000-0000-0000-0000000000b1';
update project_tasks set status = 'active', timer_started = now() + interval '10 minutes' where id = '0c000000-0000-0000-0000-0000000000c2';
select ttc('таймер запущен «16 ч назад» — время старта по часам базы (сейчас)',
  (select abs(extract(epoch from (timer_started - now()))) < 2 from project_tasks where id = '0c000000-0000-0000-0000-0000000000b1'));
select ttc('таймер запущен «через 10 минут» (часы спешат) — время старта по часам базы (сейчас)',
  (select abs(extract(epoch from (timer_started - now()))) < 2 from project_tasks where id = '0c000000-0000-0000-0000-0000000000c2'));
select set_config('request.jwt.claims', '', false); select set_config('request.jwt.claim.sub', '', false);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
rollback;
