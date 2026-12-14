-- Откат 20261214120000_tg_outbox_read: журнал Telegram снова читает всё агентство.
begin;
drop policy if exists tg_outbox_read on public.telegram_outbox;
create policy tg_outbox_read on public.telegram_outbox for select using ((agency_id = (select public.my_agency())) or (select public.is_super()));
commit;
