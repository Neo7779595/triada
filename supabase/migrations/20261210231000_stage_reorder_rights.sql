-- Порядок этапов: та же NULL-дыра, что закрыта в правке и удалении задач.
-- У проекта без ответственного (пустой lead_id) право правки вычислялось в
-- NULL, и `if not v_perm_edit` не срабатывал — переставить этапы мог любой
-- профиль агентства, даже клиент; профиль без агентства проходил проверку
-- агентства. Теперь: клиент и уволенный — нет, агентство через is distinct from,
-- право правки — true/false, и только в проектах, которые сотрудник видит.
-- Остальное тело — без изменений (сверено с боевой базой 2026-12-10).

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.reorder_project_stages(p_project uuid, p_ids uuid[])
 returns setof project_stages
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid; v_agency uuid; v_role text;
  v_project_agency uuid; v_project_lead uuid; v_project_leads jsonb;
  v_is_lead boolean; v_perm_edit boolean;
  v_n int; v_off int;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select role, agency_id into v_role, v_agency from profiles where id = v_uid and archived_at is null;
  if v_role is null then raise exception 'no_profile'; end if;
  if v_role = 'client' then raise exception 'no_edit_permission'; end if;

  select agency_id, lead_id, leads into v_project_agency, v_project_lead, v_project_leads
    from projects where id = p_project;
  if v_project_agency is null then raise exception 'project_not_found'; end if;
  if v_role <> 'superadmin' and v_project_agency is distinct from v_agency then
    raise exception 'wrong_agency';
  end if;

  v_is_lead := coalesce(v_project_lead = v_uid, false) or coalesce(v_project_leads @> to_jsonb(v_uid::text), false);
  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead
    or coalesce(((select permissions from profiles where id = v_uid) #>> array['projects','edit'])::boolean, false), false);
  if v_perm_edit and v_role not in ('superadmin','agency_owner') and not coalesce(public.can_see_project(p_project), false) then
    v_perm_edit := false;
  end if;
  if not v_perm_edit then raise exception 'no_edit_permission'; end if;

  -- Порядок принимается только как полная перестановка этапов ЭТОГО проекта.
  -- Иначе чужим этапом можно было бы занять номер в соседнем проекте.
  if p_ids is null or array_length(p_ids, 1) is null then raise exception 'empty_order'; end if;
  if (select count(distinct id) from unnest(p_ids) id) <> array_length(p_ids, 1) then
    raise exception 'duplicate_ids';
  end if;
  if exists (
    select 1 from unnest(p_ids) id
    where id not in (select s.id from project_stages s where s.project_id = p_project)
  ) then raise exception 'stage_not_in_project'; end if;
  select count(*) into v_n from project_stages where project_id = p_project;
  if v_n <> array_length(p_ids, 1) then raise exception 'order_incomplete'; end if;

  -- UNIQUE(project_id, idx) проверяется построчно, поэтому прямая перестановка
  -- 0 → 1 столкнулась бы с ещё не перенумерованным соседом. Сдвигаем весь
  -- проект в заведомо свободный диапазон и раскладываем заново.
  select coalesce(max(idx), 0) - coalesce(min(idx), 0) + 1000001 into v_off
    from project_stages where project_id = p_project;
  update project_stages set idx = idx + v_off where project_id = p_project;

  update project_stages s set idx = v.ord
    from (select u.id, (u.ord - 1)::int as ord from unnest(p_ids) with ordinality as u(id, ord)) v
   where s.id = v.id and s.project_id = p_project;

  return query select * from project_stages where project_id = p_project order by idx;
end;
$function$;

commit;

-- Откат: supabase/rollback/20261210231000_stage_reorder_rights.down.sql
-- (прежнее тело с боевой базы; вместе с ним вернётся дыра).
