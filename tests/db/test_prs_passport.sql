-- PDF в «Паспорте проекта»: кто что видит и куда можно положить файл.
-- Свои данные (агентство D). Запускается после test_presentations.sql и берёт
-- оттуда помощники refused(), affected() и таблицу _results (run.sh гоняет файлы по алфавиту).

create or replace function public.t3(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t3(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies values ('d0000000-0000-0000-0000-00000000000d', 'D');
insert into profiles values
  ('00000000-0000-0000-0000-000000000031', 'd0000000-0000-0000-0000-00000000000d', 'agency_owner', false, '{}'),
  ('00000000-0000-0000-0000-000000000032', 'd0000000-0000-0000-0000-00000000000d', 'client', false, '{}'),
  ('00000000-0000-0000-0000-000000000033', 'd0000000-0000-0000-0000-00000000000d', 'client', false, '{}'),
  ('00000000-0000-0000-0000-000000000034', 'd0000000-0000-0000-0000-00000000000d', 'member', false, '{"projects":{"view":true,"edit":false}}'),
  ('00000000-0000-0000-0000-000000000035', 'd0000000-0000-0000-0000-00000000000d', 'member', false, '{"projects":{"view":true,"edit":true,"scope":"own"}}');
insert into projects (id, agency_id, client_id, name, cl_hidden, client_views) values
  ('40000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000032', 'P4', '[]', '{}'),
  ('40000000-0000-0000-0000-000000000005', 'd0000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000033', 'P5', '[]', '{}');
insert into project_presentations (agency_id, project_id, section, title, period, storage_path, client_visible) values
  ('d0000000-0000-0000-0000-00000000000d', '40000000-0000-0000-0000-000000000004', 'passport', 'Паспорт', '2026-12-01', 'd0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/passport/1765000000000_pass0001.pdf', true),
  ('d0000000-0000-0000-0000-00000000000d', '40000000-0000-0000-0000-000000000004', 'passport', 'Черновик', '2026-12-01', 'd0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/passport/1765000000001_pass0002.pdf', false),
  ('d0000000-0000-0000-0000-00000000000d', '40000000-0000-0000-0000-000000000004', 'strategy', 'Стратегия', '2026-12-01', 'd0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/strategy/1765000000002_pass0003.pdf', true);
insert into storage.objects (bucket_id, name) select 'project-presentations', storage_path from project_presentations where agency_id = 'd0000000-0000-0000-0000-00000000000d';

-- Клиент проекта
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000032', false);
select t3('клиент видит отмеченный PDF паспорта своего проекта', (select string_agg(title, ',') from project_presentations where section = 'passport') = 'Паспорт',
  (select string_agg(title, ',') from project_presentations));
select t3('режим стратегии (по умолчанию Miro) паспорт не закрывает, а стратегию — как раньше', (select count(*) from project_presentations where section = 'strategy') = 0);
select t3('клиент может подписать ссылку на отмеченный файл', (select count(*) from storage.objects where name like '%pass0001%') = 1);
select t3('но не на черновик', (select count(*) from storage.objects where name like '%pass0002%') = 0);
select t3('клиент не отмечает файл «Клиенту» сам', affected($q$update project_presentations set client_visible = true where title = 'Черновик'$q$) = 0);
reset role;

update projects set cl_hidden = '["passport"]' where id = '40000000-0000-0000-0000-000000000004';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000032', false);
select t3('скрытый раздел «Паспорт проекта» закрывает и PDF', (select count(*) from project_presentations) = 0);
select t3('и подпись ссылки на файл', (select count(*) from storage.objects where name like '%pass0001%') = 0);
reset role;
update projects set cl_hidden = '["board","reports"]' where id = '40000000-0000-0000-0000-000000000004';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000032', false);
select t3('скрыты «Стратегии» и «Отчёты», паспорт открыт — PDF паспорта видны', (select count(*) from project_presentations where section = 'passport') = 1);
reset role;
update projects set cl_hidden = '[]' where id = '40000000-0000-0000-0000-000000000004';

-- Клиент другого проекта того же агентства
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000033', false);
select t3('клиент соседнего проекта паспорт чужого не видит', (select count(*) from project_presentations where project_id = '40000000-0000-0000-0000-000000000004') = 0);
reset role;
-- Клиент другого агентства (из test_presentations.sql)
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select t3('клиент другого агентства — тоже', (select count(*) from project_presentations where project_id = '40000000-0000-0000-0000-000000000004') = 0);
reset role;

-- Владелец агентства
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000031', false);
select t3('владелец видит все PDF паспорта, и черновик', (select count(*) from project_presentations where section = 'passport') = 2);
select t3('путь паспорта в корзине своего проекта разрешён',
  prs_path_ok('d0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/passport/1765000000009_abcd1234.pdf'));
select t3('владелец добавляет строку паспорта', not refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path, created_by)
  values ('d0000000-0000-0000-0000-00000000000d', '40000000-0000-0000-0000-000000000004', 'passport', 'Новый', '2026-12-01',
          'd0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/passport/1765000000009_abcd1234.pdf', '00000000-0000-0000-0000-000000000031')$q$));
