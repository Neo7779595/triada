-- Откат 20261229210000_kpi_goal_period: периоды снова создают руководитель и тот, кто вправе их закрывать. Созданные остаются.
begin;
drop policy if exists kper_insert_goal on public.kpi_periods;
drop function if exists public.kpi_start_known(date);
drop function if exists public.kpi_sets_goals();
commit;
