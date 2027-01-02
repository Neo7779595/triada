-- «Циклы»: факты одним запросом. Кто видит раздел, чьи проекты и чьи имена; задачи вне периода не приходят; факты равны журналам.
truncate public._results;
create or replace function public.t_or(name text, ok boolean, got text default null) returns void language sql security definer as
  $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_or(text, boolean, text) to authenticated, anon;
create or replace function pg_temp.as_(uid text) returns void language sql as $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function pg_temp.er(q text) returns text language plpgsql as $f$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $f$;
create or replace function pg_temp.ids(j jsonb) returns text language sql as $$ select string_agg(right(x->>'id', 1), '' order by x->>'id') from jsonb_array_elements(j->'tasks') x $$;
insert into agencies (id, name) values ('0e540000-0000-0000-0000-000000000001', 'DeTroyd Smart'), ('0e540000-0000-0000-0000-000000000002', 'DeTroyd System');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-0000000e5401', '0e540000-0000-0000-0000-000000000001', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000e5402', '0e540000-0000-0000-0000-000000000001', 'member', '{"projects":{"view":true,"scope":"assigned"},"cycles":{"view":true}}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000e5403', '0e540000-0000-0000-0000-000000000001', 'member', '{"projects":{"view":true}}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000e5404', '0e540000-0000-0000-0000-000000000002', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000e5405', '0e540000-0000-0000-0000-000000000001', 'client', '{"cycles":{"view":true}}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000e5406', '0e540000-0000-0000-0000-000000000001', 'member', '{"cycles":{"view":true}}', false, false, now(), 'Мираншах');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5401'); select public.planner_board_ensure();
insert into projects (id, agency_id, name, status) values ('0e54a000-0000-0000-0000-000000000001', '0e540000-0000-0000-0000-000000000001', 'DTR SYSTEM', 'active'), ('0e54a000-0000-0000-0000-000000000002', '0e540000-0000-0000-0000-000000000001', 'DeTroyd System', 'active');
insert into project_members (project_id, member_id) values ('0e54a000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000e5402');
select set_config('session_replication_role', 'replica', false);
insert into project_tasks (id, agency_id, project_id, title, status, assignee_id, assignees, created_at, completed_at, time_spent, qty, visibility, due_date) values
  ('0e54c000-0000-0000-0000-000000000001', '0e540000-0000-0000-0000-000000000001', '0e54a000-0000-0000-0000-000000000001', 'Монтаж', 'done', '00000000-0000-0000-0000-0000000e5402', '["00000000-0000-0000-0000-0000000e5402"]', '2026-12-03', '2026-12-10', 7200, 3, null, '2026-12-11'),
  ('0e54c000-0000-0000-0000-000000000002', '0e540000-0000-0000-0000-000000000001', '0e54a000-0000-0000-0000-000000000002', 'Дизайн', 'wait', '00000000-0000-0000-0000-0000000e5403', '[]', '2026-12-03', null, 0, 1, null, null),
  ('0e54c000-0000-0000-0000-000000000003', '0e540000-0000-0000-0000-000000000001', '0e54a000-0000-0000-0000-000000000001', 'Давно готово', 'done', null, '[]', '2026-08-03', '2026-08-10', 0, 1, null, null),
  ('0e54c000-0000-0000-0000-000000000004', '0e540000-0000-0000-0000-000000000001', null, 'Дело владельца', 'active', '00000000-0000-0000-0000-0000000e5401', '[]', '2026-12-03', null, 0, 1, 'participants', null),
  ('0e54c000-0000-0000-0000-000000000005', '0e540000-0000-0000-0000-000000000001', null, 'Дело сотрудника', 'active', '00000000-0000-0000-0000-0000000e5402', '[]', '2026-12-03', null, 0, 1, 'participants', null),
  ('0e54c000-0000-0000-0000-000000000006', '0e540000-0000-0000-0000-000000000002', null, 'Чужое', 'active', '00000000-0000-0000-0000-0000000e5404', '[]', '2026-12-03', null, 0, 1, 'team', null);
insert into task_spans (task_id, state, who, started_at, ended_at, next, first) values
  ('0e54c000-0000-0000-0000-000000000001', 'wait', '00000000-0000-0000-0000-0000000e5402', '2026-12-03 00:00+00', '2026-12-04 00:00+00', 'work', true), ('0e54c000-0000-0000-0000-000000000001', 'work', '00000000-0000-0000-0000-0000000e5402', '2026-12-04 00:00+00', '2026-12-08 00:00+00', 'us', false),
  ('0e54c000-0000-0000-0000-000000000001', 'us', '00000000-0000-0000-0000-0000000e5401', '2026-12-08 00:00+00', '2026-12-10 00:00+00', 'done', false);
insert into task_runs (task_id, who, started_at, sec, checked_at) values ('0e54c000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000e5402', '2026-12-04 05:00+00', 3600, null), ('0e54c000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000e5403', '2026-12-05 05:00+00', 3600, now()),
  ('0e54c000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000e5402', '2026-08-04 05:00+00', 3600, null);
insert into work_norms (member_id, agency_id, hours) values ('00000000-0000-0000-0000-0000000e5402', '0e540000-0000-0000-0000-000000000001', 100);
select set_config('session_replication_role', 'origin', false);

