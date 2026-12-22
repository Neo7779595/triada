-- Трудозатраты задач проектов: отрезок не длиннее 16 ч (миграция 20261222180000_task_time_cap). Всё — в транзакции.
-- На бумаге: задача A — отрезки 3 ч, 60 ч (выходные), 2 ч; time_spent 65 ч → журнал 3 + 16 + 2 = 21 ч, time_spent 21 ч;
--   задача B — отрезок 5 ч, time_spent 8 ч → пересчёт по журналу только вниз: 8 ч > 5 ч → 5 ч;
--   задача C — без журнала, time_spent 40 ч → не трогаем (отрезков не знаем);
--   дело агентства D (без проекта) с отрезком 20 ч в журнале — не трогаем; резерв: 1 отрезок (60 ч) и 2 задачи (A 65 ч, B 8 ч).
-- Повторный запуск миграции ничего не меняет.
-- Имя test_tariffs_* — чтобы идти после test_presentations (_results — оттуда).
begin;
create or replace function public.ttc(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
truncate public._results;
insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000c1', 'DeTroyd Smart');
insert into projects (id, agency_id, name) values ('0b000000-0000-0000-0000-0000000000c1', 'a1000000-0000-0000-0000-0000000000c1', 'DeTroyd System');
insert into project_tasks (id, project_id, title, status, time_spent) values
  ('0c000000-0000-0000-0000-0000000000a1', '0b000000-0000-0000-0000-0000000000c1', 'A', 'done', 65*3600),
  ('0c000000-0000-0000-0000-0000000000b1', '0b000000-0000-0000-0000-0000000000c1', 'B', 'done', 8*3600),
  ('0c000000-0000-0000-0000-0000000000c2', '0b000000-0000-0000-0000-0000000000c1', 'C', 'done', 40*3600);
insert into project_tasks (id, agency_id, title, status, time_spent) values
  ('0c000000-0000-0000-0000-0000000000d1', 'a1000000-0000-0000-0000-0000000000c1', 'D', 'done', 20*3600);
insert into time_logs (id, project_id, task_id, kind, seconds, started_at) values
  ('1f000000-0000-0000-0000-0000000000a1', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a1', 'work', 3*3600, '2026-12-01 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000a2', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a1', 'work', 60*3600, '2026-12-05 18:00+05'),
  ('1f000000-0000-0000-0000-0000000000a3', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000a1', 'work', 2*3600, '2026-12-08 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000b1', '0b000000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000b1', 'work', 5*3600, '2026-12-02 10:00+05'),
  ('1f000000-0000-0000-0000-0000000000d1', null, '0c000000-0000-0000-0000-0000000000d1', 'work', 20*3600, '2026-12-03 10:00+05');
delete from public._bak_task_time_20261222;
create temp table d0 as select (select time_spent from project_tasks where id = '0c000000-0000-0000-0000-0000000000d1') ts, (select seconds from time_logs where id = '1f000000-0000-0000-0000-0000000000d1') sec;
\ir ../../supabase/migrations/20261222180000_task_time_cap.sql
create temp table r1 as select id, time_spent from project_tasks where id::text like '0c000000-0000-0000-0000-0000000000%';
\ir ../../supabase/migrations/20261222180000_task_time_cap.sql
select ttc('отрезок 60 ч (выходные) в журнале урезан до 16 ч; 3 ч и 2 ч — как были',
  (select string_agg(seconds/3600 || '', ',' order by started_at) = '3,16,2' from time_logs where task_id = '0c000000-0000-0000-0000-0000000000a1'),
  (select string_agg(seconds/3600 || '', ',' order by started_at) from time_logs where task_id = '0c000000-0000-0000-0000-0000000000a1'));
select ttc('у задачи A вместо 65 ч — 21 ч (3 + 16 + 2)', (select time_spent = 21*3600 from project_tasks where id = '0c000000-0000-0000-0000-0000000000a1'),
  (select (time_spent/3600)::text from project_tasks where id = '0c000000-0000-0000-0000-0000000000a1'));
select ttc('у задачи B — по журналу 5 ч (было 8 ч)', (select time_spent = 5*3600 from project_tasks where id = '0c000000-0000-0000-0000-0000000000b1'));
select ttc('задачу C без журнала не трогаем — 40 ч', (select time_spent = 40*3600 from project_tasks where id = '0c000000-0000-0000-0000-0000000000c2'));
select ttc('дело агентства D (без проекта) не трогаем: его время и отрезок 20 ч — как до миграции',
  (select (select time_spent from project_tasks where id = '0c000000-0000-0000-0000-0000000000d1') is not distinct from d0.ts
      and (select seconds from time_logs where id = '1f000000-0000-0000-0000-0000000000d1') = 20*3600 and d0.sec = 20*3600 from d0),
  (select d0.ts::text || ' / ' || coalesce(d0.sec::text, '∅') from d0));
select ttc('в резерве прежние значения: отрезок 60 ч, задача A 65 ч, задача B 8 ч',
  (select string_agg(kind || ':' || (val/3600), ',' order by kind, val) = 'log:60,task:8,task:65' from public._bak_task_time_20261222),
  (select string_agg(kind || ':' || (val/3600), ',' order by kind, val) from public._bak_task_time_20261222));
select ttc('повторный запуск ничего не меняет', not exists (select 1 from r1 join project_tasks t using (id) where t.time_spent <> r1.time_spent));
set role authenticated;
select ttc('резерв закрыт от кабинета', (select count(*) = 0 from information_schema.role_table_grants where table_name = '_bak_task_time_20261222' and grantee in ('anon','authenticated')));
reset role;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
rollback;
