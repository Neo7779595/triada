-- Откат 20261231120000_link_groups_seen: прежняя link_groups_get, как в 20261230180000
create or replace function public.link_groups_get() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'lead', g.lead_id, 'projects', to_jsonb(public._link_group_projects(g.id))) order by g.idx, g.created_at), '[]')
    from public.link_groups g where g.agency_id = public.my_agency() and public.can_view('monitoring') $$;
