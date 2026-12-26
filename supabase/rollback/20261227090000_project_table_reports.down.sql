-- Откат 20261227090000_project_table_reports. Отчёты у клиентов пропадут, дашборды останутся.
begin;
drop table if exists public.project_table_reports;
drop function if exists public.project_table_reports_stamp();
commit;
