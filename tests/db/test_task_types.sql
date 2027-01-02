-- Типы задач и точный учёт времени: кто видит и правит, подбор по названию, журналы, забытый таймер, норма.
truncate public._results;
create or replace function public.t_or(name text, ok boolean, got text default null) returns void language sql security definer as
  $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_or(text, boolean, text) to authenticated, anon;
create or replace function pg_temp.as_(uid text) returns void language sql as $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function pg_temp.er(q text) returns text language plpgsql as $f$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $f$;
-- «прошло N минут»: сдвигаем в прошлое всё, что у задачи открыто; так часы базы остаются настоящими
create or replace function pg_temp.ago(p uuid, m int) returns void language plpgsql as $f$ begin
  perform set_config('session_replication_role', 'replica', true);
  update public.project_tasks set timer_started = timer_started - make_interval(mins => m), review_started = review_started - make_interval(mins => m) where id = p;
  update public.task_spans set started_at = started_at - make_interval(mins => m), ended_at = ended_at - make_interval(mins => m) where task_id = p;
  update public.task_runs set started_at = started_at - make_interval(mins => m) where task_id = p;
  perform set_config('session_replication_role', 'origin', true); end $f$;
create or replace function pg_temp.tp(nm text) returns uuid language sql as $$ select id from public.task_types where agency_id = '0e530000-0000-0000-0000-000000000001' and name = nm and archived_at is null $$;
create or replace function pg_temp.st(p uuid) returns text language sql as
  $$ select string_agg(state || ':' || coalesce(right(who::text, 1), '-') || ':' || round(extract(epoch from coalesce(ended_at, now()) - started_at) / 60) || ':' || coalesce(next, '…'), ' ' order by id) from public.task_spans where task_id = p $$;
create or replace function pg_temp.go(p uuid, patch jsonb) returns text language plpgsql as $f$ declare t public.project_tasks; begin
  select * into t from public.project_tasks where id = p;
  -- как кабинет: итог времени считает он, база проверяет
  if t.timer_started is not null then patch := patch || jsonb_build_object('time_spent', t.time_spent + least(57600, floor(extract(epoch from now() - t.timer_started)))::int); end if;
  patch := patch || jsonb_build_object('timer_started', case when patch->>'status' = 'active' then now()::text else '' end);
  return pg_temp.er(format('select public.update_project_task(%L, %L)', p, patch)); end $f$;

insert into agencies (id, name) values ('0e530000-0000-0000-0000-000000000001', 'DeTroyd Smart'), ('0e530000-0000-0000-0000-000000000002', 'DeTroyd System');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-0000000e5301', '0e530000-0000-0000-0000-000000000001', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000e5302', '0e530000-0000-0000-0000-000000000001', 'member', '{"projects":{"view":true}}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000e5303', '0e530000-0000-0000-0000-000000000001', 'member', '{"projects":{"view":true,"edit":true}}', true, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000e5304', '0e530000-0000-0000-0000-000000000002', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000e5305', '0e530000-0000-0000-0000-000000000001', 'client', '{}', false, false, null, 'Мираншах');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5301');
select public.planner_board_ensure();
insert into projects (id, agency_id, name, status) values ('0e53a000-0000-0000-0000-000000000001', '0e530000-0000-0000-0000-000000000001', 'DTR SYSTEM', 'active'),
  ('0e53a000-0000-0000-0000-000000000002', '0e530000-0000-0000-0000-000000000002', 'DeTroyd System', 'active');
insert into project_members (project_id, member_id) values ('0e53a000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000e5302');

