-- Оплата в долларах рядом с оплатой в сумах (миграция 20261219100000_billing_usd).
-- Сумы — ровно как раньше; доллары — цена из price_usd, «хвост» в центах; сумму кода оплаты считает база.
-- Цены на бумаге: CORE — 249 000 сум, квартал 498 000; $20, квартал $40. PRO — 299 000 сум, в долларах не продаётся.
-- Файл назван test_tariffs_*, чтобы идти после test_presentations (_results и refused() — оттуда).
create or replace function public.tbu(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tbu(text, boolean, text) to authenticated, anon;
truncate public._results;

insert into agencies (id, name, plan) values ('a1000000-0000-0000-0000-0000000000e7', 'DeTroyd Smart', 'dtr_core');
insert into agencies (id, name, plan) values ('a1000000-0000-0000-0000-0000000000e9', 'DTR SYSTEM', 'dtr_core');
insert into profiles (id, agency_id, role, permissions, is_director, full_name) values
  ('00000000-0000-0000-0000-00000000e7f1', 'a1000000-0000-0000-0000-0000000000e7', 'agency_owner', '{}', false, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000e7f2', 'a1000000-0000-0000-0000-0000000000e7', 'member', '{}', false, 'Мираншах');
insert into tariffs (key, name, price, quarterly_price, sort, limits) values
  ('dtr_core', 'DTR CORE', 249000, 498000, 4, '{"projects":10}'),
  ('dtr_pro',  'DTR PRO',  299000, 598000, 5, '{"projects":15}')
  on conflict (key) do nothing;
update tariffs set price_usd = 20, quarterly_price_usd = 40 where key = 'dtr_core';

create or replace function pg_temp.as_(uid text) returns void language sql as $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;

-- формула суммы
select tbu('месяц в сумах — 249 000, квартал — 498 000 (плати за 2 — получи 3)',
  billing_price('dtr_core', 1, 'UZS') = 249000 and billing_price('dtr_core', 3, 'UZS') = 498000,
  billing_price('dtr_core', 1, 'UZS') || ' / ' || billing_price('dtr_core', 3, 'UZS'));
select tbu('месяц в долларах — $20, квартал — $40',
  billing_price('dtr_core', 1, 'USD') = 20 and billing_price('dtr_core', 3, 'USD') = 40,
  billing_price('dtr_core', 1, 'USD') || ' / ' || billing_price('dtr_core', 3, 'USD'));
select tbu('тариф без цены в долларах в долларах не продаётся (null)', billing_price('dtr_pro', 1, 'USD') is null);

-- уникальная сумма
select tbu('сумы — «хвост» 1–999 сум, как раньше', (select amount - 249000 between 1 and 999 and amount = 249000 + tail from next_pay_amount_ccy(249000, 'UZS')));
select tbu('доллары — «хвост» 1–99 центов: $20.01…$20.99',
  (select amount between 20.01 and 20.99 and amount = 20 + tail / 100.0 and scale(amount) <= 2 from next_pay_amount_ccy(20, 'USD')));
insert into orders (tg_chat_id, tariff_key, base_amount, amount, tail, currency, status, expires_at)
  select 1, 'dtr_core', 20, 20 + t / 100.0, t, 'USD', 'pending', now() + interval '1 hour' from generate_series(1, 99) t where t <> 42;
select tbu('занятые суммы не выдаются: из 99 вариантов свободен только $20.42 — его и дают',
  (select amount = 20.42 and tail = 42 from next_pay_amount_ccy(20, 'USD')));
select tbu('сумы и доллары не мешают друг другу: занятые $20.xx не трогают сумы',
  (select amount between 249001 and 249999 from next_pay_amount_ccy(249000, 'UZS')));
delete from orders;

-- код оплаты из кабинета: сумму считает база
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f1');
insert into pay_intents (code, agency_id, kind, target_tariff_key, amount_expected, months)
  values ('b5uzs00001', 'a1000000-0000-0000-0000-0000000000e7', 'renew', 'dtr_core', 1, 1);
select tbu('владелец прислал сумму 1 сум — в коде 249 000: сумму считает база',
  (select amount_expected = 249000 and currency = 'UZS' from pay_intents where code = 'b5uzs00001'),
  (select amount_expected || ' ' || currency from pay_intents where code = 'b5uzs00001'));
insert into pay_intents (code, agency_id, kind, target_tariff_key, amount_expected, months, currency)
  values ('b5usd00003', 'a1000000-0000-0000-0000-0000000000e7', 'renew', 'dtr_core', 1, 3, 'USD');
select tbu('квартал в долларах — $40',
  (select amount_expected = 40 and currency = 'USD' and months = 3 from pay_intents where code = 'b5usd00003'),
  (select amount_expected || ' ' || currency || ' ' || months from pay_intents where code = 'b5usd00003'));
insert into pay_intents (code, agency_id, kind, target_tariff_key, months) values ('b5mon00012', 'a1000000-0000-0000-0000-0000000000e7', 'renew', 'dtr_core', 12);
select tbu('кабинет продаёт месяц или квартал: 12 месяцев превращаются в 1 месяц, 249 000',
  (select months = 1 and amount_expected = 249000 from pay_intents where code = 'b5mon00012'));
select tbu('переход на PRO в долларах — отказ: у PRO нет цены в долларах',
  pg_temp.err($q$insert into pay_intents (code, agency_id, kind, target_tariff_key, currency) values ('b5usd00099', 'a1000000-0000-0000-0000-0000000000e7', 'upgrade', 'dtr_pro', 'USD')$q$) like '%BILLING_NO_PRICE%');
select tbu('валюта не из списка — отказ',
  pg_temp.err($q$insert into pay_intents (code, agency_id, kind, target_tariff_key, currency) values ('b5eur00001', 'a1000000-0000-0000-0000-0000000000e7', 'renew', 'dtr_core', 'EUR')$q$) <> '');
update pay_intents set amount_expected = 1, currency = 'USD', months = 3, target_tariff_key = 'dtr_pro' where code = 'b5uzs00001';
select tbu('владелец переписывает созданный код (сумма 1, валюта, тариф) — изменений нет',
  (select amount_expected = 249000 and currency = 'UZS' and months = 1 and target_tariff_key = 'dtr_core' from pay_intents where code = 'b5uzs00001'));
update pay_intents set status = 'cancelled' where code = 'b5uzs00001';
select tbu('владелец отменяет код — отменён',
  (select status = 'cancelled' from pay_intents where code = 'b5uzs00001'));
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f2');
select tbu('сотрудник без права на оплату код не создаёт',
  pg_temp.err($q$insert into pay_intents (code, agency_id, kind, target_tariff_key) values ('b5mem00001', 'a1000000-0000-0000-0000-0000000000e7', 'renew', 'dtr_core')$q$) <> '');
select tbu('сотрудник без права на оплату страну не меняет',
  pg_temp.err($q$select billing_set_country('KZ')$q$) like '%BILLING_FORBIDDEN%');

-- страна оплаты
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f1');
select tbu('владелец выбирает Казахстан — валюта агентства USD', billing_set_country('kz') = 'USD');
reset role;
select tbu('у агентства теперь KZ / USD', (select billing_country = 'KZ' and billing_currency = 'USD' from agencies where id = 'a1000000-0000-0000-0000-0000000000e7'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f1');
select tbu('страна не из списка — отказ', pg_temp.err($q$select billing_set_country('RU')$q$) like '%BILLING_COUNTRY%');
select tbu('варианты тарифа своего агентства — с ценой $20 и валютой USD',
  (select price_usd = 20 and quarterly_price_usd = 40 and billing_country = 'KZ' and billing_currency = 'USD' from billing_options('a1000000-0000-0000-0000-0000000000e7') where key = 'dtr_core'));
select tbu('варианты тарифа чужого агентства — отказ',
  pg_temp.err($q$select * from billing_options('a1000000-0000-0000-0000-0000000000e9')$q$) like '%BILLING_FORBIDDEN%');
select tbu('владелец возвращает Узбекистан — снова сумы', billing_set_country('UZ') = 'UZS');
reset role;
select tbu('страна и валюта всегда в паре: KZ с сумами база не примет',
  pg_temp.err($q$update agencies set billing_country = 'KZ', billing_currency = 'UZS' where id = 'a1000000-0000-0000-0000-0000000000e9'$q$) like '%agencies_billing_country_ok%');

-- служба (бот) пишет код как раньше: свою сумму
insert into pay_intents (code, agency_id, kind, target_tariff_key, amount_expected, months, status)
  values ('b5bot00001', 'a1000000-0000-0000-0000-0000000000e9', 'renew', 'dtr_core', 498000, 3, 'claimed');
select tbu('служба (бот) пишет свою сумму и статус, как раньше',
  (select amount_expected = 498000 and status = 'claimed' and currency = 'UZS' from pay_intents where code = 'b5bot00001'));

-- курсы для подсказки «≈ в вашей валюте»
insert into fin_fx_rates (day, ccy, rate) values ('2026-12-19', 'USD', 12000), ('2026-12-19', 'KZT', 24), ('2026-12-19', 'KGS', 137.5), ('2026-12-19', 'TJS', 1200)
  on conflict (day, ccy) do update set rate = excluded.rate;
set role anon;
select tbu('курсы видны и до входа: $1 = 12 000 сум = 500 ₸ = 87,2727 сом = 10 смн',
  (select (j->>'UZS')::numeric = 12000 and (j->>'KZT')::numeric = 500 and (j->>'KGS')::numeric = 87.2727 and (j->>'TJS')::numeric = 10 from (select billing_fx() j) x),
  (select billing_fx()::text));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
