-- Откат 20261212090000_fin_snapshots_access.sql — только вручную: возвращает прежние правила
-- (историю читает и меняет любой вошедший агентства, включая клиентов). Права анонима не возвращаем.
begin;
set local lock_timeout = '3s';
drop policy if exists fin_snap_read on public.fin_snapshots;
drop policy if exists fin_snap_insert on public.fin_snapshots;
drop policy if exists fin_snap_update on public.fin_snapshots;
drop policy if exists fin_snap_super_all on public.fin_snapshots;
drop policy if exists fin_snap_write on public.fin_snapshots;
create policy fin_snap_read on public.fin_snapshots for select
  using ((agency_id = (select public.my_agency())) or (select public.is_super()));
create policy fin_snap_write on public.fin_snapshots for all
  using (agency_id = (select public.my_agency())) with check (agency_id = (select public.my_agency()));
commit;
