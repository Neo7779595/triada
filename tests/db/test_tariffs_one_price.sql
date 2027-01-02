-- Одна подписка: 30 $ в месяц, в сумах — по курсу ЦБ вниз до тысячи, счёт ровный (владелец, 02.01.2027).
-- На бумаге: 30 × 12 303,85 = 369 115,5 → 369 000; 30 × 12 500 = 375 000 → ровно 375 000; 30 × 12 499,99 = 374 999,7 → 374 000.
truncate public._results;
create or replace function public.t_op(name text, ok boolean, got text default null) returns void language sql security definer as
  $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_op(text, boolean, text) to authenticated, anon;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', case when uid = '' then '' else json_build_object('sub', uid, 'role', 'authenticated')::text end, false) $$;
create or replace function pg_temp.p() returns bigint language sql as $$ select price from public.tariffs where key = 'smart' $$;
create temp table was_fx as select * from public.fin_fx_rates; delete from public.fin_fx_rates where true;

select t_op('подписка одна: 30 $, без ограничений', (select price_usd = 30 and name = 'DETROYD SMART' and nullif(limits->>'projects', '') is null from tariffs where key = 'smart'));
insert into fin_fx_rates (day, ccy, rate) values ('2026-12-31', 'USD', 12303.85);
select t_op('пришёл курс 12 303,85 — цена 369 000', pg_temp.p() = 369000, pg_temp.p()::text);
insert into fin_fx_rates (day, ccy, rate) values ('2027-01-01', 'USD', 12500), ('2027-01-01', 'KZT', 24);
select t_op('12 500 — ровно 375 000, другие валюты не мешают', pg_temp.p() = 375000, pg_temp.p()::text);
insert into fin_fx_rates (day, ccy, rate) values ('2027-01-02', 'USD', 12499.99);
select t_op('12 499,99 — вниз: 374 000, лишнего не берём', pg_temp.p() = 374000, pg_temp.p()::text);
insert into fin_fx_rates (day, ccy, rate) values ('2026-06-01', 'USD', 9000);
select t_op('старый курс задним числом цену не меняет', pg_temp.p() = 374000, pg_temp.p()::text);
update tariffs set price = 5 where key = 'smart';
select t_op('сумы руками не набрать: считаются от долларов', pg_temp.p() = 374000, pg_temp.p()::text);
update tariffs set price_usd = 35 where key = 'smart';
select t_op('цену меняют в долларах: 35 × 12 499,99 → 437 000', pg_temp.p() = 437000, pg_temp.p()::text);
update tariffs set price_usd = 30 where key = 'smart';
select t_op('счёт за 2 месяца — ровно вдвое, в долларах 60', billing_price('smart', 2, 'UZS') = 748000 and billing_price('smart', 2, 'USD') = 60 and billing_price('smart', 3, 'USD') = 90);
delete from fin_fx_rates where ccy = 'USD';
update tariffs set price_usd = 30 where key = 'smart';
select t_op('курсов нет совсем — прежняя цена остаётся, продажа не встаёт', pg_temp.p() = 374000, pg_temp.p()::text);

insert into agencies (id, name, slug, plan, paid_until, status) values ('0e530000-0000-0000-0000-000000000001', 'DeTroyd Smart', 'op-smart', 'smart', current_date + 5, 'active'), ('0e530000-0000-0000-0000-000000000002', 'DeTroyd System', 'op-system', 'smart', current_date + 5, 'active');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-0000000e5301', '0e530000-0000-0000-0000-000000000001', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000e5302', '0e530000-0000-0000-0000-000000000001', 'member', '{}', false, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000e5303', '0e530000-0000-0000-0000-000000000002', 'agency_owner', '{}', false, false, null, 'Мираншах');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5301');
insert into projects (id, agency_id, name, status) select gen_random_uuid(), '0e530000-0000-0000-0000-000000000001', 'DTR SYSTEM ' || g, 'active' from generate_series(1, 70) g;
select t_op('проектов сколько угодно: семьдесят', (select count(*) = 70 from projects where agency_id = '0e530000-0000-0000-0000-000000000001'));
select pg_temp.as_('');
insert into orders (id, tg_chat_id, tariff_key, base_amount, amount, tail, status, expires_at, renew_agency_id, owner_name) values
  ('0e53a000-0000-0000-0000-000000000001', 1, 'smart', 374000, 374000, 0, 'receipt', now() + interval '3 days', '0e530000-0000-0000-0000-000000000001', 'Нур-Ислам'),
  ('0e53a000-0000-0000-0000-000000000002', 2, 'smart', 374000, 374000, 0, 'receipt', now() + interval '3 days', '0e530000-0000-0000-0000-000000000002', 'Мираншах');
insert into payment_receipts (order_id, receipt_no, tg_file_id) values ('0e53a000-0000-0000-0000-000000000001', 'OP-1', 'file');
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select t_op('продление проведено', (order_renew('0e53a000-0000-0000-0000-000000000001', 'admin')->>'state') = 'ok');
select t_op('5 дней + 30, заказ помнит, до какого числа', (select a.paid_until = current_date + 35 and o.paid_until = current_date + 35 from agencies a, orders o where a.id = '0e530000-0000-0000-0000-000000000001' and o.id = '0e53a000-0000-0000-0000-000000000001'),
  (select o.paid_until::text from orders o where o.id = '0e53a000-0000-0000-0000-000000000001'));
