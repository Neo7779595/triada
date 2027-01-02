-- Повтор у задач «Нашего проекта».
-- Дела агентства с 02.01.2027 встают в свой проект, а повтор база разрешала только задачам без проекта — поле «Повтор» из окна пропало.
-- Теперь правило то же: закрыли задачу — следующая встаёт сама в тот же проект и этап, с теми же людьми.
-- Проектов клиентов это не касается: там повтора нет, как и было.

create or replace function public._project_repeats(p_project uuid) returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select exists (select 1 from public.projects p where p.id = p_project and p.own and p.status not in ('done', 'archived', 'closed')) $$;
revoke all on function public._project_repeats(uuid) from public, anon, authenticated;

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

alter table public.project_tasks drop constraint if exists project_tasks_recur_ok;
alter table public.project_tasks add constraint project_tasks_recur_ok
  check (recur is null or (due_date is not null and public.planner_recur_ok(recur)));

-- Поставить или снять повтор у задачи нашего проекта: право то же, что на правку задачи проекта.
create or replace function public.task_repeat(p_task uuid, p_recur jsonb) returns setof public.project_tasks
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare uid uuid := auth.uid(); me record; pr record;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select p.role, p.agency_id, coalesce(p.is_director, false) dir, coalesce((p.permissions #>> array['projects','edit'])::boolean, false) ed
    into me from public.profiles p where p.id = uid and p.archived_at is null;
  select p.id, p.agency_id, p.own, p.lead_id, p.leads into pr
    from public.project_tasks t join public.projects p on p.id = t.project_id where t.id = p_task;
  if pr.id is null or me.role is null or me.role not in ('agency_owner', 'member') or pr.agency_id is distinct from me.agency_id then raise exception 'task_not_found'; end if;
  if me.role <> 'agency_owner' and (not coalesce(public.can_see_project(pr.id), false)
       or not (me.dir or me.ed or coalesce(pr.lead_id = uid, false) or coalesce(pr.leads @> to_jsonb(uid::text), false))) then
    raise exception 'no_edit_permission';
  end if;
  if p_recur is not null and not public._project_repeats(pr.id) then raise exception 'task_repeat_own_only'; end if;
  return query update public.project_tasks t set recur = p_recur where t.id = p_task returning t.*;
end $$;
revoke all on function public.task_repeat(uuid, jsonb) from public, anon;
grant execute on function public.task_repeat(uuid, jsonb) to authenticated;
