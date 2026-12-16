-- Клиент согласует материал кнопкой в Telegram-группе проекта (client_approval_decide_tg).
-- Решает как кабинет: запись task_approvals меняется, триггеры закрывают задачу или
-- возвращают её в работу. Нажать может любой в группе ЭТОГО проекта, кроме сотрудников;
-- второй раз не решить; «Есть правки» — с комментарием; устаревший раунд не решается; звать — только службе.
-- След решения (decided_via / decided_name / decided_tg_id) пишет только служба; клиент в кабинете
-- решает только ждущие записи.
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
insert into profiles (id, agency_id, role, permissions, tg_user_id) values
  ('00000000-0000-0000-0000-00000000f9f5', null, 'superadmin', '{}', '7005');                                    -- суперадмин платформы
insert into projects (id, agency_id, name, tg_chat_id, client_id) values
  ('f9100000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000f9', 'DeTroyd Smart', '-100901', '00000000-0000-0000-0000-00000000f9f3'),
  ('f9100000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000f9', 'DeTroyd System', '-100902', null),
  ('f9100000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-0000000000f9', 'DTR SYSTEM', null, null);
insert into project_tasks (id, project_id, title, status, assignee_id, review_kind, review_started) values
  ('f9700000-0000-0000-0000-000000000001', 'f9100000-0000-0000-0000-000000000001', 'Контент-план на январь', 'review', '00000000-0000-0000-0000-00000000f9f2', 'client', now() - interval '1 hour'),
  ('f9700000-0000-0000-0000-000000000002', 'f9100000-0000-0000-0000-000000000001', 'Съёмка рилс', 'review', '00000000-0000-0000-0000-00000000f9f2', 'client', now());
insert into project_tasks (id, project_id, title, status, assignee_id, review_kind) values
  ('f9700000-0000-0000-0000-000000000003', 'f9100000-0000-0000-0000-000000000001', 'Баннеры', 'review', '00000000-0000-0000-0000-00000000f9f2', 'client'),
  ('f9700000-0000-0000-0000-000000000004', 'f9100000-0000-0000-0000-000000000001', 'Логотип', 'review', '00000000-0000-0000-0000-00000000f9f2', 'client');
insert into task_approvals (id, project_id, task_id, title, stage_name, sent_by, sent_at, round) values
  ('f9a00000-0000-0000-0000-000000000001', 'f9100000-0000-0000-0000-000000000001', 'f9700000-0000-0000-0000-000000000001', 'Контент-план на январь', 'Контент', '00000000-0000-0000-0000-00000000f9f1', now(), 1),
  ('f9a00000-0000-0000-0000-000000000002', 'f9100000-0000-0000-0000-000000000001', 'f9700000-0000-0000-0000-000000000002', 'Съёмка рилс', null, '00000000-0000-0000-0000-00000000f9f1', now(), 1),
  -- «Баннеры»: раунд 1 без ответа, потом отправили раунд 2
  ('f9a00000-0000-0000-0000-000000000003', 'f9100000-0000-0000-0000-000000000001', 'f9700000-0000-0000-0000-000000000003', 'Баннеры', null, '00000000-0000-0000-0000-00000000f9f1', now() - interval '2 days', 1),
  ('f9a00000-0000-0000-0000-000000000004', 'f9100000-0000-0000-0000-000000000001', 'f9700000-0000-0000-0000-000000000003', 'Баннеры', null, '00000000-0000-0000-0000-00000000f9f1', now(), 2),
  -- «Логотип» — для кабинета клиента
  ('f9a00000-0000-0000-0000-000000000005', 'f9100000-0000-0000-0000-000000000001', 'f9700000-0000-0000-0000-000000000004', 'Логотип', null, '00000000-0000-0000-0000-00000000f9f1', now(), 1),
  ('f9a00000-0000-0000-0000-000000000006', 'f9100000-0000-0000-0000-000000000003', null, 'Афиша', null, '00000000-0000-0000-0000-00000000f9f1', now(), 1);
-- забытый вопрос недельной давности — функция его уберёт
insert into tg_client_review_waits (chat_id, tg_user_id, approval_id, created_at) values ('-100901', '7777', 'f9a00000-0000-0000-0000-000000000002', now() - interval '7 days');

create or replace function pg_temp.dec(ap text, chat text, tgu text, verdict text, cm text default null) returns jsonb language sql as
  $$ select public.client_approval_decide_tg(ap::uuid, chat, tgu, 'Клиент DTR SYSTEM', verdict, cm) $$;