-- ═══ список типов ═══
select t_or('у нового агентства сразу восемь типов', (select count(*) from task_types where agency_id = '0e530000-0000-0000-0000-000000000001') = 8);
set role authenticated;
select t_or('владелец видит только свои типы', (select count(*) from task_types) = 8);
select pg_temp.as_('00000000-0000-0000-0000-0000000e5305');
select t_or('клиент типов, журналов и норм не видит', (select count(*) from task_types) + (select count(*) from task_spans) + (select count(*) from task_runs) + (select count(*) from work_norms) = 0);
select t_or('клиент тип не создаст', pg_temp.er($q$select public.task_type_add('Озвучка 2')$q$) = 'task_type_denied');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5302');
select t_or('сотрудник создаёт тип', (select name from public.task_type_add('  Ретушь   фото ', 'photo')) = 'Ретушь фото');
select t_or('такое имя уже есть — отдаём его, второго нет', (select id from public.task_type_add('РЕТУШЬ фото')) = pg_temp.tp('Ретушь фото') and (select count(*) from task_types where name ilike 'ретушь%') = 1);
select t_or('пустое имя нельзя', pg_temp.er($q$select public.task_type_add('  ')$q$) = 'task_type_no_name');
select t_or('сотрудник типы не правит', pg_temp.er(format('select public.task_type_save(%L, %L)', pg_temp.tp('Монтаж'), '{"name":"X"}')) = 'task_type_denied');
select t_or('и не объединяет', pg_temp.er(format('select public.task_type_merge(%L, %L)', pg_temp.tp('Ретушь фото'), pg_temp.tp('Дизайн'))) = 'task_type_denied');
select t_or('и мимо функции не пишет', pg_temp.er($q$update public.task_types set name = 'X'$q$) like '%permission denied%');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5303');
select t_or('директор переименовывает', (select name from public.task_type_save(pg_temp.tp('Ретушь фото'), '{"name":"Ретушь"}')) = 'Ретушь');
select t_or('занятое имя не даём', pg_temp.er(format('select public.task_type_save(%L, %L)', pg_temp.tp('Ретушь'), '{"name":"монтаж"}')) = 'task_type_exists');
reset role;

-- ═══ подбор по названию ═══
create or replace function pg_temp.g(t text) returns text language sql as $$ select name from public.task_types where id = public.task_type_guess('0e530000-0000-0000-0000-000000000001', t) $$;
select t_or('подбор: ' || v.t, pg_temp.g(v.t) is not distinct from v.w, pg_temp.g(v.t)) from (values
  ('Смонтировать 3 ролика', 'Монтаж'), ('МОНТАЖ рилс', 'Монтаж'), ('Съёмка на объекте', 'Съёмка'), ('съемочный день', 'Съёмка'), ('Отчёт за декабрь', 'Отчёт'),
  ('Контент-план на январь', 'Контент-план'), ('Сценарий: врач отвечает', 'Сценарий'), ('Записать озвучку для ролика', 'Озвучка'), ('Обложка для рилс', 'Дизайн'),
  ('Опубликовать сторис', 'Публикация'), ('Ретушь каталога', 'Ретушь'), ('Позвонить клиенту', null), ('Размонтаж стенда', null), ('', null), ('Montaj 2 ta video', 'Монтаж')) v(t, w);

-- ═══ тип у задачи ═══
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000e5301');
select public.create_project_task(jsonb_build_object('project_id', '0e53a000-0000-0000-0000-000000000001', 'title', 'Смонтировать 2 ролика', 'qty', 2, 'assignee_id', '00000000-0000-0000-0000-0000000e5302', 'assignees', '["00000000-0000-0000-0000-0000000e5302"]'::jsonb));
select public.create_project_task(jsonb_build_object('project_id', '0e53a000-0000-0000-0000-000000000001', 'title', 'Монтаж без типа', 'type_id', ''));
select public.create_project_task(jsonb_build_object('project_id', '0e53a000-0000-0000-0000-000000000001', 'title', 'Монтаж как дизайн', 'type_id', pg_temp.tp('Дизайн')));
create or replace function pg_temp.id(t text) returns uuid language sql as $$ select id from public.project_tasks where title = t and agency_id = '0e530000-0000-0000-0000-000000000001' $$;
select t_or('тип не указан — подобран по названию, количество сохранено', (select type_id = pg_temp.tp('Монтаж') and qty = 2 and type_auto from project_tasks where id = pg_temp.id('Смонтировать 2 ролика')));
select t_or('человек снял тип — не подбираем', (select type_id is null and not type_auto from project_tasks where id = pg_temp.id('Монтаж без типа')));
select t_or('выбранный тип важнее названия', (select type_id = pg_temp.tp('Дизайн') and not type_auto from project_tasks where id = pg_temp.id('Монтаж как дизайн')));
reset role;
select t_or('чужой тип не поставить', pg_temp.er(format('update public.project_tasks set type_id = %L where id = %L', public.task_type_guess('0e530000-0000-0000-0000-000000000002', 'монтаж'), pg_temp.id('Монтаж без типа'))) = 'task_type_wrong');
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000e5302');
select t_or('исполнитель меняет тип и количество своей задачи', pg_temp.er(format('select public.update_project_task(%L, %L)', pg_temp.id('Смонтировать 2 ролика'), '{"qty":3}')) = 'ok');
select t_or('и оно записалось', (select qty from project_tasks where id = pg_temp.id('Смонтировать 2 ролика')) = 3);
select t_or('но не чужой', pg_temp.er(format('select public.update_project_task(%L, %L)', pg_temp.id('Монтаж как дизайн'), '{"qty":3}')) = 'no_edit_permission');
select t_or('и не название своей', pg_temp.er(format('select public.update_project_task(%L, %L)', pg_temp.id('Смонтировать 2 ролика'), '{"title":"X"}')) = 'assignee_can_only_change_status_and_timers');
reset role;

