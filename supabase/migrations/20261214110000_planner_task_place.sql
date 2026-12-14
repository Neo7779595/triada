-- Планёрка — операционка, этап 2: место карточки на доске (docs/design/planner-ops.md, раздел 4).
--
-- Переставить карточку между колонками одного статуса или внутри колонки — планировать, не менять
-- задачу: статус остаётся прежним. Сотрудник без права правки проектов прямо в project_tasks не пишет
-- (задачи проектов он меняет через update_project_task), поэтому место на доске — своей функцией.
-- Кто вправе: дело агентства — участник (автор, исполнитель, проверяющий) или владелец/директор;
-- задача проекта — те же, кто меняет её в проекте (владелец, директор, ведущий, с правом правки
-- в своей области проектов, исполнитель). Смена статуса этой функцией невозможна: колонка — того же статуса.
-- Задачу, которую человек не видит, функция «не находит» — ни существования, ни статуса не выдаёт.
-- Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.planner_task_place(p_task uuid, p_column uuid, p_pos double precision default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  me  record;
  t   public.project_tasks%rowtype;
  col record;
  pr  record;
  mgr boolean;
  part boolean;
  see boolean;
  ok  boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select p.role, p.agency_id, p.is_director, p.archived_at, p.permissions into me from public.profiles p where p.id = uid;
  if me.role is null or me.role not in ('agency_owner', 'member') or me.archived_at is not null or me.agency_id is null then
    raise exception 'planner_no_access';
  end if;
  select * into t from public.project_tasks where id = p_task for update;
  if t.id is null or t.agency_id is distinct from me.agency_id then raise exception 'planner_task_not_found'; end if;

  -- Сначала — видна ли задача и можно ли её трогать, и только потом колонка: иначе по ответам на разные
  -- колонки посторонний узнал бы, что скрытое дело есть, и его статус. Невидимая задача — «не найдена».
  mgr := me.role = 'agency_owner' or coalesce(me.is_director, false);
  part := coalesce(t.assignee_id = uid, false) or coalesce(t.assignees @> to_jsonb(uid::text), false);
  if t.project_id is null then
    part := part or coalesce(t.created_by = uid, false) or coalesce(t.review_by = uid, false);
    see := mgr or part or t.visibility = 'team';
    ok := mgr or part;
  else
    -- те же права, что у update_project_task: правка (владелец, директор, ведущий, право правки проектов) —
    -- только в своей области проектов; исполнитель — всегда
    select p.lead_id, p.leads into pr from public.projects p where p.id = t.project_id;
    see := me.role = 'agency_owner' or coalesce(public.can_see_project(t.project_id), false);
    ok := ((mgr or coalesce(pr.lead_id = uid, false) or coalesce(pr.leads @> to_jsonb(uid::text), false)
            or coalesce((me.permissions #>> array['projects', 'edit'])::boolean, false)) and see)
          or part;
    see := see or part;
  end if;
  if not see then raise exception 'planner_task_not_found'; end if;
  if not ok then raise exception 'planner_place_forbidden'; end if;

  -- колонку держим до конца: статус пустой колонки не сменят, пока карточка в неё переезжает
  select c.id, c.agency_id, c.status into col from public.planner_board_columns c where c.id = p_column for share;
  if col.id is null or col.agency_id is distinct from t.agency_id then raise exception 'planner_column_wrong'; end if;
  if col.status is distinct from t.status then raise exception 'planner_place_status'; end if;
  if p_pos is not null and (p_pos = 'NaN'::double precision or p_pos in ('Infinity'::double precision, '-Infinity'::double precision)) then
    raise exception 'planner_place_pos';
  end if;

  update public.project_tasks
     set board_column_id = col.id,
         board_pos = coalesce(p_pos, public._planner_tail_pos(col.id))
   where id = t.id
   returning board_column_id, board_pos into t.board_column_id, t.board_pos;
  return jsonb_build_object('id', t.id, 'board_column_id', t.board_column_id, 'board_pos', t.board_pos);
end $$;
revoke all on function public.planner_task_place(uuid, uuid, double precision) from public, anon;
grant execute on function public.planner_task_place(uuid, uuid, double precision) to authenticated;

commit;
