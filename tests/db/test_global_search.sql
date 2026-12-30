-- Глобальный поиск: находит по словам и условиям, и каждый видит только своё. Данные откатываются.
begin;
-- колонки боевой базы, которых нет в заглушке
alter table projects add column if not exists note text, add column if not exists tariff text, add column if not exists contacts jsonb;
alter table project_stages add column if not exists note text; alter table miro_boards add column if not exists name text, add column if not exists updated_at timestamptz default now();
alter table bookings add column if not exists location text, add column if not exists note text, add column if not exists all_day boolean;
alter table project_documents add column if not exists number text, add column if not exists title text, add column if not exists kind text, add column if not exists created_at timestamptz default now();
alter table fin_ops add column if not exists currency text, add column if not exists category text, add column if not exists note text, add column if not exists counterparty text, add column if not exists voided_at timestamptz;
alter table profiles add column if not exists full_name text, add column if not exists role_title text, add column if not exists dept text, add column if not exists login text, add column if not exists phone text, add column if not exists tg_username text, add column if not exists archived_at timestamptz;
create temp table _t(n serial, name text, ok boolean, got text) on commit drop;
grant all on _t to authenticated, anon; grant usage on sequence _t_n_seq to authenticated, anon;
create function pg_temp.t(name text, ok boolean, got text default null) returns void language sql as
  $$ insert into _t(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.err(q text) returns text language plpgsql as
  $$ declare n int; begin execute q; get diagnostics n = row_count; return n::text; exception when others then return sqlerrm; end $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;
-- что нашлось: «вид:название», по порядку
create function pg_temp.g(w text[], k text[] default null, st text[] default null, due text default null, mine boolean default false) returns text language sql as
  $$ select coalesce(string_agg(r.k || ':' || r.t, ', ' order by r.k, r.t), '') from public.global_search(w, k, st, due, mine) r $$;

insert into agencies (id, name) values ('7e000000-0000-0000-0000-00000000000a', 'GS-A'), ('7f000000-0000-0000-0000-00000000000b', 'GS-B');
insert into profiles (id, agency_id, role, is_director, permissions, full_name) values
  ('7e000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-00000000000a', 'agency_owner', false, '{}', 'Нур-Ислам'),
  ('7e000000-0000-0000-0000-000000000002', '7e000000-0000-0000-0000-00000000000a', 'client', false, '{}', 'Клиент'),
  ('7e000000-0000-0000-0000-000000000003', '7e000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":true,"scope":"member"},"planner":{"view":true}}', 'Мираншах'),
  ('7e000000-0000-0000-0000-000000000004', '7e000000-0000-0000-0000-00000000000a', 'member', false, '{"finance":{"view":true},"calendar":{"view":false}}', 'Бухгалтер'),
  ('7f000000-0000-0000-0000-000000000001', '7f000000-0000-0000-0000-00000000000b', 'agency_owner', false, '{}', 'Нур-Ислам');
update profiles set tg_username = 'boss_tg', login = 'boss77' where id = '7e000000-0000-0000-0000-000000000001'; update profiles set login = 'mir55', tg_username = 'mir_tg' where id = '7e000000-0000-0000-0000-000000000003';
insert into projects (id, agency_id, client_id, name, category) values
  ('7e100000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-00000000000a', '7e000000-0000-0000-0000-000000000002', 'DeTroyd Smart', 'Обучение'),
  ('7e100000-0000-0000-0000-000000000002', '7e000000-0000-0000-0000-00000000000a', null, 'DeTroyd System', 'Реклама'),
  ('7f100000-0000-0000-0000-000000000001', '7f000000-0000-0000-0000-00000000000b', null, 'DTR SYSTEM', 'Обучение');
update projects set contacts = '{"person":{"name":"Директор Smart","phone":"+998 90 111-22-33"},"channels":{"instagram":"https://instagram.com/smart_uz"}}' where id = '7e100000-0000-0000-0000-000000000001';
insert into project_stages (id, project_id, name, status) values ('7e400000-0000-0000-0000-000000000001', '7e100000-0000-0000-0000-000000000002', 'Стратегия весны', 'active');
insert into miro_boards (id, project_id, board_id, name) values ('7e500000-0000-0000-0000-000000000001', '7e100000-0000-0000-0000-000000000002', 'b1', 'Карта смыслов');
insert into project_documents (id, project_id, title, number) values ('7e600000-0000-0000-0000-000000000001', '7e100000-0000-0000-0000-000000000001', 'Договор весны', '77-В');
insert into bookings (id, agency_id, project_id, title, starts_at) values ('7e700000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-00000000000a', '7e100000-0000-0000-0000-000000000002', 'Студия на Чиланзаре', now());
insert into project_members (project_id, member_id) values ('7e100000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000000003');
insert into project_tasks (id, project_id, title, status, assignee_id, due_date, description) values
  ('7e200000-0000-0000-0000-000000000001', '7e100000-0000-0000-0000-000000000001', 'Съёмка ролика', 'active', '7e000000-0000-0000-0000-000000000003', (now() at time zone 'Asia/Tashkent')::date - 2, 'Свет и чёрный фон'),
  ('7e200000-0000-0000-0000-000000000002', '7e100000-0000-0000-0000-000000000002', 'Съёмка интервью', 'review', '7e000000-0000-0000-0000-000000000001', (now() at time zone 'Asia/Tashkent')::date, null),
  ('7e200000-0000-0000-0000-000000000003', '7e100000-0000-0000-0000-000000000002', 'Съёмка старая', 'done', '7e000000-0000-0000-0000-000000000001', (now() at time zone 'Asia/Tashkent')::date - 9, null),
  ('7f200000-0000-0000-0000-000000000001', '7f100000-0000-0000-0000-000000000001', 'Съёмка чужая', 'active', '7f000000-0000-0000-0000-000000000001', (now() at time zone 'Asia/Tashkent')::date - 2, null);
insert into fin_ops (id, agency_id, op_date, kind, amount, project_id, counterparty) values
  ('7e300000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-00000000000a', '2026-12-01', 'income', 5000000, '7e100000-0000-0000-0000-000000000001', 'Ролик за декабрь');

set local role authenticated;
select pg_temp.who('7e000000-0000-0000-0000-000000000001');
select pg_temp.t('владелец находит задачи обоих проектов, чужих нет', pg_temp.g('{съемк}', '{task}') = 'task:Съёмка интервью, task:Съёмка ролика, task:Съёмка старая', pg_temp.g('{съемк}', '{task}'));
select pg_temp.t('слова в любом порядке, часть из названия проекта', pg_temp.g('{system,интервью}', '{task}') = 'task:Съёмка интервью', pg_temp.g('{system,интервью}', '{task}'));
select pg_temp.t('ё и е — одна буква в обе стороны', pg_temp.g('{съёмка,черный}', '{task}') = 'task:Съёмка ролика', pg_temp.g('{съёмка,черный}', '{task}'));
select pg_temp.t('варианты слова через черту', pg_temp.g('{нетакого|ролик}', '{task}') = 'task:Съёмка ролика', pg_temp.g('{нетакого|ролик}', '{task}'));
select pg_temp.t('найдено в описании — отдаём кусок текста', (select s from public.global_search('{фон}', '{task}')) like '%чёрный фон%');
select pg_temp.t('просроченные без слов', pg_temp.g(null, '{task}', null, 'over') = 'task:Съёмка ролика', pg_temp.g(null, '{task}', null, 'over'));
select pg_temp.t('на проверке', pg_temp.g(null, '{task}', '{review}') = 'task:Съёмка интервью', pg_temp.g(null, '{task}', '{review}'));
select pg_temp.t('готовые — только когда их спросили', pg_temp.g(null, '{task}', '{done}') = 'task:Съёмка старая', pg_temp.g(null, '{task}', '{done}'));
select pg_temp.t('мои на сегодня', pg_temp.g(null, '{task}', null, 'today', true) = 'task:Съёмка интервью', pg_temp.g(null, '{task}', null, 'today', true));
select pg_temp.t('без слов и условий — пусто', pg_temp.g(null) = '' and pg_temp.g('{"", " "}') = '');
select pg_temp.t('знаки поиска — это просто буквы', pg_temp.g('{%}', '{task}') = '' and pg_temp.g('{_}', '{task}') = '');
select pg_temp.t('деньги видит владелец', pg_temp.g('{декабрь}', '{finop}') = 'finop:Ролик за декабрь', pg_temp.g('{декабрь}', '{finop}'));
select pg_temp.t('клиент агентства среди сотрудников не показан', pg_temp.g('{клиент}', '{person}') = '', pg_temp.g('{клиент}', '{person}'));
select pg_temp.t('контакт клиента находится по имени, телефону и Instagram', pg_temp.g('{директор}', '{contact}') = 'contact:Директор Smart' and pg_temp.g('{111-22-33}', '{contact}') = 'contact:Директор Smart' and pg_temp.g('{smart_uz}', '{contact}') = 'contact:Директор Smart', pg_temp.g('{директор}', '{contact}'));
select pg_temp.t('владельцу: этап, доска, договор, бронь, человек по логину', pg_temp.g('{весны}') = 'doc:Договор весны, stage:Стратегия весны' and pg_temp.g('{смыслов}') = 'board:Карта смыслов' and pg_temp.g('{чиланзар}') = 'booking:Студия на Чиланзаре' and pg_temp.g('{mir55}') = 'person:Мираншах', pg_temp.g('{весны}') || ' / ' || pg_temp.g('{смыслов}') || ' / ' || pg_temp.g('{чиланзар}'));
select pg_temp.t('число ответов ограничено', (select count(*) from public.global_search('{съемк}', '{task}', null, null, false, 1)) = 1);

select pg_temp.who('7e000000-0000-0000-0000-000000000003');
select pg_temp.t('сотрудник видит только свой проект', pg_temp.g('{detroyd}', '{project}') = 'project:DeTroyd Smart', pg_temp.g('{detroyd}', '{project}'));
select pg_temp.t('и только его задачи', pg_temp.g('{съемк}', '{task}') = 'task:Съёмка ролика', pg_temp.g('{съемк}', '{task}'));
select pg_temp.t('без права на финансы денег в поиске нет', pg_temp.g('{декабрь}') = '', pg_temp.g('{декабрь}'));
select pg_temp.t('ни в одном виде нет чужого проекта', (select count(*) from public.global_search('{detroyd}') where p = '7e100000-0000-0000-0000-000000000002' or pn = 'DeTroyd System') = 0);
select pg_temp.t('владельца сотрудник не находит ни по имени, ни по Telegram', pg_temp.g('{нур}', '{person}') = '' and pg_temp.g('{boss_tg}') = '' and pg_temp.g('{boss7}') = '', pg_temp.g('{нур}', '{person}'));
select pg_temp.t('логин и Telegram коллег без права «Команда» не ищутся и не отдаются', pg_temp.g('{mir5}') = '' and (select x ->> 'tg' is null from public.global_search('{мираншах}', '{person}')), pg_temp.g('{mir5}'));
select pg_temp.t('договоры без своего права не находятся', pg_temp.g('{весны}') = '', pg_temp.g('{весны}'));
select pg_temp.t('расписание видно тому, кому его право ещё не настраивали; название закрытого проекта не раскрыто', pg_temp.g('{чиланзар}') = 'booking:Студия на Чиланзаре' and (select p is null and pn is null from public.global_search('{чиланзар}')), pg_temp.g('{чиланзар}'));
select pg_temp.who('7e000000-0000-0000-0000-000000000004');
select pg_temp.t('только «Финансы»: деньги есть, этапов, досок, договоров, контактов и расписания нет', pg_temp.g('{декабрь}') = 'finop:Ролик за декабрь' and pg_temp.g('{весны}') = '' and pg_temp.g('{смыслов}') = '' and pg_temp.g('{директор}') = '' and pg_temp.g('{чиланзар}') = '', pg_temp.g('{декабрь}') || ' / ' || pg_temp.g('{весны}') || ' / ' || pg_temp.g('{смыслов}') || ' / ' || pg_temp.g('{чиланзар}'));
select pg_temp.who('7f000000-0000-0000-0000-000000000001');
select pg_temp.t('другое агентство видит только своё', pg_temp.g('{съемк}', '{task}') = 'task:Съёмка чужая' and pg_temp.g('{detroyd}') = '' and pg_temp.g('{ролик}') = '', pg_temp.g('{detroyd}'));
select pg_temp.who('7e000000-0000-0000-0000-000000000002');
select pg_temp.t('клиенту поиск по базе ничего не отдаёт', pg_temp.g('{detroyd}') = '' and pg_temp.g('{съемк}') = '');
reset role; set local role anon; select pg_temp.who('');
select pg_temp.t('аноним — отказ', pg_temp.err('select * from public.global_search(''{a}'')') like '%permission denied%');
reset role;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _t order by n;
select (select count(*) from _t where ok) || ' ok · ' || (select count(*) from _t where not ok) || ' fail';
rollback;
