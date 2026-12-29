-- Срок новой цели открывает тот, кто вправе ставить цели (20261229210000_kpi_goal_period).
-- Агентство KP-A: владелец 01, главный менеджер проекта 02, второй менеджер 03, сотрудник с правом ставить цели 04, сотрудник без прав 05,
-- уволенный с правом 06, клиент 07, право выдано со значением «нет» 08. Агентство KP-B: владелец 11.
begin;
create temp table _t (n serial, name text, ok boolean, got text) on commit drop; grant all on _t, _t_n_seq to authenticated, anon;
create function pg_temp.t(name text, ok boolean, got text default null) returns void language sql as $$ insert into _t(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;
create function pg_temp.u(n text) returns text language sql immutable as $$ select '7b000000-0000-0000-0000-0000000000' || n $$;
create function pg_temp.try(q text) returns text language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return n::text; exception when others then return sqlerrm; end $$;
create function pg_temp.per(n text, by_ text default null, st text default 'planning', ag text default 'a', d1 text default null, d2 text default null) returns text language sql as $$
  select pg_temp.try(format('insert into kpi_periods (agency_id, name, kind, start_date, end_date, status, created_by) values (%L, %L, %L, %L, %L, %L, %L)',
    '7b000000-0000-0000-0000-00000000000' || ag, 'До', 'custom', coalesce(d1, current_date::text), coalesce(d2, (current_date + 60)::text), st, coalesce(by_, pg_temp.u(n)))) $$;
insert into agencies (id, name) values ('7b000000-0000-0000-0000-00000000000a', 'KP-A'), ('7b000000-0000-0000-0000-00000000000b', 'KP-B');
insert into profiles (id, agency_id, role, is_director, permissions, archived_at)
  select pg_temp.u(n)::uuid, ('7b000000-0000-0000-0000-00000000000' || a)::uuid, r, false, '{}', case when n = '06' then now() end
  from (values ('01', 'a', 'agency_owner'), ('02', 'a', 'member'), ('03', 'a', 'member'), ('04', 'a', 'member'), ('05', 'a', 'member'), ('06', 'a', 'member'), ('07', 'a', 'client'), ('08', 'a', 'member'), ('11', 'b', 'agency_owner')) v(n, a, r);
insert into projects (id, agency_id, client_id, name, lead_id, leads) values
  ('7b100000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-00000000000a', pg_temp.u('07')::uuid, 'DeTroyd Smart', pg_temp.u('02')::uuid, to_jsonb(array[pg_temp.u('02'), pg_temp.u('03')])),
  ('7b100000-0000-0000-0000-000000000002', '7b000000-0000-0000-0000-00000000000a', null, 'DeTroyd System', null, null);
insert into kpi_permissions (agency_id, member_id, scope_kind, scope_id, actions) values
  ('7b000000-0000-0000-0000-00000000000a', pg_temp.u('04')::uuid, 'project', '7b100000-0000-0000-0000-000000000002', '{"set_target": true}'),
  ('7b000000-0000-0000-0000-00000000000a', pg_temp.u('06')::uuid, null, null, '{"set_target": true}'),
  ('7b000000-0000-0000-0000-00000000000a', pg_temp.u('08')::uuid, null, null, '{"set_target": false}');
insert into kpi_periods (id, agency_id, name, kind, start_date, end_date, status) values ('7b200000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-00000000000a', 'Чужой', 'custom', current_date - 28, current_date + 3, 'active');
-- у этого периода есть цель: его начало можно сохранить при переносе срока
insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) values ('7b000000-0000-0000-0000-00000000000a', '7b200000-0000-0000-0000-000000000001', 'project', '7b100000-0000-0000-0000-000000000001', 'nadezhnost', 90);
set local role authenticated;

