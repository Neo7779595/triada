-- Откат 20261229200000_kpi_ltv.sql. Сначала удаляем цели с деньгами: без ограничения их суммы увидело бы всё агентство.
begin;
set local lock_timeout = '3s';
drop trigger if exists kpi_money_period_guard on public.kpi_periods;
drop trigger if exists kpi_money_key_guard on public.kpi_targets;
drop function if exists public.kpi_money_period_guard();
drop function if exists public.kpi_money_key_guard();
delete from public.kpi_targets where metric_key ~ '^(ltv$|fin_)';
drop policy if exists ktgt_money_s on public.kpi_targets;
drop policy if exists ktgt_money_i on public.kpi_targets;
drop policy if exists ktgt_money_u on public.kpi_targets;
drop policy if exists ktgt_money_d on public.kpi_targets;
drop function if exists public.kpi_ltv(uuid[], date);
drop function if exists public.kpi_money_ok(text, text, uuid, boolean);
drop function if exists public.kpi_ltv_all();
commit;
