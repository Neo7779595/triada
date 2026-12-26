-- Откат 20261226100000_ads_import. Прежний ключ не вмещает два вида результата за день,
-- поэтому при таких строках откат остановится с ошибкой и ничего не потеряет.
begin;
drop function if exists public.ads_import_save(uuid, jsonb, jsonb, jsonb);
alter table public.ad_imports drop column if exists spend_file, drop column if exists spend_cabinet, drop column if exists reach_period;
alter table public.ad_accounts drop column if exists kind_map;
alter table public.ad_facts_daily drop constraint if exists ad_facts_daily_pkey;
alter table public.ad_facts_daily add constraint ad_facts_daily_pkey primary key (account_id, level, entity_key, date);
alter table public.ad_facts_daily alter column result_type drop not null;
alter table public.ad_facts_daily alter column result_type drop default;
commit;
