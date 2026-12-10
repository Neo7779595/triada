-- Задача без этапа. Создать её можно было и раньше (stage_id в базе
-- необязателен), а вот убрать этап у существующей задачи — нет:
-- update_project_task брал stage_id через coalesce(..., stage_id), и пустое
-- значение молча оставляло старый этап. Теперь как у срока и исполнителя:
-- ключ stage_id в правке есть — ставим его значение (пустое — «без этапа»);
-- ключа нет — этап не трогаем. Этап можно поставить только из этого же проекта.
--
-- Заодно закрыта дыра в правах. У проекта без ответственного (lead_id пуст)
-- «ответственный ли я» вычислялось в NULL, и всё право правки становилось
-- NULL; проверка `if not v_perm_edit` на NULL не срабатывает — сотрудник без
-- права правки мог менять у таких задач любые поля. Теперь NULL — это «нет».
-- Остальное тело функции — без изменений (сверено с боевой базой 2026-12-10).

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
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select role, agency_id into v_role, v_agency from profiles where id = v_uid;
  if v_role is null then raise exception 'no_profile'; end if;

  select project_id into v_project_id from project_tasks where id = task_id;
  if v_project_id is null then raise exception 'task_not_found'; end if;

  select agency_id, lead_id, leads into v_project_agency, v_project_lead, v_project_leads
    from projects where id = v_project_id;
  if v_project_agency is null then raise exception 'project_not_found'; end if;
  if v_role <> 'superadmin' and v_project_agency <> v_agency then
    raise exception 'wrong_agency';
  end if;

  v_is_lead := coalesce(v_project_lead = v_uid, false) or coalesce(v_project_leads @> to_jsonb(v_uid::text), false);

  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead
    or coalesce(((select permissions from profiles where id = v_uid) #>> array['projects','edit'])::boolean, false), false);

  -- assignee может двигать статус/таймеры/подзадачи + прикреплять материалы к своей задаче.
  -- review_by / review_kind в этом же списке: на утверждение задачу отправляет
  -- именно исполнитель, и он же указывает, кто проверяет.
  if not v_perm_edit then
    declare
      v_assignee uuid;
      v_only_own_fields boolean;
    begin
      select assignee_id into v_assignee from project_tasks where id = task_id;
      if v_assignee <> v_uid then raise exception 'no_edit_permission'; end if;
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
    assignees = case when patch ? 'assignees' then coalesce(patch->'assignees','[]'::jsonb) else assignees end,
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
    attachments = case when patch ? 'attachments' then coalesce(patch->'attachments', attachments) else attachments end
  where id = task_id
  returning *;
end;
$function$;

-- Создание задачи — та же дыра в правах (NULL у проекта без ответственного)
-- и та же проверка этапа. Остальное — без изменений (сверено с боевой базой).
create or replace function public.create_project_task(payload jsonb)
 returns setof project_tasks
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid; v_agency uuid; v_project_agency uuid; v_project_lead uuid;
  v_project_leads jsonb; v_role text; v_perm_edit boolean; v_is_lead boolean; v_project_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select role, agency_id into v_role, v_agency from profiles where id = v_uid;
  if v_role is null then raise exception 'no_profile'; end if;
  v_project_id := (payload->>'project_id')::uuid;
  select agency_id, lead_id, leads into v_project_agency, v_project_lead, v_project_leads
    from projects where id = v_project_id;
  if v_project_agency is null then raise exception 'project_not_found'; end if;
  if v_role <> 'superadmin' and v_project_agency <> v_agency then
    raise exception 'wrong_agency';
  end if;
  v_is_lead := coalesce(v_project_lead = v_uid, false) or coalesce(v_project_leads @> to_jsonb(v_uid::text), false);
  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead
    or coalesce(((select permissions from profiles where id = v_uid) #>> array['projects','edit'])::boolean, false), false);
  if not v_perm_edit then raise exception 'no_edit_permission'; end if;
  if nullif(payload->>'stage_id','') is not null then
    if not exists (select 1 from project_stages s where s.id = (payload->>'stage_id')::uuid and s.project_id = v_project_id) then
      raise exception 'stage_wrong_project';
    end if;
  end if;
  return query
  insert into project_tasks (project_id, stage_id, title, status, assignee_id, assignees, due_date, due_time, idx, subtasks, difficulty, priority, timer_started, review_started, attachments, created_by)
  values (
    v_project_id,
    nullif(payload->>'stage_id','')::uuid,
    coalesce(payload->>'title',''),
    coalesce(payload->>'status','wait'),
    nullif(payload->>'assignee_id','')::uuid,
    coalesce(payload->'assignees','[]'::jsonb),
    nullif(payload->>'due_date','')::date,
    nullif(payload->>'due_time',''),
    coalesce((payload->>'idx')::int, 0),
    coalesce(payload->'subtasks','[]'::jsonb),
    nullif(payload->>'difficulty',''),
    nullif(payload->>'priority',''),
    nullif(payload->>'timer_started','')::timestamptz,
    nullif(payload->>'review_started','')::timestamptz,
    coalesce(payload->'attachments','[]'::jsonb),
    coalesce(nullif(payload->>'created_by','')::uuid, v_uid)
  )
  returning *;
end;
$function$;

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- Вернуть строку этапа к виду  stage_id = coalesce(nullif(patch->>'stage_id','')::uuid, stage_id)
-- и убрать проверку stage_wrong_project (тело функции — в истории этого файла).
-- Права (coalesce у v_is_lead и v_perm_edit) не откатывать: это закрытие дыры.
