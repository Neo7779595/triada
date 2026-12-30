-- Глобальный поиск: находит по словам и условиям, и каждый видит только своё. Данные откатываются.
begin;
-- колонки боевой базы, которых нет в заглушке
alter table projects add column if not exists note text, add column if not exists tariff text, add column if not exists contacts jsonb;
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
  ('7f000000-0000-0000-0000-000000000001', '7f000000-0000-0000-0000-00000000000b', 'agency_owner', false, '{}', 'Нур-Ислам');
insert into projects (id, agency_id, client_id, name, category) values
  ('7e100000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-00000000000a', '7e000000-0000-0000-0000-000000000002', 'DeTroyd Smart', 'Обучение'),
  ('7e100000-0000-0000-0000-000000000002', '7e000000-0000-0000-0000-00000000000a', null, 'DeTroyd System', 'Реклама'),
  ('7f100000-0000-0000-0000-000000000001', '7f000000-0000-0000-0000-00000000000b', null, 'DTR SYSTEM', 'Обучение');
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
select pg_temp.t('число ответов ограничено', (select count(*) from public.global_search('{съемк}', '{task}', null, null, false, 1)) = 1);

select pg_temp.who('7e000000-0000-0000-0000-000000000003');
select pg_temp.t('сотрудник видит только свой проект', pg_temp.g('{detroyd}', '{project}') = 'project:DeTroyd Smart', pg_temp.g('{detroyd}', '{project}'));
select pg_temp.t('и только его задачи', pg_temp.g('{съемк}', '{task}') = 'task:Съёмка ролика', pg_temp.g('{съемк}', '{task}'));
select pg_temp.t('без права на финансы денег в поиске нет', pg_temp.g('{декабрь}') = '', pg_temp.g('{декабрь}'));
select pg_temp.t('ни в одном виде нет чужого проекта', (select count(*) from public.global_search('{detroyd}') where p = '7e100000-0000-0000-0000-000000000002' or pn = 'DeTroyd System') = 0);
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
