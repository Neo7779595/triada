-- Сначала выключить функцию tg-login (или вернуть прежнюю), потом этот файл. Уже открытые сессии и кнопку меню бота он не трогает.
-- Откат входа из Telegram: связи удаляются, люди входят по паролю, как раньше.
drop trigger if exists trg_tg_login_archive on public.profiles;
drop function if exists public._tg_login_on_archive(), public.tg_login_take(text), public.tg_login_ask(uuid, text, text), public.tg_login_link(uuid, text, text, text), public.tg_login_forget(text), public._tg_login_user(uuid);
drop table if exists public._tg_login_codes, public._tg_logins;
delete from vault.secrets where name = 'fn:tg-login';
