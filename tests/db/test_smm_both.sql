-- SMM «Отчёты и PDF»: клиент получает и готовые отчёты платформы, и отмеченные
-- PDF-отчёты. Данные свои. Запускается после test_presentations.sql и берёт
-- оттуда refused() и таблицу _results (run.sh гоняет файлы по алфавиту).

create or replace function public.t4(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t4(text, boolean, text) to authenticated;
truncate public._results;

-- Агентство S7: владелец, наблюдатель (без права правки), клиент проекта P7.
insert into agencies values ('a7000000-0000-0000-0000-0000000000a7', 'S7');
insert into profiles values
  ('00000000-0000-0000-0000-000000000071', 'a7000000-0000-0000-0000-0000000000a7', 'agency_owner', false, '{}'),
  ('00000000-0000-0000-0000-000000000073', 'a7000000-0000-0000-0000-0000000000a7', 'member', false, '{"projects":{"view":true,"edit":false}}'),
  ('00000000-0000-0000-0000-000000000072', 'a7000000-0000-0000-0000-0000000000a7', 'client', false, '{}');
insert into projects (id, agency_id, client_id, name, cl_hidden, client_views) values
  ('70000000-0000-0000-0000-000000000007', 'a7000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-000000000072', 'P7', '[]', '{}');
insert into reports (project_id, title, kind) values
  ('70000000-0000-0000-0000-000000000007', 'SMM декабрь', 'SMM'),
  ('70000000-0000-0000-0000-000000000007', 'Ads декабрь', 'FB');
insert into project_presentations (agency_id, project_id, section, title, period, storage_path, client_visible) values
  ('a7000000-0000-0000-0000-0000000000a7', '70000000-0000-0000-0000-000000000007', 'smm', 'PDF открыт', '2026-12-01', 'a7000000-0000-0000-0000-0000000000a7/70000000-0000-0000-0000-000000000007/smm/1765000000000_smmb0001.pdf', true),
  ('a7000000-0000-0000-0000-0000000000a7', '70000000-0000-0000-0000-000000000007', 'smm', 'PDF черновик', '2026-12-01', 'a7000000-0000-0000-0000-0000000000a7/70000000-0000-0000-0000-000000000007/smm/1765000000001_smmb0002.pdf', false),
  ('a7000000-0000-0000-0000-0000000000a7', '70000000-0000-0000-0000-000000000007', 'strategy', 'Стратегия', '2026-12-01', 'a7000000-0000-0000-0000-0000000000a7/70000000-0000-0000-0000-000000000007/strategy/1765000000002_smmb0003.pdf', true);
insert into storage.objects (bucket_id, name) select 'project-presentations', storage_path from project_presentations where project_id = '70000000-0000-0000-0000-000000000007';

-- ═══ Включение режима ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000073', false);
select t4('наблюдатель агентства режим не включает', (select prs_set_view('70000000-0000-0000-0000-000000000007', 'smm', 'both')) is null);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', false);
select t4('владелец чужого агентства режим не включает', (select prs_set_view('70000000-0000-0000-0000-000000000007', 'smm', 'both')) is null);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000072', false);
select t4('клиент режим сам не включает', (select prs_set_view('70000000-0000-0000-0000-000000000007', 'smm', 'both')) is null);
select t4('и в обход функции, через своё представление проекта, — тоже', refused($q$update client_projects set client_views = '{"smm":"both"}' where id = '70000000-0000-0000-0000-000000000007'$q$));
select t4('скрытые разделы через представление не открывает', refused($q$update client_projects set cl_hidden = '[]' where id = '70000000-0000-0000-0000-000000000007'$q$));
select t4('и проект через представление не удаляет', refused($q$delete from client_projects where id = '70000000-0000-0000-0000-000000000007'$q$));
select t4('а читать своё представление может', (select count(*) from client_projects) = 1);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000071', false);
select t4('владелец включает SMM «Отчёты и PDF» функцией', (select prs_set_view('70000000-0000-0000-0000-000000000007', 'smm', 'both')->>'smm') = 'both');
select t4('у SMM по-прежнему нет режима доски', refused($q$select prs_set_view('70000000-0000-0000-0000-000000000007', 'smm', 'miro')$q$));
select t4('и режима «ничего»', refused($q$select prs_set_view('70000000-0000-0000-0000-000000000007', 'smm', 'none')$q$));
reset role;

-- ═══ Клиент в режиме «Отчёты и PDF» ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000072', false);
select t4('клиент видит готовый SMM-отчёт платформы', (select count(*) from reports where kind = 'SMM') = 1);
select t4('и Facebook Ads-отчёт', (select count(*) from reports where kind = 'FB') = 1);
select t4('и отмеченный PDF-отчёт — без черновика', (select string_agg(title, ',') from project_presentations where section = 'smm') = 'PDF открыт', (select string_agg(title, ',') from project_presentations));
select t4('PDF стратегии этим режимом не открывается', (select count(*) from project_presentations where section = 'strategy') = 0);
select t4('клиент может подписать открытый PDF', (select count(*) from storage.objects where name like '%smmb0001%') = 1);
select t4('но не черновик и не стратегию', (select count(*) from storage.objects where name like '%smmb0002%' or name like '%smmb0003%') = 0);
select t4('режим своего проекта клиент знает', (select cl_view('70000000-0000-0000-0000-000000000007', 'smm')) = 'both');
reset role;

-- Скрытый раздел «Отчёты» закрывает PDF и в этом режиме.
update projects set cl_hidden = '["reports"]' where id = '70000000-0000-0000-0000-000000000007';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000072', false);
select t4('скрытые «Отчёты» закрывают PDF', (select count(*) from project_presentations) = 0);
reset role;
update projects set cl_hidden = '[]' where id = '70000000-0000-0000-0000-000000000007';

-- Чужой клиент (из test_presentations.sql) ничего из P7 не видит.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select t4('клиент другого проекта не видит ни отчётов, ни PDF этого', (select count(*) from reports where project_id = '70000000-0000-0000-0000-000000000007') = 0
  and (select count(*) from project_presentations where project_id = '70000000-0000-0000-0000-000000000007') = 0
  and (select count(*) from storage.objects where name like '%smmb%') = 0);
select t4('и режим чужого проекта не узнаёт', (select cl_view('70000000-0000-0000-0000-000000000007', 'smm')) is null);
reset role;

-- Обратно в «PDF»: готовые SMM-отчёты снова закрыты, а PDF остаётся.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000071', false);
select prs_set_view('70000000-0000-0000-0000-000000000007', 'smm', 'pdf');
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000072', false);
select t4('из «Отчёты и PDF» обратно в «PDF»: готовый SMM-отчёт снова закрыт', (select count(*) from reports where kind = 'SMM') = 0 and (select count(*) from project_presentations where section = 'smm') = 1);
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
