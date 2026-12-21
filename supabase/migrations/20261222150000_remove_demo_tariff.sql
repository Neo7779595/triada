-- Бесплатного тарифа больше нет: убираем DTR DEMO (0 сум, «пробный», limits.is_trial).
--
-- Он висел на публичной странице тарифов карточкой «Бесплатно · без карты», хотя бот его не продавал
-- (tg-pay и mini отказывают тарифам с ценой 0 и is_trial) — новое агентство начинает с платного тарифа.
-- Удаляем так же, как кнопка «Удалить» в разделе «Тарифы» кабинета администратора, и только если на нём
-- никого нет: ни агентства, ни кода оплаты, ни заказа (на 2026-12-22 — ни одного). Повторный запуск безопасен.
-- Вернуть: добавить тариф в разделе «Тарифы» (цена 0, «пробный период»).

delete from public.tariffs t
 where t.key = 'dtr_demo'
   and not exists (select 1 from public.agencies a where a.plan = t.key)
   and not exists (select 1 from public.pay_intents p where p.target_tariff_key = t.key)
   and not exists (select 1 from public.orders o where o.tariff_key = t.key);
