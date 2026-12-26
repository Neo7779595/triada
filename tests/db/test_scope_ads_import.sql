-- Загрузка рекламной выгрузки: одним действием, с заменой периода, сверкой и правами. Данные откатываются.
begin;
create temp table _ai(n serial, name text, ok boolean, got text) on commit drop;
grant all on _ai to authenticated, anon; grant usage on sequence _ai_n_seq to authenticated, anon;
create function pg_temp.ai(name text, ok boolean, got text default null) returns void language sql as
  $$ insert into _ai(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.err(q text) returns text language plpgsql as
  $$ declare x text; begin execute q into x; return 'ok'; exception when others then return sqlerrm; end $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;
create function pg_temp.imp(acc text, rws text, m text default '{}') returns text language sql as $$
  select format($q$select ads_import_save(%L::uuid, %L::jsonb, %L::jsonb,
    '{"file":"a.csv","from":"2026-12-01","to":"2026-12-03","spend_file":600,"spend_cabinet":600,"reach_period":900}'::jsonb || %L::jsonb)$q$, coalesce(acc, '5e300000-0000-0000-0000-000000000001'),
    case when acc is null then '{"project_id":"5e100000-0000-0000-0000-000000000001","provider":"meta","name":"Meta","currency":"USD"}' end, rws, m) $$;

insert into agencies (id, name) values ('5e000000-0000-0000-0000-00000000000a', 'AI-A'), ('5f000000-0000-0000-0000-00000000000b', 'AI-B');
insert into profiles (id, agency_id, role, is_director, permissions) values
  ('5e000000-0000-0000-0000-000000000001', '5e000000-0000-0000-0000-00000000000a', 'agency_owner', false, '{}'),
  ('5e000000-0000-0000-0000-000000000002', '5e000000-0000-0000-0000-00000000000a', 'client', false, '{}'),
  ('5e000000-0000-0000-0000-000000000003', '5e000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":false}}'),
  ('5f000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-00000000000b', 'agency_owner', false, '{}');
insert into projects (id, agency_id, client_id, name) values
  ('5e100000-0000-0000-0000-000000000001', '5e000000-0000-0000-0000-00000000000a', '5e000000-0000-0000-0000-000000000002', 'DeTroyd Smart');
create temp table _r on commit drop as select
  '[{"entity_key":"А","entity_name":"А","date":"2026-12-01","spend":100,"impressions":10,"clicks":1,"results":5,"result_type":"lead"},
    {"entity_key":"А","entity_name":"А","date":"2026-12-01","spend":200,"impressions":10,"clicks":1,"results":7,"result_type":"msg"},
    {"entity_key":"Б","entity_name":"Б","date":"2026-12-03","spend":300,"impressions":10,"clicks":1}]'::text a,
  '[{"entity_key":"А","entity_name":"А","date":"2026-12-02","spend":600,"impressions":10,"clicks":1,"results":9,"result_type":"lead"}]'::text b;
grant select on _r to authenticated, anon;

set local role authenticated;
select pg_temp.who('5e000000-0000-0000-0000-000000000001');
select pg_temp.ai('первая загрузка проходит', pg_temp.err(pg_temp.imp(null, (select a from _r))) = 'ok');
select pg_temp.ai('она завела кабинет в своей валюте и записала три факта', (select currency from ad_accounts) = 'USD' and (select count(*) from ad_facts_daily) = 3);
create temp table _x on commit drop as select pg_temp.err(pg_temp.imp(null, (select a from _r))) e;
select pg_temp.ai('та же загрузка повторно (связь оборвалась): кабинет один, расход 600, а не 1200',
  _x.e = 'ok' and (select count(*) from ad_accounts) = 1 and (select sum(spend) from ad_facts_daily) = 600) from _x;
select pg_temp.ai('номер кабинета уже занят другой валютой — это не повтор, отказ', pg_temp.err($q$select ads_import_save('5e300000-0000-0000-0000-000000000001', '{"project_id":"5e100000-0000-0000-0000-000000000001","name":"М","currency":"UZS"}',
  '[{"entity_key":"А","date":"2026-12-01","spend":1}]', '{"from":"2026-12-01","to":"2026-12-01","spend_file":1,"spend_cabinet":1}')$q$) = 'ADS_DENIED');
select pg_temp.ai('в долларах разница 0,90 — это уже не округление', pg_temp.err(pg_temp.imp('5e300000-0000-0000-0000-000000000001', (select a from _r), '{"spend_cabinet":600.9}')) = 'ADS_CABINET');
select pg_temp.ai('кабинет без валюты не заводится', pg_temp.err($q$select ads_import_save('5e300000-0000-0000-0000-000000000009', '{"project_id":"5e100000-0000-0000-0000-000000000001","name":"М"}',
  '[{"entity_key":"А","date":"2026-12-01","spend":1}]', '{"from":"2026-12-01","to":"2026-12-01","spend_file":1,"spend_cabinet":1}')$q$) = 'ADS_CURRENCY');
