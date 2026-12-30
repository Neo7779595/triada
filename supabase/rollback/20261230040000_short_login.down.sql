-- Откат короткого логина: вход по полному адресу не затронут.
drop function if exists public.login_resolve(text, text);
drop table if exists public._login_tries;
drop trigger if exists trg_login_id on public.profiles;
drop function if exists public._login_id_trg();
drop function if exists public._login_id_new(uuid);
drop function if exists public.my_login_id(uuid);
drop function if exists public.login_free(text);
drop table if exists public._login_ids;
