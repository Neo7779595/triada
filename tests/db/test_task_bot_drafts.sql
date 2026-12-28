-- Бот создаёт задачи и записи в расписание от имени человека (миграция 20261229120000_bot_drafts): bot_draft_commit.
-- Агентство E7 (DeTroyd System): владелец Нур-Ислам (o, tg 779100), проектный менеджер Мираншах (m1, tg 779101, правит проекты),
-- Стажёр (m2, tg 779102, без прав), уволенный (m3, tg 779103), клиент (c, tg 779104). Чужое агентство E8 — владелец x.
-- На бумаге: дело агентства коллеге ставят владелец и ПМ, стажёр — только себе; задачу проекта — кто правит проекты;
-- второе нажатие не делает вторую запись; отказ ничего не оставляет.
create or replace function public.t_bd(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_bd(text, boolean, text) to authenticated, anon;
truncate public._results;
select set_config('request.jwt.claim.sub', '', false);
insert into agencies (id, name) values ('bda10000-0000-0000-0000-00000000bd01', 'DeTroyd System'), ('bda20000-0000-0000-0000-00000000bd02', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_pm, archived_at, full_name, tg_user_id) values
  ('00000000-0000-0000-0000-00000bd17a00', 'bda10000-0000-0000-0000-00000000bd01', 'agency_owner', '{}', false, null, 'Нур-Ислам', '779100'),
  ('00000000-0000-0000-0000-00000bd17a01', 'bda10000-0000-0000-0000-00000000bd01', 'member', '{"projects":{"view":true,"edit":true}}', true, null, 'Мираншах', '779101'),
  ('00000000-0000-0000-0000-00000bd17a02', 'bda10000-0000-0000-0000-00000000bd01', 'member', '{}', false, null, 'Стажёр', '779102'),
  ('00000000-0000-0000-0000-00000bd17a03', 'bda10000-0000-0000-0000-00000000bd01', 'member', '{}', false, now(), 'Стажёр', '779103'),
  ('00000000-0000-0000-0000-00000bd17a04', 'bda10000-0000-0000-0000-00000000bd01', 'client', '{}', false, null, 'Мираншах', '779104'),
  ('00000000-0000-0000-0000-00000bd28a00', 'bda20000-0000-0000-0000-00000000bd02', 'agency_owner', '{}', false, null, 'Нур-Ислам', '779200');
insert into projects (id, agency_id, name, status) values ('bdc10000-0000-0000-0000-000000000001', 'bda10000-0000-0000-0000-00000000bd01', 'DeTroyd Smart', 'active'),
  ('bdc20000-0000-0000-0000-000000000001', 'bda20000-0000-0000-0000-00000000bd02', 'DTR SYSTEM', 'active');

create or replace function pg_temp.dr(who text, k text, r jsonb, f jsonb default '[]') returns uuid language plpgsql as $$
declare v uuid; begin
  update bot_drafts set state = 'cancel' where profile_id = ('00000000-0000-0000-0000-00000bd17a' || who)::uuid and state = 'open';
  insert into bot_drafts (profile_id, tg_user_id, src, kind, data) values (('00000000-0000-0000-0000-00000bd17a' || who)::uuid, '7791' || who, gen_random_uuid()::text, k, jsonb_build_object('row', r, 'files', f)) returning id into v; return v; end $$;
create or replace function pg_temp.go(who text, k text, r jsonb, f jsonb default '[]') returns jsonb language sql as $$ select public.bot_draft_commit(pg_temp.dr(who, k, r, f), '7791' || who) $$;

create temp table r as select pg_temp.go('00', 'task', '{"title":"Подготовиться к тендеру","assignees":["00000000-0000-0000-0000-00000bd17a01"],"review_by":"00000000-0000-0000-0000-00000bd17a00","due_date":"2026-12-31","due_time":"18:00","attachments":[{"type":"link","url":"https://example.com","name":"Смета"}]}',
  '[{"type":"file","path":"bda10000-0000-0000-0000-00000000bd01/bot/1_a.pdf","name":"a.pdf"}]') v;
select t_bd('владелец ставит дело агентства коллеге: исполнитель, проверяющий, срок, ссылка и файл на месте, автор — владелец',
  (select count(*) = 1 from project_tasks t, r where t.id = (r.v->>'id')::uuid and t.project_id is null and t.agency_id = 'bda10000-0000-0000-0000-00000000bd01' and t.assignee_id = '00000000-0000-0000-0000-00000bd17a01'
     and t.assignees = '["00000000-0000-0000-0000-00000bd17a01"]' and t.review_by = '00000000-0000-0000-0000-00000bd17a00' and t.due_date = '2026-12-31' and t.due_time = '18:00' and jsonb_array_length(t.attachments) = 2
     and t.created_by = '00000000-0000-0000-0000-00000bd17a00' and t.status = 'wait'), (select v::text from r));
create temp table d2 as select pg_temp.dr('00', 'task', '{"title":"Двойное нажатие"}') id;
create temp table r2 as select public.bot_draft_commit(id, '779100') a from d2; create temp table r3 as select public.bot_draft_commit(id, '779100') b from d2;
select t_bd('нажали дважды — задача одна, второй ответ ведёт к ней же; без исполнителя — на себя', (select count(*) = 1 from project_tasks where title = 'Двойное нажатие' and assignee_id = '00000000-0000-0000-0000-00000bd17a00')
  and (select (a->>'id') = (b->>'id') and (b->>'again')::boolean from r2, r3), (select b::text from r3));
create temp table r4 as select pg_temp.go('02', 'task', '{"title":"Чужому","assignees":["00000000-0000-0000-0000-00000bd17a01"]}') v;
select t_bd('стажёр ставит дело коллеге — отказ базы, задачи нет, черновик остался открытым', (select not (v->>'ok')::boolean and v->>'reason' = 'planner_assign_others_forbidden' from r4)
  and not exists (select 1 from project_tasks where title = 'Чужому') and exists (select 1 from bot_drafts where data->'row'->>'title' = 'Чужому' and state = 'open'), (select v::text from r4));
select t_bd('себе — может', (pg_temp.go('02', 'task', '{"title":"Себе"}')->>'ok')::boolean);
create temp table r5 as select pg_temp.go('01', 'task', '{"title":"Обложки","project_id":"bdc10000-0000-0000-0000-000000000001","assignees":["00000000-0000-0000-0000-00000bd17a02"],"review_by":"00000000-0000-0000-0000-00000bd17a00"}') v;
select t_bd('ПМ ставит задачу проекта вместе с проверяющим', (select count(*) = 1 from project_tasks t, r5 where t.id = (r5.v->>'id')::uuid and t.project_id = 'bdc10000-0000-0000-0000-000000000001' and t.review_by = '00000000-0000-0000-0000-00000bd17a00'), (select v::text from r5));
create temp table r6 as select pg_temp.go('02', 'task', '{"title":"Не мой проект","project_id":"bdc10000-0000-0000-0000-000000000001"}') a, pg_temp.go('00', 'task', '{"title":"Чужой проект","project_id":"bdc20000-0000-0000-0000-000000000001"}') b;
select t_bd('без права на проекты и в чужое агентство — отказ', (select not (a->>'ok')::boolean and not (b->>'ok')::boolean from r6) and not exists (select 1 from project_tasks where title in ('Не мой проект', 'Чужой проект')), (select a::text || b::text from r6));
create temp table r7 as select pg_temp.go('00', 'booking', '{"title":"Съёмка","kind":"shoot","starts_at":"2026-12-30T10:00:00Z","ends_at":"2026-12-30T12:00:00Z","location":"Студия","assignees":["00000000-0000-0000-0000-00000bd17a01","00000000-0000-0000-0000-00000bd17a00"]}') v;
select t_bd('запись в расписание с двумя участниками', (select count(*) = 1 from bookings b, r7 where b.id = (r7.v->>'id')::uuid and b.kind = 'shoot' and b.created_by = '00000000-0000-0000-0000-00000bd17a00') and (select count(*) = 2 from booking_members m, r7 where m.booking_id = (r7.v->>'id')::uuid), (select v::text from r7));
create temp table r8 as select pg_temp.go('00', 'booking', '{"title":"Конец раньше","starts_at":"2026-12-30T12:00:00Z","ends_at":"2026-12-30T10:00:00Z"}') a, pg_temp.go('00', 'booking', '{"title":"Чужой участник","starts_at":"2026-12-30T10:00:00Z","ends_at":"2026-12-30T11:00:00Z","assignees":["00000000-0000-0000-0000-00000bd28a00"]}') b;
select t_bd('конец раньше начала и участник из чужого агентства — отказ, записи нет', (select a->>'reason' = 'booking_time_wrong' and b->>'reason' = 'assignee_wrong_agency' from r8) and not exists (select 1 from bookings where title in ('Конец раньше', 'Чужой участник')), (select a::text || b::text from r8));
select t_bd('файл не из папки агентства не прикрепить', pg_temp.go('00', 'task', '{"title":"Чужой файл"}', '[{"path":"bda20000-0000-0000-0000-00000000bd02/bot/x"}]')->>'reason' = 'file_foreign' and not exists (select 1 from project_tasks where title = 'Чужой файл'));
select t_bd('чужой Telegram, уволенный и клиент — никак', public.bot_draft_commit(pg_temp.dr('00', 'task', '{"title":"Подмена"}'), '779200')->>'reason' = 'no_actor'
  and pg_temp.go('03', 'task', '{"title":"Подмена"}')->>'reason' = 'no_actor' and pg_temp.go('04', 'task', '{"title":"Подмена"}')->>'reason' = 'no_actor' and not exists (select 1 from project_tasks where title = 'Подмена'));
insert into planner_directions (id, agency_id, name) values ('bdd10000-0000-0000-0000-000000000001', 'bda10000-0000-0000-0000-00000000bd01', 'Тендер'), ('bdd20000-0000-0000-0000-000000000001', 'bda20000-0000-0000-0000-00000000bd02', 'Чужое');
create temp table r9 as select pg_temp.go('00', 'task', '{"title":"С направлением","difficulty":"hard","direction_id":"bdd10000-0000-0000-0000-000000000001","subtasks":[{"title":"раз","done":false}]}') a, pg_temp.go('00', 'task', '{"title":"Чужое направление","direction_id":"bdd20000-0000-0000-0000-000000000001"}') b;
select t_bd('сложность, направление и подзадачи сохраняются; направление чужого агентства — отказ', (select count(*) = 1 from project_tasks t, r9 where t.id = (r9.a->>'id')::uuid and t.difficulty = 'hard' and t.direction_id = 'bdd10000-0000-0000-0000-000000000001' and jsonb_array_length(t.subtasks) = 1)
  and (select b->>'reason' = 'planner_direction_wrong' from r9) and not exists (select 1 from project_tasks where title = 'Чужое направление'), (select a::text || b::text from r9));
select t_bd('без названия и отменённый — не создать', pg_temp.go('00', 'task', '{"title":"  "}')->>'reason' = 'no_title' and (select public.bot_draft_commit(id, '779100')->>'reason' = 'closed' from bot_drafts where state = 'cancel' and tg_user_id = '779100' limit 1));
select t_bd('после вызова служба снова служба: ни чужого «я», ни чужой роли', coalesce(current_setting('request.jwt.claim.sub', true), '') = '' and current_user = 'postgres', current_user::text);
select t_bd('повтор того же сообщения и второй открытый черновик база не пустит', refused($q$insert into bot_drafts (profile_id, tg_user_id, src, kind) select profile_id, tg_user_id, src, kind from bot_drafts limit 1$q$)
  and refused($q$insert into bot_drafts (profile_id, tg_user_id, src, kind) select profile_id, tg_user_id, 'ещё', kind from bot_drafts where state = 'open' limit 1$q$));
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000bd17a00', false);
select t_bd('из кабинета черновики не прочитать и функцию не вызвать', refused('select * from public.bot_drafts') and refused($q$select public.bot_draft_commit(gen_random_uuid(), '779100')$q$));
reset role; select set_config('request.jwt.claim.sub', '', false);
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
