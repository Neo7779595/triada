-- Откат 20261230140000_yt_search: поиск YouTube в «Инструментах» перестанет отвечать, карточки не задеты.
begin;
drop function if exists public.yt_take(uuid, text, integer, integer), public.yt_back(uuid);
drop table if exists public.yt_cache, public.yt_use;
commit;