-- ═══ журнал: ждёт 60 → работа 120 → мы 30 → возврат, работа 60 → клиент 90 → готово ═══
create temp table ids as select pg_temp.id('Смонтировать 2 ролика') a; grant select on ids to authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000e5301');
select pg_temp.ago((select a from ids), 60);  select pg_temp.go((select a from ids), '{"status":"active"}');
select pg_temp.ago((select a from ids), 120); select pg_temp.go((select a from ids), '{"status":"review","review_kind":"pm","review_by":"00000000-0000-0000-0000-0000000e5303"}');
select pg_temp.ago((select a from ids), 30);  select pg_temp.go((select a from ids), '{"status":"active","review_kind":"","review_by":""}');
select pg_temp.ago((select a from ids), 60);  select pg_temp.go((select a from ids), '{"status":"review","review_kind":"client","review_by":""}');
select pg_temp.ago((select a from ids), 90);  select pg_temp.go((select a from ids), '{"status":"done","review_kind":"","review_by":""}');
select t_or('путь задачи записан целиком и по фактам', pg_temp.st((select a from ids)) = 'wait:2:60:work work:2:120:us us:3:30:work work:2:60:client client:-:90:done', pg_temp.st((select a from ids)));
select t_or('журнал полный с создания', (select count(*) from task_spans where task_id = (select a from ids) and first) = 1);
select t_or('отрезки работы: 120 и 60 минут, исполнителя', (select string_agg(round(sec / 60.0) || ':' || right(who::text, 1), ' ' order by id) from task_runs where task_id = (select a from ids)) = '120:2 60:2');
select t_or('сумма отрезков равна времени задачи', (select sum(sec) from task_runs where task_id = (select a from ids)) = (select time_spent from project_tasks where id = (select a from ids)));
select pg_temp.go((select a from ids), '{"status":"active"}'); select pg_temp.go((select a from ids), '{"assignee_id":"00000000-0000-0000-0000-0000000e5303","assignees":["00000000-0000-0000-0000-0000000e5303"],"status":"active"}');
select t_or('вернули из готовых и сменили человека — новый отрезок на нового', (select string_agg(state || right(who::text, 1), ' ' order by id) from (select * from task_spans where task_id = (select a from ids) order by id desc limit 2) x) = 'work2 work3', pg_temp.st((select a from ids)));
select t_or('открыт всегда один отрезок', (select count(*) from task_spans where task_id = (select a from ids) and ended_at is null) = 1);

