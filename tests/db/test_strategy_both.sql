-- Режим «Доску и PDF»: клиент получает и открытую доску, и отмеченные PDF.
-- Данные свои; файл идёт после test_presentations.sql и на его таблицы не опирается.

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
select t2('SMM от этого режима не открывается', (select count(*) from project_presentations where section = 'smm') = 0);
reset role;

update miro_boards set client_visible = false where project_id = '30000000-0000-0000-0000-000000000003';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000022', false);
select t2('закрытая доска остаётся закрытой и в этом режиме', (select count(*) from miro_boards) = 0);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000021', false);
select t2('владелец включает режим функцией', (select prs_set_view('30000000-0000-0000-0000-000000000003', 'strategy', 'both')::text) = '{"strategy": "both"}');
select t2('у SMM режима «оба» нет', refused($q$select prs_set_view('30000000-0000-0000-0000-000000000003', 'smm', 'both')$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
