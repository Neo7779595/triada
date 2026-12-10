-- Режим «Доску и PDF»: клиент получает и открытую доску, и отмеченные PDF.
-- Данные свои. Запускается после test_presentations.sql и берёт оттуда помощники
-- refused() и таблицу _results (run.sh гоняет файлы по алфавиту).

create or replace function public.t2(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t2(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies values ('c0000000-0000-0000-0000-00000000000c', 'C');
insert into profiles values
  ('00000000-0000-0000-0000-000000000021', 'c0000000-0000-0000-0000-00000000000c', 'agency_owner', false, '{}'),
  ('00000000-0000-0000-0000-000000000022', 'c0000000-0000-0000-0000-00000000000c', 'client', false, '{}');
insert into projects (id, agency_id, client_id, name, cl_hidden, client_views) values
  ('30000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000022', 'P3', '[]', '{"strategy":"both"}');
insert into miro_boards (project_id, board_id, client_visible) values ('30000000-0000-0000-0000-000000000003', 'uXjVBOTH', true);
insert into project_presentations (agency_id, project_id, section, title, period, storage_path, client_visible) values
  ('c0000000-0000-0000-0000-00000000000c', '30000000-0000-0000-0000-000000000003', 'strategy', 'Открыта', '2026-12-01', 'c0000000-0000-0000-0000-00000000000c/30000000-0000-0000-0000-000000000003/strategy/1765000000000_both0001.pdf', true),
  ('c0000000-0000-0000-0000-00000000000c', '30000000-0000-0000-0000-000000000003', 'strategy', 'Черновик', '2026-12-01', 'c0000000-0000-0000-0000-00000000000c/30000000-0000-0000-0000-000000000003/strategy/1765000000001_both0002.pdf', false),
  ('c0000000-0000-0000-0000-00000000000c', '30000000-0000-0000-0000-000000000003', 'smm', 'SMM', '2026-12-01', 'c0000000-0000-0000-0000-00000000000c/30000000-0000-0000-0000-000000000003/smm/1765000000002_both0003.pdf', true);

set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000022', false);
select t2('в режиме «доска и PDF» клиент видит доску', (select count(*) from miro_boards) = 1);
select t2('и открытые PDF стратегии — без черновика', (select string_agg(title, ',') from project_presentations where section = 'strategy') = 'Открыта', (select string_agg(title, ',') from project_presentations));
select t2('PDF SMM от режима стратегии не открываются', (select count(*) from project_presentations where section = 'smm') = 0);
reset role;

update miro_boards set client_visible = false where project_id = '30000000-0000-0000-0000-000000000003';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000022', false);
select t2('закрытая доска остаётся закрытой и в этом режиме', (select count(*) from miro_boards) = 0);
reset role;

update miro_boards set client_visible = true where project_id = '30000000-0000-0000-0000-000000000003';
insert into storage.objects (bucket_id, name) select 'project-presentations', storage_path from project_presentations where project_id = '30000000-0000-0000-0000-000000000003';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000022', false);
select t2('клиент может подписать открытый файл стратегии', (select count(*) from storage.objects where name like '%both0001%') = 1);
select t2('но не черновик и не SMM', (select count(*) from storage.objects where name like '%both0002%' or name like '%both0003%') = 0);
reset role;
update projects set cl_hidden = '["board"]' where id = '30000000-0000-0000-0000-000000000003';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000022', false);
select t2('скрытый раздел «Стратегии» закрывает и доску, и PDF', (select count(*) from miro_boards) = 0 and (select count(*) from project_presentations) = 0);
reset role;
update projects set cl_hidden = '[]' where id = '30000000-0000-0000-0000-000000000003';
-- клиент другого агентства (из test_presentations.sql)
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select t2('клиент другого проекта не видит ни доски, ни PDF этого', (select count(*) from miro_boards where project_id = '30000000-0000-0000-0000-000000000003') = 0
  and (select count(*) from project_presentations where project_id = '30000000-0000-0000-0000-000000000003') = 0);
select t2('и режим чужого проекта не узнаёт', (select cl_view('30000000-0000-0000-0000-000000000003', 'strategy')) is null);
reset role;
-- наблюдатель агентства A не меняет режим проекта агентства C
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
select t2('сотрудник чужого агентства режим не включает', (select prs_set_view('30000000-0000-0000-0000-000000000003', 'strategy', 'both')) is null);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000021', false);
select t2('владелец включает режим функцией', (select prs_set_view('30000000-0000-0000-0000-000000000003', 'strategy', 'both')::text) = '{"strategy": "both"}');
select t2('у SMM нет режима доски', refused($q$select prs_set_view('30000000-0000-0000-0000-000000000003', 'smm', 'miro')$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