-- ═══ исполнителя удалили из базы ═══ задача всё равно сохраняется
insert into project_tasks (id, project_id, title, status, assignees) values ('0e53c000-0000-0000-0000-000000000009', '0e53a000-0000-0000-0000-000000000001', 'Сирота', 'wait', '[]');
select set_config('session_replication_role', 'replica', false); update project_tasks set assignees = '["0e53f000-0000-0000-0000-0000000000ff"]' where id = '0e53c000-0000-0000-0000-000000000009'; select set_config('session_replication_role', 'origin', false);
select t_or('у задачи остался удалённый сотрудник — статус меняется', pg_temp.go('0e53c000-0000-0000-0000-000000000009', '{"status":"active"}') = 'ok');
select t_or('и записался', (select status from project_tasks where id = '0e53c000-0000-0000-0000-000000000009') = 'active');
select t_or('и журнал идёт, просто без имени', pg_temp.st('0e53c000-0000-0000-0000-000000000009') = 'wait:-:0:work work:-:0:…', pg_temp.st('0e53c000-0000-0000-0000-000000000009'));

-- ═══ забытый таймер ═══ шёл 15 часов, на деле 3
insert into project_tasks (id, project_id, title, status, assignee_id, assignees) values ('0e53c000-0000-0000-0000-000000000001', '0e53a000-0000-0000-0000-000000000001', 'Монтаж ночью', 'wait', '00000000-0000-0000-0000-0000000e5302', '["00000000-0000-0000-0000-0000000e5302"]');
select pg_temp.go('0e53c000-0000-0000-0000-000000000001', '{"status":"active"}'); select pg_temp.ago('0e53c000-0000-0000-0000-000000000001', 900);
insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) select project_id, id, assignee_id, 'work', 54000, timer_started from project_tasks where id = '0e53c000-0000-0000-0000-000000000001';
select pg_temp.go('0e53c000-0000-0000-0000-000000000001', '{"status":"done"}');
select t_or('натикало 15 часов и ждёт подтверждения', (select sec = 54000 and checked_at is null from task_runs where task_id = '0e53c000-0000-0000-0000-000000000001'));
create temp table rn as select string_agg(id::text, ',') x from task_runs where task_id = '0e53c000-0000-0000-0000-000000000001'; grant select on rn to authenticated;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000e5302');
create or replace function pg_temp.fx(p uuid, s int, w text default null) returns text language plpgsql as $f$ declare v int; begin v := public.task_time_fix((select array_agg(id) from public.task_runs where task_id = p and sec > 0 and (w is null or who = w::uuid)), s); return v::text; exception when others then return sqlerrm; end $f$;
select t_or('больше натикавшего поставить нельзя', pg_temp.fx('0e53c000-0000-0000-0000-000000000001', 54001) = 'task_time_range');
select t_or('исполнитель поправляет своё время', pg_temp.fx('0e53c000-0000-0000-0000-000000000001', 10800) = '10800');
select t_or('видит только свои отрезки', (select bool_and(who = '00000000-0000-0000-0000-0000000e5302') from task_runs));
select pg_temp.as_('00000000-0000-0000-0000-0000000e5304');
select t_or('чужое агентство не видит ни задачи, ни журналов', pg_temp.er('select public.task_time_fix(array[' || (select x from rn) || '], 1)') = 'task_not_found' and (select count(*) from task_runs) + (select count(*) from task_spans) = 0);
reset role;
select t_or('3 часа везде: задача, отрезок, общий журнал', (select time_spent from project_tasks where id = '0e53c000-0000-0000-0000-000000000001') = 10800
  and (select sec = 10800 and sec_was = 54000 and checked_at is not null from task_runs where task_id = '0e53c000-0000-0000-0000-000000000001')
  and (select sum(seconds) from time_logs where task_id = '0e53c000-0000-0000-0000-000000000001') = 10800);
