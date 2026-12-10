-- Откат миграции 20261210230000_task_director.sql — только вручную и только при поломке:
--   1) заново применить supabase/migrations/20261210220000_task_description.sql
--      (update/create вернутся к телам без директора);
--   2) выполнить этот файл — delete_project_task вернётся к телу с боевой базы
--      на 2026-12-10. ВНИМАНИЕ: вместе с ним вернутся дыры в правах на удаление.
-- Этот каталог не входит в supabase/migrations и сам не применяется.

begin;
set local lock_timeout = '3s';

CREATE OR REPLACE FUNCTION public.delete_project_task(task_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid;
  v_agency uuid;
  v_role text;
  v_project_agency uuid;
  v_project_lead uuid;
  v_project_leads jsonb;
  v_is_lead boolean;
  v_perm_edit boolean;
  v_project_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select role, agency_id into v_role, v_agency from profiles where id = v_uid;
  if v_role is null then raise exception 'no_profile'; end if;
  select project_id into v_project_id from project_tasks where id = task_id;
  if v_project_id is null then return; end if;
  select agency_id, lead_id, leads into v_project_agency, v_project_lead, v_project_leads
    from projects where id = v_project_id;
  if v_role <> 'superadmin' and v_project_agency <> v_agency then
    raise exception 'wrong_agency';
  end if;
  v_is_lead := (v_project_lead = v_uid) or coalesce(v_project_leads @> to_jsonb(v_uid::text), false);
  v_perm_edit := (v_role in ('superadmin','agency_owner')) or v_is_lead
    or coalesce(((select permissions from profiles where id = v_uid) #>> array['projects','edit'])::boolean, false);
  if not v_perm_edit then raise exception 'no_edit_permission'; end if;
  delete from project_tasks where id = task_id;
end;
$function$;

commit;
