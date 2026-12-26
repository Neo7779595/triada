-- Реклама: загрузка выгрузки одним действием и результаты по видам.
--
-- 1. result_type входит в ключ факта: заявки, переписки и покупки одной кампании за день лежат
--    отдельно и никогда не складываются. Пустая строка — «результатов не было».
-- 2. ads_import_save() заменяет данные периода целиком и одной транзакцией. Раньше браузер писал
--    пачками: сбой посередине оставлял полмесяца, а повторная загрузка не убирала строки, которых
--    в новом файле уже нет, — расход завышался.
-- 3. Загрузка помнит, с каким расходом из рекламного кабинета её сверили, и охват за период
--    (по дням охват складывать нельзя: это одни и те же люди).
-- Таблицы рекламы пусты, вкладка «Реклама» скрыта.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

update public.ad_facts_daily set result_type = '' where result_type is null;
alter table public.ad_facts_daily alter column result_type set default '';
alter table public.ad_facts_daily alter column result_type set not null;
do $$ begin
  if not exists (select 1 from information_schema.key_column_usage where table_schema = 'public'
      and table_name = 'ad_facts_daily' and constraint_name = 'ad_facts_daily_pkey' and column_name = 'result_type') then
    alter table public.ad_facts_daily drop constraint if exists ad_facts_daily_pkey;
    alter table public.ad_facts_daily add constraint ad_facts_daily_pkey
      primary key (account_id, level, entity_key, date, result_type);
  end if;
end $$;

-- Ответы на вопросы «что это за результат» — чтобы не спрашивать в каждом месяце заново.
alter table public.ad_accounts add column if not exists kind_map jsonb not null default '{}'::jsonb;
alter table public.ad_imports add column if not exists spend_file numeric;
alter table public.ad_imports add column if not exists spend_cabinet numeric;
alter table public.ad_imports add column if not exists reach_period bigint;

-- security invoker: действуют те же права, что и при прямой записи.
create or replace function public.ads_import_save(p_account uuid, p_new jsonb, p_rows jsonb, p_meta jsonb)
returns uuid language plpgsql security invoker set search_path to 'public' as $$
declare acc uuid := p_account; cur text; prj uuid; d1 date := (p_meta->>'from')::date; d2 date := (p_meta->>'to')::date;
  want numeric := (p_meta->>'spend_file')::numeric; cab numeric := (p_meta->>'spend_cabinet')::numeric;
  got numeric; n int; dist int; lo date; hi date; tol numeric;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'ADS_ROWS'; end if;
  n := jsonb_array_length(p_rows);
  if n = 0 or n > 20000 then raise exception 'ADS_ROWS'; end if;
  if d1 is null or d2 is null or d2 < d1 or d2 - d1 > 1100 then raise exception 'ADS_PERIOD'; end if;

  select sum(r.spend), min(r.date), max(r.date), count(distinct (r.entity_key, r.date, coalesce(r.result_type, '')))
    into got, lo, hi, dist
    from jsonb_to_recordset(p_rows) as r(entity_key text, date date, spend numeric, result_type text);
  if got is null or lo is null or lo < d1 or hi > d2 then raise exception 'ADS_PERIOD'; end if;
  if dist <> n then raise exception 'ADS_DUP'; end if;
  if want is null or abs(got - want) > 0.01 then raise exception 'ADS_TOTAL'; end if;
  if acc is null then raise exception 'ADS_ACCOUNT'; end if;

  -- Номер нового кабинета даёт браузер: повтор после обрыва связи не заведёт второй кабинет
  -- и не задвоит расход. Чужой номер не подойдёт: его строку не покажут правила ниже.
  if p_new is not null and jsonb_typeof(p_new) = 'object' then
    if coalesce(p_new->>'currency', '') = '' then raise exception 'ADS_CURRENCY'; end if;
    insert into ad_accounts (id, project_id, provider, name, currency, created_by)
      values (acc, (p_new->>'project_id')::uuid, coalesce(p_new->>'provider', 'meta'), p_new->>'name', p_new->>'currency', auth.uid())
      on conflict (id) do nothing;
  end if;

  -- Кабинет заодно блокируем: две загрузки подряд не перемешаются. Нет права — нет строки.
  update ad_accounts set last_sync_at = now(), last_error = null,
      last_fact_at = greatest(coalesce(last_fact_at, d2), d2),
      kind_map = kind_map || coalesce(p_meta->'kind_map', '{}'::jsonb)
    where id = acc returning currency, project_id into cur, prj;
  if not found then raise exception 'ADS_DENIED'; end if;
  -- Номер уже занят кабинетом другого проекта — это не повтор той же загрузки.
  if p_new is not null and jsonb_typeof(p_new) = 'object'
     and (prj is distinct from (p_new->>'project_id')::uuid or cur is distinct from p_new->>'currency') then
    raise exception 'ADS_DENIED';
  end if;
  -- Копейки округления площадки прощаем, десятую долю процента — нет.
  tol := greatest(case when cur in ('UZS', 'RUB', 'KZT', 'KGS', 'сум') then 1 else 0.05 end, abs(want) * 0.001);
  if cab is null or abs(cab - want) > tol then raise exception 'ADS_CABINET'; end if;

  delete from ad_facts_daily where account_id = acc and date between d1 and d2;
  insert into ad_facts_daily (account_id, level, entity_key, entity_name, date, spend, impressions, clicks, reach, results, result_type, revenue, source)
    select acc, 'campaign', r.entity_key, r.entity_name, r.date, coalesce(r.spend, 0), coalesce(r.impressions, 0),
           coalesce(r.clicks, 0), r.reach, r.results, coalesce(r.result_type, ''), r.revenue, 'import'
    from jsonb_to_recordset(p_rows) as r(entity_key text, entity_name text, date date, spend numeric, impressions bigint,
         clicks bigint, reach bigint, results numeric, result_type text, revenue numeric);
  insert into ad_imports (account_id, file_name, rows_total, rows_written, date_from, date_to, mapping, created_by, spend_file, spend_cabinet, reach_period)
    values (acc, left(p_meta->>'file', 200), coalesce((p_meta->>'rows_total')::int, n), n, d1, d2, p_meta->'mapping', auth.uid(), want, cab,
            (p_meta->>'reach_period')::bigint);
  return acc;
end $$;
revoke all on function public.ads_import_save(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.ads_import_save(uuid, jsonb, jsonb, jsonb) to authenticated;

commit;

-- ─── Откат: supabase/rollback/20261226100000_ads_import.down.sql ───
