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
-- Дыры, закрытые той же миграцией (аудит 2026-12-13):
--   клиент и сотрудник не вставляют риск с ответственным = собой; ответственный правит свой риск, но не удаляет;
--   лидер проекта (lead_id и leads[]) ставит цель своего проекта, чужого — нет; право с областью «команда» —
--   только на свою команду; уволенный держатель права — ничего; держатель права «закрывать периоды» не удаляет
--   период; права на KPI — только сотруднику своего агентства (не клиенту, не уволенному); цель не привязать к
--   периоду чужого агентства; клиент не читает KPI; директор поднимает оповещение повторно (upsert) и подтверждает его.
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
  ('00000000-0000-0000-0000-000000007ab2', 'cc000000-0000-0000-0000-0000000000a2', 'member', 'Директор чужого', true, false, null),
  ('00000000-0000-0000-0000-000000007aa7', 'cc000000-0000-0000-0000-0000000000a1', 'member', 'Лидер проекта', false, false, null),
  ('00000000-0000-0000-0000-000000007aa8', 'cc000000-0000-0000-0000-0000000000a1', 'member', 'Соруководитель', false, false, null),
  ('00000000-0000-0000-0000-000000007aa9', 'cc000000-0000-0000-0000-0000000000a1', 'member', 'Цели команды', false, false, null),
  ('00000000-0000-0000-0000-000000007aaa', 'cc000000-0000-0000-0000-0000000000a1', 'member', 'Уволенный с правом', false, false, '2026-12-01');
insert into projects (id, agency_id, name, lead_id, leads) values
  ('cc000000-0000-0000-0000-0000000000e1', 'cc000000-0000-0000-0000-0000000000a1', 'Альфа', '00000000-0000-0000-0000-000000007aa7', '["00000000-0000-0000-0000-000000007aa8"]'),
  ('cc000000-0000-0000-0000-0000000000e2', 'cc000000-0000-0000-0000-0000000000a1', 'Бета', null, '[]');
insert into kpi_periods (id, agency_id, name, kind, start_date, end_date, status) values
  ('cc000000-0000-0000-0000-0000000000f1', 'cc000000-0000-0000-0000-0000000000a1', 'Декабрь', 'month', '2026-12-01', '2026-12-31', 'active');
insert into kpi_permissions (agency_id, member_id, scope_kind, actions) values
  ('cc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000007aa6', null, '{"close_period": true}'),
  ('cc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000007aa4', 'project', '{"set_target": false}'),
  ('cc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000007aa9', 'team', '{"set_target": true}'),
  ('cc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000007aaa', null, '{"close_period": true, "set_target": true}');
update kpi_permissions set scope_id = 'cc000000-0000-0000-0000-0000000000d1' where member_id = '00000000-0000-0000-0000-000000007aa9';
insert into kpi_periods (id, agency_id, name, kind, start_date, end_date, status) values
  ('cc000000-0000-0000-0000-0000000000f2', 'cc000000-0000-0000-0000-0000000000a2', 'Чужой', 'month', '2026-12-01', '2026-12-31', 'active');
insert into kpi_risks (id, agency_id, scope_kind, title, owner_id) values
  ('cc000000-0000-0000-0000-0000000000b1', 'cc000000-0000-0000-0000-0000000000a1', 'agency', 'Риск сотрудника', '00000000-0000-0000-0000-000000007aa4');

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
create or replace function pg_temp.code(who uuid, q text) returns text language plpgsql as $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', who::text, false);
  execute q; get diagnostics n = row_count; return 'ok:' || n;
exception when others then return sqlstate; end $$;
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
select t_fe('директор видит права на KPI всех сотрудников агентства: 4 выданных заранее + 2 записи владельца и директора = 6',
  current_setting('t.rd_dir') = '6', current_setting('t.rd_dir'));