select pg_temp.ai('заявки и переписки одной кампании за один день лежат отдельно: 5 и 7',
  (select string_agg(result_type || '=' || results::int, ',' order by result_type) from ad_facts_daily where entity_key = 'А' and account_id = (select min(id::text)::uuid from ad_accounts)) = 'lead=5,msg=7');
select pg_temp.ai('загрузка помнит сверку: расход файла, расход кабинета и охват за период',
  (select bool_and(spend_file = 600 and spend_cabinet = 600 and reach_period = 900 and rows_written = 3) from ad_imports));
reset role; delete from ad_accounts where project_id = '5e100000-0000-0000-0000-000000000001';
insert into ad_accounts (id, project_id, provider, name) values ('5e200000-0000-0000-0000-000000000001', '5e100000-0000-0000-0000-000000000001', 'meta', 'Meta');
insert into ad_facts_daily (account_id, entity_key, date, spend) values ('5e200000-0000-0000-0000-000000000001', 'Ноябрь', '2026-11-30', 50);
set local role authenticated;
select pg_temp.ai('загрузка в готовый кабинет проходит', pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', (select a from _r), '{"kind_map":{"ind:x":"lead"}}')) = 'ok');
select pg_temp.ai('вторая загрузка того же периода проходит', pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', (select b from _r))) = 'ok');
select pg_temp.ai('она заменила период: старые строки не остались и расход не удвоился', (select sum(spend) from ad_facts_daily where date >= '2026-12-01') = 600, (select sum(spend)::text from ad_facts_daily));
select pg_temp.ai('дни вне периода файла не тронуты', (select spend from ad_facts_daily where date = '2026-11-30') = 50);
select pg_temp.ai('ответ «что это за результат» запомнен и второй загрузкой не стёрт', (select kind_map->>'ind:x' from ad_accounts) = 'lead');
select pg_temp.ai('расход не сошёлся с кабинетом — не записано ничего',
  pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', (select a from _r), '{"spend_cabinet":700}')) = 'ADS_CABINET'
  and (select count(*) from ad_facts_daily) = 2);
select pg_temp.ai('сверка не заполнена — тоже отказ', pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', (select a from _r), '{"spend_cabinet":null}')) = 'ADS_CABINET');
select pg_temp.ai('сумма строк не равна заявленной — отказ', pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', (select b from _r), '{"spend_file":599,"spend_cabinet":599}')) = 'ADS_TOTAL');
select pg_temp.ai('строка вне периода — отказ', pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', (select a from _r), '{"to":"2026-12-02"}')) = 'ADS_PERIOD');
select pg_temp.ai('пустой список — отказ, а не стирание периода', pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', '[]')) = 'ADS_ROWS' and (select count(*) from ad_facts_daily) = 2);
select pg_temp.ai('два одинаковых ключа в файле — отказ', pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001',
  '[{"entity_key":"А","date":"2026-12-02","spend":300},{"entity_key":"А","date":"2026-12-02","spend":300}]')) = 'ADS_DUP');
select pg_temp.who('5e000000-0000-0000-0000-000000000003');
select pg_temp.ai('сотрудник с правом только смотреть загрузить не может и данных не стирает',
  pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', (select a from _r))) = 'ADS_DENIED' and (select count(*) from ad_facts_daily) = 2);
select pg_temp.who('5e000000-0000-0000-0000-000000000002');
select pg_temp.ai('клиент загрузить не может', pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', (select a from _r))) = 'ADS_DENIED'
  and pg_temp.err(pg_temp.imp(null, (select a from _r))) like '%row-level security%');
select pg_temp.who('5f000000-0000-0000-0000-000000000001');
select pg_temp.ai('владелец чужого агентства — тоже', pg_temp.err(pg_temp.imp('5e200000-0000-0000-0000-000000000001', (select a from _r))) = 'ADS_DENIED'
  and pg_temp.err(pg_temp.imp(null, (select a from _r))) like '%row-level security%');
reset role;
select pg_temp.ai('после всех отказов в базе ровно то, что было', (select count(*) || '/' || sum(spend)::int from ad_facts_daily) = '2/650', (select count(*) || '/' || sum(spend) from ad_facts_daily));
set local role anon; select pg_temp.who('');
select pg_temp.ai('аноним функцию вызвать не может', pg_temp.err(pg_temp.imp(null, (select a from _r))) like '%permission denied%');
reset role;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _ai order by n;
select (select count(*) from _ai where ok) || ' ok · ' || (select count(*) from _ai where not ok) || ' fail';
rollback;
