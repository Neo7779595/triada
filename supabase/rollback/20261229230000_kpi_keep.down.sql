-- Откат 20261229230000_kpi_keep: KPI на продление перестаёт считаться, цели остаются в базе. Журнал правок договора удаляется.
begin;
drop trigger if exists trg_log_contract_end on public.project_contracts;
drop function if exists public.log_contract_end();
drop function if exists public.kpi_keep(uuid[], date, date);
drop function if exists public.project_since();
drop table if exists public.project_contract_log;
commit;
