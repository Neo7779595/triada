-- Откат 20261215100000_planner_directions_active_limit: лимит 50 снова считает и архивные направления,
-- руководителю снова можно удалить направление насовсем (тело и права — как в 20261214100000_planner_ops_core).
begin;

create or replace function public.planner_directions_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.planner_directions d where d.agency_id = new.agency_id) >= 50 then
    raise exception 'planner_too_many_directions';
  end if;
  if tg_op = 'UPDATE' and new.agency_id is distinct from old.agency_id then raise exception 'planner_direction_agency_fixed'; end if;
  return new;
end $$;
revoke all on function public.planner_directions_guard() from public, anon, authenticated;

grant delete on public.planner_directions to authenticated;

commit;
