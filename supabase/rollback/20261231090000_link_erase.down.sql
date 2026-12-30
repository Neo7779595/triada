-- Откат 20261231090000_link_erase: link_act снова не трогает удалённое, списка удалённого нет. Уже стёртое не возвращается.
begin;
drop function if exists public.link_gone(jsonb);
create or replace function public.link_act(p_kind text, p_ids uuid[], p_act text) returns integer language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare k integer;
begin
  if coalesce(p_kind, '') not in ('link', 'place') or coalesce(p_act, '') not in ('pause', 'resume', 'delete', 'erase') or coalesce(cardinality(p_ids), 0) not between 1 and 500 then raise exception 'link:act'; end if;
  if exists (select 1 from public._links_visible() v join public.link_places m on m.link_id = v.id
              where (case p_kind when 'link' then v.id else m.id end) = any (p_ids) and not public._link_can_edit(v.project_id)) then raise exception 'link:denied' using errcode = '42501'; end if;
  if p_kind = 'link' then
    update public.links l set paused = case p_act when 'pause' then true when 'resume' then false else l.paused end, deleted_at = case when p_act in ('delete', 'erase') then now() else l.deleted_at end, erased = p_act = 'erase', updated_at = now()
     where l.id = any (p_ids) and l.deleted_at is null and l.id in (select v.id from public._links_visible() v);
  else
    update public.link_places m set paused = case p_act when 'pause' then true when 'resume' then false else m.paused end, deleted_at = case when p_act in ('delete', 'erase') then now() else m.deleted_at end, erased = p_act = 'erase'
     where m.id = any (p_ids) and not m.main and m.deleted_at is null and m.link_id in (select v.id from public._links_visible() v);
  end if;
  get diagnostics k = row_count; if k = 0 then raise exception 'link:gone'; end if; return k;
end $$;
commit;
