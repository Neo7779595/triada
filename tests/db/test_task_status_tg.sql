-- Статус задачи через бота (миграция 20261230100000_task_status_tg): task_card_tg и task_status_tg.
-- Агентство DeTroyd System: владелец (00), директор (01), ведущий проекта (02), исполнитель (03), соисполнитель (04), сотрудник без права на проекты (05),
-- проект-менеджер, который проект не ведёт (06), сотрудник с правкой проектов (07), он же, но «только свои проекты» и не в команде (08), проверяющий (09),
-- уволенный (10), клиент (11), двое с одним Telegram (12, 13). DTR SYSTEM — чужое агентство, владелец (20). Telegram: 8800 + номер, у двойников 8812.
-- Права сверяются с путём кабинета: update_project_task и правка под RLS тем же человеком.
create or replace function public.t_st(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_st(text, boolean, text) to authenticated, anon, service_role;
grant usage on schema public to service_role; grant all on all tables in schema public to service_role;
grant execute on function public.refused(text) to anon, service_role;
truncate public._results;
select set_config('request.jwt.claim.sub', '', false);
create or replace function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-00000057a0' || lpad(n::text, 2, '0'))::uuid $$;
create or replace function pg_temp.k(n int) returns uuid language sql immutable as $$ select ('57c00000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
create or replace function pg_temp.tg(n int) returns text language sql immutable as $$ select (8800 + n)::text $$;
insert into agencies (id, name) values ('57a10000-0000-0000-0000-000000000001', 'DeTroyd System'), ('57a20000-0000-0000-0000-000000000002', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_pm, is_director, archived_at, full_name, tg_user_id)
select pg_temp.u(x.n), case when x.n = 20 then '57a20000-0000-0000-0000-000000000002' else '57a10000-0000-0000-0000-000000000001' end::uuid, x.r, x.p::jsonb, x.pm, x.dir, null, x.nm, case when x.n = 13 then '8812' else pg_temp.tg(x.n) end
  from (values (0, 'agency_owner', '{}', false, false, 'Нур-Ислам'), (1, 'member', '{"projects":{"view":true}}', false, true, 'Мираншах'), (2, 'member', '{"projects":{"view":true}}', false, false, 'Ведущий'),
    (3, 'member', '{"projects":{"view":true}}', false, false, 'Исполнитель'), (4, 'member', '{"projects":{"view":true}}', false, false, 'Соисполнитель'), (5, 'member', '{}', false, false, 'Стажёр'),
    (6, 'member', '{"projects":{"view":true}}', true, false, 'Менеджер'), (7, 'member', '{"projects":{"view":true,"edit":true}}', false, false, 'Редактор'),
    (8, 'member', '{"projects":{"view":true,"edit":true,"scope":"own"}}', false, false, 'Партнёр'), (9, 'member', '{"projects":{"view":true}}', false, false, 'Шеф'),
    (10, 'member', '{"projects":{"view":true,"edit":true}}', false, false, 'Бывший'), (11, 'client', '{}', false, false, 'Клиент'), (12, 'member', '{}', false, true, 'Двойник'), (13, 'member', '{}', false, true, 'Двойник'),
    (20, 'agency_owner', '{}', false, false, 'Сосед')) x(n, r, p, pm, dir, nm);
select public._planner_board_seed('57a10000-0000-0000-0000-000000000001');
insert into projects (id, agency_id, name, status, lead_id) values ('57b00000-0000-0000-0000-000000000001', '57a10000-0000-0000-0000-000000000001', 'DeTroyd Smart', 'active', pg_temp.u(2)),
  ('57b00000-0000-0000-0000-000000000002', '57a10000-0000-0000-0000-000000000001', 'DTR SYSTEM', 'done', null);
insert into project_tasks (id, project_id, agency_id, title, status, assignee_id, assignees, created_by, visibility) values
  (pg_temp.k(1), '57b00000-0000-0000-0000-000000000001', '57a10000-0000-0000-0000-000000000001', 'Обложки', 'wait', pg_temp.u(3), jsonb_build_array(pg_temp.u(3), pg_temp.u(4)), pg_temp.u(0), null),
  (pg_temp.k(2), null, '57a10000-0000-0000-0000-000000000001', 'Смета', 'wait', pg_temp.u(3), jsonb_build_array(pg_temp.u(3), pg_temp.u(4)), pg_temp.u(9), 'participants'),
  (pg_temp.k(3), '57b00000-0000-0000-0000-000000000002', '57a10000-0000-0000-0000-000000000001', 'Старая', 'wait', pg_temp.u(3), jsonb_build_array(pg_temp.u(3)), pg_temp.u(0), null),
  (pg_temp.k(4), null, '57a10000-0000-0000-0000-000000000001', 'Общее дело', 'wait', pg_temp.u(3), jsonb_build_array(pg_temp.u(3)), pg_temp.u(0), 'team');
-- правила чтения и правки задач — как в боевой базе (из test_task_planner_ops)
alter table public.project_tasks enable row level security;
drop policy if exists tasks_scope_restrict on public.project_tasks;
create policy tasks_scope_restrict on public.project_tasks as restrictive for select to authenticated
  using ((select public.rls_scope_all()) or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false)
         or project_id is null);
create policy tasks_read on public.project_tasks for select using (exists (select 1 from projects p
  where p.id = project_tasks.project_id and p.agency_id = (select my_agency())
    and ((select can_view('projects')) or (select can_view('deadlines')) or (select can_view('finance')))));
create policy tasks_super_all on public.project_tasks for all using ((select is_super())) with check ((select is_super()));
create policy tasks_write on public.project_tasks for all using (exists (select 1 from projects p
  where p.id = project_tasks.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))))
  with check (exists (select 1 from projects p where p.id = project_tasks.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))));
