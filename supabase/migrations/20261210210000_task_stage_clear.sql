-- Задача без этапа. Создать её можно было и раньше (stage_id в базе
-- необязателен), а вот убрать этап у существующей задачи — нет:
-- update_project_task брал stage_id через coalesce(..., stage_id), и пустое
-- значение молча оставляло старый этап. Теперь как у срока и исполнителя:
-- ключ stage_id в правке есть — ставим его значение (пустое — «без этапа»);
-- ключа нет — этап не трогаем. Этап можно поставить только из этого же проекта.
--
-- Заодно закрыты дыры в правах — все одного рода: сравнение с пустым (NULL)
-- значением давало NULL, а `if NULL then raise` не срабатывает.
--  • У проекта без ответственного (пустой lead_id) право правки становилось
--    NULL — сотрудник без права правки менял у задач любые поля.
--  • У задачи без исполнителя «я ли исполнитель» было NULL — статус, таймеры,
--    материалы такой задачи мог менять любой профиль агентства, даже клиент.
--  • Профиль без агентства проходил проверку «своё агентство».
-- И ещё:
--  • клиент не правит задачи никогда, даже с флагом projects.edit (как can_edit);
--  • уволенный (archived_at) — тоже;
--  • соисполнитель (в assignees, но не первый) двигает свою задачу, как первый;
--  • право правки и создания — только в проектах, которые сотрудник видит
--    (can_see_project — те же правила, что у чтения); исполнитель своей задачи
--    вне области двигает её, как и раньше;
--  • новые исполнители — только из агентства проекта (иначе уведомление о
--    задаче ушло бы человеку из чужой команды); assignees — только массив;
--  • автор новой задачи — всегда тот, кто её создаёт;
--  • этап задачи — только своего проекта, а новые исполнители — только из его
--    агентства, и при прямой записи в таблицу тоже (триггеры
--    project_tasks_stage_guard и project_tasks_assignee_guard).
-- Остальное тело функций — без изменений (сверено с боевой базой 2026-12-10;
-- прежние тела — в supabase/rollback/20261210210000_task_stage_clear.down.sql).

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
  select role, agency_id into v_role, v_agency from profiles where id = v_uid and archived_at is null;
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

  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead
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
  select role, agency_id into v_role, v_agency from profiles where id = v_uid and archived_at is null;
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
  v_perm_edit := coalesce((v_role in ('superadmin','agency_owner')) or v_is_lead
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
  insert into project_tasks (project_id, stage_id, title, status, assignee_id, assignees, due_date, due_time, idx, subtasks, difficulty, priority, timer_started, review_started, attachments, created_by)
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
    v_uid                                            -- автор — всегда тот, кто создаёт
  )
  returning *;
end;
$function$;

-- Этап задачи — только её проекта, каким бы путём ни шла запись
-- (владелец пишет в таблицу напрямую, мимо RPC).
create or replace function public.project_tasks_stage_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  -- этап и проект не менялись — проверять нечего (RPC всегда пишет stage_id в SET)
  if tg_op = 'UPDATE' and new.stage_id is not distinct from old.stage_id
     and new.project_id is not distinct from old.project_id then
    return new;
  end if;
  if new.stage_id is not null and not exists (
       select 1 from project_stages s where s.id = new.stage_id and s.project_id = new.project_id) then
    raise exception 'stage_wrong_project';
  end if;
  return new;
end;
$function$;
revoke all on function public.project_tasks_stage_guard() from public, anon, authenticated;

-- Новые исполнители — только из агентства проекта, каким бы путём ни шла запись
-- (тот, у кого есть право правки, может писать в таблицу напрямую, мимо RPC).
-- Уже стоящих не перепроверяем: давний исполнитель не мешает сохранению.
create or replace function public.project_tasks_assignee_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_agency uuid;
begin
  if new.assignees is not null and jsonb_typeof(new.assignees) <> 'array' then
    raise exception 'assignees_not_array';
  end if;
  select agency_id into v_agency from projects where id = new.project_id;
  if (new.assignee_id is not null
        and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
        and not exists (select 1 from profiles pr where pr.id = new.assignee_id and pr.agency_id = v_agency))
     or exists (
        select 1 from jsonb_array_elements_text(coalesce(new.assignees, '[]'::jsonb)) a
        where (tg_op = 'INSERT' or not coalesce(old.assignees @> to_jsonb(a), false))
          and not exists (select 1 from profiles pr where pr.id::text = a and pr.agency_id = v_agency)) then
    raise exception 'assignee_wrong_agency';
  end if;
  return new;
end;
$function$;
revoke all on function public.project_tasks_assignee_guard() from public, anon, authenticated;
drop trigger if exists project_tasks_assignee_guard on public.project_tasks;
create trigger project_tasks_assignee_guard
  before insert or update of assignee_id, assignees on public.project_tasks
  for each row execute function public.project_tasks_assignee_guard();
drop trigger if exists project_tasks_stage_guard on public.project_tasks;
create trigger project_tasks_stage_guard
  before insert or update of stage_id, project_id on public.project_tasks
  for each row execute function public.project_tasks_stage_guard();

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- supabase/rollback/20261210210000_task_stage_clear.down.sql — прежние тела
-- обеих функций с боевой базы и снятие триггера. Откат возвращает и дыры в
-- правах, поэтому применять его только целиком и только при поломке.
