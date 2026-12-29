-- Откат короткого логина: вход по полному адресу не затронут.
drop function if exists public.login_resolve(text, text);
drop table if exists public._login_tries;
