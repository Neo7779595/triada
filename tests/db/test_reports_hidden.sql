-- Скрытый раздел «Отчёты»: клиент не получает готовые отчёты и из базы, а не
-- только с экрана. Как у «Документов» (pdocs_client_read) и рекламы (ad_accounts_read).
-- Данные свои. Запускается после test_presentations.sql и берёт оттуда refused()
-- и таблицу _results (run.sh гоняет файлы по алфавиту).

create or replace function public.t5(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t5(text, boolean, text) to authenticated, anon;
grant execute on function public.refused(text) to anon;
truncate public._results;

-- Агентство R8: владелец, сотрудник с правом смотреть проекты, клиент проекта P8.
insert into agencies values ('a8000000-0000-0000-0000-0000000000a8', 'R8');
insert into profiles values
  ('00000000-0000-0000-0000-000000000081', 'a8000000-0000-0000-0000-0000000000a8', 'agency_owner', false, '{}'),
  ('00000000-0000-0000-0000-000000000083', 'a8000000-0000-0000-0000-0000000000a8', 'member', false, '{"projects":{"view":true,"edit":false}}'),
  ('00000000-0000-0000-0000-000000000082', 'a8000000-0000-0000-0000-0000000000a8', 'client', false, '{}'),
  ('00000000-0000-0000-0000-000000000089', null, 'superadmin', false, '{}');
-- У клиента два проекта: P8 и P9. Скрытие действует на проект, а не на клиента.
insert into projects (id, agency_id, client_id, name, cl_hidden, client_views) values
  ('80000000-0000-0000-0000-000000000008', 'a8000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-000000000082', 'P8', '[]', '{}'),
  ('90000000-0000-0000-0000-000000000009', 'a8000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-000000000082', 'P9', '[]', '{}');
insert into reports (project_id, title, kind) values
  ('80000000-0000-0000-0000-000000000008', 'SMM декабрь', 'SMM'),
  ('80000000-0000-0000-0000-000000000008', 'Ads декабрь', 'FB'),
  ('80000000-0000-0000-0000-000000000008', 'Без вида', null),
  ('90000000-0000-0000-0000-000000000009', 'P9 декабрь', 'FB');

set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000082', false);
select t5('раздел открыт — клиент видит все три отчёта проекта', (select count(*) from reports where project_id = '80000000-0000-0000-0000-000000000008') = 3, (select count(*) from reports)::text);
reset role;

update projects set cl_hidden = '["reports"]' where id = '80000000-0000-0000-0000-000000000008';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000082', false);
select t5('раздел «Отчёты» скрыт — база не отдаёт клиенту ни одного отчёта этого проекта', (select count(*) from reports where project_id <> '90000000-0000-0000-0000-000000000009') = 0, (select string_agg(coalesce(kind, '∅'), ',') from reports));
select t5('а отчёт второго проекта того же клиента, где раздел открыт, виден', (select string_agg(title, ',') from reports) = 'P9 декабрь', (select string_agg(title, ',') from reports));
select t5('и по прямому запросу отчёта по проекту — тоже', (select count(*) from reports where project_id = '80000000-0000-0000-0000-000000000008') = 0);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000081', false);
select t5('владелец агентства по-прежнему видит все отчёты', (select count(*) from reports where project_id = '80000000-0000-0000-0000-000000000008') = 3);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000083', false);
select t5('и сотрудник с правом смотреть проекты — тоже', (select count(*) from reports where project_id = '80000000-0000-0000-0000-000000000008') = 3);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000089', false);
select t5('и суперпользователь — тоже', (select count(*) from reports where project_id = '80000000-0000-0000-0000-000000000008') = 3);
reset role;
set role anon; select set_config('request.jwt.claim.sub', '', false);
select t5('аноним отчётов не получает вовсе', refused($q$select 1 from reports$q$));
reset role;

-- Скрыт другой раздел — отчёты на месте.
update projects set cl_hidden = '["documents"]' where id = '80000000-0000-0000-0000-000000000008';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000082', false);
select t5('скрыты «Документы» — отчёты клиенту видны', (select count(*) from reports where project_id = '80000000-0000-0000-0000-000000000008') = 3);
reset role;
update projects set cl_hidden = null where id = '80000000-0000-0000-0000-000000000008';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000082', false);
select t5('пустое cl_hidden — ничего не скрыто, отчёты видны', (select count(*) from reports where project_id = '80000000-0000-0000-0000-000000000008') = 3);
reset role;

-- Раздел снова открыт — всё вернулось; режим SMM «PDF» по-прежнему закрывает SMM-отчёт.
update projects set cl_hidden = '[]', client_views = '{"smm":"pdf"}' where id = '80000000-0000-0000-0000-000000000008';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000082', false);
select t5('раздел открыт, SMM в PDF: видны Ads и отчёт без вида, SMM — нет', (select string_agg(title, ',' order by title) from reports where project_id = '80000000-0000-0000-0000-000000000008') = 'Ads декабрь,Без вида', (select string_agg(title, ',' order by title) from reports));
reset role;

-- Чужой клиент (из test_presentations.sql) отчётов P8 не видит ни при каком cl_hidden.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select t5('клиент другого проекта отчётов этого не видит', (select count(*) from reports where project_id = '80000000-0000-0000-0000-000000000008') = 0);
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