select t_op('сосед с такой же суммой не задет', (select paid_until = current_date + 5 from agencies where id = '0e530000-0000-0000-0000-000000000002') and (select status = 'receipt' from orders where id = '0e53a000-0000-0000-0000-000000000002'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000e5301');
select t_op('владелец видит свои оплаты: номер, сумма, срок, квитанция', (select count(*) = 1 and bool_and(no >= 1001 and amount = 374000 and until = current_date + 35 and who = 'Нур-Ислам' and receipt and state = 'paid') from billing_history()));
select pg_temp.as_('00000000-0000-0000-0000-0000000e5302');
select t_op('сотрудник без права на оплату — ничего', (select count(*) = 0 from billing_history()));
select pg_temp.as_('00000000-0000-0000-0000-0000000e5303');
select t_op('соседу видна только его квитанция на проверке, чужих оплат нет', (select count(*) = 1 and bool_and(state = 'check' and who = 'Мираншах') from billing_history()));
reset role; select pg_temp.as_('');
select t_op('гостю и вошедшему служебное закрыто', not has_function_privilege('anon', 'public.billing_history()', 'execute') and not has_function_privilege('authenticated', 'public.next_pay_amount_ccy(numeric, text)', 'execute') and not has_function_privilege('authenticated', 'public._tariff_uzs(numeric)', 'execute'));

-- срок закончился: чтение и оплата остаются, правка — нет; заморозка — отдельно
create or replace function pg_temp.er(q text) returns text language plpgsql as $f$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $f$;
create or replace function pg_temp.till(n int, st text default 'active') returns void language sql as $f$
  update agencies set paid_until = (now() at time zone 'Asia/Tashkent')::date + n, status = st where id = '0e530000-0000-0000-0000-000000000002' $f$;
create or replace function pg_temp.edit() returns text language sql as $f$ select pg_temp.er('update projects set name = name where agency_id = ''0e530000-0000-0000-0000-000000000002''') $f$;
create table public._op_days(d int, days int, threshold text, kind text, name text);
do $$ declare n int; begin foreach n in array array[7, 3, 2, 1, 0, -1, -2, -3, -4, -5, -30] loop
  perform pg_temp.till(n); update agencies set tg_owner_chat = 777 where id = '0e530000-0000-0000-0000-000000000002';
  insert into public._op_days select n, s.days, s.threshold, s.kind, s.name from public.subscription_sweep() s where s.agency_id = '0e530000-0000-0000-0000-000000000002'; end loop; end $$;
select t_op('напоминания: за 3 и 1 день, на следующий день и при переходе в просмотр', (select string_agg(d || ':' || kind, ' ' order by d desc) from _op_days) = '3:soon 1:soon -1:grace -4:readonly', (select string_agg(d || ':' || kind, ' ' order by d desc) from _op_days));
select t_op('просрочка агентство не замораживает', (select status = 'active' from agencies where id = '0e530000-0000-0000-0000-000000000002'));
drop table public._op_days;
select pg_temp.till(-3); select pg_temp.as_('00000000-0000-0000-0000-0000000e5303');
select t_op('третий день после срока — работает как обычно', pg_temp.edit() = 'ok', pg_temp.edit());
select pg_temp.as_(''); select pg_temp.till(-4); select pg_temp.as_('00000000-0000-0000-0000-0000000e5303');
select t_op('четвёртый — правка не проходит, своими словами', pg_temp.edit() = 'agency_expired', pg_temp.edit());
select t_op('а код на оплату создаётся', pg_temp.er('insert into pay_intents (code, agency_id, kind, target_tariff_key) values (''op53pay001'', ''0e530000-0000-0000-0000-000000000002'', ''renew'', ''smart'')') = 'ok');
select pg_temp.as_('00000000-0000-0000-0000-0000000e5301');
select t_op('соседнее агентство работает', pg_temp.er('update projects set name = name where agency_id = ''0e530000-0000-0000-0000-000000000001''') = 'ok');
select pg_temp.as_(''); select pg_temp.till(20, 'suspended'); select pg_temp.as_('00000000-0000-0000-0000-0000000e5303');
select t_op('заморозил администратор — закрыто всё, и оплата тоже', pg_temp.edit() = 'agency_frozen' and pg_temp.er('insert into pay_intents (code, agency_id, kind, target_tariff_key) values (''op53pay002'', ''0e530000-0000-0000-0000-000000000002'', ''renew'', ''smart'')') = 'agency_frozen');
select pg_temp.as_('');
delete from pay_intents where code like 'op53%';

set session_replication_role = replica;
delete from payment_receipts where receipt_no = 'OP-1'; delete from orders where id::text like '0e53a%'; delete from projects where agency_id::text like '0e53%'; delete from profiles where agency_id::text like '0e53%';
delete from agency_billing_log where agency_id::text like '0e53%'; delete from agencies where id::text like '0e53%'; delete from fin_fx_rates where true; insert into fin_fx_rates select * from was_fx;
set session_replication_role = origin;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
