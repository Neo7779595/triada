-- Откат 20261212020000_planner_col_gates.sql — только вручную: условия входа колонок пропадут.
-- Кабинет без поля gates условия не проверяет и блок в окне показывает неактивным.
begin;
set local lock_timeout = '3s';
alter table public.planner_columns drop constraint if exists planner_columns_gates_ok;
alter table public.planner_columns drop column if exists gates;
commit;
