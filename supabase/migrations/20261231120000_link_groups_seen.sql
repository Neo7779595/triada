-- Группу, в которой человек не видит ни одного проекта, не показываем и по имени: в нём бывает название клиента.
-- Кому видны все проекты агентства, видит и пустые группы — их можно наполнить или удалить. Остальное как в 20261230180000.
create or replace function public.link_groups_get() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'lead', g.lead_id, 'projects', to_jsonb(x.ps)) order by g.idx, g.created_at), '[]')
    from public.link_groups g cross join lateral (select public._link_group_projects(g.id) as ps) x
   where g.agency_id = public.my_agency() and public.can_view('monitoring') and (cardinality(x.ps) > 0 or (select public.rls_scope_all())) $$;
