-- Откат 20261230100000_task_status_tg: бот перестаёт менять статусы, данные не меняются. Сначала верните прежний tg-webhook и tg-staff.
begin;
drop function if exists public.task_status_tg(uuid, text, text, text, uuid);
drop function if exists public.task_card_tg(uuid, text);
commit;
