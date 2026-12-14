-- Статистика читает время дел агентства (миграция 20261214170000_planner_ops_stats), от лица каждой роли.
-- Агентство F2 (DeTroyd Smart): владелец Нур-Ислам (f201), директор Худойберди (f202), PM Мираншах (f203),
-- сотрудник Мираншах (f204), клиент (f205), уволенный (f206); чужое агентство F3 — владелец (f301).
-- Отрезки дел (пишет база, здесь — мимо RLS): f203 — 600 с по скрытому делу, f204 — 900 с по командному, f204 — 300 с по
-- скрытому делу, где он больше не участник. Отрезок проекта DTR SYSTEM: f204 — 1200 с.
-- Посчитано на бумаге: владелец и директор видят 3 отрезка дел (1800 с); PM — 1 (свой, 600); сотрудник — 2 своих (1200);
-- клиент, уволенный и чужой владелец — 0. Записать отрезок дела не может никто.
-- Берёт _results и refused из test_presentations.sql.

create or replace function public.t37(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t37(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function pg_temp.seen() returns text language sql as
  $$ select count(*) || '/' || coalesce(sum(seconds), 0) from public.time_logs where project_id is null and task_id::text like 'f2d00000-%' $$;
create or replace function pg_temp.seen_any() returns bigint language sql as
  $$ select count(*) from public.time_logs where project_id is null $$;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000f2', 'DeTroyd Smart'), ('a1000000-0000-0000-0000-0000000000f3', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000f201', 'a1000000-0000-0000-0000-0000000000f2', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000f202', 'a1000000-0000-0000-0000-0000000000f2', 'member', '{}', true, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000f203', 'a1000000-0000-0000-0000-0000000000f2', 'member', '{}', false, true, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000f204', 'a1000000-0000-0000-0000-0000000000f2', 'member', '{}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000f205', 'a1000000-0000-0000-0000-0000000000f2', 'client', '{}', false, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000f206', 'a1000000-0000-0000-0000-0000000000f2', 'member', '{}', false, false, now(), 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000f301', 'a1000000-0000-0000-0000-0000000000f3', 'agency_owner', '{}', false, false, null, 'Нур-Ислам');
insert into projects (id, agency_id, name, client_id, lead_id, leads) values
  ('f2c00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000f2', 'DTR SYSTEM', '00000000-0000-0000-0000-00000000f205', null, '[]');

alter table public.project_tasks disable row level security;
insert into project_tasks (id, agency_id, title, visibility, assignee_id, assignees, created_by) values
  ('f2d00000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000f2', 'Сверить акт с банком', 'participants', '00000000-0000-0000-0000-00000000f203', '["00000000-0000-0000-0000-00000000f203"]', '00000000-0000-0000-0000-00000000f201'),
  ('f2d00000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-0000000000f2', 'Найм монтажёра', 'team', '00000000-0000-0000-0000-00000000f204', '["00000000-0000-0000-0000-00000000f204"]', '00000000-0000-0000-0000-00000000f201'),
  ('f2d00000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-0000000000f2', 'Пакет документов', 'participants', '00000000-0000-0000-0000-00000000f203', '["00000000-0000-0000-0000-00000000f203"]', '00000000-0000-0000-0000-00000000f201');
insert into time_logs (project_id, task_id, member_id, kind, seconds, started_at) values
  (null, 'f2d00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000f203', 'work', 600, now() - interval '2 hours'),
  (null, 'f2d00000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000f204', 'work', 900, now() - interval '3 hours'),
  (null, 'f2d00000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000f204', 'work', 300, now() - interval '4 hours'),
  ('f2c00000-0000-0000-0000-000000000001', null, '00000000-0000-0000-0000-00000000f204', 'work', 1200, now() - interval '5 hours');
alter table public.project_tasks enable row level security;

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000f201');
select t37('владелец видит все отрезки дел своего агентства: 3 · 1800 с', pg_temp.seen() = '3/1800', pg_temp.seen());
select pg_temp.as_('00000000-0000-0000-0000-00000000f202');
select t37('директор — тоже все: 3 · 1800 с', pg_temp.seen() = '3/1800', pg_temp.seen());
select pg_temp.as_('00000000-0000-0000-0000-00000000f203');
select t37('PM — только свой отрезок: 1 · 600 с', pg_temp.seen() = '1/600', pg_temp.seen_any() || ' ' || pg_temp.seen());
select pg_temp.as_('00000000-0000-0000-0000-00000000f204');
select t37('сотрудник — свои 2 · 1200 с, и по делу, которое ему уже не видно', pg_temp.seen() = '2/1200', pg_temp.seen_any() || ' ' || pg_temp.seen());
select t37('сотрудник не может записать отрезок дела',
  refused($$insert into time_logs (project_id, task_id, member_id, kind, seconds) values (null, 'f2d00000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000f204', 'work', 3600)$$));
select t37('сотрудник не может поменять свой отрезок дела (0 строк)', affected($$update time_logs set seconds = 99999 where project_id is null$$) = 0);
select t37('сотрудник не может удалить свой отрезок дела (0 строк)', affected($$delete from time_logs where project_id is null$$) = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000f201');
select t37('владелец не может поменять отрезок дела (0 строк)', affected($$update time_logs set seconds = 1 where project_id is null$$) = 0);
select t37('владелец не может удалить отрезок дела (0 строк)', affected($$delete from time_logs where project_id is null$$) = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000f205');
select t37('клиент отрезков дел не видит', pg_temp.seen_any() = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000f206');
select t37('уволенный — тоже', pg_temp.seen_any() = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000f301');
select t37('владелец чужого агентства — тоже', pg_temp.seen_any() = 0);
reset role;
select t37('чужое агентство отрезка функция не раскрывает: отвечает только да/нет',
  (select pg_get_function_result('public._planner_log_my_agency(uuid,uuid)'::regprocedure)) = 'boolean');
-- сотрудник с проектами «только свои» (rls_scope_all = ложь) свои отрезки дел всё равно видит
alter function public.rls_scope_all() rename to rls_scope_all_t37;
create function public.rls_scope_all() returns boolean language sql stable as $$ select false $$;
grant execute on function public.rls_scope_all() to public;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000f204');
select t37('сотрудник с областью «только свои проекты» видит свои отрезки дел: 2 · 1200 с', pg_temp.seen() = '2/1200', pg_temp.seen());
reset role;
drop function public.rls_scope_all(); alter function public.rls_scope_all_t37() rename to rls_scope_all;
-- дело удалили (отрезки остаются, task_id пустой): время не пропадает у владельца и у самого сотрудника
alter table public.project_tasks disable row level security;
delete from project_tasks where id = 'f2d00000-0000-0000-0000-000000000002';
update time_logs set task_id = null where task_id = 'f2d00000-0000-0000-0000-000000000002';   -- как внешний ключ on delete set null
alter table public.project_tasks enable row level security;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000f201');
select t37('дело удалили — его 900 с владелец по-прежнему видит (всего 1800)', (select coalesce(sum(seconds), 0) = 1800 from time_logs where project_id is null), (select sum(seconds)::text from time_logs where project_id is null));
select pg_temp.as_('00000000-0000-0000-0000-00000000f301');
select t37('…а владелец чужого агентства — нет', (select count(*) = 0 from time_logs where project_id is null));
reset role;
set role anon;
select t37('аноним отрезков не видит', refused($$select count(*) from time_logs$$) or (select count(*) = 0 from time_logs));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
