-- Время дел агентства считает база (миграция 20261214150000_planner_ops_time).
-- Агентство E8 (DeTroyd System): владелец Нур-Ислам (e801), сотрудники Мираншах (e802) и Стажёр (e803), клиент (e804).
-- Посчитано на бумаге:
--   * таймер шёл час — +3600 с (секунда-другая на выполнение — допуск 3 с);
--   * отрезок 23:30 → 00:45 по Ташкенту — в журнале 1800 с до полуночи и 2700 с с полуночи;
--   * таймер забыли на 20 часов — засчитывается не больше 16 ч = 57600 с;
--   * «Готово» через 10 минут — 600 с.
-- Берёт _results, refused и affected из test_presentations.sql.

create or replace function public.t35(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t35(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function public.t35_task(p_title text) returns public.project_tasks language sql security definer as
  $$ select * from public.project_tasks where title = p_title and agency_id = 'a1000000-0000-0000-0000-0000000000e8' limit 1 $$;
create or replace function public.t35_logs(p_title text) returns table (seconds int, started_at timestamptz, member_id uuid) language sql security definer as
  $$ select l.seconds, l.started_at, l.member_id from public.time_logs l join public.project_tasks t on t.id = l.task_id
      where t.title = p_title and t.agency_id = 'a1000000-0000-0000-0000-0000000000e8' order by l.started_at $$;
grant execute on function public.t35_task(text), public.t35_logs(text) to authenticated;
-- «таймер шёл с …»: ставим время старта мимо триггера, как будто нажали раньше
create or replace function pg_temp.started(p_title text, p_at timestamptz) returns void language plpgsql as $$
begin
  alter table public.project_tasks disable trigger project_tasks_time;
  update public.project_tasks set timer_started = p_at where title = p_title and agency_id = 'a1000000-0000-0000-0000-0000000000e8';
  alter table public.project_tasks enable trigger project_tasks_time;
end $$;
create or replace function pg_temp.mid() returns timestamptz language sql as
  $$ select (date_trunc('day', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent') $$;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000e8', 'DeTroyd System');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000e801', 'a1000000-0000-0000-0000-0000000000e8', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000e802', 'a1000000-0000-0000-0000-0000000000e8', 'member', '{}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000e803', 'a1000000-0000-0000-0000-0000000000e8', 'member', '{}', false, false, null, 'Стажёр'),
  ('00000000-0000-0000-0000-00000000e804', 'a1000000-0000-0000-0000-0000000000e8', 'client', '{}', false, false, null, 'Мираншах');
insert into projects (id, agency_id, name, client_id, lead_id, leads) values
  ('e8c00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000e8', 'DTR SYSTEM', null, null, '[]');

alter table public.project_tasks enable row level security;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e801');
select count(*) from planner_board_ensure();
insert into project_tasks (title, visibility, assignee_id, assignees, time_spent, timer_started, review_spent)
values ('Сверить акт с банком', 'participants', '00000000-0000-0000-0000-00000000e802', '["00000000-0000-0000-0000-00000000e802"]', 999999, '2020-01-01', 777);
select t35('новое дело: присланные время и старт таймера не берём — 0 и таймер не идёт (дело в «Ожидании»)',
  (select time_spent = 0 and review_spent = 0 and timer_started is null from t35_task('Сверить акт с банком')));
select t35('служебную запись в журнал (_planner_log_time) клиент вызвать не может',
  refused($$select public._planner_log_time('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000e802', now() - interval '1 hour', now())$$));

select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
update project_tasks set status = 'active', timer_started = '2020-01-01' where title = 'Сверить акт с банком';
select t35('Мираншах взял в работу: таймер пошёл по часам базы, а не с присланного 2020 года, и он записан на Мираншаха',
  (select status = 'active' and timer_started > now() - interval '1 minute' and timer_by = '00000000-0000-0000-0000-00000000e802' from t35_task('Сверить акт с банком')));
reset role; select pg_temp.started('Сверить акт с банком', now() - interval '1 hour'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
update project_tasks set timer_started = null, time_spent = 5 where title = 'Сверить акт с банком';
select t35('пауза через час: +3600 с к времени дела (присланные 5 с не берём)',
  (select time_spent between 3600 and 3603 and timer_started is null and timer_by is null and status = 'active' from t35_task('Сверить акт с банком')),
  (select time_spent::text from t35_task('Сверить акт с банком')));
select t35('в журнале на Мираншаха — 3600 с (через полночь — двумя отрезками, сумма та же)',
  (select sum(seconds) between 3600 and 3603 and bool_and(member_id = '00000000-0000-0000-0000-00000000e802') from t35_logs('Сверить акт с банком')),
  (select string_agg(seconds::text, ',') from t35_logs('Сверить акт с банком')));
update project_tasks set time_spent = 999999, review_spent = 999 where title = 'Сверить акт с банком';
select t35('накрутить время напрямую нельзя — остаётся 3600', (select time_spent between 3600 and 3603 and review_spent = 0 from t35_task('Сверить акт с банком')));

-- журнал дел агентства — только от базы: ни записать, ни поменять; читать — с этапа 5 (руководитель — все, остальные — свои)
select t35('Мираншах не может сам записать в журнал отрезок дела агентства (project_id пусто)',
  refused($$insert into time_logs (project_id, task_id, member_id, kind, seconds) values (null, (select id from t35_task('Сверить акт с банком')), '00000000-0000-0000-0000-00000000e802', 'work', 86400)$$));
select t35('Мираншах видит в журнале только свои отрезки дел агентства (статистика «своя», этап 5)',
  (select count(*) > 0 and count(*) filter (where member_id is distinct from '00000000-0000-0000-0000-00000000e802') = 0 from time_logs where project_id is null));
select t35('Мираншах не может удалить отрезки дела (0 строк)', affected($$delete from time_logs where project_id is null$$) = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000e801');
select t35('отрезок задачи проекта владелец записывает как раньше (кабинет проекта, _logWork) — 1 строка',
  affected($$insert into time_logs (project_id, member_id, kind, seconds) values ('e8c00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000e802', 'work', 60)$$) = 1);
select t35('владелец видит отрезки дел своего агентства (статистика «вся команда», этап 5)', (select count(*) > 0 from time_logs where project_id is null));
select t35('владелец не может перевести отрезок дела в проект (0 строк)',
  affected($$update time_logs set project_id = 'e8c00000-0000-0000-0000-000000000001' where project_id is null$$) = 0);
select t35('владелец не может удалить отрезки дела (0 строк)', affected($$delete from time_logs where project_id is null$$) = 0);
select t35('владелец не может записать отрезок дела агентства',
  refused($$insert into time_logs (project_id, member_id, kind, seconds) values (null, '00000000-0000-0000-0000-00000000e802', 'work', 3600)$$));
select pg_temp.as_('00000000-0000-0000-0000-00000000e804');
select t35('клиент не видит отрезков дел агентства', (select count(*) = 0 from time_logs where project_id is null));
select t35('клиент не меняет время и таймер дела агентства (0 строк)',
  affected($$update project_tasks set timer_started = now(), time_spent = 999 where project_id is null$$) = 0);
select t35('клиент не может записать отрезок дела агентства',
  refused($$insert into time_logs (project_id, member_id, kind, seconds) values (null, '00000000-0000-0000-0000-00000000e804', 'work', 3600)$$));

-- запускает таймер только ответственный, остановить может любой участник — отрезок того, кто запускал
select pg_temp.as_('00000000-0000-0000-0000-00000000e801');
update project_tasks set timer_started = now() where title = 'Сверить акт с банком';
select t35('владелец (не ответственный) таймер чужого дела не запускает', (select timer_started is null from t35_task('Сверить акт с банком')));
select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
update project_tasks set timer_started = now() where title = 'Сверить акт с банком';
reset role; select pg_temp.started('Сверить акт с банком', now() - interval '20 hours'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e801');
update project_tasks set timer_started = null where title = 'Сверить акт с банком';
select t35('таймер забыли на 20 ч — засчитано не больше 16 ч: 3600 + 57600 = 61200 с',
  (select time_spent = 61200 from t35_task('Сверить акт с банком')), (select time_spent::text from t35_task('Сверить акт с банком')));
select t35('паузу нажал владелец — 16 ч в журнале на Мираншаха, сумма 61200 с',
  (select sum(seconds) = 61200 and bool_and(member_id = '00000000-0000-0000-0000-00000000e802') from t35_logs('Сверить акт с банком')),
  (select string_agg(seconds::text || '/' || right(member_id::text, 3), ',') from t35_logs('Сверить акт с банком')));

-- совместное дело: запустил Мираншах, паузу нажал Стажёр — отрезок Мираншаха
select pg_temp.as_('00000000-0000-0000-0000-00000000e801');
insert into project_tasks (title, visibility, assignees) values ('Отчёт для DeTroyd Smart', 'participants', '["00000000-0000-0000-0000-00000000e802","00000000-0000-0000-0000-00000000e803"]');
select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
update project_tasks set status = 'active', timer_started = now() where title = 'Отчёт для DeTroyd Smart';
reset role; select pg_temp.started('Отчёт для DeTroyd Smart', now() - interval '1 hour'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e803');
update project_tasks set timer_started = null where title = 'Отчёт для DeTroyd Smart';
select t35('паузу нажал соисполнитель Стажёр — 3600 с всё равно Мираншаху',
  (select sum(seconds) between 3600 and 3603 and bool_and(member_id = '00000000-0000-0000-0000-00000000e802') from t35_logs('Отчёт для DeTroyd Smart')),
  (select string_agg(seconds::text || '/' || right(member_id::text, 3), ',') from t35_logs('Отчёт для DeTroyd Smart')));

-- один таймер на человека: Мираншах запустил другое дело — прежнее встало на паузу и записалось
select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
update project_tasks set timer_started = now() where title = 'Сверить акт с банком';
reset role; select pg_temp.started('Сверить акт с банком', now() - interval '30 minutes'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
update project_tasks set timer_started = now() where title = 'Отчёт для DeTroyd Smart';
select t35('Мираншах запустил «Отчёт» — «Сверить акт» встал на паузу: +1800 с, всего 63000',
  (select timer_started is null and time_spent between 63000 and 63003 from t35_task('Сверить акт с банком'))
  and (select timer_started is not null from t35_task('Отчёт для DeTroyd Smart')),
  (select coalesce(timer_started::text, '—') || ' / ' || time_spent from t35_task('Сверить акт с банком')));
select t35('у Мираншаха идёт ровно один таймер', (select count(*) = 1 from project_tasks where project_id is null and timer_by = '00000000-0000-0000-0000-00000000e802' and timer_started is not null));
-- создать дело сразу «В работе» при идущем таймере — прежний встаёт на паузу; два сразу одним запросом — идёт один
insert into project_tasks (title, visibility, assignee_id, assignees, status, timer_started, board_column_id)
values ('Звонок в DTR SYSTEM', 'participants', '00000000-0000-0000-0000-00000000e802', '["00000000-0000-0000-0000-00000000e802"]', 'active', now(),
  (select id from planner_board_columns where agency_id = 'a1000000-0000-0000-0000-0000000000e8' and status = 'active' order by idx limit 1));
select t35('создал своё дело сразу «В работе» — «Отчёт» встал на паузу, идёт один таймер (новый)',
  (select count(*) = 1 from project_tasks where project_id is null and timer_by = '00000000-0000-0000-0000-00000000e802' and timer_started is not null)
  and (select timer_started is not null from t35_task('Звонок в DTR SYSTEM')) and (select timer_started is null from t35_task('Отчёт для DeTroyd Smart')));
insert into project_tasks (title, visibility, assignee_id, assignees, status, timer_started, board_column_id)
select x, 'participants', '00000000-0000-0000-0000-00000000e802', '["00000000-0000-0000-0000-00000000e802"]', 'active', now(),
  (select id from planner_board_columns where agency_id = 'a1000000-0000-0000-0000-0000000000e8' and status = 'active' order by idx limit 1)
from unnest(array['Счёт DeTroyd Smart', 'Счёт DeTroyd System']) x;
select t35('два дела «В работе» одним запросом — таймер у Мираншаха всё равно один',
  (select count(*) = 1 from project_tasks where project_id is null and timer_by = '00000000-0000-0000-0000-00000000e802' and timer_started is not null),
  (select string_agg(title, ', ') from project_tasks where project_id is null and timer_by = '00000000-0000-0000-0000-00000000e802' and timer_started is not null));
update project_tasks set timer_started = null where timer_by = '00000000-0000-0000-0000-00000000e802';
update project_tasks set timer_started = now() where title = 'Отчёт для DeTroyd Smart';
update project_tasks set timer_started = '2020-01-01' where title = 'Отчёт для DeTroyd Smart';
select t35('идущий таймер присланным временем не перезапустить', (select timer_started > now() - interval '1 minute' from t35_task('Отчёт для DeTroyd Smart')));
update project_tasks set timer_started = null where title = 'Отчёт для DeTroyd Smart';

-- отрезок через полночь: 23:30 → 00:45 по Ташкенту
reset role;
select public._planner_log_time((select id from t35_task('Отчёт для DeTroyd Smart')), '00000000-0000-0000-0000-00000000e803', pg_temp.mid() - interval '30 minutes', pg_temp.mid() + interval '45 minutes');
select t35('23:30 → 00:45 по Ташкенту — 1800 с до полуночи и 2700 с с полуночи',
  exists (select 1 from t35_logs('Отчёт для DeTroyd Smart') where seconds = 1800 and started_at = pg_temp.mid() - interval '30 minutes' and member_id = '00000000-0000-0000-0000-00000000e803')
  and exists (select 1 from t35_logs('Отчёт для DeTroyd Smart') where seconds = 2700 and started_at = pg_temp.mid() and member_id = '00000000-0000-0000-0000-00000000e803'),
  (select string_agg(seconds::text || '@' || to_char(started_at at time zone 'Asia/Tashkent', 'HH24:MI'), ', ') from t35_logs('Отчёт для DeTroyd Smart')));
set role authenticated;

-- на утверждении время утверждения не остановить, пока статус тот же
select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
update project_tasks set status = 'review', review_by = '00000000-0000-0000-0000-00000000e801' where title = 'Отчёт для DeTroyd Smart';
update project_tasks set review_started = null where title = 'Отчёт для DeTroyd Smart';
select t35('на утверждении review_started с клиента не снять', (select status = 'review' and review_started is not null from t35_task('Отчёт для DeTroyd Smart')));

-- новое дело сразу «В работе»: ответственный — таймер по часам базы; не ответственный — таймер не идёт
select t35('Мираншах создал своё дело сразу «В работе» — таймер с now()',
  affected($$insert into project_tasks (title, visibility, assignee_id, assignees, status, timer_started, board_column_id)
    values ('Найм дизайнера', 'participants', '00000000-0000-0000-0000-00000000e802', '["00000000-0000-0000-0000-00000000e802"]', 'active', '2020-01-01',
      (select id from planner_board_columns where agency_id = 'a1000000-0000-0000-0000-0000000000e8' and status = 'active' order by idx limit 1))$$) = 1
  and (select timer_started > now() - interval '1 minute' and timer_by = '00000000-0000-0000-0000-00000000e802' from t35_task('Найм дизайнера')),
  (select status || ' ' || coalesce(timer_started::text, '—') from t35_task('Найм дизайнера')));
select pg_temp.as_('00000000-0000-0000-0000-00000000e801');
insert into project_tasks (title, visibility, assignee_id, assignees, status, timer_started, board_column_id)
values ('Планёрка по DTR SYSTEM', 'participants', '00000000-0000-0000-0000-00000000e803', '["00000000-0000-0000-0000-00000000e803"]', 'active', now(),
  (select id from planner_board_columns where agency_id = 'a1000000-0000-0000-0000-0000000000e8' and status = 'active' order by idx limit 1));
select t35('владелец поставил дело Стажёр сразу «В работе» — таймер не идёт, пока Стажёр не запустит',
  (select status = 'active' and timer_started is null from t35_task('Планёрка по DTR SYSTEM')));

-- перенос дела в проект с идущим таймером — отрезок закрыт и записан как дело
select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
reset role; select pg_temp.started('Найм дизайнера', now() - interval '1 hour'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e801');
-- права на перенос проверяет project_tasks_agency_guard (test_task_planner_ops.sql); здесь — только время, поэтому мимо RLS
reset role; alter table public.project_tasks disable row level security;
update project_tasks set project_id = 'e8c00000-0000-0000-0000-000000000001', time_spent = 999999 where title = 'Найм дизайнера';
alter table public.project_tasks enable row level security; set role authenticated;
select t35('дело перенесли в проект: идущий час закрыт (3600 с), таймер остановлен, присланное время не взято',
  (select project_id is not null and timer_started is null and time_spent between 3600 and 3603 from t35_task('Найм дизайнера')),
  (select coalesce(project_id::text, '—') || ' ' || time_spent from t35_task('Найм дизайнера')));
select t35('…и отрезок в журнале — на Мираншаха', (select sum(seconds) between 3600 and 3603 and bool_and(member_id = '00000000-0000-0000-0000-00000000e802') from t35_logs('Найм дизайнера')));

-- «Готово» с идущим таймером — таймер останавливается сам
select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
update project_tasks set timer_started = now() where title = 'Сверить акт с банком';
reset role; select pg_temp.started('Сверить акт с банком', now() - interval '10 minutes'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e802');
update project_tasks set status = 'done' where title = 'Сверить акт с банком';
select t35('«Готово» без паузы — таймер остановлен, 10 минут (600 с) записаны',
  (select status = 'done' and timer_started is null from t35_task('Сверить акт с банком'))
  and (select time_spent between 63600 and 63603 from t35_task('Сверить акт с банком')),
  (select time_spent::text from t35_task('Сверить акт с банком')));

-- задачу проекта перенесли в дела агентства: время как было, идущий таймер — заново по часам базы, на ответственного
reset role; alter table public.project_tasks disable row level security;
insert into project_tasks (project_id, title, assignee_id, status, time_spent, timer_started) values
  ('e8c00000-0000-0000-0000-000000000001', 'Презентация DeTroyd Smart', '00000000-0000-0000-0000-00000000e803', 'active', 500, now() - interval '3 hours');
select pg_temp.as_('00000000-0000-0000-0000-00000000e801');
update project_tasks set project_id = null, time_spent = 999999 where title = 'Презентация DeTroyd Smart';
select t35('задачу проекта перенесли в дела: идущие 3 часа закрыты в проект (500 + 10800 = 11300 с), таймер — заново с now(), на Стажёра',
  (select time_spent between 11300 and 11302 and timer_started > now() - interval '1 minute' and timer_by = '00000000-0000-0000-0000-00000000e803' from t35_task('Презентация DeTroyd Smart'))
  and (select sum(seconds) between 10800 and 10802 and bool_and(member_id = '00000000-0000-0000-0000-00000000e803') from t35_logs('Презентация DeTroyd Smart')),
  (select time_spent || ' ' || coalesce(timer_started::text, '—') || ' ' || coalesce(timer_by::text, '—') from t35_task('Презентация DeTroyd Smart')));

-- чужое агентство: владелец другого агентства дело не видит и время не трогает
insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000e9', 'DTR SYSTEM') on conflict do nothing;
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000e901', 'a1000000-0000-0000-0000-0000000000e9', 'agency_owner', '{}', false, false, null, 'Стажёр');
alter table public.project_tasks enable row level security; set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e901');
select t35('владелец чужого агентства не останавливает и не меняет время дела (0 строк)',
  affected($$update project_tasks set timer_started = null, time_spent = 1 where agency_id = 'a1000000-0000-0000-0000-0000000000e8'$$) = 0);
reset role; alter table public.project_tasks disable row level security;

-- задача проекта: время пишет кабинет при остановке таймера (не больше, чем он шёл — 20261222180000_task_time_cap);
-- без остановки таймера кабинет время не прибавляет; служебная правка (без пользователя) — как прислали
reset role; alter table public.project_tasks disable row level security;
insert into project_tasks (project_id, title, time_spent) values ('e8c00000-0000-0000-0000-000000000001', 'Монтаж ролика', 120);
select set_config('request.jwt.claim.sub', '', false);
update project_tasks set time_spent = 300 where title = 'Монтаж ролика' and project_id = 'e8c00000-0000-0000-0000-000000000001';
select t35('служебная правка времени задачи проекта — как прислали: 300', (select time_spent = 300 from project_tasks where title = 'Монтаж ролика' and project_id = 'e8c00000-0000-0000-0000-000000000001'));
select pg_temp.as_('00000000-0000-0000-0000-00000000e801'); select set_config('request.jwt.claims', '{"role":"authenticated"}', false);   -- как запрос кабинета
update project_tasks set time_spent = 900 where title = 'Монтаж ролика' and project_id = 'e8c00000-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '', false);
select t35('кабинет без остановки таймера время задачи проекта не прибавляет: остаётся 300', (select time_spent = 300 from project_tasks where title = 'Монтаж ролика' and project_id = 'e8c00000-0000-0000-0000-000000000001'),
  (select time_spent::text from project_tasks where title = 'Монтаж ролика' and project_id = 'e8c00000-0000-0000-0000-000000000001'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
