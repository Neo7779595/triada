-- Один заказ — одно решение (миграция order_pay_once).
-- На бумаге: агентство оплачено до сегодня+10. Продление на 1 месяц → сегодня+40; повтор — по-прежнему сегодня+40.
-- Заказ на квартал (3 месяца): сегодня+40 → сегодня+130.
begin;
create temp table _po(n serial, name text, ok boolean, got text);
create or replace function pg_temp.c(name text, ok boolean, got text default null) returns void language sql as $$ insert into _po(name, ok, got) values (name, coalesce(ok, false), got) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.until() returns int language sql as $$ select paid_until - current_date from public.agencies where id = 'a1000000-0000-0000-0000-0000000d0001' $$;
insert into agencies (id, name, slug, status, plan, paid_until) values ('a1000000-0000-0000-0000-0000000d0001', 'DeTroyd Smart', 'po-smart', 'active', 'po_core', current_date + 10), ('a1000000-0000-0000-0000-0000000d0002', 'DTR SYSTEM', 'po-dtr', 'active', 'po_core', null);
insert into orders (id, tg_chat_id, tariff_key, base_amount, amount, tail, status, renew_agency_id, months, expires_at) values
  ('00000000-0000-0000-0000-0000000d0011', 1, 'po_core', 1, 900011, 1, 'receipt', 'a1000000-0000-0000-0000-0000000d0001', 1, now()),
  ('00000000-0000-0000-0000-0000000d0012', 1, 'po_core', 1, 900012, 1, 'receipt', 'a1000000-0000-0000-0000-0000000d0001', 3, now()),
  ('00000000-0000-0000-0000-0000000d0013', 1, 'po_core', 1, 900013, 1, 'receipt', null, 1, now()),
  ('00000000-0000-0000-0000-0000000d0014', 1, 'po_core', 1, 900014, 1, 'receipt', null, 1, now());

select pg_temp.c('продление: ok, срок сегодня+40, заказ проведён', (order_renew('00000000-0000-0000-0000-0000000d0011', 'manual') ->> 'state') = 'ok' and pg_temp.until() = 40, pg_temp.until()::text);
select pg_temp.c('повтор: done, срок тот же', (order_renew('00000000-0000-0000-0000-0000000d0011', 'bank') ->> 'state') = 'done' and pg_temp.until() = 40, pg_temp.until()::text);
select pg_temp.c('проведённый заказ не отклонить и чеком на проверку не вернуть', order_reject('00000000-0000-0000-0000-0000000d0011', '') = 'done' and not order_receipt('00000000-0000-0000-0000-0000000d0011')
  and (select status from orders where id = '00000000-0000-0000-0000-0000000d0011') = 'provisioned');
update orders set status = 'rejected' where id = '00000000-0000-0000-0000-0000000d0011';
select pg_temp.c('статус испортили в обход — второй раз всё равно не продлит (used)', (order_renew('00000000-0000-0000-0000-0000000d0011', 'manual') ->> 'state') = 'used' and pg_temp.until() = 40);
select pg_temp.c('отклонили по ошибке, потом подтвердили — квартал: сегодня+130', order_reject('00000000-0000-0000-0000-0000000d0012', '') = 'ok' and order_reject('00000000-0000-0000-0000-0000000d0012', '') = 'already'
  and (order_renew('00000000-0000-0000-0000-0000000d0012', 'manual') ->> 'state') = 'ok' and pg_temp.until() = 130, pg_temp.until()::text);

create temp table _t as select order_claim('00000000-0000-0000-0000-0000000d0013') j;
select pg_temp.c('новый кабинет: первый занимает заказ, второй — busy; отказ в это время — busy', (select j ->> 'state' from _t) = 'ok' and (order_claim('00000000-0000-0000-0000-0000000d0013') ->> 'state') = 'busy' and order_reject('00000000-0000-0000-0000-0000000d0013', '') = 'busy');
select pg_temp.c('чужим токеном не закончить', not order_link('00000000-0000-0000-0000-0000000d0013', gen_random_uuid(), 'a1000000-0000-0000-0000-0000000d0002') and not order_finish('00000000-0000-0000-0000-0000000d0013', gen_random_uuid(), 'x'));
select pg_temp.c('без созданного кабинета заказ выданным не станет', not order_finish('00000000-0000-0000-0000-0000000d0013', (select (j ->> 'token')::uuid from _t), 'x'));
select pg_temp.c('кабинет запомнили, бронь сняли', order_link('00000000-0000-0000-0000-0000000d0013', (select (j ->> 'token')::uuid from _t), 'a1000000-0000-0000-0000-0000000d0002') and order_release('00000000-0000-0000-0000-0000000d0013', (select (j ->> 'token')::uuid from _t)));
select pg_temp.c('кабинет создан, выдача не закончена — отказать нельзя (half)', order_reject('00000000-0000-0000-0000-0000000d0013', '') = 'half');
drop table _t; create temp table _t as select order_claim('00000000-0000-0000-0000-0000000d0013') j;
select pg_temp.c('повтор получает уже созданный кабинет и заканчивает', (select j ->> 'agency_id' from _t) = 'a1000000-0000-0000-0000-0000000d0002' and order_finish('00000000-0000-0000-0000-0000000d0013', (select (j ->> 'token')::uuid from _t), 'manual'));
select pg_temp.c('заказ выдан, бронь снята, третий раз — done', (select status = 'provisioned' and confirmed_at is not null and work_at is null from orders where id = '00000000-0000-0000-0000-0000000d0013') and (order_claim('00000000-0000-0000-0000-0000000d0013') ->> 'state') = 'done');
select order_claim('00000000-0000-0000-0000-0000000d0014'); update orders set work_at = now() - interval '4 minutes' where id = '00000000-0000-0000-0000-0000000d0014';
select pg_temp.c('функция умерла посреди работы — через 3 минуты заказ снова можно взять', (order_claim('00000000-0000-0000-0000-0000000d0014') ->> 'state') = 'ok');

update orders set ag_slug = 'po-mark', work_at = null, work_token = null where id = '00000000-0000-0000-0000-0000000d0014';
insert into agencies (id, name, slug, status, plan, vertical) values ('a1000000-0000-0000-0000-0000000d0003', 'DTR SYSTEM', 'po-mark', 'active', 'po_core', 'order:00000000-0000-0000-0000-0000000d0014');
select pg_temp.c('кабинет создан, но заказ о нём не знает — по метке видно, отказать нельзя (half)', order_reject('00000000-0000-0000-0000-0000000d0014', '') = 'half');
update agencies set vertical = null where id = 'a1000000-0000-0000-0000-0000000d0003';
select pg_temp.c('адрес занят чужим кабинетом (метки нет) — отказать можно', order_reject('00000000-0000-0000-0000-0000000d0014', '') = 'ok');

select pg_temp.c('аноним и вошедший эти функции не вызывают, служба — вызывает', (select bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute') and has_function_privilege('service_role', p.oid, 'execute')) and count(*) = 8
  from pg_proc p where pronamespace = 'public'::regnamespace and proname in ('order_settled', 'order_claim', 'order_link', 'order_release', 'order_finish', 'order_renew', 'order_reject', 'order_receipt')));
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _po order by n;
select (select count(*) from _po where ok) || ' ok · ' || (select count(*) from _po where not ok) || ' fail';
rollback;
