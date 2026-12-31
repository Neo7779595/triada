-- «Мониторинг»: убрать статистику того, что уже удалено (просьба владельца 31.12.2026: пробные ссылки удалены, а их цифры остались).
-- link_act 'erase' теперь берёт и удалённое: ссылку, QR-код, место. Остальные действия — как были, вызов тот же.
-- link_gone — что удалено и чья статистика ещё лежит: список для окна «Удалённые ссылки». Только тем, кто может менять; клиенту — отказ.
-- Стёртое не оживает: ссылка остаётся удалённой, её код занят навсегда. Из итогов оно уходит сразу (_links_seen и _link_scope стёртое не видят),
-- сами переходы и готовые дни уберёт ночная уборка (_link_tidy).
begin;
set local lock_timeout = '3s';

create or replace function public.link_act(p_kind text, p_ids uuid[], p_act text) returns integer language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare k integer;
begin
  if coalesce(p_kind, '') not in ('link', 'place') or coalesce(p_act, '') not in ('pause', 'resume', 'delete', 'erase') or coalesce(cardinality(p_ids), 0) not between 1 and 500 then raise exception 'link:act'; end if;
  if exists (select 1 from public._links_seen() v join public.link_places m on m.link_id = v.id
              where (v.deleted_at is null or p_act = 'erase') and (case p_kind when 'link' then v.id else m.id end) = any (p_ids) and not public._link_can_edit(v.project_id)) then raise exception 'link:denied' using errcode = '42501'; end if;
  if p_act = 'erase' then      -- удалено раньше — день удаления не меняем
    if p_kind = 'link' then
      update public.links l set deleted_at = coalesce(l.deleted_at, now()), erased = true, updated_at = now() where l.id = any (p_ids) and not l.erased and l.id in (select v.id from public._links_seen() v);
    else
      update public.link_places m set deleted_at = coalesce(m.deleted_at, now()), erased = true where m.id = any (p_ids) and not m.main and not m.erased and m.link_id in (select v.id from public._links_seen() v);
    end if;
  elsif p_kind = 'link' then
    update public.links l set paused = case p_act when 'pause' then true when 'resume' then false else l.paused end, deleted_at = case p_act when 'delete' then now() else l.deleted_at end, updated_at = now()
     where l.id = any (p_ids) and l.deleted_at is null and l.id in (select v.id from public._links_visible() v);
  else
    update public.link_places m set paused = case p_act when 'pause' then true when 'resume' then false else m.paused end, deleted_at = case p_act when 'delete' then now() else m.deleted_at end
     where m.id = any (p_ids) and not m.main and m.deleted_at is null and m.link_id in (select v.id from public._links_visible() v);
  end if;
  get diagnostics k = row_count; if k = 0 then raise exception 'link:gone'; end if; return k;
end $$;

-- {project} | {agency: true} — удалённые ссылки и QR-коды; {link: id} — удалённые места живой ссылки. clicks — за всё время: убираем тоже за всё время.
create or replace function public.link_gone(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set plan_cache_mode = 'force_custom_plan' as $$
declare lk uuid := nullif(p->>'link', '')::uuid; prj uuid := nullif(p->>'project', '')::uuid; r jsonb;
begin
  if lk is not null then select l.project_id into prj from public._links_visible() l where l.id = lk; if not found then raise exception 'link:gone'; end if;
  elsif prj is null and not coalesce((p->>'agency')::boolean, false) then raise exception 'link:act'; end if;
  if not public._link_can_edit(prj) then raise exception 'link:denied' using errcode = '42501'; end if;
  with it as materialized (      -- удалённое целиком: ссылка со всеми её местами; удалённое место живой ссылки — само по себе
    select case when lk is null then l.id else m.id end as id, case when lk is null then l.name else m.name end as name, l.deleted_at as ld, m.deleted_at as md, m.n, m.main, m.kind, m.code
      from public._links_seen() l join public.link_places m on m.link_id = l.id
     where not m.erased and case when lk is not null then l.id = lk and m.deleted_at is not null else l.deleted_at is not null and l.project_id is not distinct from prj end),
  d as (select z.place, sum(z.k)::bigint k from public._link_daily((select coalesce(array_agg(it.n), '{}') from it), '2000-01-01', (now() at time zone 'Asia/Tashkent')::date, '{}') z group by 1)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'kind', x.kind, 'code', x.code, 'at', x.at, 'clicks', x.k) order by x.at desc, x.id), '[]') into r
    from (select it.id, it.name, max(it.kind) filter (where it.main or lk is not null) as kind, max(it.code) filter (where it.main or lk is not null) as code, max(case when lk is null then it.ld else it.md end) as at, coalesce(sum(d.k), 0)::bigint as k
            from it left join d on d.place = it.n group by 1, 2) x;
  return r;
end $$;
revoke all on function public.link_gone(jsonb), public.link_act(text, uuid[], text) from public, anon;
grant execute on function public.link_gone(jsonb), public.link_act(text, uuid[], text) to authenticated;

commit;

-- ─── Откат: supabase/rollback/20261231090000_link_erase.down.sql ───
