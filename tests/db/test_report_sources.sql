-- Ссылка на Google Таблицу SMM-отчёта видна только агентству.
-- Свои данные (агентство E). Запускается после test_presentations.sql и берёт
-- оттуда помощники refused(), affected() и таблицу _results (run.sh гоняет файлы по алфавиту).

create or replace function public.t4(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t4(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies values ('e0000000-0000-0000-0000-00000000000e', 'E'), ('f0000000-0000-0000-0000-00000000000f', 'F');
insert into profiles values
  ('00000000-0000-0000-0000-000000000041', 'e0000000-0000-0000-0000-00000000000e', 'agency_owner', false, '{}'),
  ('00000000-0000-0000-0000-000000000042', 'e0000000-0000-0000-0000-00000000000e', 'client', false, '{}'),
  ('00000000-0000-0000-0000-000000000043', 'e0000000-0000-0000-0000-00000000000e', 'member', false, '{"projects":{"view":true,"edit":false}}'),
  ('00000000-0000-0000-0000-000000000044', 'e0000000-0000-0000-0000-00000000000e', 'member', false, '{"projects":{"view":true,"edit":true,"scope":"own"}}'),
  ('00000000-0000-0000-0000-000000000045', 'f0000000-0000-0000-0000-00000000000f', 'agency_owner', false, '{}');
insert into projects (id, agency_id, client_id, name) values
  ('50000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000042', 'P5'),
  ('50000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-00000000000e', null, 'P6');
insert into project_members values ('50000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000044');
insert into reports (id, project_id, title, kind, payload) values
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000005', 'SMM · Ноябрь', 'SMM', '{"source":{"type":"gsheet","from":"2026-11-01","to":"2026-11-30"}}'),
  ('60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000005', 'SMM · Декабрь', 'SMM', '{}'),
  ('60000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000006', 'SMM · P6', 'SMM', '{}');
insert into report_sources (report_id, project_id, sheet_id) values
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000005', 'SheetIdOfProjectP5_000000000');

-- Владелец агентства
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000041', false);
select t4('владелец видит ссылку на таблицу отчёта', (select sheet_id from report_sources where report_id = '60000000-0000-0000-0000-000000000001') = 'SheetIdOfProjectP5_000000000');
select t4('владелец привязывает таблицу к отчёту своего проекта', not refused($q$insert into report_sources (report_id, project_id, sheet_id, gid)
  values ('60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000005', 'SheetIdOfProjectP5_000000000', 0)$q$));
select t4('и меняет ссылку', affected($q$update report_sources set sheet_id = 'AnotherSheetId_00000000000000' where report_id = '60000000-0000-0000-0000-000000000002'$q$) = 1);
select t4('отчёт другого проекта под чужим проектом не привязать', refused($q$insert into report_sources (report_id, project_id, sheet_id)
  values ('60000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000005', 'SheetIdOfProjectP5_000000000')$q$));
select t4('мусор вместо идентификатора таблицы не записывается', refused($q$update report_sources set sheet_id = 'x"><script>' where report_id = '60000000-0000-0000-0000-000000000002'$q$));
reset role;

-- Клиент проекта: отчёт видит, ссылку на таблицу — нет
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000042', false);
select t4('клиент видит сам отчёт', (select count(*) from reports where project_id = '50000000-0000-0000-0000-000000000005') = 2);
select t4('в отчёте — только даты периода, без таблицы', (select payload->'source' from reports where id = '60000000-0000-0000-0000-000000000001') = '{"type":"gsheet","from":"2026-11-01","to":"2026-11-30"}'::jsonb);
select t4('клиент не видит ссылку на таблицу', (select count(*) from report_sources) = 0);
select t4('и не может её записать', refused($q$insert into report_sources (report_id, project_id, sheet_id)
  values ('60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000005', 'ClientSheetId_000000000000000')$q$));
select t4('и не может поменять', affected($q$update report_sources set sheet_id = 'ClientSheetId_000000000000000'$q$) = 0);
reset role;

-- Сотрудник без права правки проектов
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000043', false);
select t4('сотрудник с правом смотреть проекты видит ссылку', (select count(*) from report_sources) = 2);
select t4('но не меняет её', affected($q$update report_sources set gid = 5$q$) = 0);
reset role;

-- Сотрудник с правкой, но только своих проектов (участник P6)
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000044', false);
select t4('сотрудник «только свои проекты» не видит ссылки чужого проекта', (select count(*) from report_sources) = 0);
select t4('и привязывает таблицу к отчёту своего проекта', not refused($q$insert into report_sources (report_id, project_id, sheet_id)
  values ('60000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000006', 'SheetIdOfProjectP6_000000000')$q$));
select t4('но не к отчёту чужого', refused($q$insert into report_sources (report_id, project_id, sheet_id)
  values ('60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000005', 'SheetIdOfProjectP5_000000000')$q$));
reset role;

-- Владелец другого агентства
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000045', false);
select t4('другое агентство ссылок не видит', (select count(*) from report_sources) = 0);
select t4('и не пишет', refused($q$insert into report_sources (report_id, project_id, sheet_id)
  values ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000005', 'ForeignSheetId_00000000000000')$q$));
select t4('чужое агентство не видит и самих отчётов', (select count(*) from reports where project_id = '50000000-0000-0000-0000-000000000005') = 0);
reset role;

-- Отчёт перенесли в другой проект — ссылка старого проекта больше не действует
update reports set project_id = '50000000-0000-0000-0000-000000000006' where id = '60000000-0000-0000-0000-000000000002';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000041', false);
select t4('отчёт перенесли в другой проект — старая ссылка не видна', (select count(*) from report_sources where report_id = '60000000-0000-0000-0000-000000000002') = 0);
reset role;
update reports set project_id = '50000000-0000-0000-0000-000000000005' where id = '60000000-0000-0000-0000-000000000002';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000041', false);
select t4('права на таблицу — только нужные API, без TRUNCATE', not has_table_privilege('authenticated', 'public.report_sources', 'TRUNCATE'));
reset role;

-- Аноним
set role anon;
select t4('аноним не читает таблицу', refused($q$select count(*) from report_sources$q$));
reset role;

-- Удалили отчёт — ссылка ушла вместе с ним
delete from reports where id = '60000000-0000-0000-0000-000000000001';
select t4('ссылка удаляется вместе с отчётом', (select count(*) from report_sources where report_id = '60000000-0000-0000-0000-000000000001') = 0);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
