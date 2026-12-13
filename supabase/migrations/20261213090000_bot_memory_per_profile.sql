-- Память бота — по профилю, а не по аккаунту Telegram (2026-12-13). Сначала функция tg-webhook, потом эта миграция.
--
-- Бот держал историю (bot_messages) и портрет со сводкой (bot_user_memory, строка на tg_id) по Telegram. После
-- перепривязки Telegram к другому профилю новый профиль получал переписку и портрет прежнего: владелец на «какие
-- у меня задачи» получил задачи директора, чей это был Telegram. tg-webhook (memory.mjs) теперь читает историю
-- и портрет по паре Telegram + профиль. Но строки, испорченные раньше, уже помечены новым профилем, а внутри —
-- портрет и сводка, собранные из переписки прежнего (и, до фильтра meta.fin, иногда со словами о деньгах).
--   bot_memory_forget_all() — стереть портреты и сводки у всех. Отличить испорченные по истории нельзя надёжно:
--   bot_messages.profile_id удаляется каскадом вместе с профилем (в бою ON DELETE CASCADE), и сообщения
--   прежнего профиля могли уже пропасть. История не трогается; счётчик остаётся. Портрет бот собирает заново
--   через несколько сообщений — это дёшево. Повторный запуск не падает (снова сотрёт собранные портреты).
-- Таблицы бота читает и пишет только ключ службы: RLS включён и без политик, но права anon и authenticated
-- (по умолчанию Supabase — все, включая TRUNCATE, на который RLS не действует) снимаются.
-- Откат: supabase/rollback/20261213090000_bot_memory_per_profile.down.sql.
begin;
set local lock_timeout = '3s';

create or replace function public.bot_memory_forget_all() returns integer
language sql security definer set search_path to 'public' as $$
  with f as (
    update public.bot_user_memory m set profile = '{}'::jsonb, summary = null
    where m.profile <> '{}'::jsonb or m.summary is not null
    returning 1)
  select count(*)::integer from f $$;
revoke all on function public.bot_memory_forget_all() from public, anon, authenticated;
grant execute on function public.bot_memory_forget_all() to service_role;

select public.bot_memory_forget_all();

revoke all on public.bot_messages, public.bot_user_memory, public.tg_last_answer from anon, authenticated;

commit;