update profiles set archived_at = now() where id = pg_temp.u(10); update profiles set tg_user_id = '8810' where id = pg_temp.u(10);

-- бот: вызов в подтранзакции (rollback = true — посмотреть и вернуть как было)
create or replace function pg_temp.bot(n int, task int, st text, fr text, rv uuid default null, keep boolean default true) returns jsonb language plpgsql as $$
declare r jsonb; begin
  begin r := public.task_status_tg(pg_temp.k(task), pg_temp.tg(n), st, fr, rv); if not keep then raise exception 'back'; end if;
  exception when others then if sqlerrm <> 'back' then raise; end if; end; return r; end $$;
-- кабинет: тот же человек тем же путём, что index.html; всегда откат. true — база приняла
create or replace function pg_temp.cab(n int, task int, st text) returns boolean language plpgsql as $$
declare c int := 0; pr uuid := (select project_id from project_tasks where id = pg_temp.k(task)); err text; begin
  begin
    perform set_config('request.jwt.claim.sub', pg_temp.u(n)::text, true); perform set_config('role', 'authenticated', true);
    if pr is not null then select count(*) into c from update_project_task(pg_temp.k(task), jsonb_build_object('status', st));
    else update project_tasks set status = st where id = pg_temp.k(task); get diagnostics c = row_count; end if;
    raise exception 'back';
  exception when others then err := sqlerrm; end; return err = 'back' and c = 1; end $$;
create or replace function pg_temp.card(n int, task int) returns jsonb language sql as $$ select public.task_card_tg(pg_temp.k(task), pg_temp.tg(n)) $$;

-- ═══ Кто что может: задача проекта «Обложки» (Ожидание) ═══
select t_st('задача проекта: меняют владелец, директор, ведущий, исполнитель, соисполнитель и право «правка»; проект-менеджер чужого проекта только видит',
  (select string_agg(n || ':' || coalesce(jsonb_array_length(pg_temp.card(n, 1) -> 'to')::text, '-'), ' ' order by n) from unnest(array[0,1,2,3,4,5,6,7,8,9]) n) = '0:3 1:3 2:3 3:3 4:3 5:- 6:0 7:3 8:- 9:0',
  (select string_agg(n || ':' || coalesce(jsonb_array_length(pg_temp.card(n, 1) -> 'to')::text, '-'), ' ' order by n) from unnest(array[0,1,2,3,4,5,6,7,8,9]) n));
