-- Бот меняет статус задачи от имени человека (tg-webhook/status.mjs).
--
-- task_card_tg   — карточка одной задачи: что человек видит и в какие статусы вправе её перевести. Не видит — not_found, без названия.
-- task_status_tg — сама смена. Права не дублируем: пишет роль authenticated с auth.uid() этого человека — тот же update_project_task
--                  (задачи проектов) и те же RLS и триггеры (дела агентства), что у кабинета; с утверждения снимает только решение
--                  (_review_decide). Отказ и ошибка ничего не оставляют, личность и роль запроса возвращаются прежние.
--
--   p_from      — статус, который человек видел на кнопке: уже другой — отказ stale. Поэтому двойное нажатие и старое сообщение
--                 чужого не меняют.
--   p_review_by — кто проверит (для «На утверждении»): из списка reviewers карточки. Пусто — назначенный в задаче, а если его нет,
--                 ответ need_reviewer. Нулевой uuid — «без проверяющего».
-- Время — как в кабинете (tTaskMove, opStatusPatch): уход из «В работе» останавливает таймер и пишет отрезок в журнал один раз
-- (задача проекта — здесь, помидор и дела агентства — их триггеры), вход запускает; «На утверждении» запускает review_started.
-- Лимит колонки проекта «не пускать» и условия входа в колонку Планёрки держит кабинет, поэтому проверяем их и здесь.
-- Обе функции — только для бота (service_role). Повторный запуск безопасен.
begin;
set local lock_timeout = '3s';

create or replace function public.task_card_tg(p_task uuid, p_tg_user text) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  was text := current_setting('request.jwt.claim.sub', true);
  was_role text := current_setting('request.jwt.claim.role', true);
  was_claims text := current_setting('request.jwt.claims', true);
  n int; v_id uuid; me record; t public.project_tasks%rowtype; pr record; prj jsonb;
  seen boolean; sees_pr boolean := false; mgr boolean; lead boolean; mine boolean; can boolean; decide boolean; closed boolean;
  v_to text[] := '{}'; v_stop jsonb := '[]'; v_why text; s text; v_lim int; v_cnt int; g text[]; v_subs int; v_open int; miss text[];
  v_pre uuid; v_people jsonb := '[]';
