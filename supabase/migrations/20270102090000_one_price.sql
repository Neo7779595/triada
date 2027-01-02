-- Одна подписка: 30 $ в месяц вместо десяти тарифов (владелец, 02.01.2027).
-- Счёт ровный («неправильно брать лишнее у людей»): цена в сумах — 30 $ по курсу ЦБ, вниз до тысячи; случайных хвостов и центов нет.
-- Платёж узнаём по квитанции из чата, а не по сумме, поэтому одинаковые счета больше не мешают друг другу. У счёта появился номер.
-- Прежние тарифы остаются в базе скрытыми: на них ссылаются старые заказы.

-- ── 1. Цена в сумах идёт за курсом ──
alter table public.tariffs drop constraint if exists tariffs_usd_quarter;      -- квартальной цены больше нет

create or replace function public._tariff_uzs(p_usd numeric) returns bigint
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select (floor(p_usd * r.rate / 1000) * 1000)::bigint from public.fin_fx_rates r where r.ccy = 'USD' and r.rate > 0 order by r.day desc limit 1 $$;
revoke all on function public._tariff_uzs(numeric) from public, anon, authenticated;

-- limits.fx — цена в сумах считается от долларов; её не набирают руками, меняют доллары
create or replace function public.trg_tariffs_fx() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if coalesce(new.limits->>'fx', '') = 'true' and new.price_usd is not null then
    new.price := coalesce(nullif(public._tariff_uzs(new.price_usd), 0), new.price);
    new.quarterly_price := null; new.quarterly_price_usd := null;
  end if;
  return new;
end $$;
revoke all on function public.trg_tariffs_fx() from public, anon, authenticated;
drop trigger if exists trg_tariffs_fx on public.tariffs;
create trigger trg_tariffs_fx before insert or update on public.tariffs for each row execute function public.trg_tariffs_fx();

-- пришёл новый курс — пересчитали; выставленные счета не меняются: сумма записана в заказе
create or replace function public.trg_fx_reprice() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  update public.tariffs set price = price where coalesce(limits->>'fx', '') = 'true'
     and price is distinct from coalesce(nullif(public._tariff_uzs(price_usd), 0), price);
  return null;
end $$;
revoke all on function public.trg_fx_reprice() from public, anon, authenticated;
drop trigger if exists trg_fx_reprice on public.fin_fx_rates;
create trigger trg_fx_reprice after insert or update on public.fin_fx_rates for each statement execute function public.trg_fx_reprice();

-- ── 2. Одна подписка ──
insert into public.tariffs (key, name, price, per, sort, limits, features, price_usd)
values ('smart', 'DETROYD SMART', 360000, 'мес', 1, '{"fx": true}', '["Проекты без ограничений","Сотрудники без ограничений"]', 30)
on conflict (key) do nothing;
-- остальные — скрытые: не продаются и на экранах их нет
update public.tariffs set sort = 100 + coalesce(sort, 0) where key <> 'smart' and coalesce(sort, 0) < 99;
-- действующие агентства — на ней же, оплаченные дни сохраняются
update public.agencies set plan = 'smart' where plan like 'dtr\_%' and exists (select 1 from public.tariffs where key = 'smart');

-- Месяцы — просто месяцы: «заплати за два, получи три» больше нет. Скрытый тариф (старый счёт) считается по-прежнему.
create or replace function public.billing_price(p_tariff_key text, p_months integer, p_currency text default 'UZS') returns numeric
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select case
    when coalesce(p_currency, 'UZS') = 'USD' then
      case when t.price_usd is null or t.price_usd <= 0 then null
           when p_months = 3 and t.quarterly_price_usd > 0 then t.quarterly_price_usd
           else t.price_usd * greatest(1, least(12, coalesce(p_months, 1))) end
    when coalesce(p_currency, 'UZS') = 'UZS' then
      case when t.price is null or t.price <= 0 then null
           when p_months = 3 and t.quarterly_price > 0 then t.quarterly_price::numeric
           else t.price::numeric * greatest(1, least(12, coalesce(p_months, 1))) end
  end
  from public.tariffs t where t.key = p_tariff_key
$$;

-- ── 3. Ровный счёт с номером ──
drop index if exists public.orders_active_amount_uniq;
create or replace function public.next_pay_amount_ccy(p_base numeric, p_currency text default 'UZS')
returns table(amount numeric, tail integer) language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if coalesce(p_currency, 'UZS') not in ('UZS', 'USD') then raise exception 'BILLING_CURRENCY: валюта % не поддерживается', p_currency using errcode = 'check_violation'; end if;
  if p_base is null or p_base <= 0 then raise exception 'BILLING_NO_PRICE: нет суммы' using errcode = 'check_violation'; end if;
  perform public.expire_orders();
  return query select case when p_currency = 'USD' then round(p_base, 2) else p_base end, 0;