-- звать — только службе
select tca('сотрудник из кабинета и гость без входа функцию не вызовут, служба — да',
  not has_function_privilege('authenticated', 'public.client_approval_decide_tg(uuid,text,text,text,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.client_approval_decide_tg(uuid,text,text,text,text,text)', 'execute')
  and has_function_privilege('service_role', 'public.client_approval_decide_tg(uuid,text,text,text,text,text)', 'execute'));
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
select tca('и суперадмин платформы — staff', pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '7005', 'approved') ->> 'reason' = 'staff');
select tca('проект без группы — wrong_chat', pg_temp.dec('f9a00000-0000-0000-0000-000000000006', '-100901', '9999', 'approved') ->> 'reason' = 'wrong_chat');
select tca('старый раунд «Баннеров» (уже отправили новый) — superseded, задачу не трогает',
  pg_temp.dec('f9a00000-0000-0000-0000-000000000003', '-100901', '9999', 'approved') ->> 'reason' = 'superseded');
select tca('новый раунд «Баннеров» — можно', (pg_temp.dec('f9a00000-0000-0000-0000-000000000004', '-100901', '9999', 'check') ->> 'ok')::boolean);
select tca('забытый вопрос недельной давности убран', not exists (select 1 from tg_client_review_waits where tg_user_id = '7777'));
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
select tca('запись: правки, комментарий, решено в Telegram, подпись и Telegram-id нажавшего, время решения',
  (select status = 'changes' and comment = 'Замените обложку' and decided_via = 'telegram' and decided_name = 'Клиент DTR SYSTEM'
          and decided_tg_id = '9999' and decided_at is not null
     from task_approvals where id = 'f9a00000-0000-0000-0000-000000000002'));
select tca('задача вернулась в работу, без проверяющего', (select status = 'active' and review_kind is null and review_started is null from project_tasks where id = 'f9700000-0000-0000-0000-000000000002'));
set role service_role;

-- «Согласовать»
select tca('«Согласовать» — ok', (pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '9999', 'approved') ->> 'ok')::boolean);
select tca('второй раз не решить — decided, статус approved',
  (select r ->> 'reason' = 'decided' and r ->> 'status' = 'approved' from (select pg_temp.dec('f9a00000-0000-0000-0000-000000000001', '-100901', '9999', 'changes', 'передумал') as r) s));
reset role;
select tca('задача закрыта, время проверки (≈ час) сохранено', (select status = 'done' and review_spent >= 3600 and review_started is null from project_tasks where id = 'f9700000-0000-0000-0000-000000000001'));
select tca('второе решение после правок — decided, статус changes',
  (select r ->> 'reason' = 'decided' and r ->> 'status' = 'changes' from (select pg_temp.dec('f9a00000-0000-0000-0000-000000000002', '-100901', '9999', 'approved') as r) s));

-- кабинет клиента: след решения не подделать, решённое не перерешить
create or replace function pg_temp.as_(uid text) returns void language sql as $$ select set_config('request.jwt.claim.sub', uid, false) $$;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000f9f3');
update task_approvals set status = 'approved', decided_via = 'telegram', decided_name = 'Нур-Ислам', decided_tg_id = '7001'
 where id = 'f9a00000-0000-0000-0000-000000000005';
select tca('клиент решил в кабинете — «решено в кабинете», без чужого имени и Telegram',
  (select status = 'approved' and decided_via = 'cabinet' and decided_name is null and decided_tg_id is null from task_approvals where id = 'f9a00000-0000-0000-0000-000000000005'));
update task_approvals set status = 'changes', comment = 'передумал' where id = 'f9a00000-0000-0000-0000-000000000001';
select tca('решённое в Telegram клиент из кабинета не перерешит',
  (select status = 'approved' and decided_via = 'telegram' from task_approvals where id = 'f9a00000-0000-0000-0000-000000000001'));
select pg_temp.as_('00000000-0000-0000-0000-00000000f9f1');
update task_approvals set decided_via = 'telegram', decided_name = 'Клиент' where id = 'f9a00000-0000-0000-0000-000000000005';
select tca('и владелец агентства след решения не перепишет',
  (select decided_via = 'cabinet' and decided_name is null from task_approvals where id = 'f9a00000-0000-0000-0000-000000000005'));
reset role; select set_config('request.jwt.claim.sub', '', false);

select tca('ожидание комментария — только служба: authenticated не видит таблицу',
  not has_table_privilege('authenticated', 'public.tg_client_review_waits', 'select') and not has_table_privilege('anon', 'public.tg_client_review_waits', 'insert'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