-- то же у дела агентства: его время ведёт база
select pg_temp.as_('00000000-0000-0000-0000-0000000e5302');
insert into project_tasks (id, agency_id, title, status, assignee_id, assignees, created_by) values ('0e53c000-0000-0000-0000-000000000002', '0e530000-0000-0000-0000-000000000001', 'Дизайн стенда', 'wait', '00000000-0000-0000-0000-0000000e5302', '["00000000-0000-0000-0000-0000000e5302"]', '00000000-0000-0000-0000-0000000e5302');
update project_tasks set status = 'active', timer_started = now() where id = '0e53c000-0000-0000-0000-000000000002'; select pg_temp.ago('0e53c000-0000-0000-0000-000000000002', 600);
update project_tasks set status = 'done', timer_started = null where id = '0e53c000-0000-0000-0000-000000000002';
select t_or('дело агентства: тип подобран, 10 часов записаны', (select type_id = pg_temp.tp('Дизайн') and time_spent = 36000 from project_tasks where id = '0e53c000-0000-0000-0000-000000000002') and (select sum(sec) from task_runs where task_id = '0e53c000-0000-0000-0000-000000000002') = 36000);
select pg_temp.fx('0e53c000-0000-0000-0000-000000000002', 7200);
select t_or('и поправка дошла', (select time_spent from project_tasks where id = '0e53c000-0000-0000-0000-000000000002') = 7200 and (select sum(seconds) from time_logs where task_id = '0e53c000-0000-0000-0000-000000000002') = 7200, (select time_spent::text from project_tasks where id = '0e53c000-0000-0000-0000-000000000002'));

-- ═══ поправка: только названные отрезки ═══ до нас у задачи было 20 часов; отрезок 15 часов поправили до 3
insert into project_tasks (id, project_id, title, status, assignee_id, assignees) values ('0e53c000-0000-0000-0000-000000000004', '0e53a000-0000-0000-0000-000000000001', 'Старая задача', 'wait', '00000000-0000-0000-0000-0000000e5302', '["00000000-0000-0000-0000-0000000e5302","00000000-0000-0000-0000-0000000e5303"]');
select set_config('session_replication_role', 'replica', false); update project_tasks set time_spent = 72000 where id = '0e53c000-0000-0000-0000-000000000004'; select set_config('session_replication_role', 'origin', false);
insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) values ('0e53a000-0000-0000-0000-000000000001', '0e53c000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000e5302', 'work', 57600, now() - interval '30 days'), ('0e53a000-0000-0000-0000-000000000001', '0e53c000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000e5302', 'work', 14400, now() - interval '25 days');
select pg_temp.go('0e53c000-0000-0000-0000-000000000004', '{"status":"active"}'); select pg_temp.ago('0e53c000-0000-0000-0000-000000000004', 900);
-- часы браузера отстают на 5 секунд, а отрезок он делит в полночь на две строки
insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) select project_id, id, assignee_id, 'work', 20000, timer_started - interval '5 seconds' from project_tasks where id = '0e53c000-0000-0000-0000-000000000004';
insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) select project_id, id, assignee_id, 'work', 34000, timer_started + interval '19995 seconds' from project_tasks where id = '0e53c000-0000-0000-0000-000000000004';
select pg_temp.go('0e53c000-0000-0000-0000-000000000004', '{"status":"wait"}');
select t_or('прежние 20 часов целы, новые 15 стали 3: задача 23 часа', pg_temp.fx('0e53c000-0000-0000-0000-000000000004', 10800) = '82800');
select t_or('и общий журнал тоже: 20 + 3', (select sum(seconds) from time_logs where task_id = '0e53c000-0000-0000-0000-000000000004') = 82800, (select sum(seconds)::text from time_logs where task_id = '0e53c000-0000-0000-0000-000000000004'));
select t_or('отрезок один, 3 часа', (select sum(sec) from task_runs where task_id = '0e53c000-0000-0000-0000-000000000004') = 10800);
insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) select '0e53a000-0000-0000-0000-000000000001', task_id, who, 'work', 54000, started_at - interval '4 seconds' from task_runs where task_id = '0e53c000-0000-0000-0000-000000000004';
select t_or('строка браузера опоздала — лишнего не принесла', (select sum(seconds) from time_logs where task_id = '0e53c000-0000-0000-0000-000000000004') = 82800, (select sum(seconds)::text from time_logs where task_id = '0e53c000-0000-0000-0000-000000000004'));
-- перенос в другой проект не переносит уже записанные часы
insert into projects (id, agency_id, name, status) values ('0e53a000-0000-0000-0000-000000000004', '0e530000-0000-0000-0000-000000000001', 'DeTroyd Smart', 'active');
select pg_temp.go('0e53c000-0000-0000-0000-000000000004', '{"status":"active"}'); select pg_temp.ago('0e53c000-0000-0000-0000-000000000004', 600);
insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) select project_id, id, assignee_id, 'work', 36000, timer_started from project_tasks where id = '0e53c000-0000-0000-0000-000000000004';
select pg_temp.go('0e53c000-0000-0000-0000-000000000004', '{"status":"done"}');
select set_config('session_replication_role', 'replica', false); update project_tasks set project_id = '0e53a000-0000-0000-0000-000000000004' where id = '0e53c000-0000-0000-0000-000000000004'; select set_config('session_replication_role', 'origin', false);
select public.task_time_fix((select array_agg(id) from task_runs where task_id = '0e53c000-0000-0000-0000-000000000004' and checked_at is null), 3600);
select t_or('задачу перенесли — часы остались за тем проектом, где работали', (select count(*) from time_logs where project_id = '0e53a000-0000-0000-0000-000000000004') = 0 and (select sum(seconds) from time_logs where task_id = '0e53c000-0000-0000-0000-000000000004') = 86400, (select sum(seconds)::text from time_logs where task_id = '0e53c000-0000-0000-0000-000000000004'));
-- двое на одной задаче: чужой отрезок коллега не тронет ни в ноль, ни подтверждением
insert into project_members (project_id, member_id) values ('0e53a000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000e5302');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values ('00000000-0000-0000-0000-0000000e5306', '0e530000-0000-0000-0000-000000000001', 'member', '{"projects":{"view":true}}', false, false, null, 'Нур-Ислам');
create temp table rn2 as select string_agg(id::text, ',') x from task_runs where task_id = '0e53c000-0000-0000-0000-000000000004'; grant select on rn2 to authenticated;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000e5306');
select t_or('чужие отрезки сотрудник не правит и не подтверждает', pg_temp.er('select public.task_time_fix(array[' || (select x from rn2) || '], 0)') = 'no_edit_permission');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5303');
select t_or('директор — может', pg_temp.er('select public.task_time_fix(array[' || (select x from rn2) || '], 7200)') = 'ok');
reset role; select pg_temp.as_('00000000-0000-0000-0000-0000000e5301');