end $$;
revoke all on function public.next_pay_amount_ccy(numeric, text) from public, anon, authenticated;
grant execute on function public.next_pay_amount_ccy(numeric, text) to service_role;

create sequence if not exists public.orders_no_seq start with 1001;
alter table public.orders add column if not exists no bigint;
update public.orders o set no = nextval('public.orders_no_seq') from (select id from public.orders where no is null order by created_at) q where q.id = o.id;
alter table public.orders alter column no set default nextval('public.orders_no_seq');
create unique index if not exists orders_no_uniq on public.orders (no);
revoke all on sequence public.orders_no_seq from public, anon, authenticated;
grant usage on sequence public.orders_no_seq to service_role;

-- до какого числа хватило этой оплаты — записывается в момент, когда её провели
alter table public.orders add column if not exists paid_until date;
create or replace function public.trg_orders_paid_until() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if new.status = 'provisioned' and old.status is distinct from 'provisioned' and new.paid_until is null then
    new.paid_until := (select a.paid_until from public.agencies a where a.id = coalesce(new.agency_id, new.renew_agency_id));
  end if;
  return new;
end $$;
revoke all on function public.trg_orders_paid_until() from public, anon, authenticated;
drop trigger if exists trg_orders_paid_until on public.orders;
create trigger trg_orders_paid_until before update on public.orders for each row execute function public.trg_orders_paid_until();

-- ── 4. Оплаты своего агентства: «Подписка» в кабинете. Чужие и чужие квитанции не отдаём ──
drop function if exists public.billing_history();
create function public.billing_history() returns table(id uuid, no bigint, paid_at timestamptz, amount numeric, currency text, until date, who text, receipt boolean, state text)
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare ag uuid := public.my_agency();
begin
  if ag is null or not coalesce(public.can_manage_billing(), false) then return; end if;
  return query
  select o.id, o.no, o.confirmed_at, o.amount, o.currency, o.paid_until, o.owner_name, exists (select 1 from public.payment_receipts r where r.order_id = o.id and r.tg_file_id is not null),
         case o.status when 'provisioned' then 'paid' else 'check' end
    from public.orders o where coalesce(o.agency_id, o.renew_agency_id) = ag and o.status in ('provisioned', 'receipt') order by (o.status = 'receipt') desc, o.confirmed_at desc nulls last limit 200;
end $$;
revoke all on function public.billing_history() from public, anon;
grant execute on function public.billing_history() to authenticated;

-- ── 5. Срок закончился — только просмотр, а не заморозка ──
-- Раньше через три дня после конца срока агентство получало статус «заморожено»: экран запирал весь кабинет, и заплатить из него было нельзя.
-- Теперь заморозка — только решение администратора, а просроченная подписка оставляет чтение и оплату.
create or replace function public._agency_gate() returns text
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select coalesce((select case when a.status = 'suspended' then 'agency_frozen' when a.paid_until + 3 < (now() at time zone 'Asia/Tashkent')::date then 'agency_expired' end
                     from public.profiles p join public.agencies a on a.id = p.agency_id
                    where p.id = auth.uid() and coalesce(p.role::text, '') <> 'superadmin'), '') $$;
revoke all on function public._agency_gate() from public, anon, authenticated;

create or replace function public.agency_frozen_guard() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare g text;
begin
  if auth.uid() is null then return null; end if;
  g := public._agency_gate();
  if g = 'agency_frozen' then
    raise exception 'agency_frozen' using errcode = '42501', hint = 'Кабинет заморожен администратором платформы — напишите в поддержку';
  end if;
  if g = 'agency_expired' and tg_table_name <> 'pay_intents' then      -- код на оплату создать можно всегда
    raise exception 'agency_expired' using errcode = '42501', hint = 'Подписка закончилась — кабинет открыт для просмотра';
  end if;
  return null;
end $$;

-- Напоминания: за 3 дня, за 1, на следующий день после конца и когда кабинет стал только для просмотра. Каждое — один раз.
drop function if exists public.subscription_sweep(integer);
create function public.subscription_sweep(p_grace integer default 3)
returns table(agency_id uuid, chat_id bigint, kind text, days integer, paid_until date, threshold text, name text, owner text)
language sql security definer set search_path to 'public', 'pg_temp' as $$
  select a.id, a.tg_owner_chat::bigint, case when q.d > 0 then 'soon' when q.d >= -p_grace then 'grace' else 'readonly' end::text, q.d::integer, a.paid_until::date,
         (case when q.d >= 0 then 'D-' || q.d else 'G' || (-q.d) end)::text, a.name::text, a.owner_name::text
    from public.agencies a cross join lateral (select a.paid_until - (now() at time zone 'Asia/Tashkent')::date as d) q
   where a.paid_until is not null and a.tg_owner_chat is not null and a.status <> 'suspended' and q.d in (3, 1, -1, -(p_grace + 1)) $$;
revoke all on function public.subscription_sweep(integer) from public, anon, authenticated;
grant execute on function public.subscription_sweep(integer) to service_role;
