-- Предупреждения советника (миграция 20261230170000): представления правами читающего, правила раз на запрос, search_path.
-- D1 DeTroyd Smart: владелец Нур-Ислам (d101), сотрудник Мираншах (d102), в архиве (d103), клиент (d104). D2 DTR SYSTEM: владелец (d201), клиент (d204). Суперадмин d901.
-- Берёт _results и refused из test_presentations.sql.
create or replace function public.t50(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t50(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000050' || u, false) $$;

insert into agencies (id, name) values ('a1500000-0000-0000-0000-0000000000d1', 'DeTroyd Smart'), ('a1500000-0000-0000-0000-0000000000d2', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, full_name, archived_at) values
  ('00000000-0000-0000-0000-00000050d101', 'a1500000-0000-0000-0000-0000000000d1', 'agency_owner', '{}', 'Нур-Ислам', null),
  ('00000000-0000-0000-0000-00000050d102', 'a1500000-0000-0000-0000-0000000000d1', 'member', '{}', 'Мираншах', null),
  ('00000000-0000-0000-0000-00000050d103', 'a1500000-0000-0000-0000-0000000000d1', 'member', '{}', 'Мираншах', now()),
  ('00000000-0000-0000-0000-00000050d104', 'a1500000-0000-0000-0000-0000000000d1', 'client', '{}', 'Клиент', null),
  ('00000000-0000-0000-0000-00000050d201', 'a1500000-0000-0000-0000-0000000000d2', 'agency_owner', '{}', 'Нур-Ислам', null),
  ('00000000-0000-0000-0000-00000050d204', 'a1500000-0000-0000-0000-0000000000d2', 'client', '{}', 'Клиент', null),
  ('00000000-0000-0000-0000-00000050d901', null, 'superadmin', '{}', 'Нур-Ислам', null);
insert into projects (id, agency_id, name, status, client_id, mrr) values
  ('d1500000-0000-0000-0000-000000000001', 'a1500000-0000-0000-0000-0000000000d1', 'DeTroyd System', 'active', '00000000-0000-0000-0000-00000050d104', 100),
  ('d1500000-0000-0000-0000-000000000002', 'a1500000-0000-0000-0000-0000000000d1', 'Без клиента', 'active', null, 200),
  ('d1500000-0000-0000-0000-000000000003', 'a1500000-0000-0000-0000-0000000000d2', 'DTR SYSTEM', 'active', '00000000-0000-0000-0000-00000050d204', 300);
insert into google_accounts (id, agency_id, status, access_token, refresh_token, google_email, connected_by) values
  ('91500000-0000-0000-0000-000000000001', 'a1500000-0000-0000-0000-0000000000d1', 'active', 'ТОКЕН', 'ТОКЕН', 'one@example.com', '00000000-0000-0000-0000-00000050d101'),
  ('91500000-0000-0000-0000-000000000002', 'a1500000-0000-0000-0000-0000000000d2', 'active', 'ТОКЕН', 'ТОКЕН', 'two@example.com', '00000000-0000-0000-0000-00000050d201');
insert into miro_accounts (id, agency_id, status, access_token, team_name, connected_by) values
  ('92500000-0000-0000-0000-000000000001', 'a1500000-0000-0000-0000-0000000000d1', 'active', 'ТОКЕН', 'Команда 1', '00000000-0000-0000-0000-00000050d101'),
  ('92500000-0000-0000-0000-000000000002', 'a1500000-0000-0000-0000-0000000000d2', 'active', 'ТОКЕН', 'Команда 2', '00000000-0000-0000-0000-00000050d201');
insert into google_links (agency_id, kind, entity_type, entity_id) values ('a1500000-0000-0000-0000-0000000000d1', 'event', 'x', '1'), ('a1500000-0000-0000-0000-0000000000d1', 'event', 'x', '2'),
  ('a1500000-0000-0000-0000-0000000000d1', 'folder', 'x', '3'), ('a1500000-0000-0000-0000-0000000000d2', 'event', 'x', '4');
insert into miro_boards (agency_id, project_id) values ('a1500000-0000-0000-0000-0000000000d1', 'd1500000-0000-0000-0000-000000000001');
insert into tariffs (key, name, sort) values ('t50_hidden', 'Скрытый', 99), ('t50_open', 'Открытый', 1);
insert into platform_snapshots (data) values ('{"t50":1}');

-- кто что видит; строка: проекты клиента | почта Google | команда Miro | события/папки/доски
create or replace function public.t50_see() returns text language sql as $$
  select coalesce((select string_agg(name, ',' order by name) from client_projects), '-') || ' | ' || coalesce((select string_agg(google_email || ':' || connected_by_name, ',' order by google_email) from google_status where id::text like '9150%'), '-')
    || ' | ' || coalesce((select string_agg(team_name || ':' || connected_by_name, ',' order by team_name) from miro_status where id::text like '9250%'), '-')
    || ' | ' || coalesce((select string_agg(events || '/' || folders || '/' || boards, ',' order by events desc) from integration_objects where agency_id::text like 'a150%'), '-') $$;
grant execute on function public.t50_see() to authenticated, anon;

set role authenticated;
select pg_temp.as_('d101'); select t50('владелец видит своё агентство', g = '- | one@example.com:Нур-Ислам | Команда 1:Нур-Ислам | 2/1/1', g) from (select t50_see() g) x;
select pg_temp.as_('d102'); select t50('сотрудник — то же', g = '- | one@example.com:Нур-Ислам | Команда 1:Нур-Ислам | 2/1/1', g) from (select t50_see() g) x;
select pg_temp.as_('d103'); select t50('сотрудник в архиве — ничего', g = '- | - | - | -', g) from (select t50_see() g) x;
select pg_temp.as_('d104'); select t50('клиент видит свой проект, а почту Google и команду Miro — нет', g = 'DeTroyd System | - | - | -', g) from (select t50_see() g) x;
select pg_temp.as_('d204'); select t50('клиент другого агентства — только свой', g = 'DTR SYSTEM | - | - | -', g) from (select t50_see() g) x;
select pg_temp.as_('d201'); select t50('чужое агентство не видно', g = '- | two@example.com:Нур-Ислам | Команда 2:Нур-Ислам | 1/0/0', g) from (select t50_see() g) x;
select pg_temp.as_('d901'); select t50('суперадмин — оба', g = '- | one@example.com:Нур-Ислам,two@example.com:Нур-Ислам | Команда 1:Нур-Ислам,Команда 2:Нур-Ислам | 2/1/1,1/0/0', g) from (select t50_see() g) x;
select set_config('request.jwt.claim.sub', '', false); select t50('вход без человека — ничего', g = '- | - | - | -', g) from (select t50_see() g) x;
select pg_temp.as_('d101');
select t50('отбор по агентству работает и чужого не даёт', (select count(*) from integration_objects where agency_id = 'a1500000-0000-0000-0000-0000000000d2') = 0 and (select count(*) from integration_objects where agency_id = 'a1500000-0000-0000-0000-0000000000d1') = 1);
select t50('таблицы с токенами кабинету ничего не отдают', (select count(*) from google_accounts) = 0 and (select count(*) from miro_accounts) = 0);
select t50('через представления ничего не изменить', refused('update google_status set status = ''x''') and refused('delete from miro_status') and refused('update integration_objects set events = 0') and refused('update client_projects set name = ''x'''));
select t50('скрытый тариф вошедшему виден, как и раньше', (select count(*) from tariffs where key like 't50_%') = 2);
select t50('настройки и снимки платформы вошедший читает', (select count(*) from platform_settings) > 0 and (select count(*) from platform_snapshots where data ? 't50') = 1);
set role anon;
select t50('аноним: четыре представления закрыты', refused('select 1 from client_projects') and refused('select 1 from google_status') and refused('select 1 from miro_status') and refused('select 1 from integration_objects'));
select t50('аноним: схема private закрыта', refused('select * from private.google_status_rows()'));
select t50('аноним видит только открытый тариф', (select string_agg(key, ',') from tariffs where key like 't50_%') = 't50_open');
select t50('аноним не читает настройки и снимки платформы', (select count(*) from platform_snapshots) = 0);
reset role;

select t50('все четыре представления — правами читающего и с барьером', (select count(*) = 4 and bool_and(reloptions @> array['security_invoker=true', 'security_barrier=true']) from pg_class
  where relnamespace = 'public'::regnamespace and relname in ('client_projects', 'google_status', 'miro_status', 'integration_objects')));
select t50('представлений с правами владельца в public не осталось', (select count(*) = 0 from pg_class where relkind = 'v' and relnamespace = 'public'::regnamespace and not coalesce(reloptions @> array['security_invoker=true'], false)),
  (select string_agg(relname, ',') from pg_class where relkind = 'v' and relnamespace = 'public'::regnamespace and not coalesce(reloptions @> array['security_invoker=true'], false)));
select t50('столбцы те же и в том же порядке', (select string_agg(attname, ',' order by attnum) from pg_attribute where attrelid = 'public.google_status'::regclass and attnum > 0) = 'id,agency_id,google_email,scopes,status,is_primary,last_error,last_sync_at,created_at,connected_by_name'
  and (select string_agg(attname, ',' order by attnum) from pg_attribute where attrelid = 'public.miro_status'::regclass and attnum > 0) = 'id,agency_id,miro_team_id,team_name,scopes,status,last_error,created_at,updated_at,connected_by_name,team_type'
  and (select string_agg(attname, ',' order by attnum) from pg_attribute where attrelid = 'public.client_projects'::regclass and attnum > 0) = 'id,name,logo,logo_url,service,category,status,mrr,created_at,cl_hidden,client_id,tg_chat_id,client_views'
  and (select string_agg(attname, ',' order by attnum) from pg_attribute where attrelid = 'public.integration_objects'::regclass and attnum > 0) = 'agency_id,calendars,events,folders,sheets,boards,last_board_at');
select t50('функции представлений вне public и с закреплённым search_path', (select count(*) = 4 and bool_and(prosecdef and proconfig::text like '%search_path=%') from pg_proc where pronamespace = 'private'::regnamespace));
select t50('правил с auth.role() на каждой строке нет', not exists (select 1 from pg_policies where schemaname = 'public' and coalesce(qual, '') || coalesce(with_check, '') ~ 'auth\.role\(\)' and coalesce(qual, '') || coalesce(with_check, '') !~* 'select auth\.role\(\)'));
select t50('у одиннадцати функций search_path закреплён', (select count(*) = 11 and bool_and(coalesce(proconfig::text like '%search_path=%', false)) from pg_proc where pronamespace = 'public'::regnamespace
  and proname in ('pev_len', 'academy_guides', 'gcal_mail_cap', 'fin_dist_v2', 'fin_dist_has_owner', 'fin_dist_owner_keys', 'fin_dist_owner_strip', 'fin_plan_kind_ok', '_planner_uuid', '_planner_stop_at', '_tools_cat')));
select t50('и считают они то же', pev_len('[1,2,3]') = 3 and pev_len('{}') = 0 and gcal_mail_cap() = 500 and fin_dist_v2('{"v":2}') and fin_dist_has_owner('{"v":2,"rows":[{"kind":"owner"}]}') and not fin_dist_has_owner('{"v":2,"rows":[]}')
  and fin_dist_owner_strip('{"v":2,"rows":[{"kind":"owner","env":"a","amount":5},{"kind":"env","amount":7}]}') -> 'rows' @> '[{"env":"__own","amount":5}]' and fin_plan_kind_ok('out', null, 'expense') and not fin_plan_kind_ok('in', null, 'expense')
  and _planner_uuid('нет') is null and _planner_uuid('a1500000-0000-0000-0000-0000000000d1') is not null and _planner_stop_at('2026-12-30 10:00+05', 60, '2026-12-30 12:00+05') = '2026-12-30 10:01+05'
  and _tools_cat('  Шаблоны' || chr(160) || ' и  ПЛАНЫ ') = 'шаблоны и планы' and (select count(*) from academy_guides()) >= 1);

select t50('почту по одному логину больше не узнать — ни без входа, ни сотруднику', not has_function_privilege('anon', 'public.login_email(text)', 'execute') and not has_function_privilege('authenticated', 'public.login_email(text)', 'execute')
  and has_function_privilege('anon', 'public.login_resolve(text, text)', 'execute'));

-- прибираем за собой
delete from miro_boards where agency_id::text like 'a150%'; delete from google_links where agency_id::text like 'a150%'; delete from google_accounts where id::text like '9150%'; delete from miro_accounts where id::text like '9250%';
delete from tariffs where key like 't50_%'; delete from platform_snapshots where data ? 't50';
delete from projects where id::text like 'd150%'; delete from profiles where id::text like '00000000-0000-0000-0000-00000050d%'; delete from agencies where id::text like 'a150%';
drop function public.t50_see();

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