-- ═══ сколько ═══ то же, что в окне задачи
insert into project_tasks (project_id, title, status) values ('0e53a000-0000-0000-0000-000000000001', 'Смонтировать 12 коротких роликов', 'wait'), ('0e53a000-0000-0000-0000-000000000001', 'Монтаж на 15 января', 'wait');
select t_or('количество из названия: 12 роликов, а дата не количество', (select qty from project_tasks where title = 'Смонтировать 12 коротких роликов') = 12 and (select qty from project_tasks where title = 'Монтаж на 15 января') = 1);

-- ═══ «обычно» ═══ четыре замера — мало, пять — середина; забытый таймер не в счёт
create or replace function pg_temp.mk(n int, m int, q int) returns void language plpgsql as $f$ declare i uuid := gen_random_uuid(); begin
  insert into public.project_tasks (id, project_id, title, status, qty, assignee_id, assignees) values (i, '0e53a000-0000-0000-0000-000000000001', 'Отчёт ' || n, 'wait', q, '00000000-0000-0000-0000-0000000e5302', '["00000000-0000-0000-0000-0000000e5302"]');
  perform pg_temp.go(i, '{"status":"active"}'); perform pg_temp.ago(i, m); perform pg_temp.go(i, '{"status":"done"}'); end $f$;
select pg_temp.as_('00000000-0000-0000-0000-0000000e5301');
select pg_temp.mk(1, 60, 1), pg_temp.mk(2, 120, 1), pg_temp.mk(3, 180, 1), pg_temp.mk(4, 480, 2);
select t_or('четыре замера — «мало данных»', (select tasks = 4 and measured = 4 and usual_sec is null from public.task_type_stats() where type_id = pg_temp.tp('Отчёт')));
select pg_temp.mk(5, 600, 1), pg_temp.mk(6, 200, 1);
select t_or('замеры 60, 120, 180, 200, 240 за штуку — обычно 180 минут; забытые 600 не в счёт', (select tasks = 6 and measured = 5 and usual_sec = 10800 from public.task_type_stats() where type_id = pg_temp.tp('Отчёт')), (select row_to_json(x)::text from public.task_type_stats() x where type_id = pg_temp.tp('Отчёт')));

