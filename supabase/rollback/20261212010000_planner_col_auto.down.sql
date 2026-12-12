-- Откат 20261212010000_planner_col_auto.sql — только вручную: правила автоматизации колонок пропадут.
-- Кабинет без поля automations автоматизацию просто не показывает.
begin;
set local lock_timeout = '3s';
alter table public.planner_columns drop constraint if exists planner_columns_auto_ok;
alter table public.planner_columns drop column if exists automations;
drop function if exists public.planner_auto_ok(jsonb);
commit;
