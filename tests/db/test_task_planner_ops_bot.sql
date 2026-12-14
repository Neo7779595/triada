-- Бот и напоминания о сроках видят задачи как кабинет (миграция 20261214190000_planner_ops_bot): tg_seen_task_ids.
-- Агентство B7 (DeTroyd System): владелец Нур-Ислам (o), сотрудники Мираншах m1 (смотрит проекты, все проекты),
-- Худойберди m2 (смотрит проекты, «только свои» — команда DeTroyd Smart), Нур-Ислам m3 (без прав на проекты), клиент c.
-- Проекты: DeTroyd Smart (P1), DTR SYSTEM (P2). Чужое агентство B8 — задача X.
-- Задачи: T1 — P1, ответственный m2; T2 — P2, ответственный m2; T5 — P1, ответственный m3;
-- T3 — дело «только участники», автор владелец, ответственный m3; T4 — дело «только участники», ответственный владелец;
-- T6 — дело командное, ответственный владелец.
-- На бумаге (что видит каждый из T1–T6 и X):
--   владелец — T1 T2 T3 T4 T5 T6 (руководитель: всё своё агентство);
--   m1 — T1 T2 T5 (проекты все) + T6 (командное дело); скрытых дел T3, T4 — нет;
--   m2 — T1 T5 (только команда DeTroyd Smart) + T6; T2 (DTR SYSTEM) — нет;
--   m3 — T3 (он ответственный) + T6; задач проектов нет (нет прав), даже T5, где он ответственный;
--   m4 (только «Сроки») — T6: задачи проектов в кабинете он не видит (проверка проекта в tasks_read идёт под RLS projects);
--   m5 (только «Финансы») — T1 T2 T5 T6; уволенный m6 (смотрел проекты) — ничего;
--   директор m7 («только свои», но директор — область не ограничена; руководитель — видит и скрытые дела) — T1–T6;
--   клиент — ничего; X — никому из B7.
-- Берёт _results и refused из test_presentations.sql.

