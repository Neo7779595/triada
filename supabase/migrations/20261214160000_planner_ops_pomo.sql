-- Планёрка — операционка, этап 4б: помодоро — режим того же таймера (docs/design/planner-ops.md, этап 4б, артборд «Pomo»).
--
-- Помидор — это таймер задачи с плановой длиной timer_plan_sec (в секундах, до 2 часов: продолжение после паузы — ровно
-- на остаток): время идёт в задачу и KPI, как у таймера,
-- но засчитывается не больше плана — даже если вкладку закрыли и паузу нажали через час.
--   * длину ставят только при запуске (или перезапуске) таймера; пока идёт — не продлить; таймер стоит — длины нет;
--   * старт помидора у задачи проекта — по часам базы (присланное время не берём: иначе старт задним числом);
--   * дело агентства: отрезок, как и раньше, считает и пишет база — теперь не дольше плана;
--   * задача проекта на помидоре: время и журнал при остановке тоже считает база (обычный таймер задачи проекта —
--     как раньше, кабинет проекта); часы — первому ответственному, как _workMember в кабинете;
--   * раз в минуту база сама останавливает кончившиеся помидоры (pg_cron) — цифры везде не растут дальше плана;
--   * update_project_task принимает timer_plan_sec — исполнителю, как таймер.
-- Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.project_tasks add column if not exists timer_plan_sec integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'project_tasks_timer_plan_ok' and conrelid = 'public.project_tasks'::regclass) then
    alter table public.project_tasks add constraint project_tasks_timer_plan_ok check (timer_plan_sec is null or timer_plan_sec between 1 and 7200);
  end if;
end $$;

-- отрезок работы в журнал (проект может быть пустым — дело агентства), через полночь по Ташкенту — по дням
create or replace function public._planner_log_work(p_project uuid, p_task uuid, p_member uuid, p_from timestamptz, p_to timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a timestamptz := p_from; b timestamptz; s int; acc int := 0; n int := 0;
begin
  if p_from is null or p_to is null or p_to <= p_from then return; end if;
  while a < p_to and n < 3 loop                                          -- отрезок не длиннее 16 ч: самое большее три дня
    b := least(p_to, ((date_trunc('day', a at time zone 'Asia/Tashkent') + interval '1 day') at time zone 'Asia/Tashkent'));
    s := floor(extract(epoch from (b - p_from)))::int - acc;             -- по нарастающей: сумма кусков = секундам отрезка
    if s > 0 then
      insert into public.time_logs (project_id, task_id, member_id, kind, seconds, started_at) values (p_project, p_task, p_member, 'work', s, a);
      acc := acc + s;
    end if;
    a := b; n := n + 1;
  end loop;
end $$;
revoke all on function public._planner_log_work(uuid, uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;
create or replace function public._planner_log_time(p_task uuid, p_member uuid, p_from timestamptz, p_to timestamptz) returns void
language sql security definer set search_path = public, pg_temp as $$ select public._planner_log_work(null, p_task, p_member, p_from, p_to) $$;
revoke all on function public._planner_log_time(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- конец отрезка: сейчас, но не позже плана помидора и не позже 16 часов
create or replace function public._planner_stop_at(p_start timestamptz, p_plan integer, p_now timestamptz) returns timestamptz
language sql immutable as $$
  select greatest(p_start, least(p_now, p_start + interval '16 hours', coalesce(p_start + make_interval(secs => p_plan), p_now))) $$;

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
revoke all on function public.project_tasks_time() from public, anon, authenticated;

-- кончившиеся помидоры — на паузу (время засчитает триггер, не больше плана); запускает pg_cron раз в минуту
create or replace function public.planner_pomo_sweep() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  update public.project_tasks set timer_started = null
   where timer_plan_sec is not null and timer_started is not null and timer_started + make_interval(secs => timer_plan_sec) <= now();
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.planner_pomo_sweep() from public, anon, authenticated;
create index if not exists project_tasks_pomo_run on public.project_tasks (timer_started)
  where timer_plan_sec is not null and timer_started is not null;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('planner-pomo-sweep', '* * * * *', 'select public.planner_pomo_sweep()');
  else
    raise notice 'pg_cron нет: кончившиеся помидоры остановит первая же остановка таймера (время всё равно не больше плана)';
  end if;
end $$;

-- задачи проекта: длина помидора — через update_project_task, исполнителю, как таймер (боевое определение, сверено 2026-12-14)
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
revoke all on function public.update_project_task(uuid, jsonb) from public, anon;
grant execute on function public.update_project_task(uuid, jsonb) to authenticated;

commit;
