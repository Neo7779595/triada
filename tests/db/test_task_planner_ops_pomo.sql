-- Помодоро — режим того же таймера (миграция 20261214160000_planner_ops_pomo).
-- Агентство F1 (DeTroyd Smart): владелец Нур-Ислам (f101), сотрудник Мираншах (f102) — ответственный.
-- Посчитано на бумаге:
--   * помидор 25 мин, паузу нажали через час — засчитано 25 × 60 = 1500 с;
--   * помидор 10 мин, пауза через 3 мин — +180 с, всего 1680;
--   * помидор кончился 5 минут назад, его остановила база — +1500, всего 3180;
--   * задача проекта: было 100 с, помидор 25 мин, пауза через 40 мин с присланным 999999 — 100 + 1500 = 1600, в журнале 1500 с на Мираншаха.
-- Берёт _results и refused из test_presentations.sql.

create or replace function public.t36(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t36(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function public.t36_task(p_title text) returns public.project_tasks language sql security definer as
  $$ select * from public.project_tasks where title = p_title and agency_id = 'a1000000-0000-0000-0000-0000000000f1' limit 1 $$;
create or replace function public.t36_logs(p_title text) returns table (seconds int, project_id uuid, member_id uuid) language sql security definer as
  $$ select l.seconds, l.project_id, l.member_id from public.time_logs l join public.project_tasks t on t.id = l.task_id
      where t.title = p_title and t.agency_id = 'a1000000-0000-0000-0000-0000000000f1' order by l.started_at $$;
grant execute on function public.t36_task(text), public.t36_logs(text) to authenticated;
create or replace function pg_temp.started(p_title text, p_at timestamptz) returns void language plpgsql as $$
begin
  alter table public.project_tasks disable trigger project_tasks_time;
  update public.project_tasks set timer_started = p_at where title = p_title and agency_id = 'a1000000-0000-0000-0000-0000000000f1';
  alter table public.project_tasks enable trigger project_tasks_time;
end $$;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000f1', 'DeTroyd Smart');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000f101', 'a1000000-0000-0000-0000-0000000000f1', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000f102', 'a1000000-0000-0000-0000-0000000000f1', 'member', '{}', false, false, null, 'Мираншах');
insert into projects (id, agency_id, name, client_id, lead_id, leads) values
  ('f1c00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000f1', 'DTR SYSTEM', null, null, '[]');

alter table public.project_tasks enable row level security;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000f101');
select count(*) from planner_board_ensure();
insert into project_tasks (title, visibility, assignee_id, assignees)
values ('Съёмка рилс', 'participants', '00000000-0000-0000-0000-00000000f102', '["00000000-0000-0000-0000-00000000f102"]');

-- дело агентства
select pg_temp.as_('00000000-0000-0000-0000-00000000f102');
update project_tasks set status = 'active', timer_started = now(), timer_plan_sec = 1500 where title = 'Съёмка рилс';
select t36('Мираншах запустил помидор на 25 минут (1500 с)', (select timer_started is not null and timer_plan_sec = 1500 from t36_task('Съёмка рилс')));
update project_tasks set timer_plan_sec = 7200 where title = 'Съёмка рилс';
select t36('идущий помидор не продлить: 7200 с не берём, остаётся 1500', (select timer_plan_sec = 1500 from t36_task('Съёмка рилс')));
reset role; select pg_temp.started('Съёмка рилс', now() - interval '1 hour'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000f102');
update project_tasks set timer_started = null where title = 'Съёмка рилс';
select t36('пауза через час — засчитано 25 минут: 1500 с, длина помидора снята',
  (select time_spent = 1500 and timer_started is null and timer_plan_sec is null from t36_task('Съёмка рилс')), (select time_spent::text from t36_task('Съёмка рилс')));
select t36('в журнале дела — 1500 с на Мираншаха', (select sum(seconds) = 1500 and bool_and(member_id = '00000000-0000-0000-0000-00000000f102' and project_id is null) from t36_logs('Съёмка рилс')));
update project_tasks set timer_started = now(), timer_plan_sec = 600 where title = 'Съёмка рилс';
reset role; select pg_temp.started('Съёмка рилс', now() - interval '3 minutes'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000f102');
update project_tasks set timer_started = null where title = 'Съёмка рилс';
select t36('продолжили на остаток (10 мин), пауза через 3 мин — +180 с, всего 1680',
  (select time_spent between 1680 and 1682 from t36_task('Съёмка рилс')), (select time_spent::text from t36_task('Съёмка рилс')));
select t36('длина помидора — от 1 с до 2 часов: 0 не принять',
  refused($$update project_tasks set timer_started = now(), timer_plan_sec = 0 where title = 'Съёмка рилс'$$));
select t36('…и 7201 с тоже', refused($$update project_tasks set timer_started = now(), timer_plan_sec = 7201 where title = 'Съёмка рилс'$$));
update project_tasks set timer_started = now(), timer_plan_sec = 1500 where title = 'Съёмка рилс';
select t36('остановить кончившиеся помидоры клиент сам не может', refused($$select public.planner_pomo_sweep()$$));

-- вкладку закрыли: помидор кончился 5 минут назад, его останавливает база
reset role; select pg_temp.started('Съёмка рилс', now() - interval '30 minutes');
select set_config('request.jwt.claim.sub', '', false);                     -- pg_cron: auth.uid() пустой
select t36('база (как pg_cron, без пользователя) остановила кончившийся помидор', public.planner_pomo_sweep() >= 1);
select t36('…засчитано ровно 25 минут: 1680 + 1500 = 3180, таймер стоит, на Мираншаха',
  (select time_spent between 3180 and 3182 and timer_started is null and timer_plan_sec is null from t36_task('Съёмка рилс'))
  and (select sum(seconds) between 3180 and 3182 and bool_and(member_id = '00000000-0000-0000-0000-00000000f102') from t36_logs('Съёмка рилс')),
  (select time_spent::text from t36_task('Съёмка рилс')));

-- задача проекта: помидор через update_project_task, время и журнал при остановке — от базы
alter table public.project_tasks disable row level security;
insert into project_tasks (project_id, title, assignee_id, assignees, status, time_spent)
values ('f1c00000-0000-0000-0000-000000000001', 'Монтаж ролика', '00000000-0000-0000-0000-00000000f102', '["00000000-0000-0000-0000-00000000f102"]', 'wait', 100);
insert into project_tasks (project_id, title, assignee_id, assignees, status, time_spent)
values ('f1c00000-0000-0000-0000-000000000001', 'Обложка для DeTroyd System', '00000000-0000-0000-0000-00000000f102', '["00000000-0000-0000-0000-00000000f102"]', 'wait', 0);
alter table public.project_tasks enable row level security;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000f102');
select count(*) from update_project_task((select id from t36_task('Монтаж ролика')), jsonb_build_object('status', 'active', 'timer_started', now(), 'timer_plan_sec', 1500));
select t36('исполнитель (без права правки проекта) запустил помидор у задачи проекта', (select status = 'active' and timer_plan_sec = 1500 from t36_task('Монтаж ролика')));
select count(*) from update_project_task((select id from t36_task('Монтаж ролика')), '{"time_spent": 99}');
select t36('пока помидор идёт, время с клиента не меняется (100)', (select time_spent = 100 from t36_task('Монтаж ролика')));
reset role; select pg_temp.started('Монтаж ролика', now() - interval '40 minutes'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000f102');
select count(*) from update_project_task((select id from t36_task('Монтаж ролика')), '{"time_spent": 999999, "timer_started": ""}');
select t36('пауза через 40 мин с присланными 999999 — засчитано 25 минут: 100 + 1500 = 1600',
  (select time_spent = 1600 and timer_started is null and timer_plan_sec is null from t36_task('Монтаж ролика')), (select time_spent::text from t36_task('Монтаж ролика')));
select t36('в журнал проекта отрезок записала база: 1500 с на Мираншаха, с проектом',
  (select count(*) >= 1 and sum(seconds) = 1500 and bool_and(member_id = '00000000-0000-0000-0000-00000000f102' and project_id = 'f1c00000-0000-0000-0000-000000000001') from t36_logs('Монтаж ролика')),
  (select string_agg(seconds::text, ',') from t36_logs('Монтаж ролика')));
select count(*) from update_project_task((select id from t36_task('Обложка для DeTroyd System')), jsonb_build_object('status', 'active', 'timer_started', now()));
reset role; select pg_temp.started('Обложка для DeTroyd System', now() - interval '2 hours'); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000f102');
select count(*) from update_project_task((select id from t36_task('Обложка для DeTroyd System')), '{"time_spent": 5000, "timer_started": ""}');
-- с 20261222180000_task_time_cap кабинет пишет время задачи проекта не больше, чем шёл таймер: 5000 с ≤ 2 ч (7200 с)
select t36('обычный таймер задачи проекта (шёл 2 ч): время пишет кабинет — 5000 с (не больше 7200), база журнал не пишет',
  (select time_spent = 5000 from t36_task('Обложка для DeTroyd System')) and (select count(*) = 0 from t36_logs('Обложка для DeTroyd System')));
select count(*) from update_project_task((select id from t36_task('Обложка для DeTroyd System')), jsonb_build_object('timer_started', now(), 'timer_plan_sec', 1500));
reset role; select pg_temp.started('Обложка для DeTroyd System', now() - interval '26 minutes'); select set_config('request.jwt.claim.sub', '', false);
select t36('кончившийся помидор задачи проекта база тоже останавливает: 5000 + 1500 = 6500',
  public.planner_pomo_sweep() >= 1 and (select time_spent = 6500 and timer_started is null from t36_task('Обложка для DeTroyd System')),
  (select time_spent::text from t36_task('Обложка для DeTroyd System')));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000f102');
-- старт помидора задним числом не пройдёт: у задачи проекта помидор идёт по часам базы
select count(*) from update_project_task((select id from t36_task('Монтаж ролика')), jsonb_build_object('timer_started', now() - interval '2 hours', 'timer_plan_sec', 7200));
select count(*) from update_project_task((select id from t36_task('Монтаж ролика')), '{"timer_started": ""}');
select t36('помидор задачи проекта, присланный задним числом и сразу остановленный, — +0 с (было 1600)',
  (select time_spent between 1600 and 1601 from t36_task('Монтаж ролика')), (select time_spent::text from t36_task('Монтаж ролика')));
select count(*) from update_project_task((select id from t36_task('Монтаж ролика')), jsonb_build_object('timer_started', now(), 'timer_plan_sec', 1500));
select count(*) from update_project_task((select id from t36_task('Монтаж ролика')), jsonb_build_object('timer_started', now() + interval '1 second'));
select t36('перезапуск идущего помидора без новой длины — длина прежняя (1500), не обычный таймер',
  (select timer_plan_sec = 1500 from t36_task('Монтаж ролика')));
select count(*) from update_project_task((select id from t36_task('Монтаж ролика')), '{"timer_started": ""}');
select t36('исполнитель длину помидора шлёт, а другие поля задачи — по-прежнему нет',
  refused($$select count(*) from update_project_task((select id from t36_task('Монтаж ролика')), '{"title": "Чужое"}')$$));

reset role; alter table public.project_tasks disable row level security;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
