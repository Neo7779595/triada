-- Откат 20261213090000_bot_memory_per_profile: функция удаляется, права anon и authenticated — как были
-- (по умолчанию Supabase). Стёртые портреты и сводки не возвращаются: бот соберёт их заново.
begin;
drop function if exists public.bot_memory_forget_mixed();
grant all on public.bot_messages, public.bot_user_memory, public.tg_last_answer to anon, authenticated;
commit;
