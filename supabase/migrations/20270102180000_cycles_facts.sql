-- «Циклы»: факты для экрана одним запросом (дизайн утверждён владельцем 02.01.2027). Считает кабинет, база только отдаёт записанное.
--   * Берём задачи, по которым с p_from что-то было: работали, закончили, — и все незаконченные.
--   * Видит тот, кому открыт раздел «Циклы». Чужие проекты сотрудник не получает, проекты вообще — только с правом на «Проекты» или «Дедлайны», свои задачи видит всегда; кто работал и нормы — только владельцу и директору,
--     остальным имена в журналах приходят пустыми, кроме своих.
--   * Денег здесь нет: доход проекта кабинет берёт там же, где «Сводка», и только при праве на «Финансы».
-- Повторный запуск не падает.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.cycles_facts(p_from timestamptz) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare uid uuid := auth.uid(); ag uuid := public.my_agency(); me record; mgr boolean; prj boolean; r jsonb;
begin
  select p.role, coalesce(p.is_director, false) dir, p.archived_at, coalesce((p.permissions #>> array['cycles', 'view'])::boolean, false) cy
    into me from public.profiles p where p.id = uid;
  if ag is null or me.role is null or me.archived_at is not null or me.role not in ('agency_owner', 'member')
     or not (me.role = 'agency_owner' or me.dir or me.cy) then raise exception 'cycles_denied' using errcode = '42501'; end if;
  mgr := me.role = 'agency_owner' or me.dir;
  prj := mgr or public.can_view('projects') or public.can_view('deadlines');      -- задачи проектов — как в истории задач: открыт хотя бы один из двух разделов
  with t as materialized (
    select t.id, t.title, t.project_id, t.type_id, t.qty, t.status, t.created_at, t.completed_at, t.due_date, t.due_time, t.time_spent, t.timer_started, t.review_by, t.review_kind, t.review_started,
           coalesce(t.assignee_id, public._planner_uuid(t.assignees->>0)) who
      from public.project_tasks t
     where t.agency_id = ag
       and (mgr or t.assignee_id = uid or coalesce(t.assignees @> to_jsonb(uid::text), false)
                or (prj and t.project_id is not null and ((select public.rls_scope_all()) or t.project_id = any((select public.rls_member_projects())::uuid[]))))
       and (t.status <> 'done' or t.completed_at >= p_from
            or exists (select 1 from public.task_runs x where x.task_id = t.id and x.started_at >= p_from - interval '16 hours'))),
  s as (select s.task_id, jsonb_agg(jsonb_build_array(s.state, case when mgr or s.who = uid then s.who end, extract(epoch from s.started_at)::bigint, extract(epoch from s.ended_at)::bigint, s.next, s.first) order by s.id) j
          from public.task_spans s join t on t.id = s.task_id group by 1),
  w as (select x.task_id, jsonb_agg(jsonb_build_array(x.id, case when mgr or x.who = uid then x.who end, extract(epoch from x.started_at)::bigint, x.sec, x.checked_at is not null) order by x.started_at, x.id) j
          from public.task_runs x join t on t.id = x.task_id group by 1)
  select jsonb_build_object(
    'now', extract(epoch from now())::bigint, 'mgr', mgr,
    -- с какого дня журнал полный: включён 02.01.2027, у агентства моложе — со дня открытия; раньше — только если записи уже есть
    'since', (select extract(epoch from least(greatest(a.created_at, timestamptz '2027-01-02 13:10+05'), (select min(s.started_at) from public.task_spans s join public.project_tasks q on q.id = s.task_id where q.agency_id = ag and s.first),
                (select min(x.started_at) from public.task_runs x join public.project_tasks q on q.id = x.task_id where q.agency_id = ag)))::bigint from public.agencies a where a.id = ag),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'n', t.title, 'p', t.project_id, 't', t.type_id, 'q', t.qty, 'st', t.status, 'cr', extract(epoch from t.created_at)::bigint,
        'dn', extract(epoch from t.completed_at)::bigint, 'due', t.due_date, 'dt', t.due_time, 'sec', t.time_spent, 'run', t.timer_started is not null, 'a', case when mgr or t.who = uid then t.who end,
        'rk', t.review_kind, 'rs', extract(epoch from t.review_started)::bigint, 's', coalesce(s.j, '[]'), 'w', coalesce(w.j, '[]')) order by t.created_at, t.id)
      from t left join s on s.task_id = t.id left join w on w.task_id = t.id), '[]'),
    'projects', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'n', p.name, 'own', coalesce(p.own, false), 'st', p.status)) from public.projects p where p.id in (select t.project_id from t)), '[]'),
    -- имена людей: владельцу и директору — все сотрудники (и уволенные: их часы остались), остальным — только своё
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'n', p.full_name, 'av', p.avatar_url, 'c', p.color, 'r', p.role_title, 'own', p.role = 'agency_owner', 'off', p.archived_at is not null) order by p.full_name, p.id)
                          from public.profiles p where p.agency_id = ag and p.role in ('agency_owner', 'member') and (mgr or p.id = uid)), '[]'),
    'norms', case when mgr then coalesce((select jsonb_object_agg(n.member_id, n.hours) from public.work_norms n where n.agency_id = ag), '{}') else '{}'::jsonb end)
    into r;
  return r;
end $$;
revoke all on function public.cycles_facts(timestamptz) from public, anon;
grant execute on function public.cycles_facts(timestamptz) to authenticated;
commit;
notify pgrst, 'reload schema';
