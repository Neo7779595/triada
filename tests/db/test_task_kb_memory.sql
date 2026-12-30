-- Память агентства: итог собирается сам, один на период, переживает удаление проекта; деньги и чужие проекты закрыты.
create or replace function public.t42(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t42(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when u = '' then '' else '00000000-0000-0000-0000-0000000042' || u end, false),
  set_config('request.jwt.claims', case when u = '' then '' else '{"sub":"00000000-0000-0000-0000-0000000042' || u || '"}' end, false); $$;
create or replace function pg_temp.d(n int) returns date language sql as $$ select (now() at time zone 'Asia/Tashkent')::date + n $$;
create or replace function pg_temp.p(n int) returns uuid language sql as $$ select ('b4200000-0000-0000-0000-00000000000' || n)::uuid $$;
insert into agencies (id, name) values ('a4200000-0000-0000-0000-000000000001', 'DeTroyd Smart'), ('a4200000-0000-0000-0000-000000000002', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, full_name, permissions) values
  ('00000000-0000-0000-0000-0000000042a1', 'a4200000-0000-0000-0000-000000000001', 'agency_owner', 'Нур-Ислам', '{}'),
  ('00000000-0000-0000-0000-0000000042a2', 'a4200000-0000-0000-0000-000000000001', 'member', 'Мираншах', '{"kb":{"view":true,"edit":true},"projects":{"view":true,"edit":true,"scope":"assigned"}}'),
  ('00000000-0000-0000-0000-0000000042a3', 'a4200000-0000-0000-0000-000000000001', 'member', 'Стажёр', '{"kb":{"view":true},"finance":{"view":true},"projects":{"view":true}}'),
  ('00000000-0000-0000-0000-0000000042a4', 'a4200000-0000-0000-0000-000000000001', 'member', 'Ассистент', '{"projects":{"view":true}}'),
  ('00000000-0000-0000-0000-0000000042b1', 'a4200000-0000-0000-0000-000000000002', 'agency_owner', 'Шеф', '{}');
insert into projects (id, agency_id, name, status, service, category, mrr, cost) values
  (pg_temp.p(1), 'a4200000-0000-0000-0000-000000000001', 'DeTroyd System', 'active', 'SMM', 'Медицина', 9000000, 4000000),
  (pg_temp.p(2), 'a4200000-0000-0000-0000-000000000001', 'DTR SYSTEM', 'active', 'Таргет', 'Мебель', 5000000, 2000000);
insert into project_members (project_id, member_id) values (pg_temp.p(1), '00000000-0000-0000-0000-0000000042a2');
insert into project_services (project_id, service, mrr, cost, status) values (pg_temp.p(1), 'SMM', 9000000, 4000000, 'active'), (pg_temp.p(1), 'Таргет', 3000000, 1000000, 'closed');
insert into project_contracts (project_id, start_date, end_date) values (pg_temp.p(1), pg_temp.d(-40), pg_temp.d(-10));
-- три этапа: в срок, на 3 дня позже, не закрыт и просрочен
insert into project_stages (id, project_id, name, status, idx, due_date, completed_at) values
  ('c4200000-0000-0000-0000-000000000001', pg_temp.p(1), 'Стратегия', 'done', 0, pg_temp.d(-30), pg_temp.d(-30)::timestamptz + interval '12 hours'),
  ('c4200000-0000-0000-0000-000000000002', pg_temp.p(1), 'Съёмка', 'done', 1, pg_temp.d(-20), pg_temp.d(-17)::timestamptz + interval '12 hours'),
  ('c4200000-0000-0000-0000-000000000003', pg_temp.p(1), 'Отчёт', 'active', 2, pg_temp.d(-5), null);
insert into project_stages (id, project_id, name, status, idx) values ('c4200000-0000-0000-0000-000000000009', pg_temp.p(2), 'Чужой', 'active', 0);
insert into project_tasks (project_id, title, status, time_spent, completed_at) values (pg_temp.p(1), 'а', 'done', 7200, now() - interval '9 days'), (pg_temp.p(1), 'б', 'done', 3600, now() - interval '8 days'), (pg_temp.p(1), 'в', 'active', 1800, null);
insert into reports (project_id, title, kind, published_at) values (pg_temp.p(1), 'Отчёт', 'SMM', now() - interval '3 days');
set role authenticated;
select pg_temp.as_user('a2');
insert into kb_delays (project_id, stage_id, stage_name, due_date, done_at, why) values (pg_temp.p(1), 'c4200000-0000-0000-0000-000000000002', 'Съёмка', pg_temp.d(-20), pg_temp.d(-17), 'client');
select t42('причина опоздания записана', (select count(*) from kb_delays) = 1);
do $$ begin
  begin insert into kb_delays (project_id, stage_id, due_date, done_at, why) values (pg_temp.p(2), 'c4200000-0000-0000-0000-000000000009', pg_temp.d(-3), pg_temp.d(-1), 'team'); perform t42('в закрытый проект причину не записать', false);
  exception when insufficient_privilege then perform t42('в закрытый проект причину не записать', true); end;
  begin insert into kb_delays (project_id, stage_id, due_date, done_at, why) values (pg_temp.p(1), 'c4200000-0000-0000-0000-000000000003', pg_temp.d(-1), pg_temp.d(-1), 'team'); perform t42('закрыли в срок — причины быть не может', false);
  exception when check_violation then perform t42('закрыли в срок — причины быть не может', true); end;
  begin insert into kb_delays (project_id, stage_id, due_date, done_at, why) values (pg_temp.p(1), 'c4200000-0000-0000-0000-000000000009', pg_temp.d(-3), pg_temp.d(-1), 'team'); perform t42('этап другого проекта в причину не вписать', false);
  exception when insufficient_privilege then perform t42('этап другого проекта в причину не вписать', true); end;
end $$;
-- завершение
select pg_temp.as_user('a1');
update projects set status = 'done' where id = pg_temp.p(1);
create temp table s as select * from kb_summaries where project_id = pg_temp.p(1);
select t42('завершили проект — появился один итог', (select count(*) = 1 and min(kind) = 'close' and min(cycle_no) = 1 from s));
select t42('срок по договору и день закрытия', (select period_start = pg_temp.d(-40) and period_end = pg_temp.d(-10) and closed_on = pg_temp.d(0) from s));
select t42('этапов 3, с опозданием 2, задач 2 из 3, часов 3,5, отчётов 1', (select jsonb_array_length(facts->'stages') = 3 and facts->>'late' = '2' and facts->>'tasks' = '3' and facts->>'tasks_done' = '2' and (facts->>'hours')::numeric = 3.5 and facts->>'reports' = '1' from s), (select facts::text from s));
select t42('имя, услуга, сфера, команда и причина внутри', (select facts->>'name' = 'DeTroyd System' and facts->>'service' = 'SMM' and facts->>'sphere' = 'Медицина' and facts->'team' = '["Мираншах"]' and facts->'why' = '{"client":1}' from s));
select t42('денег в самом итоге нет', (select facts::text !~ '9000000|4000000' from s));
select t42('деньги отдельно: закрытая услуга не в счёт', (select mrr = 9000000 and cost = 4000000 from kb_summary_money where summary_id = (select id from s)));
update projects set status = 'done', name = 'DeTroyd System' where id = pg_temp.p(1);
select t42('повторное сохранение второго итога не создаёт', (select count(*) from kb_summaries where project_id = pg_temp.p(1)) = 1);
-- сотрудник с доступом к проекту
select pg_temp.as_user('a2');
select t42('сотрудник видит итог своего проекта, денег не видит', (select count(*) from kb_summaries) = 1 and (select count(*) from kb_summary_money) = 0);
update kb_summaries set note = '  Клиент согласует съёмку три дня  ';
select t42('дописал вывод: автор и время ставит база', (select note = 'Клиент согласует съёмку три дня' and note_by = '00000000-0000-0000-0000-0000000042a2' and note_at is not null from kb_summaries));
do $$ begin begin update kb_summaries set facts = '{}'; perform t42('цифры итога руками не исправить', false); exception when insufficient_privilege then perform t42('цифры итога руками не исправить', true); end;
  begin insert into kb_summaries (agency_id, cycle_no, kind, closed_on) values ('a4200000-0000-0000-0000-000000000001', 9, 'close', current_date); perform t42('и свой итог не вписать', false); exception when insufficient_privilege then perform t42('и свой итог не вписать', true); end; end $$;
select pg_temp.as_user('a3');
select t42('с правом на «Финансы» деньги видны', (select count(*) from kb_summary_money) = 1);
with u as (update kb_summaries set note = 'x' returning 1) select t42('без права правки вывод не изменить', (select count(*) from u) = 0);
select pg_temp.as_user('a4');
select t42('кому раздел закрыт, итогов не видит', (select count(*) from kb_summaries) = 0 and (select count(*) from kb_lesson_hits) = 0);
select pg_temp.as_user('b1');
select t42('чужое агентство не видит ничего', (select count(*) from kb_summaries) = 0 and (select count(*) from kb_summary_money) = 0 and (select count(*) from kb_delays) = 0);
-- вернули в работу новым периодом: как tProjectRenew
select pg_temp.as_user('a1');
update projects set status = 'active', closed_at = null where id = pg_temp.p(1);
insert into project_cycles (project_id, cycle_no, period_start, period_end, snapshot, archived_at) values (pg_temp.p(1), 1, pg_temp.d(-40), pg_temp.d(-10),
  '{"stages":[{"name":"Стратегия","status":"done"}],"tasks":[{"status":"done","time_spent":7200},{"status":"done","time_spent":3600},{"status":"active","moved":true,"time_spent":1800}]}', now());
select t42('продлили — тот же итог, не второй, и вывод на месте', (select count(*) = 1 and min(kind) = 'cycle' and min(note) = 'Клиент согласует съёмку три дня' from kb_summaries where project_id = pg_temp.p(1)));
select t42('часы переехавшей задачи в прошлый период не входят: 3', (select (facts->>'hours')::numeric = 3 from kb_summaries where project_id = pg_temp.p(1)));
update projects set status = 'done' where id = pg_temp.p(1);
select t42('второе завершение — итог второго периода', (select string_agg(cycle_no || kind, ',' order by cycle_no) = '1cycle,2close' from kb_summaries where project_id = pg_temp.p(1)));
select t42('в нём только открытая задача и ни одного старого отчёта', (select facts->>'tasks' = '1' and facts->>'reports' = '0' from kb_summaries where project_id = pg_temp.p(1) and cycle_no = 2), (select facts::text from kb_summaries where project_id = pg_temp.p(1) and cycle_no = 2));
-- «пригодилось»
insert into kb_lessons (id, agency_id, title, body, todo, service, status) values ('d4200000-0000-0000-0000-000000000001', 'a4200000-0000-0000-0000-000000000001', 'Согласование', 'Ждали три дня', 'Просить ответ заранее', 'SMM', 'confirmed');
select pg_temp.as_user('a2');
insert into kb_lesson_hits (lesson_id, project_id) values ('d4200000-0000-0000-0000-000000000001', pg_temp.p(1));
select t42('«пригодилось» сохраняется с именем', (select by_id = '00000000-0000-0000-0000-0000000042a2' from kb_lesson_hits));
do $$ begin begin insert into kb_lesson_hits (lesson_id, project_id) values ('d4200000-0000-0000-0000-000000000001', pg_temp.p(1)); perform t42('второй раз на том же проекте не считается', false); exception when unique_violation then perform t42('второй раз на том же проекте не считается', true); end;
  begin insert into kb_lesson_hits (lesson_id, project_id) values ('d4200000-0000-0000-0000-000000000001', pg_temp.p(2)); perform t42('на закрытом проекте не отметить', false); exception when insufficient_privilege then perform t42('на закрытом проекте не отметить', true); end; end $$;
-- убрать можно свою отметку или с правом правки
select pg_temp.as_user('a1');
insert into kb_lesson_hits (lesson_id, project_id) values ('d4200000-0000-0000-0000-000000000001', pg_temp.p(2));
select pg_temp.as_user('a3');
with x as (delete from kb_lesson_hits returning 1) select t42('читатель чужую отметку не сотрёт', (select count(*) from x) = 0);
select pg_temp.as_user('a1');
with x as (delete from kb_lesson_hits where project_id = pg_temp.p(2) returning 1) select t42('кто правит раздел — сотрёт', (select count(*) from x) = 1);
reset role;
insert into kb_lesson_hits (lesson_id, project_id, by_id) values ('d4200000-0000-0000-0000-000000000001', pg_temp.p(2), '00000000-0000-0000-0000-0000000042a3');
set role authenticated;
select pg_temp.as_user('a3');
with x as (delete from kb_lesson_hits returning project_id) select t42('читатель свою отметку сотрёт, и только её', (select count(*) = 1 and bool_and(project_id = pg_temp.p(2)) from x));

-- опоздания: три случая ревью
reset role;
select pg_temp.as_user('');
insert into projects (id, agency_id, name, status, leads) values (pg_temp.p(3), 'a4200000-0000-0000-0000-000000000001', 'P3', 'active', '["00000000-0000-0000-0000-0000000042a3"]'), (pg_temp.p(4), 'a4200000-0000-0000-0000-000000000001', 'P4', 'active', null), (pg_temp.p(5), 'a4200000-0000-0000-0000-000000000001', 'P5', 'active', null), (pg_temp.p(6), 'a4200000-0000-0000-0000-000000000001', 'P6', 'active', null);
insert into project_stages (project_id, name, status, idx, due_date) values (pg_temp.p(3), 'срок после закрытия', 'active', 0, pg_temp.d(-10)), (pg_temp.p(3), 'опоздал', 'active', 1, pg_temp.d(-25));
update projects set status = 'done' where id = pg_temp.p(3);
update kb_summaries set closed_on = pg_temp.d(-20) where project_id = pg_temp.p(3);
update projects set status = 'active' where id = pg_temp.p(3);
insert into project_cycles (project_id, cycle_no, period_start, snapshot, archived_at) values (pg_temp.p(3), 1, pg_temp.d(-60), '{}', now());   -- даты договора поправили уже после завершения
select t42('закрыли, через 20 дней продлили: опоздал один этап, а не два; день закрытия прежний', (select count(*) = 1 and min(facts->>'late') = '1' and min(closed_on) = pg_temp.d(-20) from kb_summaries where project_id = pg_temp.p(3)), (select string_agg(facts->>'late', ',') from kb_summaries where project_id = pg_temp.p(3)));
select t42('менеджер из списка leads попал в команду', (select facts->'team' = '["Стажёр"]' from kb_summaries where project_id = pg_temp.p(3)));
insert into project_cycles (project_id, cycle_no, snapshot, archived_at) values (pg_temp.p(4), 1, '{}', now() - interval '30 days');
insert into project_stages (project_id, name, status, idx, due_date, completed_at) values (pg_temp.p(4), 'срок прошлого периода', 'done', 0, pg_temp.d(-50), now() - interval '1 day'), (pg_temp.p(4), 'опоздал сейчас', 'done', 1, pg_temp.d(-5), now() - interval '1 day');
insert into project_stages (project_id, name, status, idx, due_date) values (pg_temp.p(5), 'готов, дата неизвестна', 'done', 0, pg_temp.d(-50));
update projects set status = 'done' where id in (pg_temp.p(4), pg_temp.p(5));
select t42('срок прошлого периода — не опоздание этого', (select facts->>'late' = '1' from kb_summaries where project_id = pg_temp.p(4) and kind = 'close'));
select t42('готов без даты — не опоздание', (select facts->>'late' = '0' from kb_summaries where project_id = pg_temp.p(5)));
-- пустой проект продлевается без снимка
insert into project_contracts (project_id, start_date, end_date) values (pg_temp.p(6), pg_temp.d(-60), pg_temp.d(-30));
update projects set status = 'done' where id = pg_temp.p(6);
update kb_summaries set note = 'первый' where project_id = pg_temp.p(6);
update projects set status = 'active' where id = pg_temp.p(6);
update project_contracts set start_date = pg_temp.d(-29), end_date = pg_temp.d(1) where project_id = pg_temp.p(6);
update projects set status = 'done' where id = pg_temp.p(6);
select t42('пустой проект продлили и завершили снова: прошлый итог цел, новый рядом', (select string_agg(cycle_no || note || period_start, ',' order by cycle_no) = '1первый' || pg_temp.d(-60) || ',2' || pg_temp.d(-29) from kb_summaries where project_id = pg_temp.p(6)), (select string_agg(cycle_no || note || period_start, ',' order by cycle_no) from kb_summaries where project_id = pg_temp.p(6)));
update projects set status = 'active' where id = pg_temp.p(6);
insert into project_cycles (project_id, cycle_no, period_start, period_end, snapshot, archived_at) values (pg_temp.p(6), 1, pg_temp.d(-29), pg_temp.d(1), '{}', now());
select t42('его первый снимок ложится во второй итог, а не поверх первого', (select string_agg(cycle_no || kind, ',' order by cycle_no) = '1close,2cycle' from kb_summaries where project_id = pg_temp.p(6)));
-- давний период: денег не знаем
select kb_summary_write(pg_temp.p(2), 7, 'cycle', '{}', null, null, now() - interval '90 days', false);
select t42('у периода, собранного задним числом, денег нет', (select count(*) = 1 from kb_summaries where project_id = pg_temp.p(2)) and not exists (select 1 from kb_summary_money m join kb_summaries s on s.id = m.summary_id where s.project_id = pg_temp.p(2)));
delete from kb_summaries where project_id in (pg_temp.p(2), pg_temp.p(3), pg_temp.p(4), pg_temp.p(5), pg_temp.p(6));

-- удаление проекта и ошибка внутри сборки
reset role;
select pg_temp.as_user('');
delete from projects where id = pg_temp.p(1);
select t42('проект удалили — оба итога остались, имя внутри', (select count(*) = 2 and bool_and(project_id is null) and min(facts->>'name') = 'DeTroyd System' from kb_summaries where agency_id = 'a4200000-0000-0000-0000-000000000001'));
set role authenticated;
select pg_temp.as_user('a2');
select t42('итог удалённого проекта сотруднику с частью проектов не виден', (select count(*) from kb_summaries) = 0);
select pg_temp.as_user('a1');
select t42('владельцу виден', (select count(*) from kb_summaries) = 2);
reset role;
alter table kb_summary_money rename to kb_summary_money_x;
update projects set status = 'done' where id = pg_temp.p(2);
select t42('сборка итога упала — проект всё равно завершён', (select status = 'done' from projects where id = pg_temp.p(2)) and not exists (select 1 from kb_summaries where project_id = pg_temp.p(2)));
alter table kb_summary_money_x rename to kb_summary_money;
select t42('гостю всё закрыто', not has_table_privilege('anon', 'public.kb_summaries', 'select') and not has_table_privilege('anon', 'public.kb_delays', 'select') and not has_function_privilege('authenticated', 'public.kb_summary_write(uuid,int,text,jsonb,date,date,timestamptz,boolean)', 'execute'));
select t42('правило заморозки стоит на всех новых таблицах', (select count(*) = 4 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'agency_frozen_guard' and c.relname in ('kb_summaries', 'kb_summary_money', 'kb_delays', 'kb_lesson_hits')));
-- доска агентства завелась вместе с задачами: не убрать — помешает соседним проверкам
delete from project_tasks where project_id::text like 'b4200000%'; delete from project_stages where project_id::text like 'b4200000%'; delete from project_members where project_id::text like 'b4200000%'; delete from reports where project_id::text like 'b4200000%';
delete from planner_board_columns where agency_id::text like 'a4200000%';
delete from kb_summaries where agency_id::text like 'a4200000%'; delete from kb_lessons where agency_id::text like 'a4200000%'; delete from projects where agency_id::text like 'a4200000%'; delete from profiles where id::text like '%0000000042__'; delete from agencies where id::text like 'a4200000%';
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else coalesce(' — ' || got, '') end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