select t_fe('сотрудник видит только свои права: чужих 0, своих 3 (выданное ему + 2 записи от владельца и директора)',
  current_setting('t.rd_mem') = '0/3', current_setting('t.rd_mem'));


-- закрытые дыры
set role authenticated;
select set_config('t.h1', pg_temp.code('00000000-0000-0000-0000-000000007ac1', $q$insert into kpi_risks (agency_id, scope_kind, title, owner_id) values ('cc000000-0000-0000-0000-0000000000a1', 'agency', '<img src=x onerror=alert(1)>', '00000000-0000-0000-0000-000000007ac1')$q$), false);
select set_config('t.h2', pg_temp.code('00000000-0000-0000-0000-000000007aa4', $q$insert into kpi_risks (agency_id, scope_kind, title, owner_id) values ('cc000000-0000-0000-0000-0000000000a1', 'agency', 'свой риск', '00000000-0000-0000-0000-000000007aa4')$q$), false);
select set_config('t.h3', pg_temp.code('00000000-0000-0000-0000-000000007aa4', $q$update kpi_risks set status = 'in_progress' where id = 'cc000000-0000-0000-0000-0000000000b1'$q$), false);
select set_config('t.h4', pg_temp.code('00000000-0000-0000-0000-000000007aa4', $q$delete from kpi_risks where id = 'cc000000-0000-0000-0000-0000000000b1'$q$), false);
select set_config('t.h5', pg_temp.code('00000000-0000-0000-0000-000000007aa7', $q$insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) values ('cc000000-0000-0000-0000-0000000000a1', 'cc000000-0000-0000-0000-0000000000f1', 'project', 'cc000000-0000-0000-0000-0000000000e1', 'lead1', 1)$q$), false);
select set_config('t.h6', pg_temp.code('00000000-0000-0000-0000-000000007aa8', $q$insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) values ('cc000000-0000-0000-0000-0000000000a1', 'cc000000-0000-0000-0000-0000000000f1', 'project', 'cc000000-0000-0000-0000-0000000000e1', 'lead2', 1)$q$), false);
select set_config('t.h7', pg_temp.code('00000000-0000-0000-0000-000000007aa7', $q$insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) values ('cc000000-0000-0000-0000-0000000000a1', 'cc000000-0000-0000-0000-0000000000f1', 'project', 'cc000000-0000-0000-0000-0000000000e2', 'lead3', 1)$q$), false);
select set_config('t.h8', pg_temp.code('00000000-0000-0000-0000-000000007aa9', $q$insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) values ('cc000000-0000-0000-0000-0000000000a1', 'cc000000-0000-0000-0000-0000000000f1', 'team', 'cc000000-0000-0000-0000-0000000000d1', 'team1', 1)$q$), false);
select set_config('t.h9', pg_temp.code('00000000-0000-0000-0000-000000007aa9', $q$insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) values ('cc000000-0000-0000-0000-0000000000a1', 'cc000000-0000-0000-0000-0000000000f1', 'team', 'cc000000-0000-0000-0000-0000000000d2', 'team2', 1)$q$), false);
select set_config('t.h10', pg_temp.code('00000000-0000-0000-0000-000000007aaa', $q$insert into kpi_periods (agency_id, name, kind, start_date, end_date) values ('cc000000-0000-0000-0000-0000000000a1', 'уволенный', 'month', '2027-02-01', '2027-02-28')$q$), false);
select set_config('t.h11', pg_temp.code('00000000-0000-0000-0000-000000007aa6', $q$delete from kpi_periods where id = 'cc000000-0000-0000-0000-0000000000f1'$q$), false);
select set_config('t.h12', pg_temp.code('00000000-0000-0000-0000-000000007aa2', $q$insert into kpi_permissions (agency_id, member_id, scope_kind, actions) values ('cc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000007ac1', 'agency', '{"close_period": true}')$q$), false);
select set_config('t.h13', pg_temp.code('00000000-0000-0000-0000-000000007aa2', $q$insert into kpi_permissions (agency_id, member_id, scope_kind, actions) values ('cc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000007aa3', 'agency', '{"close_period": true}')$q$), false);
select set_config('t.h14', pg_temp.code('00000000-0000-0000-0000-000000007aa2', $q$insert into kpi_targets (agency_id, period_id, scope_kind, metric_key, target) values ('cc000000-0000-0000-0000-0000000000a1', 'cc000000-0000-0000-0000-0000000000f2', 'agency', 'alien', 1)$q$), false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000007ac1', false);
select set_config('t.h15', (select count(*)::text from kpi_targets) || '/' || (select count(*)::text from kpi_risks) || '/' || (select count(*)::text from kpi_periods), false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000007aa4', false);
select set_config('t.h16', ((select count(*) from kpi_targets) > 0)::text, false);
select set_config('t.h17', pg_temp.code('00000000-0000-0000-0000-000000007aa2', $q$insert into kpi_alerts (agency_id, fingerprint, scope_kind, kind, message) values ('cc000000-0000-0000-0000-0000000000a1', 'f-dir', 'agency', 'drop', 'y') on conflict (agency_id, fingerprint) do update set last_seen_at = now()$q$), false);
select set_config('t.h18', pg_temp.code('00000000-0000-0000-0000-000000007aa2', $q$update kpi_alerts set resolved_at = now(), acknowledged_by = '00000000-0000-0000-0000-000000007aa2' where fingerprint = 'f-dir'$q$), false);
reset role;
select t_fe('клиент не вставляет риск с ответственным = собой (там мог быть скрипт)', current_setting('t.h1') = '42501', current_setting('t.h1'));
select t_fe('сотрудник без прав — тоже', current_setting('t.h2') = '42501', current_setting('t.h2'));
select t_fe('ответственный правит свой риск', current_setting('t.h3') = 'ok:1', current_setting('t.h3'));
select t_fe('ответственный не удаляет свой риск', current_setting('t.h4') = 'ok:0', current_setting('t.h4'));
select t_fe('лидер проекта (lead_id) ставит цель своего проекта', current_setting('t.h5') = 'ok:1', current_setting('t.h5'));
select t_fe('соруководитель (leads[]) — тоже', current_setting('t.h6') = 'ok:1', current_setting('t.h6'));
select t_fe('лидер проекта не ставит цель чужого проекта', current_setting('t.h7') = '42501', current_setting('t.h7'));
select t_fe('право «ставить цели» на команду — на свою команду да', current_setting('t.h8') = 'ok:1', current_setting('t.h8'));
select t_fe('на чужую команду — нет', current_setting('t.h9') = '42501', current_setting('t.h9'));
select t_fe('уволенный держатель права ничего не пишет', current_setting('t.h10') = '42501', current_setting('t.h10'));
select t_fe('держатель права «закрывать периоды» не удаляет период (каскадом ушли бы цели и риски)', current_setting('t.h11') = 'ok:0', current_setting('t.h11'));
select t_fe('директор не выдаёт права на KPI клиенту', current_setting('t.h12') = '42501', current_setting('t.h12'));
select t_fe('и уволенному', current_setting('t.h13') = '42501', current_setting('t.h13'));
select t_fe('цель не привязать к периоду чужого агентства', current_setting('t.h14') = '42501', current_setting('t.h14'));
select t_fe('клиент не читает KPI агентства: целей, рисков, периодов — 0/0/0', current_setting('t.h15') = '0/0/0', current_setting('t.h15'));
select t_fe('сотрудник читает цели агентства', current_setting('t.h16') = 'true', current_setting('t.h16'));
select t_fe('директор поднимает оповещение повторно (upsert по отпечатку)', current_setting('t.h17') = 'ok:1', current_setting('t.h17'));
select t_fe('директор подтверждает оповещение', current_setting('t.h18') = 'ok:1', current_setting('t.h18'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
