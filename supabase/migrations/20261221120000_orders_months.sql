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
commit;