set role authenticated;
create temp table f as select public.cycles_facts('2026-11-01 00:00+05') j; 
select t_or('владелец: все задачи периода и незаконченные, чужих и августовской нет', pg_temp.ids(j) = '1245', pg_temp.ids(j)) from f;
select t_or('журнал пути: состояния, кто, секунды, чем кончилось', (select x->'s' from jsonb_array_elements(j->'tasks') x where x->>'id' like '%1') = '[["wait","00000000-0000-0000-0000-0000000e5402",1796256000,1796342400,"work",true],["work","00000000-0000-0000-0000-0000000e5402",1796342400,1796688000,"us",false],["us","00000000-0000-0000-0000-0000000e5401",1796688000,1796860800,"done",false]]'::jsonb, (select (x->'s')::text from jsonb_array_elements(j->'tasks') x where x->>'id' like '%1')) from f;
select t_or('журнал работы: люди, время, подтверждён ли', (select jsonb_agg(w - 0) from jsonb_array_elements(j->'tasks') x, jsonb_array_elements(x->'w') w where x->>'id' like '%1') = '[["00000000-0000-0000-0000-0000000e5402",1796360400,3600,false],["00000000-0000-0000-0000-0000000e5403",1796446800,3600,true]]'::jsonb, (select jsonb_agg(w - 0)::text from jsonb_array_elements(j->'tasks') x, jsonb_array_elements(x->'w') w where x->>'id' like '%1')) from f;
select t_or('количество, проекты и нормы на месте', (select (x->>'q')::int = 3 from jsonb_array_elements(j->'tasks') x where x->>'id' like '%1') and jsonb_array_length(j->'projects') = 2 and j->'norms' = '{"00000000-0000-0000-0000-0000000e5402":100}'::jsonb and (j->>'mgr')::boolean) from f;
select t_or('имена — все сотрудники с пометкой об уволенном, клиентов нет', (select string_agg(right(p->>'id', 1) || case when (p->>'off')::boolean then '-' else '' end, '' order by p->>'id') from jsonb_array_elements(j->'people') p) = '1236-') from f;
select t_or('начало замеров — самая ранняя запись журнала', (j->>'since')::bigint = extract(epoch from timestamptz '2026-08-04 05:00+00')::bigint, j->>'since') from f;
select pg_temp.as_('00000000-0000-0000-0000-0000000e5402');
create temp table g as select public.cycles_facts('2026-11-01 00:00+05') j;
select t_or('сотрудник с правом: свой проект и своё дело, чужих проектов и дел нет', pg_temp.ids(j) = '15', pg_temp.ids(j)) from g;
select t_or('чужие имена скрыты, своё видно', (select string_agg(coalesce(right(w->>1, 1), '-'), '' order by w->>0) from jsonb_array_elements(j->'tasks') x, jsonb_array_elements(x->'w') w) = '2-'
  and (select count(*) from jsonb_array_elements(j->'tasks') x, jsonb_array_elements(x->'s') s where s->>1 is not null and s->>1 <> '00000000-0000-0000-0000-0000000e5402') = 0) from g;
select t_or('имя приходит только своё', (select string_agg(right(p->>'id', 1), '') from jsonb_array_elements(j->'people') p) = '2') from g;
select t_or('чужие нормы не приходят', j->'norms' = '{}'::jsonb and not (j->>'mgr')::boolean) from g;
select pg_temp.as_('00000000-0000-0000-0000-0000000e5403'); select t_or('без права на раздел — отказ', pg_temp.er($q$select public.cycles_facts(now())$q$) = 'cycles_denied');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5405'); select t_or('клиенту — отказ, даже с правом в настройках', pg_temp.er($q$select public.cycles_facts(now())$q$) = 'cycles_denied');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5406'); select t_or('уволенному — отказ', pg_temp.er($q$select public.cycles_facts(now())$q$) = 'cycles_denied');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5404'); select t_or('другое агентство видит только своё', pg_temp.ids(public.cycles_facts('2026-11-01 00:00+05')) = '6');
select t_or('записей ещё нет — со дня включения журнала или открытия агентства', (public.cycles_facts('2026-11-01 00:00+05')->>'since')::bigint = (select extract(epoch from greatest(created_at, timestamptz '2027-01-02 13:10+05'))::bigint from agencies where id = '0e540000-0000-0000-0000-000000000002'));
reset role; select set_config('session_replication_role', 'replica', false);
update profiles set permissions = '{"cycles":{"view":true}}' where id = '00000000-0000-0000-0000-0000000e5403'; select set_config('session_replication_role', 'origin', false); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000e5403'); select t_or('разделы проектов закрыты — только свои задачи', pg_temp.ids(public.cycles_facts('2026-11-01 00:00+05')) = '2', pg_temp.ids(public.cycles_facts('2026-11-01 00:00+05')));
reset role;
select t_or('функция закрыта для входа без имени', not has_function_privilege('anon', 'public.cycles_facts(timestamptz)', 'execute'));

select pg_temp.as_(''); set session_replication_role = replica;
delete from task_spans where task_id::text like '0e54%'; delete from task_runs where task_id::text like '0e54%'; delete from project_tasks where agency_id::text like '0e54%'; delete from work_norms where agency_id::text like '0e54%'; delete from task_types where agency_id::text like '0e54%';
delete from project_members where project_id::text like '0e54%'; delete from projects where agency_id::text like '0e54%'; delete from planner_board_columns where agency_id::text like '0e54%'; delete from profiles where agency_id::text like '0e54%'; delete from agencies where id::text like '0e54%';
set session_replication_role = origin;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
