-- Откат 20261230180000_link_monitoring. ВНИМАНИЕ: удаляет ссылки, QR-коды и всю статистику переходов; напечатанные коды перестают вести.
-- Нужна только остановка — сначала снимите копию таблиц links, link_places, link_clicks, link_designs, link_groups.
begin;
do $$ begin
  if to_regclass('cron.job') is not null then perform cron.unschedule(jobid) from cron.job where jobname = 'link-roll'; end if;
end $$;
drop table if exists public.link_clicks, public.link_days, public.link_people, public.link_pulse, public.link_places, public.links, public.link_designs, public.link_groups, public._link_salts, public._link_gone, public._link_roll cascade;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like '\_link\_%' or p.proname = '_links_visible' or p.proname like 'link\_%') loop
    execute format('drop function if exists %s cascade', f);
  end loop;
end $$;
update public.projects set client_views = client_views - 'monitoring' where client_views ? 'monitoring';
commit;
