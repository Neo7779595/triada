-- Планёрка — повтор у дел агентства (миграция 20261214130000_planner_ops_recur).
-- Агентство CD (DeTroyd Smart): владелец Нур-Ислам (cd01), PM Худойберди (cd02), сотрудник Мираншах (cd03), сотрудник Худойберди (cd04).
-- Посчитано на бумаге: 7 января 2030 — понедельник; «каждую неделю по понедельникам» → следующий раз 14 января 2030;
-- «каждый день до 1 февраля», срок 1 февраля → следующего раза нет (2 февраля позже «до»).
-- Берёт _results и refused из test_presentations.sql. Правила доступа к делам агентства (tasks_agency_*) — из миграции 20261214100000;
-- test_task_planner_ops.sql в конце выключает RLS на project_tasks — здесь весь сценарий идёт с включённой, как в боевой базе.

create or replace function public.t33(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t33(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
-- что лежит в базе «изнутри», без правил доступа
create or replace function public.t33_task(p_title text, p_due date) returns public.project_tasks language sql security definer as
  $$ select * from public.project_tasks where title = p_title and due_date = p_due and agency_id = 'a1000000-0000-0000-0000-0000000000cd' order by created_at desc limit 1 $$;
create or replace function public.t33_n(p_title text) returns int language sql security definer as
  $$ select count(*)::int from public.project_tasks where title = p_title and agency_id = 'a1000000-0000-0000-0000-0000000000cd' $$;
create or replace function public.t33_cname(p_id uuid) returns text language sql security definer as
  $$ select name from public.planner_board_columns where id = p_id $$;
grant execute on function public.t33_task(text, date), public.t33_n(text), public.t33_cname(uuid) to authenticated;
create or replace function public.t33_err(q text) returns text language plpgsql as $f$
begin execute q; return 'ok'; exception when others then return sqlerrm; end $f$;
grant execute on function public.t33_err(text) to authenticated;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000cd', 'DeTroyd Smart');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000cd01', 'a1000000-0000-0000-0000-0000000000cd', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000cd02', 'a1000000-0000-0000-0000-0000000000cd', 'member', '{}', false, true, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000cd03', 'a1000000-0000-0000-0000-0000000000cd', 'member', '{}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000cd04', 'a1000000-0000-0000-0000-0000000000cd', 'member', '{}', false, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000cd05', 'a1000000-0000-0000-0000-0000000000cd', 'member', '{}', true, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000cd06', 'a1000000-0000-0000-0000-0000000000cd', 'client', '{}', false, false, null, 'Нур-Ислам');
insert into projects (id, agency_id, name, client_id, lead_id, leads) values
  ('cdc00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000cd', 'DTR SYSTEM', null, null, '[]');

alter table public.project_tasks enable row level security;
-- общий расчёт повтора (planner_recur_next, planner_recur_ok — им пользуются дела агентства): проверки перенесены из
-- прежнего test_task_planner_recur.sql на этапе 6г; считает служба (от имени базы), клиент их сам не зовёт
create or replace function pg_temp.nx(r text, due text, today text) returns text language sql as
  $$ select coalesce(public.planner_recur_next(r::jsonb, due::date, today::date)::text, 'null') $$;

-- ── следующая дата: первая дата графика после max(срок, сегодня)
select t33('каждый день, сделано в срок 10.12 → 11.12',            pg_temp.nx('{"freq":"daily"}', '2026-12-10', '2026-12-10') = '2026-12-11', pg_temp.nx('{"freq":"daily"}', '2026-12-10', '2026-12-10'));
select t33('каждый день, срок 08.12, сделано 10.12 → 11.12 (пропущенные не копятся)', pg_temp.nx('{"freq":"daily"}', '2026-12-08', '2026-12-10') = '2026-12-11', pg_temp.nx('{"freq":"daily"}', '2026-12-08', '2026-12-10'));
select t33('каждые 3 дня от 01.12 (01, 04, 07, 10, 13), сделано 10.12 → 13.12', pg_temp.nx('{"freq":"daily","every":3}', '2026-12-01', '2026-12-10') = '2026-12-13', pg_temp.nx('{"freq":"daily","every":3}', '2026-12-01', '2026-12-10'));
select t33('каждые 2 дня, срок 15.12, сделано раньше (10.12) → 17.12', pg_temp.nx('{"freq":"daily","every":2}', '2026-12-15', '2026-12-10') = '2026-12-17', pg_temp.nx('{"freq":"daily","every":2}', '2026-12-15', '2026-12-10'));
select t33('по будням: пт 11.12 → пн 14.12',                         pg_temp.nx('{"freq":"weekdays"}', '2026-12-11', '2026-12-11') = '2026-12-14', pg_temp.nx('{"freq":"weekdays"}', '2026-12-11', '2026-12-11'));
select t33('по будням: срок ср 09.12, сделано чт 10.12 → пт 11.12', pg_temp.nx('{"freq":"weekdays"}', '2026-12-09', '2026-12-10') = '2026-12-11', pg_temp.nx('{"freq":"weekdays"}', '2026-12-09', '2026-12-10'));
select t33('по понедельникам: срок пн 07.12, закрыли в ср 09.12 → пн 14.12', pg_temp.nx('{"freq":"weekly","days":[1]}', '2026-12-07', '2026-12-09') = '2026-12-14', pg_temp.nx('{"freq":"weekly","days":[1]}', '2026-12-07', '2026-12-09'));
select t33('пн и ср: срок пн 14.12, сделано раньше → ср 16.12',     pg_temp.nx('{"freq":"weekly","days":[1,3]}', '2026-12-14', '2026-12-10') = '2026-12-16', pg_temp.nx('{"freq":"weekly","days":[1,3]}', '2026-12-14', '2026-12-10'));
select t33('пятница раз в 2 недели от пт 11.12 → 25.12, а не 18.12', pg_temp.nx('{"freq":"weekly","every":2,"days":[5]}', '2026-12-11', '2026-12-11') = '2026-12-25', pg_temp.nx('{"freq":"weekly","every":2,"days":[5]}', '2026-12-11', '2026-12-11'));
select t33('по понедельникам через год: пн 28.12.2026 → пн 04.01.2027', pg_temp.nx('{"freq":"weekly","days":[1]}', '2026-12-28', '2026-12-28') = '2027-01-04', pg_temp.nx('{"freq":"weekly","days":[1]}', '2026-12-28', '2026-12-28'));
select t33('31-го числа: 31.01.2027 → 28.02.2027 (нет 31-го — последний день)', pg_temp.nx('{"freq":"monthly","day":31}', '2027-01-31', '2027-01-31') = '2027-02-28', pg_temp.nx('{"freq":"monthly","day":31}', '2027-01-31', '2027-01-31'));
select t33('31-го числа: после 28.02 — снова 31-е: 31.03.2027',     pg_temp.nx('{"freq":"monthly","day":31}', '2027-02-28', '2027-02-28') = '2027-03-31', pg_temp.nx('{"freq":"monthly","day":31}', '2027-02-28', '2027-02-28'));
select t33('15-го раз в 3 месяца от 15.12.2026, сделано 01.02.2027 → 15.03.2027', pg_temp.nx('{"freq":"monthly","every":3,"day":15}', '2026-12-15', '2027-02-01') = '2027-03-15', pg_temp.nx('{"freq":"monthly","every":3,"day":15}', '2026-12-15', '2027-02-01'));
select t33('раз в год 29.02: 29.02.2028 → 28.02.2029',              pg_temp.nx('{"freq":"yearly","month":2,"day":29}', '2028-02-29', '2028-02-29') = '2029-02-28', pg_temp.nx('{"freq":"yearly","month":2,"day":29}', '2028-02-29', '2028-02-29'));
select t33('раз в год 10.12, сделано 01.03.2027 → 10.12.2027',      pg_temp.nx('{"freq":"yearly","month":12,"day":10}', '2026-12-10', '2027-03-01') = '2027-12-10', pg_temp.nx('{"freq":"yearly","month":12,"day":10}', '2026-12-10', '2027-03-01'));
select t33('по понедельникам раз в 2 недели от пн 02.11, сделано 10.12: 02.11, 16.11, 30.11, 14.12 → 14.12 (07.12 — не та неделя)',
  pg_temp.nx('{"freq":"weekly","every":2,"days":[1]}', '2026-11-02', '2026-12-10') = '2026-12-14', pg_temp.nx('{"freq":"weekly","every":2,"days":[1]}', '2026-11-02', '2026-12-10'));
select t33('«до 10.12» и следующая 11.12 — повтор закончился',      pg_temp.nx('{"freq":"daily","until":"2026-12-10"}', '2026-12-10', '2026-12-10') = 'null', pg_temp.nx('{"freq":"daily","until":"2026-12-10"}', '2026-12-10', '2026-12-10'));
select t33('«до 11.12» — 11.12 ещё можно',                          pg_temp.nx('{"freq":"daily","until":"2026-12-11"}', '2026-12-10', '2026-12-10') = '2026-12-11', pg_temp.nx('{"freq":"daily","until":"2026-12-11"}', '2026-12-10', '2026-12-10'));

-- ── правило: мусор не принимается
select t33('правила-мусор не проходят: hourly, неделя без дней, день 0, дубли дней, every 0, 400 дней, 32-е, 30.02, лишний ключ, 13-й месяц в until, «;» в tz, будни через 2',
  not public.planner_recur_ok('{"freq":"hourly"}') and not public.planner_recur_ok('{"freq":"weekly"}')
  and not public.planner_recur_ok('{"freq":"weekly","days":[0]}') and not public.planner_recur_ok('{"freq":"weekly","days":[1,1]}')
  and not public.planner_recur_ok('{"freq":"daily","every":0}') and not public.planner_recur_ok('{"freq":"daily","every":400}')
  and not public.planner_recur_ok('{"freq":"monthly","day":32}') and not public.planner_recur_ok('{"freq":"yearly","month":2,"day":30}')
  and not public.planner_recur_ok('{"freq":"daily","x":1}') and not public.planner_recur_ok('{"freq":"daily","until":"2026-13-01"}')
  and not public.planner_recur_ok('{"freq":"daily","tz":"Asia/Tashkent;drop"}') and not public.planner_recur_ok('{"freq":"weekdays","every":2}'));
select t33('правильные проходят: каждые 2 дня, пн-ср-пт, 31-го, 29.02, до даты, с поясом',
  public.planner_recur_ok('{"freq":"daily","every":2}') and public.planner_recur_ok('{"freq":"weekly","days":[1,3,5]}')
  and public.planner_recur_ok('{"freq":"monthly","day":31}') and public.planner_recur_ok('{"freq":"yearly","month":2,"day":29}')
  and public.planner_recur_ok('{"freq":"daily","until":"2027-01-01","tz":"Asia/Tashkent"}'));
select t33('функцию расчёта даты клиент сам не вызывает', (select not has_function_privilege('authenticated', 'public.planner_recur_next(jsonb,date,date)', 'execute')));

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000cd01');
select count(*) from planner_board_ensure();
insert into planner_directions (agency_id, name, idx) values ('a1000000-0000-0000-0000-0000000000cd', 'Банк', 0);

-- 1. владелец ставит Мираншаху еженедельное дело
insert into project_tasks (title, description, subtasks, attachments, assignee_id, assignees, direction_id, visibility, priority, due_date, due_time, recur)
values ('Сверить акт с банком', 'Акт сверки за неделю', '[{"title":"Запросить акт","done":true},{"title":"Сравнить с журналом","done":false}]',
        '[{"type":"link","url":"https://docs.google.com/spreadsheets/d/x","name":"Google Таблица"}]',
        '00000000-0000-0000-0000-00000000cd03', '["00000000-0000-0000-0000-00000000cd03"]',
        (select id from planner_directions where name = 'Банк' and agency_id = 'a1000000-0000-0000-0000-0000000000cd'),
        'participants', 'important', '2030-01-07', '10:00', '{"freq":"weekly","days":[1]}');
select t33('повтор у дела агентства записан', (select recur = '{"freq":"weekly","days":[1]}' from t33_task('Сверить акт с банком', '2030-01-07')));

-- 1б. клиент и не участник закрыть чужое скрытое дело не могут — и следующего раза от них нет
select pg_temp.as_('00000000-0000-0000-0000-00000000cd06');
select t33('клиент закрыть дело не может', affected($q$update project_tasks set status = 'done' where title = 'Сверить акт с банком'$q$) = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000cd04');
select t33('Худойберди (не участник) закрыть скрытое дело не может', affected($q$update project_tasks set status = 'done' where title = 'Сверить акт с банком'$q$) = 0
  and t33_n('Сверить акт с банком') = 1);

-- 2. Мираншах (исполнитель) закрывает — следующий раз появился сам
select pg_temp.as_('00000000-0000-0000-0000-00000000cd03');
update project_tasks set status = 'done' where title = 'Сверить акт с банком' and due_date = '2030-01-07';
select t33('«Готово» — следующий раз на 14 января 2030, в Inbox, «Ожидание», в то же время',
  (select status = 'wait' and t33_cname(board_column_id) = 'Inbox' and due_time = '10:00' from t33_task('Сверить акт с банком', '2030-01-14')),
  (select coalesce(status || ' · ' || t33_cname(board_column_id) || ' · ' || due_time, '∅') from t33_task('Сверить акт с банком', '2030-01-14')));
select t33('следующий раз — то же дело: описание, материалы, исполнитель, направление, «кто видит», приоритет, повтор; автор — владелец',
  (select n.description = o.description and n.attachments = o.attachments and n.assignees = o.assignees and n.assignee_id = o.assignee_id
          and n.direction_id = o.direction_id and n.visibility = 'participants' and n.priority = 'important' and n.recur = o.recur
          and n.created_by = '00000000-0000-0000-0000-00000000cd01'
     from t33_task('Сверить акт с банком', '2030-01-14') n, t33_task('Сверить акт с банком', '2030-01-07') o));
select t33('подзадачи в следующем разе — не отмечены',
  (select subtasks = '[{"title":"Запросить акт","done":false},{"title":"Сравнить с журналом","done":false}]' from t33_task('Сверить акт с банком', '2030-01-14')),
  (select subtasks::text from t33_task('Сверить акт с банком', '2030-01-14')));
select t33('исходное дело — в «Готово» и знает свой следующий раз',
  (select o.status = 'done' and o.recur_next = n.id and n.recur_auto from t33_task('Сверить акт с банком', '2030-01-07') o, t33_task('Сверить акт с банком', '2030-01-14') n));
select pg_temp.as_('00000000-0000-0000-0000-00000000cd04');
select t33('Худойберди (не участник) следующий раз скрытого дела не видит', (select count(*) = 0 from project_tasks where title = 'Сверить акт с банком'),
  (select count(*)::text from project_tasks where title = 'Сверить акт с банком'));
select pg_temp.as_('00000000-0000-0000-0000-00000000cd03');
select t33('Мираншах (исполнитель) видит и исходное, и следующий раз', (select count(*) = 2 from project_tasks where title = 'Сверить акт с банком'),
  (select count(*)::text from project_tasks where title = 'Сверить акт с банком'));

-- 3. вернули из «Готово» — нетронутый следующий раз убран
select pg_temp.as_('00000000-0000-0000-0000-00000000cd03');
update project_tasks set status = 'active' where title = 'Сверить акт с банком' and due_date = '2030-01-07';
select t33('вернули в работу — нетронутый следующий раз убран, ссылка на него сброшена',
  t33_n('Сверить акт с банком') = 1 and (select recur_next is null from t33_task('Сверить акт с банком', '2030-01-07')), t33_n('Сверить акт с банком')::text);

-- 4. следующий раз тронули — при возврате остаётся
update project_tasks set status = 'done' where title = 'Сверить акт с банком' and due_date = '2030-01-07';
update project_tasks set description = 'Акт сверки за неделю и выписка' where title = 'Сверить акт с банком' and due_date = '2030-01-14';
select t33('следующий раз поправили — он больше не «созданный сам»', (select not recur_auto from t33_task('Сверить акт с банком', '2030-01-14')));
update project_tasks set status = 'active' where title = 'Сверить акт с банком' and due_date = '2030-01-07';
select t33('вернули исходное в работу — поправленный следующий раз остаётся', t33_n('Сверить акт с банком') = 2, t33_n('Сверить акт с банком')::text);
select t33('ссылку на следующий раз и метку «создан сам» прислать нельзя — база держит свои',
  (select coalesce(t33_err($q$update project_tasks set recur_next = gen_random_uuid(), recur_auto = true where title = 'Сверить акт с банком' and due_date = '2030-01-14'$q$), '') = 'ok')
  and (select recur_next is null and not recur_auto from t33_task('Сверить акт с банком', '2030-01-14')));

-- 5. «до даты» — после неё следующего раза нет
select pg_temp.as_('00000000-0000-0000-0000-00000000cd01');
insert into project_tasks (title, assignee_id, assignees, visibility, due_date, recur)
values ('Закрыть кассу', '00000000-0000-0000-0000-00000000cd01', '["00000000-0000-0000-0000-00000000cd01"]', 'team', '2030-02-01', '{"freq":"daily","until":"2030-02-01"}');
update project_tasks set status = 'done' where title = 'Закрыть кассу';
select t33('«каждый день до 1 февраля», закрыли 1 февраля — следующего раза нет', t33_n('Закрыть кассу') = 1 and (select status = 'done' and recur_next is null from t33_task('Закрыть кассу', '2030-02-01')));

-- 6. у автора отняли право ставить дела коллегам — «Готово» проходит, следующий раз не создаётся
select pg_temp.as_('00000000-0000-0000-0000-00000000cd02');
insert into project_tasks (title, assignee_id, assignees, visibility, due_date, recur)
values ('Продлить домен', '00000000-0000-0000-0000-00000000cd03', '["00000000-0000-0000-0000-00000000cd03"]', 'team', '2030-03-01', '{"freq":"monthly","day":1}');
reset role; update profiles set is_pm = false where id = '00000000-0000-0000-0000-00000000cd02'; set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000cd03');
update project_tasks set status = 'done' where title = 'Продлить домен';
select t33('PM больше не PM: Мираншах закрывает его дело — «Готово» записано, следующего раза нет',
  t33_n('Продлить домен') = 1 and (select status = 'done' and recur_next is null from t33_task('Продлить домен', '2030-03-01')), t33_n('Продлить домен')::text);

-- 6б. автора-директора уволили — следующий раз от его имени не создаётся
select pg_temp.as_('00000000-0000-0000-0000-00000000cd05');
insert into project_tasks (title, assignee_id, assignees, visibility, due_date, recur)
values ('Сдать отчёт в банк', '00000000-0000-0000-0000-00000000cd03', '["00000000-0000-0000-0000-00000000cd03"]', 'participants', '2030-04-01', '{"freq":"daily"}');
reset role; update profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000cd05'; set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000cd03');
update project_tasks set status = 'done' where title = 'Сдать отчёт в банк';
select t33('директора уволили: Мираншах закрывает его дело — «Готово» записано, следующего раза от уволенного нет',
  t33_n('Сдать отчёт в банк') = 1 and (select status = 'done' and recur_next is null from t33_task('Сдать отчёт в банк', '2030-04-01')), t33_n('Сдать отчёт в банк')::text);

-- 6в. следующий раз уже есть — второй не плодится
update project_tasks set status = 'done' where title = 'Сверить акт с банком' and due_date = '2030-01-07';
select t33('ещё раз «Готово» — следующий раз на 14 января уже есть (поправленный), второй не создаётся', t33_n('Сверить акт с банком') = 2, t33_n('Сверить акт с банком')::text);

-- 7. повтор — только у дел агентства, и только правильный
select pg_temp.as_('00000000-0000-0000-0000-00000000cd01');
select t33('у задачи проекта повтора нет', refused($q$insert into project_tasks (project_id, title, recur) values ('cdc00000-0000-0000-0000-000000000001', 'Отчёт', '{"freq":"daily"}')$q$));
select t33('повтор без срока не записывается — следующий раз не от чего считать', refused($q$insert into project_tasks (title, visibility, recur) values ('Обед', 'team', '{"freq":"daily"}')$q$));
select t33('непонятное правило повтора не записывается', refused($q$insert into project_tasks (title, visibility, due_date, recur) values ('Обед', 'team', '2030-01-07', '{"freq":"hourly"}')$q$));
reset role; alter table public.project_tasks disable row level security;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
