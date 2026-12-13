-- KPI агентства — директору, как владельцу (миграция 20261213100000_kpi_directors).
--
-- Агентство KK: владелец, директор, директор в архиве, сотрудник без прав, ПМ, сотрудник с выданным правом
-- «закрывать периоды» (агентство), клиент; директор чужого агентства LL.
-- Каждый пробует записать в KK: период, цель агентства, риск агентства, снимок, оповещение, право на KPI для
-- сотрудника — и закрыть существующий период.
--   владелец и директор — всё (6 записей и закрытие периода);
--   директор в архиве, сотрудник, ПМ, клиент, директор чужого агентства — ничего (отказ RLS, 42501);
--   сотрудник с правом «закрывать периоды» — только период (как и до миграции).
-- Чтение прав на KPI: директор видит права всех сотрудников агентства (4 записи), сотрудник — только свои (3, чужих 0).
create or replace function public.t_fe(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fe(text, boolean, text) to authenticated, anon, service_role;
truncate public._results;

insert into agencies values ('cc000000-0000-0000-0000-0000000000a1', 'KK'), ('cc000000-0000-0000-0000-0000000000a2', 'LL');
insert into profiles (id, agency_id, role, full_name, is_director, is_pm, archived_at) values
  ('00000000-0000-0000-0000-000000007aa1', 'cc000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', false, false, null),
  ('00000000-0000-0000-0000-000000007aa2', 'cc000000-0000-0000-0000-0000000000a1', 'member', 'Директор', true, false, null),
  ('00000000-0000-0000-0000-000000007aa3', 'cc000000-0000-0000-0000-0000000000a1', 'member', 'Директор в архиве', true, false, '2026-12-01'),
  ('00000000-0000-0000-0000-000000007aa4', 'cc000000-0000-0000-0000-0000000000a1', 'member', 'Сотрудник', false, false, null),
  ('00000000-0000-0000-0000-000000007aa5', 'cc000000-0000-0000-0000-0000000000a1', 'member', 'ПМ', false, true, null),
  ('00000000-0000-0000-0000-000000007aa6', 'cc000000-0000-0000-0000-0000000000a1', 'member', 'Закрывает периоды', false, false, null),
  ('00000000-0000-0000-0000-000000007ac1', 'cc000000-0000-0000-0000-0000000000a1', 'client', 'Клиент', false, false, null),
  ('00000000-0000-0000-0000-000000007ab2', 'cc000000-0000-0000-0000-0000000000a2', 'member', 'Директор чужого', true, false, null);
insert into kpi_periods (id, agency_id, name, kind, start_date, end_date, status) values
  ('cc000000-0000-0000-0000-0000000000f1', 'cc000000-0000-0000-0000-0000000000a1', 'Декабрь', 'month', '2026-12-01', '2026-12-31', 'active');
insert into kpi_permissions (agency_id, member_id, scope_kind, actions) values
  ('cc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000007aa6', null, '{"close_period": true}'),
  ('cc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000007aa4', 'project', '{"set_target": false}');

-- одна попытка — один код: 'ok' или sqlstate; ok-закрытие — «закрылся ли период» (RLS на update молча пропускает строку)
create or replace function pg_temp.try_all(who uuid, tag text) returns text language plpgsql as $$
declare r text := ''; c text; n int;
begin
  perform set_config('request.jwt.claim.sub', who::text, false);
  begin insert into kpi_periods (agency_id, name, kind, start_date, end_date) values ('cc000000-0000-0000-0000-0000000000a1', 'p-' || tag, 'month', '2027-01-01', '2027-01-31'); c := 'ok';
  exception when others then c := sqlstate; end; r := r || 'период:' || c;
  begin insert into kpi_targets (agency_id, period_id, scope_kind, metric_key, target) values ('cc000000-0000-0000-0000-0000000000a1', 'cc000000-0000-0000-0000-0000000000f1', 'agency', 'm-' || tag, 10); c := 'ok';
  exception when others then c := sqlstate; end; r := r || ' цель:' || c;
  begin insert into kpi_risks (agency_id, scope_kind, title) values ('cc000000-0000-0000-0000-0000000000a1', 'agency', 'r-' || tag); c := 'ok';
  exception when others then c := sqlstate; end; r := r || ' риск:' || c;
  begin insert into kpi_snapshots (agency_id, scope_kind, metric_key, value) values ('cc000000-0000-0000-0000-0000000000a1', 'agency', 's-' || tag, 1); c := 'ok';
  exception when others then c := sqlstate; end; r := r || ' снимок:' || c;
  begin insert into kpi_alerts (agency_id, fingerprint, scope_kind, kind, message) values ('cc000000-0000-0000-0000-0000000000a1', 'f-' || tag, 'agency', 'drop', 'x'); c := 'ok';
  exception when others then c := sqlstate; end; r := r || ' оповещение:' || c;
  begin insert into kpi_permissions (agency_id, member_id, scope_kind, scope_id, actions) values ('cc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000007aa4', 'team', gen_random_uuid(), '{"edit_risks": true}'); c := 'ok';
  exception when others then c := sqlstate; end; r := r || ' право:' || c;
  begin update kpi_periods set status = 'closed', closed_by = who where id = 'cc000000-0000-0000-0000-0000000000f1'; get diagnostics n = row_count; c := case when n = 1 then 'ok' else 'нет' end;
  exception when others then c := sqlstate; end; r := r || ' закрыть:' || c;
  return r;
end $$;
create or replace function pg_temp.reopen() returns void language sql as $$
  update kpi_periods set status = 'active', closed_by = null where id = 'cc000000-0000-0000-0000-0000000000f1' $$;

set role authenticated;
select set_config('t.own', pg_temp.try_all('00000000-0000-0000-0000-000000007aa1', 'own'), false);
reset role; select pg_temp.reopen(); set role authenticated;
select set_config('t.dir', pg_temp.try_all('00000000-0000-0000-0000-000000007aa2', 'dir'), false);
reset role; select pg_temp.reopen(); set role authenticated;
select set_config('t.arch', pg_temp.try_all('00000000-0000-0000-0000-000000007aa3', 'arch'), false);
select set_config('t.mem', pg_temp.try_all('00000000-0000-0000-0000-000000007aa4', 'mem'), false);
select set_config('t.pm', pg_temp.try_all('00000000-0000-0000-0000-000000007aa5', 'pm'), false);
select set_config('t.cli', pg_temp.try_all('00000000-0000-0000-0000-000000007ac1', 'cli'), false);
select set_config('t.oth', pg_temp.try_all('00000000-0000-0000-0000-000000007ab2', 'oth'), false);
reset role; select pg_temp.reopen(); set role authenticated;
select set_config('t.gp', pg_temp.try_all('00000000-0000-0000-0000-000000007aa6', 'gp'), false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000007aa2', false);
select set_config('t.rd_dir', (select count(*)::text from kpi_permissions), false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000007aa4', false);
select set_config('t.rd_mem', (select count(*) filter (where member_id <> '00000000-0000-0000-0000-000000007aa4')::text || '/' || count(*)::text from kpi_permissions), false);
reset role;

select t_fe('владелец — период, цель, риск, снимок, оповещение, право на KPI и закрытие периода',
  current_setting('t.own') = 'период:ok цель:ok риск:ok снимок:ok оповещение:ok право:ok закрыть:ok', current_setting('t.own'));
select t_fe('директор — всё то же, что владелец',
  current_setting('t.dir') = 'период:ok цель:ok риск:ok снимок:ok оповещение:ok право:ok закрыть:ok', current_setting('t.dir'));
select t_fe('директор в архиве — ничего',
  current_setting('t.arch') = 'период:42501 цель:42501 риск:42501 снимок:42501 оповещение:42501 право:42501 закрыть:нет', current_setting('t.arch'));
select t_fe('сотрудник без прав — ничего',
  current_setting('t.mem') = 'период:42501 цель:42501 риск:42501 снимок:42501 оповещение:42501 право:42501 закрыть:нет', current_setting('t.mem'));
select t_fe('ПМ (не лидер проекта) — ничего на уровне агентства',
  current_setting('t.pm') = 'период:42501 цель:42501 риск:42501 снимок:42501 оповещение:42501 право:42501 закрыть:нет', current_setting('t.pm'));
select t_fe('клиент — ничего',
  current_setting('t.cli') = 'период:42501 цель:42501 риск:42501 снимок:42501 оповещение:42501 право:42501 закрыть:нет', current_setting('t.cli'));
select t_fe('директор чужого агентства — ничего в KK',
  current_setting('t.oth') = 'период:42501 цель:42501 риск:42501 снимок:42501 оповещение:42501 право:42501 закрыть:нет', current_setting('t.oth'));
select t_fe('сотрудник с правом «закрывать периоды» — только периоды, как и до миграции',
  current_setting('t.gp') = 'период:ok цель:42501 риск:42501 снимок:42501 оповещение:42501 право:42501 закрыть:ok', current_setting('t.gp'));
select t_fe('директор видит права на KPI всех сотрудников агентства: 2 выданных + 2 своих записи владельца и директора = 4',
  current_setting('t.rd_dir') = '4', current_setting('t.rd_dir'));
select t_fe('сотрудник видит только свои права: чужих 0, своих 3 (выданное ему + 2 записи от владельца и директора)',
  current_setting('t.rd_mem') = '0/3', current_setting('t.rd_mem'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