-- ═══ объединение и архив ═══
set role authenticated;
select t_or('объединили: задачи перешли', public.task_type_merge(pg_temp.tp('Ретушь'), pg_temp.tp('Дизайн')) = 0 and pg_temp.tp('Ретушь') is null);
select t_or('переносит и задачи с временем', public.task_type_merge(pg_temp.tp('Отчёт'), pg_temp.tp('Сценарий')) = 6);
select t_or('и в счёте они там', (select tasks from public.task_type_stats() where type_id = pg_temp.tp('Сценарий')) = 6);
reset role;
select t_or('новые «ретушь» и «отчёт» идут в новый тип', pg_temp.g('Ретушь каталога') = 'Дизайн' and pg_temp.g('Отчёт за январь') = 'Сценарий');
select t_or('сам с собой не объединить', pg_temp.er(format('select public.task_type_merge(%L, %L)', pg_temp.tp('Монтаж'), pg_temp.tp('Монтаж'))) = 'task_type_wrong');
select public.task_type_save(pg_temp.tp('Озвучка'), '{"archived":true}');
select t_or('архивный тип не подбирается', pg_temp.g('Озвучка ролика') is null);

-- ═══ повтор ═══ следующая задача — того же типа
insert into projects (id, agency_id, name, status, own) values ('0e53a000-0000-0000-0000-000000000003', '0e530000-0000-0000-0000-000000000001', 'DeTroyd Smart', 'active', true);
insert into project_tasks (id, project_id, title, status, due_date, type_id, qty, type_auto, created_by, recur) values ('0e53c000-0000-0000-0000-000000000003', '0e53a000-0000-0000-0000-000000000003', 'Сторис', 'wait', '2030-01-07', pg_temp.tp('Публикация'), 4, false, '00000000-0000-0000-0000-0000000e5301', '{"freq":"daily"}');
update project_tasks set status = 'done' where id = '0e53c000-0000-0000-0000-000000000003';
select t_or('повтор сохранил тип и количество', (select type_id = pg_temp.tp('Публикация') and qty = 4 and not type_auto from project_tasks where title = 'Сторис' and status = 'wait'));

-- ═══ норма ═══
set role authenticated;
select t_or('владелец ставит норму', public.work_norm_set('00000000-0000-0000-0000-0000000e5302', 100) = 100 and public.work_norm_set('00000000-0000-0000-0000-0000000e5302', 110) = 110);
select t_or('вторая запись заменила первую', (select hours from work_norms) = 110);
select t_or('за пределы нельзя', pg_temp.er($q$select public.work_norm_set('00000000-0000-0000-0000-0000000e5302', 5)$q$) = 'work_norm_range');
select t_or('чужому сотруднику нельзя', pg_temp.er($q$select public.work_norm_set('00000000-0000-0000-0000-0000000e5304', 100)$q$) = 'work_norm_member');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5303');
select t_or('директор норму видит, но не ставит', (select count(*) from work_norms) = 1 and pg_temp.er($q$select public.work_norm_set('00000000-0000-0000-0000-0000000e5302', 100)$q$) = 'work_norm_denied');
reset role;

select pg_temp.as_('');
set session_replication_role = replica;
delete from time_logs where task_id in (select id from project_tasks where agency_id::text like '0e53%'); delete from task_history where task_id in (select id from project_tasks where agency_id::text like '0e53%');
delete from task_spans where task_id in (select id from project_tasks where agency_id::text like '0e53%'); delete from task_runs where task_id in (select id from project_tasks where agency_id::text like '0e53%');
delete from planner_board_moves where task_id in (select id from project_tasks where agency_id::text like '0e53%'); delete from project_tasks where agency_id::text like '0e53%';
delete from work_norms where agency_id::text like '0e53%'; delete from task_types where agency_id::text like '0e53%'; delete from project_members where project_id::text like '0e53%';
delete from projects where agency_id::text like '0e53%'; delete from planner_board_columns where agency_id::text like '0e53%';
delete from profiles where agency_id::text like '0e53%'; delete from agencies where id::text like '0e53%';
set session_replication_role = origin;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
