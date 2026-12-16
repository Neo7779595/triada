-- Клиент согласует материал кнопкой в Telegram-группе проекта (client_approval_decide_tg).
-- Решает как кабинет: запись task_approvals меняется, триггеры закрывают задачу или
-- возвращают её в работу. Нажать может любой в группе ЭТОГО проекта, кроме сотрудников;
-- второй раз не решить; «Есть правки» — с комментарием; звать — только службе.
-- Миграция 20261216120000_client_approval_tg. Данные свои (префикс f9); _results и refused — из test_presentations.sql.

create or replace function public.tca(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
truncate public._results;

insert into agencies values ('a1000000-0000-0000-0000-0000000000f9', 'F9');
insert into profiles (id, agency_id, role, permissions, tg_user_id) values
  ('00000000-0000-0000-0000-00000000f9f1', 'a1000000-0000-0000-0000-0000000000f9', 'agency_owner', '{}', '7001'),  -- Нур-Ислам, владелец
  ('00000000-0000-0000-0000-00000000f9f2', 'a1000000-0000-0000-0000-0000000000f9', 'member', '{}', '7002'),        -- Мираншах, исполнитель
  ('00000000-0000-0000-0000-00000000f9f3', 'a1000000-0000-0000-0000-0000000000f9', 'client', '{}', '7003');        -- клиент с привязанным Telegram
insert into profiles (id, agency_id, role, permissions, tg_user_id, archived_at) values
  ('00000000-0000-0000-0000-00000000f9f4', 'a1000000-0000-0000-0000-0000000000f9', 'member', '{}', '7004', now()); -- ушедший сотрудник
insert into projects (id, agency_id, name, tg_chat_id) values
  ('f9100000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000f9', 'DeTroyd Smart', '-100901'),
  ('f9100000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000f9', 'DeTroyd System', '-100902');
insert into project_tasks (id, project_id, title, status, assignee_id, review_kind, review_started) values
  ('f9700000-0000-0000-0000-000000000001', 'f9100000-0000-0000-0000-000000000001', 'Контент-план на январь', 'review', '00000000-0000-0000-0000-00000000f9f2', 'client', now() - interval '1 hour'),
  ('f9700000-0000-0000-0000-000000000002', 'f9100000-0000-0000-0000-000000000001', 'Съёмка рилс', 'review', '00000000-0000-0000-0000-00000000f9f2', 'client', now());
insert into task_approvals (id, project_id, task_id, title, stage_name, sent_by) values
  ('f9a00000-0000-0000-0000-000000000001', 'f9100000-0000-0000-0000-000000000001', 'f9700000-0000-0000-0000-000000000001', 'Контент-план на январь', 'Контент', '00000000-0000-0000-0000-00000000f9f1'),
  ('f9a00000-0000-0000-0000-000000000002', 'f9100000-0000-0000-0000-000000000001', 'f9700000-0000-0000-0000-000000000002', 'Съёмка рилс', null, '00000000-0000-0000-0000-00000000f9f1');

create or replace function pg_temp.dec(ap text, chat text, tgu text, verdict text, cm text default null) returns jsonb language sql as
  $$ select public.client_approval_decide_tg(ap::uuid, chat, tgu, 'Клиент DTR SYSTEM', verdict, cm) $$;

-- звать — только службе
set role authenticated;
select tca('сотрудник из кабинета функцию не вызовет',
  refused($q$select public.client_approval_decide_tg('f9a00000-0000-0000-0000-000000000001', '-100901', '9999', 'x', 'approved', null)$q$));
reset role; set role anon;
select tca('и без входа — тоже', refused($q$select public.client_approval_decide_tg('f9a00000-0000-0000-0000-000000000001', '-100901', '9999', 'x', 'approved', null)$q$));
reset role;
grant usage on schema public to service_role;
set role service_role;

-- кто нажал и где
select tca('нажали в группе другого проекта — wrong_chat',
  pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100902', '9999', 'approved') ->> 'reason' = 'wrong_chat');
select tca('в личном чате с ботом — тоже wrong_chat (только группа проекта)',
  pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '9999', '9999', 'approved') ->> 'reason' = 'wrong_chat');
select tca('владелец агентства в группе за клиента не решает — staff',
  pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '7001', 'approved') ->> 'reason' = 'staff');
select tca('и сотрудник — staff', pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '7002', 'approved') ->> 'reason' = 'staff');
select tca('ушедший сотрудник уже не сотрудник — проверка пройдена',
  (pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '7004', 'check') ->> 'ok')::boolean);
select tca('клиент с привязанным Telegram — проверка пройдена',
  (pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '7003', 'check') ->> 'ok')::boolean);
select tca('несуществующая запись — not_found',
  pg_temp.dec('f9a00000-0000-0000-0000-0000000000ff', '-100901', '9999', 'approved') ->> 'reason' = 'not_found');
select tca('неизвестное решение — bad_verdict',
  pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '9999', 'done') ->> 'reason' = 'bad_verdict');
select tca('проверка ничего не меняет — запись ждёт', (select status = 'pending' from task_approvals where id = 'f9a00000-0000-0000-0000-000000000001'));

-- «Есть правки»
select tca('«Есть правки» без комментария — need_comment',
  pg_temp.dec('f9a00000-0000-0000-0000-000000000002', '-100901', '9999', 'changes', '   ') ->> 'reason' = 'need_comment');
select tca('«Есть правки» с комментарием — ok, исполнитель — Мираншах, отправил — Нур-Ислам',
  (select (r ->> 'ok')::boolean and r ->> 'task_assignee' = '00000000-0000-0000-0000-00000000f9f2' and r ->> 'sent_by' = '00000000-0000-0000-0000-00000000f9f1'
          and r ->> 'comment' = 'Замените обложку' and r ->> 'project_name' = 'DeTroyd Smart'
     from (select pg_temp.dec('f9a00000-0000-0000-0000-000000000002', '-100901', '9999', 'changes', '  Замените обложку ') as r) s));
reset role;
select tca('запись: правки, комментарий, решено в Telegram, подпись нажавшего, время решения',
  (select status = 'changes' and comment = 'Замените обложку' and decided_via = 'telegram' and decided_name = 'Клиент DTR SYSTEM' and decided_at is not null
     from task_approvals where id = 'f9a00000-0000-0000-0000-000000000002'));
select tca('задача вернулась в работу, без проверяющего', (select status = 'active' and review_kind is null and review_started is null from project_tasks where id = 'f9700000-0000-0000-0000-000000000002'));
set role service_role;

-- «Согласовать»
select tca('«Согласовать» — ok', (pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '9999', 'approved') ->> 'ok')::boolean);
select tca('второй раз не решить — decided, статус approved',
  (select r ->> 'reason' = 'decided' and r ->> 'status' = 'approved' from (select pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '9999', 'changes', 'передумал') as r) s));
reset role;
select tca('задача закрыта, время проверки (≈ час) сохранено', (select status = 'done' and review_spent >= 3600 and review_started is null from project_tasks where id = 'f9700000-0000-0000-0000-000000000001'));
select tca('ожидание комментария — только служба: authenticated не видит таблицу',
  not has_table_privilege('authenticated', 'public.tg_client_review_waits', 'select') and not has_table_privilege('anon', 'public.tg_client_review_waits', 'insert'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
