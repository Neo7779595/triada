-- Память бота — по профилю, а не по аккаунту Telegram (2026-12-13). Сначала функция tg-webhook, потом эта миграция.
--
-- Бот держал историю (bot_messages) и портрет со сводкой (bot_user_memory, строка на tg_id) по Telegram. После
-- перепривязки Telegram к другому профилю новый профиль получал переписку и портрет прежнего: владелец на «какие
-- у меня задачи» получил задачи директора, чей это был Telegram. tg-webhook (memory.mjs) теперь читает историю
-- и портрет по паре Telegram + профиль. Но строки, испорченные раньше, уже помечены новым профилем, а внутри —
-- портрет и сводка, собранные из переписки прежнего (и, до фильтра meta.fin, иногда со словами о деньгах).
--   bot_memory_forget_mixed() — портрет и сводку стереть у тех Telegram, где в истории есть сообщения другого
--   профиля. История не трогается; счётчик остаётся. Портрет собирается заново через несколько сообщений.
--   Повторный запуск не падает; он снова сотрёт портреты этих Telegram — это дёшево.
-- Таблицы бота читает и пишет только ключ службы: RLS включён и без политик, но права anon и authenticated
-- (по умолчанию Supabase — все, включая TRUNCATE, на который RLS не действует) снимаются.
-- Откат: supabase/rollback/20261213090000_bot_memory_per_profile.down.sql.
begin;
set local lock_timeout = '3s';

create or replace function public.bot_memory_forget_mixed() returns integer
language sql security definer set search_path to 'public' as $$
  with f as (
    update public.bot_user_memory m set profile = '{}'::jsonb, summary = null
    where (m.profile <> '{}'::jsonb or m.summary is not null)
      and exists (select 1 from public.bot_messages b
                  where b.tg_id = m.tg_id and b.profile_id is not null and b.profile_id is distinct from m.profile_id)
    returning 1)
  select count(*)::integer from f $$;
revoke all on function public.bot_memory_forget_mixed() from public, anon, authenticated;
grant execute on function public.bot_memory_forget_mixed() to service_role;

select public.bot_memory_forget_mixed();

revoke all on public.bot_messages, public.bot_user_memory, public.tg_last_answer from anon, authenticated;

commit;
