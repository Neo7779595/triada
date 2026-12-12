-- Откат 20261212030000_planner_col_time.sql — только вручную: настройки «застряла через N дней» и
-- «показывать сделанные за N дней» пропадут. Кабинет без этих полей отметок не ставит, сделанные прячет как раньше (14 дней),
-- блок в окне «Автоматизация» показывает неактивным.
-- Если применена 20261212040000_planner_tg_stale — сначала её откат (supabase/rollback/20261212040000_planner_tg_stale.down.sql):
-- её planner_tg_claim() читает stale_days, и без поля утренняя сводка и «скоро срок» в Telegram перестанут уходить.
begin;
set local lock_timeout = '3s';
alter table public.planner_columns drop constraint if exists planner_columns_stale_days_ok;
alter table public.planner_columns drop constraint if exists planner_columns_done_days_ok;
alter table public.planner_columns drop column if exists stale_days;
alter table public.planner_columns drop column if exists done_days;
commit;
