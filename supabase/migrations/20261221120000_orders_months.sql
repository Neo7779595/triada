-- Квартал (плати за 2 — получи 3 месяца) можно купить не только из кабинета, но и в боте, в мини-приложении
-- и с сайта при регистрации. Раньше срок жил только в коде оплаты (pay_intents.months) — у нового агентства
-- его не было, и бот выставлял счёт и выдавал доступ всегда на месяц, даже если на сайте выбрали квартал.
-- Теперь срок записан в самом заказе. Повторный запуск безопасен.
begin;
set local lock_timeout = '3s';
alter table public.orders add column if not exists months smallint not null default 1;
alter table public.orders drop constraint if exists orders_months_ok;
alter table public.orders add constraint orders_months_ok check (months between 1 and 12);   -- кабинет и бот продают 1 или 3; продление по коду кабинета — как в коде
comment on column public.orders.months is 'Срок заказа в месяцах: 1 или 3 (квартал — квартальная цена, доступ на 90 дней); продление по коду кабинета — как в коде.';

-- Одно правило цены квартала везде (сайт, кабинет, бот, мини-приложение, база): квартальная цена тарифа,
-- а если её нет — 2 месяца (плати за 2 — получи 3). Раньше без квартальной цены база брала 3 месяца,
-- а сайт показывал 2. Квартальная цена — только положительная: квартал «за 0» не продаётся.
alter table public.tariffs drop constraint if exists tariffs_quarterly_positive;
alter table public.tariffs add constraint tariffs_quarterly_positive check (quarterly_price is null or quarterly_price > 0);
create or replace function public.billing_price(p_tariff_key text, p_months integer, p_currency text default 'UZS')
returns numeric language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select case
    when coalesce(p_currency, 'UZS') = 'USD' then
      case when t.price_usd is null or t.price_usd <= 0 then null
           when p_months = 3 then coalesce(nullif(t.quarterly_price_usd, 0), t.price_usd * 2)
           else t.price_usd * greatest(1, least(12, coalesce(p_months, 1))) end
    when coalesce(p_currency, 'UZS') = 'UZS' then
      case when t.price is null or t.price <= 0 then null
           when p_months = 3 then coalesce(nullif(t.quarterly_price, 0)::numeric, t.price::numeric * 2)
           else t.price::numeric * greatest(1, least(12, coalesce(p_months, 1))) end
  end
  from public.tariffs t where t.key = p_tariff_key
$$;
revoke all on function public.billing_price(text, integer, text) from public, anon, authenticated;
comment on function public.billing_price(text, integer, text) is
  'Сумма счёта за тариф: месяц — цена × месяцы, 3 месяца — квартальная цена (нет её — 2 месяца); UZS или USD. null — тариф не продаётся в этой валюте.';
commit;
