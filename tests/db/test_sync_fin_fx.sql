-- Курс ЦБ для переключателя СУМ / $ (миграция 20261213040000_fin_fx).
-- Справочник курсов читает любой вошедший, пишет только база; аноним — ничего; служебные запросы не видны
-- никому; запускать запрос, разбор и историю вошедший не может. pg_net здесь подставной: http_get пишет
-- адрес в журнал, ответ подкладывает тест.
--
-- Посчитано на бумаге.
--   Ответ ЦБ [{"Ccy":"USD","Nominal":"1","Rate":"12850.37","Date":"12.12.2026"}] → 2026-12-12, 12850.37.
--   Иена: Nominal 10, Rate 780.5 → 78.05 за единицу. «Rate» с запятой «12850,5» → 12850.5. Дата в виде
--   2026-12-01 — тоже понимается. Не JSON, HTML, объект вместо массива, чужая валюта, нулевой курс,
--   кривая дата — 0 строк.
--   Запрос на 2026-11-30 → адрес https://cbu.uz/ru/arkhiv-kursov-valyut/json/USD/2026-11-30/.
--   Ответ 200 с курсом 11974.02 на 30.11.2026 → разобрано 1, в справочнике 2026-11-30 = 11974.02, запрос убран.
--   Ответ 500 → 0 записей, запрос убран. Повторный ответ на тот же день с 11980 → курс обновлён на 11980.
--   История за 3 месяца от 2026-12-13 → 30.11, 31.10, 30.09 + сегодня 13.12 и завтра 14.12 = 5 запросов.
--   Запрос без ответа старше двух суток — убирается.
--   Окно дат: ответ на 30.11.2026 с датой 01.01.2020 — 0 строк, с 28.11.2026 — принят; две даты 28.11 и 30.11 —
--   одна строка 30.11 = 11974.02; «переполненный» курс (9e131000 / 1e-16000) и доллар по 0.0001 — 0 строк.
--   Битый ответ (переполнение) на 27.11 рядом с нормальным на 28.11 (11950) → записан 1 курс, оба запроса убраны.
--   Дозапрос за 3 месяца от 13.12.2026, когда есть только ноябрь: 31.10 и 30.09 — 2 запроса; повторно — 0
--   (запросы уже ждут ответа).
--   Установка на подставных cron и net при пустом справочнике: 2 задачи (fin-fx-cbu-daily, fin-fx-cbu-apply)
--   и история 24 + 2 = 26 запросов; повторная установка — 0 запросов, задач по-прежнему 2.
create or replace function public.t_fx(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fx(text, boolean, text) to authenticated, anon;
create or replace function public.t_denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_denied(text) to authenticated, anon;
create or replace function public.t_violates(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when check_violation then return true; when others then return false; end $$;
truncate public._results;

insert into agencies values ('fa000000-0000-0000-0000-0000000000a1', 'F1');
insert into profiles (id, agency_id, role, full_name, permissions) values
  ('00000000-0000-0000-0000-00000000faa1', 'fa000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}'),
  ('00000000-0000-0000-0000-00000000faa2', 'fa000000-0000-0000-0000-0000000000a1', 'client', 'Клиент', '{}');

-- ─── разбор ответа ЦБ ───
select t_fx('ответ ЦБ по доллару: 12.12.2026 → 12850.37',
  (select string_agg(day::text || '=' || rate::text, ',') from public.fin_fx_parse(
    '[{"id":69,"Code":"840","Ccy":"USD","CcyNm_RU":"Доллар США","Nominal":"1","Rate":"12850.37","Diff":"-3.2","Date":"12.12.2026"},{"Ccy":"EUR","Nominal":"1","Rate":"13900","Date":"12.12.2026"}]', 'USD'))
  = '2026-12-12=12850.3700',
  (select string_agg(day::text || '=' || rate::text, ',') from public.fin_fx_parse('[{"Ccy":"USD","Nominal":"1","Rate":"12850.37","Date":"12.12.2026"}]', 'USD')));
select t_fx('курс за одну единицу: иена Nominal 10, Rate 780.5 → 78.05; запятая в курсе и дата ГГГГ-ММ-ДД понимаются',
  (select rate from public.fin_fx_parse('[{"Ccy":"JPY","Nominal":"10","Rate":"780.5","Date":"12.12.2026"}]', 'JPY')) = 78.05
  and (select day::text || '=' || rate::text from public.fin_fx_parse('[{"Ccy":"USD","Nominal":"1","Rate":"12850,5","Date":"2026-12-01"}]', 'USD')) = '2026-12-01=12850.5000');
select t_fx('мусор вместо ответа — 0 строк, без ошибки: не JSON, HTML, объект, пустой массив, чужая валюта, нулевой курс, кривая дата',
  (select count(*) from public.fin_fx_parse('not json', 'USD')) = 0
  and (select count(*) from public.fin_fx_parse('<html>502</html>', 'USD')) = 0
  and (select count(*) from public.fin_fx_parse('{"Ccy":"USD","Rate":"1","Date":"12.12.2026"}', 'USD')) = 0
  and (select count(*) from public.fin_fx_parse('[]', 'USD')) = 0
  and (select count(*) from public.fin_fx_parse('[{"Ccy":"EUR","Rate":"13900","Date":"12.12.2026"}]', 'USD')) = 0
  and (select count(*) from public.fin_fx_parse('[{"Ccy":"USD","Rate":"0","Date":"12.12.2026"}]', 'USD')) = 0
  and (select count(*) from public.fin_fx_parse('[{"Ccy":"USD","Rate":"12850","Date":"31.02.2026"}]', 'USD')) = 0
  and (select count(*) from public.fin_fx_parse('[{"Ccy":"USD","Rate":"abc","Date":"12.12.2026"}]', 'USD')) = 0);

-- ─── подставной pg_net ───
create schema if not exists net;
create table if not exists net._req_log (id bigserial primary key, url text, timeout_ms integer);
create table if not exists net._http_response (id bigint, status_code integer, content_type text, headers jsonb, content text,
  timed_out boolean, error_msg text, created timestamptz default now());
create or replace function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
returns bigint language sql as $$ insert into net._req_log (url, timeout_ms) values (url, timeout_milliseconds) returning id $$;
truncate net._req_log; truncate public.fin_fx_requests;

-- функция и проверка — разными операторами: в одном операторе её записи ещё не видны
select set_config('t.n', public.fin_fx_fetch('2026-11-30')::text, false);
select t_fx('запрос курса на 30.11 идёт на открытый JSON ЦБ по нужному адресу и ждёт ответа',
  current_setting('t.n')::bigint > 0
  and (select url from net._req_log order by id desc limit 1) = 'https://cbu.uz/ru/arkhiv-kursov-valyut/json/USD/2026-11-30/'
  and (select count(*) from public.fin_fx_requests where day = '2026-11-30') = 1,
  (select url from net._req_log order by id desc limit 1));
insert into net._http_response (id, status_code, content)
  select id, 200, '[{"Ccy":"USD","Nominal":"1","Rate":"11974.02","Date":"30.11.2026"}]' from public.fin_fx_requests where day = '2026-11-30';
select set_config('t.n', public.fin_fx_apply()::text, false);
select t_fx('пришёл ответ 200 — разобран 1 курс: 30.11 = 11974.02, запрос убран',
  current_setting('t.n') = '1'
  and (select rate from public.fin_fx_rates where day = '2026-11-30' and ccy = 'USD') = 11974.02
  and not exists (select 1 from public.fin_fx_requests));
select public.fin_fx_fetch('2026-11-29');
insert into net._http_response (id, status_code, content) select id, 500, 'Internal error' from public.fin_fx_requests;
select set_config('t.n', public.fin_fx_apply()::text, false);
select t_fx('ответ с ошибкой — курс не записан, запрос убран', current_setting('t.n') = '0'
  and not exists (select 1 from public.fin_fx_rates where day = '2026-11-29') and not exists (select 1 from public.fin_fx_requests));
select public.fin_fx_fetch('2026-11-30');
insert into net._http_response (id, status_code, content)
  select id, 200, '[{"Ccy":"USD","Nominal":"1","Rate":"11980","Date":"30.11.2026"}]' from public.fin_fx_requests;
select set_config('t.n', public.fin_fx_apply()::text, false);
select t_fx('повторный курс на тот же день обновляет, а не дублирует: 30.11 = 11980, одна строка',
  current_setting('t.n') = '1' and (select string_agg(rate::text, ',') from public.fin_fx_rates where day = '2026-11-30') = '11980.0000',
  (select string_agg(rate::text, ',') from public.fin_fx_rates where day = '2026-11-30'));
truncate net._req_log;
select set_config('t.n', public.fin_fx_backfill(3, '2026-12-13')::text, false);
select t_fx('история за 3 месяца от 13.12.2026: 30.11, 31.10, 30.09, сегодня 13.12 и завтра 14.12 — 5 запросов',
  current_setting('t.n') = '5'
  and (select string_agg(right(url, 11), ',' order by id) from net._req_log) = '2026-11-30/,2026-10-31/,2026-09-30/,2026-12-13/,2026-12-14/',
  (select string_agg(right(url, 11), ',' order by id) from net._req_log));
update public.fin_fx_requests set created_at = now() - interval '3 days';
select set_config('t.n', public.fin_fx_apply()::text, false);
select t_fx('запросы без ответа старше двух суток убираются', current_setting('t.n') = '0' and not exists (select 1 from public.fin_fx_requests));
select t_fx('окно дат вокруг запрошенного дня: 01.01.2020 на запрос 30.11 — нет, 28.11 — да; из двух дат — одна, самая поздняя',
  (select count(*) from public.fin_fx_parse('[{"Ccy":"USD","Nominal":"1","Rate":"11974.02","Date":"01.01.2020"}]', 'USD', '2026-11-30')) = 0
  and (select day::text from public.fin_fx_parse('[{"Ccy":"USD","Nominal":"1","Rate":"11974.02","Date":"28.11.2026"}]', 'USD', '2026-11-30')) = '2026-11-28'
  and (select string_agg(day::text || '=' || rate::text, ',') from public.fin_fx_parse(
        '[{"Ccy":"USD","Nominal":"1","Rate":"11900","Date":"28.11.2026"},{"Ccy":"USD","Nominal":"1","Rate":"11974.02","Date":"30.11.2026"}]', 'USD', '2026-11-30'))
      = '2026-11-30=11974.0200');
select t_fx('«переполненный» курс и доллар по 0.0001 — 0 строк, без ошибки',
  (select count(*) from public.fin_fx_parse('[{"Ccy":"USD","Rate":"9e131000","Nominal":"1e-16000","Date":"01.11.2026"}]', 'USD')) = 0
  and (select count(*) from public.fin_fx_parse('[{"Ccy":"USD","Rate":"0.0001","Nominal":"1","Date":"01.11.2026"}]', 'USD')) = 0);
select public.fin_fx_fetch('2026-11-27'); select public.fin_fx_fetch('2026-11-28');
insert into net._http_response (id, status_code, content)
  select id, 200, case when day = '2026-11-27' then '[{"Ccy":"USD","Rate":"9e131000","Nominal":"1e-16000","Date":"27.11.2026"}]'
                       else '[{"Ccy":"USD","Nominal":"1","Rate":"11950","Date":"28.11.2026"}]' end from public.fin_fx_requests;
select set_config('t.n', public.fin_fx_apply()::text, false);
select t_fx('битый ответ не мешает остальным: записан 1 курс (28.11 = 11950), оба запроса убраны',
  current_setting('t.n') = '1' and (select rate from public.fin_fx_rates where day = '2026-11-28') = 11950
  and not exists (select 1 from public.fin_fx_requests), current_setting('t.n'));
truncate net._req_log;
select set_config('t.n', public.fin_fx_refill(3, '2026-12-13')::text, false);
select t_fx('дозапрос пропущенных месяцев: есть только ноябрь — запрошены 31.10 и 30.09',
  current_setting('t.n') = '2' and (select string_agg(right(url, 11), ',' order by id) from net._req_log) = '2026-10-31/,2026-09-30/',
  (select string_agg(right(url, 11), ',' order by id) from net._req_log));
select t_fx('повторный дозапрос, пока ответы не пришли, — 0 новых', public.fin_fx_refill(3, '2026-12-13') = 0);
delete from public.fin_fx_requests; truncate net._req_log;
select t_fx('неверный код валюты — отказ, к ЦБ ничего не ушло',
  t_violates($q$select public.fin_fx_fetch('2026-12-01', 'usd/../x')$q$) and t_violates($q$select public.fin_fx_fetch(null)$q$)
  and t_violates($q$select public.fin_fx_fetch('infinity')$q$) and (select count(*) from net._req_log) = 0);

-- ─── права ───
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000faa1', false);
select t_fx('владелец видит справочник курсов, но не пишет, не правит и не удаляет',
  (select count(*) from public.fin_fx_rates) = 2
  and t_denied($q$insert into public.fin_fx_rates (day, ccy, rate) values ('2026-12-01', 'USD', 1)$q$)
  and t_denied($q$update public.fin_fx_rates set rate = 1$q$)
  and t_denied($q$delete from public.fin_fx_rates$q$));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000faa2', false);
select t_fx('клиент тоже видит справочник (это общий курс ЦБ), но служебные запросы к ЦБ не видит никто',
  (select count(*) from public.fin_fx_rates) = 2 and t_denied($q$select count(*) from public.fin_fx_requests$q$));
select t_fx('вошедший не запускает запрос к ЦБ, разбор и историю',
  t_denied($q$select public.fin_fx_fetch('2026-12-01')$q$) and t_denied($q$select public.fin_fx_daily()$q$)
  and t_denied($q$select public.fin_fx_backfill()$q$) and t_denied($q$select public.fin_fx_apply()$q$)
  and t_denied($q$select public.fin_fx_refill()$q$) and t_denied($q$select public.fin_fx_install()$q$));
reset role;
set role anon; select set_config('request.jwt.claim.sub', '', false);
select t_fx('аноним не читает курсы', t_denied($q$select count(*) from public.fin_fx_rates$q$));
reset role;

-- ─── установка: расписание и история ───
create schema if not exists cron;
create table if not exists cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
truncate public.fin_fx_rates; truncate public.fin_fx_requests; truncate net._req_log;
select set_config('t.n', public.fin_fx_install()::text, false);
select t_fx('установка: 2 задачи по расписанию и история 24 + 2 = 26 запросов',
  current_setting('t.n') = '26' and (select count(*) from net._req_log) = 26
  and (select string_agg(jobname || ' ' || schedule, ', ' order by jobname) from cron.job) = 'fin-fx-cbu-apply 25 * * * *, fin-fx-cbu-daily 10 4,16 * * *',
  current_setting('t.n') || ' · ' || (select string_agg(jobname || ' ' || schedule, ', ' order by jobname) from cron.job));
select set_config('t.n', public.fin_fx_install()::text, false);
select t_fx('повторная установка: истории заново нет (0), задач по-прежнему 2',
  current_setting('t.n') = '0' and (select count(*) from net._req_log) = 26 and (select count(*) from cron.job) = 2);

drop schema net cascade;
drop schema cron cascade;
truncate public.fin_fx_requests; truncate public.fin_fx_rates;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
