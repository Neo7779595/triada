-- Откат 20261212030000_planner_col_time.sql — только вручную: настройки «застряла через N дней» и
-- «показывать сделанные за N дней» пропадут. Кабинет без этих полей отметок не ставит, сделанные прячет как раньше (14 дней),
-- блок в окне «Автоматизация» показывает неактивным.
begin;
set local lock_timeout = '3s';
alter table public.planner_columns drop constraint if exists planner_columns_stale_days_ok;
alter table public.planner_columns drop constraint if exists planner_columns_done_days_ok;
alter table public.planner_columns drop column if exists stale_days;
alter table public.planner_columns drop column if exists done_days;
commit;
