-- Откат 20261213090000_bot_memory_per_profile: функция удаляется. Права anon и authenticated на таблицы бота не
-- возвращаются: кабинет к ним не обращается, обе функции (tg-webhook, tg-client) ходят ключом службы, а прежние
-- права (ALL, включая TRUNCATE, на который RLS не действует) позволяли стереть историю бота публичным ключом.
-- Прежнее состояние — небезопасно, только если без него что-то сломалось:
--   grant all on public.bot_messages, public.bot_user_memory, public.tg_last_answer to anon, authenticated;
-- Стёртые портреты и сводки не возвращаются: бот соберёт их заново.
begin;
drop function if exists public.bot_memory_forget_all();
commit;