create or replace function public.t_bot(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_bot(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000b7', 'DeTroyd System'), ('a1000000-0000-0000-0000-0000000000b8', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_director, archived_at, full_name) values
  ('00000000-0000-0000-0000-0000000b7a00', 'a1000000-0000-0000-0000-0000000000b7', 'agency_owner', '{}', false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000b7a01', 'a1000000-0000-0000-0000-0000000000b7', 'member', '{"projects":{"view":true}}', false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000b7a02', 'a1000000-0000-0000-0000-0000000000b7', 'member', '{"projects":{"view":true,"scope":"own"}}', false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-0000000b7a03', 'a1000000-0000-0000-0000-0000000000b7', 'member', '{}', false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000b7a04', 'a1000000-0000-0000-0000-0000000000b7', 'member', '{"deadlines":{"view":true}}', false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000b7a05', 'a1000000-0000-0000-0000-0000000000b7', 'member', '{"finance":{"view":true}}', false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-0000000b7a06', 'a1000000-0000-0000-0000-0000000000b7', 'member', '{"projects":{"view":true}}', false, now(), 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000b7a07', 'a1000000-0000-0000-0000-0000000000b7', 'member', '{"projects":{"view":true,"scope":"own"}}', true, null, 'Худойберди'),
  ('00000000-0000-0000-0000-0000000b7a0c', 'a1000000-0000-0000-0000-0000000000b7', 'client', '{}', false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000b8a00', 'a1000000-0000-0000-0000-0000000000b8', 'agency_owner', '{}', false, null, 'Худойберди');
insert into projects (id, agency_id, name, status) values
  ('b7c00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000b7', 'DeTroyd Smart', 'active'),
  ('b7c00000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000b7', 'DTR SYSTEM', 'active'),
  ('b8c00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000b8', 'DTR SYSTEM', 'active');
insert into project_members (project_id, member_id) values ('b7c00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000b7a02');

select set_config('request.jwt.claim.sub', '', false);
insert into project_tasks (id, agency_id, project_id, title, assignee_id, assignees, created_by, visibility) values
  ('b7d00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000b7', 'b7c00000-0000-0000-0000-000000000001', 'T1', '00000000-0000-0000-0000-0000000b7a02', '[]', '00000000-0000-0000-0000-0000000b7a00', null),
  ('b7d00000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000b7', 'b7c00000-0000-0000-0000-000000000002', 'T2', '00000000-0000-0000-0000-0000000b7a02', '[]', '00000000-0000-0000-0000-0000000b7a00', null),
  ('b7d00000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-0000000000b7', null, 'T3', '00000000-0000-0000-0000-0000000b7a03', '["00000000-0000-0000-0000-0000000b7a03"]', '00000000-0000-0000-0000-0000000b7a00', 'participants'),
  ('b7d00000-0000-0000-0000-000000000004', 'a1000000-0000-0000-0000-0000000000b7', null, 'T4', '00000000-0000-0000-0000-0000000b7a00', '["00000000-0000-0000-0000-0000000b7a00"]', '00000000-0000-0000-0000-0000000b7a00', 'participants'),
  ('b7d00000-0000-0000-0000-000000000005', 'a1000000-0000-0000-0000-0000000000b7', 'b7c00000-0000-0000-0000-000000000001', 'T5', '00000000-0000-0000-0000-0000000b7a03', '[]', '00000000-0000-0000-0000-0000000b7a00', null),
  ('b7d00000-0000-0000-0000-000000000006', 'a1000000-0000-0000-0000-0000000000b7', null, 'T6', '00000000-0000-0000-0000-0000000b7a00', '["00000000-0000-0000-0000-0000000b7a00"]', '00000000-0000-0000-0000-0000000b7a00', 'team'),
  ('b8d00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000b8', 'b8c00000-0000-0000-0000-000000000001', 'X', '00000000-0000-0000-0000-0000000b8a00', '[]', '00000000-0000-0000-0000-0000000b8a00', null);

create or replace function pg_temp.seen(who text) returns text language sql as $$
  select coalesce(string_agg(t.title, ' ' order by t.title), '∅')
  from public.project_tasks t
  where t.id = any(public.tg_seen_task_ids(('00000000-0000-0000-0000-0000000b' || who)::uuid,
                   array(select id from public.project_tasks where title in ('T1','T2','T3','T4','T5','T6','X')))) $$;

select t_bot('владелец видит все задачи и дела своего агентства — T1–T6, чужую X — нет', pg_temp.seen('7a00') = 'T1 T2 T3 T4 T5 T6', pg_temp.seen('7a00'));
select t_bot('сотрудник со всеми проектами — задачи проектов и командное дело, скрытых дел — нет', pg_temp.seen('7a01') = 'T1 T2 T5 T6', pg_temp.seen('7a01'));
select t_bot('сотрудник «только свои проекты» — только команда DeTroyd Smart и командное дело; T2 в DTR SYSTEM, где он ответственный, — нет',
  pg_temp.seen('7a02') = 'T1 T5 T6', pg_temp.seen('7a02'));
select t_bot('сотрудник без прав на проекты — только свои и командные дела; T5, где он ответственный, — нет', pg_temp.seen('7a03') = 'T3 T6', pg_temp.seen('7a03'));
select t_bot('сотрудник только с правом «Сроки» — задач проектов не видит (как в кабинете), только командное дело', pg_temp.seen('7a04') = 'T6', pg_temp.seen('7a04'));
select t_bot('сотрудник только с правом «Финансы» — задачи проектов и командное дело', pg_temp.seen('7a05') = 'T1 T2 T5 T6', pg_temp.seen('7a05'));
select t_bot('директор — все задачи проектов (область не ограничена) и все дела, в том числе скрытые', pg_temp.seen('7a07') = 'T1 T2 T3 T4 T5 T6', pg_temp.seen('7a07'));
select t_bot('уволенному — ничего', pg_temp.seen('7a06') = '∅', pg_temp.seen('7a06'));
select t_bot('клиенту — ничего', pg_temp.seen('7a0c') = '∅', pg_temp.seen('7a0c'));
-- «я» службы до вызова задан явно и внутри одной транзакции (в автокоммите откатилось бы само)
begin;
select set_config('request.jwt.claim.sub', 'служба', true), set_config('request.jwt.claim.role', 'service_role', true),
       set_config('request.jwt.claims', '{"role":"service_role"}', true);
select public.tg_seen_task_ids('00000000-0000-0000-0000-0000000b7a01', array['b7d00000-0000-0000-0000-000000000001'::uuid]);
create temp table _was as select current_setting('request.jwt.claim.sub', true) s, current_setting('request.jwt.claim.role', true) r, current_setting('request.jwt.claims', true) c;
commit;
select t_bot('после проверки «я», роль и claims службы в той же транзакции — прежние',
  (select s = 'служба' and r = 'service_role' and c = '{"role":"service_role"}' from _was), (select s || ' ' || r || ' ' || c from _was));
select set_config('request.jwt.claim.sub', '', false);
select t_bot('пустой человек или пустой список — пусто, без ошибки',
  public.tg_seen_task_ids(null, array['b7d00000-0000-0000-0000-000000000001'::uuid]) = '{}'
  and public.tg_seen_task_ids('00000000-0000-0000-0000-0000000b7a00', '{}') = '{}');
select t_bot('больше 5000 задач за раз — отказ', refused($q$select public.tg_seen_task_ids('00000000-0000-0000-0000-0000000b7a00', array(select gen_random_uuid() from generate_series(1, 5001)))$q$));
select t_bot('проверка без «от имени» (служба, чужой человек) — нет', not public._planner_task_seen('00000000-0000-0000-0000-0000000b7a00', 'b7d00000-0000-0000-0000-000000000001'));
select t_bot('из кабинета не вызвать: tg_seen_task_ids и _planner_task_seen — только служба',
  not has_function_privilege('authenticated', 'public.tg_seen_task_ids(uuid, uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.tg_seen_task_ids(uuid, uuid[])', 'execute')
  and has_function_privilege('service_role', 'public.tg_seen_task_ids(uuid, uuid[])', 'execute')
  and not has_function_privilege('authenticated', 'public._planner_task_seen(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public._planner_task_seen(uuid, uuid)', 'execute'));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000b7a02');
select t_bot('…и сотрудник не может спросить о задачах коллеги', refused($q$select public.tg_seen_task_ids('00000000-0000-0000-0000-0000000b7a00', array['b7d00000-0000-0000-0000-000000000004'::uuid])$q$));
reset role;
select set_config('request.jwt.claim.sub', '', false);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
