-- Откат 20261211050000_agencies_secret_columns.sql: снова отдаёт кабинету пароль владельца
-- и токен бота — только вместе с заменой пароля владельца.
grant select on public.agencies to anon, authenticated;