select pg_temp.who(pg_temp.u('01')); select pg_temp.t('владелец открывает срок, как раньше', pg_temp.per('01') = '1');
select pg_temp.who(pg_temp.u('02')); select pg_temp.t('главный менеджер проекта открывает срок', pg_temp.per('02') = '1', pg_temp.per('02'));
select pg_temp.t('от чужого имени — нет', pg_temp.per('02', pg_temp.u('01')) like '%row-level security%');
select pg_temp.t('сразу закрытый — нет', pg_temp.per('02', null, 'closed') like '%row-level security%');
select pg_temp.t('в чужом агентстве — нет', pg_temp.per('02', null, 'planning', 'b') like '%row-level security%');
select pg_temp.t('с придуманным прошлым началом — нет', pg_temp.per('02', null, 'planning', 'a', (current_date - 300)::text) like '%row-level security%');
select pg_temp.t('с началом стоящей цели — да: так переносят её срок', pg_temp.per('02', null, 'planning', 'a', (current_date - 28)::text) = '1');
select pg_temp.t('с началом в далёком будущем — нет', pg_temp.per('02', null, 'active', 'a', (current_date + 900)::text, (current_date + 950)::text) like '%row-level security%');
select pg_temp.t('бесконечный, прошедший и вывернутый — нет', pg_temp.per('02', null, 'planning', 'a', null, 'infinity') like '%row-level security%' and pg_temp.per('02', null, 'planning', 'a', (current_date - 28)::text, (current_date - 5)::text) like '%row-level security%' and pg_temp.per('02', null, 'planning', 'a', null, (current_date - 3)::text) ~ 'row-level security|check');
select pg_temp.t('с чужой отметкой о закрытии — нет', pg_temp.try(format('insert into kpi_periods (agency_id, name, kind, start_date, end_date, created_by, closed_by) values (%L, %L, %L, %L, %L, %L, %L)', '7b000000-0000-0000-0000-00000000000a', 'До', 'custom', current_date, current_date + 60, pg_temp.u('02'), pg_temp.u('01'))) like '%row-level security%');
select pg_temp.t('менять и закрывать периоды по-прежнему нельзя, и свои тоже', pg_temp.try('update kpi_periods set status = ''closed'', end_date = end_date + 90') = '0');
select pg_temp.t('удалять — тоже', pg_temp.try('delete from kpi_periods') = '0');
select pg_temp.t('цель своему проекту на свой срок ставится', pg_temp.try('insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) select agency_id, id, ''project'', ''7b100000-0000-0000-0000-000000000001'', ''vyrabotka'', 45 from kpi_periods where created_by = auth.uid() limit 1') = '1');
select pg_temp.t('а чужому проекту — нет', pg_temp.try('insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) select agency_id, id, ''project'', ''7b100000-0000-0000-0000-000000000002'', ''vyrabotka'', 45 from kpi_periods where created_by = auth.uid() limit 1') like '%row-level security%');
select pg_temp.who(pg_temp.u('03')); select pg_temp.t('второй менеджер проекта — тоже открывает', pg_temp.per('03') = '1');
select pg_temp.who(pg_temp.u('04')); select pg_temp.t('с правом ставить цели — открывает', pg_temp.per('04') = '1');
select pg_temp.who(pg_temp.u('05')); select pg_temp.t('сотрудник без прав — нет', pg_temp.per('05') like '%row-level security%');
select pg_temp.who(pg_temp.u('08')); select pg_temp.t('право записано, но выключено — нет', pg_temp.per('08') like '%row-level security%');
select pg_temp.who(pg_temp.u('06')); select pg_temp.t('уволенный с правом — нет', pg_temp.per('06') like '%row-level security%');
select pg_temp.who(pg_temp.u('07')); select pg_temp.t('клиент — нет', pg_temp.per('07') like '%row-level security%');
select pg_temp.who(pg_temp.u('11')); select pg_temp.t('владелец другого агентства — только у себя', pg_temp.per('11') like '%row-level security%' and pg_temp.per('11', null, 'planning', 'b') = '1');
reset role; set local role anon;
select pg_temp.t('без входа проверка закрыта', pg_temp.try('select kpi_sets_goals()') like '%permission denied%');
reset role;
select '  ' || case when ok then '✓ ' else '✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '') end from _t order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _t;
rollback;
