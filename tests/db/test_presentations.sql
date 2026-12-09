-- Правила доступа к PDF-презентациям, проверенные от лица каждой роли.
-- Каждая проверка — утверждение о продукте; ожидаемые числа посчитаны по
-- данным ниже, а не сняты с вывода.

create table public._results (n serial, name text, ok boolean, got text);
grant all on public._results to authenticated;
grant usage on sequence public._results_n_seq to authenticated;
create or replace function public.t(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t(text, boolean, text) to authenticated;
-- Попытка записи: true, если база отказала.
create or replace function public.refused(q text) returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then
  return true;
end $$;
grant execute on function public.refused(text) to authenticated;
-- Сколько строк реально изменила запись: правила доступа молча отсекают чужое.
create or replace function public.affected(q text) returns int language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.affected(text) to authenticated;

-- ─── Данные ───
-- Агентство A: владелец, редактор проектов, наблюдатель, сотрудник с узкой
-- областью (не в команде проекта). Агентство B: владелец. Клиенты c1 (P1), c2 (P2).
insert into agencies values ('a0000000-0000-0000-0000-00000000000a', 'A'), ('b0000000-0000-0000-0000-00000000000b', 'B');
insert into profiles values
  ('00000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'agency_owner', false, '{}'),
  ('00000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":true}}'),
  ('00000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":false}}'),
  ('00000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":true,"scope":"own"}}'),
  ('00000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-00000000000b', 'agency_owner', false, '{}'),
  ('00000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-00000000000a', 'client', false, '{}'),
  ('00000000-0000-0000-0000-000000000012', 'b0000000-0000-0000-0000-00000000000b', 'client', false, '{}');
insert into projects (id, agency_id, client_id, name, cl_hidden) values
  ('10000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000011', 'P1', '[]'),
  ('10000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000012', 'P2', '[]');
insert into miro_boards (project_id, board_id, client_visible) values ('10000000-0000-0000-0000-000000000001', 'uXjVBOARD', true);
insert into reports (project_id, title, kind) values
  ('10000000-0000-0000-0000-000000000001', 'SMM ноябрь', 'SMM'),
  ('10000000-0000-0000-0000-000000000001', 'Ads ноябрь', 'FB');

-- Презентации P1: две стратегии в ноябре (открыта / закрыта), одна в октябре
-- (открыта), два SMM-отчёта в ноябре (оба открыты). P2: одна стратегия.
insert into project_presentations (id, agency_id, project_id, section, title, period, storage_path, client_visible) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'strategy', 'Стратегия v2', '2026-11-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/1.pdf', true),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'strategy', 'Черновик', '2026-11-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/2.pdf', false),
  ('20000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'strategy', 'Стратегия v1', '2026-10-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/3.pdf', true),
  ('20000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'smm', 'SMM · ноябрь, часть 1', '2026-11-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/4.pdf', true),
  ('20000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'smm', 'SMM · ноябрь, часть 2', '2026-11-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/5.pdf', true),
  ('20000000-0000-0000-0000-000000000006', 'b0000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000002', 'strategy', 'Чужая', '2026-11-01', 'b0000000-0000-0000-0000-00000000000b/10000000-0000-0000-0000-000000000002/strategy/6.pdf', true);
insert into storage.objects (bucket_id, name)
  select 'project-presentations', storage_path from project_presentations;

-- ═══ Клиент, проект по умолчанию (режим не выбран) ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
select t('без выбора режима клиент не видит ни одного PDF', (select count(*) from project_presentations) = 0, (select count(*) from project_presentations)::text);
select t('доска Miro видна клиенту, как и раньше', (select count(*) from miro_boards) = 1);
select t('готовые SMM-отчёты видны, как и раньше', (select count(*) from reports where kind = 'SMM') = 1);
select t('клиент видит режим в своём проекте', (select client_views::text from client_projects) = '{}', (select client_views::text from client_projects));
select t('клиент не может сам переключить режим', (select count(*) from projects) = 0);
reset role;

-- ═══ Стратегия → PDF ═══
update projects set client_views = '{"strategy":"pdf"}' where id = '10000000-0000-0000-0000-000000000001';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
select t('в режиме PDF клиент видит только открытые стратегии: две из трёх', (select count(*) from project_presentations where section = 'strategy') = 2, (select count(*) from project_presentations where section = 'strategy')::text);
select t('закрытый черновик не виден', not exists (select 1 from project_presentations where title = 'Черновик'));
select t('доска Miro клиенту больше не отдаётся', (select count(*) from miro_boards) = 0);
select t('SMM-отчёты в PDF не видны, пока SMM в режиме отчётов', (select count(*) from project_presentations where section = 'smm') = 0);
select t('чужой проект не виден', not exists (select 1 from project_presentations where title = 'Чужая'));
select t('файл открытой стратегии клиент может подписать', (select count(*) from storage.objects where name like '%/strategy/1.pdf') = 1);
select t('файл закрытого черновика — нет', (select count(*) from storage.objects where name like '%/strategy/2.pdf') = 0);
select t('всего клиенту доступно два файла', (select count(*) from storage.objects) = 2, (select count(*) from storage.objects)::text);
select t('клиент не может загрузить файл', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/x.pdf')$q$));
select t('клиент не может добавить презентацию', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'strategy', 'x', '2026-11-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/x.pdf')$q$));
select t('клиент не может открыть себе черновик', affected($q$update project_presentations set client_visible = true where title = 'Черновик'$q$) = 0);
reset role;

-- ═══ SMM → PDF ═══
update projects set client_views = '{"strategy":"pdf","smm":"pdf"}' where id = '10000000-0000-0000-0000-000000000001';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
select t('в режиме PDF оба SMM-отчёта за ноябрь видны', (select count(*) from project_presentations where section = 'smm' and period = '2026-11-01') = 2);
select t('готовый SMM-отчёт закрыт в базе', (select count(*) from reports where kind = 'SMM') = 0);
select t('Facebook Ads отчёт остаётся', (select count(*) from reports where kind = 'FB') = 1);
reset role;

-- ═══ Раздел скрыт в «Видимости для клиента» ═══
update projects set cl_hidden = '["board"]' where id = '10000000-0000-0000-0000-000000000001';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
select t('скрытый раздел «Стратегии» закрывает и PDF', (select count(*) from project_presentations where section = 'strategy') = 0);
select t('SMM при этом виден', (select count(*) from project_presentations where section = 'smm') = 2);
reset role;
update projects set cl_hidden = '[]' where id = '10000000-0000-0000-0000-000000000001';

-- ═══ Стратегия → ничего ═══
update projects set client_views = '{"strategy":"none","smm":"report"}' where id = '10000000-0000-0000-0000-000000000001';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
select t('«ничего» прячет и доску, и PDF', (select count(*) from miro_boards) = 0 and (select count(*) from project_presentations) = 0);
reset role;

-- ═══ Клиент другого агентства ═══
update projects set client_views = '{"strategy":"pdf"}' where id = '10000000-0000-0000-0000-000000000002';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select t('клиент P2 видит только свою стратегию', (select string_agg(title, ',') from project_presentations) = 'Чужая', (select string_agg(title, ',') from project_presentations));
reset role;

-- ═══ Владелец агентства A ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select t('владелец видит все пять презентаций своего проекта, с закрытыми', (select count(*) from project_presentations) = 5, (select count(*) from project_presentations)::text);
select t('и может подписать все пять файлов', (select count(*) from storage.objects) = 5, (select count(*) from storage.objects)::text);
select t('загружает файл в папку своего проекта', not refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/1765000000000_newfile1.pdf')$q$));
select t('в папку чужого агентства — нет', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations', 'b0000000-0000-0000-0000-00000000000b/10000000-0000-0000-0000-000000000002/strategy/1765000000000_newfile1.pdf')$q$));
select t('в папку несуществующего проекта — нет', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000099/strategy/1765000000000_newfile1.pdf')$q$));
select t('произвольный путь в корзине — нет', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/junk.pdf')$q$));
select t('путь с ../ — нет', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/../../1765000000000_newfile1.pdf')$q$));
select t('не в раздел strategy/smm — нет', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/docs/1765000000000_newfile1.pdf')$q$));
select t('добавляет презентацию в свой проект', not refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path, created_by) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'strategy', 'Новая', '2026-12-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/1765000000000_newfile1.pdf', '00000000-0000-0000-0000-000000000001')$q$));
select t('автора подделать нельзя', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path, created_by) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'strategy', 'Чужой автор', '2026-12-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/1765000000001_newfile2.pdf', '00000000-0000-0000-0000-000000000002')$q$));
select t('раздел строки совпадает с папкой файла', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path, created_by) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'smm', 'Не та папка', '2026-12-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/1765000000001_newfile2.pdf', '00000000-0000-0000-0000-000000000001')$q$));
select t('строку с путём в чужой проект добавить нельзя', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'strategy', 'Подлог', '2026-12-01', 'b0000000-0000-0000-0000-00000000000b/10000000-0000-0000-0000-000000000002/strategy/6.pdf')$q$));
select t('месяц — только первое число', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'smm', 'x', '2026-12-15', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/y.pdf')$q$));
select t('пустое название не принимается', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'smm', '   ', '2026-12-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/z.pdf')$q$));
select t('название, месяц и показ клиенту меняются', affected($q$update project_presentations set title = 'Стратегия v2.1', period = '2026-12-01', client_visible = false where id = '20000000-0000-0000-0000-000000000001'$q$) = 1);
select t('путь к файлу после загрузки не меняется', refused($q$update project_presentations set storage_path = 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/strategy/3.pdf' where id = '20000000-0000-0000-0000-000000000001'$q$));
select t('режим неизвестного вида не принимается', refused($q$update projects set client_views = '{"strategy":"video"}' where id = '10000000-0000-0000-0000-000000000001'$q$));
select t('режим переключает тот, кто правит проекты', affected($q$update projects set client_views = '{"strategy":"miro","smm":"pdf"}' where id = '10000000-0000-0000-0000-000000000001'$q$) = 1);
select t('смена одного раздела не затирает другой', (select prs_set_view('10000000-0000-0000-0000-000000000001', 'strategy', 'pdf')::text) = '{"smm": "pdf", "strategy": "pdf"}', (select client_views::text from projects where id = '10000000-0000-0000-0000-000000000001'));
select t('неизвестный раздел функция не пишет', (select prs_set_view('10000000-0000-0000-0000-000000000001', 'cost', '1')) is null);
select t('неизвестный режим база не принимает', refused($q$select prs_set_view('10000000-0000-0000-0000-000000000001', 'smm', 'video')$q$));
select t('сотрудник в режиме SMM-PDF по-прежнему видит готовые SMM-отчёты', (select count(*) from reports where kind = 'SMM') = 1);
reset role;

-- ═══ Владелец агентства B ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', false);
select t('чужое агентство не видит презентаций A', (select count(*) from project_presentations where agency_id = 'a0000000-0000-0000-0000-00000000000a') = 0);
select t('и не может подписать их файлы', (select count(*) from storage.objects where name like 'a0000000%') = 0);
select t('и удалить их файлы', affected($q$delete from storage.objects where name like 'a0000000%'$q$) = 0);
reset role;

-- ═══ Наблюдатель (видит проекты, не правит) ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
select t('наблюдатель видит презентации', (select count(*) from project_presentations) = 6, (select count(*) from project_presentations)::text);
select t('но не загружает файлы', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/v.pdf')$q$));
select t('и не добавляет строку презентации в обход загрузки', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'smm', 'v', '2026-12-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/v.pdf')$q$));
select t('не открывает их клиенту', affected($q$update project_presentations set client_visible = true$q$) = 0);
select t('и не удаляет', affected($q$delete from project_presentations$q$) = 0);
select t('и не переключает режим', (select prs_set_view('10000000-0000-0000-0000-000000000001', 'strategy', 'none')) is null);
reset role;

-- ═══ Сотрудник с узкой областью, не в команде проекта ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', false);
select t('сотрудник вне команды проекта презентаций не видит', (select count(*) from project_presentations) = 0);
select t('и не загружает файлы в папку чужого ему проекта', refused($q$insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/1765000000002_newfile3.pdf')$q$));
select t('и не добавляет их в чужой ему проект', refused($q$insert into project_presentations (agency_id, project_id, section, title, period, storage_path) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'smm', 'x', '2026-12-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/w.pdf')$q$));
reset role;

-- ═══ Файл без строки (загрузка оборвалась) ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/1765000000003_orphan01.pdf');
select t('автор видит свой файл без строки', (select count(*) from storage.objects where name like '%orphan01%') = 1);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select t('чужой файл без строки не виден даже владельцу агентства', (select count(*) from storage.objects where name like '%orphan01%') = 0);
select t('и он его не удалит', affected($q$delete from storage.objects where name like '%orphan01%'$q$) = 0);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select t('автор удаляет свой файл без строки — корзина не копит сирот', affected($q$delete from storage.objects where name like '%orphan01%'$q$) = 1);
reset role;

-- ═══ Автор, которого убрали из команды проекта ═══
insert into project_members values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004');
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', false);
insert into storage.objects (bucket_id, name) values ('project-presentations', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/1765000000004_teamfile.pdf');
insert into project_presentations (agency_id, project_id, section, title, period, storage_path, created_by) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'smm', 'Файл участника', '2026-12-01', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/smm/1765000000004_teamfile.pdf', '00000000-0000-0000-0000-000000000004');
select t('участник команды видит свой загруженный файл', (select count(*) from storage.objects where name like '%teamfile%') = 1);
reset role;
delete from project_members where member_id = '00000000-0000-0000-0000-000000000004';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', false);
select t('убрали из команды — своего файла со строкой он больше не видит', (select count(*) from storage.objects where name like '%teamfile%') = 0);
reset role;

-- ═══ Режим чужого проекта ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select t('режим чужого проекта не узнать', (select cl_view('10000000-0000-0000-0000-000000000001', 'strategy')) is null);
select t('свой — пожалуйста', (select cl_view('10000000-0000-0000-0000-000000000002', 'strategy')) = 'pdf');
reset role;
select t('аноним функцию режима не вызывает', not has_function_privilege('anon', 'public.cl_view(uuid, text)', 'execute'));
select t('и функцию смены режима тоже', not has_function_privilege('anon', 'public.prs_set_view(uuid, text, text)', 'execute'));
select t('представление клиента — с барьером', (select reloptions::text from pg_class where oid = 'public.client_projects'::regclass) like '%security_barrier=true%');

-- ═══ Отчёт без вида ═══
insert into reports (project_id, title, kind) values ('10000000-0000-0000-0000-000000000001', 'Старый отчёт', null);
update projects set client_views = '{"smm":"pdf"}' where id = '10000000-0000-0000-0000-000000000001';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
select t('отчёт без вида не пропадает у клиента в режиме SMM-PDF', (select count(*) from reports where title = 'Старый отчёт') = 1);
reset role;

-- ═══ Удаление: сначала файл, потом строка ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select t('редактор удаляет файл, пока строка на месте', affected($q$delete from storage.objects where name like '%/smm/5.pdf'$q$) = 1);
select t('и затем саму строку', affected($q$delete from project_presentations where id = '20000000-0000-0000-0000-000000000005'$q$) = 1);
reset role;

-- ═══ Итог ═══
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