select t_st('бот пускает ровно тех, кого пускает кабинет, — каждый статус, каждый человек; где задача не видна, бот строже',
  not exists (select 1 from unnest(array[0,1,2,3,4,5,6,7,8,9]) n, unnest(array['active','review','done']) s
    where (pg_temp.bot(n, 1, s, 'wait', '00000000-0000-0000-0000-000000000000', false) ->> 'ok')::boolean is distinct from pg_temp.cab(n, 1, s)));
select t_st('…и по делу агентства: владелец, директор, исполнители и автор — да, остальным задачи как будто нет',
  not exists (select 1 from unnest(array[0,1,2,3,4,5,6,7,8,9]) n, unnest(array['active','review','done']) s
    where (pg_temp.bot(n, 2, s, 'wait', '00000000-0000-0000-0000-000000000000', false) ->> 'ok')::boolean is distinct from pg_temp.cab(n, 2, s))
  and (select string_agg(n::text, ' ' order by n) from unnest(array[0,1,2,3,4,5,6,7,8,9]) n where (pg_temp.card(n, 2) ->> 'ok')::boolean) = '0 1 3 4 9',
  (select string_agg(n || s || ' ' || coalesce(pg_temp.bot(n, 2, s, 'wait', '00000000-0000-0000-0000-000000000000', false) ->> 'reason', 'ok') || '/' || pg_temp.cab(n, 2, s), ', ') from unnest(array[0,1,2,3,4,5,6,7,8,9]) n, unnest(array['active','review','done']) s));
select t_st('общее дело видят все сотрудники, но меняет его не каждый', (pg_temp.card(5, 4) ->> 'ok')::boolean and pg_temp.card(5, 4) -> 'to' = '[]' and pg_temp.card(5, 4) ->> 'why' = 'forbidden'
  and pg_temp.bot(5, 4, 'done', 'wait') ->> 'reason' = 'forbidden' and not pg_temp.cab(5, 4, 'done'), pg_temp.card(5, 4)::text);
select t_st('кто не видит задачу, не узнаёт ничего: ответ тот же, что у несуществующей',
  pg_temp.card(5, 1) = '{"ok": false, "reason": "not_found"}' and pg_temp.card(20, 1) = pg_temp.card(5, 1) and pg_temp.card(8, 1) = pg_temp.card(5, 1) and pg_temp.card(6, 2) = pg_temp.card(5, 1)
  and pg_temp.bot(20, 1, 'done', 'wait') = pg_temp.card(5, 1) and pg_temp.bot(5, 1, 'done', 'done') = pg_temp.card(5, 1) and pg_temp.card(0, 77) = pg_temp.card(5, 1), pg_temp.bot(20, 1, 'done', 'wait')::text);
select t_st('уволенный, клиент и незнакомый Telegram — no_actor; два профиля на один Telegram — отказ, а не решение за случайного',
  pg_temp.bot(10, 1, 'done', 'wait') ->> 'reason' = 'no_actor' and pg_temp.bot(11, 1, 'done', 'wait') ->> 'reason' = 'no_actor' and pg_temp.bot(77, 1, 'done', 'wait') ->> 'reason' = 'no_actor'
  and public.task_status_tg(pg_temp.k(1), '', 'done', 'wait') ->> 'reason' = 'no_actor' and pg_temp.bot(12, 1, 'done', 'wait') ->> 'reason' = 'ambiguous');
select t_st('после всех отказов задачи на месте, журнала и истории нет', (select count(*) = 4 from project_tasks where id in (select pg_temp.k(n) from generate_series(1, 4) n) and status = 'wait')
  and not exists (select 1 from time_logs where task_id = pg_temp.k(1)) and (select count(*) = 1 from task_history where task_id = pg_temp.k(1)));
