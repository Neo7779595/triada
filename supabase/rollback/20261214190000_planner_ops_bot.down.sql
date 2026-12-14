-- Откат 20261214190000_planner_ops_bot: сводка — с телом _planner_tg_mine из 20261214180000_planner_ops_tg (правило
-- видимости внутри), но с исправлением права «Сроки»; функции службы для бота и tg-cron убираются.
-- Порядок: сначала выложить tg-webhook и tg-cron без seen.mjs (иначе бот и напоминания молчат — ошибка = «не показывать»),
-- потом этот файл.

create or replace function public._planner_tg_mine(p_user uuid, p_agency uuid)
returns table (id uuid, title text, due_date date, due_time text, proj text, col uuid, board_pos double precision, created_at timestamptz)
language sql stable set search_path to public, pg_temp as $$
  select t.id, t.title, t.due_date, t.due_time, pr.name, t.board_column_id, t.board_pos::double precision, t.created_at
  from public.project_tasks t
  left join public.projects pr on pr.id = t.project_id
  where p_user is not null and p_agency is not null and p_user = auth.uid() and p_agency = (select public.my_agency())
    and t.agency_id = p_agency and t.status <> 'done'
    and (t.assignee_id = p_user or t.assignees ? p_user::text)
    and (case when t.project_id is null then
            -- дело агентства: как tasks_agency_read (ответственный — участник, видит и скрытое)
            (select public.planner_staff())
            and (t.visibility = 'team' or (select public.planner_manager()) or t.created_by = p_user or t.assignee_id = p_user
                 or t.review_by = p_user or coalesce(t.assignees @> jsonb_build_array(p_user::text), false))
          else
            -- задача проекта: как tasks_read + tasks_scope_restrict; закрытые и архивные проекты — не в плане
            pr.id is not null and pr.agency_id = p_agency and coalesce(pr.status, '') not in ('done', 'archived', 'closed')
            -- без права «Сроки»: tasks_read проверяет проект под RLS projects (проекты | финансы) — исправление из 20261214190000
            and ((select public.can_view('projects')) or (select public.can_view('finance')))
            and ((select public.rls_scope_all()) or t.project_id = any((select public.rls_member_projects())::uuid[]))
          end)
$$;
revoke all on function public._planner_tg_mine(uuid, uuid) from public, anon, authenticated;

drop function if exists public.tg_seen_task_ids(uuid, uuid[]);
drop function if exists public._planner_task_seen(uuid, uuid);
