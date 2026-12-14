-- Планёрка · операционка агентства, этап 6в: бот и напоминания о сроках — только то, что человек видит в кабинете.
--
-- Бот (tg-webhook: «📋 Мои задачи», «мои задачи» и «новые задачи на меня» в ответах) и напоминания о сроках (tg-cron)
-- читают задачи ключом службы — мимо RLS — по одному признаку «ответственный». Ответственным задачи проекта можно
-- поставить и того, кто проект не видит (вне команды при «только свои проекты», без права смотреть проекты, сроки и
-- финансы): тогда в Telegram уходили название задачи и проекта, которых в кабинете у него нет.
-- Теперь функции службы отсеивают такие задачи правилом чтения project_tasks — тем же, что у утренней сводки
-- (20261214180000_planner_ops_tg), вынесенным в _planner_task_seen:
--   задача проекта — проект своего агентства, право смотреть проекты или финансы, и при «только свои проекты» —
--                    команда проекта (tasks_read + tasks_scope_restrict; tasks_read пускает и по праву «Сроки», но его
--                    проверка проекта идёт под RLS projects — projects_agency_read: проекты или финансы, — так что одного
--                    права «Сроки» мало: такой сотрудник задач проектов в кабинете не видит);
--   дело агентства — сотрудник своего агентства и дело командное, или он руководитель, автор, ответственный,
--                    соисполнитель, проверяющий (tasks_agency_read).
-- Правило считают функции RLS (их «я» — auth.uid()), поэтому tg_seen_task_ids проверяет «от имени» человека:
-- ставит request.jwt.claim.sub/role на время проверки и возвращает прежние.
-- Права: tg_seen_task_ids — только service_role; помощники из кабинета не вызвать.
-- Откат: supabase/rollback/20261214190000_planner_ops_bot.down.sql.

/* видит ли «я» (auth.uid()) задачу — как RLS project_tasks; p_user — для явности и защиты: только сам за себя */
create or replace function public._planner_task_seen(p_user uuid, p_task uuid) returns boolean
language sql stable set search_path to public, pg_temp as $$
  select coalesce((
    select case when t.project_id is null then
                  (select public.planner_staff())
                  and (t.visibility = 'team' or (select public.planner_manager()) or t.created_by = p_user or t.assignee_id = p_user
                       or t.review_by = p_user or coalesce(t.assignees @> jsonb_build_array(p_user::text), false))
                else
                  exists (select 1 from public.projects pr where pr.id = t.project_id and pr.agency_id = t.agency_id)
                  -- tasks_read (проекты | сроки | финансы) ∧ projects_agency_read (проекты | финансы) = проекты | финансы
                  and ((select public.can_view('projects')) or (select public.can_view('finance')))
                  and ((select public.rls_scope_all()) or t.project_id = any((select public.rls_member_projects())::uuid[]))
           end
    from public.project_tasks t
    where t.id = p_task and p_user is not null and p_user = auth.uid() and t.agency_id = (select public.my_agency())), false)
$$;
revoke all on function public._planner_task_seen(uuid, uuid) from public, anon, authenticated;

/* сводка: то же правило — из одного места (поведение прежнее, 20261214180000) */
create or replace function public._planner_tg_mine(p_user uuid, p_agency uuid)
returns table (id uuid, title text, due_date date, due_time text, proj text, col uuid, board_pos double precision, created_at timestamptz)
language sql stable set search_path to public, pg_temp as $$
  select t.id, t.title, t.due_date, t.due_time, pr.name, t.board_column_id, t.board_pos::double precision, t.created_at
  from public.project_tasks t
  left join public.projects pr on pr.id = t.project_id
  where p_user is not null and p_agency is not null and p_user = auth.uid() and p_agency = (select public.my_agency())
    and t.agency_id = p_agency and t.status <> 'done'
    and (t.assignee_id = p_user or t.assignees ? p_user::text)
    and (t.project_id is null or coalesce(pr.status, '') not in ('done', 'archived', 'closed'))   -- закрытые проекты — не в плане
    and public._planner_task_seen(p_user, t.id)
$$;
revoke all on function public._planner_tg_mine(uuid, uuid) from public, anon, authenticated;

/* для службы (бот, напоминания): какие из этих задач человек видит в кабинете */
create or replace function public.tg_seen_task_ids(p_user uuid, p_ids uuid[]) returns uuid[]
language plpgsql security definer set search_path to public, pg_temp as $$
declare
  was text := current_setting('request.jwt.claim.sub', true);
  was_role text := current_setting('request.jwt.claim.role', true);
  was_claims text := current_setting('request.jwt.claims', true);
  res uuid[];
begin
  if p_user is null or p_ids is null or cardinality(p_ids) = 0 then return '{}'; end if;
  if cardinality(p_ids) > 5000 then raise exception 'tg_seen_too_many'; end if;
  -- уволенному и клиенту служба задач не называет (в кабинет они не войдут)
  if not exists (select 1 from public.profiles p where p.id = p_user and p.archived_at is null and p.role::text <> 'client') then return '{}'; end if;
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);   -- и полный набор — на случай, если правило читает его
  select coalesce(array_agg(x order by x), '{}') into res
    from (select distinct unnest(p_ids) x) q where public._planner_task_seen(p_user, x);
  perform set_config('request.jwt.claim.sub', coalesce(was, ''), true);
  perform set_config('request.jwt.claim.role', coalesce(was_role, ''), true);
  perform set_config('request.jwt.claims', coalesce(was_claims, ''), true);
  return res;
end $$;
revoke all on function public.tg_seen_task_ids(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.tg_seen_task_ids(uuid, uuid[]) to service_role;