select t_st('проект завершён — карточка есть, менять нельзя', pg_temp.card(0, 3) -> 'to' = '[]' and pg_temp.card(0, 3) ->> 'why' = 'project_closed' and pg_temp.bot(3, 3, 'active', 'wait') ->> 'reason' = 'project_closed');
select t_st('несуществующий статус — отказ', pg_temp.bot(3, 1, 'archive', 'wait') ->> 'reason' = 'bad_status' and public.task_status_tg(pg_temp.k(1), '8803', null, 'wait') ->> 'reason' = 'bad_status');

-- ═══ Время задачи проекта ═══
create temp table a1 as select pg_temp.bot(3, 1, 'active', 'wait') r;
select t_st('«В работе»: таймер пошёл по часам базы, в истории — нажавший', (select (r ->> 'ok')::boolean and r ->> 'status' = 'active' and (r #>> '{card,timer}')::boolean and r #>> '{card,status}' = 'active' from a1)
  and (select status = 'active' and abs(extract(epoch from timer_started - now())) < 0.002 and time_spent = 0 from project_tasks where id = pg_temp.k(1))
  and (select changed_by from task_history where task_id = pg_temp.k(1) and new_status = 'active') = pg_temp.u(3), (select r::text from a1));
create temp table a2 as select pg_temp.bot(3, 1, 'active', 'wait') r;
select t_st('нажали второй раз — stale с нынешним статусом, таймер не перезапущен', (select r ->> 'reason' = 'stale' and r ->> 'status' = 'active' and r #>> '{card,status}' = 'active' from a2)
  and (select count(*) = 1 from task_history where task_id = pg_temp.k(1) and new_status = 'active'), (select r::text from a2));
select t_st('старое сообщение чужого не меняет: видел «Ожидание», а задача уже в работе', pg_temp.bot(0, 1, 'done', 'wait') ->> 'reason' = 'stale' and (select status = 'active' from project_tasks where id = pg_temp.k(1)));
select t_st('тот же статус — same', pg_temp.bot(0, 1, 'active', 'active') ->> 'reason' = 'same');
update project_tasks set timer_started = now() - interval '25 minutes', time_spent = 100 where id = pg_temp.k(1);
create temp table a3 as select pg_temp.bot(4, 1, 'done', 'active') r;
select t_st('«Готово»: 25 минут прибавились к 100 с — 1600, таймер стоит, дата завершения есть', (select status = 'done' and time_spent = 1600 and timer_started is null and completed_at is not null from project_tasks where id = pg_temp.k(1)),
  (select time_spent::text from project_tasks where id = pg_temp.k(1)));
select t_st('в журнале — один и тот же отрезок 1500 с, первому ответственному, хотя нажал соисполнитель', (select sum(seconds) = 1500 and count(distinct member_id) = 1 and min(member_id::text) = pg_temp.u(3)::text and abs(extract(epoch from min(started_at) - (now() - interval '25 minutes'))) < 0.002
  from time_logs where task_id = pg_temp.k(1)), (select string_agg(seconds || ' ' || member_id, '; ') from time_logs where task_id = pg_temp.k(1)));
select t_st('у готовой — только «вернуть в работу»', pg_temp.card(3, 1) -> 'to' = '["active"]' and pg_temp.bot(3, 1, 'wait', 'done') ->> 'reason' = 'forbidden');
create temp table a4 as select pg_temp.bot(3, 1, 'active', 'done') r;
select t_st('случайное «Готово» отменяется: снова в работе, накопленное время цело, дата завершения снята', (select (r ->> 'ok')::boolean from a4)
  and (select status = 'active' and time_spent = 1600 and timer_started is not null and completed_at is null from project_tasks where id = pg_temp.k(1)));
update project_tasks set timer_started = now() - interval '40 hours' where id = pg_temp.k(1); delete from time_logs where task_id = pg_temp.k(1);
select pg_temp.bot(3, 1, 'wait', 'active');
select t_st('забытый таймер: 40 часов засчитаны как 16 — 57 600 с и в задаче, и в журнале', (select status = 'wait' and time_spent = 1600 + 57600 from project_tasks where id = pg_temp.k(1))
  and (select sum(seconds) = 57600 from time_logs where task_id = pg_temp.k(1)), (select sum(seconds)::text from time_logs where task_id = pg_temp.k(1)));
delete from time_logs where task_id = pg_temp.k(1); select pg_temp.bot(3, 1, 'active', 'wait');
update project_tasks set timer_started = null where id = pg_temp.k(1); update project_tasks set timer_started = now(), timer_plan_sec = 1500, time_spent = 0 where id = pg_temp.k(1);
alter table project_tasks disable trigger user; update project_tasks set timer_started = now() - interval '2 hours', time_spent = 0 where id = pg_temp.k(1); alter table project_tasks enable trigger user;
select pg_temp.bot(3, 1, 'done', 'active');
select t_st('помидор 25 минут, забытый на два часа: 1500 с, записаны один раз', (select time_spent = 1500 and timer_plan_sec is null from project_tasks where id = pg_temp.k(1))
  and (select sum(seconds) = 1500 from time_logs where task_id = pg_temp.k(1)), (select (select time_spent from project_tasks where id = pg_temp.k(1)) || ' / ' || coalesce(sum(seconds), 0) from time_logs where task_id = pg_temp.k(1)));
delete from time_logs where task_id = pg_temp.k(1);
update project_tasks set status = 'active', timer_started = null, time_spent = 0 where id = pg_temp.k(1);
select pg_temp.bot(3, 1, 'wait', 'active');
select t_st('таймер стоял на паузе — время не растёт, в журнале пусто', (select time_spent = 0 from project_tasks where id = pg_temp.k(1)) and not exists (select 1 from time_logs where task_id = pg_temp.k(1)));

-- ключом службы, как в бою: триггеры и права — боевые, время считается так же
select pg_temp.bot(3, 1, 'active', 'wait'); alter table project_tasks disable trigger user; update project_tasks set timer_started = now() - interval '30 minutes' where id = pg_temp.k(1); alter table project_tasks enable trigger user;
set role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', false); select set_config('request.jwt.claim.role', 'service_role', false);
create temp table s1 as select public.task_status_tg('57c00000-0000-0000-0000-000000000001', '8803', 'wait', 'active') r;
grant select on s1 to public; reset role; select set_config('request.jwt.claims', '', false); select set_config('request.jwt.claim.role', '', false);
select t_st('ключом службы: 30 минут — 1800 с и в задаче, и в журнале, один раз', (select (r ->> 'ok')::boolean from s1) and (select time_spent = 1800 and timer_started is null from project_tasks where id = pg_temp.k(1))
  and (select sum(seconds) = 1800 and min(member_id::text) = pg_temp.u(3)::text from time_logs where task_id = pg_temp.k(1)), (select r::text from s1));
delete from time_logs where task_id = pg_temp.k(1);

-- ═══ На утверждение ═══
select t_st('проверяющих предлагаем: ведущий, проект-менеджер, директор(а), владелец; рядовых — нет', (select string_agg(x ->> 'full_name', ', ' order by o) from jsonb_array_elements(pg_temp.card(3, 1) -> 'reviewers') with ordinality q(x, o)) = 'Ведущий, Менеджер, Двойник, Двойник, Мираншах, Нур-Ислам',
  (select string_agg(x ->> 'full_name', ', ' order by o) from jsonb_array_elements(pg_temp.card(3, 1) -> 'reviewers') with ordinality q(x, o)));
select t_st('проверяющий не назначен — спрашиваем; чужой, клиент и рядовой сотрудник из подделанной кнопки — отказ; задача на месте',
  pg_temp.bot(3, 1, 'review', 'wait') ->> 'reason' = 'need_reviewer' and pg_temp.bot(3, 1, 'review', 'wait', pg_temp.u(20)) ->> 'reason' = 'bad_reviewer' and pg_temp.bot(3, 1, 'review', 'wait', pg_temp.u(11)) ->> 'reason' = 'bad_reviewer'
  and pg_temp.bot(3, 1, 'review', 'wait', pg_temp.u(5)) ->> 'reason' = 'bad_reviewer' and (select status = 'wait' from project_tasks where id = pg_temp.k(1)));
create temp table b1 as select pg_temp.bot(3, 1, 'review', 'wait', pg_temp.u(2)) r;
select t_st('выбрали ведущего: проверяет он, время утверждения пошло, уведомить — его', (select (r ->> 'ok')::boolean and r ->> 'reviewer' = pg_temp.u(2)::text and r -> 'tell' = '[]' from b1)
  and (select status = 'review' and review_by = pg_temp.u(2) and review_kind = 'pm' and abs(extract(epoch from review_started - now())) < 0.002 and timer_started is null from project_tasks where id = pg_temp.k(1)), (select r::text from b1));
select t_st('исполнитель сам не закроет и не заберёт: ждём решения', pg_temp.card(3, 1) -> 'to' = '[]' and pg_temp.card(3, 1) ->> 'why' = 'review_wait' and pg_temp.bot(3, 1, 'done', 'review') ->> 'reason' = 'review_wait'
  and pg_temp.bot(3, 1, 'active', 'review') ->> 'reason' = 'review_wait' and pg_temp.bot(7, 1, 'done', 'review') ->> 'reason' = 'review_wait' and (select status = 'review' from project_tasks where id = pg_temp.k(1)));
alter table project_tasks disable trigger user; update project_tasks set review_started = now() - interval '10 minutes', review_spent = 60 where id = pg_temp.k(1); alter table project_tasks enable trigger user;
create temp table b2 as select pg_temp.bot(2, 1, 'done', 'review') r;
select t_st('проверяющий принимает: готово, 660 с на утверждении, решение в журнале проекта от его имени; сообщить — исполнителю', (select (r ->> 'ok')::boolean and r -> 'tell' = jsonb_build_array(pg_temp.u(3)) from b2)
  and (select status = 'done' and review_spent = 660 and review_by is null from project_tasks where id = pg_temp.k(1))
  and (select details ->> 'to' = 'approve' and details ->> 'source' = 'telegram' and actor_id = pg_temp.u(2) from project_events where entity_id = pg_temp.k(1) and action = 'verdict' order by id desc limit 1), (select r::text from b2));
update project_tasks set status = 'review', review_by = null, review_kind = 'client' where id = pg_temp.k(1);
select t_st('задачу ждёт клиент — не меняет даже владелец', pg_temp.card(0, 1) ->> 'why' = 'client_review' and pg_temp.bot(0, 1, 'done', 'review') ->> 'reason' = 'client_review');
update project_tasks set status = 'active', review_kind = null, review_by = pg_temp.u(9), timer_started = null where id = pg_temp.k(1);
create temp table b3 as select pg_temp.card(3, 1) c, pg_temp.bot(3, 1, 'review', 'active') r;
select t_st('проверяющий назначен заранее — не спрашиваем и ставим его', (select not (c ->> 'ask_reviewer')::boolean and r ->> 'reviewer' = pg_temp.u(9)::text from b3) and (select status = 'review' and review_by = pg_temp.u(9) from project_tasks where id = pg_temp.k(1)));
create temp table b4 as select pg_temp.bot(9, 1, 'active', 'review') r;
select t_st('вернуть на доработку: снова в работе, время пошло', (select (r ->> 'ok')::boolean from b4) and (select status = 'active' and timer_started is not null and review_by is null from project_tasks where id = pg_temp.k(1)));
create temp table b5 as select pg_temp.bot(3, 1, 'review', 'active', '00000000-0000-0000-0000-000000000000') r;
select t_st('«без проверяющего» — явный выбор, уведомлять некого', (select (r ->> 'ok')::boolean and r ->> 'reviewer' is null from b5) and (select status = 'review' and review_by is null and review_kind is null from project_tasks where id = pg_temp.k(1)), (select r::text from b5));
create temp table b6 as select pg_temp.bot(0, 1, 'active', 'review') a; create temp table b7 as select pg_temp.bot(0, 1, 'review', 'active', pg_temp.u(0)) b;
select t_st('владелец проверяет сам — себе не пишем', (select a -> 'tell' = jsonb_build_array(pg_temp.u(3)) from b6) and (select (b ->> 'ok')::boolean and b ->> 'reviewer' is null from b7) and (select review_by = pg_temp.u(0) from project_tasks where id = pg_temp.k(1)), (select b::text from b7));

-- ═══ Дела агентства ═══
create temp table c1 as select pg_temp.bot(3, 2, 'active', 'wait') r;
select t_st('дело: ответственный начал — таймер его; карточка переехала в колонку «В работе»', (select status = 'active' and abs(extract(epoch from timer_started - now())) < 0.002 and timer_by = pg_temp.u(3) and board_column_id = _planner_first_col(agency_id, 'active') from project_tasks where id = pg_temp.k(2)), (select r::text from c1));
alter table project_tasks disable trigger user; update project_tasks set timer_started = now() - interval '30 minutes' where id = pg_temp.k(2); alter table project_tasks enable trigger user;
select t_st('дело: себя проверяющим поставить нельзя — и в списке нет', not exists (select 1 from jsonb_array_elements(pg_temp.card(3, 2) -> 'reviewers') x where x ->> 'id' = pg_temp.u(3)::text) and pg_temp.bot(3, 2, 'review', 'active', pg_temp.u(3)) ->> 'reason' = 'bad_reviewer');
create temp table c2 as select pg_temp.bot(3, 2, 'review', 'active', pg_temp.u(6)) r;
select t_st('дело на утверждение: 1800 с в задаче и в журнале — один раз, проверяет менеджер', (select (r ->> 'ok')::boolean and r ->> 'reviewer' = pg_temp.u(6)::text from c2) and (select status = 'review' and time_spent = 1800 and review_by = pg_temp.u(6) from project_tasks where id = pg_temp.k(2))
  and (select sum(seconds) = 1800 and min(member_id::text) = pg_temp.u(3)::text and bool_and(project_id is null) from time_logs where task_id = pg_temp.k(2)), (select r::text from c2));
select t_st('дело: ответственный и автор решение не примут', pg_temp.bot(3, 2, 'done', 'review') ->> 'reason' = 'review_wait' and pg_temp.bot(9, 2, 'done', 'review') ->> 'reason' = 'review_wait');
create temp table c3 as select pg_temp.bot(6, 2, 'done', 'review') r;
select t_st('дело: проверяющий принял — сообщить обоим исполнителям; сам он дела больше не видит', (select (r ->> 'ok')::boolean and jsonb_array_length(r -> 'tell') = 2 and r ->> 'title' = 'Смета' and r -> 'card' = '{"ok": false, "reason": "not_found"}' from c3), (select r::text from c3));
create temp table c4 as select pg_temp.bot(1, 2, 'active', 'done') r;
select t_st('дело: в работу поставил директор — таймер не его, поэтому стоит', (select r #>> '{card,timer}' = 'false' from c4) and (select status = 'active' and timer_started is null from project_tasks where id = pg_temp.k(2)));

-- ═══ Правила досок, которые держит кабинет ═══
update planner_board_columns set gates = '{subs_done,due}' where agency_id = '57a10000-0000-0000-0000-000000000001' and status = 'done';
update project_tasks set subtasks = '[{"title":"раз","done":true},{"title":"два"},{"title":""}]' where id = pg_temp.k(2);
select t_st('колонка Планёрки не пускает без срока и с открытыми подзадачами — кнопки нет, сказано почему', not (pg_temp.card(3, 2) -> 'to') ? 'done' and pg_temp.card(3, 2) -> 'stop' = '[{"n": 2, "to": "done", "why": "gate", "done": 1, "miss": ["subs", "due"]}]'
  and pg_temp.bot(3, 2, 'done', 'active') ->> 'reason' = 'gate', pg_temp.card(3, 2)::text);
update planner_board_columns set gates = '{}' where agency_id = '57a10000-0000-0000-0000-000000000001' and status = 'done';
update project_tasks set status = 'wait', review_by = null, review_kind = null where id = pg_temp.k(1);
insert into project_tasks (project_id, agency_id, title, status) values ('57b00000-0000-0000-0000-000000000001', '57a10000-0000-0000-0000-000000000001', 'Ролик', 'active');
select set_config('request.jwt.claim.sub', pg_temp.u(0)::text, false);
update projects set kanban = '{"wip":{"on":true,"hard":true,"active":1}}' where id = '57b00000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub', '', false);
select t_st('жёсткий лимит колонки проекта: одна в работе при лимите 1 — вторую не пускаем, «Готово» можно', pg_temp.card(3, 1) -> 'to' = '["review", "done"]' and pg_temp.bot(3, 1, 'active', 'wait') ->> 'reason' = 'wip', pg_temp.card(3, 1)::text);
select set_config('request.jwt.claim.sub', pg_temp.u(0)::text, false);
update projects set kanban = '{"wip":{"on":true,"hard":false,"active":1}}' where id = '57b00000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub', '', false);
select t_st('лимит мягкий — подсказка, а не запрет', pg_temp.card(3, 1) -> 'to' = '["active", "review", "done"]');

-- ═══ Замороженное агентство и личность запроса ═══
update agencies set status = 'suspended' where id = '57a10000-0000-0000-0000-000000000001';
select t_st('агентство заморожено — отказ базы, задача на месте', pg_temp.bot(3, 1, 'done', 'wait') ->> 'reason' = 'agency_frozen' and (select status = 'wait' from project_tasks where id = pg_temp.k(1)), pg_temp.bot(3, 1, 'done', 'wait')::text);
select t_st('после отказа служба снова служба', coalesce(current_setting('request.jwt.claim.sub', true), '') = '' and coalesce(current_setting('request.jwt.claims', true), '') = '' and current_user = 'postgres', current_user::text);
update agencies set status = 'active' where id = '57a10000-0000-0000-0000-000000000001';
set role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', false); select set_config('request.jwt.claim.role', 'service_role', false);
create temp table z1 as select public.task_status_tg('57c00000-0000-0000-0000-000000000001', '8803', 'active', 'wait') r, current_user::text u, current_setting('request.jwt.claims', true) c, current_setting('request.jwt.claim.sub', true) s, current_setting('request.jwt.claim.role', true) l;
create temp table z2 as select public.task_status_tg('57c00000-0000-0000-0000-000000000001', '8800', 'review', 'active', '00000000-0000-0000-0000-000000000000') r;
create temp table z3 as select public.task_status_tg('57c00000-0000-0000-0000-000000000001', '8800', 'done', 'review') r, current_user::text u, current_setting('request.jwt.claims', true) c, current_setting('request.jwt.claim.sub', true) s;
grant select on z1, z2, z3 to public; reset role; select set_config('request.jwt.claims', '', false); select set_config('request.jwt.claim.role', '', false);
select t_st('ключом службы, как бот: работает, а роль и «я» запроса после вызова прежние — и после смены, и после решения', (select (r ->> 'ok')::boolean and u = 'service_role' and c = '{"role":"service_role"}' and coalesce(s, '') = '' and l = 'service_role' from z1)
  and (select (r ->> 'ok')::boolean from z2) and (select (r ->> 'ok')::boolean and u = 'service_role' and c = '{"role":"service_role"}' and coalesce(s, '') = '' from z3), (select r::text || u || c || coalesce(s, '∅') from z1) || (select r::text || u || c || coalesce(s, '∅') from z3));
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000057a000', false);
select t_st('из кабинета обе функции не вызвать, даже владельцу', refused($q$select public.task_status_tg('57c00000-0000-0000-0000-000000000001', '8803', 'wait', 'done')$q$) and refused($q$select public.task_card_tg('57c00000-0000-0000-0000-000000000001', '8803')$q$));
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
select t_st('и без входа', refused($q$select public.task_status_tg('57c00000-0000-0000-0000-000000000001', '8803', 'wait', 'done')$q$) and refused($q$select public.task_card_tg('57c00000-0000-0000-0000-000000000001', '8803')$q$));
reset role;
drop policy tasks_read on public.project_tasks; drop policy tasks_super_all on public.project_tasks; drop policy tasks_write on public.project_tasks; alter table public.project_tasks disable row level security;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
