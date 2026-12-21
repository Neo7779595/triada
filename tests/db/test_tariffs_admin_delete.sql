-- Удаление агентства из кабинета администратора (миграция 20261222120000_admin_agency_delete).
-- Заказ и код оплаты ссылаются друг на друга (orders.pay_intent_id ↔ pay_intents.order_id), а код оплаты — на агентство.
-- Когда заказ привязан и к агентству, и к его коду оплаты, каскад при «delete from agencies» обнулял ссылки
-- в неудачном порядке и падал на orders_pay_intent_id_fkey — агентство не удалялось. Связи — как в боевой базе;
-- в заглушке их нет, поэтому этот файл ставит их сам и в конце снимает.
-- На бумаге: агентство A с кодом оплаты P и заказом O (O.agency_id = A, O.pay_intent_id = P, P.order_id = O).
--   прямое удаление A — ошибка orders_pay_intent_id_fkey (так было);
--   admin_agency_delete(A) от владельца платформы — A нет, P нет, заказ O остался (история оплат) без ссылок на A и P;
--   владелец агентства, сотрудник и аноним функцию не вызывают; несуществующее агентство — agency_not_found.
create or replace function public.tdl(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tdl(text, boolean, text) to authenticated, anon, service_role;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;

-- связи как в боевой базе (сверено 2026-12-21)
alter table public.orders add constraint t_orders_agency_fk foreign key (agency_id) references public.agencies(id) on delete set null not valid;
alter table public.orders add constraint t_orders_renew_fk foreign key (renew_agency_id) references public.agencies(id) on delete set null not valid;
alter table public.orders add constraint orders_pay_intent_id_fkey foreign key (pay_intent_id) references public.pay_intents(id) on delete set null not valid;
alter table public.pay_intents add constraint t_pi_agency_fk foreign key (agency_id) references public.agencies(id) on delete cascade not valid;
alter table public.pay_intents add constraint t_pi_order_fk foreign key (order_id) references public.orders(id) on delete set null not valid;

insert into tariffs (key, name, price, sort, limits) values ('dtr_dl', 'DTR CORE', 249000, 4, '{"projects":10}') on conflict (key) do nothing;
insert into agencies (id, name, plan, status) values
  ('a1000000-0000-0000-0000-0000000002d1', 'DTR SYSTEM', 'dtr_dl', 'active'),
  ('a1000000-0000-0000-0000-0000000002d2', 'DeTroyd System', 'dtr_dl', 'active'),
  ('a1000000-0000-0000-0000-0000000002d3', 'DeTroyd Smart', 'dtr_dl', 'active');
insert into profiles (id, agency_id, role, permissions, is_director, full_name) values
  ('00000000-0000-0000-0000-0000000002d0', null, 'superadmin', '{}', false, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000002d1', 'a1000000-0000-0000-0000-0000000002d1', 'agency_owner', '{}', false, 'Мираншах'),
  ('00000000-0000-0000-0000-0000000002d3', 'a1000000-0000-0000-0000-0000000002d3', 'superadmin', '{}', false, 'Худойберди');
create function pg_temp.seed(ag uuid, pi uuid, o uuid) returns void language plpgsql as $$ begin
  insert into pay_intents (id, code, agency_id, kind, target_tariff_key, months) values (pi, 'dl' || right(pi::text, 8), ag, 'renew', 'dtr_dl', 1);
  insert into orders (id, tg_chat_id, tariff_key, base_amount, amount, tail, status, expires_at, agency_id, renew_agency_id, pay_intent_id)
    values (o, 1, 'dtr_dl', 249000, 249001, 1, 'provisioned', now(), ag, ag, pi);
  update pay_intents set order_id = o where id = pi;
end $$;
select pg_temp.seed('a1000000-0000-0000-0000-0000000002d1', '0e000000-0000-0000-0000-0000000002e1', '0f000000-0000-0000-0000-0000000002f1');
select pg_temp.seed('a1000000-0000-0000-0000-0000000002d2', '0e000000-0000-0000-0000-0000000002e2', '0f000000-0000-0000-0000-0000000002f2');
-- замораживаем после того, как завели людей (в замороженное агентство профиль не завести — 20261222130000)
update agencies set status = 'suspended' where id in ('a1000000-0000-0000-0000-0000000002d1', 'a1000000-0000-0000-0000-0000000002d2');

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000002d1');
select tdl('владелец агентства не удаляет своё агентство функцией',
  pg_temp.err($q$select admin_agency_delete('a1000000-0000-0000-0000-0000000002d1')$q$) like '%not_allowed%');
reset role;
set role anon; select set_config('request.jwt.claims', '', false); select set_config('request.jwt.claim.sub', '', false);
select tdl('аноним не удаляет', pg_temp.err($q$select admin_agency_delete('a1000000-0000-0000-0000-0000000002d1')$q$) <> '');
reset role;
select tdl('после попыток агентство на месте', (select count(*) = 1 from agencies where id = 'a1000000-0000-0000-0000-0000000002d1'));
-- профиль владельца в бою удаляется каскадом вместе с агентством; в заглушке такой связи нет — убираем сами
delete from profiles where id = '00000000-0000-0000-0000-0000000002d1';
select tdl('прямое удаление агентства с заказом на его код оплаты падает на orders_pay_intent_id_fkey (так было)',
  pg_temp.err($q$delete from agencies where id = 'a1000000-0000-0000-0000-0000000002d1'$q$) like '%orders_pay_intent_id_fkey%',
  pg_temp.err($q$delete from agencies where id = 'a1000000-0000-0000-0000-0000000002d1'$q$));


set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000002d0');
select tdl('владелец платформы удаляет агентство', pg_temp.err($q$select admin_agency_delete('a1000000-0000-0000-0000-0000000002d1')$q$) = '');
select tdl('агентство, к которому привязан профиль владельца платформы, не удаляется (иначе пропал бы доступ к админке)',
  pg_temp.err($q$select admin_agency_delete('a1000000-0000-0000-0000-0000000002d3')$q$) like '%has_superadmin%');
select tdl('несуществующее агентство — agency_not_found', pg_temp.err($q$select admin_agency_delete('a1000000-0000-0000-0000-0000000002d1')$q$) like '%agency_not_found%');
reset role;
select set_config('request.jwt.claims', '', false);
select tdl('агентства и его кода оплаты нет; заказ остался в истории без ссылок на них',
  (select count(*) = 0 from agencies where id = 'a1000000-0000-0000-0000-0000000002d1')
  and (select count(*) = 0 from pay_intents where id = '0e000000-0000-0000-0000-0000000002e1')
  and (select agency_id is null and renew_agency_id is null and pay_intent_id is null and status = 'provisioned' from orders where id = '0f000000-0000-0000-0000-0000000002f1'));
select tdl('соседнее агентство с такой же связкой не задето',
  (select count(*) = 1 from agencies where id = 'a1000000-0000-0000-0000-0000000002d2')
  and (select pay_intent_id = '0e000000-0000-0000-0000-0000000002e2' from orders where id = '0f000000-0000-0000-0000-0000000002f2'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';

-- уборка: связи и строки этого файла — следующим тестам они не нужны
delete from orders where id in ('0f000000-0000-0000-0000-0000000002f1', '0f000000-0000-0000-0000-0000000002f2');
delete from pay_intents where id = '0e000000-0000-0000-0000-0000000002e2';
delete from profiles where id = '00000000-0000-0000-0000-0000000002d3';
delete from agencies where id in ('a1000000-0000-0000-0000-0000000002d2', 'a1000000-0000-0000-0000-0000000002d3');
delete from tariffs where key = 'dtr_dl';
alter table public.orders drop constraint t_orders_agency_fk, drop constraint t_orders_renew_fk, drop constraint orders_pay_intent_id_fkey;
alter table public.pay_intents drop constraint t_pi_agency_fk, drop constraint t_pi_order_fk;
