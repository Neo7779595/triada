-- Планёрка: дело агентства уносят с «На проверке» на доске — решение проверяющего и место карточки одной записью.
--
-- Перенос из колонки «На проверке» и есть решение: в колонку «Готово» — утвердить, в любую другую — вернуть в работу.
-- Раньше кабинет делал это тремя вызовами (review_decide, затем статус «Ожидание», затем planner_task_place), а решение
-- снимает review_by — и проверяющий-сотрудник, не участник дела, на втором шаге уже не имел прав: решение записано,
-- карточка не на месте. Теперь всё в одной транзакции: права — те же, что у решения (_review_decide: проверяющий,
-- владелец, директор; скрытое дело — участникам), колонка — своего агентства и не «На проверке».
-- Задачи проектов — прежним путём проекта (решение в окне задачи или в Telegram). Повторный запуск безопасен.

create or replace function public.planner_review_drop(p_task uuid, p_column uuid, p_pos double precision default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  uid uuid := auth.uid();
  t   public.project_tasks%rowtype;
  col record;
  r   jsonb;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into t from public.project_tasks where id = p_task for update;
  if t.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  -- права и видимость — сначала, тем же решением без записи: посторонний не узнает ни статуса, ни колонок
  r := public._review_decide(p_task, uid, 'check', null, 'board');
  if not coalesce((r->>'ok')::boolean, false) then return r; end if;
  if t.project_id is not null then return jsonb_build_object('ok', false, 'reason', 'project_task'); end if;
  select c.id, c.agency_id, c.status into col from public.planner_board_columns c where c.id = p_column for share;
  if col.id is null or col.agency_id is distinct from t.agency_id then raise exception 'planner_column_wrong'; end if;
  if col.status = 'review' then raise exception 'planner_place_status'; end if;
  if p_pos is not null and (p_pos = 'NaN'::double precision or p_pos in ('Infinity'::double precision, '-Infinity'::double precision)) then
    raise exception 'planner_place_pos';
  end if;

  r := public._review_decide(p_task, uid, case when col.status = 'done' then 'approve' else 'changes' end, null, 'board');
  if not coalesce((r->>'ok')::boolean, false) then return r; end if;
  -- «вернуть в работу» ставит «В работе»; бросили в колонку «Ожидание» — туда и статус (таймер останавливает база)
  if col.status <> (r->>'status') then
    update public.project_tasks set status = col.status, timer_started = null where id = t.id;
  end if;
  update public.project_tasks
     set board_column_id = col.id, board_pos = coalesce(p_pos, public._planner_tail_pos(col.id))
   where id = t.id
   returning board_column_id, board_pos into t.board_column_id, t.board_pos;
  return r || jsonb_build_object('status', col.status, 'board_column_id', t.board_column_id, 'board_pos', t.board_pos,
    'assignees', t.assignees, 'created_by', t.created_by);
end $$;
revoke all on function public.planner_review_drop(uuid, uuid, double precision) from public, anon;
grant execute on function public.planner_review_drop(uuid, uuid, double precision) to authenticated;
