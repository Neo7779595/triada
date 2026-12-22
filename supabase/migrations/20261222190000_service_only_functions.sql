-- Две служебные функции больше нельзя вызвать с публичным ключом сайта.
--
--   * subscription_sweep(p_grace) переводит неоплативших в suspended, порог — в аргументе.
--     С большим отрицательным p_grace любой посторонний заморозил бы все агентства с датой
--     оплаты и получил бы Telegram chat_id владельцев. Зовут её только pay-reminders и tg-pay
--     (ключ service_role).
--   * seed_academy_guides(p_agency) дописывает гайды в инструменты любого агентства. Нужна только
--     триггеру trg_seed_academy_guides на agencies: он SECURITY DEFINER и работает от владельца.
--
-- Обе — SECURITY DEFINER: RLS их не останавливает, поэтому закрываем само право на вызов.
-- subscription_sweep в боевой базе закрыта 22.12.2026 этими же строками.
-- Повторный запуск безопасен.
begin;

revoke all on function public.subscription_sweep(integer) from public, anon, authenticated;
grant execute on function public.subscription_sweep(integer) to service_role;

revoke all on function public.seed_academy_guides(uuid) from public, anon, authenticated;
grant execute on function public.seed_academy_guides(uuid) to service_role;

commit;
