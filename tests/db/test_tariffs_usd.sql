-- Оплата в долларах рядом с оплатой в сумах (миграция 20261219100000_billing_usd).
-- Сумы — ровно как раньше; доллары — цена из price_usd, «хвост» в центах; сумму, валюту и срок кода оплаты
-- задаёт база, агентство — только тариф и «месяц или квартал». Кабинет здесь — как в бою: роль authenticated
-- и в request.jwt.claims; бот — роль service_role.
-- Цены на бумаге: CORE — 249 000 сум, квартал 498 000; $20, квартал $40. PRO — 299 000 сум, в долларах не продаётся.
-- Файл назван test_tariffs_*, чтобы идти после test_presentations (_results — оттуда).
create or replace function public.tbu(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tbu(text, boolean, text) to authenticated, anon, service_role;
truncate public._results;

insert into agencies (id, name, plan) values ('a1000000-0000-0000-0000-0000000000e7', 'DeTroyd Smart', 'dtr_core');
insert into agencies (id, name, plan) values ('a1000000-0000-0000-0000-0000000000e9', 'DTR SYSTEM', 'dtr_core');
insert into profiles (id, agency_id, role, permissions, is_director, full_name) values
  ('00000000-0000-0000-0000-00000000e7f1', 'a1000000-0000-0000-0000-0000000000e7', 'agency_owner', '{}', false, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000e7f2', 'a1000000-0000-0000-0000-0000000000e7', 'member', '{}', false, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000e7f3', 'a1000000-0000-0000-0000-0000000000e7', 'member', '{"billing":{"view":true}}', false, 'Худойберди');
insert into tariffs (key, name, price, quarterly_price, sort, limits) values
  ('dtr_core', 'DTR CORE', 249000, 498000, 4, '{"projects":10}'),
  ('dtr_pro',  'DTR PRO',  299000, 598000, 5, '{"projects":15}'),
  ('dtr_hidden', 'DTR HIDDEN', 1000, null, 120, '{"projects":20}')
  on conflict (key) do nothing;
update tariffs set price_usd = 20, quarterly_price_usd = 40 where key = 'dtr_core';

-- кабинет — как в бою: sub и роль authenticated в claims
create or replace function pg_temp.as_(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;

-- формула суммы
select tbu('месяц в сумах — 249 000, квартал — 498 000 (плати за 2 — получи 3)',
  billing_price('dtr_core', 1, 'UZS') = 249000 and billing_price('dtr_core', 3, 'UZS') = 498000,
  billing_price('dtr_core', 1, 'UZS') || ' / ' || billing_price('dtr_core', 3, 'UZS'));
select tbu('месяц в долларах — $20, квартал — $40',
  billing_price('dtr_core', 1, 'USD') = 20 and billing_price('dtr_core', 3, 'USD') = 40,
  billing_price('dtr_core', 1, 'USD') || ' / ' || billing_price('dtr_core', 3, 'USD'));
select tbu('тариф без цены в долларах за доллары не продаётся (null)', billing_price('dtr_pro', 1, 'USD') is null);

-- уникальная сумма
select tbu('сумы — «хвост» 1–999 сум, как раньше', (select amount - 249000 between 1 and 999 and amount = 249000 + tail from next_pay_amount_ccy(249000, 'UZS')));
select tbu('доллары — «хвост» 1–99 центов, ровно два знака: $20.01…$20.99',
  (select amount between 20.01 and 20.99 and amount = 20 + tail / 100.0 and scale(amount) = 2 from next_pay_amount_ccy(20, 'USD')),
  (select amount::text from next_pay_amount_ccy(20, 'USD')));
insert into orders (tg_chat_id, tariff_key, base_amount, amount, tail, currency, status, expires_at)
  select 1, 'dtr_core', 20, 20 + t / 100.0, t, 'USD', 'pending', now() + interval '1 hour' from generate_series(1, 99) t where t <> 42;
select tbu('занятые суммы не выдаются: из 99 вариантов свободен только $20.42 — его и дают (каждый раз)',
  (select bool_and(amount = 20.42 and tail = 42) from generate_series(1, 20) g, lateral next_pay_amount_ccy(20, 'USD')));
select tbu('сумы и доллары не мешают друг другу: занятые $20.xx не трогают сумы',
  (select amount between 249001 and 249999 from next_pay_amount_ccy(249000, 'UZS')));
select tbu('одна и та же сумма не ждёт оплаты дважды',
  pg_temp.err($q$insert into orders (tg_chat_id, tariff_key, base_amount, amount, tail, currency, status, expires_at) values (2, 'dtr_core', 20, 20.01, 1, 'USD', 'receipt', now() + interval '1 hour')$q$) like '%orders_active_amount_uniq%');
select tbu('та же сумма в сумах и в долларах — разные заказы, можно',
  pg_temp.err($q$insert into orders (tg_chat_id, tariff_key, base_amount, amount, tail, currency, status, expires_at) values (2, 'dtr_core', 20, 20.01, 1, 'UZS', 'pending', now() + interval '1 hour')$q$) = '');
delete from orders;

-- код оплаты из кабинета: сумму, валюту и срок считает база
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f1');
insert into pay_intents (code, agency_id, kind, target_tariff_key, amount_expected, months, currency, from_tariff_key, expires_at, meta)
  values ('e7uzs00001', 'a1000000-0000-0000-0000-0000000000e7', 'renew', 'dtr_core', 1, 1, 'USD', 'dtr_hidden', '2099-01-01', '{"x":1}');
select tbu('владелец прислал 1 сум, доллары, срок 2099 и чужой «прежний тариф» — в коде 249 000 сум, сутки, прежний — текущий план',
  (select amount_expected = 249000 and currency = 'UZS' and from_tariff_key = 'dtr_core' and meta = '{}'::jsonb
     and expires_at between now() + interval '23 hours' and now() + interval '25 hours' from pay_intents where code = 'e7uzs00001'),
  (select amount_expected || ' ' || currency || ' ' || from_tariff_key || ' ' || expires_at from pay_intents where code = 'e7uzs00001'));
insert into pay_intents (code, agency_id, kind, target_tariff_key, months) values ('e7mon00012', 'a1000000-0000-0000-0000-0000000000e7', 'renew', 'dtr_core', 12);
select tbu('кабинет продаёт месяц или квартал: 12 месяцев превращаются в 1 месяц, 249 000',
  (select months = 1 and amount_expected = 249000 from pay_intents where code = 'e7mon00012'));
select tbu('скрытый тариф (sort 120, 1 000 сум) — отказ',
  pg_temp.err($q$insert into pay_intents (code, agency_id, kind, target_tariff_key) values ('e7hid00001', 'a1000000-0000-0000-0000-0000000000e7', 'upgrade', 'dtr_hidden')$q$) like '%BILLING_TARIFF_UNAVAILABLE%');
select tbu('код на чужое агентство — отказ без подробностей о его тарифе',
  (select e like 'BILLING_FORBIDDEN%' and e not like '%dtr_%' from (select pg_temp.err($q$insert into pay_intents (code, agency_id, kind, target_tariff_key) values ('e7oth00001', 'a1000000-0000-0000-0000-0000000000e9', 'upgrade', 'dtr_pro')$q$) e) x),
  pg_temp.err($q$insert into pay_intents (code, agency_id, kind, target_tariff_key) values ('e7oth00002', 'a1000000-0000-0000-0000-0000000000e9', 'upgrade', 'dtr_pro')$q$));
update pay_intents set amount_expected = 1, currency = 'USD', months = 3, target_tariff_key = 'dtr_pro', expires_at = '2099-01-01', id = gen_random_uuid() where code = 'e7uzs00001';
select tbu('владелец переписывает созданный код (сумма, валюта, тариф, срок, id) — изменений нет',
  (select amount_expected = 249000 and currency = 'UZS' and months = 1 and target_tariff_key = 'dtr_core' and expires_at < now() + interval '2 days' from pay_intents where code = 'e7uzs00001'));
update pay_intents set status = 'cancelled' where code = 'e7uzs00001';
select tbu('владелец отменяет код — отменён', (select status = 'cancelled' from pay_intents where code = 'e7uzs00001'));
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f2');
select tbu('сотрудник без права на оплату код не создаёт',
  pg_temp.err($q$insert into pay_intents (code, agency_id, kind, target_tariff_key) values ('e7mem00001', 'a1000000-0000-0000-0000-0000000000e7', 'renew', 'dtr_core')$q$) like '%BILLING_FORBIDDEN%');
select tbu('сотрудник без права на оплату страну не меняет',
  pg_temp.err($q$select billing_set_country('KZ')$q$) like '%BILLING_FORBIDDEN%');

select tbu('сотрудник без права на оплату варианты тарифа не получает',
  pg_temp.err($q$select * from billing_options('a1000000-0000-0000-0000-0000000000e7')$q$) like '%BILLING_FORBIDDEN%');
select tbu('сотрудник без права на оплату коды оплаты агентства не видит', (select count(*) = 0 from pay_intents));

-- страна оплаты — от лица кабинета, через billing_set_country
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f3');
select tbu('пока долларовая касса выключена (нет карты Visa) — перейти на доллары нельзя',
  pg_temp.err($q$select billing_set_country('KZ')$q$) like '%BILLING_COUNTRY%');
reset role;
update platform_settings set data = data || '{"pay_card_usd":"4169 5858 0000 7777"}' where id = 1;
set role authenticated;
select tbu('сотрудник с правом на оплату выбирает Казахстан — валюта агентства USD', billing_set_country('kz') = 'USD');
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f1');
select tbu('у агентства теперь KZ / USD', (select billing_country = 'KZ' and billing_currency = 'USD' from agencies where id = 'a1000000-0000-0000-0000-0000000000e7'));
insert into pay_intents (code, agency_id, kind, target_tariff_key, months, currency) values ('e7usd00003', 'a1000000-0000-0000-0000-0000000000e7', 'renew', 'dtr_core', 3, 'UZS');
select tbu('у агентства из Казахстана код — в долларах, как бы ни попросили: квартал $40',
  (select amount_expected = 40 and currency = 'USD' and months = 3 from pay_intents where code = 'e7usd00003'),
  (select amount_expected || ' ' || currency || ' ' || months from pay_intents where code = 'e7usd00003'));
select tbu('переход на PRO в долларах — отказ: у PRO нет цены в долларах',
  pg_temp.err($q$insert into pay_intents (code, agency_id, kind, target_tariff_key) values ('e7usd00099', 'a1000000-0000-0000-0000-0000000000e7', 'upgrade', 'dtr_pro')$q$) like '%BILLING_NO_PRICE%');
select tbu('страна не из списка — отказ', pg_temp.err($q$select billing_set_country('RU')$q$) like '%BILLING_COUNTRY%');
select tbu('варианты тарифа своего агентства — CORE за $20, PRO в долларах недоступен с понятной причиной',
  (select bool_and(case key when 'dtr_core' then price_usd = 20 and quarterly_price_usd = 40 and allowed and billing_currency = 'USD'
                            when 'dtr_pro' then not allowed and reason like 'В долларах этот тариф пока не продаётся%' end)
     from billing_options('a1000000-0000-0000-0000-0000000000e7') where key in ('dtr_core', 'dtr_pro')));
select tbu('варианты тарифа чужого агентства — отказ',
  pg_temp.err($q$select * from billing_options('a1000000-0000-0000-0000-0000000000e9')$q$) like '%BILLING_FORBIDDEN%');
select tbu('скрытый тариф в вариантах не показан', (select count(*) = 0 from billing_options('a1000000-0000-0000-0000-0000000000e7') where key = 'dtr_hidden'));
select tbu('правкой агентства страну не поменять — только через billing_set_country (там проверки)',
  pg_temp.err($q$update agencies set billing_country = 'UZ', billing_currency = 'UZS' where id = 'a1000000-0000-0000-0000-0000000000e7'$q$) like '%agency_field_locked%');
select billing_set_country('UZ') \gset
select tbu('владелец возвращает Узбекистан — у агентства снова сумы',
  (select billing_country = 'UZ' and billing_currency = 'UZS' from agencies where id = 'a1000000-0000-0000-0000-0000000000e7'));
select tbu('а название агентства охранник по-прежнему не даёт',
  pg_temp.err($q$update agencies set name = 'X' where id = 'a1000000-0000-0000-0000-0000000000e7'$q$) like '%agency_field_locked%');
reset role;
select set_config('request.jwt.claims', '', false);
select tbu('страна и валюта всегда в паре: KZ с сумами база не примет',
  pg_temp.err($q$update agencies set billing_country = 'KZ', billing_currency = 'UZS' where id = 'a1000000-0000-0000-0000-0000000000e9'$q$) like '%agencies_billing_country_ok%');

-- аноним
select set_config('request.jwt.claims', '{"role":"anon"}', false), set_config('request.jwt.claim.sub', '', false);
set role anon;
select tbu('аноним варианты тарифа чужого агентства не получает',
  pg_temp.err($q$select * from billing_options('a1000000-0000-0000-0000-0000000000e9')$q$) <> '');
select tbu('аноним цену скрытого тарифа не узнаёт', pg_temp.err($q$select billing_price('dtr_hidden', 1, 'UZS')$q$) <> '');
reset role;

-- бот (service_role) пишет код как раньше: свою сумму и статус
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
set role service_role;
select tbu('и бот не продаст скрытый тариф агентству, у которого он не стоит',
  pg_temp.err($q$insert into pay_intents (code, agency_id, kind, target_tariff_key, status) values ('e7bot00009', 'a1000000-0000-0000-0000-0000000000e9', 'upgrade', 'dtr_hidden', 'claimed')$q$) like '%BILLING_TARIFF_UNAVAILABLE%');
insert into pay_intents (code, agency_id, kind, target_tariff_key, amount_expected, months, status)
  values ('e7bot00001', 'a1000000-0000-0000-0000-0000000000e9', 'renew', 'dtr_core', 498000, 3, 'claimed');
update pay_intents set status = 'paid', paid_at = now() where code = 'e7bot00001';
reset role;
select tbu('бот (service_role) пишет свою сумму и ведёт статус до «оплачен», как раньше',
  (select amount_expected = 498000 and status = 'paid' and paid_at is not null and currency = 'UZS' from pay_intents where code = 'e7bot00001'));

-- курсы для подсказки «≈ в вашей валюте»
insert into fin_fx_rates (day, ccy, rate) values ('2026-12-19', 'USD', 12000), ('2026-12-19', 'KZT', 24), ('2026-12-19', 'KGS', 137.5), ('2026-12-19', 'TJS', 1200)
  on conflict (day, ccy) do update set rate = excluded.rate;
set role anon;
select tbu('курсы видны и до входа: $1 = 12 000 сум = 500 ₸ = 87,2727 сом = 10 смн',
  (select (j->>'UZS')::numeric = 12000 and (j->>'KZT')::numeric = 500 and (j->>'KGS')::numeric = 87.2727 and (j->>'TJS')::numeric = 10 from (select billing_fx() j) x),
  (select billing_fx()::text));
reset role;
update platform_settings set data = data - 'pay_card_usd' where id = 1;
set role anon;
select tbu('долларовая касса выключена, пока в настройках нет карты Visa (цены в $ уже есть)',
  (select (billing_fx()->>'usd')::boolean = false), (select billing_fx()::text));
reset role;
update platform_settings set data = data || '{"pay_card_usd":"4169 5858 0000 7777"}' where id = 1;
set role anon;
select tbu('карта Visa есть и у CORE цена $20 — касса включена; номер карты до входа не виден',
  (select (billing_fx()->>'usd')::boolean = true and billing_fx()::text not like '%4169%'), (select billing_fx()::text));
select tbu('до входа настройки платформы не видны (0 строк)', (select count(*) = 0 from platform_settings));
reset role;
update tariffs set price_usd = null, quarterly_price_usd = null where key = 'dtr_core';
set role anon;
select tbu('карта есть, но ни у одного тарифа нет цены в $ — касса выключена', (select (billing_fx()->>'usd')::boolean = false));
reset role;
update tariffs set price_usd = 20, quarterly_price_usd = 40 where key = 'dtr_core';
select tbu('цена в $ без квартальной не сохраняется — экран и счёт не разойдутся',
  pg_temp.err($q$update tariffs set price_usd = 25 where key = 'dtr_pro'$q$) like '%tariffs_usd_quarter%');
select set_config('request.jwt.claims', '', false);

-- срок заказа: месяц по умолчанию, квартал — 3, не больше года
reset role;
insert into orders (id, tg_chat_id, tariff_key, tariff_name, base_amount, amount, tail, ag_name, ag_slug, status, expires_at)
values ('0e7e7e7e-0000-0000-0000-0000000000a1', 7, 'dtr_core', 'DTR CORE', 249000, 249101, 101, 'DeTroyd Smart', 'detroyd-smart-m1', 'expired', now());
select tbu('заказ без срока — на месяц', (select months = 1 from orders where id = '0e7e7e7e-0000-0000-0000-0000000000a1'));
update orders set months = 3 where id = '0e7e7e7e-0000-0000-0000-0000000000a1';
select tbu('квартальный заказ хранит 3 месяца', (select months = 3 from orders where id = '0e7e7e7e-0000-0000-0000-0000000000a1'));
select tbu('срок 0 месяцев база не примет', pg_temp.err($q$update orders set months = 0 where id = '0e7e7e7e-0000-0000-0000-0000000000a1'$q$) like '%orders_months_ok%');
-- квартал без квартальной цены — 2 месяца (плати за 2 — получи 3), как на сайте; «за 0» не продаётся
update tariffs set quarterly_price = null where key = 'dtr_pro';
select tbu('квартал PRO без квартальной цены — 299 000 × 2 = 598 000', billing_price('dtr_pro', 3, 'UZS') = 598000);
update tariffs set quarterly_price = 598000 where key = 'dtr_pro';
select tbu('квартальная цена 0 не сохраняется', pg_temp.err($q$update tariffs set quarterly_price = 0 where key = 'dtr_pro'$q$) like '%tariffs_quarterly_positive%');
-- срок и сумму заказа, анкету бота меняет только служба и владелец платформы: агентство и аноним — нет
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f1');
set role authenticated;
select tbu('владелец агентства не ставит заказу 3 месяца и не пишет сессию бота',
  (select count(*) = 0 from orders)
  and pg_temp.err($q$insert into orders (tg_chat_id, tariff_key, tariff_name, base_amount, amount, tail, ag_name, ag_slug, status, expires_at, months) values (7, 'dtr_core', 'DTR CORE', 1, 2, 1, 'x', 'x-m3', 'pending', now(), 3)$q$) <> ''
  and pg_temp.err($q$insert into tg_sessions (chat_id, step, data) values (7, 'ag_name', '{"base_amount":1,"months":3}')$q$) <> '');
reset role;
update orders set months = 1 where id = '0e7e7e7e-0000-0000-0000-0000000000a1';
select pg_temp.as_('00000000-0000-0000-0000-00000000e7f1');
set role authenticated;
update orders set months = 3 where id = '0e7e7e7e-0000-0000-0000-0000000000a1';
reset role;
select tbu('правка срока чужим заказом от лица агентства ничего не меняет', (select months = 1 from orders where id = '0e7e7e7e-0000-0000-0000-0000000000a1'));
set role anon;
select tbu('аноним не пишет сессию бота', pg_temp.err($q$insert into tg_sessions (chat_id, step, data) values (8, 'ag_name', '{}')$q$) <> '');
reset role;
select set_config('request.jwt.claims', '', false);
select tbu('срок 13 месяцев база не примет', pg_temp.err($q$update orders set months = 13 where id = '0e7e7e7e-0000-0000-0000-0000000000a1'$q$) like '%orders_months_ok%');

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
