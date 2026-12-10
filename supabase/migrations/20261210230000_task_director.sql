-- Директор правит задачи. Кабинет показывает директору всё, как владельцу
-- (agIsOwner), и видит он все проекты (can_bypass_project_scope), а RPC задач
-- пускали его только с флагом «Проекты → Редактирование»: кнопки были, а
-- сохранение падало с no_edit_permission. Теперь директор — как владелец:
-- создаёт, правит и удаляет задачи своего агентства.
--
-- Заодно delete_project_task: в нём оставались те же дыры, что закрыты в
-- 20261210210000 для правки и создания, — у проекта без ответственного право
-- было NULL, и `if not NULL` пропускал удаление любым профилем агентства, даже
-- клиентом; профиль без агентства проходил проверку агентства; уволенный и
-- клиент с флагом projects.edit удаляли задачи. Теперь те же правила, что у правки.
-- Тела update/create — из 20261210220000_task_description.sql, отличие только
-- в директоре.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.update_project_task(task_id uuid, patch jsonb)
 returns setof project_tasks
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid; v_agency uuid; v_role text; v_project_agency uuid; v_project_lead uuid;
  v_project_leads jsonb; v_is_lead boolean; v_perm_edit boolean; v_project_id uuid;
  v_director boolean;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select role, agency_id, coalesce(is_director, false) into v_role, v_agency, v_director
    from profiles where id = v_uid and archived_at is null;
  if v_role is null then raise exception 'no_profile'; end if;
  if v_role = 'client' then raise exception 'no_edit_permission'; end if;

  select project_id into v_project_id from project_tasks where id = task_id;
  if v_project_id is null then raise exception 'task_not_found'; end if;

  select agency_id, lead_id, leads into v_project_agency, v_project_lead, v_project_leads
    from projects where id = v_project_id;
  if v_project_agency is null then raise exception 'project_not_found'; end if;
  if v_role <> 'superadmin' and v_project_agency is distinct from v_agency then
    raise exception 'wrong_agency';
  end if;

  v_is_lead := coalesce(v_project_lead = v_uid, false) or coalesce(v_project_leads @> to_jsonb(v_uid::text), false);

  -- директор правит задачи, как владелец: кабинет и так показывает ему всё
  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead or v_director
    or coalesce(((select permissions from profiles where id = v_uid) #>> array['projects','edit'])::boolean, false), false);
  -- вне своей области проекта права правки нет; путь исполнителя ниже остаётся
  if v_perm_edit and v_role not in ('superadmin','agency_owner') and not coalesce(public.can_see_project(v_project_id), false) then
    v_perm_edit := false;
  end if;

  -- assignee может двигать статус/таймеры/подзадачи + прикреплять материалы к своей задаче.
  -- review_by / review_kind в этом же списке: на утверждение задачу отправляет
  -- именно исполнитель, и он же указывает, кто проверяет.
  if not v_perm_edit then
    declare
      v_assignee uuid;
      v_assignees jsonb;
      v_only_own_fields boolean;
    begin
      select assignee_id, assignees into v_assignee, v_assignees from project_tasks where id = task_id;
      -- исполнитель — первый (assignee_id) или любой из assignees; у задачи без
      -- исполнителя таких нет, и править её без права правки нельзя
      if v_assignee is distinct from v_uid and not coalesce(v_assignees @> to_jsonb(v_uid::text), false) then
        raise exception 'no_edit_permission';
      end if;
      v_only_own_fields := (
        (select bool_and(k in ('status','time_spent','timer_started','review_spent','review_started','completed_at','subtasks','attachments','review_by','review_kind'))
         from jsonb_object_keys(patch) k)
      );
      if not v_only_own_fields then raise exception 'assignee_can_only_change_status_and_timers'; end if;
    end;
  end if;

  -- Проверяющий должен быть из того же агентства: иначе ссылкой на чужой профиль
  -- можно было бы отправить уведомление за пределы своей команды.
  if patch ? 'review_by' and nullif(patch->>'review_by','') is not null then
    if not exists (select 1 from profiles pr where pr.id = (patch->>'review_by')::uuid and pr.agency_id = v_project_agency) then
      raise exception 'review_by_wrong_agency';
    end if;
  end if;

  -- Исполнители: список — только массивом; новые — только из агентства проекта.
  -- Уже стоящих не перепроверяем, чтобы давний исполнитель не мешал сохранению.
  if patch ? 'assignees' and jsonb_typeof(patch->'assignees') not in ('array','null') then
    raise exception 'assignees_not_array';
  end if;
  if (patch ? 'assignee_id' and nullif(patch->>'assignee_id','') is not null
        and (patch->>'assignee_id')::uuid is distinct from (select t.assignee_id from project_tasks t where t.id = task_id)
        and not exists (select 1 from profiles pr where pr.id = (patch->>'assignee_id')::uuid and pr.agency_id = v_project_agency))
     or (jsonb_typeof(patch->'assignees') = 'array' and exists (
        select 1 from jsonb_array_elements_text(patch->'assignees') a
        where not coalesce((select t.assignees from project_tasks t where t.id = task_id) @> to_jsonb(a), false)
          and not exists (select 1 from profiles pr where pr.id::text = a and pr.agency_id = v_project_agency))) then
    raise exception 'assignee_wrong_agency';
  end if;

  -- Этап — только этого же проекта: иначе задачу можно было бы привязать к чужому этапу.
  if patch ? 'stage_id' and nullif(patch->>'stage_id','') is not null then
    if not exists (select 1 from project_stages s where s.id = (patch->>'stage_id')::uuid and s.project_id = v_project_id) then
      raise exception 'stage_wrong_project';
    end if;
  end if;

  return query
  update project_tasks set
    status = coalesce(nullif(patch->>'status',''), status),
    title = coalesce(nullif(patch->>'title',''), title),
    stage_id = case when patch ? 'stage_id'
                    then nullif(patch->>'stage_id','')::uuid
                    else stage_id end,
    assignee_id = case when patch ? 'assignee_id'
                       then nullif(patch->>'assignee_id','')::uuid
                       else assignee_id end,
    -- полный состав исполнителей; assignee_id остаётся первым из него
    assignees = case when patch ? 'assignees'
                     then (case when jsonb_typeof(patch->'assignees') = 'array' then patch->'assignees' else '[]'::jsonb end)
                     else assignees end,
    due_date = case when patch ? 'due_date'
                    then nullif(patch->>'due_date','')::date
                    else due_date end,
    due_time = case when patch ? 'due_time'
                    then nullif(patch->>'due_time','')
                    else due_time end,
    time_spent = case when patch ? 'time_spent'
                      then coalesce((patch->>'time_spent')::int, time_spent)
                      else time_spent end,
    timer_started = case when patch ? 'timer_started'
                          then nullif(patch->>'timer_started','')::timestamptz
                          else timer_started end,
    review_spent = case when patch ? 'review_spent'
                        then coalesce((patch->>'review_spent')::bigint, review_spent)
                        else review_spent end,
    review_started = case when patch ? 'review_started'
                          then nullif(patch->>'review_started','')::timestamptz
                          else review_started end,
    review_by = case when patch ? 'review_by'
                     then nullif(patch->>'review_by','')::uuid
                     else review_by end,
    review_kind = case when patch ? 'review_kind'
                       then nullif(patch->>'review_kind','')
                       else review_kind end,
    completed_at = case when patch ? 'completed_at'
                        then nullif(patch->>'completed_at','')::timestamptz
                        else completed_at end,
    subtasks = case when patch ? 'subtasks' then coalesce(patch->'subtasks', subtasks) else subtasks end,
    difficulty = case when patch ? 'difficulty' then nullif(patch->>'difficulty','') else difficulty end,
    priority = case when patch ? 'priority' then nullif(patch->>'priority','') else priority end,
    attachments = case when patch ? 'attachments' then coalesce(patch->'attachments', attachments) else attachments end,
    description = case when patch ? 'description' then nullif(patch->>'description','') else description end
  where id = task_id
  returning *;
end;
$function$;

-- Создание задачи — то же право директору.
create or replace function public.create_project_task(payload jsonb)
 returns setof project_tasks
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid; v_agency uuid; v_project_agency uuid; v_project_lead uuid;
  v_project_leads jsonb; v_role text; v_perm_edit boolean; v_is_lead boolean; v_project_id uuid;
  v_director boolean;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select role, agency_id, coalesce(is_director, false) into v_role, v_agency, v_director
    from profiles where id = v_uid and archived_at is null;
  if v_role is null then raise exception 'no_profile'; end if;
  if v_role = 'client' then raise exception 'no_edit_permission'; end if;
  v_project_id := (payload->>'project_id')::uuid;
  select agency_id, lead_id, leads into v_project_agency, v_project_lead, v_project_leads
    from projects where id = v_project_id;
  if v_project_agency is null then raise exception 'project_not_found'; end if;
  if v_role <> 'superadmin' and v_project_agency is distinct from v_agency then
    raise exception 'wrong_agency';
  end if;
  if v_role not in ('superadmin','agency_owner') and not coalesce(public.can_see_project(v_project_id), false) then
    raise exception 'project_out_of_scope';
  end if;
  v_is_lead := coalesce(v_project_lead = v_uid, false) or coalesce(v_project_leads @> to_jsonb(v_uid::text), false);
  -- директор правит задачи, как владелец: кабинет и так показывает ему всё
  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead or v_director
    or coalesce(((select permissions from profiles where id = v_uid) #>> array['projects','edit'])::boolean, false), false);
  if not v_perm_edit then raise exception 'no_edit_permission'; end if;
  if payload ? 'assignees' and jsonb_typeof(payload->'assignees') not in ('array','null') then
    raise exception 'assignees_not_array';
  end if;
  if (nullif(payload->>'assignee_id','') is not null
        and not exists (select 1 from profiles pr where pr.id = (payload->>'assignee_id')::uuid and pr.agency_id = v_project_agency))
     or (jsonb_typeof(payload->'assignees') = 'array' and exists (
        select 1 from jsonb_array_elements_text(payload->'assignees') a
        where not exists (select 1 from profiles pr where pr.id::text = a and pr.agency_id = v_project_agency))) then
    raise exception 'assignee_wrong_agency';
  end if;
  if nullif(payload->>'stage_id','') is not null then
    if not exists (select 1 from project_stages s where s.id = (payload->>'stage_id')::uuid and s.project_id = v_project_id) then
      raise exception 'stage_wrong_project';
    end if;
  end if;
  return query
  insert into project_tasks (project_id, stage_id, title, status, assignee_id, assignees, due_date, due_time, idx, subtasks, difficulty, priority, timer_started, review_started, attachments, created_by, description)
  values (
    v_project_id,
    nullif(payload->>'stage_id','')::uuid,
    coalesce(payload->>'title',''),
    coalesce(payload->>'status','wait'),
    nullif(payload->>'assignee_id','')::uuid,
    case when jsonb_typeof(payload->'assignees') = 'array' then payload->'assignees' else '[]'::jsonb end,
    nullif(payload->>'due_date','')::date,
    nullif(payload->>'due_time',''),
    coalesce((payload->>'idx')::int, 0),
    coalesce(payload->'subtasks','[]'::jsonb),
    nullif(payload->>'difficulty',''),
    nullif(payload->>'priority',''),
    nullif(payload->>'timer_started','')::timestamptz,
    nullif(payload->>'review_started','')::timestamptz,
    coalesce(payload->'attachments','[]'::jsonb),
    v_uid,                                           -- автор — всегда тот, кто создаёт
    nullif(payload->>'description','')
  )
  returning *;
end;
$function$;

create or replace function public.delete_project_task(task_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid; v_agency uuid; v_role text; v_project_agency uuid; v_project_lead uuid;
  v_project_leads jsonb; v_is_lead boolean; v_perm_edit boolean; v_project_id uuid;
  v_director boolean;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select role, agency_id, coalesce(is_director, false) into v_role, v_agency, v_director
    from profiles where id = v_uid and archived_at is null;
  if v_role is null then raise exception 'no_profile'; end if;
  if v_role = 'client' then raise exception 'no_edit_permission'; end if;
  select project_id into v_project_id from project_tasks where id = task_id;
  if v_project_id is null then return; end if;
  select agency_id, lead_id, leads into v_project_agency, v_project_lead, v_project_leads
    from projects where id = v_project_id;
  if v_role <> 'superadmin' and v_project_agency is distinct from v_agency then
    raise exception 'wrong_agency';
  end if;
  v_is_lead := coalesce(v_project_lead = v_uid, false) or coalesce(v_project_leads @> to_jsonb(v_uid::text), false);
  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead or v_director
    or coalesce(((select permissions from profiles where id = v_uid) #>> array['projects','edit'])::boolean, false), false);
  if v_perm_edit and v_role not in ('superadmin','agency_owner') and not coalesce(public.can_see_project(v_project_id), false) then
    v_perm_edit := false;
  end if;
  if not v_perm_edit then raise exception 'no_edit_permission'; end if;
  delete from project_tasks where id = task_id;
end;
$function$;

commit;

-- ─── Откат (вручную) ─────────────────────────────────────────────────────
-- supabase/rollback/20261210230000_task_director.down.sql