begin
  -- один Telegram — один живой сотрудник; клиент, уволенный и неоднозначный — отказ (как review_decide_tg)
  select count(*), min(id::text)::uuid into n, v_id from public.profiles
   where tg_user_id = p_tg_user and archived_at is null and coalesce(p_tg_user, '') <> ''
     and role::text in ('agency_owner', 'member') and agency_id is not null;
  if n > 1 then return jsonb_build_object('ok', false, 'reason', 'ambiguous'); end if;
  if v_id is null then return jsonb_build_object('ok', false, 'reason', 'no_actor'); end if;
  select id, agency_id, role::text as role, coalesce(is_director, false) as is_director, coalesce(is_pm, false) as is_pm, permissions, full_name into me
    from public.profiles where id = v_id;
  select * into t from public.project_tasks where id = p_task;

  -- правила доступа считают функции RLS: их «я» — auth.uid()
  perform set_config('request.jwt.claim.sub', me.id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', me.id::text, 'role', 'authenticated')::text, true);
  seen := t.id is not null and coalesce(public._planner_task_seen(me.id, t.id), false);
  if seen and t.project_id is not null then sees_pr := coalesce(public.can_see_project(t.project_id), false); end if;
  perform set_config('request.jwt.claim.sub', coalesce(was, ''), true);
  perform set_config('request.jwt.claim.role', coalesce(was_role, ''), true);
  perform set_config('request.jwt.claims', coalesce(was_claims, ''), true);
  if not seen then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;      -- нет задачи и нет доступа — один ответ

  select p.id, p.name, p.status, p.lead_id, p.leads into pr from public.projects p where p.id = t.project_id;
  mgr  := me.role = 'agency_owner' or me.is_director;
  lead := coalesce(pr.lead_id = me.id, false) or coalesce(pr.leads @> to_jsonb(me.id::text), false);
  mine := coalesce(t.assignee_id = me.id, false) or coalesce(t.assignees @> to_jsonb(me.id::text), false);
  closed := t.project_id is not null and coalesce(pr.status, '') in ('done', 'archived', 'closed');
  if t.project_id is not null then                                         -- как update_project_task
    can := mine or ((mgr or lead or coalesce((me.permissions #>> array['projects', 'edit'])::boolean, false)) and (me.role = 'agency_owner' or sees_pr));
  else                                                                     -- как RLS tasks_agency_update
    can := mine or mgr or coalesce(t.created_by = me.id, false) or coalesce(t.review_by = me.id, false);
  end if;
  decide := coalesce(t.review_by = me.id, false) or mgr or (me.is_pm and lead);   -- как _review_decide

  if closed then v_why := 'project_closed';
  elsif t.status = 'review' then
    if coalesce(t.review_kind, '') = 'client' then v_why := 'client_review';
    elsif decide then v_to := array['done', 'active'];
    else v_why := 'review_wait'; end if;
  elsif not can then v_why := 'forbidden';
  elsif t.status = 'done' then v_to := array['active'];
  else
    v_to := case t.status when 'wait' then array['active', 'review', 'done'] else array['review', 'done', 'wait'] end;
    if t.project_id is not null then
      -- жёсткий лимит колонки проекта (projects.kanban, в кабинете — p.kb.wip, pkWipAllow); «Готово» не ограничиваем
      prj := (select p.kanban::jsonb -> 'wip' from public.projects p where p.id = t.project_id);
      if prj ->> 'on' = 'true' and prj ->> 'hard' = 'true' then
        foreach s in array array['wait', 'active', 'review'] loop
          v_lim := case when prj ->> s ~ '^\d{1,6}$' then (prj ->> s)::int else case s when 'active' then 3 when 'review' then 5 else 0 end end;
          if v_lim > 0 and s = any(v_to) then
            select count(*) into v_cnt from public.project_tasks x where x.project_id = t.project_id and x.status = s;
            if v_cnt >= v_lim then v_to := array_remove(v_to, s); v_stop := v_stop || jsonb_build_object('to', s, 'why', 'wip', 'n', v_lim); end if;
          end if;
        end loop;
      end if;
    else
      -- условия входа в колонку Планёрки (opGateMiss): дело встанет в первую колонку статуса
      select count(*), count(*) filter (where coalesce(x ->> 'done', 'false') <> 'true') into v_subs, v_open
        from jsonb_array_elements(case when jsonb_typeof(t.subtasks) = 'array' then t.subtasks else '[]'::jsonb end) x where btrim(coalesce(x ->> 'title', '')) <> '';
      foreach s in array v_to loop
        g := coalesce((select c.gates from public.planner_board_columns c where c.id = public._planner_first_col(t.agency_id, s)), '{}'); miss := '{}';
        if 'subs_done' = any(g) and v_open > 0 then miss := miss || 'subs'::text; end if;
        if 'due' = any(g) and t.due_date is null then miss := miss || 'due'::text; end if;
        if 'scope' = any(g) and not exists (select 1 from public.planner_directions d where d.id = t.direction_id and d.archived_at is null) then miss := miss || 'scope'::text; end if;
        if cardinality(miss) > 0 then
          v_to := array_remove(v_to, s);
          v_stop := v_stop || jsonb_build_object('to', s, 'why', 'gate', 'miss', to_jsonb(miss), 'done', v_subs - v_open, 'n', v_subs);
        end if;
      end loop;
    end if;
  end if;

  -- кто проверит: назначенный в задаче или выбор — ведущие проекта, проект-менеджеры, руководители, владелец (pkReviewPeople)
  if 'review' = any(v_to) then
    select p.id into v_pre from public.profiles p where p.id = t.review_by and p.agency_id = me.agency_id and p.archived_at is null
       and p.role::text in ('agency_owner', 'member') and (t.project_id is not null or mgr or p.id <> me.id);
    select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'full_name', y.full_name, 'role_title', y.j ->> 'role_title', 'dept', y.j ->> 'dept') order by y.k, y.full_name, y.id), '[]') into v_people
      from (select x.*, min(x.k) over () as best from (
              select p.id, coalesce(p.full_name, 'Сотрудник') as full_name, to_jsonb(p) as j,
                     case when p.id = pr.lead_id or coalesce(pr.leads @> to_jsonb(p.id::text), false) then 1 when coalesce(p.is_pm, false) then 2
                          when coalesce(p.is_director, false) then 3 when p.role::text = 'agency_owner' then 4 else 9 end as k
                from public.profiles p where p.agency_id = me.agency_id and p.archived_at is null and p.role::text in ('agency_owner', 'member')
                 and (t.project_id is not null or mgr or p.id <> me.id)) x) y            -- себе дело агентства отправляет только руководитель
     where y.k < 9 or y.best = 9;
  end if;

  return jsonb_build_object('ok', true, 'id', t.id, 'title', coalesce(nullif(btrim(t.title), ''), 'Без названия'), 'status', t.status,
    'project_id', t.project_id, 'project_name', pr.name, 'due_date', t.due_date, 'due_time', t.due_time,
    'review_by', t.review_by, 'review_name', (select p.full_name from public.profiles p where p.id = t.review_by), 'client', coalesce(t.review_kind, '') = 'client',
    'assignee_id', t.assignee_id, 'assignee_name', (select p.full_name from public.profiles p where p.id = t.assignee_id),
    'mine', mine, 'me', me.id, 'timer', t.status = 'active' and t.timer_started is not null,
    'to', to_jsonb(v_to), 'stop', v_stop, 'why', v_why, 'ask_reviewer', 'review' = any(v_to) and v_pre is null, 'reviewers', v_people);
end $$;
revoke all on function public.task_card_tg(uuid, text) from public, anon, authenticated;
grant execute on function public.task_card_tg(uuid, text) to service_role;
grant execute on function public._planner_log_work(uuid, uuid, uuid, timestamptz, timestamptz) to service_role;

create or replace function public.task_status_tg(p_task uuid, p_tg_user text, p_status text, p_from text, p_review_by uuid default null) returns jsonb
language plpgsql security invoker set search_path to 'public', 'pg_temp' as $$
declare
  was_db text := current_user;
  was text := current_setting('request.jwt.claim.sub', true);
  was_role text := current_setting('request.jwt.claim.role', true);
  was_claims text := current_setting('request.jwt.claims', true);
  t public.project_tasks%rowtype; c jsonb; r jsonb; v_err text; v_me uuid; v_rv uuid; v_run int := 0; v_n int; patch jsonb;
begin
  if p_status is null or p_status not in ('wait', 'active', 'review', 'done') then return jsonb_build_object('ok', false, 'reason', 'bad_status'); end if;
  select * into t from public.project_tasks where id = p_task for update;        -- второе нажатие ждёт первое и видит уже новый статус
  c := public.task_card_tg(p_task, p_tg_user);
  if not (c ->> 'ok')::boolean then return c; end if;
  if t.status is distinct from p_from then return jsonb_build_object('ok', false, 'reason', 'stale', 'status', t.status, 'card', c); end if;
  if p_status = t.status then return jsonb_build_object('ok', false, 'reason', 'same', 'status', t.status, 'card', c); end if;
  if not (c -> 'to') ? p_status then
    return jsonb_build_object('ok', false, 'reason', coalesce((select x ->> 'why' from jsonb_array_elements(c -> 'stop') x where x ->> 'to' = p_status limit 1), c ->> 'why', 'forbidden'),
      'status', t.status, 'card', c);
  end if;
  v_me := (c ->> 'me')::uuid;
  if p_status = 'review' then
    if p_review_by = '00000000-0000-0000-0000-000000000000' then v_rv := null;
    elsif p_review_by is not null then
      if not exists (select 1 from jsonb_array_elements(c -> 'reviewers') x where (x ->> 'id')::uuid = p_review_by) then
        return jsonb_build_object('ok', false, 'reason', 'bad_reviewer', 'status', t.status, 'card', c); end if;
      v_rv := p_review_by;
    elsif (c ->> 'ask_reviewer')::boolean then return jsonb_build_object('ok', false, 'reason', 'need_reviewer', 'status', t.status, 'card', c);
    else v_rv := t.review_by; end if;
  end if;

  begin
    if t.status = 'review' then                                                  -- с утверждения снимает только решение: история, время, комментарий — его
      r := public.review_decide_tg(p_task, p_tg_user, case p_status when 'done' then 'approve' else 'changes' end, null);
      if not coalesce((r ->> 'ok')::boolean, false) then raise exception '%', coalesce(r ->> 'reason', 'forbidden'); end if;
    else
      perform set_config('request.jwt.claim.sub', v_me::text, true);
      perform set_config('request.jwt.claim.role', 'authenticated', true);
      perform set_config('request.jwt.claims', jsonb_build_object('sub', v_me::text, 'role', 'authenticated')::text, true);
      perform set_config('role', 'authenticated', true);
      if t.project_id is not null then
        -- отрезок работы: не больше 16 ч (taskRunSec); помидор считает и пишет в журнал триггер project_tasks_time
        if t.status = 'active' and t.timer_started is not null and t.timer_plan_sec is null then
          v_run := least(57600, greatest(0, floor(extract(epoch from (now() - t.timer_started)))))::int;
        end if;
        patch := jsonb_build_object('status', p_status, 'time_spent', coalesce(t.time_spent, 0) + v_run, 'review_spent', coalesce(t.review_spent, 0),
          'timer_started', case when p_status = 'active' then now()::text else '' end, 'review_started', case when p_status = 'review' then now()::text else '' end);
        if p_status = 'review' then patch := patch || jsonb_build_object('review_by', coalesce(v_rv::text, ''), 'review_kind', case when v_rv is null then '' else 'pm' end); end if;
        select count(*) into v_n from public.update_project_task(p_task, patch);
      else
        update public.project_tasks x
           set status = p_status, timer_started = case when p_status = 'active' then now() end,
               review_by = case when p_status = 'review' then v_rv else x.review_by end,
               review_kind = case when p_status = 'review' then case when v_rv is null then null else 'pm' end else x.review_kind end
         where x.id = p_task;
        get diagnostics v_n = row_count;
      end if;
      if v_n <> 1 then raise exception 'forbidden'; end if;
      perform set_config('role', was_db, true);
      perform set_config('request.jwt.claim.sub', '', true);
      perform set_config('request.jwt.claims', '', true);
      if v_run > 0 then
        begin                                                                    -- первому ответственному, как _workMember; тот же отрезок уже записан — второй раз не пишем
          perform public._planner_log_work(t.project_id, t.id, coalesce(t.assignee_id, public._planner_uuid(t.assignees ->> 0)), t.timer_started, t.timer_started + make_interval(secs => v_run));
        exception when unique_violation then null; end;
      end if;
    end if;
  exception when others then
    get stacked diagnostics v_err = message_text;                                -- откат вернул и роль, и «я» запроса
    v_err := left(coalesce(nullif(v_err, ''), 'error'), 200);
  end;
  perform set_config('request.jwt.claim.sub', coalesce(was, ''), true);
  perform set_config('request.jwt.claim.role', coalesce(was_role, ''), true);
  perform set_config('request.jwt.claims', coalesce(was_claims, ''), true);
  if v_err is not null then return jsonb_build_object('ok', false, 'reason', v_err, 'status', t.status, 'card', c); end if;

  return jsonb_build_object('ok', true, 'from', p_from, 'status', p_status, 'title', c -> 'title', 'project_id', t.project_id, 'project_name', c -> 'project_name',
    'task_id', t.id, 'actor_id', v_me, 'assignee_id', t.assignee_id, 'due_date', t.due_date, 'due_time', t.due_time,
    'stage_name', (select s.name from public.project_stages s where s.id = t.stage_id),
    -- кому сообщить: проверяющему; исполнителям — решение (задача проекта — первому, дело агентства — всем, как из кабинета). Себе — никогда
    'reviewer', case when p_status = 'review' and v_rv is distinct from v_me then v_rv end,
    'tell', case when p_from <> 'review' then '[]'::jsonb else coalesce((select jsonb_agg(distinct a) from (
        select t.assignee_id::text as a union select x from jsonb_array_elements_text(case when t.project_id is null then coalesce(t.assignees, '[]'::jsonb) else '[]'::jsonb end) x) q
        where a is not null and a <> v_me::text), '[]'::jsonb) end,
    'card', public.task_card_tg(p_task, p_tg_user));                             -- решивший мог перестать быть участником дела: тогда ok = false
end $$;
revoke all on function public.task_status_tg(uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.task_status_tg(uuid, text, text, text, uuid) to service_role;
commit;

-- ─── Откат: supabase/rollback/20261230100000_task_status_tg.down.sql ───
