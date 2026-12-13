-- Откат 20261213030000_fin_envelopes: убирает конверты распределения. Заведённые агентствами конверты теряются;
-- закрытые месяцы (fin_months.distributed) хранят суммы по конвертам сами и остаются в базе.
-- Прежние доли в fin_settings миграция не трогала. Кабинет с конвертами без таблицы распределять не даст
-- (вкладка «Распределение» скажет, что конверты появятся после обновления базы), поэтому откатывать базу —
-- только вместе с кабинетом (откат слияния), не по отдельности.
begin;
set local lock_timeout = '3s';
drop table if exists public.fin_envelopes;
drop function if exists public.fin_env_check();
drop function if exists public.fin_env_owner_share();
drop function if exists public.fin_envelopes_seed();
commit;
