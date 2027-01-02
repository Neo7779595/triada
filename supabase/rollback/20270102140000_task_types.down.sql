-- Откат 20270102140000_task_types. ВНИМАНИЕ: типы у задач, журналы пути и отрезков работы и нормы часов стираются насовсем; время задач и time_logs остаются.
-- Сначала вернуть прежний кабинет: новый спрашивает у задач type_id и qty.
begin;
drop trigger if exists project_tasks_zlog on public.project_tasks;
drop trigger if exists project_tasks_type on public.project_tasks;
drop trigger if exists agencies_task_types on public.agencies;
drop trigger if exists time_logs_fixed on public.time_logs;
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

create or replace function public.update_project_task(task_id uuid, patch jsonb)
 returns setof public.project_tasks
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
  -- именно исполнитель, и он же указывает, кто проверяет. timer_plan_sec — длина помидора в секундах, часть таймера.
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
        (select bool_and(k in ('status','time_spent','timer_started','timer_plan_sec','review_spent','review_started','completed_at','subtasks','attachments','review_by','review_kind'))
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
    timer_plan_sec = case when patch ? 'timer_plan_sec'
                          then nullif(patch->>'timer_plan_sec','')::int
                          else timer_plan_sec end,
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

create or replace function public.project_tasks_recur() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare rv uuid; tz text; today date; nxt date; col uuid; nid uuid; who text; prev text;
begin
  if tg_op = 'INSERT' then
    new.recur_next := null;
    new.recur_auto := coalesce(current_setting('planner.recur_insert', true), '') = '1';
    if new.recur is not null and new.project_id is not null and not public._project_repeats(new.project_id) then raise exception 'task_repeat_own_only'; end if;
    return new;
  end if;
  new.recur_next := old.recur_next;
  -- «следующий раз, созданный сам»: остаётся таким, пока его никто не правил
  new.recur_auto := old.recur_auto
    and (new.title, new.description, new.subtasks, new.attachments, new.due_date, new.due_time, new.priority, new.difficulty,
         new.direction_id, new.visibility, new.assignee_id, new.assignees, new.status, new.recur,
         new.time_spent, new.timer_started, new.board_column_id, new.review_by)
        is not distinct from
        (old.title, old.description, old.subtasks, old.attachments, old.due_date, old.due_time, old.priority, old.difficulty,
         old.direction_id, old.visibility, old.assignee_id, old.assignees, old.status, old.recur,
         old.time_spent, old.timer_started, old.board_column_id, old.review_by);
  -- повтор есть у дел агентства и у задач нашего проекта; проект клиента, снятая отметка или снятый срок — повтора нет
  if new.project_id is not null and (new.recur is null or new.due_date is null or not public._project_repeats(new.project_id)) then
    new.recur := null; new.recur_next := null; return new;
  end if;

  if old.status is distinct from 'done' and new.status = 'done' and new.recur is not null and new.due_date is not null
     and (new.recur_next is null or not exists (select 1 from public.project_tasks x where x.id = new.recur_next)) then
    tz := coalesce(new.recur->>'tz', 'Asia/Tashkent');
    begin today := (now() at time zone tz)::date;
    exception when others then today := (now() at time zone 'Asia/Tashkent')::date; end;
    nxt := public.planner_recur_next(new.recur, new.due_date, today);
    new.recur_next := null;
    col := case when nxt is null then null else public._planner_first_col(new.agency_id, 'wait') end;
    -- автор — действующий сотрудник того же агентства: уволенный или ушедший в другое агентство дела больше не ставит
    if col is not null and not exists (select 1 from public.profiles p where p.id = new.created_by and p.agency_id = new.agency_id
                                          and p.role in ('agency_owner', 'member') and p.archived_at is null) then
      col := null;
    end if;
    if col is not null then
      -- следующий раз пишется от имени автора дела: его правами база проверяет, кому он вправе ставить дела
      prev := current_setting('request.jwt.claim.sub', true);
      who := coalesce(new.created_by, auth.uid())::text;
      -- проверяющий задачи проекта остаётся и в следующий раз, пока он работает в агентстве (решение его снимает, поэтому смотрим прежнюю строку)
      if new.project_id is not null and coalesce(old.review_kind, new.review_kind) = 'pm' then
        rv := (select p.id from public.profiles p where p.id = coalesce(old.review_by, new.review_by) and p.agency_id = new.agency_id
                  and p.role in ('agency_owner', 'member') and p.archived_at is null);
      end if;
      begin
        perform set_config('request.jwt.claim.sub', who, true);
        perform set_config('planner.recur_insert', '1', true);
        insert into public.project_tasks (agency_id, project_id, stage_id, review_by, review_kind, title, description, subtasks, attachments,
                                          assignee_id, assignees, created_by, direction_id, visibility, priority, difficulty, due_date, due_time,
                                          recur, status, board_column_id)
        values (new.agency_id, new.project_id,
                -- тот же этап; его уже закрыли — текущий этап проекта
                case when new.project_id is null or new.stage_id is null then null else coalesce(
                  (select s.id from public.project_stages s where s.id = new.stage_id and s.project_id = new.project_id and s.status <> 'done'),
                  (select s.id from public.project_stages s where s.project_id = new.project_id and s.status = 'active' order by s.idx limit 1)) end,
                rv, case when rv is null then null else 'pm' end, new.title, new.description,
                coalesce((select jsonb_agg(case when jsonb_typeof(x) = 'object' then x || '{"done":false}'::jsonb else x end order by o)
                            from jsonb_array_elements(coalesce(new.subtasks, '[]'::jsonb)) with ordinality s(x, o)), '[]'::jsonb),
                coalesce(new.attachments, '[]'::jsonb), new.assignee_id, coalesce(new.assignees, '[]'::jsonb), new.created_by,
                (select d.id from public.planner_directions d where d.id = new.direction_id and d.archived_at is null),
                new.visibility, new.priority, new.difficulty, nxt, new.due_time, new.recur, 'wait', col)
        returning id into nid;
        new.recur_next := nid;
      exception when others then
        new.recur_next := null;                        -- «Готово» важнее следующего раза; причина — в журнал базы
        raise warning 'planner recur: next for % not created: %', new.id, sqlerrm;
      end;
      perform set_config('planner.recur_insert', '', true);
      perform set_config('request.jwt.claim.sub', coalesce(prev, ''), true);
    end if;
  elsif old.status = 'done' and new.status is distinct from 'done' and new.recur_next is not null then
    -- по следующему разу уже работали (время, план дня) — не трогаем
    delete from public.project_tasks t
     where t.id = new.recur_next and t.agency_id = new.agency_id and t.project_id is not distinct from new.project_id and t.status = 'wait' and t.recur_auto
       and coalesce(t.time_spent, 0) = 0 and not exists (select 1 from public.planner_day_items d where d.task_id = t.id);
    if not exists (select 1 from public.project_tasks x where x.id = new.recur_next) then new.recur_next := null; end if;
  end if;
  return new;
end $function$;

create or replace function public.project_tasks_time() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare t0 timestamptz := now(); uid uuid := auth.uid(); asg boolean; stop_at timestamptz; restart boolean;
begin
  -- длина помидора: только при запуске или перезапуске таймера; пока идёт — прежняя; таймер стоит — длины нет
  if tg_op = 'UPDATE' then
    restart := new.timer_started is not null and new.timer_started is distinct from old.timer_started;
    if not restart and new.timer_started is not null then new.timer_plan_sec := old.timer_plan_sec; end if;
  end if;
  if new.timer_started is null then new.timer_plan_sec := null; end if;

  if new.project_id is not null then
    -- дело перенесли в проект: время — как было у дела, идущий отрезок закрываем как дело, дальше время ведёт проект
    if tg_op = 'UPDATE' and old.project_id is null then
      new.time_spent := coalesce(old.time_spent, 0); new.review_spent := coalesce(old.review_spent, 0);
      if old.timer_started is not null then
        stop_at := public._planner_stop_at(old.timer_started, old.timer_plan_sec, t0);
        new.time_spent := new.time_spent + floor(extract(epoch from (stop_at - old.timer_started)))::int;
        perform public._planner_log_work(null, new.id, coalesce(old.timer_by, old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
      end if;
      new.timer_started := null; new.timer_by := null; new.timer_plan_sec := null;
      return new;
    end if;
    -- задача проекта на помидоре: остановку (пауза, смена статуса, перезапуск) считает база — не больше плана
    if tg_op = 'UPDATE' and old.project_id is not null and old.timer_started is not null and old.timer_plan_sec is not null
       and (new.timer_started is null or new.timer_started is distinct from old.timer_started) then
      stop_at := public._planner_stop_at(old.timer_started, old.timer_plan_sec, t0);
      new.time_spent := coalesce(old.time_spent, 0) + floor(extract(epoch from (stop_at - old.timer_started)))::int;
      perform public._planner_log_work(new.project_id, new.id, coalesce(old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
    elsif tg_op = 'UPDATE' and old.timer_plan_sec is not null and new.timer_started is not distinct from old.timer_started then
      new.time_spent := coalesce(old.time_spent, 0);                       -- пока идёт помидор, время с клиента не меняется
    end if;
    -- помидор пошёл (или перезапущен) — по часам базы
    if new.timer_plan_sec is not null and new.timer_started is not null
       and (tg_op = 'INSERT' or new.timer_started is distinct from old.timer_started) then new.timer_started := t0; end if;
    return new;
  end if;

  asg := uid is not null and (new.assignee_id = uid or coalesce(new.assignees @> to_jsonb(uid::text), false));
  if tg_op = 'INSERT' then
    new.time_spent := 0; new.review_spent := 0;
    new.timer_started := case when new.timer_started is not null and new.status = 'active' and asg then t0 end;
    new.timer_by := case when new.timer_started is not null then uid end;
    if new.timer_started is null then new.timer_plan_sec := null; end if;
    new.review_started := case when new.status = 'review' then t0 end;
    if new.timer_by is not null then perform public._planner_timer_solo(new.timer_by, new.id); end if;
    return new;
  end if;
  if old.project_id is not null then                                        -- задачу проекта перенесли в дела агентства
    new.time_spent := coalesce(old.time_spent, 0); new.review_spent := coalesce(old.review_spent, 0);
    if old.timer_started is not null then                                   -- идущий отрезок — в проект, где он шёл
      stop_at := public._planner_stop_at(old.timer_started, old.timer_plan_sec, t0);
      new.time_spent := new.time_spent + floor(extract(epoch from (stop_at - old.timer_started)))::int;
      perform public._planner_log_work(old.project_id, new.id, coalesce(old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
    end if;
    new.timer_started := case when new.status = 'active' and old.timer_started is not null then t0 end;
    new.timer_by := case when new.timer_started is not null then coalesce(old.assignee_id, public._planner_uuid(old.assignees->>0)) end;
    if new.timer_by is null then new.timer_started := null; end if;
    new.timer_plan_sec := null;
    new.review_started := case when new.status = 'review' then t0 end;
    if new.timer_by is not null then perform public._planner_timer_solo(new.timer_by, new.id); end if;
    return new;
  end if;

  -- работа: вне «В работе» таймер не идёт; запускает только ответственный
  if new.status is distinct from 'active' then new.timer_started := null; new.timer_plan_sec := null; end if;
  if new.timer_started is not null and old.timer_started is null and not asg then new.timer_started := null; new.timer_plan_sec := null; end if;
  if new.timer_started is not null and old.timer_started is not null then                 -- идущий не перезапускаем
    new.timer_started := old.timer_started; new.timer_plan_sec := old.timer_plan_sec; end if;
  if old.timer_started is not null and new.timer_started is null then
    stop_at := public._planner_stop_at(old.timer_started, old.timer_plan_sec, t0);
    new.time_spent := coalesce(old.time_spent, 0) + floor(extract(epoch from (stop_at - old.timer_started)))::int;
    perform public._planner_log_work(null, new.id, coalesce(old.timer_by, old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
    new.timer_by := null; new.timer_plan_sec := null;
  else
    new.time_spent := coalesce(old.time_spent, 0);
    if new.timer_started is not null and old.timer_started is null then
      new.timer_started := t0; new.timer_by := uid;
      perform public._planner_timer_solo(uid, new.id);                     -- один таймер на человека
    else
      new.timer_by := old.timer_by;
    end if;
  end if;

  -- утверждение: пока дело на утверждении, время идёт, остановить его можно только сменой статуса
  if new.status = 'review' then
    new.review_started := coalesce(old.review_started, t0);
    new.review_spent := coalesce(old.review_spent, 0);
  else
    new.review_started := null;
    new.review_spent := coalesce(old.review_spent, 0)
      + case when old.review_started is not null then greatest(0, floor(extract(epoch from (least(t0, old.review_started + interval '30 days') - old.review_started))))::bigint else 0 end;
  end if;
  return new;
end $$;

drop function if exists public.project_tasks_zlog(), public.project_tasks_type(), public.agencies_task_types(), public._task_types_seed(uuid), public.task_type_add(text, text, text, text), public.task_type_save(uuid, jsonb),
  public.task_type_merge(uuid, uuid), public.task_type_stats(), public.task_time_fix(bigint[], integer), public.work_norm_set(uuid, integer), public.task_type_guess(uuid, text), public._tt_norm(text), public._task_state(text, text), public._task_who(uuid), public._tt_count(text, text), public.time_logs_fixed();
alter table public.project_tasks drop constraint if exists project_tasks_qty_ok, drop column if exists type_id, drop column if exists qty, drop column if exists type_auto;
drop table if exists public.task_spans, public.task_runs, public.work_norms, public.task_types;
commit;
notify pgrst, 'reload schema';
