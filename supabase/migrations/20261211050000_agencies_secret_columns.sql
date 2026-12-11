-- Агентства: пароль владельца, его логин, токен бота агентства и чат владельца
-- в Telegram — больше не читаются из кабинета.
--
-- Строку агентства по правилам доступа видит каждый его участник — и сотрудник,
-- и клиент (agencies_member_read: id = my_agency()). А права на чтение у ролей
-- anon/authenticated были на всю таблицу, поэтому любой клиент агентства мог
-- прочитать пароль владельца открытым текстом. Эти колонки нужны только
-- служебным функциям (мини-приложение, оплата) — они ходят ключом service_role.
--
-- Как устроено: чтение таблицы целиком у anon/authenticated снято, выдано
-- поколоночно — на все колонки, кроме четырёх скрытых.
-- ⚠ Новая колонка agencies теперь не видна кабинету, пока миграция её не выдаст:
--   grant select (новая_колонка) on public.agencies to anon, authenticated;
-- Тест tests/db/test_secrets_agencies.sql упадёт, если колонку забыли выдать.

do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'agencies'
    and column_name not in ('access_pass', 'access_login', 'tg_bot_token', 'tg_owner_chat');
  execute 'revoke select on public.agencies from anon, authenticated';
  execute format('grant select (%s) on public.agencies to anon, authenticated', cols);
end $$;