select t3('и загружает файл в папку паспорта своего проекта', not refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations',
  'd0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/passport/1765000000013_abcd1238.pdf')$q$));
select t3('строка паспорта с путём другого раздела не записывается', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path, created_by)
  values ('d0000000-0000-0000-0000-00000000000d', '40000000-0000-0000-0000-000000000004', 'passport', 'X', '2026-12-01',
          'd0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/strategy/1765000000010_abcd1235.pdf', '00000000-0000-0000-0000-000000000031')$q$));
select t3('путь в чужое агентство не разрешён',
  not prs_path_ok('c0000000-0000-0000-0000-00000000000c/30000000-0000-0000-0000-000000000003/passport/1765000000011_abcd1236.pdf'));
select t3('неизвестного раздела нет', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path, created_by)
  values ('d0000000-0000-0000-0000-00000000000d', '40000000-0000-0000-0000-000000000004', 'brief', 'X', '2026-12-01',
          'd0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/brief/1765000000012_abcd1237.pdf', '00000000-0000-0000-0000-000000000031')$q$));
reset role;

-- Сотрудник без права правки проектов
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000034', false);
select t3('сотрудник без права правки видит PDF паспорта', (select count(*) from project_presentations where section = 'passport') >= 2);
select t3('но не загружает файл в папку паспорта', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations',
  'd0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/passport/1765000000020_abcd1240.pdf')$q$));
select t3('и не отмечает файл «Клиенту»', affected($q$update project_presentations set client_visible = true where title = 'Черновик'$q$) = 0);
reset role;
-- Сотрудник с правкой, но только своих проектов (в команде P4 его нет)
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000035', false);
select t3('сотрудник вне команды проекта паспорт не видит', (select count(*) from project_presentations where project_id = '40000000-0000-0000-0000-000000000004') = 0);
select t3('и файл в его папку паспорта не кладёт', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations',
  'd0000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-000000000004/passport/1765000000021_abcd1241.pdf')$q$));
reset role;

-- Сотрудник другого агентства (наблюдатель A из test_presentations.sql)
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
select t3('сотрудник чужого агентства паспорт не видит', (select count(*) from project_presentations where agency_id = 'd0000000-0000-0000-0000-00000000000d') = 0);
reset role;

-- Стратегия и SMM работают как раньше: режим «PDF» открывает стратегию.
update projects set client_views = '{"strategy":"pdf"}' where id = '40000000-0000-0000-0000-000000000004';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000032', false);
select t3('стратегия в режиме PDF по-прежнему открывается клиенту', (select count(*) from project_presentations where section = 'strategy') = 1);
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
