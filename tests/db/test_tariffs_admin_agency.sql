-- Кабинет администратора: продление оплаты, заморозка с причиной и страна оплаты агентства
-- (миграция 20261222090000_admin_agency_billing). Всё это делает только владелец платформы (superadmin);
-- владелец агентства, сотрудник и аноним — нет, ни функцией, ни прямой правкой строки. Каждое действие — в журнале.
-- Даты на бумаге (сегодня — по Ташкенту, T):
--   оплачено до T+10 → «+30 дней» → T+40 (считаем от даты оплаты, не от сегодня);
--   оплачено до T−5 (просрочено) → «+90 дней» → T+90 (от сегодня), заморозка снимается;
--   «до даты» T+20 → ровно T+20; 0 и 401 день, вчерашняя дата и дата через 801 день — отказ.
-- Файл назван test_tariffs_*, чтобы идти после test_presentations (_results — оттуда).
create or replace function public.tad(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tad(text, boolean, text) to authenticated, anon, service_role;
truncate public._results;

create or replace function pg_temp.as_(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.t0() returns date language sql as $$ select (now() at time zone 'Asia/Tashkent')::date $$;

insert into agencies (id, name, plan, status, paid_until) values
  ('a1000000-0000-0000-0000-0000000001a1', 'DeTroyd Smart', 'dtr_core', 'active', pg_temp.t0() + 10),
  ('a1000000-0000-0000-0000-0000000001a2', 'DTR SYSTEM', 'dtr_core', 'suspended', pg_temp.t0() - 5),
  ('a1000000-0000-0000-0000-0000000001a3', 'DeTroyd System', 'dtr_core', 'active', null);
insert into profiles (id, agency_id, role, permissions, is_director, full_name) values
  ('00000000-0000-0000-0000-0000000001a0', null, 'superadmin', '{}', false, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000001a1', 'a1000000-0000-0000-0000-0000000001a1', 'agency_owner', '{}', false, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000001a2', 'a1000000-0000-0000-0000-0000000001a1', 'member', '{"billing":{"view":true}}', false, 'Худойберди');

-- ── владелец агентства, сотрудник, аноним: ничего ──
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000001a1');
select tad('владелец агентства не продлевает себе оплату функцией',
  pg_temp.err($q$select admin_agency_extend('a1000000-0000-0000-0000-0000000001a1', 30)$q$) like '%not_allowed%');
select tad('владелец агентства не ставит себе paid_until прямой правкой',
  pg_temp.err($q$update agencies set paid_until = '2099-01-01' where id = 'a1000000-0000-0000-0000-0000000001a1'$q$) like '%agency_field_locked%');
select tad('владелец агентства не размораживает и не меняет страну функциями',
  pg_temp.err($q$select admin_agency_status('a1000000-0000-0000-0000-0000000001a1', 'active')$q$) like '%not_allowed%'
  and pg_temp.err($q$select admin_agency_country('a1000000-0000-0000-0000-0000000001a1', 'KZ')$q$) like '%not_allowed%');
select tad('владелец агентства не читает журнал и не пишет в него',
  (select count(*) = 0 from agency_billing_log)
  and pg_temp.err($q$insert into agency_billing_log (agency_id, kind) values ('a1000000-0000-0000-0000-0000000001a1', 'extend')$q$) <> '');
select pg_temp.as_('00000000-0000-0000-0000-0000000001a2');
select tad('сотрудник с правом «оплата» тоже не продлевает',
  pg_temp.err($q$select admin_agency_extend('a1000000-0000-0000-0000-0000000001a1', 30)$q$) like '%not_allowed%');
reset role;
set role anon;
select set_config('request.jwt.claims', '', false); select set_config('request.jwt.claim.sub', '', false);
select tad('аноним не вызывает функции администратора',
  pg_temp.err($q$select admin_agency_extend('a1000000-0000-0000-0000-0000000001a1', 30)$q$) <> '');
reset role;
select tad('после всех попыток оплата и статус не изменились',
  (select paid_until = pg_temp.t0() + 10 and status = 'active' from agencies where id = 'a1000000-0000-0000-0000-0000000001a1')
  and (select count(*) = 0 from agency_billing_log));

-- ── владелец платформы ──
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000001a0');
select tad('«+30 дней» от T+10 — T+40: считается от даты оплаты',
  admin_agency_extend('a1000000-0000-0000-0000-0000000001a1', 30, null, 'Оплатил наличными', 249000, 'UZS') = pg_temp.t0() + 40);
select tad('просроченный на 5 дней «+90 дней» — T+90 от сегодня',
  admin_agency_extend('a1000000-0000-0000-0000-0000000001a2', 90) = pg_temp.t0() + 90);
select tad('«до даты» T+20 без прежней оплаты — ровно T+20',
  admin_agency_extend('a1000000-0000-0000-0000-0000000001a3', null, pg_temp.t0() + 20, 'Подарок') = pg_temp.t0() + 20);
select tad('0 и 401 день, вчерашняя дата, дата через 801 день, дни и дата сразу — отказ',
  pg_temp.err($q$select admin_agency_extend('a1000000-0000-0000-0000-0000000001a1', 0)$q$) like '%days_out_of_range%'
  and pg_temp.err($q$select admin_agency_extend('a1000000-0000-0000-0000-0000000001a1', 401)$q$) like '%days_out_of_range%'
  and pg_temp.err(format('select admin_agency_extend(%L, null, %L)', 'a1000000-0000-0000-0000-0000000001a1', pg_temp.t0() - 1)) like '%until_out_of_range%'
  and pg_temp.err(format('select admin_agency_extend(%L, null, %L)', 'a1000000-0000-0000-0000-0000000001a1', pg_temp.t0() + 801)) like '%until_out_of_range%'
  and pg_temp.err(format('select admin_agency_extend(%L, 30, %L)', 'a1000000-0000-0000-0000-0000000001a1', pg_temp.t0() + 5)) like '%days_or_until%');
select tad('валюта суммы — валюта агентства: браузер прислал EUR, записано UZS; NaN и 10¹² — отказ',
  admin_agency_extend('a1000000-0000-0000-0000-0000000001a3', 1, null, null, 5, 'EUR') = pg_temp.t0() + 21
  and pg_temp.err($q$select admin_agency_extend('a1000000-0000-0000-0000-0000000001a1', 1, null, null, 'NaN'::numeric)$q$) like '%agency_billing_log_money_ok%'
  and pg_temp.err($q$select admin_agency_extend('a1000000-0000-0000-0000-0000000001a1', 1, null, null, 1e12)$q$) like '%agency_billing_log_money_ok%');
select tad('«до даты» не раньше уже оплаченной: T+40 → T+30 — отказ, T+40 — отказ',
  pg_temp.err(format('select admin_agency_extend(%L, null, %L)', 'a1000000-0000-0000-0000-0000000001a1', pg_temp.t0() + 30)) like '%until_before_paid%'
  and pg_temp.err(format('select admin_agency_extend(%L, null, %L)', 'a1000000-0000-0000-0000-0000000001a1', pg_temp.t0() + 40)) like '%until_before_paid%');
select tad('заморозка с причиной; повторная заморозка — тот же ответ',
  admin_agency_status('a1000000-0000-0000-0000-0000000001a1', 'suspended', 'Не оплатил вовремя') = 'suspended'
  and admin_agency_status('a1000000-0000-0000-0000-0000000001a1', 'suspended', 'ещё раз') = 'suspended');
select tad('статус «trial» или произвольный — отказ',
  pg_temp.err($q$select admin_agency_status('a1000000-0000-0000-0000-0000000001a1', 'deleted')$q$) like '%bad_status%');
select tad('страна KZ принята; неизвестная страна — отказ',
  admin_agency_country('a1000000-0000-0000-0000-0000000001a1', 'KZ') = 'KZ'
  and pg_temp.err($q$select admin_agency_country('a1000000-0000-0000-0000-0000000001a1', 'RU')$q$) like '%bad_country%');
select tad('журнал: 4 продления, разморозка при продлении, 1 заморозка, 1 смена страны — 7 записей; у первой сумма 249 000 UZS и прежняя дата T+10',
  (select count(*) = 7 from agency_billing_log)
  and (select count(*) = 4 from agency_billing_log where kind = 'extend')
  and (select count(*) = 1 from agency_billing_log where kind = 'unfreeze' and agency_id = 'a1000000-0000-0000-0000-0000000001a2')
  and (select currency = 'UZS' and amount = 5 from agency_billing_log where agency_id = 'a1000000-0000-0000-0000-0000000001a3' and amount is not null)
  and (select amount = 249000 and currency = 'UZS' and old_until = pg_temp.t0() + 10 and new_until = pg_temp.t0() + 40 and reason = 'Оплатил наличными'
       from agency_billing_log where agency_id = 'a1000000-0000-0000-0000-0000000001a1' and kind = 'extend'),
  (select count(*)::text from agency_billing_log));
select tad('журнал записан от имени того, кто действовал',
  (select bool_and(by_user = '00000000-0000-0000-0000-0000000001a0') from agency_billing_log));
reset role;
select set_config('request.jwt.claims', '', false);
-- что записалось в строки агентств (проверяем от имени базы — строки на месте, а не только ответы функций)
select tad('после продления просроченное агентство разморожено, оплачено до T+90',
  (select status = 'active' and paid_until = pg_temp.t0() + 90 from agencies where id = 'a1000000-0000-0000-0000-0000000001a2'));
select tad('замороженное агентство — suspended, страна KZ и валюта USD; повторная заморозка в журнал не попала',
  (select status = 'suspended' and billing_country = 'KZ' and billing_currency = 'USD' from agencies where id = 'a1000000-0000-0000-0000-0000000001a1')
  and (select count(*) = 1 from agency_billing_log where kind = 'freeze'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
